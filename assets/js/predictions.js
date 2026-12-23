// assets/js/predictions.js
// Handles Polymarket Gamma API live frontend pipeline (with CORS & Supabase fallbacks),
// multi-outcome frontrunner selection, smart curation, 3-column Spotlight Strip,
// visual contract cards, 60-second silent auto-polling, and Ledger Injection.

// --- 1. STATE & CONFIGURATION ---
let userEmail = "";
let userAccessTier = "none";
let predictionMarketsData = [];
let currentPredFilter = 'all';
let currentPredSubFilter = 'all';
let currentPredSort = 'volume';
let currentPredSearch = '';
let dataPollingInterval = null;

const KALSHI_AFFILIATE_URL = "https://kalshi.com/sign-up/?referral=d1acc622-b754-4d23-85d7-19059ec5dc0f";
const GAMMA_API_ENDPOINT = "https://gamma-api.polymarket.com/events?active=true&closed=false&order=volume24hr&ascending=false&limit=48";

const categoryMapping = {
    'crypto': ['crypto', 'cryptocurrency', 'bitcoin', 'btc', 'ethereum', 'eth', 'solana', 'sol', 'defi', 'token', 'memecoin', 'xrp', 'doge', 'binance', 'coinbase'],
    'finance': ['finance', 'economics', 'economy', 'fed', 'interest rate', 'inflation', 'cpi', 'gdp', 'recession', 'tariff', 'stock', 's&p', 'nasdaq', 'treasury', 'commodities', 'oil', 'gold', 'markets', 'fomc', 'powell'],
    'politics': ['politics', 'elections', 'election', 'government', 'president', 'trump', 'biden', 'senate', 'congress', 'house', 'supreme court', 'geopolitics', 'war', 'ukraine', 'russia', 'china', 'israel', 'middle east', 'eu', 'nato', 'governor', 'mayor'],
    'sports': ['sports', 'nfl', 'nba', 'mlb', 'nhl', 'ufc', 'mma', 'soccer', 'premier league', 'champions league', 'fifa', 'world cup', 'super bowl', 'playoffs', 'finals', 'f1', 'formula 1', 'pga', 'masters', 'wnba', 'ncaaf', 'ncaab', 'boxing'],
    'tech_culture': ['science', 'tech', 'technology', 'ai', 'openai', 'chatgpt', 'gpt', 'apple', 'nvidia', 'tesla', 'spacex', 'musk', 'google', 'meta', 'microsoft', 'space', 'culture', 'movies', 'music', 'awards', 'oscars', 'grammys', 'entertainment', 'pop culture', 'climate', 'weather']
};

// Minor-tier / noisy match patterns to filter out from the default mainstream feed
const MINOR_NOISE_PATTERNS = [
    /\bw15\b/i, /\bw25\b/i, /\bw35\b/i, /\bw50\b/i, /\bw75\b/i,
    /\bm15\b/i, /\bm25\b/i, /\bitf\b/i, /\bchallenger\b/i,
    /\butr pro\b/i, /\btt cup\b/i, /\bsetka cup\b/i,
    /\bliga pro\b/i, /\becs t10\b/i, /\branji trophy\b/i
];

// --- 2. OPEN ACCESS INITIALIZATION ---
async function launchPredictionFeed() {
    const mainView = document.getElementById('view-pred-main');
    const lockedView = document.getElementById('view-locked');
    if (mainView) mainView.classList.remove('hidden');
    if (lockedView) lockedView.classList.add('hidden');

    await fetchPredictionMarkets(false);
    if (dataPollingInterval) clearInterval(dataPollingInterval);
    // Silent 60-second real-time auto-polling that preserves search & category filters
    dataPollingInterval = setInterval(() => fetchPredictionMarkets(true), 60000);
}

async function checkAccess() {
    try {
        if (typeof db !== 'undefined' && db.auth) {
            const { data: { session }, error } = await db.auth.getSession();
            if (!error && session) {
                userEmail = session.user.email;
                fetchUserData();
                return;
            }
        }
        userEmail = "";
        userAccessTier = "observer";
        await launchPredictionFeed();
    } catch (e) {
        userEmail = "";
        userAccessTier = "observer";
        await launchPredictionFeed();
    }
}

async function fetchUserData() {
    try {
        const { data, error } = await db.from('client_keys').select('*').eq('email', userEmail).single();
        if (!error && data && data.tier) {
            userAccessTier = data.tier.toLowerCase();
        } else {
            userAccessTier = "observer";
        }
        await launchPredictionFeed();
    } catch (e) {
        userAccessTier = "observer";
        await launchPredictionFeed();
    }
}

checkAccess();

// --- 3. FORMATTING & CLASSIFICATION HELPERS ---
function formatCompactUsd(val) {
    const num = parseFloat(val);
    if (isNaN(num) || num <= 0) return "$0";
    if (num >= 1_000_000_000) return `$${(num / 1_000_000_000).toFixed(2)}B`;
    if (num >= 1_000_000) return `$${(num / 1_000_000).toFixed(1)}M`;
    if (num >= 1_000) return `$${(num / 1_000).toFixed(0)}K`;
    return `$${num.toFixed(0)}`;
}

function probabilityToAmericanOdds(probDecimal) {
    const p = Math.min(Math.max(parseFloat(probDecimal) || 0.5, 0.01), 0.99);
    if (Math.abs(p - 0.5) < 0.005) return "EVEN";
    if (p > 0.5) {
        const ml = Math.round(-100 * (p / (1 - p)));
        return `${ml}`;
    } else {
        const ml = Math.round(100 * ((1 - p) / p));
        return `+${ml}`;
    }
}

