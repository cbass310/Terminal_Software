// assets/js/broadcast-studio.js
// Terminal Software — Reusable Terminal A.I. Broadcast Studio Modal
// Supports Sports Matchups (NBA, NFL, NHL, College, MLB, etc.) and future Crypto / Prediction / Arcade briefings.

(function (globalScope) {
    'use strict';

    const PREVIEW_LIMIT_SECONDS = 12;
    const DEFAULT_DURATION_SECONDS = 48;
    const QUOTA_API_ENDPOINT = 'https://api.terminalsoftware.online/quota';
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

    function normalizeStudioPayload(rawPayload) {
        const p = rawPayload && typeof rawPayload === 'object' ? rawPayload : {};
        const leagueRaw = String(p.leagueId || p.league || p.leagueLabel || '').trim().toLowerCase();
        let leagueId = leagueRaw;
        if (leagueRaw === 'basketball/nba') leagueId = 'nba';
        if (leagueRaw === 'football/nfl') leagueId = 'nfl';
        if (leagueRaw === 'hockey/nhl') leagueId = 'nhl';

        const leagueLabel = String(p.leagueLabel || (leagueId ? leagueId.toUpperCase() : 'INTEL')).toUpperCase();
        const category = String(p.category || (leagueId === 'crypto' || leagueId === 'prediction' || leagueId === 'arcade' ? leagueId : 'sports')).toLowerCase();

        const away = p.away && typeof p.away === 'object' ? p.away : {};
        const home = p.home && typeof p.home === 'object' ? p.home : {};
        const odds = p.odds && typeof p.odds === 'object' ? p.odds : {};

        const awayAbbr = String(away.abbr || p.awayAbbr || 'AWY').toUpperCase();
        const homeAbbr = String(home.abbr || p.homeAbbr || 'HME').toUpperCase();
        const awayName = away.displayName || away.shortName || p.awayName || awayAbbr;
        const homeName = home.displayName || home.shortName || p.homeName || homeAbbr;

        const stateRaw = String(p.state || p.statusState || (p.isLive ? 'in' : 'pre')).toLowerCase();
        const isLive = Boolean(p.isLive || stateRaw === 'in');
        const statusText = String(p.statusDetail || p.statusShort || p.status || (isLive ? 'LIVE IN-GAME' : 'PRE-GAME SLATE'));

        const spreadText = odds.details || p.spread || null;
        const overUnder = odds.overUnder !== undefined && odds.overUnder !== null ? odds.overUnder : (p.overUnder ?? null);
        const awayML = odds.awayML || away.moneyline || p.awayML || null;
        const homeML = odds.homeML || home.moneyline || p.homeML || null;

        const matchTitle = p.title || p.matchName || (awayName && homeName ? `${awayName} @ ${homeName}` : `${awayAbbr} @ ${homeAbbr}`);
        const durationSec = Math.max(15, Number(p.durationSec || DEFAULT_DURATION_SECONDS) || DEFAULT_DURATION_SECONDS);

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

        const dialogue = Array.isArray(p.dialogue) && p.dialogue.length > 0 ? p.dialogue : defaultDialogue;
        const bullets = Array.isArray(p.bullets) && p.bullets.length > 0
            ? p.bullets.slice(0, 4).map((b, i) => typeof b === 'string'
                ? { label: `INTEL ${i + 1}`, text: b }
                : { label: b.label || `INTEL ${i + 1}`, text: b.text || '' })
            : defaultBullets;

        const frontOfficeRoute = frontOfficeSupported ? getFrontOfficeRoute(leagueId) : null;

        return {
            event_id: String(p.event_id || p.id || `${leagueId || 'intel'}_${awayAbbr}_${homeAbbr}`),
            category,
            leagueId,
            leagueLabel,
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
            aiPrompt: p.aiPrompt || ''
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

        let shot = 'WIDE';
        if (count >= 3) {
            if (turnIndex === 0 || turnIndex === count - 1) {
                shot = 'WIDE';
            } else {
                shot = activeSpeaker === 'MARCUS' ? 'MARCUS_CU' : 'TONY_CU';
            }
        } else if (count === 2) {
            if (turnIndex === 0) {
                shot = turnElapsed < Math.min(3.0, turnDuration * 0.25)
                    ? 'WIDE'
                    : (activeSpeaker === 'MARCUS' ? 'MARCUS_CU' : 'TONY_CU');
            } else {
                const remainingTotal = total - clamped;
                shot = (total >= 12 && remainingTotal <= 3.5)
                    ? 'WIDE'
                    : (activeSpeaker === 'MARCUS' ? 'MARCUS_CU' : 'TONY_CU');
            }
        } else {
            shot = turnElapsed < Math.min(3.0, turnDuration * 0.25)
                ? 'WIDE'
                : (activeSpeaker === 'MARCUS' ? 'MARCUS_CU' : 'TONY_CU');
        }

        let isCutaway = false;
        if (turnDuration > 6) {
            if (turnDuration >= 10) {
                const cyclePos = turnElapsed % 9;
                isCutaway = cyclePos >= 6 && (turnDuration - turnElapsed) >= 1.0;
            } else {
                const cutStart = Math.max(2.5, turnDuration - 4.0);
                isCutaway = turnElapsed >= cutStart && turnElapsed < (cutStart + 3.0);
            }
        }

        return {
            turnIndex,
            turnCount: count,
            turnDuration,
            turnElapsed,
            activeSpeaker,
            shot,
            isCutaway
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
        rafId: null,
        lastTickMs: 0,
        deskImageFailed: false,
        marcusVideoFailed: false,
        tonyVideoFailed: false,
        lastDirectorCutKey: null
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
            @keyframes bsCameraBreathe {
                0%, 100% { transform: scale(1.02) translate3d(0px, 0px, 0); }
                50% { transform: scale(1.045) translate3d(0px, -2px, 0); }
            }
            .bs-camera-layer {
                transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
                transform-origin: center center;
                will-change: transform;
            }
            .bs-camera-wide {
                transform: scale(1) translate3d(0, 0, 0);
            }
            .bs-camera-tony {
                transform: scale(1.38) translate(-16%, 4%);
            }
            .bs-camera-marcus {
                transform: scale(1.38) translate(16%, 4%);
            }
            .bs-camera-live-ambient {
                animation: bsCameraBreathe 9s ease-in-out infinite;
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
        modal.className = 'fixed inset-0 z-[130] hidden items-center justify-center bg-black/85 backdrop-blur-md p-2 sm:p-4 opacity-0 pointer-events-none transition-opacity duration-200 overflow-y-auto';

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

    function buildCenterMonitorHtml(payload) {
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
            <div class="w-full h-full flex flex-col justify-between items-center text-center px-1.5 py-1 sm:px-3 sm:py-2 bg-gradient-to-b from-[#040d18]/92 via-[#071525]/88 to-[#030912]/94 rounded-lg border border-cyanAccent/30 shadow-[inset_0_0_24px_rgba(6,182,212,0.18)] backdrop-blur-sm overflow-hidden">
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
                    <button
                        type="button"
                        id="bs-monitor-play-btn"
                        onclick="window.toggleBroadcastStudioPlayback()"
                        class="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md bg-black/75 hover:bg-neon/20 border border-white/25 hover:border-neon/60 text-white font-mono text-[7px] sm:text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer shadow-lg whitespace-nowrap"
                    >
                        <span id="bs-monitor-play-icon">▶</span>
                        <span id="bs-monitor-play-label"><span class="sm:hidden">${escapeStudioHtml(formatStudioTime(payload.durationSec))}</span><span class="hidden sm:inline">WATCH BRIEFING (${escapeStudioHtml(formatStudioTime(payload.durationSec))})</span></span>
                    </button>
                </div>
            </div>
        `;
    }

    function buildTelemetryCutawayHtml(payload) {
        const awayLogo = payload.away.logo
            ? `<img src="${escapeStudioHtml(payload.away.logo)}" alt="${escapeStudioHtml(payload.away.abbr)}" class="w-8 h-8 sm:w-12 sm:h-12 object-contain drop-shadow-[0_0_14px_rgba(255,255,255,0.28)]" onerror="this.style.display='none'">`
            : `<span class="w-8 h-8 sm:w-12 sm:h-12 rounded-full bg-white/10 border border-white/20 flex items-center justify-center font-mono text-xs sm:text-sm font-black text-cyanAccent">${escapeStudioHtml(payload.away.abbr.slice(0, 3))}</span>`;
        const homeLogo = payload.home.logo
            ? `<img src="${escapeStudioHtml(payload.home.logo)}" alt="${escapeStudioHtml(payload.home.abbr)}" class="w-8 h-8 sm:w-12 sm:h-12 object-contain drop-shadow-[0_0_14px_rgba(255,255,255,0.28)]" onerror="this.style.display='none'">`
            : `<span class="w-8 h-8 sm:w-12 sm:h-12 rounded-full bg-white/10 border border-white/20 flex items-center justify-center font-mono text-xs sm:text-sm font-black text-neon">${escapeStudioHtml(payload.home.abbr.slice(0, 3))}</span>`;

        const spreadDisplay = payload.spreadText || 'PK / EVEN';
        const totalDisplay = payload.overUnder !== null && payload.overUnder !== undefined && payload.overUnder !== ''
            ? `O/U ${payload.overUnder}`
            : 'LIVE TOTAL';

        const hasPct = payload.impliedProb && payload.impliedProb.awayPct !== null && payload.impliedProb.homePct !== null;
        const awayPct = hasPct ? payload.impliedProb.awayPct : 50;
        const homePct = hasPct ? payload.impliedProb.homePct : 50;
        const probText = hasPct
            ? `${payload.away.abbr} ${awayPct.toFixed(1)}% vs ${payload.home.abbr} ${homePct.toFixed(1)}%`
            : (payload.impliedProb?.summary || `${payload.away.abbr} @ ${payload.home.abbr} MODEL SPLIT`);

        return `
            <div class="w-full h-full bg-[#040a14]/96 backdrop-blur-xl flex flex-col justify-between p-3 sm:p-5 relative overflow-hidden">
                <div class="absolute inset-0 opacity-15 pointer-events-none" style="background-image: linear-gradient(rgba(6,182,212,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(6,182,212,0.35) 1px, transparent 1px); background-size: 24px 24px;"></div>

                <!-- Header Bar -->
                <div class="relative z-10 flex items-center justify-between gap-2 border-b border-white/10 pb-1.5 sm:pb-2">
                    <div class="inline-flex items-center gap-1.5">
                        <span class="w-2 h-2 rounded-full bg-cyanAccent animate-pulse shadow-[0_0_8px_rgba(6,182,212,0.9)]"></span>
                        <span class="font-mono text-[9px] sm:text-xs font-black text-cyanAccent uppercase tracking-widest">LIVE TELEMETRY GRAPHIC</span>
                    </div>
                    <span class="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full bg-neon/15 border border-neon/45 font-mono text-[8px] sm:text-[10px] font-black text-neon uppercase tracking-wider truncate">
                        ${escapeStudioHtml(payload.verdictBadge)}
                    </span>
                </div>

                <!-- Matchup Centerpiece -->
                <div class="relative z-10 grid grid-cols-3 items-center gap-2 my-auto py-1 sm:py-2">
                    <div class="flex flex-col items-center text-center gap-1">
                        ${awayLogo}
                        <div class="font-heading font-black text-xs sm:text-base text-white tracking-wide">${escapeStudioHtml(payload.away.abbr)}</div>
                        <div class="font-mono text-[10px] sm:text-sm font-black text-cyanAccent">${escapeStudioHtml(payload.away.score)}</div>
                    </div>

                    <div class="flex flex-col items-center text-center gap-1 sm:gap-1.5">
                        <div class="px-2 py-0.5 rounded bg-white/10 border border-white/15 font-mono text-[8px] sm:text-[10px] font-bold text-slate-300 uppercase">
                            ${escapeStudioHtml(payload.statusShort)}
                        </div>
                        <div class="grid grid-cols-1 gap-1 w-full">
                            <div class="px-2 py-0.5 sm:py-1 rounded-lg bg-black/55 border border-cyanAccent/30 font-mono text-[8px] sm:text-[11px] font-bold text-white truncate">
                                ${escapeStudioHtml(spreadDisplay)}
                            </div>
                            <div class="px-2 py-0.5 sm:py-1 rounded-lg bg-black/55 border border-white/15 font-mono text-[8px] sm:text-[11px] font-bold text-amber-300 truncate">
                                ${escapeStudioHtml(totalDisplay)}
                            </div>
                        </div>
                    </div>

                    <div class="flex flex-col items-center text-center gap-1">
                        ${homeLogo}
                        <div class="font-heading font-black text-xs sm:text-base text-white tracking-wide">${escapeStudioHtml(payload.home.abbr)}</div>
                        <div class="font-mono text-[10px] sm:text-sm font-black text-neon">${escapeStudioHtml(payload.home.score)}</div>
                    </div>
                </div>

                <!-- Implied Win Probability Bar -->
                <div class="relative z-10 rounded-xl bg-black/60 border border-white/10 p-2 sm:p-2.5">
                    <div class="flex items-center justify-between gap-2 font-mono text-[8px] sm:text-[10px] font-bold uppercase tracking-wider mb-1">
                        <span class="text-slate-400">IMPLIED WIN PROBABILITY</span>
                        <span class="text-white truncate">${escapeStudioHtml(probText)}</span>
                    </div>
                    <div class="w-full h-1.5 sm:h-2 rounded-full bg-white/10 overflow-hidden flex">
                        <div class="h-full bg-cyanAccent transition-all duration-500" style="width: ${awayPct}%"></div>
                        <div class="h-full bg-neon transition-all duration-500" style="width: ${homePct}%"></div>
                    </div>
                </div>
            </div>
        `;
    }

    function renderBroadcastStudioModal(payload) {
        const container = document.getElementById('broadcast-studio-content');
        if (!container) return;

        const prefix = resolveStudioAssetPrefix();
        const deskSrc = `${prefix}assets/img/studio-desk.png`;
        const marcusVideoSrc = `${prefix}assets/video/marcus_speaking.mp4`;
        const tonyVideoSrc = `${prefix}assets/video/tony_speaking.mp4`;
        const dialogueHtml = payload.dialogue.map((turn, idx) => {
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

        const bulletsHtml = payload.bullets.map((b, idx) => `
            <div class="flex items-start gap-2.5 text-xs font-mono">
                <span class="text-slate-500 font-bold shrink-0 pt-0.5">${idx + 1}.</span>
                <div class="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10">
                    <span class="text-cyanAccent font-black uppercase tracking-wider mr-1.5">${escapeStudioHtml(b.label)}:</span>
                    <span class="text-slate-200">${escapeStudioHtml(b.text)}</span>
                </div>
            </div>
        `).join('');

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
                <!-- Live Camera Motion Layer -->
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

                    <!-- Studio Desk Image (z-0 base fallback) -->
                    <img
                        id="bs-studio-desk-img"
                        src="${escapeStudioHtml(deskSrc)}"
                        alt="Terminal A.I. Broadcast Studio Desk"
                        class="relative z-0 w-full h-full object-cover select-none"
                        onerror="this.style.display='none'; var fb = document.getElementById('bs-studio-fallback-bg'); if (fb) fb.classList.remove('hidden');"
                    >

                    <!-- Host Speaking Video Loop Layers (z-10, gracefully hidden on 404) -->
                    <video
                        id="bs-video-marcus"
                        src="${escapeStudioHtml(marcusVideoSrc)}"
                        loop
                        muted
                        playsinline
                        preload="auto"
                        class="absolute inset-0 z-10 w-full h-full object-cover opacity-0 pointer-events-none transition-opacity duration-200"
                    ></video>
                    <video
                        id="bs-video-tony"
                        src="${escapeStudioHtml(tonyVideoSrc)}"
                        loop
                        muted
                        playsinline
                        preload="auto"
                        class="absolute inset-0 z-10 w-full h-full object-cover opacity-0 pointer-events-none transition-opacity duration-200"
                    ></video>
                </div>

                <!-- Dynamic Speaker Spotlight / Broadcast Vignette -->
                <div id="bs-studio-spotlight" class="absolute inset-0 pointer-events-none transition-all duration-300 z-[15]" style="background: radial-gradient(circle at 50% 45%, transparent 45%, rgba(2,6,23,0.45) 100%);"></div>

                <!-- Center Broadcast Monitor Overlay (z-20, shown on wide two-shots) -->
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

                <!-- Full-Stage LIVE TELEMETRY GRAPHIC Cutaway Overlay (z-30, hides >6s loops) -->
                <div id="bs-telemetry-cutaway" class="absolute inset-0 z-30 opacity-0 pointer-events-none transition-opacity duration-200">
                    ${buildTelemetryCutawayHtml(payload)}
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
            <div class="mt-3 space-y-1.5">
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
                        placeholder="> Ask Terminal AI about this game..."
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

    function setAudioStatusMessage(message) {
        const el = document.getElementById('bs-audio-status-msg');
        if (!el) return;
        if (message) {
            el.textContent = message;
            el.classList.remove('hidden');
        } else {
            el.textContent = '';
            el.classList.add('hidden');
        }
    }

    function bindAudioElement(payload) {
        const audio = document.getElementById('bs-audio-el');
        if (!audio) return;

        audio.removeAttribute('crossorigin');
        audio.muted = Boolean(studioState.isMuted);
        audio.volume = 1.0;

        const srcUrl = String(payload.audioUrl || '').trim();
        if (srcUrl) {
            setAudioStatusMessage('');
            audio.src = srcUrl;
            audio.load();
            console.log('[BroadcastStudio] Direct MP3 URL:', srcUrl);
        } else {
            audio.removeAttribute('src');
            setAudioStatusMessage('Audio briefing unavailable');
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
            setAudioStatusMessage(`Audio briefing unavailable${code ? ` (error code ${code})` : ''}`);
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

    function bindVideoLoopLayers() {
        const marcusVid = document.getElementById('bs-video-marcus');
        const tonyVid = document.getElementById('bs-video-tony');

        if (marcusVid) {
            marcusVid.muted = true;
            marcusVid.loop = true;
            marcusVid.playsInline = true;
            marcusVid.oncanplay = () => {
                if (studioState.isPlaying) syncPlaybackUI();
            };
            marcusVid.onerror = () => {
                studioState.marcusVideoFailed = true;
                marcusVid.classList.add('hidden');
            };
        }
        if (tonyVid) {
            tonyVid.muted = true;
            tonyVid.loop = true;
            tonyVid.playsInline = true;
            tonyVid.oncanplay = () => {
                if (studioState.isPlaying) syncPlaybackUI();
            };
            tonyVid.onerror = () => {
                studioState.tonyVideoFailed = true;
                tonyVid.classList.add('hidden');
            };
        }
    }

    function wireStudioInteractiveControls(payload) {
        bindAudioElement(payload);
        bindVideoLoopLayers();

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

                const contextPrefix = `[${p.leagueLabel}] ${p.title} (${p.statusText}${p.spreadText ? `, Line: ${p.spreadText}` : ''}${p.overUnder !== null && p.overUnder !== '' ? `, Total: ${p.overUnder}` : ''}).`;
                const finalPrompt = userQ
                    ? `${contextPrefix} ${userQ}`
                    : (p.aiPrompt || `Give me a sharp quant breakdown, betting edge, and injury/situational check for ${p.title} (${p.leagueLabel}).`);

                window.closeBroadcastStudio();
                if (typeof window.openTerminalAIWithPrompt === 'function') {
                    window.openTerminalAIWithPrompt(finalPrompt);
                } else {
                    window.location.href = `terminal-ai.html?q=${encodeURIComponent(finalPrompt)}`;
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
        const timeEl = document.getElementById('bs-time-display');
        const scrub = document.getElementById('bs-scrub-bar');
        const ctrlBtn = document.getElementById('bs-controls-play-btn');
        const footerBtn = document.getElementById('bs-footer-play-btn');
        const monitorIcon = document.getElementById('bs-monitor-play-icon');
        const monitorLabel = document.getElementById('bs-monitor-play-label');

        const curStr = formatStudioTime(studioState.currentTime);
        const durStr = formatStudioTime(studioState.duration);
        if (timeEl) timeEl.textContent = `${curStr} / ${durStr}`;
        if (scrub) scrub.value = String(studioState.currentTime);
        if (ctrlBtn) ctrlBtn.textContent = studioState.isPlaying ? '❚❚' : '▶';
        if (footerBtn) {
            footerBtn.textContent = studioState.isPlaying
                ? '[ ❚❚ PAUSE AUDIO BRIEFING ]'
                : '[ 🔊 PLAY AUDIO BRIEFING ]';
        }
        if (monitorIcon) monitorIcon.textContent = studioState.isPlaying ? '❚❚' : '▶';
        if (monitorLabel) {
            monitorLabel.textContent = studioState.isPlaying
                ? `LIVE BRIEFING (${curStr})`
                : `WATCH BRIEFING (${durStr})`;
        }

        // Multi-camera director framing, cutaway & transcript highlight
        const director = studioState.isPlaying && studioState.payload
            ? getBroadcastDirectorState(studioState.currentTime, studioState.duration, studioState.payload.dialogue)
            : null;
        const activeSpk = director ? director.activeSpeaker : null;
        const activeShot = director ? director.shot : 'WIDE';
        const isCutaway = director ? director.isCutaway : false;

        const marcusPill = document.getElementById('bs-pill-marcus');
        const tonyPill = document.getElementById('bs-pill-tony');
        const marcusDot = document.getElementById('bs-marcus-live-dot');
        const tonyDot = document.getElementById('bs-tony-live-dot');
        const marcusLabel = document.getElementById('bs-marcus-mic-label');
        const tonyLabel = document.getElementById('bs-tony-mic-label');

        if (marcusPill && tonyPill) {
            const hideMarcusPill = isCutaway || (studioState.isPlaying && activeShot === 'TONY_CU');
            const hideTonyPill = isCutaway || (studioState.isPlaying && activeShot === 'MARCUS_CU');
            marcusPill.classList.toggle('hidden', hideMarcusPill);
            tonyPill.classList.toggle('hidden', hideTonyPill);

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

        // Multi-camera framing & center monitor visibility
        const camLayer = document.getElementById('bs-studio-camera-layer');
        if (camLayer) {
            const isTonyCu = studioState.isPlaying && !isCutaway && activeShot === 'TONY_CU';
            const isMarcusCu = studioState.isPlaying && !isCutaway && activeShot === 'MARCUS_CU';
            const isWide = !isTonyCu && !isMarcusCu;
            camLayer.classList.toggle('bs-camera-wide', isWide);
            camLayer.classList.toggle('bs-camera-tony', isTonyCu);
            camLayer.classList.toggle('bs-camera-marcus', isMarcusCu);
        }

        const centerMonitor = document.getElementById('bs-center-monitor');
        if (centerMonitor) {
            const showCenterMonitor = !isCutaway && (!studioState.isPlaying || activeShot === 'WIDE');
            centerMonitor.classList.toggle('opacity-100', showCenterMonitor);
            centerMonitor.classList.toggle('pointer-events-auto', showCenterMonitor);
            centerMonitor.classList.toggle('opacity-0', !showCenterMonitor);
            centerMonitor.classList.toggle('pointer-events-none', !showCenterMonitor);
        }

        const telemetryOverlay = document.getElementById('bs-telemetry-cutaway');
        if (telemetryOverlay) {
            telemetryOverlay.classList.toggle('opacity-100', Boolean(studioState.isPlaying && isCutaway));
            telemetryOverlay.classList.toggle('opacity-0', !Boolean(studioState.isPlaying && isCutaway));
        }

        const spotlightEl = document.getElementById('bs-studio-spotlight');
        if (spotlightEl) {
            if (!studioState.isPlaying || activeShot === 'WIDE' || isCutaway) {
                spotlightEl.style.background = 'radial-gradient(circle at 50% 45%, transparent 45%, rgba(2,6,23,0.45) 100%)';
            } else if (activeSpk === 'MARCUS') {
                spotlightEl.style.background = 'radial-gradient(circle at 32% 45%, rgba(6,182,212,0.12) 0%, transparent 48%, rgba(2,6,23,0.68) 100%)';
            } else {
                spotlightEl.style.background = 'radial-gradient(circle at 68% 45%, rgba(57,255,20,0.10) 0%, transparent 48%, rgba(2,6,23,0.68) 100%)';
            }
        }

        // Video loop crossfade + fresh currentTime=0 cut reset
        const marcusVid = document.getElementById('bs-video-marcus');
        const tonyVid = document.getElementById('bs-video-tony');
        const cutKey = studioState.isPlaying && director
            ? `${director.turnIndex}:${activeShot}:${isCutaway ? 'cut' : activeSpk}`
            : null;
        const didCut = cutKey !== null && cutKey !== studioState.lastDirectorCutKey;
        if (didCut) {
            studioState.lastDirectorCutKey = cutKey;
        }

        const showMarcusVid = studioState.isPlaying && !isCutaway && activeSpk === 'MARCUS' && !studioState.marcusVideoFailed && Boolean(marcusVid);
        const showTonyVid = studioState.isPlaying && !isCutaway && activeSpk === 'TONY' && !studioState.tonyVideoFailed && Boolean(tonyVid);

        if (marcusVid && !studioState.marcusVideoFailed) {
            marcusVid.classList.toggle('opacity-100', showMarcusVid);
            marcusVid.classList.toggle('opacity-0', !showMarcusVid);
            if (showMarcusVid) {
                if (didCut) {
                    try { marcusVid.currentTime = 0; } catch (e) {}
                }
                if (marcusVid.paused) {
                    try {
                        const p = marcusVid.play();
                        if (p && typeof p.catch === 'function') p.catch(console.warn);
                    } catch (e) {}
                }
            } else if (!marcusVid.paused) {
                try { marcusVid.pause(); } catch (e) {}
            }
        }
        if (tonyVid && !studioState.tonyVideoFailed) {
            tonyVid.classList.toggle('opacity-100', showTonyVid);
            tonyVid.classList.toggle('opacity-0', !showTonyVid);
            if (showTonyVid) {
                if (didCut) {
                    try { tonyVid.currentTime = 0; } catch (e) {}
                }
                if (tonyVid.paused) {
                    try {
                        const p = tonyVid.play();
                        if (p && typeof p.catch === 'function') p.catch(console.warn);
                    } catch (e) {}
                }
            } else if (!tonyVid.paused) {
                try { tonyVid.pause(); } catch (e) {}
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
        const activeSpk = isActivelyPlaying && studioState.payload
            ? getActiveSpeakerAtTime(studioState.currentTime, studioState.duration, studioState.payload.dialogue)
            : 'TONY';

        const barCount = 56;
        const gap = 3;
        const barW = Math.max(2, (w - gap * (barCount - 1)) / barCount);
        const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
        const progressRatio = studioState.duration > 0 ? (studioState.currentTime / studioState.duration) : 0;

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
        studioState.lastDirectorCutKey = null;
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

            const payload = normalizeStudioPayload(rawPayload);
            studioState.payload = payload;
            studioState.isOpen = true;
            studioState.isPlaying = false;
            studioState.currentTime = 0;
            studioState.duration = payload.durationSec;
            studioState.previewGateHit = false;
            studioState.marcusVideoFailed = false;
            studioState.tonyVideoFailed = false;
            studioState.lastDirectorCutKey = null;

            renderBroadcastStudioModal(payload);

            modal.classList.remove('hidden', 'pointer-events-none');
            modal.classList.add('flex');
            const shell = document.getElementById('broadcast-studio-shell');
            setTimeout(() => {
                modal.classList.remove('opacity-0');
                if (shell) shell.classList.remove('scale-95');
            }, 10);

            refreshStudioOperatorTier();

            if (studioState.rafId && typeof cancelAnimationFrame === 'function') {
                cancelAnimationFrame(studioState.rafId);
            }
            if (typeof requestAnimationFrame === 'function') {
                studioState.rafId = requestAnimationFrame(runStudioFrameLoop);
            }
        };

        window.closeBroadcastStudio = function () {
            studioState.isOpen = false;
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
        FRONT_OFFICE_LEAGUES,
        escapeStudioHtml,
        formatStudioTime,
        impliedProbPct,
        normalizeStudioPayload,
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
