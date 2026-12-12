// /assets/js/legacy-profile.js
// Unified "Operator Legacy" Profile Modal & Shared Cross-Sport XP Engine
// Supports all 5 Terminal Software Sports Simulators + games.html + account.html

(function (global) {
    'use strict';

    // =========================================================================
    // 1. 5-SPORT CONFIG MAP
    // =========================================================================
    const LEGACY_SPORTS = {
        gridiron: {
            key: 'gridiron',
            label: 'GRIDIRON',
            fullName: 'Gridiron 17-0',
            table: 'gridiron_leaderboard',
            scoreCol: 'total_av',
            unit: 'AV',
            maxWins: 17,
            accent: '#39FF14'
        },
        hardwood: {
            key: 'hardwood',
            label: 'HARDWOOD',
            fullName: 'Hardwood 82-0',
            table: 'hardwood_leaderboard',
            scoreCol: 'total_ws',
            unit: 'WS',
            maxWins: 82,
            accent: '#f59e0b'
        },
        baseball: {
            key: 'baseball',
            label: 'DIAMOND',
            fullName: 'Diamond 162-0',
            table: 'baseball_leaderboard',
            scoreCol: 'total_war',
            unit: 'WAR',
            maxWins: 162,
            accent: '#06b6d4'
        },
        hockey: {
            key: 'hockey',
            label: 'RINK',
            fullName: 'Rink 82-0',
            table: 'hockey_leaderboard',
            scoreCol: 'total_ps',
            unit: 'PS',
            maxWins: 82,
            accent: '#38bdf8'
        },
        nascar: {
            key: 'nascar',
            label: 'APEX',
            fullName: 'Apex 36-0',
            table: 'nascar_leaderboard',
            scoreCol: 'total_rating',
            unit: 'RTG',
            maxWins: 36,
            accent: '#ef4444'
        }
    };

    const SPORT_ORDER = ['gridiron', 'hardwood', 'baseball', 'hockey', 'nascar'];

    function normalizeSportKey(rawSport) {
        const key = String(rawSport || 'all').trim().toLowerCase();
        if (key === 'all' || key === '') return 'all';
        if (key === 'diamond' || key === 'mlb') return 'baseball';
        if (key === 'rink' || key === 'nhl') return 'hockey';
        if (key === 'apex' || key === 'racing') return 'nascar';
        if (key === 'football' || key === 'nfl') return 'gridiron';
        if (key === 'basketball' || key === 'nba') return 'hardwood';
        return Object.prototype.hasOwnProperty.call(LEGACY_SPORTS, key) ? key : 'all';
    }

    // =========================================================================
    // 2. PURE XP, LEVEL, GRADING & CAREER STATS ENGINE (UNIT-TESTABLE)
    // =========================================================================
    function computeRunXP(run) {
        if (!run || typeof run !== 'object') return 0;
        const wins = Math.max(0, Number(run.wins) || 0);
        const losses = Math.max(0, Number(run.losses) || 0);
        const winPct = wins / Math.max(1, wins + losses);
        const modeStr = String(run.mode || '').toLowerCase();

        let modeMult = 1.0;
        if (modeStr.includes('iq')) {
            modeMult = 1.25;
        } else if (modeStr.includes('1v1') || modeStr.includes('duel')) {
            modeMult = 1.15;
        }

        const perfectBonus = (losses === 0 && wins > 0) ? 500 : 0;
        return Math.round((150 + winPct * 350) * modeMult) + perfectBonus;
    }

    function xpForLevel(level) {
        const L = Math.max(1, Math.floor(Number(level) || 1));
        return 500 + (L - 1) * 250;
    }

    function computeLevelProgress(totalXP) {
        const safeTotal = Math.max(0, Math.floor(Number(totalXP) || 0));
        let level = 1;
        let remaining = safeTotal;

        while (remaining >= xpForLevel(level)) {
            remaining -= xpForLevel(level);
            level += 1;
        }

        const nextLevelXP = xpForLevel(level);
        const progressPct = nextLevelXP > 0
            ? Math.min(100, Math.max(0, Math.round((remaining / nextLevelXP) * 1000) / 10))
            : 0;

        return {
            level: level,
            nextLevel: level + 1,
            currentLevelXP: remaining,
            nextLevelXP: nextLevelXP,
            progressPct: progressPct,
            totalXP: safeTotal
        };
    }

    function computeRunGrade(run) {
        const wins = Math.max(0, Number(run && run.wins) || 0);
        const losses = Math.max(0, Number(run && run.losses) || 0);
        const total = wins + losses;
        const winPct = total > 0 ? wins / total : 0;

        if (losses === 0 && wins > 0) {
            return {
                code: 'S+',
                label: 'S+ PERFECT',
                tone: 'amber',
                color: '#f59e0b',
                bg: 'rgba(245, 158, 11, 0.16)',
                border: 'rgba(245, 158, 11, 0.5)'
            };
        }
        if (winPct >= 0.85) {
            return {
                code: 'S',
                label: 'S LEGENDARY',
                tone: 'purple',
                color: '#c084fc',
                bg: 'rgba(168, 85, 247, 0.16)',
                border: 'rgba(168, 85, 247, 0.5)'
            };
        }
        if (winPct >= 0.75) {
            return {
                code: 'A+',
                label: 'A+ DYNASTY',
                tone: 'emerald',
                color: '#34d399',
                bg: 'rgba(16, 185, 129, 0.16)',
                border: 'rgba(16, 185, 129, 0.48)'
            };
        }
        if (winPct >= 0.65) {
            return {
                code: 'A',
                label: 'A CONTENDER',
                tone: 'cyan',
                color: '#22d3ee',
                bg: 'rgba(6, 182, 212, 0.15)',
                border: 'rgba(6, 182, 212, 0.45)'
            };
        }
        if (winPct >= 0.55) {
            return {
                code: 'B+',
                label: 'B+ PLAYOFF',
                tone: 'blue',
                color: '#60a5fa',
                bg: 'rgba(59, 130, 246, 0.15)',
                border: 'rgba(59, 130, 246, 0.45)'
            };
        }
        if (winPct >= 0.50) {
            return {
                code: 'B',
                label: 'B WINNING',
                tone: 'slate',
                color: '#cbd5e1',
                bg: 'rgba(148, 163, 184, 0.14)',
                border: 'rgba(148, 163, 184, 0.35)'
            };
        }
        return {
            code: 'C',
            label: 'C REBUILD',
            tone: 'muted',
            color: '#94a3b8',
            bg: 'rgba(100, 116, 139, 0.12)',
            border: 'rgba(100, 116, 139, 0.3)'
        };
    }

    function normalizeRunRecord(row, sportKey) {
        const cfg = LEGACY_SPORTS[sportKey] || LEGACY_SPORTS.gridiron;
        const wins = Math.max(0, Number(row && row.wins) || 0);
        const losses = Math.max(0, Number(row && row.losses) || 0);
        const rawScore = row ? row[cfg.scoreCol] : 0;
        const score = Number.isFinite(Number(rawScore)) ? Number(rawScore) : 0;
        const mode = String((row && row.mode) || 'classic').trim();
        const createdAt = (row && row.created_at) ? String(row.created_at) : '';
        const rosterSnapshot = normalizeRosterSnapshot(row ? row.roster_json : null);

        const normalized = {
            id: (row && row.id != null) ? String(row.id) : (sportKey + '-' + createdAt + '-' + wins + '-' + losses),
            sportKey: cfg.key,
            sportLabel: cfg.label,
            accent: cfg.accent,
            unit: cfg.unit,
            wins: wins,
            losses: losses,
            score: score,
            mode: mode,
            created_at: createdAt,
            operator_handle: (row && row.operator_handle) ? String(row.operator_handle) : '',
            roster_json: rosterSnapshot
        };

        normalized.xp = computeRunXP(normalized);
        normalized.grade = computeRunGrade(normalized);
        return normalized;
    }

    function normalizeRosterSnapshot(rawRoster) {
        if (!rawRoster) return null;
        let parsed = rawRoster;
        if (typeof rawRoster === 'string') {
            try {
                parsed = JSON.parse(rawRoster);
            } catch (e) {
                return null;
            }
        }
        if (!Array.isArray(parsed) || parsed.length === 0) return null;

        const clean = parsed
            .filter(function (item) {
                return item && typeof item === 'object' && (item.name || item.pos);
            })
            .map(function (item) {
                return {
                    pos: String(item.pos || item.position || item.slot || 'POS').trim().toUpperCase(),
                    name: String(item.name || 'UNKNOWN').trim(),
                    era: String(item.era || item.team || item.year || '').trim(),
                    score: Number.isFinite(Number(item.score)) ? Number(item.score) : 0
                };
            });

        return clean.length > 0 ? clean : null;
    }

    function computeCareerStats(allRuns, activeSportKey) {
        const sport = normalizeSportKey(activeSportKey);
        const list = Array.isArray(allRuns)
            ? (sport === 'all' ? allRuns : allRuns.filter(function (r) { return r.sportKey === sport; }))
            : [];

        const gamesPlayed = list.length;
        const perfectSeasons = list.filter(function (r) {
            return r.losses === 0 && r.wins > 0;
        }).length;

        let bestScoreRun = null;
        let bestRecordRun = null;

        for (let i = 0; i < list.length; i++) {
            const run = list[i];
            if (!bestScoreRun || run.score > bestScoreRun.score) {
                bestScoreRun = run;
            }

            const runPct = run.wins / Math.max(1, run.wins + run.losses);
            if (!bestRecordRun) {
                bestRecordRun = run;
            } else {
                const bestPct = bestRecordRun.wins / Math.max(1, bestRecordRun.wins + bestRecordRun.losses);
                if (
                    runPct > bestPct ||
                    (runPct === bestPct && run.wins > bestRecordRun.wins) ||
                    (runPct === bestPct && run.wins === bestRecordRun.wins && run.score > bestRecordRun.score)
                ) {
                    bestRecordRun = run;
                }
            }
        }

        const sportCfg = sport !== 'all' ? LEGACY_SPORTS[sport] : null;
        const bestScoreFormatted = sport === 'all'
            ? String(perfectSeasons)
            : (bestScoreRun ? (formatScoreNumber(bestScoreRun.score) + ' ' + sportCfg.unit) : '--');

        const bestRecordFormatted = bestRecordRun
            ? (bestRecordRun.wins + '-' + bestRecordRun.losses)
            : '--';

        const bestRecordSub = bestRecordRun
            ? (sport === 'all'
                ? (bestRecordRun.sportLabel + ' · ' + formatModeLabel(bestRecordRun.mode))
                : (formatModeLabel(bestRecordRun.mode) + ' · ' + formatScoreNumber(bestRecordRun.score) + ' ' + bestRecordRun.unit))
            : 'NO RECORDED RUNS YET';

        return {
            gamesPlayed: gamesPlayed,
            perfectSeasons: perfectSeasons,
            bestScoreLabel: sport === 'all' ? 'PERFECT SEASONS' : 'BEST SCORE',
            bestScoreValue: bestScoreFormatted,
            bestScoreSub: sport === 'all'
                ? (perfectSeasons === 1 ? 'UNDEFEATED DYNASTY' : 'UNDEFEATED DYNASTIES')
                : (bestScoreRun ? ('PEAK ' + sportCfg.unit + ' OUTPUT') : ('NO ' + sportCfg.label + ' RUNS YET')),
            bestRecordValue: bestRecordFormatted,
            bestRecordSub: bestRecordSub,
            filteredRuns: list
        };
    }

    function formatScoreNumber(score) {
        const n = Number(score);
        if (!Number.isFinite(n)) return '0';
        return Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1);
    }

    function formatModeLabel(mode) {
        const raw = String(mode || 'classic').trim().toLowerCase();
        if (raw === 'cap_normal') return 'CAP NORMAL';
        if (raw === 'cap_hard') return 'CAP HARD';
        if (raw === 'duel') return '1V1 DUEL';
        return raw.replace(/_/g, ' ').toUpperCase();
    }

    function formatRunDate(isoStr) {
        if (!isoStr) return '--/--/----';
        const d = new Date(isoStr);
        if (Number.isNaN(d.getTime())) return '--/--/----';
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        const yyyy = String(d.getFullYear());
        return mm + '/' + dd + '/' + yyyy;
    }

    function getInitials(handle) {
        const cleaned = String(handle || '').replace(/[^a-zA-Z0-9 _-]/g, '').trim();
        if (!cleaned) return 'OP';
        const parts = cleaned.split(/[\s_-]+/).filter(Boolean);
        if (parts.length >= 2) {
            return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
        }
        return cleaned.substring(0, 2).toUpperCase();
    }

    function escapeHtml(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    // =========================================================================
    // 2B. SHARE LEGACY CARD PURE HELPERS & 1080x1350 HTML5 CANVAS RENDERER
    // =========================================================================
    const CARD_MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

    function sanitizeFileHandle(handle) {
        const clean = String(handle || '')
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');
        return clean || 'operator';
    }

    function buildLegacyCardFilename(handle, activeSport) {
        const sport = normalizeSportKey(activeSport || 'all');
        return 'terminal-legacy-' + sanitizeFileHandle(handle) + '-' + sport + '.png';
    }

    function getCardAccentForSport(sportKey) {
        const sport = normalizeSportKey(sportKey || 'all');
        if (sport === 'all') return '#f59e0b';
        return (LEGACY_SPORTS[sport] && LEGACY_SPORTS[sport].accent) || '#f59e0b';
    }

    function getCardDivisionLabel(sportKey) {
        const sport = normalizeSportKey(sportKey || 'all');
        if (sport === 'all') return 'ALL-SPORT ARCHIVE';
        if (sport === 'gridiron') return 'GRIDIRON 17-0';
        if (sport === 'hardwood') return 'HARDWOOD 82-0';
        if (sport === 'baseball') return 'DIAMOND 162-0';
        if (sport === 'hockey') return 'RINK 82-0';
        if (sport === 'nascar') return 'APEX 36-0';
        return 'ALL-SPORT ARCHIVE';
    }

    function formatCardGeneratedDate(dateInput) {
        const d = dateInput ? new Date(dateInput) : new Date();
        if (Number.isNaN(d.getTime())) return 'JAN 01, 2026';
        const mon = CARD_MONTHS[d.getMonth()] || 'JAN';
        const dd = String(d.getDate()).padStart(2, '0');
        return mon + ' ' + dd + ', ' + d.getFullYear();
    }

    function computeGradeBadgeCounts(runs) {
        const list = Array.isArray(runs) ? runs : [];
        const counts = { 'S+': 0, S: 0, 'A+': 0, A: 0 };
        for (let i = 0; i < list.length; i++) {
            const r = list[i];
            const grade = (r && r.grade) ? r.grade : computeRunGrade(r);
            if (grade && Object.prototype.hasOwnProperty.call(counts, grade.code)) {
                counts[grade.code] += 1;
            }
        }
        return [
            { code: 'S+', title: 'PERFECT', label: 'S+ PERFECT', color: '#f59e0b', count: counts['S+'] },
            { code: 'S', title: 'LEGENDARY', label: 'S LEGENDARY', color: '#a855f7', count: counts.S },
            { code: 'A+', title: 'DYNASTY', label: 'A+ DYNASTY', color: '#10b981', count: counts['A+'] },
            { code: 'A', title: 'CONTENDER', label: 'A CONTENDER', color: '#06b6d4', count: counts.A }
        ];
    }

    function selectTopRuns(runs, limit) {
        const max = typeof limit === 'number' && limit > 0 ? limit : 3;
        const list = Array.isArray(runs) ? runs.slice() : [];
        list.sort(function (a, b) {
            const pctA = (Number(a.wins) || 0) / Math.max(1, (Number(a.wins) || 0) + (Number(a.losses) || 0));
            const pctB = (Number(b.wins) || 0) / Math.max(1, (Number(b.wins) || 0) + (Number(b.losses) || 0));
            if (pctB !== pctA) return pctB - pctA;
            if ((Number(b.wins) || 0) !== (Number(a.wins) || 0)) return (Number(b.wins) || 0) - (Number(a.wins) || 0);
            if ((Number(b.score) || 0) !== (Number(a.score) || 0)) return (Number(b.score) || 0) - (Number(a.score) || 0);
            const tA = a.created_at ? new Date(a.created_at).getTime() : 0;
            const tB = b.created_at ? new Date(b.created_at).getTime() : 0;
            return tB - tA;
        });
        return list.slice(0, max);
    }

    function buildShareCaption(state) {
        const activeSport = normalizeSportKey(state && state.activeSport);
        const allRuns = (state && Array.isArray(state.allRuns)) ? state.allRuns : [];
        const totalXP = allRuns.reduce(function (sum, r) { return sum + (r.xp || computeRunXP(r)); }, 0);
        const xpInfo = computeLevelProgress(totalXP);
        const stats = computeCareerStats(allRuns, activeSport);
        const handle = String((state && state.operatorHandle) || 'OPERATOR').trim();
        const divLabel = getCardDivisionLabel(activeSport);
        return handle + ' · LVL ' + xpInfo.level + ' (' + totalXP.toLocaleString() + ' XP) | ' +
            divLabel + ' — Best Record: ' + stats.bestRecordValue + ' (' + stats.gamesPlayed + ' Games) on terminalsoftware.online/games';
    }

    function hexToRgba(hex, alpha) {
        const clean = String(hex || '#f59e0b').replace('#', '').trim();
        let r = 245, g = 158, b = 11;
        if (clean.length === 3) {
            r = parseInt(clean[0] + clean[0], 16);
            g = parseInt(clean[1] + clean[1], 16);
            b = parseInt(clean[2] + clean[2], 16);
        } else if (clean.length === 6) {
            r = parseInt(clean.substring(0, 2), 16);
            g = parseInt(clean.substring(2, 4), 16);
            b = parseInt(clean.substring(4, 6), 16);
        }
        return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
    }

    function drawRoundedRect(ctx, x, y, w, h, r) {
        const radius = Math.max(0, Math.min(r, w / 2, h / 2));
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.lineTo(x + w - radius, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
        ctx.lineTo(x + w, y + h - radius);
        ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
        ctx.lineTo(x + radius, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
        ctx.lineTo(x, y + radius);
        ctx.quadraticCurveTo(x, y, x + radius, y);
        ctx.closePath();
    }

    function drawCornerBrackets(ctx, x, y, w, h, len, color) {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Top-left
        ctx.beginPath();
        ctx.moveTo(x, y + len);
        ctx.lineTo(x, y);
        ctx.lineTo(x + len, y);
        ctx.stroke();

        // Top-right
        ctx.beginPath();
        ctx.moveTo(x + w - len, y);
        ctx.lineTo(x + w, y);
        ctx.lineTo(x + w, y + len);
        ctx.stroke();

        // Bottom-left
        ctx.beginPath();
        ctx.moveTo(x, y + h - len);
        ctx.lineTo(x, y + h);
        ctx.lineTo(x + len, y + h);
        ctx.stroke();

        // Bottom-right
        ctx.beginPath();
        ctx.moveTo(x + w - len, y + h);
        ctx.lineTo(x + w, y + h);
        ctx.lineTo(x + w, y + h - len);
        ctx.stroke();
        ctx.restore();
    }

    function fitTextFontSize(ctx, text, maxWidth, startSize, minSize, fontPrefix) {
        let size = startSize;
        while (size > minSize) {
            ctx.font = fontPrefix + ' ' + size + 'px "Montserrat", "Inter", system-ui, sans-serif';
            if (ctx.measureText(text).width <= maxWidth) break;
            size -= 2;
        }
        return size;
    }

    async function renderLegacyCardPNG(state) {
        if (typeof document === 'undefined') {
            throw new Error('Canvas rendering requires a browser document');
        }
        if (document.fonts && document.fonts.ready) {
            try {
                await document.fonts.ready;
            } catch (e) {
                // proceed with system font fallbacks
            }
        }

        const W = 1080;
        const H = 1350;
        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Unable to acquire 2D canvas context');

        const activeSport = normalizeSportKey(state && state.activeSport);
        const allRuns = (state && Array.isArray(state.allRuns)) ? state.allRuns : [];
        const operatorHandle = String((state && state.operatorHandle) || 'OPERATOR').trim() || 'OPERATOR';
        const initials = getInitials(operatorHandle);
        const totalXP = allRuns.reduce(function (sum, r) { return sum + (r.xp || computeRunXP(r)); }, 0);
        const xpInfo = computeLevelProgress(totalXP);
        const stats = computeCareerStats(allRuns, activeSport);
        const badgeCounts = computeGradeBadgeCounts(stats.filteredRuns);
        const topRuns = selectTopRuns(stats.filteredRuns, 3);
        const accent = getCardAccentForSport(activeSport);
        const divisionLabel = getCardDivisionLabel(activeSport);
        const generatedDate = formatCardGeneratedDate(state && state.generatedAt);

        // ---------------------------------------------------------------------
        // 1. BACKGROUND & FRAME
        // ---------------------------------------------------------------------
        const bgGrad = ctx.createLinearGradient(0, 0, W * 0.35, H);
        bgGrad.addColorStop(0, '#020617');
        bgGrad.addColorStop(0.52, '#0c1528');
        bgGrad.addColorStop(1, '#0f172a');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);

        // Subtle telemetry grid lines
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.025)';
        ctx.lineWidth = 1;
        for (let gx = 54; gx < W; gx += 54) {
            ctx.beginPath();
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, H);
            ctx.stroke();
        }
        for (let gy = 54; gy < H; gy += 54) {
            ctx.beginPath();
            ctx.moveTo(0, gy);
            ctx.lineTo(W, gy);
            ctx.stroke();
        }
        ctx.restore();

        // Ambient radial glow behind avatar
        const heroGlow = ctx.createRadialGradient(W / 2, 276, 18, W / 2, 276, 440);
        heroGlow.addColorStop(0, hexToRgba(accent, 0.28));
        heroGlow.addColorStop(0.45, hexToRgba(accent, 0.09));
        heroGlow.addColorStop(1, 'rgba(2, 6, 23, 0)');
        ctx.fillStyle = heroGlow;
        ctx.fillRect(0, 0, W, 760);

        // Subtle bottom glow
        const footGlow = ctx.createRadialGradient(W / 2, H - 60, 10, W / 2, H - 60, 420);
        footGlow.addColorStop(0, hexToRgba(accent, 0.14));
        footGlow.addColorStop(1, 'rgba(2, 6, 23, 0)');
        ctx.fillStyle = footGlow;
        ctx.fillRect(0, H - 460, W, 460);

        // Outer rounded card border (1.5px accent tint at 35% opacity)
        drawRoundedRect(ctx, 34, 34, W - 68, H - 68, 34);
        ctx.strokeStyle = hexToRgba(accent, 0.35);
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Subtle corner bracket accents
        drawCornerBrackets(ctx, 50, 50, W - 100, H - 100, 26, hexToRgba(accent, 0.85));

        // ---------------------------------------------------------------------
        // 2. TOP BRAND STRIP
        // ---------------------------------------------------------------------
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.font = '900 28px "Montserrat", "Inter", system-ui, sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText('TERMINAL', 76, 106);
        const termWidth = ctx.measureText('TERMINAL').width;
        ctx.fillStyle = '#f59e0b';
        ctx.fillText(' SOFTWARE', 76 + termWidth, 106);

        ctx.font = '700 14px "Space Mono", ui-monospace, SFMono-Regular, monospace';
        ctx.fillStyle = '#94a3b8';
        ctx.fillText('OPERATOR LEGACY // VERIFIED RECORD', 76, 132);

        // Right glowing division pill
        ctx.font = '700 15px "Space Mono", ui-monospace, SFMono-Regular, monospace';
        const divTextWidth = ctx.measureText(divisionLabel).width;
        const pillW = Math.max(210, divTextWidth + 56);
        const pillH = 44;
        const pillX = W - 76 - pillW;
        const pillY = 82;

        ctx.save();
        ctx.shadowColor = hexToRgba(accent, 0.45);
        ctx.shadowBlur = 18;
        drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 22);
        ctx.fillStyle = hexToRgba(accent, 0.15);
        ctx.fill();
        ctx.strokeStyle = hexToRgba(accent, 0.72);
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();

        // Glowing dot inside division pill
        ctx.beginPath();
        ctx.arc(pillX + 22, pillY + pillH / 2, 5, 0, Math.PI * 2);
        ctx.fillStyle = accent;
        ctx.fill();

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = '700 15px "Space Mono", ui-monospace, SFMono-Regular, monospace';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(divisionLabel, pillX + 36, pillY + pillH / 2 + 1);

        // Hairline divider
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(76, 158);
        ctx.lineTo(W - 76, 158);
        ctx.stroke();

        // ---------------------------------------------------------------------
        // 3. HERO IDENTITY & LEVEL BLOCK
        // ---------------------------------------------------------------------
        const avCx = W / 2;
        const avCy = 266;
        const avRadius = 75; // 150px diameter

        // Outer ring aura
        ctx.save();
        ctx.shadowColor = hexToRgba(accent, 0.55);
        ctx.shadowBlur = 28;
        ctx.beginPath();
        ctx.arc(avCx, avCy, avRadius, 0, Math.PI * 2);
        const ringGrad = ctx.createLinearGradient(avCx - avRadius, avCy - avRadius, avCx + avRadius, avCy + avRadius);
        ringGrad.addColorStop(0, accent);
        ringGrad.addColorStop(0.5, '#06b6d4');
        ringGrad.addColorStop(1, '#f59e0b');
        ctx.strokeStyle = ringGrad;
        ctx.lineWidth = 7;
        ctx.stroke();
        ctx.restore();

        // Avatar dark fill
        ctx.beginPath();
        ctx.arc(avCx, avCy, avRadius - 5, 0, Math.PI * 2);
        ctx.fillStyle = '#020617';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Initials
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 54px "Montserrat", "Inter", system-ui, sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(initials, avCx, avCy + 3);

        // Bold white operator_handle (44px, auto-fit if very long)
        const handleSize = fitTextFontSize(ctx, operatorHandle, W - 180, 44, 28, '900');
        ctx.font = '900 ' + handleSize + 'px "Montserrat", "Inter", system-ui, sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(operatorHandle, avCx, 392);

        // Level + Total XP pill
        const lvlText = 'LEVEL ' + xpInfo.level;
        const xpSep = '  •  ';
        const xpTotalText = totalXP.toLocaleString() + ' TOTAL XP';
        ctx.font = '700 18px "Space Mono", ui-monospace, SFMono-Regular, monospace';
        const lvlW = ctx.measureText(lvlText).width;
        const sepW = ctx.measureText(xpSep).width;
        const totW = ctx.measureText(xpTotalText).width;
        const metaPillW = lvlW + sepW + totW + 52;
        const metaPillH = 40;
        const metaPillX = avCx - metaPillW / 2;
        const metaPillY = 410;

        drawRoundedRect(ctx, metaPillX, metaPillY, metaPillW, metaPillH, 20);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.fill();
        ctx.strokeStyle = hexToRgba(accent, 0.45);
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const textStartX = metaPillX + 26;
        const textMidY = metaPillY + metaPillH / 2 + 1;
        ctx.fillStyle = accent;
        ctx.fillText(lvlText, textStartX, textMidY);
        ctx.fillStyle = '#64748b';
        ctx.fillText(xpSep, textStartX + lvlW, textMidY);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(xpTotalText, textStartX + lvlW + sepW, textMidY);

        // Full-width segmented glowing XP bar
        const barX = 76;
        const barW = W - 152;
        const barY = 496;
        const barH = 22;

        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.font = '700 15px "Space Mono", ui-monospace, SFMono-Regular, monospace';
        ctx.fillStyle = '#ffffff';
        ctx.fillText('LVL ' + xpInfo.level + ' → LVL ' + xpInfo.nextLevel, barX, 482);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(xpInfo.currentLevelXP.toLocaleString() + ' / ' + xpInfo.nextLevelXP.toLocaleString() + ' XP', barX + barW, 482);

        // Track
        drawRoundedRect(ctx, barX, barY, barW, barH, 11);
        ctx.fillStyle = 'rgba(2, 6, 23, 0.92)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Fill
        const fillW = Math.max(xpInfo.progressPct > 0 ? 18 : 0, Math.round((barW * xpInfo.progressPct) / 100));
        if (fillW > 0) {
            ctx.save();
            drawRoundedRect(ctx, barX + 1, barY + 1, barW - 2, barH - 2, 10);
            ctx.clip();
            const xpGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
            xpGrad.addColorStop(0, '#06b6d4');
            xpGrad.addColorStop(0.55, accent);
            xpGrad.addColorStop(1, '#f59e0b');
            ctx.shadowColor = hexToRgba(accent, 0.65);
            ctx.shadowBlur = 16;
            ctx.fillStyle = xpGrad;
            ctx.fillRect(barX, barY, fillW, barH);
            ctx.restore();
        }

        // 10 crisp segment dividers across the XP track
        ctx.save();
        ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
        for (let seg = 1; seg < 10; seg++) {
            const sx = barX + (barW * seg) / 10 - 2;
            ctx.fillRect(sx, barY + 1, 4, barH - 2);
        }
        ctx.restore();

        // ---------------------------------------------------------------------
        // 4. 3-COLUMN CAREER STATS STRIP
        // ---------------------------------------------------------------------
        const statY = 548;
        const statH = 148;
        const statGap = 20;
        const statW = Math.floor((barW - statGap * 2) / 3);
        const statCards = [
            {
                label: 'GAMES PLAYED',
                value: String(stats.gamesPlayed),
                sub: activeSport === 'all' ? '5-SPORT COMBINED' : divisionLabel,
                color: '#ffffff',
                border: 'rgba(255, 255, 255, 0.12)',
                bg: 'rgba(15, 23, 42, 0.72)'
            },
            {
                label: stats.bestScoreLabel,
                value: String(stats.bestScoreValue),
                sub: stats.bestScoreSub,
                color: accent,
                border: hexToRgba(accent, 0.48),
                bg: hexToRgba(accent, 0.08)
            },
            {
                label: 'BEST RECORD',
                value: String(stats.bestRecordValue),
                sub: stats.bestRecordSub,
                color: '#ffffff',
                border: 'rgba(255, 255, 255, 0.12)',
                bg: 'rgba(15, 23, 42, 0.72)'
            }
        ];

        for (let c = 0; c < statCards.length; c++) {
            const card = statCards[c];
            const cx = barX + c * (statW + statGap);
            drawRoundedRect(ctx, cx, statY, statW, statH, 20);
            ctx.fillStyle = card.bg;
            ctx.fill();
            ctx.strokeStyle = card.border;
            ctx.lineWidth = 1.5;
            ctx.stroke();

            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
            ctx.font = '700 13px "Space Mono", ui-monospace, SFMono-Regular, monospace';
            ctx.fillStyle = '#94a3b8';
            ctx.fillText(card.label, cx + 22, statY + 38);

            const valSize = fitTextFontSize(ctx, card.value, statW - 44, 44, 26, '900');
            ctx.font = '900 ' + valSize + 'px "Montserrat", "Inter", system-ui, sans-serif';
            ctx.fillStyle = card.color;
            ctx.fillText(card.value, cx + 22, statY + 96);

            ctx.font = '700 12px "Space Mono", ui-monospace, SFMono-Regular, monospace';
            ctx.fillStyle = '#64748b';
            let subTxt = String(card.sub || '');
            while (subTxt.length > 4 && ctx.measureText(subTxt).width > statW - 44) {
                subTxt = subTxt.slice(0, -2) + '…';
            }
            ctx.fillText(subTxt, cx + 22, statY + 128);
        }

        // ---------------------------------------------------------------------
        // 5. GRADE BADGES TROPHY SHELF
        // ---------------------------------------------------------------------
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.font = '700 15px "Space Mono", ui-monospace, SFMono-Regular, monospace';
        ctx.fillStyle = '#94a3b8';
        ctx.fillText('EARNED GRADE BADGES', barX, 742);

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(barX + 216, 737);
        ctx.lineTo(barX + barW, 737);
        ctx.stroke();

        const badgeY = 762;
        const badgeH = 128;
        const badgeGap = 20;
        const badgeW = Math.floor((barW - badgeGap * 3) / 4);

        for (let b = 0; b < badgeCounts.length; b++) {
            const tile = badgeCounts[b];
            const bx = barX + b * (badgeW + badgeGap);
            const earned = tile.count > 0;

            ctx.save();
            if (!earned) {
                ctx.globalAlpha = 0.3;
            } else {
                ctx.shadowColor = hexToRgba(tile.color, 0.35);
                ctx.shadowBlur = 18;
            }

            drawRoundedRect(ctx, bx, badgeY, badgeW, badgeH, 18);
            ctx.fillStyle = earned ? hexToRgba(tile.color, 0.14) : 'rgba(15, 23, 42, 0.65)';
            ctx.fill();
            ctx.strokeStyle = earned ? hexToRgba(tile.color, 0.72) : 'rgba(148, 163, 184, 0.25)';
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.restore();

            ctx.save();
            if (!earned) ctx.globalAlpha = 0.3;

            // Tier badge code pill
            drawRoundedRect(ctx, bx + 18, badgeY + 18, 56, 28, 8);
            ctx.fillStyle = hexToRgba(tile.color, 0.2);
            ctx.fill();
            ctx.strokeStyle = hexToRgba(tile.color, 0.6);
            ctx.lineWidth = 1;
            ctx.stroke();

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = '900 14px "Space Mono", ui-monospace, SFMono-Regular, monospace';
            ctx.fillStyle = tile.color;
            ctx.fillText(tile.code, bx + 46, badgeY + 33);

            // Count on top right
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            ctx.font = '900 30px "Montserrat", "Inter", system-ui, sans-serif';
            ctx.fillStyle = '#ffffff';
            ctx.fillText('×' + tile.count, bx + badgeW - 18, badgeY + 34);

            // Tier title at bottom
            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
            ctx.font = '700 14px "Space Mono", ui-monospace, SFMono-Regular, monospace';
            ctx.fillStyle = earned ? tile.color : '#94a3b8';
            ctx.fillText(tile.label, bx + 18, badgeY + 102);

            ctx.restore();
        }

        // ---------------------------------------------------------------------
        // 6. TOP 3 BEST RUNS STRIP
        // ---------------------------------------------------------------------
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.font = '700 15px "Space Mono", ui-monospace, SFMono-Regular, monospace';
        ctx.fillStyle = '#94a3b8';
        ctx.fillText('TOP VERIFIED RUNS', barX, 940);

        ctx.textAlign = 'right';
        ctx.font = '700 13px "Space Mono", ui-monospace, SFMono-Regular, monospace';
        ctx.fillStyle = '#64748b';
        ctx.fillText(topRuns.length > 0 ? ('TOP ' + topRuns.length + ' OF ' + stats.filteredRuns.length) : '0 RECORDED', barX + barW, 940);

        const rowStartY = 960;
        const rowH = 74;
        const rowGap = 14;

        if (topRuns.length === 0) {
            drawRoundedRect(ctx, barX, rowStartY, barW, 110, 18);
            ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = '700 16px "Space Mono", ui-monospace, SFMono-Regular, monospace';
            ctx.fillStyle = '#64748b';
            ctx.fillText('NO VERIFIED RUNS IN THIS DIVISION YET', W / 2, rowStartY + 55);
        } else {
            for (let i = 0; i < topRuns.length; i++) {
                const run = topRuns[i];
                const ry = rowStartY + i * (rowH + rowGap);
                const g = run.grade || computeRunGrade(run);

                drawRoundedRect(ctx, barX, ry, barW, rowH, 16);
                ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
                ctx.fill();
                ctx.strokeStyle = i === 0 ? hexToRgba(accent, 0.42) : 'rgba(255, 255, 255, 0.1)';
                ctx.lineWidth = 1.5;
                ctx.stroke();

                // Left Grade Badge Pill
                const gpX = barX + 18;
                const gpY = ry + 18;
                const gpW = 148;
                const gpH = 38;
                drawRoundedRect(ctx, gpX, gpY, gpW, gpH, 10);
                ctx.fillStyle = hexToRgba(g.color, 0.16);
                ctx.fill();
                ctx.strokeStyle = hexToRgba(g.color, 0.62);
                ctx.lineWidth = 1.2;
                ctx.stroke();

                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.font = '700 13px "Space Mono", ui-monospace, SFMono-Regular, monospace';
                ctx.fillStyle = g.color;
                ctx.fillText(g.label, gpX + gpW / 2, gpY + gpH / 2 + 1);

                // Bold Win-Loss record
                ctx.textAlign = 'left';
                ctx.font = '900 28px "Montserrat", "Inter", system-ui, sans-serif';
                ctx.fillStyle = '#ffffff';
                ctx.fillText(run.wins + ' - ' + run.losses, barX + 190, ry + rowH / 2 + 2);

                // Score + optional sport tag (when on ALL SPORTS)
                const scoreStr = formatScoreNumber(run.score) + ' ' + run.unit;
                let cursorX = barX + 356;

                if (activeSport === 'all') {
                    ctx.font = '700 12px "Space Mono", ui-monospace, SFMono-Regular, monospace';
                    const spLabel = run.sportLabel || 'SPORT';
                    const spW = ctx.measureText(spLabel).width + 24;
                    drawRoundedRect(ctx, cursorX, ry + 22, spW, 30, 8);
                    ctx.fillStyle = hexToRgba(run.accent || accent, 0.15);
                    ctx.fill();
                    ctx.strokeStyle = hexToRgba(run.accent || accent, 0.55);
                    ctx.lineWidth = 1;
                    ctx.stroke();

                    ctx.textAlign = 'center';
                    ctx.fillStyle = run.accent || accent;
                    ctx.fillText(spLabel, cursorX + spW / 2, ry + 38);
                    cursorX += spW + 16;
                }

                ctx.textAlign = 'left';
                ctx.font = '700 19px "Space Mono", ui-monospace, SFMono-Regular, monospace';
                ctx.fillStyle = '#e2e8f0';
                ctx.fillText(scoreStr, cursorX, ry + rowH / 2 + 1);

                // Right Mode + Date
                ctx.textAlign = 'right';
                ctx.textBaseline = 'alphabetic';
                ctx.font = '700 15px "Space Mono", ui-monospace, SFMono-Regular, monospace';
                ctx.fillStyle = '#ffffff';
                ctx.fillText(formatModeLabel(run.mode), barX + barW - 22, ry + 34);

                ctx.font = '700 12px "Space Mono", ui-monospace, SFMono-Regular, monospace';
                ctx.fillStyle = '#64748b';
                ctx.fillText(formatRunDate(run.created_at) + ' · +' + (run.xp || computeRunXP(run)) + ' XP', barX + barW - 22, ry + 56);
            }
        }

        // ---------------------------------------------------------------------
        // 7. FOOTER WATERMARK
        // ---------------------------------------------------------------------
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(barX, 1244);
        ctx.lineTo(barX + barW, 1244);
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.font = '700 18px "Space Mono", ui-monospace, SFMono-Regular, monospace';
        ctx.fillStyle = accent;
        ctx.fillText('terminalsoftware.online/games', barX, 1284);

        ctx.textAlign = 'right';
        ctx.font = '700 16px "Space Mono", ui-monospace, SFMono-Regular, monospace';
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(generatedDate, barX + barW, 1284);

        const dataUrl = canvas.toDataURL('image/png');
        const blob = await new Promise(function (resolve) {
            if (typeof canvas.toBlob === 'function') {
                canvas.toBlob(function (b) { resolve(b || null); }, 'image/png');
            } else {
                resolve(null);
            }
        });

        return {
            width: W,
            height: H,
            dataUrl: dataUrl,
            blob: blob,
            filename: buildLegacyCardFilename(operatorHandle, activeSport),
            caption: buildShareCaption({
                operatorHandle: operatorHandle,
                activeSport: activeSport,
                allRuns: allRuns
            })
        };
    }

    // =========================================================================
    // 3. MODAL UI STATE & SCOPED STYLES
    // =========================================================================
    const modalState = {
        isOpen: false,
        activeSport: 'all',
        isLoading: false,
        isGuest: false,
        userEmail: '',
        operatorHandle: '',
        isEditingHandle: false,
        isSavingHandle: false,
        handleFeedback: '',
        allRuns: [],
        expandedRunIds: {},
        previewCard: null,
        isRenderingCard: false,
        shareFeedback: ''
    };

    function getRelativeLoginUrl() {
        try {
            const p = String(global.location && global.location.pathname || '');
            const inSubdir = /\/(gridiron|hardwood|baseball|hockey|nascar|sportsbook|blackjack|poker|roulette|slots|bingo|minesweeper|solitaire|war|wordle)\//i.test(p);
            return inSubdir ? '../login.html' : 'login.html';
        } catch (e) {
            return 'login.html';
        }
    }

    function injectLegacyModalStyles() {
        if (typeof document === 'undefined') return;
        if (document.getElementById('operator-legacy-styles')) return;

        const style = document.createElement('style');
        style.id = 'operator-legacy-styles';
        style.textContent = [
            '@keyframes legacyModalIn { from { opacity: 0; transform: translateY(12px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }',
            '#operator-legacy-modal { position: fixed; inset: 0; z-index: 120; display: none; align-items: center; justify-content: center; padding: 14px; background: rgba(2, 6, 23, 0.82); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); }',
            '#operator-legacy-modal.is-open { display: flex; }',
            '#operator-legacy-modal .legacy-shell { width: 100%; max-width: 780px; max-height: calc(100vh - 28px); display: flex; flex-direction: column; overflow: hidden; border-radius: 24px; background: linear-gradient(165deg, rgba(15, 23, 42, 0.96) 0%, rgba(2, 6, 23, 0.98) 100%); border: 1px solid rgba(255, 255, 255, 0.14); box-shadow: 0 30px 90px rgba(0, 0, 0, 0.78), 0 0 42px rgba(6, 182, 212, 0.14); animation: legacyModalIn 220ms cubic-bezier(0.16, 1, 0.3, 1); color: #e2e8f0; font-family: Inter, system-ui, sans-serif; }',
            '#operator-legacy-modal .legacy-scroll { overflow-y: auto; flex: 1 1 auto; padding: 20px 22px 24px; }',
            '#operator-legacy-modal .legacy-scroll::-webkit-scrollbar { width: 7px; }',
            '#operator-legacy-modal .legacy-scroll::-webkit-scrollbar-track { background: rgba(15, 23, 42, 0.5); }',
            '#operator-legacy-modal .legacy-scroll::-webkit-scrollbar-thumb { background: rgba(148, 163, 184, 0.25); border-radius: 999px; }',
            '#operator-legacy-modal .legacy-avatar-ring { width: 62px; height: 62px; border-radius: 999px; padding: 3px; background: conic-gradient(from 140deg, #39ff14, #06b6d4, #f59e0b, #39ff14); box-shadow: 0 0 22px rgba(6, 182, 212, 0.35); flex-shrink: 0; }',
            '#operator-legacy-modal .legacy-avatar-inner { width: 100%; height: 100%; border-radius: 999px; background: #020617; display: flex; align-items: center; justify-content: center; font-family: "Montserrat", "Space Mono", sans-serif; font-weight: 900; font-size: 20px; letter-spacing: 0.04em; color: #ffffff; }',
            '#operator-legacy-modal .legacy-xp-track { position: relative; width: 100%; height: 12px; border-radius: 999px; background: rgba(2, 6, 23, 0.9); border: 1px solid rgba(255, 255, 255, 0.1); overflow: hidden; }',
            '#operator-legacy-modal .legacy-xp-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #06b6d4 0%, #39ff14 60%, #f59e0b 100%); box-shadow: 0 0 18px rgba(57, 255, 20, 0.5); transition: width 450ms cubic-bezier(0.16, 1, 0.3, 1); }',
            '#operator-legacy-modal .legacy-xp-segments { position: absolute; inset: 0; pointer-events: none; background-image: repeating-linear-gradient(90deg, transparent 0, transparent calc(10% - 2px), rgba(2, 6, 23, 0.72) calc(10% - 2px), rgba(2, 6, 23, 0.72) 10%); }',
            '#operator-legacy-modal .legacy-pill-strip { display: flex; flex-wrap: nowrap; overflow-x: auto; gap: 8px; padding-bottom: 4px; -webkit-overflow-scrolling: touch; scrollbar-width: none; }',
            '#operator-legacy-modal .legacy-pill-strip::-webkit-scrollbar { display: none; }',
            '#operator-legacy-modal .legacy-pill-btn { flex-shrink: 0; font-family: "Space Mono", monospace; font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; padding: 8px 13px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.12); background: rgba(2, 6, 23, 0.65); color: #94a3b8; cursor: pointer; transition: all 160ms ease; white-space: nowrap; }',
            '#operator-legacy-modal .legacy-pill-btn:hover { color: #ffffff; border-color: rgba(255, 255, 255, 0.32); }',
            '#operator-legacy-modal .legacy-profile-top { display: flex; align-items: center; gap: 14px; margin-bottom: 16px; }',
            '#operator-legacy-modal .legacy-handle-row { display: flex; align-items: center; gap: 8px; flex-wrap: nowrap; min-width: 0; }',
            '#operator-legacy-modal .legacy-handle-text { font-family: Montserrat, sans-serif; font-weight: 900; font-size: 21px; color: #ffffff; letter-spacing: 0.02em; line-height: 1.15; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
            '#operator-legacy-modal .legacy-xp-summary { text-align: right; flex-shrink: 0; }',
            '#operator-legacy-modal .legacy-stat-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }',
            '#operator-legacy-modal .legacy-stat-card { background: rgba(2, 6, 23, 0.72); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 14px; padding: 14px; min-width: 0; }',
            '#operator-legacy-modal .legacy-stat-val { font-family: Montserrat, sans-serif; font-weight: 900; font-size: 24px; color: #ffffff; font-variant-numeric: tabular-nums; line-height: 1.15; }',
            '#operator-legacy-modal .legacy-share-header-btn { display: inline-flex; align-items: center; gap: 7px; padding: 7px 13px; border-radius: 999px; border: 1px solid rgba(57, 255, 20, 0.48); background: linear-gradient(90deg, rgba(6, 182, 212, 0.18), rgba(57, 255, 20, 0.16)); color: #ffffff; font-family: "Space Mono", monospace; font-size: 10px; font-weight: 900; letter-spacing: 0.08em; text-transform: uppercase; cursor: pointer; white-space: nowrap; box-shadow: 0 0 18px rgba(57, 255, 20, 0.22); transition: all 160ms ease; }',
            '#operator-legacy-modal .legacy-share-header-btn:hover { background: linear-gradient(90deg, #06b6d4, #39ff14); color: #020617; border-color: #39ff14; }',
            '#operator-legacy-modal .legacy-share-mobile-wrap { display: none; margin-top: 12px; }',
            '#operator-legacy-modal .legacy-share-mobile-btn { width: 100%; display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 10px 14px; border-radius: 12px; border: 1px solid rgba(57, 255, 20, 0.48); background: linear-gradient(90deg, rgba(6, 182, 212, 0.18), rgba(57, 255, 20, 0.16)); color: #ffffff; font-family: "Space Mono", monospace; font-size: 11px; font-weight: 900; letter-spacing: 0.08em; text-transform: uppercase; cursor: pointer; box-shadow: 0 0 18px rgba(57, 255, 20, 0.22); }',
            '#operator-legacy-modal .legacy-preview-wrap { display: flex; flex-direction: column; align-items: center; gap: 14px; }',
            '#operator-legacy-modal .legacy-preview-img { width: 100%; max-width: 410px; max-height: calc(100vh - 235px); object-fit: contain; border-radius: 18px; border: 1px solid rgba(255, 255, 255, 0.16); box-shadow: 0 24px 60px rgba(0, 0, 0, 0.7); background: #020617; }',
            '#operator-legacy-modal .legacy-preview-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; width: 100%; }',
            '@media (max-width: 600px) { #operator-legacy-modal .legacy-scroll { padding: 14px; } #operator-legacy-modal .legacy-share-header-btn { display: none !important; } #operator-legacy-modal .legacy-share-mobile-wrap { display: block; } #operator-legacy-modal .legacy-profile-top { flex-wrap: wrap; gap: 10px; } #operator-legacy-modal .legacy-avatar-ring { width: 48px; height: 48px; } #operator-legacy-modal .legacy-avatar-inner { font-size: 16px; } #operator-legacy-modal .legacy-handle-text { font-size: 17px; } #operator-legacy-modal .legacy-xp-summary { width: 100%; display: flex; align-items: center; justify-content: space-between; padding-top: 8px; border-top: 1px solid rgba(255, 255, 255, 0.08); text-align: left; } #operator-legacy-modal .legacy-stat-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; } #operator-legacy-modal .legacy-stat-card { padding: 10px 9px; } #operator-legacy-modal .legacy-stat-val { font-size: 17px; } }',
            '#operator-legacy-modal .legacy-run-drawer { border-top: 1px solid rgba(255, 255, 255, 0.08); background: rgba(2, 6, 23, 0.75); padding: 12px 14px; }',
            '#operator-legacy-modal .legacy-roster-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }',
            '@media (max-width: 560px) { #operator-legacy-modal .legacy-roster-grid { grid-template-columns: 1fr; } }'
        ].join('\n');
        document.head.appendChild(style);
    }

    function ensureModalElement() {
        if (typeof document === 'undefined') return null;
        injectLegacyModalStyles();
        let modal = document.getElementById('operator-legacy-modal');
        if (modal) return modal;

        modal = document.createElement('div');
        modal.id = 'operator-legacy-modal';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('aria-labelledby', 'operator-legacy-title');
        modal.innerHTML =
            '<div class="legacy-shell">' +
                '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 20px;border-bottom:1px solid rgba(255,255,255,0.1);background:rgba(2,6,23,0.65);">' +
                    '<div style="display:flex;align-items:center;gap:10px;min-width:0;">' +
                        '<span style="width:8px;height:8px;border-radius:999px;background:#39ff14;box-shadow:0 0 10px rgba(57,255,20,0.8);flex-shrink:0;"></span>' +
                        '<h2 id="operator-legacy-title" style="margin:0;font-family:Montserrat,sans-serif;font-weight:900;font-size:14px;letter-spacing:0.14em;text-transform:uppercase;color:#ffffff;">OPERATOR LEGACY</h2>' +
                    '</div>' +
                    '<div style="display:flex;align-items:center;gap:10px;flex-shrink:0;">' +
                        '<button type="button" id="legacy-share-header-btn" class="legacy-share-header-btn" style="display:none;">📸 SHARE LEGACY CARD</button>' +
                        '<button type="button" id="operator-legacy-close" aria-label="Close Operator Legacy" style="width:34px;height:34px;border-radius:10px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.05);color:#cbd5e1;font-size:16px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;">✕</button>' +
                    '</div>' +
                '</div>' +
                '<div id="operator-legacy-body" class="legacy-scroll"></div>' +
            '</div>';

        document.body.appendChild(modal);

        // Close on backdrop click
        modal.addEventListener('click', function (e) {
            if (e.target === modal) {
                closeOperatorLegacy();
            }
        });

        // Header Share Legacy Card button
        const headerShareBtn = modal.querySelector('#legacy-share-header-btn');
        if (headerShareBtn) {
            headerShareBtn.addEventListener('click', function () {
                handleOpenShareCardPreview();
            });
        }

        // Close button
        const closeBtn = modal.querySelector('#operator-legacy-close');
        if (closeBtn) {
            closeBtn.addEventListener('click', closeOperatorLegacy);
        }

        // Escape key handler
        if (!global.__operatorLegacyKeyListenerAdded) {
            global.__operatorLegacyKeyListenerAdded = true;
            document.addEventListener('keydown', function (e) {
                if (e.key === 'Escape' && modalState.isOpen) {
                    if (modalState.previewCard) {
                        modalState.previewCard = null;
                        modalState.shareFeedback = '';
                        renderModalBody();
                    } else {
                        closeOperatorLegacy();
                    }
                }
            });
        }

        return modal;
    }

    // =========================================================================
    // 4. SUPABASE AUTH + PARALLEL DATA FETCH + INLINE HANDLE UPSERT
    // =========================================================================
    async function getSignedInUser() {
        const client = global.db;
        if (!client || !client.auth) return null;

        try {
            if (typeof client.auth.getUser === 'function') {
                const userResp = await client.auth.getUser();
                if (userResp && userResp.data && userResp.data.user && userResp.data.user.email) {
                    return userResp.data.user;
                }
            }
        } catch (e) {
            // Fall through to getSession
        }

        try {
            if (typeof client.auth.getSession === 'function') {
                const sessResp = await client.auth.getSession();
                if (sessResp && sessResp.data && sessResp.data.session && sessResp.data.session.user && sessResp.data.session.user.email) {
                    return sessResp.data.session.user;
                }
            }
        } catch (e) {
            return null;
        }

        return null;
    }

    async function fetchLegacyDataForEmail(email, userObj) {
        const client = global.db;
        if (!client || typeof client.from !== 'function') {
            return { handle: '', runs: [] };
        }

        const profilePromise = (async function () {
            const resp = await client
                .from('operator_profiles')
                .select('*')
                .eq('user_email', email)
                .limit(1);
            if (resp && resp.error) throw resp.error;
            const rows = (resp && Array.isArray(resp.data)) ? resp.data : [];
            return rows[0] || null;
        })();

        const sportPromises = SPORT_ORDER.map(function (sportKey) {
            const cfg = LEGACY_SPORTS[sportKey];
            return (async function () {
                const resp = await client
                    .from(cfg.table)
                    .select('*')
                    .eq('user_email', email)
                    .order('created_at', { ascending: false });
                if (resp && resp.error) throw resp.error;
                const rows = (resp && Array.isArray(resp.data)) ? resp.data : [];
                return { sportKey: sportKey, rows: rows };
            })();
        });

        const settled = await Promise.allSettled([profilePromise].concat(sportPromises));
        const profileResult = settled[0].status === 'fulfilled' ? settled[0].value : null;

        const allRuns = [];
        for (let i = 1; i < settled.length; i++) {
            const item = settled[i];
            if (item.status === 'fulfilled' && item.value && Array.isArray(item.value.rows)) {
                const sk = item.value.sportKey;
                item.value.rows.forEach(function (row) {
                    allRuns.push(normalizeRunRecord(row, sk));
                });
            }
        }

        allRuns.sort(function (a, b) {
            const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
            const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
            return tb - ta;
        });

        let storedLocal = '';
        try {
            storedLocal = localStorage.getItem('terminal_operator_handle') || localStorage.getItem('ts_arcade_handle') || '';
        } catch (e) {
            storedLocal = '';
        }

        const metaHandle = (userObj && userObj.user_metadata && userObj.user_metadata.operator_handle)
            ? String(userObj.user_metadata.operator_handle)
            : '';
        const runHandle = (allRuns.find(function (r) { return r.operator_handle; }) || {}).operator_handle || '';
        const fallbackEmailHandle = String(email || 'OPERATOR').split('@')[0];

        const resolvedHandle = String(
            (profileResult && profileResult.operator_handle) ||
            metaHandle ||
            runHandle ||
            storedLocal ||
            fallbackEmailHandle
        ).trim() || 'OPERATOR';

        return {
            handle: resolvedHandle,
            runs: allRuns
        };
    }

    async function saveOperatorHandle(nextHandle) {
        const clean = String(nextHandle || '').trim().replace(/\s+/g, ' ');
        if (clean.length < 2 || clean.length > 24) {
            modalState.handleFeedback = 'Handle must be 2–24 characters.';
            renderModalBody();
            return;
        }

        modalState.isSavingHandle = true;
        modalState.handleFeedback = '';
        renderModalBody();

        try {
            const client = global.db;
            if (client && typeof client.from === 'function' && modalState.userEmail) {
                const resp = await client
                    .from('operator_profiles')
                    .upsert(
                        { user_email: modalState.userEmail, operator_handle: clean },
                        { onConflict: 'user_email' }
                    );
                if (resp && resp.error) {
                    throw resp.error;
                }
            }

            modalState.operatorHandle = clean;
            modalState.isEditingHandle = false;
            modalState.handleFeedback = 'Operator handle updated.';
            try {
                localStorage.setItem('terminal_operator_handle', clean);
                localStorage.setItem('ts_arcade_handle', clean);
            } catch (e) {
                // ignore storage limits
            }
            try {
                global.dispatchEvent(new CustomEvent('operator-handle-updated', { detail: { handle: clean } }));
            } catch (e) {
                // ignore event errors
            }
        } catch (err) {
            console.warn('Operator handle upsert warning:', err);
            modalState.handleFeedback = 'Could not save handle right now. Try again.';
        } finally {
            modalState.isSavingHandle = false;
            renderModalBody();
        }
    }

    // =========================================================================
    // 5. MODAL RENDERING (GUEST, LOADING, FULL PROFILE + ACCORDION)
    // =========================================================================
    function renderGuestView() {
        const loginHref = getRelativeLoginUrl();
        return (
            '<div style="padding:34px 18px;text-align:center;">' +
                '<div style="width:68px;height:68px;border-radius:999px;margin:0 auto 18px;display:flex;align-items:center;justify-content:center;background:rgba(6,182,212,0.12);border:1px solid rgba(6,182,212,0.4);box-shadow:0 0 28px rgba(6,182,212,0.22);font-size:28px;">⚡</div>' +
                '<h3 style="margin:0 0 8px;font-family:Montserrat,sans-serif;font-weight:900;font-size:22px;color:#ffffff;text-transform:uppercase;letter-spacing:0.04em;">Sign In to Build Your Legacy</h3>' +
                '<p style="margin:0 auto 22px;max-width:460px;font-family:\'Space Mono\',monospace;font-size:12px;line-height:1.65;color:#94a3b8;">Track cross-sport Operator XP across Gridiron, Hardwood, Diamond, Rink, and Apex. Archive every drafted dynasty lineup and level up your global profile.</p>' +
                '<div style="display:flex;flex-wrap:wrap;justify-content:center;gap:10px;">' +
                    '<button type="button" id="legacy-guest-signin-btn" style="padding:12px 24px;border-radius:12px;border:none;background:linear-gradient(90deg,#06b6d4,#39ff14);color:#020617;font-family:\'Space Mono\',monospace;font-weight:900;font-size:12px;letter-spacing:0.1em;text-transform:uppercase;cursor:pointer;box-shadow:0 0 24px rgba(57,255,20,0.28);">Sign In / Create Account</button>' +
                    '<a href="' + escapeHtml(loginHref) + '" style="padding:12px 20px;border-radius:12px;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.04);color:#e2e8f0;font-family:\'Space Mono\',monospace;font-weight:700;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;text-decoration:none;">Open Login Page →</a>' +
                '</div>' +
            '</div>'
        );
    }

    function renderLoadingView() {
        return (
            '<div style="padding:48px 18px;text-align:center;">' +
                '<div style="width:42px;height:42px;margin:0 auto 14px;border-radius:999px;border:3px solid rgba(6,182,212,0.2);border-top-color:#39ff14;animation:spin 0.8s linear infinite;"></div>' +
                '<div style="font-family:\'Space Mono\',monospace;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#94a3b8;">SYNCING 5-SPORT OPERATOR LEDGERS...</div>' +
            '</div>'
        );
    }

    function renderSignedInView() {
        const totalXP = modalState.allRuns.reduce(function (sum, r) { return sum + (r.xp || 0); }, 0);
        const xpInfo = computeLevelProgress(totalXP);
        const stats = computeCareerStats(modalState.allRuns, modalState.activeSport);
        const activeCfg = modalState.activeSport !== 'all' ? LEGACY_SPORTS[modalState.activeSport] : null;
        const activeAccent = activeCfg ? activeCfg.accent : '#39FF14';
        const initials = getInitials(modalState.operatorHandle);
        const recentRuns = stats.filteredRuns.slice(0, 20);

        // 1. Header Profile Block
        let handleBlockHtml = '';
        if (modalState.isEditingHandle) {
            handleBlockHtml =
                '<form id="legacy-handle-form" style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">' +
                    '<label for="legacy-handle-input" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);">Operator Handle</label>' +
                    '<input id="legacy-handle-input" type="text" maxlength="24" value="' + escapeHtml(modalState.operatorHandle) + '" placeholder="Enter handle..." style="background:rgba(2,6,23,0.9);border:1px solid rgba(6,182,212,0.6);color:#ffffff;font-family:\'Space Mono\',monospace;font-weight:700;font-size:13px;padding:6px 10px;border-radius:10px;outline:none;width:190px;max-width:100%;" />' +
                    '<button type="submit" ' + (modalState.isSavingHandle ? 'disabled' : '') + ' style="padding:6px 12px;border-radius:9px;border:none;background:#39ff14;color:#020617;font-family:\'Space Mono\',monospace;font-weight:900;font-size:11px;letter-spacing:0.06em;text-transform:uppercase;cursor:pointer;">' + (modalState.isSavingHandle ? 'SAVING...' : 'SAVE') + '</button>' +
                    '<button type="button" id="legacy-handle-cancel" style="padding:6px 10px;border-radius:9px;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.05);color:#cbd5e1;font-family:\'Space Mono\',monospace;font-weight:700;font-size:11px;cursor:pointer;">CANCEL</button>' +
                '</form>';
        } else {
            handleBlockHtml =
                '<div class="legacy-handle-row">' +
                    '<span class="legacy-handle-text">' + escapeHtml(modalState.operatorHandle) + '</span>' +
                    '<button type="button" id="legacy-handle-edit-btn" aria-label="Edit Operator Handle" title="Edit Operator Handle" style="display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;flex-shrink:0;border-radius:8px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.06);color:#94a3b8;cursor:pointer;transition:all 150ms;">' +
                        '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"></path></svg>' +
                    '</button>' +
                '</div>';
        }

        const feedbackHtml = modalState.handleFeedback
            ? '<div style="margin-top:4px;font-family:\'Space Mono\',monospace;font-size:10px;color:#39ff14;">' + escapeHtml(modalState.handleFeedback) + '</div>'
            : '';

        const headerProfileHtml =
            '<div style="background:rgba(15,23,42,0.72);border:1px solid rgba(255,255,255,0.1);border-radius:18px;padding:16px;margin-bottom:14px;">' +
                '<div class="legacy-profile-top">' +
                    '<div class="legacy-avatar-ring"><div class="legacy-avatar-inner">' + escapeHtml(initials) + '</div></div>' +
                    '<div style="flex:1;min-width:0;">' +
                        handleBlockHtml +
                        '<div style="margin-top:3px;font-family:\'Space Mono\',monospace;font-size:11px;color:#94a3b8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + escapeHtml(modalState.userEmail) + '</div>' +
                        feedbackHtml +
                    '</div>' +
                    '<div class="legacy-xp-summary">' +
                        '<div style="font-family:\'Space Mono\',monospace;font-size:9px;letter-spacing:0.12em;text-transform:uppercase;color:#94a3b8;">TOTAL XP</div>' +
                        '<div style="font-family:Montserrat,sans-serif;font-weight:900;font-size:18px;color:#39ff14;font-variant-numeric:tabular-nums;">' + escapeHtml(totalXP.toLocaleString()) + '</div>' +
                    '</div>' +
                '</div>' +
                '<div>' +
                    '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:7px;font-family:\'Space Mono\',monospace;font-size:11px;">' +
                        '<span style="font-weight:900;color:#ffffff;letter-spacing:0.08em;">LVL ' + xpInfo.level + ' <span style="color:#64748b;">→</span> <span style="color:#06b6d4;">LVL ' + xpInfo.nextLevel + '</span></span>' +
                        '<span style="font-weight:700;color:#cbd5e1;font-variant-numeric:tabular-nums;">' + xpInfo.currentLevelXP.toLocaleString() + ' / ' + xpInfo.nextLevelXP.toLocaleString() + ' XP</span>' +
                    '</div>' +
                    '<div class="legacy-xp-track" role="progressbar" aria-valuenow="' + xpInfo.currentLevelXP + '" aria-valuemin="0" aria-valuemax="' + xpInfo.nextLevelXP + '">' +
                        '<div class="legacy-xp-fill" style="width:' + xpInfo.progressPct + '%;"></div>' +
                        '<div class="legacy-xp-segments"></div>' +
                    '</div>' +
                '</div>' +
                (modalState.allRuns.length >= 1
                    ? '<div class="legacy-share-mobile-wrap"><button type="button" id="legacy-share-mobile-btn" class="legacy-share-mobile-btn">📸 SHARE LEGACY CARD</button></div>'
                    : '') +
            '</div>';

        // 2. Sport Filter Pill Strip
        const pills = [{ key: 'all', label: 'ALL SPORTS', accent: '#39FF14' }].concat(
            SPORT_ORDER.map(function (k) {
                return { key: k, label: LEGACY_SPORTS[k].label, accent: LEGACY_SPORTS[k].accent };
            })
        );

        const pillStripHtml =
            '<div class="legacy-pill-strip" role="tablist" aria-label="Filter Operator Legacy by Sport" style="margin-bottom:14px;">' +
                pills.map(function (pill) {
                    const isActive = modalState.activeSport === pill.key;
                    const activeStyle = isActive
                        ? ('background:' + pill.accent + '22;border-color:' + pill.accent + ';color:#ffffff;box-shadow:0 0 16px ' + pill.accent + '33;')
                        : '';
                    return (
                        '<button type="button" role="tab" aria-selected="' + (isActive ? 'true' : 'false') + '" class="legacy-pill-btn" data-legacy-sport="' + pill.key + '" style="' + activeStyle + '">' +
                            escapeHtml(pill.label) +
                        '</button>'
                    );
                }).join('') +
            '</div>';

        // 3. Career Stats Cards
        const statsHtml =
            '<div class="legacy-stat-grid" style="margin-bottom:16px;">' +
                '<div class="legacy-stat-card">' +
                    '<div style="font-family:\'Space Mono\',monospace;font-size:9px;letter-spacing:0.1em;text-transform:uppercase;color:#94a3b8;margin-bottom:5px;">GAMES PLAYED</div>' +
                    '<div class="legacy-stat-val">' + stats.gamesPlayed + '</div>' +
                    '<div style="font-family:\'Space Mono\',monospace;font-size:9px;color:#64748b;margin-top:4px;text-transform:uppercase;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + (activeCfg ? escapeHtml(activeCfg.fullName) : '5-SPORT COMBINED') + '</div>' +
                '</div>' +
                '<div class="legacy-stat-card" style="border-color:' + activeAccent + '40;">' +
                    '<div style="font-family:\'Space Mono\',monospace;font-size:9px;letter-spacing:0.1em;text-transform:uppercase;color:#94a3b8;margin-bottom:5px;">' + escapeHtml(stats.bestScoreLabel) + '</div>' +
                    '<div class="legacy-stat-val" style="color:' + activeAccent + ';">' + escapeHtml(stats.bestScoreValue) + '</div>' +
                    '<div style="font-family:\'Space Mono\',monospace;font-size:9px;color:#64748b;margin-top:4px;text-transform:uppercase;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + escapeHtml(stats.bestScoreSub) + '</div>' +
                '</div>' +
                '<div class="legacy-stat-card">' +
                    '<div style="font-family:\'Space Mono\',monospace;font-size:9px;letter-spacing:0.1em;text-transform:uppercase;color:#94a3b8;margin-bottom:5px;">BEST RECORD</div>' +
                    '<div class="legacy-stat-val">' + escapeHtml(stats.bestRecordValue) + '</div>' +
                    '<div style="font-family:\'Space Mono\',monospace;font-size:9px;color:#64748b;margin-top:4px;text-transform:uppercase;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + escapeHtml(stats.bestRecordSub) + '</div>' +
                '</div>' +
            '</div>';

        // 4. Expandable Recent Games Feed (newest 20 runs)
        let feedBodyHtml = '';
        if (recentRuns.length === 0) {
            feedBodyHtml =
                '<div style="padding:28px 16px;text-align:center;border-radius:14px;border:1px dashed rgba(255,255,255,0.14);background:rgba(2,6,23,0.45);">' +
                    '<div style="font-family:Montserrat,sans-serif;font-weight:800;font-size:14px;color:#ffffff;text-transform:uppercase;margin-bottom:6px;">No Recorded Runs Yet</div>' +
                    '<div style="font-family:\'Space Mono\',monospace;font-size:11px;color:#94a3b8;">Complete a dynasty simulation to earn Operator XP and archive your drafted lineup here.</div>' +
                '</div>';
        } else {
            feedBodyHtml = recentRuns.map(function (run, idx) {
                const rowKey = run.id + '__' + idx;
                const isExpanded = Boolean(modalState.expandedRunIds[rowKey]);
                const g = run.grade;
                const sportBadge = modalState.activeSport === 'all'
                    ? ('<span style="display:inline-block;padding:2px 6px;border-radius:6px;background:' + run.accent + '1c;border:1px solid ' + run.accent + '55;color:' + run.accent + ';font-size:9px;font-weight:700;margin-right:6px;">' + escapeHtml(run.sportLabel) + '</span>')
                    : '';

                let drawerHtml = '';
                if (isExpanded) {
                    if (Array.isArray(run.roster_json) && run.roster_json.length > 0) {
                        const slotsHtml = run.roster_json.map(function (slot) {
                            return (
                                '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:10px;background:rgba(15,23,42,0.85);border:1px solid rgba(255,255,255,0.08);">' +
                                    '<div style="display:flex;align-items:center;gap:8px;min-width:0;">' +
                                        '<span style="font-family:\'Space Mono\',monospace;font-size:10px;font-weight:900;color:' + run.accent + ';min-width:34px;">' + escapeHtml(slot.pos) + '</span>' +
                                        '<div style="min-width:0;">' +
                                            '<div style="font-size:12px;font-weight:700;color:#ffffff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + escapeHtml(slot.name) + '</div>' +
                                            (slot.era ? ('<div style="font-family:\'Space Mono\',monospace;font-size:10px;color:#94a3b8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + escapeHtml(slot.era) + '</div>') : '') +
                                        '</div>' +
                                    '</div>' +
                                    '<span style="font-family:\'Space Mono\',monospace;font-size:11px;font-weight:700;color:#e2e8f0;flex-shrink:0;">' + escapeHtml(formatScoreNumber(slot.score) + ' ' + run.unit) + '</span>' +
                                '</div>'
                            );
                        }).join('');

                        drawerHtml =
                            '<div class="legacy-run-drawer">' +
                                '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;font-family:\'Space Mono\',monospace;font-size:10px;color:#94a3b8;text-transform:uppercase;letter-spacing:0.1em;">' +
                                    '<span>DRAFTED LINEUP SNAPSHOT</span>' +
                                    '<span style="color:#39ff14;font-weight:700;">+' + run.xp + ' XP</span>' +
                                '</div>' +
                                '<div class="legacy-roster-grid">' + slotsHtml + '</div>' +
                            '</div>';
                    } else {
                        drawerHtml =
                            '<div class="legacy-run-drawer" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">' +
                                '<span style="font-family:\'Space Mono\',monospace;font-size:11px;color:#94a3b8;font-style:italic;">Legacy run archived before roster snapshots.</span>' +
                                '<span style="font-family:\'Space Mono\',monospace;font-size:10px;color:#39ff14;font-weight:700;">+' + run.xp + ' XP</span>' +
                            '</div>';
                    }
                }

                return (
                    '<div style="border-radius:14px;border:1px solid rgba(255,255,255,0.1);background:rgba(15,23,42,0.58);overflow:hidden;margin-bottom:8px;">' +
                        '<button type="button" data-legacy-run-key="' + escapeHtml(rowKey) + '" aria-expanded="' + (isExpanded ? 'true' : 'false') + '" style="width:100%;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;background:transparent;border:none;color:inherit;text-align:left;cursor:pointer;">' +
                            '<div style="flex-shrink:0;">' +
                                '<span style="display:inline-flex;align-items:center;padding:4px 9px;border-radius:8px;font-family:\'Space Mono\',monospace;font-size:10px;font-weight:900;letter-spacing:0.06em;color:' + g.color + ';background:' + g.bg + ';border:1px solid ' + g.border + ';white-space:nowrap;">' + escapeHtml(g.label) + '</span>' +
                            '</div>' +
                            '<div style="flex:1;min-width:0;">' +
                                '<div style="font-family:Montserrat,sans-serif;font-weight:900;font-size:16px;color:#ffffff;font-variant-numeric:tabular-nums;line-height:1.15;">' + run.wins + ' - ' + run.losses + '</div>' +
                                '<div style="margin-top:3px;font-family:\'Space Mono\',monospace;font-size:11px;color:#94a3b8;display:flex;align-items:center;flex-wrap:wrap;gap:4px;">' +
                                    sportBadge +
                                    '<span>' + escapeHtml(formatScoreNumber(run.score) + ' ' + run.unit) + '</span>' +
                                '</div>' +
                            '</div>' +
                            '<div style="text-align:right;flex-shrink:0;display:flex;align-items:center;gap:10px;">' +
                                '<div>' +
                                    '<div style="font-family:\'Space Mono\',monospace;font-size:10px;font-weight:700;color:#e2e8f0;letter-spacing:0.08em;">' + escapeHtml(formatModeLabel(run.mode)) + '</div>' +
                                    '<div style="font-family:\'Space Mono\',monospace;font-size:10px;color:#64748b;margin-top:2px;">' + escapeHtml(formatRunDate(run.created_at)) + '</div>' +
                                '</div>' +
                                '<span style="font-size:13px;color:#94a3b8;display:inline-block;transition:transform 180ms;transform:rotate(' + (isExpanded ? '180deg' : '0deg') + ');">▾</span>' +
                            '</div>' +
                        '</button>' +
                        drawerHtml +
                    '</div>'
                );
            }).join('');
        }

        const feedSectionHtml =
            '<div>' +
                '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">' +
                    '<h3 style="margin:0;font-family:Montserrat,sans-serif;font-weight:900;font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#cbd5e1;">RECENT GAMES FEED</h3>' +
                    '<span style="font-family:\'Space Mono\',monospace;font-size:10px;color:#64748b;text-transform:uppercase;">SHOWING ' + recentRuns.length + ' OF ' + stats.filteredRuns.length + '</span>' +
                '</div>' +
                feedBodyHtml +
            '</div>';

        return headerProfileHtml + pillStripHtml + statsHtml + feedSectionHtml;
    }

    function bindModalBodyEvents(container) {
        if (!container) return;

        // Guest sign in button
        const guestBtn = container.querySelector('#legacy-guest-signin-btn');
        if (guestBtn) {
            guestBtn.addEventListener('click', function () {
                closeOperatorLegacy();
                if (typeof global.openAuthModal === 'function') {
                    global.openAuthModal('signin');
                } else {
                    global.location.href = getRelativeLoginUrl();
                }
            });
        }

        // Inline Edit Handle Pencil
        const editBtn = container.querySelector('#legacy-handle-edit-btn');
        if (editBtn) {
            editBtn.addEventListener('click', function () {
                modalState.isEditingHandle = true;
                modalState.handleFeedback = '';
                renderModalBody();
                const input = container.querySelector('#legacy-handle-input');
                if (input) {
                    input.focus();
                    input.select();
                }
            });
        }

        // Inline Handle Form Submit & Cancel
        const form = container.querySelector('#legacy-handle-form');
        if (form) {
            form.addEventListener('submit', function (e) {
                e.preventDefault();
                const input = container.querySelector('#legacy-handle-input');
                if (input) saveOperatorHandle(input.value);
            });
        }
        const cancelBtn = container.querySelector('#legacy-handle-cancel');
        if (cancelBtn) {
            cancelBtn.addEventListener('click', function () {
                modalState.isEditingHandle = false;
                modalState.handleFeedback = '';
                renderModalBody();
            });
        }

        // Sport Filter Pill Strip
        const pillBtns = container.querySelectorAll('[data-legacy-sport]');
        pillBtns.forEach(function (btn) {
            btn.addEventListener('click', function () {
                const nextSport = normalizeSportKey(btn.getAttribute('data-legacy-sport'));
                if (nextSport !== modalState.activeSport) {
                    modalState.activeSport = nextSport;
                    renderModalBody();
                }
            });
        });

        // Mobile Share Legacy Card button
        const mobileShareBtn = container.querySelector('#legacy-share-mobile-btn');
        if (mobileShareBtn) {
            mobileShareBtn.addEventListener('click', function () {
                handleOpenShareCardPreview();
            });
        }

        // Card Preview Overlay buttons
        const downloadBtn = container.querySelector('#legacy-card-download-btn');
        if (downloadBtn) {
            downloadBtn.addEventListener('click', function () {
                if (modalState.previewCard) {
                    triggerPngDownload(modalState.previewCard.dataUrl, modalState.previewCard.filename);
                    modalState.shareFeedback = 'Saved ' + modalState.previewCard.filename;
                    renderModalBody();
                }
            });
        }

        const shareBtn = container.querySelector('#legacy-card-share-btn');
        if (shareBtn) {
            shareBtn.addEventListener('click', function () {
                handleNativeOrFallbackShare();
            });
        }

        const backBtn = container.querySelector('#legacy-card-back-btn');
        if (backBtn) {
            backBtn.addEventListener('click', function () {
                modalState.previewCard = null;
                modalState.shareFeedback = '';
                renderModalBody();
            });
        }

        // Expandable Recent Game Rows
        const runBtns = container.querySelectorAll('[data-legacy-run-key]');
        runBtns.forEach(function (btn) {
            btn.addEventListener('click', function () {
                const key = btn.getAttribute('data-legacy-run-key');
                if (!key) return;
                modalState.expandedRunIds[key] = !modalState.expandedRunIds[key];
                renderModalBody();
            });
        });
    }

    function triggerPngDownload(dataUrl, filename) {
        if (typeof document === 'undefined' || !dataUrl) return;
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = filename || 'terminal-legacy-card.png';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    }

    async function copyTextToClipboard(text) {
        if (!text) return false;
        try {
            if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                await navigator.clipboard.writeText(text);
                return true;
            }
        } catch (e) {
            // Fall through to execCommand
        }
        try {
            if (typeof document !== 'undefined') {
                const ta = document.createElement('textarea');
                ta.value = text;
                ta.setAttribute('readonly', '');
                ta.style.position = 'fixed';
                ta.style.left = '-9999px';
                document.body.appendChild(ta);
                ta.select();
                const ok = document.execCommand('copy');
                document.body.removeChild(ta);
                return ok;
            }
        } catch (e) {
            return false;
        }
        return false;
    }

    async function handleOpenShareCardPreview() {
        if (modalState.isGuest || modalState.isLoading || modalState.allRuns.length < 1) return;
        modalState.isRenderingCard = true;
        modalState.shareFeedback = '';
        renderModalBody();

        try {
            const card = await renderLegacyCardPNG({
                operatorHandle: modalState.operatorHandle,
                activeSport: modalState.activeSport,
                allRuns: modalState.allRuns
            });
            modalState.previewCard = card;
        } catch (err) {
            console.error('Failed to render Legacy Card PNG:', err);
            modalState.previewCard = null;
            modalState.handleFeedback = 'Unable to render Legacy Card right now.';
        } finally {
            modalState.isRenderingCard = false;
            renderModalBody();
        }
    }

    async function handleNativeOrFallbackShare() {
        const card = modalState.previewCard;
        if (!card) return;

        try {
            if (card.blob && typeof File !== 'undefined' && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
                const pngFile = new File([card.blob], card.filename, { type: 'image/png' });
                const sharePayload = {
                    files: [pngFile],
                    title: 'Terminal Software // Operator Legacy',
                    text: card.caption
                };
                if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [pngFile] })) {
                    await navigator.share(sharePayload);
                    modalState.shareFeedback = 'Legacy card shared!';
                    renderModalBody();
                    return;
                }
            }
        } catch (err) {
            if (err && err.name === 'AbortError') return;
        }

        const copied = await copyTextToClipboard(card.caption);
        triggerPngDownload(card.dataUrl, card.filename);
        modalState.shareFeedback = copied
            ? 'Share caption copied & PNG downloaded!'
            : 'PNG downloaded as ' + card.filename;
        renderModalBody();
    }

    function renderCardPreviewView() {
        const card = modalState.previewCard;
        if (!card) return '';
        const feedbackHtml = modalState.shareFeedback
            ? '<div id="legacy-share-feedback" style="font-family:\'Space Mono\',monospace;font-size:11px;font-weight:700;color:#39ff14;text-align:center;">' + escapeHtml(modalState.shareFeedback) + '</div>'
            : '';

        return (
            '<div id="legacy-card-preview-overlay" class="legacy-preview-wrap">' +
                '<img id="legacy-card-preview-img" class="legacy-preview-img" src="' + card.dataUrl + '" alt="Operator Legacy Trophy Card" />' +
                feedbackHtml +
                '<div class="legacy-preview-actions">' +
                    '<button type="button" id="legacy-card-download-btn" style="padding:11px 18px;border-radius:12px;border:none;background:linear-gradient(90deg,#06b6d4,#39ff14);color:#020617;font-family:\'Space Mono\',monospace;font-weight:900;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;cursor:pointer;box-shadow:0 0 20px rgba(57,255,20,0.28);">⬇ DOWNLOAD PNG</button>' +
                    '<button type="button" id="legacy-card-share-btn" style="padding:11px 18px;border-radius:12px;border:1px solid rgba(245,158,11,0.55);background:rgba(245,158,11,0.16);color:#f59e0b;font-family:\'Space Mono\',monospace;font-weight:900;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;cursor:pointer;">↗ SHARE</button>' +
                    '<button type="button" id="legacy-card-back-btn" style="padding:11px 16px;border-radius:12px;border:1px solid rgba(255,255,255,0.18);background:rgba(255,255,255,0.06);color:#e2e8f0;font-family:\'Space Mono\',monospace;font-weight:700;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;cursor:pointer;">✕ BACK</button>' +
                '</div>' +
            '</div>'
        );
    }

    function syncHeaderShareButton() {
        if (typeof document === 'undefined') return;
        const btn = document.getElementById('legacy-share-header-btn');
        if (!btn) return;
        const shouldShow = !modalState.isLoading && !modalState.isGuest && !modalState.previewCard && !modalState.isRenderingCard && modalState.allRuns.length >= 1;
        btn.style.display = shouldShow ? 'inline-flex' : 'none';
    }

    function renderModalBody() {
        if (typeof document === 'undefined') return;
        const body = document.getElementById('operator-legacy-body');
        if (!body) return;

        syncHeaderShareButton();

        if (modalState.isLoading || modalState.isRenderingCard) {
            body.innerHTML = modalState.isRenderingCard
                ? '<div style="padding:48px 18px;text-align:center;"><div style="width:42px;height:42px;margin:0 auto 14px;border-radius:999px;border:3px solid rgba(6,182,212,0.2);border-top-color:#39ff14;animation:spin 0.8s linear infinite;"></div><div style="font-family:\'Space Mono\',monospace;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#94a3b8;">RENDERING 1080×1350 TROPHY CARD...</div></div>'
                : renderLoadingView();
            return;
        }
        if (modalState.isGuest) {
            body.innerHTML = renderGuestView();
            bindModalBodyEvents(body);
            return;
        }
        if (modalState.previewCard) {
            body.innerHTML = renderCardPreviewView();
            bindModalBodyEvents(body);
            return;
        }

        body.innerHTML = renderSignedInView();
        bindModalBodyEvents(body);
    }

    // =========================================================================
    // 6. PUBLIC API: window.openOperatorLegacy(defaultSport = 'all')
    // =========================================================================
    async function openOperatorLegacy(defaultSport) {
        const modal = ensureModalElement();
        if (!modal) return;

        modalState.activeSport = normalizeSportKey(defaultSport || 'all');
        modalState.isOpen = true;
        modalState.isLoading = true;
        modalState.isGuest = false;
        modalState.isEditingHandle = false;
        modalState.handleFeedback = '';
        modalState.expandedRunIds = {};
        modalState.previewCard = null;
        modalState.isRenderingCard = false;
        modalState.shareFeedback = '';

        modal.classList.add('is-open');
        if (typeof document !== 'undefined' && document.body) {
            document.body.style.overflow = 'hidden';
        }
        renderModalBody();

        const user = await getSignedInUser();
        if (!user || !user.email) {
            modalState.isLoading = false;
            modalState.isGuest = true;
            modalState.userEmail = '';
            modalState.allRuns = [];
            renderModalBody();
            return;
        }

        modalState.userEmail = String(user.email).trim();
        const result = await fetchLegacyDataForEmail(modalState.userEmail, user);
        modalState.operatorHandle = result.handle;
        modalState.allRuns = result.runs;
        modalState.isLoading = false;
        modalState.isGuest = false;
        renderModalBody();
    }

    function closeOperatorLegacy() {
        modalState.isOpen = false;
        modalState.isEditingHandle = false;
        modalState.previewCard = null;
        modalState.isRenderingCard = false;
        modalState.shareFeedback = '';
        if (typeof document !== 'undefined') {
            const modal = document.getElementById('operator-legacy-modal');
            if (modal) modal.classList.remove('is-open');
            if (document.body) document.body.style.overflow = '';
        }
    }

    // Expose globally for browsers + CommonJS for Node unit tests
    const api = {
        LEGACY_SPORTS: LEGACY_SPORTS,
        SPORT_ORDER: SPORT_ORDER,
        normalizeSportKey: normalizeSportKey,
        computeRunXP: computeRunXP,
        xpForLevel: xpForLevel,
        computeLevelProgress: computeLevelProgress,
        computeRunGrade: computeRunGrade,
        normalizeRunRecord: normalizeRunRecord,
        normalizeRosterSnapshot: normalizeRosterSnapshot,
        computeCareerStats: computeCareerStats,
        formatScoreNumber: formatScoreNumber,
        formatModeLabel: formatModeLabel,
        formatRunDate: formatRunDate,
        getInitials: getInitials,
        escapeHtml: escapeHtml,
        sanitizeFileHandle: sanitizeFileHandle,
        buildLegacyCardFilename: buildLegacyCardFilename,
        getCardAccentForSport: getCardAccentForSport,
        getCardDivisionLabel: getCardDivisionLabel,
        formatCardGeneratedDate: formatCardGeneratedDate,
        computeGradeBadgeCounts: computeGradeBadgeCounts,
        selectTopRuns: selectTopRuns,
        buildShareCaption: buildShareCaption,
        hexToRgba: hexToRgba,
        drawRoundedRect: drawRoundedRect,
        renderLegacyCardPNG: renderLegacyCardPNG,
        openOperatorLegacy: openOperatorLegacy,
        closeOperatorLegacy: closeOperatorLegacy
    };

    if (typeof global !== 'undefined') {
        global.OperatorLegacy = api;
        global.openOperatorLegacy = openOperatorLegacy;
        global.closeOperatorLegacy = closeOperatorLegacy;
        global.renderLegacyCardPNG = renderLegacyCardPNG;
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