function formatClosingCountdown(endDateRaw) {
    if (!endDateRaw || endDateRaw === 'TBD') return 'OPEN';
    const endMs = Date.parse(endDateRaw);
    if (isNaN(endMs)) return String(endDateRaw).slice(0, 10);

    const diffMs = endMs - Date.now();
    if (diffMs <= 0) return 'RESOLVING';

    const hours = Math.floor(diffMs / (1000 * 60 * 60));
    if (hours < 1) {
        const mins = Math.max(1, Math.floor(diffMs / (1000 * 60)));
        return `Closes in ${mins}m`;
    }
    if (hours < 48) {
        return `Closes in ${hours}h`;
    }
    const days = Math.floor(hours / 24);
    if (days <= 14) {
        return `Closes in ${days}d`;
    }
    const d = new Date(endMs);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function classifyMarketCategory(title = '', tags = [], fallbackSector = '') {
    const tagLabels = Array.isArray(tags)
        ? tags.map(t => (typeof t === 'string' ? t : (t?.label || t?.slug || ''))).join(' ')
        : '';
    const haystack = `${title} ${tagLabels} ${fallbackSector}`.toLowerCase();

    for (const [catKey, keywords] of Object.entries(categoryMapping)) {
        if (keywords.some(kw => haystack.includes(kw))) {
            return catKey;
        }
    }
    return 'politics';
}

function getCategoryDisplayBadge(catKey, rawSector = '') {
    const map = {
        'crypto': 'CRYPTO',
        'finance': 'FINANCE & ECON',
        'politics': 'POLITICS',
        'sports': 'MAJOR SPORTS',
        'tech_culture': 'TECH & CULTURE'
    };
    if (map[catKey]) return map[catKey];
    if (rawSector) return String(rawSector).toUpperCase().slice(0, 18);
    return 'MACRO EVENT';
}

function getCategorySvgIcon(catKey, sizeClass = "w-5 h-5") {
    switch (catKey) {
        case 'crypto':
            return `<svg class="${sizeClass} text-cyanAccent" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>`;
        case 'finance':
            return `<svg class="${sizeClass} text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"></path></svg>`;
        case 'sports':
            return `<svg class="${sizeClass} text-neon" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"></path></svg>`;
        case 'tech_culture':
            return `<svg class="${sizeClass} text-brand" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path></svg>`;
        default:
            return `<svg class="${sizeClass} text-purpleAccent" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>`;
    }
}

function isMinorNoiseEvent(title = '', volume24h = 0, liquidity = 0) {
    if (MINOR_NOISE_PATTERNS.some(rx => rx.test(title))) return true;
    if (volume24h < 250 && liquidity < 500) return true;
    return false;
}

// --- 4. LIVE FRONTEND DATA PIPELINE (POLYMARKET GAMMA API + MULTI-OUTCOME FRONTRUNNER FIX) ---
function extractOutcomePricesArray(marketObj) {
    if (!marketObj) return [];
    try {
        const rawPrices = marketObj.outcomePrices;
        if (Array.isArray(rawPrices)) return rawPrices.map(p => parseFloat(p));
        if (typeof rawPrices === 'string' && rawPrices.trim().startsWith('[')) {
            return JSON.parse(rawPrices).map(p => parseFloat(p));
        }
    } catch (e) {}
    return [];
}

function getMarketYesProbability(marketObj) {
    const prices = extractOutcomePricesArray(marketObj);
    const p0 = prices[0];
    return !isNaN(p0) ? p0 : 0;
}

function parseGammaEvent(event, idx) {
    if (!event) return null;
    const markets = Array.isArray(event.markets) ? event.markets : [];
    const isMultiOutcomeEvent = markets.length > 1;

    // Filter to active sub-markets that have a valid, non-resolved probability (0.5% < yesProb < 99.5%)
    const activeContestedMarkets = markets.filter(m => {
        if (!m || m.closed === true || m.active === false) return false;
        const yp = getMarketYesProbability(m);
        return yp > 0.005 && yp < 0.995;
    });

    if (markets.length > 0 && activeContestedMarkets.length === 0) {
        return null;
    }

    let primaryMarket = event;
    if (activeContestedMarkets.length > 0) {
        if (isMultiOutcomeEvent) {
            // Sort multi-outcome sub-markets descending by YES probability so the leading frontrunner outcome is chosen (not a 1% longshot)
            activeContestedMarkets.sort((a, b) => {
                const probDiff = getMarketYesProbability(b) - getMarketYesProbability(a);
                if (Math.abs(probDiff) > 0.001) return probDiff;
                return (parseFloat(b.volume24hr || b.volume || 0) - parseFloat(a.volume24hr || a.volume || 0));
            });
        } else {
            activeContestedMarkets.sort((a, b) => (parseFloat(b.volume24hr || b.volume || 0) - parseFloat(a.volume24hr || a.volume || 0)));
        }
        primaryMarket = activeContestedMarkets[0];
    }

    const title = String(event.title || primaryMarket.question || primaryMarket.groupItemTitle || "Event Contract").trim();

    // Extract leading outcome label for multi-outcome events (e.g., "No Change", "JD Vance", "Gavin Newsom")
    let leadingOutcomeLabel = '';
    if (isMultiOutcomeEvent && primaryMarket) {
        const rawGroupTitle = String(primaryMarket.groupItemTitle || primaryMarket.groupItemThreshold || '').trim();
        if (rawGroupTitle && rawGroupTitle.toLowerCase() !== title.toLowerCase()) {
            leadingOutcomeLabel = rawGroupTitle;
        } else if (primaryMarket.question && primaryMarket.question !== title) {
            leadingOutcomeLabel = String(primaryMarket.question)
                .replace(/^Will\s+/i, '')
                .replace(/\?$/, '')
                .slice(0, 42);
        }
    }

    // Parse outcomes & outcomePrices
    let outcomes = ['Yes', 'No'];
    try {
        const rawOutcomes = primaryMarket.outcomes || event.outcomes;
        if (Array.isArray(rawOutcomes)) outcomes = rawOutcomes;
        else if (typeof rawOutcomes === 'string' && rawOutcomes.startsWith('[')) outcomes = JSON.parse(rawOutcomes);
    } catch (e) {}

    const prices = extractOutcomePricesArray(primaryMarket);
    let yesProb = !isNaN(prices[0]) ? prices[0] : 0.5;
    let noProb = !isNaN(prices[1]) ? prices[1] : (1 - yesProb);

    if (yesProb <= 0.005 || yesProb >= 0.995) return null;

    const sumProb = yesProb + noProb;
    if (sumProb > 0) {
        yesProb = yesProb / sumProb;
        noProb = noProb / sumProb;
    }

    const yesPct = Math.round(yesProb * 100);
    const noPct = Math.max(1, 100 - yesPct);
    const yesMult = (1 / Math.max(yesProb, 0.01)).toFixed(2) + 'x';
    const noMult = (1 / Math.max(noProb, 0.01)).toFixed(2) + 'x';

    const volume24h = parseFloat(event.volume24hr ?? primaryMarket.volume24hr ?? event.volume ?? primaryMarket.volume ?? 0) || 0;
    const liquidity = parseFloat(event.liquidity ?? primaryMarket.liquidity ?? 0) || 0;
    const endDateRaw = event.endDate || primaryMarket.endDate || 'TBD';
    const image = event.image || event.icon || primaryMarket.image || primaryMarket.icon || '';
    const tags = Array.isArray(event.tags) ? event.tags : [];
    const baseCategory = classifyMarketCategory(title, tags, '');
    const sectorBadge = getCategoryDisplayBadge(baseCategory, tags[0]?.label || '');
    const slug = event.slug || primaryMarket.slug || '';
    const tradeUrl = slug ? `https://polymarket.com/event/${slug}` : KALSHI_AFFILIATE_URL;

    return {
        id: String(event.id || primaryMarket.id || `pm-${idx}`),
        cardDomId: `pred-card-${String(event.id || idx).replace(/[^a-zA-Z0-9_-]/g, '')}`,
        ticker: String(event.ticker || primaryMarket.slug || `PM-${idx}`).toUpperCase().slice(0, 24),
        event_title: title,
        leading_outcome_label: leadingOutcomeLabel,
        is_multi_outcome: isMultiOutcomeEvent,
        image: image,
        base_category: baseCategory,
        target_sector: sectorBadge,
        yes_label: String(outcomes[0] || 'YES').toUpperCase().slice(0, 12),
        no_label: String(outcomes[1] || 'NO').toUpperCase().slice(0, 12),
        yes_prob_pct: yesPct,
        no_prob_pct: noPct,
        yes_multiplier: yesMult,
        no_multiplier: noMult,
        implied_probability: `${yesPct}%`,
        converted_american_odds: probabilityToAmericanOdds(yesProb),
        volume_24h: volume24h,
        volume_formatted: formatCompactUsd(volume24h),
        liquidity: liquidity,
        liquidity_formatted: formatCompactUsd(liquidity),
        whale_flow: volume24h >= 500000 ? 'HEAVY WHALE FLOW' : (volume24h >= 100000 ? 'WHALE ACCUMULATION' : 'ACTIVE ORDERBOOK'),
        end_date: endDateRaw,
        countdown_label: formatClosingCountdown(endDateRaw),
        trade_url: KALSHI_AFFILIATE_URL,
        polymarket_url: tradeUrl
    };
}

function normalizeSupabaseRow(row, idx) {
    const probStr = String(row.implied_probability || "50").replace('%', '');
    const probNum = Math.min(Math.max(parseFloat(probStr) || 50, 1), 99);
    const yesProb = probNum / 100;
    const noProb = 1 - yesProb;
    const yesPct = Math.round(probNum);
    const noPct = Math.max(1, 100 - yesPct);
    const yesMult = (1 / Math.max(yesProb, 0.01)).toFixed(2) + 'x';
    const noMult = (1 / Math.max(noProb, 0.01)).toFixed(2) + 'x';

    const vol24 = parseFloat(row.volume_24h) || 0;
    const liq = parseFloat(row.liquidity) || 0;
    const title = row.event_title || "Event Contract";
    const baseCategory = classifyMarketCategory(title, [], row.target_sector || '');
    const sectorBadge = getCategoryDisplayBadge(baseCategory, row.target_sector || '');

    return {
        id: String(row.id || `sb-${idx}`),
        cardDomId: `pred-card-${String(row.id || idx).replace(/[^a-zA-Z0-9_-]/g, '')}`,
        ticker: row.ticker || `KALSHI-${idx}`,
        event_title: title,
        leading_outcome_label: '',
        is_multi_outcome: false,
        image: row.image || '',
        base_category: baseCategory,
        target_sector: sectorBadge,
        yes_label: 'YES',
        no_label: 'NO',
        yes_prob_pct: yesPct,
        no_prob_pct: noPct,
        yes_multiplier: yesMult,
        no_multiplier: noMult,
        implied_probability: `${yesPct}%`,
        converted_american_odds: row.converted_american_odds || probabilityToAmericanOdds(yesProb),
        volume_24h: vol24,
        volume_formatted: row.volume_formatted || formatCompactUsd(vol24),
        liquidity: liq,
        liquidity_formatted: row.liquidity_formatted || formatCompactUsd(liq),
        whale_flow: row.whale_flow || (vol24 >= 500000 ? 'HEAVY WHALE FLOW' : (vol24 >= 100000 ? 'WHALE ACCUMULATION' : 'ACTIVE ORDERBOOK')),
        end_date: row.end_date || 'TBD',
        countdown_label: formatClosingCountdown(row.end_date),
        trade_url: KALSHI_AFFILIATE_URL
    };
}

async function fetchGammaEventsWithFallback() {
    // 1. Direct fetch to Polymarket Gamma API
    try {
        const directRes = await fetch(GAMMA_API_ENDPOINT, {
            method: 'GET',
            headers: { 'Accept': 'application/json' },
            cache: 'no-store'
        });
        if (directRes.ok) {
            const json = await directRes.json();
            if (Array.isArray(json) && json.length > 0) return json;
        }
    } catch (directErr) {
        // Proceed to CORS proxy retry
    }

    // 2. Automatic retry via public CORS proxy
    const proxyUrl = `https://corsproxy.io/?${encodeURIComponent(GAMMA_API_ENDPOINT)}`;
    const proxyRes = await fetch(proxyUrl, { cache: 'no-store' });
    if (!proxyRes.ok) throw new Error(`Gamma proxy HTTP ${proxyRes.status}`);
    const proxyJson = await proxyRes.json();
    if (Array.isArray(proxyJson) && proxyJson.length > 0) return proxyJson;
    throw new Error("Empty Gamma payload");
}

async function fetchPredictionMarkets(isSilentRefresh = false) {
    try {
        if (!isSilentRefresh && predictionMarketsData.length === 0) {
            showLoadingStates(true);
        }

        let curatedMarkets = [];

        try {
            const gammaEvents = await fetchGammaEventsWithFallback();
            curatedMarkets = gammaEvents
                .map((ev, i) => parseGammaEvent(ev, i))
                .filter(item => item !== null && !isMinorNoiseEvent(item.event_title, item.volume_24h, item.liquidity));
        } catch (gammaErr) {
            console.warn("Polymarket Gamma fetch fallback to Supabase:", gammaErr.message);
        }

        // 3. Fallback to Supabase kalshi_predictions table if Gamma API & CORS proxy both fail
        if (curatedMarkets.length === 0 && typeof db !== 'undefined') {
            const { data, error } = await db
                .from('kalshi_predictions')
                .select('id,event_title,ticker,subtitle,target_sector,yes_price_cents,implied_probability,converted_american_odds,updated_at,volume_24h,volume_formatted,liquidity,liquidity_formatted,whale_flow,end_date')
                .order('id', { ascending: false })
                .limit(300);

            if (!error && data && data.length > 0) {
                curatedMarkets = data
                    .map((row, i) => normalizeSupabaseRow(row, i))
                    .filter(m => m.yes_prob_pct > 1 && m.yes_prob_pct < 99 && !isMinorNoiseEvent(m.event_title, m.volume_24h, m.liquidity));
            }
        }

        if (curatedMarkets.length > 0) {
            predictionMarketsData = curatedMarkets;
            const countBadge = document.getElementById('pred-market-count-badge');
            if (countBadge) countBadge.textContent = `${predictionMarketsData.length} ACTIVE`;
            renderSpotlightStrip();
            renderActiveFeed();
            renderLiveMatrixTicker();
            updateStatusBar(true);
        } else if (!isSilentRefresh) {
            showLoadingStates(false);
            const container = document.getElementById('predictions-feed-container');
            if (container) {
                container.innerHTML = `
                    <div class="col-span-full border border-dashed border-purpleAccent/20 rounded-xl p-12 text-center bg-void">
                        <p class="font-mono text-xs text-slate-500 uppercase tracking-widest">No active contract telemetry found for this matrix branch.</p>
                    </div>
                `;
                container.classList.remove('hidden');
            }
        }
    } catch (err) {
        if (!isSilentRefresh) {
            updateStatusBar(false);
            injectUIError(`Market Pipeline Sync Failed: ${err.message}`);
        }
    }
}

// Keep legacy function alias intact
const fetchKalshiPredictions = fetchPredictionMarkets;

// --- 5. LEDGER INJECTION LOGIC ---
window.logPredictionEdge = async function(btnElement, ticker, title, sector, odds, endDate) {
    if (!userEmail) {
        if (typeof window.openAuthModal === 'function') {
            window.openAuthModal('signin');
        }
        return;
    }

    const originalText = btnElement.innerHTML;
    btnElement.innerHTML = `<span class="animate-pulse">SYNCING...</span>`;
    btnElement.disabled = true;

    try {
        const { error } = await db.from('prediction_ledger').insert([{
            user_email: userEmail,
            ticker: ticker,
            event_title: title,
            target_sector: sector,
            stake_amount: 100.00,
            fill_odds: odds,
            target_end_date: endDate,
            status: 'OPEN'
        }]);

        if (error) throw error;

        btnElement.innerHTML = `[ SECURED ]`;
        btnElement.classList.replace('bg-[#a855f7]/10', 'bg-emerald-500/20');
        btnElement.classList.replace('text-[#a855f7]', 'text-emerald-400');
        btnElement.classList.replace('border-[#a855f7]/30', 'border-emerald-500/50');
        btnElement.classList.remove('hover:bg-[#a855f7]', 'hover:text-void');
    } catch (err) {
        console.error("Ledger Injection Error:", err);
        btnElement.innerHTML = `[ ERROR ]`;
        btnElement.classList.replace('text-[#a855f7]', 'text-redAccent');

        setTimeout(() => {
            btnElement.innerHTML = originalText;
            btnElement.disabled = false;
            btnElement.classList.replace('text-redAccent', 'text-[#a855f7]');
        }, 3000);
    }
};

function safeString(str) {
    if (!str) return "";
    return String(str).replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/"/g, '&quot;');
}

function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
}

