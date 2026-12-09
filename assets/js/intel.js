// assets/js/intel.js
// Handles the Player Intel Wire (RSS Proxy + Rich Thumbnails + AI Impact Analysis)

function toggleNewsSidebar() {
    const sidebar = document.getElementById('news-sidebar');
    const overlay = document.getElementById('news-overlay');
    
    if (!sidebar || !overlay) return;

    if (sidebar.classList.contains('translate-x-full')) {
        sidebar.classList.remove('translate-x-full');
        overlay.classList.remove('hidden');
        
        setTimeout(() => overlay.classList.remove('opacity-0'), 10);
        
        const container = document.getElementById('news-feed-container');
        if (container && container.innerHTML.includes('Intercepting Wire')) {
            fetchPlayerIntel();
        }
    } else {
        sidebar.classList.add('translate-x-full');
        overlay.classList.add('opacity-0');
        setTimeout(() => overlay.classList.add('hidden'), 300);
    }
}

function decodeHtml(html) {
    const txt = document.createElement("textarea");
    txt.innerHTML = html || "";
    return txt.value;
}

function extractSportsIntelThumbnail(item) {
    if (!item) return "";
    if (item.thumbnail && typeof item.thumbnail === "string" && item.thumbnail.startsWith("http")) {
        return item.thumbnail;
    }
    if (item.enclosure && item.enclosure.link && typeof item.enclosure.link === "string" && item.enclosure.link.startsWith("http")) {
        return item.enclosure.link;
    }
    const rawHtml = String(item.description || item.content || "");
    const imgMatch = rawHtml.match(/<img[^>]+src=["']([^"'>]+)["']/i);
    if (imgMatch && imgMatch[1] && imgMatch[1].startsWith("http")) {
        return imgMatch[1];
    }
    return "";
}

window.analyzeSportsHeadlineImpact = function(encodedTitle, event) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }
    const cleanTitle = decodeURIComponent(encodedTitle || "");
    const sidebar = document.getElementById('news-sidebar');
    if (sidebar && !sidebar.classList.contains('translate-x-full')) {
        toggleNewsSidebar();
    }
    const prompt = `Analyze how this breaking sports intel headline impacts player props, injury replacement usage, line movement, and +EV betting edges: "${cleanTitle}"`;
    if (typeof window.openTerminalAIWithPrompt === "function") {
        window.openTerminalAIWithPrompt(prompt);
    } else {
        window.location.href = `terminal-ai.html?q=${encodeURIComponent(prompt)}`;
    }
};

