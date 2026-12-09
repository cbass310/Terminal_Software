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

// --- 2. AUTHENTICATION & BOUNCER ---
async function checkAccess() {
    try {
        if (typeof db === 'undefined') {
            setTimeout(checkAccess, 500);
            return;
        }

        const { data: { session }, error } = await db.auth.getSession();
        if (error || !session) {
            window.location.replace('login.html');
        } else {
            userEmail = session.user.email;
            fetchUserData();
        }
    } catch (e) {
        injectUIError("Authentication verification failed.");
    }
}

async function fetchUserData() {
    try {
        const { data, error } = await db.from('client_keys').select('*').eq('email', userEmail).single();
        if (!error && data && data.tier) {
            userAccessTier = data.tier.toLowerCase();
        } else {
            userAccessTier = "none";
        }

        const mainView = document.getElementById('view-pred-main');
        const lockedView = document.getElementById('view-locked');

        if (userAccessTier === 'none') {
            if (mainView) mainView.classList.add('hidden');
            if (lockedView) lockedView.classList.remove('hidden');
        } else {
            if (mainView) mainView.classList.remove('hidden');
            if (lockedView) lockedView.classList.add('hidden');

            await fetchPredictionMarkets(false);
            if (dataPollingInterval) clearInterval(dataPollingInterval);
            // Silent 60-second real-time auto-polling that preserves search & category filters
            dataPollingInterval = setInterval(() => fetchPredictionMarkets(true), 60000);
        }
    } catch (e) {
        injectUIError("Failed to verify user access tier.");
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
                            <div class="flex items-center justify-between gap-3 mb-2">
                                <div class="flex items-baseline gap-1.5 min-w-0">
                                    <span class="font-mono text-[10px] font-black text-emerald-400 uppercase tracking-wider shrink-0">${yesLabel}</span>
                                    <span class="font-impact text-xl text-white tracking-wider shrink-0">${yesPct}%</span>
                                    <span class="font-mono text-[10px] font-bold text-emerald-400/80 shrink-0">(${yesMult})</span>
                                </div>
                                <div class="flex items-baseline justify-end gap-1.5 min-w-0">
                                    <span class="font-mono text-[10px] font-bold text-rose-400/80 shrink-0">(${noMult})</span>
                                    <span class="font-impact text-xl text-slate-200 tracking-wider shrink-0">${noPct}%</span>
                                    <span class="font-mono text-[10px] font-black text-rose-400 uppercase tracking-wider shrink-0">${noLabel}</span>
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

                    <!-- Action Row: [ LOG EDGE ] | [ ASK AI ] | [ TRADE ↗ ] -->
                    <div class="mt-auto pt-3 border-t border-white/5 relative z-10 grid grid-cols-3 gap-2">
                        <button onclick="logPredictionEdge(this, '${safeString(ticker)}', '${safeString(title)}', '${safeString(sector)}', '${safeString(odds)}', '${safeString(endDate)}')" class="bg-[#a855f7]/10 hover:bg-[#a855f7] text-[#a855f7] hover:text-void border border-[#a855f7]/30 hover:border-transparent rounded-xl py-2 px-2 transition-all duration-300 text-[9px] sm:text-[10px] font-mono font-bold uppercase tracking-wider cursor-pointer whitespace-nowrap">
                            [ LOG EDGE ]
                        </button>
                        <button onclick="if(window.openTerminalAIWithPrompt) window.openTerminalAIWithPrompt('${safeString(aiPrompt)}');" class="bg-cyanAccent/10 hover:bg-cyanAccent/25 text-cyanAccent border border-cyanAccent/30 hover:border-cyanAccent rounded-xl py-2 px-2 transition-all duration-300 text-[9px] sm:text-[10px] font-mono font-bold uppercase tracking-wider cursor-pointer whitespace-nowrap shadow-[0_0_10px_rgba(6,182,212,0.1)]">
                            [ ASK AI ]
                        </button>
                        <a href="${KALSHI_AFFILIATE_URL}" target="_blank" rel="noopener noreferrer" class="flex items-center justify-center bg-white/5 hover:bg-white/15 text-slate-200 hover:text-white border border-white/10 hover:border-white/30 rounded-xl py-2 px-2 transition-all duration-300 text-[9px] sm:text-[10px] font-mono font-bold uppercase tracking-wider whitespace-nowrap no-underline">
                            TRADE ↗
                        </a>
                    </div>
                </div>
            `;

            // Preserve inline Kraken Pro affiliate card every 5th slot
            if ((index + 1) % 5 === 0 && index !== filteredMarkets.length - 1) {
                feedHtml += `
                    <div class="bg-void border border-white/10 rounded-2xl p-3 sm:p-4 hover:border-purpleAccent/30 transition-all duration-300 shadow-xl group relative overflow-hidden w-full flex flex-col justify-center min-h-[220px]">
                        <div class="absolute top-2 right-3 text-[8px] font-mono text-purpleAccent/50 uppercase tracking-widest flex items-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-purpleAccent animate-pulse"></span> SPONSORED</div>
                        <div class="ad-terminal-bracket w-full flex-grow flex items-center justify-center border border-white/5 mt-5 rounded bg-[#000000]">
                            <a href="https://proinvite.kraken.com/9f1e/54blhvv4" target="_blank" class="flex flex-col justify-between w-full h-full bg-black border border-purpleAccent/40 hover:border-purpleAccent transition-all p-5 group cursor-pointer no-underline block">
                                <div>
                                    <div class="text-purpleAccent font-mono text-[10px] uppercase tracking-widest mb-2 opacity-80">&gt; INSTITUTIONAL LIQUIDITY</div>
                                    <div class="text-white font-mono text-xl font-bold tracking-tight leading-tight group-hover:text-gray-200 transition-colors">TRADE ON KRAKEN PRO</div>
                                </div>
                                <div class="mt-4 text-purpleAccent font-mono text-xs group-hover:translate-x-1 transition-transform">
                                    ACCESS EXCHANGE -&gt;
                                </div>
                            </a>
                        </div>
                    </div>
                `;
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