// --- 6. FILTERING, SEARCH & SORT CONTROLS ---
window.setPredFilter = function(filterValue, btnElement) {
    currentPredFilter = filterValue;
    currentPredSubFilter = 'all';

    const container = document.getElementById('pred-pill-container');
    if (container) {
        container.querySelectorAll('button').forEach(btn => {
            btn.className = "shrink-0 px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest border transition-all bg-white/5 text-slate-400 border-white/10 hover:border-white/30 hover:text-white";
        });
        if (btnElement) {
            btnElement.className = "shrink-0 px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest border transition-all bg-purpleAccent/15 text-purpleAccent border-purpleAccent/50 shadow-[0_0_12px_rgba(168,85,247,0.18)]";
        }
    }
    renderActiveFeed();
};

window.handlePredSubFilter = function(value) {
    currentPredSubFilter = value;
    renderActiveFeed();
};

window.handlePredSort = function(sortValue) {
    currentPredSort = sortValue;
    renderActiveFeed();
};

window.handlePredSearch = function(query) {
    currentPredSearch = String(query || '').trim().toLowerCase();
    renderActiveFeed();
};

window.scrollToPredictionCard = function(cardDomId, fallbackTitle, yesPct, volFormatted) {
    const el = document.getElementById(cardDomId);
    if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('ring-2', 'ring-purpleAccent', 'shadow-[0_0_30px_rgba(168,85,247,0.4)]');
        setTimeout(() => {
            el.classList.remove('ring-2', 'ring-purpleAccent', 'shadow-[0_0_30px_rgba(168,85,247,0.4)]');
        }, 2200);
    } else if (typeof window.openTerminalAIWithPrompt === 'function' && fallbackTitle) {
        window.openTerminalAIWithPrompt(`Analyze the prediction market contract "${fallbackTitle}" currently trading at ${yesPct}% YES (${volFormatted} 24H volume). What are the key catalysts and fair probability?`);
    }
};

const predictionsStudioRegistry = Object.create(null);

window.buildPredictionStudioPayload = function(market, fallbackId) {
    const m = market && typeof market === 'object' ? market : {};
    const marketId = String(m.id || fallbackId || m.ticker || 'market').trim().replace(/[^a-zA-Z0-9_-]/g, '');
    const question = String(m.event_title || m.question || 'Polymarket Event Contract').trim();
    const yesProb = Number.isFinite(Number(m.yes_prob_pct)) ? Number(m.yes_prob_pct) : 50;
    const noProb = Number.isFinite(Number(m.no_prob_pct)) ? Number(m.no_prob_pct) : Math.max(0, 100 - yesProb);
    const volume24h = Number.isFinite(Number(m.volume_24h)) ? Number(m.volume_24h) : 0;
    const whaleFlow = String(m.whale_flow || (volume24h >= 500000 ? 'HEAVY WHALE FLOW' : 'ACTIVE ORDERBOOK')).trim();

    return {
        vertical: 'predictions',
        event_id: 'pred_' + marketId,
        title: question,
        league: 'POLYMARKET',
        context: {
            question: question,
            yes_prob: yesProb,
            no_prob: noProb,
            volume_24h: volume24h,
            whale_flow: whaleFlow
        }
    };
};

window.triggerPredictionStudio = function(marketId, event = null) {
    if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
    const key = String(marketId || '').trim();
    const market = predictionsStudioRegistry[key]
        || (Array.isArray(predictionMarketsData) ? predictionMarketsData.find(m => String(m.id) === key) : null)
        || { id: key };
    const payload = window.buildPredictionStudioPayload(market, key);
    if (typeof window.openBroadcastStudio === 'function') {
        window.openBroadcastStudio(payload);
    }
};