async function fetchPlayerIntel() {
    const container = document.getElementById('news-feed-container');
    const filterEl = document.getElementById('intel-league-filter');
    const leagueFilter = filterEl ? filterEl.value : 'all';
    
    if (!container) return;

    container.innerHTML = `
        <div class="text-center py-20">
            <div class="inline-block w-8 h-8 border-4 border-white/10 border-t-brand rounded-full animate-spin mb-4"></div>
            <p class="font-mono text-brand text-[10px] uppercase tracking-widest animate-pulse">Intercepting Wire...</p>
        </div>
    `;

    try {
        let feedUrls = [];
        if (leagueFilter === 'all') {
            feedUrls = [
                'https://sports.yahoo.com/nba/rss/',
                'https://sports.yahoo.com/mlb/rss/',
                'https://sports.yahoo.com/nfl/rss/',
                'https://sports.yahoo.com/nhl/rss/'
            ];
        } else {
            feedUrls = [`https://sports.yahoo.com/${leagueFilter}/rss/`];
        }

        const results = await Promise.allSettled(
            feedUrls.map(async url => {
                const rssUrl = encodeURIComponent(url);
                const response = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${rssUrl}`);
                return response.json();
            })
        );

        let allItems = [];
        results.forEach(res => {
            if (res.status === 'fulfilled' && res.value && Array.isArray(res.value.items)) {
                allItems = allItems.concat(res.value.items);
            }
        });

        allItems.sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate));

        const validKeywords = [
            'injury', 'injured', 'questionable', 'doubtful', 'probable', 'out', 
            'active', 'starts', 'starting', 'surgery', 'rehab', 'trade', 
            'waived', 'signs', 'contract', 'return', 'practice', 'cleared', 
            'sprain', 'tear', 'ruled', 'lineup', 'roster', 'bench', 'coach'
        ];

        const regexPattern = new RegExp(`\\b(${validKeywords.join('|')})\\b`, 'i');

        let filteredItems = allItems.filter(item => {
            const textToSearch = ((item.title || '') + " " + (item.description || '')).toLowerCase();
            return regexPattern.test(textToSearch);
        });

        // If keyword filter returns 0 items on a quiet day, show latest top sports wire stories
        if (filteredItems.length === 0 && allItems.length > 0) {
            filteredItems = allItems;
        }

        if (filteredItems.length > 0) {
            let html = '';
            
            filteredItems.slice(0, 15).forEach(item => {
                const pubDate = new Date(item.pubDate);
                const timeString = isNaN(pubDate) ? 'LIVE' : pubDate.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
                const dateString = isNaN(pubDate) ? '' : pubDate.toLocaleDateString([], {month: 'short', day: 'numeric'});
                
                const cleanTitle = decodeHtml(item.title || 'Breaking Sports Update');
                let cleanDesc = String(item.description || '').replace(/<[^>]*>?/gm, '').trim();
                cleanDesc = decodeHtml(cleanDesc);
                if (cleanDesc.length > 140) cleanDesc = cleanDesc.substring(0, 140) + '...';

                const titleLower = cleanTitle.toLowerCase();
                let badgeColor = 'text-brand';
                let dotColor = 'bg-brand';
                let severityTag = 'INTEL WIRE';
                
                if (/\b(out|surgery|injury|injured|tear|sprain|doubtful|ruled)\b/i.test(titleLower)) {
                    badgeColor = 'text-redAccent';
                    dotColor = 'bg-redAccent';
                    severityTag = 'INJURY ALERT';
                } else if (/\b(cleared|active|return|starts|starting|signs|trade)\b/i.test(titleLower)) {
                    badgeColor = 'text-neon';
                    dotColor = 'bg-neon';
                    severityTag = 'ROSTER UPDATE';
                }

                const thumbUrl = extractSportsIntelThumbnail(item);
                const encodedPromptTitle = encodeURIComponent(cleanTitle).replace(/'/g, "%27");

                const fallbackBannerHtml = `
                    <div class="h-28 w-full bg-gradient-to-br from-[#0f172a] via-[#091526] to-black relative overflow-hidden flex items-center justify-center border-b border-white/10">
                        <div class="absolute inset-0 opacity-25 bg-[linear-gradient(to_right,#39FF1418_1px,transparent_1px),linear-gradient(to_bottom,#39FF1418_1px,transparent_1px)] bg-[size:16px_16px]"></div>
                        <div class="relative z-10 flex flex-col items-center gap-1 opacity-70">
                            <span class="font-mono text-[9px] text-neon uppercase tracking-widest px-2.5 py-0.5 rounded bg-neon/10 border border-neon/30">${severityTag} // TELEMETRY</span>
                        </div>
                    </div>
                `;

                const bannerHtml = thumbUrl
                    ? `<div class="h-28 w-full relative overflow-hidden border-b border-white/10 bg-black">
                            <img src="${escapeHtml(thumbUrl)}" alt="" class="h-28 w-full object-cover group-hover:scale-105 transition-transform duration-500" onerror="this.parentElement.outerHTML=\`${fallbackBannerHtml.replace(/`/g, '\\`')}\`">
                            <div class="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent pointer-events-none"></div>
                            <span class="absolute bottom-2 left-3 font-mono text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded bg-black/80 border border-white/15 ${badgeColor}">${severityTag}</span>
                       </div>`
                    : fallbackBannerHtml;

                html += `
                    <div class="bg-black/50 border border-white/10 rounded-2xl overflow-hidden hover:border-brand/50 transition-all duration-300 shadow-lg group relative flex flex-col">
                        ${bannerHtml}
                        <div class="p-4 flex flex-col gap-2">
                            <div class="flex justify-between items-center">
                                <span class="${badgeColor} font-black text-[9px] uppercase tracking-widest flex items-center gap-1.5">
                                    <span class="w-1.5 h-1.5 rounded-full ${dotColor} animate-pulse"></span>
                                    ${timeString}${dateString ? ' • ' + dateString : ''}
                                </span>
                                <a href="${item.link}" target="_blank" rel="noopener noreferrer" class="text-[9px] font-mono text-slate-400 hover:text-white uppercase tracking-wider">Source &nearr;</a>
                            </div>
                            
                            <h3 class="font-impact text-white text-sm sm:text-base uppercase tracking-wide leading-snug transition-colors">
                                <a href="${item.link}" target="_blank" rel="noopener noreferrer" class="hover:text-brand">${cleanTitle}</a>
                            </h3>
                            
                            <p class="text-slate-400 font-mono text-[10px] leading-relaxed">${cleanDesc}</p>

                            <div class="pt-2 mt-1 border-t border-white/5 flex justify-end">
                                <button
                                    type="button"
                                    onclick="analyzeSportsHeadlineImpact('${encodedPromptTitle}', event)"
                                    class="px-3 py-1.5 rounded-lg bg-brand/15 hover:bg-brand text-brand hover:text-slate-950 border border-brand/40 font-mono font-bold text-[10px] uppercase tracking-wider transition-all shadow-[0_0_12px_rgba(245,158,11,0.15)] cursor-pointer"
                                >
                                    [ ⚡ Analyze Impact ]
                                </button>
                            </div>
                        </div>
                    </div>
                `;
            });
            container.innerHTML = html;
        } else {
            container.innerHTML = `
                <div class="text-center py-10 bg-white/5 rounded-xl border border-white/10">
                    <span class="text-slate-400 font-black text-[10px] uppercase tracking-widest block mb-2">No Intel Found</span>
                    <span class="text-slate-500 font-mono text-[9px]">No injury or status updates on the wire right now.</span>
                </div>
            `;
        }
    } catch (err) {
        console.error("Intel Fetch Error:", err);
        container.innerHTML = `
            <div class="text-center py-10 bg-red-500/5 rounded-xl border border-red-500/10">
                <span class="text-redAccent font-black text-[10px] uppercase tracking-widest block mb-2">Connection Severed</span>
                <span class="text-slate-500 font-mono text-[9px]">Failed to parse news wire.</span>
            </div>
        `;
    }
}
