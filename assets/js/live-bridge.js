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

    function parseScoreboardEvent(event, leagueConfig, nowMs = Date.now()) {
        if (!event || !leagueConfig) return null;
        const comp = Array.isArray(event.competitions) ? event.competitions[0] : null;
        const statusType = event.status?.type || comp?.status?.type || {};
        const state = statusType.state || 'pre'; // 'in', 'pre', 'post'
        const startTimeMs = event.date ? new Date(event.date).getTime() : nowMs;
        const timeDiff = startTimeMs - nowMs;

        const maxPastMs = 36 * 60 * 60 * 1000;
        const maxFutureMs = 72 * 60 * 60 * 1000;

        // Auto-hide off-season or stale events
        if (state === 'post' && Math.abs(timeDiff) > maxPastMs) return null;
        if (state === 'pre' && (timeDiff < -12 * 3600 * 1000 || timeDiff > maxFutureMs)) return null;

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

        const priority = state === 'in' ? 1 : (state === 'pre' ? 2 : 3);
        const statusShort = statusType.shortDetail || statusType.detail || (state === 'in' ? 'LIVE' : state === 'post' ? 'FINAL' : 'SCHED');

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
                moneyline: awayML
            },
            home: {
                abbr: homeAbbr,
                shortName: homeComp.team?.shortDisplayName || homeComp.team?.name || homeAbbr,
                displayName: homeComp.team?.displayName || homeComp.team?.name || homeAbbr,
                logo: homeComp.team?.logo || (homeComp.team?.logos && homeComp.team.logos[0]?.href) || '',
                record: homeComp.records?.[0]?.summary || '',
                score: state === 'pre' ? '—' : String(homeComp.score ?? '0'),
                winner: Boolean(homeComp.winner),
                moneyline: homeML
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

    function computeTelemetryBadgeState(games, isLoading = false) {
        const list = Array.isArray(games) ? games : [];
        const totalGamesCount = list.length;
        const liveGamesCount = list.filter(g => g && (g.isLive || g.state === 'in')).length;
        const upcomingGamesCount = list.filter(g => g && g.state === 'pre').length;

        if (isLoading && totalGamesCount === 0) {
            return {
                mode: 'syncing',
                text: 'SYNCING SLATE...',
                pillClass: 'inline-flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-black/60 border border-cyanAccent/35 shadow-[0_0_16px_rgba(6,182,212,0.14)] shrink-0',
                dotClass: 'w-2 h-2 rounded-full bg-cyanAccent animate-pulse',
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
        const lastPlay = plays.length > 0 ? plays[plays.length - 1] : null;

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

        const rawDownDist = String(
            lastPlay?.end?.downDistanceText
            || lastPlay?.start?.downDistanceText
            || lastPlay?.end?.shortDownDistanceText
            || lastPlay?.start?.shortDownDistanceText
            || ''
        ).replace(/espn/gi, '').trim();

        const rawEndPossText = String(lastPlay?.end?.possessionText || '').trim();
        const rawStartPossText = String(lastPlay?.start?.possessionText || '').trim();
        const ballOnText = (rawEndPossText || rawStartPossText || '').toUpperCase();

        const endPosCoord = parsePossessionYardLine(rawEndPossText, awayAbbr, homeAbbr);
        const startPosCoord = parsePossessionYardLine(rawStartPossText, awayAbbr, homeAbbr);

        const rawEndNum = lastPlay?.end?.yardLine !== undefined && lastPlay?.end?.yardLine !== null && lastPlay?.end?.yardLine !== ''
            ? Number(lastPlay.end.yardLine)
            : NaN;
        const rawStartNum = lastPlay?.start?.yardLine !== undefined && lastPlay?.start?.yardLine !== null && lastPlay?.start?.yardLine !== ''
            ? Number(lastPlay.start.yardLine)
            : NaN;

        // Detect whether raw yardLine is 0(Away)->100(Home) or inverted 0(Home)->100(Away)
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
            : (normalizeRawYard(rawEndNum) ?? (startPosCoord !== null ? clampYardLine(startPosCoord) : (normalizeRawYard(rawStartNum) ?? 50)));

        const startYardLine = startPosCoord !== null
            ? clampYardLine(startPosCoord)
            : normalizeRawYard(rawStartNum);

        // Extract yards to go (distance) for First Down line
        const isGoalToGo = /\bgoal\b/i.test(rawDownDist);
        let distance = null;
        const rawEndDist = Number(lastPlay?.end?.distance);
        const rawStartDist = Number(lastPlay?.start?.distance);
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

        return `
            <div id="live-gamecast-field-card" data-gamecast-visualizer="football" class="p-3 mb-3 rounded-xl bg-black/50 border border-white/10">
                <!-- Top Strip (2 compact rows) -->
                <div class="flex flex-col gap-1.5 mb-2.5">
                    <div class="flex items-center justify-between gap-2 flex-wrap">
                        <div class="flex items-center gap-2 min-w-0">
                            ${possLogoHtml}
                            <span class="font-mono text-[10px] font-black text-white uppercase tracking-widest whitespace-nowrap">CURRENT DRIVE</span>
                            <span class="px-1.5 py-0.5 rounded bg-white/10 border border-white/10 font-mono text-[9px] font-bold text-slate-300 uppercase tracking-wider whitespace-nowrap">${safePossAbbr}</span>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                            <span id="gamecast-down-distance-pill" class="px-2 py-0.5 rounded-md bg-cyanAccent/15 border border-cyanAccent/45 font-mono text-[10px] font-black text-cyanAccent uppercase tracking-wider whitespace-nowrap">${safeDownDist}</span>
                            <span id="gamecast-ball-on-pill" class="px-2 py-0.5 rounded-md bg-neon/10 border border-neon/40 font-mono text-[10px] font-black text-neon uppercase tracking-wider whitespace-nowrap">${safeBallOn}</span>
                        </div>
                    </div>
                    <div class="flex items-center justify-between gap-2 text-[10px] font-mono">
                        <span id="gamecast-drive-summary" class="text-slate-400 truncate">${safeDriveDesc}</span>
                        <span class="text-[9px] text-slate-500 uppercase tracking-widest whitespace-nowrap shrink-0">${dirLabel}</span>
                    </div>
                </div>

                <!-- Compact Responsive Inline SVG Field (0-100 Yard Scale) -->
                <svg id="gamecast-field-svg" viewBox="0 0 1000 170" role="img" aria-label="Live football field showing ${safePossAbbr} at ${safeBallOn}, ${safeDownDist}" class="w-full h-auto rounded-lg overflow-hidden border border-white/10 block bg-[#0c1219]">
                    <!-- Dark Slate Turf Base -->
                    <rect x="0" y="0" width="1000" height="170" fill="#0c1219" />
                    ${turfBandsSvg}

                    <!-- Left Endzone (Away: 0-100) -->
                    <rect x="0" y="0" width="100" height="170" fill="#090e15" />
                    <rect x="0" y="0" width="100" height="170" fill="${drive.awayColor}" fill-opacity="0.38" />
                    <text x="50" y="85" text-anchor="middle" dominant-baseline="central" transform="rotate(-90 50 85)" fill="#ffffff" fill-opacity="0.88" font-family="Oswald, Montserrat, sans-serif" font-size="26" font-weight="900" letter-spacing="4">${safeAwayAbbr}</text>

                    <!-- Right Endzone (Home: 900-1000) -->
                    <rect x="900" y="0" width="100" height="170" fill="#090e15" />
                    <rect x="900" y="0" width="100" height="170" fill="${drive.homeColor}" fill-opacity="0.38" />
                    <text x="950" y="85" text-anchor="middle" dominant-baseline="central" transform="rotate(90 950 85)" fill="#ffffff" fill-opacity="0.88" font-family="Oswald, Montserrat, sans-serif" font-size="26" font-weight="900" letter-spacing="4">${safeHomeAbbr}</text>

                    <!-- Yard Lines & Goal Lines -->
                    ${yardLinesSvg}
                    <line x1="100" y1="0" x2="100" y2="170" stroke="#ffffff" stroke-opacity="0.32" stroke-width="2.5" />
                    <line x1="900" y1="0" x2="900" y2="170" stroke="#ffffff" stroke-opacity="0.32" stroke-width="2.5" />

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
        `;
    }

    /**
     * Combine optional live football Gamecast visualizer above Play-by-Play feed,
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
        buildBetSidesForGame,
        hasBridgeOddsData,
        computeTelemetryBadgeState,
        renderOddsProviderLogoPill,
        isFootballGame,
        normalizeTeamHexColor,
        parsePossessionYardLine,
        extractFootballDriveTelemetry,
        renderFootballGamecastVisualizer,
        combinePlayByPlayWithGamecast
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
        oddsFormat: 'american', // 'american' | 'implied'
        searchQuery: '',
        isLoading: true,
        lastUpdatedMs: 0,
        pollTimer: null,
        modalGame: null,
        modalSides: [],
        modalSelectedSideIdx: 0
    };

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
        if (!isSilent && state.games.length === 0) {
            state.isLoading = true;
            renderBridgeBoard();
        }

        const results = await Promise.allSettled(
            BRIDGE_LEAGUES.map(async (lg) => {
                const url = `https://site.api.espn.com/apis/site/v2/sports/${lg.path}/scoreboard`;
                const res = await fetch(url);
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const json = await res.json();
                return { leagueConfig: lg, events: Array.isArray(json.events) ? json.events : [] };
            })
        );

        const nowMs = Date.now();
        const parsed = [];
        const leagueCounts = new Map();

        results.forEach(item => {
            if (item.status !== 'fulfilled' || !item.value) return;
            const { leagueConfig, events } = item.value;
            events.forEach(ev => {
                const game = parseScoreboardEvent(ev, leagueConfig, nowMs);
                if (!game) return;
                parsed.push(game);
                leagueCounts.set(leagueConfig.id, (leagueCounts.get(leagueConfig.id) || 0) + 1);
            });
        });

        const sorted = sortBridgeGames(parsed);
        state.games = sorted;
        state.gamesById = new Map(sorted.map(g => [g.id, g]));
        state.activeLeagues = BRIDGE_LEAGUES
            .filter(lg => (leagueCounts.get(lg.id) || 0) > 0)
            .map(lg => ({ id: lg.id, label: lg.label, count: leagueCounts.get(lg.id) || 0 }));

        // Preserve user's selected league if it is still active; otherwise fall back to 'all'
        if (state.selectedLeague !== 'all' && !leagueCounts.has(state.selectedLeague)) {
            state.selectedLeague = 'all';
        }

        state.isLoading = false;
        state.lastUpdatedMs = nowMs;

        syncLeagueDropdownOptions();
        updateLiveSyncPill();
        renderBridgeBoard();
        updateBridgeBottomTicker();
    }

    function syncLeagueDropdownOptions() {
        const selectEl = document.getElementById('bridge-league-filter');
        if (!selectEl) return;

        let html = `<option value="all">ALL SPORTS</option>`;
        state.activeLeagues.forEach(lg => {
            const selectedAttr = state.selectedLeague === lg.id ? 'selected' : '';
            html += `<option value="${escapeBridgeHtml(lg.id)}" ${selectedAttr}>${escapeBridgeHtml(lg.label)} (${lg.count})</option>`;
        });
        selectEl.innerHTML = html;
        selectEl.value = state.selectedLeague;
    }

    function updateLiveSyncPill() {
        const pillEl = document.getElementById('bridge-sync-pill');
        const dotEl = document.getElementById('bridge-sync-dot');
        const textEl = document.getElementById('bridge-sync-text');
        const liveCountEl = document.getElementById('bridge-live-only-count');
        const liveCount = state.games.filter(g => g.isLive).length;
        const badgeState = computeTelemetryBadgeState(state.games, state.isLoading);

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

    function updateBridgeBottomTicker() {
        if (typeof window.currentActiveTab !== 'undefined' && window.currentActiveTab && window.currentActiveTab !== 'live-bridge') {
            return;
        }
        const wrapper = document.getElementById('global-ticker-wrapper');
        const container = document.getElementById('ticker-container');
        if (!wrapper || !container || state.games.length === 0) return;

        wrapper.classList.remove('hidden');
        const items = state.games.slice(0, 14).map(game => {
            const statusChip = game.isLive
                ? `<span class="text-redAccent font-black">LIVE</span>`
                : `<span class="text-cyanAccent">${escapeBridgeHtml(game.state === 'post' ? 'FINAL' : formatPreGameTime(game.startTimeMs, game.statusShort))}</span>`;
            const spreadPart = game.odds?.details ? `<span class="text-slate-500">|</span> <span class="text-neon">${escapeBridgeHtml(game.odds.details)}</span>` : '';
            const totalPart = game.odds?.overUnder !== null ? `<span class="text-slate-500">|</span> <span class="text-slate-300">O/U ${escapeBridgeHtml(String(game.odds.overUnder))}</span>` : '';
            return `<div class="inline-flex items-center gap-2.5 px-6 font-mono text-xs uppercase tracking-widest whitespace-nowrap shrink-0">
                <span class="px-1.5 py-0.5 rounded bg-white/10 text-neon text-[9px] font-black">${escapeBridgeHtml(game.leagueLabel)}</span>
                <span class="text-white font-bold">${escapeBridgeHtml(game.away.abbr)} ${escapeBridgeHtml(game.away.score)} @ ${escapeBridgeHtml(game.home.abbr)} ${escapeBridgeHtml(game.home.score)}</span>
                <span class="text-slate-500">|</span>
                ${statusChip}
                ${spreadPart}
                ${totalPart}
            </div>`;
        });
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
                <span class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-slate-400 font-mono text-[9px] font-bold uppercase tracking-widest">
                    ${escapeBridgeHtml(game.statusShort || 'FINAL')}
                </span>
            `;
        }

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

        return `
            <article
                data-bridge-game-id="${safeId}"
                onclick="openBridgeGameIntel('${safeId}')"
                class="group bg-white/5 hover:bg-white/[0.08] backdrop-blur-md border ${cardBorderClasses} rounded-2xl p-4 transition-all duration-200 shadow-xl hover:shadow-[0_0_25px_rgba(57,255,20,0.08)] cursor-pointer flex flex-col justify-between gap-3.5 relative overflow-hidden"
            >
                <!-- Header: League Badge + Status Badge -->
                <div class="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                    <div class="flex items-center gap-2 min-w-0">
                        ${leagueBadge}
                    </div>
                    ${statusBadge}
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
                <div class="pt-3 border-t border-white/10 space-y-2.5">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        ${spreadPill}
                        ${totalPill}
                        ${providerPill}
                    </div>

                    <div class="grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            onclick="event.stopPropagation(); openBridgeLogPlayModal('${safeId}');"
                            class="py-2 px-2.5 rounded-xl bg-neon/10 hover:bg-neon text-neon hover:text-background border border-neon/40 font-mono text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer text-center shadow-[0_0_12px_rgba(57,255,20,0.08)]"
                        >
                            [ + LOG PLAY ]
                        </button>
                        <button
                            type="button"
                            onclick="event.stopPropagation(); triggerBridgeAskAI('${safeId}');"
                            class="py-2 px-2.5 rounded-xl bg-cyanAccent/15 hover:bg-cyanAccent text-cyanAccent hover:text-background border border-cyanAccent/40 font-mono text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer text-center shadow-[0_0_12px_rgba(6,182,212,0.1)]"
                        >
                            [ ASK AI ]
                        </button>
                    </div>
                </div>
            </article>
        `;
    }

    function renderBridgeBoard() {
        const gridEl = document.getElementById('live-bridge-grid');
        if (!gridEl) return;

        if (state.isLoading && state.games.length === 0) {
            gridEl.innerHTML = `
                <div class="col-span-full text-center py-20 bg-white/5 border border-white/10 rounded-2xl">
                    <div class="inline-block w-10 h-10 border-4 border-white/10 border-t-neon rounded-full animate-spin mb-5"></div>
                    <p class="font-mono font-bold text-neon text-xs uppercase tracking-widest animate-pulse">Synchronizing Multi-League Live Scoreboard...</p>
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
                    : 'NO ACTIVE GAMES IN CURRENT SLATE WINDOW.';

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
        state.selectedLeague = leagueId || 'all';
        renderBridgeBoard();
    };

    window.toggleBridgeLiveOnly = function () {
        state.liveOnly = !state.liveOnly;
        const btn = document.getElementById('bridge-live-only-btn');
        if (btn) {
            if (state.liveOnly) {
                btn.className = 'px-3.5 py-2 rounded-full font-mono text-[10px] font-black uppercase tracking-widest border transition-all cursor-pointer flex items-center gap-2 bg-redAccent/20 text-redAccent border-redAccent/60 shadow-[0_0_14px_rgba(239,68,68,0.25)]';
            } else {
                btn.className = 'px-3.5 py-2 rounded-full font-mono text-[10px] font-bold uppercase tracking-widest border transition-all cursor-pointer flex items-center gap-2 bg-black/60 text-slate-300 border-white/15 hover:border-white/35 hover:text-white';
            }
        }
        renderBridgeBoard();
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
        const liveBtn = document.getElementById('bridge-live-only-btn');
        if (liveBtn) {
            liveBtn.className = 'px-3.5 py-2 rounded-full font-mono text-[10px] font-bold uppercase tracking-widest border transition-all cursor-pointer flex items-center gap-2 bg-black/60 text-slate-300 border-white/15 hover:border-white/35 hover:text-white';
        }
        renderBridgeBoard();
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

    // =========================================================================
    // 4. WHITE-LABELED GAME INTEL MODAL (WITH [ + LOG PLAY ] & [ ASK AI ])
    // =========================================================================

    window.openBridgeGameIntel = async function (gameId) {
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
        window._activeGameModalTab = 'overview';
        window._gameModalSessionToken = (window._gameModalSessionToken || 0) + 1;
        const sessionToken = window._gameModalSessionToken;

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

            const overviewHtml = (linescoreHtml || statsAndLeadersGrid)
                ? `${linescoreHtml}${statsAndLeadersGrid}`
                : `<div class="bg-black/50 border border-white/10 rounded-2xl p-5 text-center font-mono text-xs text-slate-400 mb-5">Team telemetry and top performers will populate automatically once game data is active.</div>`;

            const rawPlayByPlayHtml = helpers
                ? helpers.renderPlayByPlaySection(summaryData, game.sportSlug, statusState, escapeBridgeHtml)
                : '';
            const footballGamecastHtml = renderFootballGamecastVisualizer(summaryData, game, statusState);
            const playByPlayHtml = combinePlayByPlayWithGamecast(footballGamecastHtml, rawPlayByPlayHtml);

            const winProbAndInjuriesHtml = helpers
                ? helpers.renderWinProbAndInjuriesSection(summaryData, game.away.abbr, game.home.abbr, game.away.displayName, game.home.displayName, escapeBridgeHtml)
                : '';

            return {
                statusState,
                isLive,
                statusDetail,
                venueName,
                venueCity,
                broadcast,
                awayScore,
                homeScore,
                overviewHtml,
                playByPlayHtml,
                winProbAndInjuriesHtml
            };
        };

        let summaryData = null;
        try {
            const res = await fetch(summaryUrl);
            if (res.ok) summaryData = await res.json();
        } catch (err) {
            // Fall back cleanly to scoreboard snapshot data
        }

        if (window._gameModalSessionToken !== sessionToken) return;

        const initial = buildBridgeGamecastSections(summaryData);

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
                    <button type="button" onclick="closeESPNGameModal()" aria-label="Close Game Intel" class="p-1.5 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer shrink-0">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                    </button>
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

                <!-- Action Footer: + Log Play, Ask AI, Close -->
                <div class="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-white/10 relative z-10">
                    <button
                        type="button"
                        onclick="closeESPNGameModal(); setTimeout(() => openBridgeLogPlayModal('${safeId}'), 260);"
                        class="w-full sm:w-auto px-5 py-3 rounded-xl bg-neon/15 hover:bg-neon text-neon hover:text-background border border-neon/50 font-heading font-black text-xs uppercase tracking-widest shadow-[0_0_20px_rgba(57,255,20,0.18)] transition-all cursor-pointer text-center"
                    >
                        [ + LOG PLAY ]
                    </button>
                    <button
                        type="button"
                        onclick="closeESPNGameModal(); triggerBridgeAskAI('${safeId}');"
                        class="w-full sm:w-auto flex-1 py-3 px-5 rounded-xl bg-gradient-to-r from-cyanAccent/20 via-neon/15 to-brand/20 hover:from-cyanAccent/35 hover:to-neon/30 border border-cyanAccent/50 text-white font-heading font-black text-xs uppercase tracking-widest shadow-[0_0_20px_rgba(6,182,212,0.2)] transition-all cursor-pointer text-center"
                    >
                        [ ⚡ Ask AI to Analyze Matchup ]
                    </button>
                    <button type="button" onclick="closeESPNGameModal()" class="w-full sm:w-auto px-6 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-mono text-xs font-bold uppercase tracking-widest transition-all cursor-pointer">
                        Close
                    </button>
                </div>
            </div>
        `;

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
                        pbpPanel.innerHTML = refreshed.playByPlayHtml;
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

    function initLiveBridge() {
        const bridgeView = document.getElementById('view-live-bridge');
        if (!bridgeView) return;

        ensureBridgeLogModalExists();
        fetchBridgeScoreboards(false);

        if (state.pollTimer) clearInterval(state.pollTimer);
        state.pollTimer = setInterval(() => {
            fetchBridgeScoreboards(true);
        }, POLL_INTERVAL_MS);
    }

    window.renderBridgeBoard = renderBridgeBoard;
    window.refreshLiveBridge = () => fetchBridgeScoreboards(false);
    window.LiveBridgeEngine = bridgeExports;

    document.addEventListener('DOMContentLoaded', initLiveBridge);
})(typeof window !== 'undefined' ? window : globalThis);
