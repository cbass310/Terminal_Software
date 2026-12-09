// assets/js/crypto-intel.js
// Handles the Crypto Intel Wire (RSS Proxy + Rich Thumbnails + Keyword Sentiment + AI Impact Analysis)

function toggleCryptoNewsSidebar() {
    const sidebar = document.getElementById('crypto-news-sidebar');
    const overlay = document.getElementById('crypto-news-overlay');
    
    if (!sidebar || !overlay) return;

    if (sidebar.classList.contains('translate-x-full')) {
        // Open Sidebar
        sidebar.classList.remove('translate-x-full');
        overlay.classList.remove('hidden');
        
        setTimeout(() => overlay.classList.remove('opacity-0'), 10);
        
        // Lazy load the feed
        const container = document.getElementById('crypto-news-feed-container');
        if (container && container.innerHTML.includes('Intercepting Wire')) {
            fetchCryptoIntel();
        }
    } else {
        // Close Sidebar
        sidebar.classList.add('translate-x-full');
        overlay.classList.add('opacity-0');
        setTimeout(() => overlay.classList.add('hidden'), 300);
    }
}

// Helper to decode ugly HTML entities
function decodeHtml(html) {
    const txt = document.createElement("textarea");
    txt.innerHTML = html || "";
    return txt.value;
}

// Helper to escape HTML safely for attributes
function escapeIntelAttr(unsafe) {
    return String(unsafe || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

// Extract thumbnail from rss2json item (thumbnail, enclosure.link, or first <img> in description/content)
function extractIntelThumbnail(item) {
    if (!item) return "";
    if (item.thumbnail && typeof item.thumbnail === "string" && item.thumbnail.startsWith("http")) {
        return item.thumbnail;
    }
    if (item.enclosure && typeof item.enclosure.link === "string" && item.enclosure.link.startsWith("http")) {
        return item.enclosure.link;
    }
    const rawHtml = item.description || item.content || "";
    const match = rawHtml.match(/<img[^>]+src=["']([^"']+)["']/i);
    if (match && match[1] && match[1].startsWith("http")) {
        return match[1];
    }
    return "";
}

// Close the Blockchain Intel Wire drawer and launch the AI Copilot with the headline impact prompt
window.analyzeCryptoHeadlineImpact = function(encodedHeadline, event) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }
    const sidebar = document.getElementById('crypto-news-sidebar');
    if (sidebar && !sidebar.classList.contains('translate-x-full')) {
        toggleCryptoNewsSidebar();
    }
    const cleanTitle = decodeURIComponent(encodedHeadline || "");
    const prompt = "Analyze how this breaking crypto headline impacts BTC, ETH, and high-ADX altcoins: " + cleanTitle;
    if (typeof window.openTerminalAIWithPrompt === "function") {
        window.openTerminalAIWithPrompt(prompt);
    } else {
        window.location.href = "terminal-ai.html?q=" + encodeURIComponent(prompt);
    }
};

