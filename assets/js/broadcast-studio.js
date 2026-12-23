// assets/js/broadcast-studio.js
// Terminal Software — Reusable Terminal A.I. Broadcast Studio Modal
// Supports Live Sports, Front Office Team Dossiers, Crypto Radar, and Prediction Markets (Polymarket).

(function (globalScope) {
    'use strict';

    const PREVIEW_LIMIT_SECONDS = 12;
    const DEFAULT_DURATION_SECONDS = 48;
    const CACHE_TTL_MS_VOLATILE = 6 * 60 * 60 * 1000;
    const STUDIO_GENERATION_STAGES = [
        { delayMs: 0, pct: 22, text: 'Pulling Front Office Dossiers & Live Lines...' },
        { delayMs: 2500, pct: 48, text: 'Drafting Marcus & Tony Broadcast Script...' },
        { delayMs: 6000, pct: 76, text: 'Mastering Multi-Speaker Studio Audio...' },
        { delayMs: 10500, pct: 94, text: 'Finalizing Broadcast Stream...' }
    ];
    const QUOTA_API_ENDPOINT = 'https://api.terminalsoftware.online/quota';
    const STUDIO_API_ENDPOINT = 'https://api.terminalsoftware.online/studio-briefing';
    const FRONT_OFFICE_LEAGUES = new Set(['nba', 'nfl', 'nhl']);
    const STUDIO_SUBDIRS = [
        '/gridiron/', '/hardwood/', '/baseball/', '/hockey/', '/nascar/',
        '/sportsbook/', '/poker/', '/blackjack/', '/solitaire/', '/freecell/',
        '/lastcard/', '/sudoku/', '/Terminal_Tetris/', '/chess/', '/checkers/',
        '/yatzy/', '/shut-the-box/', '/tutorials/', '/nba/'
    ];

    // =========================================================================
    // 1. PURE HELPERS (TESTABLE VIA node:test)
    // =========================================================================

    function escapeStudioHtml(unsafe) {
        if (unsafe === null || unsafe === undefined) return '';
        return String(unsafe)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function formatStudioTime(secondsInput) {
        const total = Math.max(0, Math.floor(Number(secondsInput) || 0));
        const mins = Math.floor(total / 60);
        const secs = total % 60;
        return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }

    function formatCompactMetricUsd(val) {
        if (val === null || val === undefined || val === '') return 'N/A';
        if (typeof val === 'string' && /^\$/.test(val.trim())) return val.trim();
        const num = Number(String(val).replace(/[^0-9.-]/g, ''));
        if (!Number.isFinite(num)) return String(val);
        if (num >= 1e9) return `$${(num / 1e9).toFixed(2)}B`;
        if (num >= 1e6) return `$${(num / 1e6).toFixed(2)}M`;
        if (num >= 1e3) return `$${(num / 1e3).toFixed(1)}K`;
        return `$${num.toFixed(2)}`;
    }

    function parseAmericanOddsNum(raw) {
        if (raw === null || raw === undefined || raw === '') return null;
        const cleaned = String(raw).trim().toUpperCase();
        if (cleaned === 'EVEN' || cleaned === 'PK' || cleaned === 'PICK') return 100;
        const n = parseInt(cleaned.replace(/[^0-9+-]/g, ''), 10);
        if (!Number.isFinite(n) || n === 0) return null;
        return n;
    }

    function impliedProbPct(americanOdds) {
        const odds = parseAmericanOddsNum(americanOdds);
        if (odds === null) return null;
        const p = odds < 0
            ? (Math.abs(odds) / (Math.abs(odds) + 100)) * 100
            : (100 / (odds + 100)) * 100;
        return Number(p.toFixed(1));
    }

    function parseStudioJsonArray(val) {
        if (Array.isArray(val)) return val;
        if (typeof val === 'string' && val.trim()) {
            try {
                const parsed = JSON.parse(val);
                return Array.isArray(parsed) ? parsed : null;
            } catch (_e) {
                return null;
            }
        }
        return null;
    }

    function normalizeVertical(rawVertical, leagueId, category) {
        const v = String(rawVertical || '').trim().toLowerCase();
        if (v === 'front_office' || v === 'front-office' || v === 'frontoffice') return 'front_office';
        if (v === 'crypto' || v === 'crypto_radar') return 'crypto';
        if (v === 'predictions' || v === 'prediction' || v === 'polymarket' || v === 'prediction_markets') return 'predictions';
        if (v === 'sports') return 'sports';

        const lg = String(leagueId || '').trim().toLowerCase();
        const cat = String(category || '').trim().toLowerCase();
        if (lg === 'crypto' || cat === 'crypto') return 'crypto';
        if (lg === 'polymarket' || lg === 'predictions' || lg === 'prediction' || cat === 'predictions' || cat === 'prediction') return 'predictions';
        if (cat === 'front_office' || cat === 'front-office') return 'front_office';
        return 'sports';
    }

    function isStudioBriefingStale(sbRow, vertical, nowMs) {
        const normV = normalizeVertical(vertical);
        if (normV !== 'crypto' && normV !== 'predictions') return false;
        const tsRaw = sbRow && (sbRow.updated_at || sbRow.created_at);
        if (!tsRaw) return false;
        const tsMs = Date.parse(tsRaw);
        if (!Number.isFinite(tsMs)) return false;
        const currentMs = Number.isFinite(nowMs) ? nowMs : Date.now();
        return (currentMs - tsMs) > CACHE_TTL_MS_VOLATILE;
    }

    function normalizeStudioPayload(rawPayload) {
        const p = rawPayload && typeof rawPayload === 'object' ? rawPayload : {};
        const context = (p.context && typeof p.context === 'object' && !Array.isArray(p.context)) ? { ...p.context } : {};
        const leagueRaw = String(p.leagueId || p.league || p.leagueLabel || '').trim().toLowerCase();
        let leagueId = leagueRaw;
        if (leagueRaw === 'basketball/nba') leagueId = 'nba';
        if (leagueRaw === 'football/nfl') leagueId = 'nfl';
        if (leagueRaw === 'hockey/nhl') leagueId = 'nhl';

        const vertical = normalizeVertical(p.vertical, leagueId, p.category);
        const leagueLabel = String(
            p.leagueLabel ||
            (vertical === 'crypto' ? 'CRYPTO' : (vertical === 'predictions' ? 'POLYMARKET' : (leagueId ? leagueId.toUpperCase() : 'INTEL')))
        ).toUpperCase();
        const category = vertical;
        const durationSec = Math.max(15, Number(p.durationSec || p.duration_sec || p.duration || DEFAULT_DURATION_SECONDS) || DEFAULT_DURATION_SECONDS);

        const parsedDialogue = parseStudioJsonArray(p.dialogue) || parseStudioJsonArray(p.dialogue_json);
        const parsedBullets = parseStudioJsonArray(p.bullets) || parseStudioJsonArray(p.bullets_json);

        if (vertical === 'front_office') {
            const teamAbbr = String(context.team_abbr || p.team_abbr || 'TEAM').trim().toUpperCase();
            const teamName = String(p.title || context.team_name || teamAbbr);
            const record = String(context.record || p.record || '—');
            const verdict = String(context.verdict || context.verdict_tag || p.verdict || 'FRONT OFFICE').toUpperCase();
            const diffNumRaw = context.point_diff !== undefined && context.point_diff !== null ? Number(context.point_diff) : null;
            const pointDiffStr = diffNumRaw !== null && Number.isFinite(diffNumRaw)
                ? `${diffNumRaw >= 0 ? '+' : ''}${leagueId === 'nba' ? diffNumRaw.toFixed(1) : Math.round(diffNumRaw)}`
                : String(context.point_diff ?? '—');
            const diffUnit = leagueId === 'nba' ? 'NET RTG' : (leagueId === 'nhl' ? 'GOAL DIFF' : 'PT DIFF');
            const pythagVal = context.pythag_wins !== undefined && context.pythag_wins !== null && context.pythag_wins !== ''
                ? String(context.pythag_wins)
                : null;

            const defaultFoDialogue = [
                {
                    speaker: 'TONY',
                    text: `"Front Office file open on ${teamName} (${record}). Carrying a ${verdict} stamp with ${pointDiffStr} ${diffUnit}, here is how the roster profiles against market pricing."`
                },
                {
                    speaker: 'MARCUS',
                    text: `"Confirmed — our underlying ${leagueLabel} efficiency model tracks ${teamName}'s sustainability, injury leverage, and futures mispricing${pythagVal ? ` against ${pythagVal} Pythagorean wins` : ''}."`
                }
            ];

            const defaultFoBullets = [
                { label: 'VERDICT TAG', text: `${verdict} • Current Profile` },
                { label: 'TEAM RECORD', text: `${teamName} (${record})` },
                { label: diffUnit, text: `${pointDiffStr}${pythagVal ? ` • Pythag Wins: ${pythagVal}` : ''}` },
                { label: 'FRONT OFFICE', text: `${leagueLabel} Quantitative Roster & Futures Check` }
            ];

            const dialogue = parsedDialogue && parsedDialogue.length > 0 ? parsedDialogue : defaultFoDialogue;
            const bullets = parsedBullets && parsedBullets.length > 0
                ? parsedBullets.slice(0, 4).map((b, i) => typeof b === 'string'
                    ? { label: `INTEL ${i + 1}`, text: b }
                    : { label: b.label || `INTEL ${i + 1}`, text: b.text || '' })
                : defaultFoBullets;

            return {
                event_id: String(p.event_id || p.id || `fo_${leagueId || 'nba'}_${teamAbbr.toLowerCase()}`),
                vertical: 'front_office',
                category: 'front_office',
                league: String(p.league || leagueId || '').toUpperCase(),
                leagueId,
                leagueLabel,
                context: {
                    ...context,
                    team_abbr: teamAbbr,
                    team_name: teamName,
                    logo: context.logo || p.logo || '',
                    record,
                    verdict,
                    point_diff: context.point_diff ?? pointDiffStr,
                    point_diff_formatted: pointDiffStr,
                    diff_unit: diffUnit,
                    pythag_wins: pythagVal
                },
                title: teamName,
                subtitle: p.subtitle || `${leagueLabel} FRONT OFFICE INTEL // STUDIO DESK`,
                home_team: teamName,
                away_team: '',
                spread: '',
                total: '',
                away: { abbr: teamAbbr, shortName: teamName, displayName: teamName, logo: context.logo || p.logo || '', score: record, record, moneyline: null },
                home: { abbr: teamAbbr, shortName: teamName, displayName: teamName, logo: context.logo || p.logo || '', score: record, record, moneyline: null },
                isLive: false,
                state: 'pre',
                statusShort: verdict,
                statusText: `${record} • ${verdict}`,
                spreadText: `${diffUnit}: ${pointDiffStr}`,
                overUnder: null,
                impliedProb: { awayPct: null, homePct: null, summary: `${teamName} (${record}) • ${pointDiffStr} ${diffUnit}` },
                verdictBadge: verdict,
                broadcast: '',
                venue: '',
                audioUrl: p.audioUrl || p.audio_url || '',
                durationSec,
                dialogue,
                bullets,
                frontOfficeSupported: false,
                frontOfficeRoute: null,
                aiPrompt: p.aiPrompt || '',
                _rawPayload: p
            };
        }

        if (vertical === 'crypto') {
            const symbol = String(context.symbol || p.symbol || 'CRYPTO').trim().toUpperCase();
            const title = String(p.title || `${symbol} (${symbol})`);
            const priceStr = context.price !== undefined && context.price !== null ? String(context.price).replace(/^\$/, '') : '0.00';
            const chgNum = context.change_24h !== undefined && context.change_24h !== null && !isNaN(Number(context.change_24h))
                ? Number(context.change_24h)
                : null;
            const chgText = chgNum !== null ? `${chgNum >= 0 ? '+' : ''}${chgNum.toFixed(2)}%` : '0.00%';
            const adxNum = context.adx !== undefined && context.adx !== null && !isNaN(Number(context.adx))
                ? Number(context.adx)
                : null;
            const adxText = adxNum !== null ? adxNum.toFixed(1) : 'N/A';
            const volFormatted = formatCompactMetricUsd(context.volume_24h);

            const defaultCryptoDialogue = [
                {
                    speaker: 'TONY',
                    text: `"Checking Crypto Radar on ${title} trading at $${priceStr} (${chgText} over 24H). Momentum traders are watching key liquidity shelves around this level."`
                },
                {
                    speaker: 'MARCUS',
                    text: `"Our ADX trend gauge currently prints ${adxText} with 24H turnover at ${volFormatted}. Wait for confirmed volume expansion before sizing directional leverage."`
                }
            ];

            const defaultCryptoBullets = [
                { label: 'MARK PRICE', text: `$${priceStr} (${chgText} 24H)` },
                { label: 'ADX TREND', text: `ADX ${adxText}${adxNum !== null ? (adxNum >= 25 ? ' • Active Trend Regime' : ' • Consolidation / Chop') : ''}` },
                { label: '24H VOLUME', text: `${volFormatted} liquidity turnover` },
                { label: 'RADAR VERDICT', text: chgNum !== null && chgNum >= 0 ? `${symbol} Positive 24H Momentum Flow` : `${symbol} Defensive Support Watch` }
            ];

            const dialogue = parsedDialogue && parsedDialogue.length > 0 ? parsedDialogue : defaultCryptoDialogue;
            const bullets = parsedBullets && parsedBullets.length > 0
                ? parsedBullets.slice(0, 4).map((b, i) => typeof b === 'string'
                    ? { label: `INTEL ${i + 1}`, text: b }
                    : { label: b.label || `INTEL ${i + 1}`, text: b.text || '' })
                : defaultCryptoBullets;

            return {
                event_id: String(p.event_id || p.id || `crypto_${symbol.toLowerCase()}`),
                vertical: 'crypto',
                category: 'crypto',
                league: 'CRYPTO',
                leagueId: 'crypto',
                leagueLabel: 'CRYPTO',
                context: {
                    ...context,
                    symbol,
                    price: priceStr,
                    change_24h: chgNum,
                    change_24h_text: chgText,
                    adx: adxNum,
                    adx_text: adxText,
                    volume_24h: context.volume_24h ?? null,
                    volume_formatted: volFormatted
                },
                title,
                subtitle: p.subtitle || 'CRYPTO RADAR BRIEFING // STUDIO DESK',
                home_team: title,
                away_team: symbol,
                spread: `${chgText} (24H)`,
                total: `ADX ${adxText}`,
                away: { abbr: symbol, shortName: symbol, displayName: title, logo: '', score: `$${priceStr}`, record: chgText, moneyline: null },
                home: { abbr: symbol, shortName: symbol, displayName: title, logo: '', score: `$${priceStr}`, record: chgText, moneyline: null },
                isLive: true,
                state: 'in',
                statusShort: `ADX ${adxText}`,
                statusText: `$${priceStr} • ${chgText} 24H • ADX ${adxText}`,
                spreadText: `24H ${chgText}`,
                overUnder: null,
                impliedProb: { awayPct: null, homePct: null, summary: `${symbol} $${priceStr} • ADX ${adxText}` },
                verdictBadge: adxNum !== null && adxNum >= 25 ? 'TREND ACTIVE' : 'CONSOLIDATION',
                broadcast: '',
                venue: '',
                audioUrl: p.audioUrl || p.audio_url || '',
                durationSec,
                dialogue,
                bullets,
                frontOfficeSupported: false,
                frontOfficeRoute: null,
                aiPrompt: p.aiPrompt || '',
                _rawPayload: p
            };
        }

        if (vertical === 'predictions') {
            const question = String(context.question || p.title || 'Polymarket Event Contract');
            const yesRaw = context.yes_prob !== undefined && context.yes_prob !== null ? Number(context.yes_prob) : 50;
            const yesProb = Math.max(0, Math.min(100, Math.round(Number.isFinite(yesRaw) ? yesRaw : 50)));
            const noRaw = context.no_prob !== undefined && context.no_prob !== null ? Number(context.no_prob) : (100 - yesProb);
            const noProb = Math.max(0, Math.min(100, Math.round(Number.isFinite(noRaw) ? noRaw : (100 - yesProb))));
            const volFormatted = formatCompactMetricUsd(context.volume_24h);
            const whaleFlow = String(context.whale_flow || (Number(context.volume_24h) >= 250000 ? 'HEAVY WHALE FLOW' : 'ACTIVE ORDERBOOK')).trim();

            const defaultPredDialogue = [
                {
                    speaker: 'TONY',
                    text: `"Polymarket board check on '${question}'. Pricing sits at ${yesProb}% YES vs ${noProb}% NO with ${volFormatted} in 24H volume."`
                },
                {
                    speaker: 'MARCUS',
                    text: `"Orderbook telemetry signals ${whaleFlow}. Watch implied probability drift around headline catalysts before entering either side."`
                }
            ];

            const defaultPredBullets = [
                { label: 'MARKET SPLIT', text: `YES ${yesProb}% vs NO ${noProb}%` },
                { label: '24H VOLUME', text: `${volFormatted} traded across contract orderbooks` },
                { label: 'WHALE FLOW', text: whaleFlow },
                { label: 'CONTRACT EDGE', text: `Polymarket implied fair-value calibration` }
            ];

            const dialogue = parsedDialogue && parsedDialogue.length > 0 ? parsedDialogue : defaultPredDialogue;
            const bullets = parsedBullets && parsedBullets.length > 0
                ? parsedBullets.slice(0, 4).map((b, i) => typeof b === 'string'
                    ? { label: `INTEL ${i + 1}`, text: b }
                    : { label: b.label || `INTEL ${i + 1}`, text: b.text || '' })
                : defaultPredBullets;

            return {
                event_id: String(p.event_id || p.id || 'pred_market'),
                vertical: 'predictions',
                category: 'predictions',
                league: 'POLYMARKET',
                leagueId: 'polymarket',
                leagueLabel: 'POLYMARKET',
                context: {
                    ...context,
                    question,
                    yes_prob: yesProb,
                    no_prob: noProb,
                    volume_24h: context.volume_24h ?? null,
                    volume_formatted: volFormatted,
                    whale_flow: whaleFlow
                },
                title: question,
                subtitle: p.subtitle || 'POLYMARKET INTEL // STUDIO DESK',
                home_team: question,
                away_team: `YES ${yesProb}%`,
                spread: `YES ${yesProb}% / NO ${noProb}%`,
                total: volFormatted,
                away: { abbr: 'YES', shortName: 'YES', displayName: 'YES', logo: '', score: `${yesProb}%`, record: '', moneyline: null },
                home: { abbr: 'NO', shortName: 'NO', displayName: 'NO', logo: '', score: `${noProb}%`, record: '', moneyline: null },
                isLive: true,
                state: 'in',
                statusShort: `YES ${yesProb}% • NO ${noProb}%`,
                statusText: `YES ${yesProb}% / NO ${noProb}% • ${volFormatted} 24H VOL`,
                spreadText: `YES ${yesProb}% • NO ${noProb}%`,
                overUnder: null,
                impliedProb: { awayPct: yesProb, homePct: noProb, summary: `YES ${yesProb}% / NO ${noProb}% (${volFormatted})` },
                verdictBadge: whaleFlow,
                broadcast: '',
                venue: '',
                audioUrl: p.audioUrl || p.audio_url || '',
                durationSec,
                dialogue,
                bullets,
                frontOfficeSupported: false,
                frontOfficeRoute: null,
                aiPrompt: p.aiPrompt || '',
                _rawPayload: p
            };
        }

        const away = p.away && typeof p.away === 'object' ? p.away : {};
        const home = p.home && typeof p.home === 'object' ? p.home : {};
        const odds = p.odds && typeof p.odds === 'object' ? p.odds : {};

        const awayAbbr = String(away.abbr || p.awayAbbr || 'AWY').toUpperCase();
        const homeAbbr = String(home.abbr || p.homeAbbr || 'HME').toUpperCase();
        const awayName = away.displayName || away.shortName || p.away_team || p.awayName || awayAbbr;
        const homeName = home.displayName || home.shortName || p.home_team || p.homeName || homeAbbr;

        const stateRaw = String(p.state || p.statusState || (p.isLive ? 'in' : 'pre')).toLowerCase();
        const isLive = Boolean(p.isLive || stateRaw === 'in');
        const statusText = String(p.statusDetail || p.statusShort || p.status || (isLive ? 'LIVE IN-GAME' : 'PRE-GAME SLATE'));

        const spreadText = odds.details || p.spread || null;
        const overUnder = odds.overUnder !== undefined && odds.overUnder !== null ? odds.overUnder : (p.overUnder !== undefined ? p.overUnder : (p.total ?? null));
        const awayML = odds.awayML || away.moneyline || p.awayML || null;
        const homeML = odds.homeML || home.moneyline || p.homeML || null;

        const matchTitle = p.title || p.matchName || (awayName && homeName ? `${awayName} @ ${homeName}` : `${awayAbbr} @ ${homeAbbr}`);

        const awayProb = impliedProbPct(awayML);
        const homeProb = impliedProbPct(homeML);

        let impliedLine;
        let awayPctNum = null;
        let homePctNum = null;
        if (awayProb !== null && homeProb !== null) {
            const sum = awayProb + homeProb;
            homePctNum = Number(((homeProb / sum) * 100).toFixed(1));
            awayPctNum = Number(((awayProb / sum) * 100).toFixed(1));
            impliedLine = `${homeAbbr} ${homePctNum.toFixed(1)}% (${homeML}) | ${awayAbbr} ${awayPctNum.toFixed(1)}% (${awayML})`;
        } else if (spreadText) {
            impliedLine = `Market pricing anchored on ${spreadText}`;
        } else {
            impliedLine = `${awayAbbr} @ ${homeAbbr} • Live telemetry tracking`;
        }

        const totalLeanNum = overUnder !== null && overUnder !== '' && !isNaN(Number(overUnder))
            ? Number(overUnder)
            : null;
        const projectedTotal = totalLeanNum !== null ? (totalLeanNum - 1.5).toFixed(1) : null;
        const leanText = totalLeanNum !== null
            ? `Under ${totalLeanNum} (Projected ${projectedTotal}) • 54.1% Edge`
            : (spreadText ? `${spreadText} • Model variance check` : `${leagueLabel} Live Situational Lean`);

        const defaultDialogue = [
            {
                speaker: 'TONY',
                text: spreadText
                    ? `"${spreadText} sets a razor-thin number, and ${awayName} traveling into ${homeName} creates early-possession variance. Our simulation leans toward disciplined tempo control."`
                    : `"${awayName} vs ${homeName} is an intriguing ${leagueLabel} spot. Keep an eye on early pace and situational efficiency before firing live."`
            },
            {
                speaker: 'MARCUS',
                text: totalLeanNum !== null
                    ? `"Agreed — our telemetry flags defensive red-zone and half-court stops holding opponents under market expectation. At ${totalLeanNum}, our model shades ${projectedTotal}."`
                    : `"Agreed — adjusting for recent lineup efficiency and live market splits, wait for the optimal entry window and verify Front Office availability."`
            }
        ];

        const frontOfficeSupported = FRONT_OFFICE_LEAGUES.has(leagueId);
        const verdictBadge = String(
            p.verdictTag ||
            p.verdict_tag ||
            p.verdict ||
            (frontOfficeSupported ? `${leagueLabel} VALUE CHECK` : `${leagueLabel} QUANT SIGNAL`)
        ).toUpperCase();

        const defaultBullets = [
            { label: 'IMPLIED PROBABILITY', text: impliedLine },
            { label: 'MATCHUP EDGE', text: `${awayAbbr} efficiency split vs ${homeAbbr} home leverage` },
            { label: 'VALUE LEAN', text: leanText },
            frontOfficeSupported
                ? { label: 'FRONT OFFICE', text: `Inspect ${homeName} & ${awayName} ${leagueLabel} Dossiers` }
                : { label: 'LIVE STATUS', text: `${statusText}${p.broadcast ? ` • ${p.broadcast}` : ''}` }
        ];

        const dialogue = parsedDialogue && parsedDialogue.length > 0 ? parsedDialogue : defaultDialogue;
        const bullets = parsedBullets && parsedBullets.length > 0
            ? parsedBullets.slice(0, 4).map((b, i) => typeof b === 'string'
                ? { label: `INTEL ${i + 1}`, text: b }
                : { label: b.label || `INTEL ${i + 1}`, text: b.text || '' })
            : defaultBullets;

        const frontOfficeRoute = frontOfficeSupported ? getFrontOfficeRoute(leagueId) : null;

        return {
            event_id: String(p.event_id || p.id || `${leagueId || 'intel'}_${awayAbbr}_${homeAbbr}`),
            vertical: 'sports',
            category: 'sports',
            league: String(p.league || leagueId || '').toLowerCase(),
            leagueId,
            leagueLabel,
            context,
            home_team: String(p.home_team || homeName),
            away_team: String(p.away_team || awayName),
            spread: spreadText || '',
            total: overUnder !== null && overUnder !== undefined ? String(overUnder) : '',
            title: matchTitle,
            subtitle: p.subtitle || 'LIVE MATCHUP INTEL // STUDIO DESK',
            away: {
                abbr: awayAbbr,
                shortName: away.shortName || awayName,
                displayName: awayName,
                logo: away.logo || '',
                score: away.score !== undefined && away.score !== null ? String(away.score) : (stateRaw === 'pre' ? '—' : '0'),
                record: away.record || '',
                moneyline: awayML
            },
            home: {
                abbr: homeAbbr,
                shortName: home.shortName || homeName,
                displayName: homeName,
                logo: home.logo || '',
                score: home.score !== undefined && home.score !== null ? String(home.score) : (stateRaw === 'pre' ? '—' : '0'),
                record: home.record || '',
                moneyline: homeML
            },
            isLive,
            state: stateRaw,
            statusShort: String(p.statusShort || p.statusDetail || p.status || (isLive ? 'LIVE' : 'SCHED')),
            statusText,
            spreadText,
            overUnder,
            impliedProb: {
                awayPct: awayPctNum,
                homePct: homePctNum,
                summary: impliedLine
            },
            verdictBadge,
            broadcast: p.broadcast || '',
            venue: p.venue || '',
            audioUrl: p.audioUrl || p.audio_url || '',
            durationSec,
            dialogue,
            bullets,
            frontOfficeSupported,
            frontOfficeRoute,
            aiPrompt: p.aiPrompt || '',
            _rawPayload: p
        };
    }

    function getFrontOfficeRoute(leagueId) {
        const clean = String(leagueId || '').trim().toLowerCase();
        if (!FRONT_OFFICE_LEAGUES.has(clean)) return null;
        return `/${clean}/`;
    }

    function getBroadcastDirectorState(currentTimeSec, durationSec, dialogue) {
        const turns = Array.isArray(dialogue) && dialogue.length > 0 ? dialogue : [{ speaker: 'TONY' }, { speaker: 'MARCUS' }];
        const total = Math.max(1, Number(durationSec) || DEFAULT_DURATION_SECONDS);
        const clamped = Math.max(0, Math.min(total - 0.001, Number(currentTimeSec) || 0));
        const count = turns.length;
        const turnDuration = total / count;
        const turnIndex = Math.min(count - 1, Math.floor(clamped / turnDuration));
        const turnStart = turnIndex * turnDuration;
        const turnElapsed = Math.max(0, clamped - turnStart);
        const spk = String(turns[turnIndex]?.speaker || 'TONY').toUpperCase();
        const activeSpeaker = spk.includes('MARCUS') ? 'MARCUS' : 'TONY';

        return {
            turnIndex,
            turnCount: count,
            turnDuration,
            turnElapsed,
            activeSpeaker,
            shot: 'WIDE',
            isCutaway: false
        };
    }

    function getActiveSpeakerAtTime(currentTimeSec, durationSec, dialogue) {
        return getBroadcastDirectorState(currentTimeSec, durationSec, dialogue).activeSpeaker;
    }

    function resolveStudioAssetPrefix(pathname) {
        const p = String(pathname !== undefined ? pathname : (typeof window !== 'undefined' ? window.location.pathname : ''));
        return STUDIO_SUBDIRS.some((dir) => p.includes(dir)) ? '../' : '';
    }

    // =========================================================================
    // 2. STUDIO ENGINE & MODAL STATE
    // =========================================================================

    const studioState = {
        isOpen: false,
        payload: null,
        isPlaying: false,
        isMuted: false,
        currentTime: 0,
        duration: DEFAULT_DURATION_SECONDS,
        isOperator: false,
        userEmail: '',
        previewGateHit: false,
        isFetchingBriefing: false,
        fetchSessionId: 0,
        loaderTimers: [],
        rafId: null,
        lastTickMs: 0,
        deskImageFailed: false
    };

    function detectStripeCheckoutUrl(email) {
        if (typeof window !== 'undefined' && typeof window.buildStripeCheckoutUrl === 'function') {
            return window.buildStripeCheckoutUrl(email);
        }
        const base = 'https://buy.stripe.com/eVqbJ21EV5wj29qajg7kc02';
        const clean = typeof email === 'string' ? email.trim() : '';
        return clean
            ? `${base}?prefilled_email=${encodeURIComponent(clean)}&client_reference_id=${encodeURIComponent(clean.toLowerCase())}`
            : base;
    }

    async function refreshStudioOperatorTier() {
        let isOp = false;
        let email = '';

        try {
            if (typeof window !== 'undefined' && window.db && window.db.auth && typeof window.db.auth.getSession === 'function') {
                const { data } = await window.db.auth.getSession();
                if (data && data.session && data.session.user && data.session.user.email) {
                    email = String(data.session.user.email).trim();
                }
            }
        } catch (e) {}

        if (email) {
            try {
                const resp = await fetch(`${QUOTA_API_ENDPOINT}?email=${encodeURIComponent(email)}`, {
                    method: 'GET',
                    headers: { 'Accept': 'application/json' }
                });
                if (resp.ok) {
                    const data = await resp.json();
                    if (typeof window !== 'undefined' && window.TerminalAiBilling && typeof window.TerminalAiBilling.parseQuotaSnapshot === 'function') {
                        const parsed = window.TerminalAiBilling.parseQuotaSnapshot(data, { isSignedIn: true, email });
                        if (parsed && parsed.isOperator) isOp = true;
                    }
                    const rawTier = String(data?.plan_tier || data?.tier || data?.quota?.plan_tier || data?.quota?.tier || '').toLowerCase();
                    if (rawTier.includes('operator') || rawTier.includes('pro') || rawTier.includes('vip')) {
                        isOp = true;
                    }
                }
            } catch (e) {}

            if (!isOp) {
                try {
                    const { data: subRow } = await window.db
                        .from('ai_subscriptions')
                        .select('plan_tier, status')
                        .eq('user_email', email.toLowerCase())
                        .maybeSingle();
                    if (subRow && String(subRow.plan_tier || '').toLowerCase() === 'operator' && String(subRow.status || 'active').toLowerCase() !== 'canceled') {
                        isOp = true;
                    }
                } catch (e) {}
            }
        }

        studioState.isOperator = isOp;
        studioState.userEmail = email;
        if (isOp && studioState.previewGateHit) {
            studioState.previewGateHit = false;
        }
        syncStudioTierBanner();
    }

    function ensureStudioStyles() {
        if (typeof document === 'undefined' || document.getElementById('broadcast-studio-styles')) return;
        const style = document.createElement('style');
        style.id = 'broadcast-studio-styles';
        style.textContent = `
            .bs-camera-layer {
                transform: scale(1) translate3d(0, 0, 0);
                transform-origin: center center;
            }
            .bs-camera-wide {
                transform: scale(1) translate3d(0, 0, 0);
            }
            @keyframes bsLivePhotoSettle {
                0% { transform: scale(1.03) translate3d(0, 0, 0); }
                100% { transform: scale(1) translate3d(0, 0, 0); }
            }
            @keyframes bsVignetteLivePulse {
                0% { opacity: 0.45; box-shadow: inset 0 0 34px rgba(6, 182, 212, 0.14); }
                40% { opacity: 1; box-shadow: inset 0 0 64px rgba(6, 182, 212, 0.4); }
                100% { opacity: 0.85; box-shadow: inset 0 0 26px rgba(6, 182, 212, 0.1); }
            }
            .bs-live-photo-settle {
                animation: bsLivePhotoSettle 2.5s cubic-bezier(0.22, 1, 0.36, 1) 1 forwards;
                will-change: transform;
            }
            .bs-vignette-live-pulse {
                animation: bsVignetteLivePulse 2.5s ease-out 1 forwards;
            }
            .bs-mic-pill-active-marcus {
                border-color: rgba(6, 182, 212, 0.9) !important;
                background: rgba(6, 182, 212, 0.24) !important;
                color: #ecfeff !important;
                box-shadow: 0 0 18px rgba(6, 182, 212, 0.55), 0 0 8px rgba(57, 255, 20, 0.35);
                opacity: 1 !important;
                transform: scale(1.04);
            }
            .bs-mic-pill-active-tony {
                border-color: rgba(57, 255, 20, 0.9) !important;
                background: rgba(57, 255, 20, 0.2) !important;
                color: #f0fdf4 !important;
                box-shadow: 0 0 18px rgba(57, 255, 20, 0.5), 0 0 8px rgba(6, 182, 212, 0.3);
                opacity: 1 !important;
                transform: scale(1.04);
            }
            .bs-mic-pill-idle {
                opacity: 0.55;
                transform: scale(1);
            }
            .bs-range {
                -webkit-appearance: none;
                appearance: none;
                background: rgba(255, 255, 255, 0.14);
                height: 5px;
                border-radius: 999px;
                outline: none;
            }
            .bs-range::-webkit-slider-thumb {
                -webkit-appearance: none;
                appearance: none;
                width: 14px;
                height: 14px;
                border-radius: 999px;
                background: #ffffff;
                border: 2px solid #39FF14;
                box-shadow: 0 0 10px rgba(57, 255, 20, 0.75);
                cursor: pointer;
            }
            .bs-range::-moz-range-thumb {
                width: 14px;
                height: 14px;
                border-radius: 999px;
                background: #ffffff;
                border: 2px solid #39FF14;
                box-shadow: 0 0 10px rgba(57, 255, 20, 0.75);
                cursor: pointer;
            }
        `;
        document.head.appendChild(style);
    }

    function ensureStudioModalContainer() {
        if (typeof document === 'undefined') return null;
        ensureStudioStyles();
        let modal = document.getElementById('broadcast-studio-modal');
        if (modal) return modal;

        modal = document.createElement('div');
        modal.id = 'broadcast-studio-modal';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('aria-labelledby', 'bs-modal-heading');
        modal.className = 'fixed inset-0 z-[1050] hidden items-center justify-center bg-black/85 backdrop-blur-md p-2 sm:p-4 opacity-0 pointer-events-none transition-opacity duration-200 overflow-y-auto';

        modal.innerHTML = `
            <div id="broadcast-studio-shell" class="w-full max-w-2xl my-auto bg-[#0a0a0a]/95 border border-cyanAccent/35 rounded-3xl shadow-[0_0_80px_rgba(6,182,212,0.22)] overflow-hidden relative transform scale-95 transition-all duration-200">
                <div class="absolute -top-24 left-1/2 -translate-x-1/2 w-96 h-44 bg-neon/10 blur-3xl rounded-full pointer-events-none"></div>
                <div id="broadcast-studio-content" class="relative z-10 p-3.5 sm:p-6 max-h-[92vh] overflow-y-auto custom-scrollbar"></div>
            </div>
        `;

        modal.addEventListener('click', (e) => {
            if (e.target === modal) window.closeBroadcastStudio();
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && studioState.isOpen) {
                window.closeBroadcastStudio();
            }
        });

        document.body.appendChild(modal);
        return modal;
    }

    function buildMonitorPlayButtonHtml(durationSec) {
        const durStr = escapeStudioHtml(formatStudioTime(durationSec));
        return `
            <button
                type="button"
                id="bs-monitor-play-btn"
                onclick="window.toggleBroadcastStudioPlayback()"
                class="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md bg-black/75 hover:bg-neon/20 border border-white/25 hover:border-neon/60 text-white font-mono text-[7px] sm:text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer shadow-lg whitespace-nowrap"
            >
                <span id="bs-monitor-play-icon">▶</span>
                <span id="bs-monitor-play-label"><span class="sm:hidden">${durStr}</span><span class="hidden sm:inline">WATCH BRIEFING (${durStr})</span></span>
            </button>
        `;
    }

    function getFrontOfficeMonitorVerdictClass(verdict) {
        const v = String(verdict || '').toUpperCase();
        if (v.includes('CONTENDER')) return 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300';
        if (v.includes('VALUE')) return 'bg-cyanAccent/20 border-cyanAccent/60 text-cyanAccent';
        if (v.includes('FRAUD')) return 'bg-rose-500/20 border-rose-400/60 text-rose-300';
        return 'bg-slate-700/60 border-slate-500/50 text-slate-200';
    }

    function buildCenterMonitorHtml(payload) {
        const playBtnHtml = buildMonitorPlayButtonHtml(payload.durationSec);
        const ctx = payload.context || {};

        if (payload.vertical === 'front_office') {
            const abbr = String(ctx.team_abbr || 'TEAM').toUpperCase();
            const logoUrl = ctx.logo || '';
            const logoHtml = logoUrl
                ? `<img src="${escapeStudioHtml(logoUrl)}" alt="${escapeStudioHtml(abbr)}" class="w-5 h-5 sm:w-9 sm:h-9 object-contain drop-shadow-[0_0_10px_rgba(255,255,255,0.25)] shrink-0" onerror="this.style.display='none'; if(this.nextElementSibling) this.nextElementSibling.classList.remove('hidden');"><span class="hidden w-5 h-5 sm:w-9 sm:h-9 rounded-lg bg-white/10 border border-cyanAccent/40 flex items-center justify-center font-mono text-[8px] sm:text-xs font-black text-cyanAccent shrink-0">${escapeStudioHtml(abbr.slice(0, 3))}</span>`
                : `<span class="w-5 h-5 sm:w-9 sm:h-9 rounded-lg bg-white/10 border border-cyanAccent/40 flex items-center justify-center font-mono text-[8px] sm:text-xs font-black text-cyanAccent shrink-0">${escapeStudioHtml(abbr.slice(0, 3))}</span>`;
            const verdict = String(ctx.verdict || payload.verdictBadge || 'FRONT OFFICE').toUpperCase();
            const verdictCls = getFrontOfficeMonitorVerdictClass(verdict);
            const diffNum = Number(ctx.point_diff);
            const diffCls = Number.isFinite(diffNum)
                ? (diffNum >= 0 ? 'text-neon' : 'text-rose-400')
                : 'text-cyanAccent';
            const diffStr = ctx.point_diff_formatted || String(ctx.point_diff ?? '—');
            const diffUnit = ctx.diff_unit || 'DIFF';

            return `
                <div data-bs-monitor-vertical="front_office" class="w-full h-full flex flex-col justify-between items-center text-center px-1.5 py-1 sm:px-3 sm:py-2 bg-gradient-to-b from-[#040d18]/92 via-[#071525]/88 to-[#030912]/94 rounded-lg border border-cyanAccent/30 shadow-[inset_0_0_24px_rgba(6,182,212,0.18)] backdrop-blur-sm overflow-hidden">
                    <div class="w-full flex items-center justify-between gap-1 border-b border-white/10 pb-0.5 sm:pb-1">
                        <span class="font-mono text-[6px] sm:text-[8px] font-black text-cyanAccent uppercase tracking-wider truncate">${escapeStudioHtml(payload.leagueLabel)} FRONT OFFICE</span>
                        <span class="px-1 sm:px-1.5 py-0.2 rounded border ${verdictCls} font-mono text-[6px] sm:text-[8px] font-black uppercase tracking-wider whitespace-nowrap shrink-0">${escapeStudioHtml(verdict)}</span>
                    </div>

                    <div class="flex items-center justify-center gap-1.5 sm:gap-2.5 w-full my-auto min-w-0">
                        ${logoHtml}
                        <div class="flex flex-col items-start min-w-0 text-left">
                            <span class="font-heading font-black text-[8px] sm:text-xs text-white uppercase tracking-wide truncate max-w-full">${escapeStudioHtml(payload.title)}</span>
                            <span class="font-mono text-[7px] sm:text-[10px] font-bold text-slate-300 tabular-nums">${escapeStudioHtml(String(ctx.record || '—'))}</span>
                        </div>
                    </div>

                    <div class="w-full flex flex-col items-center gap-0.5 sm:gap-1 min-w-0">
                        <div class="flex items-center justify-center gap-1.5 font-mono text-[7px] sm:text-[9px] font-black uppercase tracking-wider max-w-full truncate">
                            <span class="${diffCls} tabular-nums">${escapeStudioHtml(diffStr)} ${escapeStudioHtml(diffUnit)}</span>
                            ${ctx.pythag_wins ? `<span class="hidden sm:inline text-slate-400">• PYTH ${escapeStudioHtml(String(ctx.pythag_wins))}W</span>` : ''}
                        </div>
                        ${playBtnHtml}
                    </div>
                </div>
            `;
        }

        if (payload.vertical === 'crypto') {
            const symbol = String(ctx.symbol || 'BTC').toUpperCase();
            const priceStr = String(ctx.price || '0.00').replace(/^\$/, '');
            const chgNum = ctx.change_24h !== null && ctx.change_24h !== undefined ? Number(ctx.change_24h) : null;
            const chgText = ctx.change_24h_text || (chgNum !== null && Number.isFinite(chgNum) ? `${chgNum >= 0 ? '+' : ''}${chgNum.toFixed(2)}%` : '0.00%');
            const isPos = chgNum === null ? true : chgNum >= 0;
            const chgBadgeCls = isPos
                ? 'bg-emerald-500/20 border-emerald-400/55 text-emerald-300'
                : 'bg-rose-500/20 border-rose-400/55 text-rose-300';
            const adxVal = ctx.adx !== null && ctx.adx !== undefined ? Number(ctx.adx) : null;
            const adxText = ctx.adx_text || (adxVal !== null && Number.isFinite(adxVal) ? adxVal.toFixed(1) : 'N/A');
            const adxCls = adxVal !== null && adxVal >= 25 ? 'text-neon' : 'text-cyanAccent';

            return `
                <div data-bs-monitor-vertical="crypto" class="w-full h-full flex flex-col justify-between items-center text-center px-1.5 py-1 sm:px-3 sm:py-2 bg-gradient-to-b from-[#040d18]/92 via-[#071525]/88 to-[#030912]/94 rounded-lg border border-cyanAccent/30 shadow-[inset_0_0_24px_rgba(6,182,212,0.18)] backdrop-blur-sm overflow-hidden">
                    <div class="w-full flex items-center justify-between gap-1 border-b border-white/10 pb-0.5 sm:pb-1">
                        <span class="font-mono text-[6px] sm:text-[9px] font-black text-amber-300 uppercase tracking-wider truncate">
                            <span class="sm:hidden">${escapeStudioHtml(symbol)}</span>
                            <span class="hidden sm:inline">${escapeStudioHtml(payload.title)}</span>
                        </span>
                        <span class="px-1 sm:px-1.5 py-0.2 rounded border ${chgBadgeCls} font-mono text-[6px] sm:text-[8px] font-black tabular-nums whitespace-nowrap shrink-0">${escapeStudioHtml(chgText)}</span>
                    </div>

                    <div class="flex flex-col items-center justify-center w-full my-auto min-w-0">
                        <div class="font-impact text-xs sm:text-xl font-black text-white tabular-nums tracking-wide truncate max-w-full">$${escapeStudioHtml(priceStr)}</div>
                        <div class="font-mono text-[7px] sm:text-[9px] font-black ${adxCls} uppercase tracking-wider mt-0.5">ADX TREND ${escapeStudioHtml(adxText)}</div>
                    </div>

                    <div class="w-full flex flex-col items-center gap-0.5 sm:gap-1 min-w-0">
                        ${ctx.volume_formatted && ctx.volume_formatted !== 'N/A' ? `<div class="hidden sm:block font-mono text-[8px] text-slate-300 uppercase tracking-wider truncate max-w-full">24H VOL ${escapeStudioHtml(ctx.volume_formatted)}</div>` : ''}
                        ${playBtnHtml}
                    </div>
                </div>
            `;
        }

        if (payload.vertical === 'predictions') {
            const question = String(ctx.question || payload.title || 'Polymarket Event');
            const yesProb = Math.max(0, Math.min(100, Math.round(Number(ctx.yes_prob ?? 50) || 0)));
            const noProb = Math.max(0, Math.min(100, Math.round(Number(ctx.no_prob ?? (100 - yesProb)) || 0)));
            const volStr = ctx.volume_formatted || 'ACTIVE';
            const whaleStr = ctx.whale_flow ? String(ctx.whale_flow) : 'POLYMARKET';

            return `
                <div data-bs-monitor-vertical="predictions" class="w-full h-full flex flex-col justify-between items-center text-center px-1.5 py-1 sm:px-3 sm:py-2 bg-gradient-to-b from-[#040d18]/92 via-[#071525]/88 to-[#030912]/94 rounded-lg border border-purpleAccent/40 shadow-[inset_0_0_24px_rgba(168,85,247,0.18)] backdrop-blur-sm overflow-hidden">
                    <div class="w-full flex items-center justify-between gap-1 border-b border-white/10 pb-0.5 sm:pb-1">
                        <span class="font-mono text-[6px] sm:text-[8px] font-black text-purple-300 uppercase tracking-wider truncate">POLYMARKET</span>
                        <span class="hidden sm:inline font-mono text-[7px] font-bold text-cyanAccent uppercase tracking-wider truncate max-w-[60%]">${escapeStudioHtml(whaleStr)}</span>
                    </div>

                    <div class="w-full flex flex-col items-center justify-center gap-1 my-auto min-w-0">
                        <div class="font-heading font-bold text-[7px] sm:text-[10px] text-white leading-tight line-clamp-2 w-full">${escapeStudioHtml(question)}</div>
                        <div class="w-full space-y-0.5">
                            <div class="flex items-center justify-between font-mono text-[6px] sm:text-[8px] font-black tabular-nums">
                                <span class="text-neon">YES ${yesProb}%</span>
                                <span class="text-rose-400">NO ${noProb}%</span>
                            </div>
                            <div class="w-full h-1.5 sm:h-2 rounded-full bg-rose-500/35 overflow-hidden flex border border-white/15">
                                <div class="h-full bg-gradient-to-r from-emerald-500 to-neon" style="width: ${yesProb}%"></div>
                                <div class="h-full bg-gradient-to-r from-purpleAccent to-rose-500" style="width: ${noProb}%"></div>
                            </div>
                        </div>
                    </div>

                    <div class="w-full flex flex-col items-center gap-0.5 sm:gap-1 min-w-0">
                        <div class="hidden sm:block font-mono text-[8px] text-slate-300 uppercase tracking-wider truncate max-w-full">24H VOL ${escapeStudioHtml(volStr)}</div>
                        ${playBtnHtml}
                    </div>
                </div>
            `;
        }

        const awayLogoHtml = payload.away.logo
            ? `<img src="${escapeStudioHtml(payload.away.logo)}" alt="${escapeStudioHtml(payload.away.abbr)}" class="w-5 h-5 sm:w-9 sm:h-9 object-contain drop-shadow-[0_0_10px_rgba(255,255,255,0.25)] shrink-0" onerror="this.style.display='none'">`
            : `<span class="w-5 h-5 sm:w-9 sm:h-9 rounded-full bg-white/10 border border-white/20 flex items-center justify-center font-mono text-[8px] sm:text-xs font-black text-cyanAccent shrink-0">${escapeStudioHtml(payload.away.abbr.slice(0, 3))}</span>`;

        const homeLogoHtml = payload.home.logo
            ? `<img src="${escapeStudioHtml(payload.home.logo)}" alt="${escapeStudioHtml(payload.home.abbr)}" class="w-5 h-5 sm:w-9 sm:h-9 object-contain drop-shadow-[0_0_10px_rgba(255,255,255,0.25)] shrink-0" onerror="this.style.display='none'">`
            : `<span class="w-5 h-5 sm:w-9 sm:h-9 rounded-full bg-white/10 border border-white/20 flex items-center justify-center font-mono text-[8px] sm:text-xs font-black text-neon shrink-0">${escapeStudioHtml(payload.home.abbr.slice(0, 3))}</span>`;

        const scoreOrVs = payload.state === 'pre'
            ? `<span class="font-mono text-[8px] sm:text-xs font-black text-cyanAccent px-1.5 py-0.5 rounded bg-cyanAccent/15 border border-cyanAccent/35 whitespace-nowrap">VS</span>`
            : `<span class="font-impact text-xs sm:text-xl font-black text-white tabular-nums tracking-wide whitespace-nowrap">${escapeStudioHtml(payload.away.score)} - ${escapeStudioHtml(payload.home.score)}</span>`;

        const shortTitle = `${payload.away.abbr} @ ${payload.home.abbr}`;
        const compactStatus = payload.statusShort || payload.statusText;
        const linesSummary = [
            payload.spreadText ? escapeStudioHtml(payload.spreadText) : null,
            payload.overUnder !== null && payload.overUnder !== '' ? `O/U ${escapeStudioHtml(String(payload.overUnder))}` : null
        ].filter(Boolean).join(' • ');

        return `
            <div data-bs-monitor-vertical="sports" class="w-full h-full flex flex-col justify-between items-center text-center px-1.5 py-1 sm:px-3 sm:py-2 bg-gradient-to-b from-[#040d18]/92 via-[#071525]/88 to-[#030912]/94 rounded-lg border border-cyanAccent/30 shadow-[inset_0_0_24px_rgba(6,182,212,0.18)] backdrop-blur-sm overflow-hidden">
                <div class="w-full flex items-center justify-center gap-1 border-b border-white/10 pb-0.5 sm:pb-1">
                    <span class="font-mono text-[7px] sm:text-[9px] font-black text-amber-300 uppercase tracking-wider truncate">
                        <span class="sm:hidden">${escapeStudioHtml(shortTitle)}</span>
                        <span class="hidden sm:inline">${escapeStudioHtml(payload.title)}</span>
                    </span>
                </div>

                <div class="grid grid-cols-3 items-center gap-1 sm:gap-2 w-full my-auto">
                    <div class="flex flex-col items-center justify-center min-w-0">
                        ${awayLogoHtml}
                        <span class="font-heading font-black text-[7px] sm:text-[10px] text-white uppercase tracking-wide truncate max-w-full mt-0.5">${escapeStudioHtml(payload.away.abbr)}</span>
                    </div>
                    <div class="flex flex-col items-center justify-center min-w-0">
                        ${scoreOrVs}
                    </div>
                    <div class="flex flex-col items-center justify-center min-w-0">
                        ${homeLogoHtml}
                        <span class="font-heading font-black text-[7px] sm:text-[10px] text-white uppercase tracking-wide truncate max-w-full mt-0.5">${escapeStudioHtml(payload.home.abbr)}</span>
                    </div>
                </div>

                <div class="w-full flex flex-col items-center gap-0.5 sm:gap-1 min-w-0">
                    <div class="font-mono text-[6px] sm:text-[8px] ${payload.isLive ? 'text-redAccent animate-pulse' : 'text-slate-300'} uppercase tracking-wider truncate max-w-full">${escapeStudioHtml(compactStatus)}</div>
                    ${linesSummary ? `<div class="hidden sm:block font-mono text-[8px] font-bold text-neon/95 uppercase tracking-wider truncate max-w-full">${linesSummary}</div>` : ''}
                    ${playBtnHtml}
                </div>
            </div>
        `;
    }

    function buildDialogueTurnsHtml(dialogue) {
        return (Array.isArray(dialogue) ? dialogue : []).map((turn, idx) => {
            const spk = String(turn.speaker || 'TONY').toUpperCase();
            const isMarcus = spk.includes('MARCUS');
            const labelColor = isMarcus ? 'text-cyanAccent' : 'text-neon';
            return `
                <div data-bs-turn="${idx}" data-bs-speaker="${isMarcus ? 'MARCUS' : 'TONY'}" class="rounded-xl p-2 transition-colors duration-200 border border-transparent">
                    <span class="font-mono text-[11px] font-black ${labelColor} uppercase tracking-wider mr-1.5">${escapeStudioHtml(spk)}:</span>
                    <span class="font-mono text-[11px] sm:text-xs text-slate-200 leading-relaxed">${escapeStudioHtml(turn.text)}</span>
                </div>
            `;
        }).join('');
    }

    function buildBulletsHtml(bullets) {
        return (Array.isArray(bullets) ? bullets : []).map((b, idx) => `
            <div class="flex items-start gap-2.5 text-xs font-mono">
                <span class="text-slate-500 font-bold shrink-0 pt-0.5">${idx + 1}.</span>
                <div class="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10">
                    <span class="text-cyanAccent font-black uppercase tracking-wider mr-1.5">${escapeStudioHtml(b.label)}:</span>
                    <span class="text-slate-200">${escapeStudioHtml(b.text)}</span>
                </div>
            </div>
        `).join('');
    }

    function renderBroadcastStudioModal(payload) {
        const container = document.getElementById('broadcast-studio-content');
        if (!container) return;

        const prefix = resolveStudioAssetPrefix();
        const deskSrc = `${prefix}assets/img/studio-desk.png`;
        const dialogueHtml = buildDialogueTurnsHtml(payload.dialogue);
        const bulletsHtml = buildBulletsHtml(payload.bullets);

        const frontOfficeBtnHtml = payload.frontOfficeSupported
            ? `
                <button
                    type="button"
                    id="bs-front-office-btn"
                    onclick="window.openBroadcastStudioFrontOffice()"
                    class="w-full py-2.5 px-3 rounded-xl bg-white/5 hover:bg-cyanAccent/15 border border-cyanAccent/35 text-cyanAccent hover:text-white font-mono text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer text-center"
                >
                    [ 📂 VIEW FRONT OFFICE DOSSIER ]
                </button>
            `
            : '';

        const initialStripeUrl = detectStripeCheckoutUrl(studioState.userEmail);

        container.innerHTML = `
            <!-- Header -->
            <div class="flex items-start justify-between gap-3 pb-3 border-b border-white/10">
                <div class="min-w-0">
                    <h2 id="bs-modal-heading" class="font-heading text-base sm:text-lg font-black text-white uppercase tracking-wide leading-tight">
                        TERMINAL A.I. BROADCAST STUDIO
                    </h2>
                    <p class="font-mono text-[10px] text-slate-400 uppercase tracking-widest mt-0.5 truncate">
                        ${escapeStudioHtml(payload.subtitle)}
                    </p>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-neon/10 border border-neon/45 text-neon font-mono text-[10px] font-black uppercase tracking-widest">
                        <span class="w-1.5 h-1.5 rounded-full bg-neon animate-pulse shadow-[0_0_8px_rgba(57,255,20,0.9)]"></span>
                        ON AIR
                    </span>
                    <button
                        type="button"
                        onclick="window.closeBroadcastStudio()"
                        aria-label="Close Broadcast Studio"
                        class="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-slate-300 hover:text-white font-mono text-base font-bold flex items-center justify-center transition-colors cursor-pointer"
                    >
                        &times;
                    </button>
                </div>
            </div>

            <!-- Tier Status Pill -->
            <div class="mt-2.5 mb-3 flex flex-wrap items-center justify-between gap-2">
                <span id="bs-tier-pill" class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/15 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-200">
                    ⚡ FREE PREVIEW (12S AUDIO) • AUDIO-VIDEO MATCHUP BRIEFING
                </span>
                <span class="font-mono text-[9px] text-slate-500 uppercase tracking-widest">
                    ${escapeStudioHtml(payload.leagueLabel)} // ID ${escapeStudioHtml(payload.event_id)}
                </span>
            </div>

            <!-- 16:9 Studio Desk Stage -->
            <div id="bs-studio-stage" class="relative w-full aspect-video rounded-2xl overflow-hidden border border-cyanAccent/35 bg-gradient-to-br from-[#07111e] via-[#0a0a0a] to-[#06151c] shadow-[0_0_32px_rgba(6,182,212,0.16)]">
                <div id="bs-studio-camera-layer" class="bs-camera-layer bs-camera-wide relative w-full h-full">
                    <!-- Cybersecurity Fallback Studio Backdrop (visible if studio-desk.png missing) -->
                    <div id="bs-studio-fallback-bg" class="hidden absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(6,182,212,0.22),transparent_55%),linear-gradient(135deg,#040a14_0%,#0a0a0a_50%,#041714_100%)]">
                        <div class="absolute inset-0 opacity-20" style="background-image: linear-gradient(rgba(6,182,212,0.25) 1px, transparent 1px), linear-gradient(90deg, rgba(6,182,212,0.25) 1px, transparent 1px); background-size: 28px 28px;"></div>
                        <div class="absolute bottom-0 inset-x-0 h-[26%] bg-gradient-to-t from-black via-slate-900/90 to-transparent border-t border-cyanAccent/30"></div>
                        <div class="absolute left-[8%] bottom-[4%] w-[36%] px-2.5 py-1 rounded-lg bg-[#07111e]/90 border border-cyanAccent/40">
                            <div class="font-heading font-black text-[8px] sm:text-[11px] text-white uppercase tracking-wide truncate">MARCUS VANCE</div>
                            <div class="font-mono text-[6px] sm:text-[8px] text-cyanAccent uppercase tracking-widest truncate">QUANTITATIVE ANALYST</div>
                        </div>
                        <div class="absolute right-[8%] bottom-[4%] w-[36%] px-2.5 py-1 rounded-lg bg-[#07111e]/90 border border-brand/40">
                            <div class="font-heading font-black text-[8px] sm:text-[11px] text-white uppercase tracking-wide truncate">TONY STERLING</div>
                            <div class="font-mono text-[6px] sm:text-[8px] text-amber-300 uppercase tracking-widest truncate">PRO SPORTS ANALYST</div>
                        </div>
                    </div>

                    <!-- Studio Desk Image (crisp z-0 backdrop) -->
                    <img
                        id="bs-studio-desk-img"
                        src="${escapeStudioHtml(deskSrc)}"
                        alt="Terminal A.I. Broadcast Studio Desk"
                        class="relative z-0 w-full h-full object-cover select-none"
                        onerror="this.style.display='none'; var fb = document.getElementById('bs-studio-fallback-bg'); if (fb) fb.classList.remove('hidden');"
                    >
                </div>

                <!-- Dynamic Speaker Spotlight / Broadcast Vignette -->
                <div id="bs-studio-spotlight" class="absolute inset-0 pointer-events-none transition-all duration-300 z-[15]" style="background: radial-gradient(circle at 50% 45%, transparent 45%, rgba(2,6,23,0.45) 100%);"></div>

                <!-- Center Broadcast Monitor Overlay (z-20) -->
                <div id="bs-center-monitor" class="absolute left-[31%] right-[31%] top-[14%] bottom-[38%] z-20 pointer-events-auto transition-opacity duration-200">
                    ${buildCenterMonitorHtml(payload)}
                </div>

                <!-- Compact ON MIC / SPEAKING Glow Pills Above Printed Desk Nameplates (z-20) -->
                <div id="bs-pill-marcus" class="bs-mic-pill-idle absolute left-[9%] sm:left-[14%] bottom-[17%] sm:bottom-[19%] px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full bg-[#07111e]/90 border border-cyanAccent/45 backdrop-blur-md inline-flex items-center gap-1.5 transition-all duration-200 z-20 pointer-events-none">
                    <span id="bs-marcus-live-dot" class="w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0"></span>
                    <span id="bs-marcus-mic-label" class="font-mono text-[7px] sm:text-[9px] font-black text-slate-300 uppercase tracking-widest whitespace-nowrap">ON MIC</span>
                </div>

                <div id="bs-pill-tony" class="bs-mic-pill-idle absolute right-[9%] sm:right-[14%] bottom-[17%] sm:bottom-[19%] px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full bg-[#07111e]/90 border border-neon/40 backdrop-blur-md inline-flex items-center gap-1.5 transition-all duration-200 z-20 pointer-events-none">
                    <span id="bs-tony-live-dot" class="w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0"></span>
                    <span id="bs-tony-mic-label" class="font-mono text-[7px] sm:text-[9px] font-black text-slate-300 uppercase tracking-widest whitespace-nowrap">ON MIC</span>
                </div>
            </div>

            <!-- Live Audio-Reactive Waveform & Controls -->
            <div class="mt-3 rounded-2xl bg-white/5 backdrop-blur-md border border-white/10 p-3">
                <audio id="bs-audio-el" preload="metadata" class="hidden"></audio>
                <div id="bs-audio-status-msg" class="hidden mb-2 px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 font-mono text-[10px] text-amber-300"></div>

                <div class="relative w-full h-11 rounded-xl bg-black/60 border border-white/10 overflow-hidden mb-2.5 flex items-center justify-center">
                    <canvas id="bs-waveform-canvas" width="600" height="44" class="w-full h-full block"></canvas>
                </div>

                <input
                    id="bs-scrub-bar"
                    type="range"
                    min="0"
                    max="${escapeStudioHtml(String(payload.durationSec))}"
                    step="0.1"
                    value="0"
                    aria-label="Audio Briefing Scrubber"
                    class="bs-range w-full mb-2.5 cursor-pointer"
                >

                <div class="flex items-center justify-between gap-2 font-mono text-xs">
                    <div class="flex items-center gap-2.5">
                        <button
                            type="button"
                            id="bs-controls-play-btn"
                            onclick="window.toggleBroadcastStudioPlayback()"
                            aria-label="Play or Pause Briefing"
                            class="w-8 h-8 rounded-lg bg-neon/15 hover:bg-neon text-neon hover:text-background border border-neon/45 flex items-center justify-center font-black transition-all cursor-pointer"
                        >
                            ▶
                        </button>
                        <span id="bs-time-display" class="text-[11px] font-bold text-slate-300 tabular-nums">
                            00:00 / ${escapeStudioHtml(formatStudioTime(payload.durationSec))}
                        </span>
                    </div>

                    <div class="flex items-center gap-2">
                        <button
                            type="button"
                            id="bs-mute-btn"
                            onclick="window.toggleBroadcastStudioMute()"
                            aria-label="Toggle Mute"
                            class="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white text-[11px] transition-colors cursor-pointer"
                        >
                            🔊
                        </button>
                        <span class="px-2 py-0.5 rounded bg-white/5 border border-white/15 text-[9px] font-black text-cyanAccent uppercase tracking-wider">HD</span>
                    </div>
                </div>

                <!-- Inline 12s Preview Operator Upgrade Prompt -->
                <div id="bs-preview-gate-banner" class="hidden mt-3 p-3 rounded-xl bg-gradient-to-r from-amber-500/15 via-black/70 to-cyanAccent/15 border border-amber-400/50">
                    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div class="min-w-0">
                            <div class="font-mono text-[10px] font-black text-amber-300 uppercase tracking-widest">
                                12-SECOND AUDIO PREVIEW COMPLETE
                            </div>
                            <p class="font-mono text-[11px] text-slate-200 mt-0.5">
                                Written transcript &amp; 4 quant bullets remain unlocked. Upgrade for unlimited full-length audio briefings.
                            </p>
                        </div>
                        <a
                            id="bs-operator-upgrade-link"
                            href="${escapeStudioHtml(initialStripeUrl)}"
                            target="_blank"
                            rel="noopener noreferrer"
                            data-stripe-operator-cta="true"
                            class="shrink-0 inline-flex items-center justify-center px-3.5 py-2 rounded-xl bg-gradient-to-r from-brand to-amber-400 hover:from-amber-400 hover:to-brand text-background font-mono text-[10px] font-black uppercase tracking-wider shadow-[0_0_16px_rgba(245,158,11,0.35)] transition-all no-underline text-center"
                        >
                            UNLOCK FULL AUDIO BRIEFINGS ($9.99/MO OPERATOR)
                        </a>
                    </div>
                </div>
            </div>

            <!-- Briefing Transcript -->
            <div class="mt-3 rounded-2xl bg-white/5 backdrop-blur-md border border-cyanAccent/25 p-3.5">
                <div class="font-mono text-[10px] font-black text-cyanAccent uppercase tracking-widest mb-2">
                    OPERATOR STUDIO BRIEFING //
                </div>
                <div id="bs-transcript-turns" class="space-y-2">
                    ${dialogueHtml}
                </div>
            </div>

            <!-- 4 Quant Takeaways -->
            <div id="bs-bullets-list" class="mt-3 space-y-1.5">
                ${bulletsHtml}
            </div>

            <!-- Action Footer -->
            <div class="mt-4 pt-3 border-t border-white/10 space-y-2.5">
                <div class="grid grid-cols-1 ${payload.frontOfficeSupported ? 'sm:grid-cols-2' : ''} gap-2">
                    <button
                        type="button"
                        id="bs-footer-play-btn"
                        onclick="window.toggleBroadcastStudioPlayback()"
                        class="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-cyanAccent to-emerald-400 hover:from-cyan-300 hover:to-neon text-background font-mono text-[11px] font-black uppercase tracking-wider shadow-[0_0_18px_rgba(6,182,212,0.3)] transition-all cursor-pointer text-center"
                    >
                        [ 🔊 PLAY AUDIO BRIEFING ]
                    </button>
                    ${frontOfficeBtnHtml}
                </div>

                <form id="bs-ask-ai-form" class="flex items-center gap-2 rounded-xl bg-black/70 border border-cyanAccent/40 px-3 py-2 focus-within:border-neon/70 transition-colors">
                    <input
                        id="bs-ask-ai-input"
                        type="text"
                        placeholder="${escapeStudioHtml(payload.vertical === 'crypto' ? '> Ask Terminal AI about this token...' : (payload.vertical === 'predictions' ? '> Ask Terminal AI about this contract...' : (payload.vertical === 'front_office' ? '> Ask Terminal AI about this team...' : '> Ask Terminal AI about this game...')))}"
                        class="flex-1 min-w-0 bg-transparent text-white placeholder-slate-400 font-mono text-xs focus:outline-none"
                    >
                    <button
                        type="submit"
                        class="shrink-0 px-3 py-1.5 rounded-lg bg-cyanAccent/20 hover:bg-cyanAccent text-cyanAccent hover:text-background border border-cyanAccent/45 font-mono text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer"
                    >
                        [ EXECUTE &rarr; ]
                    </button>
                </form>
            </div>
        `;

        wireStudioInteractiveControls(payload);
    }

    function clearStudioLoaderTimers() {
        if (Array.isArray(studioState.loaderTimers) && studioState.loaderTimers.length > 0) {
            studioState.loaderTimers.forEach((timerId) => {
                try { clearTimeout(timerId); } catch (_e) {}
            });
        }
        studioState.loaderTimers = [];
    }

    function setAudioStatusMessage(message, tone, progressPct) {
        const el = document.getElementById('bs-audio-status-msg');
        if (!el) return;
        if (message) {
            if (tone === 'info') {
                el.className = 'mb-2 px-2.5 py-2 rounded-lg bg-cyanAccent/10 border border-cyanAccent/35 font-mono text-[10px] text-cyanAccent';
                if (Number.isFinite(progressPct)) {
                    const pct = Math.max(5, Math.min(100, Number(progressPct)));
                    el.innerHTML = `
                        <div class="flex items-center justify-between gap-2">
                            <span class="flex items-center gap-1.5 min-w-0">
                                <span class="w-1.5 h-1.5 rounded-full bg-neon animate-pulse shrink-0 shadow-[0_0_8px_rgba(57,255,20,0.85)]"></span>
                                <span class="truncate">${escapeStudioHtml(message)}</span>
                            </span>
                            <span class="text-neon/90 font-bold tabular-nums shrink-0">${Math.round(pct)}%</span>
                        </div>
                        <div class="mt-1.5 w-full h-1 rounded-full bg-white/10 overflow-hidden">
                            <div class="h-full rounded-full bg-gradient-to-r from-cyanAccent via-emerald-400 to-neon animate-pulse transition-all duration-500 shadow-[0_0_10px_rgba(57,255,20,0.5)]" style="width: ${pct}%"></div>
                        </div>
                    `;
                } else {
                    el.textContent = message;
                }
            } else {
                el.className = 'mb-2 px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 font-mono text-[10px] text-amber-300';
                el.textContent = message;
            }
        } else {
            el.innerHTML = '';
            el.className = 'hidden mb-2 px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 font-mono text-[10px] text-amber-300';
        }
    }

    function startStagedStudioLoader(sessionId) {
        clearStudioLoaderTimers();
        const isActiveLoaderSession = () => studioState.isOpen && studioState.fetchSessionId === sessionId && studioState.isFetchingBriefing;
        STUDIO_GENERATION_STAGES.forEach((stage) => {
            if (stage.delayMs === 0) {
                if (isActiveLoaderSession()) {
                    setAudioStatusMessage(stage.text, 'info', stage.pct);
                }
                return;
            }
            const timerId = setTimeout(() => {
                if (isActiveLoaderSession()) {
                    setAudioStatusMessage(stage.text, 'info', stage.pct);
                }
            }, stage.delayMs);
            studioState.loaderTimers.push(timerId);
        });
    }

    function bindAudioElement(payload) {
        const audio = document.getElementById('bs-audio-el');
        if (!audio) return;

        audio.removeAttribute('crossorigin');
        audio.muted = Boolean(studioState.isMuted);
        audio.volume = 1.0;

        const srcUrl = String(payload.audioUrl || '').trim();
        if (srcUrl) {
            clearStudioLoaderTimers();
            setAudioStatusMessage('');
            audio.src = srcUrl;
            audio.load();
            console.log('[BroadcastStudio] Direct MP3 URL:', srcUrl);
        } else {
            audio.removeAttribute('src');
            if (studioState.isFetchingBriefing && (!studioState.loaderTimers || studioState.loaderTimers.length === 0)) {
                setAudioStatusMessage('Loading Studio Audio Briefing...', 'info');
            }
        }

        audio.onerror = (err) => {
            const code = audio.error ? audio.error.code : null;
            const message = audio.error ? audio.error.message : null;
            console.error('[BroadcastStudio] Audio playback error:', {
                src: audio.src,
                code,
                message,
                event: err
            });
            setAudioStatusMessage(`Audio playback error${code ? ` (media code ${code})` : ''}${message ? `: ${message}` : ''}`);
        };

        audio.onloadedmetadata = () => {
            if (Number.isFinite(audio.duration) && audio.duration > 0) {
                studioState.duration = audio.duration;
                const scrub = document.getElementById('bs-scrub-bar');
                if (scrub) scrub.max = String(audio.duration);
                syncPlaybackUI();
            }
        };

        audio.ontimeupdate = () => {
            if (!audio.paused) {
                studioState.currentTime = audio.currentTime || 0;
                enforcePreviewGateIfNeeded();
                syncPlaybackUI();
            }
        };

        audio.onended = () => {
            studioState.isPlaying = false;
            studioState.currentTime = 0;
            syncPlaybackUI();
        };
    }

    function wireStudioInteractiveControls(payload) {
        bindAudioElement(payload);

        const scrub = document.getElementById('bs-scrub-bar');
        if (scrub) {
            const handleScrub = (e) => {
                let targetTime = parseFloat(e.target.value) || 0;
                if (!studioState.isOperator && targetTime >= PREVIEW_LIMIT_SECONDS) {
                    targetTime = PREVIEW_LIMIT_SECONDS;
                    studioState.previewGateHit = true;
                    pauseStudioPlayback();
                    syncStudioTierBanner();
                } else {
                    if (studioState.previewGateHit && targetTime < PREVIEW_LIMIT_SECONDS) {
                        studioState.previewGateHit = false;
                        syncStudioTierBanner();
                    }
                }
                studioState.currentTime = targetTime;
                const audio = document.getElementById('bs-audio-el');
                if (audio && Number.isFinite(audio.duration) && audio.duration > 0) {
                    try { audio.currentTime = targetTime; } catch (err) {}
                }
                syncPlaybackUI();
            };
            scrub.addEventListener('input', handleScrub);
            scrub.addEventListener('change', handleScrub);
        }

        const aiForm = document.getElementById('bs-ask-ai-form');
        if (aiForm) {
            aiForm.addEventListener('submit', (e) => {
                e.preventDefault();
                const input = document.getElementById('bs-ask-ai-input');
                const userQ = input ? input.value.trim() : '';
                const p = studioState.payload;
                if (!p) return;

                let contextPrefix = `[${p.leagueLabel}] ${p.title} (${p.statusText}${p.spreadText ? `, Line: ${p.spreadText}` : ''}${p.overUnder !== null && p.overUnder !== '' ? `, Total: ${p.overUnder}` : ''}).`;
                let defaultAsk = `Give me a sharp quant breakdown, betting edge, and injury/situational check for ${p.title} (${p.leagueLabel}).`;

                if (p.vertical === 'front_office') {
                    contextPrefix = `[${p.leagueLabel} FRONT OFFICE] ${p.title} (${p.statusText}${p.spreadText ? `, ${p.spreadText}` : ''}).`;
                    defaultAsk = `Give me an institutional Front Office roster & futures breakdown for ${p.title} (${p.leagueLabel}).`;
                } else if (p.vertical === 'crypto') {
                    contextPrefix = `[CRYPTO RADAR] ${p.title} (${p.statusText}).`;
                    defaultAsk = `Analyze ${p.title} price action, ADX trend conviction, support/resistance levels, and breakout probability.`;
                } else if (p.vertical === 'predictions') {
                    contextPrefix = `[POLYMARKET] "${p.title}" (${p.statusText}).`;
                    defaultAsk = `Evaluate key catalysts and expected value for the Polymarket contract "${p.title}" (${p.statusText}).`;
                }

                const finalPrompt = userQ
                    ? `${contextPrefix} ${userQ}`
                    : (p.aiPrompt || defaultAsk);

                window.closeBroadcastStudio();
                if (typeof window.openTerminalAIWithPrompt === 'function') {
                    window.openTerminalAIWithPrompt(finalPrompt);
                } else {
                    window.location.href = `${resolveStudioAssetPrefix()}terminal-ai.html?q=${encodeURIComponent(finalPrompt)}`;
                }
            });
        }

        syncStudioTierBanner();
        syncPlaybackUI();
        drawStudioWaveform();
    }

    function syncStudioTierBanner() {
        const pill = document.getElementById('bs-tier-pill');
        if (pill) {
            if (studioState.isOperator) {
                pill.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/50 font-mono text-[10px] font-black uppercase tracking-wider text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.2)]';
                pill.textContent = '⚡ OPERATOR PRO UNLOCKED • FULL AUDIO BRIEFING ACCESS';
            } else {
                pill.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/15 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-200';
                pill.textContent = '⚡ FREE PREVIEW (12S AUDIO) • AUDIO-VIDEO MATCHUP BRIEFING';
            }
        }

        const upgradeLink = document.getElementById('bs-operator-upgrade-link');
        if (upgradeLink) {
            upgradeLink.setAttribute('href', detectStripeCheckoutUrl(studioState.userEmail));
        }

        const gateBanner = document.getElementById('bs-preview-gate-banner');
        if (gateBanner) {
            if (!studioState.isOperator && studioState.previewGateHit) {
                gateBanner.classList.remove('hidden');
            } else {
                gateBanner.classList.add('hidden');
            }
        }
    }

    function enforcePreviewGateIfNeeded() {
        if (!studioState.isOperator && studioState.currentTime >= PREVIEW_LIMIT_SECONDS) {
            studioState.currentTime = PREVIEW_LIMIT_SECONDS;
            studioState.previewGateHit = true;
            pauseStudioPlayback();
            syncStudioTierBanner();
        }
    }

    function syncPlaybackUI() {
        const audio = document.getElementById('bs-audio-el');
        const syncTimeSec = (audio && audio.getAttribute('src') && !audio.paused && Number.isFinite(audio.currentTime))
            ? audio.currentTime
            : studioState.currentTime;
        const effectiveDuration = (audio && Number.isFinite(audio.duration) && audio.duration > 0)
            ? audio.duration
            : studioState.duration;

        const timeEl = document.getElementById('bs-time-display');
        const scrub = document.getElementById('bs-scrub-bar');
        const ctrlBtn = document.getElementById('bs-controls-play-btn');
        const footerBtn = document.getElementById('bs-footer-play-btn');
        const monitorIcon = document.getElementById('bs-monitor-play-icon');
        const monitorLabel = document.getElementById('bs-monitor-play-label');

        const curStr = formatStudioTime(syncTimeSec);
        const durStr = formatStudioTime(effectiveDuration);
        if (timeEl) timeEl.textContent = `${curStr} / ${durStr}`;
        if (scrub) scrub.value = String(syncTimeSec);
        if (ctrlBtn) ctrlBtn.textContent = studioState.isPlaying ? '❚❚' : '▶';
        if (footerBtn) {
            footerBtn.textContent = studioState.isPlaying
                ? '[ ❚❚ PAUSE AUDIO BRIEFING ]'
                : '[ 🔊 PLAY AUDIO BRIEFING ]';
        }
        if (monitorIcon) monitorIcon.textContent = studioState.isPlaying ? '❚❚' : '▶';
        if (monitorLabel) {
            monitorLabel.innerHTML = studioState.isPlaying
                ? `<span class="sm:hidden">${escapeStudioHtml(curStr)}</span><span class="hidden sm:inline">LIVE BRIEFING (${escapeStudioHtml(curStr)})</span>`
                : `<span class="sm:hidden">${escapeStudioHtml(durStr)}</span><span class="hidden sm:inline">WATCH BRIEFING (${escapeStudioHtml(durStr)})</span>`;
        }

        // Speaker turn & glowing ON MIC pills synced strictly to actual audioEl.currentTime
        const director = studioState.isPlaying && studioState.payload
            ? getBroadcastDirectorState(syncTimeSec, effectiveDuration, studioState.payload.dialogue)
            : null;
        const activeSpk = director ? director.activeSpeaker : null;

        const marcusPill = document.getElementById('bs-pill-marcus');
        const tonyPill = document.getElementById('bs-pill-tony');
        const marcusDot = document.getElementById('bs-marcus-live-dot');
        const tonyDot = document.getElementById('bs-tony-live-dot');
        const marcusLabel = document.getElementById('bs-marcus-mic-label');
        const tonyLabel = document.getElementById('bs-tony-mic-label');

        if (marcusPill && tonyPill) {
            marcusPill.classList.remove('hidden');
            tonyPill.classList.remove('hidden');

            marcusPill.classList.toggle('bs-mic-pill-active-marcus', activeSpk === 'MARCUS');
            marcusPill.classList.toggle('bs-mic-pill-idle', activeSpk !== 'MARCUS');
            tonyPill.classList.toggle('bs-mic-pill-active-tony', activeSpk === 'TONY');
            tonyPill.classList.toggle('bs-mic-pill-idle', activeSpk !== 'TONY');
        }
        if (marcusDot) {
            marcusDot.className = activeSpk === 'MARCUS'
                ? 'w-1.5 h-1.5 rounded-full bg-cyanAccent animate-pulse shadow-[0_0_8px_rgba(6,182,212,0.95)] shrink-0'
                : 'w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0';
        }
        if (tonyDot) {
            tonyDot.className = activeSpk === 'TONY'
                ? 'w-1.5 h-1.5 rounded-full bg-neon animate-pulse shadow-[0_0_8px_rgba(57,255,20,0.95)] shrink-0'
                : 'w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0';
        }
        if (marcusLabel) marcusLabel.textContent = activeSpk === 'MARCUS' ? 'SPEAKING' : 'ON MIC';
        if (tonyLabel) tonyLabel.textContent = activeSpk === 'TONY' ? 'SPEAKING' : 'ON MIC';

        const spotlightEl = document.getElementById('bs-studio-spotlight');
        if (spotlightEl) {
            if (!studioState.isPlaying) {
                spotlightEl.style.background = 'radial-gradient(circle at 50% 45%, transparent 45%, rgba(2,6,23,0.45) 100%)';
            } else if (activeSpk === 'MARCUS') {
                spotlightEl.style.background = 'radial-gradient(circle at 32% 45%, rgba(6,182,212,0.12) 0%, transparent 48%, rgba(2,6,23,0.68) 100%)';
            } else {
                spotlightEl.style.background = 'radial-gradient(circle at 68% 45%, rgba(57,255,20,0.10) 0%, transparent 48%, rgba(2,6,23,0.68) 100%)';
            }
        }

        document.querySelectorAll('#bs-transcript-turns [data-bs-speaker]').forEach((el) => {
            const idx = Number(el.getAttribute('data-bs-turn'));
            const isActiveTurn = director ? idx === director.turnIndex : false;
            if (isActiveTurn) {
                el.classList.add('bg-white/10', 'border-cyanAccent/35');
                el.classList.remove('border-transparent');
            } else {
                el.classList.remove('bg-white/10', 'border-cyanAccent/35');
                el.classList.add('border-transparent');
            }
        });
    }

    function applyBriefingUpdateToModal(sourceData) {
        if (!studioState.payload || !sourceData) return;

        const mergedRaw = {
            ...(studioState.payload._rawPayload || {}),
            audio_url: sourceData.audio_url || sourceData.audioUrl || studioState.payload.audioUrl || '',
            audioUrl: sourceData.audioUrl || sourceData.audio_url || studioState.payload.audioUrl || '',
            dialogue_json: sourceData.dialogue_json || sourceData.dialogue || undefined,
            dialogue: sourceData.dialogue || sourceData.dialogue_json || undefined,
            bullets_json: sourceData.bullets_json || sourceData.bullets || undefined,
            bullets: sourceData.bullets || sourceData.bullets_json || undefined,
            durationSec: sourceData.durationSec || sourceData.duration_sec || sourceData.duration || studioState.payload.durationSec
        };

        const updated = normalizeStudioPayload(mergedRaw);
        studioState.payload = updated;
        studioState.duration = updated.durationSec;

        const turnsEl = document.getElementById('bs-transcript-turns');
        if (turnsEl) turnsEl.innerHTML = buildDialogueTurnsHtml(updated.dialogue);

        const bulletsEl = document.getElementById('bs-bullets-list');
        if (bulletsEl) bulletsEl.innerHTML = buildBulletsHtml(updated.bullets);

        const scrub = document.getElementById('bs-scrub-bar');
        if (scrub) scrub.max = String(updated.durationSec);

        bindAudioElement(updated);
        syncPlaybackUI();
    }

    async function loadStudioBriefingData(payload, sessionId) {
        const isCurrentSession = () => studioState.isOpen && studioState.fetchSessionId === sessionId;
        const eventIdStr = String(payload.event_id || '').trim();

        clearStudioLoaderTimers();

        if (!eventIdStr) {
            studioState.isFetchingBriefing = false;
            setAudioStatusMessage('Missing event_id for Studio briefing');
            return;
        }

        studioState.isFetchingBriefing = true;
        setAudioStatusMessage('Loading Studio Audio Briefing...', 'info');

        // 1. Check Supabase cache first (instant load; refresh if stale >6h for crypto/predictions)
        try {
            if (typeof window !== 'undefined' && window.db && typeof window.db.from === 'function') {
                const { data: sbRow, error: sbErr } = await window.db
                    .from('studio_briefings')
                    .select('*')
                    .eq('event_id', eventIdStr)
                    .maybeSingle();

                if (!isCurrentSession()) return;

                if (sbErr) {
                    console.warn('[BroadcastStudio] Supabase studio_briefings lookup warning:', sbErr);
                } else if (sbRow && String(sbRow.audio_url || '').trim()) {
                    if (isStudioBriefingStale(sbRow, payload.vertical)) {
                        console.log('[BroadcastStudio] Cached briefing >6h stale for volatile vertical; regenerating via API:', eventIdStr);
                    } else {
                        clearStudioLoaderTimers();
                        studioState.isFetchingBriefing = false;
                        applyBriefingUpdateToModal(sbRow);
                        return;
                    }
                }
            }
        } catch (sbException) {
            console.warn('[BroadcastStudio] Supabase cache check failed:', sbException);
        }

        if (!isCurrentSession()) return;

        // 2. Call Production API for uncached or stale briefings (with staged progress ticker)
        startStagedStudioLoader(sessionId);

        try {
            const reqBody = {
                event_id: eventIdStr,
                vertical: payload.vertical || 'sports',
                title: payload.title || '',
                league: payload.league || payload.leagueId || '',
                context: payload.context || {}
            };
            if (reqBody.vertical === 'sports') {
                reqBody.home_team = payload.home_team || payload.home?.displayName || payload.home?.abbr || '';
                reqBody.away_team = payload.away_team || payload.away?.displayName || payload.away?.abbr || '';
                reqBody.spread = payload.spread || payload.spreadText || '';
                reqBody.total = payload.total || (payload.overUnder !== null && payload.overUnder !== undefined ? String(payload.overUnder) : '');
            }

            const res = await fetch(STUDIO_API_ENDPOINT, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(reqBody)
            });

            if (!isCurrentSession()) {
                clearStudioLoaderTimers();
                return;
            }

            if (!res.ok) {
                let errDetail = `HTTP ${res.status}`;
                try {
                    const errJson = await res.json();
                    if (errJson && (errJson.error || errJson.message)) {
                        errDetail = `HTTP ${res.status}: ${errJson.error || errJson.message}`;
                    }
                } catch (_e) {}
                console.error('[BroadcastStudio] /studio-briefing error:', res.status, errDetail);
                clearStudioLoaderTimers();
                studioState.isFetchingBriefing = false;
                setAudioStatusMessage(`API Error: ${errDetail}`);
                return;
            }

            const data = await res.json();
            if (!isCurrentSession()) {
                clearStudioLoaderTimers();
                return;
            }

            const audioUrl = String((data && (data.audio_url || data.audioUrl)) || '').trim();
            clearStudioLoaderTimers();
            studioState.isFetchingBriefing = false;

            if (!audioUrl) {
                console.error('[BroadcastStudio] /studio-briefing missing audio_url in response:', data);
                setAudioStatusMessage('API Error: No audio_url returned by /studio-briefing');
                return;
            }

            applyBriefingUpdateToModal(data);
        } catch (fetchErr) {
            clearStudioLoaderTimers();
            if (!isCurrentSession()) return;
            const errMsg = fetchErr && fetchErr.message ? fetchErr.message : String(fetchErr);
            console.error('[BroadcastStudio] /studio-briefing fetch failed:', fetchErr);
            studioState.isFetchingBriefing = false;
            setAudioStatusMessage(`API Error: ${errMsg}`);
        }
    }

    function drawStudioWaveform() {
        const canvas = document.getElementById('bs-waveform-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        const audio = document.getElementById('bs-audio-el');
        const isActivelyPlaying = studioState.isPlaying || Boolean(audio && !audio.paused);
        const syncTimeSec = (audio && audio.getAttribute('src') && !audio.paused && Number.isFinite(audio.currentTime))
            ? audio.currentTime
            : studioState.currentTime;
        const effectiveDuration = (audio && Number.isFinite(audio.duration) && audio.duration > 0)
            ? audio.duration
            : studioState.duration;
        const activeSpk = isActivelyPlaying && studioState.payload
            ? getActiveSpeakerAtTime(syncTimeSec, effectiveDuration, studioState.payload.dialogue)
            : 'TONY';

        const barCount = 56;
        const gap = 3;
        const barW = Math.max(2, (w - gap * (barCount - 1)) / barCount);
        const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
        const progressRatio = effectiveDuration > 0 ? (syncTimeSec / effectiveDuration) : 0;

        // Cadence envelope alternates speech bursts & natural breath pauses per speaker
        const rateA = activeSpk === 'MARCUS' ? 4.4 : 6.1;
        const rateB = activeSpk === 'MARCUS' ? 2.7 : 3.5;
        const syllableBurst = isActivelyPlaying
            ? Math.max(0.28, Math.pow(Math.abs(Math.sin(now * 2.9 + (activeSpk === 'MARCUS' ? 1.1 : 0))), 0.6))
            : 0;

        for (let i = 0; i < barCount; i++) {
            const centerFalloff = 1 - 0.35 * Math.abs((i / (barCount - 1)) * 2 - 1);
            let amp;
            if (!isActivelyPlaying) {
                amp = 0.14 + 0.07 * Math.sin(i * 0.45);
            } else {
                const harmonic = Math.abs(
                    Math.sin(now * rateA + i * 0.41) * 0.58 +
                    Math.cos(now * rateB - i * 0.27) * 0.42
                );
                amp = Math.max(0.18, Math.min(0.96, (0.22 + 0.74 * harmonic) * syllableBurst * centerFalloff));
            }

            const barH = Math.max(4, Math.round(amp * (h - 8)));
            const x = i * (barW + gap);
            const y = Math.round((h - barH) / 2);
            const passed = (i / barCount) <= progressRatio;

            ctx.fillStyle = isActivelyPlaying
                ? (passed ? '#39FF14' : (activeSpk === 'MARCUS' ? '#06b6d4' : '#38bdf8'))
                : 'rgba(6, 182, 212, 0.38)';
            ctx.beginPath();
            if (typeof ctx.roundRect === 'function') {
                ctx.roundRect(x, y, barW, barH, 2);
            } else {
                ctx.rect(x, y, barW, barH);
            }
            ctx.fill();
        }
    }

    function runStudioFrameLoop(ts) {
        if (!studioState.isOpen) {
            studioState.rafId = null;
            return;
        }
        if (studioState.isPlaying) {
            const audio = document.getElementById('bs-audio-el');
            if (audio && !audio.paused && Number.isFinite(audio.currentTime)) {
                studioState.currentTime = audio.currentTime;
            } else {
                const dt = studioState.lastTickMs ? Math.min(0.25, (ts - studioState.lastTickMs) / 1000) : 0.016;
                studioState.currentTime += dt;
            }
            studioState.lastTickMs = ts;

            if (studioState.currentTime >= studioState.duration) {
                studioState.currentTime = 0;
                pauseStudioPlayback();
            } else {
                enforcePreviewGateIfNeeded();
            }
            syncPlaybackUI();
        } else {
            studioState.lastTickMs = ts;
        }

        drawStudioWaveform();
        if (studioState.isOpen && typeof requestAnimationFrame === 'function') {
            studioState.rafId = requestAnimationFrame(runStudioFrameLoop);
        }
    }

    function triggerStudioLivePhotoSettle() {
        const cam = document.getElementById('bs-studio-camera-layer');
        const vig = document.getElementById('bs-studio-spotlight');
        if (cam) {
            cam.classList.remove('bs-live-photo-settle');
            void cam.offsetWidth;
            cam.classList.add('bs-live-photo-settle');
        }
        if (vig) {
            vig.classList.remove('bs-vignette-live-pulse');
            void vig.offsetWidth;
            vig.classList.add('bs-vignette-live-pulse');
        }
    }

    function clearStudioLivePhotoSettle() {
        const cam = document.getElementById('bs-studio-camera-layer');
        const vig = document.getElementById('bs-studio-spotlight');
        if (cam) cam.classList.remove('bs-live-photo-settle');
        if (vig) vig.classList.remove('bs-vignette-live-pulse');
    }

    function startStudioPlayback() {
        if (!studioState.isOperator && studioState.currentTime >= PREVIEW_LIMIT_SECONDS) {
            studioState.previewGateHit = true;
            syncStudioTierBanner();
            return;
        }
        studioState.previewGateHit = false;
        syncStudioTierBanner();
        studioState.isPlaying = true;
        studioState.lastTickMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        triggerStudioLivePhotoSettle();

        const audio = document.getElementById('bs-audio-el');
        if (audio && audio.getAttribute('src')) {
            try {
                audio.muted = Boolean(studioState.isMuted);
                audio.volume = 1.0;
                audio.currentTime = studioState.currentTime;
                const p = audio.play();
                if (p && typeof p.catch === 'function') {
                    p.catch((err) => {
                        console.error('[BroadcastStudio] audio.play() error:', audio.src, err);
                    });
                }
            } catch (e) {
                console.error('[BroadcastStudio] Audio play exception:', audio.src, e);
            }
        }
        syncPlaybackUI();
    }

    function pauseStudioPlayback() {
        studioState.isPlaying = false;
        clearStudioLivePhotoSettle();
        const audio = document.getElementById('bs-audio-el');
        if (audio && !audio.paused) {
            try { audio.pause(); } catch (e) {}
        }
        syncPlaybackUI();
    }

    if (typeof window !== 'undefined') {
        window.toggleBroadcastStudioPlayback = function () {
            if (studioState.isPlaying) {
                pauseStudioPlayback();
            } else {
                startStudioPlayback();
            }
        };

        window.toggleBroadcastStudioMute = function () {
            studioState.isMuted = !studioState.isMuted;
            const audio = document.getElementById('bs-audio-el');
            if (audio) {
                audio.muted = studioState.isMuted;
                if (!studioState.isMuted) audio.volume = 1.0;
            }
            const btn = document.getElementById('bs-mute-btn');
            if (btn) btn.textContent = studioState.isMuted ? '🔇' : '🔊';
        };

        window.openBroadcastStudioFrontOffice = function () {
            const p = studioState.payload;
            if (!p || !p.frontOfficeSupported) return;
            const league = p.leagueId;
            window.closeBroadcastStudio();

            if (typeof window.switchTab === 'function' && typeof window.setFrontOfficeLeague === 'function') {
                window.setFrontOfficeLeague(league);
                window.switchTab('front-office');
                return;
            }
            if (league === 'nba') {
                window.location.href = `${resolveStudioAssetPrefix()}nba/`;
            } else {
                window.location.href = `${resolveStudioAssetPrefix()}dashboard.html?league=${encodeURIComponent(league)}#front-office`;
            }
        };

        window.openBroadcastStudio = function (rawPayload) {
            const modal = ensureStudioModalContainer();
            if (!modal) return;

            clearStudioLoaderTimers();
            const payload = normalizeStudioPayload(rawPayload);
            const sessionId = ++studioState.fetchSessionId;
            studioState.payload = payload;
            studioState.isOpen = true;
            studioState.isPlaying = false;
            studioState.currentTime = 0;
            studioState.duration = payload.durationSec;
            studioState.previewGateHit = false;
            studioState.isFetchingBriefing = !payload.audioUrl;

            renderBroadcastStudioModal(payload);

            modal.classList.remove('hidden', 'pointer-events-none');
            modal.classList.add('flex');
            const shell = document.getElementById('broadcast-studio-shell');
            setTimeout(() => {
                modal.classList.remove('opacity-0');
                if (shell) shell.classList.remove('scale-95');
            }, 10);

            refreshStudioOperatorTier();

            if (!payload.audioUrl) {
                loadStudioBriefingData(payload, sessionId);
            }

            if (studioState.rafId && typeof cancelAnimationFrame === 'function') {
                cancelAnimationFrame(studioState.rafId);
            }
            if (typeof requestAnimationFrame === 'function') {
                studioState.rafId = requestAnimationFrame(runStudioFrameLoop);
            }
        };

        window.closeBroadcastStudio = function () {
            studioState.isOpen = false;
            studioState.fetchSessionId++;
            studioState.isFetchingBriefing = false;
            clearStudioLoaderTimers();
            pauseStudioPlayback();
            if (studioState.rafId && typeof cancelAnimationFrame === 'function') {
                cancelAnimationFrame(studioState.rafId);
                studioState.rafId = null;
            }
            const modal = document.getElementById('broadcast-studio-modal');
            const shell = document.getElementById('broadcast-studio-shell');
            if (!modal) return;
            modal.classList.add('opacity-0', 'pointer-events-none');
            if (shell) shell.classList.add('scale-95');
            setTimeout(() => {
                modal.classList.add('hidden');
                modal.classList.remove('flex');
            }, 200);
        };
    }

    const helpers = {
        PREVIEW_LIMIT_SECONDS,
        DEFAULT_DURATION_SECONDS,
        CACHE_TTL_MS_VOLATILE,
        STUDIO_GENERATION_STAGES,
        FRONT_OFFICE_LEAGUES,
        escapeStudioHtml,
        formatStudioTime,
        impliedProbPct,
        normalizeVertical,
        isStudioBriefingStale,
        normalizeStudioPayload,
        buildCenterMonitorHtml,
        getFrontOfficeRoute,
        getBroadcastDirectorState,
        getActiveSpeakerAtTime,
        resolveStudioAssetPrefix
    };

    if (typeof window !== 'undefined') {
        window.BroadcastStudioHelpers = helpers;
    }

    if (typeof module === 'object' && module.exports) {
        module.exports = helpers;
    }
})(typeof window !== 'undefined' ? window : globalThis);
