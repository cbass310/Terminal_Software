// assets/js/live-bridge.js
// Terminal Software — $0 Temporary Live Sportsboard, Odds & Ledger Bridge
// Standalone module designed for one-line switchback when paid Odds API reactivates.

const TEMP_BRIDGE_DEFAULT = true;

(function (globalScope) {
    'use strict';

    if (typeof window !== 'undefined') {
        window.TEMP_BRIDGE_DEFAULT = TEMP_BRIDGE_DEFAULT;
    }

    const BRIDGE_LEAGUES = [
        { id: 'nfl', label: 'NFL', sport: 'football', league: 'nfl', path: 'football/nfl' },
        { id: 'nba', label: 'NBA', sport: 'basketball', league: 'nba', path: 'basketball/nba' },
        { id: 'nhl', label: 'NHL', sport: 'hockey', league: 'nhl', path: 'hockey/nhl' },
        { id: 'ncaaf', label: 'NCAAF', sport: 'football', league: 'college-football', path: 'football/college-football' },
        { id: 'ncaab', label: 'NCAAB', sport: 'basketball', league: 'mens-college-basketball', path: 'basketball/mens-college-basketball' },
        { id: 'mlb', label: 'MLB', sport: 'baseball', league: 'mlb', path: 'baseball/mlb' },
        { id: 'wnba', label: 'WNBA', sport: 'basketball', league: 'wnba', path: 'basketball/wnba' },
        { id: 'mls', label: 'MLS', sport: 'soccer', league: 'usa.1', path: 'soccer/usa.1' }
    ];

    const POLL_INTERVAL_MS = 60000;

    // =========================================================================
    // 1. PURE LOGIC & DATA TRANSFORMATION HELPERS (TESTABLE VIA node:test)
    // =========================================================================

    function escapeBridgeHtml(unsafe) {
        if (unsafe === null || unsafe === undefined) return '';
        return String(unsafe)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function normalizeAmericanOdds(raw) {
        if (raw === null || raw === undefined || raw === '') return null;
        const cleaned = String(raw).trim().toUpperCase();
        if (cleaned === 'EVEN' || cleaned === 'PK' || cleaned === 'PICK') return '+100';
        const num = parseInt(cleaned.replace(/[^0-9+-]/g, ''), 10);
        if (isNaN(num) || num === 0) return null;
        return num > 0 ? `+${num}` : `${num}`;
    }

    function americanToImpliedProbability(americanInput) {
        const normalized = normalizeAmericanOdds(americanInput);
        if (!normalized) return null;
        const odds = parseInt(normalized, 10);
        if (isNaN(odds) || odds === 0) return null;
        let prob = 0;
        if (odds < 0) {
            prob = (Math.abs(odds) / (Math.abs(odds) + 100)) * 100;
        } else {
            prob = (100 / (odds + 100)) * 100;
        }
        return `${prob.toFixed(1)}%`;
    }

    function formatMoneylineDisplay(americanInput, formatMode = 'american') {
        const normalized = normalizeAmericanOdds(americanInput);
        if (!normalized) return '—';
        if (formatMode === 'implied') {
            return americanToImpliedProbability(normalized) || '—';
        }
        return normalized;
    }

    function sanitizeOddsProvider(rawProvider) {
        const name = String(rawProvider || '').trim();
        if (!name) return 'Consensus';
        // Strict white-label rule: never display ESPN branding anywhere on the board
        if (/espn/i.test(name)) return 'Consensus';
        return name;
    }

    function parseSpreadPair(detailsStr, awayAbbr, homeAbbr) {
        const details = String(detailsStr || '').trim();
        if (!details) return { primary: null, awaySpread: null, homeSpread: null };
        if (/^even$/i.test(details) || /^pk$/i.test(details)) {
            return {
                primary: 'PK',
                awaySpread: `${awayAbbr} PK`,
                homeSpread: `${homeAbbr} PK`
            };
        }
        const match = details.match(/^([A-Za-z0-9.&]+)\s+([+-]?\d+(?:\.\d+)?)$/);
        if (!match) {
            return { primary: details, awaySpread: details, homeSpread: null };
        }
        const teamToken = match[1].toUpperCase();
        const spreadNum = parseFloat(match[2]);
        if (isNaN(spreadNum)) {
            return { primary: details, awaySpread: details, homeSpread: null };
        }
        const fmt = (n) => (n > 0 ? `+${n}` : `${n}`);
        if (teamToken === String(awayAbbr || '').toUpperCase()) {
            return {
                primary: `${awayAbbr} ${fmt(spreadNum)}`,
                awaySpread: `${awayAbbr} ${fmt(spreadNum)}`,
                homeSpread: `${homeAbbr} ${fmt(-spreadNum)}`
            };
        }
        if (teamToken === String(homeAbbr || '').toUpperCase()) {
            return {
                primary: `${homeAbbr} ${fmt(spreadNum)}`,
                awaySpread: `${awayAbbr} ${fmt(-spreadNum)}`,
                homeSpread: `${homeAbbr} ${fmt(spreadNum)}`
            };
        }
        return {
            primary: `${teamToken} ${fmt(spreadNum)}`,
            awaySpread: `${teamToken} ${fmt(spreadNum)}`,
            homeSpread: null
        };
    }

    function parseScoreboardEvent(event, leagueConfig, nowMs = Date.now(), options = {}) {
        if (!event || !leagueConfig) return null;
        const comp = Array.isArray(event.competitions) ? event.competitions[0] : null;
        const statusType = event.status?.type || comp?.status?.type || {};
        const state = statusType.state || 'pre'; // 'in', 'pre', 'post'
        const startTimeMs = event.date ? new Date(event.date).getTime() : nowMs;
        const timeDiff = startTimeMs - nowMs;

        const maxPastMs = 36 * 60 * 60 * 1000;
        const maxFutureMs = 72 * 60 * 60 * 1000;

        // Auto-hide off-season or stale events unless bypassed for deep-linked summary games
        if (!options.ignoreWindow) {
            if (state === 'post' && Math.abs(timeDiff) > maxPastMs) return null;
            if (state === 'pre' && (timeDiff < -12 * 3600 * 1000 || timeDiff > maxFutureMs)) return null;
        }

        if (!comp || !Array.isArray(comp.competitors)) return null;

        const homeComp = comp.competitors.find(c => c.homeAway === 'home');
        const awayComp = comp.competitors.find(c => c.homeAway === 'away');
        if (!homeComp || !awayComp) return null;

        const oddsObj = Array.isArray(comp.odds) && comp.odds.length > 0 ? comp.odds[0] : null;

        const awayAbbr = String(awayComp.team?.abbreviation || (awayComp.team?.shortDisplayName || awayComp.team?.name || 'AWY').substring(0, 3)).toUpperCase();
        const homeAbbr = String(homeComp.team?.abbreviation || (homeComp.team?.shortDisplayName || homeComp.team?.name || 'HME').substring(0, 3)).toUpperCase();

        const rawAwayML = oddsObj?.awayTeamOdds?.moneyLine
            ?? oddsObj?.moneyline?.away?.close?.odds
            ?? oddsObj?.moneyline?.away?.open?.odds
            ?? null;
        const rawHomeML = oddsObj?.homeTeamOdds?.moneyLine
            ?? oddsObj?.moneyline?.home?.close?.odds
            ?? oddsObj?.moneyline?.home?.open?.odds
            ?? null;

        const awayML = normalizeAmericanOdds(rawAwayML);
        const homeML = normalizeAmericanOdds(rawHomeML);
        const spreadDetails = oddsObj?.details ? String(oddsObj.details).trim() : null;
        const overUnder = (oddsObj && oddsObj.overUnder !== undefined && oddsObj.overUnder !== null && !isNaN(parseFloat(oddsObj.overUnder)))
            ? parseFloat(oddsObj.overUnder)
            : null;
        const provider = oddsObj ? sanitizeOddsProvider(oddsObj.provider?.name) : null;

        const awaySpreadOdds = normalizeAmericanOdds(
            oddsObj?.awayTeamOdds?.spreadOdds ?? oddsObj?.pointSpread?.away?.close?.odds ?? '-110'
        ) || '-110';
        const homeSpreadOdds = normalizeAmericanOdds(
            oddsObj?.homeTeamOdds?.spreadOdds ?? oddsObj?.pointSpread?.home?.close?.odds ?? '-110'
        ) || '-110';
        const overOdds = normalizeAmericanOdds(oddsObj?.overOdds ?? oddsObj?.total?.over?.close?.odds ?? '-110') || '-110';
        const underOdds = normalizeAmericanOdds(oddsObj?.underOdds ?? oddsObj?.total?.under?.close?.odds ?? '-110') || '-110';

        const statusObj = event.status || comp?.status || {};
        const priority = state === 'in' ? 1 : (state === 'pre' ? 2 : 3);
        const statusShort = statusType.shortDetail || statusType.detail || (state === 'in' ? 'LIVE' : state === 'post' ? 'FINAL' : 'SCHED');
        const period = Number(statusObj.period) || 0;
        const clock = (statusObj.clock !== undefined && statusObj.clock !== null && Number.isFinite(Number(statusObj.clock)))
            ? Number(statusObj.clock)
            : null;
        const displayClock = statusObj.displayClock ? String(statusObj.displayClock).trim() : '';

        return {
            id: String(event.id || `${leagueConfig.id}_${awayAbbr}_${homeAbbr}`),
            leagueId: leagueConfig.id,
            leagueLabel: leagueConfig.label,
            sportSlug: leagueConfig.sport,
            leagueSlug: leagueConfig.league,
            state,
            priority,
            isLive: state === 'in',
            startTimeMs,
            statusShort,
            statusDetail: statusType.detail || statusShort,
            period,
            clock,
            displayClock,
            venue: comp.venue?.fullName || '',
            broadcast: comp.broadcasts?.[0]?.names?.[0] || comp.geoBroadcasts?.[0]?.media?.shortName || '',
            matchName: `${awayAbbr} @ ${homeAbbr}`,
            away: {
                abbr: awayAbbr,
                shortName: awayComp.team?.shortDisplayName || awayComp.team?.name || awayAbbr,
                displayName: awayComp.team?.displayName || awayComp.team?.name || awayAbbr,
                logo: awayComp.team?.logo || (awayComp.team?.logos && awayComp.team.logos[0]?.href) || '',
                record: awayComp.records?.[0]?.summary || '',
                score: state === 'pre' ? '—' : String(awayComp.score ?? '0'),
                winner: Boolean(awayComp.winner),
                moneyline: awayML,
                linescores: Array.isArray(awayComp.linescores) ? awayComp.linescores : []
            },
            home: {
                abbr: homeAbbr,
                shortName: homeComp.team?.shortDisplayName || homeComp.team?.name || homeAbbr,
                displayName: homeComp.team?.displayName || homeComp.team?.name || homeAbbr,
                logo: homeComp.team?.logo || (homeComp.team?.logos && homeComp.team.logos[0]?.href) || '',
                record: homeComp.records?.[0]?.summary || '',
                score: state === 'pre' ? '—' : String(homeComp.score ?? '0'),
                winner: Boolean(homeComp.winner),
                moneyline: homeML,
                linescores: Array.isArray(homeComp.linescores) ? homeComp.linescores : []
            },
            odds: {
                details: spreadDetails,
                overUnder,
                provider,
                awayML,
                homeML,
                awaySpreadOdds,
                homeSpreadOdds,
                overOdds,
                underOdds
            }
        };
    }

    function sortBridgeGames(games) {
        return (Array.isArray(games) ? games.slice() : []).sort((a, b) => {
            if (a.priority !== b.priority) return a.priority - b.priority;
            if (a.state === 'post' && b.state === 'post') {
                return b.startTimeMs - a.startTimeMs; // Most recent finals first
            }
            return a.startTimeMs - b.startTimeMs; // Earliest upcoming/live first
        });
    }

    function filterBridgeGames(games, filters = {}) {
        const { league = 'all', liveOnly = false, search = '' } = filters;
        const q = String(search || '').trim().toLowerCase();
        return (Array.isArray(games) ? games : []).filter(game => {
            if (league && league !== 'all' && game.leagueId !== league) return false;
            if (liveOnly && !game.isLive) return false;
            if (q) {
                const haystack = `${game.leagueLabel} ${game.matchName} ${game.away.displayName} ${game.away.shortName} ${game.away.abbr} ${game.home.displayName} ${game.home.shortName} ${game.home.abbr} ${game.odds?.details || ''}`.toLowerCase();
                if (!haystack.includes(q)) return false;
            }
            return true;
        });
    }

    const SLATE_ABBR_ALIASES = {
        nba: {
            GS: 'GSW', NO: 'NOP', NY: 'NYK', SA: 'SAS',
            PHO: 'PHX', BRK: 'BKN', WSH: 'WAS', UTAH: 'UTA'
        },
        nfl: {
            WAS: 'WSH', LA: 'LAR', STL: 'LAR', JAC: 'JAX', OAK: 'LV', SD: 'LAC'
        },
        nhl: {
            LA: 'LAK', NJ: 'NJD', SJ: 'SJS', TB: 'TBL',
            MON: 'MTL', WAS: 'WSH', CLB: 'CBJ', ARI: 'UTA', UTAH: 'UTA'
        }
    };

    function normalizeSlateTeamAbbr(leagueId, rawAbbr) {
        const lg = String(leagueId || '').trim().toLowerCase();
        const clean = String(rawAbbr || '').trim().toUpperCase();
        if (!clean) return '';
        const aliasMap = SLATE_ABBR_ALIASES[lg];
        return (aliasMap && aliasMap[clean]) ? aliasMap[clean] : clean;
    }

    function buildTerminalLiveSlate(games) {
        const slate = { nba: {}, nfl: {}, nhl: {} };
        const supported = new Set(['nba', 'nfl', 'nhl']);
        (Array.isArray(games) ? games : []).forEach(game => {
            if (!game || !supported.has(game.leagueId)) return;
            if (game.state === 'post') return;

            const lg = game.leagueId;
            const awayAbbr = normalizeSlateTeamAbbr(lg, game.away && game.away.abbr);
            const homeAbbr = normalizeSlateTeamAbbr(lg, game.home && game.home.abbr);
            if (!awayAbbr || !homeAbbr) return;

            const statusText = game.isLive
                ? String(game.statusShort || 'LIVE').replace(/^in progress\s*/i, '').trim() || 'LIVE'
                : (game.statusShort || 'TONIGHT');

            const gameTime = game.isLive ? 'LIVE' : statusText;
            const spread = (game.odds && game.odds.details) ? String(game.odds.details) : null;
            const total = (game.odds && game.odds.overUnder !== null && game.odds.overUnder !== undefined)
                ? game.odds.overUnder
                : null;

            slate[lg][awayAbbr] = {
                opponentAbbr: homeAbbr,
                opponentName: (game.home && (game.home.displayName || game.home.shortName)) || homeAbbr,
                isHome: false,
                isLive: Boolean(game.isLive),
                statusText,
                spread,
                total,
                moneyline: (game.odds && game.odds.awayML) || (game.away && game.away.moneyline) || null,
                opponentMoneyline: (game.odds && game.odds.homeML) || (game.home && game.home.moneyline) || null,
                gameTime,
                awayAbbr,
                homeAbbr,
                gameId: game.id || ''
            };

            slate[lg][homeAbbr] = {
                opponentAbbr: awayAbbr,
                opponentName: (game.away && (game.away.displayName || game.away.shortName)) || awayAbbr,
                isHome: true,
                isLive: Boolean(game.isLive),
                statusText,
                spread,
                total,
                moneyline: (game.odds && game.odds.homeML) || (game.home && game.home.moneyline) || null,
                opponentMoneyline: (game.odds && game.odds.awayML) || (game.away && game.away.moneyline) || null,
                gameTime,
                awayAbbr,
                homeAbbr,
                gameId: game.id || ''
            };
        });
        return slate;
    }

    function buildBetSidesForGame(game) {
        if (!game) return [];
        const sides = [];
        const awayAbbr = game.away.abbr;
        const homeAbbr = game.home.abbr;

        if (game.odds?.awayML) {
            sides.push({
                label: `${awayAbbr} ML`,
                target: `${awayAbbr} ML`,
                odds: game.odds.awayML,
                market: 'MONEYLINE'
            });
        } else {
            sides.push({
                label: `${awayAbbr} ML`,
                target: `${awayAbbr} ML`,
                odds: '-110',
                market: 'MONEYLINE'
            });
        }

        if (game.odds?.homeML) {
            sides.push({
                label: `${homeAbbr} ML`,
                target: `${homeAbbr} ML`,
                odds: game.odds.homeML,
                market: 'MONEYLINE'
            });
        } else {
            sides.push({
                label: `${homeAbbr} ML`,
                target: `${homeAbbr} ML`,
                odds: '-110',
                market: 'MONEYLINE'
            });
        }

        if (game.odds?.details) {
            const pair = parseSpreadPair(game.odds.details, awayAbbr, homeAbbr);
            if (pair.awaySpread) {
                sides.push({
                    label: pair.awaySpread,
                    target: pair.awaySpread,
                    odds: game.odds.awaySpreadOdds || '-110',
                    market: 'SPREAD'
                });
            }
            if (pair.homeSpread && pair.homeSpread !== pair.awaySpread) {
                sides.push({
                    label: pair.homeSpread,
                    target: pair.homeSpread,
                    odds: game.odds.homeSpreadOdds || '-110',
                    market: 'SPREAD'
                });
            }
        }

        if (game.odds?.overUnder !== null && game.odds?.overUnder !== undefined) {
            sides.push({
                label: `OVER ${game.odds.overUnder}`,
                target: `OVER ${game.odds.overUnder}`,
                odds: game.odds.overOdds || '-110',
                market: 'TOTAL'
            });
            sides.push({
                label: `UNDER ${game.odds.overUnder}`,
                target: `UNDER ${game.odds.overUnder}`,
                odds: game.odds.underOdds || '-110',
                market: 'TOTAL'
            });
        }

        return sides;
    }

    function formatPreGameTime(startTimeMs, fallbackText) {
        if (!startTimeMs) return fallbackText || 'SCHED';
        try {
            const dt = new Date(startTimeMs);
            const now = new Date();
            const isToday = dt.toDateString() === now.toDateString();
            const timeStr = dt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
            if (isToday) return timeStr;
            const dayStr = dt.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
            return `${dayStr} ${timeStr}`;
        } catch (e) {
            return fallbackText || 'SCHED';
        }
    }

    function hasBridgeOddsData(game) {
        if (!game) return false;
        const o = game.odds || {};
        const spreadText = o.details ? String(o.details).trim() : '';
        const hasSpread = Boolean(spreadText && spreadText !== '-' && spreadText !== '—');
        const hasTotal = o.overUnder !== null && o.overUnder !== undefined && String(o.overUnder).trim() !== '' && String(o.overUnder).trim() !== '-' && String(o.overUnder).trim() !== '—';
        const hasAwayML = Boolean(normalizeAmericanOdds(game.away?.moneyline ?? o.awayML));
        const hasHomeML = Boolean(normalizeAmericanOdds(game.home?.moneyline ?? o.homeML));
        return hasSpread || hasTotal || hasAwayML || hasHomeML;
    }

    function computeTelemetryBadgeState(games, isLoading = false, dateMode = 'today') {
        const list = Array.isArray(games) ? games : [];
        const totalGamesCount = list.length;
        const isYesterday = String(dateMode || '').trim().toLowerCase() === 'yesterday';
        const liveGamesCount = list.filter(g => g && (g.isLive || g.state === 'in')).length;
        const upcomingGamesCount = list.filter(g => g && g.state === 'pre').length;

        if (isLoading && totalGamesCount === 0) {
            return {
                mode: 'syncing',
                text: isYesterday ? 'SYNCING YESTERDAY...' : 'SYNCING SLATE...',
                pillClass: 'inline-flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-black/60 border border-cyanAccent/35 shadow-[0_0_16px_rgba(6,182,212,0.14)] shrink-0',
                dotClass: 'w-2 h-2 rounded-full bg-cyanAccent animate-pulse',
                textClass: 'font-mono text-[10px] font-bold text-cyanAccent uppercase tracking-widest'
            };
        }

        if (isYesterday) {
            return {
                mode: 'yesterday',
                text: totalGamesCount > 0 ? `YESTERDAY FINALS • ${totalGamesCount} GAMES` : 'YESTERDAY SLATE',
                pillClass: 'inline-flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-cyanAccent/10 border border-cyanAccent/40 shadow-[0_0_14px_rgba(6,182,212,0.12)] shrink-0',
                dotClass: 'w-2 h-2 rounded-full bg-cyanAccent',
                textClass: 'font-mono text-[10px] font-bold text-cyanAccent uppercase tracking-widest'
            };
        }

        if (liveGamesCount > 0) {
            return {
                mode: 'live',
                text: `${liveGamesCount} GAMES LIVE`,
                pillClass: 'inline-flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-redAccent/10 border border-redAccent/45 shadow-[0_0_16px_rgba(239,68,68,0.2)] shrink-0',
                dotClass: 'w-2 h-2 rounded-full bg-redAccent animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.9)]',
                textClass: 'font-mono text-[10px] font-black text-redAccent uppercase tracking-widest'
            };
        }

        if (upcomingGamesCount > 0) {
            return {
                mode: 'scheduled',
                text: `${totalGamesCount} GAMES SCHEDULED`,
                pillClass: 'inline-flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-cyanAccent/10 border border-cyanAccent/35 shadow-[0_0_14px_rgba(6,182,212,0.12)] shrink-0',
                dotClass: 'w-2 h-2 rounded-full bg-cyanAccent shadow-[0_0_6px_rgba(6,182,212,0.75)]',
                textClass: 'font-mono text-[10px] font-bold text-cyanAccent uppercase tracking-widest'
            };
        }

        return {
            mode: 'final',
            text: 'FINAL SCORES UPDATED',
            pillClass: 'inline-flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-emerald-500/10 border border-emerald-400/35 shadow-[0_0_12px_rgba(16,185,129,0.1)] shrink-0',
            dotClass: 'w-2 h-2 rounded-full bg-emerald-400',
            textClass: 'font-mono text-[10px] font-bold text-emerald-300 uppercase tracking-widest'
        };
    }

    function renderOddsProviderLogoPill(providerName, extraClass = '') {
        const cleanName = String(providerName || '').trim();
        if (!cleanName) return '';
        const normalized = cleanName.toLowerCase().replace(/[^a-z0-9]/g, '');
        const safeName = escapeBridgeHtml(cleanName);
        const safeUpper = escapeBridgeHtml(cleanName.toUpperCase());
        const clsSuffix = extraClass ? ` ${extraClass}` : '';

        const knownBookSlugs = {
            draftkings: 'draftkings', dk: 'draftkings',
            fanduel: 'fanduel', fd: 'fanduel',
            betmgm: 'betmgm', mgm: 'betmgm',
            betrivers: 'betrivers', rivers: 'betrivers',
            betonline: 'betonlineag', betonlineag: 'betonlineag',
            bovada: 'bovada',
            circa: 'circa', circasports: 'circa',
            fanatics: 'fanatics',
            pinnacle: 'pinnacle',
            prizepicks: 'prizepicks',
            underdog: 'underdog', underdogfantasy: 'underdog'
        };

        const slug = knownBookSlugs[normalized];
        if (typeof window !== 'undefined' && typeof window.getSportsbookLogo === 'function' && slug) {
            const logoHtml = window.getSportsbookLogo(cleanName, 'h-3.5 w-auto object-contain brightness-125');
            return `<span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white/10 border border-white/10 shrink-0${clsSuffix}" title="Market Line Source: ${safeName}">${logoHtml}</span>`;
        }

        if (slug) {
            return `<span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white/10 border border-white/10 shrink-0${clsSuffix}" title="Market Line Source: ${safeName}"><img src="assets/images/books/${slug}.svg" alt="${safeName}" class="h-3.5 w-auto object-contain brightness-125" onerror="this.outerHTML='<span class=\\'text-[10px] font-black text-white\\'>${safeUpper}</span>'"></span>`;
        }

        return `<span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white/5 border border-white/10 font-mono text-[9px] font-bold uppercase tracking-widest text-slate-400 shrink-0${clsSuffix}" title="Market Line Source: ${safeName}">${safeUpper}</span>`;
    }

    // =========================================================================
    // 1B. COMPACT FOOTBALL GAMECAST // LIVE DRIVE & FIELD VISUALIZER HELPERS
    // =========================================================================

    function isFootballGame(game) {
        if (!game) return false;
        const leagueId = String(game.leagueId || '').toLowerCase();
        const sportSlug = String(game.sportSlug || '').toLowerCase();
        const leagueSlug = String(game.leagueSlug || '').toLowerCase();
        return leagueId === 'nfl' || leagueId === 'ncaaf' || sportSlug === 'football' || leagueSlug === 'nfl' || leagueSlug === 'college-football';
    }

    function normalizeTeamHexColor(rawColor, fallback = '#1e293b') {
        const cleaned = String(rawColor || '').trim().replace(/^#/, '');
        if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
            return `#${cleaned.toLowerCase()}`;
        }
        return fallback;
    }

    function hexToRgbTupleBridge(hex, fallbackHex = '#06b6d4') {
        const norm = normalizeTeamHexColor(hex, fallbackHex).slice(1);
        return [
            parseInt(norm.slice(0, 2), 16),
            parseInt(norm.slice(2, 4), 16),
            parseInt(norm.slice(4, 6), 16)
        ];
    }

    function getBridgeStudioGlowHex(rawColor, altRawColor, fallbackHex = '#06b6d4') {
        const checkHex = (hex) => {
            const clean = normalizeTeamHexColor(hex, '');
            if (!clean) return null;
            const [r, g, b] = hexToRgbTupleBridge(clean);
            const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
            const chroma = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
            if (lum >= 0.14 || (lum >= 0.045 && chroma >= 0.22)) {
                if (lum < 0.22) {
                    const mix = Math.min(0.8, (0.24 - lum) / Math.max(0.01, 1 - lum));
                    const lift = (v) => Math.max(0, Math.min(255, Math.round(v + (255 - v) * mix))).toString(16).padStart(2, '0');
                    return `#${lift(r)}${lift(g)}${lift(b)}`;
                }
                return clean;
            }
            return null;
        };
        const primaryGlow = checkHex(rawColor);
        if (primaryGlow) return primaryGlow;
        const altGlow = checkHex(altRawColor);
        if (altGlow) return altGlow;
        return normalizeTeamHexColor(fallbackHex, '#06b6d4');
    }

    function renderBridgeCardStudioAccentProps(awayColor, homeColor) {
        const awayGlow = getBridgeStudioGlowHex(awayColor, null, '#06b6d4');
        const homeGlow = getBridgeStudioGlowHex(homeColor, null, '#39ff14');
        const [ar, ag, ab] = hexToRgbTupleBridge(awayGlow, '#06b6d4');
        const [hr, hg, hb] = hexToRgbTupleBridge(homeGlow, '#39ff14');
        const cardStyle = `background-image:linear-gradient(135deg, rgba(${ar},${ag},${ab},0.13) 0%, rgba(2,6,23,0) 45%, rgba(${hr},${hg},${hb},0.13) 100%); border-top-color:rgba(${hr},${hg},${hb},0.35);`;
        const barHtml = `<div aria-hidden="true" data-studio-accent-bar="true" class="h-[2px] w-full rounded-full mb-2" style="background:linear-gradient(90deg, rgba(${ar},${ag},${ab},0.85), rgba(255,255,255,0.12) 50%, rgba(${hr},${hg},${hb},0.85));"></div>`;
        return { awayGlow, homeGlow, cardStyle, barHtml };
    }

    function clampYardLine(val) {
        const num = Number(val);
        if (!Number.isFinite(num)) return 50;
        return Math.max(0, Math.min(100, num));
    }

    /**
     * Parse a possession text token like "BOIS 26", "TEX 35", or "50" onto a
     * 0 (Away Endzone) -> 100 (Home Endzone) field coordinate scale.
     */
    function parsePossessionYardLine(possessionText, awayAbbr, homeAbbr) {
        const raw = String(possessionText || '').trim().toUpperCase();
        if (!raw) return null;
        if (raw === '50' || raw === 'MID' || raw === 'MIDFIELD') return 50;

        const m = raw.match(/^([A-Z0-9.&]+)\s+(\d{1,2})$/);
        if (!m) {
            const plainNum = Number(raw);
            return Number.isFinite(plainNum) && plainNum >= 0 && plainNum <= 100 ? plainNum : null;
        }
        const teamToken = m[1];
        const yd = parseInt(m[2], 10);
        if (isNaN(yd) || yd < 0 || yd > 50) return null;

        const awayUpper = String(awayAbbr || '').trim().toUpperCase();
        const homeUpper = String(homeAbbr || '').trim().toUpperCase();
        if (awayUpper && teamToken === awayUpper) return yd;
        if (homeUpper && teamToken === homeUpper) return 100 - yd;
        return null;
    }

    const NON_SCRIMMAGE_TYPE_RE = /^(?:timeout|official\s+timeout|tv\s+timeout|media\s+timeout|injury\s+timeout|team\s+timeout|charged\s+timeout|end\s+period|end\s+quarter|end\s+of\s+(?:1st|2nd|3rd|4th|first|second|third|fourth|the)?\s*(?:quarter|half|period|game|regulation)|two[-\s]?minute\s+warning|2[-\s]?minute\s+warning|halftime|coin\s+toss|start\s+of\s+(?:period|quarter|half|game))/i;
    const NON_SCRIMMAGE_TEXT_RE = /\b(?:official\s+timeout|tv\s+timeout|media\s+timeout|injury\s+timeout|team\s+timeout|charged\s+timeout|timeout\s+#?\d*(?:\s+by|\s+at)?|end\s+(?:of\s+)?(?:1st|2nd|3rd|4th|first|second|third|fourth|the)?\s*(?:quarter|half|period|game|regulation)|end\s+quarter|end\s+period|two[-\s]?minute\s+warning|2[-\s]?minute\s+warning|halftime|coin\s+toss)\b/i;
    const ACTIVE_SCRIMMAGE_VERB_RE = /\b(?:pass(?:es|ed|ing)?|rush(?:es|ed|ing)?|sacked|punt(?:s|ed|ing)?|field\s+goal|kickoff|kicks|kneels|spiked|extra\s+point|two-point|scrambles|intercepted|fumble)\b/i;

    /**
     * Return true for administrative feed entries (Timeouts, Quarter Breaks, Two-Minute Warning, etc.)
     * that should NOT overwrite the 3D field choreography or LAST PLAY Playbook card.
     */
    function isNonScrimmagePlay(play) {
        if (!play || typeof play !== 'object') return true;
        const typeText = String(play?.type?.text || play?.type?.abbreviation || '').trim();
        const text = String(play?.text || play?.shortText || '').trim();
        if (!typeText && !text) return true;

        if (typeText && NON_SCRIMMAGE_TYPE_RE.test(typeText)) {
            return true;
        }
        if (/^timeout\b/i.test(text)) {
            return true;
        }
        const combined = `${typeText} ${text}`.trim();
        if (NON_SCRIMMAGE_TEXT_RE.test(combined) && !ACTIVE_SCRIMMAGE_VERB_RE.test(combined)) {
            return true;
        }
        return false;
    }

    /**
     * Walk backward through current drive and previous drives to pick the most recent
     * real scrimmage play, skipping administrative stoppages.
     */
    function selectLatestScrimmagePlay(summaryData) {
        const currentDrive = summaryData?.drives?.current || {};
        const currentPlays = Array.isArray(currentDrive.plays) ? currentDrive.plays : [];

        for (let i = currentPlays.length - 1; i >= 0; i--) {
            if (!isNonScrimmagePlay(currentPlays[i])) {
                return { play: currentPlays[i], drive: currentDrive, fromCurrentDrive: true };
            }
        }

        const prevDrives = Array.isArray(summaryData?.drives?.previous) ? summaryData.drives.previous : [];
        for (let d = prevDrives.length - 1; d >= 0; d--) {
            const drv = prevDrives[d];
            const drvPlays = Array.isArray(drv?.plays) ? drv.plays : [];
            for (let i = drvPlays.length - 1; i >= 0; i--) {
                if (!isNonScrimmagePlay(drvPlays[i])) {
                    return { play: drvPlays[i], drive: drv, fromCurrentDrive: false };
                }
            }
        }

        const flatPlays = Array.isArray(summaryData?.plays) ? summaryData.plays : [];
        for (let i = flatPlays.length - 1; i >= 0; i--) {
            if (!isNonScrimmagePlay(flatPlays[i])) {
                return { play: flatPlays[i], drive: currentDrive, fromCurrentDrive: true };
            }
        }

        return {
            play: currentPlays.length > 0 ? currentPlays[currentPlays.length - 1] : null,
            drive: currentDrive,
            fromCurrentDrive: true
        };
    }

    function extractPlayYardLineCoords(play, awayAbbr, homeAbbr) {
        if (!play || typeof play !== 'object') {
            return { startYardLine: null, endYardLine: null, ballOnText: '' };
        }
        const rawEndPossText = String(play?.end?.possessionText || '').trim();
        const rawStartPossText = String(play?.start?.possessionText || '').trim();
        const ballOnText = (rawEndPossText || rawStartPossText || '').toUpperCase();

        const endPosCoord = parsePossessionYardLine(rawEndPossText, awayAbbr, homeAbbr);
        const startPosCoord = parsePossessionYardLine(rawStartPossText, awayAbbr, homeAbbr);

        const rawEndNum = play?.end?.yardLine !== undefined && play?.end?.yardLine !== null && play?.end?.yardLine !== ''
            ? Number(play.end.yardLine)
            : NaN;
        const rawStartNum = play?.start?.yardLine !== undefined && play?.start?.yardLine !== null && play?.start?.yardLine !== ''
            ? Number(play.start.yardLine)
            : NaN;

        let invertRawYardLine = false;
        if (endPosCoord !== null && Number.isFinite(rawEndNum)) {
            if (Math.abs(rawEndNum - endPosCoord) > 1 && Math.abs((100 - rawEndNum) - endPosCoord) <= 1) {
                invertRawYardLine = true;
            }
        } else if (startPosCoord !== null && Number.isFinite(rawStartNum)) {
            if (Math.abs(rawStartNum - startPosCoord) > 1 && Math.abs((100 - rawStartNum) - startPosCoord) <= 1) {
                invertRawYardLine = true;
            }
        }

        const normalizeRawYard = (rawVal) => {
            if (!Number.isFinite(rawVal)) return null;
            const adjusted = invertRawYardLine ? (100 - rawVal) : rawVal;
            return clampYardLine(adjusted);
        };

        const endYardLine = endPosCoord !== null
            ? clampYardLine(endPosCoord)
            : (normalizeRawYard(rawEndNum) ?? (startPosCoord !== null ? clampYardLine(startPosCoord) : normalizeRawYard(rawStartNum)));

        const startYardLine = startPosCoord !== null
            ? clampYardLine(startPosCoord)
            : normalizeRawYard(rawStartNum);

        return { startYardLine, endYardLine, ballOnText };
    }

    /**
     * Extract live football drive & field coordinates from summary?event={id}.
     * Returns null unless game is NFL/NCAAF, state === 'in', and drives.current exists.
     */
    function extractFootballDriveTelemetry(summaryData, game, statusState) {
        if (!isFootballGame(game) || statusState !== 'in') return null;
        const currentDrive = summaryData?.drives?.current;
        if (!currentDrive || typeof currentDrive !== 'object') return null;

        const headerComp = summaryData?.header?.competitions?.[0];
        const competitors = Array.isArray(headerComp?.competitors) ? headerComp.competitors : [];
        const awayComp = competitors.find(c => c.homeAway === 'away') || {};
        const homeComp = competitors.find(c => c.homeAway === 'home') || {};

        const awayAbbr = String(awayComp.team?.abbreviation || game.away?.abbr || 'AWY').toUpperCase();
        const homeAbbr = String(homeComp.team?.abbreviation || game.home?.abbr || 'HME').toUpperCase();
        const awayId = String(awayComp.team?.id || awayComp.id || '');
        const homeId = String(homeComp.team?.id || homeComp.id || '');

        const awayColor = normalizeTeamHexColor(awayComp.team?.color, '#0e3a52');
        const homeColor = normalizeTeamHexColor(homeComp.team?.color, '#1e293b');

        const driveTeam = currentDrive.team || {};
        const driveTeamAbbr = String(driveTeam.abbreviation || awayAbbr).toUpperCase();
        const driveTeamId = String(driveTeam.id || '');
        const driveTeamLogo = driveTeam.logo
            || (Array.isArray(driveTeam.logos) && driveTeam.logos[0]?.href)
            || (driveTeamAbbr === homeAbbr ? (game.home?.logo || '') : (game.away?.logo || ''));
        const driveTeamColor = normalizeTeamHexColor(
            driveTeam.color,
            driveTeamAbbr === homeAbbr ? homeColor : awayColor
        );

        let possessionSide = 'away';
        if ((homeId && driveTeamId && driveTeamId === homeId) || driveTeamAbbr === homeAbbr) {
            possessionSide = 'home';
        } else if ((awayId && driveTeamId && driveTeamId === awayId) || driveTeamAbbr === awayAbbr) {
            possessionSide = 'away';
        }
        // Away attacks left -> right (+1 toward 100); Home attacks right -> left (-1 toward 0)
        const attackDir = possessionSide === 'away' ? 1 : -1;

        const plays = Array.isArray(currentDrive.plays) ? currentDrive.plays : [];
        const rawLastPlay = plays.length > 0 ? plays[plays.length - 1] : null;
        const scrimmageSelection = selectLatestScrimmagePlay(summaryData);
        const lastPlay = (rawLastPlay && !isNonScrimmagePlay(rawLastPlay))
            ? rawLastPlay
            : (scrimmageSelection.play || rawLastPlay);

        // White-label drive description
        let driveDescription = String(currentDrive.description || '').replace(/espn/gi, '').trim();
        if (!driveDescription) {
            const pCount = Number.isFinite(Number(currentDrive.offensivePlays))
                ? Number(currentDrive.offensivePlays)
                : plays.length;
            const yds = Number.isFinite(Number(currentDrive.yards)) ? Number(currentDrive.yards) : null;
            const elapsed = currentDrive.timeElapsed?.displayValue || '';
            const parts = [];
            if (pCount > 0) parts.push(`${pCount} ${pCount === 1 ? 'play' : 'plays'}`);
            if (yds !== null) parts.push(`${yds} yds`);
            if (elapsed) parts.push(elapsed);
            driveDescription = parts.join(', ') || 'LIVE DRIVE';
        }

        const pickValidDownDist = (p) => {
            if (!p || typeof p !== 'object') return '';
            const candidates = [
                p?.end?.downDistanceText,
                p?.start?.downDistanceText,
                p?.end?.shortDownDistanceText,
                p?.start?.shortDownDistanceText
            ];
            for (const c of candidates) {
                const clean = String(c || '').replace(/espn/gi, '').trim();
                if (clean && !/^&/.test(clean)) return clean;
            }
            return '';
        };

        const rawDownDist = (
            (!isNonScrimmagePlay(rawLastPlay) ? pickValidDownDist(rawLastPlay) : '')
            || pickValidDownDist(rawLastPlay)
            || pickValidDownDist(lastPlay)
            || ''
        );

        const rawCoords = extractPlayYardLineCoords(rawLastPlay, awayAbbr, homeAbbr);
        const fallbackCoords = extractPlayYardLineCoords(lastPlay, awayAbbr, homeAbbr);
        const ballOnText = rawCoords.ballOnText || fallbackCoords.ballOnText;
        const endYardLine = rawCoords.endYardLine ?? fallbackCoords.endYardLine ?? 50;
        const startYardLine = (rawLastPlay && !isNonScrimmagePlay(rawLastPlay))
            ? rawCoords.startYardLine
            : (fallbackCoords.startYardLine ?? rawCoords.startYardLine);

        // Extract yards to go (distance) for First Down line
        const isGoalToGo = /\bgoal\b/i.test(rawDownDist);
        let distance = null;
        const rawEndDist = Number(rawLastPlay?.end?.distance ?? lastPlay?.end?.distance);
        const rawStartDist = Number(rawLastPlay?.start?.distance ?? lastPlay?.start?.distance);
        if (Number.isFinite(rawEndDist) && rawEndDist > 0 && rawEndDist <= 99) {
            distance = rawEndDist;
        } else {
            const distMatch = rawDownDist.match(/&\s*(\d{1,2})\b/);
            if (distMatch) {
                distance = parseInt(distMatch[1], 10);
            } else if (Number.isFinite(rawStartDist) && rawStartDist > 0 && rawStartDist <= 99) {
                distance = rawStartDist;
            }
        }

        let firstDownYardLine = null;
        if (isGoalToGo) {
            firstDownYardLine = attackDir > 0 ? 100 : 0;
        } else if (distance !== null && distance > 0) {
            firstDownYardLine = clampYardLine(endYardLine + attackDir * distance);
        }

        // Format compact down & distance pill (e.g. "4TH & 7")
        let downDistancePill = rawDownDist.toUpperCase();
        if (downDistancePill.includes(' AT ')) {
            downDistancePill = downDistancePill.split(' AT ')[0].trim();
        }
        if (/^&/.test(downDistancePill)) {
            downDistancePill = '';
        }
        const finalBallOn = ballOnText || (endYardLine === 50 ? '50' : (endYardLine < 50 ? `${awayAbbr} ${Math.round(endYardLine)}` : `${homeAbbr} ${Math.round(100 - endYardLine)}`));

        return {
            awayAbbr,
            homeAbbr,
            awayColor,
            homeColor,
            possessionAbbr: driveTeamAbbr,
            possessionLogo: driveTeamLogo,
            possessionColor: driveTeamColor,
            possessionSide,
            attackDir,
            driveDescription,
            downDistanceText: downDistancePill,
            ballOnText: finalBallOn,
            startYardLine,
            endYardLine,
            firstDownYardLine,
            distance,
            isGoalToGo
        };
    }

    function resolveFootballLeagueKey(game) {
        const leagueId = String(game?.leagueId || '').toLowerCase();
        const leagueSlug = String(game?.leagueSlug || '').toLowerCase();
        if (leagueId === 'ncaaf' || leagueSlug === 'college-football') return 'ncaaf';
        return 'nfl';
    }

    function resolveBasketballLeagueKey(game) {
        const leagueId = String(game?.leagueId || '').toLowerCase();
        const leagueSlug = String(game?.leagueSlug || '').toLowerCase();
        if (leagueId === 'ncaab' || leagueSlug.includes('mens-college-basketball') || leagueSlug.includes('womens-college-basketball')) {
            return 'ncaab';
        }
        if (leagueId === 'wnba' || leagueSlug === 'wnba') return 'wnba';
        return 'nba';
    }

    const BBALL_STOPPAGE_TYPE_RE = /^(?:official\s*(?:tv)?\s*timeout|tv\s*timeout|full\s*timeout|short\s*timeout|20\s*sec\.?\s*timeout|timeout|substitution|end\s*period|end\s*of\s*(?:period|quarter|half|game)|start\s*period|jump\s*ball|jumpball|delay\s*of\s*game|instant\s*replay)/i;
    const BBALL_STOPPAGE_TEXT_RE = /\b(?:official\s*(?:tv)?\s*timeout|tv\s*timeout|full\s+timeout|short\s+timeout|20\s*sec\.?\s*timeout|enters\s+the\s+game\s+for|substitution|end\s+of\s+(?:the\s+)?(?:1st|2nd|3rd|4th|first|second|third|fourth)?\s*(?:quarter|half|period|game)|jump\s+ball|vs\.\s+.+\(.*wins\s+tip)\b/i;
    const BBALL_ACTION_VERB_RE = /\b(?:makes?|miss(?:es|ed)?|three\s+point|3-pt|3pt|jumper|jump\s+shot|layup|dunk|hook\s+shot|tip\s+shot|free\s+throw|turnover|steal|block|rebound|foul)\b/i;

    function isNonScrimmageBasketballPlay(play) {
        if (!play || typeof play !== 'object') return true;
        const typeText = typeof play?.type === 'string'
            ? play.type.trim()
            : String(play?.type?.text || play?.type?.abbreviation || '').trim();
        const text = String(play?.text || play?.shortText || '').trim();
        if (!typeText && !text) return true;
        if (Boolean(play.scoringPlay) || Boolean(play.shootingPlay)) return false;

        if (typeText && BBALL_STOPPAGE_TYPE_RE.test(typeText)) {
            return true;
        }
        const combined = `${typeText} ${text}`.trim();
        if (BBALL_STOPPAGE_TEXT_RE.test(combined) && !BBALL_ACTION_VERB_RE.test(combined)) {
            return true;
        }
        return false;
    }

    function formatBasketballPeriodDisplay(periodNum, clockStr, leagueKey) {
        const p = Number(periodNum) || 1;
        const clk = String(clockStr || '').trim();
        let pLabel;
        if (leagueKey === 'ncaab') {
            if (p === 1) pLabel = '1ST';
            else if (p === 2) pLabel = '2ND';
            else if (p === 3) pLabel = 'OT';
            else pLabel = `${p - 2}OT`;
        } else {
            if (p <= 4) pLabel = `Q${p}`;
            else if (p === 5) pLabel = 'OT';
            else pLabel = `${p - 4}OT`;
        }
        return clk ? `${pLabel} ${clk}` : pLabel;
    }

    function parseBasketballShotPoints(play) {
        if (!play) return 0;
        const raw = `${play?.type?.text || ''} ${play?.text || ''}`.toLowerCase();
        const isMake = Boolean(play.scoringPlay) || /\bmakes?\b/.test(raw);
        if (!isMake) return 0;
        const sv = Number(play.scoreValue);
        if (Number.isFinite(sv) && sv > 0 && sv <= 3) return sv;
        if (/\bthree\s*point|\b3-pt|\b3pt\b/.test(raw)) return 3;
        if (/\bfree\s*throw\b/.test(raw)) return 1;
        return 2;
    }

    function parseBasketballShotDistance(text) {
        const m = String(text || '').match(/\b(\d{1,2})[-\s]?(?:ft|foot|feet)\b/i);
        return m ? parseInt(m[1], 10) : null;
    }

    function buildBasketballGamecast3DState(summaryData, game, statusState) {
        if (resolveGamecastSport(game) !== 'basketball' || statusState !== 'in') return null;
        if (!summaryData || typeof summaryData !== 'object') return null;

        const plays = Array.isArray(summaryData.plays) ? summaryData.plays : [];
        if (!plays.length) return null;

        const teams = resolveGamecastTeams(summaryData, game);
        const leagueKey = resolveBasketballLeagueKey(game);
        const headerComp = summaryData?.header?.competitions?.[0] || {};
        const competitors = Array.isArray(headerComp.competitors) ? headerComp.competitors : [];
        const awayComp = competitors.find(c => c.homeAway === 'away') || {};
        const homeComp = competitors.find(c => c.homeAway === 'home') || {};

        let actionPlay = null;
        for (let i = plays.length - 1; i >= 0; i--) {
            if (!isNonScrimmageBasketballPlay(plays[i])) {
                actionPlay = plays[i];
                break;
            }
        }
        if (!actionPlay) {
            actionPlay = plays[plays.length - 1];
        }

        const rawPlayText = stripExternalNetworkBrand(
            actionPlay?.text || actionPlay?.shortText || teams.statusDetail || 'Live possession active'
        );
        const rawPlayType = stripExternalNetworkBrand(
            actionPlay?.type?.text || actionPlay?.type?.abbreviation || ''
        );
        const actionSide = resolvePlayTeamSide(actionPlay, teams) || 'home';
        const possessionSide = actionSide === 'away' ? 'away' : 'home';
        const possessionAbbr = possessionSide === 'away' ? teams.awayAbbr : teams.homeAbbr;

        const recentShotRaw = [];
        for (let i = 0; i < plays.length; i++) {
            const p = plays[i];
            const rawStr = `${p?.type?.text || ''} ${p?.text || ''}`.toLowerCase();
            const isShot = Boolean(p.shootingPlay) || /\b(?:makes?|miss(?:es|ed)?)\b.*\b(?:shot|jumper|layup|dunk|three\s+point|3-pt|3pt|hook|pullup|fadeaway|tip\s+shot|floater)\b/i.test(rawStr);
            if (!isShot || /\bfree\s*throw\b/i.test(rawStr)) continue;
            const side = resolvePlayTeamSide(p, teams) || 'home';
            const cleanTxt = stripExternalNetworkBrand(p?.text || p?.shortText || '');
            const hasValidCoord = isValidBasketballCoord(p?.coordinate);
            const made = Boolean(p?.scoringPlay) || /\bmakes?\b/i.test(rawStr);
            const pts = made ? (parseBasketballShotPoints(p) || (/\bthree\s*point|\b3-pt|\b3pt\b/i.test(rawStr) ? 3 : 2)) : 0;
            recentShotRaw.push({
                id: String(p?.id || p?.sequenceNumber || i),
                x: hasValidCoord ? Number(p.coordinate.x) : null,
                y: hasValidCoord ? Number(p.coordinate.y) : null,
                made,
                teamAbbr: side === 'away' ? teams.awayAbbr : teams.homeAbbr,
                side,
                points: pts,
                text: cleanTxt,
                distance: parseBasketballShotDistance(cleanTxt)
            });
        }
        const recentShots = recentShotRaw.slice(-12).map((s, idx, arr) => ({
            ...s,
            isLatest: idx === arr.length - 1
        }));

        const playLower = `${rawPlayType} ${rawPlayText}`.toLowerCase();
        const isFreeThrow = /\bfree\s*throw\b/i.test(playLower);
        const isThreePointer = /\bthree\s*point|\b3-pt|\b3pt\b/i.test(playLower);
        const isMake = Boolean(actionPlay?.scoringPlay) || /\bmakes?\b/i.test(playLower);
        const isMiss = !isMake && /\bmiss(?:es|ed)?\b/i.test(playLower);
        const points = parseBasketballShotPoints(actionPlay);

        const awayAltColor = normalizeTeamHexColor(awayComp.team?.alternateColor, '#e2e8f0');
        const homeAltColor = normalizeTeamHexColor(homeComp.team?.alternateColor, '#f8fafc');
        const period = Number(headerComp?.status?.period ?? actionPlay?.period?.number ?? teams.period ?? 1) || 1;
        const clock = String(headerComp?.status?.displayClock || actionPlay?.clock?.displayValue || teams.clock || '').trim();
        const periodDisplay = formatBasketballPeriodDisplay(period, clock, leagueKey);

        return {
            sportType: 'basketball',
            leagueKey,
            home: {
                abbr: teams.homeAbbr,
                location: homeComp.team?.location || game?.home?.shortName || teams.homeAbbr,
                name: homeComp.team?.shortDisplayName || homeComp.team?.name || game?.home?.shortName || teams.homeAbbr,
                color: teams.homeColor,
                altColor: homeAltColor,
                score: teams.homeScore
            },
            away: {
                abbr: teams.awayAbbr,
                location: awayComp.team?.location || game?.away?.shortName || teams.awayAbbr,
                name: awayComp.team?.shortDisplayName || awayComp.team?.name || game?.away?.shortName || teams.awayAbbr,
                color: teams.awayColor,
                altColor: awayAltColor,
                score: teams.awayScore
            },
            clock,
            period,
            periodDisplay,
            downDistance: periodDisplay,
            possessionAbbr,
            possessionSide,
            recentShots,
            lastPlay: {
                id: String(actionPlay?.id || actionPlay?.sequenceNumber || ''),
                text: rawPlayText,
                type: rawPlayType,
                teamAbbr: possessionAbbr,
                side: possessionSide,
                coordinate: isValidBasketballCoord(actionPlay?.coordinate)
                    ? { x: Number(actionPlay.coordinate.x), y: Number(actionPlay.coordinate.y) }
                    : null,
                points,
                isMake,
                isMiss,
                isFreeThrow,
                isThreePointer,
                isScoring: Boolean(actionPlay?.scoringPlay) || isMake,
                distance: parseBasketballShotDistance(rawPlayText)
            }
        };
    }

    /**
     * Build normalized 3D Football Stadium Gamecast state from summary?event={id} telemetry.
     * Skips administrative stoppages so 3D field & LAST PLAY Playbook always show active scrimmage plays.
     */
    function buildFootballGamecast3DState(summaryData, game, statusState) {
        const drive = extractFootballDriveTelemetry(summaryData, game, statusState);
        if (!drive) return null;

        const leagueKey = resolveFootballLeagueKey(game);
        const headerComp = summaryData?.header?.competitions?.[0] || {};
        const competitors = Array.isArray(headerComp.competitors) ? headerComp.competitors : [];
        const awayComp = competitors.find(c => c.homeAway === 'away') || {};
        const homeComp = competitors.find(c => c.homeAway === 'home') || {};

        const scrimmageSelection = selectLatestScrimmagePlay(summaryData);
        const lastPlay = scrimmageSelection.play;
        const scrimmageDrive = scrimmageSelection.drive || {};

        const rawPlayText = stripExternalNetworkBrand(
            lastPlay?.text || lastPlay?.shortText || drive.driveDescription || 'Live drive active'
        );
        const rawPlayType = stripExternalNetworkBrand(
            lastPlay?.type?.text || lastPlay?.type?.abbreviation || ''
        );
        const playLower = `${rawPlayType} ${rawPlayText}`.toLowerCase();

        // Determine attack direction of the scrimmage play itself (matches current drive unless fell back to previous)
        let playAttackDir = drive.attackDir;
        if (!scrimmageSelection.fromCurrentDrive && scrimmageDrive?.team) {
            const prevAbbr = String(scrimmageDrive.team.abbreviation || '').toUpperCase();
            const prevId = String(scrimmageDrive.team.id || '');
            const awayId = String(awayComp.team?.id || awayComp.id || '');
            const homeId = String(homeComp.team?.id || homeComp.id || '');
            if ((homeId && prevId && prevId === homeId) || (prevAbbr && prevAbbr === drive.homeAbbr)) {
                playAttackDir = -1;
            } else if ((awayId && prevId && prevId === awayId) || (prevAbbr && prevAbbr === drive.awayAbbr)) {
                playAttackDir = 1;
            }
        }

        const scrimmageCoords = extractPlayYardLineCoords(lastPlay, drive.awayAbbr, drive.homeAbbr);
        const endYard = scrimmageCoords.endYardLine !== null
            ? scrimmageCoords.endYardLine
            : drive.endYardLine;
        const startYard = scrimmageCoords.startYardLine !== null
            ? scrimmageCoords.startYardLine
            : (drive.startYardLine !== null && drive.startYardLine !== undefined ? drive.startYardLine : endYard);

        const computedYards = Math.round((endYard - startYard) * playAttackDir);
        const yards = Number.isFinite(Number(lastPlay?.statYardage))
            ? Number(lastPlay.statYardage)
            : computedYards;

        const isTouchdown = /\btouchdown\b/.test(playLower);
        const isTurnover = /\binterception\b|\bintercepted\b|\bfumble\b|\bturnover\s+on\s+downs\b/.test(playLower);
        const isScoring = Boolean(lastPlay?.scoringPlay) || isTouchdown || /\bfield goal\b|\bsafety\b/.test(playLower);

        const awayAltColor = normalizeTeamHexColor(awayComp.team?.alternateColor, '#e2e8f0');
        const homeAltColor = normalizeTeamHexColor(homeComp.team?.alternateColor, '#f8fafc');
        const awayScore = Number(awayComp.score ?? game?.away?.score ?? 0) || 0;
        const homeScore = Number(homeComp.score ?? game?.home?.score ?? 0) || 0;

        const period = Number(headerComp?.status?.period ?? lastPlay?.period?.number ?? 1) || 1;
        const clock = String(headerComp?.status?.displayClock || lastPlay?.clock?.displayValue || '').trim();

        return {
            sportType: 'football',
            leagueKey,
            home: {
                abbr: drive.homeAbbr,
                location: homeComp.team?.location || game?.home?.shortName || drive.homeAbbr,
                name: homeComp.team?.shortDisplayName || homeComp.team?.name || game?.home?.shortName || drive.homeAbbr,
                color: drive.homeColor,
                altColor: homeAltColor,
                score: homeScore
            },
            away: {
                abbr: drive.awayAbbr,
                location: awayComp.team?.location || game?.away?.shortName || drive.awayAbbr,
                name: awayComp.team?.shortDisplayName || awayComp.team?.name || game?.away?.shortName || drive.awayAbbr,
                color: drive.awayColor,
                altColor: awayAltColor,
                score: awayScore
            },
            clock,
            period,
            possessionAbbr: drive.possessionAbbr,
            possessionSide: drive.possessionSide,
            attackDir: drive.attackDir,
            playAttackDir,
            downDistance: drive.downDistanceText || 'LIVE SNAP',
            ballOnText: drive.ballOnText,
            startYardLine: startYard,
            endYardLine: endYard,
            firstDownYardLine: drive.firstDownYardLine,
            lastPlay: {
                id: String(lastPlay?.id || lastPlay?.sequenceNumber || ''),
                text: rawPlayText,
                type: rawPlayType,
                yards,
                isScoring,
                isTouchdown,
                isTurnover
            }
        };
    }

    const HOCKEY_STOPPAGE_TYPE_RE = /^(?:end\s*(?:of\s*)?period|start\s*(?:of\s*)?period|tv\s*timeout|official\s*timeout|commercial\s*timeout|media\s*timeout|team\s*timeout|timeout|stoppage|intermission|delay\s*of\s*game|challenge|instant\s*replay)/i;
    const HOCKEY_STOPPAGE_TEXT_RE = /\b(?:end\s+of\s+(?:the\s+)?(?:\d+(?:st|nd|rd|th)|first|second|third|overtime)?\s*period|tv\s+timeout|official\s+timeout|commercial\s+timeout|media\s+timeout|intermission|stoppage\s+in\s+play|stoppage\b)\b/i;
    const HOCKEY_ACTION_VERB_RE = /\b(?:goal|scores?|scored|shot|slap\s*shot|wrist\s*shot|snap\s*shot|backhand|tip-?in|wrap-?around|deflected|save|saved|missed|blocked|hit|hits|penalty|major|minor|faceoff)\b/i;

    function isNonScrimmageHockeyPlay(play) {
        if (!play || typeof play !== 'object') return true;
        const typeText = typeof play?.type === 'string'
            ? play.type.trim()
            : String(play?.type?.text || play?.type?.abbreviation || '').trim();
        const text = String(play?.text || play?.shortText || '').trim();
        if (!typeText && !text) return true;
        if (Boolean(play.scoringPlay) || Boolean(play.shootingPlay)) return false;

        if (typeText && HOCKEY_STOPPAGE_TYPE_RE.test(typeText) && !HOCKEY_ACTION_VERB_RE.test(text)) {
            return true;
        }
        const combined = `${typeText} ${text}`.trim();
        if (HOCKEY_STOPPAGE_TEXT_RE.test(combined) && !HOCKEY_ACTION_VERB_RE.test(combined)) {
            return true;
        }
        return false;
    }

    function formatHockeyPeriodDisplay(periodNum, clockStr, statusDetail) {
        const p = Number(periodNum) || 1;
        const clk = String(clockStr || '').trim();
        const detailUpper = String(statusDetail || '').toUpperCase();
        let pLabel;
        if (p === 1) {
            pLabel = '1ST';
        } else if (p === 2) {
            pLabel = '2ND';
        } else if (p === 3) {
            pLabel = '3RD';
        } else if (p === 4) {
            pLabel = 'OT';
        } else if (p >= 5 && /\bSO\b|SHOOTOUT/.test(detailUpper)) {
            pLabel = 'SO';
        } else {
            pLabel = `${p - 3}OT`;
        }
        return clk ? `${pLabel} ${clk}` : pLabel;
    }

    /**
     * Build normalized 3D NHL Ice Rink Gamecast state from summary?event={id} telemetry.
     * Skips administrative stoppages (End Period, TV Timeout, Commercial Timeout, Stoppage)
     * and collects the last 15 valid shot/goal/miss events in [-100..100, -42.5..42.5].
     */
    function buildHockeyGamecast3DState(summaryData, game, statusState) {
        if (resolveGamecastSport(game) !== 'hockey' || statusState !== 'in') return null;
        if (!summaryData || typeof summaryData !== 'object') return null;

        const telemetry = extractHockeyGamecastTelemetry(summaryData, game, statusState);
        if (!telemetry) return null;

        const headerComp = summaryData?.header?.competitions?.[0] || {};
        const competitors = Array.isArray(headerComp.competitors) ? headerComp.competitors : [];
        const awayComp = competitors.find(c => c.homeAway === 'away') || {};
        const homeComp = competitors.find(c => c.homeAway === 'home') || {};
        const teams = telemetry.teams;
        const plays = Array.isArray(summaryData.plays) ? summaryData.plays : [];

        // Walk backward to pick latest active play (skipping End Period, TV/Commercial Timeout, Stoppage)
        let actionPlay = null;
        for (let i = plays.length - 1; i >= 0; i--) {
            if (!isNonScrimmageHockeyPlay(plays[i])) {
                actionPlay = plays[i];
                break;
            }
        }
        if (!actionPlay && plays.length > 0) {
            actionPlay = plays[plays.length - 1];
        }

        const rawPlayText = stripExternalNetworkBrand(
            actionPlay?.text || actionPlay?.shortText || 'Live ice telemetry synced.'
        );
        const rawPlayType = stripExternalNetworkBrand(
            (typeof actionPlay?.type === 'string' ? actionPlay.type : (actionPlay?.type?.text || actionPlay?.type?.abbreviation)) || ''
        );

        let possSide = actionPlay ? resolvePlayTeamSide(actionPlay, teams) : null;
        if (!possSide) {
            for (let i = plays.length - 1; i >= 0; i--) {
                const candidateSide = resolvePlayTeamSide(plays[i], teams);
                if (candidateSide) {
                    possSide = candidateSide;
                    break;
                }
            }
        }
        const possessionSide = possSide === 'away' ? 'away' : 'home';
        const possessionAbbr = possessionSide === 'away' ? teams.awayAbbr : teams.homeAbbr;

        const rawShotEvents = [];
        plays.forEach((p, idx) => {
            const label = `${p?.type?.text || ''} ${p?.text || ''}`.toLowerCase();
            const isGoal = Boolean(p?.scoringPlay) || /\bgoal\b|\bscores?\b/.test(label);
            const isMissOrBlock = !isGoal && /\bmissed\b|\bmiss\b|\bblocked\b/.test(label);
            const isSog = isGoal || (/\bshot\b|\bsaved?\b/.test(label) && !isMissOrBlock);
            const isShotEvent = isGoal || isSog || isMissOrBlock;
            if (!isShotEvent || !isValidHockeyCoord(p?.coordinate)) return;

            const side = resolvePlayTeamSide(p, teams) || 'home';
            const teamAbbr = side === 'away' ? teams.awayAbbr : teams.homeAbbr;
            rawShotEvents.push({
                id: String(p?.id || p?.sequenceNumber || idx),
                x: Number(p.coordinate.x),
                y: Number(p.coordinate.y),
                isGoal,
                isShotOnGoal: isSog,
                isMissOrBlock,
                teamAbbr,
                side,
                text: stripExternalNetworkBrand(p?.text || '')
            });
        });

        const recentShots = rawShotEvents.slice(-15).map((s, idx, arr) => ({
            ...s,
            isLatest: idx === arr.length - 1
        }));

        const actionLabel = `${rawPlayType} ${rawPlayText}`.toLowerCase();
        const isGoal = Boolean(actionPlay?.scoringPlay) || /\bgoal\b|\bscores?\b/.test(actionLabel);
        const isMissOrBlock = !isGoal && /\bmissed\b|\bblocked\b/.test(actionLabel);
        const isShotOnGoal = isGoal || (/\bshot\b|\bsaved?\b/.test(actionLabel) && !isMissOrBlock);
        const awayAltColor = normalizeTeamHexColor(awayComp.team?.alternateColor, '#e2e8f0');
        const homeAltColor = normalizeTeamHexColor(homeComp.team?.alternateColor, '#f8fafc');
        const period = Number(headerComp?.status?.period ?? actionPlay?.period?.number ?? teams.period ?? 1) || 1;
        const clock = String(headerComp?.status?.displayClock || actionPlay?.clock?.displayValue || teams.clock || '').trim();
        const periodDisplay = formatHockeyPeriodDisplay(period, clock, teams.statusDetail);

        return {
            sportType: 'hockey',
            leagueKey: 'nhl',
            home: {
                abbr: teams.homeAbbr,
                location: homeComp.team?.location || game?.home?.shortName || teams.homeAbbr,
                name: homeComp.team?.shortDisplayName || homeComp.team?.name || game?.home?.shortName || teams.homeAbbr,
                color: teams.homeColor,
                altColor: homeAltColor,
                score: teams.homeScore,
                sog: telemetry.homeSog
            },
            away: {
                abbr: teams.awayAbbr,
                location: awayComp.team?.location || game?.away?.shortName || teams.awayAbbr,
                name: awayComp.team?.shortDisplayName || awayComp.team?.name || game?.away?.shortName || teams.awayAbbr,
                color: teams.awayColor,
                altColor: awayAltColor,
                score: teams.awayScore,
                sog: telemetry.awaySog
            },
            clock,
            period,
            periodDisplay,
            downDistance: `SOG ${telemetry.awaySog}-${telemetry.homeSog}`,
            possessionAbbr,
            possessionSide,
            recentShots,
            lastPlay: {
                id: String(actionPlay?.id || actionPlay?.sequenceNumber || ''),
                text: rawPlayText,
                type: rawPlayType,
                teamAbbr: possessionAbbr,
                side: possessionSide,
                coordinate: isValidHockeyCoord(actionPlay?.coordinate)
                    ? { x: Number(actionPlay.coordinate.x), y: Number(actionPlay.coordinate.y) }
                    : null,
                isGoal,
                isScoring: isGoal,
                isShotOnGoal,
                distance: parseBasketballShotDistance(rawPlayText)
            }
        };
    }

    function buildGamecast3DState(summaryData, game, statusState) {
        const sport = resolveGamecastSport(game);
        if (sport === 'basketball') {
            return buildBasketballGamecast3DState(summaryData, game, statusState);
        }
        if (sport === 'hockey') {
            return buildHockeyGamecast3DState(summaryData, game, statusState);
        }
        return buildFootballGamecast3DState(summaryData, game, statusState);
    }

    /**
     * Render compact dark-cyberpunk Inline SVG Football Field & Drive Visualizer
     * directly inside the PLAY-BY-PLAY tab. Returns '' when hidden.
     */
    function renderFootballGamecastVisualizer(summaryData, game, statusState) {
        const drive = extractFootballDriveTelemetry(summaryData, game, statusState);
        if (!drive) return '';

        const yardToX = (y) => Math.round((100 + clampYardLine(y) * 8) * 10) / 10;
        const losX = yardToX(drive.endYardLine);
        const startX = drive.startYardLine !== null ? yardToX(drive.startYardLine) : null;
        const firstDownX = drive.firstDownYardLine !== null ? yardToX(drive.firstDownYardLine) : null;

        // Alternating 10-yard bands across the 800-unit playing field (x = 100..900)
        let turfBandsSvg = '';
        let yardLinesSvg = '';
        for (let i = 0; i < 10; i++) {
            const bx = 100 + i * 80;
            if (i % 2 === 1) {
                turfBandsSvg += `<rect x="${bx}" y="0" width="80" height="170" fill="#111b26" fill-opacity="0.72" />`;
            }
            if (i > 0) {
                const isMidfield = i === 5;
                yardLinesSvg += `<line x1="${bx}" y1="0" x2="${bx}" y2="170" stroke="#ffffff" stroke-opacity="${isMidfield ? '0.24' : '0.11'}" stroke-width="${isMidfield ? '2' : '1.25'}" />`;
            }
            // Subtle 5-yard hash ticks along top and bottom rails
            const midTickX = bx + 40;
            yardLinesSvg += `<line x1="${midTickX}" y1="0" x2="${midTickX}" y2="8" stroke="#ffffff" stroke-opacity="0.16" stroke-width="1" />`;
            yardLinesSvg += `<line x1="${midTickX}" y1="162" x2="${midTickX}" y2="170" stroke="#ffffff" stroke-opacity="0.16" stroke-width="1" />`;
            // Inner hash marks
            yardLinesSvg += `<line x1="${midTickX}" y1="58" x2="${midTickX}" y2="63" stroke="#ffffff" stroke-opacity="0.1" stroke-width="1" />`;
            yardLinesSvg += `<line x1="${midTickX}" y1="107" x2="${midTickX}" y2="112" stroke="#ffffff" stroke-opacity="0.1" stroke-width="1" />`;
        }

        // First Down Line (amber #eab308) — render if distinct from LOS
        let firstDownSvg = '';
        if (firstDownX !== null && Math.abs(firstDownX - losX) >= 3) {
            const labelX = Math.max(122, Math.min(878, firstDownX));
            firstDownSvg = `
                <line x1="${firstDownX}" y1="0" x2="${firstDownX}" y2="170" stroke="#eab308" stroke-width="6" stroke-opacity="0.22" />
                <line x1="${firstDownX}" y1="0" x2="${firstDownX}" y2="170" stroke="#eab308" stroke-width="2.8" />
                <rect x="${labelX - 18}" y="4" width="36" height="15" rx="4" fill="#090e15" fill-opacity="0.88" stroke="#eab308" stroke-opacity="0.7" stroke-width="1" />
                <text x="${labelX}" y="14.5" text-anchor="middle" fill="#facc15" font-family="Space Mono, monospace" font-size="9" font-weight="700">${drive.isGoalToGo ? 'GOAL' : '1ST'}</text>
            `;
        }

        // Last Play Vector (startYardLine -> endYardLine dashed neon/white trajectory)
        let playVectorSvg = '';
        if (startX !== null && Math.abs(losX - startX) >= 4) {
            const midX = Math.round(((startX + losX) / 2) * 10) / 10;
            const span = Math.abs(losX - startX);
            const arcLift = Math.min(34, Math.max(14, span * 0.22));
            const ctrlY = Math.round((84 - arcLift) * 10) / 10;
            const isGain = (losX - startX) * drive.attackDir > 0;
            const strokeColor = isGain ? '#39ff14' : '#f8fafc';
            playVectorSvg = `
                <path d="M ${startX} 84 Q ${midX} ${ctrlY} ${losX} 84" fill="none" stroke="${strokeColor}" stroke-width="2.5" stroke-dasharray="7 5" stroke-linecap="round" stroke-opacity="0.88" />
                <circle cx="${startX}" cy="84" r="4.5" fill="#0c1219" stroke="${strokeColor}" stroke-width="2" />
            `;
        } else {
            // Subtle directional drive chevron when play had 0 net yards or no start coordinate
            const dirTipX = Math.max(112, Math.min(888, losX + drive.attackDir * 22));
            playVectorSvg = `
                <line x1="${losX}" y1="84" x2="${dirTipX}" y2="84" stroke="#39ff14" stroke-width="2" stroke-dasharray="4 3" stroke-opacity="0.65" />
            `;
        }

        // Line of Scrimmage (cyan #06b6d4) + Glowing Ball Marker Pin
        const losAndBallSvg = `
            <line x1="${losX}" y1="0" x2="${losX}" y2="170" stroke="#06b6d4" stroke-width="8" stroke-opacity="0.22" />
            <line x1="${losX}" y1="0" x2="${losX}" y2="170" stroke="#06b6d4" stroke-width="3" />
            <circle cx="${losX}" cy="84" r="14" fill="#06b6d4" fill-opacity="0.24" />
            <circle cx="${losX}" cy="84" r="8" fill="#06b6d4" stroke="#e0f2fe" stroke-width="2" />
            <ellipse cx="${losX}" cy="84" rx="4.2" ry="2.6" fill="#020617" />
            <line x1="${losX - 1.8}" y1="84" x2="${losX + 1.8}" y2="84" stroke="#ffffff" stroke-width="1" stroke-linecap="round" />
        `;

        const safeAwayAbbr = escapeBridgeHtml(drive.awayAbbr.substring(0, 5));
        const safeHomeAbbr = escapeBridgeHtml(drive.homeAbbr.substring(0, 5));
        const safePossAbbr = escapeBridgeHtml(drive.possessionAbbr.substring(0, 5));
        const safeDriveDesc = escapeBridgeHtml(drive.driveDescription);
        const safeDownDist = escapeBridgeHtml(drive.downDistanceText || 'LIVE SNAP');
        const safeBallOn = escapeBridgeHtml(drive.ballOnText);

        const possLogoHtml = drive.possessionLogo
            ? `<img src="${escapeBridgeHtml(drive.possessionLogo)}" alt="${safePossAbbr}" class="w-5 h-5 object-contain shrink-0 rounded-sm" onerror="this.style.display='none'">`
            : `<span class="w-5 h-5 rounded-md bg-white/10 border border-white/15 inline-flex items-center justify-center font-mono text-[8px] font-black text-cyanAccent shrink-0">${safePossAbbr.substring(0, 3)}</span>`;

        const dirLabel = drive.attackDir > 0
            ? `${safePossAbbr} DRIVING →`
            : `← ${safePossAbbr} DRIVING`;
        const studioAccent = renderBridgeCardStudioAccentProps(drive.awayColor, drive.homeColor);
        const awayEzColor = getBridgeStudioGlowHex(drive.awayColor, null, '#0284c7');
        const homeEzColor = getBridgeStudioGlowHex(drive.homeColor, null, '#16a34a');

        return `
            <div id="live-gamecast-field-card" data-gamecast-visualizer="football" style="${studioAccent.cardStyle}" class="p-3 mb-3 rounded-xl bg-black/50 border border-white/10">
                ${studioAccent.barHtml}
                <!-- Top Strip (2 compact rows) -->
                <div class="flex flex-col gap-1.5 mb-2.5">
                    <div class="flex items-center justify-between gap-2 flex-wrap">
                        <div class="flex items-center gap-2 min-w-0">
                            ${possLogoHtml}
                            <span class="font-mono text-[10px] font-black text-white uppercase tracking-widest whitespace-nowrap">CURRENT DRIVE</span>
                            <span class="px-1.5 py-0.5 rounded bg-white/10 border border-white/10 font-mono text-[9px] font-bold text-slate-300 uppercase tracking-wider whitespace-nowrap">${safePossAbbr}</span>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                            <span id="gamecast-down-distance-pill" class="px-2 py-0.5 rounded-md bg-cyanAccent/15 border border-cyanAccent/45 font-mono text-[10px] font-black text-cyanAccent uppercase tracking-wider whitespace-nowrap">${safeDownDist}</span>
                            <span id="gamecast-ball-on-pill" class="px-2 py-0.5 rounded-md bg-neon/10 border border-neon/40 font-mono text-[10px] font-black text-neon uppercase tracking-wider whitespace-nowrap">${safeBallOn}</span>
                            <div id="gamecast-mode-toggle" role="group" aria-label="Gamecast View Mode" class="inline-flex items-center p-0.5 rounded-lg bg-black/75 border border-white/15 ml-0.5">
                                <button type="button" data-gamecast-mode-btn="2d" aria-pressed="true" onclick="setFootballGamecastMode('2d')" class="px-2 py-0.5 rounded-md font-mono text-[9px] font-black uppercase tracking-wider bg-white/15 text-white transition-all cursor-pointer">2D</button>
                                <button type="button" data-gamecast-mode-btn="3d" aria-pressed="false" onclick="setFootballGamecastMode('3d')" class="px-2 py-0.5 rounded-md font-mono text-[9px] font-black uppercase tracking-wider text-slate-400 hover:text-cyanAccent transition-all cursor-pointer">3D STADIUM</button>
                            </div>
                        </div>
                    </div>
                    <div class="flex items-center justify-between gap-2 text-[10px] font-mono">
                        <span id="gamecast-drive-summary" class="text-slate-400 truncate">${safeDriveDesc}</span>
                        <span id="gamecast-drive-direction" class="text-[9px] text-slate-500 uppercase tracking-widest whitespace-nowrap shrink-0">${dirLabel}</span>
                    </div>
                </div>

                <!-- Default 2D Inline SVG Field (0-100 Yard Scale) -->
                <div id="gamecast-2d-container">
                    <svg id="gamecast-field-svg" viewBox="0 0 1000 170" role="img" aria-label="Live football field showing ${safePossAbbr} at ${safeBallOn}, ${safeDownDist}" class="w-full h-auto rounded-lg overflow-hidden border border-white/10 block bg-[#0c1219]">
                        <!-- Dark Slate Turf Base -->
                        <rect x="0" y="0" width="1000" height="170" fill="#0c1219" />
                        ${turfBandsSvg}

                        <!-- Left Endzone (Away: 0-100) -->
                        <rect x="0" y="0" width="100" height="170" fill="#090e15" />
                        <rect x="0" y="0" width="100" height="170" fill="${awayEzColor}" fill-opacity="0.40" />
                        <text x="50" y="85" text-anchor="middle" dominant-baseline="central" transform="rotate(-90 50 85)" fill="#ffffff" fill-opacity="0.9" font-family="Oswald, Montserrat, sans-serif" font-size="26" font-weight="900" letter-spacing="4">${safeAwayAbbr}</text>

                        <!-- Right Endzone (Home: 900-1000) -->
                        <rect x="900" y="0" width="100" height="170" fill="#090e15" />
                        <rect x="900" y="0" width="100" height="170" fill="${homeEzColor}" fill-opacity="0.40" />
                        <text x="950" y="85" text-anchor="middle" dominant-baseline="central" transform="rotate(90 950 85)" fill="#ffffff" fill-opacity="0.9" font-family="Oswald, Montserrat, sans-serif" font-size="26" font-weight="900" letter-spacing="4">${safeHomeAbbr}</text>

                        <!-- Yard Lines & Goal Lines -->
                        ${yardLinesSvg}
                        <line x1="100" y1="0" x2="100" y2="170" stroke="#ffffff" stroke-opacity="0.34" stroke-width="2.5" />
                        <line x1="900" y1="0" x2="900" y2="170" stroke="#ffffff" stroke-opacity="0.34" stroke-width="2.5" />

                        <!-- Subtle Midfield Team Crest Watermark -->
                        <g data-field-midfield-crest="true" opacity="0.14">
                            <circle cx="500" cy="85" r="26" fill="${homeEzColor}" stroke="#ffffff" stroke-width="1.8" />
                            <text x="500" y="89" text-anchor="middle" fill="#ffffff" font-family="Oswald, Montserrat, sans-serif" font-size="14" font-weight="900" letter-spacing="1">${safeHomeAbbr.substring(0, 4)}</text>
                        </g>

                        <!-- Yard Numbers Along Bottom -->
                        <g font-family="Space Mono, monospace" font-weight="700" text-anchor="middle">
                            <text x="180" y="156" fill="#94a3b8" fill-opacity="0.35" font-size="11">10</text>
                            <text x="260" y="156" fill="#cbd5e1" fill-opacity="0.78" font-size="13">20</text>
                            <text x="340" y="156" fill="#94a3b8" fill-opacity="0.35" font-size="11">30</text>
                            <text x="420" y="156" fill="#94a3b8" fill-opacity="0.35" font-size="11">40</text>
                            <text x="500" y="156" fill="#e2e8f0" fill-opacity="0.88" font-size="14">50</text>
                            <text x="580" y="156" fill="#94a3b8" fill-opacity="0.35" font-size="11">40</text>
                            <text x="660" y="156" fill="#94a3b8" fill-opacity="0.35" font-size="11">30</text>
                            <text x="740" y="156" fill="#cbd5e1" fill-opacity="0.78" font-size="13">20</text>
                            <text x="820" y="156" fill="#94a3b8" fill-opacity="0.35" font-size="11">10</text>
                        </g>

                        <!-- First Down Line (Amber) -->
                        ${firstDownSvg}

                        <!-- Last Play Trajectory Vector -->
                        ${playVectorSvg}

                        <!-- Line of Scrimmage (Cyan) & Ball Marker -->
                        ${losAndBallSvg}
                    </svg>
                </div>

                <!-- Opt-In Lazy-Loaded 3D Stadium Viewport (Hidden by Default) -->
                <div id="gamecast-3d-wrapper" class="hidden">
                    <div id="gamecast-3d-container" class="aspect-video w-full rounded-lg overflow-hidden relative bg-[#020617] border border-white/10"></div>
                </div>
            </div>
        `;
    }

    // =========================================================================
    // 1C. MULTI-SPORT LIVE GAMECAST VISUALIZERS (BASKETBALL, HOCKEY, BASEBALL, SOCCER)
    // =========================================================================

    function resolveGamecastSport(game) {
        if (!game) return null;
        if (isFootballGame(game)) return 'football';
        const leagueId = String(game.leagueId || '').toLowerCase();
        const sportSlug = String(game.sportSlug || '').toLowerCase();
        const leagueSlug = String(game.leagueSlug || '').toLowerCase();

        if (leagueId === 'nba' || leagueId === 'ncaab' || leagueId === 'wnba' || sportSlug === 'basketball' || leagueSlug === 'nba' || leagueSlug === 'wnba' || leagueSlug.includes('basketball')) {
            return 'basketball';
        }
        if (leagueId === 'nhl' || sportSlug === 'hockey' || leagueSlug === 'nhl') {
            return 'hockey';
        }
        if (leagueId === 'mlb' || sportSlug === 'baseball' || leagueSlug === 'mlb') {
            return 'baseball';
        }
        if (leagueId === 'mls' || sportSlug === 'soccer' || leagueSlug === 'usa.1' || leagueSlug === 'mls') {
            return 'soccer';
        }
        return null;
    }

    function stripExternalNetworkBrand(str) {
        return String(str || '').replace(/\bespn\+?\b/gi, 'Terminal').trim();
    }

    function resolveGamecastTeams(summaryData, game) {
        const headerComp = summaryData?.header?.competitions?.[0] || {};
        const competitors = Array.isArray(headerComp.competitors) ? headerComp.competitors : [];
        const awayComp = competitors.find(c => c.homeAway === 'away') || {};
        const homeComp = competitors.find(c => c.homeAway === 'home') || {};

        const awayAbbr = String(awayComp.team?.abbreviation || game?.away?.abbr || 'AWY').toUpperCase();
        const homeAbbr = String(homeComp.team?.abbreviation || game?.home?.abbr || 'HME').toUpperCase();
        const awayId = String(awayComp.team?.id || awayComp.id || game?.away?.id || '');
        const homeId = String(homeComp.team?.id || homeComp.id || game?.home?.id || '');

        const awayColor = normalizeTeamHexColor(awayComp.team?.color, '#06b6d4');
        const homeColor = normalizeTeamHexColor(homeComp.team?.color, '#39ff14');
        const awayLogo = awayComp.team?.logos?.[0]?.href || awayComp.team?.logo || game?.away?.logo || '';
        const homeLogo = homeComp.team?.logos?.[0]?.href || homeComp.team?.logo || game?.home?.logo || '';

        const statusObj = headerComp.status || {};
        const statusDetail = stripExternalNetworkBrand(
            statusObj.type?.shortDetail || statusObj.type?.detail || game?.statusShort || game?.statusDetail || 'LIVE'
        );

        return {
            awayAbbr,
            homeAbbr,
            awayId,
            homeId,
            awayColor,
            homeColor,
            awayLogo,
            homeLogo,
            awayScore: Number(awayComp.score ?? game?.away?.score ?? 0) || 0,
            homeScore: Number(homeComp.score ?? game?.home?.score ?? 0) || 0,
            statusDetail,
            period: Number(statusObj.period || 0) || 0,
            clock: String(statusObj.displayClock || '').trim()
        };
    }

    function resolvePlayTeamSide(play, teams) {
        if (!play || !teams) return null;
        const pTeam = play.team || {};
        const pId = String(pTeam.id || play.teamId || '');
        const pAbbr = String(pTeam.abbreviation || '').toUpperCase();
        if (pId && teams.awayId && pId === teams.awayId) return 'away';
        if (pId && teams.homeId && pId === teams.homeId) return 'home';
        if (pAbbr && pAbbr === teams.awayAbbr) return 'away';
        if (pAbbr && pAbbr === teams.homeAbbr) return 'home';
        const txt = String(play.text || '').toUpperCase();
        if (teams.awayAbbr && txt.includes(teams.awayAbbr)) return 'away';
        if (teams.homeAbbr && txt.includes(teams.homeAbbr)) return 'home';
        return null;
    }

    function readBoxscoreTeamStat(summaryData, teamSide, teams, candidateNames) {
        const boxTeams = Array.isArray(summaryData?.boxscore?.teams) ? summaryData.boxscore.teams : [];
        if (!boxTeams.length) return null;
        const targetId = teamSide === 'away' ? teams.awayId : teams.homeId;
        const targetAbbr = teamSide === 'away' ? teams.awayAbbr : teams.homeAbbr;

        let matched = boxTeams.find(bt => {
            const btId = String(bt.team?.id || '');
            const btAbbr = String(bt.team?.abbreviation || '').toUpperCase();
            return (targetId && btId === targetId) || (targetAbbr && btAbbr === targetAbbr);
        });
        if (!matched) {
            matched = teamSide === 'away' ? boxTeams[0] : boxTeams[1];
        }
        const stats = Array.isArray(matched?.statistics) ? matched.statistics : [];
        const lowerNames = candidateNames.map(n => n.toLowerCase());
        const found = stats.find(s =>
            lowerNames.includes(String(s.name || '').toLowerCase()) ||
            lowerNames.includes(String(s.label || '').toLowerCase())
        );
        return found ? String(found.displayValue ?? found.value ?? '').trim() : null;
    }

    // -------------------------------------------------------------------------
    // A. BASKETBALL (NBA, NCAAB, WNBA) — LIVE SHOT CHART + NCAAB MOMENTUM FALLBACK
    // -------------------------------------------------------------------------

    function isValidBasketballCoord(coord) {
        if (!coord || typeof coord !== 'object') return false;
        const x = Number(coord.x);
        const y = Number(coord.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
        // Reject feed sentinel coordinates like -2147483648 or out-of-bounds values
        if (Math.abs(x) > 100 || Math.abs(y) > 100) return false;
        return x >= 0 && x <= 50 && y >= -5 && y <= 94;
    }

    function classifyBasketballPlayBadge(play) {
        if (!play) return 'LIVE PLAY';
        const raw = `${play.type?.text || ''} ${play.text || ''}`.toLowerCase();
        const isMake = Boolean(play.scoringPlay) || /\bmakes?\b/.test(raw);
        const isMiss = /\bmiss(es|ed)?\b/.test(raw);
        if (/\bthree point|\b3-pt|\b3pt\b/.test(raw)) return isMake ? 'MADE 3PT' : (isMiss ? 'MISSED 3PT' : '3PT SHOT');
        if (/\bdunk\b/.test(raw)) return isMake ? 'MADE DUNK' : 'DUNK ATTEMPT';
        if (/\blayup\b/.test(raw)) return isMake ? 'MADE LAYUP' : 'MISSED LAYUP';
        if (/\bfree throw\b/.test(raw)) return isMake ? 'FREE THROW' : 'MISSED FT';
        if (/\bjumper\b|\bjump shot\b|\bhook shot\b|\btip shot\b/.test(raw)) return isMake ? 'MADE JUMPER' : 'MISSED JUMPER';
        if (/\bturnover\b|\btraveling\b|\bsteal\b/.test(raw)) return 'TURNOVER';
        if (/\bfoul\b/.test(raw)) return 'FOUL';
        if (/\brebound\b/.test(raw)) return 'REBOUND';
        if (/\btimeout\b/.test(raw)) return 'TIMEOUT';
        if (/\bblock\b/.test(raw)) return 'BLOCK';
        return isMake ? 'SCORING PLAY' : 'LIVE PLAY';
    }

    function extractBasketballGamecastTelemetry(summaryData, game, statusState) {
        if (resolveGamecastSport(game) !== 'basketball' || statusState !== 'in') return null;
        if (!summaryData || typeof summaryData !== 'object') return null;

        const plays = Array.isArray(summaryData.plays) ? summaryData.plays : [];
        if (!plays.length) return null;

        const teams = resolveGamecastTeams(summaryData, game);
        const lastPlay = plays[plays.length - 1] || null;
        const lastPlayBadge = classifyBasketballPlayBadge(lastPlay);

        // Compute live scoring run across the last 15 plays
        const runWindowCount = Math.min(15, plays.length);
        const windowStartIdx = plays.length - runWindowCount;
        const windowPlays = plays.slice(windowStartIdx);
        let awayRun = 0;
        let homeRun = 0;

        const prevPlay = windowStartIdx > 0 ? plays[windowStartIdx - 1] : null;
        const hasScoreTrack = lastPlay && Number.isFinite(Number(lastPlay.awayScore)) && Number.isFinite(Number(lastPlay.homeScore));
        if (hasScoreTrack && prevPlay && Number.isFinite(Number(prevPlay.awayScore)) && Number.isFinite(Number(prevPlay.homeScore))) {
            awayRun = Math.max(0, Number(lastPlay.awayScore) - Number(prevPlay.awayScore));
            homeRun = Math.max(0, Number(lastPlay.homeScore) - Number(prevPlay.homeScore));
        } else {
            windowPlays.forEach(p => {
                if (!p.scoringPlay) return;
                const pts = Number(p.scoreValue) || (/three point|3pt/i.test(p.text || '') ? 3 : (/free throw/i.test(p.text || '') ? 1 : 2));
                const side = resolvePlayTeamSide(p, teams);
                if (side === 'away') awayRun += pts;
                else if (side === 'home') homeRun += pts;
            });
        }

        const runLabel = awayRun >= homeRun
            ? `${teams.awayAbbr} ${awayRun} - ${homeRun} ${teams.homeAbbr} RUN`
            : `${teams.homeAbbr} ${homeRun} - ${awayRun} ${teams.awayAbbr} RUN`;

        // Collect recent shooting plays with valid coordinates (last 15)
        const rawValidShots = [];
        for (let i = 0; i < plays.length; i++) {
            const p = plays[i];
            const isShot = Boolean(p.shootingPlay) || (p.coordinate && /shot|jumper|layup|dunk|three point|3pt|hook/i.test(`${p.type?.text || ''} ${p.text || ''}`));
            if (!isShot || !isValidBasketballCoord(p.coordinate)) continue;
            const side = resolvePlayTeamSide(p, teams) || 'home';
            rawValidShots.push({
                x: Number(p.coordinate.x),
                y: Number(p.coordinate.y),
                made: Boolean(p.scoringPlay),
                side,
                text: stripExternalNetworkBrand(p.text || '')
            });
        }

        const recentShots = rawValidShots.slice(-15);
        const isFullCourtCoords = recentShots.some(s => s.y > 47);

        // Map onto horizontal full-court SVG viewBox="0 0 940 340" (court rect x:20..920, y:16..324)
        const plottedShots = recentShots.map((s, idx) => {
            const clampedX = Math.max(0, Math.min(50, s.x));
            let svgX;
            let svgY;
            if (isFullCourtCoords) {
                const clampedY = Math.max(0, Math.min(94, s.y));
                svgX = 20 + (clampedY / 94) * 900;
                svgY = 16 + (clampedX / 50) * 308;
            } else {
                const clampedHalfY = Math.max(0, Math.min(47, s.y));
                if (s.side === 'away') {
                    // Away attacks Right basket
                    svgX = 920 - (clampedHalfY / 94) * 900;
                    svgY = 16 + (clampedX / 50) * 308;
                } else {
                    // Home attacks Left basket
                    svgX = 20 + (clampedHalfY / 94) * 900;
                    svgY = 324 - (clampedX / 50) * 308;
                }
            }
            return {
                ...s,
                svgX: Math.round(Math.max(28, Math.min(912, svgX)) * 10) / 10,
                svgY: Math.round(Math.max(24, Math.min(316, svgY)) * 10) / 10,
                isLatest: idx === recentShots.length - 1
            };
        });

        // Recent scoring events for NCAAB fallback strip (last 8 scoring plays)
        const scoringEvents = plays
            .filter(p => p.scoringPlay)
            .slice(-8)
            .map(p => {
                const side = resolvePlayTeamSide(p, teams) || 'home';
                const pts = Number(p.scoreValue) || (/three point|3pt/i.test(p.text || '') ? 3 : (/free throw/i.test(p.text || '') ? 1 : 2));
                return {
                    side,
                    abbr: side === 'away' ? teams.awayAbbr : teams.homeAbbr,
                    pts,
                    clock: String(p.clock?.displayValue || '').trim()
                };
            });

        return {
            sport: 'basketball',
            teams,
            lastPlayBadge,
            awayRun,
            homeRun,
            runLabel,
            mode: plottedShots.length >= 2 ? 'shot_chart' : 'momentum_fallback',
            shots: plottedShots,
            scoringEvents
        };
    }

    function renderBasketballGamecastVisualizer(summaryData, game, statusState) {
        const t = extractBasketballGamecastTelemetry(summaryData, game, statusState);
        if (!t) return '';

        const { teams, lastPlayBadge, awayRun, homeRun, runLabel, mode, shots, scoringEvents } = t;
        const studioAccent = renderBridgeCardStudioAccentProps(teams.awayColor, teams.homeColor);
        const homeCourtColor = getBridgeStudioGlowHex(teams.homeColor, null, '#38bdf8');
        const safeHomeCourtAbbr = escapeBridgeHtml(String(teams.homeAbbr || 'HOME').slice(0, 4));

        const headerHtml = `
            ${studioAccent.barHtml}
            <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div class="flex items-center gap-2 min-w-0">
                    <span class="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse shrink-0"></span>
                    <span class="font-mono text-[10px] font-bold uppercase tracking-widest text-slate-300">LIVE COURT TELEMETRY</span>
                    <span id="gamecast-bball-badge" style="background:rgba(9,15,26,0.88); color:#f1f5f9; border-color:rgba(255,255,255,0.18);" class="px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold uppercase truncate">${escapeBridgeHtml(lastPlayBadge)}</span>
                </div>
                <div class="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                    <span id="gamecast-bball-run" style="background:rgba(9,15,26,0.9); color:#38bdf8; border-color:rgba(6,182,212,0.5);" class="px-2 py-0.5 rounded border font-mono text-[10px] font-bold uppercase">${escapeBridgeHtml(runLabel)}</span>
                    <div id="gamecast-mode-toggle" role="group" aria-label="Gamecast View Mode" style="background:rgba(9,15,26,0.9);" class="inline-flex items-center p-0.5 rounded-lg border border-white/15 ml-0.5">
                        <button type="button" data-gamecast-mode-btn="2d" aria-pressed="true" onclick="setFootballGamecastMode('2d')" class="px-2 py-0.5 rounded-md font-mono text-[9px] font-black uppercase tracking-wider bg-white/15 text-white transition-all cursor-pointer">2D</button>
                        <button type="button" data-gamecast-mode-btn="3d" aria-pressed="false" onclick="setFootballGamecastMode('3d')" class="px-2 py-0.5 rounded-md font-mono text-[9px] font-black uppercase tracking-wider text-slate-400 hover:text-cyanAccent transition-all cursor-pointer">3D ARENA</button>
                    </div>
                </div>
            </div>
        `;

        const arena3dSlotHtml = `
            <!-- Opt-In Lazy-Loaded 3D Basketball Arena Viewport (Hidden by Default) -->
            <div id="gamecast-3d-wrapper" class="hidden">
                <div id="gamecast-3d-container" class="aspect-video w-full rounded-lg overflow-hidden relative bg-[#020617] border border-white/10"></div>
            </div>
        `;

        if (mode === 'momentum_fallback') {
            const totalRun = awayRun + homeRun;
            const awayPct = totalRun > 0 ? Math.round((awayRun / totalRun) * 100) : 50;
            const homePct = 100 - awayPct;

            const pillsHtml = scoringEvents.length > 0
                ? scoringEvents.map(ev => {
                    const isAway = ev.side === 'away';
                    const cls = isAway
                        ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200'
                        : 'bg-[#39ff14]/15 border-[#39ff14]/40 text-[#39ff14]';
                    return `<span class="px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold ${cls}">${escapeBridgeHtml(ev.abbr)} +${ev.pts}</span>`;
                }).join('')
                : `<span class="font-mono text-[10px] text-slate-500">Tracking live scoring possessions...</span>`;

            return `
                <div id="live-basketball-gamecast" data-gamecast-sport="basketball" data-gamecast-mode="momentum-fallback" style="${studioAccent.cardStyle}" class="p-3 mb-3 rounded-xl bg-black/50 border border-white/10">
                    ${headerHtml}
                    <div id="gamecast-2d-container">
                        <div class="rounded-lg bg-[#0c1219] border border-white/10 p-3">
                            <div class="flex items-center justify-between font-mono text-[11px] font-bold mb-1.5">
                                <span class="text-cyan-300">${escapeBridgeHtml(teams.awayAbbr)} <span class="text-white">${awayRun} PTS</span></span>
                                <span class="text-[9px] text-slate-400 uppercase tracking-widest">LAST 15 PLAYS MOMENTUM</span>
                                <span class="text-[#39ff14]"><span class="text-white">${homeRun} PTS</span> ${escapeBridgeHtml(teams.homeAbbr)}</span>
                            </div>
                            <div class="w-full h-2.5 rounded-full bg-slate-900 overflow-hidden flex border border-white/10 mb-2.5">
                                <div class="h-full bg-gradient-to-r from-cyan-500 to-cyan-300 transition-all duration-300" style="width:${awayPct}%"></div>
                                <div class="h-full bg-gradient-to-r from-[#22c55e] to-[#39ff14] transition-all duration-300" style="width:${homePct}%"></div>
                            </div>
                            <div class="flex flex-wrap items-center gap-1.5">
                                <span class="font-mono text-[9px] text-slate-500 uppercase tracking-wider mr-1">SCORING SEQ:</span>
                                ${pillsHtml}
                            </div>
                        </div>
                    </div>
                    ${arena3dSlotHtml}
                </div>
            `;
        }

        const shotsSvg = shots.map(s => {
            const strokeColor = s.side === 'away' ? '#06b6d4' : '#39ff14';
            const pulseSvg = s.isLatest
                ? `<circle cx="${s.svgX}" cy="${s.svgY}" r="14" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-opacity="0.75" class="animate-ping" style="transform-box:fill-box;transform-origin:center;" />
                   <circle cx="${s.svgX}" cy="${s.svgY}" r="12" fill="${strokeColor}" fill-opacity="0.18" stroke="${strokeColor}" stroke-width="1.5" stroke-opacity="0.7" />`
                : '';

            if (s.made) {
                return `
                    <g>
                        ${pulseSvg}
                        <circle cx="${s.svgX}" cy="${s.svgY}" r="${s.isLatest ? 7.5 : 6}" fill="${strokeColor}" fill-opacity="0.92" stroke="#020617" stroke-width="1.5" />
                        <circle cx="${s.svgX}" cy="${s.svgY}" r="2" fill="#ffffff" fill-opacity="0.85" />
                    </g>
                `;
            }
            const d = s.isLatest ? 5.5 : 4.5;
            return `
                <g>
                    ${pulseSvg}
                    <line x1="${s.svgX - d}" y1="${s.svgY - d}" x2="${s.svgX + d}" y2="${s.svgY + d}" stroke="${strokeColor}" stroke-width="2" stroke-opacity="0.78" stroke-linecap="round" />
                    <line x1="${s.svgX + d}" y1="${s.svgY - d}" x2="${s.svgX - d}" y2="${s.svgY + d}" stroke="${strokeColor}" stroke-width="2" stroke-opacity="0.78" stroke-linecap="round" />
                </g>
            `;
        }).join('');

        return `
            <div id="live-basketball-gamecast" data-gamecast-sport="basketball" data-gamecast-mode="shot-chart" style="${studioAccent.cardStyle}" class="p-3 mb-3 rounded-xl bg-black/50 border border-white/10">
                ${headerHtml}
                <div id="gamecast-2d-container">
                    <svg viewBox="0 0 940 340" class="w-full h-auto block rounded-lg overflow-hidden border border-white/10" role="img" aria-label="Live basketball court shot chart for ${escapeBridgeHtml(teams.awayAbbr)} vs ${escapeBridgeHtml(teams.homeAbbr)}">
                        <defs>
                            <linearGradient id="bballHardwood" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stop-color="#0b1118" />
                                <stop offset="50%" stop-color="#0f1722" />
                                <stop offset="100%" stop-color="#0b1118" />
                            </linearGradient>
                        </defs>

                        <!-- Obsidian Hardwood Floor & Soft Team Apron Trim -->
                        <rect x="0" y="0" width="940" height="340" fill="url(#bballHardwood)" />
                        <rect x="0" y="0" width="940" height="340" fill="${homeCourtColor}" fill-opacity="0.06" />
                        <g stroke="#38bdf8" stroke-opacity="0.04" stroke-width="1">
                            <line x1="20" y1="54" x2="920" y2="54" />
                            <line x1="20" y1="92" x2="920" y2="92" />
                            <line x1="20" y1="130" x2="920" y2="130" />
                            <line x1="20" y1="210" x2="920" y2="210" />
                            <line x1="20" y1="248" x2="920" y2="248" />
                            <line x1="20" y1="286" x2="920" y2="286" />
                        </g>

                        <!-- Team-Branded Paint / Key Shading (low opacity to keep shot dots crisp) -->
                        <rect x="20" y="121" width="182" height="98" fill="${homeCourtColor}" fill-opacity="0.18" stroke="${homeCourtColor}" stroke-opacity="0.45" stroke-width="1.6" />
                        <rect x="738" y="121" width="182" height="98" fill="${homeCourtColor}" fill-opacity="0.18" stroke="${homeCourtColor}" stroke-opacity="0.45" stroke-width="1.6" />

                        <!-- Court Perimeter & Half-Court Markings -->
                        <rect x="20" y="16" width="900" height="308" fill="none" stroke="${homeCourtColor}" stroke-opacity="0.42" stroke-width="2.2" />
                        <line x1="470" y1="16" x2="470" y2="324" stroke="#94a3b8" stroke-opacity="0.3" stroke-width="1.5" />
                        <circle cx="470" cy="170" r="46" fill="${homeCourtColor}" fill-opacity="0.10" stroke="${homeCourtColor}" stroke-opacity="0.38" stroke-width="1.6" />
                        <circle cx="470" cy="170" r="24" fill="#09111c" fill-opacity="0.72" stroke="#ffffff" stroke-opacity="0.22" stroke-width="1.2" />
                        <text x="470" y="175" data-bball-center-crest="true" fill="#ffffff" fill-opacity="0.22" font-family="Oswald, Montserrat, sans-serif" font-size="14" font-weight="900" text-anchor="middle" letter-spacing="1">${safeHomeCourtAbbr}</text>

                        <!-- Free Throw Circles -->
                        <circle cx="202" cy="170" r="44" fill="none" stroke="#94a3b8" stroke-opacity="0.24" stroke-width="1.4" />
                        <circle cx="738" cy="170" r="44" fill="none" stroke="#94a3b8" stroke-opacity="0.24" stroke-width="1.4" />

                        <!-- Left 3-Point Arc -->
                        <path d="M 20 38 L 136 38 A 146 146 0 0 1 136 302 L 20 302" fill="none" stroke="#38bdf8" stroke-opacity="0.34" stroke-width="1.6" />
                        <!-- Right 3-Point Arc -->
                        <path d="M 920 38 L 804 38 A 146 146 0 0 0 804 302 L 920 302" fill="none" stroke="#38bdf8" stroke-opacity="0.34" stroke-width="1.6" />

                        <!-- Backboards & Rims -->
                        <line x1="48" y1="148" x2="48" y2="192" stroke="#cbd5e1" stroke-opacity="0.65" stroke-width="2.5" />
                        <circle cx="60" cy="170" r="7" fill="none" stroke="#f59e0b" stroke-width="2" />
                        <line x1="892" y1="148" x2="892" y2="192" stroke="#cbd5e1" stroke-opacity="0.65" stroke-width="2.5" />
                        <circle cx="880" cy="170" r="7" fill="none" stroke="#f59e0b" stroke-width="2" />

                        <!-- Subtle End Labels -->
                        <text x="110" y="174" fill="#39ff14" fill-opacity="0.3" font-family="Space Mono, monospace" font-size="16" font-weight="700" text-anchor="middle">${escapeBridgeHtml(teams.homeAbbr)} ATK</text>
                        <text x="830" y="174" fill="#06b6d4" fill-opacity="0.32" font-family="Space Mono, monospace" font-size="16" font-weight="700" text-anchor="middle">${escapeBridgeHtml(teams.awayAbbr)} ATK</text>

                        <!-- Plotted Shots (Last 15) -->
                        ${shotsSvg}
                    </svg>
                    <div class="flex items-center justify-between gap-2 mt-1.5 font-mono text-[9px] text-slate-400">
                        <div class="flex items-center gap-3">
                            <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-cyan-400 inline-block"></span>${escapeBridgeHtml(teams.awayAbbr)}</span>
                            <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-[#39ff14] inline-block"></span>${escapeBridgeHtml(teams.homeAbbr)}</span>
                        </div>
                        <span>● MADE &nbsp; ✕ MISS &nbsp; • &nbsp; LAST ${shots.length} SHOTS</span>
                    </div>
                </div>
                ${arena3dSlotHtml}
            </div>
        `;
    }

    // -------------------------------------------------------------------------
    // B. HOCKEY (NHL) — LIVE ICE RINK & SHOT PLOT
    // -------------------------------------------------------------------------

    function isValidHockeyCoord(coord) {
        if (!coord || typeof coord !== 'object') return false;
        const x = Number(coord.x);
        const y = Number(coord.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
        return x >= -100 && x <= 100 && y >= -42.5 && y <= 42.5;
    }

    function extractHockeyGamecastTelemetry(summaryData, game, statusState) {
        if (resolveGamecastSport(game) !== 'hockey' || statusState !== 'in') return null;
        if (!summaryData || typeof summaryData !== 'object') return null;

        const plays = Array.isArray(summaryData.plays) ? summaryData.plays : [];
        const teams = resolveGamecastTeams(summaryData, game);

        // Read Shots on Goal from boxscore first, then fall back to tallying plays
        const boxAwaySog = readBoxscoreTeamStat(summaryData, 'away', teams, ['shotsTotal', 'shotsOnGoal', 'shots', 'SOG']);
        const boxHomeSog = readBoxscoreTeamStat(summaryData, 'home', teams, ['shotsTotal', 'shotsOnGoal', 'shots', 'SOG']);

        let talliedAwaySog = 0;
        let talliedHomeSog = 0;
        const rawShotEvents = [];

        plays.forEach(p => {
            const label = `${p.type?.text || ''} ${p.text || ''}`.toLowerCase();
            const isGoal = Boolean(p.scoringPlay) || /\bgoal\b/.test(label);
            const isSog = isGoal || /\bshot\b/.test(label) && !/\bmissed\b|\bblocked\b/.test(label);
            const isAnyShotAttempt = isGoal || /\bshot\b|\bmissed\b|\bblocked\b/.test(label);
            const side = resolvePlayTeamSide(p, teams) || 'home';

            if (isSog) {
                if (side === 'away') talliedAwaySog += 1;
                else talliedHomeSog += 1;
            }
            if (isAnyShotAttempt && isValidHockeyCoord(p.coordinate)) {
                rawShotEvents.push({
                    x: Number(p.coordinate.x),
                    y: Number(p.coordinate.y),
                    isGoal,
                    isMissOrBlock: !isGoal && /\bmissed\b|\bblocked\b/.test(label),
                    side,
                    text: stripExternalNetworkBrand(p.text || '')
                });
            }
        });

        const awaySog = boxAwaySog !== null && boxAwaySog !== '' ? parseInt(boxAwaySog, 10) || 0 : talliedAwaySog;
        const homeSog = boxHomeSog !== null && boxHomeSog !== '' ? parseInt(boxHomeSog, 10) || 0 : talliedHomeSog;

        if (!plays.length && boxAwaySog === null && boxHomeSog === null) return null;

        const recentShots = rawShotEvents.slice(-15).map((s, idx, arr) => {
            const svgX = 40 + ((s.x + 100) / 200) * 920;
            const svgY = 20 + ((42.5 - s.y) / 85) * 180;
            return {
                ...s,
                svgX: Math.round(Math.max(44, Math.min(956, svgX)) * 10) / 10,
                svgY: Math.round(Math.max(24, Math.min(196, svgY)) * 10) / 10,
                isLatest: idx === arr.length - 1
            };
        });

        const periodBadge = teams.period > 0
            ? `${teams.period <= 3 ? `P${teams.period}` : (teams.period === 4 ? 'OT' : `${teams.period - 3}OT`)}${teams.clock ? ` • ${teams.clock}` : ''}`
            : teams.statusDetail;

        return {
            sport: 'hockey',
            teams,
            awaySog,
            homeSog,
            periodBadge,
            shots: recentShots
        };
    }

    function renderHockeyGamecastVisualizer(summaryData, game, statusState) {
        const t = extractHockeyGamecastTelemetry(summaryData, game, statusState);
        if (!t) return '';

        const { teams, awaySog, homeSog, periodBadge, shots } = t;
        const studioAccent = renderBridgeCardStudioAccentProps(teams.awayColor, teams.homeColor);
        const homeIceGlow = getBridgeStudioGlowHex(teams.homeColor, null, '#38bdf8');
        const safeHomeIceAbbr = escapeBridgeHtml(String(teams.homeAbbr || 'HOME').slice(0, 4));

        const shotsSvg = shots.length > 0
            ? shots.map(s => {
                const color = s.side === 'away' ? '#06b6d4' : '#39ff14';
                const pulseRing = s.isLatest
                    ? `<circle cx="${s.svgX}" cy="${s.svgY}" r="14" fill="none" stroke="${color}" stroke-width="2" stroke-opacity="0.8" class="animate-ping" style="transform-box:fill-box;transform-origin:center;" />`
                    : '';
                if (s.isGoal) {
                    return `
                        <g>
                            ${pulseRing}
                            <circle cx="${s.svgX}" cy="${s.svgY}" r="10" fill="${color}" fill-opacity="0.24" stroke="${color}" stroke-width="1.5" />
                            <polygon points="${s.svgX},${s.svgY - 7} ${s.svgX + 2.2},${s.svgY - 2.2} ${s.svgX + 7},${s.svgY} ${s.svgX + 2.2},${s.svgY + 2.2} ${s.svgX},${s.svgY + 7} ${s.svgX - 2.2},${s.svgY + 2.2} ${s.svgX - 7},${s.svgY} ${s.svgX - 2.2},${s.svgY - 2.2}" fill="#ffffff" stroke="${color}" stroke-width="1.2" />
                        </g>
                    `;
                }
                if (s.isMissOrBlock) {
                    return `
                        <g>
                            ${pulseRing}
                            <circle cx="${s.svgX}" cy="${s.svgY}" r="5" fill="#0a1520" stroke="${color}" stroke-width="1.8" stroke-opacity="0.85" />
                        </g>
                    `;
                }
                return `
                    <g>
                        ${pulseRing}
                        <circle cx="${s.svgX}" cy="${s.svgY}" r="${s.isLatest ? 6.5 : 5.5}" fill="${color}" fill-opacity="0.92" stroke="#020617" stroke-width="1.4" />
                    </g>
                `;
            }).join('')
            : `<text x="500" y="114" fill="#94a3b8" fill-opacity="0.45" font-family="Space Mono, monospace" font-size="11" font-weight="700" text-anchor="middle" letter-spacing="2">AWAITING SHOT COORDINATES</text>`;

        return `
            <div id="live-hockey-gamecast" data-gamecast-sport="hockey" style="${studioAccent.cardStyle}" class="p-3 mb-3 rounded-xl bg-black/50 border border-white/10">
                ${studioAccent.barHtml}
                <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div class="flex items-center gap-2 min-w-0">
                        <span class="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse shrink-0"></span>
                        <span class="font-mono text-[10px] font-bold uppercase tracking-widest text-slate-300">LIVE ICE TELEMETRY</span>
                        <span id="gamecast-hockey-period-pill" style="background:rgba(9,15,26,0.88); color:#f1f5f9; border-color:rgba(255,255,255,0.18);" class="px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold uppercase">${escapeBridgeHtml(periodBadge)}</span>
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                        <span id="gamecast-hockey-sog-pill" style="background:rgba(9,15,26,0.9); color:#38bdf8; border-color:rgba(6,182,212,0.5);" class="px-2 py-0.5 rounded border font-mono text-[10px] font-bold uppercase shrink-0">SOG: ${escapeBridgeHtml(teams.awayAbbr)} ${awaySog} - ${homeSog} ${escapeBridgeHtml(teams.homeAbbr)}</span>
                        <div id="gamecast-mode-toggle" role="group" aria-label="Gamecast View Mode" style="background:rgba(9,15,26,0.9);" class="inline-flex items-center p-0.5 rounded-lg border border-white/15 ml-0.5">
                            <button type="button" data-gamecast-mode-btn="2d" aria-pressed="true" onclick="setFootballGamecastMode('2d')" class="px-2 py-0.5 rounded-md font-mono text-[9px] font-black uppercase tracking-wider bg-white/15 text-white transition-all cursor-pointer">2D</button>
                            <button type="button" data-gamecast-mode-btn="3d" aria-pressed="false" onclick="setFootballGamecastMode('3d')" class="px-2 py-0.5 rounded-md font-mono text-[9px] font-black uppercase tracking-wider text-slate-400 hover:text-cyanAccent transition-all cursor-pointer">3D ICE</button>
                        </div>
                    </div>
                </div>

                <div id="gamecast-2d-container">
                    <svg viewBox="0 0 1000 220" class="w-full h-auto block rounded-lg overflow-hidden border border-white/10" role="img" aria-label="Live hockey ice rink shot plot for ${escapeBridgeHtml(teams.awayAbbr)} vs ${escapeBridgeHtml(teams.homeAbbr)}">
                        <defs>
                            <linearGradient id="nhlFrostedIce" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stop-color="#09131d" />
                                <stop offset="50%" stop-color="#0d1c2b" />
                                <stop offset="100%" stop-color="#09131d" />
                            </linearGradient>
                        </defs>

                        <!-- Rink Surface & Glowing Team-Branded Outer Rail -->
                        <rect x="0" y="0" width="1000" height="220" fill="#060c13" />
                        <rect x="14" y="10" width="972" height="200" rx="48" ry="48" fill="none" stroke="${homeIceGlow}" stroke-opacity="0.24" stroke-width="5" />
                        <rect x="16" y="12" width="968" height="196" rx="46" ry="46" fill="url(#nhlFrostedIce)" stroke="${homeIceGlow}" stroke-opacity="0.65" stroke-width="2.2" />

                        <!-- Goal Lines (Red) -->
                        <line x1="94" y1="26" x2="94" y2="194" stroke="#ef4444" stroke-opacity="0.48" stroke-width="2" />
                        <line x1="906" y1="26" x2="906" y2="194" stroke="#ef4444" stroke-opacity="0.48" stroke-width="2" />

                        <!-- Blue Zone Lines -->
                        <line x1="366" y1="13" x2="366" y2="207" stroke="#3b82f6" stroke-opacity="0.58" stroke-width="4" />
                        <line x1="634" y1="13" x2="634" y2="207" stroke="#3b82f6" stroke-opacity="0.58" stroke-width="4" />

                        <!-- Center Red Line, Center Ice Circle & Faint Home Watermark -->
                        <line x1="500" y1="13" x2="500" y2="207" stroke="#ef4444" stroke-opacity="0.55" stroke-width="3" stroke-dasharray="7 5" />
                        <circle cx="500" cy="110" r="34" fill="${homeIceGlow}" fill-opacity="0.09" stroke="${homeIceGlow}" stroke-opacity="0.38" stroke-width="1.8" />
                        <text x="500" y="116" data-hockey-center-crest="true" fill="#ffffff" fill-opacity="0.18" font-family="Oswald, Montserrat, sans-serif" font-size="16" font-weight="900" text-anchor="middle" letter-spacing="1">${safeHomeIceAbbr}</text>
                        <circle cx="500" cy="110" r="3" fill="${homeIceGlow}" fill-opacity="0.55" />

                        <!-- 4 Zone Faceoff Circles & Dots -->
                        <g fill="none" stroke="#ef4444" stroke-opacity="0.3" stroke-width="1.3">
                            <circle cx="206" cy="64" r="24" />
                            <circle cx="206" cy="156" r="24" />
                            <circle cx="794" cy="64" r="24" />
                            <circle cx="794" cy="156" r="24" />
                        </g>
                        <g fill="#ef4444" fill-opacity="0.6">
                            <circle cx="206" cy="64" r="3" />
                            <circle cx="206" cy="156" r="3" />
                            <circle cx="794" cy="64" r="3" />
                            <circle cx="794" cy="156" r="3" />
                            <circle cx="404" cy="64" r="2.5" />
                            <circle cx="404" cy="156" r="2.5" />
                            <circle cx="596" cy="64" r="2.5" />
                            <circle cx="596" cy="156" r="2.5" />
                        </g>

                        <!-- Cyan Goal Creases -->
                        <path d="M 94 94 A 16 16 0 0 1 94 126 Z" fill="#06b6d4" fill-opacity="0.28" stroke="#06b6d4" stroke-width="1.6" />
                        <path d="M 906 94 A 16 16 0 0 0 906 126 Z" fill="#06b6d4" fill-opacity="0.28" stroke="#06b6d4" stroke-width="1.6" />

                        <!-- Team End Watermarks -->
                        <text x="58" y="115" fill="#06b6d4" fill-opacity="0.45" font-family="Space Mono, monospace" font-size="13" font-weight="700" text-anchor="middle">${escapeBridgeHtml(teams.awayAbbr)}</text>
                        <text x="942" y="115" fill="#39ff14" fill-opacity="0.45" font-family="Space Mono, monospace" font-size="13" font-weight="700" text-anchor="middle">${escapeBridgeHtml(teams.homeAbbr)}</text>

                        <!-- Plotted Shots & Goals -->
                        ${shotsSvg}
                    </svg>

                    <div class="flex items-center justify-between gap-2 mt-1.5 font-mono text-[9px] text-slate-400">
                        <div class="flex items-center gap-3">
                            <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-cyan-400 inline-block"></span>${escapeBridgeHtml(teams.awayAbbr)}</span>
                            <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-[#39ff14] inline-block"></span>${escapeBridgeHtml(teams.homeAbbr)}</span>
                        </div>
                        <span>✦ GOAL &nbsp; ● SOG &nbsp; ○ MISS/BLK</span>
                    </div>
                </div>

                <!-- Opt-In Lazy-Loaded 3D Hockey Ice Rink Viewport (Hidden by Default) -->
                <div id="gamecast-3d-wrapper" class="hidden">
                    <div id="gamecast-3d-container" class="aspect-video w-full rounded-lg overflow-hidden relative bg-[#020617] border border-white/10"></div>
                </div>
            </div>
        `;
    }

    // -------------------------------------------------------------------------
    // C. BASEBALL (MLB) — LIVE DIAMOND, COUNT & MATCHUP STRIP
    // -------------------------------------------------------------------------

    function extractBaseballGamecastTelemetry(summaryData, game, statusState) {
        if (resolveGamecastSport(game) !== 'baseball' || statusState !== 'in') return null;
        if (!summaryData || typeof summaryData !== 'object') return null;

        const teams = resolveGamecastTeams(summaryData, game);
        const plays = Array.isArray(summaryData.plays) ? summaryData.plays : [];
        const lastPlay = plays[plays.length - 1] || null;
        const situation = summaryData.situation
            || summaryData.header?.competitions?.[0]?.situation
            || lastPlay?.situation
            || null;

        if (!situation && !plays.length) return null;

        const balls = Math.max(0, Math.min(3, Number(situation?.balls ?? lastPlay?.resultCount?.balls ?? 0) || 0));
        const strikes = Math.max(0, Math.min(2, Number(situation?.strikes ?? lastPlay?.resultCount?.strikes ?? 0) || 0));
        const outs = Math.max(0, Math.min(2, Number(situation?.outs ?? lastPlay?.outs ?? 0) || 0));

        const onFirst = Boolean(situation?.onFirst);
        const onSecond = Boolean(situation?.onSecond);
        const onThird = Boolean(situation?.onThird);

        const pitcherName = stripExternalNetworkBrand(
            situation?.pitcher?.athlete?.shortName
            || situation?.pitcher?.athlete?.displayName
            || situation?.pitcher?.shortName
            || situation?.pitcher?.displayName
            || ''
        );
        const batterName = stripExternalNetworkBrand(
            situation?.batter?.athlete?.shortName
            || situation?.batter?.athlete?.displayName
            || situation?.batter?.shortName
            || situation?.batter?.displayName
            || ''
        );

        const rawInning = teams.statusDetail || (teams.period ? `INN ${teams.period}` : 'LIVE');
        const inningBadge = rawInning.toUpperCase();
        const lastPlayText = stripExternalNetworkBrand(situation?.lastPlay?.text || lastPlay?.text || '');

        return {
            sport: 'baseball',
            teams,
            inningBadge,
            balls,
            strikes,
            outs,
            onFirst,
            onSecond,
            onThird,
            pitcherName,
            batterName,
            lastPlayText
        };
    }

    function renderBaseballGamecastVisualizer(summaryData, game, statusState) {
        const t = extractBaseballGamecastTelemetry(summaryData, game, statusState);
        if (!t) return '';

        const { teams, inningBadge, balls, strikes, outs, onFirst, onSecond, onThird, pitcherName, batterName, lastPlayText } = t;
        const studioAccent = renderBridgeCardStudioAccentProps(teams.awayColor, teams.homeColor);

        const renderDots = (count, max, activeCls) => {
            let html = '';
            for (let i = 0; i < max; i++) {
                const filled = i < count;
                html += `<span class="w-2.5 h-2.5 rounded-full border ${filled ? activeCls : 'bg-slate-900 border-white/15'}"></span>`;
            }
            return html;
        };

        const baseStyle = (occupied) => occupied
            ? 'fill="#39ff14" stroke="#f59e0b" stroke-width="2" filter="url(#mlbBaseGlow)"'
            : 'fill="#0f172a" stroke="#94a3b8" stroke-opacity="0.45" stroke-width="1.5"';

        const matchupLabel = (pitcherName || batterName)
            ? `${pitcherName ? `P: ${pitcherName}` : ''}${pitcherName && batterName ? ' vs ' : ''}${batterName ? `AB: ${batterName}` : ''}`
            : '';

        const runnersCount = (onFirst ? 1 : 0) + (onSecond ? 1 : 0) + (onThird ? 1 : 0);
        const runnersText = runnersCount === 3
            ? 'BASES LOADED'
            : (runnersCount === 0
                ? 'BASES EMPTY'
                : `ON: ${[onFirst ? '1B' : '', onSecond ? '2B' : '', onThird ? '3B' : ''].filter(Boolean).join(', ')}`);

        return `
            <div id="live-baseball-gamecast" data-gamecast-sport="baseball" class="relative overflow-hidden p-3 mb-3 rounded-xl bg-black/50 border border-white/10" style="${studioAccent.cardStyle}">
                ${studioAccent.barHtml}
                <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div class="flex items-center gap-2 min-w-0">
                        <span class="w-1.5 h-1.5 rounded-full bg-[#39ff14] animate-pulse shrink-0"></span>
                        <span class="font-mono text-[10px] font-bold uppercase tracking-widest text-slate-300">LIVE DIAMOND TELEMETRY</span>
                        <span class="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/35 font-mono text-[10px] font-bold text-amber-300 uppercase">${escapeBridgeHtml(inningBadge)}</span>
                    </div>
                    ${matchupLabel ? `<span class="font-mono text-[10px] font-semibold text-cyan-200 truncate max-w-[260px]">${escapeBridgeHtml(matchupLabel)}</span>` : ''}
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-3 items-center rounded-lg bg-[#08100d] border border-white/10 p-2.5">
                    <!-- Left: SVG Baseball Diamond -->
                    <svg viewBox="0 0 180 140" class="w-full max-w-[180px] mx-auto h-auto block" role="img" aria-label="Live baseball diamond with ${escapeBridgeHtml(runnersText)}">
                        <defs>
                            <filter id="mlbBaseGlow" x="-40%" y="-40%" width="180%" height="180%">
                                <feDropShadow dx="0" dy="0" stdDeviation="3" flood-color="#39ff14" flood-opacity="0.85" />
                            </filter>
                        </defs>

                        <!-- Outfield Arc & Infield Turf -->
                        <path d="M 14 78 Q 90 -8 166 78 L 90 132 Z" fill="#0d1e15" stroke="#22c55e" stroke-opacity="0.22" stroke-width="1.2" />
                        <!-- Infield Dirt Diamond -->
                        <polygon points="90,26 142,74 90,122 38,74" fill="#1d1915" stroke="#94a3b8" stroke-opacity="0.3" stroke-width="1.5" />
                        <!-- Inner Grass -->
                        <polygon points="90,40 126,74 90,108 54,74" fill="#0b1a12" />
                        <!-- Pitcher's Mound -->
                        <circle cx="90" cy="74" r="6" fill="#29221b" stroke="#64748b" stroke-opacity="0.4" stroke-width="1" />
                        <rect x="86" y="73" width="8" height="2" fill="#cbd5e1" fill-opacity="0.65" />

                        <!-- Home Plate -->
                        <polygon points="90,126 84,121 84,116 96,116 96,121" fill="#e2e8f0" fill-opacity="0.8" />

                        <!-- 2nd Base (Top) -->
                        <rect x="83" y="19" width="14" height="14" transform="rotate(45 90 26)" ${baseStyle(onSecond)} />
                        <!-- 1st Base (Right) -->
                        <rect x="135" y="67" width="14" height="14" transform="rotate(45 142 74)" ${baseStyle(onFirst)} />
                        <!-- 3rd Base (Left) -->
                        <rect x="31" y="67" width="14" height="14" transform="rotate(45 38 74)" ${baseStyle(onThird)} />

                        <!-- Base Labels -->
                        <text x="90" y="13" fill="${onSecond ? '#39ff14' : '#64748b'}" font-family="Space Mono, monospace" font-size="8.5" font-weight="700" text-anchor="middle">2B</text>
                        <text x="163" y="77" fill="${onFirst ? '#39ff14' : '#64748b'}" font-family="Space Mono, monospace" font-size="8.5" font-weight="700" text-anchor="middle">1B</text>
                        <text x="17" y="77" fill="${onThird ? '#39ff14' : '#64748b'}" font-family="Space Mono, monospace" font-size="8.5" font-weight="700" text-anchor="middle">3B</text>
                    </svg>

                    <!-- Right: Live B/S/O Count Readout -->
                    <div class="flex flex-col justify-center gap-2 min-w-0">
                        <div class="grid grid-cols-3 gap-2">
                            <div class="rounded-lg bg-black/50 border border-white/10 px-2.5 py-2">
                                <div class="flex items-center justify-between mb-1.5">
                                    <span class="font-mono text-[9px] font-bold text-slate-400 tracking-wider">BALLS</span>
                                    <span class="font-mono text-xs font-bold text-cyan-300">${balls}</span>
                                </div>
                                <div class="flex items-center gap-1.5">${renderDots(balls, 3, 'bg-cyan-400 border-cyan-300 shadow-[0_0_8px_rgba(6,182,212,0.8)]')}</div>
                            </div>
                            <div class="rounded-lg bg-black/50 border border-white/10 px-2.5 py-2">
                                <div class="flex items-center justify-between mb-1.5">
                                    <span class="font-mono text-[9px] font-bold text-slate-400 tracking-wider">STRIKES</span>
                                    <span class="font-mono text-xs font-bold text-amber-300">${strikes}</span>
                                </div>
                                <div class="flex items-center gap-1.5">${renderDots(strikes, 2, 'bg-amber-400 border-amber-300 shadow-[0_0_8px_rgba(245,158,11,0.8)]')}</div>
                            </div>
                            <div class="rounded-lg bg-black/50 border border-white/10 px-2.5 py-2">
                                <div class="flex items-center justify-between mb-1.5">
                                    <span class="font-mono text-[9px] font-bold text-slate-400 tracking-wider">OUTS</span>
                                    <span class="font-mono text-xs font-bold text-red-400">${outs}</span>
                                </div>
                                <div class="flex items-center gap-1.5">${renderDots(outs, 2, 'bg-red-500 border-red-400 shadow-[0_0_8px_rgba(239,68,68,0.8)]')}</div>
                            </div>
                        </div>

                        <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-black/40 border border-white/5 font-mono text-[10px]">
                            <span class="font-bold ${runnersCount > 0 ? 'text-[#39ff14]' : 'text-slate-400'} shrink-0">${escapeBridgeHtml(runnersText)}</span>
                            ${lastPlayText ? `<span class="text-slate-300 truncate">${escapeBridgeHtml(lastPlayText)}</span>` : ''}
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    // -------------------------------------------------------------------------
    // D. SOCCER (MLS) — LIVE PITCH & MATCH TELEMETRY
    // -------------------------------------------------------------------------

    function extractSoccerGamecastTelemetry(summaryData, game, statusState) {
        if (resolveGamecastSport(game) !== 'soccer' || statusState !== 'in') return null;
        if (!summaryData || typeof summaryData !== 'object') return null;

        const teams = resolveGamecastTeams(summaryData, game);
        const keyEvents = Array.isArray(summaryData.keyEvents) ? summaryData.keyEvents : [];
        const commentary = Array.isArray(summaryData.commentary) ? summaryData.commentary : [];
        const plays = Array.isArray(summaryData.plays) ? summaryData.plays : [];

        const rawAwayPoss = readBoxscoreTeamStat(summaryData, 'away', teams, ['possessionPct', 'possession']);
        const rawHomePoss = readBoxscoreTeamStat(summaryData, 'home', teams, ['possessionPct', 'possession']);
        const rawAwayShots = readBoxscoreTeamStat(summaryData, 'away', teams, ['totalShots', 'shots', 'shotsSummary']);
        const rawHomeShots = readBoxscoreTeamStat(summaryData, 'home', teams, ['totalShots', 'shots', 'shotsSummary']);

        const hasBoxStats = rawAwayPoss !== null || rawHomePoss !== null || rawAwayShots !== null || rawHomeShots !== null;
        const sourceEvents = keyEvents.length ? keyEvents : (plays.length ? plays : commentary);
        if (!hasBoxStats && !sourceEvents.length) return null;

        const parsePct = (v) => {
            const n = parseFloat(String(v || '').replace('%', ''));
            return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : null;
        };
        let awayPoss = parsePct(rawAwayPoss);
        let homePoss = parsePct(rawHomePoss);
        if (awayPoss !== null && homePoss === null) homePoss = 100 - awayPoss;
        if (homePoss !== null && awayPoss === null) awayPoss = 100 - homePoss;
        if (awayPoss === null && homePoss === null) {
            awayPoss = 50;
            homePoss = 50;
        }

        const awayShots = rawAwayShots !== null ? parseInt(rawAwayShots, 10) || 0 : null;
        const homeShots = rawHomeShots !== null ? parseInt(rawHomeShots, 10) || 0 : null;

        const parsedEvents = sourceEvents
            .slice(-10)
            .map((ev, idx, arr) => {
                const rawLabel = `${ev.type?.text || ''} ${ev.shortText || ''} ${ev.text || ''}`.toLowerCase();
                const isGoal = Boolean(ev.scoringPlay) || /\bgoal\b/.test(rawLabel);
                const isRedCard = /\bred card\b/.test(rawLabel);
                const isYellowCard = /\byellow card\b/.test(rawLabel);
                const isShot = !isGoal && /\bshot\b|\bsaved\b|\bpost\b|\bcrossbar\b/.test(rawLabel);
                const side = resolvePlayTeamSide(ev, teams) || (idx % 2 === 0 ? 'away' : 'home');
                const clockStr = String(ev.clock?.displayValue || ev.time?.displayValue || '').trim();
                const minuteNum = parseInt(clockStr, 10);
                // Place events horizontally by attacking zone: away attacks right, home attacks left
                const baseZoneX = isGoal
                    ? (side === 'away' ? 880 : 120)
                    : (isShot
                        ? (side === 'away' ? 790 : 210)
                        : (side === 'away' ? 620 : 380));
                const spreadOffset = ((idx % 5) - 2) * 24;
                const svgX = Math.max(84, Math.min(916, baseZoneX + (side === 'away' ? -Math.abs(spreadOffset) * 0.5 : Math.abs(spreadOffset) * 0.5)));
                const svgY = Math.max(38, Math.min(182, 110 + ((idx % 4) - 1.5) * 32));

                return {
                    kind: isGoal ? 'goal' : (isRedCard ? 'red_card' : (isYellowCard ? 'yellow_card' : (isShot ? 'shot' : 'event'))),
                    side,
                    clock: clockStr || (Number.isFinite(minuteNum) ? `${minuteNum}'` : ''),
                    text: stripExternalNetworkBrand(ev.shortText || ev.text || ev.type?.text || ''),
                    svgX,
                    svgY,
                    isLatest: idx === arr.length - 1
                };
            });

        const latestEvent = parsedEvents[parsedEvents.length - 1] || null;
        const statPill = rawAwayPoss !== null || rawHomePoss !== null
            ? `POSS: ${teams.awayAbbr} ${awayPoss}% - ${homePoss}% ${teams.homeAbbr}`
            : (awayShots !== null && homeShots !== null
                ? `SHOTS: ${teams.awayAbbr} ${awayShots} - ${homeShots} ${teams.homeAbbr}`
                : `${teams.awayAbbr} vs ${teams.homeAbbr}`);

        return {
            sport: 'soccer',
            teams,
            clockBadge: teams.statusDetail.toUpperCase(),
            awayPoss,
            homePoss,
            awayShots,
            homeShots,
            statPill,
            events: parsedEvents,
            latestEvent
        };
    }

    function renderSoccerGamecastVisualizer(summaryData, game, statusState) {
        const t = extractSoccerGamecastTelemetry(summaryData, game, statusState);
        if (!t) return '';

        const { teams, clockBadge, awayPoss, homePoss, awayShots, homeShots, statPill, events, latestEvent } = t;
        const studioAccent = renderBridgeCardStudioAccentProps(teams.awayColor, teams.homeColor);

        // Ball / momentum indicator X position scaled by possession share (center = 500)
        const momentumX = Math.round(200 + (awayPoss / 100) * 600);

        const eventsSvg = events.map(ev => {
            const color = ev.side === 'away' ? '#06b6d4' : '#39ff14';
            const pulse = ev.isLatest
                ? `<circle cx="${ev.svgX}" cy="${ev.svgY}" r="14" fill="none" stroke="${color}" stroke-width="2" stroke-opacity="0.75" class="animate-ping" style="transform-box:fill-box;transform-origin:center;" />`
                : '';
            if (ev.kind === 'goal') {
                return `
                    <g>
                        ${pulse}
                        <circle cx="${ev.svgX}" cy="${ev.svgY}" r="10" fill="${color}" fill-opacity="0.24" stroke="${color}" stroke-width="1.5" />
                        <circle cx="${ev.svgX}" cy="${ev.svgY}" r="5.5" fill="#ffffff" stroke="${color}" stroke-width="2" />
                    </g>
                `;
            }
            if (ev.kind === 'yellow_card' || ev.kind === 'red_card') {
                const cardFill = ev.kind === 'red_card' ? '#ef4444' : '#eab308';
                return `
                    <g>
                        ${pulse}
                        <rect x="${ev.svgX - 4.5}" y="${ev.svgY - 6}" width="9" height="12" rx="1.5" fill="${cardFill}" stroke="#020617" stroke-width="1.2" />
                    </g>
                `;
            }
            return `
                <g>
                    ${pulse}
                    <circle cx="${ev.svgX}" cy="${ev.svgY}" r="${ev.kind === 'shot' ? 5.5 : 4}" fill="${color}" fill-opacity="${ev.kind === 'shot' ? '0.9' : '0.6'}" stroke="#020617" stroke-width="1.2" />
                </g>
            `;
        }).join('');

        return `
            <div id="live-soccer-gamecast" data-gamecast-sport="soccer" class="relative overflow-hidden p-3 mb-3 rounded-xl bg-black/50 border border-white/10" style="${studioAccent.cardStyle}">
                ${studioAccent.barHtml}
                <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div class="flex items-center gap-2 min-w-0">
                        <span class="w-1.5 h-1.5 rounded-full bg-[#39ff14] animate-pulse shrink-0"></span>
                        <span class="font-mono text-[10px] font-bold uppercase tracking-widest text-slate-300">LIVE PITCH TELEMETRY</span>
                        <span class="px-1.5 py-0.5 rounded bg-white/5 border border-white/10 font-mono text-[10px] font-bold text-slate-200 uppercase">${escapeBridgeHtml(clockBadge)}</span>
                    </div>
                    <span class="px-2 py-0.5 rounded bg-[#39ff14]/15 border border-[#39ff14]/35 font-mono text-[10px] font-bold text-[#39ff14] uppercase shrink-0">${escapeBridgeHtml(statPill)}</span>
                </div>

                <svg viewBox="0 0 1000 220" class="w-full h-auto block rounded-lg overflow-hidden border border-white/10" role="img" aria-label="Live soccer pitch telemetry for ${escapeBridgeHtml(teams.awayAbbr)} vs ${escapeBridgeHtml(teams.homeAbbr)}">
                    <!-- Dark Emerald Pitch with Mowed Stripes -->
                    <rect x="0" y="0" width="1000" height="220" fill="#07130f" />
                    <g fill="#0c2018" fill-opacity="0.72">
                        <rect x="36" y="16" width="92.8" height="188" />
                        <rect x="221.6" y="16" width="92.8" height="188" />
                        <rect x="407.2" y="16" width="92.8" height="188" />
                        <rect x="592.8" y="16" width="92.8" height="188" />
                        <rect x="778.4" y="16" width="92.8" height="188" />
                    </g>

                    <!-- Touchlines & Halfway Line -->
                    <rect x="36" y="16" width="928" height="188" fill="none" stroke="#94a3b8" stroke-opacity="0.34" stroke-width="2" />
                    <line x1="500" y1="16" x2="500" y2="204" stroke="#94a3b8" stroke-opacity="0.3" stroke-width="1.6" />
                    <circle cx="500" cy="110" r="34" fill="none" stroke="#94a3b8" stroke-opacity="0.3" stroke-width="1.6" />
                    <circle cx="500" cy="110" r="3.5" fill="#94a3b8" fill-opacity="0.55" />

                    <!-- Left Penalty Box & 6-Yard Goal Area -->
                    <rect x="36" y="54" width="118" height="112" fill="none" stroke="#94a3b8" stroke-opacity="0.32" stroke-width="1.6" />
                    <rect x="36" y="82" width="44" height="56" fill="#06b6d4" fill-opacity="0.08" stroke="#06b6d4" stroke-opacity="0.35" stroke-width="1.5" />
                    <circle cx="118" cy="110" r="2.5" fill="#94a3b8" fill-opacity="0.5" />
                    <rect x="22" y="92" width="14" height="36" fill="none" stroke="#06b6d4" stroke-opacity="0.55" stroke-width="2" />

                    <!-- Right Penalty Box & 6-Yard Goal Area -->
                    <rect x="846" y="54" width="118" height="112" fill="none" stroke="#94a3b8" stroke-opacity="0.32" stroke-width="1.6" />
                    <rect x="920" y="82" width="44" height="56" fill="#39ff14" fill-opacity="0.08" stroke="#39ff14" stroke-opacity="0.35" stroke-width="1.5" />
                    <circle cx="882" cy="110" r="2.5" fill="#94a3b8" fill-opacity="0.5" />
                    <rect x="964" y="92" width="14" height="36" fill="none" stroke="#39ff14" stroke-opacity="0.55" stroke-width="2" />

                    <!-- Momentum Center Marker -->
                    <line x1="${momentumX}" y1="16" x2="${momentumX}" y2="204" stroke="#38bdf8" stroke-opacity="0.22" stroke-width="1.5" stroke-dasharray="4 4" />

                    <!-- Team Watermarks -->
                    <text x="198" y="115" fill="#06b6d4" fill-opacity="0.34" font-family="Space Mono, monospace" font-size="14" font-weight="700" text-anchor="middle">${escapeBridgeHtml(teams.awayAbbr)}</text>
                    <text x="802" y="115" fill="#39ff14" fill-opacity="0.34" font-family="Space Mono, monospace" font-size="14" font-weight="700" text-anchor="middle">${escapeBridgeHtml(teams.homeAbbr)}</text>

                    <!-- Match Event Markers -->
                    ${eventsSvg}
                </svg>

                <div class="flex flex-wrap items-center justify-between gap-2 mt-1.5 font-mono text-[9px] text-slate-400">
                    <div class="flex items-center gap-2 min-w-0">
                        <span class="text-cyan-300 font-bold">${escapeBridgeHtml(teams.awayAbbr)} ${awayPoss}%</span>
                        <div class="w-20 h-1.5 rounded-full bg-slate-900 overflow-hidden flex border border-white/10 shrink-0">
                            <div class="h-full bg-cyan-400" style="width:${awayPoss}%"></div>
                            <div class="h-full bg-[#39ff14]" style="width:${homePoss}%"></div>
                        </div>
                        <span class="text-[#39ff14] font-bold">${homePoss}% ${escapeBridgeHtml(teams.homeAbbr)}</span>
                        ${awayShots !== null && homeShots !== null ? `<span class="text-slate-500">• SHOTS ${awayShots}-${homeShots}</span>` : ''}
                    </div>
                    ${latestEvent && latestEvent.text ? `<span class="text-slate-300 truncate max-w-[260px]">${latestEvent.clock ? `${escapeBridgeHtml(latestEvent.clock)} ` : ''}${escapeBridgeHtml(latestEvent.text)}</span>` : ''}
                </div>
            </div>
        `;
    }

    /**
     * Unified Multi-Sport Live Gamecast Router.
     * Routes active live games (state === 'in') to their sport-specific SVG visualizer
     * while preserving Football Gamecast 100% intact.
     */
    function renderLiveGamecastVisualizer(summaryData, game, statusState) {
        if (statusState !== 'in' || !summaryData || !game) return '';
        const sport = resolveGamecastSport(game);
        switch (sport) {
            case 'football':
                return renderFootballGamecastVisualizer(summaryData, game, statusState);
            case 'basketball':
                return renderBasketballGamecastVisualizer(summaryData, game, statusState);
            case 'hockey':
                return renderHockeyGamecastVisualizer(summaryData, game, statusState);
            case 'baseball':
                return renderBaseballGamecastVisualizer(summaryData, game, statusState);
            case 'soccer':
                return renderSoccerGamecastVisualizer(summaryData, game, statusState);
            default:
                return '';
        }
    }

    /**
     * Combine optional live Gamecast visualizer above Play-by-Play feed,
     * keeping the Play-by-Play feed compact (max-h-[220px]) when Gamecast is visible.
     */
    function combinePlayByPlayWithGamecast(gamecastHtml, playByPlayHtml) {
        if (!gamecastHtml) return playByPlayHtml || '';
        const compactFeedHtml = String(playByPlayHtml || '').replace(
            /\bmax-h-\[\d+px\]/g,
            'max-h-[220px]'
        );
        return `${gamecastHtml}${compactFeedHtml}`;
    }

    const DEEP_LINK_LEAGUE_IDS = new Set(BRIDGE_LEAGUES.map(lg => lg.id));

    function normalizeDeepLinkLeague(rawLeague) {
        const cleaned = String(rawLeague || '').trim().toLowerCase();
        return DEEP_LINK_LEAGUE_IDS.has(cleaned) ? cleaned : null;
    }

    function normalizeDeepLinkTab(rawTab) {
        const cleaned = String(rawTab || '').trim().toLowerCase();
        if (cleaned === 'overview') return 'overview';
        if (cleaned === 'pbp' || cleaned === 'play-by-play') return 'play-by-play';
        if (cleaned === 'winprob' || cleaned === 'win-prob-injuries') return 'win-prob-injuries';
        return null;
    }

    function toDeepLinkTabParam(internalTab) {
        const cleaned = String(internalTab || '').trim().toLowerCase();
        if (cleaned === 'pbp' || cleaned === 'play-by-play') return 'pbp';
        if (cleaned === 'winprob' || cleaned === 'win-prob-injuries') return 'winprob';
        return 'overview';
    }

    function parseBridgeDeepLinkParams(searchInput) {
        let params;
        if (searchInput && typeof searchInput.get === 'function') {
            params = searchInput;
        } else {
            const raw = String(searchInput || '').trim();
            params = new URLSearchParams(raw.startsWith('?') ? raw.slice(1) : raw);
        }
        const liveRaw = String(params.get('live') || '').trim().toLowerCase();
        const viewRaw = String(params.get('view') || '').trim().toLowerCase();
        const gameRaw = String(params.get('game') || '').trim();
        const dateRaw = String(params.get('date') || '').trim().toLowerCase();
        const autoplayRaw = String(params.get('autoplay') || '').trim().toLowerCase();

        return {
            league: normalizeDeepLinkLeague(params.get('league')),
            liveOnly: liveRaw === '1' || liveRaw === 'true',
            gameId: gameRaw || null,
            tab: normalizeDeepLinkTab(params.get('tab')),
            view: (viewRaw === '3d' || viewRaw === '2d') ? viewRaw : null,
            date: dateRaw === 'yesterday' ? 'yesterday' : null,
            autoplay: autoplayRaw === 'recap' ? 'recap' : null
        };
    }

    function buildBridgeDeepLinkUrl(currentHref, stateSnapshot = {}) {
        const url = new URL(String(currentHref || 'https://terminalsoftware.online/dashboard.html'));
        const league = normalizeDeepLinkLeague(stateSnapshot.league);
        const liveOnly = Boolean(stateSnapshot.liveOnly);
        const gameId = String(stateSnapshot.gameId || '').trim();
        const activeTab = toDeepLinkTabParam(stateSnapshot.activeTab || 'overview');
        const viewModeRaw = String(stateSnapshot.viewMode || '').trim().toLowerCase();
        const viewMode = (viewModeRaw === '3d' || viewModeRaw === '2d') ? viewModeRaw : null;
        const dateMode = String(stateSnapshot.dateMode || stateSnapshot.date || '').trim().toLowerCase() === 'yesterday'
            ? 'yesterday'
            : null;
        const autoplay = String(stateSnapshot.autoplay || '').trim().toLowerCase() === 'recap'
            ? 'recap'
            : null;

        if (league) {
            url.searchParams.set('league', league);
        } else {
            url.searchParams.delete('league');
        }

        if (liveOnly) {
            url.searchParams.set('live', '1');
        } else {
            url.searchParams.delete('live');
        }

        if (dateMode === 'yesterday') {
            url.searchParams.set('date', 'yesterday');
        } else {
            url.searchParams.delete('date');
        }

        if (gameId) {
            url.searchParams.set('game', gameId);
            url.searchParams.set('tab', activeTab);
            if (activeTab === 'pbp' && viewMode) {
                url.searchParams.set('view', viewMode);
                if (viewMode === '3d' && autoplay === 'recap') {
                    url.searchParams.set('autoplay', 'recap');
                } else {
                    url.searchParams.delete('autoplay');
                }
            } else {
                url.searchParams.delete('view');
                url.searchParams.delete('autoplay');
            }
        } else {
            url.searchParams.delete('game');
            url.searchParams.delete('tab');
            url.searchParams.delete('view');
            url.searchParams.delete('autoplay');
        }

        return url.toString();
    }

    function buildSyntheticGameFromSummary(summaryData, eventId, leagueConfig) {
        const headerComp = summaryData?.header?.competitions?.[0];
        if (!headerComp || !Array.isArray(headerComp.competitors) || headerComp.competitors.length < 2) {
            return null;
        }
        const cfg = leagueConfig || BRIDGE_LEAGUES[0];
        const pickOdds = Array.isArray(summaryData?.pickcenter) ? summaryData.pickcenter : [];
        const compOdds = Array.isArray(headerComp.odds) && headerComp.odds.length > 0 ? headerComp.odds : pickOdds;
        const venueObj = headerComp.venue || summaryData?.gameInfo?.venue || null;

        const syntheticEvent = {
            id: String(summaryData?.header?.id || eventId || ''),
            date: headerComp.date || summaryData?.header?.date || new Date().toISOString(),
            competitions: [{
                ...headerComp,
                venue: venueObj,
                odds: compOdds
            }]
        };
        const parsed = parseScoreboardEvent(syntheticEvent, cfg, Date.now(), { ignoreWindow: true });
        if (!parsed) return null;
        parsed.isSyntheticSummaryGame = true;
        return parsed;
    }

    const POSTGAME_RECAP_LEAGUES = new Set(['nfl', 'ncaaf', 'nba', 'ncaab', 'nhl']);

    function getScoreboardDateParam(dateMode, nowDate = new Date()) {
        if (String(dateMode || '').trim().toLowerCase() !== 'yesterday') return null;
        const d = nowDate instanceof Date && !isNaN(nowDate.getTime()) ? nowDate : new Date();
        const prev = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
        const y = prev.getFullYear();
        const m = String(prev.getMonth() + 1).padStart(2, '0');
        const day = String(prev.getDate()).padStart(2, '0');
        return `${y}${m}${day}`;
    }

    function buildScoreboardFetchUrl(leagueConfig, dateMode = 'today', nowDate = new Date()) {
        const base = `https://site.api.espn.com/apis/site/v2/sports/${leagueConfig.path}/scoreboard`;
        const dateParam = getScoreboardDateParam(dateMode, nowDate);
        return dateParam ? `${base}?dates=${dateParam}` : base;
    }

    function canCardLaunch3DRecap(game) {
        if (!game || game.state !== 'post') return false;
        return POSTGAME_RECAP_LEAGUES.has(String(game.leagueId || '').toLowerCase());
    }

    function normalizeGameOfTheDayRow(row) {
        if (!row || typeof row !== 'object') return null;
        let ctx = {};
        if (row.context_json && typeof row.context_json === 'object' && !Array.isArray(row.context_json)) {
            ctx = row.context_json;
        } else if (typeof row.context_json === 'string' && row.context_json.trim()) {
            try {
                const parsed = JSON.parse(row.context_json);
                if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ctx = parsed;
            } catch (_e) {}
        } else if (row.context && typeof row.context === 'object' && !Array.isArray(row.context)) {
            ctx = row.context;
        }

        const rawDeepLink = String(ctx.deep_link || ctx.deepLink || '').trim();
        let parsedDeepLink = null;
        if (rawDeepLink) {
            const qIdx = rawDeepLink.indexOf('?');
            if (qIdx >= 0) {
                parsedDeepLink = parseBridgeDeepLinkParams(rawDeepLink.slice(qIdx));
            }
        }

        const rawLeague = parsedDeepLink?.league || ctx.league || row.league || '';
        const league = normalizeDeepLinkLeague(rawLeague);

        let gameId = String(
            parsedDeepLink?.gameId ||
            ctx.game_id ||
            ctx.gameId ||
            ctx.source_event_id ||
            ctx.espn_event_id ||
            ''
        ).trim();

        if (!gameId && row.event_id) {
            const evStr = String(row.event_id).trim();
            const prefixedMatch = evStr.match(/^(?:gotd|recap)_[a-z0-9]+_(.+)$/i);
            gameId = prefixedMatch ? prefixedMatch[1] : evStr;
        }

        if (!gameId) return null;

        let deepLink = rawDeepLink;
        if (deepLink && /^https?:\/\/[^/]+\/dashboard\.html/i.test(deepLink)) {
            deepLink = deepLink.replace(/^https?:\/\/[^/]+\//i, '');
        }
        if (!deepLink) {
            const qs = new URLSearchParams();
            if (league) qs.set('league', league);
            qs.set('game', gameId);
            qs.set('tab', 'pbp');
            qs.set('view', '3d');
            qs.set('autoplay', 'recap');
            deepLink = `dashboard.html?${qs.toString()}`;
        }

        const rawTitle = String(row.title || '').trim();
        let compactLabel = String(
            ctx.compact_label ||
            ctx.compactLabel ||
            ctx.matchup_label ||
            ctx.matchupLabel ||
            ctx.short_label ||
            ctx.final_score ||
            ''
        ).trim();

        if (!compactLabel && ctx.away_abbr && ctx.home_abbr && ctx.away_score !== undefined && ctx.home_score !== undefined) {
            compactLabel = `${String(ctx.away_abbr).toUpperCase()} ${ctx.away_score}-${ctx.home_score} ${String(ctx.home_abbr).toUpperCase()}`;
        }
        if (!compactLabel && rawTitle) {
            compactLabel = rawTitle.split(/\s+[—|•-]{1,2}\s+/)[0].trim();
        }
        if (compactLabel.length > 26) {
            compactLabel = `${compactLabel.slice(0, 23).trim()}...`;
        }

        const audioUrl = String(row.audio_url || row.audioUrl || '').trim();
        let dialogue = row.dialogue_json || row.dialogue || [];
        if (typeof dialogue === 'string') {
            try { dialogue = JSON.parse(dialogue); } catch (_e) { dialogue = []; }
        }
        const durationSec = Number(row.duration_sec || row.durationSec || 0) || 0;

        return {
            eventId: String(row.event_id || ''),
            league,
            gameId,
            deepLink,
            title: rawTitle || compactLabel || 'GAME OF THE DAY',
            compactLabel,
            audioUrl,
            dialogue: Array.isArray(dialogue) ? dialogue : [],
            durationSec
        };
    }

    function parseClockSecondsRemaining(clockStr) {
        const raw = String(clockStr || '').trim();
        if (!raw) return null;
        if (raw.includes(':')) {
            const parts = raw.split(':');
            const m = parseInt(parts[0], 10);
            const s = parseFloat(parts[1]);
            if (Number.isFinite(m) && Number.isFinite(s)) return m * 60 + s;
        }
        const plain = parseFloat(raw);
        return Number.isFinite(plain) ? plain : null;
    }

    function formatHighlightPeriodShort(periodObjOrNum, clockStr, sportType, leagueKey, playMeta = null) {
        const isObj = periodObjOrNum && typeof periodObjOrNum === 'object';
        const rawDisp = String(
            (isObj ? periodObjOrNum.displayValue : '') ||
            playMeta?.period?.displayValue ||
            ''
        ).trim();
        const p = Number(
            (isObj ? periodObjOrNum.number : periodObjOrNum) ??
            playMeta?.period?.number ??
            1
        ) || 1;
        const clk = String(clockStr || '').trim();
        let pLabel;

        if (sportType === 'hockey') {
            if (/\bSO\b|SHOOTOUT/i.test(rawDisp)) {
                pLabel = 'SO';
            } else if (/^1(?:ST)?(?:\b|\s)/i.test(rawDisp)) {
                pLabel = '1ST';
            } else if (/^2(?:ND)?(?:\b|\s)/i.test(rawDisp)) {
                pLabel = '2ND';
            } else if (/^3(?:RD)?(?:\b|\s)/i.test(rawDisp)) {
                pLabel = '3RD';
            } else if (/^\d+\s*OT$/i.test(rawDisp)) {
                pLabel = rawDisp.replace(/\s+/g, '').toUpperCase();
            } else if (/^(?:OT|OVERTIME)$/i.test(rawDisp)) {
                pLabel = 'OT';
            } else if (p === 1) {
                pLabel = '1ST';
            } else if (p === 2) {
                pLabel = '2ND';
            } else if (p === 3) {
                pLabel = '3RD';
            } else if (p === 4) {
                pLabel = 'OT';
            } else {
                const playDesc = `${playMeta?.type?.text || ''} ${playMeta?.text || ''}`;
                const statusUpper = String(playMeta?.gameStatusDetail || '').toUpperCase();
                if (/\bshootout\b|\bso\b/i.test(playDesc) || (p === 5 && !/\b2(?:nd)?\s*ot\b/i.test(rawDisp) && (/\bSO\b|SHOOTOUT/.test(statusUpper) || !clk))) {
                    pLabel = 'SO';
                } else {
                    pLabel = `${p - 3}OT`;
                }
            }
        } else if (sportType === 'basketball' && leagueKey === 'ncaab') {
            if (/^1(?:ST)?(?:\b|\s)/i.test(rawDisp)) {
                pLabel = '1ST';
            } else if (/^2(?:ND)?(?:\b|\s)/i.test(rawDisp)) {
                pLabel = '2ND';
            } else if (/^\d+\s*OT$/i.test(rawDisp)) {
                pLabel = rawDisp.replace(/\s+/g, '').toUpperCase();
            } else if (/^(?:OT|OVERTIME)$/i.test(rawDisp)) {
                pLabel = 'OT';
            } else {
                pLabel = p === 1 ? '1ST' : (p === 2 ? '2ND' : (p === 3 ? 'OT' : `${p - 2}OT`));
            }
        } else {
            const qMatch = rawDisp.match(/^Q?([1-4])(?:ST|ND|RD|TH)?(?:\s*(?:QTR|QUARTER))?$/i);
            if (qMatch) {
                pLabel = `Q${qMatch[1]}`;
            } else if (/^\d+\s*OT$/i.test(rawDisp)) {
                pLabel = rawDisp.replace(/\s+/g, '').toUpperCase();
            } else if (/^(?:OT|OVERTIME)$/i.test(rawDisp)) {
                pLabel = 'OT';
            } else {
                pLabel = p <= 4 ? `Q${p}` : (p === 5 ? 'OT' : `${p - 4}OT`);
            }
        }
        return clk ? `${pLabel} ${clk}` : pLabel;
    }

    function extractTopHighlights(summaryData, sportTypeInput, game = {}) {
        if (!summaryData || typeof summaryData !== 'object') return [];
        const resolvedSport = String(sportTypeInput || resolveGamecastSport(game) || '').toLowerCase();
        if (resolvedSport !== 'football' && resolvedSport !== 'basketball' && resolvedSport !== 'hockey') {
            return [];
        }

        const headerComp = summaryData?.header?.competitions?.[0] || {};
        const competitors = Array.isArray(headerComp.competitors) ? headerComp.competitors : [];
        const awayComp = competitors.find(c => c.homeAway === 'away') || {};
        const homeComp = competitors.find(c => c.homeAway === 'home') || {};
        const teams = resolveGamecastTeams(summaryData, game);

        const awayAltColor = normalizeTeamHexColor(awayComp.team?.alternateColor, '#e2e8f0');
        const homeAltColor = normalizeTeamHexColor(homeComp.team?.alternateColor, '#f8fafc');
        const awayScoreFinal = Number(awayComp.score ?? game?.away?.score ?? 0) || 0;
        const homeScoreFinal = Number(homeComp.score ?? game?.home?.score ?? 0) || 0;

        const baseAway = {
            abbr: teams.awayAbbr,
            location: awayComp.team?.location || game?.away?.shortName || teams.awayAbbr,
            name: awayComp.team?.shortDisplayName || awayComp.team?.name || game?.away?.shortName || teams.awayAbbr,
            color: teams.awayColor,
            altColor: awayAltColor,
            score: awayScoreFinal
        };
        const baseHome = {
            abbr: teams.homeAbbr,
            location: homeComp.team?.location || game?.home?.shortName || teams.homeAbbr,
            name: homeComp.team?.shortDisplayName || homeComp.team?.name || game?.home?.shortName || teams.homeAbbr,
            color: teams.homeColor,
            altColor: homeAltColor,
            score: homeScoreFinal
        };

        const candidates = [];

        if (resolvedSport === 'football') {
            const leagueKey = resolveFootballLeagueKey(game);
            const allDrives = [
                ...(Array.isArray(summaryData?.drives?.previous) ? summaryData.drives.previous : []),
                ...(summaryData?.drives?.current ? [summaryData.drives.current] : [])
            ];

            const scoringById = new Map();
            const rawScoringPlays = Array.isArray(summaryData.scoringPlays) ? summaryData.scoringPlays : [];
            rawScoringPlays.forEach((sp) => {
                if (sp && sp.id) scoringById.set(String(sp.id), sp);
            });

            let seq = 0;
            const addFootballPlay = (p, drv) => {
                if (!p || isNonScrimmagePlay(p)) return;
                const currentSeq = seq++;
                const spMeta = p.id ? scoringById.get(String(p.id)) : null;
                const mergedText = stripExternalNetworkBrand(p.text || p.shortText || spMeta?.text || '');
                const mergedType = stripExternalNetworkBrand(p.type?.text || p.type?.abbreviation || spMeta?.type?.text || '');
                if (!mergedText) return;

                const lower = `${mergedType} ${mergedText}`.toLowerCase();
                const period = Number(p.period?.number ?? spMeta?.period?.number ?? 1) || 1;
                const clock = String(p.clock?.displayValue || spMeta?.clock?.displayValue || '').trim();
                const clockSec = parseClockSecondsRemaining(clock);
                const isLate = period >= 4 && (period >= 5 || (clockSec !== null && clockSec <= 300));

                const yards = Number.isFinite(Number(p.statYardage)) ? Number(p.statYardage) : 0;
                const isTouchdown = /\btouchdown\b/.test(lower);
                const isFg = /\bfield goal\b/.test(lower) && /\bgood\b|\bmakes?\b|\bscored?\b/.test(lower);
                const isScoring = Boolean(p.scoringPlay || spMeta) || isTouchdown || isFg || /\bsafety\b/.test(lower);
                const isInt = /\binterception\b|\bintercepted\b/.test(lower);
                const isFumble = /\bfumble\b/.test(lower) && /\brecovered\b|\blost\b|\bturnover\b|\breturn\b/.test(lower);
                const isTurnover = isInt || isFumble || /\bturnover on downs\b/.test(lower);
                const isSack = /\bsacked?\b/.test(lower);
                const isExplosive = yards >= 20;

                let impactScore = 0;
                let tag = 'BIG PLAY';
                if (isTouchdown) {
                    impactScore = 100 + (isLate ? 25 : 0) + (period >= 4 ? 10 : 0) + Math.min(15, Math.max(0, Math.round(yards / 5)));
                    const isRun = /\brush|\brun\b|\bscramble|\bcarries\b/.test(lower) && !/\bpass\b/.test(lower);
                    tag = yards > 0 ? `${yards}YD TD` : (isRun ? 'TD RUN' : 'TD PASS');
                } else if (isFg) {
                    impactScore = 62 + (isLate ? 32 : 0) + (period >= 5 ? 15 : 0);
                    tag = yards > 0 ? `${yards}YD FG` : 'FG GOOD';
                } else if (isTurnover) {
                    impactScore = 82 + (isLate ? 16 : 0);
                    tag = isInt ? 'INT' : 'FUMBLE';
                } else if (isSack) {
                    impactScore = 64 + (isLate ? 12 : 0);
                    tag = 'SACK';
                } else if (isExplosive) {
                    impactScore = 54 + Math.min(26, yards - 20) + (isLate ? 10 : 0);
                    tag = `${yards}YD PLAY`;
                } else if (yards >= 12) {
                    impactScore = 25 + Math.min(15, yards - 12);
                    tag = `${yards}YD GAIN`;
                }
                if (impactScore <= 0) return;

                let side = resolvePlayTeamSide(p, teams) || (drv?.team ? resolvePlayTeamSide({ team: drv.team }, teams) : null) || 'away';
                let teamAbbr = side === 'home' ? teams.homeAbbr : teams.awayAbbr;
                if (isTurnover && !isScoring) {
                    // Scoring team / defensive highlight attribution stays clear on chyron
                    const defSide = side === 'away' ? 'home' : 'away';
                    teamAbbr = defSide === 'home' ? teams.homeAbbr : teams.awayAbbr;
                }
                const attackDir = side === 'away' ? 1 : -1;
                const coords = extractPlayYardLineCoords(p, teams.awayAbbr, teams.homeAbbr);
                const endYardLine = coords.endYardLine ?? (isTouchdown ? (attackDir > 0 ? 100 : 0) : 50);
                const startYardLine = coords.startYardLine ?? clampYardLine(endYardLine - attackDir * (yards || 10));
                const rawDownDist = String(p.start?.shortDownDistanceText || p.start?.downDistanceText || '').replace(/espn/gi, '').trim();
                const downDistance = rawDownDist && !/^&/.test(rawDownDist) ? rawDownDist : 'HIGHLIGHT';
                const ballOnText = coords.ballOnText || (endYardLine === 50 ? '50' : (endYardLine < 50 ? `${teams.awayAbbr} ${Math.round(endYardLine)}` : `${teams.homeAbbr} ${Math.round(100 - endYardLine)}`));
                const periodLabel = formatHighlightPeriodShort(p.period || period, clock, 'football', leagueKey, p);
                const chyronPrefix = rawDownDist ? `${teamAbbr} ${rawDownDist}` : `${teamAbbr} ${periodLabel}`;
                const chyronText = `${chyronPrefix} • ${mergedText}`;

                const aScore = Number.isFinite(Number(p.awayScore)) ? Number(p.awayScore) : awayScoreFinal;
                const hScore = Number.isFinite(Number(p.homeScore)) ? Number(p.homeScore) : homeScoreFinal;

                candidates.push({
                    id: String(p.id || p.sequenceNumber || `fb_${currentSeq}`),
                    seqIndex: currentSeq,
                    period,
                    clock,
                    periodLabel,
                    tag,
                    pillLabel: `${periodLabel} • ${tag}`,
                    teamAbbr,
                    side,
                    text: mergedText,
                    chyronText,
                    impactScore,
                    awayScore: aScore,
                    homeScore: hScore,
                    coordinate: null,
                    footballCoords: {
                        attackDir,
                        startYardLine,
                        endYardLine,
                        downDistance,
                        ballOnText,
                        yards,
                        isTouchdown,
                        isTurnover,
                        isScoring
                    },
                    gameState: {
                        sportType: 'football',
                        leagueKey,
                        away: baseAway,
                        home: baseHome,
                        clock,
                        period,
                        periodDisplay: periodLabel,
                        possessionAbbr: side === 'home' ? teams.homeAbbr : teams.awayAbbr,
                        possessionSide: side,
                        attackDir,
                        playAttackDir: attackDir,
                        downDistance,
                        ballOnText,
                        startYardLine,
                        endYardLine,
                        firstDownYardLine: clampYardLine(startYardLine + attackDir * 10),
                        isRecap: true,
                        recapStatusLabel: 'FINAL',
                        chyronText,
                        lastPlay: {
                            id: String(p.id || `fb_${currentSeq}`),
                            text: mergedText,
                            type: mergedType,
                            yards,
                            isScoring,
                            isTouchdown,
                            isTurnover
                        }
                    }
                });
            };

            if (allDrives.length > 0) {
                allDrives.forEach((drv) => {
                    const drvPlays = Array.isArray(drv?.plays) ? drv.plays : [];
                    drvPlays.forEach((p) => addFootballPlay(p, drv));
                });
            } else if (Array.isArray(summaryData.plays) && summaryData.plays.length > 0) {
                summaryData.plays.forEach((p) => addFootballPlay(p, null));
            } else {
                rawScoringPlays.forEach((sp) => addFootballPlay({ ...sp, scoringPlay: true }, null));
            }
        } else if (resolvedSport === 'basketball') {
            const leagueKey = resolveBasketballLeagueKey(game);
            const plays = Array.isArray(summaryData.plays) ? summaryData.plays : [];
            const shotHistory = [];

            plays.forEach((p, idx) => {
                if (!p || isNonScrimmageBasketballPlay(p)) return;
                const text = stripExternalNetworkBrand(p.text || p.shortText || '');
                const typeText = stripExternalNetworkBrand(p.type?.text || p.type?.abbreviation || '');
                if (!text) return;

                const lower = `${typeText} ${text}`.toLowerCase();
                if (/\bfree throw\b/.test(lower) && !/\bmiss/.test(lower)) return;

                const side = resolvePlayTeamSide(p, teams) || 'home';
                const teamAbbr = side === 'away' ? teams.awayAbbr : teams.homeAbbr;
                const hasCoord = isValidBasketballCoord(p.coordinate);
                const coordObj = hasCoord ? { x: Number(p.coordinate.x), y: Number(p.coordinate.y) } : null;

                const isMake = Boolean(p.scoringPlay) || /\bmakes?\b/.test(lower);
                const isThree = /\bthree\s*point|\b3-pt|\b3pt\b/.test(lower);
                const isDunk = /\bdunk|\balley[-\s]?oop|\bslam\b/.test(lower);
                const isBlock = /\bblocks?\b|\bblocked\b/.test(lower);
                const isSteal = /\bsteals?\b|\bstolen\b/.test(lower);
                const points = isMake ? (parseBasketballShotPoints(p) || (isThree ? 3 : 2)) : 0;

                if (hasCoord && (Boolean(p.shootingPlay) || isMake)) {
                    shotHistory.push({
                        id: String(p.id || `bb_s_${idx}`),
                        x: coordObj.x,
                        y: coordObj.y,
                        made: isMake,
                        teamAbbr,
                        side,
                        points,
                        text,
                        distance: parseBasketballShotDistance(text)
                    });
                }

                const period = Number(p.period?.number ?? 1) || 1;
                const clock = String(p.clock?.displayValue || '').trim();
                const clockSec = parseClockSecondsRemaining(clock);
                const isClutch = leagueKey === 'ncaab'
                    ? (period >= 3 || (period === 2 && clockSec !== null && clockSec <= 240))
                    : (period >= 5 || (period === 4 && clockSec !== null && clockSec <= 300));

                let impactScore = 0;
                let tag = 'BUCKET';
                if (isDunk && isMake) {
                    impactScore = isClutch ? 104 : 88;
                    tag = 'DUNK';
                } else if (isThree && isMake) {
                    impactScore = isClutch ? 98 : 66;
                    tag = isClutch ? 'CLUTCH 3PT' : '3PT MAKE';
                } else if (isBlock) {
                    impactScore = isClutch ? 84 : 72;
                    tag = 'BLOCK';
                } else if (isSteal) {
                    impactScore = isClutch ? 80 : 62;
                    tag = 'STEAL';
                } else if (isMake && isClutch) {
                    impactScore = 78;
                    tag = 'CLUTCH FG';
                } else if (isMake) {
                    impactScore = 40;
                    tag = '2PT MAKE';
                }
                if (impactScore <= 0) return;

                const periodLabel = formatHighlightPeriodShort(p.period || period, clock, 'basketball', leagueKey, p);
                const chyronText = `${teamAbbr} ${periodLabel} • ${text}`;
                const recentShotsSnap = shotHistory.slice(-12).map((s, sIdx, arr) => ({
                    ...s,
                    isLatest: sIdx === arr.length - 1
                }));

                candidates.push({
                    id: String(p.id || p.sequenceNumber || `bb_${idx}`),
                    seqIndex: idx,
                    period,
                    clock,
                    periodLabel,
                    tag,
                    pillLabel: `${periodLabel} • ${tag}`,
                    teamAbbr,
                    side,
                    text,
                    chyronText,
                    impactScore,
                    awayScore: Number.isFinite(Number(p.awayScore)) ? Number(p.awayScore) : awayScoreFinal,
                    homeScore: Number.isFinite(Number(p.homeScore)) ? Number(p.homeScore) : homeScoreFinal,
                    coordinate: coordObj,
                    footballCoords: null,
                    gameState: {
                        sportType: 'basketball',
                        leagueKey,
                        away: baseAway,
                        home: baseHome,
                        clock,
                        period,
                        periodDisplay: periodLabel,
                        downDistance: periodLabel,
                        possessionAbbr: teamAbbr,
                        possessionSide: side,
                        recentShots: recentShotsSnap,
                        isRecap: true,
                        recapStatusLabel: 'FINAL',
                        chyronText,
                        lastPlay: {
                            id: String(p.id || `bb_${idx}`),
                            text,
                            type: typeText,
                            teamAbbr,
                            side,
                            coordinate: coordObj,
                            points,
                            isMake,
                            isMiss: false,
                            isFreeThrow: false,
                            isThreePointer: isThree,
                            isScoring: isMake,
                            distance: parseBasketballShotDistance(text)
                        }
                    }
                });
            });
        } else if (resolvedSport === 'hockey') {
            const plays = Array.isArray(summaryData.plays) ? summaryData.plays : [];
            const boxAwaySog = readBoxscoreTeamStat(summaryData, 'away', teams, ['shotsTotal', 'shotsOnGoal', 'shots', 'SOG']);
            const boxHomeSog = readBoxscoreTeamStat(summaryData, 'home', teams, ['shotsTotal', 'shotsOnGoal', 'shots', 'SOG']);
            const awaySog = boxAwaySog !== null && boxAwaySog !== '' ? parseInt(boxAwaySog, 10) || 0 : 0;
            const homeSog = boxHomeSog !== null && boxHomeSog !== '' ? parseInt(boxHomeSog, 10) || 0 : 0;
            const hockeyShotsHistory = [];

            plays.forEach((p, idx) => {
                if (!p || isNonScrimmageHockeyPlay(p)) return;
                const text = stripExternalNetworkBrand(p.text || p.shortText || '');
                const typeText = stripExternalNetworkBrand(
                    (typeof p.type === 'string' ? p.type : (p.type?.text || p.type?.abbreviation)) || ''
                );
                if (!text) return;

                const lower = `${typeText} ${text}`.toLowerCase();
                const side = resolvePlayTeamSide(p, teams) || 'home';
                const teamAbbr = side === 'away' ? teams.awayAbbr : teams.homeAbbr;
                const hasCoord = isValidHockeyCoord(p.coordinate);
                const coordObj = hasCoord ? { x: Number(p.coordinate.x), y: Number(p.coordinate.y) } : null;

                const isGoal = Boolean(p.scoringPlay) || /\bgoal\b|\bscores?\b/.test(lower);
                const isMissOrBlock = !isGoal && /\bmissed\b|\bmiss\b|\bblocked\b/.test(lower);
                const isSog = isGoal || (/\bshot\b|\bsaved?\b/.test(lower) && !isMissOrBlock);

                if (hasCoord && (isGoal || isSog || isMissOrBlock)) {
                    hockeyShotsHistory.push({
                        id: String(p.id || `nhl_s_${idx}`),
                        x: coordObj.x,
                        y: coordObj.y,
                        isGoal,
                        isShotOnGoal: isSog,
                        isMissOrBlock,
                        teamAbbr,
                        side,
                        text
                    });
                }

                const period = Number(p.period?.number ?? 1) || 1;
                const clock = String(p.clock?.displayValue || '').trim();
                const clockSec = parseClockSecondsRemaining(clock);
                const periodLabel = formatHighlightPeriodShort(p.period || period, clock, 'hockey', 'nhl', {
                    ...p,
                    gameStatusDetail: teams.statusDetail
                });
                const isShootoutPlay = /^SO(?:\s|$)/i.test(periodLabel);
                const isLateOrOt = period >= 4 || (period === 3 && clockSec !== null && clockSec <= 300);

                let impactScore = 0;
                let tag = 'SHOT';
                if (isGoal) {
                    impactScore = 100 + (period >= 4 ? 32 : 0) + (isLateOrOt ? 12 : 0);
                    tag = isShootoutPlay ? 'SO GOAL' : (period >= 4 ? 'OT GOAL' : (/\bpower\s*play\b/.test(lower) ? 'PP GOAL' : 'GOAL'));
                } else if (/\bsaved?\b/.test(lower) && isSog) {
                    impactScore = 62 + (isLateOrOt ? 14 : 0);
                    tag = isShootoutPlay ? 'SO SAVE' : 'SAVE';
                } else if (/\bblocked\b/.test(lower) || /\bshot\b/.test(lower)) {
                    impactScore = 38 + (isLateOrOt ? 8 : 0);
                    tag = /\bblocked\b/.test(lower) ? 'BLOCK' : 'SHOT';
                }
                if (impactScore <= 0) return;

                const chyronText = `${teamAbbr} ${periodLabel} • ${text}`;
                const recentShotsSnap = hockeyShotsHistory.slice(-15).map((s, sIdx, arr) => ({
                    ...s,
                    isLatest: sIdx === arr.length - 1
                }));

                candidates.push({
                    id: String(p.id || p.sequenceNumber || `nhl_${idx}`),
                    seqIndex: idx,
                    period,
                    clock,
                    periodLabel,
                    tag,
                    pillLabel: `${periodLabel} • ${tag}`,
                    teamAbbr,
                    side,
                    text,
                    chyronText,
                    impactScore,
                    awayScore: Number.isFinite(Number(p.awayScore)) ? Number(p.awayScore) : awayScoreFinal,
                    homeScore: Number.isFinite(Number(p.homeScore)) ? Number(p.homeScore) : homeScoreFinal,
                    coordinate: coordObj,
                    footballCoords: null,
                    gameState: {
                        sportType: 'hockey',
                        leagueKey: 'nhl',
                        away: { ...baseAway, sog: awaySog },
                        home: { ...baseHome, sog: homeSog },
                        clock,
                        period,
                        periodDisplay: periodLabel,
                        downDistance: `SOG ${awaySog}-${homeSog}`,
                        possessionAbbr: teamAbbr,
                        possessionSide: side,
                        recentShots: recentShotsSnap,
                        isRecap: true,
                        recapStatusLabel: 'FINAL',
                        chyronText,
                        lastPlay: {
                            id: String(p.id || `nhl_${idx}`),
                            text,
                            type: typeText,
                            teamAbbr,
                            side,
                            coordinate: coordObj,
                            isGoal,
                            isShotOnGoal: isSog,
                            isScoring: isGoal
                        }
                    }
                });
            });
        }

        if (candidates.length === 0) return [];

        const topSelected = candidates
            .slice()
            .sort((a, b) => b.impactScore - a.impactScore || a.seqIndex - b.seqIndex)
            .slice(0, 6)
            .sort((a, b) => a.seqIndex - b.seqIndex)
            .map((hl, idx) => ({ ...hl, index: idx }));

        return topSelected;
    }

    function buildRecapCueTimeline(dialogueInput, durationSecInput, highlightCount = 0) {
        let parsed = dialogueInput;
        if (typeof parsed === 'string') {
            try {
                parsed = JSON.parse(parsed);
            } catch (_e) {
                parsed = parsed.split('\n').map(line => line.trim()).filter(Boolean).map((line) => {
                    const m = line.match(/^(TONY|MARCUS)\s*[:\-]\s*(.+)$/i);
                    return m ? { speaker: m[1].toUpperCase(), text: m[2].trim() } : { speaker: 'TONY', text: line };
                });
            }
        }
        if (!Array.isArray(parsed) || parsed.length === 0) return [];

        const normalizedTurns = parsed.map((item) => {
            if (typeof item === 'string') {
                const m = item.match(/^(TONY|MARCUS)\s*[:\-]\s*(.+)$/i);
                const sp = m ? m[1].toUpperCase() : 'TONY';
                const txt = (m ? m[2] : item).trim();
                return { speaker: sp, text: txt, play_index: null };
            }
            const speaker = String(item?.speaker || item?.host || '').trim().toUpperCase();
            const text = String(item?.text || item?.line || '').trim();
            const rawIdx = item?.play_index ?? item?.playIndex ?? item?.highlight_index;
            const playIdx = (rawIdx !== null && rawIdx !== undefined && rawIdx !== '' && Number.isFinite(Number(rawIdx)))
                ? Number(rawIdx)
                : null;
            return {
                speaker: speaker === 'MARCUS' ? 'MARCUS' : (speaker === 'TONY' ? 'TONY' : ''),
                text,
                play_index: playIdx
            };
        }).filter(t => t.text.length > 0);

        if (normalizedTurns.length === 0) return [];

        const hasExplicitPlayIdx = normalizedTurns.some(t => Number.isInteger(t.play_index));
        const wordCounts = normalizedTurns.map(t => Math.max(1, t.text.split(/\s+/).filter(Boolean).length));
        const totalWords = wordCounts.reduce((acc, n) => acc + n, 0) || normalizedTurns.length;
        const durationSec = (Number(durationSecInput) > 0)
            ? Number(durationSecInput)
            : Math.max(12, totalWords * 0.42);

        let cursorSec = 0;
        return normalizedTurns.map((turn, idx) => {
            const share = wordCounts[idx] / totalWords;
            const startSec = cursorSec;
            const endSec = idx === normalizedTurns.length - 1 ? durationSec : (cursorSec + share * durationSec);
            cursorSec = endSec;
            let mappedPlayIdx = null;
            if (hasExplicitPlayIdx) {
                mappedPlayIdx = Number.isInteger(turn.play_index) ? turn.play_index : null;
            } else if (highlightCount > 0) {
                mappedPlayIdx = Math.min(highlightCount - 1, Math.floor((idx * highlightCount) / normalizedTurns.length));
            }
            return {
                index: idx,
                speaker: turn.speaker,
                text: turn.text,
                play_index: mappedPlayIdx,
                wordCount: wordCounts[idx],
                startSec: Math.round(startSec * 1000) / 1000,
                endSec: Math.round(endSec * 1000) / 1000
            };
        });
    }

    function renderPostgameRecapSection(summaryData, game, statusState, precomputedHighlights) {
        if (statusState !== 'post' || !summaryData || !game) return '';
        const leagueId = String(game.leagueId || '').toLowerCase();
        if (!POSTGAME_RECAP_LEAGUES.has(leagueId)) return '';

        const sport = resolveGamecastSport(game);
        const highlights = Array.isArray(precomputedHighlights)
            ? precomputedHighlights
            : extractTopHighlights(summaryData, sport, game);
        if (!highlights.length) return '';

        const teams = resolveGamecastTeams(summaryData, game);
        const firstHl = highlights[0];

        const preview2dPills = highlights.map((hl, idx) => `
            <button
                type="button"
                data-recap-2d-idx="${idx}"
                onclick="openPostgameHighlightIn3D(${idx})"
                class="shrink-0 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-cyanAccent/20 border border-white/15 hover:border-cyanAccent/60 text-slate-200 hover:text-white font-mono text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap"
            >
                <span class="text-cyanAccent mr-1">${idx + 1}.</span>${escapeBridgeHtml(hl.pillLabel)}
            </button>
        `).join('');

        const playlist3dPills = highlights.map((hl, idx) => {
            const isFirst = idx === 0;
            const cls = isFirst
                ? 'shrink-0 px-2.5 py-1.5 rounded-lg bg-cyanAccent/20 border border-cyanAccent text-white font-mono text-[10px] font-black uppercase tracking-wider shadow-[0_0_12px_rgba(6,182,212,0.35)] transition-all cursor-pointer whitespace-nowrap'
                : 'shrink-0 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-slate-300 hover:text-white font-mono text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap';
            return `
                <button
                    type="button"
                    data-recap-highlight-idx="${idx}"
                    aria-pressed="${isFirst ? 'true' : 'false'}"
                    onclick="selectPostgameHighlight(${idx})"
                    class="${cls}"
                >
                    ${escapeBridgeHtml(hl.pillLabel)}
                </button>
            `;
        }).join('');

        return `
            <div id="live-postgame-recap-card" data-postgame-recap="${escapeBridgeHtml(sport || 'sports')}" class="p-3 mb-3 rounded-xl bg-black/50 border border-white/10">
                <div class="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <div class="flex items-center gap-2 min-w-0">
                        <span class="w-1.5 h-1.5 rounded-full bg-neon shrink-0"></span>
                        <span class="font-mono text-[10px] font-black uppercase tracking-widest text-white">POSTGAME RECAP</span>
                        <span class="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/40 font-mono text-[9px] font-black text-emerald-300 uppercase">FINAL</span>
                        <span class="px-1.5 py-0.5 rounded bg-white/5 border border-white/10 font-mono text-[9px] font-bold text-slate-300 uppercase">${highlights.length} HIGHLIGHTS</span>
                    </div>
                    <div id="gamecast-mode-toggle" role="group" aria-label="Gamecast View Mode" class="inline-flex items-center p-0.5 rounded-lg bg-black/75 border border-white/15 shrink-0">
                        <button type="button" data-gamecast-mode-btn="2d" aria-pressed="true" onclick="setFootballGamecastMode('2d')" class="px-2 py-0.5 rounded-md font-mono text-[9px] font-black uppercase tracking-wider bg-white/15 text-white transition-all cursor-pointer">2D</button>
                        <button type="button" data-gamecast-mode-btn="3d" aria-pressed="false" onclick="setFootballGamecastMode('3d')" class="px-2 py-0.5 rounded-md font-mono text-[9px] font-black uppercase tracking-wider text-slate-400 hover:text-cyanAccent transition-all cursor-pointer">3D RECAP</button>
                    </div>
                </div>

                <!-- Default 2D Recap Strip -->
                <div id="gamecast-2d-container" class="rounded-xl bg-[#070d1a] border border-white/10 p-3">
                    <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <span class="font-mono text-[10px] font-bold text-slate-300 uppercase tracking-wider">
                            ${escapeBridgeHtml(teams.awayAbbr)} ${escapeBridgeHtml(String(teams.awayScore))} - ${escapeBridgeHtml(String(teams.homeScore))} ${escapeBridgeHtml(teams.homeAbbr)} &bull; CURATED REEL
                        </span>
                        <button
                            type="button"
                            onclick="setFootballGamecastMode('3d')"
                            class="px-2.5 py-1 rounded-lg bg-cyanAccent/15 hover:bg-cyanAccent text-cyanAccent hover:text-background border border-cyanAccent/50 font-mono text-[9px] font-black uppercase tracking-widest transition-all cursor-pointer"
                        >
                            &#9654; LAUNCH 3D RECAP
                        </button>
                    </div>
                    <div class="flex items-center gap-1.5 overflow-x-auto custom-scrollbar pb-1">
                        ${preview2dPills}
                    </div>
                </div>

                <!-- Opt-In Lazy-Loaded 3D Postgame Highlight Reel (Hidden by Default) -->
                <div id="gamecast-3d-wrapper" class="hidden">
                    <div class="relative w-full">
                        <div id="gamecast-3d-container" class="aspect-video w-full rounded-lg overflow-hidden relative bg-[#020617] border border-white/10"></div>
                        <div id="postgame-autoplay-overlay" class="hidden absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/55 backdrop-blur-[2px] rounded-lg p-4">
                            <button
                                type="button"
                                id="postgame-autoplay-overlay-btn"
                                onclick="resumeBlockedPostgameRecap()"
                                class="inline-flex items-center gap-2.5 px-5 py-3 rounded-full bg-gradient-to-r from-cyanAccent to-neon text-background font-heading font-black text-xs sm:text-sm uppercase tracking-widest shadow-[0_0_28px_rgba(6,182,212,0.75)] hover:scale-105 transition-transform cursor-pointer animate-pulse"
                            >
                                <span>&#9654; PLAY TONY &amp; MARCUS 3D RECAP</span>
                            </button>
                            <span class="mt-2 font-mono text-[10px] text-slate-200 uppercase tracking-widest">Tap to enable studio audio</span>
                        </div>
                    </div>

                    <!-- Highlight Strip / Playlist -->
                    <div id="postgame-highlight-playlist" class="flex items-center gap-1.5 overflow-x-auto custom-scrollbar pb-1 mt-2.5">
                        ${playlist3dPills}
                    </div>

                    <!-- Tony & Marcus Audio Sync + Clip Exporter Bar -->
                    <div id="postgame-recap-audio-bar" class="mt-2.5 p-2.5 sm:p-3 rounded-xl bg-black/80 border border-cyanAccent/30 space-y-2">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <button
                                type="button"
                                id="postgame-recap-play-btn"
                                onclick="togglePostgameRecapPlayback()"
                                class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-cyanAccent/25 to-neon/20 hover:from-cyanAccent/40 hover:to-neon/35 border border-cyanAccent/60 text-white font-mono text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer shadow-[0_0_14px_rgba(6,182,212,0.2)] disabled:opacity-50"
                            >
                                <span>&#9654; PLAY TONY &amp; MARCUS 3D RECAP</span>
                            </button>

                            <div class="flex items-center flex-wrap gap-1.5">
                                <span id="recap-host-tony" class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-slate-500 font-mono text-[9px] font-bold uppercase tracking-wider transition-all">
                                    <span class="w-1.5 h-1.5 rounded-full bg-current"></span>
                                    <span>TONY &#9679; ON MIC</span>
                                </span>
                                <span id="recap-host-marcus" class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-slate-500 font-mono text-[9px] font-bold uppercase tracking-wider transition-all">
                                    <span class="w-1.5 h-1.5 rounded-full bg-current"></span>
                                    <span>MARCUS &#9679; ON MIC</span>
                                </span>
                                <button
                                    type="button"
                                    id="postgame-export-clip-btn"
                                    onclick="triggerPostgameClipExport()"
                                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-400 text-amber-300 hover:text-background border border-amber-400/50 font-mono text-[9.5px] font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50"
                                >
                                    <span>&#127916; EXPORT CLIP</span>
                                </button>
                            </div>
                        </div>

                        <div class="flex items-center gap-2.5">
                            <input
                                type="range"
                                id="postgame-recap-scrubber"
                                min="0"
                                max="100"
                                value="0"
                                step="0.5"
                                aria-label="Postgame Recap Audio Progress"
                                oninput="seekPostgameRecapAudio(this.value)"
                                class="flex-1 h-1.5 accent-cyan-400 cursor-pointer"
                            />
                            <span id="postgame-recap-timer" class="font-mono text-[10px] font-bold text-slate-300 tabular-nums shrink-0">0:00 / 0:00</span>
                            <span id="postgame-export-status" class="hidden font-mono text-[9.5px] font-black text-redAccent uppercase tracking-wider animate-pulse shrink-0"></span>
                        </div>

                        <p id="postgame-recap-caption" class="font-mono text-[10px] text-slate-400 leading-snug truncate">
                            Synced Tony &amp; Marcus recap ready — click Play to stream commentary &amp; auto-cut 3D highlights.
                        </p>
                        <audio id="postgame-recap-audio" preload="none" class="hidden"></audio>
                    </div>
                </div>
            </div>
        `;
    }

    const LIVE_PACE_SPORT_CONFIG = {
        nba: { regPeriods: 4, periodMinutes: 12, prefix: 'Q', scale: 12, strongDelta: 3.5, leanDelta: 1.5, decimals: 1 },
        nfl: { regPeriods: 4, periodMinutes: 15, prefix: 'Q', scale: 9, strongDelta: 3.5, leanDelta: 1.5, decimals: 1 },
        nhl: { regPeriods: 3, periodMinutes: 20, prefix: 'P', scale: 1.8, strongDelta: 0.6, leanDelta: 0.3, decimals: 1 },
        ncaab: { regPeriods: 2, periodMinutes: 20, prefix: 'H', scale: 12, strongDelta: 3.5, leanDelta: 1.5, decimals: 1 }
    };

    function injectLivePaceThemeStyles() {
        if (typeof document === 'undefined') return;
        if (document.getElementById('live-bridge-pace-theme-css')) return;
        const styleEl = document.createElement('style');
        styleEl.id = 'live-bridge-pace-theme-css';
        styleEl.textContent = `
            html[data-theme="light"] .live-pace-card-pill[data-tier="strong_over"] {
                background-color: #ecfdf5 !important;
                border-color: #10b981 !important;
                color: #047857 !important;
                box-shadow: none !important;
            }
            html[data-theme="light"] .live-pace-card-pill[data-tier="strong_under"] {
                background-color: #fff1f2 !important;
                border-color: #f43f5e !important;
                color: #be123c !important;
                box-shadow: none !important;
            }
            html[data-theme="light"] #live-total-projection-card {
                background-color: #f8fafc !important;
                border-color: #cbd5e1 !important;
            }
            html[data-theme="light"] #live-total-projection-card .live-pace-bar-track {
                background-color: #e2e8f0 !important;
                border-color: #cbd5e1 !important;
            }
            html[data-theme="light"] #live-total-projection-card .live-pace-svg-ref-label,
            html[data-theme="light"] #live-total-projection-card .live-pace-svg-axis-label {
                fill: #475569 !important;
            }
            html[data-theme="light"] #live-total-projection-card .live-pace-svg-ref-line {
                stroke: #64748b !important;
            }
            html[data-theme="light"] #live-total-projection-card .live-pace-svg-grid {
                stroke: rgba(15, 23, 42, 0.08) !important;
            }
        `;
        document.head.appendChild(styleEl);
    }

    function parseClockStringToSeconds(clockStr) {
        if (clockStr === null || clockStr === undefined) return null;
        const clean = String(clockStr).trim();
        if (!clean) return null;
        const mmss = clean.match(/^(\d{1,2}):(\d{2})(?:\.\d+)?$/);
        if (mmss) {
            return (parseInt(mmss[1], 10) * 60) + parseInt(mmss[2], 10);
        }
        const ssOnly = clean.match(/^(\d+(?:\.\d+)?)$/);
        if (ssOnly) {
            return parseFloat(ssOnly[1]);
        }
        return null;
    }

    function inferPeriodAndElapsedPct(game, cfg) {
        const periodSeconds = cfg.periodMinutes * 60;
        const totalRegSeconds = cfg.regPeriods * periodSeconds;
        const statusText = String(game.statusShort || game.statusDetail || '').toLowerCase();

        // Detect Halftime cleanly
        if (/\bhalf\b|\bhalftime\b/.test(statusText)) {
            return {
                period: cfg.regPeriods === 2 ? 1 : 2,
                elapsedPct: 0.50
            };
        }

        // Parse period number (direct field first, then fallback from status text)
        let period = Number(game.period) || 0;
        if (period <= 0) {
            if (/\bot\b|\bovertime\b/.test(statusText)) {
                period = cfg.regPeriods + 1;
            } else {
                const pMatch = statusText.match(/\b([1-4])(?:st|nd|rd|th)\b/);
                if (pMatch) period = parseInt(pMatch[1], 10);
            }
        }

        // Detect "End of X" / "Intermission" where clock is 0:00
        const isPeriodEnd = /\bend\b|\bint\b|\bintermission\b/.test(statusText);

        let clockRemainingSec = null;
        if (game.clock !== undefined && game.clock !== null && Number.isFinite(Number(game.clock))) {
            clockRemainingSec = Number(game.clock);
        } else if (game.displayClock) {
            clockRemainingSec = parseClockStringToSeconds(game.displayClock);
        } else {
            const inlineClockMatch = statusText.match(/(\d{1,2}:\d{2})/);
            if (inlineClockMatch) {
                clockRemainingSec = parseClockStringToSeconds(inlineClockMatch[1]);
            }
        }

        if (isPeriodEnd && period >= 1) {
            const rawPct = (Math.min(period, cfg.regPeriods) * periodSeconds) / totalRegSeconds;
            return {
                period,
                elapsedPct: Math.min(0.99, Math.max(0.05, rawPct))
            };
        }

        if (period > cfg.regPeriods) {
            return { period, elapsedPct: 0.99 };
        }

        if (period <= 0) period = 1;

        const safeRemaining = (clockRemainingSec !== null && Number.isFinite(clockRemainingSec))
            ? Math.min(periodSeconds, Math.max(0, clockRemainingSec))
            : (periodSeconds * 0.5);

        const elapsedSeconds = ((period - 1) * periodSeconds) + (periodSeconds - safeRemaining);
        const rawElapsedPct = elapsedSeconds / totalRegSeconds;
        return {
            period,
            elapsedPct: Math.min(0.99, Math.max(0.05, rawElapsedPct))
        };
    }

    function computeLiveTotalProjection(game) {
        if (!game || typeof game !== 'object') return null;
        const leagueId = String(game.leagueId || '').trim().toLowerCase();
        const cfg = LIVE_PACE_SPORT_CONFIG[leagueId];
        if (!cfg) return null;

        const isLive = game.state === 'in' || game.isLive === true;
        if (!isLive) return null;

        const rawOu = game.odds && game.odds.overUnder !== undefined && game.odds.overUnder !== null
            ? game.odds.overUnder
            : game.overUnder;
        const ouLine = parseFloat(rawOu);
        if (!Number.isFinite(ouLine) || ouLine <= 0) return null;

        const awayScoreRaw = parseFloat(game.away && game.away.score !== undefined ? game.away.score : game.awayScore);
        const homeScoreRaw = parseFloat(game.home && game.home.score !== undefined ? game.home.score : game.homeScore);
        const awayScore = Number.isFinite(awayScoreRaw) ? awayScoreRaw : 0;
        const homeScore = Number.isFinite(homeScoreRaw) ? homeScoreRaw : 0;
        const currentTotal = awayScore + homeScore;

        const clockInfo = inferPeriodAndElapsedPct(game, cfg);
        const elapsedPct = clockInfo.elapsedPct;
        const rawPaceProj = currentTotal / Math.max(elapsedPct, 0.12);
        const paceWeight = Math.min(0.85, Math.max(0.20, elapsedPct));
        const projectedTotal = Math.round(((rawPaceProj * paceWeight) + (ouLine * (1 - paceWeight))) * 10) / 10;
        const delta = Math.round((projectedTotal - ouLine) * 10) / 10;
        const strengthPct = Math.min(99, Math.max(0, Math.round((Math.abs(delta) / cfg.scale) * 100)));

        let verdict = 'ON PACE';
        let verdictLabel = '● ON PACE';
        let shortBadge = '● PACE';
        let tier = 'on_pace';

        if (delta >= cfg.strongDelta) {
            verdict = 'STRONG OVER';
            verdictLabel = '▲ STRONG OVER';
            shortBadge = '▲ OVER';
            tier = 'strong_over';
        } else if (delta >= cfg.leanDelta) {
            verdict = 'LEAN OVER';
            verdictLabel = '▲ LEAN OVER';
            shortBadge = '▲ OVER';
            tier = 'lean_over';
        } else if (delta <= -cfg.strongDelta) {
            verdict = 'STRONG UNDER';
            verdictLabel = '▼ STRONG UNDER';
            shortBadge = '▼ UNDER';
            tier = 'strong_under';
        } else if (delta <= -cfg.leanDelta) {
            verdict = 'LEAN UNDER';
            verdictLabel = '▼ LEAN UNDER';
            shortBadge = '▼ UNDER';
            tier = 'lean_under';
        }

        return {
            leagueId,
            period: clockInfo.period,
            regPeriods: cfg.regPeriods,
            periodPrefix: cfg.prefix,
            ouLine,
            currentTotal,
            elapsedPct,
            rawPaceProj: Math.round(rawPaceProj * 10) / 10,
            paceWeight,
            projectedTotal,
            delta,
            strengthPct,
            verdict,
            verdictLabel,
            shortBadge,
            tier
        };
    }

    function renderLivePaceCardPillHtml(game) {
        const proj = computeLiveTotalProjection(game);
        if (!proj) return '';
        if (proj.verdict !== 'STRONG OVER' && proj.verdict !== 'STRONG UNDER') return '';
        const cls = proj.verdict === 'STRONG OVER'
            ? 'bg-neon/15 border-neon/50 text-neon shadow-[0_0_10px_rgba(57,255,20,0.18)]'
            : 'bg-rose-500/15 border-rose-400/50 text-rose-300 shadow-[0_0_10px_rgba(244,63,94,0.18)]';
        return `<span data-live-pace-pill="true" data-tier="${proj.tier}" class="live-pace-card-pill px-2 py-1 rounded-lg border font-mono text-[10px] font-black uppercase tracking-tight whitespace-nowrap ${cls}">PROJ ${proj.projectedTotal.toFixed(1)} • ${proj.shortBadge}</span>`;
    }

    function buildLivePaceChartSvg(proj, awayLines, homeLines) {
        if (!proj) return '';
        const w = 420;
        const h = 128;
        const padLeft = 36;
        const padRight = 30;
        const padTop = 18;
        const padBottom = 24;
        const plotW = w - padLeft - padRight;
        const plotH = h - padTop - padBottom;

        const aArr = Array.isArray(awayLines) ? awayLines : [];
        const hArr = Array.isArray(homeLines) ? homeLines : [];
        const maxPeriods = Math.max(proj.regPeriods, aArr.length, hArr.length);

        const points = [];
        // Baseline start at PREGAME O/U
        points.push({ label: 'OPEN', elapsed: 0, projected: proj.ouLine, isBaseline: true });

        let runningTotal = 0;
        for (let i = 0; i < maxPeriods; i++) {
            const periodNum = i + 1;
            const aRaw = aArr[i] && (aArr[i].value !== undefined ? aArr[i].value : aArr[i].displayValue);
            const hRaw = hArr[i] && (hArr[i].value !== undefined ? hArr[i].value : hArr[i].displayValue);
            const hasScore = (aRaw !== undefined && aRaw !== null && !isNaN(parseFloat(aRaw)))
                || (hRaw !== undefined && hRaw !== null && !isNaN(parseFloat(hRaw)));
            if (!hasScore && periodNum > proj.period) continue;

            const aVal = hasScore ? (parseFloat(aRaw) || 0) : 0;
            const hVal = hasScore ? (parseFloat(hRaw) || 0) : 0;
            runningTotal += (aVal + hVal);

            if (periodNum < proj.period && periodNum <= proj.regPeriods) {
                const pEl = Math.min(0.99, Math.max(0.05, periodNum / proj.regPeriods));
                const pRaw = runningTotal / Math.max(pEl, 0.12);
                const pWt = Math.min(0.85, Math.max(0.20, pEl));
                const pProj = Math.round(((pRaw * pWt) + (proj.ouLine * (1 - pWt))) * 10) / 10;
                points.push({
                    label: `${proj.periodPrefix}${periodNum}`,
                    elapsed: pEl,
                    projected: pProj,
                    isLivePoint: false
                });
            } else if (periodNum === proj.period || (periodNum > proj.regPeriods && periodNum === maxPeriods)) {
                points.push({
                    label: periodNum > proj.regPeriods ? `OT${periodNum > proj.regPeriods + 1 ? periodNum - proj.regPeriods : ''}` : `${proj.periodPrefix}${periodNum}`,
                    elapsed: proj.elapsedPct,
                    projected: proj.projectedTotal,
                    isLivePoint: true
                });
            }
        }

        // If ESPN linescores weren't populated yet, ensure current live pace point is shown
        if (points.length === 1) {
            points.push({
                label: `${proj.periodPrefix}${Math.min(proj.period, proj.regPeriods)}`,
                elapsed: proj.elapsedPct,
                projected: proj.projectedTotal,
                isLivePoint: true
            });
        }

        const allY = points.map(pt => pt.projected).concat([proj.ouLine]);
        const minRaw = Math.min.apply(null, allY);
        const maxRaw = Math.max.apply(null, allY);
        const minPad = proj.leagueId === 'nhl' ? 0.8 : 6;
        const yMin = Math.max(0, minRaw - minPad);
        const yMax = Math.max(yMin + (proj.leagueId === 'nhl' ? 1.6 : 12), maxRaw + minPad);

        const toX = (el) => +(padLeft + Math.min(1, Math.max(0, el)) * plotW).toFixed(1);
        const toY = (val) => +(padTop + (1 - ((val - yMin) / (yMax - yMin))) * plotH).toFixed(1);

        const refY = toY(proj.ouLine);
        const strokeColor = proj.tier.includes('over')
            ? '#39FF14'
            : (proj.tier.includes('under') ? '#fb7185' : '#06b6d4');
        const fillGradientId = `live-pace-grad-${proj.leagueId}-${proj.tier}`;

        // X-axis regulation period ticks
        const xTicks = [];
        for (let q = 1; q <= proj.regPeriods; q++) {
            const tx = toX(q / proj.regPeriods);
            xTicks.push(`<line class="live-pace-svg-grid" x1="${tx}" y1="${padTop}" x2="${tx}" y2="${h - padBottom}" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>`);
            xTicks.push(`<text class="live-pace-svg-axis-label" x="${tx}" y="${h - 7}" text-anchor="middle" font-family="monospace" font-size="9" font-weight="bold" fill="#94a3b8">${proj.periodPrefix}${q}</text>`);
        }

        const coords = points.map(pt => `${toX(pt.elapsed)},${toY(pt.projected)}`);
        const areaCoords = [`${toX(points[0].elapsed)},${h - padBottom}`].concat(coords, [`${toX(points[points.length - 1].elapsed)},${h - padBottom}`]);

        const dotsHtml = points.map((pt) => {
            const cx = toX(pt.elapsed);
            const cy = toY(pt.projected);
            if (pt.isBaseline) {
                return `<circle cx="${cx}" cy="${cy}" r="3" fill="#94a3b8"/>`;
            }
            const labelY = cy < padTop + 14 ? cy + 13 : cy - 7;
            return `
                <circle cx="${cx}" cy="${cy}" r="${pt.isLivePoint ? 4.5 : 3.2}" fill="${strokeColor}" stroke="#020617" stroke-width="1.5"/>
                ${pt.isLivePoint ? `<text x="${cx}" y="${labelY}" text-anchor="middle" font-family="monospace" font-size="9" font-weight="bold" fill="${strokeColor}">${pt.projected.toFixed(1)}</text>` : ''}
            `;
        }).join('');

        return `
            <svg viewBox="0 0 ${w} ${h}" class="live-pace-svg w-full h-auto overflow-visible" role="img" aria-label="Live Period Pace Chart">
                <defs>
                    <linearGradient id="${fillGradientId}" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="${strokeColor}" stop-opacity="0.28"/>
                        <stop offset="100%" stop-color="${strokeColor}" stop-opacity="0.02"/>
                    </linearGradient>
                </defs>
                ${xTicks.join('')}
                <line class="live-pace-svg-ref-line" x1="${padLeft}" y1="${refY}" x2="${w - padRight}" y2="${refY}" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="4 3"/>
                <text class="live-pace-svg-ref-label" x="${padLeft - 4}" y="${refY + 3}" text-anchor="end" font-family="monospace" font-size="8.5" font-weight="bold" fill="#94a3b8">${proj.ouLine.toFixed(1)}</text>
                <text class="live-pace-svg-ref-label" x="${w - padRight + 4}" y="${refY + 3}" text-anchor="start" font-family="monospace" font-size="8" font-weight="bold" fill="#94a3b8">O/U</text>
                <polygon points="${areaCoords.join(' ')}" fill="url(#${fillGradientId})"/>
                <polyline points="${coords.join(' ')}" fill="none" stroke="${strokeColor}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
                ${dotsHtml}
            </svg>
        `;
    }

    function renderLiveTotalProjectionCardHtml(game, awayLines, homeLines) {
        const proj = computeLiveTotalProjection(game);
        if (!proj) return '';

        const verdictCls = proj.verdict === 'STRONG OVER'
            ? 'bg-neon/15 border-neon/50 text-neon'
            : (proj.verdict === 'LEAN OVER'
                ? 'bg-cyanAccent/15 border-cyanAccent/50 text-cyanAccent'
                : (proj.verdict === 'STRONG UNDER'
                    ? 'bg-rose-500/15 border-rose-400/50 text-rose-300'
                    : (proj.verdict === 'LEAN UNDER'
                        ? 'bg-amber-400/15 border-amber-400/50 text-amber-300'
                        : 'bg-white/10 border-white/20 text-slate-200')));

        const barCls = proj.verdict === 'STRONG OVER'
            ? 'bg-gradient-to-r from-emerald-500 to-neon'
            : (proj.verdict === 'LEAN OVER'
                ? 'bg-gradient-to-r from-sky-500 to-cyanAccent'
                : (proj.verdict === 'STRONG UNDER'
                    ? 'bg-gradient-to-r from-amber-500 to-rose-500'
                    : (proj.verdict === 'LEAN UNDER'
                        ? 'bg-gradient-to-r from-amber-400 to-orange-400'
                        : 'bg-slate-500')));

        const deltaSign = proj.delta >= 0 ? '+' : '';
        const barWidth = Math.max(4, proj.strengthPct);
        const chartSvg = buildLivePaceChartSvg(proj, awayLines, homeLines);

        const unitWord = proj.leagueId === 'nhl' ? 'G' : 'PTS';
        return `
            <div id="live-total-projection-card" data-live-pace-panel="true" class="bg-black/50 border border-white/10 rounded-2xl p-4 mb-5 space-y-3.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="w-2 h-2 rounded-full bg-neon animate-pulse shrink-0"></span>
                        <span class="font-mono text-[10px] font-black uppercase tracking-widest text-white">LIVE TOTAL PROJECTION</span>
                        <span class="px-2 py-0.5 rounded-md border font-mono text-[9.5px] font-black uppercase tracking-wider ${verdictCls}">${proj.verdictLabel}</span>
                    </div>
                    <div class="font-mono text-[11px] font-bold text-slate-200 tabular-nums">
                        Projection: <strong class="text-cyanAccent">${proj.projectedTotal.toFixed(1)}</strong>
                        <span class="text-slate-500 mx-1">|</span>
                        Line: <strong class="text-white">${proj.ouLine.toFixed(1)}</strong>
                        <span class="text-[10px] ml-1 ${proj.delta >= 0 ? 'text-neon' : 'text-rose-300'}">(${deltaSign}${proj.delta.toFixed(1)})</span>
                    </div>
                </div>

                <div class="space-y-1.5">
                    <div class="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider">
                        <span class="text-slate-400">Live Scoring: ${proj.currentTotal} ${unitWord} • ${Math.round(proj.elapsedPct * 100)}% Elapsed</span>
                        <span class="font-black text-white tabular-nums">Strength +${proj.strengthPct}%</span>
                    </div>
                    <div class="live-pace-bar-track w-full h-2.5 rounded-full bg-slate-950 border border-white/10 overflow-hidden">
                        <div class="h-full rounded-full transition-all duration-500 ${barCls}" style="width: ${barWidth}%"></div>
                    </div>
                </div>

                <div class="pt-1 border-t border-white/10">
                    ${chartSvg}
                </div>
            </div>
        `;
    }

    // Export pure helpers for Node unit testing
    const bridgeExports = {
        TEMP_BRIDGE_DEFAULT,
        BRIDGE_LEAGUES,
        normalizeAmericanOdds,
        americanToImpliedProbability,
        formatMoneylineDisplay,
        sanitizeOddsProvider,
        parseSpreadPair,
        parseScoreboardEvent,
        sortBridgeGames,
        filterBridgeGames,
        normalizeSlateTeamAbbr,
        buildTerminalLiveSlate,
        buildBetSidesForGame,
        hasBridgeOddsData,
        computeTelemetryBadgeState,
        renderOddsProviderLogoPill,
        computeLiveTotalProjection,
        renderLivePaceCardPillHtml,
        buildLivePaceChartSvg,
        renderLiveTotalProjectionCardHtml,
        isFootballGame,
        normalizeTeamHexColor,
        parsePossessionYardLine,
        isNonScrimmagePlay,
        selectLatestScrimmagePlay,
        isNonScrimmageBasketballPlay,
        isNonScrimmageHockeyPlay,
        extractFootballDriveTelemetry,
        buildFootballGamecast3DState,
        buildBasketballGamecast3DState,
        buildHockeyGamecast3DState,
        buildGamecast3DState,
        renderFootballGamecastVisualizer,
        resolveGamecastSport,
        isValidBasketballCoord,
        extractBasketballGamecastTelemetry,
        renderBasketballGamecastVisualizer,
        isValidHockeyCoord,
        extractHockeyGamecastTelemetry,
        renderHockeyGamecastVisualizer,
        extractBaseballGamecastTelemetry,
        renderBaseballGamecastVisualizer,
        extractSoccerGamecastTelemetry,
        renderSoccerGamecastVisualizer,
        renderLiveGamecastVisualizer,
        combinePlayByPlayWithGamecast,
        renderBridgeTickerSportIcon,
        buildBridgeTickerItemHtml,
        normalizeDeepLinkLeague,
        normalizeDeepLinkTab,
        toDeepLinkTabParam,
        parseBridgeDeepLinkParams,
        buildBridgeDeepLinkUrl,
        buildSyntheticGameFromSummary,
        POSTGAME_RECAP_LEAGUES,
        formatHockeyPeriodDisplay,
        formatHighlightPeriodShort,
        getScoreboardDateParam,
        buildScoreboardFetchUrl,
        canCardLaunch3DRecap,
        normalizeGameOfTheDayRow,
        extractTopHighlights,
        buildRecapCueTimeline,
        renderPostgameRecapSection
    };

    if (typeof module === 'object' && module.exports) {
        module.exports = bridgeExports;
        if (typeof window === 'undefined') return;
    }

    // =========================================================================
    // 2. BROWSER RUNTIME STATE & LIVE TELEMETRY FETCHING
    // =========================================================================

    const state = {
        games: [],
        gamesById: new Map(),
        activeLeagues: [], // [{ id, label, count }]
        selectedLeague: 'all',
        liveOnly: false,
        dateMode: 'today', // 'today' | 'yesterday'
        oddsFormat: 'american', // 'american' | 'implied'
        searchQuery: '',
        isLoading: true,
        lastUpdatedMs: 0,
        pollTimer: null,
        modalGame: null,
        modalSides: [],
        modalSelectedSideIdx: 0,
        syntheticGamesById: new Map(),
        postgameRecap: null,
        gameOfTheDay: null
    };

    function syncLiveOnlyButtonUi() {
        const btn = document.getElementById('bridge-live-only-btn');
        if (!btn) return;
        if (state.liveOnly) {
            btn.className = 'px-3.5 py-2 rounded-full font-mono text-[10px] font-black uppercase tracking-widest border transition-all cursor-pointer flex items-center gap-2 bg-redAccent/20 text-redAccent border-redAccent/60 shadow-[0_0_14px_rgba(239,68,68,0.25)]';
        } else {
            btn.className = 'px-3.5 py-2 rounded-full font-mono text-[10px] font-bold uppercase tracking-widest border transition-all cursor-pointer flex items-center gap-2 bg-black/60 text-slate-300 border-white/15 hover:border-white/35 hover:text-white';
        }
    }

    function syncDateModeButtonUi() {
        const btnToday = document.getElementById('bridge-date-today');
        const btnYesterday = document.getElementById('bridge-date-yesterday');
        const isYesterday = state.dateMode === 'yesterday';
        const activeCls = 'px-3 py-1.5 rounded-full font-mono text-[10px] font-black uppercase tracking-widest bg-cyanAccent text-background shadow-[0_0_12px_rgba(6,182,212,0.3)] transition-all cursor-pointer';
        const inactiveCls = 'px-3 py-1.5 rounded-full font-mono text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-white transition-all cursor-pointer';
        if (btnToday) {
            btnToday.className = isYesterday ? inactiveCls : activeCls;
            btnToday.setAttribute('aria-pressed', isYesterday ? 'false' : 'true');
        }
        if (btnYesterday) {
            btnYesterday.className = isYesterday ? activeCls : inactiveCls;
            btnYesterday.setAttribute('aria-pressed', isYesterday ? 'true' : 'false');
        }
    }

    function stopBridgePolling() {
        if (state.pollTimer) {
            clearInterval(state.pollTimer);
            state.pollTimer = null;
        }
    }

    function startBridgePolling() {
        stopBridgePolling();
        if (state.dateMode === 'yesterday') return;
        state.pollTimer = setInterval(() => {
            fetchBridgeScoreboards(true);
        }, POLL_INTERVAL_MS);
    }

    function syncBridgeUrlState() {
        if (typeof window === 'undefined' || !window.history || typeof window.history.replaceState !== 'function') {
            return;
        }
        try {
            const nextFullUrl = buildBridgeDeepLinkUrl(window.location.href, {
                league: state.selectedLeague,
                liveOnly: state.liveOnly,
                dateMode: state.dateMode,
                gameId: window._bridgeActiveModalGameId || null,
                activeTab: window._activeGameModalTab || 'overview',
                viewMode: window._footballGamecastMode || '2d',
                autoplay: window._bridgeActiveAutoplayRecap ? 'recap' : null
            });
            if (nextFullUrl !== window.location.href) {
                const parsed = new URL(nextFullUrl);
                window.history.replaceState(null, '', parsed.pathname + parsed.search + parsed.hash);
            }
        } catch (_err) {
            // Ignore history API restrictions cleanly
        }
    }

    window.syncBridgeDeepLinkUrl = syncBridgeUrlState;
    window.onBridgeGamecastTabChanged = function () {
        if (window._bridgeActiveModalGameId) {
            syncBridgeUrlState();
        }
    };
    window.onBridgeGamecastModalClosed = function () {
        window._bridgeActiveModalGameId = null;
        window._bridgeActiveAutoplayRecap = false;
        syncBridgeUrlState();
    };

    let shareTooltipTimer = null;
    window.copyBridgeGameShareLink = async function () {
        syncBridgeUrlState();
        const shareUrl = window.location.href;
        let copied = false;
        try {
            if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                await navigator.clipboard.writeText(shareUrl);
                copied = true;
            }
        } catch (_err) {
            copied = false;
        }
        if (!copied && typeof document !== 'undefined' && document.body) {
            try {
                const ta = document.createElement('textarea');
                ta.value = shareUrl;
                ta.setAttribute('readonly', '');
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                copied = document.execCommand('copy');
                document.body.removeChild(ta);
            } catch (_fallbackErr) {}
        }

        const tooltip = document.getElementById('bridge-share-copied-tooltip');
        if (tooltip) {
            tooltip.classList.remove('hidden');
            if (shareTooltipTimer) clearTimeout(shareTooltipTimer);
            shareTooltipTimer = setTimeout(() => {
                tooltip.classList.add('hidden');
            }, 2000);
        } else if (copied) {
            getBridgeToast('LINK COPIED', 'success');
        }
    };

    async function fetchSummaryForDeepLink(eventId, leagueId) {
        const cleanId = String(eventId || '').trim();
        if (!cleanId) return null;
        const normalizedLeague = normalizeDeepLinkLeague(leagueId);
        const candidates = normalizedLeague
            ? BRIDGE_LEAGUES.filter(lg => lg.id === normalizedLeague)
            : BRIDGE_LEAGUES;

        for (const lg of candidates) {
            try {
                const url = `https://site.api.espn.com/apis/site/v2/sports/${lg.sport}/${lg.league}/summary?event=${encodeURIComponent(cleanId)}`;
                const res = await fetch(url);
                if (!res.ok) continue;
                const summaryData = await res.json();
                const syntheticGame = buildSyntheticGameFromSummary(summaryData, cleanId, lg);
                if (syntheticGame) {
                    return { game: syntheticGame, summaryData };
                }
            } catch (_err) {}
        }
        return null;
    }

    async function openBridgeGameFromDeepLink(deepLink) {
        if (!deepLink || !deepLink.gameId) return;
        const targetId = String(deepLink.gameId);
        let targetGame = state.gamesById.get(targetId) || state.syntheticGamesById.get(targetId) || null;
        let prefetchedSummary = null;

        if (!targetGame) {
            const fetched = await fetchSummaryForDeepLink(targetId, deepLink.league || (state.selectedLeague !== 'all' ? state.selectedLeague : null));
            if (fetched && fetched.game) {
                targetGame = fetched.game;
                prefetchedSummary = fetched.summaryData;
                state.syntheticGamesById.set(String(targetGame.id), targetGame);
                state.gamesById.set(String(targetGame.id), targetGame);
            }
        }

        if (!targetGame || typeof window.openBridgeGameIntel !== 'function') {
            return;
        }

        const wantAutoplayRecap = deepLink.autoplay === 'recap';
        await window.openBridgeGameIntel(String(targetGame.id), {
            tab: deepLink.tab || (wantAutoplayRecap ? 'play-by-play' : null),
            view: deepLink.view || (wantAutoplayRecap ? '3d' : null),
            autoplayRecap: wantAutoplayRecap,
            prefetchedSummary
        });
    }

    function getBridgeToast(msg, type = 'success') {
        if (typeof window.showToast === 'function') {
            window.showToast(msg, type);
            return;
        }
        const existing = document.getElementById('terminal-toast');
        if (existing) existing.remove();
        const toast = document.createElement('div');
        toast.id = 'terminal-toast';
        const color = type === 'success'
            ? 'border-neon text-neon shadow-[0_0_15px_rgba(57,255,20,0.2)]'
            : 'border-redAccent text-redAccent shadow-[0_0_15px_rgba(239,68,68,0.2)]';
        toast.className = `fixed top-24 left-1/2 -translate-x-1/2 z-[250] bg-black/90 backdrop-blur-xl border ${color} px-6 py-3 rounded-full font-mono text-xs font-black uppercase tracking-widest transition-all duration-300`;
        toast.textContent = msg;
        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 3200);
    }

    async function fetchBridgeScoreboards(isSilent = false) {
        const requestDateMode = state.dateMode;
        if (!isSilent && state.games.length === 0) {
            state.isLoading = true;
            renderBridgeBoard();
            updateLiveSyncPill();
        }

        const results = await Promise.allSettled(
            BRIDGE_LEAGUES.map(async (lg) => {
                const url = buildScoreboardFetchUrl(lg, requestDateMode);
                const res = await fetch(url);
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const json = await res.json();
                return { leagueConfig: lg, events: Array.isArray(json.events) ? json.events : [] };
            })
        );

        // Ignore stale response if user switched TODAY <-> YESTERDAY mid-flight
        if (state.dateMode !== requestDateMode) return;

        const nowMs = Date.now();
        const parsed = [];
        const leagueCounts = new Map();

        results.forEach(item => {
            if (item.status !== 'fulfilled' || !item.value) return;
            const { leagueConfig, events } = item.value;
            events.forEach(ev => {
                const game = parseScoreboardEvent(ev, leagueConfig, nowMs, {
                    ignoreWindow: requestDateMode === 'yesterday'
                });
                if (!game) return;
                parsed.push(game);
                leagueCounts.set(leagueConfig.id, (leagueCounts.get(leagueConfig.id) || 0) + 1);
            });
        });

        const sorted = sortBridgeGames(parsed);
        state.games = sorted;
        state.gamesById = new Map(sorted.map(g => [g.id, g]));
        if (state.syntheticGamesById && state.syntheticGamesById.size > 0) {
            state.syntheticGamesById.forEach((sg, id) => {
                if (!state.gamesById.has(id)) state.gamesById.set(id, sg);
            });
        }
        state.activeLeagues = BRIDGE_LEAGUES
            .filter(lg => (leagueCounts.get(lg.id) || 0) > 0)
            .map(lg => ({ id: lg.id, label: lg.label, count: leagueCounts.get(lg.id) || 0 }));

        // Preserve valid explicit league selections (e.g. URL deep links or off-season filters); otherwise reset to 'all'
        if (state.selectedLeague !== 'all' && !DEEP_LINK_LEAGUE_IDS.has(state.selectedLeague)) {
            state.selectedLeague = 'all';
        }

        state.isLoading = false;
        state.lastUpdatedMs = nowMs;

        if (typeof window !== 'undefined' && requestDateMode === 'today') {
            window.terminalLiveSlate = buildTerminalLiveSlate(sorted);
            try {
                window.dispatchEvent(new CustomEvent('terminal:slate-updated', { detail: window.terminalLiveSlate }));
            } catch (_e) {}
        }

        syncLeagueDropdownOptions();
        updateLiveSyncPill();
        renderBridgeBoard();
        updateBridgeBottomTicker();
    }

    function syncLeagueDropdownOptions() {
        const selectEl = document.getElementById('bridge-league-filter');
        if (!selectEl) return;

        let html = `<option value="all">ALL SPORTS</option>`;
        const renderedIds = new Set();
        state.activeLeagues.forEach(lg => {
            renderedIds.add(lg.id);
            const selectedAttr = state.selectedLeague === lg.id ? 'selected' : '';
            html += `<option value="${escapeBridgeHtml(lg.id)}" ${selectedAttr}>${escapeBridgeHtml(lg.label)} (${lg.count})</option>`;
        });
        if (state.selectedLeague !== 'all' && !renderedIds.has(state.selectedLeague)) {
            const cfg = BRIDGE_LEAGUES.find(lg => lg.id === state.selectedLeague);
            if (cfg) {
                html += `<option value="${escapeBridgeHtml(cfg.id)}" selected>${escapeBridgeHtml(cfg.label)} (0)</option>`;
            }
        }
        selectEl.innerHTML = html;
        selectEl.value = state.selectedLeague;
    }

    function updateLiveSyncPill() {
        const pillEl = document.getElementById('bridge-sync-pill');
        const dotEl = document.getElementById('bridge-sync-dot');
        const textEl = document.getElementById('bridge-sync-text');
        const liveCountEl = document.getElementById('bridge-live-only-count');
        const liveCount = state.games.filter(g => g.isLive).length;
        const badgeState = computeTelemetryBadgeState(state.games, state.isLoading, state.dateMode);

        if (pillEl) pillEl.className = badgeState.pillClass;
        if (dotEl) dotEl.className = badgeState.dotClass;
        if (textEl) {
            textEl.className = badgeState.textClass;
            textEl.textContent = badgeState.text;
        }
        if (liveCountEl) {
            liveCountEl.textContent = String(liveCount);
        }
    }

    function renderBridgeTickerSportIcon(sportOrLeague) {
        const iconClasses = 'w-3.5 h-3.5 shrink-0';
        if (typeof window !== 'undefined' && typeof window.getSportIcon === 'function') {
            return window.getSportIcon(sportOrLeague, iconClasses);
        }
        const s = String(sportOrLeague || '').toLowerCase();
        if (s.includes('baseball') || s.includes('mlb')) {
            return `<svg class="${iconClasses}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" stroke-width="2"/><path stroke-width="2" d="M5.5 5.5c2 2 2 5.5 0 8.5M18.5 5.5c-2 2-2 5.5 0 8.5"/></svg>`;
        }
        if (s.includes('soccer') || s.includes('epl') || s.includes('mls') || s.includes('uefa')) {
            return `<svg class="${iconClasses}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" stroke-width="2"/><path stroke-width="1.5" d="M12 7l3 4-1.5 5h-3L9 11zM12 7V2M15 11l4.5-2.5M13.5 16l3 4.5M10.5 16l-3 4.5M9 11L4.5 8.5"/></svg>`;
        }
        if (s.includes('basketball') || s.includes('nba') || s.includes('wnba') || s.includes('ncaab')) {
            return `<svg class="${iconClasses}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" stroke-width="2"/><path stroke-width="2" d="M12 2v20M2 12h20M5 5c3 4 3 10 0 14M19 5c-3 4-3 10 0 14"/></svg>`;
        }
        if (s.includes('football') || s.includes('nfl') || s.includes('ufl') || s.includes('ncaaf')) {
            return `<svg class="${iconClasses}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M14.5 4.5l5 5a7.07 7.07 0 010 10l-5-5M9.5 19.5l-5-5a7.07 7.07 0 010-10l5 5M12 8l4 4M9 11l2 2M11 15l2-2"/></svg>`;
        }
        if (s.includes('hockey') || s.includes('nhl')) {
            return `<svg class="${iconClasses}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 20h6l8-14M14 6l4 4"/></svg>`;
        }
        if (s.includes('tennis')) {
            return `<svg class="${iconClasses}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" stroke-width="2"/><path stroke-width="2" d="M12 2C8 6 8 18 12 22"/></svg>`;
        }
        if (s.includes('mma') || s.includes('ufc')) {
            return `<svg class="${iconClasses}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M10 3h4a4 4 0 014 4v10a4 4 0 01-4 4h-4a4 4 0 01-4-4V7a4 4 0 014-4zM6 11h12"/></svg>`;
        }
        if (s.includes('golf') || s.includes('pga')) {
            return `<svg class="${iconClasses}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 21h18M5 21V5a2 2 0 012-2h10l-5 7 5 7H7"/></svg>`;
        }
        return `<svg class="${iconClasses}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="6"></circle></svg>`;
    }

    function buildBridgeTickerItemHtml(game) {
        const sportSvg = renderBridgeTickerSportIcon(game.sportSlug || game.leagueLabel || game.leagueId);
        const awayLogo = game.away && game.away.logo
            ? `<img src="${escapeBridgeHtml(game.away.logo)}" alt="${escapeBridgeHtml(game.away.abbr || 'AWY')}" class="w-4 h-4 object-contain shrink-0" onerror="this.style.display='none'">`
            : '';
        const homeLogo = game.home && game.home.logo
            ? `<img src="${escapeBridgeHtml(game.home.logo)}" alt="${escapeBridgeHtml(game.home.abbr || 'HME')}" class="w-4 h-4 object-contain shrink-0" onerror="this.style.display='none'">`
            : '';
        const showScores = Boolean(game.isLive || game.state === 'post');
        const awayLabel = showScores
            ? `${escapeBridgeHtml(game.away.abbr)} ${escapeBridgeHtml(game.away.score)}`
            : `${escapeBridgeHtml(game.away.abbr)}`;
        const homeLabel = showScores
            ? `${escapeBridgeHtml(game.home.abbr)} ${escapeBridgeHtml(game.home.score)}`
            : `${escapeBridgeHtml(game.home.abbr)}`;
        const statusChip = game.isLive
            ? `<span class="text-redAccent font-black">LIVE</span>`
            : `<span class="text-cyanAccent">${escapeBridgeHtml(game.state === 'post' ? 'FINAL' : formatPreGameTime(game.startTimeMs, game.statusShort))}</span>`;
        const spreadPart = game.odds?.details ? `<span class="text-slate-500">|</span> <span class="text-neon">${escapeBridgeHtml(game.odds.details)}</span>` : '';
        const totalPart = (game.odds?.overUnder !== null && game.odds?.overUnder !== undefined)
            ? `<span class="text-slate-500">|</span> <span class="text-slate-300">O/U ${escapeBridgeHtml(String(game.odds.overUnder))}</span>`
            : '';

        return `<div class="inline-flex items-center gap-2 px-6 font-mono text-xs uppercase tracking-widest whitespace-nowrap shrink-0">
                <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/10 text-neon text-[9px] font-black shrink-0">${sportSvg}<span>${escapeBridgeHtml(game.leagueLabel)}</span></span>
                <span class="inline-flex items-center gap-1.5 text-white font-bold">${awayLogo}<span>${awayLabel}</span><span class="text-slate-500 font-normal">@</span>${homeLogo}<span>${homeLabel}</span></span>
                <span class="text-slate-500">|</span>
                ${statusChip}
                ${spreadPart}
                ${totalPart}
            </div>`;
    }

    function updateBridgeBottomTicker() {
        if (typeof window.currentActiveTab !== 'undefined' && window.currentActiveTab && window.currentActiveTab !== 'live-bridge') {
            return;
        }
        const wrapper = document.getElementById('global-ticker-wrapper');
        const container = document.getElementById('ticker-container');
        if (!wrapper || !container || state.games.length === 0) return;

        wrapper.classList.remove('hidden');
        const items = state.games.slice(0, 14).map(buildBridgeTickerItemHtml);
        const rowHtml = items.join(`<span class="text-slate-600 font-bold px-2 shrink-0">•</span>`);
        container.innerHTML = `<div class="flex items-center shrink-0 w-max">${rowHtml}<span class="text-slate-600 font-bold px-8 shrink-0">•</span>${rowHtml}</div>`;
    }

    // =========================================================================
    // 3. CARD RENDERING & TOOLBAR INTERACTIONS
    // =========================================================================

    function renderTeamLogoBadge(teamObj, accentTextClass) {
        const safeAbbr = escapeBridgeHtml((teamObj.abbr || 'TM').substring(0, 3));
        const fallbackSpan = `<span class=\\'font-mono font-black text-[9px] ${accentTextClass}\\'>${safeAbbr}</span>`;
        if (teamObj.logo) {
            return `
                <div class="w-7 h-7 rounded-full bg-white/10 border border-white/15 p-1 flex items-center justify-center shrink-0 overflow-hidden shadow-inner">
                    <img src="${escapeBridgeHtml(teamObj.logo)}" alt="${safeAbbr}" class="w-full h-full object-contain" onerror="this.outerHTML='${fallbackSpan}'">
                </div>
            `;
        }
        return `
            <div class="w-7 h-7 rounded-full bg-white/10 border border-white/15 p-1 flex items-center justify-center shrink-0 overflow-hidden shadow-inner">
                <span class="font-mono font-black text-[9px] ${accentTextClass}">${safeAbbr}</span>
            </div>
        `;
    }

    function buildAskAIPromptForGame(game) {
        const statusDesc = game.isLive
            ? `LIVE (${game.statusShort}), score ${game.away.shortName} ${game.away.score} - ${game.home.shortName} ${game.home.score}`
            : game.state === 'post'
                ? `FINAL (${game.away.shortName} ${game.away.score} - ${game.home.shortName} ${game.home.score})`
                : `UPCOMING (${formatPreGameTime(game.startTimeMs, game.statusShort)})`;
        const spreadTxt = game.odds?.details ? `Spread: ${game.odds.details}` : 'Spread: N/A';
        const totalTxt = game.odds?.overUnder !== null ? `Total: O/U ${game.odds.overUnder}` : 'Total: N/A';
        const mlTxt = `Moneylines: ${game.away.abbr} ${game.odds?.awayML || 'N/A'} / ${game.home.abbr} ${game.odds?.homeML || 'N/A'}`;
        return `Analyze the ${game.leagueLabel} matchup ${game.away.displayName} @ ${game.home.displayName} [${statusDesc}]. Market lines — ${spreadTxt}, ${totalTxt}, ${mlTxt}. Break down implied win probabilities, key pace/matchup edges, and actionable value angles.`;
    }

    function createBridgeMatchupCard(game) {
        const safeId = escapeBridgeHtml(game.id);
        const leagueBadge = (typeof window.getLeagueBadgeHtml === 'function')
            ? window.getLeagueBadgeHtml(game.leagueLabel, game.sportSlug)
            : `<span class="px-2 py-0.5 rounded-lg bg-white/10 border border-white/15 text-white font-mono text-[9px] font-black uppercase tracking-widest">${escapeBridgeHtml(game.leagueLabel)}</span>`;

        let statusBadge = '';
        if (game.isLive) {
            const liveDetail = String(game.statusShort || 'LIVE').replace(/^in progress\s*/i, '').trim();
            statusBadge = `
                <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-redAccent/20 border border-redAccent/50 text-redAccent font-mono text-[9px] font-black uppercase tracking-widest animate-pulse">
                    <span class="w-1.5 h-1.5 rounded-full bg-redAccent"></span>
                    LIVE • ${escapeBridgeHtml(liveDetail)}
                </span>
            `;
        } else if (game.state === 'pre') {
            statusBadge = `
                <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-neon/10 border border-neon/35 text-neon font-mono text-[9px] font-black uppercase tracking-widest">
                    ${escapeBridgeHtml(formatPreGameTime(game.startTimeMs, game.statusShort))}
                </span>
            `;
        } else {
            statusBadge = `
                <span class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-slate-400 font-mono text-[9px] font-bold uppercase tracking-widest shrink-0">
                    ${escapeBridgeHtml(game.statusShort || 'FINAL')}
                </span>
            `;
        }

        const recapCardBtnHtml = canCardLaunch3DRecap(game)
            ? `
                <button
                    type="button"
                    data-card-3d-recap-btn="true"
                    onclick="event.stopPropagation(); launchPostgameRecapFromCard('${safeId}');"
                    class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyanAccent/15 hover:bg-cyanAccent text-cyanAccent hover:text-background border border-cyanAccent/60 font-mono text-[9px] font-black uppercase tracking-wider shadow-[0_0_12px_rgba(6,182,212,0.35)] hover:shadow-[0_0_18px_rgba(6,182,212,0.6)] transition-all cursor-pointer whitespace-nowrap shrink-0"
                    title="Launch 3D Highlight Recap"
                >
                    <span>&#9654; 3D RECAP</span>
                </button>
            `
            : '';

        const awayMLDisplay = formatMoneylineDisplay(game.away.moneyline, state.oddsFormat);
        const homeMLDisplay = formatMoneylineDisplay(game.home.moneyline, state.oddsFormat);

        const awayScoreClass = (game.state === 'post' && game.away.winner) || game.isLive ? 'text-white' : 'text-slate-300';
        const homeScoreClass = (game.state === 'post' && game.home.winner) || game.isLive ? 'text-white' : 'text-slate-300';

        const spreadPill = game.odds?.details
            ? `<span class="px-2 py-1 rounded-lg bg-black/60 border border-white/10 font-mono text-[10px] font-bold text-slate-200 whitespace-nowrap"><span class="text-slate-500 mr-1">SPR</span>${escapeBridgeHtml(game.odds.details)}</span>`
            : `<span class="px-2 py-1 rounded-lg bg-black/40 border border-white/5 font-mono text-[10px] text-slate-500 whitespace-nowrap">SPR —</span>`;

        const totalPill = game.odds?.overUnder !== null && game.odds?.overUnder !== undefined
            ? `<span class="px-2 py-1 rounded-lg bg-black/60 border border-white/10 font-mono text-[10px] font-bold text-slate-200 whitespace-nowrap"><span class="text-slate-500 mr-1">O/U</span>${escapeBridgeHtml(String(game.odds.overUnder))}</span>`
            : `<span class="px-2 py-1 rounded-lg bg-black/40 border border-white/5 font-mono text-[10px] text-slate-500 whitespace-nowrap">O/U —</span>`;
        const livePaceCardPill = renderLivePaceCardPillHtml(game);

        const providerPill = game.odds?.provider
            ? renderOddsProviderLogoPill(game.odds.provider, 'ml-auto')
            : '';

        const mlHeaderLabel = state.oddsFormat === 'implied' ? 'IMP %' : 'ML';
        const matchedAiPick = (typeof window.getTerminalAiPickBySourceId === 'function')
            ? window.getTerminalAiPickBySourceId(game.id)
            : null;
        const aiPickBadgeHtml = matchedAiPick
            ? (typeof window.renderScoreboardAiPickPillHtml === 'function'
                ? window.renderScoreboardAiPickPillHtml(matchedAiPick)
                : `<div data-ai-pick-badge="true" class="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyanAccent/15 border border-cyanAccent/50 text-cyanAccent font-mono text-[10px] font-black uppercase tracking-wider shadow-[0_0_14px_rgba(6,182,212,0.22)] truncate"><span>⚡ AI PICK: ${escapeBridgeHtml(matchedAiPick.pick_side)}${matchedAiPick.entry_odds ? ` (${escapeBridgeHtml(String(matchedAiPick.entry_odds))})` : ''}</span></div>`)
            : '';
        const cardBorderClasses = matchedAiPick
            ? 'border-cyanAccent/55 hover:border-cyanAccent/90 shadow-[0_0_24px_rgba(6,182,212,0.14)]'
            : (game.isLive ? 'border-redAccent/35 hover:border-redAccent/70' : 'border-white/10 hover:border-neon/50');

        const hasFrontOfficeLeague = game.leagueId === 'nba' || game.leagueId === 'nfl' || game.leagueId === 'nhl';
        const foAwayAbbr = hasFrontOfficeLeague ? normalizeSlateTeamAbbr(game.leagueId, game.away.abbr) : '';
        const foHomeAbbr = hasFrontOfficeLeague ? normalizeSlateTeamAbbr(game.leagueId, game.home.abbr) : '';
        const frontOfficeFooterHtml = hasFrontOfficeLeague
            ? `
                    <div class="grid grid-cols-3 gap-1.5 w-full mt-1.5 pt-2 border-t border-white/10" data-fo-crosslink-bar="true">
                        <button
                            type="button"
                            onclick="event.stopPropagation(); if(typeof window.openFrontOfficeCompare === 'function') window.openFrontOfficeCompare('${escapeBridgeHtml(game.leagueId)}', '${escapeBridgeHtml(foAwayAbbr)}', '${escapeBridgeHtml(foHomeAbbr)}');"
                            class="w-full whitespace-nowrap truncate text-center text-[10px] font-mono font-bold uppercase tracking-tight py-1.5 px-1 rounded-lg bg-purpleAccent/15 hover:bg-purpleAccent text-purple-300 hover:text-background border border-purpleAccent/45 transition-all cursor-pointer shadow-[0_0_12px_rgba(168,85,247,0.14)]"
                        >
                            &#9876; COMPARE
                        </button>
                        <button
                            type="button"
                            onclick="event.stopPropagation(); if(typeof window.openFrontOfficeDossier === 'function') window.openFrontOfficeDossier('${escapeBridgeHtml(game.leagueId)}', '${escapeBridgeHtml(foAwayAbbr)}');"
                            class="w-full whitespace-nowrap truncate text-center text-[10px] font-mono font-bold uppercase tracking-tight py-1.5 px-1 rounded-lg bg-white/5 hover:bg-cyanAccent/20 text-slate-300 hover:text-cyanAccent border border-white/15 hover:border-cyanAccent/50 transition-all cursor-pointer"
                        >
                            ${escapeBridgeHtml(foAwayAbbr)} DOSSIER
                        </button>
                        <button
                            type="button"
                            onclick="event.stopPropagation(); if(typeof window.openFrontOfficeDossier === 'function') window.openFrontOfficeDossier('${escapeBridgeHtml(game.leagueId)}', '${escapeBridgeHtml(foHomeAbbr)}');"
                            class="w-full whitespace-nowrap truncate text-center text-[10px] font-mono font-bold uppercase tracking-tight py-1.5 px-1 rounded-lg bg-white/5 hover:bg-cyanAccent/20 text-slate-300 hover:text-cyanAccent border border-white/15 hover:border-cyanAccent/50 transition-all cursor-pointer"
                        >
                            ${escapeBridgeHtml(foHomeAbbr)} DOSSIER
                        </button>
                    </div>
            `
            : '';

        return `
            <article
                data-bridge-game-id="${safeId}"
                onclick="openBridgeGameIntel('${safeId}')"
                class="group bg-white/5 hover:bg-white/[0.08] backdrop-blur-md border ${cardBorderClasses} rounded-2xl p-4 transition-all duration-200 shadow-xl hover:shadow-[0_0_25px_rgba(57,255,20,0.08)] cursor-pointer flex flex-col justify-between gap-3.5 relative overflow-hidden"
            >
                <!-- Header: League Badge + Status Badge & 3D Recap CTA -->
                <div class="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                    <div class="flex items-center gap-2 min-w-0">
                        ${leagueBadge}
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0">
                        ${statusBadge}
                        ${recapCardBtnHtml}
                    </div>
                </div>
                ${aiPickBadgeHtml}

                <!-- Column Micro-Header -->
                <div class="flex items-center justify-between text-[8px] font-mono uppercase tracking-widest text-slate-500 -mb-2 px-0.5">
                    <span>MATCHUP</span>
                    <div class="flex items-center gap-5">
                        <span class="w-12 text-right">${mlHeaderLabel}</span>
                        <span class="w-8 text-right">PTS</span>
                    </div>
                </div>

                <!-- Away & Home Team Rows -->
                <div class="space-y-2.5">
                    <!-- Away Team -->
                    <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-2.5 min-w-0 flex-1">
                            ${renderTeamLogoBadge(game.away, 'text-cyanAccent')}
                            <div class="min-w-0">
                                <div class="font-heading font-black text-xs sm:text-sm text-white uppercase tracking-wide truncate leading-tight">
                                    ${escapeBridgeHtml(game.away.shortName)}
                                </div>
                                <div class="font-mono text-[9px] text-slate-400 uppercase tracking-wider leading-tight">
                                    ${escapeBridgeHtml(game.away.abbr)}${game.away.record ? ` • ${escapeBridgeHtml(game.away.record)}` : ''}
                                </div>
                            </div>
                        </div>
                        <div class="flex items-center gap-5 shrink-0">
                            <span class="w-12 text-right font-mono text-[11px] font-bold ${awayMLDisplay !== '—' ? 'text-cyanAccent' : 'text-slate-600'} tabular-nums">
                                ${escapeBridgeHtml(awayMLDisplay)}
                            </span>
                            <span class="w-8 text-right font-mono text-base font-black ${awayScoreClass} tabular-nums">
                                ${escapeBridgeHtml(game.away.score)}
                            </span>
                        </div>
                    </div>

                    <!-- Home Team -->
                    <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-2.5 min-w-0 flex-1">
                            ${renderTeamLogoBadge(game.home, 'text-neon')}
                            <div class="min-w-0">
                                <div class="font-heading font-black text-xs sm:text-sm text-white uppercase tracking-wide truncate leading-tight">
                                    ${escapeBridgeHtml(game.home.shortName)}
                                </div>
                                <div class="font-mono text-[9px] text-slate-400 uppercase tracking-wider leading-tight">
                                    ${escapeBridgeHtml(game.home.abbr)}${game.home.record ? ` • ${escapeBridgeHtml(game.home.record)}` : ''}
                                </div>
                            </div>
                        </div>
                        <div class="flex items-center gap-5 shrink-0">
                            <span class="w-12 text-right font-mono text-[11px] font-bold ${homeMLDisplay !== '—' ? 'text-cyanAccent' : 'text-slate-600'} tabular-nums">
                                ${escapeBridgeHtml(homeMLDisplay)}
                            </span>
                            <span class="w-8 text-right font-mono text-base font-black ${homeScoreClass} tabular-nums">
                                ${escapeBridgeHtml(game.home.score)}
                            </span>
                        </div>
                    </div>
                </div>

                <!-- Footer: Odds Strip + Action Buttons -->
                <div class="pt-3 border-t border-white/10">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        ${spreadPill}
                        ${totalPill}
                        ${livePaceCardPill}
                        ${providerPill}
                    </div>

                    <div class="grid grid-cols-3 gap-1.5 w-full mt-3">
                        <button
                            type="button"
                            onclick="event.stopPropagation(); openBridgeLogPlayModal('${safeId}');"
                            class="w-full px-1 py-2 text-[9px] 2xl:text-[10px] font-black uppercase tracking-tight text-center whitespace-nowrap truncate rounded-lg bg-neon/10 hover:bg-neon text-neon hover:text-background border border-neon/40 transition-all cursor-pointer shadow-[0_0_12px_rgba(57,255,20,0.08)]"
                        >
                            [ + LOG ]
                        </button>
                        <button
                            type="button"
                            onclick="event.stopPropagation(); triggerBridgeStudio('${safeId}');"
                            class="w-full px-1 py-2 text-[9px] 2xl:text-[10px] font-black uppercase tracking-tight text-center whitespace-nowrap truncate rounded-lg bg-cyanAccent/15 hover:bg-cyanAccent text-cyanAccent hover:text-background border border-cyanAccent/45 transition-all cursor-pointer shadow-[0_0_12px_rgba(6,182,212,0.12)]"
                        >
                            [ &#127897;&#65039; STUDIO ]
                        </button>
                        <button
                            type="button"
                            onclick="event.stopPropagation(); triggerBridgeAskAI('${safeId}');"
                            class="w-full px-1 py-2 text-[9px] 2xl:text-[10px] font-black uppercase tracking-tight text-center whitespace-nowrap truncate rounded-lg bg-sky-500/15 hover:bg-sky-400 text-sky-300 hover:text-background border border-sky-400/45 transition-all cursor-pointer shadow-[0_0_12px_rgba(56,189,248,0.12)]"
                        >
                            [ ASK AI ]
                        </button>
                    </div>
                    ${frontOfficeFooterHtml}
                </div>
            </article>
        `;
    }

    function renderBridgeBoard() {
        const gridEl = document.getElementById('live-bridge-grid');
        if (!gridEl) return;

        if (state.isLoading && state.games.length === 0) {
            const loadingText = state.dateMode === 'yesterday'
                ? "Synchronizing Yesterday's Finals..."
                : 'Synchronizing Multi-League Live Scoreboard...';
            gridEl.innerHTML = `
                <div class="col-span-full text-center py-20 bg-white/5 border border-white/10 rounded-2xl">
                    <div class="inline-block w-10 h-10 border-4 border-white/10 border-t-neon rounded-full animate-spin mb-5"></div>
                    <p class="font-mono font-bold text-neon text-xs uppercase tracking-widest animate-pulse">${loadingText}</p>
                </div>
            `;
            return;
        }

        const filtered = filterBridgeGames(state.games, {
            league: state.selectedLeague,
            liveOnly: state.liveOnly,
            search: state.searchQuery
        });

        if (filtered.length === 0) {
            const hasActiveFilter = state.liveOnly || Boolean(state.searchQuery.trim()) || state.selectedLeague !== 'all';
            const reason = state.liveOnly
                ? 'NO GAMES ARE CURRENTLY IN PROGRESS FOR THIS FILTER.'
                : state.searchQuery
                    ? `NO MATCHUPS MATCHED "${escapeBridgeHtml(state.searchQuery.toUpperCase())}".`
                    : (state.dateMode === 'yesterday'
                        ? "NO COMPLETED GAMES FOUND FOR YESTERDAY'S SLATE."
                        : 'NO ACTIVE GAMES IN CURRENT SLATE WINDOW.');

            gridEl.innerHTML = `
                <div class="col-span-full border border-dashed border-white/20 bg-white/5 backdrop-blur-md rounded-2xl p-12 text-center shadow-lg">
                    <p class="text-slate-300 font-mono font-bold text-xs tracking-widest uppercase mb-4">${reason}</p>
                    <button
                        type="button"
                        onclick="${hasActiveFilter ? 'resetBridgeFilters()' : 'refreshLiveBridge()'}"
                        class="px-5 py-2.5 rounded-xl bg-neon/15 hover:bg-neon text-neon hover:text-background border border-neon/40 font-mono text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer"
                    >
                        ${hasActiveFilter ? 'Reset Board Filters' : 'Refresh Live Feed'}
                    </button>
                </div>
            `;
            return;
        }

        gridEl.innerHTML = filtered.map(createBridgeMatchupCard).join('');
    }

    // Toolbar Event Handlers
    window.setBridgeLeagueFilter = function (leagueId) {
        const normalized = normalizeDeepLinkLeague(leagueId);
        state.selectedLeague = normalized || 'all';
        const selectEl = document.getElementById('bridge-league-filter');
        if (selectEl && selectEl.value !== state.selectedLeague) {
            selectEl.value = state.selectedLeague;
        }
        renderBridgeBoard();
        syncBridgeUrlState();
    };

    window.setBridgeDateMode = async function (mode) {
        const nextMode = String(mode || '').trim().toLowerCase() === 'yesterday' ? 'yesterday' : 'today';
        if (state.dateMode === nextMode) return;
        state.dateMode = nextMode;
        if (nextMode === 'yesterday' && state.liveOnly) {
            state.liveOnly = false;
            syncLiveOnlyButtonUi();
        }
        syncDateModeButtonUi();
        if (nextMode === 'yesterday') {
            stopBridgePolling();
        } else {
            startBridgePolling();
        }
        state.games = [];
        syncBridgeUrlState();
        await fetchBridgeScoreboards(false);
    };

    window.launchPostgameRecapFromCard = async function (gameId) {
        if (typeof window.openBridgeGameIntel !== 'function') return;
        await window.openBridgeGameIntel(String(gameId), {
            tab: 'play-by-play',
            view: '3d',
            autoplayRecap: true
        });
    };

    async function fetchAndRenderGameOfTheDay() {
        const btn = document.getElementById('bridge-gotd-btn');
        const labelEl = document.getElementById('bridge-gotd-label');
        try {
            if (!window.db || typeof window.db.from !== 'function') {
                if (btn) btn.classList.add('hidden');
                return null;
            }
            const { data: row, error } = await window.db
                .from('studio_briefings')
                .select('*')
                .eq('vertical', 'game_of_the_day')
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle();

            if (error || !row) {
                state.gameOfTheDay = null;
                if (btn) {
                    btn.classList.add('hidden');
                    btn.classList.remove('inline-flex');
                }
                return null;
            }

            const gotd = normalizeGameOfTheDayRow(row);
            if (!gotd) {
                state.gameOfTheDay = null;
                if (btn) {
                    btn.classList.add('hidden');
                    btn.classList.remove('inline-flex');
                }
                return null;
            }

            state.gameOfTheDay = gotd;
            if (labelEl) {
                labelEl.textContent = gotd.compactLabel
                    ? `GAME OF THE DAY • ${gotd.compactLabel}`
                    : 'GAME OF THE DAY';
            }
            if (btn) {
                btn.title = gotd.title || 'Open Game of the Day 3D Recap';
                btn.classList.remove('hidden');
                btn.classList.add('inline-flex');
            }
            return gotd;
        } catch (_err) {
            if (btn) {
                btn.classList.add('hidden');
                btn.classList.remove('inline-flex');
            }
            return null;
        }
    }

    window.openGameOfTheDayRecap = async function () {
        const gotd = state.gameOfTheDay;
        if (!gotd || !gotd.gameId) return;
        await openBridgeGameFromDeepLink({
            league: gotd.league || null,
            gameId: gotd.gameId,
            tab: 'play-by-play',
            view: '3d',
            autoplay: 'recap'
        });
    };

    window.toggleBridgeLiveOnly = function () {
        state.liveOnly = !state.liveOnly;
        syncLiveOnlyButtonUi();
        renderBridgeBoard();
        syncBridgeUrlState();
    };

    window.setBridgeOddsFormat = function (formatMode) {
        state.oddsFormat = formatMode === 'implied' ? 'implied' : 'american';
        const btnAm = document.getElementById('bridge-odds-american');
        const btnImp = document.getElementById('bridge-odds-implied');
        const activeCls = 'px-3 py-1.5 rounded-full font-mono text-[10px] font-black uppercase tracking-widest bg-neon text-background shadow-[0_0_12px_rgba(57,255,20,0.3)] transition-all cursor-pointer';
        const inactiveCls = 'px-3 py-1.5 rounded-full font-mono text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-white transition-all cursor-pointer';
        if (btnAm && btnImp) {
            btnAm.className = state.oddsFormat === 'american' ? activeCls : inactiveCls;
            btnImp.className = state.oddsFormat === 'implied' ? activeCls : inactiveCls;
        }
        renderBridgeBoard();
    };

    window.setBridgeSearchQuery = function (val) {
        state.searchQuery = String(val || '');
        renderBridgeBoard();
    };

    window.resetBridgeFilters = function () {
        state.selectedLeague = 'all';
        state.liveOnly = false;
        state.searchQuery = '';
        const selectEl = document.getElementById('bridge-league-filter');
        if (selectEl) selectEl.value = 'all';
        const searchEl = document.getElementById('bridge-search-input');
        if (searchEl) searchEl.value = '';
        syncLiveOnlyButtonUi();
        renderBridgeBoard();
        syncBridgeUrlState();
    };

    window.triggerBridgeAskAI = function (gameId) {
        const game = state.gamesById.get(String(gameId));
        if (!game) return;
        const prompt = buildAskAIPromptForGame(game);
        if (typeof window.openTerminalAIWithPrompt === 'function') {
            window.openTerminalAIWithPrompt(prompt);
        } else {
            window.location.href = `terminal-ai.html?q=${encodeURIComponent(prompt)}`;
        }
    };

    function buildBroadcastStudioPayloadForGame(game) {
        if (!game) return null;
        const snap = game._latestIntelSnapshot || null;
        const stateVal = snap?.statusState || game.state || (game.isLive ? 'in' : 'pre');
        const awayScore = snap?.awayScore !== undefined ? snap.awayScore : game.away.score;
        const homeScore = snap?.homeScore !== undefined ? snap.homeScore : game.home.score;
        return {
            event_id: String(game.id),
            id: String(game.id),
            category: 'sports',
            league: game.leagueId,
            leagueId: game.leagueId,
            leagueLabel: game.leagueLabel,
            home_team: game.home.displayName || game.home.shortName || game.home.abbr,
            away_team: game.away.displayName || game.away.shortName || game.away.abbr,
            spread: game.odds?.details || '',
            total: game.odds?.overUnder !== undefined && game.odds?.overUnder !== null ? String(game.odds.overUnder) : '',
            matchName: `${game.away.displayName || game.away.shortName} @ ${game.home.displayName || game.home.shortName}`,
            title: `${game.away.displayName || game.away.shortName} @ ${game.home.displayName || game.home.shortName}`,
            state: stateVal,
            isLive: stateVal === 'in',
            statusShort: game.statusShort,
            statusDetail: snap?.statusDetail || game.statusDetail || game.statusShort,
            venue: snap?.venueName || game.venue || '',
            broadcast: snap?.broadcast || game.broadcast || '',
            away: {
                abbr: game.away.abbr,
                shortName: game.away.shortName,
                displayName: game.away.displayName,
                logo: game.away.logo,
                record: game.away.record,
                score: awayScore,
                moneyline: game.away.moneyline
            },
            home: {
                abbr: game.home.abbr,
                shortName: game.home.shortName,
                displayName: game.home.displayName,
                logo: game.home.logo,
                record: game.home.record,
                score: homeScore,
                moneyline: game.home.moneyline
            },
            odds: game.odds ? { ...game.odds } : {},
            aiPrompt: buildAskAIPromptForGame(game)
        };
    }

    window.triggerBridgeStudio = function (gameId) {
        const game = state.gamesById.get(String(gameId));
        if (!game) return;
        const payload = buildBroadcastStudioPayloadForGame(game);
        if (typeof window.openBroadcastStudio === 'function') {
            window.openBroadcastStudio(payload);
        }
    };

    // =========================================================================
    // 4. WHITE-LABELED GAME INTEL MODAL (WITH [ + LOG PLAY ] & [ ASK AI ])
    // =========================================================================

    const RECAP_STUDIO_API_ENDPOINT = 'https://api.terminalsoftware.online/studio-briefing';

    function formatRecapDurationClock(secInput) {
        const totalSec = Math.max(0, Math.floor(Number(secInput) || 0));
        const mins = Math.floor(totalSec / 60);
        const secs = totalSec % 60;
        return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
    }

    function initPostgameRecapSessionState(game, summaryData, initial) {
        cleanupPostgameRecap();
        if (!initial || !initial.isPostgameRecap || !Array.isArray(initial.postgameHighlights) || !initial.postgameHighlights.length) {
            state.postgameRecap = null;
            return;
        }
        const leagueLower = String(game?.leagueId || '').toLowerCase();
        const recapEventId = `recap_${leagueLower}_${String(game?.id || '')}`;
        state.postgameRecap = {
            game,
            summaryData,
            highlights: initial.postgameHighlights,
            performers: Array.isArray(initial.performerCards) ? initial.performerCards : [],
            awayScore: initial.awayScore,
            homeScore: initial.homeScore,
            activeIdx: 0,
            eventId: recapEventId,
            audioUrl: '',
            dialogue: [],
            cues: [],
            durationSec: 0,
            currentTimeSec: 0,
            activeSpeaker: '',
            isFetching: false,
            isPlaying: false,
            isExporting: false,
            lastSyncedCueIdx: -1,
            syncTimer: null
        };
    }

    function syncPostgamePlaylistAndChyronUi() {
        const recap = state.postgameRecap;
        if (!recap || !Array.isArray(recap.highlights) || !recap.highlights.length) return;
        const activeHl = recap.highlights[recap.activeIdx] || recap.highlights[0];

        document.querySelectorAll('[data-recap-highlight-idx]').forEach((btn) => {
            const idx = Number(btn.getAttribute('data-recap-highlight-idx'));
            const isActive = idx === recap.activeIdx;
            btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            btn.className = isActive
                ? 'shrink-0 px-2.5 py-1.5 rounded-lg bg-cyanAccent/20 border border-cyanAccent text-white font-mono text-[10px] font-black uppercase tracking-wider shadow-[0_0_12px_rgba(6,182,212,0.35)] transition-all cursor-pointer whitespace-nowrap'
                : 'shrink-0 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-slate-300 hover:text-white font-mono text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap';
        });
    }

    function syncPostgameHostPills(speakerInput, captionText) {
        const speaker = String(speakerInput || '').trim().toUpperCase();
        if (state.postgameRecap) {
            state.postgameRecap.activeSpeaker = speaker;
        }
        const tonyEl = document.getElementById('recap-host-tony');
        const marcusEl = document.getElementById('recap-host-marcus');
        const captionEl = document.getElementById('postgame-recap-caption');

        if (tonyEl) {
            const isTony = speaker === 'TONY';
            tonyEl.className = isTony
                ? 'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-cyanAccent/20 border border-cyanAccent text-cyanAccent font-mono text-[9px] font-black uppercase tracking-wider shadow-[0_0_12px_rgba(6,182,212,0.45)] transition-all'
                : 'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-slate-500 font-mono text-[9px] font-bold uppercase tracking-wider transition-all';
        }
        if (marcusEl) {
            const isMarcus = speaker === 'MARCUS';
            marcusEl.className = isMarcus
                ? 'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-neon/20 border border-neon text-neon font-mono text-[9px] font-black uppercase tracking-wider shadow-[0_0_12px_rgba(57,255,20,0.4)] transition-all'
                : 'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-slate-500 font-mono text-[9px] font-bold uppercase tracking-wider transition-all';
        }
        if (captionEl && typeof captionText === 'string') {
            captionEl.textContent = captionText;
        }
    }

    function syncPostgameExportButtonVisibility() {
        const btn = document.getElementById('postgame-export-clip-btn');
        if (!btn) return;
        const supported = (
            window.TerminalGamecast3D && typeof window.TerminalGamecast3D.isVideoExportSupported === 'function'
                ? window.TerminalGamecast3D.isVideoExportSupported()
                : (typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' && typeof HTMLCanvasElement.prototype.captureStream === 'function')
        );
        if (supported) {
            btn.classList.remove('hidden');
            btn.classList.add('inline-flex');
        } else {
            btn.classList.add('hidden');
            btn.classList.remove('inline-flex');
        }
    }

    function syncPostgameRecapUiAfterMount() {
        syncPostgamePlaylistAndChyronUi();
        syncPostgameExportButtonVisibility();
    }

    function applyPostgameRecapTimeSync(elapsedSec) {
        const recap = state.postgameRecap;
        if (!recap) return;
        recap.currentTimeSec = Number(elapsedSec) || 0;
        const total = recap.durationSec || (recap.cues.length ? recap.cues[recap.cues.length - 1].endSec : 0);

        const timerEl = document.getElementById('postgame-recap-timer');
        if (timerEl) {
            timerEl.textContent = `${formatRecapDurationClock(recap.currentTimeSec)} / ${formatRecapDurationClock(total)}`;
        }
        const scrubberEl = document.getElementById('postgame-recap-scrubber');
        if (scrubberEl && total > 0) {
            scrubberEl.value = String(Math.min(100, Math.max(0, (recap.currentTimeSec / total) * 100)));
        }

        if (!Array.isArray(recap.cues) || recap.cues.length === 0) return;

        let activeCueIdx = -1;
        for (let i = 0; i < recap.cues.length; i++) {
            const c = recap.cues[i];
            if (recap.currentTimeSec >= c.startSec && (recap.currentTimeSec < c.endSec || i === recap.cues.length - 1)) {
                activeCueIdx = i;
                break;
            }
        }
        if (activeCueIdx === -1) return;

        const cue = recap.cues[activeCueIdx];
        if (activeCueIdx !== recap.lastSyncedCueIdx) {
            recap.lastSyncedCueIdx = activeCueIdx;
            const hostPrefix = cue.speaker ? `${cue.speaker}: ` : '';
            syncPostgameHostPills(cue.speaker, `${hostPrefix}${cue.text}`);
            if (
                Number.isInteger(cue.play_index) &&
                cue.play_index >= 0 &&
                cue.play_index < recap.highlights.length &&
                cue.play_index !== recap.activeIdx
            ) {
                window.selectPostgameHighlight(cue.play_index, { fromRecapSync: true });
            }
        }
    }

    function showPostgameAutoplayOverlay() {
        const overlay = document.getElementById('postgame-autoplay-overlay');
        if (overlay) {
            overlay.classList.remove('hidden');
            overlay.classList.add('flex');
        }
    }

    function hidePostgameAutoplayOverlay() {
        const overlay = document.getElementById('postgame-autoplay-overlay');
        if (overlay) {
            overlay.classList.add('hidden');
            overlay.classList.remove('flex');
        }
    }

    function cleanupPostgameRecap() {
        hidePostgameAutoplayOverlay();
        if (window.TerminalGamecast3D && typeof window.TerminalGamecast3D.cancelRecapExport === 'function') {
            window.TerminalGamecast3D.cancelRecapExport();
        }
        const recap = state.postgameRecap;
        if (recap && recap.syncTimer) {
            clearInterval(recap.syncTimer);
            recap.syncTimer = null;
        }
        const audioEl = document.getElementById('postgame-recap-audio');
        if (audioEl) {
            try { audioEl.pause(); } catch (_e) {}
            try { audioEl.currentTime = 0; } catch (_e) {}
        }
        if (recap) {
            recap.isPlaying = false;
            recap.isExporting = false;
            recap.lastSyncedCueIdx = -1;
        }
        syncPostgameHostPills('', null);
        const playBtn = document.getElementById('postgame-recap-play-btn');
        if (playBtn) {
            playBtn.disabled = false;
            playBtn.innerHTML = '<span>&#9654; PLAY TONY &amp; MARCUS 3D RECAP</span>';
        }
        const expStatus = document.getElementById('postgame-export-status');
        if (expStatus) {
            expStatus.classList.add('hidden');
            expStatus.textContent = '';
        }
        const expBtn = document.getElementById('postgame-export-clip-btn');
        if (expBtn) {
            expBtn.disabled = false;
        }
    }

    async function ensurePostgameBriefingLoaded() {
        const recap = state.postgameRecap;
        if (!recap) return null;
        if (recap.audioUrl) return recap;
        if (recap.isFetching) return null;

        recap.isFetching = true;
        const playBtn = document.getElementById('postgame-recap-play-btn');
        const captionEl = document.getElementById('postgame-recap-caption');
        if (playBtn) {
            playBtn.disabled = true;
            playBtn.innerHTML = '<span class="animate-pulse">LOADING TONY &amp; MARCUS RECAP...</span>';
        }
        if (captionEl) {
            captionEl.textContent = 'Checking cached studio commentary & synthesizing highlights...';
        }

        try {
            let briefingData = null;
            if (typeof window !== 'undefined' && window.db && typeof window.db.from === 'function') {
                const { data: sbRow, error: sbErr } = await window.db
                    .from('studio_briefings')
                    .select('*')
                    .eq('event_id', recap.eventId)
                    .maybeSingle();
                if (!sbErr && sbRow && String(sbRow.audio_url || '').trim()) {
                    briefingData = sbRow;
                }
            }

            if (state.postgameRecap !== recap) return null;

            if (!briefingData && state.gameOfTheDay && String(state.gameOfTheDay.gameId) === String(recap.game?.id) && state.gameOfTheDay.audioUrl) {
                briefingData = {
                    audio_url: state.gameOfTheDay.audioUrl,
                    dialogue_json: state.gameOfTheDay.dialogue,
                    duration_sec: state.gameOfTheDay.durationSec
                };
            }

            if (!briefingData) {
                const g = recap.game;
                const serializedHighlights = recap.highlights.map((h, i) => ({
                    play_index: i,
                    period: h.periodLabel,
                    tag: h.tag,
                    team: h.teamAbbr,
                    text: h.text
                }));
                const leadersPayload = (recap.performers || []).slice(0, 6).map((p) => ({
                    name: p.name,
                    team: p.teamAbbr,
                    stat: p.statDisplay
                }));
                const reqBody = {
                    event_id: recap.eventId,
                    vertical: 'postgame_recap',
                    league: g.leagueId,
                    home_team: g.home.displayName || g.home.shortName || g.home.abbr,
                    away_team: g.away.displayName || g.away.shortName || g.away.abbr,
                    title: `${g.away.abbr} ${recap.awayScore} @ ${g.home.abbr} ${recap.homeScore} — Final Recap`,
                    highlights: serializedHighlights,
                    context: {
                        final_score: `${g.away.abbr} ${recap.awayScore} - ${g.home.abbr} ${recap.homeScore}`,
                        away_score: recap.awayScore,
                        home_score: recap.homeScore,
                        leaders: leadersPayload,
                        highlights: serializedHighlights
                    }
                };
                const res = await fetch(RECAP_STUDIO_API_ENDPOINT, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(reqBody)
                });
                if (!res.ok) {
                    throw new Error(`HTTP ${res.status}`);
                }
                briefingData = await res.json();
            }

            if (state.postgameRecap !== recap) return null;

            const audioUrl = String(briefingData?.audio_url || briefingData?.audioUrl || '').trim();
            if (!audioUrl) {
                throw new Error('No audio_url returned for postgame recap');
            }

            const rawDialogue = briefingData?.dialogue_json || briefingData?.dialogue || [];
            const rawDuration = Number(briefingData?.duration_sec || briefingData?.duration || 0) || 0;
            recap.audioUrl = audioUrl;
            recap.dialogue = rawDialogue;
            recap.durationSec = rawDuration > 0 ? rawDuration : Math.max(20, recap.highlights.length * 10);
            recap.cues = buildRecapCueTimeline(rawDialogue, recap.durationSec, recap.highlights.length);

            const audioEl = document.getElementById('postgame-recap-audio');
            if (audioEl) {
                audioEl.removeAttribute('crossorigin');
                audioEl.muted = false;
                audioEl.volume = 1.0;
                audioEl.src = audioUrl;
                audioEl.onloadedmetadata = () => {
                    if (state.postgameRecap !== recap) return;
                    if (Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
                        recap.durationSec = audioEl.duration;
                        recap.cues = buildRecapCueTimeline(recap.dialogue, recap.durationSec, recap.highlights.length);
                        applyPostgameRecapTimeSync(audioEl.currentTime || 0);
                    }
                };
                audioEl.ontimeupdate = () => {
                    if (state.postgameRecap !== recap || recap.isExporting) return;
                    applyPostgameRecapTimeSync(audioEl.currentTime || 0);
                };
                audioEl.onplay = () => {
                    if (state.postgameRecap !== recap) return;
                    hidePostgameAutoplayOverlay();
                    recap.isPlaying = true;
                    const btn = document.getElementById('postgame-recap-play-btn');
                    if (btn) btn.innerHTML = '<span>&#9208; PAUSE RECAP</span>';
                    if (recap.syncTimer) clearInterval(recap.syncTimer);
                    recap.syncTimer = setInterval(() => {
                        if (state.postgameRecap !== recap || audioEl.paused || recap.isExporting) return;
                        applyPostgameRecapTimeSync(audioEl.currentTime || 0);
                    }, 120);
                };
                audioEl.onpause = () => {
                    if (state.postgameRecap !== recap) return;
                    recap.isPlaying = false;
                    if (recap.syncTimer) {
                        clearInterval(recap.syncTimer);
                        recap.syncTimer = null;
                    }
                    const btn = document.getElementById('postgame-recap-play-btn');
                    if (btn && !recap.isExporting) btn.innerHTML = '<span>&#9654; RESUME RECAP</span>';
                };
                audioEl.onended = () => {
                    if (state.postgameRecap !== recap) return;
                    recap.isPlaying = false;
                    if (recap.syncTimer) {
                        clearInterval(recap.syncTimer);
                        recap.syncTimer = null;
                    }
                    syncPostgameHostPills('', 'Recap complete — click Play to replay or Export Clip.');
                    const btn = document.getElementById('postgame-recap-play-btn');
                    if (btn) btn.innerHTML = '<span>&#8635; REPLAY RECAP</span>';
                };
            }

            applyPostgameRecapTimeSync(0);
            return recap;
        } catch (err) {
            if (captionEl) {
                captionEl.textContent = `Recap commentary unavailable (${err?.message || 'Error'})`;
            }
            if (playBtn) {
                playBtn.innerHTML = '<span>&#9654; PLAY TONY &amp; MARCUS 3D RECAP</span>';
            }
            return null;
        } finally {
            recap.isFetching = false;
            if (playBtn) playBtn.disabled = false;
        }
    }

    window.selectPostgameHighlight = function (idx, _opts = {}) {
        const recap = state.postgameRecap;
        if (!recap || !Array.isArray(recap.highlights) || recap.highlights.length === 0) return;
        const clamped = Math.max(0, Math.min(recap.highlights.length - 1, Number(idx) || 0));
        recap.activeIdx = clamped;
        const hl = recap.highlights[clamped];
        if (!hl) return;

        window._latestFootballGamecast3DState = hl.gameState;
        syncPostgamePlaylistAndChyronUi();

        if (window._footballGamecastMode === '3d' && window.TerminalGamecast3D && typeof window.TerminalGamecast3D.update === 'function') {
            window.TerminalGamecast3D.update(hl.gameState);
        }
    };

    window.openPostgameHighlightIn3D = async function (idx) {
        const recap = state.postgameRecap;
        if (!recap || !Array.isArray(recap.highlights) || recap.highlights.length === 0) return;
        const clamped = Math.max(0, Math.min(recap.highlights.length - 1, Number(idx) || 0));
        recap.activeIdx = clamped;
        window._latestFootballGamecast3DState = recap.highlights[clamped].gameState;
        await window.setFootballGamecastMode('3d');
        window.selectPostgameHighlight(clamped);
    };

    window.resumeBlockedPostgameRecap = async function () {
        hidePostgameAutoplayOverlay();
        await window.togglePostgameRecapPlayback({ fromOverlay: true });
    };

    window.togglePostgameRecapPlayback = async function (opts = {}) {
        const recap = state.postgameRecap;
        if (!recap || recap.isExporting) return;

        if (!recap.audioUrl) {
            const loaded = await ensurePostgameBriefingLoaded();
            if (!loaded) return;
        }

        if (state.postgameRecap !== recap) return;

        const audioEl = document.getElementById('postgame-recap-audio');
        if (!audioEl) return;
        if (audioEl.paused) {
            if (audioEl.ended || audioEl.currentTime >= (audioEl.duration || recap.durationSec || 0) - 0.15) {
                audioEl.currentTime = 0;
                recap.lastSyncedCueIdx = -1;
            }
            audioEl.muted = false;
            audioEl.volume = 1.0;
            try {
                await audioEl.play();
                hidePostgameAutoplayOverlay();
            } catch (playErr) {
                showPostgameAutoplayOverlay();
                const captionEl = document.getElementById('postgame-recap-caption');
                if (captionEl) {
                    captionEl.textContent = opts?.fromAutoplay
                        ? 'Tap ▶ PLAY above to start Tony & Marcus 3D Recap audio.'
                        : `Playback blocked: ${playErr?.message || 'click Play again'}`;
                }
            }
        } else {
            audioEl.pause();
        }
    };

    window.seekPostgameRecapAudio = function (pctValue) {
        const recap = state.postgameRecap;
        const audioEl = document.getElementById('postgame-recap-audio');
        if (!recap || !audioEl) return;
        const total = Number.isFinite(audioEl.duration) && audioEl.duration > 0 ? audioEl.duration : recap.durationSec;
        if (!total) return;
        const nextSec = Math.max(0, Math.min(total, (Number(pctValue) / 100) * total));
        audioEl.currentTime = nextSec;
        recap.lastSyncedCueIdx = -1;
        applyPostgameRecapTimeSync(nextSec);
    };

    window.triggerPostgameClipExport = async function () {
        const recap = state.postgameRecap;
        if (!recap || recap.isExporting) return;
        if (window._footballGamecastMode !== '3d') {
            await window.setFootballGamecastMode('3d');
        }
        if (!recap.audioUrl) {
            const loaded = await ensurePostgameBriefingLoaded();
            if (!loaded) return;
        }
        if (!window.TerminalGamecast3D || typeof window.TerminalGamecast3D.startRecapExport !== 'function') return;

        const audioEl = document.getElementById('postgame-recap-audio');
        if (audioEl) {
            try { audioEl.pause(); } catch (_e) {}
            try { audioEl.currentTime = 0; } catch (_e) {}
        }

        recap.isExporting = true;
        recap.lastSyncedCueIdx = -1;
        const expBtn = document.getElementById('postgame-export-clip-btn');
        const playBtn = document.getElementById('postgame-recap-play-btn');
        const expStatus = document.getElementById('postgame-export-status');
        if (expBtn) expBtn.disabled = true;
        if (playBtn) playBtn.disabled = true;
        if (expStatus) {
            expStatus.classList.remove('hidden');
            expStatus.textContent = '● PREPARING CLIP...';
        }

        try {
            window.selectPostgameHighlight(0, { fromRecapSync: true });
            const res = await window.TerminalGamecast3D.startRecapExport({
                audioUrl: recap.audioUrl,
                getOverlayState: () => {
                    const hl = recap.highlights[recap.activeIdx] || recap.highlights[0] || {};
                    return {
                        speaker: recap.activeSpeaker || '',
                        playBadge: hl.tag || 'HIGHLIGHT',
                        chyronText: hl.chyronText || hl.text || ''
                    };
                },
                onProgress: (elapsed, duration) => {
                    if (expStatus) {
                        expStatus.textContent = `● RECORDING ${formatRecapDurationClock(elapsed)} / ${formatRecapDurationClock(duration)}`;
                    }
                    applyPostgameRecapTimeSync(elapsed);
                },
                onComplete: (result) => {
                    recap.isExporting = false;
                    if (expBtn) expBtn.disabled = false;
                    if (playBtn) playBtn.disabled = false;
                    if (expStatus) {
                        expStatus.textContent = `✓ SAVED ${result?.filename || 'CLIP'}`;
                        setTimeout(() => {
                            if (state.postgameRecap === recap && !recap.isExporting) {
                                expStatus.classList.add('hidden');
                            }
                        }, 3500);
                    }
                },
                onError: (err) => {
                    recap.isExporting = false;
                    if (expBtn) expBtn.disabled = false;
                    if (playBtn) playBtn.disabled = false;
                    if (expStatus) {
                        expStatus.textContent = `EXPORT FAILED: ${err?.message || 'Error'}`;
                    }
                }
            });
            return res;
        } catch (_e) {
            recap.isExporting = false;
            if (expBtn) expBtn.disabled = false;
            if (playBtn) playBtn.disabled = false;
        }
    };

    let gamecast3DScriptPromise = null;
    function loadGamecast3DScript() {
        if (window.TerminalGamecast3D && typeof window.TerminalGamecast3D.mount === 'function') {
            return Promise.resolve(window.TerminalGamecast3D);
        }
        if (gamecast3DScriptPromise) return gamecast3DScriptPromise;
        gamecast3DScriptPromise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = './assets/js/gamecast-3d.js?v=9';
            script.async = true;
            script.onload = () => {
                if (window.TerminalGamecast3D && typeof window.TerminalGamecast3D.mount === 'function') {
                    resolve(window.TerminalGamecast3D);
                } else {
                    gamecast3DScriptPromise = null;
                    reject(new Error('TerminalGamecast3D did not initialize.'));
                }
            };
            script.onerror = () => {
                gamecast3DScriptPromise = null;
                reject(new Error('Failed to load 3D gamecast engine.'));
            };
            document.head.appendChild(script);
        });
        return gamecast3DScriptPromise;
    }

    function syncFootballGamecastToggleButtons(mode) {
        const is3D = mode === '3d';
        const btn2d = document.querySelector('[data-gamecast-mode-btn="2d"]');
        const btn3d = document.querySelector('[data-gamecast-mode-btn="3d"]');
        if (btn2d) {
            btn2d.setAttribute('aria-pressed', is3D ? 'false' : 'true');
            btn2d.className = is3D
                ? 'px-2 py-0.5 rounded-md font-mono text-[9px] font-black uppercase tracking-wider text-slate-400 hover:text-white transition-all cursor-pointer'
                : 'px-2 py-0.5 rounded-md font-mono text-[9px] font-black uppercase tracking-wider bg-white/15 text-white transition-all cursor-pointer';
        }
        if (btn3d) {
            btn3d.setAttribute('aria-pressed', is3D ? 'true' : 'false');
            btn3d.className = is3D
                ? 'px-2 py-0.5 rounded-md font-mono text-[9px] font-black uppercase tracking-wider bg-cyanAccent/20 text-cyanAccent border border-cyanAccent/50 shadow-[0_0_12px_rgba(6,182,212,0.4)] transition-all cursor-pointer'
                : 'px-2 py-0.5 rounded-md font-mono text-[9px] font-black uppercase tracking-wider text-slate-400 hover:text-cyanAccent transition-all cursor-pointer';
        }
    }

    window.onGamecastLeavePlayByPlay = function () {
        cleanupPostgameRecap();
        if (window.TerminalGamecast3D && typeof window.TerminalGamecast3D.unmount === 'function') {
            window.TerminalGamecast3D.unmount();
        }
        window._footballGamecastMode = '2d';
        syncFootballGamecastToggleButtons('2d');
        const c2d = document.getElementById('gamecast-2d-container');
        const c3dWrap = document.getElementById('gamecast-3d-wrapper');
        if (c2d) c2d.classList.remove('hidden');
        if (c3dWrap) c3dWrap.classList.add('hidden');
        if (window._bridgeActiveModalGameId && window._activeGameModalTab === 'play-by-play') {
            syncBridgeUrlState();
        }
    };

    window.setFootballGamecastMode = async function (mode) {
        const target = mode === '3d' ? '3d' : '2d';
        const c2d = document.getElementById('gamecast-2d-container');
        const c3dWrap = document.getElementById('gamecast-3d-wrapper');
        const c3dEl = document.getElementById('gamecast-3d-container');

        if (target === '2d') {
            window.onGamecastLeavePlayByPlay();
            return;
        }

        const sessionAtClick = window._gameModalSessionToken;
        const activeSportType = window._latestFootballGamecast3DState?.sportType;
        const venueLabel = activeSportType === 'hockey'
            ? '3D Ice Rink'
            : (activeSportType === 'basketball' ? '3D Arena' : '3D Stadium');
        const returnLabel = activeSportType === 'hockey'
            ? 'Return to 2D Ice'
            : (activeSportType === 'basketball' ? 'Return to 2D Court' : 'Return to 2D Field');
        window._footballGamecastMode = '3d';
        syncFootballGamecastToggleButtons('3d');
        if (window._bridgeActiveModalGameId) {
            syncBridgeUrlState();
        }
        if (c2d) c2d.classList.add('hidden');
        if (c3dWrap) c3dWrap.classList.remove('hidden');
        if (!c3dEl) return;

        c3dEl.innerHTML = `
            <div class="absolute inset-0 flex flex-col items-center justify-center bg-[#020617] text-center p-4">
                <div class="w-7 h-7 border-2 border-cyanAccent/30 border-t-cyanAccent rounded-full animate-spin mb-2"></div>
                <span class="font-mono text-[10px] font-bold text-cyanAccent uppercase tracking-widest">Loading ${venueLabel}...</span>
            </div>
        `;

        try {
            const engine = await loadGamecast3DScript();
            if (
                window._gameModalSessionToken !== sessionAtClick ||
                window._footballGamecastMode !== '3d' ||
                window._activeGameModalTab !== 'play-by-play'
            ) {
                return;
            }
            const liveContainer = document.getElementById('gamecast-3d-container');
            if (!liveContainer) return;
            await engine.mount(liveContainer, window._latestFootballGamecast3DState || {});
            syncPostgameRecapUiAfterMount();
        } catch (_err) {
            if (window._footballGamecastMode === '3d' && c3dEl) {
                c3dEl.innerHTML = `
                    <div class="absolute inset-0 flex flex-col items-center justify-center bg-[#020617] text-center p-4">
                        <span class="font-mono text-xs font-bold text-redAccent uppercase tracking-wider mb-1">${venueLabel} Failed to Load</span>
                        <button type="button" onclick="setFootballGamecastMode('2d')" class="mt-1 px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-mono text-[10px] uppercase tracking-wider cursor-pointer">${returnLabel}</button>
                    </div>
                `;
            }
        }
    };
    window.setGamecastMode = window.setFootballGamecastMode;

    window.openBridgeGameIntel = async function (gameId, options = {}) {
        const game = state.gamesById.get(String(gameId));
        if (!game) return;

        const modal = document.getElementById('espn-game-modal');
        const content = document.getElementById('espn-game-content');
        if (!modal || !content) return;

        if (typeof window.clearGameModalAutoRefresh === 'function') {
            window.clearGameModalAutoRefresh();
        } else if (window.gameModalInterval) {
            clearInterval(window.gameModalInterval);
            window.gameModalInterval = null;
        }
        window._bridgeActiveModalGameId = null;
        window.onGamecastLeavePlayByPlay();
        window._bridgeActiveModalGameId = String(game.id);
        window._latestFootballGamecast3DState = null;
        window._activeGameModalTab = 'overview';
        window._gameModalSessionToken = (window._gameModalSessionToken || 0) + 1;
        const sessionToken = window._gameModalSessionToken;
        if (!options?.skipUrlSync) syncBridgeUrlState();

        modal.classList.remove('hidden', 'pointer-events-none');
        modal.classList.add('flex');
        content.innerHTML = `
            <div class="bg-[#0b1120]/95 border border-white/15 rounded-3xl p-8 shadow-[0_0_60px_rgba(0,0,0,0.9)] text-center relative overflow-hidden">
                <div class="inline-block w-10 h-10 border-4 border-white/10 border-t-neon rounded-full animate-spin mb-4"></div>
                <p class="font-mono font-bold text-neon text-xs uppercase tracking-widest animate-pulse">Loading Game Intel &amp; Live Box Score...</p>
            </div>
        `;
        setTimeout(() => {
            modal.classList.remove('opacity-0');
            content.classList.remove('scale-95');
        }, 10);

        const summaryUrl = `https://site.api.espn.com/apis/site/v2/sports/${game.sportSlug}/${game.leagueSlug}/summary?event=${encodeURIComponent(game.id)}`;
        const helpers = window.GamecastModalHelpers;

        const buildBridgeGamecastSections = (summaryData) => {
            const headerComp = summaryData?.header?.competitions?.[0];
            const competitors = headerComp?.competitors || [];
            const awayComp = competitors.find(c => c.homeAway === 'away') || {};
            const homeComp = competitors.find(c => c.homeAway === 'home') || {};

            const statusState = headerComp?.status?.type?.state || (game.isLive ? 'in' : (game.isFinal ? 'post' : 'pre'));
            const isLive = statusState === 'in';
            const statusDetail = headerComp?.status?.type?.detail || game.statusDetail || game.statusShort;
            const venueName = summaryData?.gameInfo?.venue?.fullName || game.venue || 'Official Venue';
            const venueCity = summaryData?.gameInfo?.venue?.address?.city || '';
            const broadcast = headerComp?.broadcasts?.[0]?.media?.shortName || game.broadcast || '';

            const awayScore = awayComp.score !== undefined && awayComp.score !== null && statusState !== 'pre'
                ? String(awayComp.score)
                : (statusState === 'pre' ? '-' : String(game.away.score ?? '-'));
            const homeScore = homeComp.score !== undefined && homeComp.score !== null && statusState !== 'pre'
                ? String(homeComp.score)
                : (statusState === 'pre' ? '-' : String(game.home.score ?? '-'));

            // Linescore Table
            const awayLines = Array.isArray(awayComp.linescores) ? awayComp.linescores : [];
            const homeLines = Array.isArray(homeComp.linescores) ? homeComp.linescores : [];
            const periodCount = Math.max(awayLines.length, homeLines.length);
            let linescoreHtml = '';

            if (periodCount > 0) {
                const periodPrefix = game.sportSlug === 'baseball' ? '' : (game.sportSlug === 'hockey' ? 'P' : 'Q');
                let periodHeaders = '';
                let awayCells = '';
                let homeCells = '';
                for (let i = 0; i < periodCount; i++) {
                    const pLabel = game.sportSlug === 'baseball' ? `${i + 1}` : (i >= 4 ? `OT${i > 4 ? i - 3 : ''}` : `${periodPrefix}${i + 1}`);
                    periodHeaders += `<th class="px-2.5 py-2 text-center text-slate-400 font-mono text-[10px]">${pLabel}</th>`;
                    awayCells += `<td class="px-2.5 py-2 text-center text-slate-300 font-mono text-xs tabular-nums">${escapeBridgeHtml(String(awayLines[i]?.displayValue ?? awayLines[i]?.value ?? '-'))}</td>`;
                    homeCells += `<td class="px-2.5 py-2 text-center text-slate-300 font-mono text-xs tabular-nums">${escapeBridgeHtml(String(homeLines[i]?.displayValue ?? homeLines[i]?.value ?? '-'))}</td>`;
                }
                linescoreHtml = `
                    <div class="bg-black/50 border border-white/10 rounded-2xl p-4 mb-5 overflow-x-auto custom-scrollbar">
                        <div class="text-[9px] font-mono font-bold text-slate-500 uppercase tracking-widest mb-2.5">Linescore Breakdown</div>
                        <table class="w-full text-left border-collapse">
                            <thead>
                                <tr class="border-b border-white/10">
                                    <th class="py-2 pr-4 font-mono text-[10px] text-slate-500 uppercase">Team</th>
                                    ${periodHeaders}
                                    <th class="px-3 py-2 text-right font-mono text-[10px] text-neon uppercase">Total</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-white/5">
                                <tr>
                                    <td class="py-2.5 pr-4 font-heading font-black text-white text-xs uppercase whitespace-nowrap">${escapeBridgeHtml(game.away.abbr)}</td>
                                    ${awayCells}
                                    <td class="px-3 py-2.5 text-right font-mono font-black text-white text-sm tabular-nums">${escapeBridgeHtml(awayScore)}</td>
                                </tr>
                                <tr>
                                    <td class="py-2.5 pr-4 font-heading font-black text-white text-xs uppercase whitespace-nowrap">${escapeBridgeHtml(game.home.abbr)}</td>
                                    ${homeCells}
                                    <td class="px-3 py-2.5 text-right font-mono font-black text-white text-sm tabular-nums">${escapeBridgeHtml(homeScore)}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                `;
            }

            // Team Telemetry Stats Comparison
            let teamStatsHtml = '';
            const boxTeams = summaryData?.boxscore?.teams || [];
            if (boxTeams.length === 2) {
                const awayStatsArr = boxTeams.find(t => t.team?.abbreviation === game.away.abbr)?.statistics || boxTeams[0]?.statistics || [];
                const homeStatsArr = boxTeams.find(t => t.team?.abbreviation === game.home.abbr)?.statistics || boxTeams[1]?.statistics || [];
                const homeMap = {};
                homeStatsArr.forEach(s => { homeMap[s.name || s.label] = s.displayValue || s.value; });

                const statPairs = [];
                awayStatsArr.forEach(s => {
                    const key = s.name || s.label;
                    const label = s.label || s.abbreviation || s.name;
                    const aVal = String(s.displayValue ?? s.value ?? '');
                    const hVal = String(homeMap[key] ?? '');
                    if (label && aVal && hVal && statPairs.length < 6) {
                        statPairs.push({ label, aVal, hVal });
                    }
                });

                if (statPairs.length > 0) {
                    const bars = statPairs.map(sp => {
                        const aNum = parseFloat(sp.aVal.replace(/[^0-9.-]/g, '')) || 0;
                        const hNum = parseFloat(sp.hVal.replace(/[^0-9.-]/g, '')) || 0;
                        const total = (Math.abs(aNum) + Math.abs(hNum)) || 1;
                        const aPct = Math.min(92, Math.max(8, Math.round((Math.abs(aNum) / total) * 100)));
                        const hPct = 100 - aPct;
                        return `
                            <div class="space-y-1">
                                <div class="flex justify-between items-center font-mono text-[11px]">
                                    <span class="text-cyanAccent font-bold tabular-nums">${escapeBridgeHtml(sp.aVal)}</span>
                                    <span class="text-[9px] text-slate-400 uppercase tracking-widest">${escapeBridgeHtml(sp.label)}</span>
                                    <span class="text-neon font-bold tabular-nums">${escapeBridgeHtml(sp.hVal)}</span>
                                </div>
                                <div class="w-full h-1.5 bg-white/10 rounded-full overflow-hidden flex gap-0.5">
                                    <div class="h-full bg-cyanAccent rounded-l-full" style="width: ${aPct}%"></div>
                                    <div class="h-full bg-neon rounded-r-full" style="width: ${hPct}%"></div>
                                </div>
                            </div>
                        `;
                    }).join('');

                    teamStatsHtml = `
                        <div class="bg-black/50 border border-white/10 rounded-2xl p-4">
                            <div class="flex justify-between items-center mb-3">
                                <span class="text-[9px] font-mono font-bold text-cyanAccent uppercase tracking-widest">${escapeBridgeHtml(game.away.abbr)}</span>
                                <span class="text-[9px] font-mono font-bold text-slate-400 uppercase tracking-widest">Team Telemetry</span>
                                <span class="text-[9px] font-mono font-bold text-neon uppercase tracking-widest">${escapeBridgeHtml(game.home.abbr)}</span>
                            </div>
                            <div class="space-y-3">${bars}</div>
                        </div>
                    `;
                }
            }

            // Top Performers (Overlap-Free 2-Line Layout via shared GamecastModalHelpers)
            const performerCards = helpers ? helpers.extractTopPerformers(summaryData) : [];
            const leadersHtml = helpers ? helpers.renderTopPerformersSection(performerCards, escapeBridgeHtml) : '';

            const statsAndLeadersGrid = (teamStatsHtml || leadersHtml)
                ? `<div class="grid grid-cols-1 ${teamStatsHtml && leadersHtml ? 'lg:grid-cols-2' : ''} gap-4 mb-5">${teamStatsHtml}${leadersHtml}</div>`
                : '';

            const summaryPickOdds = Array.isArray(summaryData?.pickcenter) ? summaryData.pickcenter[0] : null;
            const summaryCompOdds = Array.isArray(headerComp?.odds) ? headerComp.odds[0] : null;
            const summaryOuRaw = summaryCompOdds?.overUnder ?? summaryPickOdds?.overUnder ?? game.odds?.overUnder;
            const summaryOu = (summaryOuRaw !== undefined && summaryOuRaw !== null && !isNaN(parseFloat(summaryOuRaw)))
                ? parseFloat(summaryOuRaw)
                : null;
            const liveHeaderStatus = headerComp?.status || {};
            const livePaceGame = {
                ...game,
                state: statusState,
                isLive,
                period: Number(liveHeaderStatus.period) || game.period || 0,
                clock: (liveHeaderStatus.clock !== undefined && liveHeaderStatus.clock !== null && Number.isFinite(Number(liveHeaderStatus.clock)))
                    ? Number(liveHeaderStatus.clock)
                    : game.clock,
                displayClock: liveHeaderStatus.displayClock ? String(liveHeaderStatus.displayClock).trim() : (game.displayClock || ''),
                statusShort: liveHeaderStatus.type?.shortDetail || statusDetail || game.statusShort,
                statusDetail: statusDetail || game.statusDetail,
                away: { ...game.away, score: awayScore },
                home: { ...game.home, score: homeScore },
                odds: { ...(game.odds || {}), overUnder: summaryOu }
            };
            const effAwayLines = awayLines.length > 0 ? awayLines : (game.away?.linescores || []);
            const effHomeLines = homeLines.length > 0 ? homeLines : (game.home?.linescores || []);
            const livePacePanelHtml = renderLiveTotalProjectionCardHtml(livePaceGame, effAwayLines, effHomeLines);

            const overviewHtml = (linescoreHtml || livePacePanelHtml || statsAndLeadersGrid)
                ? `${linescoreHtml}${livePacePanelHtml}${statsAndLeadersGrid}`
                : `<div class="bg-black/50 border border-white/10 rounded-2xl p-5 text-center font-mono text-xs text-slate-400 mb-5">Team telemetry and top performers will populate automatically once game data is active.</div>`;

            const rawPlayByPlayHtml = helpers
                ? helpers.renderPlayByPlaySection(summaryData, game.sportSlug, statusState, escapeBridgeHtml)
                : '';
            const liveGamecastHtml = renderLiveGamecastVisualizer(summaryData, game, statusState);
            const recapEligible = statusState === 'post' && POSTGAME_RECAP_LEAGUES.has(String(game.leagueId || '').toLowerCase());
            const postgameHighlights = recapEligible
                ? extractTopHighlights(summaryData, resolveGamecastSport(game), game)
                : [];
            const postgameRecapHtml = (recapEligible && postgameHighlights.length > 0)
                ? renderPostgameRecapSection(summaryData, game, statusState, postgameHighlights)
                : '';
            const visualizerHtml = liveGamecastHtml || postgameRecapHtml;
            const playByPlayHtml = combinePlayByPlayWithGamecast(visualizerHtml, rawPlayByPlayHtml);
            const football3dState = liveGamecastHtml
                ? buildGamecast3DState(summaryData, game, statusState)
                : (postgameHighlights[0]?.gameState || null);

            const winProbAndInjuriesHtml = helpers
                ? helpers.renderWinProbAndInjuriesSection(summaryData, game.away.abbr, game.home.abbr, game.away.displayName, game.home.displayName, escapeBridgeHtml)
                : '';

            return {
                statusState,
                isLive,
                isPostgameRecap: Boolean(postgameRecapHtml),
                postgameHighlights,
                performerCards,
                statusDetail,
                venueName,
                venueCity,
                broadcast,
                awayScore,
                homeScore,
                overviewHtml,
                playByPlayHtml,
                winProbAndInjuriesHtml,
                football3dState
            };
        };

        let summaryData = options && options.prefetchedSummary ? options.prefetchedSummary : null;
        if (!summaryData) {
            try {
                const res = await fetch(summaryUrl);
                if (res.ok) summaryData = await res.json();
            } catch (err) {
                // Fall back cleanly to scoreboard snapshot data
            }
        }

        if (window._gameModalSessionToken !== sessionToken) return;

        const initial = buildBridgeGamecastSections(summaryData);
        window._latestFootballGamecast3DState = initial.football3dState || null;
        initPostgameRecapSessionState(game, summaryData, initial);
        game._latestIntelSnapshot = {
            awayScore: initial.awayScore,
            homeScore: initial.homeScore,
            statusDetail: initial.statusDetail,
            statusState: initial.statusState,
            venueName: initial.venueName,
            broadcast: initial.broadcast
        };

        const awayMLStr = formatMoneylineDisplay(game.away.moneyline, state.oddsFormat);
        const homeMLStr = formatMoneylineDisplay(game.home.moneyline, state.oddsFormat);
        const safeId = escapeBridgeHtml(game.id);
        const awayShortLabel = game.away.shortName || game.away.abbr;
        const homeShortLabel = game.home.shortName || game.home.abbr;

        const showOddsStrip = hasBridgeOddsData(game);
        const oddsPills = [];
        if (game.odds?.details && String(game.odds.details).trim() !== '-' && String(game.odds.details).trim() !== '—') {
            oddsPills.push(`<span class="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-slate-200"><strong class="text-slate-500 mr-1">SPREAD:</strong>${escapeBridgeHtml(game.odds.details)}</span>`);
        }
        if (game.odds?.overUnder !== null && game.odds?.overUnder !== undefined && String(game.odds.overUnder).trim() !== '' && String(game.odds.overUnder).trim() !== '-') {
            oddsPills.push(`<span class="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-slate-200"><strong class="text-slate-500 mr-1">TOTAL:</strong>O/U ${escapeBridgeHtml(String(game.odds.overUnder))}</span>`);
        }
        if (normalizeAmericanOdds(game.away.moneyline) || normalizeAmericanOdds(game.home.moneyline)) {
            oddsPills.push(`<span class="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-cyanAccent"><strong class="text-slate-500 mr-1">${state.oddsFormat === 'implied' ? 'IMP %:' : 'ML:'}</strong>${escapeBridgeHtml(game.away.abbr)} ${escapeBridgeHtml(awayMLStr)} / ${escapeBridgeHtml(game.home.abbr)} ${escapeBridgeHtml(homeMLStr)}</span>`);
        }
        const oddsStripHtml = showOddsStrip && oddsPills.length > 0 ? `
                <!-- Market Odds Strip -->
                <div id="live-intel-odds-strip" class="bg-black/40 border border-white/10 rounded-2xl px-4 py-3 mb-4 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] relative z-10">
                    <div class="flex flex-wrap items-center gap-2">
                        ${oddsPills.join('')}
                    </div>
                    ${game.odds?.provider ? `<div class="inline-flex items-center gap-2 text-[9px] text-slate-400 uppercase tracking-widest"><span>LINE:</span>${renderOddsProviderLogoPill(game.odds.provider)}</div>` : ''}
                </div>
        ` : '';

        const tabsSwitcherHtml = helpers ? helpers.renderTabsSwitcherBar('overview') : '';

        content.innerHTML = `
            <div id="live-intel-modal" class="bg-[#0b1120]/95 border border-white/15 rounded-3xl p-4 sm:p-7 shadow-[0_0_70px_rgba(0,0,0,0.95)] relative overflow-hidden text-left">
                <div class="absolute -top-24 left-1/2 -translate-x-1/2 w-96 h-48 bg-neon/10 blur-3xl rounded-full pointer-events-none"></div>

                <!-- White-Labeled Top Bar -->
                <div class="flex items-center justify-between border-b border-white/10 pb-3.5 mb-5 relative z-10 gap-2">
                    <div class="flex items-center gap-2.5 min-w-0">
                        <span class="px-2.5 py-1 rounded-lg bg-neon/10 border border-neon/30 text-neon font-mono text-[9px] font-black uppercase tracking-widest shrink-0">GAME INTEL // ${escapeBridgeHtml(game.leagueLabel)}</span>
                        <span class="font-mono text-[10px] text-slate-400 uppercase tracking-widest truncate">${escapeBridgeHtml(initial.venueName)}${initial.venueCity ? ` • ${escapeBridgeHtml(initial.venueCity)}` : ''}${initial.broadcast ? ` • ${escapeBridgeHtml(initial.broadcast)}` : ''}</span>
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0 relative">
                        <span id="bridge-share-copied-tooltip" role="status" aria-live="polite" class="hidden absolute right-full mr-2 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-lg bg-neon text-background font-mono text-[9px] font-black uppercase tracking-widest whitespace-nowrap shadow-[0_0_12px_rgba(57,255,20,0.45)] pointer-events-none">LINK COPIED</span>
                        <button type="button" id="bridge-share-game-btn" onclick="copyBridgeGameShareLink()" aria-label="Copy Share Link" title="Copy Share Link" class="p-1.5 rounded-xl bg-white/5 hover:bg-cyanAccent/15 border border-white/10 hover:border-cyanAccent/50 text-slate-300 hover:text-cyanAccent transition-colors cursor-pointer shrink-0 inline-flex items-center justify-center">
                            <span aria-hidden="true" class="text-xs leading-none">&#128279;</span>
                        </button>
                        <button type="button" onclick="closeESPNGameModal()" aria-label="Close Game Intel" class="p-1.5 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer shrink-0">
                            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                        </button>
                    </div>
                </div>

                <!-- Matchup Scoreboard Header (Mobile-Safe 2-Row Layout) -->
                <div class="bg-black/50 border border-white/10 rounded-2xl p-4 sm:p-6 mb-4 relative z-10">
                    <!-- Dedicated Centered Status Row -->
                    <div class="flex justify-center mb-3">
                        <span id="game-modal-status-pill" class="inline-flex items-center px-3 py-1 rounded-full ${initial.isLive ? 'bg-redAccent/20 border border-redAccent/40 text-redAccent animate-pulse' : 'bg-white/10 border border-white/15 text-cyanAccent'} font-mono text-[10px] font-black uppercase tracking-widest text-center">
                            ${escapeBridgeHtml(initial.statusDetail)}
                        </span>
                    </div>

                    <!-- Teams & Score Row -->
                    <div class="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-4">
                        <div class="flex flex-col items-center gap-2 min-w-0">
                            <div class="w-11 h-11 sm:w-14 sm:h-14 rounded-2xl bg-white/10 border border-white/15 p-2 flex items-center justify-center shrink-0">
                                ${game.away.logo ? `<img src="${escapeBridgeHtml(game.away.logo)}" alt="${escapeBridgeHtml(game.away.abbr)}" class="w-full h-full object-contain">` : `<span class="font-mono font-black text-sm text-white">${escapeBridgeHtml(game.away.abbr)}</span>`}
                            </div>
                            <div class="min-w-0 w-full text-center">
                                <h3 class="font-heading text-xs sm:text-base font-black text-white uppercase tracking-wide text-center leading-tight break-words">
                                    <span class="sm:hidden">${escapeBridgeHtml(awayShortLabel)}</span>
                                    <span class="hidden sm:inline">${escapeBridgeHtml(game.away.displayName)}</span>
                                </h3>
                                <span class="font-mono text-[10px] text-slate-400 uppercase tracking-widest block mt-0.5">${escapeBridgeHtml(game.away.record || 'AWAY')}</span>
                            </div>
                        </div>

                        <div class="flex items-center justify-center gap-2 sm:gap-4 shrink-0 px-1">
                            <span id="game-modal-away-score" class="font-impact text-3xl sm:text-5xl text-white tabular-nums leading-none">${escapeBridgeHtml(initial.awayScore)}</span>
                            <span class="font-mono text-[10px] sm:text-xs text-slate-600 uppercase">VS</span>
                            <span id="game-modal-home-score" class="font-impact text-3xl sm:text-5xl text-white tabular-nums leading-none">${escapeBridgeHtml(initial.homeScore)}</span>
                        </div>

                        <div class="flex flex-col items-center gap-2 min-w-0">
                            <div class="w-11 h-11 sm:w-14 sm:h-14 rounded-2xl bg-white/10 border border-white/15 p-2 flex items-center justify-center shrink-0">
                                ${game.home.logo ? `<img src="${escapeBridgeHtml(game.home.logo)}" alt="${escapeBridgeHtml(game.home.abbr)}" class="w-full h-full object-contain">` : `<span class="font-mono font-black text-sm text-white">${escapeBridgeHtml(game.home.abbr)}</span>`}
                            </div>
                            <div class="min-w-0 w-full text-center">
                                <h3 class="font-heading text-xs sm:text-base font-black text-white uppercase tracking-wide text-center leading-tight break-words">
                                    <span class="sm:hidden">${escapeBridgeHtml(homeShortLabel)}</span>
                                    <span class="hidden sm:inline">${escapeBridgeHtml(game.home.displayName)}</span>
                                </h3>
                                <span class="font-mono text-[10px] text-slate-400 uppercase tracking-widest block mt-0.5">${escapeBridgeHtml(game.home.record || 'HOME')}</span>
                            </div>
                        </div>
                    </div>
                </div>

                ${oddsStripHtml}

                <!-- 3-Tab Gamecast Switcher -->
                ${tabsSwitcherHtml}

                <!-- Gamecast Tab Panels -->
                <div class="relative z-10">
                    <div id="gamecast-panel-overview" data-gamecast-panel="overview">
                        ${initial.overviewHtml}
                    </div>
                    <div id="gamecast-panel-play-by-play" data-gamecast-panel="play-by-play" class="hidden mb-5">
                        ${initial.playByPlayHtml}
                    </div>
                    <div id="gamecast-panel-win-prob-injuries" data-gamecast-panel="win-prob-injuries" class="hidden mb-5">
                        ${initial.winProbAndInjuriesHtml}
                    </div>
                </div>

                <!-- Action Footer: + Log Play, Studio, Ask AI, Close -->
                <div class="flex flex-col sm:flex-row sm:flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-white/10 relative z-10">
                    <button
                        type="button"
                        onclick="closeESPNGameModal(); setTimeout(() => openBridgeLogPlayModal('${safeId}'), 260);"
                        class="w-full sm:w-auto px-4 py-3 rounded-xl bg-neon/15 hover:bg-neon text-neon hover:text-background border border-neon/50 font-heading font-black text-xs uppercase tracking-widest shadow-[0_0_20px_rgba(57,255,20,0.18)] transition-all cursor-pointer text-center"
                    >
                        [ + LOG PLAY ]
                    </button>
                    <button
                        type="button"
                        onclick="closeESPNGameModal(); setTimeout(() => triggerBridgeStudio('${safeId}'), 260);"
                        class="w-full sm:w-auto px-4 py-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-400 text-emerald-300 hover:text-background border border-emerald-400/50 font-heading font-black text-xs uppercase tracking-widest shadow-[0_0_20px_rgba(16,185,129,0.18)] transition-all cursor-pointer text-center"
                    >
                        [ &#127897;&#65039; STUDIO ]
                    </button>
                    <button
                        type="button"
                        onclick="closeESPNGameModal(); triggerBridgeAskAI('${safeId}');"
                        class="w-full sm:w-auto flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-cyanAccent/20 via-neon/15 to-brand/20 hover:from-cyanAccent/35 hover:to-neon/30 border border-cyanAccent/50 text-white font-heading font-black text-xs uppercase tracking-widest shadow-[0_0_20px_rgba(6,182,212,0.2)] transition-all cursor-pointer text-center"
                    >
                        [ ⚡ Ask AI to Analyze Matchup ]
                    </button>
                    <button type="button" onclick="closeESPNGameModal()" class="w-full sm:w-auto px-5 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-mono text-xs font-bold uppercase tracking-widest transition-all cursor-pointer">
                        Close
                    </button>
                </div>
            </div>
        `;

        const requestedTab = options && options.tab ? normalizeDeepLinkTab(options.tab) : null;
        const requestedView = options && options.view ? String(options.view).toLowerCase() : null;
        const wantAutoplayRecap = Boolean(options && options.autoplayRecap);
        window._bridgeActiveAutoplayRecap = wantAutoplayRecap;
        const resolvedTab = requestedTab || (requestedView === '3d' && (initial.isLive || initial.isPostgameRecap) ? 'play-by-play' : 'overview');

        if (resolvedTab !== 'overview' && typeof window.switchGamecastTab === 'function') {
            window.switchGamecastTab(resolvedTab);
        } else {
            window._activeGameModalTab = resolvedTab;
        }
        syncBridgeUrlState();

        if (
            requestedView === '3d' &&
            window._activeGameModalTab === 'play-by-play' &&
            document.querySelector('[data-gamecast-mode-btn="3d"]') &&
            typeof window.setFootballGamecastMode === 'function'
        ) {
            await window.setFootballGamecastMode('3d');
            if (
                wantAutoplayRecap &&
                window._gameModalSessionToken === sessionToken &&
                window._footballGamecastMode === '3d' &&
                state.postgameRecap &&
                typeof window.togglePostgameRecapPlayback === 'function'
            ) {
                await window.togglePostgameRecapPlayback({ fromAutoplay: true });
            }
        }

        // 15-Second Silent Live Auto-Refresh (Only While Live Game Modal Is Open)
        if (initial.statusState === 'in') {
            const applySilentBridgeRefresh = async () => {
                const liveModal = document.getElementById('espn-game-modal');
                if (!liveModal || liveModal.classList.contains('hidden') || window._gameModalSessionToken !== sessionToken) {
                    if (typeof window.clearGameModalAutoRefresh === 'function') window.clearGameModalAutoRefresh();
                    return;
                }
                try {
                    const freshRes = await fetch(summaryUrl);
                    if (!freshRes.ok) return;
                    const freshData = await freshRes.json();
                    if (window._gameModalSessionToken !== sessionToken) return;

                    const refreshed = buildBridgeGamecastSections(freshData);
                    window._latestFootballGamecast3DState = refreshed.football3dState || null;

                    const awayScoreEl = document.getElementById('game-modal-away-score');
                    const homeScoreEl = document.getElementById('game-modal-home-score');
                    const statusPillEl = document.getElementById('game-modal-status-pill');
                    const overviewPanel = document.getElementById('gamecast-panel-overview');
                    const pbpPanel = document.getElementById('gamecast-panel-play-by-play');
                    const wpPanel = document.getElementById('gamecast-panel-win-prob-injuries');

                    if (awayScoreEl) awayScoreEl.textContent = refreshed.awayScore;
                    if (homeScoreEl) homeScoreEl.textContent = refreshed.homeScore;
                    if (statusPillEl) {
                        statusPillEl.textContent = refreshed.statusDetail;
                        statusPillEl.className = `inline-flex items-center px-3 py-1 rounded-full ${refreshed.isLive ? 'bg-redAccent/20 border border-redAccent/40 text-redAccent animate-pulse' : 'bg-white/10 border border-white/15 text-cyanAccent'} font-mono text-[10px] font-black uppercase tracking-widest text-center`;
                    }
                    if (overviewPanel) overviewPanel.innerHTML = refreshed.overviewHtml;
                    if (pbpPanel) {
                        const prevScrollEl = document.getElementById('gamecast-pbp-scroll');
                        const prevScrollTop = prevScrollEl ? prevScrollEl.scrollTop : 0;
                        const active3dContainer = document.getElementById('gamecast-3d-container');
                        const is3dActive = window._footballGamecastMode === '3d' && active3dContainer && window.TerminalGamecast3D;

                        if (is3dActive && refreshed.football3dState) {
                            const tmp = document.createElement('div');
                            tmp.innerHTML = refreshed.playByPlayHtml;
                            const freshCard = tmp.querySelector('#live-gamecast-field-card, #live-basketball-gamecast, #live-hockey-gamecast');
                            const curCard = document.getElementById('live-gamecast-field-card') || document.getElementById('live-basketball-gamecast') || document.getElementById('live-hockey-gamecast');

                            if (freshCard && curCard) {
                                // Sync top telemetry pills & hidden 2D SVG without disturbing the mounted 3D canvas
                                ['gamecast-down-distance-pill', 'gamecast-ball-on-pill', 'gamecast-drive-summary', 'gamecast-drive-direction', 'gamecast-bball-badge', 'gamecast-bball-run', 'gamecast-hockey-period-pill', 'gamecast-hockey-sog-pill'].forEach((id) => {
                                    const srcNode = freshCard.querySelector(`#${id}`);
                                    const dstNode = curCard.querySelector(`#${id}`);
                                    if (srcNode && dstNode) dstNode.textContent = srcNode.textContent;
                                });
                                const src2d = freshCard.querySelector('#gamecast-2d-container');
                                const dst2d = curCard.querySelector('#gamecast-2d-container');
                                if (src2d && dst2d) dst2d.innerHTML = src2d.innerHTML;

                                // Remove any sibling feed after curCard and append refreshed feed nodes
                                while (curCard.nextSibling) {
                                    pbpPanel.removeChild(curCard.nextSibling);
                                }
                                freshCard.remove();
                                while (tmp.firstChild) {
                                    pbpPanel.appendChild(tmp.firstChild);
                                }

                                window.TerminalGamecast3D.update(refreshed.football3dState);
                            } else {
                                window.onGamecastLeavePlayByPlay();
                                pbpPanel.innerHTML = refreshed.playByPlayHtml;
                            }
                        } else {
                            pbpPanel.innerHTML = refreshed.playByPlayHtml;
                        }
                        const nextScrollEl = document.getElementById('gamecast-pbp-scroll');
                        if (nextScrollEl && prevScrollTop > 0) nextScrollEl.scrollTop = prevScrollTop;
                    }
                    if (wpPanel) wpPanel.innerHTML = refreshed.winProbAndInjuriesHtml;

                    if (typeof window.switchGamecastTab === 'function') {
                        window.switchGamecastTab(window._activeGameModalTab || 'overview');
                    }

                    if (refreshed.statusState !== 'in' && typeof window.clearGameModalAutoRefresh === 'function') {
                        window.clearGameModalAutoRefresh();
                    }
                } catch (refreshErr) {
                    // Silent live refresh failure — keep existing telemetry intact
                }
            };

            window.gameModalInterval = setInterval(applySilentBridgeRefresh, 15000);
        }
    };

    // =========================================================================
    // 5. LEDGER BRIDGE MODAL (INSERTS DIRECTLY INTO user_bet_ledger)
    // =========================================================================

    function ensureBridgeLogModalExists() {
        if (document.getElementById('bridge-log-play-modal')) return;

        const wrapper = document.createElement('div');
        wrapper.innerHTML = `
            <div id="bridge-log-play-modal" onclick="if(event.target === this) closeBridgeLogPlayModal()" class="fixed inset-0 z-[220] hidden items-center justify-center bg-background/90 backdrop-blur-md p-4">
                <div class="bg-studio border border-white/15 rounded-3xl p-6 sm:p-7 w-full max-w-md shadow-[0_0_50px_rgba(0,0,0,0.85)] relative overflow-hidden">
                    <div class="pointer-events-none absolute -top-20 right-0 w-60 h-60 rounded-full bg-neon/10 blur-[80px]"></div>

                    <div class="flex items-start justify-between gap-3 border-b border-white/10 pb-4 mb-5 relative z-10">
                        <div>
                            <span id="bridge-modal-league-tag" class="font-mono text-[9px] font-black uppercase tracking-widest text-neon">LIVE SPORTSBOARD // LEDGER</span>
                            <h3 class="font-heading text-xl font-black text-white uppercase tracking-widest leading-tight mt-0.5">Log Play</h3>
                            <p id="bridge-modal-matchup-display" class="font-mono text-xs text-cyanAccent font-bold mt-1">AWAY @ HOME</p>
                        </div>
                        <button type="button" onclick="closeBridgeLogPlayModal()" aria-label="Close Log Play Modal" class="p-1.5 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer">
                            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                        </button>
                    </div>

                    <div class="space-y-4 relative z-10">
                        <!-- Quick-Select Target Pills -->
                        <div>
                            <label class="block text-[10px] font-mono font-bold text-slate-400 mb-2 uppercase tracking-widest">Select Side / Market</label>
                            <div id="bridge-modal-sides-grid" class="grid grid-cols-2 gap-2"></div>
                        </div>

                        <!-- Target Text (Editable) -->
                        <div>
                            <label for="bridge-modal-target-input" class="block text-[10px] font-mono font-bold text-slate-400 mb-1.5 uppercase tracking-widest">Pick / Target</label>
                            <input type="text" id="bridge-modal-target-input" class="w-full bg-background border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-neon focus:ring-1 focus:ring-neon font-mono font-bold transition-all" placeholder="e.g. BOS -5.5">
                        </div>

                        <!-- Odds & Stake Row -->
                        <div class="grid grid-cols-2 gap-3">
                            <div>
                                <label for="bridge-modal-odds-input" class="block text-[10px] font-mono font-bold text-slate-400 mb-1.5 uppercase tracking-widest">Fill Odds</label>
                                <input type="text" id="bridge-modal-odds-input" class="w-full bg-background border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-neon focus:ring-1 focus:ring-neon font-mono font-bold transition-all" placeholder="-110">
                            </div>
                            <div>
                                <label for="bridge-modal-stake-input" class="block text-[10px] font-mono font-bold text-slate-400 mb-1.5 uppercase tracking-widest">Stake ($)</label>
                                <input type="number" id="bridge-modal-stake-input" min="1" step="any" value="100" class="w-full bg-background border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-neon focus:ring-1 focus:ring-neon font-mono font-bold transition-all">
                            </div>
                        </div>

                        <!-- Quick Stake Presets -->
                        <div class="flex items-center gap-2">
                            <span class="font-mono text-[9px] text-slate-500 uppercase tracking-widest">Quick:</span>
                            <button type="button" onclick="document.getElementById('bridge-modal-stake-input').value = 25" class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 font-mono text-[10px] text-slate-300 cursor-pointer">$25</button>
                            <button type="button" onclick="document.getElementById('bridge-modal-stake-input').value = 50" class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 font-mono text-[10px] text-slate-300 cursor-pointer">$50</button>
                            <button type="button" onclick="document.getElementById('bridge-modal-stake-input').value = 100" class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 font-mono text-[10px] text-slate-300 cursor-pointer">$100</button>
                            <button type="button" onclick="document.getElementById('bridge-modal-stake-input').value = 250" class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 font-mono text-[10px] text-slate-300 cursor-pointer">$250</button>
                        </div>

                        <div id="bridge-modal-error" class="hidden px-3 py-2 rounded-xl bg-redAccent/15 border border-redAccent/40 font-mono text-[11px] text-red-300 font-bold"></div>
                    </div>

                    <div class="flex gap-3 mt-6 pt-4 border-t border-white/10 relative z-10">
                        <button type="button" onclick="closeBridgeLogPlayModal()" class="flex-1 bg-white/5 hover:bg-white/10 text-white font-bold py-3 rounded-xl transition-all border border-white/10 text-xs uppercase tracking-widest cursor-pointer">Cancel</button>
                        <button type="button" id="bridge-modal-submit-btn" onclick="submitBridgeLoggedPlay()" class="flex-1 bg-neon text-background hover:bg-green-400 font-black py-3 rounded-xl transition-all shadow-[0_0_15px_rgba(57,255,20,0.25)] hover:shadow-[0_0_25px_rgba(57,255,20,0.5)] text-xs uppercase tracking-widest cursor-pointer">Confirm Log</button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(wrapper.firstElementChild);
    }

    function renderBridgeModalSides() {
        const grid = document.getElementById('bridge-modal-sides-grid');
        if (!grid) return;

        grid.innerHTML = state.modalSides.map((side, idx) => {
            const isSelected = idx === state.modalSelectedSideIdx;
            const cls = isSelected
                ? 'bg-neon/15 border-neon text-white shadow-[0_0_14px_rgba(57,255,20,0.2)]'
                : 'bg-background/80 border-white/10 text-slate-300 hover:border-white/30 hover:text-white';
            return `
                <button
                    type="button"
                    onclick="selectBridgeModalSide(${idx})"
                    class="px-3 py-2 rounded-xl border ${cls} transition-all cursor-pointer text-left flex items-center justify-between gap-2"
                >
                    <span class="font-mono text-[11px] font-bold truncate">${escapeBridgeHtml(side.label)}</span>
                    <span class="font-mono text-[10px] font-black ${isSelected ? 'text-neon' : 'text-cyanAccent'} shrink-0">${escapeBridgeHtml(side.odds)}</span>
                </button>
            `;
        }).join('');
    }

    window.selectBridgeModalSide = function (idx) {
        if (!state.modalSides[idx]) return;
        state.modalSelectedSideIdx = idx;
        const side = state.modalSides[idx];
        const targetInput = document.getElementById('bridge-modal-target-input');
        const oddsInput = document.getElementById('bridge-modal-odds-input');
        if (targetInput) targetInput.value = side.target;
        if (oddsInput) oddsInput.value = side.odds;
        renderBridgeModalSides();
    };

    window.openBridgeLogPlayModal = function (gameId) {
        ensureBridgeLogModalExists();
        const game = state.gamesById.get(String(gameId));
        if (!game) return;

        state.modalGame = game;
        state.modalSides = buildBetSidesForGame(game);
        state.modalSelectedSideIdx = 0;

        const leagueTag = document.getElementById('bridge-modal-league-tag');
        const matchupEl = document.getElementById('bridge-modal-matchup-display');
        const stakeEl = document.getElementById('bridge-modal-stake-input');
        const errEl = document.getElementById('bridge-modal-error');

        if (leagueTag) leagueTag.textContent = `${game.leagueLabel} // USER BET LEDGER`;
        if (matchupEl) matchupEl.textContent = `${game.matchName} (${game.away.shortName} @ ${game.home.shortName})`;
        if (stakeEl) {
            const savedBankroll = localStorage.getItem('ts_default_bankroll');
            stakeEl.value = (savedBankroll && parseFloat(savedBankroll) > 0) ? savedBankroll : '100';
        }
        if (errEl) {
            errEl.textContent = '';
            errEl.classList.add('hidden');
        }

        renderBridgeModalSides();
        if (state.modalSides.length > 0) {
            window.selectBridgeModalSide(0);
        }

        const modal = document.getElementById('bridge-log-play-modal');
        if (modal) {
            modal.classList.remove('hidden');
            modal.classList.add('flex');
        }
    };

    window.closeBridgeLogPlayModal = function () {
        const modal = document.getElementById('bridge-log-play-modal');
        if (modal) {
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        }
    };

    window.submitBridgeLoggedPlay = async function () {
        const errEl = document.getElementById('bridge-modal-error');
        const submitBtn = document.getElementById('bridge-modal-submit-btn');
        const showModalError = (msg) => {
            if (!errEl) return;
            errEl.textContent = msg;
            errEl.classList.remove('hidden');
        };

        if (errEl) errEl.classList.add('hidden');

        if (!state.modalGame) return showModalError('No active matchup selected.');

        const selectedTarget = String(document.getElementById('bridge-modal-target-input')?.value || '').trim();
        const fillOddsRaw = String(document.getElementById('bridge-modal-odds-input')?.value || '').trim();
        const actualStake = parseFloat(document.getElementById('bridge-modal-stake-input')?.value);

        if (!selectedTarget) return showModalError('Please select or enter a pick target.');
        if (!fillOddsRaw) return showModalError('Please enter valid American odds (e.g. -110).');
        if (isNaN(actualStake) || actualStake <= 0) return showModalError('Please enter a valid stake amount greater than $0.');

        const activeDb = window.db || (typeof db !== 'undefined' ? db : null);
        if (!activeDb || !activeDb.auth) {
            return showModalError('Database client unavailable. Refresh and try again.');
        }

        const originalBtnText = submitBtn ? submitBtn.textContent : 'Confirm Log';
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = 'LOGGING...';
        }

        try {
            let resolvedEmail = (typeof window.userEmail === 'string' && window.userEmail) ? window.userEmail : '';
            if (!resolvedEmail) {
                const { data: { session } } = await activeDb.auth.getSession();
                resolvedEmail = session?.user?.email || '';
            }

            const selectedSide = state.modalSides[state.modalSelectedSideIdx];
            const selectedOdds = selectedSide ? selectedSide.odds : fillOddsRaw;
            const fillOdds = fillOddsRaw || selectedOdds;
            const matchName = state.modalGame.matchName;

            if (!resolvedEmail) {
                const STORAGE_KEY = 'ts_guest_tracker_plays';
                let existing = [];
                try {
                    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
                    if (Array.isArray(parsed)) existing = parsed;
                } catch (_err) {
                    existing = [];
                }
                existing.push({
                    id: 'local-' + Date.now(),
                    created_at: new Date().toISOString(),
                    match_name: matchName,
                    target: selectedTarget,
                    edge_type: 'MARKET ODDS',
                    edge_pct: 3.5,
                    stake: parseFloat(actualStake),
                    odds: selectedOdds,
                    fill_odds: fillOdds,
                    status: 'open'
                });
                localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
                window.closeBridgeLogPlayModal();
                getBridgeToast(`✅ Saved ${selectedTarget} (${fillOdds}) to Guest Tracker`, 'success');
                return;
            }

            const { error } = await activeDb.from('user_bet_ledger').insert([{
                user_email: resolvedEmail,
                match_name: matchName,
                target: selectedTarget,
                edge_type: 'MARKET ODDS',
                edge_pct: 0,
                stake: parseFloat(actualStake),
                odds: selectedOdds,
                fill_odds: fillOdds,
                book_limited: false
            }]);

            if (error) throw error;

            window.closeBridgeLogPlayModal();
            getBridgeToast(`✅ Logged ${selectedTarget} (${fillOdds}) — View in Ledger & Tracker`, 'success');
        } catch (err) {
            console.error('Bridge Ledger Insert Error:', err);
            showModalError(err.message || 'Failed to save play to ledger.');
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = originalBtnText;
            }
        }
    };

    // =========================================================================
    // 6. INITIALIZATION & SILENT 60-SECOND AUTO-REFRESH
    // =========================================================================

    async function initLiveBridge() {
        const bridgeView = document.getElementById('view-live-bridge');
        if (!bridgeView) return;

        ensureBridgeLogModalExists();
        injectLivePaceThemeStyles();

        const initialDeepLink = parseBridgeDeepLinkParams(window.location.search);
        const urlParamsBoot = new URLSearchParams(window.location.search);
        const isFrontOfficeRoute = String(window.location.hash || '').toLowerCase() === '#front-office' ||
            Boolean(urlParamsBoot.get('team')) ||
            String(urlParamsBoot.get('tab') || '').toLowerCase() === 'front-office';
        const hasBridgeDeepLink = !isFrontOfficeRoute && Boolean(
            initialDeepLink.league ||
            initialDeepLink.liveOnly ||
            initialDeepLink.gameId ||
            initialDeepLink.date === 'yesterday' ||
            initialDeepLink.autoplay === 'recap'
        );

        if (!isFrontOfficeRoute && initialDeepLink.league) {
            state.selectedLeague = initialDeepLink.league;
        }
        if (initialDeepLink.liveOnly) {
            state.liveOnly = true;
            syncLiveOnlyButtonUi();
        }
        if (initialDeepLink.date === 'yesterday') {
            state.dateMode = 'yesterday';
            syncDateModeButtonUi();
        }
        if (hasBridgeDeepLink) {
            window._bridgeHasDeepLinkOnBoot = true;
            if (typeof window.switchTab === 'function') {
                window.switchTab('live-bridge');
            }
        }

        fetchAndRenderGameOfTheDay();
        await fetchBridgeScoreboards(false);

        if (initialDeepLink.gameId) {
            if (typeof window.switchTab === 'function') {
                window.switchTab('live-bridge');
            }
            await openBridgeGameFromDeepLink(initialDeepLink);
        }

        startBridgePolling();
    }

    window.renderBridgeBoard = renderBridgeBoard;
    window.refreshLiveBridge = () => fetchBridgeScoreboards(false);
    window.LiveBridgeEngine = bridgeExports;

    document.addEventListener('DOMContentLoaded', initLiveBridge);
})(typeof window !== 'undefined' ? window : globalThis);