async function fetchCryptoIntel() {
    const container = document.getElementById('crypto-news-feed-container');
    if (!container) return;

    container.innerHTML = `
        <div class="text-center py-20">
            <div class="inline-block w-8 h-8 border-4 border-white/10 border-t-cyanAccent rounded-full animate-spin mb-4"></div>
            <p class="font-mono text-cyanAccent text-[10px] uppercase tracking-widest animate-pulse">Intercepting Blockchain Wire...</p>
        </div>
    `;

    try {
        // CoinTelegraph is the fastest, most reliable crypto RSS feed
        const rssUrl = encodeURIComponent('https://cointelegraph.com/rss');
        const response = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${rssUrl}`);
        const data = await response.json();

        if (data && data.items && data.items.length > 0) {
            let html = '';
            
            data.items.slice(0, 15).forEach(item => {
                const pubDate = new Date(item.pubDate);
                const timeString = pubDate.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
                const dateString = pubDate.toLocaleDateString([], {month: 'short', day: 'numeric'});
                
                const cleanTitle = decodeHtml(item.title).trim();
                let cleanDesc = (item.description || "").replace(/<[^>]*>?/gm, '').trim();
                cleanDesc = decodeHtml(cleanDesc);
                if (cleanDesc.length > 135) cleanDesc = cleanDesc.substring(0, 135) + '...';

                // Sentiment Color Coding
                const titleLower = cleanTitle.toLowerCase();
                let badgeColor = 'text-cyanAccent';
                let dotColor = 'bg-cyanAccent';
                let sentimentTag = 'INTEL WIRE';
                
                // Red for bearish/bad news
                if (/\b(hack|stolen|sec|sues|ban|banned|crash|scam|ftx|fraud|exploit|liquidation|drop)\b/i.test(titleLower)) {
                    badgeColor = 'text-redAccent';
                    dotColor = 'bg-redAccent';
                    sentimentTag = 'RISK ALERT';
                // Green for bullish/good news
                } else if (/\b(etf|bull|surge|adopts|approves|all-time high|ath|rally|breakout|inflow)\b/i.test(titleLower)) {
                    badgeColor = 'text-neon';
                    dotColor = 'bg-neon';
                    sentimentTag = 'BULLISH FLOW';
                }

                const thumbUrl = extractIntelThumbnail(item);
                const encodedHeadline = encodeURIComponent(cleanTitle).replace(/'/g, "%27");

                const bannerHtml = thumbUrl
                    ? `
                    <div class="relative h-28 w-full overflow-hidden bg-slate-950 border-b border-white/10">
                        <img
                            src="${escapeIntelAttr(thumbUrl)}"
                            alt="${escapeIntelAttr(cleanTitle)}"
                            loading="lazy"
                            class="h-28 w-full object-cover group-hover:scale-105 transition-transform duration-500"
                            onerror="this.style.display='none'; if(this.nextElementSibling) this.nextElementSibling.classList.remove('hidden');"
                        >
                        <div class="hidden absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(6,182,212,0.22),transparent_65%),linear-gradient(135deg,#020617_0%,#0f172a_100%)] flex items-center justify-center">
                            <span class="font-mono text-[10px] text-cyanAccent/60 uppercase tracking-widest">TERMINAL // INTEL_WIRE</span>
                        </div>
                        <div class="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent pointer-events-none"></div>
                        <span class="absolute bottom-2 left-3 ${badgeColor} font-mono font-black text-[9px] uppercase tracking-widest flex items-center gap-1.5 z-10">
                            <span class="w-1.5 h-1.5 rounded-full ${dotColor} animate-pulse"></span>
                            ${timeString} • ${dateString}
                        </span>
                        <span class="absolute top-2 right-2.5 px-2 py-0.5 rounded bg-black/70 backdrop-blur-md border border-white/10 font-mono text-[8px] font-bold ${badgeColor} uppercase tracking-widest z-10">
                            ${sentimentTag}
                        </span>
                    </div>`
                    : `
                    <div class="relative h-28 w-full overflow-hidden bg-[radial-gradient(circle_at_top_right,rgba(6,182,212,0.22),transparent_65%),linear-gradient(135deg,#020617_0%,#0f172a_100%)] border-b border-white/10 flex items-center justify-center">
                        <div class="absolute inset-0 opacity-20" style="background-image: linear-gradient(to right, rgba(6,182,212,0.2) 1px, transparent 1px), linear-gradient(to bottom, rgba(6,182,212,0.2) 1px, transparent 1px); background-size: 16px 16px;"></div>
                        <span class="font-mono text-[10px] text-cyanAccent/60 uppercase tracking-widest relative z-10">TERMINAL // BLOCKCHAIN_WIRE</span>
                        <div class="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent pointer-events-none"></div>
                        <span class="absolute bottom-2 left-3 ${badgeColor} font-mono font-black text-[9px] uppercase tracking-widest flex items-center gap-1.5 z-10">
                            <span class="w-1.5 h-1.5 rounded-full ${dotColor} animate-pulse"></span>
                            ${timeString} • ${dateString}
                        </span>
                        <span class="absolute top-2 right-2.5 px-2 py-0.5 rounded bg-black/70 backdrop-blur-md border border-white/10 font-mono text-[8px] font-bold ${badgeColor} uppercase tracking-widest z-10">
                            ${sentimentTag}
                        </span>
                    </div>`;

                html += `
                    <article class="bg-black/50 border border-white/10 rounded-2xl overflow-hidden hover:border-cyanAccent/40 transition-all duration-300 shadow-lg group relative flex flex-col">
                        ${bannerHtml}
                        <div class="p-4 flex flex-col gap-2.5">
                            <h3 class="font-impact text-white text-sm uppercase tracking-wide leading-snug transition-colors">
                                <a href="${escapeIntelAttr(item.link)}" target="_blank" rel="noopener noreferrer" class="hover:text-cyanAccent transition-colors">${escapeIntelAttr(cleanTitle)}</a>
                            </h3>
                            <p class="text-slate-400 font-mono text-[10px] leading-relaxed">${escapeIntelAttr(cleanDesc)}</p>
                            <div class="pt-2 mt-1 border-t border-white/5 flex items-center justify-between gap-2">
                                <button
                                    type="button"
                                    onclick="analyzeCryptoHeadlineImpact('${encodedHeadline}', event)"
                                    class="px-3 py-1.5 rounded-xl bg-cyanAccent/15 hover:bg-cyanAccent text-cyanAccent hover:text-slate-950 border border-cyanAccent/40 font-mono font-bold text-[10px] uppercase tracking-wider transition-all shadow-[0_0_12px_rgba(6,182,212,0.15)] cursor-pointer"
                                >
                                    [ ⚡ Analyze Impact ]
                                </button>
                                <a
                                    href="${escapeIntelAttr(item.link)}"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    class="font-mono text-[10px] text-slate-400 hover:text-white uppercase tracking-wider transition-colors"
                                >
                                    Read Source &rarr;
                                </a>
                            </div>
                        </div>
                    </article>
                `;
            });
            container.innerHTML = html;
        } else {
            container.innerHTML = `
                <div class="text-center py-10 bg-white/5 rounded-xl border border-white/10">
                    <span class="text-slate-400 font-black text-[10px] uppercase tracking-widest block mb-2">No Intel Found</span>
                    <span class="text-slate-500 font-mono text-[9px]">The blockchain wire is currently quiet.</span>
                </div>
            `;
        }
    } catch (err) {
        console.error("Crypto Intel Fetch Error:", err);
        container.innerHTML = `
            <div class="text-center py-10 bg-red-500/5 rounded-xl border border-red-500/10">
                <span class="text-redAccent font-black text-[10px] uppercase tracking-widest block mb-2">Connection Severed</span>
                <span class="text-slate-500 font-mono text-[9px]">Failed to parse blockchain wire.</span>
            </div>
        `;
    }
}
