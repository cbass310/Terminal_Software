// assets/js/predictions-intel.js
// Handles fetching and rendering live global market news for the Predictions Dashboard
// with rss2json thumbnails, topic-matched dark-mode SVG visual banners, and 1-click Terminal AI impact analysis.

let isPredictionNewsLoaded = false;

function togglePredictionNews() {
    const panel = document.getElementById('news-panel');
    const overlay = document.getElementById('news-overlay');
    if (!panel) return;

    if (panel.classList.contains('translate-x-full')) {
        panel.classList.remove('translate-x-full');
        if (overlay) {
            overlay.classList.remove('hidden');
            setTimeout(() => overlay.classList.remove('opacity-0'), 10);
        }

        if (!isPredictionNewsLoaded) {
            fetchPredictionNews();
        }
    } else {
        panel.classList.add('translate-x-full');
        if (overlay) {
            overlay.classList.add('opacity-0');
            setTimeout(() => overlay.classList.add('hidden'), 300);
        }
    }
}

function extractArticleThumbnail(item) {
    if (!item) return '';
    if (item.thumbnail && typeof item.thumbnail === 'string' && item.thumbnail.startsWith('http')) {
        return item.thumbnail;
    }
    if (item.enclosure && typeof item.enclosure.link === 'string' && item.enclosure.link.startsWith('http')) {
        return item.enclosure.link;
    }
    const htmlSource = `${item.description || ''} ${item.content || ''}`;
    const imgMatch = htmlSource.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
    return imgMatch ? imgMatch[1] : '';
}

function classifyHeadlineVisualTopic(title = '') {
    const t = String(title).toLowerCase();
    if (/\b(fed|fomc|rate|rates|bank|banks|inflation|cpi|pce|gdp|treasury|yield|powell|central bank|recession|bond|deficit)\b/i.test(t)) {
        return 'fed_macro';
    }
    if (/\b(trump|biden|election|senate|congress|white house|war|tariff|tariffs|geopolit|ukraine|russia|china|israel|iran|supreme court|governor|policy|capitol|vote)\b/i.test(t)) {
        return 'geopolitical';
    }
    if (/\b(crypto|bitcoin|btc|ethereum|eth|solana|ai|artificial intelligence|openai|nvidia|nvda|apple|microsoft|google|meta|tesla|tech|semiconductor|chip|quantum|cyber)\b/i.test(t)) {
        return 'crypto_tech';
    }
    if (/\b(stock|stocks|s&p|nasdaq|dow|market|markets|401\(k\)|401k|wall street|etf|earnings|ipo|dividend|bull|bear|rally|selloff|shares|equity)\b/i.test(t)) {
        return 'wall_street';
    }
    return 'wall_street';
}

