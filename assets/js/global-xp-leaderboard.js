// /assets/js/global-xp-leaderboard.js
// Cross-Sport "TOP OPERATORS // GLOBAL XP RANKINGS" section powered by Supabase view `operator_xp_leaderboard`

(function (global) {
    'use strict';

    const SPORT_TAG_MAP = {
        gridiron: { code: 'NFL', color: '#39FF14', bg: 'rgba(57, 255, 20, 0.12)', border: 'rgba(57, 255, 20, 0.42)' },
        nfl:      { code: 'NFL', color: '#39FF14', bg: 'rgba(57, 255, 20, 0.12)', border: 'rgba(57, 255, 20, 0.42)' },
        football: { code: 'NFL', color: '#39FF14', bg: 'rgba(57, 255, 20, 0.12)', border: 'rgba(57, 255, 20, 0.42)' },

        hardwood:   { code: 'NBA', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.14)', border: 'rgba(245, 158, 11, 0.45)' },
        nba:        { code: 'NBA', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.14)', border: 'rgba(245, 158, 11, 0.45)' },
        basketball: { code: 'NBA', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.14)', border: 'rgba(245, 158, 11, 0.45)' },

        baseball: { code: 'MLB', color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.14)', border: 'rgba(6, 182, 212, 0.45)' },
        diamond:  { code: 'MLB', color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.14)', border: 'rgba(6, 182, 212, 0.45)' },
        mlb:      { code: 'MLB', color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.14)', border: 'rgba(6, 182, 212, 0.45)' },

        hockey: { code: 'NHL', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.14)', border: 'rgba(56, 189, 248, 0.45)' },
        rink:   { code: 'NHL', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.14)', border: 'rgba(56, 189, 248, 0.45)' },
        nhl:    { code: 'NHL', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.14)', border: 'rgba(56, 189, 248, 0.45)' },

        nascar: { code: 'NAS', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.14)', border: 'rgba(239, 68, 68, 0.45)' },
        apex:   { code: 'NAS', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.14)', border: 'rgba(239, 68, 68, 0.45)' },
        nas:    { code: 'NAS', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.14)', border: 'rgba(239, 68, 68, 0.45)' },
        racing: { code: 'NAS', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.14)', border: 'rgba(239, 68, 68, 0.45)' }
    };

    const SPORT_TAG_ORDER = ['NFL', 'NBA', 'MLB', 'NHL', 'NAS'];

    function escapeHtml(str) {
        if (global.OperatorLegacy && typeof global.OperatorLegacy.escapeHtml === 'function') {
            return global.OperatorLegacy.escapeHtml(str);
        }
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function getInitials(handle) {
        if (global.OperatorLegacy && typeof global.OperatorLegacy.getInitials === 'function') {
            return global.OperatorLegacy.getInitials(handle);
        }
        const cleaned = String(handle || '').replace(/[^a-zA-Z0-9 _-]/g, '').trim();
        if (!cleaned) return 'OP';
        const parts = cleaned.split(/[\s_-]+/).filter(Boolean);
        if (parts.length >= 2) {
            return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
        }
        return cleaned.substring(0, 2).toUpperCase();
    }

    function computeFallbackLevel(totalXp) {
        if (global.OperatorLegacy && typeof global.OperatorLegacy.computeLevelProgress === 'function') {
            return global.OperatorLegacy.computeLevelProgress(totalXp).level;
        }
        let level = 1;
        let remaining = Math.max(0, Math.floor(Number(totalXp) || 0));
        while (remaining >= 500 + (level - 1) * 250) {
            remaining -= 500 + (level - 1) * 250;
            level += 1;
        }
        return level;
    }

    function normalizeActiveSports(rawSports) {
        let items = [];
        if (Array.isArray(rawSports)) {
            items = rawSports;
        } else if (typeof rawSports === 'string' && rawSports.trim()) {
            const trimmed = rawSports.trim();
            if (trimmed.startsWith('[')) {
                try {
                    const parsed = JSON.parse(trimmed);
                    if (Array.isArray(parsed)) items = parsed;
                } catch (e) {
                    items = trimmed.split(',');
                }
            } else if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
                items = trimmed.slice(1, -1).split(',');
            } else {
                items = trimmed.split(',');
            }
        }

        const seen = {};
        const tags = [];
        for (let i = 0; i < items.length; i++) {
            const key = String(items[i] || '').replace(/^"+|"+$/g, '').trim().toLowerCase();
            const meta = SPORT_TAG_MAP[key];
            if (meta && !seen[meta.code]) {
                seen[meta.code] = true;
                tags.push(meta);
            }
        }

        tags.sort(function (a, b) {
            return SPORT_TAG_ORDER.indexOf(a.code) - SPORT_TAG_ORDER.indexOf(b.code);
        });

        return tags;
    }

    function normalizeOperatorRow(row, index) {
        const safe = row && typeof row === 'object' ? row : {};
        const rankNum = Number(safe.rank);
        const rank = Number.isFinite(rankNum) && rankNum > 0 ? Math.floor(rankNum) : (index + 1);
        const totalXp = Math.max(0, Math.round(Number(safe.total_xp) || 0));
        const lvlNum = Number(safe.operator_level);
        const operatorLevel = Number.isFinite(lvlNum) && lvlNum > 0 ? Math.floor(lvlNum) : computeFallbackLevel(totalXp);
        const totalGames = Math.max(0, Math.floor(Number(safe.total_games) || 0));
        const perfectSeasons = Math.max(0, Math.floor(Number(safe.perfect_seasons) || 0));
        const sportTags = normalizeActiveSports(safe.active_sports);
        const spNum = Number(safe.sports_played);
        const sportsPlayed = Number.isFinite(spNum) && spNum >= 0
            ? Math.min(5, Math.floor(spNum))
            : Math.min(5, sportTags.length);

        const rawHandle = String(safe.operator_handle || '').trim();
        const fallbackFromEmail = safe.user_email ? String(safe.user_email).split('@')[0] : '';
        const handle = rawHandle || fallbackFromEmail || 'OPERATOR';

        return {
            rank: rank,
            operator_handle: handle,
            user_email: safe.user_email ? String(safe.user_email).trim().toLowerCase() : '',
            operator_level: operatorLevel,
            total_xp: totalXp,
            total_games: totalGames,
            perfect_seasons: perfectSeasons,
            sports_played: sportsPlayed,
            sport_tags: sportTags
        };
    }

    function isCurrentOperatorMatch(row, currentIdentity) {
        if (!row || !currentIdentity) return false;
        const rowHandle = String(row.operator_handle || '').trim().toLowerCase();
        const rowEmail = String(row.user_email || '').trim().toLowerCase();

        const targetHandle = String(currentIdentity.handle || '').trim().toLowerCase();
        const targetEmail = String(currentIdentity.email || '').trim().toLowerCase();
        const emailPrefix = targetEmail ? targetEmail.split('@')[0] : '';

        if (targetEmail && rowEmail && rowEmail === targetEmail) return true;
        if (targetHandle && rowHandle && rowHandle === targetHandle) return true;
        if (emailPrefix && rowHandle && rowHandle === emailPrefix) return true;
        return false;
    }

    function renderSportTagsHtml(sportTags) {
        if (!Array.isArray(sportTags) || sportTags.length === 0) {
            return '<span class="font-mono text-[10px] text-slate-600">--</span>';
        }
        return '<div class="inline-flex items-center gap-1 whitespace-nowrap">' +
            sportTags.map(function (t) {
                return (
                    '<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono text-[9px] font-bold tracking-wider whitespace-nowrap" ' +
                    'style="color:' + t.color + ';background:' + t.bg + ';border:1px solid ' + t.border + ';">' +
                        '<span class="w-1.5 h-1.5 rounded-full shrink-0" style="background:' + t.color + ';"></span>' +
                        escapeHtml(t.code) +
                    '</span>'
                );
            }).join('') +
        '</div>';
    }

    function renderPodiumCardHtml(entry, isYou) {
        const themes = {
            1: {
                border: 'border-amberAccent/60 hover:border-amberAccent',
                bg: 'bg-gradient-to-br from-amberAccent/15 via-studio/95 to-background/95',
                shadow: 'shadow-[0_0_32px_rgba(245,158,11,0.2)]',
                rankBadge: 'bg-amberAccent text-background shadow-[0_0_16px_rgba(245,158,11,0.55)]',
                ringBg: 'conic-gradient(from 130deg, #f59e0b, #fef08a, #f59e0b)',
                xpColor: 'text-amberAccent',
                lvlBadge: 'bg-amberAccent/15 border-amberAccent/50 text-amberAccent',
                orbBg: 'bg-amberAccent/20'
            },
            2: {
                border: 'border-cyanAccent/55 hover:border-cyanAccent',
                bg: 'bg-gradient-to-br from-cyanAccent/15 via-studio/95 to-background/95',
                shadow: 'shadow-[0_0_28px_rgba(6,182,212,0.18)]',
                rankBadge: 'bg-cyanAccent text-background shadow-[0_0_14px_rgba(6,182,212,0.5)]',
                ringBg: 'conic-gradient(from 130deg, #e2e8f0, #06b6d4, #e2e8f0)',
                xpColor: 'text-cyanAccent',
                lvlBadge: 'bg-cyanAccent/15 border-cyanAccent/50 text-cyanAccent',
                orbBg: 'bg-cyanAccent/20'
            },
            3: {
                border: 'border-purpleAccent/55 hover:border-purpleAccent',
                bg: 'bg-gradient-to-br from-purpleAccent/15 via-studio/95 to-background/95',
                shadow: 'shadow-[0_0_28px_rgba(168,85,247,0.18)]',
                rankBadge: 'bg-purpleAccent text-white shadow-[0_0_14px_rgba(168,85,247,0.5)]',
                ringBg: 'conic-gradient(from 130deg, #c084fc, #d97706, #a855f7)',
                xpColor: 'text-purple-300',
                lvlBadge: 'bg-purpleAccent/15 border-purpleAccent/50 text-purple-300',
                orbBg: 'bg-purpleAccent/20'
            }
        };

        const theme = themes[entry.rank] || themes[3];
        const initials = getInitials(entry.operator_handle);
        const youBadge = isYou
            ? '<span class="px-1.5 py-0.5 rounded bg-neon/20 border border-neon/60 text-neon font-mono text-[9px] font-black uppercase tracking-widest whitespace-nowrap shadow-[0_0_10px_rgba(57,255,20,0.3)]">YOU</span>'
            : '';
        const youOutline = isYou ? ' ring-1 ring-neon/50' : '';

        return (
            '<div class="relative rounded-2xl p-5 border ' + theme.border + ' ' + theme.bg + ' ' + theme.shadow + youOutline + ' transition-all duration-300 overflow-hidden flex flex-col justify-between" data-xp-rank="' + entry.rank + '">' +
                '<div class="absolute -top-16 -right-16 w-40 h-40 ' + theme.orbBg + ' blur-3xl rounded-full pointer-events-none"></div>' +
                '<div class="relative z-10">' +
                    '<div class="flex items-center justify-between gap-3 mb-4">' +
                        '<div class="flex items-center gap-3 min-w-0">' +
                            '<div class="relative shrink-0">' +
                                '<div class="w-12 h-12 rounded-full p-[2.5px]" style="background:' + theme.ringBg + ';">' +
                                    '<div class="w-full h-full rounded-full bg-background flex items-center justify-center font-heading font-black text-sm text-white tracking-wider">' +
                                        escapeHtml(initials) +
                                    '</div>' +
                                '</div>' +
                                '<span class="absolute -top-1.5 -left-1.5 px-1.5 py-0.5 rounded-md font-mono text-[10px] font-black leading-none ' + theme.rankBadge + '">#' + entry.rank + '</span>' +
                            '</div>' +
                            '<div class="min-w-0">' +
                                '<div class="flex items-center gap-1.5 min-w-0">' +
                                    '<h3 class="font-heading font-black text-sm sm:text-base text-white uppercase tracking-wide truncate">' + escapeHtml(entry.operator_handle) + '</h3>' +
                                    youBadge +
                                '</div>' +
                                '<div class="mt-1 inline-flex items-center gap-1.5">' +
                                    '<span class="px-2 py-0.5 rounded-full border font-mono text-[10px] font-black uppercase tracking-widest whitespace-nowrap ' + theme.lvlBadge + '">LVL ' + entry.operator_level + '</span>' +
                                '</div>' +
                            '</div>' +
                        '</div>' +
                    '</div>' +
                    '<div class="mb-4">' +
                        '<div class="font-mono text-[9px] uppercase tracking-widest text-slate-400 mb-0.5">UNIFIED OPERATOR XP</div>' +
                        '<div class="font-mono font-bold text-2xl sm:text-3xl tracking-tight tabular-nums ' + theme.xpColor + '">' +
                            escapeHtml(entry.total_xp.toLocaleString()) + ' <span class="text-xs font-bold opacity-80">XP</span>' +
                        '</div>' +
                    '</div>' +
                '</div>' +
                '<div class="relative z-10 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 font-mono text-[10px] text-slate-300 uppercase tracking-wider">' +
                    '<span class="whitespace-nowrap"><strong class="text-white">' + entry.total_games + '</strong> RUNS</span>' +
                    '<span class="text-slate-600">•</span>' +
                    '<span class="whitespace-nowrap"><strong class="' + (entry.perfect_seasons > 0 ? 'text-amberAccent' : 'text-slate-400') + '">' + entry.perfect_seasons + '</strong> PERFECT</span>' +
                    '<span class="text-slate-600">•</span>' +
                    '<span class="whitespace-nowrap"><strong class="text-cyanAccent">' + entry.sports_played + '/5</strong> SPORTS</span>' +
                '</div>' +
            '</div>'
        );
    }

    function renderTableRowHtml(entry, isYou) {
        const initials = getInitials(entry.operator_handle);
        const rowHighlight = isYou
            ? 'bg-neon/[0.08] hover:bg-neon/[0.12] border-l-2 border-l-neon'
            : 'hover:bg-white/[0.04]';
        const youBadge = isYou
            ? '<span class="px-1.5 py-0.5 rounded bg-neon/20 border border-neon/60 text-neon font-mono text-[9px] font-black uppercase tracking-widest whitespace-nowrap">YOU</span>'
            : '';
        const perfectHtml = entry.perfect_seasons > 0
            ? '<span class="inline-flex items-center px-2 py-0.5 rounded-full bg-amberAccent/15 border border-amberAccent/45 text-amberAccent font-mono text-[10px] font-bold whitespace-nowrap">★ ' + entry.perfect_seasons + '</span>'
            : '<span class="font-mono text-xs text-slate-500 whitespace-nowrap">0</span>';

        return (
            '<tr class="border-b border-white/5 transition-colors ' + rowHighlight + '" data-xp-rank="' + entry.rank + '">' +
                '<td class="py-3 pl-4 pr-3 font-mono text-xs font-black text-slate-400 whitespace-nowrap">#' + entry.rank + '</td>' +
                '<td class="py-3 px-3">' +
                    '<div class="flex items-center gap-2.5 min-w-[140px]">' +
                        '<span class="w-7 h-7 rounded-full bg-background border border-white/15 flex items-center justify-center font-heading font-black text-[10px] text-white shrink-0">' + escapeHtml(initials) + '</span>' +
                        '<span class="font-heading font-bold text-xs sm:text-sm text-white truncate max-w-[180px]">' + escapeHtml(entry.operator_handle) + '</span>' +
                        youBadge +
                    '</div>' +
                '</td>' +
                '<td class="py-3 px-3 whitespace-nowrap">' +
                    '<span class="inline-flex items-center px-2 py-0.5 rounded-full bg-cyanAccent/10 border border-cyanAccent/35 text-cyanAccent font-mono text-[10px] font-bold uppercase tracking-wider whitespace-nowrap">LVL ' + entry.operator_level + '</span>' +
                '</td>' +
                '<td class="py-3 px-3 font-mono text-xs sm:text-sm font-bold text-amberAccent tabular-nums whitespace-nowrap">' +
                    escapeHtml(entry.total_xp.toLocaleString()) + ' XP' +
                '</td>' +
                '<td class="py-3 px-3 whitespace-nowrap">' + perfectHtml + '</td>' +
                '<td class="py-3 px-3 font-mono text-xs font-bold text-slate-200 tabular-nums whitespace-nowrap">' + entry.total_games + '</td>' +
                '<td class="py-3 pl-3 pr-4 whitespace-nowrap">' + renderSportTagsHtml(entry.sport_tags) + '</td>' +
            '</tr>'
        );
    }

    function renderEmptyStateHtml() {
        return (
            '<div class="bg-background/70 border border-dashed border-white/15 rounded-2xl p-8 sm:p-10 text-center" data-xp-empty="true">' +
                '<div class="w-12 h-12 rounded-2xl bg-brand/10 border border-brand/35 text-brand flex items-center justify-center mx-auto mb-3.5 text-xl shadow-[0_0_20px_rgba(245,158,11,0.18)]">⚡</div>' +
                '<p class="font-mono text-xs sm:text-sm font-bold text-white uppercase tracking-widest mb-4">' +
                    'NO OPERATORS RANKED YET — COMPLETE ANY SIMULATOR RUN TO CLAIM #1' +
                '</p>' +
                '<a href="gridiron/index.html" class="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-neon/15 hover:bg-neon text-neon hover:text-background border border-neon/45 font-mono text-xs font-black uppercase tracking-widest transition-all shadow-[0_0_18px_rgba(57,255,20,0.2)] no-underline">' +
                    '<span>🏈 LAUNCH GRIDIRON 17-0 →</span>' +
                '</a>' +
            '</div>'
        );
    }

    function renderLeaderboardContent(rows, currentIdentity) {
        const normalized = Array.isArray(rows)
            ? rows.map(normalizeOperatorRow).sort(function (a, b) { return a.rank - b.rank; }).slice(0, 25)
            : [];

        if (normalized.length === 0) {
            return renderEmptyStateHtml();
        }

        const podiumEntries = normalized.slice(0, 3);
        const tableEntries = normalized.slice(3, 25);

        const podiumHtml =
            '<div class="grid grid-cols-1 md:grid-cols-3 gap-4">' +
                podiumEntries.map(function (entry) {
                    return renderPodiumCardHtml(entry, isCurrentOperatorMatch(entry, currentIdentity));
                }).join('') +
            '</div>';

        if (tableEntries.length === 0) {
            return podiumHtml;
        }

        const tableHtml =
            '<div class="mt-4 bg-background/75 border border-white/10 rounded-2xl overflow-hidden">' +
                '<div class="overflow-x-auto max-h-[420px] overflow-y-auto custom-scrollbar">' +
                    '<table class="w-full text-left border-collapse">' +
                        '<thead class="sticky top-0 z-10 bg-terminal/95 backdrop-blur-md border-b border-white/10">' +
                            '<tr class="font-mono text-[10px] font-bold uppercase tracking-widest text-slate-400">' +
                                '<th class="py-3 pl-4 pr-3 whitespace-nowrap">RANK</th>' +
                                '<th class="py-3 px-3 whitespace-nowrap">OPERATOR</th>' +
                                '<th class="py-3 px-3 whitespace-nowrap">LEVEL</th>' +
                                '<th class="py-3 px-3 whitespace-nowrap">TOTAL XP</th>' +
                                '<th class="py-3 px-3 whitespace-nowrap">PERFECT</th>' +
                                '<th class="py-3 px-3 whitespace-nowrap">RUNS</th>' +
                                '<th class="py-3 pl-3 pr-4 whitespace-nowrap">SPORTS</th>' +
                            '</tr>' +
                        '</thead>' +
                        '<tbody>' +
                            tableEntries.map(function (entry) {
                                return renderTableRowHtml(entry, isCurrentOperatorMatch(entry, currentIdentity));
                            }).join('') +
                        '</tbody>' +
                    '</table>' +
                '</div>' +
            '</div>';

        return podiumHtml + tableHtml;
    }

    // =========================================================================
    // LIVE SUPABASE FETCH & IDENTITY RESOLUTION
    // =========================================================================
    async function resolveSignedInOperatorIdentity(client) {
        if (!client || !client.auth) return null;

        let user = null;
        try {
            if (typeof client.auth.getUser === 'function') {
                const resp = await client.auth.getUser();
                user = resp && resp.data ? resp.data.user : null;
            }
        } catch (e) {
            user = null;
        }

        if (!user || !user.email) {
            try {
                if (typeof client.auth.getSession === 'function') {
                    const sess = await client.auth.getSession();
                    user = sess && sess.data && sess.data.session ? sess.data.session.user : null;
                }
            } catch (e) {
                user = null;
            }
        }

        if (!user || !user.email) return null;
        const email = String(user.email).trim();
        let handle = '';

        try {
            if (typeof client.from === 'function') {
                const profResp = await client
                    .from('operator_profiles')
                    .select('operator_handle')
                    .eq('user_email', email)
                    .limit(1);
                if (profResp && !profResp.error && Array.isArray(profResp.data) && profResp.data[0] && profResp.data[0].operator_handle) {
                    handle = String(profResp.data[0].operator_handle).trim();
                }
            }
        } catch (e) {
            // fallback to metadata / email prefix
        }

        if (!handle && user.user_metadata && user.user_metadata.operator_handle) {
            handle = String(user.user_metadata.operator_handle).trim();
        }
        if (!handle) {
            handle = email.split('@')[0];
        }

        return { email: email, handle: handle };
    }

    let lastFetchedRows = [];
    let lastResolvedIdentity = null;
    let hasLoadedOnce = false;
    let isXpModalOpen = false;
    let isKeydownBound = false;
    let isBackdropBound = false;

    function renderLoadingSkeletonHtml() {
        return (
            '<div class="grid grid-cols-1 md:grid-cols-3 gap-4 animate-pulse">' +
                '<div class="h-44 rounded-2xl bg-background/70 border border-white/10"></div>' +
                '<div class="h-44 rounded-2xl bg-background/70 border border-white/10"></div>' +
                '<div class="h-44 rounded-2xl bg-background/70 border border-white/10"></div>' +
            '</div>'
        );
    }

    function bindXpModalEvents() {
        if (typeof document === 'undefined') return;
        const modal = document.getElementById('global-xp-leaderboard-modal');
        if (modal && !isBackdropBound) {
            isBackdropBound = true;
            modal.addEventListener('click', function (e) {
                if (e.target === modal) {
                    closeGlobalXpLeaderboard();
                }
            });
        }
        if (!isKeydownBound) {
            isKeydownBound = true;
            document.addEventListener('keydown', function (e) {
                if (e.key === 'Escape' && isXpModalOpen) {
                    closeGlobalXpLeaderboard();
                }
            });
        }
    }

    function openGlobalXpLeaderboard(options) {
        if (typeof document === 'undefined') return;
        const modal = document.getElementById('global-xp-leaderboard-modal');
        const panel = document.getElementById('global-xp-leaderboard-panel');
        const bodyEl = document.getElementById('global-xp-leaderboard-body');
        if (!modal) return;

        bindXpModalEvents();

        isXpModalOpen = true;
        modal.classList.remove('hidden');
        modal.classList.add('flex');
        modal.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';

        if (bodyEl) {
            if (hasLoadedOnce) {
                bodyEl.innerHTML = renderLeaderboardContent(lastFetchedRows, lastResolvedIdentity);
            } else {
                bodyEl.innerHTML = renderLoadingSkeletonHtml();
            }
        }

        // Trigger CSS fade + scale/slide-up entrance transition
        const animateIn = function () {
            modal.classList.remove('opacity-0', 'pointer-events-none');
            modal.classList.add('opacity-100', 'pointer-events-auto');
            if (panel) {
                panel.classList.remove('opacity-0', 'translate-y-4', 'scale-[0.97]');
                panel.classList.add('opacity-100', 'translate-y-0', 'scale-100');
            }
        };

        if (typeof global.requestAnimationFrame === 'function') {
            global.requestAnimationFrame(function () {
                global.requestAnimationFrame(animateIn);
            });
        } else {
            animateIn();
        }

        const shouldFetch = !(options && options.skipFetch === true);
        if (shouldFetch) {
            fetchGlobalXpLeaderboard();
        }
    }

    function closeGlobalXpLeaderboard(options) {
        if (typeof document === 'undefined') return;
        const modal = document.getElementById('global-xp-leaderboard-modal');
        const panel = document.getElementById('global-xp-leaderboard-panel');
        if (!modal) return;

        isXpModalOpen = false;
        modal.setAttribute('aria-hidden', 'true');
        modal.classList.remove('opacity-100', 'pointer-events-auto');
        modal.classList.add('opacity-0', 'pointer-events-none');
        if (panel) {
            panel.classList.remove('opacity-100', 'translate-y-0', 'scale-100');
            panel.classList.add('opacity-0', 'translate-y-4', 'scale-[0.97]');
        }

        const preserveScrollLock = Boolean(options && options.preserveScrollLock);
        if (!preserveScrollLock) {
            document.body.style.overflow = '';
        }

        const immediate = Boolean(options && options.immediate);
        if (immediate) {
            modal.classList.remove('flex');
            modal.classList.add('hidden');
        } else {
            setTimeout(function () {
                if (!isXpModalOpen) {
                    modal.classList.remove('flex');
                    modal.classList.add('hidden');
                }
            }, 220);
        }
    }

    function switchXpModalToLegacy(sportKey) {
        closeGlobalXpLeaderboard({ immediate: true, preserveScrollLock: true });
        if (typeof global.openOperatorLegacy === 'function') {
            global.openOperatorLegacy(sportKey || 'all');
        } else if (typeof document !== 'undefined') {
            document.body.style.overflow = '';
        }
    }

    async function fetchGlobalXpLeaderboard() {
        if (typeof document === 'undefined') return;
        const bodyEl = document.getElementById('global-xp-leaderboard-body');
        if (!bodyEl) return;

        const client = global.db;
        if (!client || typeof client.from !== 'function') {
            hasLoadedOnce = true;
            lastFetchedRows = [];
            bodyEl.innerHTML = renderEmptyStateHtml();
            return;
        }

        try {
            const [lbResult, identityResult] = await Promise.allSettled([
                client
                    .from('operator_xp_leaderboard')
                    .select('*')
                    .order('rank', { ascending: true })
                    .limit(25),
                resolveSignedInOperatorIdentity(client)
            ]);

            const identity = identityResult.status === 'fulfilled' ? identityResult.value : null;
            lastResolvedIdentity = identity;
            hasLoadedOnce = true;

            if (lbResult.status === 'fulfilled' && lbResult.value && !lbResult.value.error && Array.isArray(lbResult.value.data)) {
                lastFetchedRows = lbResult.value.data;
                bodyEl.innerHTML = renderLeaderboardContent(lastFetchedRows, lastResolvedIdentity);
            } else {
                lastFetchedRows = [];
                bodyEl.innerHTML = renderEmptyStateHtml();
            }
        } catch (err) {
            console.warn('Global XP leaderboard fetch warning:', err);
            hasLoadedOnce = true;
            lastFetchedRows = [];
            bodyEl.innerHTML = renderEmptyStateHtml();
        }
    }

    // Re-highlight if user renames their handle inside the Operator Legacy modal
    if (typeof global !== 'undefined' && typeof global.addEventListener === 'function') {
        global.addEventListener('operator-handle-updated', function (e) {
            const nextHandle = e && e.detail && e.detail.handle;
            if (nextHandle && lastResolvedIdentity) {
                lastResolvedIdentity = Object.assign({}, lastResolvedIdentity, { handle: String(nextHandle).trim() });
            }
            fetchGlobalXpLeaderboard();
        });
    }

    const api = {
        SPORT_TAG_MAP: SPORT_TAG_MAP,
        normalizeActiveSports: normalizeActiveSports,
        normalizeOperatorRow: normalizeOperatorRow,
        isCurrentOperatorMatch: isCurrentOperatorMatch,
        renderSportTagsHtml: renderSportTagsHtml,
        renderPodiumCardHtml: renderPodiumCardHtml,
        renderTableRowHtml: renderTableRowHtml,
        renderEmptyStateHtml: renderEmptyStateHtml,
        renderLeaderboardContent: renderLeaderboardContent,
        fetchGlobalXpLeaderboard: fetchGlobalXpLeaderboard,
        openGlobalXpLeaderboard: openGlobalXpLeaderboard,
        closeGlobalXpLeaderboard: closeGlobalXpLeaderboard,
        switchXpModalToLegacy: switchXpModalToLegacy
    };

    if (typeof global !== 'undefined') {
        global.GlobalXpLeaderboard = api;
        global.fetchGlobalXpLeaderboard = fetchGlobalXpLeaderboard;
        global.openGlobalXpLeaderboard = openGlobalXpLeaderboard;
        global.closeGlobalXpLeaderboard = closeGlobalXpLeaderboard;
        global.switchXpModalToLegacy = switchXpModalToLegacy;
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
