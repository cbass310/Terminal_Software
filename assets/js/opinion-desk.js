// assets/js/opinion-desk.js
// Terminal Software — Daily Opinion Desk Player Widget
// Renders the latest `vertical = 'opinion_desk'` briefing from Supabase `studio_briefings`
// on `terminal-ai.html` (full broadcast card) and `index.html` (compact hero/teaser player).

(function (globalScope) {
    'use strict';

    const DEFAULT_STRIPE_OPERATOR_URL = 'https://buy.stripe.com/eVqbJ21EV5wj29qajg7kc02';
    const DEFAULT_DURATION_SECONDS = 40;

    // =========================================================================
    // 1. PURE HELPERS (TESTABLE VIA node:test)
    // =========================================================================

    function escapeOpinionHtml(unsafe) {
        if (unsafe === null || unsafe === undefined) return '';
        return String(unsafe)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function formatOpinionTime(secondsInput) {
        const total = Math.max(0, Math.floor(Number(secondsInput) || 0));
        const mins = Math.floor(total / 60);
        const secs = total % 60;
        return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }

    function parseJsonArraySafe(raw) {
        if (Array.isArray(raw)) return raw;
        if (typeof raw === 'string' && raw.trim()) {
            try {
                const parsed = JSON.parse(raw);
                return Array.isArray(parsed) ? parsed : [];
            } catch (_e) {
                return [];
            }
        }
        return [];
    }

    function parseJsonObjectSafe(raw) {
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
        if (typeof raw === 'string' && raw.trim()) {
            try {
                const parsed = JSON.parse(raw);
                return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
            } catch (_e) {
                return {};
            }
        }
        return {};
    }

    function formatOpinionDateLabel(rawDate, createdAt) {
        const src = String(rawDate || createdAt || '').trim();
        if (!src) return 'TODAY';
        const match = src.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (match) {
            const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
            const mIdx = Math.max(0, Math.min(11, parseInt(match[2], 10) - 1));
            return `${months[mIdx]} ${parseInt(match[3], 10)}, ${match[1]}`;
        }
        const d = new Date(src);
        if (!isNaN(d.getTime())) {
            return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase();
        }
        return src.toUpperCase();
    }

    function normalizeBulletItem(item, index) {
        if (item && typeof item === 'object') {
            return {
                label: String(item.label || item.tag || `DESK VERDICT ${index + 1}`).toUpperCase(),
                text: String(item.text || item.summary || '')
            };
        }
        const str = String(item || '').trim();
        const colonIdx = str.indexOf(':');
        if (colonIdx > 1 && colonIdx <= 28) {
            return {
                label: str.slice(0, colonIdx).trim().toUpperCase(),
                text: str.slice(colonIdx + 1).trim()
            };
        }
        return {
            label: `VERDICT ${index + 1}`,
            text: str
        };
    }

    function getOpinionCategoryBadgeStyle(categoryInput) {
        const cat = String(categoryInput || 'GENERAL').trim().toUpperCase();
        if (cat.includes('SPORT')) {
            return {
                label: cat,
                badgeClass: 'bg-neon/15 border-neon/45 text-neon'
            };
        }
        if (cat.includes('CRYPTO')) {
            return {
                label: cat,
                badgeClass: 'bg-cyanAccent/15 border-cyanAccent/45 text-cyanAccent'
            };
        }
        if (cat.includes('PREDICT') || cat.includes('MARKET')) {
            return {
                label: cat,
                badgeClass: 'bg-purpleAccent/15 border-purpleAccent/45 text-purpleAccent'
            };
        }
        return {
            label: cat || 'OPINION',
            badgeClass: 'bg-brand/15 border-brand/45 text-brand'
        };
    }

    function normalizeOpinionDeskRow(row) {
        if (!row || typeof row !== 'object') return null;

        const audioUrl = String(row.audio_url || row.audioUrl || '').trim();
        const title = String(row.title || '').trim();
        if (!title && !audioUrl) return null;

        const ctx = parseJsonObjectSafe(row.context_json || row.context);
        const category = String(ctx.category || row.league || 'OPINION').trim().toUpperCase();
        const dateLabel = formatOpinionDateLabel(ctx.date, row.created_at);
        const storySelected = String(ctx.story_selected || ctx.topic || title || '').trim();

        const rawDialogue = parseJsonArraySafe(row.dialogue_json || row.dialogue);
        const dialogue = rawDialogue
            .filter((t) => t && (t.text || t.line))
            .map((t) => ({
                speaker: String(t.speaker || 'TONY').toUpperCase().includes('MARCUS') ? 'MARCUS' : 'TONY',
                text: String(t.text || t.line || '')
            }));

        const rawBullets = parseJsonArraySafe(row.bullets_json || row.bullets);
        const bullets = rawBullets.slice(0, 3).map((b, i) => normalizeBulletItem(b, i));

        const durationSec = Math.max(1, Number(row.duration_sec || row.durationSec || DEFAULT_DURATION_SECONDS) || DEFAULT_DURATION_SECONDS);
        const askPrompt = storySelected && storySelected.toLowerCase() !== title.toLowerCase()
            ? `Break down today's Daily Opinion Desk (${category}): "${title}" — ${storySelected}. Give me the quantitative market signals and trading/betting angles.`
            : `Break down today's Daily Opinion Desk (${category}): "${title}". Give me the quantitative market signals and trading/betting angles.`;

        return {
            event_id: String(row.event_id || 'opinion_desk_latest'),
            vertical: String(row.vertical || 'opinion_desk'),
            category,
            dateLabel,
            title: title || 'DAILY OPINION DESK BRIEFING',
            audioUrl,
            durationSec,
            dialogue,
            bullets,
            storySelected,
            askPrompt
        };
    }

    function normalizeGameOfTheDayRow(row) {
        if (!row || typeof row !== 'object') return null;
        const ctx = parseJsonObjectSafe(row.context_json || row.context);
        const rawDeepLink = String(ctx.deep_link || ctx.deepLink || '').trim();
        let deepLink = rawDeepLink;
        let parsedLeague = '';
        let parsedGameId = '';

        if (deepLink) {
            const qIdx = deepLink.indexOf('?');
            if (qIdx >= 0) {
                try {
                    const params = new URLSearchParams(deepLink.slice(qIdx + 1));
                    parsedLeague = String(params.get('league') || '').trim().toLowerCase();
                    parsedGameId = String(params.get('game') || '').trim();
                } catch (_e) {}
            }
            if (/^https?:\/\/[^/]+\/dashboard\.html/i.test(deepLink)) {
                deepLink = deepLink.replace(/^https?:\/\/[^/]+\//i, '');
            }
        }

        const league = String(parsedLeague || ctx.league || row.league || '').trim().toLowerCase();
        let gameId = String(parsedGameId || ctx.game_id || ctx.gameId || ctx.source_event_id || ctx.espn_event_id || '').trim();
        if (!gameId && row.event_id) {
            const evStr = String(row.event_id).trim();
            const prefixedMatch = evStr.match(/^(?:gotd|recap)_[a-z0-9]+_(.+)$/i);
            gameId = prefixedMatch ? prefixedMatch[1] : evStr;
        }
        if (!deepLink && !gameId) return null;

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

        return {
            event_id: String(row.event_id || ''),
            league,
            gameId,
            deepLink,
            title: rawTitle || compactLabel || 'GAME OF THE DAY',
            compactLabel
        };
    }

    function getOpinionSpeakerAtTime(currentTimeSec, durationSec, dialogue) {
        const turns = Array.isArray(dialogue) && dialogue.length > 0
            ? dialogue
            : [{ speaker: 'TONY' }, { speaker: 'MARCUS' }];
        const total = Math.max(1, Number(durationSec) || DEFAULT_DURATION_SECONDS);
        const clamped = Math.max(0, Math.min(total - 0.001, Number(currentTimeSec) || 0));
        const turnDuration = total / turns.length;
        const turnIndex = Math.min(turns.length - 1, Math.floor(clamped / turnDuration));
        const spk = String(turns[turnIndex]?.speaker || 'TONY').toUpperCase();
        return {
            turnIndex,
            turnCount: turns.length,
            activeSpeaker: spk.includes('MARCUS') ? 'MARCUS' : 'TONY'
        };
    }

    function parseOpinionDeepLinkParam(searchInput) {
        try {
            let params;
            if (searchInput && typeof searchInput.get === 'function') {
                params = searchInput;
            } else {
                const raw = String(searchInput || '').trim();
                params = new URLSearchParams(raw.startsWith('?') ? raw.slice(1) : raw);
            }
            const val = String(params.get('opinion') || '').trim();
            return val || null;
        } catch (_e) {
            return null;
        }
    }

    function buildOpinionDeskShareUrl(episodeIdentifier, baseOrigin) {
        const cleanId = String(episodeIdentifier || 'latest').trim() || 'latest';
        const origin = String(baseOrigin || 'https://terminalsoftware.online').replace(/\/+$/, '');
        return `${origin}/terminal-ai.html?opinion=${encodeURIComponent(cleanId)}`;
    }

    // =========================================================================
    // 2. WIDGET STATE & DOM ENGINE
    // =========================================================================

    const opinionState = {
        episode: null,
        mode: 'full', // 'full' on terminal-ai.html modal, 'compact' on index.html
        isModalOpen: false,
        escBound: false,
        isPlaying: false,
        isMuted: false,
        currentTime: 0,
        duration: DEFAULT_DURATION_SECONDS,
        transcriptExpanded: false,
        userEmail: '',
        rafId: null,
        lastTickMs: 0,
        copyFeedbackTimer: null
    };

    function getOperatorCheckoutUrl(email) {
        if (typeof window !== 'undefined' && typeof window.buildStripeCheckoutUrl === 'function') {
            return window.buildStripeCheckoutUrl(email);
        }
        const clean = typeof email === 'string' ? email.trim() : '';
        return clean
            ? `${DEFAULT_STRIPE_OPERATOR_URL}?prefilled_email=${encodeURIComponent(clean)}&client_reference_id=${encodeURIComponent(clean.toLowerCase())}`
            : DEFAULT_STRIPE_OPERATOR_URL;
    }

    function ensureOpinionDeskStyles() {
        if (typeof document === 'undefined' || document.getElementById('opinion-desk-styles')) return;
        const style = document.createElement('style');
        style.id = 'opinion-desk-styles';
        style.textContent = `
            .od-camera-layer {
                transform: scale(1) translate3d(0, 0, 0);
                transform-origin: center center;
            }
            @keyframes odLivePhotoSettle {
                0% { transform: scale(1.03) translate3d(0, 0, 0); }
                100% { transform: scale(1) translate3d(0, 0, 0); }
            }
            @keyframes odVignetteLivePulse {
                0% { opacity: 0.45; box-shadow: inset 0 0 34px rgba(6, 182, 212, 0.14); }
                40% { opacity: 1; box-shadow: inset 0 0 64px rgba(6, 182, 212, 0.4); }
                100% { opacity: 0.85; box-shadow: inset 0 0 26px rgba(6, 182, 212, 0.1); }
            }
            .od-live-photo-settle {
                animation: odLivePhotoSettle 2.5s cubic-bezier(0.22, 1, 0.36, 1) 1 forwards;
                will-change: transform;
            }
            .od-vignette-live-pulse {
                animation: odVignetteLivePulse 2.5s ease-out 1 forwards;
            }
            .od-pill-active-marcus {
                border-color: rgba(6, 182, 212, 0.9) !important;
                background: rgba(6, 182, 212, 0.24) !important;
                color: #ecfeff !important;
                box-shadow: 0 0 18px rgba(6, 182, 212, 0.55), 0 0 8px rgba(57, 255, 20, 0.3);
                opacity: 1 !important;
                transform: scale(1.04);
            }
            .od-pill-active-tony {
                border-color: rgba(57, 255, 20, 0.9) !important;
                background: rgba(57, 255, 20, 0.22) !important;
                color: #f0fdf4 !important;
                box-shadow: 0 0 18px rgba(57, 255, 20, 0.5), 0 0 8px rgba(6, 182, 212, 0.3);
                opacity: 1 !important;
                transform: scale(1.04);
            }
            .od-pill-idle {
                opacity: 0.58;
                transform: scale(1);
            }
            .od-range {
                -webkit-appearance: none;
                appearance: none;
                background: rgba(255, 255, 255, 0.14);
                height: 5px;
                border-radius: 999px;
                outline: none;
            }
            .od-range::-webkit-slider-thumb {
                -webkit-appearance: none;
                appearance: none;
                width: 13px;
                height: 13px;
                border-radius: 999px;
                background: #ffffff;
                border: 2px solid #06b6d4;
                box-shadow: 0 0 10px rgba(6, 182, 212, 0.75);
                cursor: pointer;
            }
            .od-range::-moz-range-thumb {
                width: 13px;
                height: 13px;
                border-radius: 999px;
                background: #ffffff;
                border: 2px solid #06b6d4;
                box-shadow: 0 0 10px rgba(6, 182, 212, 0.75);
                cursor: pointer;
            }
        `;
        document.head.appendChild(style);
    }

    function buildVisualStageHtml(episode, compact) {
        const catStyle = getOpinionCategoryBadgeStyle(episode.category);
        const durStr = formatOpinionTime(opinionState.duration || episode.durationSec);

        return `
            <div id="od-studio-stage" class="relative w-full aspect-video rounded-xl overflow-hidden border border-cyanAccent/35 bg-gradient-to-br from-[#07111e] via-[#0a0a0a] to-[#06151c] shadow-[0_0_26px_rgba(6,182,212,0.16)]">
                <div id="od-studio-camera-layer" class="od-camera-layer relative w-full h-full">
                    <!-- Fallback Backdrop if image unavailable -->
                    <div id="od-studio-fallback-bg" class="hidden absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(6,182,212,0.22),transparent_55%),linear-gradient(135deg,#040a14_0%,#0a0a0a_50%,#041714_100%)]">
                        <div class="absolute inset-0 opacity-20" style="background-image: linear-gradient(rgba(6,182,212,0.25) 1px, transparent 1px), linear-gradient(90deg, rgba(6,182,212,0.25) 1px, transparent 1px); background-size: 26px 26px;"></div>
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

                    <!-- Desk Backdrop -->
                    <img
                        id="od-studio-desk-img"
                        src="assets/img/studio-desk.png"
                        alt="Terminal A.I. Daily Opinion Desk"
                        class="relative z-0 w-full h-full object-cover select-none"
                        onerror="this.style.display='none'; var fb = document.getElementById('od-studio-fallback-bg'); if (fb) fb.classList.remove('hidden');"
                    >
                </div>

                <!-- Dynamic Speaker Vignette -->
                <div id="od-studio-spotlight" class="absolute inset-0 pointer-events-none transition-all duration-300 z-[10]" style="background: radial-gradient(circle at 50% 45%, transparent 45%, rgba(2,6,23,0.45) 100%);"></div>

                <!-- Center Chyron Monitor Overlay -->
                <div id="od-center-monitor" class="absolute left-[29%] right-[29%] top-[12%] bottom-[36%] z-20 pointer-events-auto">
                    <div class="w-full h-full rounded-lg sm:rounded-xl bg-[#040a14]/92 backdrop-blur-md border border-cyanAccent/45 shadow-[0_0_24px_rgba(6,182,212,0.28)] px-2 py-1.5 sm:px-3 sm:py-2 flex flex-col items-center justify-between text-center overflow-hidden">
                        <div class="w-full flex items-center justify-between gap-1 border-b border-white/10 pb-0.5 sm:pb-1">
                            <span class="px-1.5 py-0.5 rounded border font-mono text-[6px] sm:text-[8px] font-black uppercase tracking-wider truncate ${catStyle.badgeClass}">${escapeOpinionHtml(catStyle.label)}</span>
                            <span class="font-mono text-[6px] sm:text-[8px] text-redAccent font-black uppercase tracking-wider shrink-0">● LIVE</span>
                        </div>
                        <div class="my-auto px-0.5 sm:px-1 min-w-0 w-full">
                            <div class="font-heading font-black text-[7px] sm:text-[10px] ${compact ? 'leading-tight' : 'sm:leading-snug'} text-white uppercase tracking-wide line-clamp-3">
                                ${escapeOpinionHtml(episode.title)}
                            </div>
                        </div>
                        <button
                            type="button"
                            id="od-monitor-play-btn"
                            onclick="window.toggleOpinionDeskPlayback()"
                            class="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md bg-black/80 hover:bg-neon/20 border border-white/25 hover:border-neon/60 text-white font-mono text-[7px] sm:text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap"
                        >
                            <span id="od-monitor-play-icon">▶</span>
                            <span id="od-monitor-play-label"><span class="sm:hidden">${escapeOpinionHtml(durStr)}</span><span class="hidden sm:inline">PLAY (${escapeOpinionHtml(durStr)})</span></span>
                        </button>
                    </div>
                </div>

                <!-- Compact ON MIC / SPEAKING Pills Above Printed Nameplates -->
                <div id="od-pill-marcus" class="od-pill-idle absolute left-[9%] sm:left-[14%] bottom-[17%] sm:bottom-[19%] px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full bg-[#07111e]/90 border border-cyanAccent/45 backdrop-blur-md inline-flex items-center gap-1.5 transition-all duration-200 z-20 pointer-events-none">
                    <span id="od-marcus-dot" class="w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0"></span>
                    <span id="od-marcus-label" class="font-mono text-[7px] sm:text-[9px] font-black text-slate-300 uppercase tracking-widest whitespace-nowrap">ON MIC</span>
                </div>

                <div id="od-pill-tony" class="od-pill-idle absolute right-[9%] sm:right-[14%] bottom-[17%] sm:bottom-[19%] px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full bg-[#07111e]/90 border border-neon/40 backdrop-blur-md inline-flex items-center gap-1.5 transition-all duration-200 z-20 pointer-events-none">
                    <span id="od-tony-dot" class="w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0"></span>
                    <span id="od-tony-label" class="font-mono text-[7px] sm:text-[9px] font-black text-slate-300 uppercase tracking-widest whitespace-nowrap">ON MIC</span>
                </div>
            </div>
        `;
    }

    function buildAudioPlayerHtml(episode) {
        const durStr = formatOpinionTime(opinionState.duration || episode.durationSec);
        return `
            <div class="rounded-xl bg-black/45 border border-white/10 p-3">
                <audio id="od-audio-el" preload="metadata" class="hidden"></audio>
                <div id="od-audio-status" class="hidden mb-2 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 font-mono text-[10px] text-amber-300"></div>

                <div class="relative w-full h-10 rounded-lg bg-black/65 border border-white/10 overflow-hidden mb-2 flex items-center justify-center">
                    <canvas id="od-waveform-canvas" width="600" height="40" class="w-full h-full block"></canvas>
                </div>

                <input
                    id="od-scrub-bar"
                    type="range"
                    min="0"
                    max="${escapeOpinionHtml(String(opinionState.duration || episode.durationSec))}"
                    step="0.1"
                    value="0"
                    aria-label="Daily Opinion Desk Audio Scrubber"
                    class="od-range w-full mb-2 cursor-pointer"
                >

                <div class="flex items-center justify-between gap-2 font-mono text-xs">
                    <div class="flex items-center gap-2.5">
                        <button
                            type="button"
                            id="od-play-btn"
                            onclick="window.toggleOpinionDeskPlayback()"
                            aria-label="Play or Pause Daily Opinion Desk"
                            class="w-8 h-8 rounded-lg bg-neon/15 hover:bg-neon text-neon hover:text-background border border-neon/45 flex items-center justify-center font-black transition-all cursor-pointer"
                        >
                            ▶
                        </button>
                        <span id="od-time-display" class="text-[11px] font-bold text-slate-300 tabular-nums whitespace-nowrap">
                            00:00 / ${escapeOpinionHtml(durStr)}
                        </span>
                    </div>

                    <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        <button
                            type="button"
                            id="od-mute-btn"
                            onclick="window.toggleOpinionDeskMute()"
                            aria-label="Toggle Mute"
                            class="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white text-[11px] transition-colors cursor-pointer shrink-0"
                        >
                            🔊
                        </button>
                        <span class="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/40 text-[8px] sm:text-[9px] font-black text-emerald-300 uppercase tracking-wider whitespace-nowrap">FREE FULL EPISODE</span>
                    </div>
                </div>
            </div>
        `;
    }

    function buildTranscriptAndBulletsHtml(episode, compact) {
        const turnsHtml = episode.dialogue.map((turn, idx) => {
            const isTony = turn.speaker === 'TONY';
            const badgeCls = isTony
                ? 'text-neon border-neon/40 bg-neon/10'
                : 'text-cyanAccent border-cyanAccent/40 bg-cyanAccent/10';
            return `
                <div data-od-turn="${idx}" data-od-speaker="${turn.speaker}" class="rounded-xl p-2 border border-transparent transition-all">
                    <span class="inline-block px-1.5 py-0.5 rounded font-mono text-[10px] font-black border mr-1.5 ${badgeCls}">${turn.speaker}:</span>
                    <span class="font-mono text-[11px] sm:text-xs text-slate-200 leading-relaxed">${escapeOpinionHtml(turn.text)}</span>
                </div>
            `;
        }).join('');

        const bulletsHtml = episode.bullets.map((b, i) => `
            <div class="flex items-start gap-2 text-xs font-mono bg-black/45 border border-white/10 rounded-xl p-2.5">
                <span class="w-5 h-5 rounded-md bg-cyanAccent/15 border border-cyanAccent/40 text-cyanAccent font-mono text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">${i + 1}</span>
                <div class="min-w-0 leading-snug">
                    <span class="text-cyanAccent font-black uppercase tracking-wider mr-1">${escapeOpinionHtml(b.label)}:</span>
                    <span class="text-slate-200">${escapeOpinionHtml(b.text)}</span>
                </div>
            </div>
        `).join('');

        const transcriptOpen = opinionState.transcriptExpanded;
        const transcriptSection = episode.dialogue.length > 0
            ? `
                <div class="rounded-xl bg-black/40 border border-white/10 overflow-hidden">
                    <button
                        type="button"
                        id="od-transcript-toggle"
                        onclick="window.toggleOpinionDeskTranscript()"
                        class="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-white/5 transition-colors cursor-pointer"
                    >
                        <span class="font-mono text-[10px] font-black text-cyanAccent uppercase tracking-widest">
                            MARCUS VS. TONY DEBATE TRANSCRIPT (${episode.dialogue.length} TURNS)
                        </span>
                        <span id="od-transcript-chevron" class="font-mono text-[10px] text-slate-400">${transcriptOpen ? '▲ HIDE' : '▼ READ'}</span>
                    </button>
                    <div id="od-transcript-body" class="${transcriptOpen ? '' : 'hidden'} px-2.5 pb-2.5 space-y-1.5 border-t border-white/10 pt-2 ${compact ? 'max-h-52 overflow-y-auto custom-scrollbar' : ''}">
                        ${turnsHtml}
                    </div>
                </div>
            `
            : '';

        return { bulletsHtml, transcriptSection };
    }

    function buildOpinionDeskCardInnerHtml(episode, options) {
        const opts = options && typeof options === 'object' ? options : {};
        const compact = Boolean(opts.compact);
        const isModal = Boolean(opts.isModal);

        opinionState.mode = compact ? 'compact' : 'full';
        opinionState.transcriptExpanded = isModal ? true : false;

        const catStyle = getOpinionCategoryBadgeStyle(episode.category);
        const { bulletsHtml, transcriptSection } = buildTranscriptAndBulletsHtml(episode, compact || isModal);
        const operatorUrl = getOperatorCheckoutUrl(opinionState.userEmail);

        const bodyHtml = compact
            ? `
                <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                    <div class="lg:col-span-6 space-y-2.5 min-w-0">
                        ${buildVisualStageHtml(episode, true)}
                        ${buildAudioPlayerHtml(episode)}
                    </div>
                    <div class="lg:col-span-6 space-y-2.5 min-w-0">
                        ${bulletsHtml ? `<div class="space-y-1.5">${bulletsHtml}</div>` : ''}
                        ${transcriptSection}
                        <div class="grid grid-cols-2 gap-2 pt-1">
                            <button
                                type="button"
                                id="od-copy-link-btn"
                                onclick="window.copyOpinionDeskLink()"
                                class="w-full py-2.5 px-3 rounded-xl bg-white/5 hover:bg-white/15 border border-white/15 text-slate-200 hover:text-white font-mono text-[10px] sm:text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer text-center whitespace-nowrap truncate"
                            >
                                [ 🔗 COPY LINK ]
                            </button>
                            <button
                                type="button"
                                id="od-ask-ai-btn"
                                onclick="window.askOpinionDeskInTerminalAI()"
                                class="w-full py-2.5 px-3 rounded-xl bg-cyanAccent/15 hover:bg-cyanAccent text-cyanAccent hover:text-background border border-cyanAccent/45 font-mono text-[10px] sm:text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer text-center whitespace-nowrap truncate shadow-[0_0_14px_rgba(6,182,212,0.18)]"
                            >
                                [ ASK TERMINAL AI ]
                            </button>
                        </div>
                    </div>
                </div>
            `
            : `
                <div class="space-y-3.5">
                    ${buildVisualStageHtml(episode, false)}
                    ${buildAudioPlayerHtml(episode)}
                    ${bulletsHtml ? `<div class="grid grid-cols-1 gap-2">${bulletsHtml}</div>` : ''}
                    ${transcriptSection}
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <button
                            type="button"
                            id="od-copy-link-btn"
                            onclick="window.copyOpinionDeskLink()"
                            class="w-full py-2.5 px-4 rounded-xl bg-white/5 hover:bg-white/15 border border-white/15 text-slate-200 hover:text-white font-mono text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer text-center"
                        >
                            [ 🔗 COPY LINK ]
                        </button>
                        <button
                            type="button"
                            id="od-ask-ai-btn"
                            onclick="window.askOpinionDeskInTerminalAI()"
                            class="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyanAccent/20 to-neon/15 hover:from-cyanAccent hover:to-emerald-400 text-cyanAccent hover:text-background border border-cyanAccent/45 font-mono text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer text-center shadow-[0_0_18px_rgba(6,182,212,0.2)]"
                        >
                            [ ASK TERMINAL AI ]
                        </button>
                    </div>
                </div>
            `;

        const closeBtnHtml = isModal
            ? `
                <button
                    type="button"
                    id="od-modal-close-btn"
                    onclick="window.closeOpinionDeskModal()"
                    aria-label="Close Daily Opinion Desk modal"
                    class="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/15 border border-white/15 text-slate-300 hover:text-white font-mono text-sm font-black flex items-center justify-center transition-all cursor-pointer shrink-0"
                >
                    ✕
                </button>
            `
            : '';

        return `
            <article id="daily-opinion-desk" class="${isModal ? 'bg-[#081018]/95 border-cyanAccent/45 shadow-[0_0_50px_rgba(6,182,212,0.25)]' : 'bg-white/5 border-cyanAccent/30 shadow-[0_0_36px_rgba(6,182,212,0.14)]'} backdrop-blur-md border rounded-2xl p-4 sm:p-6 relative overflow-hidden">
                <div class="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-redAccent via-cyanAccent to-neon opacity-80"></div>

                <!-- Header -->
                <div class="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3.5 border-b border-white/10">
                    <div class="flex flex-wrap items-center gap-2 min-w-0">
                        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-redAccent/15 border border-redAccent/45 text-red-300 font-mono text-[10px] font-black uppercase tracking-widest">
                            <span class="w-2 h-2 rounded-full bg-redAccent animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.9)]"></span>
                            DAILY OPINION DESK
                        </span>
                        <span class="px-2.5 py-1 rounded-full border font-mono text-[10px] font-black uppercase tracking-wider ${catStyle.badgeClass}">
                            ${escapeOpinionHtml(catStyle.label)}
                        </span>
                    </div>
                    <div class="flex items-center gap-2.5 ml-auto">
                        <span class="font-mono text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                            ${escapeOpinionHtml(episode.dateLabel)}
                        </span>
                        ${closeBtnHtml}
                    </div>
                </div>

                <!-- Bold TV Chyron Headline -->
                <h2 class="font-heading font-black text-base sm:text-xl text-white uppercase tracking-wide leading-snug mb-3.5">
                    ${escapeOpinionHtml(episode.title)}
                </h2>

                ${bodyHtml}

                <!-- Subtle 1-Line Operator Conversion Footer -->
                <div class="mt-3.5 pt-3 border-t border-white/10 text-center font-mono text-[11px] text-slate-400 leading-relaxed">
                    Want Marcus &amp; Tony to break down any live game, crypto coin, or Front Office dossier on demand?
                    <a
                        id="od-operator-cta-link"
                        href="${escapeOpinionHtml(operatorUrl)}"
                        target="_blank"
                        rel="noopener noreferrer"
                        data-stripe-operator-cta="true"
                        class="text-brand hover:text-amber-300 font-black underline underline-offset-4 ml-1"
                    >
                        Unlock Operator ($9.99/mo).
                    </a>
                </div>
            </article>
        `;
    }

    function ensureOpinionDeskModalContainer() {
        let modal = document.getElementById('opinion-desk-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'opinion-desk-modal';
            modal.setAttribute('role', 'dialog');
            modal.setAttribute('aria-modal', 'true');
            modal.setAttribute('aria-label', 'Daily Opinion Desk');
            modal.className = 'fixed inset-0 z-[130] hidden items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-4 opacity-0 pointer-events-none transition-opacity duration-200 overflow-y-auto';
            modal.innerHTML = `
                <div id="opinion-desk-modal-panel" class="w-full max-w-3xl my-auto max-h-[92vh] overflow-y-auto custom-scrollbar rounded-2xl">
                    <div id="opinion-desk-modal-content"></div>
                </div>
            `;
            modal.addEventListener('click', (e) => {
                if (e.target === modal && typeof window !== 'undefined' && typeof window.closeOpinionDeskModal === 'function') {
                    window.closeOpinionDeskModal();
                }
            });
            document.body.appendChild(modal);
        }
        if (!opinionState.escBound && typeof document !== 'undefined') {
            opinionState.escBound = true;
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && opinionState.isModalOpen && typeof window !== 'undefined' && typeof window.closeOpinionDeskModal === 'function') {
                    window.closeOpinionDeskModal();
                }
            });
        }
        return modal;
    }

    function renderOpinionDeskWidget(container, episode) {
        if (!container || !episode) return;
        ensureOpinionDeskStyles();

        const modeAttr = String(container.getAttribute('data-opinion-mode') || '').toLowerCase();
        const compact = modeAttr === 'compact';

        container.id = container.id || 'daily-opinion-desk-container';
        container.setAttribute('data-opinion-event-id', episode.event_id);
        container.innerHTML = buildOpinionDeskCardInnerHtml(episode, { compact, isModal: false });

        container.classList.remove('hidden');
        wireOpinionDeskAudio(episode);
    }

    function wireOpinionDeskAudio(episode) {
        const audio = document.getElementById('od-audio-el');
        const statusEl = document.getElementById('od-audio-status');
        if (!audio) return;

        audio.removeAttribute('crossorigin');
        audio.muted = Boolean(opinionState.isMuted);
        audio.volume = 1.0;

        if (episode.audioUrl) {
            if (statusEl) statusEl.classList.add('hidden');
            audio.src = episode.audioUrl;
            audio.load();
        } else {
            audio.removeAttribute('src');
            if (statusEl) {
                statusEl.textContent = 'Audio stream pending sync — transcript & desk verdicts ready below.';
                statusEl.classList.remove('hidden');
            }
        }

        audio.onerror = () => {
            const code = audio.error ? audio.error.code : null;
            console.error('[OpinionDesk] Audio playback error:', audio.src, code);
            if (statusEl) {
                statusEl.textContent = `Audio playback error${code ? ` (code ${code})` : ''}`;
                statusEl.classList.remove('hidden');
            }
        };

        audio.onloadedmetadata = () => {
            if (Number.isFinite(audio.duration) && audio.duration > 0) {
                opinionState.duration = audio.duration;
                const scrub = document.getElementById('od-scrub-bar');
                if (scrub) scrub.max = String(audio.duration);
                syncOpinionPlaybackUI();
            }
        };

        audio.ontimeupdate = () => {
            if (!audio.paused) {
                opinionState.currentTime = audio.currentTime || 0;
                syncOpinionPlaybackUI();
            }
        };

        audio.onended = () => {
            opinionState.isPlaying = false;
            opinionState.currentTime = 0;
            clearOpinionLivePhotoSettle();
            syncOpinionPlaybackUI();
        };

        const scrub = document.getElementById('od-scrub-bar');
        if (scrub) {
            const handleScrub = (e) => {
                const target = parseFloat(e.target.value) || 0;
                opinionState.currentTime = target;
                if (Number.isFinite(audio.duration) && audio.duration > 0) {
                    try { audio.currentTime = target; } catch (_e) {}
                }
                syncOpinionPlaybackUI();
            };
            scrub.addEventListener('input', handleScrub);
            scrub.addEventListener('change', handleScrub);
        }

        syncOpinionPlaybackUI();
        drawOpinionWaveform();

        if (opinionState.rafId && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(opinionState.rafId);
        }
        if (typeof requestAnimationFrame === 'function') {
            opinionState.rafId = requestAnimationFrame(runOpinionFrameLoop);
        }
    }

    function syncOpinionPlaybackUI() {
        const audio = document.getElementById('od-audio-el');
        const syncTimeSec = (audio && audio.getAttribute('src') && !audio.paused && Number.isFinite(audio.currentTime))
            ? audio.currentTime
            : opinionState.currentTime;
        const effectiveDuration = (audio && Number.isFinite(audio.duration) && audio.duration > 0)
            ? audio.duration
            : opinionState.duration;

        const curStr = formatOpinionTime(syncTimeSec);
        const durStr = formatOpinionTime(effectiveDuration);

        const timeEl = document.getElementById('od-time-display');
        const scrub = document.getElementById('od-scrub-bar');
        const playBtn = document.getElementById('od-play-btn');
        const monIcon = document.getElementById('od-monitor-play-icon');
        const monLabel = document.getElementById('od-monitor-play-label');

        if (timeEl) timeEl.textContent = `${curStr} / ${durStr}`;
        if (scrub) scrub.value = String(syncTimeSec);
        if (playBtn) playBtn.textContent = opinionState.isPlaying ? '❚❚' : '▶';
        if (monIcon) monIcon.textContent = opinionState.isPlaying ? '❚❚' : '▶';
        if (monLabel) {
            monLabel.innerHTML = opinionState.isPlaying
                ? `<span class="sm:hidden">${escapeOpinionHtml(curStr)}</span><span class="hidden sm:inline">ON AIR (${escapeOpinionHtml(curStr)})</span>`
                : `<span class="sm:hidden">${escapeOpinionHtml(durStr)}</span><span class="hidden sm:inline">PLAY (${escapeOpinionHtml(durStr)})</span>`;
        }

        const spkState = opinionState.isPlaying && opinionState.episode
            ? getOpinionSpeakerAtTime(syncTimeSec, effectiveDuration, opinionState.episode.dialogue)
            : null;
        const activeSpk = spkState ? spkState.activeSpeaker : null;

        const marcusPill = document.getElementById('od-pill-marcus');
        const tonyPill = document.getElementById('od-pill-tony');
        const marcusDot = document.getElementById('od-marcus-dot');
        const tonyDot = document.getElementById('od-tony-dot');
        const marcusLabel = document.getElementById('od-marcus-label');
        const tonyLabel = document.getElementById('od-tony-label');

        if (marcusPill && tonyPill) {
            marcusPill.classList.toggle('od-pill-active-marcus', activeSpk === 'MARCUS');
            marcusPill.classList.toggle('od-pill-idle', activeSpk !== 'MARCUS');
            tonyPill.classList.toggle('od-pill-active-tony', activeSpk === 'TONY');
            tonyPill.classList.toggle('od-pill-idle', activeSpk !== 'TONY');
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

        const spotlightEl = document.getElementById('od-studio-spotlight');
        if (spotlightEl) {
            if (!opinionState.isPlaying) {
                spotlightEl.style.background = 'radial-gradient(circle at 50% 45%, transparent 45%, rgba(2,6,23,0.45) 100%)';
            } else if (activeSpk === 'MARCUS') {
                spotlightEl.style.background = 'radial-gradient(circle at 32% 45%, rgba(6,182,212,0.12) 0%, transparent 48%, rgba(2,6,23,0.68) 100%)';
            } else {
                spotlightEl.style.background = 'radial-gradient(circle at 68% 45%, rgba(57,255,20,0.10) 0%, transparent 48%, rgba(2,6,23,0.68) 100%)';
            }
        }

        document.querySelectorAll('#od-transcript-body [data-od-turn]').forEach((el) => {
            const idx = Number(el.getAttribute('data-od-turn'));
            const active = spkState ? idx === spkState.turnIndex : false;
            if (active) {
                el.classList.add('bg-white/10', 'border-cyanAccent/35');
                el.classList.remove('border-transparent');
            } else {
                el.classList.remove('bg-white/10', 'border-cyanAccent/35');
                el.classList.add('border-transparent');
            }
        });
    }

    function drawOpinionWaveform() {
        const canvas = document.getElementById('od-waveform-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        const audio = document.getElementById('od-audio-el');
        const isActivelyPlaying = opinionState.isPlaying || Boolean(audio && !audio.paused);
        const syncTimeSec = (audio && audio.getAttribute('src') && !audio.paused && Number.isFinite(audio.currentTime))
            ? audio.currentTime
            : opinionState.currentTime;
        const effectiveDuration = (audio && Number.isFinite(audio.duration) && audio.duration > 0)
            ? audio.duration
            : opinionState.duration;
        const activeSpk = isActivelyPlaying && opinionState.episode
            ? getOpinionSpeakerAtTime(syncTimeSec, effectiveDuration, opinionState.episode.dialogue).activeSpeaker
            : 'TONY';

        const barCount = 56;
        const gap = 3;
        const barW = Math.max(2, (w - gap * (barCount - 1)) / barCount);
        const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
        const progressRatio = effectiveDuration > 0 ? (syncTimeSec / effectiveDuration) : 0;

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

    function runOpinionFrameLoop(ts) {
        if (!document.getElementById('daily-opinion-desk')) {
            opinionState.rafId = null;
            return;
        }
        if (opinionState.isPlaying) {
            const audio = document.getElementById('od-audio-el');
            if (audio && !audio.paused && Number.isFinite(audio.currentTime)) {
                opinionState.currentTime = audio.currentTime;
            } else {
                const dt = opinionState.lastTickMs ? Math.min(0.25, (ts - opinionState.lastTickMs) / 1000) : 0.016;
                opinionState.currentTime += dt;
            }
            opinionState.lastTickMs = ts;

            if (opinionState.currentTime >= opinionState.duration) {
                opinionState.currentTime = 0;
                opinionState.isPlaying = false;
                clearOpinionLivePhotoSettle();
                if (audio && !audio.paused) {
                    try { audio.pause(); } catch (_e) {}
                }
            }
            syncOpinionPlaybackUI();
        } else {
            opinionState.lastTickMs = ts;
        }

        drawOpinionWaveform();
        if (typeof requestAnimationFrame === 'function') {
            opinionState.rafId = requestAnimationFrame(runOpinionFrameLoop);
        }
    }

    function triggerOpinionLivePhotoSettle() {
        const cam = document.getElementById('od-studio-camera-layer');
        const vig = document.getElementById('od-studio-spotlight');
        if (cam) {
            cam.classList.remove('od-live-photo-settle');
            void cam.offsetWidth;
            cam.classList.add('od-live-photo-settle');
        }
        if (vig) {
            vig.classList.remove('od-vignette-live-pulse');
            void vig.offsetWidth;
            vig.classList.add('od-vignette-live-pulse');
        }
    }

    function clearOpinionLivePhotoSettle() {
        const cam = document.getElementById('od-studio-camera-layer');
        const vig = document.getElementById('od-studio-spotlight');
        if (cam) cam.classList.remove('od-live-photo-settle');
        if (vig) vig.classList.remove('od-vignette-live-pulse');
    }

    if (typeof window !== 'undefined') {
        window.toggleOpinionDeskPlayback = function () {
            const audio = document.getElementById('od-audio-el');
            if (opinionState.isPlaying) {
                opinionState.isPlaying = false;
                clearOpinionLivePhotoSettle();
                if (audio && !audio.paused) {
                    try { audio.pause(); } catch (_e) {}
                }
                syncOpinionPlaybackUI();
                return;
            }

            opinionState.isPlaying = true;
            opinionState.lastTickMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
            triggerOpinionLivePhotoSettle();
            if (audio && audio.getAttribute('src')) {
                try {
                    audio.muted = Boolean(opinionState.isMuted);
                    audio.volume = 1.0;
                    audio.currentTime = opinionState.currentTime;
                    const p = audio.play();
                    if (p && typeof p.catch === 'function') {
                        p.catch((err) => {
                            console.error('[OpinionDesk] audio.play() error:', audio.src, err);
                        });
                    }
                } catch (e) {
                    console.error('[OpinionDesk] audio play exception:', e);
                }
            }
            syncOpinionPlaybackUI();
        };

        window.toggleOpinionDeskMute = function () {
            opinionState.isMuted = !opinionState.isMuted;
            const audio = document.getElementById('od-audio-el');
            if (audio) {
                audio.muted = opinionState.isMuted;
                if (!opinionState.isMuted) audio.volume = 1.0;
            }
            const btn = document.getElementById('od-mute-btn');
            if (btn) btn.textContent = opinionState.isMuted ? '🔇' : '🔊';
        };

        window.toggleOpinionDeskTranscript = function () {
            opinionState.transcriptExpanded = !opinionState.transcriptExpanded;
            const body = document.getElementById('od-transcript-body');
            const chev = document.getElementById('od-transcript-chevron');
            if (body) body.classList.toggle('hidden', !opinionState.transcriptExpanded);
            if (chev) chev.textContent = opinionState.transcriptExpanded ? '▲ HIDE' : '▼ READ';
        };

        function syncOpinionDeskUrl(episodeIdentifier) {
            try {
                if (typeof window === 'undefined' || !window.history || typeof window.history.replaceState !== 'function') return;
                const url = new URL(window.location.href);
                if (episodeIdentifier) {
                    url.searchParams.set('opinion', String(episodeIdentifier));
                } else {
                    url.searchParams.delete('opinion');
                }
                const nextUrl = url.pathname + (url.search || '') + (url.hash || '');
                window.history.replaceState(null, '', nextUrl);
            } catch (_e) {}
        }

        window.copyOpinionDeskLink = function () {
            const ep = opinionState.episode;
            const episodeId = (ep && ep.event_id) ? ep.event_id : 'latest';
            const url = buildOpinionDeskShareUrl(episodeId);
            const btn = document.getElementById('od-copy-link-btn');
            const showCopied = () => {
                if (!btn) return;
                if (opinionState.copyFeedbackTimer) {
                    clearTimeout(opinionState.copyFeedbackTimer);
                    opinionState.copyFeedbackTimer = null;
                }
                btn.textContent = '✓ EPISODE LINK COPIED';
                btn.classList.add('border-neon/60', 'text-neon', 'bg-neon/15');
                btn.classList.remove('border-white/15', 'text-slate-200', 'bg-white/5');
                opinionState.copyFeedbackTimer = setTimeout(() => {
                    const currentBtn = document.getElementById('od-copy-link-btn');
                    if (currentBtn) {
                        currentBtn.textContent = '[ 🔗 COPY LINK ]';
                        currentBtn.classList.remove('border-neon/60', 'text-neon', 'bg-neon/15');
                        currentBtn.classList.add('border-white/15', 'text-slate-200', 'bg-white/5');
                    }
                    opinionState.copyFeedbackTimer = null;
                }, 2000);
            };
            const fallbackCopy = () => {
                try {
                    const ta = document.createElement('textarea');
                    ta.value = url;
                    ta.setAttribute('readonly', '');
                    ta.style.position = 'fixed';
                    ta.style.opacity = '0';
                    document.body.appendChild(ta);
                    ta.select();
                    document.execCommand('copy');
                    document.body.removeChild(ta);
                } catch (_e) {}
                showCopied();
            };
            if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                navigator.clipboard.writeText(url).then(showCopied).catch(fallbackCopy);
            } else {
                fallbackCopy();
            }
        };

        window.openOpinionDeskModal = async function (requestedOpinionParam) {
            if (typeof document === 'undefined') return;
            ensureOpinionDeskStyles();
            const modal = ensureOpinionDeskModalContainer();

            const targetParam = requestedOpinionParam ? String(requestedOpinionParam).trim() : null;
            const needsFetch = !opinionState.episode || (
                targetParam &&
                targetParam.toLowerCase() !== 'latest' &&
                opinionState.episode.event_id !== targetParam
            );
            if (needsFetch) {
                await fetchOpinionEpisode(targetParam);
            }
            const ep = opinionState.episode;
            if (!ep) return;

            // Pause & clear any inline card on the same page so DOM player IDs stay unique
            const inlineContainer = document.getElementById('daily-opinion-desk-container');
            if (inlineContainer && inlineContainer.querySelector('#daily-opinion-desk')) {
                const inlineAudio = document.getElementById('od-audio-el');
                if (inlineAudio && !inlineAudio.paused) {
                    try { inlineAudio.pause(); } catch (_e) {}
                }
                opinionState.isPlaying = false;
                inlineContainer.innerHTML = '';
            }

            const content = document.getElementById('opinion-desk-modal-content');
            if (!content) return;

            const needsRender = content.getAttribute('data-opinion-event-id') !== ep.event_id || !content.querySelector('#daily-opinion-desk');
            if (needsRender) {
                opinionState.isPlaying = false;
                opinionState.currentTime = 0;
                content.setAttribute('data-opinion-event-id', ep.event_id);
                content.innerHTML = buildOpinionDeskCardInnerHtml(ep, { compact: false, isModal: true });
                wireOpinionDeskAudio(ep);
            } else {
                syncOpinionPlaybackUI();
                drawOpinionWaveform();
                if (!opinionState.rafId && typeof requestAnimationFrame === 'function') {
                    opinionState.rafId = requestAnimationFrame(runOpinionFrameLoop);
                }
            }

            modal.classList.remove('hidden', 'pointer-events-none');
            modal.classList.add('flex');
            if (typeof requestAnimationFrame === 'function') {
                requestAnimationFrame(() => modal.classList.remove('opacity-0'));
            } else {
                modal.classList.remove('opacity-0');
            }
            opinionState.isModalOpen = true;
            document.body.style.overflow = 'hidden';
            syncOpinionDeskUrl(ep.event_id);
        };

        window.closeOpinionDeskModal = function () {
            if (typeof document === 'undefined') return;
            const audio = document.getElementById('od-audio-el');
            if (audio && !audio.paused) {
                try { audio.pause(); } catch (_e) {}
            }
            opinionState.isPlaying = false;
            if (opinionState.rafId && typeof cancelAnimationFrame === 'function') {
                cancelAnimationFrame(opinionState.rafId);
                opinionState.rafId = null;
            }
            syncOpinionPlaybackUI();
            opinionState.isModalOpen = false;
            document.body.style.overflow = '';
            syncOpinionDeskUrl(null);

            const modal = document.getElementById('opinion-desk-modal');
            if (modal) {
                modal.classList.add('opacity-0', 'pointer-events-none');
                setTimeout(() => {
                    if (!opinionState.isModalOpen) {
                        modal.classList.add('hidden');
                        modal.classList.remove('flex');
                    }
                }, 200);
            }

            const inlineContainer = document.getElementById('daily-opinion-desk-container');
            if (inlineContainer && opinionState.episode && !inlineContainer.querySelector('#daily-opinion-desk')) {
                const content = document.getElementById('opinion-desk-modal-content');
                if (content) {
                    content.innerHTML = '';
                    content.removeAttribute('data-opinion-event-id');
                }
                renderOpinionDeskWidget(inlineContainer, opinionState.episode);
            }
        };

        window.askOpinionDeskInTerminalAI = function () {
            const ep = opinionState.episode;
            if (!ep) return;
            const prompt = ep.askPrompt;
            if (opinionState.isModalOpen && typeof window.closeOpinionDeskModal === 'function') {
                window.closeOpinionDeskModal();
            }
            const queryInput = document.getElementById('query-input');
            if (queryInput) {
                queryInput.value = prompt;
                queryInput.focus();
                queryInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
                const shell = document.querySelector('.prompt-glow-shell');
                if (shell) {
                    shell.classList.add('ring-2', 'ring-cyanAccent/60');
                    setTimeout(() => shell.classList.remove('ring-2', 'ring-cyanAccent/60'), 1400);
                }
                return;
            }
            window.location.href = `terminal-ai.html?q=${encodeURIComponent(prompt)}`;
        };
    }

    async function resolveSessionEmail() {
        try {
            if (typeof window !== 'undefined' && window.db && window.db.auth && typeof window.db.auth.getSession === 'function') {
                const { data } = await window.db.auth.getSession();
                const email = data?.session?.user?.email || '';
                if (email) {
                    opinionState.userEmail = String(email).trim();
                    const cta = document.getElementById('od-operator-cta-link');
                    if (cta) cta.setAttribute('href', getOperatorCheckoutUrl(opinionState.userEmail));
                }
            }
        } catch (_e) {}
    }

    async function fetchOpinionEpisode(requestedOpinionId) {
        await resolveSessionEmail();
        try {
            if (!window.db || typeof window.db.from !== 'function') {
                return null;
            }

            const cleanTarget = String(requestedOpinionId || '').trim();
            let row = null;

            if (cleanTarget && cleanTarget.toLowerCase() !== 'latest') {
                const specificRes = await window.db
                    .from('studio_briefings')
                    .select('*')
                    .eq('vertical', 'opinion_desk')
                    .eq('event_id', cleanTarget)
                    .maybeSingle();
                if (!specificRes.error && specificRes.data) {
                    row = specificRes.data;
                }
            }

            if (!row) {
                const latestRes = await window.db
                    .from('studio_briefings')
                    .select('*')
                    .eq('vertical', 'opinion_desk')
                    .order('created_at', { ascending: false })
                    .limit(1)
                    .maybeSingle();
                if (!latestRes.error && latestRes.data) {
                    row = latestRes.data;
                }
            }

            if (!row) {
                return null;
            }

            const episode = normalizeOpinionDeskRow(row);
            if (!episode) {
                return null;
            }

            opinionState.episode = episode;
            opinionState.duration = episode.durationSec;
            opinionState.currentTime = 0;
            opinionState.isPlaying = false;
            return episode;
        } catch (err) {
            console.warn('[OpinionDesk] Load failed gracefully:', err);
            return null;
        }
    }

    async function fetchLatestOpinionEpisode() {
        return fetchOpinionEpisode('latest');
    }

    async function fetchAndInitOpinionDesk() {
        if (typeof document === 'undefined') return;

        // Pre-populate #query-input cleanly if arriving with ?q= (e.g. from index.html Opinion Desk CTA)
        let opinionParam = null;
        try {
            const params = new URLSearchParams(window.location.search);
            opinionParam = parseOpinionDeepLinkParam(params);
            const prefillQ = params.get('q');
            const queryInput = document.getElementById('query-input');
            if (prefillQ && queryInput && !queryInput.value) {
                queryInput.value = prefillQ;
            }
        } catch (_e) {}

        const container = document.getElementById('daily-opinion-desk-container');
        const triggerBtn = document.getElementById('open-opinion-desk-btn');
        if (!container && !triggerBtn && !opinionParam) return;

        const episode = await fetchOpinionEpisode(opinionParam);
        if (!episode) {
            if (container) container.classList.add('hidden');
            if (triggerBtn) {
                triggerBtn.classList.add('hidden');
                triggerBtn.classList.remove('inline-flex');
            }
            return;
        }

        if (triggerBtn) {
            triggerBtn.classList.remove('hidden');
            triggerBtn.classList.add('inline-flex');
        }

        if (container && !opinionParam) {
            renderOpinionDeskWidget(container, episode);
        }

        if (opinionParam && typeof window !== 'undefined' && typeof window.openOpinionDeskModal === 'function') {
            await window.openOpinionDeskModal(opinionParam);
        }
    }

    async function fetchAndInitGameOfTheDay() {
        if (typeof document === 'undefined') return null;
        const gotdBtn = document.getElementById('open-gotd-recap-btn');
        if (!gotdBtn) return null;

        try {
            if (!window.db || typeof window.db.from !== 'function') {
                gotdBtn.classList.add('hidden');
                gotdBtn.classList.remove('inline-flex');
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
                gotdBtn.classList.add('hidden');
                gotdBtn.classList.remove('inline-flex');
                return null;
            }

            const gotd = normalizeGameOfTheDayRow(row);
            if (!gotd || !gotd.deepLink) {
                gotdBtn.classList.add('hidden');
                gotdBtn.classList.remove('inline-flex');
                return null;
            }

            gotdBtn.setAttribute('href', gotd.deepLink);
            gotdBtn.setAttribute('title', gotd.title || 'Launch Game of the Day 3D Recap');
            const labelEl = document.getElementById('terminal-ai-gotd-label');
            if (labelEl) {
                labelEl.textContent = gotd.compactLabel
                    ? `GAME OF THE DAY • ${gotd.compactLabel}`
                    : 'GAME OF THE DAY';
            }
            gotdBtn.classList.remove('hidden');
            gotdBtn.classList.add('inline-flex');
            return gotd;
        } catch (_err) {
            gotdBtn.classList.add('hidden');
            gotdBtn.classList.remove('inline-flex');
            return null;
        }
    }

    function initOpinionDeskAndGotd() {
        fetchAndInitOpinionDesk();
        fetchAndInitGameOfTheDay();
    }

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', initOpinionDeskAndGotd);
        } else {
            initOpinionDeskAndGotd();
        }
    }

    const helpers = {
        DEFAULT_DURATION_SECONDS,
        escapeOpinionHtml,
        formatOpinionTime,
        formatOpinionDateLabel,
        normalizeBulletItem,
        getOpinionCategoryBadgeStyle,
        normalizeOpinionDeskRow,
        normalizeGameOfTheDayRow,
        getOpinionSpeakerAtTime,
        parseOpinionDeepLinkParam,
        buildOpinionDeskShareUrl
    };

    if (typeof window !== 'undefined') {
        window.OpinionDeskHelpers = helpers;
    }

    if (typeof module === 'object' && module.exports) {
        module.exports = helpers;
    }
})(typeof window !== 'undefined' ? window : globalThis);
