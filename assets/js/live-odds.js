// assets/js/live-odds.js
// Terminal Software - Dedicated Live Odds Matrix Engine

let matrixDataHash = "";
let liveMatrixInterval = null;
let currentMatrixSportFilter = "all";
let currentMatrixLeagueFilter = "all";
let globalMatrixData = [];
let isMatrixStandbyMode = false;

function matrixConvertToDecimal(americanStr) {
    if (!americanStr || americanStr === "N/A" || americanStr === "-") return 0;
    const odds = parseFloat(String(americanStr).replace('+', '').replace(/,/g, '').trim());
    if (isNaN(odds) || odds === 0) return 0;
    if (odds > 0) return (odds / 100) + 1;
    if (odds < 0) return (100 / Math.abs(odds)) + 1;
    return 1;
}

// --- STRICT SVG MAPPER & UNIFORM DARK-GLASS PILL HEADER HELPER ---
const MATRIX_BOOK_SVG_MAP = {
    'pinnacle': 'pinnacle.svg',
    'betmgm': 'betmgm.svg',
    'mgm': 'betmgm.svg',
    'betonlineag': 'betonlineag.svg',
    'betonline': 'betonlineag.svg',
    'bovada': 'bovada.svg',
    'draftkings': 'draftkings.svg',
    'dk': 'draftkings.svg',
    'fanduel': 'fanduel.svg',
    'fd': 'fanduel.svg',
    'fanatics': 'fanatics.svg',
    'betrivers': 'betrivers.svg',
    'rivers': 'betrivers.svg',
    'circa': 'circa.svg',
    'circasports': 'circa.svg',
    'prizepicks': 'prizepicks.svg',
    'underdog': 'underdog.svg',
    'underdogfantasy': 'underdog.svg'
};

