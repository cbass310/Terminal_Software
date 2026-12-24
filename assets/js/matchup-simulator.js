// assets/js/matchup-simulator.js
// 100% Client-Side Monte Carlo Matchup Simulator & Free Live Sim Teaser (NBA, NFL, NHL)

(function () {
    'use strict';

    const STRIPE_OPERATOR_LINK = 'https://buy.stripe.com/eVqbJ21EV5wj29qajg7kc02';
    const DEFAULT_SIM_COUNT = 1000;

    const LEAGUE_SIM_CONFIG = {
        nba: {
            label: 'NBA',
            unit: 'PTS',
            homeAdv: 2.5,
            stdDev: 11.5,
            injurySwing: 2.4,
            ratingSwing: 1.5,
            periods: ['Q1', 'Q2', 'Q3', 'Q4'],
            tickMs: 1750,
            defaultScore: 113.5
        },
        nfl: {
            label: 'NFL',
            unit: 'PPG',
            homeAdv: 2.0,
            stdDev: 10.5,
            injurySwing: 3.0,
            ratingSwing: 2.0,
            periods: ['Q1', 'Q2', 'Q3', 'Q4'],
            tickMs: 1750,
            defaultScore: 22.5
        },
        nhl: {
            label: 'NHL',
            unit: 'GF/G',
            homeAdv: 0.2,
            stdDev: 1.35,
            injurySwing: 0.35,
            ratingSwing: 0.25,
            periods: ['P1', 'P2', 'P3'],
            tickMs: 2100,
            defaultScore: 3.05
        },
        ncaab: {
            label: 'NCAAB',
            unit: 'PPG',
            homeAdv: 3.2,
            stdDev: 10.5,
            injurySwing: 2.4,
            ratingSwing: 1.5,
            periods: ['H1', 'H2'],
            tickMs: 2400,
            defaultScore: 74.5
        }
    };

    const ABBR_ALIASES = {
        nba: { GS: 'GSW', NO: 'NOP', NY: 'NYK', SA: 'SAS', PHO: 'PHX', BRK: 'BKN', WSH: 'WAS', UTAH: 'UTA' },
        nfl: { WSH: 'WAS', LA: 'LAR', JAC: 'JAX', ARZ: 'ARI', BLT: 'BAL', CLV: 'CLE', HST: 'HOU', SL: 'LAR' },
        nhl: { LA: 'LAK', NJ: 'NJD', SJ: 'SJS', TB: 'TBL', UTAH: 'UTA', MON: 'MTL', NAS: 'NSH', WAS: 'WSH' },
        ncaab: { CONN: 'UCONN', KAN: 'KU', ALA: 'BAMA' }
    };

    // Session state keyed by `${league}:${abbrA}:${abbrB}`
    const whatIfToggleCache = Object.create(null);
    const lastSimResultCache = Object.create(null);
    let activeSimTimers = [];
    let isLiveSimPlaying = false;

    function escapeHtml(str) {
        return String(str === null || str === undefined ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function buildStripeCheckoutUrl(email) {
        if (
            typeof window !== 'undefined' &&
            window.NbaFrontOfficeHelpers &&
            typeof window.NbaFrontOfficeHelpers.buildStripeCheckoutUrl === 'function'
        ) {
            return window.NbaFrontOfficeHelpers.buildStripeCheckoutUrl(email);
        }
        return email
            ? `${STRIPE_OPERATOR_LINK}?prefilled_email=${encodeURIComponent(email)}&client_reference_id=${encodeURIComponent(String(email).toLowerCase())}`
            : STRIPE_OPERATOR_LINK;
    }

    function resolveLeague(league, teamA) {
        const raw = String(league || (teamA && teamA.league) || 'nba').toLowerCase();
        if (raw === 'nfl' || raw === 'nhl' || raw === 'ncaab') return raw;
        return 'nba';
    }

    function canonicalizeAbbr(league, abbr) {
        const clean = String(abbr || '').trim().toUpperCase();
        const map = ABBR_ALIASES[league] || {};
        return map[clean] || clean;
    }

    function parseKeyMetrics(team) {
        if (!team) return { leaders: {}, splits: {}, injuries: [] };
        let km = team.key_metrics;
        if (typeof km === 'string') {
            try { km = JSON.parse(km); } catch (e) { km = {}; }
        }
        if (!km || typeof km !== 'object' || Array.isArray(km)) {
            return { leaders: {}, splits: {}, injuries: [] };
        }
        return {
            leaders: km.leaders && typeof km.leaders === 'object' ? km.leaders : {},
            splits: km.splits && typeof km.splits === 'object' ? km.splits : {},
            injuries: Array.isArray(km.injuries) ? km.injuries : []
        };
    }

    function getMatchupKey(league, teamA, teamB) {
        return `${league}:${teamA.team_abbr}:${teamB.team_abbr}`;
    }

    function buildWhatIfPlayers(league, teamA, teamB) {
        const key = getMatchupKey(league, teamA, teamB);
        if (!whatIfToggleCache[key]) {
            whatIfToggleCache[key] = { A: {}, B: {} };
        }
        const saved = whatIfToggleCache[key];

        function extractSidePlayers(team, sideKey) {
            const km = parseKeyMetrics(team);
            const list = [];
            const seen = new Set();

            // 1. Listed injured players (default OFF / OUT -> toggling ON restores full swing)
            km.injuries.forEach(function (inj, idx) {
                if (!inj) return;
                const playerName = String(inj.player || inj.name || '').trim();
                if (!playerName) return;
                const norm = playerName.toLowerCase();
                if (seen.has(norm)) return;
                seen.add(norm);

                const status = String(inj.status || 'OUT').trim().toUpperCase();
                const id = `${sideKey}_inj_${idx}_${norm.replace(/[^a-z0-9]/g, '')}`;
                const defaultActive = false;
                if (typeof saved[sideKey][id] !== 'boolean') {
                    saved[sideKey][id] = defaultActive;
                }
                list.push({
                    id: id,
                    side: sideKey,
                    teamAbbr: team.team_abbr,
                    name: playerName,
                    statusLabel: status === 'DTD' ? 'DAY-TO-DAY' : status,
                    detail: String(inj.detail || inj.note || ''),
                    isInjuryListed: true,
                    defaultActive: defaultActive,
                    isActive: saved[sideKey][id]
                });
            });

            // 2. Primary healthy star leader (default ON / ACTIVE -> toggling OFF removes star impact)
            const leaderEntries = Object.values(km.leaders || {});
            for (let i = 0; i < leaderEntries.length; i++) {
                const entry = leaderEntries[i];
                if (!entry || !entry.name || entry.name === '—') continue;
                const starName = String(entry.name).trim();
                const norm = starName.toLowerCase();
                if (seen.has(norm)) continue;
                seen.add(norm);

                const id = `${sideKey}_star_${norm.replace(/[^a-z0-9]/g, '')}`;
                const defaultActive = true;
                if (typeof saved[sideKey][id] !== 'boolean') {
                    saved[sideKey][id] = defaultActive;
                }
                list.push({
                    id: id,
                    side: sideKey,
                    teamAbbr: team.team_abbr,
                    name: starName,
                    statusLabel: 'STAR ACTIVE',
                    detail: entry.value ? String(entry.value) : 'Primary Leader',
                    isInjuryListed: false,
                    defaultActive: defaultActive,
                    isActive: saved[sideKey][id]
                });
                break; // Keep compact: 1 healthy anchor star per team plus any listed injuries
            }

            return list;
        }

        return {
            A: extractSidePlayers(teamA, 'A'),
            B: extractSidePlayers(teamB, 'B')
        };
    }

    function computeWhatIfAdjustment(league, sidePlayers) {
        const cfg = LEAGUE_SIM_CONFIG[league] || LEAGUE_SIM_CONFIG.nba;
        let delta = 0;
        let ratingDelta = 0;

        (sidePlayers || []).forEach(function (p) {
            if (p.isActive === p.defaultActive) return;
            // Listed injury player toggled IN (+swing); active star toggled OUT (-swing)
            const direction = p.isActive && !p.defaultActive ? 1 : -1;
            delta += direction * cfg.injurySwing;
            ratingDelta += direction * cfg.ratingSwing;
        });

        return {
            scoreDelta: Number(delta.toFixed(2)),
            ratingDelta: Number(ratingDelta.toFixed(2))
        };
    }

    function randomNormal(mean, stdDev, rngFn) {
        const rand = typeof rngFn === 'function' ? rngFn : Math.random;
        let u1 = 0;
        let u2 = 0;
        while (u1 <= 1e-12) {
            u1 = rand();
        }
        u2 = rand();
        const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
        return mean + z * stdDev;
    }

    function toFiniteNum(val) {
        if (val === null || val === undefined || val === '') return null;
        const n = Number(val);
        return Number.isFinite(n) ? n : null;
    }

    function computeBaseMeans(league, teamA, teamB, liveSlateEntry, adjA, adjB) {
        const cfg = LEAGUE_SIM_CONFIG[league] || LEAGUE_SIM_CONFIG.nba;
        const kmA = parseKeyMetrics(teamA);
        const kmB = parseKeyMetrics(teamB);

        const homeSide = liveSlateEntry
            ? (liveSlateEntry.isTeamAHome ? 'A' : 'B')
            : 'B'; // TEAM B is labelled "(HOME / BENCHMARK)" in Comparator
        const homeBonusA = homeSide === 'A' ? cfg.homeAdv : 0;
        const homeBonusB = homeSide === 'B' ? cfg.homeAdv : 0;

        let meanA = cfg.defaultScore;
        let meanB = cfg.defaultScore;

        if (league === 'nba') {
            const offA = toFiniteNum(teamA.off_rating) ?? toFiniteNum(kmA.splits.off_rtg) ?? 113.5;
            const defA = toFiniteNum(teamA.def_rating) ?? toFiniteNum(kmA.splits.def_rtg) ?? 113.5;
            const offB = toFiniteNum(teamB.off_rating) ?? toFiniteNum(kmB.splits.off_rtg) ?? 113.5;
            const defB = toFiniteNum(teamB.def_rating) ?? toFiniteNum(kmB.splits.def_rtg) ?? 113.5;

            const ratingBaseA = (offA + defB) / 2;
            const ratingBaseB = (offB + defA) / 2;

            const ppgA = toFiniteNum(teamA.ppg) ?? toFiniteNum(kmA.splits.ppg);
            const oppA = toFiniteNum(teamA.opp_ppg) ?? toFiniteNum(kmA.splits.opp_ppg);
            const ppgB = toFiniteNum(teamB.ppg) ?? toFiniteNum(kmB.splits.ppg);
            const oppB = toFiniteNum(teamB.opp_ppg) ?? toFiniteNum(kmB.splits.opp_ppg);

            if (ppgA !== null && oppB !== null && ppgB !== null && oppA !== null) {
                const scoringBaseA = (ppgA + oppB) / 2;
                const scoringBaseB = (ppgB + oppA) / 2;
                meanA = 0.55 * ratingBaseA + 0.45 * scoringBaseA;
                meanB = 0.55 * ratingBaseB + 0.45 * scoringBaseB;
            } else {
                // Convert per-100 efficiency lightly to per-game pace
                meanA = ratingBaseA * 0.99;
                meanB = ratingBaseB * 0.99;
            }
        } else if (league === 'ncaab') {
            const offA = toFiniteNum(teamA.off_rating) ?? toFiniteNum(kmA.splits.ppg) ?? toFiniteNum(kmA.splits.off_rtg) ?? 74.5;
            const defA = toFiniteNum(teamA.def_rating) ?? toFiniteNum(kmA.splits.opp_ppg) ?? toFiniteNum(kmA.splits.def_rtg) ?? 74.5;
            const offB = toFiniteNum(teamB.off_rating) ?? toFiniteNum(kmB.splits.ppg) ?? toFiniteNum(kmB.splits.off_rtg) ?? 74.5;
            const defB = toFiniteNum(teamB.def_rating) ?? toFiniteNum(kmB.splits.opp_ppg) ?? toFiniteNum(kmB.splits.def_rtg) ?? 74.5;

            const ppgA = toFiniteNum(kmA.splits.ppg) ?? offA;
            const oppA = toFiniteNum(kmA.splits.opp_ppg) ?? defA;
            const ppgB = toFiniteNum(kmB.splits.ppg) ?? offB;
            const oppB = toFiniteNum(kmB.splits.opp_ppg) ?? defB;

            const effMeanA = (offA + defB) / 2;
            const effMeanB = (offB + defA) / 2;
            const ppgMeanA = (ppgA + oppB) / 2;
            const ppgMeanB = (ppgB + oppA) / 2;

            meanA = (effMeanA + ppgMeanA) / 2;
            meanB = (effMeanB + ppgMeanB) / 2;
        } else if (league === 'nfl') {
            const ppgA = toFiniteNum(teamA.ppg) ?? toFiniteNum(kmA.splits.ppg) ?? 22.5;
            const oppA = toFiniteNum(teamA.opp_ppg) ?? toFiniteNum(kmA.splits.opp_ppg) ?? 22.5;
            const ppgB = toFiniteNum(teamB.ppg) ?? toFiniteNum(kmB.splits.ppg) ?? 22.5;
            const oppB = toFiniteNum(teamB.opp_ppg) ?? toFiniteNum(kmB.splits.opp_ppg) ?? 22.5;

            meanA = (ppgA + oppB) / 2;
            meanB = (ppgB + oppA) / 2;
        } else {
            const gfA = toFiniteNum(teamA.gf_per_game) ?? toFiniteNum(kmA.splits.gf_per_game) ?? 3.05;
            const gaA = toFiniteNum(teamA.ga_per_game) ?? toFiniteNum(kmA.splits.ga_per_game) ?? 3.05;
            const gfB = toFiniteNum(teamB.gf_per_game) ?? toFiniteNum(kmB.splits.gf_per_game) ?? 3.05;
            const gaB = toFiniteNum(teamB.ga_per_game) ?? toFiniteNum(kmB.splits.ga_per_game) ?? 3.05;

            meanA = (gfA + gaB) / 2;
            meanB = (gfB + gaA) / 2;
        }

        const deltaA = adjA ? adjA.scoreDelta : 0;
        const deltaB = adjB ? adjB.scoreDelta : 0;

        return {
            meanA: Math.max(league === 'nhl' ? 1.2 : 10, meanA + homeBonusA + deltaA),
            meanB: Math.max(league === 'nhl' ? 1.2 : 10, meanB + homeBonusB + deltaB),
            homeSide: homeSide
        };
    }

    function parseMarketSpread(spreadStr, abbrA, abbrB, league) {
        if (!spreadStr) return null;
        const raw = String(spreadStr).trim().toUpperCase();
        if (!raw || raw === '—' || raw === '-') return null;
        if (raw === 'EVEN' || raw === 'PK' || raw === 'PICK') {
            return { teamALine: 0, teamBLine: 0, favAbbr: abbrB, display: 'PK' };
        }

        const match = raw.match(/^([A-Z0-9]+)\s*([+-]?\d+(?:\.\d+)?)$/);
        if (!match) return null;

        const favToken = canonicalizeAbbr(league, match[1]);
        const lineNum = parseFloat(match[2]);
        if (!Number.isFinite(lineNum)) return null;

        const canonA = canonicalizeAbbr(league, abbrA);
        const canonB = canonicalizeAbbr(league, abbrB);

        if (favToken === canonA) {
            return {
                teamALine: lineNum,
                teamBLine: -lineNum,
                favAbbr: abbrA,
                display: raw
            };
        }
        if (favToken === canonB) {
            return {
                teamALine: -lineNum,
                teamBLine: lineNum,
                favAbbr: abbrB,
                display: raw
            };
        }
        return null;
    }

    function simulateSingleGame(league, baseMeans, rngFn) {
        const cfg = LEAGUE_SIM_CONFIG[league] || LEAGUE_SIM_CONFIG.nba;
        const rand = typeof rngFn === 'function' ? rngFn : Math.random;

        let scoreA = Math.max(0, Math.round(randomNormal(baseMeans.meanA, cfg.stdDev, rand)));
        let scoreB = Math.max(0, Math.round(randomNormal(baseMeans.meanB, cfg.stdDev, rand)));

        // Floor realistic basketball minimum to keep Gaussian tails plausible
        if (league === 'nba') {
            scoreA = Math.max(72, scoreA);
            scoreB = Math.max(72, scoreB);
        } else if (league === 'ncaab') {
            scoreA = Math.max(42, scoreA);
            scoreB = Math.max(42, scoreB);
        }

        let wentToOt = false;
        if (scoreA === scoreB) {
            wentToOt = true;
            const edge = baseMeans.meanA - baseMeans.meanB;
            const otSlope = league === 'nhl' ? 0.08 : 0.025;
            const pAOt = Math.min(0.68, Math.max(0.32, 0.5 + edge * otSlope));
            const aWinsOt = rand() < pAOt;
            if (league === 'nhl') {
                if (aWinsOt) scoreA += 1;
                else scoreB += 1;
            } else if (league === 'nfl') {
                if (aWinsOt) scoreA += 3;
                else scoreB += 3;
            } else {
                const otBase = league === 'ncaab' ? 7 : 9;
                const otPtsWinner = otBase + Math.floor(rand() * 5);
                const otPtsLoser = Math.max(3, otPtsWinner - (1 + Math.floor(rand() * 4)));
                if (aWinsOt) {
                    scoreA += otPtsWinner;
                    scoreB += otPtsLoser;
                } else {
                    scoreB += otPtsWinner;
                    scoreA += otPtsLoser;
                }
            }
        }

        return { scoreA, scoreB, wentToOt };
    }

    function runMonteCarloSimulation(league, teamA, teamB, liveSlateEntry, adjustments, simCount, rngFn) {
        const resolvedLeague = resolveLeague(league, teamA);
        const runs = Number.isFinite(simCount) && simCount > 0 ? Math.round(simCount) : DEFAULT_SIM_COUNT;
        const adjA = adjustments && adjustments.A ? adjustments.A : { scoreDelta: 0, ratingDelta: 0 };
        const adjB = adjustments && adjustments.B ? adjustments.B : { scoreDelta: 0, ratingDelta: 0 };

        const startMs = typeof performance !== 'undefined' && typeof performance.now === 'function'
            ? performance.now()
            : Date.now();

        const baseMeans = computeBaseMeans(resolvedLeague, teamA, teamB, liveSlateEntry, adjA, adjB);
        const parsedSpread = liveSlateEntry
            ? parseMarketSpread(liveSlateEntry.spread, teamA.team_abbr, teamB.team_abbr, resolvedLeague)
            : null;
        const marketTotal = liveSlateEntry && liveSlateEntry.total !== null && liveSlateEntry.total !== undefined
            ? toFiniteNum(liveSlateEntry.total)
            : null;

        let totalScoreA = 0;
        let totalScoreB = 0;
        let winsA = 0;
        let winsB = 0;
        let coverUnitsA = 0;
        let coverUnitsB = 0;
        let overUnits = 0;
        let underUnits = 0;

        for (let i = 0; i < runs; i++) {
            const game = simulateSingleGame(resolvedLeague, baseMeans, rngFn);
            totalScoreA += game.scoreA;
            totalScoreB += game.scoreB;

            if (game.scoreA > game.scoreB) winsA += 1;
            else winsB += 1;

            if (parsedSpread) {
                const marginAWithSpread = game.scoreA + parsedSpread.teamALine - game.scoreB;
                if (marginAWithSpread > 0) {
                    coverUnitsA += 1;
                } else if (marginAWithSpread < 0) {
                    coverUnitsB += 1;
                } else {
                    coverUnitsA += 0.5;
                    coverUnitsB += 0.5;
                }
            }

            if (marketTotal !== null) {
                const combined = game.scoreA + game.scoreB;
                if (combined > marketTotal) {
                    overUnits += 1;
                } else if (combined < marketTotal) {
                    underUnits += 1;
                } else {
                    overUnits += 0.5;
                    underUnits += 0.5;
                }
            }
        }

        const endMs = typeof performance !== 'undefined' && typeof performance.now === 'function'
            ? performance.now()
            : Date.now();

        const avgScoreA = totalScoreA / runs;
        const avgScoreB = totalScoreB / runs;
        const winProbA = Number(((winsA / runs) * 100).toFixed(1));
        const winProbB = Number((100 - winProbA).toFixed(1));

        let coverProbA = null;
        let coverProbB = null;
        if (parsedSpread) {
            coverProbA = Number(((coverUnitsA / runs) * 100).toFixed(1));
            coverProbB = Number((100 - coverProbA).toFixed(1));
        }

        let overProb = null;
        let underProb = null;
        if (marketTotal !== null) {
            overProb = Number(((overUnits / runs) * 100).toFixed(1));
            underProb = Number((100 - overProb).toFixed(1));
        }

        const edgeLabel = buildEdgeLeanLabel(teamA, teamB, parsedSpread, marketTotal, coverProbA, coverProbB, overProb, underProb, winProbA, winProbB);

        return {
            league: resolvedLeague,
            runs: runs,
            elapsedMs: Math.max(1, Math.round(endMs - startMs)),
            homeSide: baseMeans.homeSide,
            avgScoreA: avgScoreA,
            avgScoreB: avgScoreB,
            projectedTotal: avgScoreA + avgScoreB,
            projectedMarginA: avgScoreA - avgScoreB,
            winProbA: winProbA,
            winProbB: winProbB,
            parsedSpread: parsedSpread,
            marketTotal: marketTotal,
            coverProbA: coverProbA,
            coverProbB: coverProbB,
            overProb: overProb,
            underProb: underProb,
            edgeLabel: edgeLabel
        };
    }

    function formatSignedLine(num) {
        if (!Number.isFinite(num)) return '';
        if (num === 0) return 'PK';
        return (num > 0 ? '+' : '') + num;
    }

    function buildEdgeLeanLabel(teamA, teamB, parsedSpread, marketTotal, coverProbA, coverProbB, overProb, underProb, winProbA, winProbB) {
        const candidates = [];

        if (parsedSpread && coverProbA !== null && coverProbB !== null) {
            if (coverProbA >= 53.5) {
                candidates.push({
                    prob: coverProbA,
                    label: `VALUE LEAN: ${teamA.team_abbr} ${formatSignedLine(parsedSpread.teamALine)} (${coverProbA.toFixed(1)}%)`
                });
            } else if (coverProbB >= 53.5) {
                candidates.push({
                    prob: coverProbB,
                    label: `VALUE LEAN: ${teamB.team_abbr} ${formatSignedLine(parsedSpread.teamBLine)} (${coverProbB.toFixed(1)}%)`
                });
            }
        }

        if (marketTotal !== null && overProb !== null && underProb !== null) {
            if (overProb >= 53.5) {
                candidates.push({
                    prob: overProb,
                    label: `VALUE LEAN: OVER ${marketTotal} (${overProb.toFixed(1)}%)`
                });
            } else if (underProb >= 53.5) {
                candidates.push({
                    prob: underProb,
                    label: `VALUE LEAN: UNDER ${marketTotal} (${underProb.toFixed(1)}%)`
                });
            }
        }

        if (candidates.length > 0) {
            candidates.sort(function (a, b) { return b.prob - a.prob; });
            return candidates[0].label;
        }

        if (parsedSpread || marketTotal !== null) {
            return 'EFFICIENT MARKET • SHARP SPLIT NEAR 50%';
        }

        if (Math.abs(winProbA - winProbB) >= 12) {
            const fav = winProbA >= winProbB ? teamA.team_abbr : teamB.team_abbr;
            const favProb = Math.max(winProbA, winProbB).toFixed(1);
            return `MODEL FAVORITE: ${fav} (${favProb}% WIN)`;
        }
        return 'TOSS-UP MATCHUP • RAZOR-THIN EDGE';
    }

    function pickTeamLeaderName(team, fallbackList, idx) {
        const km = parseKeyMetrics(team);
        const vals = Object.values(km.leaders || {});
        for (let i = 0; i < vals.length; i++) {
            if (vals[i] && vals[i].name && vals[i].name !== '—') {
                return String(vals[i].name);
            }
        }
        return fallbackList[idx % fallbackList.length];
    }

    function splitScoreAcrossPeriods(total, numPeriods, league, rngFn) {
        const rand = typeof rngFn === 'function' ? rngFn : Math.random;
        const parts = new Array(numPeriods).fill(0);
        let remaining = Math.max(0, Math.round(total));

        if (league === 'nhl') {
            for (let i = 0; i < remaining; i++) {
                parts[Math.floor(rand() * numPeriods)] += 1;
            }
            return parts;
        }

        if (league === 'nfl') {
            const scoringChunks = [];
            while (remaining >= 7) {
                if (remaining === 8 || remaining === 10 || remaining === 11) break;
                const playPts = rand() < 0.62 ? 7 : 3;
                if (remaining - playPts >= 0) {
                    scoringChunks.push(playPts);
                    remaining -= playPts;
                } else {
                    break;
                }
            }
            while (remaining >= 3) {
                scoringChunks.push(3);
                remaining -= 3;
            }
            if (remaining > 0) scoringChunks.push(remaining);
            scoringChunks.forEach(function (pts) {
                parts[Math.floor(rand() * numPeriods)] += pts;
            });
            return parts;
        }

        // NBA smooth quarter shares summing strictly to total
        let rawWeights = [];
        let weightSum = 0;
        for (let q = 0; q < numPeriods; q++) {
            const w = 0.8 + rand() * 0.4;
            rawWeights.push(w);
            weightSum += w;
        }
        let assigned = 0;
        for (let q = 0; q < numPeriods - 1; q++) {
            const val = Math.round((rawWeights[q] / weightSum) * remaining);
            parts[q] = val;
            assigned += val;
        }
        parts[numPeriods - 1] = Math.max(0, remaining - assigned);
        return parts;
    }

    function buildPlayByPlayTimeline(league, teamA, teamB, liveSlateEntry, adjustments, rngFn) {
        const resolvedLeague = resolveLeague(league, teamA);
        const cfg = LEAGUE_SIM_CONFIG[resolvedLeague] || LEAGUE_SIM_CONFIG.nba;
        const baseMeans = computeBaseMeans(resolvedLeague, teamA, teamB, liveSlateEntry, adjustments && adjustments.A, adjustments && adjustments.B);
        const game = simulateSingleGame(resolvedLeague, baseMeans, rngFn);

        const regPeriods = cfg.periods.length;
        const regScoreA = game.wentToOt && resolvedLeague === 'nhl' && game.scoreA > game.scoreB ? game.scoreA - 1 : (game.wentToOt && resolvedLeague !== 'nhl' ? Math.max(0, game.scoreA - (resolvedLeague === 'nfl' && game.scoreA > game.scoreB ? 3 : 0)) : game.scoreA);
        const regScoreB = game.wentToOt && resolvedLeague === 'nhl' && game.scoreB > game.scoreA ? game.scoreB - 1 : (game.wentToOt && resolvedLeague !== 'nhl' ? Math.max(0, game.scoreB - (resolvedLeague === 'nfl' && game.scoreB > game.scoreA ? 3 : 0)) : game.scoreB);

        const splitsA = splitScoreAcrossPeriods(regScoreA, regPeriods, resolvedLeague, rngFn);
        const splitsB = splitScoreAcrossPeriods(regScoreB, regPeriods, resolvedLeague, rngFn);

        const starA = pickTeamLeaderName(teamA, ['Lead Scorer', 'Franchise Star'], 0);
        const starB = pickTeamLeaderName(teamB, ['Top Option', 'Primary Playmaker'], 1);

        const verbsByLeague = {
            nba: [
                function (star, abbr) { return `${star} drills a deep step-back 3 — ${abbr} +3`; },
                function (star, abbr) { return `${star} finishes the transition lob — ${abbr} builds momentum`; },
                function (star, abbr) { return `${star} buries back-to-back pull-ups — ${abbr} sparks a run`; },
                function (star, abbr) { return `${star} attacks the rim for a clutch And-1 — ${abbr} surges`; }
            ],
            nfl: [
                function (star, abbr) { return `${star} fires a 26-yd TD strike down the seam — ${abbr} +7`; },
                function (star, abbr) { return `${star} converts 3rd & 9 to extend the drive — ${abbr} in red zone`; },
                function (star, abbr) { return `${star} escapes the pocket for a chunk gain — ${abbr} chains moving`; },
                function (star, abbr) { return `${star} leads a crisp two-minute scoring drive — ${abbr} pulls ahead`; }
            ],
            nhl: [
                function (star, abbr) { return `${star} snaps a top-shelf wrist shot — ${abbr} lights the lamp`; },
                function (star, abbr) { return `${star} threads a one-timer on the power play — ${abbr} scores`; },
                function (star, abbr) { return `${star} buries a breakaway backhander — ${abbr} takes control`; }
            ],
            ncaab: [
                function (star, abbr) { return `${star} drills a deep 3 from the logo — ${abbr} ignites the crowd`; },
                function (star, abbr) { return `${star} finishes in transition to electrify the student section — ${abbr} surges`; },
                function (star, abbr) { return `${star} hits back-to-back mid-range jumpers — ${abbr} extends the lead`; }
            ]
        };
        const verbs = verbsByLeague[resolvedLeague] || verbsByLeague.nba;

        const frames = [];
        let runningA = 0;
        let runningB = 0;

        for (let i = 0; i < regPeriods; i++) {
            runningA += splitsA[i];
            runningB += splitsB[i];
            if (i === regPeriods - 1 && !game.wentToOt) {
                runningA = game.scoreA;
                runningB = game.scoreB;
            }
            const leadSideA = splitsA[i] >= splitsB[i];
            const activeStar = leadSideA ? starA : starB;
            const activeAbbr = leadSideA ? teamA.team_abbr : teamB.team_abbr;
            const pbpLine = verbs[i % verbs.length](activeStar, activeAbbr);

            frames.push({
                period: cfg.periods[i],
                scoreA: runningA,
                scoreB: runningB,
                progressPct: Math.round(((i + 1) / (regPeriods + (game.wentToOt ? 2 : 1))) * 100),
                pbp: pbpLine,
                isFinal: false
            });
        }

        if (game.wentToOt) {
            const otWinnerStar = game.scoreA > game.scoreB ? starA : starB;
            const otWinnerAbbr = game.scoreA > game.scoreB ? teamA.team_abbr : teamB.team_abbr;
            frames.push({
                period: 'OT',
                scoreA: game.scoreA,
                scoreB: game.scoreB,
                progressPct: 86,
                pbp: `OVERTIME THRILLER: ${otWinnerStar} delivers the game-winner for ${otWinnerAbbr}!`,
                isFinal: false
            });
        }

        const winnerAbbr = game.scoreA >= game.scoreB ? teamA.team_abbr : teamB.team_abbr;
        const margin = Math.abs(game.scoreA - game.scoreB);
        frames.push({
            period: 'FINAL',
            scoreA: game.scoreA,
            scoreB: game.scoreB,
            progressPct: 100,
            pbp: `FINAL BOX SCORE: ${winnerAbbr} takes it by ${margin} (${teamA.team_abbr} ${game.scoreA} – ${teamB.team_abbr} ${game.scoreB})`,
            isFinal: true
        });

        return {
            frames: frames,
            tickMs: game.wentToOt ? Math.round(cfg.tickMs * 0.85) : cfg.tickMs
        };
    }

    function stopMatchupSimulatorAnimation() {
        activeSimTimers.forEach(function (tid) {
            clearTimeout(tid);
        });
        activeSimTimers = [];
        isLiveSimPlaying = false;
    }

    function ensureThemeStylesInjected() {
        if (typeof document === 'undefined') return;
        if (document.getElementById('matchup-simulator-theme-styles')) return;
        const style = document.createElement('style');
        style.id = 'matchup-simulator-theme-styles';
        style.textContent = `
            html[data-theme="light"] #compare-simulator-slot [data-sim-paywall-overlay="true"] {
                background: rgba(255, 255, 255, 0.84) !important;
                border-color: #cbd5e1 !important;
                box-shadow: 0 10px 30px rgba(15, 23, 42, 0.12) !important;
            }
            html[data-theme="light"] #compare-simulator-slot [data-sim-paywall-blur="true"] {
                opacity: 0.42;
            }
            html[data-theme="light"] #compare-simulator-slot .sim-chip-active {
                background-color: #ecfdf5 !important;
                border-color: #059669 !important;
                color: #065f46 !important;
            }
            html[data-theme="light"] #compare-simulator-slot .sim-chip-out {
                background-color: #fff1f2 !important;
                border-color: #fecdd3 !important;
                color: #9f1239 !important;
            }
        `;
        document.head.appendChild(style);
    }

    function renderWhatIfPillsHtml(league, playersA, playersB, interactive) {
        const cfg = LEAGUE_SIM_CONFIG[league] || LEAGUE_SIM_CONFIG.nba;

        function renderSideList(players, accentSide) {
            if (!players || players.length === 0) {
                return '<div class="font-mono text-[10px] text-slate-500">No toggleable rotation flags</div>';
            }
            return players.map(function (p) {
                const isModified = p.isActive !== p.defaultActive;
                const tagText = p.isActive
                    ? (p.isInjuryListed ? `SIM IN (+${cfg.injurySwing} ${cfg.unit})` : 'IN LINEUP')
                    : (p.isInjuryListed ? p.statusLabel : `SIM OUT (-${cfg.injurySwing} ${cfg.unit})`);
                const cls = p.isActive
                    ? 'sim-chip-active bg-emerald-500/15 border-emerald-400/50 text-emerald-300 hover:bg-emerald-500/25'
                    : 'sim-chip-out bg-amber-500/10 border-amber-400/35 text-slate-300 opacity-80 hover:opacity-100';
                const nameCls = p.isActive ? 'font-bold text-white' : 'line-through text-slate-400';
                const modRing = isModified ? ' ring-1 ring-cyanAccent/60' : '';
                const interactiveCls = interactive ? 'cursor-pointer' : 'cursor-default pointer-events-none';

                return (
                    `<button type="button" data-sim-toggle-id="${escapeHtml(p.id)}" data-sim-side="${accentSide}" class="sim-whatif-pill inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border font-mono text-[10px] transition-all text-left ${cls}${modRing} ${interactiveCls}">` +
                        `<span class="w-1.5 h-1.5 rounded-full ${p.isActive ? 'bg-neon' : 'bg-amber-400'} shrink-0"></span>` +
                        `<span class="${nameCls} truncate max-w-[130px]">${escapeHtml(p.name)}</span>` +
                        `<span class="px-1.5 py-0.5 rounded bg-black/40 text-[8.5px] font-black uppercase tracking-wider shrink-0">${escapeHtml(tagText)}</span>` +
                    `</button>`
                );
            }).join('');
        }

        return (
            '<div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">' +
                '<div class="bg-black/40 border border-white/10 rounded-xl p-2.5 space-y-1.5">' +
                    '<div class="font-mono text-[9px] font-bold uppercase tracking-widest text-cyanAccent">WHAT-IF TOGGLES • TEAM A</div>' +
                    '<div class="flex flex-wrap gap-1.5">' + renderSideList(playersA, 'A') + '</div>' +
                '</div>' +
                '<div class="bg-black/40 border border-white/10 rounded-xl p-2.5 space-y-1.5">' +
                    '<div class="font-mono text-[9px] font-bold uppercase tracking-widest text-neon">WHAT-IF TOGGLES • TEAM B</div>' +
                    '<div class="flex flex-wrap gap-1.5">' + renderSideList(playersB, 'B') + '</div>' +
                '</div>' +
            '</div>'
        );
    }

    function formatAvgScore(league, val) {
        if (!Number.isFinite(val)) return '—';
        return league === 'nhl' ? val.toFixed(1) : val.toFixed(1);
    }

    function renderMonteCarloBodyHtml(league, teamA, teamB, sim, players, interactive) {
        const scoreA = formatAvgScore(league, sim.avgScoreA);
        const scoreB = formatAvgScore(league, sim.avgScoreB);
        const homeMarkerA = sim.homeSide === 'A' ? ' • HOME' : '';
        const homeMarkerB = sim.homeSide === 'B' ? ' • HOME' : '';

        const spreadBlockHtml = (sim.parsedSpread && sim.coverProbA !== null)
            ? (
                '<div class="bg-black/45 border border-white/10 rounded-xl p-3 space-y-2">' +
                    '<div class="flex items-center justify-between font-mono text-[10px] uppercase">' +
                        '<span class="text-slate-400 font-bold">SPREAD COVER % (' + escapeHtml(sim.parsedSpread.display) + ')</span>' +
                        '<span class="text-white font-black">' + escapeHtml(teamA.team_abbr) + ' ' + sim.coverProbA.toFixed(1) + '% / ' + escapeHtml(teamB.team_abbr) + ' ' + sim.coverProbB.toFixed(1) + '%</span>' +
                    '</div>' +
                    '<div class="w-full h-2 rounded-full bg-white/10 overflow-hidden flex">' +
                        '<div class="h-full bg-cyanAccent transition-all duration-300" style="width:' + sim.coverProbA + '%"></div>' +
                        '<div class="h-full bg-neon transition-all duration-300" style="width:' + sim.coverProbB + '%"></div>' +
                    '</div>' +
                '</div>'
            )
            : '';

        const totalBlockHtml = (sim.marketTotal !== null && sim.overProb !== null)
            ? (
                '<div class="bg-black/45 border border-white/10 rounded-xl p-3 space-y-2">' +
                    '<div class="flex items-center justify-between font-mono text-[10px] uppercase">' +
                        '<span class="text-slate-400 font-bold">TOTAL O/U ' + escapeHtml(String(sim.marketTotal)) + '</span>' +
                        '<span class="text-white font-black">OVER ' + sim.overProb.toFixed(1) + '% / UNDER ' + sim.underProb.toFixed(1) + '%</span>' +
                    '</div>' +
                    '<div class="w-full h-2 rounded-full bg-white/10 overflow-hidden flex">' +
                        '<div class="h-full bg-emerald-400 transition-all duration-300" style="width:' + sim.overProb + '%"></div>' +
                        '<div class="h-full bg-amber-400 transition-all duration-300" style="width:' + sim.underProb + '%"></div>' +
                    '</div>' +
                '</div>'
            )
            : '';

        const marketGridHtml = (spreadBlockHtml || totalBlockHtml)
            ? '<div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">' + spreadBlockHtml + totalBlockHtml + '</div>'
            : '<div class="bg-black/35 border border-white/10 rounded-xl px-3 py-2 font-mono text-[10px] text-slate-400">Live DraftKings spread &amp; total cover probabilities auto-activate whenever these two teams share an active slate line.</div>';

        return (
            '<div class="space-y-3">' +
                '<!-- Projected Final Score + Edge Lean -->' +
                '<div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">' +
                    '<div class="bg-black/45 border border-cyanAccent/30 rounded-xl p-3 flex items-center justify-between">' +
                        '<div>' +
                            '<div class="font-mono text-[9px] text-cyanAccent uppercase font-bold">' + escapeHtml(teamA.team_abbr) + homeMarkerA + '</div>' +
                            '<div class="font-impact text-2xl font-black text-white tabular-nums">' + scoreA + '</div>' +
                        '</div>' +
                        '<div class="text-right">' +
                            '<div class="font-mono text-[9px] text-slate-400 uppercase">WIN %</div>' +
                            '<div class="font-mono text-sm font-black text-cyanAccent tabular-nums">' + sim.winProbA.toFixed(1) + '%</div>' +
                        '</div>' +
                    '</div>' +
                    '<div class="bg-black/55 border border-white/15 rounded-xl p-3 flex flex-col items-center justify-center text-center">' +
                        '<div class="font-mono text-[9px] text-slate-400 uppercase tracking-widest">PROJ TOTAL</div>' +
                        '<div class="font-mono text-base font-black text-white tabular-nums mt-0.5">' + sim.projectedTotal.toFixed(1) + '</div>' +
                        '<div class="mt-1 px-2 py-0.5 rounded-full bg-neon/15 border border-neon/40 font-mono text-[9px] font-black text-neon uppercase tracking-wide">' + escapeHtml(sim.edgeLabel) + '</div>' +
                    '</div>' +
                    '<div class="bg-black/45 border border-neon/30 rounded-xl p-3 flex items-center justify-between">' +
                        '<div>' +
                            '<div class="font-mono text-[9px] text-neon uppercase font-bold">' + escapeHtml(teamB.team_abbr) + homeMarkerB + '</div>' +
                            '<div class="font-impact text-2xl font-black text-white tabular-nums">' + scoreB + '</div>' +
                        '</div>' +
                        '<div class="text-right">' +
                            '<div class="font-mono text-[9px] text-slate-400 uppercase">WIN %</div>' +
                            '<div class="font-mono text-sm font-black text-neon tabular-nums">' + sim.winProbB.toFixed(1) + '%</div>' +
                        '</div>' +
                    '</div>' +
                '</div>' +

                '<!-- Win Probability Split Bar -->' +
                '<div class="bg-black/45 border border-white/10 rounded-xl p-3 space-y-1.5">' +
                    '<div class="flex items-center justify-between font-mono text-[10px] font-bold uppercase">' +
                        '<span class="text-cyanAccent">' + escapeHtml(teamA.team_abbr) + ' ' + sim.winProbA.toFixed(1) + '%</span>' +
                        '<span class="text-slate-400">1,000-RUN WIN PROBABILITY</span>' +
                        '<span class="text-neon">' + escapeHtml(teamB.team_abbr) + ' ' + sim.winProbB.toFixed(1) + '%</span>' +
                    '</div>' +
                    '<div class="w-full h-2.5 rounded-full bg-white/10 overflow-hidden flex">' +
                        '<div class="h-full bg-gradient-to-r from-cyanAccent to-sky-400 transition-all duration-300" style="width:' + sim.winProbA + '%"></div>' +
                        '<div class="h-full bg-gradient-to-r from-emerald-400 to-neon transition-all duration-300" style="width:' + sim.winProbB + '%"></div>' +
                    '</div>' +
                '</div>' +

                marketGridHtml +
                renderWhatIfPillsHtml(league, players.A, players.B, interactive) +
            '</div>'
        );
    }

    function renderMatchupSimulator(containerEl, league, teamA, teamB, liveSlateEntry, isOperator, options) {
        if (!containerEl || !teamA || !teamB) return null;
        ensureThemeStylesInjected();
        stopMatchupSimulatorAnimation();

        const resolvedLeague = resolveLeague(league, teamA);
        const cfg = LEAGUE_SIM_CONFIG[resolvedLeague] || LEAGUE_SIM_CONFIG.nba;
        const userEmail = (options && options.userEmail) ? String(options.userEmail) : '';
        const checkoutUrl = buildStripeCheckoutUrl(userEmail);
        const matchupKey = getMatchupKey(resolvedLeague, teamA, teamB);
        const players = buildWhatIfPlayers(resolvedLeague, teamA, teamB);

        const adjustments = {
            A: computeWhatIfAdjustment(resolvedLeague, players.A),
            B: computeWhatIfAdjustment(resolvedLeague, players.B)
        };

        const simResult = runMonteCarloSimulation(
            resolvedLeague,
            teamA,
            teamB,
            liveSlateEntry,
            adjustments,
            DEFAULT_SIM_COUNT
        );
        lastSimResultCache[matchupKey] = simResult;

        const homeBadgeText = simResult.homeSide === 'A'
            ? `${teamA.team_abbr} HOME (+${cfg.homeAdv})`
            : `${teamB.team_abbr} HOME (+${cfg.homeAdv})`;

        const gatedMonteCarloHtml = isOperator
            ? (
                '<div class="space-y-3" data-sim-unlocked="true">' +
                    '<div class="flex flex-wrap items-center justify-between gap-2">' +
                        '<div class="flex items-center gap-2">' +
                            '<span class="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/50 font-mono text-[9px] font-black uppercase text-emerald-300">OPERATOR UNLOCKED</span>' +
                            '<span class="font-mono text-[10px] text-slate-400">' + simResult.runs.toLocaleString() + ' RUNS • ' + simResult.elapsedMs + 'MS</span>' +
                        '</div>' +
                        '<button type="button" id="sim-resim-btn" class="px-3 py-1.5 rounded-xl bg-neon/15 hover:bg-neon text-neon hover:text-background border border-neon/50 font-mono text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer">&#127922; RE-SIM 1,000x</button>' +
                    '</div>' +
                    renderMonteCarloBodyHtml(resolvedLeague, teamA, teamB, simResult, players, true) +
                '</div>'
            )
            : (
                '<div class="relative rounded-2xl border border-amber-400/40 bg-black/50 p-3 sm:p-4 overflow-hidden" data-sim-paywall="true">' +
                    '<div class="blur-[5px] select-none pointer-events-none opacity-65 transition-all" data-sim-paywall-blur="true">' +
                        renderMonteCarloBodyHtml(resolvedLeague, teamA, teamB, simResult, players, false) +
                    '</div>' +
                    '<div class="relative sm:absolute sm:inset-0 z-10 mt-3 sm:mt-0 flex items-center justify-center p-2 sm:p-4">' +
                        '<div data-sim-paywall-overlay="true" class="w-full max-w-md rounded-2xl bg-black/85 backdrop-blur-md border border-amber-400/55 p-4 text-center space-y-2.5 shadow-[0_0_28px_rgba(245,158,11,0.2)]">' +
                            '<div class="font-heading font-black text-xs sm:text-sm uppercase tracking-wider text-white">&#9889; OPERATOR MONTE CARLO SIMULATOR</div>' +
                            '<p class="font-mono text-[11px] text-slate-300 leading-relaxed">Unlock 1,000-run spread &amp; total cover probabilities plus live What-If injury toggles across NBA, NFL &amp; NHL.</p>' +
                            '<a href="' + escapeHtml(checkoutUrl) + '" target="_blank" rel="noopener noreferrer" data-sim-upgrade-cta="true" class="inline-flex w-full items-center justify-center py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyanAccent via-emerald-400 to-neon hover:brightness-110 text-background font-heading font-black text-xs uppercase tracking-wider shadow-[0_0_20px_rgba(6,182,212,0.35)] transition-all no-underline">' +
                                'UNLOCK OPERATOR ($9.99/MO)' +
                            '</a>' +
                        '</div>' +
                    '</div>' +
                '</div>'
            );

        containerEl.innerHTML =
            '<div class="bg-black/45 border border-neon/30 rounded-2xl p-4 sm:p-5 space-y-4 shadow-[0_0_24px_rgba(57,255,20,0.08)]" data-matchup-simulator="true" data-league="' + escapeHtml(resolvedLeague) + '">' +
                '<!-- Simulator Header & Free 10s Live Sim Button -->' +
                '<div class="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-white/10">' +
                    '<div class="space-y-0.5">' +
                        '<div class="flex items-center gap-2">' +
                            '<span class="w-2 h-2 rounded-full bg-neon animate-pulse"></span>' +
                            '<h3 class="font-heading font-extrabold text-xs uppercase tracking-widest text-white">QUANT MATCHUP SIMULATOR // ' + escapeHtml(cfg.label) + '</h3>' +
                            '<span class="px-2 py-0.5 rounded bg-white/5 border border-white/10 font-mono text-[9px] text-slate-300 uppercase">' + escapeHtml(homeBadgeText) + '</span>' +
                        '</div>' +
                        '<p class="font-mono text-[10px] text-slate-400">Box-Muller Gaussian engine • Live injury &amp; rating adjustments</p>' +
                    '</div>' +
                    '<button type="button" id="sim-watch-live-btn" class="px-3.5 py-2 rounded-xl bg-gradient-to-r from-cyanAccent/20 to-neon/20 hover:from-cyanAccent hover:to-neon text-neon hover:text-background border border-neon/50 font-mono text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer shrink-0">&#9654; WATCH 1 LIVE SIM</button>' +
                '</div>' +

                '<!-- Free Animated Gamecast Sim Stage -->' +
                '<div id="sim-live-gamecast-stage" class="hidden rounded-2xl bg-black/60 border border-cyanAccent/35 p-3.5 space-y-2.5">' +
                    '<div class="flex items-center justify-between gap-2">' +
                        '<span id="sim-live-period-pill" class="px-2.5 py-0.5 rounded-full bg-redAccent/20 border border-redAccent/45 font-mono text-[10px] font-black text-redAccent uppercase tracking-widest">Q1</span>' +
                        '<div class="flex items-center gap-4 font-mono text-sm sm:text-base font-black tabular-nums">' +
                            '<span class="text-cyanAccent">' + escapeHtml(teamA.team_abbr) + ' <span id="sim-live-score-a" class="text-white">0</span></span>' +
                            '<span class="text-slate-500 text-xs">VS</span>' +
                            '<span class="text-neon">' + escapeHtml(teamB.team_abbr) + ' <span id="sim-live-score-b" class="text-white">0</span></span>' +
                        '</div>' +
                        '<span id="sim-live-clock-status" class="font-mono text-[9px] text-cyanAccent uppercase tracking-wider">SIMULATING...</span>' +
                    '</div>' +
                    '<div class="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">' +
                        '<div id="sim-live-progress-bar" class="h-full bg-gradient-to-r from-cyanAccent to-neon transition-all duration-500" style="width: 0%"></div>' +
                    '</div>' +
                    '<div id="sim-live-pbp-line" class="font-mono text-xs text-slate-200 leading-snug">Initializing matchup sim...</div>' +
                '</div>' +

                gatedMonteCarloHtml +
            '</div>';

        const watchBtn = document.getElementById('sim-watch-live-btn');
        if (watchBtn) {
            watchBtn.addEventListener('click', function () {
                if (isLiveSimPlaying) {
                    stopMatchupSimulatorAnimation();
                    watchBtn.innerHTML = '&#9654; WATCH 1 LIVE SIM';
                    const statusEl = document.getElementById('sim-live-clock-status');
                    if (statusEl) statusEl.textContent = 'PAUSED';
                    return;
                }

                const stage = document.getElementById('sim-live-gamecast-stage');
                const periodEl = document.getElementById('sim-live-period-pill');
                const scoreAEl = document.getElementById('sim-live-score-a');
                const scoreBEl = document.getElementById('sim-live-score-b');
                const statusEl = document.getElementById('sim-live-clock-status');
                const barEl = document.getElementById('sim-live-progress-bar');
                const pbpEl = document.getElementById('sim-live-pbp-line');
                if (!stage) return;

                stopMatchupSimulatorAnimation();
                isLiveSimPlaying = true;
                watchBtn.innerHTML = '&#9209; STOP SIM';
                stage.classList.remove('hidden');

                const latestPlayers = buildWhatIfPlayers(resolvedLeague, teamA, teamB);
                const latestAdj = {
                    A: computeWhatIfAdjustment(resolvedLeague, latestPlayers.A),
                    B: computeWhatIfAdjustment(resolvedLeague, latestPlayers.B)
                };
                const timeline = buildPlayByPlayTimeline(resolvedLeague, teamA, teamB, liveSlateEntry, latestAdj);

                timeline.frames.forEach(function (frame, idx) {
                    const tid = setTimeout(function () {
                        if (periodEl) {
                            periodEl.textContent = frame.period;
                            periodEl.className = frame.isFinal
                                ? 'px-2.5 py-0.5 rounded-full bg-neon/20 border border-neon/50 font-mono text-[10px] font-black text-neon uppercase tracking-widest'
                                : 'px-2.5 py-0.5 rounded-full bg-redAccent/20 border border-redAccent/45 font-mono text-[10px] font-black text-redAccent uppercase tracking-widest animate-pulse';
                        }
                        if (scoreAEl) scoreAEl.textContent = String(frame.scoreA);
                        if (scoreBEl) scoreBEl.textContent = String(frame.scoreB);
                        if (barEl) barEl.style.width = `${frame.progressPct}%`;
                        if (pbpEl) pbpEl.textContent = frame.pbp;
                        if (statusEl) statusEl.textContent = frame.isFinal ? 'BOX SCORE RECAP' : 'LIVE GAMECAST';

                        if (frame.isFinal) {
                            isLiveSimPlaying = false;
                            watchBtn.innerHTML = '&#9654; REPLAY LIVE SIM';
                        }
                    }, idx * timeline.tickMs);
                    activeSimTimers.push(tid);
                });
            });
        }

        if (isOperator) {
            const resimBtn = document.getElementById('sim-resim-btn');
            if (resimBtn) {
                resimBtn.addEventListener('click', function () {
                    renderMatchupSimulator(containerEl, resolvedLeague, teamA, teamB, liveSlateEntry, isOperator, options);
                });
            }

            containerEl.querySelectorAll('.sim-whatif-pill').forEach(function (pill) {
                pill.addEventListener('click', function () {
                    const toggleId = pill.getAttribute('data-sim-toggle-id');
                    const sideKey = pill.getAttribute('data-sim-side');
                    if (!toggleId || !sideKey) return;
                    if (!whatIfToggleCache[matchupKey]) {
                        whatIfToggleCache[matchupKey] = { A: {}, B: {} };
                    }
                    const cur = Boolean(whatIfToggleCache[matchupKey][sideKey][toggleId]);
                    whatIfToggleCache[matchupKey][sideKey][toggleId] = !cur;
                    renderMatchupSimulator(containerEl, resolvedLeague, teamA, teamB, liveSlateEntry, isOperator, options);
                });
            });
        }

        return simResult;
    }

    const simExports = {
        LEAGUE_SIM_CONFIG: LEAGUE_SIM_CONFIG,
        randomNormal: randomNormal,
        parseMarketSpread: parseMarketSpread,
        computeWhatIfAdjustment: computeWhatIfAdjustment,
        computeBaseMeans: computeBaseMeans,
        simulateSingleGame: simulateSingleGame,
        runMonteCarloSimulation: runMonteCarloSimulation,
        buildPlayByPlayTimeline: buildPlayByPlayTimeline,
        renderMatchupSimulator: renderMatchupSimulator,
        stopMatchupSimulatorAnimation: stopMatchupSimulatorAnimation,
        buildStripeCheckoutUrl: buildStripeCheckoutUrl,
        __clearToggleCache: function () {
            Object.keys(whatIfToggleCache).forEach(function (k) { delete whatIfToggleCache[k]; });
        }
    };

    if (typeof window !== 'undefined') {
        window.renderMatchupSimulator = renderMatchupSimulator;
        window.stopMatchupSimulatorAnimation = stopMatchupSimulatorAnimation;
        window.MatchupSimulatorEngine = simExports;
    }

    if (typeof module === 'object' && module.exports) {
        module.exports = simExports;
    }
})();
