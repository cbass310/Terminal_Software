// assets/js/predictions-intel.js
// Handles fetching and rendering live global market news for the Predictions Dashboard
// with rich media thumbnails and 1-click Terminal AI impact analysis.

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

                const bannerHtml = thumbUrl
                    ? `<div class="relative h-24 w-full overflow-hidden bg-[#0b0716]">
                           <img src="${thumbUrl}" alt="" class="h-24 w-full object-cover group-hover:scale-105 transition-transform duration-500 opacity-85" onerror="this.parentElement.innerHTML='<div class=\\'h-24 w-full bg-gradient-to-br from-purpleAccent/25 via-studio to-black flex items-center justify-center\\'><span class=\\'font-mono text-[9px] text-purpleAccent/70 uppercase tracking-widest\\'>MACRO INTEL TELEMETRY</span></div>'">
                           <div class="absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-black/30 to-transparent"></div>
                       </div>`
                    : `<div class="relative h-24 w-full overflow-hidden bg-gradient-to-br from-purpleAccent/20 via-[#0f172a] to-black border-b border-white/5 flex items-center justify-between px-4">
                           <div class="flex items-center gap-2">
                               <span class="w-2 h-2 rounded-full bg-purpleAccent animate-pulse"></span>
                               <span class="font-mono text-[9px] font-bold text-purpleAccent/80 uppercase tracking-widest">MACRO CATALYST WIRE</span>
                           </div>
                           <svg class="w-8 h-8 text-purpleAccent/20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                       </div>`;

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
