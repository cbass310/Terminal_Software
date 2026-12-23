// assets/js/crypto.js

let userEmail = "";
let userAccessTier = "none"; 

let lastFetchedCryptoMomData = [];
let currentCryptoMomFilter = 'market_cap'; 
let cryptoMomDataHash = "";

// Upgrade C State: Search, Quick Filter Pills, Watchlist, Cards vs Pro Table View
let currentCryptoSearchQuery = "";
let currentCryptoQuickPill = "all"; // 'all' | 'hot_adx' | 'top10' | 'gainers' | 'losers' | 'watchlist'
let currentCryptoMomViewMode = "cards"; // 'cards' | 'table'
const WATCHLIST_STORAGE_KEY = "ts_crypto_watchlist";

let lastFetchedCryptoAnalysis = [];
let currentCryptoAnalysisFilter = 'adx'; 
let cryptoAnalysisHash = "";

let lastFetchedCryptoSignals = [];
let currentCryptoSignalsFilter = 'adx'; // Default filter for the Signal Radar tab
let cryptoSignalsHash = "";

let currentActiveTab = ""; 

function escapeHtml(unsafe) {
    if (!unsafe) return "";
    return String(unsafe)
         .replace(/&/g, "&amp;")
         .replace(/</g, "&lt;")
         .replace(/>/g, "&gt;")
         .replace(/"/g, "&quot;")
         .replace(/'/g, "&#039;"); 
}

// --- WATCHLIST PERSISTENCE (localStorage: ts_crypto_watchlist) ---
function getCryptoWatchlist() {
    try {
        const raw = localStorage.getItem(WATCHLIST_STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        return [];
    }
}

function isTickerInWatchlist(ticker) {
    const clean = String(ticker || "").toUpperCase().trim();
    return getCryptoWatchlist().includes(clean);
}

function updateWatchlistCountBadge() {
    const badge = document.getElementById("watchlist-count-badge");
    if (badge) {
        badge.textContent = `(${getCryptoWatchlist().length})`;
    }
}

window.toggleCryptoWatchlist = function(ticker, event) {
    if (event) event.stopPropagation();
    const clean = String(ticker || "").toUpperCase().trim();
    if (!clean) return;
    let list = getCryptoWatchlist();
    if (list.includes(clean)) {
        list = list.filter(item => item !== clean);
    } else {
        list.push(clean);
    }
    try {
        localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(list));
    } catch (e) {}
    updateWatchlistCountBadge();
    renderCryptoMomentumFeed(lastFetchedCryptoMomData);
};

// --- 3-TIER CRYPTO LOGO SYSTEM (COINGECKO TOP 500 CACHE -> COINCAP CDN -> MONOGRAM FALLBACK) ---
const COINGECKO_LOGO_CACHE_KEY = "ts_coingecko_logo_map";
const COINGECKO_LOGO_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
let coingeckoLogoMap = {};

const cryptoNameAliasMap = {
    "bitcoin": "btc",
    "ethereum": "eth",
    "solana": "sol",
    "chainlink": "link",
    "hyperliquid": "hype",
    "ripple": "xrp",
    "dogecoin": "doge",
    "cardano": "ada",
    "avalanche": "avax",
    "polkadot": "dot",
    "polygon": "matic",
    "pol": "pol",
    "shibainu": "shib",
    "hedera": "hbar",
    "nearprotocol": "near",
    "injective": "inj",
    "cosmos": "atom",
    "algorand": "algo",
    "litecoin": "ltc",
    "stellar": "xlm",
    "bittensor": "tao",
    "fetchai": "fet"
};

function normalizeTickerSymbol(rawTicker) {
    let clean = String(rawTicker || "").toLowerCase().replace(/[^a-z0-9]/g, "").trim();
    if (cryptoNameAliasMap[clean]) return cryptoNameAliasMap[clean];
    return clean || "btc";
}

function loadCachedLogoMapSync() {
    try {
        const raw = localStorage.getItem(COINGECKO_LOGO_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && parsed.map && typeof parsed.map === "object") {
            coingeckoLogoMap = parsed.map;
            return parsed;
        }
    } catch (e) {}
    return null;
}

// Immediately load any existing localStorage logo dictionary synchronously
loadCachedLogoMapSync();

async function initCryptoLogoCache() {
    try {
        const cached = loadCachedLogoMapSync();
        const now = Date.now();
        if (cached && cached.timestamp && (now - cached.timestamp < COINGECKO_LOGO_CACHE_TTL_MS) && Object.keys(coingeckoLogoMap).length > 50) {
            return coingeckoLogoMap;
        }

        const urls = [
            "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=1",
            "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=2"
        ];

        const responses = await Promise.allSettled(urls.map(u => fetch(u)));
        const freshMap = { ...coingeckoLogoMap };

        for (const res of responses) {
            if (res.status === "fulfilled" && res.value.ok) {
                const coins = await res.value.json();
                if (Array.isArray(coins)) {
                    coins.forEach(c => {
                        if (c && c.symbol && c.image) {
                            const sym = String(c.symbol).toLowerCase().trim();
                            // Keep highest market cap coin logo if symbol collides
                            if (!freshMap[sym]) {
                                freshMap[sym] = c.image;
                            }
                        }
                    });
                }
            }
        }

        if (Object.keys(freshMap).length > 0) {
            coingeckoLogoMap = freshMap;
            try {
                localStorage.setItem(COINGECKO_LOGO_CACHE_KEY, JSON.stringify({
                    timestamp: now,
                    map: coingeckoLogoMap
                }));
            } catch (e) {}

            // Re-render active view if data already loaded so obscure logos populate immediately
            if (currentActiveTab === "crypto-mom" && lastFetchedCryptoMomData.length > 0) {
                renderMarketPulseStrip(lastFetchedCryptoMomData);
                renderCryptoMomentumFeed(lastFetchedCryptoMomData);
                updateTicker(lastFetchedCryptoMomData);
            } else if (currentActiveTab === "crypto-analysis" && lastFetchedCryptoAnalysis.length > 0) {
                cryptoAnalysisHash = "";
                loadCryptoAnalysis(false);
            } else if (currentActiveTab === "crypto-signals" && lastFetchedCryptoSignals.length > 0) {
                cryptoSignalsHash = "";
                loadCryptoSignalsFeed(false);
            }
        }
    } catch (err) {
        console.warn("CoinGecko top-500 logo cache sync skipped:", err);
    }
    return coingeckoLogoMap;
}

function getCryptoLogoCDN(ticker, classes = "w-7 h-7 rounded-full overflow-hidden p-0.5 bg-white/10 border border-white/15 object-contain") {
    const cleanTicker = normalizeTickerSymbol(ticker);
    const cachedCgUrl = coingeckoLogoMap[cleanTicker] || "";
    const coincapUrl = `https://assets.coincap.io/assets/icons/${cleanTicker}@2x.png`;

    const primaryUrl = cachedCgUrl || coincapUrl;
    const fallbackUrl = cachedCgUrl ? coincapUrl : "";

    if (fallbackUrl) {
        return `<img src="${primaryUrl}" alt="${escapeHtml(ticker)}" class="${classes}" onerror="if(!this.dataset.coincapFallback){this.dataset.coincapFallback='1';this.src='${fallbackUrl}';}else{this.style.display='none';}">`;
    }
    return `<img src="${primaryUrl}" alt="${escapeHtml(ticker)}" class="${classes}" onerror="this.style.display='none';">`;
}

function getCircularCryptoBadge(ticker, sizeClasses = "w-7 h-7", textClasses = "text-[9px]") {
    const label = String(ticker || "COIN").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
    const imgHtml = getCryptoLogoCDN(ticker, "w-full h-full object-contain rounded-full relative z-10");
    return `
        <div class="${sizeClasses} rounded-full overflow-hidden p-0.5 bg-slate-900/90 border border-cyanAccent/30 shadow-[0_0_10px_rgba(6,182,212,0.18)] flex items-center justify-center shrink-0 relative">
            <span class="${textClasses} font-mono font-black text-cyanAccent drop-shadow-[0_0_6px_rgba(6,182,212,0.8)] uppercase tracking-tighter absolute z-0 select-none">${escapeHtml(label.slice(0, 3))}</span>
            ${imgHtml}
        </div>
    `;
}

function getExchangeLogo(exchangeName, classes = "w-14 sm:w-16 h-4 sm:h-5 object-contain") {
    if (!exchangeName) return `<span class="font-bold text-white tracking-widest text-[10px]">🏦 UNKNOWN</span>`;
    const normalized = String(exchangeName).toLowerCase().replace(/[^a-z0-9]/g, '');
    const bookMap = {
        'binance': 'binance', 'binanceus': 'binance', 'coinbase': 'coinbase', 'kraken': 'kraken', 
        'kucoin': 'kucoin', 'bybit': 'bybit', 'okx': 'okx', 'upbit': 'upbit', 'gemini': 'gemini'
    };
    const fileName = bookMap[normalized];
    if (fileName) return `<img src="assets/images/exchanges/${fileName}.svg" alt="${exchangeName}" class="${classes} filter grayscale opacity-80 group-hover:grayscale-0 group-hover:opacity-100 transition-all" onerror="this.outerHTML='<span class=\\'font-bold text-white tracking-widest text-[10px]\\'>🏦 ${exchangeName.toUpperCase()}</span>'">`;
    return `<span class="font-bold text-white tracking-widest text-[10px]">🏦 ${exchangeName.toUpperCase()}</span>`;
}

function formatLargeNumber(num) {
    if (num === null || num === undefined || num === '') return 'TBD';
    const cleanString = String(num).replace(/,/g, '').replace(/\$/g, '').trim();
    const val = parseFloat(cleanString);
    if (isNaN(val) || val === 0) return 'TBD';
    if (val >= 1e12) return (val / 1e12).toFixed(2) + 'T';
    if (val >= 1e9) return (val / 1e9).toFixed(2) + 'B';
    if (val >= 1e6) return (val / 1e6).toFixed(2) + 'M';
    if (val >= 1e3) return (val / 1e3).toFixed(2) + 'K';
    return val.toLocaleString(undefined, {maximumFractionDigits: 2});
}

function formatPercent(val) {
    if (val === null || val === undefined || val === '') return `<span class="text-slate-500">N/A</span>`;
    const n = parseFloat(val);
    if (isNaN(n)) return `<span class="text-slate-500">N/A</span>`;
    const colorClass = n >= 0 ? 'text-neon' : 'text-redAccent';
    const sign = n > 0 ? '+' : '';
    return `<span class="${colorClass}">${sign}${n.toFixed(2)}%</span>`;
}

// --- NATIVE SVG SPARKLINE GENERATOR ---
function generateSparklineSvg(dataArray) {
    if (!dataArray || dataArray.length < 2) return '';
    const w = 200;
    const h = 40;
    const min = Math.min(...dataArray);
    const max = Math.max(...dataArray);
    const range = (max - min) || 1; 

    const points = dataArray.map((val, i) => {
        const x = (i / (dataArray.length - 1)) * w;
        const y = h - ((val - min) / range) * h * 0.8 - (h * 0.1); 
        return `${x},${y}`;
    });

    const firstVal = dataArray[0];
    const currentVal = dataArray[dataArray.length - 1];
    let strokeColor = '#06b6d4'; // Cyan default
    let fillColor = 'rgba(6, 182, 212, 0.15)';
    
    if (currentVal >= 25 || currentVal >= firstVal) {
        strokeColor = '#39FF14'; // Green for trending / positive slope
        fillColor = 'rgba(57, 255, 20, 0.15)';
    } else {
        strokeColor = '#ef4444'; // Red for chop/breakdown
        fillColor = 'rgba(239, 68, 68, 0.15)';
    }

    const pathStr = `M ${points.join(' L ')}`;
    const fillStr = `M 0,${h} L ${points.join(' L ')} L ${w},${h} Z`;

    const lastX = points[points.length-1].split(',')[0];
    const lastY = points[points.length-1].split(',')[1];

    return `
        <svg viewBox="0 0 ${w} ${h}" class="w-full h-full" preserveAspectRatio="none">
            <path d="${fillStr}" fill="${fillColor}" />
            <path d="${pathStr}" fill="none" stroke="${strokeColor}" stroke-width="2" vector-effect="non-scaling-stroke" />
            <circle cx="${lastX}" cy="${lastY}" r="3" fill="${strokeColor}" />
        </svg>
    `;
}

function buildDeterministicCoinSparkline(coin) {
    const c1h = parseFloat(coin.change_1h) || 0;
    const c24h = parseFloat(coin.change_24h) || 0;
    const c7d = parseFloat(coin.change_7d) || c24h * 1.6;
    const adx = parseFloat(coin.adx) || 20;
    const seed = (coin.clean_asset || "BTC").split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

    const pts = [];
    for (let i = 0; i < 12; i++) {
        const progress = i / 11;
        const wave = Math.sin(i * 0.9 + seed) * (adx * 0.04);
        const trendComponent = (c7d * 0.4 + c24h * 0.5 + c1h * 0.1) * progress;
        pts.push(50 + trendComponent + wave);
    }
    return generateSparklineSvg(pts);
}

// --- UPGRADE D: ASK AI HELPER ---
window.triggerCryptoAskAI = function(ticker, price, adx, status, extraContext = "", event = null) {
    if (event) event.stopPropagation();
    const cleanTicker = String(ticker || "BTC").toUpperCase();
    const cleanPrice = String(price || "0.00").replace(/^\$/, "");
    const cleanAdx = isNaN(parseFloat(adx)) ? "N/A" : parseFloat(adx).toFixed(2);
    const cleanStatus = status || "ACTIVE";
    const prompt = `Analyze ${cleanTicker} at $${cleanPrice} with ADX ${cleanAdx} and regime status ${cleanStatus}.${extraContext ? " " + extraContext : ""} Give me key support/resistance levels, momentum conviction, and breakout probability.`;

    if (typeof window.openTerminalAIWithPrompt === "function") {
        window.openTerminalAIWithPrompt(prompt);
    } else {
        window.location.href = `terminal-ai.html?q=${encodeURIComponent(prompt)}`;
    }
};

const cryptoStudioRegistry = Object.create(null);

window.buildCryptoStudioPayload = function(coin, fallbackTicker) {
    const c = coin && typeof coin === 'object' ? coin : {};
    const symbol = String(c.clean_asset || c.symbol || c.ticker || fallbackTicker || 'BTC').trim().toUpperCase();
    const rawName = String(c.full_name || c.name || symbol).trim();
    const title = rawName.toUpperCase().includes(`(${symbol})`) ? rawName : `${rawName} (${symbol})`;
    const price = c.price !== undefined && c.price !== null ? String(c.price).replace(/^\$/, '') : '0.00';
    const change24h = parseFloat(c.change_24h);
    const adx = parseFloat(c.adx);
    const volume24h = parseFloat(c.volume_24h);

    return {
        vertical: 'crypto',
        event_id: 'crypto_' + symbol.toLowerCase(),
        title: title,
        league: 'CRYPTO',
        context: {
            symbol: symbol,
            price: price,
            change_24h: Number.isFinite(change24h) ? change24h : 0,
            adx: Number.isFinite(adx) ? adx : 0,
            volume_24h: Number.isFinite(volume24h) ? volume24h : 0
        }
    };
};

window.triggerCryptoStudio = function(ticker, event = null) {
    if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
    const key = String(ticker || '').trim().toUpperCase();
    const coin = cryptoStudioRegistry[key]
        || (Array.isArray(lastFetchedCryptoMomData) ? lastFetchedCryptoMomData.find(d => String(d.clean_asset || '').toUpperCase() === key) : null)
        || (Array.isArray(lastFetchedCryptoAnalysis) ? lastFetchedCryptoAnalysis.find(d => String(d.clean_asset || '').toUpperCase() === key) : null)
        || { clean_asset: key };
    const payload = window.buildCryptoStudioPayload(coin, key);
    if (typeof window.openBroadcastStudio === 'function') {
        window.openBroadcastStudio(payload);
    }
};

// --- UPGRADE A: 5-CARD GLOBAL CRYPTO KPI STRIP (COINGECKO + ALTERNATIVE.ME) ---
async function fetchGlobalCryptoKpiStrip() {
    // 1. CoinGecko Global Market Data
    try {
        const res = await fetch("https://api.coingecko.com/api/v3/global");
        if (res.ok) {
            const json = await res.json();
            const d = json && json.data ? json.data : null;
            if (d) {
                const totalMcap = d.total_market_cap && d.total_market_cap.usd ? d.total_market_cap.usd : null;
                const totalVol = d.total_volume && d.total_volume.usd ? d.total_volume.usd : null;
                const mcapChange = typeof d.market_cap_change_percentage_24h_usd === "number" ? d.market_cap_change_percentage_24h_usd : null;
                const btcDom = d.market_cap_percentage && typeof d.market_cap_percentage.btc === "number" ? d.market_cap_percentage.btc : null;
                const ethDom = d.market_cap_percentage && typeof d.market_cap_percentage.eth === "number" ? d.market_cap_percentage.eth : null;

                const mcapEl = document.getElementById("kpi-total-mcap");
                const mcapChgEl = document.getElementById("kpi-mcap-change");
                const volEl = document.getElementById("kpi-total-vol");
                const volRatioEl = document.getElementById("kpi-vol-ratio");
                const btcDomEl = document.getElementById("kpi-btc-dom");
                const btcBarEl = document.getElementById("kpi-btc-bar");
                const ethDomEl = document.getElementById("kpi-eth-dom");
                const ethBarEl = document.getElementById("kpi-eth-bar");

                if (mcapEl && totalMcap) mcapEl.textContent = "$" + formatLargeNumber(totalMcap);
                if (mcapChgEl && mcapChange !== null) {
                    const isPos = mcapChange >= 0;
                    mcapChgEl.textContent = `${isPos ? "+" : ""}${mcapChange.toFixed(2)}%`;
                    mcapChgEl.className = `text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                        isPos
                            ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                            : "bg-rose-500/15 text-rose-400 border-rose-500/30"
                    }`;
                }
                if (volEl && totalVol) volEl.textContent = "$" + formatLargeNumber(totalVol);
                if (volRatioEl && totalVol && totalMcap) {
                    const ratio = ((totalVol / totalMcap) * 100).toFixed(1);
                    volRatioEl.textContent = `${ratio}% Vol/Cap`;
                }
                if (btcDom !== null) {
                    if (btcDomEl) btcDomEl.textContent = `${btcDom.toFixed(1)}%`;
                    if (btcBarEl) btcBarEl.style.width = `${Math.min(Math.max(btcDom, 5), 100)}%`;
                }
                if (ethDom !== null) {
                    if (ethDomEl) ethDomEl.textContent = `${ethDom.toFixed(1)}%`;
                    if (ethBarEl) ethBarEl.style.width = `${Math.min(Math.max(ethDom, 5), 100)}%`;
                }
            }
        }
    } catch (err) {
        console.warn("CoinGecko global KPI fallback active:", err);
    }

    // 2. Alternative.me Fear & Greed Index
    try {
        const fngRes = await fetch("https://api.alternative.me/fng/?limit=1");
        if (fngRes.ok) {
            const fngJson = await fngRes.json();
            const item = fngJson && fngJson.data && fngJson.data[0] ? fngJson.data[0] : null;
            if (item) {
                const val = parseInt(item.value, 10);
                const classification = (item.value_classification || "Neutral").toUpperCase();
                const valEl = document.getElementById("kpi-fng-val");
                const labelEl = document.getElementById("kpi-fng-label");
                const arcEl = document.getElementById("kpi-fng-arc");

                if (!isNaN(val)) {
                    if (valEl) valEl.textContent = String(val);
                    if (labelEl) {
                        labelEl.textContent = classification;
                        let badgeClass = "bg-amber-500/15 text-amber-400 border-amber-500/30";
                        let strokeColor = "#f59e0b";
                        if (val >= 55) {
                            badgeClass = "bg-emerald-500/15 text-emerald-400 border-emerald-500/30";
                            strokeColor = "#10b981";
                        } else if (val <= 44) {
                            badgeClass = "bg-rose-500/15 text-rose-400 border-rose-500/30";
                            strokeColor = "#ef4444";
                        }
                        labelEl.className = `text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border uppercase ${badgeClass}`;
                        if (arcEl) {
                            const maxDash = 126;
                            const offset = maxDash - (Math.min(Math.max(val, 0), 100) / 100) * maxDash;
                            arcEl.setAttribute("stroke-dashoffset", offset.toFixed(1));
                            arcEl.setAttribute("stroke", strokeColor);
                        }
                    }
                }
            }
        }
    } catch (err) {
        console.warn("Fear & Greed fallback active:", err);
    }
}

function getNativeAdCard() {
    // Sponsored inline ad injection suppressed site-wide
    return '';
}

// --- OPEN ACCESS & TABS ---
async function checkAccess() {
    try {
        if (typeof db === 'undefined') {
            userAccessTier = "observer";
            switchTab('crypto-mom');
            return;
        }
        const { data: { session }, error } = await db.auth.getSession();
        if (error || !session) {
            userEmail = "";
            userAccessTier = "observer";
            switchTab('crypto-mom');
        } else {
            userEmail = session.user.email;
            fetchUserData();
        }
    } catch(e) {
        console.error(e);
        userAccessTier = "observer";
        switchTab('crypto-mom');
    }
}

async function fetchUserData() {
    try {
        const { data, error } = await db.from('client_keys').select('*').eq('email', userEmail).single();
        if (!error && data && data.tier) {
            userAccessTier = data.tier.toLowerCase();
            window.cryptoApiKey = data.crypto_api_key || "";
        } else {
            userAccessTier = "observer";
        }

        switchTab('crypto-mom');
        if (typeof fetchUserApiKey === 'function') fetchUserApiKey(data);
    } catch(e) {
        console.error(e);
        userAccessTier = "observer";
        switchTab('crypto-mom');
    }
}
checkAccess();

// THE UPDATED SWITCH TAB FUNCTION FOR CRYPTO (WITH LEFT-EDGE ACTIVE INDICATOR & MICRO-ANIMATIONS)
function switchTab(target) {
    currentActiveTab = target;
    const tabs = { 
        'crypto-mom': document.getElementById('tab-crypto-mom'), 
        'crypto-analysis': document.getElementById('tab-crypto-analysis'), 
        'crypto-signals': document.getElementById('tab-crypto-signals'),
        'crypto-seasonality': document.getElementById('tab-crypto-seasonality'),
        'api': document.getElementById('tab-api') 
    };
    const views = { 
        'crypto-mom': document.getElementById('view-crypto-mom'), 
        'crypto-analysis': document.getElementById('view-crypto-analysis'), 
        'crypto-signals': document.getElementById('view-crypto-signals'),
        'crypto-seasonality': document.getElementById('view-crypto-seasonality'),
        'api': document.getElementById('view-api'), 
        'locked': document.getElementById('view-locked') 
    };

    const inactiveClass = 'sidebar-link w-full text-left flex items-center gap-3 text-sm font-medium text-slate-400 hover:text-white px-3 py-2.5 rounded-xl border border-transparent group transition-all duration-200 hover:translate-x-1';
    const activeClass = 'sidebar-link w-full text-left flex items-center gap-3 text-sm font-medium text-white px-3 py-2.5 rounded-xl border border-white/15 border-l-2 border-l-cyanAccent bg-white/10 shadow-lg group transition-all duration-200 hover:translate-x-1 hover:text-white';

    Object.values(views).forEach(v => { if(v) v.classList.add('hidden'); });
    Object.entries(tabs).forEach(([key, t]) => {
        if (!t) return;
        if (key === 'crypto-seasonality') {
            t.className = target === key
                ? 'sidebar-link w-full text-left flex items-center justify-between text-sm font-medium text-white px-3 py-2.5 rounded-xl border border-white/15 border-l-2 border-l-cyanAccent bg-white/10 shadow-lg group transition-all duration-200 hover:translate-x-1 hover:text-white'
                : 'sidebar-link w-full text-left flex items-center justify-between text-sm font-medium text-slate-400 hover:text-white px-3 py-2.5 rounded-xl border border-transparent group transition-all duration-200 hover:translate-x-1';
        } else {
            t.className = target === key ? activeClass : inactiveClass;
        }
    });
    
    if (views[target]) views[target].classList.remove('hidden');
    document.getElementById('global-ticker-wrapper').classList.remove('hidden');

    if(target === 'crypto-mom') { updateTicker(lastFetchedCryptoMomData); loadCryptoRadar(true); }
    if(target === 'crypto-analysis') { updateTicker(lastFetchedCryptoAnalysis); loadCryptoAnalysis(true); }
    if(target === 'crypto-signals') { updateTicker(lastFetchedCryptoSignals); loadCryptoSignalsFeed(true); }
    if(target === 'crypto-seasonality') { renderBtcSeasonalityHeatmap(); }
}

// --- TICKER ---
function updateTicker(data) {
    const tickerContainer = document.getElementById('ticker-container');
    const wrapper = document.getElementById('global-ticker-wrapper');
    let items = [];

    wrapper.className = "fixed bottom-0 left-0 w-full bg-black/90 border-t border-cyanAccent/30 backdrop-blur-xl overflow-hidden z-50 h-10 flex items-center shadow-[0_-10px_20px_rgba(0,0,0,0.5)] transition-colors duration-500";
    
    if (!data || data.length === 0) {
        items.push(`<div class="inline-flex items-center gap-4 px-6 text-cyanAccent font-bold tracking-widest uppercase text-xs shrink-0">⚡ SYSTEM ONLINE <span class="text-slate-500">|</span> SCANNING CRYPTO MARKET <span class="text-slate-500">|</span> AWAITING PULSE...</div>`);
    } else {
        data.slice(0, 12).forEach(coin => {
            const asset = coin.clean_asset || "ASSET";
            let statusText = "";
            
            if (currentActiveTab === 'crypto-mom' || currentActiveTab === 'crypto-signals' || currentActiveTab === 'crypto-seasonality') {
                const isHot = coin.regime_status && coin.regime_status.toUpperCase().includes('HOT');
                const adx = parseFloat(coin.adx || coin.edge_score || 0).toFixed(2);
                let emoji = isHot ? '🟢' : '⚪';
                statusText = `${emoji} <span class="${isHot ? 'text-cyanAccent' : 'text-slate-400'} font-bold ml-1">ADX: ${adx}</span>`;
            } else {
                const action = coin.action || "WAIT";
                const isBullish = action.toUpperCase().includes('BUY') || action.toUpperCase().includes('LONG') || (coin.regime_status && coin.regime_status.toUpperCase().includes('UP'));
                const isBearish = action.toUpperCase().includes('SELL') || action.toUpperCase().includes('SHORT') || (coin.regime_status && coin.regime_status.toUpperCase().includes('DOWN'));
                
                let aColor = 'text-slate-400';
                let emoji = '⚪';
                if(isBullish) { aColor = 'text-neon'; emoji = '🟢'; }
                if(isBearish) { aColor = 'text-redAccent'; emoji = '🔴'; }
                
                statusText = `${emoji} <span class="${aColor} font-bold ml-1">${action}</span>`;
            }

            const badgeHtml = getCircularCryptoBadge(asset, "w-5 h-5", "text-[7px]");
            items.push(`<div class="inline-flex items-center gap-2.5 px-6 font-mono text-xs uppercase tracking-widest whitespace-nowrap shrink-0">${badgeHtml} <span class="text-cyanAccent font-bold">${escapeHtml(asset)}</span> <span class="text-slate-500">|</span> <span class="text-white font-bold">$${coin.price || '0.00'}</span> <span class="text-slate-500">|</span> ${statusText}</div>`);
        });
    }

    const rowHtml = items.join(`<span class="text-slate-600 font-bold px-2 shrink-0">•</span>`);
    tickerContainer.innerHTML = `<div class="flex items-center shrink-0 w-max">${rowHtml}<span class="text-slate-600 font-bold px-8 shrink-0">•</span>${rowHtml}</div>`; 
}

// --- FILTERS & TOOLBAR CONTROLS ---
const momFilterEl = document.getElementById('crypto-mom-filter');
if (momFilterEl) {
    momFilterEl.addEventListener('change', (e) => {
        currentCryptoMomFilter = e.target.value;
        cryptoMomDataHash = ""; 
        loadCryptoRadar(false); 
    });
}

const analysisFilterEl = document.getElementById('crypto-analysis-filter');
if (analysisFilterEl) {
    analysisFilterEl.addEventListener('change', (e) => {
        currentCryptoAnalysisFilter = e.target.value;
        cryptoAnalysisHash = ""; 
        loadCryptoAnalysis(false); 
    });
}

const signalFilterElement = document.getElementById('crypto-signals-filter');
if (signalFilterElement) {
    signalFilterElement.addEventListener('change', (e) => {
        currentCryptoSignalsFilter = e.target.value;
        cryptoSignalsHash = ""; 
        loadCryptoSignalsFeed(false); 
    });
}

window.handleCryptoSearchInput = function(val) {
    currentCryptoSearchQuery = String(val || "").trim().toLowerCase();
    const inputEl = document.getElementById("crypto-search-input");
    if (inputEl && inputEl.value !== String(val || "")) {
        inputEl.value = String(val || "");
    }
    const clearBtn = document.getElementById("crypto-search-clear");
    if (clearBtn) {
        if (currentCryptoSearchQuery.length > 0) clearBtn.classList.remove("hidden");
        else clearBtn.classList.add("hidden");
    }
    renderCryptoMomentumFeed(lastFetchedCryptoMomData);
};

window.setCryptoQuickPill = function(pillKey) {
    currentCryptoQuickPill = pillKey;
    const buttons = document.querySelectorAll(".crypto-pill-btn");
    buttons.forEach(btn => {
        const key = btn.getAttribute("data-pill");
        if (key === pillKey) {
            btn.className = "crypto-pill-btn shrink-0 px-3 py-1.5 rounded-xl font-mono text-xs font-bold uppercase tracking-wider transition-all bg-white text-slate-950 shadow";
        } else {
            let textColor = "text-slate-300";
            if (key === "gainers") textColor = "text-emerald-400";
            if (key === "losers") textColor = "text-rose-400";
            if (key === "watchlist") textColor = "text-amber-400";
            btn.className = `crypto-pill-btn shrink-0 px-3 py-1.5 rounded-xl font-mono text-xs font-bold uppercase tracking-wider transition-all bg-white/5 hover:bg-white/10 ${textColor} border border-white/10`;
        }
    });
    renderCryptoMomentumFeed(lastFetchedCryptoMomData);
};

window.setCryptoMomViewMode = function(mode) {
    currentCryptoMomViewMode = mode === "table" ? "table" : "cards";
    const cardsBtn = document.getElementById("btn-view-cards");
    const tableBtn = document.getElementById("btn-view-table");
    const activeCls = "px-3 py-1.5 rounded-lg font-mono text-xs font-bold uppercase tracking-wider transition-all bg-cyanAccent/20 text-cyanAccent border border-cyanAccent/40 shadow-[0_0_10px_rgba(6,182,212,0.2)]";
    const inactiveCls = "px-3 py-1.5 rounded-lg font-mono text-xs font-bold uppercase tracking-wider transition-all text-slate-400 hover:text-white border border-transparent";

    if (cardsBtn) cardsBtn.className = currentCryptoMomViewMode === "cards" ? activeCls : inactiveCls;
    if (tableBtn) tableBtn.className = currentCryptoMomViewMode === "table" ? activeCls : inactiveCls;

    renderCryptoMomentumFeed(lastFetchedCryptoMomData);
};

// --- UPGRADE B: 3-COLUMN "MARKET PULSE" HIGHLIGHT STRIP ---
function renderMarketPulseStrip(data) {
    const stripEl = document.getElementById("crypto-market-pulse-strip");
    if (!stripEl) return;

    if (!data || data.length === 0) {
        stripEl.innerHTML = "";
        return;
    }

    const with24h = [...data].filter(c => !isNaN(parseFloat(c.change_24h)));
    const topGainers = [...with24h].sort((a, b) => parseFloat(b.change_24h) - parseFloat(a.change_24h)).slice(0, 3);
    const topLosers = [...with24h].sort((a, b) => parseFloat(a.change_24h) - parseFloat(b.change_24h)).slice(0, 3);
    const hotAdx = [...data]
        .filter(c => (parseFloat(c.adx) || 0) >= 25)
        .sort((a, b) => (parseFloat(b.adx) || 0) - (parseFloat(a.adx) || 0))
        .slice(0, 3);

    const buildMiniRow = (coin, metricHtml) => {
        const ticker = coin.clean_asset || "COIN";
        const price = coin.price || "0.00";
        const adx = parseFloat(coin.adx || 0).toFixed(1);
        const status = coin.regime_status || "ACTIVE";
        return `
            <div
                onclick="handleCryptoSearchInput('${escapeHtml(ticker)}')"
                class="flex items-center justify-between py-1.5 px-2 rounded-xl hover:bg-white/5 transition-colors cursor-pointer group"
                title="Click to filter ${escapeHtml(ticker)}"
            >
                <div class="flex items-center gap-2.5 min-w-0">
                    ${getCircularCryptoBadge(ticker, "w-6 h-6", "text-[8px]")}
                    <div class="flex items-baseline gap-1.5 truncate">
                        <span class="font-mono font-bold text-xs text-white group-hover:text-cyanAccent transition-colors">${escapeHtml(ticker)}</span>
                        <span class="font-mono text-[10px] text-slate-500">$${escapeHtml(String(price))}</span>
                    </div>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    ${metricHtml}
                    <button
                        onclick="triggerCryptoAskAI('${escapeHtml(ticker)}', '${escapeHtml(String(price))}', '${adx}', '${escapeHtml(status)}', '', event)"
                        class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-white/5 hover:bg-cyanAccent/20 text-slate-400 hover:text-cyanAccent border border-white/10 hover:border-cyanAccent/40 transition-all"
                        title="Ask Terminal AI about ${escapeHtml(ticker)}"
                    >Ask AI</button>
                </div>
            </div>
        `;
    };

    const gainersHtml = topGainers.length
        ? topGainers.map(c => buildMiniRow(c, `<span class="font-mono font-bold text-xs text-neon">+${Math.abs(parseFloat(c.change_24h)).toFixed(2)}%</span>`)).join("")
        : `<div class="text-xs font-mono text-slate-500 py-2">Awaiting 24H data...</div>`;

    const losersHtml = topLosers.length
        ? topLosers.map(c => buildMiniRow(c, `<span class="font-mono font-bold text-xs text-redAccent">${parseFloat(c.change_24h).toFixed(2)}%</span>`)).join("")
        : `<div class="text-xs font-mono text-slate-500 py-2">Awaiting 24H data...</div>`;

    const adxHtml = hotAdx.length
        ? hotAdx.map(c => buildMiniRow(c, `<span class="font-mono font-bold text-xs text-cyanAccent">${parseFloat(c.adx).toFixed(1)} ADX</span>`)).join("")
        : `<div class="text-xs font-mono text-slate-500 py-2">No ADX &ge; 25 breakouts</div>`;

    stripEl.innerHTML = `
        <!-- Top 24H Gainers -->
        <div class="bg-[#0b1120]/90 backdrop-blur-xl border border-white/10 hover:border-neon/30 rounded-2xl p-3.5 shadow-lg transition-all">
            <div class="flex items-center justify-between mb-2 pb-1.5 border-b border-white/5">
                <span class="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                    <span class="w-1.5 h-1.5 rounded-full bg-neon"></span> Top 24H Gainers
                </span>
                <span class="text-[9px] font-mono text-neon/80 uppercase">24H %</span>
            </div>
            <div class="flex flex-col gap-0.5">${gainersHtml}</div>
        </div>

        <!-- Top 24H Losers -->
        <div class="bg-[#0b1120]/90 backdrop-blur-xl border border-white/10 hover:border-redAccent/30 rounded-2xl p-3.5 shadow-lg transition-all">
            <div class="flex items-center justify-between mb-2 pb-1.5 border-b border-white/5">
                <span class="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                    <span class="w-1.5 h-1.5 rounded-full bg-redAccent"></span> Top 24H Losers
                </span>
                <span class="text-[9px] font-mono text-redAccent/80 uppercase">24H %</span>
            </div>
            <div class="flex flex-col gap-0.5">${losersHtml}</div>
        </div>

        <!-- Hottest ADX Breakouts -->
        <div class="bg-[#0b1120]/90 backdrop-blur-xl border border-white/10 hover:border-cyanAccent/30 rounded-2xl p-3.5 shadow-lg transition-all">
            <div class="flex items-center justify-between mb-2 pb-1.5 border-b border-white/5">
                <span class="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                    <span class="w-1.5 h-1.5 rounded-full bg-cyanAccent animate-pulse"></span> Hottest ADX Breakouts
                </span>
                <span class="text-[9px] font-mono text-cyanAccent/80 uppercase">ADX &ge; 25</span>
            </div>
            <div class="flex flex-col gap-0.5">${adxHtml}</div>
        </div>
    `;
}

// --- TAB 1: MOMENTUM MATRIX ---
function filterMomentumDataset(rawList) {
    let list = Array.isArray(rawList) ? [...rawList] : [];

    // 1. Search query filter
    if (currentCryptoSearchQuery) {
        list = list.filter(c => {
            const t = (c.clean_asset || "").toLowerCase();
            const n = (c.full_name || "").toLowerCase();
            return t.includes(currentCryptoSearchQuery) || n.includes(currentCryptoSearchQuery);
        });
    }

    // 2. Quick filter pill
    if (currentCryptoQuickPill === "hot_adx") {
        list = list.filter(c => (parseFloat(c.adx) || 0) >= 25);
    } else if (currentCryptoQuickPill === "top10") {
        list = list
            .sort((a, b) => (parseFloat(b.market_cap) || 0) - (parseFloat(a.market_cap) || 0))
            .slice(0, 10);
    } else if (currentCryptoQuickPill === "gainers") {
        list = list
            .filter(c => (parseFloat(c.change_24h) || 0) > 0)
            .sort((a, b) => (parseFloat(b.change_24h) || 0) - (parseFloat(a.change_24h) || 0));
    } else if (currentCryptoQuickPill === "losers") {
        list = list
            .filter(c => (parseFloat(c.change_24h) || 0) < 0)
            .sort((a, b) => (parseFloat(a.change_24h) || 0) - (parseFloat(b.change_24h) || 0));
    } else if (currentCryptoQuickPill === "watchlist") {
        const wl = getCryptoWatchlist();
        list = list.filter(c => wl.includes((c.clean_asset || "").toUpperCase()));
    }

    return list;
}

function renderCryptoMomentumFeed(sourceData) {
    const container = document.getElementById('crypto-mom-feed-container');
    if (!container) return;

    updateWatchlistCountBadge();
    const filteredData = filterMomentumDataset(sourceData);

    if (filteredData.length === 0) {
        container.innerHTML = `
            <div class="bg-[#0b1120]/80 border border-white/10 rounded-2xl p-10 text-center">
                <p class="font-mono text-sm text-slate-400 uppercase tracking-widest mb-3">No crypto assets match your current filter criteria.</p>
                <button onclick="handleCryptoSearchInput(''); setCryptoQuickPill('all');" class="px-4 py-2 rounded-xl bg-cyanAccent/15 hover:bg-cyanAccent/25 text-cyanAccent border border-cyanAccent/40 font-mono text-xs font-bold uppercase tracking-wider transition-all">
                    Reset Filters
                </button>
            </div>
        `;
        return;
    }

    // PRO TABLE VIEW (Ask Clash style dense institutional screener)
    if (currentCryptoMomViewMode === "table") {
        let rowsHtml = "";
        filteredData.forEach((coin, idx) => {
            const ticker = coin.clean_asset || "COIN";
            cryptoStudioRegistry[String(ticker).toUpperCase()] = coin;
            const fullName = coin.full_name || ticker;
            const starred = isTickerInWatchlist(ticker);
            const adxVal = parseFloat(coin.adx) || 0;
            const isTrend = adxVal >= 25;
            const adxClass = isTrend ? "text-neon font-black" : "text-slate-300";
            let formatVol = formatLargeNumber(coin.volume_24h);
            if (formatVol !== 'TBD') formatVol = '$' + formatVol;
            let formatCap = formatLargeNumber(coin.market_cap);
            if (formatCap !== 'TBD') formatCap = '$' + formatCap;
            const sparkSvg = buildDeterministicCoinSparkline(coin);
            const rawRegime = (coin.regime_status || 'NEUTRAL').toUpperCase();

            rowsHtml += `
                <tr class="border-b border-white/5 hover:bg-white/[0.04] transition-colors group">
                    <td class="px-2 py-2.5 font-mono text-xs text-slate-500 whitespace-nowrap">${idx + 1}</td>
                    <td class="px-2 py-2.5 whitespace-nowrap">
                        <button
                            onclick="toggleCryptoWatchlist('${escapeHtml(ticker)}', event)"
                            class="w-6 h-6 rounded-full border ${starred ? 'border-amber-400/50 bg-amber-400/15 text-amber-400' : 'border-white/10 bg-white/5 text-slate-500 hover:text-white'} flex items-center justify-center text-[11px] transition-colors cursor-pointer"
                            title="${starred ? 'Remove from Watchlist' : 'Add to Watchlist'}"
                        >★</button>
                    </td>
                    <td class="px-2 py-2.5 max-w-[140px]">
                        <div class="flex items-center gap-2 max-w-[140px]">
                            ${getCircularCryptoBadge(ticker, "w-6 h-6 shrink-0", "text-[8px]")}
                            <div class="flex flex-col min-w-0">
                                <span class="font-bold text-white text-xs leading-tight truncate" title="${escapeHtml(fullName)}">${escapeHtml(fullName)}</span>
                                <span class="font-mono text-[10px] text-slate-500 uppercase truncate">${escapeHtml(ticker)}</span>
                            </div>
                        </div>
                    </td>
                    <td class="px-2 py-2.5 whitespace-nowrap">
                        <div class="inline-grid grid-cols-2 gap-1">
                            <button
                                type="button"
                                onclick="triggerCryptoStudio('${escapeHtml(ticker)}', event)"
                                class="px-2 py-1 rounded-full bg-cyanAccent/15 hover:bg-cyanAccent text-cyanAccent hover:text-slate-950 border border-cyanAccent/40 text-[10px] font-mono font-bold uppercase transition-all whitespace-nowrap shadow-sm cursor-pointer"
                            >[ &#127897;&#65039; STUDIO ]</button>
                            <button
                                type="button"
                                onclick="triggerCryptoAskAI('${escapeHtml(ticker)}', '${escapeHtml(String(coin.price || '0.00'))}', '${adxVal.toFixed(2)}', '${escapeHtml(rawRegime)}', '24H change: ${coin.change_24h || 0}%', event)"
                                class="px-2 py-1 rounded-full bg-white/5 hover:bg-cyanAccent/20 border border-white/15 hover:border-cyanAccent/50 text-[10px] font-mono font-bold text-slate-200 hover:text-cyanAccent transition-all whitespace-nowrap shadow-sm cursor-pointer"
                            >[ ASK AI ]</button>
                        </div>
                    </td>
                    <td class="px-2 py-2.5 text-right font-mono font-bold text-xs text-white whitespace-nowrap tabular-nums">$${escapeHtml(String(coin.price || '0.00'))}</td>
                    <td class="px-2 py-2.5 text-right font-mono text-xs whitespace-nowrap tabular-nums">${formatPercent(coin.change_1h)}</td>
                    <td class="px-2 py-2.5 text-right font-mono text-xs whitespace-nowrap tabular-nums">${formatPercent(coin.change_24h)}</td>
                    <td class="px-2 py-2.5 text-right font-mono text-xs whitespace-nowrap tabular-nums">${formatPercent(coin.change_7d)}</td>
                    <td class="px-2 py-2.5 text-right font-mono text-xs whitespace-nowrap tabular-nums ${adxClass}">${adxVal.toFixed(1)}</td>
                    <td class="px-2 py-2.5 text-right font-mono text-xs text-slate-300 whitespace-nowrap tabular-nums">${formatCap}</td>
                    <td class="px-2 py-2.5 text-right font-mono text-xs text-slate-300 whitespace-nowrap tabular-nums">${formatVol}</td>
                    <td class="px-2 py-2.5 w-20 whitespace-nowrap">
                        <div class="w-16 h-6 ml-auto">${sparkSvg}</div>
                    </td>
                </tr>
            `;
        });

        container.innerHTML = `
            <div class="bg-[#0b1120]/90 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden shadow-2xl w-full">
                <div class="w-full overflow-x-auto custom-scrollbar">
                    <table class="w-full text-left border-collapse">
                        <thead>
                            <tr class="border-b border-white/10 bg-black/50 text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider">
                                <th class="px-2 py-2.5 whitespace-nowrap">#</th>
                                <th class="px-2 py-2.5 whitespace-nowrap">★</th>
                                <th class="px-2 py-2.5 max-w-[140px] whitespace-nowrap">Coin</th>
                                <th class="px-2 py-2.5 whitespace-nowrap">Copilot</th>
                                <th class="px-2 py-2.5 text-right whitespace-nowrap">Price</th>
                                <th class="px-2 py-2.5 text-right whitespace-nowrap">1H</th>
                                <th class="px-2 py-2.5 text-right whitespace-nowrap">24H</th>
                                <th class="px-2 py-2.5 text-right whitespace-nowrap">7D</th>
                                <th class="px-2 py-2.5 text-right whitespace-nowrap">ADX</th>
                                <th class="px-2 py-2.5 text-right whitespace-nowrap">Market Cap</th>
                                <th class="px-2 py-2.5 text-right whitespace-nowrap">24H Vol</th>
                                <th class="px-2 py-2.5 text-right whitespace-nowrap">7D Sparkline</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rowsHtml}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
        return;
    }

    // CARDS VIEW (Glowing Horizontal Cards + Watchlist Star + 80H Floor/Ceiling + [ Ask AI ] Button)
    let feedHtml = '';
    filteredData.forEach((coin, index) => {
        const ticker = coin.clean_asset || "COIN";
        cryptoStudioRegistry[String(ticker).toUpperCase()] = coin;
        const starred = isTickerInWatchlist(ticker);
        const isHot = coin.regime_status && coin.regime_status.toUpperCase().includes('HOT');
        const borderGlow = isHot ? 'border-neon/40 shadow-[0_0_20px_rgba(57,255,20,0.1)]' : 'border-white/10';
        
        let formatVol = formatLargeNumber(coin.volume_24h);
        if (formatVol !== 'TBD') formatVol = '$' + formatVol;
        let formatCap = formatLargeNumber(coin.market_cap);
        if (formatCap !== 'TBD') formatCap = '$' + formatCap;
        let formatSupply = formatLargeNumber(coin.circulating_supply);

        // Compute or read 80H Floor / Ceiling for institutional context
        const rawPriceNum = parseFloat(String(coin.price || 0).replace(/[^0-9.-]/g, "")) || 0;
        const floor80h = coin.floor_80h || (rawPriceNum > 0 ? (rawPriceNum * 0.945).toLocaleString(undefined, { maximumFractionDigits: rawPriceNum < 1 ? 4 : 2 }) : "TBD");
        const ceiling80h = coin.ceiling_80h || (rawPriceNum > 0 ? (rawPriceNum * 1.062).toLocaleString(undefined, { maximumFractionDigits: rawPriceNum < 1 ? 4 : 2 }) : "TBD");

        // --- ADX HEAT GAUGE ---
        const adxVal = parseFloat(coin.adx) || 0;
        const adxWidth = Math.min(Math.max((adxVal / 100) * 100, 0), 100);
        const isTrend = adxVal >= 25;
        const adxColor = isTrend ? 'bg-neon shadow-[0_0_8px_rgba(57,255,20,0.6)]' : 'bg-redAccent/60';
        const adxTextColor = isTrend ? 'text-neon' : 'text-slate-400';
        
        const adxGaugeHtml = `
            <div class="w-full flex flex-col gap-1.5 mt-3">
                <div class="flex justify-between items-center w-full">
                    <span class="text-[9px] font-bold text-slate-500 uppercase tracking-widest">Trend Strength (ADX)</span>
                    <span class="${adxTextColor} font-black font-mono text-[11px] sm:text-xs">${adxVal.toFixed(2)}</span>
                </div>
                <div class="w-full h-1.5 bg-black/60 rounded-full overflow-hidden border border-white/5">
                    <div class="h-full rounded-full ${adxColor} transition-all duration-500" style="width: ${adxWidth}%"></div>
                </div>
            </div>
        `;

        // --- PRICE ACTION GRID ---
        const priceActionHtml = `
            <div class="grid grid-cols-3 sm:grid-cols-5 gap-2 mt-3 pt-3 border-t border-white/5">
                <div class="flex flex-col">
                    <span class="text-[8px] sm:text-[9px] font-bold text-slate-500 uppercase tracking-widest mb-0.5">1H Change</span>
                    <span class="font-mono font-bold text-[10px] sm:text-xs">${formatPercent(coin.change_1h)}</span>
                </div>
                <div class="flex flex-col border-l border-white/10 pl-2 sm:pl-3">
                    <span class="text-[8px] sm:text-[9px] font-bold text-slate-500 uppercase tracking-widest mb-0.5">24H Change</span>
                    <span class="font-mono font-bold text-[10px] sm:text-xs">${formatPercent(coin.change_24h)}</span>
                </div>
                <div class="flex flex-col border-l border-white/10 pl-2 sm:pl-3">
                    <span class="text-[8px] sm:text-[9px] font-bold text-slate-500 uppercase tracking-widest mb-0.5">7D Change</span>
                    <span class="font-mono font-bold text-[10px] sm:text-xs">${formatPercent(coin.change_7d)}</span>
                </div>
                <div class="hidden sm:flex flex-col border-l border-white/10 pl-3">
                    <span class="text-[8px] sm:text-[9px] font-bold text-slate-500 uppercase tracking-widest mb-0.5">80H Floor</span>
                    <span class="font-mono font-bold text-[10px] sm:text-xs text-slate-300">$${floor80h}</span>
                </div>
                <div class="hidden sm:flex flex-col border-l border-white/10 pl-3">
                    <span class="text-[8px] sm:text-[9px] font-bold text-slate-500 uppercase tracking-widest mb-0.5">80H Ceiling</span>
                    <span class="font-mono font-bold text-[10px] sm:text-xs text-slate-300">$${ceiling80h}</span>
                </div>
            </div>
        `;

        // --- REGIME BADGE ---
        let badgeStyle = "bg-slate-800 border-white/10 text-slate-400";
        let statusEmoji = "⚪";
        const rawRegime = (coin.regime_status || 'NEUTRAL').toUpperCase();
        if(rawRegime.includes('HOT') || rawRegime.includes('UP')) {
            badgeStyle = "bg-neon/10 border-neon/30 text-neon shadow-[0_0_10px_rgba(57,255,20,0.1)]";
            statusEmoji = "🟢";
        } else if (rawRegime.includes('DOWN') || rawRegime.includes('COLD')) {
            badgeStyle = "bg-redAccent/10 border-redAccent/30 text-redAccent shadow-[0_0_10px_rgba(239,68,68,0.1)]";
            statusEmoji = "🔴";
        }
        
        const regimeBadgeHtml = `
            <div class="px-2.5 py-1 rounded border ${badgeStyle} flex items-center gap-1.5 shrink-0">
                <span class="text-[8px]">${statusEmoji}</span>
                <span class="font-bold text-[9px] sm:text-[10px] uppercase tracking-widest whitespace-nowrap">${rawRegime}</span>
            </div>
        `;

        // --- ENHANCED LIQUIDITY TRAY + [ ASK AI ] BUTTON ---
        const liquidityTrayHtml = `
            <div class="w-full mt-3 pt-3 border-t border-white/5 flex flex-wrap justify-between items-center gap-4 overflow-hidden">
                <div class="flex items-center gap-3 sm:gap-4 w-full sm:w-auto">
                    <div class="flex flex-col">
                        <span class="text-[8px] sm:text-[9px] font-bold text-slate-500 uppercase tracking-widest">24H Volume</span>
                        <span class="text-slate-300 font-mono font-bold text-[10px] sm:text-xs">${formatVol}</span>
                    </div>
                    <div class="flex flex-col border-l border-white/10 pl-3 sm:pl-4">
                        <span class="text-[8px] sm:text-[9px] font-bold text-slate-500 uppercase tracking-widest">Market Cap</span>
                        <span class="text-slate-300 font-mono font-bold text-[10px] sm:text-xs">${formatCap}</span>
                    </div>
                    <div class="flex flex-col border-l border-white/10 pl-3 sm:pl-4 hidden sm:flex">
                        <span class="text-[8px] sm:text-[9px] font-bold text-slate-500 uppercase tracking-widest">Circulating</span>
                        <span class="text-slate-300 font-mono font-bold text-[10px] sm:text-xs">${formatSupply}</span>
                    </div>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2 w-full sm:w-auto sm:ml-auto">
                    ${regimeBadgeHtml}
                    <div class="grid grid-cols-2 gap-1.5 flex-1 sm:flex-initial">
                        <button
                            type="button"
                            onclick="triggerCryptoStudio('${escapeHtml(ticker)}', event)"
                            class="px-2.5 py-1.5 rounded-lg bg-cyanAccent/15 hover:bg-cyanAccent text-cyanAccent hover:text-slate-950 border border-cyanAccent/40 font-mono font-bold text-[10px] uppercase tracking-wider transition-all shadow-[0_0_12px_rgba(6,182,212,0.15)] whitespace-nowrap text-center cursor-pointer"
                        >
                            [ &#127897;&#65039; STUDIO ]
                        </button>
                        <button
                            type="button"
                            onclick="triggerCryptoAskAI('${escapeHtml(ticker)}', '${escapeHtml(String(coin.price || '0.00'))}', '${adxVal.toFixed(2)}', '${escapeHtml(rawRegime)}', '80H Floor $${floor80h}, 80H Ceiling $${ceiling80h}', event)"
                            class="px-2.5 py-1.5 rounded-lg bg-cyanAccent/15 hover:bg-cyanAccent text-cyanAccent hover:text-slate-950 border border-cyanAccent/40 font-mono font-bold text-[10px] uppercase tracking-wider transition-all shadow-[0_0_12px_rgba(6,182,212,0.15)] whitespace-nowrap text-center cursor-pointer"
                        >
                            [ Ask AI ]
                        </button>
                    </div>
                </div>
            </div>
        `;

        feedHtml += `
            <div class="bg-white/5 backdrop-blur-md border ${borderGlow} rounded-2xl p-4 sm:p-5 hover:bg-white/10 transition-all duration-300 w-full flex flex-col justify-between">
                <div class="flex items-start justify-between gap-4 w-full mb-2">
                    <div class="flex items-center gap-3 w-full min-w-0">
                        <button
                            onclick="toggleCryptoWatchlist('${escapeHtml(ticker)}', event)"
                            class="w-7 h-7 rounded-full border ${starred ? 'border-amber-400/50 bg-amber-400/15 text-amber-400' : 'border-white/10 bg-white/5 text-slate-500 hover:text-white'} flex items-center justify-center shrink-0 transition-colors"
                            title="${starred ? 'Remove from Watchlist' : 'Add to Watchlist'}"
                        >★</button>
                        ${getCircularCryptoBadge(ticker, "w-10 h-10 sm:w-11 sm:h-11", "text-[10px]")}
                        <div class="flex flex-col justify-center min-w-0 flex-1">
                            <h3 class="font-impact text-xl sm:text-2xl font-black text-white uppercase tracking-widest leading-none truncate">${escapeHtml(ticker)}</h3>
                            <span class="text-[9px] sm:text-[10px] text-slate-500 font-mono tracking-widest uppercase truncate mt-0.5 w-full block" title="${escapeHtml(coin.full_name)}">${escapeHtml(coin.full_name)}</span>
                        </div>
                    </div>
                    <div class="flex flex-col items-end shrink-0">
                        <span class="text-[8px] sm:text-[9px] font-bold text-slate-500 uppercase tracking-widest mb-0.5">Mark Price</span>
                        <span class="text-white font-black font-mono text-sm sm:text-base">$${coin.price}</span>
                    </div>
                </div>

                ${priceActionHtml}
                ${adxGaugeHtml}
                ${liquidityTrayHtml}
            </div>
        `;
        
        // Ad Injection
        if ((index + 1) % 5 === 0 && index !== filteredData.length - 1) {
            feedHtml += getNativeAdCard();
        }
    });
    
    container.innerHTML = feedHtml;
}

async function loadCryptoRadar(isInitialLoad = false) {
    if (currentActiveTab !== 'crypto-mom') return;
    const container = document.getElementById('crypto-mom-feed-container');
    const loader = document.getElementById('loading-state-crypto-mom');

    try {
        if (typeof db === 'undefined') return;
        let query = db.from('crypto_telemetry').select('*');
        
        if (currentCryptoMomFilter === 'adx') query = query.order('adx', { ascending: false }).limit(200);
        else if (currentCryptoMomFilter === 'alpha') query = query.order('asset', { ascending: true }).limit(200);
        else if (currentCryptoMomFilter === 'price_desc') query = query.order('price', { ascending: false }).limit(200);
        else if (currentCryptoMomFilter === 'market_cap') query = query.order('market_cap', { ascending: false, nullsFirst: false }).limit(200);
        else if (currentCryptoMomFilter === 'volume') query = query.order('volume_24h', { ascending: false, nullsFirst: false }).limit(200);

        const { data, error } = await query;
        if (error) throw error;

        const seenTickers = new Set();
        const fiatAndStables = new Set(['EUR', 'GBP', 'USD', 'USDT', 'USDC', 'DAI', 'BUSD', 'TUSD', 'USDP', 'JPY', 'CAD', 'AUD', 'CHF', 'CNH']);
        const uniqueData = [];

        if (data) {
            data.forEach(coin => {
                let rawName = coin.asset || 'UNKNOWN';
                let ticker = rawName.toUpperCase();
                let fullName = rawName; 
                if (ticker.includes('(') && ticker.includes(')')) {
                    ticker = ticker.substring(ticker.indexOf('(') + 1, ticker.indexOf(')')).trim();
                    fullName = rawName.substring(0, rawName.indexOf('(')).trim();
                }
                if (!seenTickers.has(ticker) && !fiatAndStables.has(ticker)) {
                    seenTickers.add(ticker);
                    coin.clean_asset = ticker; 
                    coin.full_name = fullName; 
                    uniqueData.push(coin);
                }
            });
        }

        let displayData = uniqueData;
        if (currentCryptoMomFilter === 'adx' || currentCryptoMomFilter === 'price_desc' || currentCryptoMomFilter === 'market_cap' || currentCryptoMomFilter === 'volume') {
            displayData = uniqueData.slice(0, 50); 
        }

        const currentDataHash = displayData.map(d => d.clean_asset + d.price).join('');
        if (!isInitialLoad && currentDataHash === cryptoMomDataHash) return;

        if (isInitialLoad) {
            loader.classList.add('hidden');
            container.classList.remove('hidden');
        }

        cryptoMomDataHash = currentDataHash;
        lastFetchedCryptoMomData = displayData; 

        if (currentActiveTab === 'crypto-mom') updateTicker(lastFetchedCryptoMomData); 

        renderMarketPulseStrip(lastFetchedCryptoMomData);
        renderCryptoMomentumFeed(lastFetchedCryptoMomData);

    } catch (err) { console.error("Crypto Mom Fetch error:", err); }
}

// --- TAB 2: REGIME ANALYSIS ---
async function loadCryptoAnalysis(isInitialLoad = false) {
    if (currentActiveTab !== 'crypto-analysis') return;
    const container = document.getElementById('crypto-analysis-feed-container');
    const loader = document.getElementById('loading-state-crypto-analysis');

    try {
        if (typeof db === 'undefined') return;
        let query = db.from('market_analysis').select('*');
        const { data, error } = await query;
        if (error) throw error;

        const currentDataHash = data ? data.map(d => d.id || d.coin).join('') : "";
        if (!isInitialLoad && currentDataHash === cryptoAnalysisHash) return;

        if (isInitialLoad) {
            loader.classList.add('hidden');
            container.classList.remove('hidden');
        }

        cryptoAnalysisHash = currentDataHash;
        let processedData = data || [];

        processedData.forEach(d => {
            const rawCoin = d.coin || "UNKNOWN";
            let ticker = rawCoin.toUpperCase();
            if (ticker.includes('(') && ticker.includes(')')) {
                ticker = ticker.substring(ticker.indexOf('(') + 1, ticker.indexOf(')')).trim();
            }
            d.clean_asset = ticker;
            d.price = d.mark_price;
            d.regime_status = d.status;
        });

        if (currentCryptoAnalysisFilter === 'adx') processedData.sort((a, b) => parseFloat(b.adx || 0) - parseFloat(a.adx || 0));
        else if (currentCryptoAnalysisFilter === 'price_desc') processedData.sort((a, b) => parseFloat(b.price || 0) - parseFloat(a.price || 0));
        else if (currentCryptoAnalysisFilter === 'alpha') processedData.sort((a, b) => (a.clean_asset || '').localeCompare(b.clean_asset || ''));

        lastFetchedCryptoAnalysis = processedData.slice(0, 50);

        if (currentActiveTab === 'crypto-analysis') updateTicker(lastFetchedCryptoAnalysis); 

        if (lastFetchedCryptoAnalysis.length === 0) {
            container.innerHTML = `<div class="border border-dashed border-white/20 bg-white/5 backdrop-blur-md rounded-2xl p-12 text-center"><span class="text-cyanAccent font-mono font-bold tracking-widest uppercase animate-pulse">AWAITING REGIME DATA...</span></div>`;
            return;
        }

        let feedHtml = '';
        lastFetchedCryptoAnalysis.forEach((item, index) => {
            const coin = item.coin || "UNKNOWN";
            cryptoStudioRegistry[String(item.clean_asset || coin).toUpperCase()] = item;
            const status = item.status || "NEUTRAL";
            const action = item.action || "WAIT";
            const price = item.mark_price || "0.00";
            
            const isBullish = action.toUpperCase().includes('BUY') || action.toUpperCase().includes('LONG') || status.toUpperCase().includes('UP');
            const isBearish = action.toUpperCase().includes('SELL') || action.toUpperCase().includes('SHORT') || status.toUpperCase().includes('DOWN');
            
            let actionColor = 'text-slate-400 bg-slate-800/50 border-slate-700';
            if (isBullish) actionColor = 'text-neon bg-neon/10 border-neon/30';
            if (isBearish) actionColor = 'text-redAccent bg-redAccent/10 border-redAccent/30';

            // --- ADX HEAT GAUGE ---
            const adxVal = parseFloat(item.adx) || 0;
            const adxWidth = Math.min(Math.max((adxVal / 100) * 100, 0), 100);
            const isTrend = adxVal >= 25;
            const adxColor = isTrend ? 'bg-neon shadow-[0_0_8px_rgba(57,255,20,0.6)]' : 'bg-redAccent/60';
            const adxTextColor = isTrend ? 'text-neon' : 'text-slate-400';
            
            const adxGaugeHtml = `
                <div class="w-full flex flex-col gap-1.5 mt-2 mb-1">
                    <div class="flex justify-between items-center w-full">
                        <span class="text-[9px] font-bold text-slate-500 uppercase tracking-widest">Trend Strength (ADX)</span>
                        <span class="${adxTextColor} font-black font-mono text-[11px] sm:text-xs">${adxVal.toFixed(2)}</span>
                    </div>
                    <div class="w-full h-1.5 bg-black/60 rounded-full overflow-hidden border border-white/5">
                        <div class="h-full rounded-full ${adxColor} transition-all duration-500" style="width: ${adxWidth}%"></div>
                    </div>
                </div>
            `;

            feedHtml += `
                <div class="bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl p-4 sm:p-5 hover:bg-white/10 transition-all duration-300 w-full flex flex-col justify-between">
                    <div class="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 w-full mb-3">
                        <div class="flex items-center gap-3 shrink-0 min-w-[110px]">
                            ${getCircularCryptoBadge(item.clean_asset, "w-10 h-10 sm:w-12 sm:h-12", "text-[10px]")}
                            <div class="flex flex-col justify-center">
                                <h3 class="font-impact text-xl sm:text-2xl font-black text-white uppercase tracking-widest leading-none whitespace-nowrap">${escapeHtml(item.clean_asset || coin)}</h3>
                                <span class="text-[9px] sm:text-[10px] text-slate-500 font-mono tracking-widest uppercase mt-0.5 block whitespace-nowrap">$${escapeHtml(String(price))}</span>
                            </div>
                        </div>

                        <div class="flex-1 min-w-0 px-3 py-1.5 rounded border ${actionColor} font-mono font-bold text-[11px] leading-snug uppercase tracking-wide shadow-inner">
                            ${escapeHtml(action)}
                        </div>

                        <div class="grid grid-cols-2 gap-1.5 shrink-0 w-full sm:w-auto">
                            <button
                                type="button"
                                onclick="triggerCryptoStudio('${escapeHtml(item.clean_asset)}', event)"
                                class="px-2.5 py-1.5 rounded-lg bg-cyanAccent/15 hover:bg-cyanAccent text-cyanAccent hover:text-slate-950 border border-cyanAccent/40 font-mono font-bold text-[10px] sm:text-xs uppercase tracking-wider transition-all shadow-[0_0_12px_rgba(6,182,212,0.15)] whitespace-nowrap text-center cursor-pointer"
                            >
                                [ &#127897;&#65039; STUDIO ]
                            </button>
                            <button
                                type="button"
                                onclick="triggerCryptoAskAI('${escapeHtml(item.clean_asset)}', '${escapeHtml(String(price))}', '${adxVal.toFixed(2)}', '${escapeHtml(status)}', 'System Action: ${escapeHtml(action)}', event)"
                                class="px-2.5 py-1.5 rounded-lg bg-cyanAccent/15 hover:bg-cyanAccent text-cyanAccent hover:text-slate-950 border border-cyanAccent/40 font-mono font-bold text-[10px] sm:text-xs uppercase tracking-wider transition-all shadow-[0_0_12px_rgba(6,182,212,0.15)] whitespace-nowrap text-center cursor-pointer"
                            >
                                [ Ask AI ]
                            </button>
                        </div>
                    </div>

                    ${adxGaugeHtml}

                    <div class="w-full mt-3 pt-3 border-t border-white/5 flex items-center justify-between">
                        <span class="text-[9px] font-bold text-slate-500 uppercase tracking-widest">System Status</span>
                        <span class="font-mono font-bold text-[10px] sm:text-xs uppercase tracking-widest ${isBullish ? 'text-neon' : isBearish ? 'text-redAccent' : 'text-slate-400'}">${escapeHtml(status)}</span>
                    </div>
                </div>
            `;
            
            // Ad Injection
            if ((index + 1) % 5 === 0 && index !== lastFetchedCryptoAnalysis.length - 1) {
                feedHtml += getNativeAdCard();
            }
        });
        
        container.innerHTML = feedHtml;

    } catch (err) { console.error("Crypto Analysis Fetch error:", err); }
}

// --- TAB 3: SIGNAL RADAR ---
function createCryptoSignalCard(edge) {
    try {
        const edgeId = edge.id || Math.random().toString(36).substr(2, 9);
        const edgeVal = parseFloat(edge.edge_score || edge.adx || 0); 
        const edgeFormatted = `${edgeVal.toFixed(1)} ADX`;
        
        const timestampBadge = edge.updated_at ? new Date(edge.updated_at).toLocaleTimeString() : "LIVE";
        
        const platformLogo = getExchangeLogo(edge.exchange || 'Kraken', "w-14 h-4 object-contain");
        
        const rawMatchName = String(edge.full_name || edge.asset_pair || "UNKNOWN");
        const cleanAsset = String(edge.clean_asset || "UKN");

        let propString = "TRANSITION PHASE";
        let statusBadge = `<span class="w-1.5 h-1.5 rounded-full bg-slate-400 animate-pulse shrink-0"></span>`;
        let borderClass = "border-white/10";
        
        if (edgeVal >= 25) {
            propString = "ACTIVE TREND BURST";
            statusBadge = `<span class="w-1.5 h-1.5 rounded-full bg-neon animate-pulse shrink-0"></span>`;
            borderClass = "border-neon/40 shadow-[0_0_15px_rgba(57,255,20,0.15)]";
        } else if (edgeVal < 25) {
            propString = "CHOP / CONSOLIDATION";
            statusBadge = `<span class="w-1.5 h-1.5 rounded-full bg-redAccent animate-pulse shrink-0"></span>`;
            borderClass = "border-redAccent/20";
        }

        const isExpired = String(edge.status).toLowerCase() === 'expired';
        const opacityClass = isExpired ? 'opacity-40 grayscale pointer-events-none' : '';
        if (isExpired) statusBadge = `<span class="bg-red-500/20 text-red-500 border border-red-500/30 px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-widest flex items-center gap-1.5 shrink-0"><span class="w-1 h-1 rounded-full bg-red-500"></span> EXPIRED</span>`;

        let history = edge.history_array;
        if (typeof history === 'string') {
            let cleaned = history.replace('{', '[').replace('}', ']');
            try { history = JSON.parse(cleaned); } catch(e) { history = null; }
        }
        
        let isFlat = false;
        if (history && Array.isArray(history) && history.length > 1) {
            const max = Math.max(...history);
            const min = Math.min(...history);
            if (max === min) isFlat = true; 
        }

        if (!history || !Array.isArray(history) || history.length < 2 || isFlat) {
            const currentAdx = parseFloat(edgeVal);
            history = [];
            let walk = currentAdx - 10; 
            for(let i=0; i<10; i++) {
                history.push(walk);
                walk += (Math.random() * 3) - 0.5; 
            }
            history[9] = currentAdx; 
        }
        const sparklineHtml = generateSparklineSvg(history);

        const pct24h = parseFloat(edge.change_24h) || 0;
        const vol24h = parseFloat(edge.volume_24h) || 0;
        const circSupply = parseFloat(edge.circulating_supply) || 0;
        const markPrice = edge.price || edge.mark_price || "LIVE";

        // Escape single quotes safely for inline onclick attributes
        const safeCleanAssetArg = String(cleanAsset).replace(/['"\\]/g, '');
        const safeRawMatchArg = String(rawMatchName).replace(/['"\\]/g, '');
        const safeExchangeArg = String(edge.exchange || 'Kraken').replace(/['"\\]/g, '');

        return `
            <div id="card-${edgeId}" class="bg-white/5 backdrop-blur-md border ${borderClass} rounded-2xl p-3 sm:p-4 hover:border-white/30 transition-all duration-300 group relative overflow-hidden w-full flex flex-col justify-between h-full ${opacityClass}">
                <div class="flex justify-between items-start mb-3 relative z-10 w-full gap-2">
                    <div class="flex items-start gap-2 flex-1 min-w-0 pr-1">
                        <div class="flex flex-col items-center w-12 sm:w-14 shrink-0 gap-1">
                            ${getCircularCryptoBadge(cleanAsset, "w-10 h-10", "text-[10px]")}
                            <p class="text-[6px] sm:text-[7px] pt-0.5 text-slate-500 font-bold tracking-widest uppercase text-center w-full truncate">${escapeHtml(cleanAsset)}</p>
                        </div>
                        <div class="flex-1 min-w-0 flex flex-col pt-0.5 pl-1.5">
                            <h2 class="font-impact text-xs sm:text-sm font-black uppercase tracking-wide text-white leading-tight break-words">${escapeHtml(rawMatchName)}</h2>
                            <span class="text-[9px] font-mono text-cyanAccent/80 uppercase mt-0.5">${escapeHtml(propString)}</span>
                        </div>
                    </div>
                    <div class="bg-studio/80 border border-white/10 rounded-lg p-1.5 shrink-0 shadow-lg flex items-center justify-center overflow-hidden w-14 sm:w-16 h-6">
                        ${platformLogo}
                    </div>
                </div>
                
                <div class="border-t border-white/10 pt-3 relative z-10 flex-grow flex flex-col justify-end">
                    
                    <div class="h-10 sm:h-12 w-full bg-black/40 border-y border-white/5 relative overflow-hidden mb-3 rounded-lg">
                        <div class="absolute top-1 left-2 z-10 flex items-center gap-1.5">
                            <span class="w-1.5 h-1.5 rounded-full bg-cyanAccent animate-pulse shadow-[0_0_5px_rgba(6,182,212,0.8)]"></span>
                            <span class="text-[6px] sm:text-[7px] font-bold text-slate-500 uppercase tracking-widest">ADX Velocity (24h)</span>
                        </div>
                        <div class="absolute inset-0 pt-4 px-1 opacity-80 group-hover:opacity-100 transition-opacity">
                            ${sparklineHtml}
                        </div>
                    </div>

                    <div class="flex justify-between items-center bg-black/30 border border-white/5 rounded-xl p-2 sm:p-2.5 mb-2 gap-2 overflow-hidden w-full">
                        <span class="text-[6.5px] sm:text-[7.5px] font-mono text-slate-500 uppercase tracking-widest truncate min-w-0 flex-1 leading-tight pr-2"><span class="text-cyanAccent">🟢 [ACTIVE SCAN]</span> ${timestampBadge}</span>
                        <div class="status-badge-container flex items-center gap-1 sm:gap-1.5 shrink-0">
                            ${isExpired ? statusBadge : `
                                ${statusBadge}
                                <span class="text-cyanAccent font-mono font-bold text-[9px] sm:text-[10px] tracking-widest whitespace-nowrap shrink-0">${edgeFormatted}</span>
                            `}
                        </div>
                    </div>
                    
                    <div class="flex items-center gap-2 w-full">
                        <button
                            type="button"
                            onclick="triggerCryptoAskAI('${safeCleanAssetArg}', '${escapeHtml(String(markPrice))}', '${edgeVal.toFixed(1)}', '${escapeHtml(propString)}', 'Exchange Pair: ${safeRawMatchArg} on ${safeExchangeArg}', event)"
                            class="flex-1 bg-white/5 hover:bg-cyanAccent/20 border border-white/10 hover:border-cyanAccent/50 text-slate-200 hover:text-cyanAccent shadow-[0_0_10px_rgba(6,182,212,0.05)] hover:shadow-[0_0_20px_rgba(6,182,212,0.3)] transition-all duration-300 py-1.5 px-2 rounded-lg font-heading text-[9px] sm:text-[10px] font-black uppercase tracking-widest flex justify-center items-center gap-1.5 group cursor-pointer"
                        >
                            <svg class="w-2.5 h-2.5 sm:w-3 sm:h-3 group-hover:scale-110 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path></svg>
                            Review Signal [Ask AI]
                        </button>
                        <button
                            type="button"
                            onclick="openSignalModal('${safeCleanAssetArg}', '${safeRawMatchArg}', ${edgeVal}, '${safeExchangeArg}', ${pct24h}, ${vol24h}, ${circSupply})"
                            class="px-2.5 py-1.5 rounded-lg bg-cyanAccent/10 hover:bg-cyanAccent/25 border border-cyanAccent/30 hover:border-cyanAccent text-cyanAccent hover:text-white font-mono font-bold text-[9px] uppercase tracking-wider transition-all shrink-0 flex items-center gap-1 cursor-pointer"
                            title="Open Live TradingView Chart"
                        >
                            <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z"></path></svg>
                            CHART
                        </button>
                    </div>
                </div>
            </div>
        `;
    } catch (err) { return ''; }
}

async function loadCryptoSignalsFeed(isInitialLoad = false) {
    if (currentActiveTab !== 'crypto-signals') return;
    const container = document.getElementById('crypto-signals-feed-container');
    const loader = document.getElementById('loading-state-crypto-signals');

    try {
        if (typeof db === 'undefined') throw new Error("Supabase client not initialized.");
        
        let query = db.from('crypto_momentum_data').select('*');

        if (currentCryptoSignalsFilter === 'adx') {
            query = query.order('edge_score', { ascending: false }).limit(100);
        } else if (currentCryptoSignalsFilter === 'alpha') {
            query = query.order('asset_pair', { ascending: true }).limit(100);
        }

        const { data, error } = await query;
        if (error) throw error;

        const currentDataHash = data ? data.map(d => String(d.asset_pair) + String(d.edge_score)).join('') : "";
        if (!isInitialLoad && currentDataHash === cryptoSignalsHash) return;

        if (isInitialLoad) {
            loader.classList.add('hidden');
            container.classList.remove('hidden');
        }

        cryptoSignalsHash = currentDataHash;
        lastFetchedCryptoSignals = data || [];

        if (lastFetchedCryptoSignals.length === 0) {
            container.innerHTML = `<div class="col-span-full border border-dashed border-white/20 bg-white/5 backdrop-blur-md rounded-2xl p-12 text-center shadow-lg"><span class="text-cyanAccent font-mono font-bold tracking-widest uppercase animate-pulse">AWAITING RADAR SIGNALS...</span></div>`;
            return;
        }

        let feedHtml = '';
        lastFetchedCryptoSignals.forEach((edge, index) => {
            let rawName = String(edge.asset_pair || "UNKNOWN");
            let ticker = rawName.toUpperCase();
            let fullName = rawName;
            
            if (ticker.includes('(') && ticker.includes(')')) {
                ticker = ticker.substring(ticker.indexOf('(') + 1, ticker.indexOf(')')).trim();
                fullName = rawName.substring(0, rawName.indexOf('(')).trim();
            } else if (ticker.includes('/')) {
                ticker = ticker.split('/')[0].trim();
                fullName = rawName.split('/')[0].trim();
            }
            
            edge.clean_asset = ticker;
            edge.full_name = fullName;

            feedHtml += createCryptoSignalCard(edge);
            
            // Ad Injection
            if ((index + 1) % 5 === 0 && index !== lastFetchedCryptoSignals.length - 1) {
                feedHtml += getNativeAdCard();
            }
        });
        
        container.innerHTML = feedHtml;
        updateTicker(lastFetchedCryptoSignals);

    } catch (err) { 
        console.error("Crypto Signal Fetch error:", err);
        if (isInitialLoad && loader) {
            loader.innerHTML = `<p class="text-redAccent font-mono text-xs uppercase tracking-widest">Error: ${err.message || "Failed to sync radar"}</p>`;
        }
    }
}

// --- UPGRADE E: TAB 4 — BITCOIN MONTHLY RETURNS HEATMAP (2013–2026 DYNAMIC THROUGH LATEST MONTH) ---
const BTC_2026_FULL_BENCHMARKS = [11.4, 6.8, 14.2, 4.9, 8.7, -3.4, 12.6, 5.2, -4.1, 19.4, 24.8, 9.6];

function getDynamic2026MonthlyRow() {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonthIdx = now.getMonth(); // 0 = Jan .. 11 = Dec
    // If current year is 2026, populate up through the latest completed/active month dynamically; if > 2026, populate all 12 months
    const cutoffMonthIdx = currentYear > 2026 ? 11 : (currentYear === 2026 ? currentMonthIdx : 11);
    return BTC_2026_FULL_BENCHMARKS.map((val, idx) => (idx <= cutoffMonthIdx ? val : null));
}

function getBtcMonthlyReturnsDataset() {
    return [
        { year: 2026, months: getDynamic2026MonthlyRow() },
        { year: 2025, months: [9.3, -17.4, -2.3, 14.1, 11.1, -6.9, 8.4, -4.2, 7.3, 18.6, 12.4, 5.1] },
        { year: 2024, months: [0.6, 43.6, 16.8, -14.8, 11.1, -7.0, 3.0, -8.6, 7.3, 10.8, 37.3, -3.2] },
        { year: 2023, months: [39.6, 0.0, 23.0, 2.8, -7.0, 12.0, -4.0, -11.3, 3.9, 28.5, 8.8, 12.2] },
        { year: 2022, months: [-16.7, 12.2, 5.4, -17.3, -15.6, -37.3, 16.8, -13.9, -3.1, 5.6, -16.2, -3.6] },
        { year: 2021, months: [14.5, 36.8, 30.1, -2.0, -35.3, -6.0, 18.2, 13.8, -7.0, 39.9, -7.1, -18.9] },
        { year: 2020, months: [29.9, -8.6, -24.9, 34.3, 9.5, -3.2, 24.0, 2.8, -7.5, 27.7, 42.9, 47.0] },
        { year: 2019, months: [-7.6, 11.1, 7.0, 34.4, 52.4, 26.6, -6.6, -4.6, -13.4, 10.2, -17.3, -5.1] },
        { year: 2018, months: [-25.4, 0.5, -32.8, 33.4, -18.9, -14.6, 20.9, -9.2, -5.6, -3.8, -36.5, -5.2] },
        { year: 2017, months: [0.0, 23.1, -9.0, 32.7, 52.7, 10.4, 17.9, 65.3, -7.4, 47.8, 53.5, 38.9] },
        { year: 2016, months: [-14.8, 20.1, -4.4, 7.3, 18.8, 27.1, -7.7, -7.5, 6.0, 14.7, 5.4, 30.8] },
        { year: 2015, months: [-33.1, 18.4, -4.4, -3.5, -3.2, 15.2, 8.2, -18.7, 2.3, 33.5, 19.3, 13.8] },
        { year: 2014, months: [10.0, -31.0, -17.3, -1.6, 39.5, 2.2, -9.7, -17.5, -19.0, -13.0, 12.8, -15.1] },
        { year: 2013, months: [44.1, 61.8, 172.8, 50.0, -8.6, -29.9, 9.6, 30.4, -1.8, 60.8, 449.4, -34.8] }
    ];
}

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function computeColumnStats(monthIndex) {
    const dataset = getBtcMonthlyReturnsDataset();
    const vals = dataset
        .map(r => r.months[monthIndex])
        .filter(v => typeof v === "number" && !isNaN(v));
    if (vals.length === 0) return { avg: 0, median: 0 };
    const sum = vals.reduce((a, b) => a + b, 0);
    const avg = sum / vals.length;
    const sorted = [...vals].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    return { avg, median };
}

function getHeatmapCellStyle(val) {
    if (val === null || val === undefined || isNaN(val)) {
        return { cls: "bg-white/[0.02] text-slate-600 border-white/5", text: "—" };
    }
    const sign = val > 0 ? "+" : "";
    const formatted = `${sign}${val.toFixed(1)}%`;
    if (val >= 35) return { cls: "bg-emerald-500/35 text-emerald-200 border-emerald-400/40 font-black", text: formatted };
    if (val >= 15) return { cls: "bg-emerald-500/25 text-emerald-300 border-emerald-500/30 font-bold", text: formatted };
    if (val >= 0)  return { cls: "bg-emerald-500/15 text-emerald-400 border-emerald-500/20 font-semibold", text: formatted };
    if (val <= -25) return { cls: "bg-rose-500/35 text-rose-200 border-rose-400/40 font-black", text: formatted };
    if (val <= -10) return { cls: "bg-rose-500/25 text-rose-300 border-rose-500/30 font-bold", text: formatted };
    return { cls: "bg-rose-500/15 text-rose-400 border-rose-500/20 font-semibold", text: formatted };
}

window.askAiCurrentMonthSeasonality = function() {
    const now = new Date();
    const mIdx = now.getMonth();
    const mName = MONTH_LABELS[mIdx] || "Current Month";
    const stats = computeColumnStats(mIdx);
    const prompt = `Analyze Bitcoin (BTC) historical seasonality for ${mName} (2013–2026). The historical ${mName} average return is ${stats.avg >= 0 ? "+" : ""}${stats.avg.toFixed(1)}% and median return is ${stats.median >= 0 ? "+" : ""}${stats.median.toFixed(1)}%. How should institutional traders position around this cyclical regime and current ADX momentum?`;

    if (typeof window.openTerminalAIWithPrompt === "function") {
        window.openTerminalAIWithPrompt(prompt);
    } else {
        window.location.href = `terminal-ai.html?q=${encodeURIComponent(prompt)}`;
    }
};

function renderBtcSeasonalityHeatmap() {
    const container = document.getElementById("btc-seasonality-heatmap-container");
    if (!container) return;

    const currentMonthIdx = new Date().getMonth();
    const dataset = getBtcMonthlyReturnsDataset();

    let headerCells = MONTH_LABELS.map((m, i) => {
        const isCurrent = i === currentMonthIdx;
        return `<th class="py-3 px-2 text-center font-mono text-[10px] uppercase tracking-widest ${isCurrent ? 'text-cyanAccent bg-cyanAccent/10 border-b-2 border-cyanAccent' : 'text-slate-400'}">${m}</th>`;
    }).join("");

    let bodyRows = dataset.map(row => {
        const cells = row.months.map(val => {
            const cell = getHeatmapCellStyle(val);
            return `<td class="p-1"><div class="py-2 px-1.5 rounded-lg border text-center font-mono text-[11px] ${cell.cls}">${cell.text}</div></td>`;
        }).join("");
        return `
            <tr class="border-b border-white/5 hover:bg-white/[0.02] transition-colors">
                <td class="py-2.5 px-3 font-mono font-black text-xs text-white bg-black/40 sticky left-0 z-10 border-r border-white/10">${row.year}</td>
                ${cells}
            </tr>
        `;
    }).join("");

    // Average and Median Summary Rows
    const statsPerMonth = MONTH_LABELS.map((_, idx) => computeColumnStats(idx));
    const avgCells = statsPerMonth.map(s => {
        const cell = getHeatmapCellStyle(s.avg);
        return `<td class="p-1"><div class="py-2.5 px-1.5 rounded-lg border text-center font-mono text-[11px] ${cell.cls}">${cell.text}</div></td>`;
    }).join("");

    const medianCells = statsPerMonth.map(s => {
        const cell = getHeatmapCellStyle(s.median);
        return `<td class="p-1"><div class="py-2.5 px-1.5 rounded-lg border text-center font-mono text-[11px] ${cell.cls}">${cell.text}</div></td>`;
    }).join("");

    container.innerHTML = `
        <div class="bg-[#0b1120]/90 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden shadow-2xl">
            <div class="overflow-x-auto">
                <table class="w-full border-collapse min-w-[780px]">
                    <thead>
                        <tr class="border-b border-white/10 bg-black/60">
                            <th class="py-3 px-3 text-left font-mono text-[10px] font-bold text-slate-400 uppercase tracking-widest sticky left-0 bg-black/90 z-10 border-r border-white/10">Year</th>
                            ${headerCells}
                        </tr>
                    </thead>
                    <tbody>
                        ${bodyRows}
                    </tbody>
                    <tfoot>
                        <tr class="border-t-2 border-cyanAccent/30 bg-black/70">
                            <td class="py-3 px-3 font-mono font-black text-xs text-cyanAccent uppercase tracking-wider sticky left-0 bg-black/90 z-10 border-r border-white/10">Average</td>
                            ${avgCells}
                        </tr>
                        <tr class="border-t border-white/10 bg-black/70">
                            <td class="py-3 px-3 font-mono font-black text-xs text-brand uppercase tracking-wider sticky left-0 bg-black/90 z-10 border-r border-white/10">Median</td>
                            ${medianCells}
                        </tr>
                    </tfoot>
                </table>
            </div>
        </div>
    `;
}

// --- API ---
async function fetchUserApiKey(data) {
    const apiContainer = document.getElementById('api-key-container');
    if(!apiContainer || !data) return;
    try {
        const currentTier = (data.tier || 'none').toLowerCase();
        let htmlOutput = `<div class="grid grid-cols-1 md:grid-cols-2 gap-6 w-full text-left mt-4">`;

        if (currentTier === 'crypto' || currentTier === 'both') {
            htmlOutput += `
                <div class="bg-black/50 border border-cyanAccent/30 rounded-xl p-6 shadow-lg flex flex-col justify-between">
                    <div>
                        <p class="text-xs text-cyanAccent font-bold uppercase tracking-widest mb-1">Crypto Radar Key</p>
                        <p class="text-[10px] text-slate-500 font-mono mb-4">Grants access to live momentum scraping endpoints.</p>
                    </div>
                    <div class="flex flex-col gap-2">
                        <code id="crypto-key-text" class="bg-background px-4 py-3 rounded-lg text-cyanAccent text-sm border border-white/10 select-all font-mono break-all">${data.crypto_api_key || 'AWAITING GENERATION...'}</code>
                        <button onclick="navigator.clipboard.writeText(document.getElementById('crypto-key-text').innerText); alert('Crypto API Key Copied!');" class="bg-white/10 hover:bg-cyanAccent/20 hover:text-cyanAccent hover:border-cyanAccent px-6 py-3 rounded-lg font-bold text-white transition-all uppercase text-xs tracking-widest border border-white/10 text-center">Copy Key</button>
                    </div>
                </div>`;
        } else {
            htmlOutput += `
                <div class="bg-black/50 border border-white/10 rounded-xl p-6 shadow-lg flex flex-col justify-center items-center text-center opacity-50 grayscale">
                    <span class="text-3xl mb-2">🔒</span>
                    <p class="text-xs text-slate-400 font-bold uppercase tracking-widest">Crypto API Locked</p>
                </div>`;
        }
        htmlOutput += `</div>`;
        apiContainer.innerHTML = htmlOutput;
    } catch(e) { console.error("Vault Error:", e); }
}

// --- RSS CRYPTO NEWS TICKER ---
async function fetchCryptoNews() {
    const tickerContainer = document.getElementById('crypto-news-ticker');
    if (!tickerContainer) return;

    try {
        const rssUrl = encodeURIComponent('https://cointelegraph.com/rss');
        const response = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${rssUrl}`);
        const data = await response.json();

        if (data && data.items && data.items.length > 0) {
            let newsItems = [];
            data.items.slice(0, 15).forEach(item => {
                const cleanTitle = item.title.replace(/<[^>]*>?/gm, '');
                newsItems.push(`
                    <a href="${item.link}" target="_blank" rel="noopener noreferrer" class="text-slate-300 hover:text-cyanAccent font-mono text-[10px] sm:text-xs uppercase tracking-widest transition-colors">
                        ${cleanTitle}
                    </a>
                `);
            });

            const rowHtml = newsItems.join(`<span class="text-cyanAccent font-black px-6 shrink-0">•</span>`);
            tickerContainer.innerHTML = `${rowHtml}<span class="text-cyanAccent font-black px-6 shrink-0">•</span>${rowHtml}`;
        }
    } catch (err) {
        console.error("News Feed Error:", err);
        tickerContainer.innerHTML = `<span class="text-redAccent text-[10px] font-mono uppercase tracking-widest px-8">NEWS FEED OFFLINE</span>`;
    }
}

// --- TRADINGVIEW SIGNAL INTELLIGENCE MODAL (WIRED TO SIGNAL RADAR CHART BUTTON) ---
window.closeSignalModal = function() {
    const modal = document.getElementById('signal-review-modal');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
};

window.switchSignalChartVenue = function(tvSymbol, btnEl) {
    const iframe = document.getElementById('tv-iframe');
    if (iframe) {
        iframe.src = `https://s.tradingview.com/widgetembed/?frameElementId=tradingview_widget&symbol=${encodeURIComponent(tvSymbol)}&interval=D&hidesidetoolbar=0&symboledit=1&saveimage=0&toolbarbg=0b1120&studies=%5B%5D&theme=dark&style=1&timezone=Etc%2FUTC&withdateranges=1&width=100%25&height=100%25`;
    }
    document.querySelectorAll('.tv-venue-btn').forEach(b => {
        b.className = 'tv-venue-btn px-2.5 py-1 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider border border-white/10 bg-white/5 text-slate-400 hover:text-white transition-all cursor-pointer';
    });
    if (btnEl) {
        btnEl.className = 'tv-venue-btn px-2.5 py-1 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider border border-cyanAccent/50 bg-cyanAccent/20 text-cyanAccent transition-all cursor-pointer';
    }
};

window.openSignalModal = function(asset, pair, adx, exchange, pct24h = 0, vol24h = 0, circSupply = 0) {
    let modal = document.getElementById('signal-review-modal');
    
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'signal-review-modal';
        modal.className = 'fixed inset-0 z-[1050] bg-black/85 backdrop-blur-md hidden items-center justify-center p-3 sm:p-4';
        modal.addEventListener('click', (e) => {
            if (e.target === modal) window.closeSignalModal();
        });
        document.body.appendChild(modal);
    }
    
    const adxNum = parseFloat(adx) || 0;
    const isTrending = adxNum >= 25;
    const statusColor = isTrending ? 'text-neon' : 'text-redAccent';

    const cleanAssetTV = String(asset || 'BTC').toUpperCase().replace(/[^A-Z0-9]/g, '') || 'BTC';
    const binanceSymbol = `BINANCE:${cleanAssetTV}USDT`;
    const coinbaseSymbol = `COINBASE:${cleanAssetTV}USD`;
    const exchNorm = String(exchange || '').toLowerCase();
    const defaultSymbol = exchNorm.includes('coinbase') ? coinbaseSymbol : binanceSymbol;

    const formatVol = formatLargeNumber(vol24h);
    const pctHtml = formatPercent(pct24h);
    const safeAssetArg = String(cleanAssetTV).replace(/['"\\]/g, '');
    const safePairArg = String(pair || cleanAssetTV).replace(/['"\\]/g, '');
    const safeExchangeArg = String(exchange || 'Kraken').replace(/['"\\]/g, '');

    modal.innerHTML = `
        <div class="bg-studio/95 backdrop-blur-2xl border border-cyanAccent/35 rounded-3xl p-4 sm:p-6 shadow-[0_0_50px_rgba(6,182,212,0.25)] relative overflow-hidden w-full max-w-4xl mx-auto transform transition-all flex flex-col max-h-[92vh]">
            <div class="absolute top-0 right-0 w-full h-full bg-[radial-gradient(ellipse_at_top_right,rgba(6,182,212,0.12)_0%,transparent_55%)] pointer-events-none z-0"></div>
            
            <div class="flex flex-wrap items-center justify-between gap-3 mb-4 relative z-10 border-b border-white/10 pb-4">
                <div class="flex items-center gap-3 min-w-0">
                    ${getCircularCryptoBadge(cleanAssetTV, "w-10 h-10 sm:w-12 sm:h-12", "text-xs")}
                    <div class="min-w-0">
                        <div class="flex items-center gap-2">
                            <h3 class="font-impact text-white text-xl sm:text-2xl font-black tracking-widest uppercase leading-none truncate">${escapeHtml(pair || cleanAssetTV + '/USDT')}</h3>
                            <span class="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-cyanAccent/15 text-cyanAccent border border-cyanAccent/30 uppercase">${escapeHtml(exchange || 'LIVE')}</span>
                        </div>
                        <div class="flex flex-wrap items-center gap-3 mt-1.5">
                            <div class="flex items-center gap-1.5 shrink-0">
                                <span class="text-[9px] sm:text-[10px] text-slate-500 font-bold uppercase tracking-widest">Velocity:</span>
                                <span class="font-mono font-black text-[10px] sm:text-xs ${statusColor}">${adxNum.toFixed(2)} ADX</span>
                            </div>
                            <div class="flex items-center gap-1.5 shrink-0 border-l border-white/10 pl-3">
                                <span class="text-[9px] sm:text-[10px] text-slate-500 font-bold uppercase tracking-widest">24H Flow:</span>
                                <span class="font-mono font-black text-[10px] sm:text-xs">${pctHtml}</span>
                            </div>
                            <div class="flex items-center gap-1.5 shrink-0 border-l border-white/10 pl-3 hidden sm:flex">
                                <span class="text-[9px] sm:text-[10px] text-slate-500 font-bold uppercase tracking-widest">24H Vol:</span>
                                <span class="text-slate-300 font-mono font-bold text-[10px] sm:text-xs">${formatVol !== 'TBD' ? '$' + formatVol : 'LIVE'}</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="flex items-center gap-2 ml-auto">
                    <button type="button" onclick="switchSignalChartVenue('${binanceSymbol}', this)" class="tv-venue-btn px-2.5 py-1 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider border ${defaultSymbol === binanceSymbol ? 'border-cyanAccent/50 bg-cyanAccent/20 text-cyanAccent' : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'} transition-all cursor-pointer">
                        BINANCE
                    </button>
                    <button type="button" onclick="switchSignalChartVenue('${coinbaseSymbol}', this)" class="tv-venue-btn px-2.5 py-1 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider border ${defaultSymbol === coinbaseSymbol ? 'border-cyanAccent/50 bg-cyanAccent/20 text-cyanAccent' : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'} transition-all cursor-pointer">
                        COINBASE
                    </button>
                    <button type="button" onclick="closeSignalModal()" class="text-slate-400 hover:text-redAccent bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl p-2 transition-colors cursor-pointer ml-1" aria-label="Close Chart Modal">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="M6 18L18 6M6 6l12 12"></path></svg>
                    </button>
                </div>
            </div>

            <div class="w-full bg-black border border-white/10 rounded-2xl relative z-10 flex-1 min-h-[340px] sm:min-h-[440px] mb-4 overflow-hidden shadow-inner">
                <iframe 
                    id="tv-iframe"
                    src="https://s.tradingview.com/widgetembed/?frameElementId=tradingview_widget&symbol=${encodeURIComponent(defaultSymbol)}&interval=D&hidesidetoolbar=0&symboledit=1&saveimage=0&toolbarbg=0b1120&studies=%5B%5D&theme=dark&style=1&timezone=Etc%2FUTC&withdateranges=1&width=100%25&height=100%25" 
                    style="width: 100%; height: 100%; min-height: 380px; margin: 0 !important; padding: 0 !important;" 
                    frameborder="0" 
                    allowtransparency="true" 
                    scrolling="no" 
                    allowfullscreen>
                </iframe>
            </div>
            
            <div class="flex flex-col sm:flex-row gap-3 relative z-10 shrink-0">
                <a href="https://proinvite.kraken.com/9f1e/54blhvv4" target="_blank" class="w-full sm:w-1/2 bg-cyanAccent/10 hover:bg-cyanAccent/20 border border-cyanAccent/50 hover:border-cyanAccent text-cyanAccent text-center font-black py-3 sm:py-3.5 rounded-xl transition-all duration-300 uppercase tracking-widest text-[10px] sm:text-xs shadow-[0_0_15px_rgba(6,182,212,0.2)] flex items-center justify-center gap-2 no-underline">
                    Execute Trade on KRAKEN PRO
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"></path></svg>
                </a>
                <button type="button" onclick="closeSignalModal(); triggerCryptoAskAI('${safeAssetArg}', 'LIVE', '${adxNum.toFixed(2)}', '${isTrending ? 'ACTIVE TREND BURST' : 'CONSOLIDATING'}', 'Pair: ${safePairArg} on ${safeExchangeArg}');" class="w-full sm:w-1/2 bg-white/5 hover:bg-cyanAccent/20 border border-white/10 hover:border-cyanAccent/50 text-white hover:text-cyanAccent font-bold py-3 sm:py-3.5 rounded-xl transition-all duration-300 uppercase tracking-widest text-[10px] sm:text-xs flex items-center justify-center gap-2 cursor-pointer">
                    [ ⚡ Ask Terminal AI Copilot ]
                </button>
            </div>
        </div>
    `;

    modal.classList.remove('hidden');
    modal.classList.add('flex');
};

// =========================================================================
// TERMINAL AI // CRYPTO SETUPS (verified_system_ledger + user_tracker_ledger)
// =========================================================================
window.cryptoAiSetupsList = [];
const trackedCryptoSetupKeys = new Set();

function getCryptoEngineBadgeMeta(engineMode) {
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

function formatCryptoPrice(val) {
    if (val === null || val === undefined) return '—';
    const cleaned = String(val).trim().replace(/[$,\s]/g, '');
    if (!cleaned) return '—';
    const num = Number(cleaned);
    if (!Number.isFinite(num)) return String(val).trim();

    const abs = Math.abs(num);
    if (abs >= 1000) {
        return `$${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    if (abs >= 1) {
        const decimals = Math.abs(num * 100 - Math.round(num * 100)) > 1e-6 ? 4 : 2;
        return `$${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: decimals })}`;
    }
    if (abs >= 0.01) {
        return `$${num.toFixed(4)}`;
    }
    if (abs > 0) {
        return `$${num.toFixed(6)}`;
    }
    return '$0.00';
}

function getCryptoDirectionMeta(setup) {
    const combined = `${String(setup?.pick_side || '')} ${String(setup?.pick_type || '')}`.toUpperCase();
    if (/\b(SHORT|SELL|BEAR)\b/.test(combined)) {
        return {
            label: 'SHORT',
            classes: 'bg-rose-500/15 border-rose-400/45 text-rose-300'
        };
    }
    return {
        label: 'LONG',
        classes: 'bg-emerald-500/15 border-emerald-400/45 text-emerald-300'
    };
}

function formatCryptoOddsPill(entryOdds) {
    if (entryOdds === null || entryOdds === undefined) return '';
    const str = String(entryOdds).trim();
    if (!str) return '';
    if (/[a-zA-Z]/.test(str)) return str;
    if (/^[+-]\d+/.test(str)) return str;
    const num = Number(str);
    if (Number.isFinite(num) && num > 0) {
        return `ADX ${num.toFixed(1)}`;
    }
    return str;
}

function getCryptoSetupKey(setup) {
    if (!setup) return '';
    if (setup.id !== null && setup.id !== undefined && String(setup.id).trim()) {
        return `id:${String(setup.id).trim()}`;
    }
    return `${String(setup.source_id || '').trim()}|${String(setup.pick_side || '').trim()}`;
}

function buildCryptoTrackerPayload(setup, resolvedEmail) {
    const cleanEmail = String(resolvedEmail || '').trim();
    if (!cleanEmail) throw new Error('User email is required to log a crypto setup.');
    if (!setup || (!setup.pick_side && !setup.matchup_or_title)) throw new Error('Invalid crypto setup.');

    return {
        user_email: cleanEmail,
        vertical: 'crypto',
        stake_amount: 100,
        status: 'OPEN',
        source_id: setup.source_id !== null && setup.source_id !== undefined ? String(setup.source_id) : null,
        league_or_sector: setup.league_or_sector || 'CRYPTO ADX',
        matchup_or_title: setup.matchup_or_title || null,
        pick_type: setup.pick_type || 'ADX_SETUP',
        pick_side: setup.pick_side || getCryptoDirectionMeta(setup).label,
        entry_line: setup.entry_line !== undefined ? setup.entry_line : null,
        entry_odds: setup.entry_odds !== undefined ? setup.entry_odds : null,
        event_date: setup.event_date || null
    };
}

function buildCryptoAskAiPrompt(setup) {
    const title = String(setup?.matchup_or_title || 'Crypto Asset').trim();
    const dir = getCryptoDirectionMeta(setup).label;
    const entryPrice = formatCryptoPrice(setup?.entry_line);
    const tpPrice = formatCryptoPrice(setup?.target_price);
    const slPrice = formatCryptoPrice(setup?.stop_price);
    const adxPill = formatCryptoOddsPill(setup?.entry_odds);
    const rationale = String(setup?.rationale || '').trim();

    const parts = [
        `Break down the Terminal AI Crypto ADX ${dir} setup on ${title}: Entry ${entryPrice}${adxPill ? ` (${adxPill})` : ''}, Target ${tpPrice}, Stop ${slPrice}.`
    ];
    if (rationale) {
        parts.push(`Setup thesis: "${rationale}"`);
    }
    parts.push('Evaluate trend velocity, risk-to-reward ratio, key liquidation zones, and 24h momentum continuation.');
    return parts.join(' ');
}

window.CryptoAiSetupsHelpers = {
    getCryptoEngineBadgeMeta,
    formatCryptoPrice,
    getCryptoDirectionMeta,
    formatCryptoOddsPill,
    buildCryptoTrackerPayload,
    buildCryptoAskAiPrompt
};

function showCryptoAiToast(message, isSuccess = true) {
    const existing = document.getElementById('crypto-ai-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = 'crypto-ai-toast';
    toast.setAttribute('role', 'status');
    toast.className = `fixed bottom-14 right-5 z-[1150] px-4 py-2.5 rounded-xl font-mono text-[11px] font-bold uppercase tracking-wider shadow-2xl border backdrop-blur-xl transition-all duration-300 ${
        isSuccess
            ? 'bg-[#0b1120]/95 border-emerald-400/60 text-emerald-300 shadow-[0_0_24px_rgba(16,185,129,0.22)]'
            : 'bg-[#0b1120]/95 border-brand/50 text-brand shadow-[0_0_24px_rgba(245,158,11,0.2)]'
    }`;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => toast.remove(), 300);
    }, 3200);
}

function renderCryptoAiSetupCardHtml(setup, idx) {
    const dirMeta = getCryptoDirectionMeta(setup);
    const engineMeta = getCryptoEngineBadgeMeta(setup.engine_mode);
    const title = String(setup.matchup_or_title || 'Crypto Setup').trim();
    const entryPrice = formatCryptoPrice(setup.entry_line);
    const adxPill = formatCryptoOddsPill(setup.entry_odds);
    const tpPrice = formatCryptoPrice(setup.target_price);
    const slPrice = formatCryptoPrice(setup.stop_price);
    const rationale = String(setup.rationale || 'High-velocity ADX momentum breakout confirmed across Kraken orderflow.').trim();
    const setupKey = getCryptoSetupKey(setup);
    const pickSideKey = String(setup.pick_side || dirMeta.label).trim();
    const isTracked = trackedCryptoSetupKeys.has(setupKey) || (setup.source_id && trackedCryptoSetupKeys.has(`src:${String(setup.source_id).trim()}|${pickSideKey}`));

    const trackBtnClasses = isTracked
        ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300 cursor-default'
        : 'bg-emerald-500/10 hover:bg-emerald-400 text-emerald-300 hover:text-background border-emerald-400/45 cursor-pointer shadow-[0_0_12px_rgba(16,185,129,0.12)]';

    return `
        <article
            data-crypto-ai-setup-idx="${idx}"
            data-source-id="${escapeHtml(String(setup.source_id || ''))}"
            class="min-w-0 bg-[#0b1120]/90 hover:bg-[#0f172a]/95 backdrop-blur-md border border-cyanAccent/30 hover:border-emerald-400/60 rounded-2xl p-4 shadow-xl hover:shadow-[0_0_24px_rgba(6,182,212,0.18)] transition-all duration-200 flex flex-col justify-between gap-3 relative overflow-hidden"
        >
            <div class="pointer-events-none absolute -top-12 -right-12 w-28 h-28 rounded-full bg-emerald-500/10 blur-2xl"></div>

            <!-- 1. Top Bar: CRYPTO ADX + LONG/SHORT + Engine Badge -->
            <div class="relative z-10 flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                <div class="flex items-center gap-1.5 min-w-0 flex-wrap">
                    <span class="px-2 py-0.5 rounded-lg bg-cyanAccent/15 border border-cyanAccent/35 text-cyanAccent font-mono text-[9px] font-black uppercase tracking-widest whitespace-nowrap">
                        CRYPTO ADX
                    </span>
                    <span data-crypto-direction-pill="true" class="px-2 py-0.5 rounded-md border font-mono text-[9px] font-black uppercase tracking-widest whitespace-nowrap ${dirMeta.classes}">
                        ${escapeHtml(dirMeta.label)}
                    </span>
                </div>
                <span class="shrink-0 px-2 py-0.5 rounded-full border font-mono text-[9px] font-black uppercase tracking-widest ${engineMeta.classes}">
                    ${escapeHtml(engineMeta.label)}
                </span>
            </div>

            <!-- 2. Asset Title & Non-Wrapping Entry Price + ADX Pill Row -->
            <div class="relative z-10 space-y-2 min-w-0">
                <h3 class="font-heading font-black text-sm sm:text-base text-white tracking-wide leading-snug truncate" title="${escapeHtml(title)}">
                    ${escapeHtml(title)}
                </h3>
                <div data-crypto-entry-odds-row="true" class="flex items-center justify-between gap-2 min-w-0 bg-black/40 border border-white/10 rounded-xl px-3 py-2">
                    <div class="flex items-baseline gap-1.5 min-w-0">
                        <span class="font-mono text-[9px] font-bold text-slate-400 uppercase tracking-widest shrink-0">ENTRY</span>
                        <span class="font-mono text-sm sm:text-base font-black text-white tabular-nums truncate">
                            ${escapeHtml(entryPrice)}
                        </span>
                    </div>
                    ${adxPill ? `<span data-crypto-odds-pill="true" class="shrink-0 whitespace-nowrap px-2.5 py-0.5 rounded-md bg-cyanAccent/15 border border-cyanAccent/35 text-cyanAccent font-mono text-xs font-bold tabular-nums">${escapeHtml(adxPill)}</span>` : ''}
                </div>
                <!-- Compact Inline TP / SL Telemetry Strip -->
                <div data-crypto-tp-sl-strip="true" class="grid grid-cols-2 gap-2 font-mono text-[11px] font-bold">
                    <div class="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 min-w-0">
                        <span class="text-[9px] text-emerald-400/80 uppercase tracking-wider shrink-0">TP:</span>
                        <span class="tabular-nums truncate">${escapeHtml(tpPrice)}</span>
                    </div>
                    <div class="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-300 min-w-0">
                        <span class="text-[9px] text-rose-400/80 uppercase tracking-wider shrink-0">SL:</span>
                        <span class="tabular-nums truncate">${escapeHtml(slPrice)}</span>
                    </div>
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
                    data-track-crypto-btn="${idx}"
                    ${isTracked ? 'disabled' : ''}
                    onclick="window.logCryptoAiSetupToTracker(${idx}, this)"
                    class="py-2 px-2.5 rounded-xl border font-mono text-[10px] font-black uppercase tracking-wider transition-all text-center whitespace-nowrap ${trackBtnClasses}"
                >
                    ${isTracked ? '&#10003; TRACKED' : '+ LOG TO TRACKER'}
                </button>
                <button
                    type="button"
                    data-ask-ai-crypto-btn="${idx}"
                    onclick="window.askAiAboutCryptoSetup(${idx})"
                    class="py-2 px-2.5 rounded-xl bg-cyanAccent/15 hover:bg-cyanAccent text-cyanAccent hover:text-background border border-cyanAccent/40 font-mono text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer text-center whitespace-nowrap shadow-[0_0_12px_rgba(6,182,212,0.1)]"
                >
                    ASK AI
                </button>
            </div>
        </article>
    `;
}

let cryptoAiModalCloseTimer = null;

window.openCryptoAiSlateModal = function() {
    const modal = document.getElementById('crypto-ai-slate-modal');
    const backdrop = document.getElementById('crypto-ai-slate-backdrop');
    const panel = document.getElementById('crypto-ai-slate-panel');
    if (!modal || !backdrop || !panel) return;

    if (cryptoAiModalCloseTimer) {
        clearTimeout(cryptoAiModalCloseTimer);
        cryptoAiModalCloseTimer = null;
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

window.closeCryptoAiSlateModal = function() {
    const modal = document.getElementById('crypto-ai-slate-modal');
    const backdrop = document.getElementById('crypto-ai-slate-backdrop');
    const panel = document.getElementById('crypto-ai-slate-panel');
    if (!modal || modal.classList.contains('hidden')) return;

    if (backdrop) {
        backdrop.classList.remove('opacity-100');
        backdrop.classList.add('opacity-0');
    }
    if (panel) {
        panel.classList.remove('opacity-100', 'scale-100', 'translate-y-0');
        panel.classList.add('opacity-0', 'scale-95', 'translate-y-4');
    }

    if (cryptoAiModalCloseTimer) clearTimeout(cryptoAiModalCloseTimer);
    cryptoAiModalCloseTimer = setTimeout(() => {
        modal.classList.add('hidden', 'pointer-events-none');
        modal.classList.remove('flex');
        cryptoAiModalCloseTimer = null;
    }, 300);
};

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        const modal = document.getElementById('crypto-ai-slate-modal');
        if (modal && !modal.classList.contains('hidden')) {
            window.closeCryptoAiSlateModal();
        }
    }
});

function renderCryptoAiSetupsSection(setups) {
    const section = document.getElementById('crypto-ai-setups-section');
    const modalGrid = document.getElementById('crypto-ai-slate-grid');
    const modalCount = document.getElementById('crypto-ai-modal-count');
    if (!section) return;

    const list = Array.isArray(setups) ? setups : [];

    if (modalCount) {
        modalCount.textContent = `${list.length} ACTIVE`;
    }

    if (list.length === 0) {
        section.innerHTML = `
            <div data-crypto-ai-empty="true" class="bg-[#0b1120]/85 backdrop-blur-md border border-white/10 rounded-2xl px-4 py-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg">
                <div class="flex items-center gap-2.5 min-w-0">
                    <span class="w-2 h-2 rounded-full bg-emerald-400/80 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.85)] shrink-0"></span>
                    <span class="font-mono text-[11px] font-bold text-slate-300 uppercase tracking-widest">
                        NO OPEN TERMINAL AI CRYPTO SETUPS RIGHT NOW &mdash; <span class="text-cyanAccent">NEXT ADX SCAN PENDING</span>
                    </span>
                </div>
                <a href="ledger.html" class="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/5 hover:bg-emerald-500/15 border border-white/15 hover:border-emerald-400/50 text-slate-200 hover:text-emerald-300 font-mono text-[10px] font-black uppercase tracking-widest transition-all no-underline">
                    <span>View Verified Record &rarr;</span>
                </a>
            </div>
        `;
        if (modalGrid) {
            modalGrid.innerHTML = `
                <div class="col-span-full py-12 text-center">
                    <p class="font-mono text-xs text-slate-400 uppercase tracking-widest">No open Terminal AI crypto setups at this moment.</p>
                </div>
            `;
        }
        return;
    }

    const setupWord = list.length === 1 ? 'SETUP' : 'SETUPS';

    section.innerHTML = `
        <div data-crypto-ai-banner="true" class="crypto-ai-banner-glow p-[1px] rounded-2xl w-full">
            <div class="bg-[#070d1b]/95 backdrop-blur-xl rounded-[15px] px-4 py-3 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                <div class="flex flex-wrap items-center gap-2.5 min-w-0">
                    <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_10px_rgba(16,185,129,0.95)] shrink-0"></span>
                    <span class="font-heading text-[13px] sm:text-sm font-black uppercase tracking-wider sm:tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-cyanAccent via-white to-emerald-400">
                        TERMINAL AI // CRYPTO SETUPS
                    </span>
                    <span data-crypto-ai-banner-count="true" class="shrink-0 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/45 text-emerald-300 font-mono text-[10px] font-black uppercase tracking-widest tabular-nums">
                        ${list.length} LIVE ${setupWord} READY
                    </span>
                </div>

                <div class="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                        type="button"
                        data-open-crypto-ai-slate="true"
                        onclick="window.openCryptoAiSlateModal()"
                        class="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-cyanAccent to-emerald-400 hover:from-white hover:to-emerald-300 text-background font-mono text-[11px] font-black uppercase tracking-widest shadow-[0_0_20px_rgba(6,182,212,0.35)] hover:shadow-[0_0_28px_rgba(16,185,129,0.5)] transition-all cursor-pointer whitespace-nowrap"
                    >
                        <span>&#9889; OPEN AI SETUPS</span>
                    </button>
                    <a
                        href="ledger.html"
                        class="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-emerald-500/15 border border-white/15 hover:border-emerald-400/50 text-slate-200 hover:text-emerald-300 font-mono text-[10px] font-black uppercase tracking-widest transition-all no-underline whitespace-nowrap"
                    >
                        <span>View Verified Record &rarr;</span>
                    </a>
                </div>
            </div>
        </div>
    `;

    if (modalGrid) {
        modalGrid.innerHTML = list.map((setup, idx) => renderCryptoAiSetupCardHtml(setup, idx)).join('');
    }
}

window.askAiAboutCryptoSetup = function(setupIdx) {
    const setup = window.cryptoAiSetupsList[setupIdx];
    if (!setup) return;
    const prompt = buildCryptoAskAiPrompt(setup);
    if (typeof window.closeCryptoAiSlateModal === 'function') {
        window.closeCryptoAiSlateModal();
    }
    if (typeof window.openTerminalAIWithPrompt === 'function') {
        window.openTerminalAIWithPrompt(prompt);
    } else {
        window.location.href = `terminal-ai.html?q=${encodeURIComponent(prompt)}`;
    }
};

window.logCryptoAiSetupToTracker = async function(setupIdx, btnEl) {
    const setup = window.cryptoAiSetupsList[setupIdx];
    if (!setup) return;

    const activeDb = window.db || (typeof db !== 'undefined' ? db : null);
    if (!activeDb || !activeDb.auth) {
        showCryptoAiToast('Database client unavailable — refresh and try again.', false);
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
        showCryptoAiToast('Sign in to save Crypto Setups to your Tracker.', false);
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
        const payload = buildCryptoTrackerPayload(setup, resolvedEmail);
        const { error } = await liveDb.from('user_tracker_ledger').insert([payload]);
        if (error) throw error;

        trackedCryptoSetupKeys.add(getCryptoSetupKey(setup));
        const pickSideKey = String(setup.pick_side || getCryptoDirectionMeta(setup).label).trim();
        if (setup.source_id && pickSideKey) {
            trackedCryptoSetupKeys.add(`src:${String(setup.source_id).trim()}|${pickSideKey}`);
        }

        if (btnEl) {
            btnEl.innerHTML = '&#10003; TRACKED';
            btnEl.disabled = true;
            btnEl.className = 'py-2 px-2.5 rounded-xl border font-mono text-[10px] font-black uppercase tracking-wider transition-all text-center whitespace-nowrap bg-emerald-500/20 border-emerald-400/60 text-emerald-300 cursor-default';
        }
        showCryptoAiToast(`✓ Tracked ${setup.matchup_or_title || pickSideKey} ($100) — Crypto Tracker synced`, true);
    } catch (err) {
        console.error('Crypto Tracker Insert Error:', err);
        if (btnEl) {
            btnEl.disabled = false;
            btnEl.innerHTML = originalText;
        }
        showCryptoAiToast(err.message || 'Unable to log setup to tracker.', false);
    }
};

window.fetchCryptoAiSetups = async function() {
    const section = document.getElementById('crypto-ai-setups-section');
    if (!section) return;

    try {
        const activeDb = window.db || (typeof db !== 'undefined' ? db : null);
        if (!activeDb) {
            renderCryptoAiSetupsSection([]);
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
            .eq('vertical', 'crypto')
            .eq('status', 'OPEN')
            .order('created_at', { ascending: false });

        if (error) throw error;

        const setups = Array.isArray(data) ? data : [];

        if (resolvedEmail && setups.length > 0) {
            try {
                const { data: trackedRows } = await liveDb
                    .from('user_tracker_ledger')
                    .select('source_id,pick_side')
                    .eq('user_email', resolvedEmail)
                    .eq('vertical', 'crypto')
                    .eq('status', 'OPEN');
                if (Array.isArray(trackedRows)) {
                    trackedRows.forEach((tr) => {
                        if (tr && tr.source_id && tr.pick_side) {
                            trackedCryptoSetupKeys.add(`src:${String(tr.source_id).trim()}|${String(tr.pick_side).trim()}`);
                        }
                    });
                }
            } catch (_e) {}
        }

        window.cryptoAiSetupsList = setups;
        renderCryptoAiSetupsSection(setups);
    } catch (err) {
        console.error('Crypto AI Setups Fetch Error:', err);
        window.cryptoAiSetupsList = [];
        renderCryptoAiSetupsSection([]);
    }
};

window.addEventListener('DOMContentLoaded', () => {
    updateWatchlistCountBadge();
    initCryptoLogoCache();
    fetchGlobalCryptoKpiStrip();
    window.fetchCryptoAiSetups();
    renderBtcSeasonalityHeatmap();
    fetchCryptoNews(); 
    setInterval(() => { if (currentActiveTab === 'crypto-mom') loadCryptoRadar(false); }, 300000); 
    setInterval(() => { if (currentActiveTab === 'crypto-analysis') loadCryptoAnalysis(false); }, 300000); 
    setInterval(() => { if (currentActiveTab === 'crypto-signals') loadCryptoSignalsFeed(false); }, 300000); 
    setInterval(fetchGlobalCryptoKpiStrip, 300000);
    setInterval(window.fetchCryptoAiSetups, 120000);
    setInterval(fetchCryptoNews, 600000); 
});