// --- 7. TOP 3-COLUMN "TRENDING & HIGHEST VOLUME" SPOTLIGHT STRIP ---
function renderSpotlightStrip() {
    const stripEl = document.getElementById('predictions-spotlight-strip');
    if (!stripEl || predictionMarketsData.length === 0) return;

    // 1. Highest 24H Volume (Top 3)
    const topVolume = [...predictionMarketsData]
        .sort((a, b) => (b.volume_24h || 0) - (a.volume_24h || 0))
        .slice(0, 3);

    // 2. Closing Soon (Top 3 active markets resolving soonest in the future)
    const nowMs = Date.now();
    const closingSoon = [...predictionMarketsData]
        .filter(m => {
            const ms = Date.parse(m.end_date);
            return !isNaN(ms) && ms > nowMs;
        })
        .sort((a, b) => Date.parse(a.end_date) - Date.parse(b.end_date))
        .slice(0, 3);

    // 3. Biggest Toss-Ups (40%–60%, closest to 50%)
    const tossUps = [...predictionMarketsData]
        .filter(m => m.yes_prob_pct >= 35 && m.yes_prob_pct <= 65)
        .sort((a, b) => Math.abs(a.yes_prob_pct - 50) - Math.abs(b.yes_prob_pct - 50) || (b.volume_24h - a.volume_24h))
        .slice(0, 3);

    const renderSpotlightRow = (m, metricBadgeHtml) => {
        const thumbHtml = m.image
            ? `<img src="${escapeHtml(m.image)}" alt="" class="w-7 h-7 rounded-lg object-cover border border-white/15 bg-white/5 shrink-0" onerror="this.style.display='none'">`
            : `<div class="w-7 h-7 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center shrink-0">${getCategorySvgIcon(m.base_category, 'w-3.5 h-3.5')}</div>`;

        const outcomePrefix = m.leading_outcome_label ? `<span class="text-cyanAccent font-mono text-[10px]">[${escapeHtml(m.leading_outcome_label)}]</span> ` : '';

        return `
            <div onclick="scrollToPredictionCard('${m.cardDomId}', '${safeString(m.event_title)}', '${m.yes_prob_pct}', '${m.volume_formatted}')" class="flex items-center justify-between gap-2.5 p-2 rounded-xl bg-black/40 hover:bg-white/10 border border-white/5 hover:border-purpleAccent/40 transition-all cursor-pointer group">
                <div class="flex items-center gap-2.5 min-w-0 flex-1">
                    ${thumbHtml}
                    <span class="font-sans font-bold text-xs text-slate-200 group-hover:text-white truncate">${outcomePrefix}${escapeHtml(m.event_title)}</span>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    ${metricBadgeHtml}
                    <span class="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-mono text-[10px] font-black">${m.yes_prob_pct}%</span>
                </div>
            </div>
        `;
    };

    const col1Rows = topVolume.map(m => renderSpotlightRow(
        m,
        `<span class="font-mono text-[10px] font-bold text-purpleAccent">${escapeHtml(m.volume_formatted)}</span>`
    )).join('');

    const col2Rows = (closingSoon.length > 0 ? closingSoon : topVolume.slice(0, 3)).map(m => renderSpotlightRow(
        m,
        `<span class="font-mono text-[9px] font-bold text-amber-400 uppercase">${escapeHtml(m.countdown_label)}</span>`
    )).join('');

    const col3Rows = (tossUps.length > 0 ? tossUps : topVolume.slice(0, 3)).map(m => renderSpotlightRow(
        m,
        `<span class="font-mono text-[9px] font-bold text-cyanAccent uppercase">${m.yes_prob_pct}/${m.no_prob_pct} SPLIT</span>`
    )).join('');

    stripEl.innerHTML = `
        <!-- Column 1: Highest 24H Volume -->
        <div class="bg-[#0a0f1d]/90 border border-white/10 hover:border-purpleAccent/40 rounded-2xl p-4 shadow-xl transition-all">
            <div class="flex items-center justify-between mb-3 pb-2 border-b border-white/5">
                <div class="flex items-center gap-2">
                    <span class="w-2 h-2 rounded-full bg-purpleAccent shadow-[0_0_8px_rgba(168,85,247,0.8)]"></span>
                    <h3 class="font-heading font-black text-[11px] text-white uppercase tracking-widest">Highest 24H Volume</h3>
                </div>
                <span class="font-mono text-[9px] text-purpleAccent uppercase tracking-widest">WHALE FLOW</span>
            </div>
            <div class="space-y-2">
                ${col1Rows}
            </div>
        </div>

        <!-- Column 2: Closing Soon -->
        <div class="bg-[#0a0f1d]/90 border border-white/10 hover:border-amber-500/40 rounded-2xl p-4 shadow-xl transition-all">
            <div class="flex items-center justify-between mb-3 pb-2 border-b border-white/5">
                <div class="flex items-center gap-2">
                    <span class="w-2 h-2 rounded-full bg-amber-400 animate-pulse shadow-[0_0_8px_rgba(245,158,11,0.8)]"></span>
                    <h3 class="font-heading font-black text-[11px] text-white uppercase tracking-widest">Closing Soon</h3>
                </div>
                <span class="font-mono text-[9px] text-amber-400 uppercase tracking-widest">RESOLUTION</span>
            </div>
            <div class="space-y-2">
                ${col2Rows}
            </div>
        </div>

        <!-- Column 3: Biggest Toss-Ups (40%-60%) -->
        <div class="bg-[#0a0f1d]/90 border border-white/10 hover:border-cyanAccent/40 rounded-2xl p-4 shadow-xl transition-all">
            <div class="flex items-center justify-between mb-3 pb-2 border-b border-white/5">
                <div class="flex items-center gap-2">
                    <span class="w-2 h-2 rounded-full bg-cyanAccent shadow-[0_0_8px_rgba(6,182,212,0.8)]"></span>
                    <h3 class="font-heading font-black text-[11px] text-white uppercase tracking-widest">Biggest Toss-Ups (40%–60%)</h3>
                </div>
                <span class="font-mono text-[9px] text-cyanAccent uppercase tracking-widest">CONTESTED</span>
            </div>
            <div class="space-y-2">
                ${col3Rows}
            </div>
        </div>
    `;

    stripEl.classList.remove('hidden');
}