function getMatrixBookHeaderPill(bookName) {
    const rawUpper = escapeHtml(String(bookName || 'BOOK').toUpperCase().trim());
    const normalized = String(bookName || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    let svgFile = MATRIX_BOOK_SVG_MAP[normalized] || null;
    if (!svgFile && normalized.includes('betonline')) {
        svgFile = 'betonlineag.svg';
    }

    const innerContent = svgFile
        ? `<img src="assets/images/books/${svgFile}" alt="${rawUpper}" class="max-h-4 max-w-full object-contain brightness-110" onerror="this.outerHTML='<span class=\\'text-[9px] font-black text-white uppercase tracking-tighter\\'>${rawUpper}</span>'">`
        : `<span class="text-[9px] font-black text-white uppercase tracking-tighter truncate">${rawUpper}</span>`;

    return `
        <div class="h-7 w-full max-w-[68px] mx-auto px-1.5 bg-white/10 border border-white/15 rounded-md flex items-center justify-center shadow-inner" title="${rawUpper}">
            ${innerContent}
        </div>
    `;
}

// --- DATA PIPELINE (WITH GRACEFUL STANDBY FALLBACK FOR PAUSED API) ---
async function fetchMatrixData() {
    if (typeof db === 'undefined') {
        console.error("Matrix Error: Supabase DB not initialized.");
        return;
    }
    
    try {
        isMatrixStandbyMode = false;
        let query = db.from('raw_odds_matrix')
            .select('*')
            .eq('status', 'active');
            
        if (currentMatrixSportFilter !== 'all') {
            query = query.ilike('sport', `%${currentMatrixSportFilter}%`);
        }

        let { data, error } = await query
            .order('created_at', { ascending: false })
            .limit(10000); 

        if (error) throw error;

        // If active rows are empty or only contain placeholder rows, fall back to archived snapshot
        const validActive = (data || []).filter(r => String(r.status).toLowerCase() !== 'prevent_empty_delete');
        if (validActive.length === 0) {
            let archiveQuery = db.from('raw_odds_matrix').select('*');
            if (currentMatrixSportFilter !== 'all') {
                archiveQuery = archiveQuery.ilike('sport', `%${currentMatrixSportFilter}%`);
            }
            const archiveRes = await archiveQuery.order('created_at', { ascending: false }).limit(2000);
            if (!archiveRes.error && archiveRes.data && archiveRes.data.length > 0) {
                data = archiveRes.data;
                isMatrixStandbyMode = true;
            }
        }
        
        globalMatrixData = data || [];
        if (globalMatrixData.length > 0 && globalMatrixData.every(r => String(r.status || '').toLowerCase() === 'expired')) {
            isMatrixStandbyMode = true;
        }
        renderLiveOddsMatrix();
    } catch (e) {
        console.error("Matrix Fetch Failed:", e);
    }
}

// --- RENDER ENGINE (COMPACT DESKTOP-FIT TABLE-FIXED / PROPORTIONAL GRID) ---
function renderLiveOddsMatrix() {
    const matrixContainer = document.getElementById('matrix-rows-container');
    const headerContainer = document.getElementById('matrix-header-container');
    if (!matrixContainer || !headerContainer) return;

    if (globalMatrixData.length === 0) {
        matrixContainer.innerHTML = `<div class="text-center py-10"><span class="text-neon font-mono text-[10px] tracking-widest uppercase animate-pulse">Awaiting Matrix Telemetry...</span></div>`;
        return;
    }

    // 1. Extract available leagues for the dropdown
    const availableLeagues = new Set();
    globalMatrixData.forEach(edge => {
        if (String(edge.status).toLowerCase() === 'prevent_empty_delete') return;
        const l = String(edge.league || edge.sport || 'UNKNOWN').toUpperCase();
        if (l && l !== 'UNKNOWN') availableLeagues.add(l);
    });

    // Client-side filter for the League dropdown
    const finalData = globalMatrixData.filter(edge => {
        if (String(edge.status).toLowerCase() === 'prevent_empty_delete') return false;
        if (currentMatrixLeagueFilter === 'all') return true;
        const l = String(edge.league || edge.sport || 'UNKNOWN').toUpperCase();
        return l === currentMatrixLeagueFilter;
    });

    const matrixFreshSlot = document.getElementById('sports-matrix-freshness-slot');
    if (matrixFreshSlot && typeof window.renderTelemetryFreshnessPillHtml === 'function') {
        const latestMatrixIso = typeof window.findLatestTelemetryIso === 'function'
            ? window.findLatestTelemetryIso(finalData.length > 0 ? finalData : globalMatrixData)
            : null;
        matrixFreshSlot.innerHTML = latestMatrixIso ? window.renderTelemetryFreshnessPillHtml(latestMatrixIso, 'full') : '';
    }

    // 2. Pivot the Data
    const grouped = {};
    const activeBooksMap = new Map(); // normalizedKey -> rawDisplayName

    finalData.forEach(edge => {
        const key = `${edge.match_name}_${edge.target}_${edge.market}`;
        
        if (!grouped[key]) {
            grouped[key] = {
                match_name: edge.match_name,
                target: edge.target,
                market: edge.market,
                sport: edge.sport,
                league: edge.league || edge.sport,
                time_display: edge.time_display || "LIVE", 
                baseline: edge.market_avg || "N/A",
                odds: {},
                edges: {}
            };
        }
        
        const bookNameRaw = String(edge.sportsbook || edge.book || '').trim();
        let bookKey = bookNameRaw.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (bookKey.includes('betonline')) bookKey = 'betonlineag';
        
        if (bookKey && bookKey !== 'pinnacle') {
            if (!activeBooksMap.has(bookKey)) {
                activeBooksMap.set(bookKey, bookNameRaw);
            }
        }

        grouped[key].odds[bookKey] = edge.odds;
        grouped[key].edges[bookKey] = parseFloat(edge.ev || 0);
        
        if (bookKey === 'pinnacle' && edge.odds && edge.odds !== "N/A") {
            grouped[key].baseline = edge.odds;
        }
    });

    const dynamicColumns = Array.from(activeBooksMap.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([k, raw]) => ({ key: k, raw }));

    // Tightly proportioned CSS grid that fits 100% inside the card on desktop (minmax(0, 1fr))
    const bookColCount = dynamicColumns.length + 1; // Pinnacle + active books
    const gridCols = `grid-template-columns: minmax(95px, 1.35fr) minmax(90px, 1.2fr) repeat(${bookColCount}, minmax(0, 1fr)) 68px;`;
    
    // 3. Build Header: Styled Sport Dropdown + League Dropdown + Standby Pill
    const staticSports = ['all', 'baseball', 'basketball', 'football', 'hockey', 'soccer', 'tennis', 'mma', 'golf'];
    let sportOptions = '';
    staticSports.forEach(sport => {
        const label = sport === 'all' ? 'ALL SPORTS' : sport.toUpperCase();
        sportOptions += `<option value="${sport}" ${currentMatrixSportFilter === sport ? 'selected' : ''}>${label}</option>`;
    });
    
    let leagueOptions = `<option value="all">ALL LEAGUES</option>`;
    Array.from(availableLeagues).sort().forEach(l => {
        leagueOptions += `<option value="${l}" ${currentMatrixLeagueFilter === l ? 'selected' : ''}>${l}</option>`;
    });

    let standbyHtml = '';
    if (isMatrixStandbyMode) {
        standbyHtml = `
            <div class="w-full bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-2.5 mb-4 flex items-center justify-between gap-3 shadow-[0_0_15px_rgba(245,158,11,0.1)]">
                <div class="flex items-center gap-2.5">
                    <span class="w-2 h-2 rounded-full bg-brand animate-pulse"></span>
                    <span class="font-mono text-[10px] sm:text-xs font-bold text-brand uppercase tracking-widest">⏸ LIVE ODDS PIPELINE STANDBY // VIEWING ARCHIVED TELEMETRY SNAPSHOT</span>
                </div>
                <span class="hidden sm:inline-block font-mono text-[9px] text-slate-400 uppercase tracking-widest">ARCHIVE SNAPSHOT</span>
            </div>
        `;
    }

    let sportsHtml = `
    ${standbyHtml}
    <div class="flex flex-wrap items-center justify-between w-full mb-4 gap-3">
        <div class="flex flex-wrap items-center gap-2.5">
            <div class="shrink-0 relative group z-20">
                <select id="matrix-sport-filter" onchange="setMatrixFilter(this.value)" class="bg-black/60 border border-white/10 text-white font-bold uppercase tracking-widest text-[10px] rounded-full px-4 py-1.5 focus:outline-none cursor-pointer hover:border-neon hover:text-neon transition-colors shadow-lg appearance-none w-36 sm:w-44 pr-8">
                    ${sportOptions}
                </select>
                <svg class="w-3 h-3 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none group-hover:text-neon transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M19 9l-7 7-7-7"></path></svg>
            </div>
            <div class="shrink-0 relative group z-20">
                <select id="matrix-league-filter" onchange="setMatrixLeagueFilter(this.value)" class="bg-black/60 border border-white/10 text-white font-bold uppercase tracking-widest text-[10px] rounded-full px-4 py-1.5 focus:outline-none cursor-pointer hover:border-neon hover:text-neon transition-colors shadow-lg appearance-none w-36 sm:w-44 pr-8">
                    ${leagueOptions}
                </select>
                <svg class="w-3 h-3 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none group-hover:text-neon transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M19 9l-7 7-7-7"></path></svg>
            </div>
        </div>
        <span class="font-mono text-[9px] text-slate-500 uppercase tracking-widest hidden sm:inline-block">PINNACLE SHARP BASELINE COMPARISON</span>
    </div>`;

    let headerHtml = `
        ${sportsHtml}
        <div class="w-full overflow-x-auto lg:overflow-x-visible custom-scrollbar">
            <div class="min-w-[680px] lg:min-w-0 w-full">
                <div class="grid w-full text-[10px] font-heading font-black text-slate-400 tracking-wider border-b border-white/10 pb-2.5 mb-2 items-center gap-1" style="${gridCols}">
                    <div class="px-1.5 truncate">MARKET</div>
                    <div class="px-1.5 text-center truncate">TARGET</div>
                    <div class="px-0.5 flex justify-center min-w-0">${getMatrixBookHeaderPill('pinnacle')}</div>
    `;
    
    dynamicColumns.forEach(col => {
        headerHtml += `<div class="px-0.5 flex justify-center min-w-0">${getMatrixBookHeaderPill(col.raw)}</div>`;
    });
    headerHtml += `<div class="px-1 text-center text-cyanAccent text-[9px] font-mono uppercase tracking-wider truncate">CO-PILOT</div></div></div></div>`;
    
    headerContainer.innerHTML = headerHtml;

    // 4. Build HTML Rows
    let html = `<div class="w-full overflow-x-auto lg:overflow-x-visible custom-scrollbar"><div class="max-h-[560px] overflow-y-auto custom-scrollbar min-w-[680px] lg:min-w-0 w-full transition-all pb-4">`;
    let currentMatchName = '';

    Object.values(grouped).forEach(item => {
        const detectedSport = typeof detectSport === 'function' ? detectSport(item) : (item.sport || 'unknown');

        if (item.match_name !== currentMatchName) {
            const teamLogosHtml = typeof generateTeamLogosHtml === 'function'
                ? generateTeamLogosHtml(item, detectedSport, true)
                : '';
            const leagueBadgeHtml = typeof window.getLeagueBadgeHtml === 'function'
                ? window.getLeagueBadgeHtml(item.league, detectedSport)
                : `<span class="px-2 py-0.5 rounded-lg bg-white/10 border border-white/15 font-mono text-[9px] font-black text-white uppercase tracking-widest">${escapeHtml(String(item.league || '').toUpperCase())}</span>`;

            html += `
                <div class="w-full bg-neon/10 backdrop-blur-md border border-neon/25 mt-3 mb-1.5 py-2 px-3 rounded-xl flex justify-between items-center shadow-[0_0_12px_rgba(57,255,20,0.1)] sticky top-0 z-10 gap-2">
                    <div class="flex items-center gap-2.5 min-w-0">
                        ${teamLogosHtml}
                        <span class="font-heading font-black text-white text-xs tracking-wider uppercase truncate">${escapeHtml(item.match_name)}</span>
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                        ${leagueBadgeHtml}
                        <span class="font-mono text-[9px] text-neon uppercase tracking-widest bg-black/50 px-2 py-0.5 rounded-lg border border-neon/30 shrink-0">${escapeHtml(item.time_display)}</span>
                    </div>
                </div>
            `;
            currentMatchName = item.match_name;
        }

        let baselineAm = item.baseline;
        if (item.baseline !== "N/A" && item.baseline !== null) {
            baselineAm = (!String(item.baseline).startsWith('-') && !String(item.baseline).startsWith('+')) ? '+' + item.baseline : item.baseline;
        }

        const sportAwareMarket = typeof window.formatSportMarketLabel === 'function'
            ? window.formatSportMarketLabel(item.market, detectedSport)
            : String(item.market || 'MARKET').toUpperCase();

        // Collect best odds across columns for the [ Ask AI ] prompt
        let bestOddsSummary = [];
        dynamicColumns.forEach(col => {
            if (item.odds[col.key] && item.odds[col.key] !== 'N/A') {
                bestOddsSummary.push(`${col.raw}: ${item.odds[col.key]}`);
            }
        });
        const oddsPromptStr = bestOddsSummary.slice(0, 4).join(', ').replace(/'/g, "\\'") || 'Market Lines';
        const safeMatchJs = String(item.match_name || 'Matchup').replace(/'/g, "\\'");
        const safeTargetJs = `${sportAwareMarket} - ${String(item.target || '')}`.replace(/'/g, "\\'");
        const safeBaselineJs = String(baselineAm || 'N/A').replace(/'/g, "\\'");

        html += `<div class="grid w-full items-center py-2 border-b border-white/5 hover:bg-white/5 transition-colors group gap-1 text-[11px]" style="${gridCols}">`;
        
        html += `
            <div class="px-1.5 min-w-0">
                <span class="font-mono font-bold text-white text-[10px] sm:text-[11px] leading-tight break-words block" title="${escapeHtml(sportAwareMarket)}">${escapeHtml(sportAwareMarket)}</span>
            </div>
            <div class="px-1.5 min-w-0">
                <div class="text-center font-mono text-[9px] sm:text-[10px] text-slate-200 font-bold bg-black/40 py-1 px-1.5 rounded-md border border-white/10 leading-tight truncate" title="${escapeHtml(item.target)}">
                    ${escapeHtml(item.target)}
                </div>
            </div>
            <div class="px-0.5 min-w-0">
                <div class="text-center font-mono text-[11px] text-white font-bold bg-white/5 py-1 rounded-md border border-white/5 tabular-nums truncate">
                    ${escapeHtml(String(baselineAm))}
                </div>
            </div>
        `;

        dynamicColumns.forEach(col => {
            const rawOdds = item.odds[col.key];
            
            if (!rawOdds || rawOdds === "N/A") {
                html += `<div class="px-0.5 text-center font-mono text-[11px] text-slate-600">-</div>`;
                return;
            }

            const am = (!String(rawOdds).startsWith('-') && !String(rawOdds).startsWith('+')) ? '+' + rawOdds : rawOdds;
            const isEdge = item.edges[col.key] > 0;

            if (isEdge) {
                html += `
                <div class="px-0.5 min-w-0">
                    <div class="w-full text-center font-mono text-[11px] font-bold text-black bg-neon py-1 rounded-md shadow-[0_0_10px_rgba(57,255,20,0.6)] tabular-nums truncate">
                        ${escapeHtml(String(am))}
                    </div>
                </div>`;
            } else {
                html += `
                <div class="px-0.5 text-center font-mono text-[11px] text-slate-300 font-bold tabular-nums truncate">
                    ${escapeHtml(String(am))}
                </div>`;
            }
        });

        html += `
            <div class="px-1 flex justify-center">
                <button
                    onclick="triggerSportsAskAI('MATRIX', '${safeMatchJs}', '${safeTargetJs}', '${oddsPromptStr}', '', '${safeBaselineJs}', event)"
                    class="px-1.5 py-1 rounded-md bg-cyanAccent/15 hover:bg-cyanAccent text-cyanAccent hover:text-slate-950 border border-cyanAccent/40 font-mono font-bold text-[8px] sm:text-[9px] uppercase tracking-tighter transition-all whitespace-nowrap cursor-pointer"
                >[ Ask AI ]</button>
            </div>
        </div>`;
    });

    html += `</div></div>`; 

    if (Object.keys(grouped).length === 0) {
        html = `<div class="text-center font-mono text-[10px] text-slate-500 tracking-widest uppercase py-10 w-full">NO ODDS FOUND FOR THIS CATEGORY</div>`;
    }

    matrixContainer.innerHTML = html;
}

window.setMatrixLeagueFilter = function(league) {
    currentMatrixLeagueFilter = league;
    renderLiveOddsMatrix();
};

window.setMatrixFilter = function(sport) {
    currentMatrixSportFilter = sport;
    currentMatrixLeagueFilter = 'all';
    const matrixContainer = document.getElementById('matrix-rows-container');
    if (matrixContainer) {
        matrixContainer.innerHTML = `<div class="text-center py-10"><span class="text-neon font-mono text-[10px] tracking-widest uppercase animate-pulse">Syncing ${sport.toUpperCase()} Telemetry...</span></div>`;
    }
    fetchMatrixData();
};

window.addEventListener('DOMContentLoaded', () => {
    const btnPre = document.getElementById('ev-tab-pre');
    const btnLive = document.getElementById('ev-tab-live');
    const btnMatrix = document.getElementById('ev-tab-matrix');
    
    const evCardsView = document.getElementById('sports-ev-cards-view');
    const matrixView = document.getElementById('sports-matrix-view');
    
    function activateMatrix() {
        if(evCardsView) evCardsView.classList.add('hidden');
        if(matrixView) matrixView.classList.remove('hidden');
        
        if(btnMatrix) btnMatrix.className = "px-6 py-2.5 rounded-xl font-heading text-xs font-black uppercase tracking-widest transition-all duration-300 bg-white/10 text-white shadow-md";
        if(btnPre) btnPre.className = "px-6 py-2.5 rounded-xl font-heading text-xs font-black uppercase tracking-widest transition-all duration-300 text-slate-500 hover:text-white border border-transparent";
        if(btnLive) btnLive.className = "px-6 py-2.5 rounded-xl font-heading text-xs font-black uppercase tracking-widest transition-all duration-300 text-slate-500 hover:text-white border border-transparent";
        
        fetchMatrixData();
        if (liveMatrixInterval) clearInterval(liveMatrixInterval);
        liveMatrixInterval = setInterval(fetchMatrixData, 15000);
    }
    
    function revertToCards() {
        if(matrixView) matrixView.classList.add('hidden');
        if(evCardsView) evCardsView.classList.remove('hidden');
        
        if(btnMatrix) btnMatrix.className = "px-6 py-2.5 rounded-xl font-heading text-xs font-black uppercase tracking-widest transition-all duration-300 text-slate-500 hover:text-white border border-transparent";
        if (liveMatrixInterval) clearInterval(liveMatrixInterval);
    }
    
    if (btnMatrix) btnMatrix.addEventListener('click', activateMatrix);
    if(btnPre) btnPre.addEventListener('click', revertToCards);
    if(btnLive) btnLive.addEventListener('click', revertToCards);
});