function getTopicVisualBannerHtml(topicKey) {
    switch (topicKey) {
        case 'fed_macro':
            // Federal Reserve / Macro Yield Curve visual
            return `
                <div class="relative h-24 w-full overflow-hidden bg-[#070b16] border-b border-white/10">
                    <svg class="w-full h-full" viewBox="0 0 400 96" preserveAspectRatio="none">
                        <defs>
                            <linearGradient id="fedGrad" x1="0" y1="0" x2="1" y2="1">
                                <stop offset="0%" stop-color="#f59e0b" stop-opacity="0.28"/>
                                <stop offset="50%" stop-color="#a855f7" stop-opacity="0.16"/>
                                <stop offset="100%" stop-color="#020617" stop-opacity="0.95"/>
                            </linearGradient>
                            <linearGradient id="yieldFill" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stop-color="#f59e0b" stop-opacity="0.35"/>
                                <stop offset="100%" stop-color="#f59e0b" stop-opacity="0.0"/>
                            </linearGradient>
                        </defs>
                        <rect width="400" height="96" fill="url(#fedGrad)"/>
                        <g stroke="rgba(255,255,255,0.06)" stroke-width="1">
                            <line x1="0" y1="24" x2="400" y2="24"/>
                            <line x1="0" y1="48" x2="400" y2="48"/>
                            <line x1="0" y1="72" x2="400" y2="72"/>
                            <line x1="80" y1="0" x2="80" y2="96"/>
                            <line x1="160" y1="0" x2="160" y2="96"/>
                            <line x1="240" y1="0" x2="240" y2="96"/>
                            <line x1="320" y1="0" x2="320" y2="96"/>
                        </g>
                        <path d="M 0 74 Q 75 68, 130 48 T 260 32 T 400 18 L 400 96 L 0 96 Z" fill="url(#yieldFill)"/>
                        <path d="M 0 74 Q 75 68, 130 48 T 260 32 T 400 18" fill="none" stroke="#f59e0b" stroke-width="2.2"/>
                        <path d="M 0 60 Q 95 64, 170 52 T 310 44 T 400 38" fill="none" stroke="#a855f7" stroke-width="1.5" stroke-dasharray="4 3"/>
                        <circle cx="130" cy="48" r="3.5" fill="#f59e0b"/>
                        <circle cx="260" cy="32" r="3.5" fill="#f59e0b"/>
                        <circle cx="355" cy="22" r="4" fill="#39FF14"/>
                    </svg>
                    <div class="absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-black/25 to-transparent"></div>
                    <div class="absolute top-2.5 left-3 flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-black/70 border border-amber-500/40">
                        <span class="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"></span>
                        <span class="font-mono text-[8px] font-bold text-amber-400 uppercase tracking-widest">FED // MACRO YIELD CURVE</span>
                    </div>
                </div>
            `;

        case 'geopolitical':
            // Geopolitical / Capitol Radar visual
            return `
                <div class="relative h-24 w-full overflow-hidden bg-[#090614] border-b border-white/10">
                    <svg class="w-full h-full" viewBox="0 0 400 96" preserveAspectRatio="none">
                        <defs>
                            <radialGradient id="radarGlow" cx="75%" cy="50%" r="60%">
                                <stop offset="0%" stop-color="#a855f7" stop-opacity="0.38"/>
                                <stop offset="60%" stop-color="#ef4444" stop-opacity="0.14"/>
                                <stop offset="100%" stop-color="#020617" stop-opacity="0.95"/>
                            </radialGradient>
                        </defs>
                        <rect width="400" height="96" fill="url(#radarGlow)"/>
                        <g stroke="rgba(168,85,247,0.14)" stroke-width="1" fill="none">
                            <circle cx="300" cy="48" r="18"/>
                            <circle cx="300" cy="48" r="36"/>
                            <circle cx="300" cy="48" r="56"/>
                            <circle cx="300" cy="48" r="78"/>
                            <line x1="210" y1="48" x2="390" y2="48"/>
                            <line x1="300" y1="0" x2="300" y2="96"/>
                        </g>
                        <path d="M 300 48 L 355 14 A 64 64 0 0 1 364 48 Z" fill="rgba(168,85,247,0.25)"/>
                        <polyline points="18,70 62,56 104,62 148,36 192,44 235,28" fill="none" stroke="#a855f7" stroke-width="2"/>
                        <circle cx="148" cy="36" r="3" fill="#ef4444"/>
                        <circle cx="235" cy="28" r="3.5" fill="#a855f7"/>
                        <circle cx="322" cy="34" r="4" fill="#ef4444"/>
                        <circle cx="282" cy="62" r="3" fill="#06b6d4"/>
                    </svg>
                    <div class="absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-black/25 to-transparent"></div>
                    <div class="absolute top-2.5 left-3 flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-black/70 border border-purpleAccent/40">
                        <span class="w-1.5 h-1.5 rounded-full bg-purpleAccent animate-pulse"></span>
                        <span class="font-mono text-[8px] font-bold text-purpleAccent uppercase tracking-widest">CAPITOL // GEOPOLITICAL RADAR</span>
                    </div>
                </div>
            `;

        case 'crypto_tech':
            // Digital Network / Neon Grid visual
            return `
                <div class="relative h-24 w-full overflow-hidden bg-[#041019] border-b border-white/10">
                    <svg class="w-full h-full" viewBox="0 0 400 96" preserveAspectRatio="none">
                        <defs>
                            <linearGradient id="cyberGrad" x1="0" y1="0" x2="1" y2="1">
                                <stop offset="0%" stop-color="#06b6d4" stop-opacity="0.32"/>
                                <stop offset="55%" stop-color="#39FF14" stop-opacity="0.14"/>
                                <stop offset="100%" stop-color="#020617" stop-opacity="0.95"/>
                            </linearGradient>
                        </defs>
                        <rect width="400" height="96" fill="url(#cyberGrad)"/>
                        <g stroke="rgba(6,182,212,0.14)" stroke-width="1">
                            <line x1="0" y1="80" x2="400" y2="20"/>
                            <line x1="40" y1="96" x2="360" y2="0"/>
                            <line x1="120" y1="96" x2="400" y2="12"/>
                            <line x1="0" y1="36" x2="280" y2="96"/>
                        </g>
                        <g stroke="#06b6d4" stroke-width="1.6" fill="none" opacity="0.85">
                            <polyline points="24,68 84,38 148,54 216,24 284,44 356,18"/>
                        </g>
                        <g stroke="#39FF14" stroke-width="1.4" fill="none" opacity="0.75">
                            <polyline points="24,78 96,60 162,40 232,56 304,28 372,34"/>
                        </g>
                        <circle cx="84" cy="38" r="3.5" fill="#06b6d4"/>
                        <circle cx="148" cy="54" r="3.5" fill="#39FF14"/>
                        <circle cx="216" cy="24" r="4" fill="#06b6d4"/>
                        <circle cx="284" cy="44" r="3.5" fill="#39FF14"/>
                        <circle cx="356" cy="18" r="4.5" fill="#39FF14"/>
                    </svg>
                    <div class="absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-black/25 to-transparent"></div>
                    <div class="absolute top-2.5 left-3 flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-black/70 border border-cyanAccent/40">
                        <span class="w-1.5 h-1.5 rounded-full bg-cyanAccent animate-pulse"></span>
                        <span class="font-mono text-[8px] font-bold text-cyanAccent uppercase tracking-widest">DIGITAL NETWORK // NEON GRID</span>
                    </div>
                </div>
            `;

        case 'wall_street':
        default:
            // Wall Street / Candlestick Terminal visual
            return `
                <div class="relative h-24 w-full overflow-hidden bg-[#05110d] border-b border-white/10">
                    <svg class="w-full h-full" viewBox="0 0 400 96" preserveAspectRatio="none">
                        <defs>
                            <linearGradient id="mktGrad" x1="0" y1="0" x2="1" y2="1">
                                <stop offset="0%" stop-color="#10b981" stop-opacity="0.28"/>
                                <stop offset="55%" stop-color="#06b6d4" stop-opacity="0.15"/>
                                <stop offset="100%" stop-color="#020617" stop-opacity="0.95"/>
                            </linearGradient>
                        </defs>
                        <rect width="400" height="96" fill="url(#mktGrad)"/>
                        <g stroke="rgba(255,255,255,0.05)" stroke-width="1">
                            <line x1="0" y1="24" x2="400" y2="24"/>
                            <line x1="0" y1="48" x2="400" y2="48"/>
                            <line x1="0" y1="72" x2="400" y2="72"/>
                        </g>
                        <!-- Candlesticks -->
                        <g>
                            <line x1="45" y1="48" x2="45" y2="78" stroke="#10b981" stroke-width="1.5"/>
                            <rect x="40" y="54" width="10" height="16" rx="1.5" fill="#10b981"/>

                            <line x1="85" y1="38" x2="85" y2="70" stroke="#10b981" stroke-width="1.5"/>
                            <rect x="80" y="44" width="10" height="18" rx="1.5" fill="#10b981"/>

                            <line x1="125" y1="44" x2="125" y2="74" stroke="#ef4444" stroke-width="1.5"/>
                            <rect x="120" y="50" width="10" height="16" rx="1.5" fill="#ef4444"/>

                            <line x1="165" y1="32" x2="165" y2="64" stroke="#10b981" stroke-width="1.5"/>
                            <rect x="160" y="38" width="10" height="18" rx="1.5" fill="#10b981"/>

                            <line x1="205" y1="26" x2="205" y2="58" stroke="#10b981" stroke-width="1.5"/>
                            <rect x="200" y="30" width="10" height="20" rx="1.5" fill="#39FF14"/>

                            <line x1="245" y1="34" x2="245" y2="62" stroke="#ef4444" stroke-width="1.5"/>
                            <rect x="240" y="40" width="10" height="14" rx="1.5" fill="#ef4444"/>

                            <line x1="285" y1="20" x2="285" y2="52" stroke="#10b981" stroke-width="1.5"/>
                            <rect x="280" y="24" width="10" height="20" rx="1.5" fill="#10b981"/>

                            <line x1="325" y1="14" x2="325" y2="44" stroke="#39FF14" stroke-width="1.5"/>
                            <rect x="320" y="18" width="10" height="18" rx="1.5" fill="#39FF14"/>

                            <line x1="365" y1="10" x2="365" y2="38" stroke="#39FF14" stroke-width="1.5"/>
                            <rect x="360" y="14" width="10" height="18" rx="1.5" fill="#39FF14"/>
                        </g>
                        <path d="M 30 68 Q 120 52, 205 38 T 375 18" fill="none" stroke="#06b6d4" stroke-width="2"/>
                    </svg>
                    <div class="absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-black/25 to-transparent"></div>
                    <div class="absolute top-2.5 left-3 flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-black/70 border border-emerald-500/40">
                        <span class="w-1.5 h-1.5 rounded-full bg-neon animate-pulse"></span>
                        <span class="font-mono text-[8px] font-bold text-emerald-400 uppercase tracking-widest">WALL STREET // ORDERBOOK TERMINAL</span>
                    </div>
                </div>
            `;
    }
}