// --- 8. VISUAL CONTRACT CARDS & GRID RENDERING ---
function renderActiveFeed() {
    const container = document.getElementById('predictions-feed-container');
    if (!container) return;

    try {
        let filteredMarkets = [...predictionMarketsData];

        // Category pill filter
        if (currentPredFilter !== 'all') {
            filteredMarkets = filteredMarkets.filter(market => market.base_category === currentPredFilter);
        }

        // Search input filter
        if (currentPredSearch) {
            filteredMarkets = filteredMarkets.filter(market => {
                const hay = `${market.event_title} ${market.leading_outcome_label || ''} ${market.ticker} ${market.target_sector}`.toLowerCase();
                return hay.includes(currentPredSearch);
            });
        }

        // Strip dead $0 contracts
        filteredMarkets = filteredMarkets.filter(market => {
            const vol = parseFloat(market.volume_24h) || 0;
            const liq = parseFloat(market.liquidity) || 0;
            return (vol > 10 || liq > 10);
        });

        // Apply sorting
        if (currentPredSort === 'volume') {
            filteredMarkets.sort((a, b) => (parseFloat(b.volume_24h) || 0) - (parseFloat(a.volume_24h) || 0));
        } else if (currentPredSort === 'liquidity') {
            filteredMarkets.sort((a, b) => (parseFloat(b.liquidity) || 0) - (parseFloat(a.liquidity) || 0));
        } else if (currentPredSort === 'ending_soon') {
            filteredMarkets.sort((a, b) => {
                const aMs = Date.parse(a.end_date);
                const bMs = Date.parse(b.end_date);
                if (isNaN(aMs)) return 1;
                if (isNaN(bMs)) return -1;
                return aMs - bMs;
            });
        }

        if (filteredMarkets.length === 0) {
            container.innerHTML = `
                <div class="col-span-full border border-dashed border-purpleAccent/20 rounded-2xl p-12 text-center bg-void">
                    <p class="font-mono text-xs text-slate-400 uppercase tracking-widest">No matching event contracts found for current filter parameters.</p>
                </div>
            `;
            showLoadingStates(false);
            container.classList.remove('hidden');
            return;
        }

        let feedHtml = '';
        filteredMarkets.forEach((market, index) => {
            predictionsStudioRegistry[String(market.id)] = market;
            const sector = escapeHtml(market.target_sector || "MACRO");
            const title = market.event_title || "Pending Event Context";
            const leadingOutcome = market.leading_outcome_label ? String(market.leading_outcome_label).trim() : '';
            const yesPct = market.yes_prob_pct ?? 50;
            const noPct = market.no_prob_pct ?? 50;
            const yesMult = escapeHtml(market.yes_multiplier || '2.00x');
            const noMult = escapeHtml(market.no_multiplier || '2.00x');
            const yesLabel = escapeHtml(market.yes_label || 'YES');
            const noLabel = escapeHtml(market.no_label || 'NO');
            const odds = escapeHtml(market.converted_american_odds || "EVEN");
            const volume = escapeHtml(market.volume_formatted || "$0");
            const liquidity = escapeHtml(market.liquidity_formatted || "$0");
            const endDate = escapeHtml(market.end_date || "TBD");
            const countdown = escapeHtml(market.countdown_label || "ACTIVE");
            const ticker = escapeHtml(market.ticker || "");
            const fallbackIconSvg = getCategorySvgIcon(market.base_category, "w-5 h-5");

            const thumbnailHtml = market.image
                ? `<div class="w-10 h-10 rounded-xl overflow-hidden border border-white/15 bg-white/5 shrink-0 flex items-center justify-center relative">
                       <img src="${escapeHtml(market.image)}" alt="" class="w-full h-full object-cover" onerror="this.style.display='none'; this.nextElementSibling.classList.remove('hidden');">
                       <div class="hidden items-center justify-center w-full h-full">${fallbackIconSvg}</div>
                   </div>`
                : `<div class="w-10 h-10 rounded-xl border border-white/15 bg-white/5 shrink-0 flex items-center justify-center">${fallbackIconSvg}</div>`;

            // Clean leading outcome banner above the probability bar for multi-outcome contracts
            const leadingOutcomeBannerHtml = leadingOutcome
                ? `<div class="flex items-center justify-between gap-2 mb-2 pb-1.5 border-b border-white/10">
                       <span class="font-mono text-[9px] text-slate-400 uppercase tracking-widest shrink-0">Frontrunner</span>
                       <span class="font-heading font-black text-[11px] text-cyanAccent uppercase tracking-wider truncate" title="${escapeHtml(leadingOutcome)}">${escapeHtml(leadingOutcome)}</span>
                   </div>`
                : '';

            const outcomeContextForAi = leadingOutcome ? ` (Leading Outcome: "${leadingOutcome}")` : '';
            const aiPrompt = `Analyze the prediction market contract: "${title}"${outcomeContextForAi}. Current pricing: ${yesLabel} ${yesPct}% (${yesMult} payout, ${odds} moneyline) vs ${noLabel} ${noPct}% (${noMult} payout). 24H Volume: ${volume}, Liquidity: ${liquidity}. Evaluate key macro/event catalysts and whether YES or NO offers positive expected value.`;

            feedHtml += `
                <div id="${market.cardDomId}" class="bg-void border border-white/10 hover:border-purpleAccent/50 rounded-2xl p-5 flex flex-col justify-between shadow-xl relative overflow-hidden transition-all duration-300 hover:shadow-[0_0_25px_rgba(168,85,247,0.16)] group animate-flash-update-purple">
                    <div class="absolute top-0 right-0 w-16 h-16 bg-purpleAccent/5 group-hover:bg-purpleAccent/10 transition-colors rounded-bl-full pointer-events-none"></div>

                    <!-- Card Header: Thumbnail + Category Badge + Countdown + Title -->
                    <div class="relative z-10 w-full">
                        <div class="flex items-center justify-between gap-2 mb-3">
                            <span class="inline-flex items-center gap-1.5 bg-purpleAccent/10 border border-purpleAccent/30 text-purpleAccent px-2.5 py-1 rounded-lg font-mono text-[9px] font-bold uppercase tracking-widest">
                                ${sector}
                            </span>
                            <span class="font-mono text-[9px] font-bold text-slate-400 bg-white/5 border border-white/10 px-2.5 py-1 rounded-lg uppercase tracking-wider shrink-0">
                                ⏱ ${countdown}
                            </span>
                        </div>

                        <div class="flex items-start gap-3 mb-4">
                            ${thumbnailHtml}
                            <h3 class="font-heading font-black text-white text-sm sm:text-[15px] tracking-wide leading-snug line-clamp-2 group-hover:text-purpleAccent transition-colors text-left" title="${escapeHtml(title)}">
                                ${escapeHtml(title)}
                            </h3>
                        </div>

                        <!-- Visual YES / NO Dual-Color Animated Probability Bar -->
                        <div class="bg-black/50 border border-white/10 rounded-xl p-3.5 mb-3.5">
                            ${leadingOutcomeBannerHtml}
                            <div class="flex items-end justify-between gap-2 mb-1.5">
                                <div class="flex flex-col items-start min-w-0">
                                    <div class="flex items-baseline gap-1.5">
                                        <span class="font-mono text-[10px] font-black text-emerald-400 uppercase tracking-wider shrink-0">${yesLabel}</span>
                                        <span class="text-sm font-black text-white tabular-nums">${yesPct}%</span>
                                    </div>
                                    <span class="text-[10px] font-mono text-neon">${yesMult}</span>
                                </div>
                                <div class="flex flex-col items-end text-right min-w-0">
                                    <div class="flex items-baseline justify-end gap-1.5">
                                        <span class="text-sm font-black text-white tabular-nums">${noPct}%</span>
                                        <span class="font-mono text-[10px] font-black text-rose-400 uppercase tracking-wider shrink-0">${noLabel}</span>
                                    </div>
                                    <span class="text-[10px] font-mono text-rose-400">${noMult}</span>
                                </div>
                            </div>

                            <div class="w-full h-2.5 rounded-full bg-rose-500/30 overflow-hidden flex p-0.5 border border-white/10">
                                <div class="h-full rounded-l-full bg-gradient-to-r from-emerald-500 to-neon transition-all duration-700 shadow-[0_0_10px_rgba(57,255,20,0.4)]" style="width: ${yesPct}%"></div>
                                <div class="h-full rounded-r-full bg-gradient-to-r from-purpleAccent to-rose-500 transition-all duration-700" style="width: ${noPct}%"></div>
                            </div>
                        </div>

                        <!-- Compact Telemetry Row: 24H VOL & LIQUIDITY -->
                        <div class="grid grid-cols-3 gap-2 bg-black/40 border border-white/5 rounded-xl px-3 py-2.5 mb-4 text-center">
                            <div>
                                <span class="block text-[8px] font-mono text-slate-500 uppercase tracking-widest">24H VOL</span>
                                <span class="font-mono text-xs font-bold text-white">${volume}</span>
                            </div>
                            <div class="border-x border-white/5">
                                <span class="block text-[8px] font-mono text-slate-500 uppercase tracking-widest">LIQUIDITY</span>
                                <span class="font-mono text-xs font-bold text-purpleAccent">${liquidity}</span>
                            </div>
                            <div>
                                <span class="block text-[8px] font-mono text-slate-500 uppercase tracking-widest">IMPLIED ML</span>
                                <span class="font-mono text-xs font-bold text-slate-200">${odds}</span>
                            </div>
                        </div>
                    </div>

                    <!-- Action Row: 2x2 tight grid ([ LOG EDGE ] / TRADE ↗ + [ 🎙️ STUDIO ] / [ ASK AI ]) -->
                    <div class="mt-auto pt-3 border-t border-white/5 relative z-10 grid grid-cols-2 gap-1.5">
                        <button type="button" onclick="logPredictionEdge(this, '${safeString(ticker)}', '${safeString(title)}', '${safeString(sector)}', '${safeString(odds)}', '${safeString(endDate)}')" class="w-full bg-[#a855f7]/10 hover:bg-[#a855f7] text-[#a855f7] hover:text-void border border-[#a855f7]/30 hover:border-transparent rounded-xl px-1.5 py-1.5 transition-all duration-300 text-[10px] font-mono font-bold uppercase tracking-tight cursor-pointer whitespace-nowrap flex items-center justify-center">
                            [ LOG EDGE ]
                        </button>
                        <a href="${KALSHI_AFFILIATE_URL}" target="_blank" rel="noopener noreferrer" class="w-full bg-white/5 hover:bg-white/15 text-slate-200 hover:text-white border border-white/10 hover:border-white/30 rounded-xl px-1.5 py-1.5 transition-all duration-300 text-[10px] font-mono font-bold uppercase tracking-tight whitespace-nowrap flex items-center justify-center no-underline">
                            TRADE ↗
                        </a>
                        <button type="button" onclick="triggerPredictionStudio('${safeString(String(market.id))}', event)" class="w-full bg-cyanAccent/15 hover:bg-cyanAccent text-cyanAccent hover:text-slate-950 border border-cyanAccent/40 rounded-xl px-1.5 py-1.5 transition-all duration-300 text-[10px] font-mono font-bold uppercase tracking-tight cursor-pointer whitespace-nowrap flex items-center justify-center shadow-[0_0_12px_rgba(6,182,212,0.14)]">
                            [ &#127897;&#65039; STUDIO ]
                        </button>
                        <button type="button" onclick="if(window.openTerminalAIWithPrompt) window.openTerminalAIWithPrompt('${safeString(aiPrompt)}');" class="w-full bg-cyanAccent/10 hover:bg-cyanAccent/25 text-cyanAccent border border-cyanAccent/30 hover:border-cyanAccent rounded-xl px-1.5 py-1.5 transition-all duration-300 text-[10px] font-mono font-bold uppercase tracking-tight cursor-pointer whitespace-nowrap flex items-center justify-center shadow-[0_0_10px_rgba(6,182,212,0.1)]">
                            [ ASK AI ]
                        </button>
                    </div>
                </div>
            `;

            // Inline Kraken Pro affiliate card suppressed site-wide
            if (false && (index + 1) % 5 === 0 && index !== filteredMarkets.length - 1) {
                feedHtml += '';
            }
        });

        container.innerHTML = feedHtml;
        showLoadingStates(false);
        container.classList.remove('hidden');
    } catch (e) {
        injectUIError(`Rendering Engine Failed: ${e.message}`);
    }
}

// --- 9. CLEAN BOTTOM MATRIX STREAM / TICKER RENDERING ---
function renderLiveMatrixTicker() {
    const tickerContainer = document.getElementById('ticker-container');
    const wrapper = document.getElementById('global-ticker-wrapper');

    if (!tickerContainer || predictionMarketsData.length === 0) return;

    if (wrapper) wrapper.classList.remove('hidden');

    let items = [];
    predictionMarketsData.slice(0, 14).forEach(market => {
        const iconHtml = market.image
            ? `<img src="${escapeHtml(market.image)}" alt="" class="w-4 h-4 rounded-full object-cover border border-white/20 shrink-0" onerror="this.style.display='none'">`
            : getCategorySvgIcon(market.base_category, "w-3.5 h-3.5 shrink-0");

        const title = escapeHtml(market.event_title || market.ticker);
        const outcomeTag = market.leading_outcome_label ? ` (${escapeHtml(market.leading_outcome_label)})` : '';
        const yesPct = `${market.yes_prob_pct ?? 50}% YES`;
        const vol = escapeHtml(market.volume_formatted || "$0");

        const textBlock = `${iconHtml} <span class="text-white font-bold">${title}${outcomeTag}</span> <span class="text-slate-600">|</span> <span class="text-emerald-400 font-bold">${yesPct}</span> <span class="text-slate-600">|</span> <span class="text-purpleAccent font-bold">${vol}</span>`;
        items.push(`<div class="inline-flex items-center gap-2.5 px-6 font-mono text-xs uppercase tracking-widest whitespace-nowrap shrink-0">${textBlock}</div>`);
    });

    const rowHtml = items.join(`<span class="text-slate-600 font-bold px-2 shrink-0">•</span>`);
    tickerContainer.innerHTML = `<div class="flex items-center shrink-0 w-max">${rowHtml}<span class="text-slate-600 font-bold px-8 shrink-0">•</span>${rowHtml}</div>`;
}

// --- 10. UTILS & LIVE TIMESTAMP ---
function showLoadingStates(isLoading) {
    const loader = document.getElementById('loading-state-predictions');
    const container = document.getElementById('predictions-feed-container');

    if (isLoading) {
        if (loader) loader.classList.remove('hidden');
        if (container) container.classList.add('hidden');
    } else {
        if (loader) loader.classList.add('hidden');
    }
}

function updateStatusBar(isLive) {
    const pulse = document.getElementById('status-pulse');
    const text = document.getElementById('status-text');
    const updatedBadge = document.getElementById('pred-live-updated-badge');

    const now = new Date();
    const hhmm = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    if (updatedBadge && isLive) {
        updatedBadge.textContent = `LIVE • UPDATED ${hhmm}`;
    }

    if (!pulse || !text) return;

    if (isLive) {
        pulse.className = "w-2 h-2 rounded-full bg-purpleAccent animate-pulse shadow-[0_0_8px_rgba(168,85,247,0.8)]";
        text.innerText = `LIVE • UPDATED ${hhmm}`;
        text.className = "font-mono font-bold text-purpleAccent text-[10px] tracking-widest uppercase hidden sm:inline-block";
    } else {
        pulse.className = "w-2 h-2 rounded-full bg-redAccent animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.8)]";
        text.innerText = "Sync Error";
        text.className = "font-mono font-bold text-redAccent text-[10px] tracking-widest uppercase hidden sm:inline-block";
    }
}

function injectUIError(message) {
    showLoadingStates(false);
    const container = document.getElementById('predictions-feed-container');
    if (container) {
        container.innerHTML = `
            <div class="col-span-full border border-redAccent/30 bg-redAccent/10 rounded-xl p-8 text-center shadow-lg">
                <p class="font-mono text-xs text-redAccent font-bold uppercase tracking-widest">[SYSTEM ERROR] ${escapeHtml(message)}</p>
            </div>
        `;
        container.classList.remove('hidden');
    }
}

// =========================================================================
// TERMINAL AI // EVENT SIGNALS (verified_system_ledger + user_tracker_ledger)
// =========================================================================
window.predictionsAiSignalsList = [];
const trackedPredictionSignalKeys = new Set();

function getPredictionEngineBadgeMeta(engineMode) {
    const mode = String(engineMode || '').trim().toUpperCase();
    if (mode === 'MATH_FALLBACK') {
        return {
            label: 'MATH',
            classes: 'bg-brand/15 border-brand/45 text-brand'
        };
    }
    return {
        label: 'AI',
        classes: 'bg-cyanAccent/15 border-cyanAccent/45 text-cyanAccent'
    };
}

function formatResolveDatePill(eventDateRaw) {
    if (!eventDateRaw) return 'EST. RESOLVE: TBD';
    const raw = String(eventDateRaw).trim();
    if (!raw) return 'EST. RESOLVE: TBD';

    const dateOnlyMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    let d;
    if (dateOnlyMatch) {
        d = new Date(Date.UTC(Number(dateOnlyMatch[1]), Number(dateOnlyMatch[2]) - 1, Number(dateOnlyMatch[3]), 12, 0, 0));
    } else {
        d = new Date(raw);
    }

    if (Number.isNaN(d.getTime())) return 'EST. RESOLVE: TBD';
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const monthLabel = months[d.getUTCMonth()];
    const dayNum = String(d.getUTCDate()).padStart(2, '0');
    return `EST. RESOLVE: ${monthLabel} ${dayNum}`;
}

function formatPredictionOddsPill(entryOdds) {
    if (entryOdds === null || entryOdds === undefined) return '';
    const str = String(entryOdds).trim();
    if (!str) return '';
    if (/[¢%a-zA-Z()]/.test(str)) return str;
    if (/^[+-]\d+/.test(str)) return str;
    const num = Number(str);
    if (Number.isFinite(num) && num !== 0) {
        return num > 0 ? `+${Math.round(num)}` : `${Math.round(num)}`;
    }
    return str;
}

function getPredictionPickSideMeta(pickSide) {
    const clean = String(pickSide || 'YES').trim();
    const upper = clean.toUpperCase();
    if (/^NO\b/.test(upper)) {
        return {
            label: clean,
            textClass: 'text-rose-400'
        };
    }
    if (/^YES\b/.test(upper)) {
        return {
            label: clean,
            textClass: 'text-emerald-400'
        };
    }
    return {
        label: clean,
        textClass: 'text-white'
    };
}

function getPredictionSignalKey(signal) {
    if (!signal) return '';
    if (signal.id !== null && signal.id !== undefined && String(signal.id).trim()) {
        return `id:${String(signal.id).trim()}`;
    }
    return `${String(signal.source_id || '').trim()}|${String(signal.pick_side || '').trim()}`;
}

function buildPredictionTrackerPayload(signal, resolvedEmail) {
    const cleanEmail = String(resolvedEmail || '').trim();
    if (!cleanEmail) throw new Error('User email is required to log a signal.');
    if (!signal || !signal.pick_side) throw new Error('Invalid prediction signal.');

    return {
        user_email: cleanEmail,
        vertical: 'predictions',
        stake_amount: 100,
        status: 'OPEN',
        source_id: signal.source_id !== null && signal.source_id !== undefined ? String(signal.source_id) : null,
        league_or_sector: signal.league_or_sector || null,
        matchup_or_title: signal.matchup_or_title || null,
        pick_type: signal.pick_type || 'EVENT_CONTRACT',
        pick_side: signal.pick_side || null,
        entry_line: signal.entry_line !== undefined ? signal.entry_line : null,
        entry_odds: signal.entry_odds !== undefined ? signal.entry_odds : null,
        event_date: signal.event_date || null
    };
}

function buildPredictionAskAiPrompt(signal) {
    const title = String(signal?.matchup_or_title || 'Event Contract').trim();
    const sector = String(signal?.league_or_sector || 'Prediction Markets').trim();
    const pickSide = String(signal?.pick_side || 'YES').trim();
    const odds = formatPredictionOddsPill(signal?.entry_odds);
    const resolveLabel = formatResolveDatePill(signal?.event_date);
    const rationale = String(signal?.rationale || '').trim();

    const parts = [
        `Break down the Terminal AI ${sector} event contract signal on "${title}": ${pickSide}${odds ? ` at ${odds}` : ''} (${resolveLabel}).`
    ];
    if (rationale) {
        parts.push(`Signal rationale: "${rationale}"`);
    }
    parts.push('Evaluate implied market probability vs fair value, resolution catalysts, tail risks, and position sizing.');
    return parts.join(' ');
}