function analyzePredictionHeadline(encodedTitle) {
    const cleanTitle = decodeURIComponent(encodedTitle || '');
    const panel = document.getElementById('news-panel');
    if (panel && !panel.classList.contains('translate-x-full')) {
        togglePredictionNews();
    }
    if (typeof window.openTerminalAIWithPrompt === 'function') {
        window.openTerminalAIWithPrompt('Analyze how this macro/news headline could move Polymarket and Kalshi prediction market odds: ' + cleanTitle);
    }
}

async function fetchPredictionNews() {
    const contentDiv = document.getElementById('news-feed-content');
    if (!contentDiv) return;

    contentDiv.innerHTML = `
        <div class="text-center py-12">
            <div class="inline-block w-7 h-7 border-2 border-white/10 border-t-purpleAccent rounded-full animate-spin mb-4"></div>
            <p class="font-mono text-[10px] text-purpleAccent uppercase tracking-widest animate-pulse">Aggregating Global Intel Wire...</p>
        </div>
    `;

    try {
        const rssUrl = encodeURIComponent('https://finance.yahoo.com/news/rssindex');
        const response = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${rssUrl}`);

        if (!response.ok) throw new Error("Failed to fetch news feed");

        const data = await response.json();

        if (data.status === 'ok' && data.items && data.items.length > 0) {
            let html = '';

            data.items.slice(0, 15).forEach(item => {
                const pubDate = new Date(item.pubDate);
                const timeString = isNaN(pubDate.getTime())
                    ? 'LIVE'
                    : pubDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

                const sourceStr = (item.author || "GLOBAL WIRE").toUpperCase().slice(0, 22);
                const rawTitle = String(item.title || 'Market Catalyst Update').trim();
                const safeTitleHtml = rawTitle.replace(/[&<>"']/g, m => ({
                    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
                }[m]));
                const encodedTitle = encodeURIComponent(rawTitle).replace(/'/g, "%27");
                const thumbUrl = extractArticleThumbnail(item);
                const topicKey = classifyHeadlineVisualTopic(rawTitle);
                const topicFallbackHtml = getTopicVisualBannerHtml(topicKey);

                const bannerHtml = thumbUrl
                    ? `<div class="relative h-24 w-full overflow-hidden bg-[#0b0716]">
                           <img src="${thumbUrl}" alt="" class="h-24 w-full object-cover group-hover:scale-105 transition-transform duration-500 opacity-85" onerror="this.style.display='none'; this.nextElementSibling.classList.remove('hidden');">
                           <div class="hidden">${topicFallbackHtml}</div>
                           <div class="absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-black/30 to-transparent pointer-events-none"></div>
                       </div>`
                    : topicFallbackHtml;

                html += `
                    <div class="bg-black/50 border border-white/10 hover:border-purpleAccent/40 rounded-2xl overflow-hidden transition-all duration-300 shadow-lg group">
                        <a href="${item.link}" target="_blank" rel="noopener noreferrer" class="block no-underline">
                            ${bannerHtml}
                            <div class="p-3.5 pb-2.5">
                                <div class="flex justify-between items-center mb-1.5">
                                    <span class="text-[9px] font-mono font-bold text-purpleAccent uppercase tracking-widest">${sourceStr}</span>
                                    <span class="text-[8px] font-mono text-slate-500 uppercase tracking-widest">${timeString}</span>
                                </div>
                                <h4 class="text-slate-200 font-bold text-xs leading-snug group-hover:text-white transition-colors">${safeTitleHtml}</h4>
                            </div>
                        </a>
                        <div class="px-3.5 pb-3 pt-1 flex items-center justify-between gap-2">
                            <button
                                type="button"
                                onclick="analyzePredictionHeadline('${encodedTitle}')"
                                class="w-full py-1.5 px-3 rounded-lg bg-purpleAccent/10 hover:bg-purpleAccent/25 border border-purpleAccent/30 hover:border-purpleAccent text-purpleAccent hover:text-white font-mono text-[9px] font-bold uppercase tracking-widest transition-all cursor-pointer text-center"
                            >
                                [ ⚡ Analyze Impact ]
                            </button>
                        </div>
                    </div>
                `;
            });

            contentDiv.innerHTML = html;
            isPredictionNewsLoaded = true;
        } else {
            throw new Error("Empty feed data returned");
        }
    } catch (error) {
        console.error("Prediction Intel Fetch Error:", error);
        contentDiv.innerHTML = `
            <div class="p-5 bg-redAccent/10 border border-redAccent/30 rounded-2xl text-center mt-4">
                <p class="text-[10px] font-mono text-redAccent uppercase tracking-widest">Failed to establish uplink to news server.</p>
                <button onclick="fetchPredictionNews()" class="mt-4 px-4 py-2 border border-white/20 text-xs text-white hover:text-purpleAccent hover:border-purpleAccent transition-colors rounded-xl cursor-pointer">Retry Connection</button>
            </div>
        `;
    }
}