window.PredictionsAiSignalsHelpers = {
    getPredictionEngineBadgeMeta,
    formatResolveDatePill,
    formatPredictionOddsPill,
    getPredictionPickSideMeta,
    buildPredictionTrackerPayload,
    buildPredictionAskAiPrompt
};

function showPredictionsAiToast(message, isSuccess = true) {
    const existing = document.getElementById('predictions-ai-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = 'predictions-ai-toast';
    toast.setAttribute('role', 'status');
    toast.className = `fixed bottom-14 right-5 z-[1150] px-4 py-2.5 rounded-xl font-mono text-[11px] font-bold uppercase tracking-wider shadow-2xl border backdrop-blur-xl transition-all duration-300 ${
        isSuccess
            ? 'bg-[#0b1120]/95 border-purpleAccent/60 text-purpleAccent shadow-[0_0_24px_rgba(168,85,247,0.22)]'
            : 'bg-[#0b1120]/95 border-brand/50 text-brand shadow-[0_0_24px_rgba(245,158,11,0.2)]'
    }`;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => toast.remove(), 300);
    }, 3200);
}

function renderPredictionAiSignalCardHtml(signal, idx) {
    const sectorLabel = String(signal.league_or_sector || 'MACRO').trim().toUpperCase();
    const resolveLabel = formatResolveDatePill(signal.event_date);
    const engineMeta = getPredictionEngineBadgeMeta(signal.engine_mode);
    const title = String(signal.matchup_or_title || 'Event Contract').trim();
    const pickMeta = getPredictionPickSideMeta(signal.pick_side);
    const oddsDisplay = formatPredictionOddsPill(signal.entry_odds);
    const rationale = String(signal.rationale || 'Quantitative mispricing detected versus cross-exchange implied probability.').trim();
    const signalKey = getPredictionSignalKey(signal);
    const isTracked = trackedPredictionSignalKeys.has(signalKey) || (signal.source_id && trackedPredictionSignalKeys.has(`src:${String(signal.source_id).trim()}|${pickMeta.label}`));

    const trackBtnClasses = isTracked
        ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-400 cursor-default'
        : 'bg-purpleAccent/15 hover:bg-purpleAccent text-purpleAccent hover:text-void border-purpleAccent/45 cursor-pointer shadow-[0_0_12px_rgba(168,85,247,0.12)]';

    return `
        <article
            data-predictions-ai-signal-idx="${idx}"
            data-source-id="${escapeHtml(String(signal.source_id || ''))}"
            class="min-w-0 bg-[#0b1120]/90 hover:bg-[#0f172a]/95 backdrop-blur-md border border-purpleAccent/30 hover:border-purpleAccent/65 rounded-2xl p-4 shadow-xl hover:shadow-[0_0_24px_rgba(168,85,247,0.18)] transition-all duration-200 flex flex-col justify-between gap-3 relative overflow-hidden"
        >
            <div class="pointer-events-none absolute -top-12 -right-12 w-28 h-28 rounded-full bg-purpleAccent/10 blur-2xl"></div>

            <!-- 1. Top Bar: Sector + EST. RESOLVE + Engine Badge -->
            <div class="relative z-10 flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                <div class="flex items-center gap-1.5 min-w-0 flex-wrap">
                    <span class="px-2 py-0.5 rounded-lg bg-purpleAccent/15 border border-purpleAccent/35 text-purpleAccent font-mono text-[9px] font-black uppercase tracking-widest whitespace-nowrap">
                        ${escapeHtml(sectorLabel)}
                    </span>
                    <span data-resolve-date-pill="true" class="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-slate-300 font-mono text-[9px] font-bold uppercase tracking-wider whitespace-nowrap">
                        ${escapeHtml(resolveLabel)}
                    </span>
                </div>
                <span class="shrink-0 px-2 py-0.5 rounded-full border font-mono text-[9px] font-black uppercase tracking-widest ${engineMeta.classes}">
                    ${escapeHtml(engineMeta.label)}
                </span>
            </div>

            <!-- 2. Contract Title & Non-Wrapping Pick Side + Entry Odds Row -->
            <div class="relative z-10 space-y-2 min-w-0">
                <h3 class="font-heading font-bold text-xs sm:text-sm text-white leading-snug line-clamp-2" title="${escapeHtml(title)}">
                    ${escapeHtml(title)}
                </h3>
                <div data-prediction-pick-odds-row="true" class="flex items-center justify-between gap-2 min-w-0 bg-black/40 border border-white/10 rounded-xl px-3 py-2">
                    <span class="text-sm sm:text-base font-black font-mono uppercase tracking-wider leading-tight min-w-0 break-words ${pickMeta.textClass}">
                        ${escapeHtml(pickMeta.label)}
                    </span>
                    ${oddsDisplay ? `<span data-prediction-odds-pill="true" class="shrink-0 whitespace-nowrap px-2.5 py-0.5 rounded-md bg-cyanAccent/15 border border-cyanAccent/35 text-cyanAccent font-mono text-xs font-bold tabular-nums">${escapeHtml(oddsDisplay)}</span>` : ''}
                </div>
            </div>

            <!-- 3. Rationale (2-line clamp + full hover tooltip) -->
            <p
                class="relative z-10 font-mono text-[11px] text-slate-300/90 leading-relaxed line-clamp-2 min-h-[2.2rem]"
                title="${escapeHtml(rationale)}"
            >
                ${escapeHtml(rationale)}
            </p>

            <!-- 4. Action Footer -->
            <div class="relative z-10 pt-2.5 border-t border-white/10 grid grid-cols-2 gap-2">
                <button
                    type="button"
                    data-track-prediction-btn="${idx}"
                    ${isTracked ? 'disabled' : ''}
                    onclick="window.logPredictionAiSignalToTracker(${idx}, this)"
                    class="py-2 px-2.5 rounded-xl border font-mono text-[10px] font-black uppercase tracking-wider transition-all text-center whitespace-nowrap ${trackBtnClasses}"
                >
                    ${isTracked ? '&#10003; TRACKED' : '+ LOG TO TRACKER'}
                </button>
                <button
                    type="button"
                    data-ask-ai-prediction-btn="${idx}"
                    onclick="window.askAiAboutPredictionSignal(${idx})"
                    class="py-2 px-2.5 rounded-xl bg-cyanAccent/15 hover:bg-cyanAccent text-cyanAccent hover:text-background border border-cyanAccent/40 font-mono text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer text-center whitespace-nowrap shadow-[0_0_12px_rgba(6,182,212,0.1)]"
                >
                    ASK AI
                </button>
            </div>
        </article>
    `;
}

let predictionsAiModalCloseTimer = null;

window.openPredictionsAiSlateModal = function() {
    const modal = document.getElementById('predictions-ai-slate-modal');
    const backdrop = document.getElementById('predictions-ai-slate-backdrop');
    const panel = document.getElementById('predictions-ai-slate-panel');
    if (!modal || !backdrop || !panel) return;

    if (predictionsAiModalCloseTimer) {
        clearTimeout(predictionsAiModalCloseTimer);
        predictionsAiModalCloseTimer = null;
    }

    modal.classList.remove('hidden', 'pointer-events-none');
    modal.classList.add('flex');

    requestAnimationFrame(() => {
        backdrop.classList.remove('opacity-0');
        backdrop.classList.add('opacity-100');
        panel.classList.remove('opacity-0', 'scale-95', 'translate-y-4');
        panel.classList.add('opacity-100', 'scale-100', 'translate-y-0');
    });
};

window.closePredictionsAiSlateModal = function() {
    const modal = document.getElementById('predictions-ai-slate-modal');
    const backdrop = document.getElementById('predictions-ai-slate-backdrop');
    const panel = document.getElementById('predictions-ai-slate-panel');
    if (!modal || modal.classList.contains('hidden')) return;

    if (backdrop) {
        backdrop.classList.remove('opacity-100');
        backdrop.classList.add('opacity-0');
    }
    if (panel) {
        panel.classList.remove('opacity-100', 'scale-100', 'translate-y-0');
        panel.classList.add('opacity-0', 'scale-95', 'translate-y-4');
    }

    if (predictionsAiModalCloseTimer) clearTimeout(predictionsAiModalCloseTimer);
    predictionsAiModalCloseTimer = setTimeout(() => {
        modal.classList.add('hidden', 'pointer-events-none');
        modal.classList.remove('flex');
        predictionsAiModalCloseTimer = null;
    }, 300);
};

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        const modal = document.getElementById('predictions-ai-slate-modal');
        if (modal && !modal.classList.contains('hidden')) {
            window.closePredictionsAiSlateModal();
        }
    }
});

function renderPredictionsAiSignalsSection(signals) {
    const section = document.getElementById('predictions-ai-signals-section');
    const modalGrid = document.getElementById('predictions-ai-slate-grid');
    const modalCount = document.getElementById('predictions-ai-modal-count');
    if (!section) return;

    const list = Array.isArray(signals) ? signals : [];

    if (modalCount) {
        modalCount.textContent = `${list.length} ACTIVE`;
    }

    if (list.length === 0) {
        section.innerHTML = `
            <div data-predictions-ai-empty="true" class="bg-[#0b1120]/85 backdrop-blur-md border border-white/10 rounded-2xl px-4 py-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg">
                <div class="flex items-center gap-2.5 min-w-0">
                    <span class="w-2 h-2 rounded-full bg-purpleAccent/80 animate-pulse shadow-[0_0_8px_rgba(168,85,247,0.85)] shrink-0"></span>
                    <span class="font-mono text-[11px] font-bold text-slate-300 uppercase tracking-widest">
                        NO OPEN TERMINAL AI EVENT SIGNALS RIGHT NOW &mdash; <span class="text-purpleAccent">NEXT SCAN PENDING</span>
                    </span>
                </div>
                <a href="ledger.html" class="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/5 hover:bg-purpleAccent/15 border border-white/15 hover:border-purpleAccent/50 text-slate-200 hover:text-purpleAccent font-mono text-[10px] font-black uppercase tracking-widest transition-all no-underline">
                    <span>View Verified Record &rarr;</span>
                </a>
            </div>
        `;
        if (modalGrid) {
            modalGrid.innerHTML = `
                <div class="col-span-full py-12 text-center">
                    <p class="font-mono text-xs text-slate-400 uppercase tracking-widest">No open Terminal AI event signals at this moment.</p>
                </div>
            `;
        }
        return;
    }

    const signalWord = list.length === 1 ? 'SIGNAL' : 'SIGNALS';

    section.innerHTML = `
        <div data-predictions-ai-banner="true" class="predictions-ai-banner-glow p-[1px] rounded-2xl w-full">
            <div class="bg-[#070d1b]/95 backdrop-blur-xl rounded-[15px] px-4 py-3 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                <div class="flex flex-wrap items-center gap-2.5 min-w-0">
                    <span class="w-2 h-2 rounded-full bg-purpleAccent animate-pulse shadow-[0_0_10px_rgba(168,85,247,0.95)] shrink-0"></span>
                    <span class="font-heading text-[13px] sm:text-sm font-black uppercase tracking-wider sm:tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-purpleAccent via-white to-cyanAccent">
                        TERMINAL AI // EVENT SIGNALS
                    </span>
                    <span data-predictions-ai-banner-count="true" class="shrink-0 px-2.5 py-0.5 rounded-full bg-purpleAccent/15 border border-purpleAccent/45 text-purpleAccent font-mono text-[10px] font-black uppercase tracking-widest tabular-nums">
                        ${list.length} LIVE ${signalWord} READY
                    </span>
                </div>

                <div class="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                        type="button"
                        data-open-predictions-ai-slate="true"
                        onclick="window.openPredictionsAiSlateModal()"
                        class="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-purpleAccent to-cyanAccent hover:from-white hover:to-cyanAccent text-background font-mono text-[11px] font-black uppercase tracking-widest shadow-[0_0_20px_rgba(168,85,247,0.35)] hover:shadow-[0_0_28px_rgba(6,182,212,0.5)] transition-all cursor-pointer whitespace-nowrap"
                    >
                        <span>&#9889; OPEN AI SIGNALS</span>
                    </button>
                    <a
                        href="ledger.html"
                        class="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-purpleAccent/15 border border-white/15 hover:border-purpleAccent/50 text-slate-200 hover:text-purpleAccent font-mono text-[10px] font-black uppercase tracking-widest transition-all no-underline whitespace-nowrap"
                    >
                        <span>View Verified Record &rarr;</span>
                    </a>
                </div>
            </div>
        </div>
    `;

    if (modalGrid) {
        modalGrid.innerHTML = list.map((signal, idx) => renderPredictionAiSignalCardHtml(signal, idx)).join('');
    }
}

window.askAiAboutPredictionSignal = function(signalIdx) {
    const signal = window.predictionsAiSignalsList[signalIdx];
    if (!signal) return;
    const prompt = buildPredictionAskAiPrompt(signal);
    if (typeof window.closePredictionsAiSlateModal === 'function') {
        window.closePredictionsAiSlateModal();
    }
    if (typeof window.openTerminalAIWithPrompt === 'function') {
        window.openTerminalAIWithPrompt(prompt);
    } else {
        window.location.href = `terminal-ai.html?q=${encodeURIComponent(prompt)}`;
    }
};

window.logPredictionAiSignalToTracker = async function(signalIdx, btnEl) {
    const signal = window.predictionsAiSignalsList[signalIdx];
    if (!signal) return;

    const activeDb = window.db || (typeof db !== 'undefined' ? db : null);
    if (!activeDb || !activeDb.auth) {
        showPredictionsAiToast('Database client unavailable — refresh and try again.', false);
        return;
    }

    let resolvedEmail = (typeof userEmail === 'string' && userEmail) ? userEmail : '';
    if (!resolvedEmail) {
        try {
            const { data: { session } } = await activeDb.auth.getSession();
            resolvedEmail = session?.user?.email || '';
            if (resolvedEmail) userEmail = resolvedEmail;
        } catch (_e) {}
    }

    if (!resolvedEmail) {
        showPredictionsAiToast('Sign in to save Event Signals to your Tracker.', false);
        if (typeof window.openAuthModal === 'function') {
            window.openAuthModal('signin');
        } else {
            window.location.href = 'login.html';
        }
        return;
    }

    const originalText = btnEl ? btnEl.innerHTML : '+ LOG TO TRACKER';
    if (btnEl) {
        btnEl.disabled = true;
        btnEl.textContent = 'SAVING...';
    }

    try {
        const liveDb = window.db || activeDb;
        const payload = buildPredictionTrackerPayload(signal, resolvedEmail);
        const { error } = await liveDb.from('user_tracker_ledger').insert([payload]);
        if (error) throw error;

        trackedPredictionSignalKeys.add(getPredictionSignalKey(signal));
        if (signal.source_id && signal.pick_side) {
            trackedPredictionSignalKeys.add(`src:${String(signal.source_id).trim()}|${String(signal.pick_side).trim()}`);
        }

        if (btnEl) {
            btnEl.innerHTML = '&#10003; TRACKED';
            btnEl.disabled = true;
            btnEl.className = 'py-2 px-2.5 rounded-xl border font-mono text-[10px] font-black uppercase tracking-wider transition-all text-center whitespace-nowrap bg-emerald-500/20 border-emerald-500/50 text-emerald-400 cursor-default';
        }
        showPredictionsAiToast(`✓ Tracked ${signal.pick_side} ($100) — Event Tracker synced`, true);
    } catch (err) {
        console.error('Prediction Tracker Insert Error:', err);
        if (btnEl) {
            btnEl.disabled = false;
            btnEl.innerHTML = originalText;
        }
        showPredictionsAiToast(err.message || 'Unable to log signal to tracker.', false);
    }
};

window.fetchPredictionsAiSignals = async function() {
    const section = document.getElementById('predictions-ai-signals-section');
    if (!section) return;

    try {
        const activeDb = window.db || (typeof db !== 'undefined' ? db : null);
        if (!activeDb) {
            renderPredictionsAiSignalsSection([]);
            return;
        }

        let resolvedEmail = (typeof userEmail === 'string' && userEmail) ? userEmail : '';
        if (activeDb.auth && typeof activeDb.auth.getSession === 'function') {
            try {
                const { data: { session } } = await activeDb.auth.getSession();
                if (session?.user?.email) {
                    resolvedEmail = session.user.email;
                    userEmail = resolvedEmail;
                }
            } catch (_e) {}
        }

        const liveDb = window.db || activeDb;
        const { data, error } = await liveDb
            .from('verified_system_ledger')
            .select('*')
            .eq('vertical', 'predictions')
            .eq('status', 'OPEN')
            .order('created_at', { ascending: false });

        if (error) throw error;

        const signals = Array.isArray(data) ? data : [];

        if (resolvedEmail && signals.length > 0) {
            try {
                const { data: trackedRows } = await liveDb
                    .from('user_tracker_ledger')
                    .select('source_id,pick_side')
                    .eq('user_email', resolvedEmail)
                    .eq('vertical', 'predictions')
                    .eq('status', 'OPEN');
                if (Array.isArray(trackedRows)) {
                    trackedRows.forEach((tr) => {
                        if (tr && tr.source_id && tr.pick_side) {
                            trackedPredictionSignalKeys.add(`src:${String(tr.source_id).trim()}|${String(tr.pick_side).trim()}`);
                        }
                    });
                }
            } catch (_e) {}
        }

        window.predictionsAiSignalsList = signals;
        renderPredictionsAiSignalsSection(signals);
    } catch (err) {
        console.error('Predictions AI Signals Fetch Error:', err);
        window.predictionsAiSignalsList = [];
        renderPredictionsAiSignalsSection([]);
    }
};

window.addEventListener('DOMContentLoaded', () => {
    window.fetchPredictionsAiSignals();
    setInterval(window.fetchPredictionsAiSignals, 120000);
});

