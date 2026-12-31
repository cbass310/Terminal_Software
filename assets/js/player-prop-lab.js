// assets/js/player-prop-lab.js
// NBA Player Prop & Trend Lab + Live NBA Transactions Wire (Front Office Sub-Views)

(function () {
    'use strict';

    const STRIPE_OPERATOR_LINK = "https://buy.stripe.com/eVqbJ21EV5wj29qajg7kc02";
    const QUERY_API_ENDPOINT = "https://api.terminalsoftware.online/query";
    const QUOTA_API_ENDPOINT = "https://api.terminalsoftware.online/quota";
    const ESPN_TRANSACTIONS_ENDPOINTS = {
        nba: "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/transactions?limit=50",
        nfl: "https://site.api.espn.com/apis/site/v2/sports/football/nfl/transactions?limit=50",
        nhl: "https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/transactions?limit=50"
    };
    const TRANSACTIONS_CACHE_TTL_MS = 10 * 60 * 1000;

    const NBA_TEAM_ABBR_ALIASES = {
        GS: 'GSW',
        NO: 'NOP',
        NY: 'NYK',
        SA: 'SAS',
        PHO: 'PHX',
        BRK: 'BKN',
        WSH: 'WAS',
        UTAH: 'UTA'
    };

    const NFL_TEAM_ABBR_ALIASES = {
        WAS: 'WSH',
        LA: 'LAR',
        STL: 'LAR',
        JAC: 'JAX',
        OAK: 'LV',
        SD: 'LAC'
    };

    const NHL_TEAM_ABBR_ALIASES = {
        LA: 'LAK',
        NJ: 'NJD',
        SJ: 'SJS',
        TB: 'TBL',
        MON: 'MTL',
        WAS: 'WSH',
        UTAH: 'UTA'
    };

    const NBA_TEAM_IDS = {
        ATL: 1610612737, BOS: 1610612738, CLE: 1610612739, NOP: 1610612740, CHI: 1610612741,
        DAL: 1610612742, DEN: 1610612743, GSW: 1610612744, HOU: 1610612745, LAC: 1610612746,
        LAL: 1610612747, MIA: 1610612748, MIL: 1610612749, MIN: 1610612750, BKN: 1610612751,
        NYK: 1610612752, ORL: 1610612753, IND: 1610612754, PHI: 1610612755, PHX: 1610612756,
        POR: 1610612757, SAC: 1610612758, SAS: 1610612759, OKC: 1610612760, TOR: 1610612761,
        UTA: 1610612762, MEM: 1610612763, WAS: 1610612764, DET: 1610612765, CHA: 1610612766
    };

    const NFL_TEAM_ABBRS = [
        'ARI', 'ATL', 'BAL', 'BUF', 'CAR', 'CHI', 'CIN', 'CLE',
        'DAL', 'DEN', 'DET', 'GB', 'HOU', 'IND', 'JAX', 'KC',
        'LAC', 'LAR', 'LV', 'MIA', 'MIN', 'NE', 'NO', 'NYG',
        'NYJ', 'PHI', 'PIT', 'SEA', 'SF', 'TB', 'TEN', 'WSH'
    ];

    const NHL_TEAM_ABBRS = [
        'ANA', 'BOS', 'BUF', 'CAR', 'CBJ', 'CGY', 'CHI', 'COL',
        'DAL', 'DET', 'EDM', 'FLA', 'LAK', 'MIN', 'MTL', 'NJD',
        'NSH', 'NYI', 'NYR', 'OTT', 'PHI', 'PIT', 'SEA', 'SJS',
        'STL', 'TBL', 'TOR', 'UTA', 'VAN', 'VGK', 'WPG', 'WSH'
    ];

    let activePropLeague = 'nba';
    const cachedPlayersByLeague = { nba: null, nfl: null, nhl: null };
    const playersLoadPromiseByLeague = { nba: null, nfl: null, nhl: null };
    const playersLoadErrorByLeague = { nba: null, nfl: null, nhl: null };

    const PROP_LEAGUE_CONFIG = {
        nba: {
            table: 'nba_player_props',
            orderCol: 'over_pts_prob',
            unitShort: 'PTS',
            positions: ['ALL', 'G', 'F', 'C'],
            sortOptions: [
                { value: 'edge', label: 'Model Edge (High → Low)' },
                { value: 'form', label: 'Form Score (High → Low)' },
                { value: 'expected_pts', label: 'Expected PTS' },
                { value: 'season_ppg', label: 'Season PPG' },
                { value: 'trend_delta', label: 'L5 Trend Delta' }
            ]
        },
        nfl: {
            table: 'nfl_player_props',
            orderCol: 'over_prob',
            unitShort: 'YDS',
            positions: ['ALL', 'QB', 'RB', 'WR', 'TE'],
            sortOptions: [
                { value: 'edge', label: 'Model Edge (High → Low)' },
                { value: 'form', label: 'Form Score (High → Low)' },
                { value: 'expected_pts', label: 'Expected YDS' },
                { value: 'season_ppg', label: 'Season Avg YDS' },
                { value: 'trend_delta', label: 'L5 Trend Delta' }
            ]
        },
        nhl: {
            table: 'nhl_player_props',
            orderCol: 'over_prob',
            unitShort: 'SOG',
            positions: ['ALL', 'C', 'L', 'R', 'D'],
            sortOptions: [
                { value: 'edge', label: 'Model Edge (High → Low)' },
                { value: 'form', label: 'Form Score (High → Low)' },
                { value: 'expected_pts', label: 'Expected SOG' },
                { value: 'season_ppg', label: 'Season SOG/G' },
                { value: 'trend_delta', label: 'L5 Trend Delta' }
            ]
        }
    };

    let activeTxLeague = 'nba';
    const cachedTransactionsByLeague = { nba: null, nfl: null, nhl: null };
    const transactionsFetchedAtByLeague = { nba: 0, nfl: 0, nhl: 0 };
    const transactionsLoadPromiseByLeague = { nba: null, nfl: null, nhl: null };
    const transactionsLoadErrorByLeague = { nba: null, nfl: null, nhl: null };

    let propFilters = {
        tonightOnly: false,
        hotFormOnly: false,
        highEdgeOnly: false,
        position: 'ALL',
        search: '',
        sortBy: 'edge'
    };

    let txFilters = {
        category: 'ALL',
        team: 'ALL'
    };

    let propsShellRendered = false;
    let txShellRendered = false;
    let modalSelectedPlayer = null;
    let modalOpponentFilter = 'ALL';
    let propAiInFlight = false;
    let propQuotaState = null;

    function injectPlayerPropThemeStyles() {
        if (typeof document === 'undefined') return;
        if (document.getElementById('player-prop-lab-theme-css')) return;
        const styleEl = document.createElement('style');
        styleEl.id = 'player-prop-lab-theme-css';
        styleEl.textContent = `
            /* Front Office Sub-View Bar & Player Prop Lab High-Contrast Light Mode */
            html[data-theme="light"] .fo-subview-btn[aria-selected="false"] {
                background-color: #f8fafc !important;
                border-color: #cbd5e1 !important;
                color: #334155 !important;
            }
            html[data-theme="light"] .fo-subview-btn[aria-selected="false"]:hover {
                background-color: #e2e8f0 !important;
                color: #0f172a !important;
            }
            html[data-theme="light"] .fo-compare-subbar-btn {
                background-color: #f3e8ff !important;
                border-color: #9333ea !important;
                color: #6b21a8 !important;
                box-shadow: 0 2px 8px rgba(147, 51, 234, 0.14) !important;
            }
            html[data-theme="light"] .fo-compare-subbar-btn:hover {
                background-color: #7e22ce !important;
                border-color: #7e22ce !important;
                color: #ffffff !important;
            }
            html[data-theme="light"] .fo-subview-btn[data-fo-subview="teams"][aria-selected="true"],
            html[data-theme="light"] .prop-pos-btn.bg-white,
            html[data-theme="light"] .tx-cat-btn.bg-white,
            html[data-theme="light"] .conf-filter-btn.bg-white,
            html[data-theme="light"] .verdict-filter-btn.bg-white {
                background-color: #0f172a !important;
                border-color: #0f172a !important;
                color: #ffffff !important;
                box-shadow: 0 2px 8px rgba(15, 23, 42, 0.16) !important;
            }
            html[data-theme="light"] .fo-subview-btn[data-fo-subview="props"][aria-selected="true"],
            html[data-theme="light"] #prop-filter-high-edge[aria-pressed="true"],
            html[data-theme="light"] .tx-cat-btn[data-tx-cat="TRADES"].bg-cyanAccent {
                background-color: #0369a1 !important;
                border-color: #0369a1 !important;
                color: #ffffff !important;
                box-shadow: 0 2px 10px rgba(3, 105, 161, 0.25) !important;
            }
            html[data-theme="light"] .fo-subview-btn[data-fo-subview="transactions"][aria-selected="true"],
            html[data-theme="light"] #prop-filter-tonight[aria-pressed="true"],
            html[data-theme="light"] .tx-cat-btn[data-tx-cat="SIGNINGS"].bg-neon {
                background-color: #047857 !important;
                border-color: #047857 !important;
                color: #ffffff !important;
                box-shadow: 0 2px 10px rgba(4, 120, 87, 0.25) !important;
            }
            html[data-theme="light"] #prop-filter-tonight[aria-pressed="true"] #prop-tonight-count {
                background-color: rgba(255, 255, 255, 0.24) !important;
                color: #ffffff !important;
            }
            html[data-theme="light"] #prop-filter-hot[aria-pressed="true"] {
                background-color: #d97706 !important;
                border-color: #b45309 !important;
                color: #ffffff !important;
                box-shadow: 0 2px 10px rgba(180, 83, 9, 0.25) !important;
            }
            html[data-theme="light"] .tx-cat-btn[data-tx-cat="WAIVERS"].bg-rose-400 {
                background-color: #be123c !important;
                border-color: #be123c !important;
                color: #ffffff !important;
            }
            html[data-theme="light"] #prop-filter-tonight[aria-pressed="false"],
            html[data-theme="light"] #prop-filter-hot[aria-pressed="false"],
            html[data-theme="light"] #prop-filter-high-edge[aria-pressed="false"],
            html[data-theme="light"] .prop-pos-btn:not(.bg-white) {
                background-color: #f8fafc !important;
                border-color: #cbd5e1 !important;
                color: #1e293b !important;
            }
            html[data-theme="light"] .prop-player-card,
            html[data-theme="light"] .prop-leader-card,
            html[data-theme="light"] .tx-wire-card {
                background-color: #ffffff !important;
                border-color: #cbd5e1 !important;
                box-shadow: 0 4px 16px rgba(15, 23, 42, 0.06) !important;
            }
            html[data-theme="light"] .prop-player-card .prop-stat-box {
                background-color: #f8fafc !important;
                border-color: #cbd5e1 !important;
            }
            html[data-theme="light"] .prop-player-card .prop-expected-value,
            html[data-theme="light"] .prop-player-card .prop-stat-box .prop-prob-neutral {
                color: #0f172a !important;
            }
            html[data-theme="light"] .prop-player-card .prop-box-over-hot {
                background-color: #ecfdf5 !important;
                border-color: #10b981 !important;
                box-shadow: none !important;
            }
            html[data-theme="light"] .prop-player-card .prop-box-over-hot .prop-prob-val {
                color: #047857 !important;
            }
            html[data-theme="light"] .prop-player-card .prop-box-under-hot {
                background-color: #fff1f2 !important;
                border-color: #f43f5e !important;
                box-shadow: none !important;
            }
            html[data-theme="light"] .prop-player-card .prop-box-under-hot .prop-prob-val {
                color: #be123c !important;
            }
            html[data-theme="light"] .prop-form-hot {
                background-color: #ecfdf5 !important;
                border-color: #10b981 !important;
                color: #047857 !important;
                box-shadow: none !important;
            }
            html[data-theme="light"] .prop-form-steady {
                background-color: #e0f2fe !important;
                border-color: #0284c7 !important;
                color: #0369a1 !important;
            }
            html[data-theme="light"] .prop-form-cold {
                background-color: #ffe4e6 !important;
                border-color: #f43f5e !important;
                color: #be123c !important;
            }
            html[data-theme="light"] .prop-opp-slate-pill {
                background-color: #e0f2fe !important;
                border-color: #7dd3fc !important;
                color: #0369a1 !important;
            }
            html[data-theme="light"] .prop-hitrate-row,
            html[data-theme="light"] #prop-modal-hitrate-bar {
                background-color: #f8fafc !important;
                border-color: #cbd5e1 !important;
            }
            html[data-theme="light"] .prop-hitrate-row .prop-hit-neutral,
            html[data-theme="light"] #prop-modal-hitrate-bar .prop-hit-neutral {
                color: #334155 !important;
            }
            html[data-theme="light"] .prop-hitrate-row .prop-hit-hot,
            html[data-theme="light"] #prop-modal-hitrate-bar .prop-hit-hot {
                color: #047857 !important;
            }
            html[data-theme="light"] .prop-dot-hit {
                background-color: #10b981 !important;
                box-shadow: 0 0 4px rgba(16, 185, 129, 0.45) !important;
            }
            html[data-theme="light"] .prop-dot-miss {
                background-color: #cbd5e1 !important;
            }
            html[data-theme="light"] .fo-watchlist-star-btn[data-watched="false"] {
                background-color: #f1f5f9 !important;
                border-color: #cbd5e1 !important;
                color: #64748b !important;
            }
            html[data-theme="light"] .fo-watchlist-star-btn[data-watched="false"]:hover {
                border-color: #d97706 !important;
                color: #b45309 !important;
            }
            html[data-theme="light"] .fo-watchlist-star-btn[data-watched="true"] {
                background-color: #fef3c7 !important;
                border-color: #f59e0b !important;
                color: #b45309 !important;
            }
            html[data-theme="light"] .prop-range-row {
                background-color: #f8fafc !important;
                border-color: #cbd5e1 !important;
            }
            html[data-theme="light"] .prop-range-track {
                background-color: #cbd5e1 !important;
            }
            html[data-theme="light"] .prop-range-bounds {
                color: #475569 !important;
            }
            html[data-theme="light"] .prop-range-line-tick {
                background-color: #0284c7 !important;
            }
            html[data-theme="light"] .prop-reliability-high {
                background-color: #ecfdf5 !important;
                border-color: #10b981 !important;
                color: #047857 !important;
            }
            html[data-theme="light"] .prop-reliability-med {
                background-color: #fef3c7 !important;
                border-color: #f59e0b !important;
                color: #b45309 !important;
            }
            html[data-theme="light"] .prop-reliability-volatile {
                background-color: #ffe4e6 !important;
                border-color: #f43f5e !important;
                color: #be123c !important;
            }
            html[data-theme="light"] #props-correlation-banner {
                background-color: #fffbeb !important;
                border-color: #f59e0b !important;
                color: #78350f !important;
            }
            html[data-theme="light"] #props-correlation-banner .corr-dismiss-btn {
                color: #92400e !important;
                border-color: rgba(180, 83, 9, 0.3) !important;
            }
            html[data-theme="light"] #props-correlation-banner .corr-more-btn {
                background-color: rgba(245, 158, 11, 0.16) !important;
                border-color: rgba(180, 83, 9, 0.38) !important;
                color: #92400e !important;
            }
            html[data-theme="light"] #props-correlation-banner .corr-more-btn:hover {
                background-color: rgba(245, 158, 11, 0.28) !important;
            }
            html[data-theme="light"] .telemetry-freshness-live {
                background-color: #ecfdf5 !important;
                border-color: #10b981 !important;
                color: #047857 !important;
            }
            html[data-theme="light"] .telemetry-freshness-recent {
                background-color: #e0f2fe !important;
                border-color: #0284c7 !important;
                color: #0369a1 !important;
            }
            html[data-theme="light"] .telemetry-freshness-stale {
                background-color: #fffbeb !important;
                border-color: #f59e0b !important;
                color: #b45309 !important;
            }
            html[data-theme="light"] .telemetry-freshness-text-live {
                color: #047857 !important;
            }
            html[data-theme="light"] .telemetry-freshness-text-recent {
                color: #0369a1 !important;
            }
            html[data-theme="light"] .telemetry-freshness-text-stale {
                color: #b45309 !important;
            }
        `;
        document.head.appendChild(styleEl);
    }

    function escapeHtml(str) {
        return String(str === null || str === undefined ? '' : str).replace(/[&<"'>]/g, function (m) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m];
        });
    }

    function buildStripeCheckoutUrl(email) {
        return email
            ? `${STRIPE_OPERATOR_LINK}?prefilled_email=${encodeURIComponent(email)}&client_reference_id=${encodeURIComponent(email.toLowerCase())}`
            : STRIPE_OPERATOR_LINK;
    }

    function getBillingEngine() {
        if (typeof window !== 'undefined' && window.TerminalAiBilling) return window.TerminalAiBilling;
        return {
            STRIPE_OPERATOR_LINK: STRIPE_OPERATOR_LINK,
            FREE_LIMIT: 3,
            OPERATOR_LIMIT: 100,
            buildStripeCheckoutUrl: buildStripeCheckoutUrl,
            getGuestQueriesUsed: function () {
                try {
                    const raw = localStorage.getItem('terminal_guest_queries');
                    return raw ? Math.max(0, parseInt(raw, 10) || 0) : 0;
                } catch (e) { return 0; }
            },
            incrementGuestQueriesUsed: function () {
                const next = this.getGuestQueriesUsed() + 1;
                try { localStorage.setItem('terminal_guest_queries', String(next)); } catch (e) {}
                return next;
            },
            getGuestQuotaState: function () {
                const used = this.getGuestQueriesUsed();
                return { isOperator: false, isSignedIn: false, tier: 'free', remaining: Math.max(0, 3 - used), limit: 3, used: Math.min(3, used), email: null };
            },
            parseQuotaSnapshot: function (payload, fallback) {
                const q = (payload && payload.quota) ? payload.quota : (payload || {});
                const tierStr = String(q.tier || q.plan || q.plan_tier || '').toLowerCase();
                const limit = Number(q.limit || q.monthly_limit || q.query_limit || (tierStr.includes('operator') || tierStr.includes('pro') ? 100 : 3));
                const isOperator = Boolean(q.is_operator || q.is_pro || tierStr.includes('operator') || tierStr.includes('pro') || limit >= 100);
                const remaining = Number.isFinite(Number(q.remaining)) ? Math.max(0, Math.min(limit, Number(q.remaining))) : (fallback ? fallback.remaining : limit);
                return { isOperator: isOperator, isSignedIn: true, tier: isOperator ? 'operator' : 'free', remaining: remaining, limit: limit, used: Math.max(0, limit - remaining), email: fallback ? fallback.email : null };
            },
            buildPaywallCardData: function (state) {
                const s = state || this.getGuestQuotaState();
                return {
                    headline: s.isOperator ? 'MONTHLY QUOTA REACHED' : 'FREE TEASER QUERIES EXHAUSTED',
                    copy: 'Unlock 100 monthly Ask Terminal Anything queries across Live Sports, Player Props, and Crypto Radar for $9.99/mo.',
                    ctaLabel: '⚡ UPGRADE TO OPERATOR ($9.99/MO)',
                    checkoutUrl: buildStripeCheckoutUrl(s.email),
                    showSignInBtn: !s.isSignedIn,
                    limitLabel: `0 / ${s.limit || 3} QUERIES LEFT`
                };
            }
        };
    }

    function formatTerminalText(text) {
        let safe = escapeHtml(text);
        safe = safe.replace(/\r\n?/g, '\n');
        safe = safe.replace(/\*\*(?=\S)([^\n]*?\S)\*\*/g, '<strong class="text-white font-semibold">$1</strong>');
        safe = safe.replace(/(^|[\s(\[—–:\-])\*([^\s*](?:[^\n*]*?[^\s*])?)\*(?=$|[\s.,;:!?)\]}—–])/g, '$1<em class="text-slate-100 italic">$2</em>');
        const lines = safe.split('\n');
        const blocks = [];
        let listItems = [];
        function flushList() {
            if (!listItems.length) return;
            blocks.push('<ul class="space-y-1.5 my-1.5 list-none pl-0">' + listItems.join('') + '</ul>');
            listItems = [];
        }
        lines.forEach(function (line) {
            const trimmed = line.trim();
            if (!trimmed) {
                flushList();
                return;
            }
            const bulletMatch = trimmed.match(/^(?:[-*]|\d+\.)\s+(.+)$/);
            if (bulletMatch) {
                listItems.push('<li class="flex items-start gap-2"><span class="text-cyanAccent font-bold shrink-0">›</span><span>' + bulletMatch[1] + '</span></li>');
            } else {
                flushList();
                blocks.push('<p class="leading-relaxed">' + trimmed + '</p>');
            }
        });
        flushList();
        return blocks.join('') || '<p class="leading-relaxed">' + safe + '</p>';
    }

    function canonicalizeNbaAbbr(abbr) {
        const clean = String(abbr || '').trim().toUpperCase();
        if (!clean) return '';
        return NBA_TEAM_ABBR_ALIASES[clean] || clean;
    }

    function canonicalizeLeagueAbbr(abbr, league) {
        const clean = String(abbr || '').trim().toUpperCase();
        if (!clean) return '';
        if (league === 'nfl') return NFL_TEAM_ABBR_ALIASES[clean] || clean;
        if (league === 'nhl') return NHL_TEAM_ABBR_ALIASES[clean] || clean;
        return NBA_TEAM_ABBR_ALIASES[clean] || clean;
    }

    function detectPropLeague(raw, explicitLeague) {
        if (explicitLeague === 'nba' || explicitLeague === 'nfl' || explicitLeague === 'nhl') {
            return explicitLeague;
        }
        if (raw && typeof raw === 'object') {
            if (raw.league === 'nfl' || raw.league === 'nhl' || raw.league === 'nba') return raw.league;
            if (raw.season_sog !== undefined || raw.expected_sog !== undefined || raw.season_goals !== undefined) return 'nhl';
            if (raw.season_primary !== undefined || raw.expected_primary !== undefined || raw.season_tds !== undefined) return 'nfl';
        }
        return 'nba';
    }

    function getNbaLogoUrl(abbr) {
        if (typeof window !== 'undefined' && typeof window.getNbaLogoUrl === 'function') {
            return window.getNbaLogoUrl(abbr);
        }
        const canonical = canonicalizeNbaAbbr(abbr);
        const id = NBA_TEAM_IDS[canonical];
        return id ? `https://cdn.nba.com/logos/nba/${id}/primary/L/logo.svg` : '';
    }

    function getInitials(name) {
        const parts = String(name || 'NB').trim().split(/\s+/).filter(Boolean);
        if (parts.length === 0) return 'NB';
        if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }

    function toNum(val, fallback) {
        if (val === null || val === undefined || val === '') return fallback;
        const n = Number(val);
        return Number.isFinite(n) ? n : fallback;
    }

    function normalizePositionBucket(pos, league) {
        const clean = String(pos || '').trim().toUpperCase();
        if (league === 'nfl') {
            if (!clean) return 'WR';
            if (clean === 'HB' || clean === 'FB') return 'RB';
            return clean;
        }
        if (league === 'nhl') {
            if (!clean) return 'C';
            if (clean === 'LW') return 'L';
            if (clean === 'RW') return 'R';
            return clean.charAt(0);
        }
        if (!clean) return 'G';
        if (clean === 'G' || clean === 'PG' || clean === 'SG' || clean.startsWith('G')) return 'G';
        if (clean === 'C' || clean === 'C-F') return 'C';
        if (clean === 'F' || clean === 'SF' || clean === 'PF' || clean.startsWith('F')) return 'F';
        return clean.charAt(0);
    }

    function parseGameLogArray(rawLog, league) {
        let arr = rawLog;
        if (typeof arr === 'string') {
            try { arr = JSON.parse(arr); } catch (e) { arr = []; }
        }
        if (!Array.isArray(arr)) return [];
        const lg = (league === 'nfl' || league === 'nhl') ? league : 'nba';
        return arr.map(function (g) {
            if (!g || typeof g !== 'object') return null;
            const opp = canonicalizeLeagueAbbr(g.opp || g.opponent || '', lg);
            if (lg === 'nfl') {
                return {
                    date: String(g.date || g.game_date || '').trim(),
                    opp: opp,
                    primary: toNum(g.primary, 0),
                    td: toNum(g.td, 0),
                    secondary: g.secondary !== undefined && g.secondary !== null ? String(g.secondary) : '—',
                    extra: g.extra !== undefined && g.extra !== null ? String(g.extra) : '—'
                };
            }
            if (lg === 'nhl') {
                const goals = toNum(g.g, 0);
                const assists = toNum(g.a, 0);
                return {
                    date: String(g.date || g.game_date || '').trim(),
                    opp: opp,
                    sog: toNum(g.sog, 0),
                    g: goals,
                    a: assists,
                    pts: toNum(g.pts, goals + assists),
                    toi: String(g.toi || '—'),
                    plus_minus: toNum(g.plus_minus, 0)
                };
            }
            return {
                date: String(g.date || g.game_date || '').trim(),
                opp: opp,
                pts: toNum(g.pts, 0),
                reb: toNum(g.reb, 0),
                ast: toNum(g.ast, 0),
                stl: toNum(g.stl, 0),
                blk: toNum(g.blk, 0),
                tov: toNum(g.tov, 0),
                fg_pct: toNum(g.fg_pct, 0),
                tp_pct: toNum(g.tp_pct, 0),
                ft_pct: toNum(g.ft_pct, 0),
                min: toNum(g.min, 0)
            };
        }).filter(Boolean).slice(0, 25);
    }

    function normalizePlayerRow(raw, explicitLeague) {
        if (!raw || typeof raw !== 'object') return null;
        const lg = detectPropLeague(raw, explicitLeague);
        const athleteId = String(raw.athlete_id || raw.id || '').trim();
        const playerName = String(raw.player_name || raw.name || 'Unknown Player').trim();
        const teamAbbr = canonicalizeLeagueAbbr(raw.team_abbr || lg.toUpperCase(), lg);
        const oppRaw = raw.opponent_abbr ? String(raw.opponent_abbr).trim() : '';
        const opponentAbbr = oppRaw ? canonicalizeLeagueAbbr(oppRaw, lg) : null;
        const baseId = athleteId || playerName.toLowerCase().replace(/[^a-z0-9]+/g, '-');

        if (lg === 'nfl') {
            const position = String(raw.position || 'WR').trim().toUpperCase();
            const defaultLabel = position === 'QB' ? 'PASS YDS' : (position === 'RB' ? 'RUSH YDS' : 'REC YDS');
            const primaryLabel = String(raw.primary_stat_label || defaultLabel).trim().toUpperCase();
            const seasonPrimary = toNum(raw.season_primary, 0);
            const expectedPrimary = toNum(raw.expected_primary, seasonPrimary);
            const benchmark = (raw.benchmark_line !== null && raw.benchmark_line !== undefined && raw.benchmark_line !== '')
                ? toNum(raw.benchmark_line, Math.floor(expectedPrimary) + 0.5)
                : Math.floor(expectedPrimary) + 0.5;
            const overProb = Math.max(0, Math.min(100, Math.round(toNum(raw.over_prob, 50))));
            const underProb = Number.isFinite(Number(raw.under_prob))
                ? Math.max(0, Math.min(100, Math.round(Number(raw.under_prob))))
                : Math.max(0, 100 - overProb);
            const l5Primary = toNum(raw.l5_primary, seasonPrimary);
            const trendDelta = toNum(raw.trend_delta, 0);

            return {
                league: 'nfl',
                athlete_id: baseId,
                player_name: playerName,
                team_abbr: teamAbbr,
                position: position,
                pos_bucket: normalizePositionBucket(position, 'nfl'),
                headshot_url: raw.headshot_url ? String(raw.headshot_url).trim() : '',
                games_played: Math.max(0, Math.round(toNum(raw.games_played, 0))),
                primary_stat_label: primaryLabel,
                unit_short: 'YDS',
                season_primary: seasonPrimary,
                l5_primary: l5Primary,
                trend_delta: trendDelta,
                season_tds: Math.max(0, Math.round(toNum(raw.season_tds, 0))),
                secondary_line: String(raw.secondary_line || '').trim(),
                form_score: Math.max(0, Math.min(100, Math.round(toNum(raw.form_score, 50)))),
                opponent_abbr: opponentAbbr,
                expected_primary: expectedPrimary,
                benchmark_line: benchmark,
                over_prob: overProb,
                under_prob: underProb,
                // Unified aliases for shared filter/sort helpers
                pts_trend_delta: trendDelta,
                expected_pts: expectedPrimary,
                season_ppg: seasonPrimary,
                benchmark_pts_line: benchmark,
                over_pts_prob: overProb,
                under_pts_prob: underProb,
                gamelog_json: parseGameLogArray(raw.gamelog_json, 'nfl'),
                updated_at: raw.updated_at || null
            };
        }

        if (lg === 'nhl') {
            const position = String(raw.position || 'C').trim().toUpperCase();
            const seasonSog = toNum(raw.season_sog, 0);
            const expectedSog = toNum(raw.expected_sog, seasonSog);
            const benchmark = (raw.benchmark_line !== null && raw.benchmark_line !== undefined && raw.benchmark_line !== '')
                ? toNum(raw.benchmark_line, Math.floor(expectedSog) + 0.5)
                : Math.floor(expectedSog) + 0.5;
            const overProb = Math.max(0, Math.min(100, Math.round(toNum(raw.over_prob, 50))));
            const underProb = Number.isFinite(Number(raw.under_prob))
                ? Math.max(0, Math.min(100, Math.round(Number(raw.under_prob))))
                : Math.max(0, 100 - overProb);
            const l5Sog = toNum(raw.l5_sog, seasonSog);
            const trendDelta = toNum(raw.trend_delta, 0);
            const seasonPts = toNum(raw.season_pts, 0);
            const expectedPts = toNum(raw.expected_pts, seasonPts);

            return {
                league: 'nhl',
                athlete_id: baseId,
                player_name: playerName,
                team_abbr: teamAbbr,
                position: position,
                pos_bucket: normalizePositionBucket(position, 'nhl'),
                headshot_url: raw.headshot_url ? String(raw.headshot_url).trim() : '',
                games_played: Math.max(0, Math.round(toNum(raw.games_played, 0))),
                primary_stat_label: 'SOG',
                raw_primary_stat_label: String(raw.primary_stat_label || 'SHOTS ON GOAL').trim().toUpperCase(),
                unit_short: 'SOG',
                season_sog: seasonSog,
                season_pts: seasonPts,
                season_goals: Math.max(0, Math.round(toNum(raw.season_goals, 0))),
                season_assists: Math.max(0, Math.round(toNum(raw.season_assists, 0))),
                l5_sog: l5Sog,
                l5_pts: toNum(raw.l5_pts, seasonPts),
                expected_sog: expectedSog,
                expected_pts_skater: expectedPts,
                season_primary: seasonSog,
                l5_primary: l5Sog,
                trend_delta: trendDelta,
                form_score: Math.max(0, Math.min(100, Math.round(toNum(raw.form_score, 50)))),
                opponent_abbr: opponentAbbr,
                expected_primary: expectedSog,
                benchmark_line: benchmark,
                over_prob: overProb,
                under_prob: underProb,
                // Unified aliases for shared filter/sort helpers
                pts_trend_delta: trendDelta,
                expected_pts: expectedSog,
                season_ppg: seasonSog,
                benchmark_pts_line: benchmark,
                over_pts_prob: overProb,
                under_pts_prob: underProb,
                gamelog_json: parseGameLogArray(raw.gamelog_json, 'nhl'),
                updated_at: raw.updated_at || null
            };
        }

        // NBA (default)
        const position = String(raw.position || 'G').trim().toUpperCase();
        const seasonPpg = toNum(raw.season_ppg, 0);
        const expectedPts = toNum(raw.expected_pts, seasonPpg);
        const benchmark = (raw.benchmark_pts_line !== null && raw.benchmark_pts_line !== undefined && raw.benchmark_pts_line !== '')
            ? toNum(raw.benchmark_pts_line, Math.floor(expectedPts) + 0.5)
            : Math.floor(expectedPts) + 0.5;
        const overProb = Math.max(0, Math.min(100, Math.round(toNum(raw.over_pts_prob, 50))));
        const underProb = Number.isFinite(Number(raw.under_pts_prob))
            ? Math.max(0, Math.min(100, Math.round(Number(raw.under_pts_prob))))
            : Math.max(0, 100 - overProb);
        const l5Ppg = toNum(raw.l5_ppg, seasonPpg);
        const trendDelta = toNum(raw.pts_trend_delta, 0);

        return {
            league: 'nba',
            athlete_id: baseId,
            player_name: playerName,
            team_abbr: teamAbbr,
            position: position,
            pos_bucket: normalizePositionBucket(position, 'nba'),
            headshot_url: raw.headshot_url ? String(raw.headshot_url).trim() : '',
            games_played: Math.max(0, Math.round(toNum(raw.games_played, 0))),
            primary_stat_label: 'PTS',
            unit_short: 'PTS',
            mpg: toNum(raw.mpg, 0),
            season_ppg: seasonPpg,
            season_rpg: toNum(raw.season_rpg, 0),
            season_apg: toNum(raw.season_apg, 0),
            fg_pct: toNum(raw.fg_pct, 0),
            l5_ppg: l5Ppg,
            l5_rpg: toNum(raw.l5_rpg, 0),
            l5_apg: toNum(raw.l5_apg, 0),
            pts_trend_delta: trendDelta,
            form_score: Math.max(0, Math.min(100, Math.round(toNum(raw.form_score, 50)))),
            opponent_abbr: opponentAbbr,
            expected_pts: expectedPts,
            expected_reb: toNum(raw.expected_reb, 0),
            expected_ast: toNum(raw.expected_ast, 0),
            benchmark_pts_line: benchmark,
            over_pts_prob: overProb,
            under_pts_prob: underProb,
            // Unified aliases
            season_primary: seasonPpg,
            l5_primary: l5Ppg,
            trend_delta: trendDelta,
            expected_primary: expectedPts,
            benchmark_line: benchmark,
            over_prob: overProb,
            under_prob: underProb,
            gamelog_json: parseGameLogArray(raw.gamelog_json, 'nba'),
            updated_at: raw.updated_at || null
        };
    }

    function getFormBadgeMeta(formScore) {
        if (formScore >= 65) {
            return {
                label: `▲ FORM ${formScore}`,
                cls: 'prop-form-badge prop-form-hot bg-emerald-500/15 border-emerald-400/50 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.2)]'
            };
        }
        if (formScore >= 45) {
            return {
                label: `● FORM ${formScore}`,
                cls: 'prop-form-badge prop-form-steady bg-cyanAccent/15 border-cyanAccent/45 text-cyanAccent'
            };
        }
        return {
            label: `▼ FORM ${formScore}`,
            cls: 'prop-form-badge prop-form-cold bg-rose-500/15 border-rose-400/45 text-rose-300'
        };
    }

    function renderPlayerAvatarHtml(player, sizeCls) {
        const cls = sizeCls || 'w-12 h-12';
        const initials = escapeHtml(getInitials(player.player_name));
        if (player.headshot_url) {
            return (
                '<div class="' + cls + ' rounded-full bg-black/70 border border-white/15 overflow-hidden flex items-center justify-center shrink-0 relative">' +
                    '<img src="' + escapeHtml(player.headshot_url) + '" alt="' + escapeHtml(player.player_name) + '" loading="lazy" ' +
                        'class="w-full h-full object-cover object-top" ' +
                        'onerror="this.style.display=\'none\';if(this.nextElementSibling)this.nextElementSibling.style.display=\'flex\';">' +
                    '<span style="display:none;" class="w-full h-full items-center justify-center font-heading font-black text-xs text-cyanAccent bg-slate-900">' + initials + '</span>' +
                '</div>'
            );
        }
        return (
            '<div class="' + cls + ' rounded-full bg-slate-900 border border-cyanAccent/40 flex items-center justify-center font-heading font-black text-xs text-cyanAccent shrink-0">' +
                initials +
            '</div>'
        );
    }

    function computeLeadersStrip(players, league) {
        const list = Array.isArray(players) ? players : [];
        const lg = league || (list[0] && list[0].league) || 'nba';
        if (lg === 'nfl') {
            if (list.length === 0) return { pass: null, rush: null, rec: null };
            const qbs = list.filter(function (p) { return p.pos_bucket === 'QB' || String(p.primary_stat_label).includes('PASS'); });
            const rbs = list.filter(function (p) { return p.pos_bucket === 'RB' || String(p.primary_stat_label).includes('RUSH'); });
            const wrs = list.filter(function (p) { return p.pos_bucket === 'WR' || p.pos_bucket === 'TE' || String(p.primary_stat_label).includes('REC'); });
            return {
                pass: qbs.slice().sort(function (a, b) { return b.season_primary - a.season_primary; })[0] || null,
                rush: rbs.slice().sort(function (a, b) { return b.season_primary - a.season_primary; })[0] || null,
                rec: wrs.slice().sort(function (a, b) { return b.season_primary - a.season_primary; })[0] || null
            };
        }
        if (lg === 'nhl') {
            if (list.length === 0) return { sog: null, goals: null, pts: null };
            return {
                sog: list.slice().sort(function (a, b) { return b.season_primary - a.season_primary; })[0] || null,
                goals: list.slice().sort(function (a, b) { return (b.season_goals || 0) - (a.season_goals || 0) || b.season_pts - a.season_pts; })[0] || null,
                pts: list.slice().sort(function (a, b) { return (b.season_pts || 0) - (a.season_pts || 0) || (b.season_goals || 0) - (a.season_goals || 0); })[0] || null
            };
        }
        if (list.length === 0) {
            return { ppg: null, apg: null, rpg: null };
        }
        const byPpg = list.slice().sort(function (a, b) { return b.season_ppg - a.season_ppg; })[0];
        const byApg = list.slice().sort(function (a, b) { return b.season_apg - a.season_apg; })[0];
        const byRpg = list.slice().sort(function (a, b) { return b.season_rpg - a.season_rpg; })[0];
        return { ppg: byPpg, apg: byApg, rpg: byRpg };
    }

    function filterAndSortPlayers(players, filters) {
        const list = Array.isArray(players) ? players : [];
        const f = filters || propFilters;
        const q = String(f.search || '').trim().toLowerCase();

        const filtered = list.filter(function (p) {
            const overP = toNum(p.over_prob, toNum(p.over_pts_prob, 50));
            const underP = toNum(p.under_prob, toNum(p.under_pts_prob, 50));
            if (f.tonightOnly && !p.opponent_abbr) return false;
            if (f.hotFormOnly && p.form_score < 70) return false;
            if (f.highEdgeOnly && Math.max(overP, underP) < 60) return false;
            if (f.position && f.position !== 'ALL' && p.pos_bucket !== f.position) return false;
            if (q) {
                const hay = (p.player_name + ' ' + p.team_abbr + ' ' + p.position + ' ' + (p.opponent_abbr || '') + ' ' + (p.primary_stat_label || '')).toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        filtered.sort(function (a, b) {
            const expA = toNum(a.expected_primary, toNum(a.expected_pts, 0));
            const expB = toNum(b.expected_primary, toNum(b.expected_pts, 0));
            const seaA = toNum(a.season_primary, toNum(a.season_ppg, 0));
            const seaB = toNum(b.season_primary, toNum(b.season_ppg, 0));
            const trA = toNum(a.trend_delta, toNum(a.pts_trend_delta, 0));
            const trB = toNum(b.trend_delta, toNum(b.pts_trend_delta, 0));
            const ovA = toNum(a.over_prob, toNum(a.over_pts_prob, 50));
            const ovB = toNum(b.over_prob, toNum(b.over_pts_prob, 50));
            const unA = toNum(a.under_prob, toNum(a.under_pts_prob, 50));
            const unB = toNum(b.under_prob, toNum(b.under_pts_prob, 50));

            if (f.sortBy === 'form') {
                return b.form_score - a.form_score || expB - expA;
            }
            if (f.sortBy === 'expected_pts' || f.sortBy === 'expected_primary') {
                return expB - expA || seaB - seaA;
            }
            if (f.sortBy === 'season_ppg' || f.sortBy === 'season_primary') {
                return seaB - seaA || expB - expA;
            }
            if (f.sortBy === 'trend_delta') {
                return trB - trA || b.form_score - a.form_score;
            }
            const edgeA = Math.max(ovA, unA);
            const edgeB = Math.max(ovB, unB);
            if (edgeB !== edgeA) return edgeB - edgeA;
            if (ovB !== ovA) return ovB - ovA;
            return b.form_score - a.form_score;
        });

        return filtered;
    }

    function findPlayerByIdentifier(players, athleteIdOrName, optionalTeamAbbr) {
        if (!Array.isArray(players) || players.length === 0 || !athleteIdOrName) return null;
        const query = String(athleteIdOrName).trim();
        if (!query) return null;

        const byId = players.find(function (p) { return p.athlete_id === query; });
        if (byId) return byId;

        const league = (players[0] && players[0].league) || 'nba';
        const qLower = query.toLowerCase();
        const teamCanonical = optionalTeamAbbr ? canonicalizeLeagueAbbr(optionalTeamAbbr, league) : '';

        const exactMatches = players.filter(function (p) {
            return p.player_name.toLowerCase() === qLower;
        });
        if (exactMatches.length > 0) {
            if (teamCanonical) {
                const teamHit = exactMatches.find(function (p) { return p.team_abbr === teamCanonical; });
                if (teamHit) return teamHit;
            }
            return exactMatches[0];
        }

        // Match abbreviated names such as "J. Tatum" or "J. Burrow" or "C. McDavid"
        const abbrevMatch = qLower.match(/^([a-z])\.?\s+([a-z0-9'’\-.\s]+)$/);
        if (abbrevMatch) {
            const firstInitial = abbrevMatch[1];
            const lastRest = abbrevMatch[2].trim();
            const candidates = players.filter(function (p) {
                const nameLower = p.player_name.toLowerCase();
                const parts = nameLower.split(/\s+/);
                if (parts.length < 2) return false;
                const firstOk = parts[0].startsWith(firstInitial);
                const remainder = parts.slice(1).join(' ');
                return firstOk && (remainder === lastRest || remainder.includes(lastRest) || parts[parts.length - 1] === lastRest);
            });
            if (candidates.length > 0) {
                if (teamCanonical) {
                    const teamHit = candidates.find(function (p) { return p.team_abbr === teamCanonical; });
                    if (teamHit) return teamHit;
                }
                return candidates[0];
            }
        }

        // Loose substring fallback
        const partial = players.filter(function (p) {
            return p.player_name.toLowerCase().includes(qLower);
        });
        if (partial.length > 0) {
            if (teamCanonical) {
                const teamHit = partial.find(function (p) { return p.team_abbr === teamCanonical; });
                if (teamHit) return teamHit;
            }
            return partial[0];
        }
        return null;
    }

    function sortGameLogChronological(gamelog) {
        if (!Array.isArray(gamelog)) return [];
        return gamelog.slice(0, 25).sort(function (a, b) {
            const da = Date.parse(a.date || '') || 0;
            const db = Date.parse(b.date || '') || 0;
            return da - db;
        });
    }

    function sortGameLogRecentFirst(gamelog) {
        if (!Array.isArray(gamelog)) return [];
        return gamelog.slice(0, 25).sort(function (a, b) {
            const da = Date.parse(a.date || '') || 0;
            const db = Date.parse(b.date || '') || 0;
            return db - da;
        });
    }

    function extractPropLogStatValue(game, league) {
        if (!game || typeof game !== 'object') return 0;
        const lg = (league === 'nfl' || league === 'nhl') ? league : 'nba';
        if (lg === 'nfl') return toNum(game.primary !== undefined ? game.primary : (game.yds !== undefined ? game.yds : game.pts), 0);
        if (lg === 'nhl') return toNum(game.sog !== undefined ? game.sog : game.primary, 0);
        return toNum(game.pts !== undefined ? game.pts : game.primary, 0);
    }

    function computeHitRates(gamelog, benchmarkLine, league) {
        const lg = (league === 'nfl' || league === 'nhl') ? league : 'nba';
        const line = toNum(benchmarkLine, 0);
        let parsed = [];
        if (Array.isArray(gamelog)) {
            parsed = gamelog;
        } else if (typeof gamelog === 'string' && gamelog.trim()) {
            try {
                const json = JSON.parse(gamelog);
                if (Array.isArray(json)) parsed = json;
            } catch (e) {}
        }

        const recentFirst = sortGameLogRecentFirst(parsed);
        if (!recentFirst.length || !(line > 0)) {
            return {
                valid: false,
                line: line,
                l5Hits: 0,
                l5Total: 0,
                l5Pct: 0,
                l10Hits: 0,
                l10Total: 0,
                l10Pct: 0,
                l20Hits: 0,
                l20Total: 0,
                l20Pct: 0,
                dots: [],
                dotDetails: []
            };
        }

        const l5Games = recentFirst.slice(0, 5);
        const l10Games = recentFirst.slice(0, 10);
        const l20Games = recentFirst.slice(0, 20);

        const countHits = function (list) {
            let hits = 0;
            list.forEach(function (g) {
                if (extractPropLogStatValue(g, lg) > line) hits += 1;
            });
            return hits;
        };

        const l5Hits = countHits(l5Games);
        const l10Hits = countHits(l10Games);
        const l20Hits = countHits(l20Games);

        const l5Total = l5Games.length;
        const l10Total = l10Games.length;
        const l20Total = l20Games.length;

        const chronological20 = l20Games.slice().reverse();
        const dots = chronological20.map(function (g) {
            return extractPropLogStatValue(g, lg) > line;
        });
        const dotDetails = chronological20.map(function (g) {
            const val = extractPropLogStatValue(g, lg);
            return {
                date: g && g.date ? String(g.date) : '',
                opp: g && g.opp ? String(g.opp) : '',
                value: val,
                hit: val > line
            };
        });

        return {
            valid: true,
            line: line,
            l5Hits: l5Hits,
            l5Total: l5Total,
            l5Pct: l5Total > 0 ? Math.round((l5Hits / l5Total) * 100) : 0,
            l10Hits: l10Hits,
            l10Total: l10Total,
            l10Pct: l10Total > 0 ? Math.round((l10Hits / l10Total) * 100) : 0,
            l20Hits: l20Hits,
            l20Total: l20Total,
            l20Pct: l20Total > 0 ? Math.round((l20Hits / l20Total) * 100) : 0,
            dots: dots,
            dotDetails: dotDetails
        };
    }

    // ============================================================
    // PHASE 1 VISUAL TELEMETRY: RANGE BARS, RELIABILITY & CORRELATION
    // ============================================================
    let dismissedCorrelationSignatureByLeague = {};
    let expandedCorrelationByLeague = {};

    function resolvePropLean(player) {
        if (!player || typeof player !== 'object') return 'OVER';
        const overProb = toNum(player.over_prob !== undefined ? player.over_prob : player.over_pts_prob, 50);
        const underProb = toNum(player.under_prob !== undefined ? player.under_prob : player.under_pts_prob, 50);
        if (overProb > underProb) return 'OVER';
        if (underProb > overProb) return 'UNDER';
        const proj = toNum(player.expected_primary !== undefined ? player.expected_primary : player.expected_pts, 0);
        const line = toNum(player.benchmark_line !== undefined ? player.benchmark_line : player.benchmark_pts_line, 0);
        return proj >= line ? 'OVER' : 'UNDER';
    }

    function computePropRangeMetrics(player, league) {
        const lg = (league === 'nfl' || league === 'nhl') ? league : ((player && player.league) || 'nba');
        const line = toNum(player && (player.benchmark_line !== undefined ? player.benchmark_line : player.benchmark_pts_line), 0);
        const proj = toNum(player && (player.expected_primary !== undefined ? player.expected_primary : player.expected_pts), 0);
        const rawLog = (player && Array.isArray(player.gamelog_json)) ? player.gamelog_json : [];
        const vals = rawLog.map(function (g) { return extractPropLogStatValue(g, lg); }).filter(function (v) { return Number.isFinite(v) && v >= 0; });

        let minVal;
        let maxVal;
        let usedFallback = false;

        if (vals.length >= 1) {
            const logMin = Math.min.apply(null, vals);
            const logMax = Math.max.apply(null, vals);
            if (logMax > logMin) {
                minVal = Math.min(logMin, line > 0 ? line : logMin, proj > 0 ? proj : logMin);
                maxVal = Math.max(logMax, line, proj);
            } else {
                usedFallback = true;
            }
        } else {
            usedFallback = true;
        }

        if (usedFallback) {
            const anchor = line > 0 ? line : (proj > 0 ? proj : 10);
            const baseMin = Math.max(0, +(anchor * 0.65).toFixed(1));
            const baseMax = +(Math.max(anchor * 1.35, anchor + 1)).toFixed(1);
            minVal = Math.min(baseMin, line > 0 ? line : baseMin, proj > 0 ? proj : baseMin);
            maxVal = Math.max(baseMax, line, proj);
        }

        const span = (maxVal - minVal) > 0 ? (maxVal - minVal) : 1;
        const toPct = function (v) {
            const pct = ((v - minVal) / span) * 100;
            return Math.max(2, Math.min(98, +pct.toFixed(1)));
        };

        const linePct = toPct(line);
        const projPct = toPct(proj);
        const lean = resolvePropLean(player);

        return {
            minVal: +minVal.toFixed(1),
            maxVal: +maxVal.toFixed(1),
            line: +line.toFixed(1),
            proj: +proj.toFixed(1),
            lean: lean,
            isOverLean: lean === 'OVER',
            linePct: linePct,
            projPct: projPct,
            bridgeLeft: +Math.min(linePct, projPct).toFixed(1),
            bridgeWidth: Math.max(1.5, +Math.abs(projPct - linePct).toFixed(1)),
            usedFallback: usedFallback
        };
    }

    function renderPropRangeBarHtml(player, league) {
        if (!player || !(toNum(player.benchmark_line, 0) > 0)) return '';
        const m = computePropRangeMetrics(player, league);
        const isOver = m.isOverLean;
        const bridgeCls = isOver ? 'bg-[#10b981]/55' : 'bg-[#f59e0b]/55';
        const dotCls = isOver
            ? 'bg-[#10b981] shadow-[0_0_8px_rgba(16,185,129,0.9)]'
            : 'bg-[#f59e0b] shadow-[0_0_8px_rgba(245,158,11,0.9)]';
        const tooltip = `Range ${m.minVal.toFixed(1)}–${m.maxVal.toFixed(1)} • Line ${m.line.toFixed(1)} • Proj ${m.proj.toFixed(1)} (${m.lean})`;

        return (
            '<div class="prop-range-row bg-black/35 border border-white/10 rounded-xl px-2.5 py-2 flex items-center gap-2 min-w-0" title="' + escapeHtml(tooltip) + '" aria-label="' + escapeHtml(tooltip) + '">' +
                '<span class="prop-range-bounds font-mono text-[9px] text-slate-400 tabular-nums shrink-0">' + m.minVal.toFixed(1) + '</span>' +
                '<div class="prop-range-track flex-1 min-w-0 h-1.5 rounded-full bg-white/10 relative">' +
                    '<div class="absolute top-0 bottom-0 rounded-full ' + bridgeCls + '" style="left:' + m.bridgeLeft + '%;width:' + m.bridgeWidth + '%;"></div>' +
                    '<span class="prop-range-line-tick absolute -top-[3px] w-[2px] h-3 -translate-x-1/2 rounded-full bg-[#22d3ee]" style="left:' + m.linePct + '%;"></span>' +
                    '<span class="absolute -top-[2px] w-2.5 h-2.5 -translate-x-1/2 rounded-full ' + dotCls + '" style="left:' + m.projPct + '%;"></span>' +
                '</div>' +
                '<span class="prop-range-bounds font-mono text-[9px] text-slate-400 tabular-nums shrink-0">' + m.maxVal.toFixed(1) + '</span>' +
            '</div>'
        );
    }

    function computeSampleReliability(player, league) {
        const lg = (league === 'nfl' || league === 'nhl') ? league : ((player && player.league) || 'nba');
        const rawLog = (player && Array.isArray(player.gamelog_json)) ? player.gamelog_json : [];
        const vals = rawLog.map(function (g) { return extractPropLogStatValue(g, lg); }).filter(function (v) { return Number.isFinite(v) && v >= 0; });
        const logCount = vals.length;
        const rawGp = toNum(player && player.games_played, 0);
        const gamesCount = rawGp > 0 ? Math.round(rawGp) : logCount;

        let mean = 0;
        let stdDev = 0;
        let cv = null;

        if (logCount >= 2) {
            mean = vals.reduce(function (sum, v) { return sum + v; }, 0) / logCount;
            if (mean > 0) {
                const variance = vals.reduce(function (sum, v) {
                    const diff = v - mean;
                    return sum + (diff * diff);
                }, 0) / logCount;
                stdDev = Math.sqrt(variance);
                cv = +(stdDev / mean).toFixed(3);
            }
        }

        let tier;
        let cls;
        let summaryDesc;
        if (gamesCount < 6 || logCount < 2 || cv === null || cv > 0.45) {
            tier = 'VOLATILE';
            cls = 'prop-reliability-pill prop-reliability-volatile bg-rose-500/15 border-rose-400/50 text-rose-300';
            summaryDesc = gamesCount < 6 ? 'Small sample (<6 GP)' : (cv === null ? 'Insufficient game log data' : 'High game-to-game variance');
        } else if (gamesCount >= 12 && logCount >= 12 && cv <= 0.30) {
            tier = 'HIGH';
            cls = 'prop-reliability-pill prop-reliability-high bg-emerald-500/15 border-emerald-400/50 text-emerald-300';
            summaryDesc = 'Strong sample & steady consistency';
        } else {
            tier = 'MED';
            cls = 'prop-reliability-pill prop-reliability-med bg-amber-400/15 border-amber-400/50 text-amber-300';
            summaryDesc = gamesCount < 12 ? 'Moderate sample (6–11 GP)' : 'Moderate scoring variance';
        }

        const cvDisplay = cv !== null ? cv.toFixed(2) : 'N/A';
        const tooltip = `Reliability: ${tier} • ${gamesCount} GP (${logCount} logged) • CV ${cvDisplay} — ${summaryDesc}`;

        return {
            tier: tier,
            gamesCount: gamesCount,
            logCount: logCount,
            mean: +mean.toFixed(2),
            stdDev: +stdDev.toFixed(2),
            cv: cv,
            cls: cls,
            tooltip: tooltip
        };
    }

    function renderSampleReliabilityPillHtml(player, league) {
        const rel = computeSampleReliability(player, league);
        return '<span data-prop-reliability="' + rel.tier + '" title="' + escapeHtml(rel.tooltip) + '" class="px-2 py-0.5 rounded-md border font-mono text-[9px] font-black uppercase tracking-wider shrink-0 ' + rel.cls + '">' + rel.tier + '</span>';
    }

    function computeCorrelationClusters(players) {
        const list = Array.isArray(players) ? players : [];
        const teamBuckets = {};
        const gameBuckets = {};

        list.forEach(function (p) {
            if (!p || !p.team_abbr) return;
            const overProb = toNum(p.over_prob !== undefined ? p.over_prob : p.over_pts_prob, 50);
            const underProb = toNum(p.under_prob !== undefined ? p.under_prob : p.under_pts_prob, 50);
            const proj = toNum(p.expected_primary !== undefined ? playerNumOrZero(p.expected_primary) : p.expected_pts, 0);
            const line = toNum(p.benchmark_line !== undefined ? p.benchmark_line : p.benchmark_pts_line, 0);
            if (overProb === underProb && proj === line) return;

            const dir = resolvePropLean(p);
            const team = String(p.team_abbr).trim().toUpperCase();
            if (!team) return;

            const tKey = `${team}__${dir}`;
            if (!teamBuckets[tKey]) {
                teamBuckets[tKey] = { team: team, dir: dir, count: 0 };
            }
            teamBuckets[tKey].count += 1;

            if (p.opponent_abbr) {
                const opp = String(p.opponent_abbr).trim().toUpperCase();
                if (opp && opp !== team) {
                    const pair = [team, opp].sort().join('/');
                    const gKey = `${pair}__${dir}`;
                    if (!gameBuckets[gKey]) {
                        gameBuckets[gKey] = { pair: pair, dir: dir, count: 0, teams: {} };
                    }
                    gameBuckets[gKey].count += 1;
                    gameBuckets[gKey].teams[team] = true;
                }
            }
        });

        const clusters = [];
        Object.keys(teamBuckets).forEach(function (k) {
            const b = teamBuckets[k];
            if (b.count >= 3) {
                clusters.push({
                    key: `team:${b.team}:${b.dir}`,
                    kind: 'team',
                    count: b.count,
                    dir: b.dir,
                    label: `${b.count} ${b.team} ${b.dir}S`
                });
            }
        });

        Object.keys(gameBuckets).forEach(function (k) {
            const g = gameBuckets[k];
            const distinctTeams = Object.keys(g.teams);
            if (g.count >= 3 && distinctTeams.length >= 2) {
                clusters.push({
                    key: `game:${g.pair}:${g.dir}`,
                    kind: 'game',
                    count: g.count,
                    dir: g.dir,
                    label: `${g.count} ${g.pair} GAME ${g.dir}S`
                });
            }
        });

        clusters.sort(function (a, b) {
            return (b.count - a.count) || a.label.localeCompare(b.label);
        });

        const topClusters = clusters.slice(0, 4);
        const extraClusters = clusters.slice(4);
        const hiddenCount = extraClusters.length;
        const summaryText = clusters.map(function (c) { return c.label; }).join(' • ');
        const compactSummaryText = topClusters.map(function (c) { return c.label; }).join(' • ');
        const signature = clusters.map(function (c) { return `${c.key}=${c.count}`; }).join('|');

        return {
            hasClusters: clusters.length > 0,
            clusters: clusters,
            topClusters: topClusters,
            extraClusters: extraClusters,
            hiddenCount: hiddenCount,
            summaryText: summaryText,
            compactSummaryText: compactSummaryText,
            signature: signature
        };
    }

    function playerNumOrZero(val) {
        const n = Number(val);
        return Number.isFinite(n) ? n : 0;
    }

    function renderCorrelationBanner(players, league) {
        const banner = document.getElementById('props-correlation-banner');
        if (!banner) return;
        const lg = league || activePropLeague || 'nba';
        const result = computeCorrelationClusters(players);

        if (!result.hasClusters || (dismissedCorrelationSignatureByLeague[lg] && dismissedCorrelationSignatureByLeague[lg] === result.signature)) {
            banner.innerHTML = '';
            banner.classList.add('hidden');
            return;
        }

        const isExpanded = Boolean(expandedCorrelationByLeague[lg]) && result.hiddenCount > 0;
        const activeText = isExpanded ? result.summaryText : result.compactSummaryText;
        const textWrapClass = isExpanded
            ? 'font-mono text-[11px] sm:text-xs leading-snug min-w-0 flex-1'
            : 'font-mono text-[11px] sm:text-xs leading-none min-w-0 flex-1 truncate whitespace-nowrap';
        const moreBtnHtml = result.hiddenCount > 0
            ? '<button type="button" id="props-correlation-more-btn" aria-expanded="' + (isExpanded ? 'true' : 'false') + '" class="corr-more-btn shrink-0 px-2 py-1 rounded-lg bg-amber-400/15 hover:bg-amber-400/30 border border-amber-400/45 text-amber-200 font-mono text-[10px] font-black uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap">' +
                (isExpanded ? 'SHOW LESS' : ('+' + result.hiddenCount + ' MORE')) +
              '</button>'
            : '';

        banner.innerHTML =
            '<div class="flex items-center justify-between gap-2.5 w-full min-w-0">' +
                '<div class="' + textWrapClass + '" title="' + escapeHtml(result.summaryText) + '">' +
                    '<strong class="font-black uppercase tracking-wider">&#9888;&#65039; CORRELATION WATCH:</strong> ' +
                    '<span class="font-bold">' + escapeHtml(activeText) + '</span>' +
                '</div>' +
                '<div class="flex items-center gap-1.5 shrink-0">' +
                    moreBtnHtml +
                    '<button type="button" id="props-correlation-dismiss-btn" aria-label="Dismiss Correlation Watch" title="Dismiss warning" class="corr-dismiss-btn shrink-0 w-7 h-7 rounded-lg bg-amber-400/10 hover:bg-amber-400/25 border border-amber-400/35 text-amber-200 font-mono text-sm leading-none flex items-center justify-center transition-colors cursor-pointer">×</button>' +
                '</div>' +
            '</div>';
        banner.classList.remove('hidden');

        const moreBtn = document.getElementById('props-correlation-more-btn');
        if (moreBtn) {
            moreBtn.addEventListener('click', function () {
                expandedCorrelationByLeague[lg] = !expandedCorrelationByLeague[lg];
                renderCorrelationBanner(players, lg);
            });
        }

        const dismissBtn = document.getElementById('props-correlation-dismiss-btn');
        if (dismissBtn) {
            dismissBtn.addEventListener('click', function () {
                dismissedCorrelationSignatureByLeague[lg] = result.signature;
                banner.innerHTML = '';
                banner.classList.add('hidden');
            });
        }
    }

    // ============================================================
    // SHARED LIVE TELEMETRY FRESHNESS HELPER & 60s REFRESH
    // ============================================================
    function findLatestTelemetryIso(rows) {
        if (typeof rows === 'string') return rows.trim() || null;
        const list = Array.isArray(rows) ? rows : [];
        let latestMs = -1;
        let latestIso = null;
        list.forEach(function (item) {
            if (!item || typeof item !== 'object') return;
            const raw = item.updated_at || item.synced_at || item.created_at || item.timestamp || null;
            if (!raw) return;
            const ms = Date.parse(String(raw));
            if (Number.isFinite(ms) && ms > latestMs) {
                latestMs = ms;
                latestIso = String(raw);
            }
        });
        return latestIso;
    }

    function formatTelemetryFreshness(isoTimestamp, nowMs) {
        const refNow = (typeof nowMs === 'number' && Number.isFinite(nowMs)) ? nowMs : Date.now();
        const rawIso = (isoTimestamp && typeof isoTimestamp === 'object')
            ? findLatestTelemetryIso(isoTimestamp)
            : isoTimestamp;

        if (!rawIso) {
            return {
                label: 'SYNCING...',
                shortLabel: 'SYNCING',
                dossierLabel: 'DOSSIER SYNCING...',
                tier: 'unknown',
                elapsedMinutes: null,
                isoTimestamp: null,
                dotClass: 'w-2 h-2 rounded-full bg-cyanAccent animate-pulse shrink-0',
                textClass: 'text-cyanAccent',
                badgeClass: 'telemetry-freshness-pill telemetry-freshness-recent bg-cyanAccent/10 border-cyanAccent/35 text-cyanAccent'
            };
        }

        const parsedMs = Date.parse(String(rawIso));
        if (!Number.isFinite(parsedMs)) {
            return {
                label: 'SYNCED',
                shortLabel: 'SYNCED',
                dossierLabel: 'DOSSIER SYNCED',
                tier: 'unknown',
                elapsedMinutes: null,
                isoTimestamp: null,
                dotClass: 'w-2 h-2 rounded-full bg-cyanAccent shrink-0',
                textClass: 'text-slate-300',
                badgeClass: 'telemetry-freshness-pill bg-white/5 border-white/15 text-slate-300'
            };
        }

        const elapsedMinutes = Math.max(0, Math.floor((refNow - parsedMs) / 60000));
        const hrsFloor = Math.max(1, Math.floor(elapsedMinutes / 60));
        const ageToken = elapsedMinutes < 60 ? `${elapsedMinutes}m` : `${hrsFloor}h`;

        if (elapsedMinutes < 30) {
            return {
                label: `LIVE • SYNCED ${elapsedMinutes}m AGO`,
                shortLabel: `LIVE • ${elapsedMinutes}m AGO`,
                dossierLabel: `DOSSIER SYNCED ${elapsedMinutes}m AGO`,
                tier: 'live',
                elapsedMinutes: elapsedMinutes,
                isoTimestamp: String(rawIso),
                dotClass: 'w-2 h-2 rounded-full bg-[#10b981] animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.85)] shrink-0',
                textClass: 'text-emerald-300 telemetry-freshness-text-live',
                badgeClass: 'telemetry-freshness-pill telemetry-freshness-live bg-emerald-500/10 border-emerald-400/40 text-emerald-300'
            };
        }

        if (elapsedMinutes <= 120) {
            const underHour = elapsedMinutes < 60;
            return {
                label: `SYNCED ${ageToken} AGO`,
                shortLabel: `${ageToken} AGO`,
                dossierLabel: `DOSSIER SYNCED ${ageToken} AGO`,
                tier: 'recent',
                elapsedMinutes: elapsedMinutes,
                isoTimestamp: String(rawIso),
                dotClass: underHour
                    ? 'w-2 h-2 rounded-full bg-cyanAccent shrink-0'
                    : 'w-2 h-2 rounded-full bg-amber-400 shrink-0',
                textClass: underHour
                    ? 'text-cyanAccent telemetry-freshness-text-recent'
                    : 'text-amber-300 telemetry-freshness-text-recent',
                badgeClass: underHour
                    ? 'telemetry-freshness-pill telemetry-freshness-recent bg-cyanAccent/10 border-cyanAccent/40 text-cyanAccent'
                    : 'telemetry-freshness-pill telemetry-freshness-recent bg-amber-500/10 border-amber-400/40 text-amber-300'
            };
        }

        const staleHrs = Math.max(2, Math.floor(elapsedMinutes / 60));
        return {
            label: `⚠️ STALE • ${staleHrs}h AGO (MARKET MAY HAVE MOVED)`,
            shortLabel: `⚠️ ${staleHrs}h AGO`,
            dossierLabel: `⚠️ DOSSIER SYNCED ${staleHrs}h AGO`,
            tier: 'stale',
            elapsedMinutes: elapsedMinutes,
            isoTimestamp: String(rawIso),
            dotClass: 'w-2 h-2 rounded-full bg-amber-400 shrink-0',
            textClass: 'text-amber-300 telemetry-freshness-text-stale',
            badgeClass: 'telemetry-freshness-pill telemetry-freshness-stale bg-amber-500/12 border-amber-400/45 text-amber-300'
        };
    }

    function buildFreshnessExactTooltip(isoString, fallbackLabel) {
        if (!isoString) return fallbackLabel || 'Telemetry sync status';
        const dt = new Date(isoString);
        if (isNaN(dt.getTime())) return fallbackLabel || 'Telemetry sync status';
        return 'Last synced ' + dt.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    }

    function renderTelemetryFreshnessPillHtml(isoTimestamp, mode, nowMs) {
        const m = mode === 'short' ? 'short' : (mode === 'dossier' ? 'dossier' : 'full');
        const info = formatTelemetryFreshness(isoTimestamp, nowMs);
        const isoAttr = info.isoTimestamp ? ' data-freshness-iso="' + escapeHtml(info.isoTimestamp) + '" data-freshness-mode="' + m + '"' : '';
        const tip = buildFreshnessExactTooltip(info.isoTimestamp, info.label);

        if (m === 'short') {
            return '<span' + isoAttr + ' title="' + escapeHtml(tip) + '" class="inline-flex items-center gap-1 font-mono text-[7px] sm:text-[8px] font-bold uppercase tracking-wider whitespace-nowrap ' + info.textClass + '">' +
                '<span class="' + info.dotClass.replace('w-2 h-2', 'w-1.5 h-1.5') + '"></span>' +
                '<span>' + escapeHtml(info.shortLabel) + '</span>' +
            '</span>';
        }

        const displayLabel = m === 'dossier' ? info.dossierLabel : info.label;
        return '<span' + isoAttr + ' title="' + escapeHtml(tip) + '" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-mono text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider max-w-full ' + info.badgeClass + '">' +
            '<span class="' + info.dotClass + '"></span>' +
            '<span class="break-words sm:whitespace-nowrap">' + escapeHtml(displayLabel) + '</span>' +
        '</span>';
    }

    function refreshAllFreshnessStamps() {
        if (typeof document === 'undefined') return;
        const now = Date.now();
        document.querySelectorAll('[data-freshness-iso]').forEach(function (el) {
            const iso = el.getAttribute('data-freshness-iso');
            if (!iso) return;
            const mode = el.getAttribute('data-freshness-mode') || 'full';
            const info = formatTelemetryFreshness(iso, now);
            const tip = buildFreshnessExactTooltip(info.isoTimestamp, info.label);
            el.setAttribute('title', tip);
            if (mode === 'short') {
                el.className = 'inline-flex items-center gap-1 font-mono text-[7px] sm:text-[8px] font-bold uppercase tracking-wider whitespace-nowrap ' + info.textClass;
                el.innerHTML = '<span class="' + info.dotClass.replace('w-2 h-2', 'w-1.5 h-1.5') + '"></span><span>' + escapeHtml(info.shortLabel) + '</span>';
            } else {
                const displayLabel = mode === 'dossier' ? info.dossierLabel : info.label;
                el.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-mono text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider max-w-full ' + info.badgeClass;
                el.innerHTML = '<span class="' + info.dotClass + '"></span><span class="break-words sm:whitespace-nowrap">' + escapeHtml(displayLabel) + '</span>';
            }
        });
    }

    let freshnessTickerStarted = false;
    function ensureFreshnessTickerStarted() {
        if (freshnessTickerStarted || typeof setInterval === 'undefined') return;
        freshnessTickerStarted = true;
        setInterval(refreshAllFreshnessStamps, 60000);
    }

    // ============================================================
    // SHARED FRONT OFFICE WATCHLIST (localStorage)
    // ============================================================
    const WATCHLIST_STORAGE_KEY = 'terminal_front_office_watchlist';
    let watchlistMemoryFallback = { teams: [], players: [] };

    function normalizeWatchlistPayload(raw) {
        const obj = (raw && typeof raw === 'object') ? raw : {};
        const dedupe = function (arr, upperId) {
            const out = [];
            const seen = {};
            (Array.isArray(arr) ? arr : []).forEach(function (entry) {
                const str = String(entry || '').trim();
                if (!str.includes(':')) return;
                const parts = str.split(':');
                const lg = String(parts[0] || '').trim().toLowerCase();
                const idRaw = parts.slice(1).join(':').trim();
                if (!lg || !idRaw) return;
                const idNorm = upperId ? idRaw.toUpperCase() : idRaw;
                const key = lg + ':' + idNorm;
                if (!seen[key]) {
                    seen[key] = true;
                    out.push(key);
                }
            });
            return out;
        };
        return {
            teams: dedupe(obj.teams, true),
            players: dedupe(obj.players, false)
        };
    }

    function readWatchlist() {
        try {
            if (typeof localStorage !== 'undefined' && localStorage) {
                const raw = localStorage.getItem(WATCHLIST_STORAGE_KEY);
                if (!raw) return { teams: [], players: [] };
                return normalizeWatchlistPayload(JSON.parse(raw));
            }
        } catch (e) {}
        return normalizeWatchlistPayload(watchlistMemoryFallback);
    }

    function writeWatchlist(next) {
        const normalized = normalizeWatchlistPayload(next);
        watchlistMemoryFallback = normalized;
        try {
            if (typeof localStorage !== 'undefined' && localStorage) {
                localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(normalized));
            }
        } catch (e) {}
        if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
            window.dispatchEvent(new CustomEvent('terminal:watchlist-updated', { detail: normalized }));
        }
        return normalized;
    }

    function makeTeamWatchlistKey(league, abbr) {
        return String(league || 'nba').trim().toLowerCase() + ':' + String(abbr || '').trim().toUpperCase();
    }

    function makePlayerWatchlistKey(league, athleteId) {
        return String(league || 'nba').trim().toLowerCase() + ':' + String(athleteId || '').trim();
    }

    function isTeamWatched(league, abbr) {
        const key = makeTeamWatchlistKey(league, abbr);
        return readWatchlist().teams.indexOf(key) !== -1;
    }

    function isPlayerWatched(league, athleteId) {
        const key = makePlayerWatchlistKey(league, athleteId);
        return readWatchlist().players.indexOf(key) !== -1;
    }

    function toggleTeamWatchlist(league, abbr) {
        const key = makeTeamWatchlistKey(league, abbr);
        if (!abbr) return false;
        const wl = readWatchlist();
        const idx = wl.teams.indexOf(key);
        let watched;
        if (idx !== -1) {
            wl.teams.splice(idx, 1);
            watched = false;
        } else {
            wl.teams.push(key);
            watched = true;
        }
        writeWatchlist(wl);
        return watched;
    }

    function togglePlayerWatchlist(league, athleteId) {
        const key = makePlayerWatchlistKey(league, athleteId);
        if (!athleteId) return false;
        const wl = readWatchlist();
        const idx = wl.players.indexOf(key);
        let watched;
        if (idx !== -1) {
            wl.players.splice(idx, 1);
            watched = false;
        } else {
            wl.players.push(key);
            watched = true;
        }
        writeWatchlist(wl);
        return watched;
    }

    function removeWatchlistItem(kind, compositeKey) {
        const wl = readWatchlist();
        if (kind === 'team') {
            wl.teams = wl.teams.filter(function (k) { return k !== compositeKey; });
        } else if (kind === 'player') {
            wl.players = wl.players.filter(function (k) { return k !== compositeKey; });
        }
        writeWatchlist(wl);
        return wl;
    }

    function getSharedWatchlistApi() {
        const api = {
            STORAGE_KEY: WATCHLIST_STORAGE_KEY,
            read: readWatchlist,
            write: writeWatchlist,
            makeTeamKey: makeTeamWatchlistKey,
            makePlayerKey: makePlayerWatchlistKey,
            isTeamWatched: isTeamWatched,
            isPlayerWatched: isPlayerWatched,
            toggleTeam: toggleTeamWatchlist,
            togglePlayer: togglePlayerWatchlist,
            remove: removeWatchlistItem
        };
        if (typeof window !== 'undefined' && !window.FrontOfficeWatchlist) {
            window.FrontOfficeWatchlist = api;
        }
        return (typeof window !== 'undefined' && window.FrontOfficeWatchlist) ? window.FrontOfficeWatchlist : api;
    }

    function computeOpponentSplits(gamelog, oppAbbr, league) {
        const list = Array.isArray(gamelog) ? gamelog : [];
        const lg = (league === 'nfl' || league === 'nhl') ? league : 'nba';
        const target = oppAbbr && oppAbbr !== 'ALL' ? canonicalizeLeagueAbbr(oppAbbr, lg) : 'ALL';
        const filtered = target === 'ALL' ? list : list.filter(function (g) { return g.opp === target; });
        const count = filtered.length;

        if (lg === 'nfl') {
            if (count === 0) return { gp: 0, primaryAvg: 0, tdsTotal: 0, tdAvg: 0, games: [] };
            let sumPrimary = 0;
            let sumTd = 0;
            filtered.forEach(function (g) {
                sumPrimary += toNum(g.primary, 0);
                sumTd += toNum(g.td, 0);
            });
            return {
                gp: count,
                primaryAvg: +(sumPrimary / count).toFixed(1),
                tdsTotal: Math.round(sumTd),
                tdAvg: +(sumTd / count).toFixed(2),
                games: sortGameLogRecentFirst(filtered)
            };
        }

        if (lg === 'nhl') {
            if (count === 0) return { gp: 0, sogAvg: 0, ptsAvg: 0, goalsTotal: 0, assistsTotal: 0, games: [] };
            let sumSog = 0;
            let sumPts = 0;
            let sumG = 0;
            let sumA = 0;
            filtered.forEach(function (g) {
                sumSog += toNum(g.sog, 0);
                sumPts += toNum(g.pts, 0);
                sumG += toNum(g.g, 0);
                sumA += toNum(g.a, 0);
            });
            return {
                gp: count,
                sogAvg: +(sumSog / count).toFixed(1),
                ptsAvg: +(sumPts / count).toFixed(2),
                goalsTotal: Math.round(sumG),
                assistsTotal: Math.round(sumA),
                games: sortGameLogRecentFirst(filtered)
            };
        }

        if (count === 0) {
            return { gp: 0, ppg: 0, rpg: 0, apg: 0, fgPct: 0, games: [] };
        }
        let sumPts = 0;
        let sumReb = 0;
        let sumAst = 0;
        let sumFg = 0;
        let fgCount = 0;
        filtered.forEach(function (g) {
            sumPts += toNum(g.pts, 0);
            sumReb += toNum(g.reb, 0);
            sumAst += toNum(g.ast, 0);
            if (Number.isFinite(Number(g.fg_pct)) && Number(g.fg_pct) > 0) {
                sumFg += Number(g.fg_pct);
                fgCount += 1;
            }
        });
        return {
            gp: count,
            ppg: +(sumPts / count).toFixed(1),
            rpg: +(sumReb / count).toFixed(1),
            apg: +(sumAst / count).toFixed(1),
            fgPct: fgCount > 0 ? +(sumFg / fgCount).toFixed(1) : 0,
            games: sortGameLogRecentFirst(filtered)
        };
    }

    function formatShortDate(dateStr) {
        if (!dateStr) return '—';
        const clean = String(dateStr).trim();
        const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (match) {
            return `${match[2]}/${match[3]}`;
        }
        const d = new Date(clean);
        if (!isNaN(d.getTime())) {
            return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
        }
        return clean.slice(0, 10);
    }

    function buildPointsChartSvg(chronologicalLog, benchmarkLine, league, unitLabel) {
        const games = Array.isArray(chronologicalLog) ? chronologicalLog : [];
        if (games.length === 0) {
            return '<div class="h-44 flex items-center justify-center font-mono text-xs text-slate-500">No recent game log entries available.</div>';
        }

        const lg = (league === 'nfl' || league === 'nhl') ? league : 'nba';
        const shortUnit = unitLabel || (lg === 'nfl' ? 'YDS' : (lg === 'nhl' ? 'SOG' : 'PTS'));
        const getVal = function (g) {
            if (lg === 'nfl') return toNum(g.primary, 0);
            if (lg === 'nhl') return toNum(g.sog, 0);
            return toNum(g.pts, 0);
        };

        const w = 440;
        const h = 190;
        const padL = 34;
        const padR = 14;
        const padT = 18;
        const padB = 26;
        const plotW = w - padL - padR;
        const plotH = h - padT - padB;

        const vals = games.map(getVal);
        const lineVal = toNum(benchmarkLine, 0);
        const minRaw = Math.min.apply(null, vals.concat([lineVal]));
        const maxRaw = Math.max.apply(null, vals.concat([lineVal]));
        let yMin;
        let yMax;
        if (lg === 'nhl') {
            yMin = 0;
            yMax = Math.max(5, Math.ceil(maxRaw + 1));
        } else if (lg === 'nfl') {
            const step = maxRaw > 140 ? 25 : 10;
            yMin = Math.max(0, Math.floor((minRaw - step) / step) * step);
            yMax = Math.max(yMin + step * 2, Math.ceil((maxRaw + step) / step) * step);
        } else {
            yMin = Math.max(0, Math.floor((minRaw - 4) / 5) * 5);
            yMax = Math.max(yMin + 10, Math.ceil((maxRaw + 4) / 5) * 5);
        }

        function xFor(idx) {
            if (games.length === 1) return padL + plotW / 2;
            return padL + (idx / (games.length - 1)) * plotW;
        }
        function yFor(val) {
            return padT + ((yMax - val) / (yMax - yMin)) * plotH;
        }

        const pointsCoords = games.map(function (g, i) {
            return {
                x: +xFor(i).toFixed(1),
                y: +yFor(getVal(g)).toFixed(1),
                val: getVal(g),
                g: g
            };
        });

        const polylinePts = pointsCoords.map(function (c) { return `${c.x},${c.y}`; }).join(' ');
        const areaPath = `M ${pointsCoords[0].x},${padT + plotH} L ` +
            pointsCoords.map(function (c) { return `${c.x},${c.y}`; }).join(' L ') +
            ` L ${pointsCoords[pointsCoords.length - 1].x},${padT + plotH} Z`;

        const benchY = +yFor(lineVal).toFixed(1);
        const midYVal = lg === 'nhl' ? +(Math.round(((yMin + yMax) / 2) * 10) / 10).toFixed(1) : Math.round((yMin + yMax) / 2);
        const firstDate = formatShortDate(games[0].date);
        const lastDate = formatShortDate(games[games.length - 1].date);

        const circlesHtml = pointsCoords.map(function (c) {
            const over = c.val > lineVal;
            const fill = over ? '#39FF14' : '#06b6d4';
            const tip = `${formatShortDate(c.g.date)} • vs ${c.g.opp || 'OPP'} • ${c.val} ${shortUnit}`;
            return (
                '<g class="prop-chart-point group cursor-pointer" data-chart-tip="' + escapeHtml(tip) + '" data-tip-x="' + c.x + '" data-tip-y="' + c.y + '">' +
                    '<circle cx="' + c.x + '" cy="' + c.y + '" r="3.4" fill="' + fill + '" stroke="#020617" stroke-width="1.3"></circle>' +
                    '<circle cx="' + c.x + '" cy="' + c.y + '" r="10" fill="transparent"></circle>' +
                '</g>'
            );
        }).join('');

        return (
            '<div class="relative w-full" data-chart-wrap="pts">' +
                '<div class="prop-chart-tooltip hidden pointer-events-none absolute z-20 px-2.5 py-1 rounded-lg bg-slate-950/95 border border-cyanAccent/60 font-mono text-[10px] font-bold text-white shadow-[0_0_16px_rgba(6,182,212,0.35)] whitespace-nowrap"></div>' +
                '<svg viewBox="0 0 ' + w + ' ' + h + '" class="w-full h-48 select-none overflow-visible" role="img" aria-label="Primary Prop Trend">' +
                    '<defs>' +
                        '<linearGradient id="ptsAreaGrad" x1="0" y1="0" x2="0" y2="1">' +
                            '<stop offset="0%" stop-color="#06b6d4" stop-opacity="0.32"></stop>' +
                            '<stop offset="100%" stop-color="#06b6d4" stop-opacity="0.01"></stop>' +
                        '</linearGradient>' +
                    '</defs>' +
                    '<line x1="' + padL + '" y1="' + padT + '" x2="' + (w - padR) + '" y2="' + padT + '" stroke="rgba(255,255,255,0.06)" stroke-width="1"></line>' +
                    '<line x1="' + padL + '" y1="' + yFor(midYVal).toFixed(1) + '" x2="' + (w - padR) + '" y2="' + yFor(midYVal).toFixed(1) + '" stroke="rgba(255,255,255,0.06)" stroke-width="1"></line>' +
                    '<line x1="' + padL + '" y1="' + (padT + plotH) + '" x2="' + (w - padR) + '" y2="' + (padT + plotH) + '" stroke="rgba(255,255,255,0.12)" stroke-width="1"></line>' +
                    '<text x="' + (padL - 5) + '" y="' + (padT + 3) + '" text-anchor="end" fill="#64748b" font-family="monospace" font-size="9">' + yMax + '</text>' +
                    '<text x="' + (padL - 5) + '" y="' + (yFor(midYVal) + 3).toFixed(1) + '" text-anchor="end" fill="#64748b" font-family="monospace" font-size="9">' + midYVal + '</text>' +
                    '<text x="' + (padL - 5) + '" y="' + (padT + plotH + 3) + '" text-anchor="end" fill="#64748b" font-family="monospace" font-size="9">' + yMin + '</text>' +
                    '<path d="' + areaPath + '" fill="url(#ptsAreaGrad)"></path>' +
                    '<line x1="' + padL + '" y1="' + benchY + '" x2="' + (w - padR) + '" y2="' + benchY + '" stroke="#f59e0b" stroke-width="1.3" stroke-dasharray="4 3"></line>' +
                    '<rect x="' + (w - padR - 66) + '" y="' + Math.max(2, benchY - 14) + '" width="64" height="13" rx="3" fill="rgba(2,6,23,0.9)" stroke="rgba(245,158,11,0.5)" stroke-width="0.8"></rect>' +
                    '<text x="' + (w - padR - 34) + '" y="' + Math.max(11, benchY - 5) + '" text-anchor="middle" fill="#fcd34d" font-family="monospace" font-size="8.5" font-weight="bold">LINE ' + lineVal.toFixed(1) + '</text>' +
                    '<polyline fill="none" stroke="#06b6d4" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" points="' + polylinePts + '"></polyline>' +
                    circlesHtml +
                    '<text x="' + padL + '" y="' + (h - 6) + '" text-anchor="start" fill="#64748b" font-family="monospace" font-size="9">' + escapeHtml(firstDate) + '</text>' +
                    '<text x="' + (padL + plotW / 2) + '" y="' + (h - 6) + '" text-anchor="middle" fill="#94a3b8" font-family="monospace" font-size="9">' + games.length + 'G CHRONOLOGICAL →</text>' +
                    '<text x="' + (w - padR) + '" y="' + (h - 6) + '" text-anchor="end" fill="#64748b" font-family="monospace" font-size="9">' + escapeHtml(lastDate) + '</text>' +
                '</svg>' +
            '</div>'
        );
    }

    function buildSecondaryChartSvg(chronologicalLog, league) {
        const games = Array.isArray(chronologicalLog) ? chronologicalLog : [];
        const lg = (league === 'nfl' || league === 'nhl') ? league : 'nba';
        if (games.length === 0) {
            return '<div class="h-44 flex items-center justify-center font-mono text-xs text-slate-500">No secondary stat data available.</div>';
        }

        const w = 440;
        const h = 190;
        const padL = 28;
        const padR = 12;
        const padT = 18;
        const padB = 26;
        const plotW = w - padL - padR;
        const plotH = h - padT - padB;
        const firstDate = formatShortDate(games[0].date);
        const lastDate = formatShortDate(games[games.length - 1].date);

        if (lg === 'nfl') {
            const maxTd = Math.max(3, Math.ceil(Math.max.apply(null, games.map(function (g) { return toNum(g.td, 0); }))));
            const groupW = plotW / games.length;
            const barW = Math.max(5, Math.min(18, groupW * 0.55));
            const barsHtml = games.map(function (g, i) {
                const td = toNum(g.td, 0);
                const gx = padL + i * groupW + groupW / 2;
                const tdH = td > 0 ? Math.max(4, (td / maxTd) * plotH) : 2;
                const tdY = padT + plotH - tdH;
                const fill = td >= 2 ? '#39FF14' : (td >= 1 ? '#06b6d4' : 'rgba(148,163,184,0.3)');
                const tip = `${formatShortDate(g.date)} • vs ${g.opp || 'OPP'} • ${td} TD • ${g.primary} YDS`;
                return (
                    '<g class="prop-chart-point cursor-pointer" data-chart-tip="' + escapeHtml(tip) + '" data-tip-x="' + gx.toFixed(1) + '" data-tip-y="' + tdY.toFixed(1) + '">' +
                        '<rect x="' + (gx - barW / 2).toFixed(1) + '" y="' + tdY.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + tdH.toFixed(1) + '" rx="2" fill="' + fill + '"></rect>' +
                        '<rect x="' + (padL + i * groupW).toFixed(1) + '" y="' + padT + '" width="' + groupW.toFixed(1) + '" height="' + plotH + '" fill="transparent"></rect>' +
                    '</g>'
                );
            }).join('');

            return (
                '<div class="relative w-full" data-chart-wrap="nfl-td">' +
                    '<div class="prop-chart-tooltip hidden pointer-events-none absolute z-20 px-2.5 py-1 rounded-lg bg-slate-950/95 border border-neon/60 font-mono text-[10px] font-bold text-white shadow-[0_0_16px_rgba(57,255,20,0.3)] whitespace-nowrap"></div>' +
                    '<svg viewBox="0 0 ' + w + ' ' + h + '" class="w-full h-48 select-none overflow-visible" role="img" aria-label="Touchdowns Last Games">' +
                        '<line x1="' + padL + '" y1="' + padT + '" x2="' + (w - padR) + '" y2="' + padT + '" stroke="rgba(255,255,255,0.06)" stroke-width="1"></line>' +
                        '<line x1="' + padL + '" y1="' + (padT + plotH / 2).toFixed(1) + '" x2="' + (w - padR) + '" y2="' + (padT + plotH / 2).toFixed(1) + '" stroke="rgba(255,255,255,0.06)" stroke-width="1"></line>' +
                        '<line x1="' + padL + '" y1="' + (padT + plotH) + '" x2="' + (w - padR) + '" y2="' + (padT + plotH) + '" stroke="rgba(255,255,255,0.12)" stroke-width="1"></line>' +
                        '<text x="' + (padL - 4) + '" y="' + (padT + 3) + '" text-anchor="end" fill="#64748b" font-family="monospace" font-size="9">' + maxTd + '</text>' +
                        '<text x="' + (padL - 4) + '" y="' + (padT + plotH / 2 + 3).toFixed(1) + '" text-anchor="end" fill="#64748b" font-family="monospace" font-size="9">' + (maxTd / 2).toFixed(1) + '</text>' +
                        '<text x="' + (padL - 4) + '" y="' + (padT + plotH + 3) + '" text-anchor="end" fill="#64748b" font-family="monospace" font-size="9">0</text>' +
                        barsHtml +
                        '<text x="' + padL + '" y="' + (h - 6) + '" text-anchor="start" fill="#64748b" font-family="monospace" font-size="9">' + escapeHtml(firstDate) + '</text>' +
                        '<text x="' + (padL + plotW / 2) + '" y="' + (h - 6) + '" text-anchor="middle" fill="#94a3b8" font-family="monospace" font-size="9">' + games.length + 'G TOUCHDOWNS →</text>' +
                        '<text x="' + (w - padR) + '" y="' + (h - 6) + '" text-anchor="end" fill="#64748b" font-family="monospace" font-size="9">' + escapeHtml(lastDate) + '</text>' +
                    '</svg>' +
                '</div>'
            );
        }

        if (lg === 'nhl') {
            const maxVal = Math.max(3, Math.ceil(Math.max.apply(null, games.map(function (g) {
                return Math.max(toNum(g.g, 0), toNum(g.a, 0));
            }))));
            const groupW = plotW / games.length;
            const barW = Math.max(2.2, Math.min(7, (groupW - 2.4) / 2));
            const barsHtml = games.map(function (g, i) {
                const goals = toNum(g.g, 0);
                const assists = toNum(g.a, 0);
                const gx = padL + i * groupW + groupW / 2;
                const gH = goals > 0 ? Math.max(3, (goals / maxVal) * plotH) : 1.5;
                const aH = assists > 0 ? Math.max(3, (assists / maxVal) * plotH) : 1.5;
                const gY = padT + plotH - gH;
                const aY = padT + plotH - aH;
                const tip = `${formatShortDate(g.date)} • vs ${g.opp || 'OPP'} • ${goals}G • ${assists}A (${g.pts} PTS)`;
                return (
                    '<g class="prop-chart-point cursor-pointer" data-chart-tip="' + escapeHtml(tip) + '" data-tip-x="' + gx.toFixed(1) + '" data-tip-y="' + Math.min(gY, aY).toFixed(1) + '">' +
                        '<rect x="' + (gx - barW - 0.6).toFixed(1) + '" y="' + gY.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + gH.toFixed(1) + '" rx="1.2" fill="#39FF14"></rect>' +
                        '<rect x="' + (gx + 0.6).toFixed(1) + '" y="' + aY.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + aH.toFixed(1) + '" rx="1.2" fill="#06b6d4"></rect>' +
                        '<rect x="' + (padL + i * groupW).toFixed(1) + '" y="' + padT + '" width="' + groupW.toFixed(1) + '" height="' + plotH + '" fill="transparent"></rect>' +
                    '</g>'
                );
            }).join('');

            return (
                '<div class="relative w-full" data-chart-wrap="nhl-ga">' +
                    '<div class="prop-chart-tooltip hidden pointer-events-none absolute z-20 px-2.5 py-1 rounded-lg bg-slate-950/95 border border-cyanAccent/60 font-mono text-[10px] font-bold text-white shadow-[0_0_16px_rgba(6,182,212,0.35)] whitespace-nowrap"></div>' +
                    '<svg viewBox="0 0 ' + w + ' ' + h + '" class="w-full h-48 select-none overflow-visible" role="img" aria-label="Goals and Assists Last Games">' +
                        '<line x1="' + padL + '" y1="' + padT + '" x2="' + (w - padR) + '" y2="' + padT + '" stroke="rgba(255,255,255,0.06)" stroke-width="1"></line>' +
                        '<line x1="' + padL + '" y1="' + (padT + plotH / 2).toFixed(1) + '" x2="' + (w - padR) + '" y2="' + (padT + plotH / 2).toFixed(1) + '" stroke="rgba(255,255,255,0.06)" stroke-width="1"></line>' +
                        '<line x1="' + padL + '" y1="' + (padT + plotH) + '" x2="' + (w - padR) + '" y2="' + (padT + plotH) + '" stroke="rgba(255,255,255,0.12)" stroke-width="1"></line>' +
                        '<text x="' + (padL - 4) + '" y="' + (padT + 3) + '" text-anchor="end" fill="#64748b" font-family="monospace" font-size="9">' + maxVal + '</text>' +
                        '<text x="' + (padL - 4) + '" y="' + (padT + plotH / 2 + 3).toFixed(1) + '" text-anchor="end" fill="#64748b" font-family="monospace" font-size="9">' + (maxVal / 2).toFixed(1) + '</text>' +
                        '<text x="' + (padL - 4) + '" y="' + (padT + plotH + 3) + '" text-anchor="end" fill="#64748b" font-family="monospace" font-size="9">0</text>' +
                        barsHtml +
                        '<text x="' + padL + '" y="' + (h - 6) + '" text-anchor="start" fill="#64748b" font-family="monospace" font-size="9">' + escapeHtml(firstDate) + '</text>' +
                        '<text x="' + (padL + plotW / 2) + '" y="' + (h - 6) + '" text-anchor="middle" fill="#94a3b8" font-family="monospace" font-size="9">' + games.length + 'G GOALS / ASSISTS →</text>' +
                        '<text x="' + (w - padR) + '" y="' + (h - 6) + '" text-anchor="end" fill="#64748b" font-family="monospace" font-size="9">' + escapeHtml(lastDate) + '</text>' +
                    '</svg>' +
                '</div>'
            );
        }

        const maxVal = Math.max(8, Math.ceil(Math.max.apply(null, games.map(function (g) {
            return Math.max(toNum(g.reb, 0), toNum(g.ast, 0));
        })) / 2) * 2 + 2);

        const groupW = plotW / games.length;
        const barW = Math.max(2.2, Math.min(7, (groupW - 2.4) / 2));

        const barsHtml = games.map(function (g, i) {
            const reb = toNum(g.reb, 0);
            const ast = toNum(g.ast, 0);
            const gx = padL + i * groupW + groupW / 2;
            const rebH = Math.max(1.5, (reb / maxVal) * plotH);
            const astH = Math.max(1.5, (ast / maxVal) * plotH);
            const rebY = padT + plotH - rebH;
            const astY = padT + plotH - astH;
            const tip = `${formatShortDate(g.date)} • vs ${g.opp || 'OPP'} • ${reb} REB • ${ast} AST`;
            return (
                '<g class="prop-chart-point cursor-pointer" data-chart-tip="' + escapeHtml(tip) + '" data-tip-x="' + gx.toFixed(1) + '" data-tip-y="' + Math.min(rebY, astY).toFixed(1) + '">' +
                    '<rect x="' + (gx - barW - 0.6).toFixed(1) + '" y="' + rebY.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + rebH.toFixed(1) + '" rx="1.2" fill="#06b6d4"></rect>' +
                    '<rect x="' + (gx + 0.6).toFixed(1) + '" y="' + astY.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + astH.toFixed(1) + '" rx="1.2" fill="#a855f7"></rect>' +
                    '<rect x="' + (padL + i * groupW).toFixed(1) + '" y="' + padT + '" width="' + groupW.toFixed(1) + '" height="' + plotH + '" fill="transparent"></rect>' +
                '</g>'
            );
        }).join('');

        return (
            '<div class="relative w-full" data-chart-wrap="reb-ast">' +
                '<div class="prop-chart-tooltip hidden pointer-events-none absolute z-20 px-2.5 py-1 rounded-lg bg-slate-950/95 border border-purpleAccent/60 font-mono text-[10px] font-bold text-white shadow-[0_0_16px_rgba(168,85,247,0.35)] whitespace-nowrap"></div>' +
                '<svg viewBox="0 0 ' + w + ' ' + h + '" class="w-full h-48 select-none overflow-visible" role="img" aria-label="Rebounds and Assists Last 25 Games">' +
                    '<line x1="' + padL + '" y1="' + padT + '" x2="' + (w - padR) + '" y2="' + padT + '" stroke="rgba(255,255,255,0.06)" stroke-width="1"></line>' +
                    '<line x1="' + padL + '" y1="' + (padT + plotH / 2).toFixed(1) + '" x2="' + (w - padR) + '" y2="' + (padT + plotH / 2).toFixed(1) + '" stroke="rgba(255,255,255,0.06)" stroke-width="1"></line>' +
                    '<line x1="' + padL + '" y1="' + (padT + plotH) + '" x2="' + (w - padR) + '" y2="' + (padT + plotH) + '" stroke="rgba(255,255,255,0.12)" stroke-width="1"></line>' +
                    '<text x="' + (padL - 4) + '" y="' + (padT + 3) + '" text-anchor="end" fill="#64748b" font-family="monospace" font-size="9">' + maxVal + '</text>' +
                    '<text x="' + (padL - 4) + '" y="' + (padT + plotH / 2 + 3).toFixed(1) + '" text-anchor="end" fill="#64748b" font-family="monospace" font-size="9">' + Math.round(maxVal / 2) + '</text>' +
                    '<text x="' + (padL - 4) + '" y="' + (padT + plotH + 3) + '" text-anchor="end" fill="#64748b" font-family="monospace" font-size="9">0</text>' +
                    barsHtml +
                    '<text x="' + padL + '" y="' + (h - 6) + '" text-anchor="start" fill="#64748b" font-family="monospace" font-size="9">' + escapeHtml(firstDate) + '</text>' +
                    '<text x="' + (padL + plotW / 2) + '" y="' + (h - 6) + '" text-anchor="middle" fill="#94a3b8" font-family="monospace" font-size="9">' + games.length + 'G REB / AST →</text>' +
                    '<text x="' + (w - padR) + '" y="' + (h - 6) + '" text-anchor="end" fill="#64748b" font-family="monospace" font-size="9">' + escapeHtml(lastDate) + '</text>' +
                '</svg>' +
            '</div>'
        );
    }

    function buildRebAstChartSvg(chronologicalLog) {
        return buildSecondaryChartSvg(chronologicalLog, 'nba');
    }

    function bindChartTooltips(rootEl) {
        if (!rootEl) return;
        rootEl.querySelectorAll('[data-chart-wrap]').forEach(function (wrap) {
            const tooltip = wrap.querySelector('.prop-chart-tooltip');
            const svg = wrap.querySelector('svg');
            if (!tooltip || !svg) return;

            function showTip(ptEl) {
                const text = ptEl.getAttribute('data-chart-tip');
                const tx = parseFloat(ptEl.getAttribute('data-tip-x'));
                const ty = parseFloat(ptEl.getAttribute('data-tip-y'));
                if (!text || !Number.isFinite(tx) || !Number.isFinite(ty)) return;

                tooltip.textContent = text;
                tooltip.classList.remove('hidden');

                const pctX = Math.max(12, Math.min(88, (tx / 440) * 100));
                const topPx = Math.max(2, (ty / 190) * svg.clientHeight - 30);
                tooltip.style.left = pctX + '%';
                tooltip.style.top = topPx + 'px';
                tooltip.style.transform = 'translateX(-50%)';
            }

            function hideTip() {
                tooltip.classList.add('hidden');
            }

            wrap.querySelectorAll('.prop-chart-point').forEach(function (ptEl) {
                ptEl.addEventListener('mouseenter', function () { showTip(ptEl); });
                ptEl.addEventListener('click', function () { showTip(ptEl); });
            });
            svg.addEventListener('mouseleave', hideTip);
        });
    }

    function buildPropContextPrompt(player, question) {
        const lg = player.league || 'nba';
        const deltaSign = player.trend_delta >= 0 ? '+' : '';
        if (lg === 'nfl') {
            const recent5 = sortGameLogRecentFirst(player.gamelog_json).slice(0, 5).map(function (g) {
                return `${g.date} vs ${g.opp || 'OPP'}: ${g.primary} ${player.primary_stat_label} / ${g.td} TD (${g.secondary})`;
            }).join('\n');
            return (
                `[NFL PLAYER PROP & TREND LAB CONTEXT]\n` +
                `Player: ${player.player_name} (${player.team_abbr} • ${player.position}) | GP: ${player.games_played}\n` +
                `Primary Prop: ${player.primary_stat_label} | Season Avg: ${player.season_primary.toFixed(1)} | L5 Avg: ${player.l5_primary.toFixed(1)} (${deltaSign}${player.trend_delta.toFixed(1)} trend delta)\n` +
                `Season TDs: ${player.season_tds} | Secondary Profile: ${player.secondary_line || 'N/A'}\n` +
                `Composite Form Score: ${player.form_score}/100 | Next Opponent: ${player.opponent_abbr || 'Off slate / Bye'}\n` +
                `Model Projection: ${player.expected_primary.toFixed(1)} ${player.primary_stat_label} | Benchmark Line: ${player.benchmark_line.toFixed(1)} | Over Prob: ${player.over_prob}% | Under Prob: ${player.under_prob}%\n` +
                `Last 5 Games:\n${recent5 || 'No recent gamelog entries'}\n\n` +
                `User Question: ${question}`
            );
        }
        if (lg === 'nhl') {
            const recent5 = sortGameLogRecentFirst(player.gamelog_json).slice(0, 5).map(function (g) {
                return `${g.date} vs ${g.opp || 'OPP'}: ${g.sog} SOG / ${g.g}G ${g.a}A (${g.pts} PTS, TOI ${g.toi})`;
            }).join('\n');
            return (
                `[NHL PLAYER PROP & TREND LAB CONTEXT]\n` +
                `Player: ${player.player_name} (${player.team_abbr} • ${player.position}) | GP: ${player.games_played}\n` +
                `Shots on Goal: ${player.season_sog.toFixed(1)} SOG/G | L5 SOG: ${player.l5_sog.toFixed(1)} (${deltaSign}${player.trend_delta.toFixed(1)} trend delta)\n` +
                `Scoring Splits: ${player.season_pts.toFixed(2)} PTS/G (${player.season_goals}G, ${player.season_assists}A) | L5 PTS/G: ${player.l5_pts.toFixed(2)}\n` +
                `Composite Form Score: ${player.form_score}/100 | Next Opponent: ${player.opponent_abbr || 'Not on tonight slate'}\n` +
                `Model Projections: ${player.expected_sog.toFixed(1)} SOG / ${player.expected_pts_skater.toFixed(2)} PTS | Benchmark SOG Line: ${player.benchmark_line.toFixed(1)} | Over Prob: ${player.over_prob}% | Under Prob: ${player.under_prob}%\n` +
                `Last 5 Games:\n${recent5 || 'No recent gamelog entries'}\n\n` +
                `User Question: ${question}`
            );
        }

        const recent5 = sortGameLogRecentFirst(player.gamelog_json).slice(0, 5).map(function (g) {
            return `${g.date} vs ${g.opp || 'OPP'}: ${g.pts} PTS / ${g.reb} REB / ${g.ast} AST (${g.fg_pct}% FG, ${g.min} MIN)`;
        }).join('\n');

        return (
            `[NBA PLAYER PROP & TREND LAB CONTEXT]\n` +
            `Player: ${player.player_name} (${player.team_abbr} • ${player.position}) | GP: ${player.games_played} | MPG: ${player.mpg.toFixed(1)}\n` +
            `Season Averages: ${player.season_ppg.toFixed(1)} PPG / ${player.season_rpg.toFixed(1)} RPG / ${player.season_apg.toFixed(1)} APG | FG%: ${player.fg_pct.toFixed(1)}%\n` +
            `Last 5 Splits: ${player.l5_ppg.toFixed(1)} PPG / ${player.l5_rpg.toFixed(1)} RPG / ${player.l5_apg.toFixed(1)} APG (${deltaSign}${player.pts_trend_delta.toFixed(1)} PTS trend delta)\n` +
            `Composite Form Score: ${player.form_score}/100\n` +
            `Next Opponent: ${player.opponent_abbr || 'Not on today slate'}\n` +
            `Model Projections: ${player.expected_pts.toFixed(1)} PTS / ${player.expected_reb.toFixed(1)} REB / ${player.expected_ast.toFixed(1)} AST\n` +
            `Benchmark PTS Line: ${player.benchmark_pts_line.toFixed(1)} | Over Prob: ${player.over_pts_prob}% | Under Prob: ${player.under_pts_prob}%\n` +
            `Last 5 Games:\n${recent5 || 'No recent gamelog entries'}\n\n` +
            `User Question: ${question}`
        );
    }

    // ============================================================
    // TRANSACTIONS PARSING & CLASSIFICATION
    // ============================================================
    function canonicalizeLeagueTxAbbr(league, rawAbbr) {
        const clean = String(rawAbbr || '').trim().toUpperCase();
        if (!clean) return '';
        const lg = (league === 'nfl' || league === 'nhl') ? league : 'nba';
        if (lg === 'nfl') return NFL_TEAM_ABBR_ALIASES[clean] || clean;
        if (lg === 'nhl') return NHL_TEAM_ABBR_ALIASES[clean] || clean;
        return NBA_TEAM_ABBR_ALIASES[clean] || clean;
    }

    function getLeagueTxLogoUrl(league, canonicalAbbr, espnLogo) {
        const lg = (league === 'nfl' || league === 'nhl') ? league : 'nba';
        if (lg === 'nfl') {
            if (typeof window !== 'undefined' && typeof window.getNflLogoUrl === 'function') {
                return window.getNflLogoUrl(canonicalAbbr) || espnLogo;
            }
            return espnLogo || `https://a.espncdn.com/i/teamlogos/nfl/500/${canonicalAbbr.toLowerCase()}.png`;
        }
        if (lg === 'nhl') {
            if (typeof window !== 'undefined' && typeof window.getNhlLogoUrl === 'function') {
                return window.getNhlLogoUrl(canonicalAbbr) || espnLogo;
            }
            return espnLogo || `https://assets.nhle.com/logos/nhl/svg/${canonicalAbbr}_dark.svg`;
        }
        return getNbaLogoUrl(canonicalAbbr) || espnLogo;
    }

    function classifyTransaction(tx) {
        const typeStr = String((tx && tx.type) || '').toLowerCase();
        const desc = String((tx && tx.description) || '').toLowerCase();
        const combined = `${typeStr} ${desc}`;
        if (/\b(trade|traded|acquired|cash considerations|draft rights)\b/.test(combined)) return 'TRADE';
        if (/\b(waived|waive|released|release|bought out|buyout|cut|terminated)\b/.test(combined)) return 'WAIVER';
        if (/\b(signed|sign|re-signed|two-way|rest-of-season|10-day|contract|claimed|extension)\b/.test(combined)) return 'SIGNING';
        return 'ROSTER';
    }

    function normalizeTransaction(raw, league) {
        if (!raw || typeof raw !== 'object') return null;
        const lg = (league === 'nfl' || league === 'nhl') ? league : 'nba';
        const teamObj = raw.team && typeof raw.team === 'object' ? raw.team : {};
        const rawAbbr = String(teamObj.abbreviation || raw.team_abbr || lg.toUpperCase()).trim().toUpperCase();
        const teamAbbr = canonicalizeLeagueTxAbbr(lg, rawAbbr);
        const logos = Array.isArray(teamObj.logos) ? teamObj.logos : [];
        const espnLogo = logos.length > 0 && logos[0].href ? String(logos[0].href) : '';
        const desc = String(raw.description || raw.text || '').trim();
        if (!desc) return null;
        const category = classifyTransaction({ type: raw.type, description: desc });

        return {
            id: String(raw.id || `${lg}_${raw.date || ''}_${teamAbbr}_${desc.slice(0, 24)}`),
            league: lg,
            date: raw.date ? String(raw.date) : '',
            description: desc,
            team_abbr: teamAbbr,
            team_name: String(teamObj.displayName || teamObj.name || teamAbbr),
            team_logo: getLeagueTxLogoUrl(lg, teamAbbr, espnLogo),
            category: category
        };
    }

    function filterTransactions(list, filters) {
        const items = Array.isArray(list) ? list : [];
        const f = filters || txFilters;
        return items.filter(function (tx) {
            if (f.category === 'TRADES' && tx.category !== 'TRADE') return false;
            if (f.category === 'SIGNINGS' && tx.category !== 'SIGNING') return false;
            if (f.category === 'WAIVERS' && tx.category !== 'WAIVER') return false;
            if (f.team && f.team !== 'ALL' && tx.team_abbr !== f.team) return false;
            return true;
        });
    }

    // ============================================================
    // SUPABASE & ESPN DATA LOADERS
    // ============================================================
    async function fetchPlayerProps(forceReload, league) {
        const lg = (league === 'nfl' || league === 'nhl') ? league : 'nba';
        if (!forceReload && Array.isArray(cachedPlayersByLeague[lg])) {
            return cachedPlayersByLeague[lg];
        }
        if (!forceReload && playersLoadPromiseByLeague[lg]) {
            return playersLoadPromiseByLeague[lg];
        }

        const cfg = PROP_LEAGUE_CONFIG[lg] || PROP_LEAGUE_CONFIG.nba;
        playersLoadErrorByLeague[lg] = null;
        playersLoadPromiseByLeague[lg] = (async function () {
            try {
                const activeDb = window.db || (typeof db !== 'undefined' ? db : null);
                if (!activeDb || typeof activeDb.from !== 'function') {
                    throw new Error('Supabase client unavailable');
                }
                const { data, error } = await activeDb
                    .from(cfg.table)
                    .select('*')
                    .order(cfg.orderCol, { ascending: false });

                if (error) throw error;
                const normalized = (Array.isArray(data) ? data : []).map(function (row) {
                    return normalizePlayerRow(row, lg);
                }).filter(Boolean);
                cachedPlayersByLeague[lg] = normalized;
                return normalized;
            } catch (err) {
                playersLoadErrorByLeague[lg] = (err && err.message) ? err.message : `Unable to load ${lg.toUpperCase()} player props.`;
                return cachedPlayersByLeague[lg] || [];
            } finally {
                playersLoadPromiseByLeague[lg] = null;
            }
        })();

        return playersLoadPromiseByLeague[lg];
    }

    async function fetchNbaTransactions(forceReload, league) {
        const lg = (league === 'nfl' || league === 'nhl') ? league : 'nba';
        const now = Date.now();
        if (!forceReload && Array.isArray(cachedTransactionsByLeague[lg]) && (now - transactionsFetchedAtByLeague[lg]) < TRANSACTIONS_CACHE_TTL_MS) {
            return cachedTransactionsByLeague[lg];
        }
        if (!forceReload && transactionsLoadPromiseByLeague[lg]) {
            return transactionsLoadPromiseByLeague[lg];
        }

        transactionsLoadErrorByLeague[lg] = null;
        const endpoint = ESPN_TRANSACTIONS_ENDPOINTS[lg] || ESPN_TRANSACTIONS_ENDPOINTS.nba;
        transactionsLoadPromiseByLeague[lg] = (async function () {
            try {
                const resp = await fetch(endpoint, {
                    method: 'GET',
                    headers: { 'Accept': 'application/json' }
                });
                if (!resp.ok) throw new Error(`ESPN HTTP ${resp.status}`);
                const data = await resp.json();
                const rawList = Array.isArray(data && data.transactions)
                    ? data.transactions
                    : (Array.isArray(data && data.items) ? data.items : []);
                const normalized = rawList.map(function (row) { return normalizeTransaction(row, lg); }).filter(Boolean);
                cachedTransactionsByLeague[lg] = normalized;
                transactionsFetchedAtByLeague[lg] = Date.now();
                return normalized;
            } catch (err) {
                transactionsLoadErrorByLeague[lg] = (err && err.message) ? err.message : `Unable to load live ${lg.toUpperCase()} transactions.`;
                return cachedTransactionsByLeague[lg] || [];
            } finally {
                transactionsLoadPromiseByLeague[lg] = null;
            }
        })();

        return transactionsLoadPromiseByLeague[lg];
    }

    // ============================================================
    // RENDER PLAYER PROPS SUB-VIEW
    // ============================================================
    function renderPosButtonsHtml(league) {
        const cfg = PROP_LEAGUE_CONFIG[league] || PROP_LEAGUE_CONFIG.nba;
        return '<span class="font-mono text-[9px] uppercase tracking-widest text-slate-500 mr-1 hidden sm:inline">POS</span>' +
            cfg.positions.map(function (pos) {
                const active = propFilters.position === pos;
                const cls = active
                    ? 'prop-pos-btn px-2.5 py-1.5 rounded-lg font-mono text-[11px] font-bold uppercase bg-white text-background transition-all cursor-pointer'
                    : 'prop-pos-btn px-2.5 py-1.5 rounded-lg font-mono text-[11px] font-bold uppercase bg-white/5 text-slate-300 hover:text-white border border-white/10 transition-all cursor-pointer';
                return '<button type="button" data-prop-pos-filter="' + pos + '" class="' + cls + '">' + pos + '</button>';
            }).join('');
    }

    function bindPropPosButtonEvents() {
        document.querySelectorAll('.prop-pos-btn').forEach(function (btn) {
            btn.addEventListener('click', function () {
                propFilters.position = btn.getAttribute('data-prop-pos-filter') || 'ALL';
                syncPropsToolbarStyles();
                renderPropsGrid();
            });
        });
    }

    function syncPropsLeagueControls(league) {
        const lg = (league === 'nfl' || league === 'nhl') ? league : 'nba';
        const cfg = PROP_LEAGUE_CONFIG[lg] || PROP_LEAGUE_CONFIG.nba;
        const posGroup = document.getElementById('prop-pos-group');
        if (posGroup) {
            if (!cfg.positions.includes(propFilters.position)) {
                propFilters.position = 'ALL';
            }
            posGroup.innerHTML = renderPosButtonsHtml(lg);
            bindPropPosButtonEvents();
        }
        const sortSelect = document.getElementById('prop-sort-select');
        if (sortSelect) {
            const currentVal = propFilters.sortBy || 'edge';
            sortSelect.innerHTML = cfg.sortOptions.map(function (opt) {
                return '<option value="' + opt.value + '">' + escapeHtml(opt.label) + '</option>';
            }).join('');
            const validOpt = cfg.sortOptions.some(function (o) { return o.value === currentVal; });
            propFilters.sortBy = validOpt ? currentVal : 'edge';
            sortSelect.value = propFilters.sortBy;
        }
        const tonightLabel = document.getElementById('prop-tonight-label');
        if (tonightLabel) {
            tonightLabel.textContent = lg === 'nfl' ? 'ON THIS SLATE' : 'PLAYING TONIGHT';
        }
    }

    function ensurePropsShell() {
        injectPlayerPropThemeStyles();
        const root = document.getElementById('fo-subview-props');
        if (!root) return null;
        if (propsShellRendered && document.getElementById('props-cards-grid')) {
            syncPropsLeagueControls(activePropLeague);
            return root;
        }

        root.innerHTML =
            '<!-- Top Leaders Telemetry Strip -->' +
            '<section id="props-leaders-strip" class="grid grid-cols-1 md:grid-cols-3 gap-3"></section>' +

            '<!-- Filter & Sort Toolbar -->' +
            '<section class="sticky top-20 z-30 bg-background/90 backdrop-blur-xl border border-white/10 rounded-2xl p-3 sm:p-4 shadow-xl space-y-3">' +
                '<div class="flex flex-wrap items-center justify-between gap-2.5">' +
                    '<div class="flex flex-wrap items-center gap-2">' +
                        '<button type="button" id="prop-filter-tonight" aria-pressed="false" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-white/5 text-slate-300 hover:text-white border border-white/15 hover:border-neon/50 transition-all cursor-pointer shrink-0">' +
                            '<span class="w-1.5 h-1.5 rounded-full bg-neon animate-pulse"></span>' +
                            '<span id="prop-tonight-label">PLAYING TONIGHT</span>' +
                            '<span id="prop-tonight-count" class="px-1.5 py-0.5 rounded bg-white/10 text-[9px] tabular-nums">0</span>' +
                        '</button>' +
                        '<button type="button" id="prop-filter-hot" aria-pressed="false" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-white/5 text-slate-300 hover:text-white border border-white/15 hover:border-amber-400/50 transition-all cursor-pointer shrink-0">' +
                            '<span>&#128293; HOT FORM (70+)</span>' +
                        '</button>' +
                        '<button type="button" id="prop-filter-high-edge" aria-pressed="false" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-white/5 text-slate-300 hover:text-white border border-white/15 hover:border-cyanAccent/50 transition-all cursor-pointer shrink-0">' +
                            '<span>&#9889; HIGH EDGE (60%+)</span>' +
                        '</button>' +
                    '</div>' +

                    '<div class="flex flex-wrap items-center gap-2">' +
                        '<div id="prop-pos-group" class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Position Filter">' +
                            renderPosButtonsHtml(activePropLeague) +
                        '</div>' +
                        '<div id="prop-lab-freshness-slot" class="flex items-center max-w-full"></div>' +
                    '</div>' +
                '</div>' +

                '<div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">' +
                    '<div class="sm:col-span-8 relative">' +
                        '<svg class="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>' +
                        '<input type="text" id="prop-search-input" placeholder="Search player or team..." autocomplete="off" class="w-full bg-black/60 border border-white/15 focus:border-cyanAccent rounded-xl pl-10 pr-4 py-2 text-xs sm:text-sm font-mono text-white placeholder-slate-500 focus:outline-none transition-colors">' +
                    '</div>' +
                    '<div class="sm:col-span-4 flex items-center gap-2">' +
                        '<label for="prop-sort-select" class="font-mono text-[10px] uppercase tracking-widest text-slate-400 shrink-0">SORT</label>' +
                        '<select id="prop-sort-select" class="w-full bg-black/60 border border-white/15 focus:border-cyanAccent rounded-xl px-3 py-2 text-xs sm:text-sm font-mono text-white focus:outline-none transition-colors cursor-pointer">' +
                            (PROP_LEAGUE_CONFIG[activePropLeague] || PROP_LEAGUE_CONFIG.nba).sortOptions.map(function (opt) {
                                return '<option value="' + opt.value + '">' + escapeHtml(opt.label) + '</option>';
                            }).join('') +
                        '</select>' +
                    '</div>' +
                '</div>' +
            '</section>' +

            '<div id="props-loading-skeleton" class="hidden grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">' +
                '<div class="h-56 rounded-2xl bg-studio/50 border border-white/10 animate-pulse"></div>' +
                '<div class="h-56 rounded-2xl bg-studio/50 border border-white/10 animate-pulse"></div>' +
                '<div class="h-56 rounded-2xl bg-studio/50 border border-white/10 animate-pulse hidden md:block"></div>' +
            '</div>' +
            '<div id="props-correlation-banner" role="alert" class="hidden bg-amber-500/12 border border-amber-400/45 text-amber-200 rounded-2xl px-3.5 py-2.5 shadow-[0_0_20px_rgba(245,158,11,0.14)]"></div>' +
            '<div id="props-cards-grid" class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5"></div>' +
            '<div id="props-empty-state" class="hidden bg-studio/50 border border-white/10 rounded-2xl p-8 text-center">' +
                '<div id="props-empty-title" class="font-mono text-xs uppercase tracking-widest text-amber-300 mb-2">NO MATCHING PLAYER PROPS</div>' +
                '<p id="props-empty-desc" class="font-mono text-xs text-slate-400 mb-4">Adjust position, edge, or search filters to view tracked players.</p>' +
                '<button type="button" id="props-reset-filters-btn" class="px-4 py-2 rounded-xl bg-cyanAccent/15 hover:bg-cyanAccent text-cyanAccent hover:text-background border border-cyanAccent/40 font-mono text-xs font-bold uppercase tracking-wider transition-all cursor-pointer">RESET PROP FILTERS</button>' +
            '</div>';

        propsShellRendered = true;
        bindPropsToolbarEvents();
        syncPropsLeagueControls(activePropLeague);
        return root;
    }

    function syncPropsToolbarStyles() {
        const players = Array.isArray(cachedPlayersByLeague[activePropLeague]) ? cachedPlayersByLeague[activePropLeague] : [];
        const tonightCount = players.filter(function (p) { return Boolean(p.opponent_abbr); }).length;

        const tonightCountEl = document.getElementById('prop-tonight-count');
        if (tonightCountEl) tonightCountEl.textContent = String(tonightCount);

        const tonightBtn = document.getElementById('prop-filter-tonight');
        if (tonightBtn) {
            tonightBtn.setAttribute('aria-pressed', propFilters.tonightOnly ? 'true' : 'false');
            tonightBtn.className = propFilters.tonightOnly
                ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-black uppercase tracking-wider bg-neon text-background border border-neon shadow-[0_0_16px_rgba(57,255,20,0.38)] transition-all cursor-pointer shrink-0'
                : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-white/5 text-slate-300 hover:text-white border border-white/15 hover:border-neon/50 transition-all cursor-pointer shrink-0';
        }

        const hotBtn = document.getElementById('prop-filter-hot');
        if (hotBtn) {
            hotBtn.setAttribute('aria-pressed', propFilters.hotFormOnly ? 'true' : 'false');
            hotBtn.className = propFilters.hotFormOnly
                ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-black uppercase tracking-wider bg-amber-400 text-background border border-amber-300 shadow-[0_0_16px_rgba(245,158,11,0.38)] transition-all cursor-pointer shrink-0'
                : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-white/5 text-slate-300 hover:text-white border border-white/15 hover:border-amber-400/50 transition-all cursor-pointer shrink-0';
        }

        const edgeBtn = document.getElementById('prop-filter-high-edge');
        if (edgeBtn) {
            edgeBtn.setAttribute('aria-pressed', propFilters.highEdgeOnly ? 'true' : 'false');
            edgeBtn.className = propFilters.highEdgeOnly
                ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-black uppercase tracking-wider bg-cyanAccent text-background border border-cyanAccent shadow-[0_0_16px_rgba(6,182,212,0.38)] transition-all cursor-pointer shrink-0'
                : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-white/5 text-slate-300 hover:text-white border border-white/15 hover:border-cyanAccent/50 transition-all cursor-pointer shrink-0';
        }

        document.querySelectorAll('.prop-pos-btn').forEach(function (btn) {
            const pos = btn.getAttribute('data-prop-pos-filter');
            btn.className = pos === propFilters.position
                ? 'prop-pos-btn px-2.5 py-1.5 rounded-lg font-mono text-[11px] font-bold uppercase bg-white text-background transition-all cursor-pointer'
                : 'prop-pos-btn px-2.5 py-1.5 rounded-lg font-mono text-[11px] font-bold uppercase bg-white/5 text-slate-300 hover:text-white border border-white/10 transition-all cursor-pointer';
        });
    }

    function bindPropsToolbarEvents() {
        const tonightBtn = document.getElementById('prop-filter-tonight');
        const hotBtn = document.getElementById('prop-filter-hot');
        const edgeBtn = document.getElementById('prop-filter-high-edge');
        const searchInput = document.getElementById('prop-search-input');
        const sortSelect = document.getElementById('prop-sort-select');
        const resetBtn = document.getElementById('props-reset-filters-btn');

        if (tonightBtn) {
            tonightBtn.addEventListener('click', function () {
                propFilters.tonightOnly = !propFilters.tonightOnly;
                syncPropsToolbarStyles();
                renderPropsGrid();
            });
        }
        if (hotBtn) {
            hotBtn.addEventListener('click', function () {
                propFilters.hotFormOnly = !propFilters.hotFormOnly;
                syncPropsToolbarStyles();
                renderPropsGrid();
            });
        }
        if (edgeBtn) {
            edgeBtn.addEventListener('click', function () {
                propFilters.highEdgeOnly = !propFilters.highEdgeOnly;
                syncPropsToolbarStyles();
                renderPropsGrid();
            });
        }
        bindPropPosButtonEvents();
        if (searchInput) {
            searchInput.addEventListener('input', function () {
                propFilters.search = searchInput.value || '';
                renderPropsGrid();
            });
        }
        if (sortSelect) {
            sortSelect.addEventListener('change', function () {
                propFilters.sortBy = sortSelect.value || 'edge';
                renderPropsGrid();
            });
        }
        if (resetBtn) {
            resetBtn.addEventListener('click', function () {
                propFilters = {
                    tonightOnly: false,
                    hotFormOnly: false,
                    highEdgeOnly: false,
                    position: 'ALL',
                    search: '',
                    sortBy: 'edge'
                };
                if (searchInput) searchInput.value = '';
                if (sortSelect) sortSelect.value = 'edge';
                syncPropsToolbarStyles();
                renderPropsGrid();
            });
        }
    }

    function renderPropsLeadersStrip() {
        const container = document.getElementById('props-leaders-strip');
        if (!container) return;
        const lg = activePropLeague;
        const players = cachedPlayersByLeague[lg] || [];
        const leaders = computeLeadersStrip(players, lg);

        let slots;
        if (lg === 'nfl') {
            slots = [
                { title: 'PASSING LEADER (QB)', badge: 'YPG', accent: 'text-neon', border: 'border-neon/30 hover:border-neon/70', player: leaders.pass, stat: leaders.pass ? `${leaders.pass.season_primary.toFixed(1)} YPG` : '—' },
                { title: 'RUSHING LEADER (RB)', badge: 'YPG', accent: 'text-cyanAccent', border: 'border-cyanAccent/30 hover:border-cyanAccent/70', player: leaders.rush, stat: leaders.rush ? `${leaders.rush.season_primary.toFixed(1)} YPG` : '—' },
                { title: 'RECEIVING LEADER (WR/TE)', badge: 'YPG', accent: 'text-brand', border: 'border-amber-400/30 hover:border-amber-400/70', player: leaders.rec, stat: leaders.rec ? `${leaders.rec.season_primary.toFixed(1)} YPG` : '—' }
            ];
        } else if (lg === 'nhl') {
            slots = [
                { title: 'SHOTS LEADER (SOG/G)', badge: 'SOG', accent: 'text-cyanAccent', border: 'border-cyanAccent/30 hover:border-cyanAccent/70', player: leaders.sog, stat: leaders.sog ? `${leaders.sog.season_primary.toFixed(1)} SOG` : '—' },
                { title: 'GOALS LEADER', badge: 'GOALS', accent: 'text-neon', border: 'border-neon/30 hover:border-neon/70', player: leaders.goals, stat: leaders.goals ? `${leaders.goals.season_goals} G` : '—' },
                { title: 'POINTS LEADER', badge: 'P/G', accent: 'text-brand', border: 'border-amber-400/30 hover:border-amber-400/70', player: leaders.pts, stat: leaders.pts ? `${leaders.pts.season_pts.toFixed(2)} P/G` : '—' }
            ];
        } else {
            slots = [
                { title: 'SCORING LEADER', badge: 'PPG', accent: 'text-neon', border: 'border-neon/30 hover:border-neon/70', player: leaders.ppg, stat: leaders.ppg ? `${leaders.ppg.season_ppg.toFixed(1)} PPG` : '—' },
                { title: 'PLAYMAKING LEADER', badge: 'APG', accent: 'text-cyanAccent', border: 'border-cyanAccent/30 hover:border-cyanAccent/70', player: leaders.apg, stat: leaders.apg ? `${leaders.apg.season_apg.toFixed(1)} APG` : '—' },
                { title: 'GLASS LEADER', badge: 'RPG', accent: 'text-brand', border: 'border-amber-400/30 hover:border-amber-400/70', player: leaders.rpg, stat: leaders.rpg ? `${leaders.rpg.season_rpg.toFixed(1)} RPG` : '—' }
            ];
        }

        container.innerHTML = slots.map(function (s) {
            if (!s.player) {
                return '<div class="bg-studio/55 border border-white/10 rounded-2xl p-4 h-24 animate-pulse"></div>';
            }
            const p = s.player;
            return (
                '<button type="button" data-open-prop-id="' + escapeHtml(p.athlete_id) + '" data-open-prop-league="' + escapeHtml(lg) + '" class="prop-leader-card text-left bg-studio/70 hover:bg-studio/95 backdrop-blur-xl border ' + s.border + ' rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3 transition-all cursor-pointer shadow-lg">' +
                    '<div class="flex items-center gap-3 min-w-0">' +
                        renderPlayerAvatarHtml(p, 'w-11 h-11') +
                        '<div class="min-w-0">' +
                            '<div class="font-mono text-[9px] uppercase tracking-widest text-slate-400">' + s.title + '</div>' +
                            '<div class="font-heading font-black text-sm text-white truncate mt-0.5">' + escapeHtml(p.player_name) + '</div>' +
                            '<div class="font-mono text-[10px] text-slate-400 uppercase">' + escapeHtml(p.team_abbr) + ' • ' + escapeHtml(p.position) + '</div>' +
                        '</div>' +
                    '</div>' +
                    '<div class="text-right shrink-0">' +
                        '<div class="font-mono font-black text-lg tabular-nums ' + s.accent + '">' + escapeHtml(s.stat) + '</div>' +
                        '<div class="font-mono text-[9px] text-slate-400 uppercase">FORM ' + p.form_score + '</div>' +
                    '</div>' +
                '</button>'
            );
        }).join('');

        container.querySelectorAll('[data-open-prop-id]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                const aid = btn.getAttribute('data-open-prop-id');
                const propLg = btn.getAttribute('data-open-prop-league');
                if (aid) openPlayerPropModal(aid, propLg || lg);
            });
        });
    }

    function renderPropsGrid() {
        const grid = document.getElementById('props-cards-grid');
        const emptyEl = document.getElementById('props-empty-state');
        const skel = document.getElementById('props-loading-skeleton');
        if (skel) skel.classList.add('hidden');
        if (!grid || !emptyEl) return;

        const lg = activePropLeague;
        const players = cachedPlayersByLeague[lg];
        const loadErr = playersLoadErrorByLeague[lg];
        const propFreshSlot = document.getElementById('prop-lab-freshness-slot');
        if (propFreshSlot) {
            const latestPropIso = findLatestTelemetryIso(players || []);
            propFreshSlot.innerHTML = latestPropIso ? renderTelemetryFreshnessPillHtml(latestPropIso, 'full') : '';
        }

        if (loadErr && (!players || players.length === 0)) {
            renderCorrelationBanner([], lg);
            grid.classList.add('hidden');
            grid.innerHTML = '';
            const t = document.getElementById('props-empty-title');
            const d = document.getElementById('props-empty-desc');
            if (t) t.textContent = lg.toUpperCase() + ' PLAYER PROPS SYNC UNAVAILABLE';
            if (d) d.textContent = loadErr;
            emptyEl.classList.remove('hidden');
            return;
        }

        const list = filterAndSortPlayers(players || [], propFilters);
        if (list.length === 0) {
            renderCorrelationBanner([], lg);
            grid.classList.add('hidden');
            grid.innerHTML = '';
            const t = document.getElementById('props-empty-title');
            const d = document.getElementById('props-empty-desc');
            if (t) t.textContent = 'NO MATCHING ' + lg.toUpperCase() + ' PLAYER PROPS';
            if (d) d.textContent = 'Adjust position, edge, or search filters to view tracked ' + lg.toUpperCase() + ' players.';
            emptyEl.classList.remove('hidden');
            return;
        }

        emptyEl.classList.add('hidden');
        grid.classList.remove('hidden');
        renderCorrelationBanner(list, lg);

        grid.innerHTML = list.map(function (p) {
            const formMeta = getFormBadgeMeta(p.form_score);
            const reliabilityPillHtml = renderSampleReliabilityPillHtml(p, lg);
            const rangeBarHtml = renderPropRangeBarHtml(p, lg);
            const overHot = p.over_prob >= 58;
            const underHot = p.under_prob >= 58;
            const overBoxCls = overHot
                ? 'prop-stat-box prop-box-over-hot bg-neon/10 border-neon/50 shadow-[0_0_14px_rgba(57,255,20,0.14)]'
                : 'prop-stat-box bg-black/45 border-white/10';
            const overValCls = overHot ? 'prop-prob-val text-neon' : 'prop-prob-val prop-prob-neutral text-slate-100';
            const underBoxCls = underHot
                ? 'prop-stat-box prop-box-under-hot bg-amber-500/12 border-rose-400/50 shadow-[0_0_14px_rgba(245,158,11,0.14)]'
                : 'prop-stat-box bg-black/45 border-white/10';
            const underValCls = underHot ? 'prop-prob-val text-amber-300' : 'prop-prob-val prop-prob-neutral text-slate-100';

            const deltaThreshold = lg === 'nhl' ? 0.3 : 1.5;
            const deltaSign = p.trend_delta >= 0 ? '+' : '';
            const deltaCls = p.trend_delta >= deltaThreshold
                ? 'text-neon'
                : (p.trend_delta <= -deltaThreshold ? 'text-rose-400' : 'text-slate-300');

            const oppBadgeHtml = p.opponent_abbr
                ? '<span class="prop-opp-slate-pill inline-flex items-center gap-1 px-2 py-0.5 rounded bg-cyanAccent/15 border border-cyanAccent/45 font-mono text-[9px] font-black uppercase tracking-wider text-cyanAccent">vs. ' + escapeHtml(p.opponent_abbr) + '</span>'
                : '<span class="inline-flex items-center px-2 py-0.5 rounded bg-white/5 border border-white/10 font-mono text-[9px] uppercase tracking-wider text-slate-400">OFF SLATE</span>';

            let expectedMainHtml;
            let expectedSubHtml;
            let seasonFooterHtml;
            let l5FooterHtml;
            let ctaLabel;

            if (lg === 'nfl') {
                expectedMainHtml = p.expected_primary.toFixed(1) + ' <span class="text-[10px] font-bold opacity-80">YDS</span>';
                expectedSubHtml = escapeHtml(p.primary_stat_label);
                seasonFooterHtml = 'Season: <strong class="text-slate-200">' + p.season_primary.toFixed(1) + ' YPG • ' + p.season_tds + ' TD</strong>';
                l5FooterHtml = 'L5: ' + deltaSign + p.trend_delta.toFixed(1) + ' YDS';
                ctaLabel = 'VIEW ' + (p.gamelog_json.length || 15) + 'G TRENDS →';
            } else if (lg === 'nhl') {
                expectedMainHtml = p.expected_primary.toFixed(1) + ' <span class="text-[10px] font-bold opacity-80">SOG</span>';
                expectedSubHtml = p.expected_pts_skater.toFixed(2) + ' PTS/G';
                seasonFooterHtml = 'Season: <strong class="text-slate-200">' + p.season_sog.toFixed(1) + ' SOG • ' + p.season_goals + 'G ' + p.season_assists + 'A</strong>';
                l5FooterHtml = 'L5: ' + deltaSign + p.trend_delta.toFixed(1) + ' SOG';
                ctaLabel = 'VIEW 25G TRENDS →';
            } else {
                expectedMainHtml = p.expected_pts.toFixed(1) + ' <span class="text-[10px] font-bold opacity-80">PTS</span>';
                expectedSubHtml = p.expected_reb.toFixed(1) + 'R • ' + p.expected_ast.toFixed(1) + 'A';
                seasonFooterHtml = 'Season: <strong class="text-slate-200">' + p.season_ppg.toFixed(1) + ' / ' + p.season_rpg.toFixed(1) + ' / ' + p.season_apg.toFixed(1) + '</strong>';
                l5FooterHtml = 'L5: ' + deltaSign + p.pts_trend_delta.toFixed(1) + ' PTS';
                ctaLabel = 'VIEW 25G TRENDS →';
            }

            const hr = computeHitRates(p.gamelog_json, p.benchmark_line, lg);
            const wlApi = getSharedWatchlistApi();
            const isWatched = wlApi.isPlayerWatched(lg, p.athlete_id);
            const starChar = isWatched ? '★' : '☆';
            const starBtnCls = isWatched
                ? 'bg-amber-400/20 border-amber-400/60 text-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.25)]'
                : 'bg-white/5 hover:bg-amber-400/10 border-white/15 hover:border-amber-400/50 text-slate-400 hover:text-amber-300';

            let hitRateRowHtml = '';
            if (hr.valid && hr.l20Total > 0) {
                const l5Cls = hr.l5Pct >= 70 ? 'text-neon font-black prop-hit-hot' : 'text-slate-300 font-bold prop-hit-neutral';
                const l10Cls = hr.l10Pct >= 70 ? 'text-neon font-black prop-hit-hot' : 'text-slate-300 font-bold prop-hit-neutral';
                const l20Cls = hr.l20Pct >= 70 ? 'text-neon font-black prop-hit-hot' : 'text-slate-300 font-bold prop-hit-neutral';
                const dotsHtml = hr.dots.map(function (hit, idx) {
                    const d = hr.dotDetails[idx];
                    const tip = d ? `${d.date || 'Game'} vs ${d.opp || 'OPP'}: ${d.value} ${p.unit_short}` : (hit ? 'Hit' : 'Miss');
                    return '<span title="' + escapeHtml(tip) + '" class="inline-block w-1.5 h-1.5 rounded-full ' + (hit ? 'bg-neon shadow-[0_0_4px_rgba(57,255,20,0.65)] prop-dot-hit' : 'bg-slate-700/60 prop-dot-miss') + '"></span>';
                }).join('');

                hitRateRowHtml =
                    '<div class="prop-hitrate-row bg-black/35 border border-white/10 rounded-xl px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">' +
                        '<div class="font-mono text-[9.5px] sm:text-[10px] leading-none flex flex-wrap items-center gap-1 tabular-nums">' +
                            '<span class="' + l5Cls + '">L5: ' + hr.l5Hits + '/' + hr.l5Total + '</span>' +
                            '<span class="text-slate-500">•</span>' +
                            '<span class="' + l10Cls + '">L10: ' + hr.l10Hits + '/' + hr.l10Total + '</span>' +
                            '<span class="text-slate-500">•</span>' +
                            '<span class="' + l20Cls + '">L20: ' + hr.l20Hits + '/' + hr.l20Total + ' (' + hr.l20Pct + '%)</span>' +
                        '</div>' +
                        '<div class="flex items-center gap-[2.5px] shrink-0" aria-label="Last ' + hr.l20Total + ' games hit rate dots">' +
                            dotsHtml +
                        '</div>' +
                    '</div>';
            }

            return (
                '<article data-prop-athlete-id="' + escapeHtml(p.athlete_id) + '" data-prop-league="' + escapeHtml(lg) + '" tabindex="0" role="button" aria-label="Open ' + escapeHtml(p.player_name) + ' Trends" ' +
                    'class="prop-player-card terminal-panel group bg-studio/65 hover:bg-studio/90 backdrop-blur-xl border border-white/10 hover:border-cyanAccent/55 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3.5 shadow-xl hover:shadow-[0_0_28px_rgba(6,182,212,0.16)] transition-all duration-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-cyanAccent">' +
                    '<div class="space-y-3">' +
                        '<div class="flex items-start gap-3 min-w-0">' +
                            renderPlayerAvatarHtml(p, 'w-12 h-12') +
                            '<div class="min-w-0 flex-1">' +
                                '<h3 class="font-heading font-black text-sm sm:text-base text-white group-hover:text-cyanAccent transition-colors leading-snug break-words">' + escapeHtml(p.player_name) + '</h3>' +
                                '<div class="flex flex-wrap items-center gap-1.5 mt-1.5">' +
                                    '<span class="font-mono text-[10px] font-bold uppercase text-slate-300">' + escapeHtml(p.team_abbr) + ' • ' + escapeHtml(p.position) + '</span>' +
                                    oppBadgeHtml +
                                    '<span class="px-2 py-0.5 rounded-md border font-mono text-[9px] font-black uppercase tracking-wider shrink-0 ' + formMeta.cls + '">' + escapeHtml(formMeta.label) + '</span>' +
                                    reliabilityPillHtml +
                                '</div>' +
                            '</div>' +
                            '<button type="button" data-watchlist-toggle="player" data-watchlist-league="' + escapeHtml(lg) + '" data-watchlist-id="' + escapeHtml(p.athlete_id) + '" data-watched="' + (isWatched ? 'true' : 'false') + '" aria-pressed="' + (isWatched ? 'true' : 'false') + '" title="' + (isWatched ? 'Remove from My Watchlist' : 'Add to My Watchlist') + '" aria-label="Toggle ' + escapeHtml(p.player_name) + ' Watchlist" ' +
                                'class="fo-watchlist-star-btn shrink-0 w-7 h-7 rounded-lg border flex items-center justify-center text-xs leading-none transition-all cursor-pointer ' + starBtnCls + '">' +
                                starChar +
                            '</button>' +
                        '</div>' +

                        '<div class="grid grid-cols-3 gap-2 text-center">' +
                            '<div class="prop-stat-box bg-black/50 border border-white/10 rounded-xl px-1.5 py-2.5">' +
                                '<div class="font-mono text-[8.5px] text-slate-400 uppercase tracking-wider">EXPECTED</div>' +
                                '<div class="prop-expected-value font-mono font-black text-sm sm:text-base text-white tabular-nums mt-0.5 whitespace-nowrap">' + expectedMainHtml + '</div>' +
                                '<div class="font-mono text-[9px] text-slate-400 tabular-nums mt-0.5 whitespace-nowrap">' + expectedSubHtml + '</div>' +
                            '</div>' +
                            '<div class="border rounded-xl px-1.5 py-2.5 ' + overBoxCls + '">' +
                                '<div class="font-mono text-[8.5px] text-slate-400 uppercase tracking-wider">OVER ' + p.benchmark_line.toFixed(1) + '</div>' +
                                '<div class="font-mono font-black text-sm sm:text-base tabular-nums mt-1 ' + overValCls + '">' + p.over_prob + '%</div>' +
                            '</div>' +
                            '<div class="border rounded-xl px-1.5 py-2.5 ' + underBoxCls + '">' +
                                '<div class="font-mono text-[8.5px] text-slate-400 uppercase tracking-wider">UNDER ' + p.benchmark_line.toFixed(1) + '</div>' +
                                '<div class="font-mono font-black text-sm sm:text-base tabular-nums mt-1 ' + underValCls + '">' + p.under_prob + '%</div>' +
                            '</div>' +
                        '</div>' +
                        rangeBarHtml +
                        hitRateRowHtml +
                    '</div>' +

                    '<div class="pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">' +
                        '<div class="flex flex-wrap items-center gap-2">' +
                            '<span class="text-slate-400">' + seasonFooterHtml + '</span>' +
                            '<span class="font-bold ' + deltaCls + '">' + escapeHtml(l5FooterHtml) + '</span>' +
                        '</div>' +
                        '<span class="font-bold text-cyanAccent group-hover:translate-x-0.5 transition-transform">' + ctaLabel + '</span>' +
                    '</div>' +
                '</article>'
            );
        }).join('');

        grid.querySelectorAll('[data-watchlist-toggle="player"]').forEach(function (starBtn) {
            starBtn.addEventListener('click', function (e) {
                e.stopPropagation();
                const starLg = starBtn.getAttribute('data-watchlist-league') || lg;
                const aid = starBtn.getAttribute('data-watchlist-id');
                if (!aid) return;
                const nowWatched = getSharedWatchlistApi().togglePlayer(starLg, aid);
                syncWatchlistStarButtonAppearance(starBtn, nowWatched);
            });
            starBtn.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.stopPropagation();
                }
            });
        });

        grid.querySelectorAll('.prop-player-card').forEach(function (card) {
            card.addEventListener('click', function () {
                const aid = card.getAttribute('data-prop-athlete-id');
                const propLg = card.getAttribute('data-prop-league');
                if (aid) openPlayerPropModal(aid, propLg || lg);
            });
            card.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    const aid = card.getAttribute('data-prop-athlete-id');
                    const propLg = card.getAttribute('data-prop-league');
                    if (aid) openPlayerPropModal(aid, propLg || lg);
                }
            });
        });
    }

    function syncWatchlistStarButtonAppearance(btn, watched) {
        if (!btn) return;
        btn.textContent = watched ? '★' : '☆';
        btn.setAttribute('data-watched', watched ? 'true' : 'false');
        btn.setAttribute('aria-pressed', watched ? 'true' : 'false');
        btn.setAttribute('title', watched ? 'Remove from My Watchlist' : 'Add to My Watchlist');
        btn.classList.remove(
            'bg-amber-400/20', 'border-amber-400/60', 'text-amber-300', 'shadow-[0_0_10px_rgba(251,191,36,0.25)]',
            'bg-white/5', 'hover:bg-amber-400/10', 'border-white/15', 'hover:border-amber-400/50', 'text-slate-400', 'hover:text-amber-300'
        );
        if (watched) {
            btn.classList.add('bg-amber-400/20', 'border-amber-400/60', 'text-amber-300', 'shadow-[0_0_10px_rgba(251,191,36,0.25)]');
        } else {
            btn.classList.add('bg-white/5', 'hover:bg-amber-400/10', 'border-white/15', 'hover:border-amber-400/50', 'text-slate-400', 'hover:text-amber-300');
        }
    }

    async function loadPlayerPropsView(forceReload, league) {
        const nextLeague = (league === 'nfl' || league === 'nhl') ? league : 'nba';
        if (nextLeague !== activePropLeague) {
            propFilters = {
                tonightOnly: false,
                hotFormOnly: false,
                highEdgeOnly: false,
                position: 'ALL',
                search: '',
                sortBy: 'edge'
            };
            const searchEl = document.getElementById('prop-search-input');
            if (searchEl) searchEl.value = '';
        }
        activePropLeague = nextLeague;
        ensurePropsShell();
        syncPropsLeagueControls(nextLeague);

        const skel = document.getElementById('props-loading-skeleton');
        const grid = document.getElementById('props-cards-grid');
        const emptyEl = document.getElementById('props-empty-state');

        if (!Array.isArray(cachedPlayersByLeague[nextLeague]) || forceReload) {
            if (skel) skel.classList.remove('hidden');
            if (grid) grid.classList.add('hidden');
            if (emptyEl) emptyEl.classList.add('hidden');
        }

        await fetchPlayerProps(Boolean(forceReload), nextLeague);
        syncPropsToolbarStyles();
        renderPropsLeadersStrip();
        renderPropsGrid();
    }

    // ============================================================
    // RENDER PLAYER TREND MODAL (#player-prop-modal)
    // ============================================================
    function ensurePropModalMounted() {
        injectPlayerPropThemeStyles();
        let modal = document.getElementById('player-prop-modal');
        if (modal) return modal;

        modal = document.createElement('div');
        modal.id = 'player-prop-modal';
        modal.className = 'hidden fixed inset-0 z-[960] bg-background/85 backdrop-blur-md flex justify-end opacity-0 transition-opacity duration-250';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('aria-labelledby', 'prop-modal-player-name');

        modal.innerHTML =
            '<div id="player-prop-panel" class="w-full max-w-3xl h-full bg-studio/95 backdrop-blur-2xl border-l border-white/15 shadow-[0_0_65px_rgba(2,6,23,0.95)] flex flex-col transform translate-x-full transition-transform duration-300 overflow-hidden">' +
                '<div class="shrink-0 bg-black/55 border-b border-white/10 px-4 sm:px-6 py-4 flex items-start justify-between gap-3">' +
                    '<div class="flex items-center gap-3.5 min-w-0">' +
                        '<div id="prop-modal-avatar-slot" class="shrink-0"></div>' +
                        '<div class="min-w-0">' +
                            '<div class="flex flex-wrap items-center gap-2">' +
                                '<span id="prop-modal-team-pos" class="px-2 py-0.5 rounded-md bg-white/5 border border-white/15 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-300"></span>' +
                                '<span id="prop-modal-form-pill"></span>' +
                                '<span id="prop-modal-opp-pill"></span>' +
                            '</div>' +
                            '<h2 id="prop-modal-player-name" class="font-impact text-xl sm:text-2xl font-black uppercase tracking-wide text-white truncate mt-1"></h2>' +
                        '</div>' +
                    '</div>' +
                    '<div class="flex items-center gap-2 shrink-0">' +
                        '<button type="button" id="prop-modal-watchlist-btn" data-watched="false" aria-pressed="false" title="Add to My Watchlist" aria-label="Toggle Player Watchlist" class="fo-watchlist-star-btn shrink-0 w-8 h-8 rounded-xl bg-white/5 hover:bg-amber-400/10 border border-white/15 hover:border-amber-400/50 text-slate-400 hover:text-amber-300 flex items-center justify-center text-sm leading-none transition-all cursor-pointer">☆</button>' +
                        '<button type="button" id="close-prop-modal-btn" class="shrink-0 text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl p-2 transition-colors cursor-pointer" aria-label="Close Player Prop Modal">' +
                            '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="M6 18L18 6M6 6l12 12"/></svg>' +
                        '</button>' +
                    '</div>' +
                '</div>' +

                '<div id="prop-modal-scroll-body" class="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-6 space-y-5">' +
                    '<div class="grid grid-cols-3 sm:grid-cols-5 gap-2">' +
                        '<div class="bg-black/50 border border-white/10 rounded-xl p-2.5 text-center">' +
                            '<div id="prop-label-1" class="font-mono text-[9px] text-slate-400 uppercase">SEASON PPG</div>' +
                            '<div id="prop-stat-season-ppg" class="font-mono font-bold text-xs sm:text-sm text-white tabular-nums mt-0.5">--</div>' +
                        '</div>' +
                        '<div class="bg-black/50 border border-white/10 rounded-xl p-2.5 text-center">' +
                            '<div id="prop-label-2" class="font-mono text-[9px] text-slate-400 uppercase">L5 PPG</div>' +
                            '<div id="prop-stat-l5-ppg" class="font-mono font-bold text-xs sm:text-sm text-cyanAccent tabular-nums mt-0.5">--</div>' +
                        '</div>' +
                        '<div class="bg-black/50 border border-white/10 rounded-xl p-2.5 text-center">' +
                            '<div id="prop-label-3" class="font-mono text-[9px] text-slate-400 uppercase">MPG</div>' +
                            '<div id="prop-stat-mpg" class="font-mono font-bold text-xs sm:text-sm text-slate-200 tabular-nums mt-0.5">--</div>' +
                        '</div>' +
                        '<div class="bg-black/50 border border-white/10 rounded-xl p-2.5 text-center">' +
                            '<div id="prop-label-4" class="font-mono text-[9px] text-slate-400 uppercase">FG%</div>' +
                            '<div id="prop-stat-fg-pct" class="font-mono font-bold text-xs sm:text-sm text-slate-200 tabular-nums mt-0.5">--</div>' +
                        '</div>' +
                        '<div class="col-span-2 sm:col-span-1 bg-black/50 border border-neon/25 rounded-xl p-2.5 text-center">' +
                            '<div id="prop-label-5" class="font-mono text-[9px] text-neon/80 uppercase">EXPECTED PTS</div>' +
                            '<div id="prop-stat-expected-pts" class="font-mono font-black text-xs sm:text-sm text-neon tabular-nums mt-0.5">--</div>' +
                        '</div>' +
                    '</div>' +

                    '<!-- L5 / L10 / L20 Hit-Rate Telemetry Bar -->' +
                    '<div id="prop-modal-hitrate-bar" class="hidden bg-black/45 border border-white/10 rounded-2xl p-3.5 sm:p-4"></div>' +

                    '<!-- Visual Trend Charts -->' +
                    '<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">' +
                        '<div class="bg-black/45 border border-white/10 rounded-2xl p-4">' +
                            '<div class="flex items-center justify-between gap-2 mb-2">' +
                                '<span id="prop-primary-chart-title" class="font-mono text-[10px] font-bold uppercase tracking-widest text-cyanAccent">POINTS TREND // LAST 25G</span>' +
                                '<span id="prop-pts-chart-legend" class="font-mono text-[9px] text-slate-400 uppercase">Hover dots for game intel</span>' +
                            '</div>' +
                            '<div id="prop-pts-chart-slot"></div>' +
                        '</div>' +
                        '<div class="bg-black/45 border border-white/10 rounded-2xl p-4">' +
                            '<div class="flex items-center justify-between gap-2 mb-2">' +
                                '<span id="prop-secondary-chart-title" class="font-mono text-[10px] font-bold uppercase tracking-widest text-purple-300">REBOUNDS &amp; ASSISTS // LAST 25G</span>' +
                                '<div id="prop-secondary-chart-legend" class="flex items-center gap-2 font-mono text-[9px] uppercase">' +
                                    '<span class="text-cyanAccent">■ REB</span>' +
                                    '<span class="text-purple-400">■ AST</span>' +
                                '</div>' +
                            '</div>' +
                            '<div id="prop-reb-ast-chart-slot"></div>' +
                        '</div>' +
                    '</div>' +

                    '<!-- Smart Insights & Prediction Gauge Strip -->' +
                    '<div class="grid grid-cols-1 md:grid-cols-2 gap-4">' +
                        '<div class="bg-black/45 border border-white/10 rounded-2xl p-4 space-y-2">' +
                            '<div class="font-mono text-[10px] font-bold uppercase tracking-widest text-cyanAccent">SMART INSIGHTS //</div>' +
                            '<ul id="prop-smart-insights-list" class="space-y-2 text-xs text-slate-200 font-mono"></ul>' +
                        '</div>' +
                        '<div class="bg-black/45 border border-white/10 rounded-2xl p-4 space-y-3 flex flex-col justify-between">' +
                            '<div class="flex items-center justify-between gap-2">' +
                                '<span class="font-mono text-[10px] font-bold uppercase tracking-widest text-neon">MODEL PREDICTION GAUGE</span>' +
                                '<span id="prop-gauge-expected" class="font-mono text-xs font-black text-white"></span>' +
                            '</div>' +
                            '<div class="space-y-2">' +
                                '<div class="flex items-center justify-between font-mono text-xs font-bold">' +
                                    '<span id="prop-gauge-over-label" class="text-neon"></span>' +
                                    '<span id="prop-gauge-under-label" class="text-amber-300"></span>' +
                                '</div>' +
                                '<div class="w-full h-3 rounded-full bg-slate-900 border border-white/10 overflow-hidden flex">' +
                                    '<div id="prop-gauge-over-bar" class="h-full bg-gradient-to-r from-emerald-500 to-neon transition-all duration-300"></div>' +
                                    '<div id="prop-gauge-under-bar" class="h-full bg-gradient-to-r from-amber-500 to-rose-500 transition-all duration-300"></div>' +
                                '</div>' +
                            '</div>' +
                            '<div id="prop-gauge-sub" class="font-mono text-[10px] text-slate-400"></div>' +
                        '</div>' +
                    '</div>' +

                    '<!-- Performance vs Opponent Filter & Recent Game Log Table -->' +
                    '<div class="bg-black/45 border border-white/10 rounded-2xl p-4 space-y-3">' +
                        '<div class="flex flex-wrap items-center justify-between gap-2">' +
                            '<div class="font-mono text-[10px] font-bold uppercase tracking-widest text-white">RECENT GAME LOG &amp; OPPONENT SPLITS</div>' +
                            '<div class="flex flex-wrap items-center gap-2">' +
                                '<button type="button" id="prop-modal-quick-opp-btn" class="hidden px-2.5 py-1 rounded-lg bg-cyanAccent/15 hover:bg-cyanAccent text-cyanAccent hover:text-background border border-cyanAccent/45 font-mono text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer"></button>' +
                                '<select id="prop-modal-opp-select" class="bg-slate-950 border border-white/15 focus:border-cyanAccent rounded-lg px-2.5 py-1 font-mono text-[11px] text-white focus:outline-none cursor-pointer"></select>' +
                            '</div>' +
                        '</div>' +
                        '<div id="prop-modal-opp-splits" class="hidden grid grid-cols-2 sm:grid-cols-5 gap-2"></div>' +
                        '<div class="overflow-x-auto max-h-64 overflow-y-auto custom-scrollbar rounded-xl border border-white/10">' +
                            '<table class="w-full text-left font-mono text-[11px] border-collapse">' +
                                '<thead id="prop-modal-gamelog-head" class="sticky top-0 bg-slate-950/95 text-[9px] text-slate-400 uppercase tracking-wider border-b border-white/10">' +
                                    '<tr>' +
                                        '<th class="px-2.5 py-2">DATE</th>' +
                                        '<th class="px-2 py-2">OPP</th>' +
                                        '<th class="px-2 py-2 text-right">PTS</th>' +
                                        '<th class="px-2 py-2 text-right">REB</th>' +
                                        '<th class="px-2 py-2 text-right">AST</th>' +
                                        '<th class="px-2 py-2 text-right">STL</th>' +
                                        '<th class="px-2 py-2 text-right">BLK</th>' +
                                        '<th class="px-2 py-2 text-right">FG%</th>' +
                                        '<th class="px-2 py-2 text-right">3P%</th>' +
                                        '<th class="px-2.5 py-2 text-right">MIN</th>' +
                                    '</tr>' +
                                '</thead>' +
                                '<tbody id="prop-modal-gamelog-body" class="divide-y divide-white/5 text-slate-200"></tbody>' +
                            '</table>' +
                        '</div>' +
                    '</div>' +

                    '<!-- Context-Loaded Ask Terminal AI Prop Co-Pilot -->' +
                    '<div class="bg-black/55 border border-cyanAccent/30 rounded-2xl p-4 sm:p-5 space-y-3 shadow-[0_0_24px_rgba(6,182,212,0.1)]">' +
                        '<div class="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">' +
                            '<div class="flex items-center gap-2">' +
                                '<span class="w-2 h-2 rounded-full bg-neon animate-pulse"></span>' +
                                '<h3 class="font-heading font-extrabold text-xs uppercase tracking-widest text-white">ASK TERMINAL AI // PROP CO-PILOT</h3>' +
                            '</div>' +
                            '<span id="prop-ai-quota-badge" class="font-mono text-[10px] font-bold uppercase text-amber-300">⚡ FREE • 3 / 3 LEFT</span>' +
                        '</div>' +
                        '<p id="prop-ai-context-note" class="font-mono text-[11px] text-slate-400">Context-loaded with <strong id="prop-ai-player-label" class="text-cyanAccent"></strong> season splits, L5 form &amp; recent log.</p>' +
                        '<div id="prop-ai-starters" class="flex flex-wrap gap-2">' +
                            '<button type="button" data-prop-starter="Take Over or Under tonight?" class="prop-starter-btn px-3 py-1.5 rounded-xl bg-white/5 hover:bg-cyanAccent/15 border border-white/15 hover:border-cyanAccent/50 font-mono text-[11px] text-slate-200 hover:text-cyanAccent transition-all cursor-pointer">Take Over or Under tonight?</button>' +
                            '<button type="button" data-prop-starter="Is this L5 trend sustainable?" class="prop-starter-btn px-3 py-1.5 rounded-xl bg-white/5 hover:bg-neon/15 border border-white/15 hover:border-neon/50 font-mono text-[11px] text-slate-200 hover:text-neon transition-all cursor-pointer">Is this L5 trend sustainable?</button>' +
                            '<button type="button" data-prop-starter="Best alt prop angle (REB / AST)?" class="prop-starter-btn px-3 py-1.5 rounded-xl bg-white/5 hover:bg-brand/15 border border-white/15 hover:border-brand/50 font-mono text-[11px] text-slate-200 hover:text-brand transition-all cursor-pointer">Best alt prop angle (REB / AST)?</button>' +
                        '</div>' +
                        '<div id="prop-ai-stream" class="hidden flex-col gap-3 max-h-80 overflow-y-auto custom-scrollbar pr-1 pt-2 border-t border-white/10"></div>' +
                        '<form id="prop-ai-form" class="flex items-center gap-2 bg-studio/80 border border-white/15 focus-within:border-cyanAccent rounded-xl p-1.5 transition-colors">' +
                            '<input type="text" id="prop-ai-input" autocomplete="off" placeholder="Ask AI about this player prop..." class="w-full bg-transparent text-white placeholder-slate-500 font-mono text-xs sm:text-sm px-2.5 py-2 focus:outline-none">' +
                            '<button type="submit" id="prop-ai-submit-btn" class="shrink-0 px-3.5 py-2 rounded-lg bg-gradient-to-r from-cyanAccent to-cyan-500 hover:from-cyan-400 hover:to-cyanAccent text-background font-heading font-black text-[11px] uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">ASK AI</button>' +
                        '</form>' +
                    '</div>' +
                '</div>' +
            '</div>';

        document.body.appendChild(modal);

        modal.addEventListener('click', function (e) {
            if (e.target === modal) closePlayerPropModal();
        });
        const closeBtn = document.getElementById('close-prop-modal-btn');
        if (closeBtn) closeBtn.addEventListener('click', closePlayerPropModal);

        const modalWlBtn = document.getElementById('prop-modal-watchlist-btn');
        if (modalWlBtn) {
            modalWlBtn.addEventListener('click', function () {
                if (!modalSelectedPlayer) return;
                const playerLg = modalSelectedPlayer.league || activePropLeague || 'nba';
                const nowWatched = getSharedWatchlistApi().togglePlayer(playerLg, modalSelectedPlayer.athlete_id);
                syncWatchlistStarButtonAppearance(modalWlBtn, nowWatched);
            });
        }

        const oppSelect = document.getElementById('prop-modal-opp-select');
        if (oppSelect) {
            oppSelect.addEventListener('change', function () {
                modalOpponentFilter = oppSelect.value || 'ALL';
                renderModalOpponentAndLog();
            });
        }

        const quickOppBtn = document.getElementById('prop-modal-quick-opp-btn');
        if (quickOppBtn) {
            quickOppBtn.addEventListener('click', function () {
                const target = quickOppBtn.getAttribute('data-opp-abbr');
                if (!target) return;
                modalOpponentFilter = (modalOpponentFilter === target) ? 'ALL' : target;
                if (oppSelect) oppSelect.value = modalOpponentFilter;
                renderModalOpponentAndLog();
            });
        }

        const startersWrap = document.getElementById('prop-ai-starters');
        if (startersWrap) {
            startersWrap.addEventListener('click', function (e) {
                const btn = e.target && typeof e.target.closest === 'function' ? e.target.closest('.prop-starter-btn') : null;
                if (!btn) return;
                const q = btn.getAttribute('data-prop-starter');
                if (q) submitPropAiQuery(q);
            });
        }

        const form = document.getElementById('prop-ai-form');
        if (form) {
            form.addEventListener('submit', function (e) {
                e.preventDefault();
                const input = document.getElementById('prop-ai-input');
                if (input && input.value.trim()) {
                    submitPropAiQuery(input.value.trim());
                }
            });
        }

        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && modalSelectedPlayer) {
                closePlayerPropModal();
            }
        });

        return modal;
    }

    async function refreshPropQuotaState() {
        const billing = getBillingEngine();
        let state = billing.getGuestQuotaState();
        try {
            const activeDb = window.db || (typeof db !== 'undefined' ? db : null);
            if (activeDb && activeDb.auth) {
                const { data: { session } } = await activeDb.auth.getSession();
                if (session && session.user && session.user.email) {
                    const userEmail = String(session.user.email).trim();
                    state = {
                        isOperator: false,
                        isSignedIn: true,
                        tier: 'free',
                        remaining: billing.FREE_LIMIT,
                        limit: billing.FREE_LIMIT,
                        used: 0,
                        email: userEmail
                    };
                    try {
                        const resp = await fetch(`${QUOTA_API_ENDPOINT}?email=${encodeURIComponent(userEmail)}`, {
                            method: 'GET',
                            headers: { 'Accept': 'application/json' }
                        });
                        if (resp.ok) {
                            const data = await resp.json();
                            state = billing.parseQuotaSnapshot(data, state);
                        }
                    } catch (e) {}
                    if (!state.isOperator) {
                        try {
                            const { data: subRow } = await activeDb
                                .from('ai_subscriptions')
                                .select('plan_tier, status, query_limit, queries_used')
                                .eq('user_email', userEmail.toLowerCase())
                                .maybeSingle();
                            if (subRow && String(subRow.plan_tier || '').toLowerCase() === 'operator' && String(subRow.status || 'active').toLowerCase() !== 'canceled') {
                                const limit = Number(subRow.query_limit || billing.OPERATOR_LIMIT);
                                const used = Number(subRow.queries_used || 0);
                                state = {
                                    ...state,
                                    isOperator: true,
                                    tier: 'operator',
                                    limit: limit,
                                    used: used,
                                    remaining: Math.max(0, limit - used)
                                };
                            }
                        } catch (e) {}
                    }
                }
            }
        } catch (e) {}
        propQuotaState = state;
        updatePropQuotaBadge();
        return state;
    }

    function updatePropQuotaBadge() {
        const state = propQuotaState || getBillingEngine().getGuestQuotaState();
        const badge = document.getElementById('prop-ai-quota-badge');
        if (!badge) return;
        badge.textContent = state.isOperator
            ? `⚡ OPERATOR • ${state.remaining} / ${state.limit} LEFT`
            : `⚡ FREE • ${state.remaining} / ${state.limit} LEFT`;
        badge.className = state.isOperator
            ? 'font-mono text-[10px] font-bold uppercase text-emerald-300'
            : (state.remaining === 0 ? 'font-mono text-[10px] font-bold uppercase text-redAccent' : 'font-mono text-[10px] font-bold uppercase text-amber-300');
    }

    function appendPropAiStreamNode(htmlContent) {
        const stream = document.getElementById('prop-ai-stream');
        if (!stream) return null;
        stream.classList.remove('hidden');
        stream.classList.add('flex');
        const wrapper = document.createElement('div');
        wrapper.innerHTML = htmlContent;
        const el = wrapper.firstElementChild;
        stream.appendChild(el);
        stream.scrollTop = stream.scrollHeight;
        return el;
    }

    function renderPropPaywallResponse(attemptedQuestion) {
        const state = propQuotaState || getBillingEngine().getGuestQuotaState();
        if (attemptedQuestion) {
            appendPropAiStreamNode(
                '<div class="self-end max-w-[90%] bg-cyanAccent/15 border border-cyanAccent/40 rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-xs font-mono text-white">' +
                    '<div class="text-[9px] text-cyanAccent uppercase tracking-widest mb-0.5">OPERATOR_PROMPT //</div>' +
                    '<div>' + escapeHtml(attemptedQuestion) + '</div>' +
                '</div>'
            );
        }
        const paywall = getBillingEngine().buildPaywallCardData(state);
        appendPropAiStreamNode(
            '<div class="w-full bg-slate-950/90 border border-amber-400/50 rounded-2xl p-4 shadow-[0_0_24px_rgba(245,158,11,0.18)]" data-ai-paywall-card="true">' +
                '<div class="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2.5 border-b border-white/10">' +
                    '<div class="flex items-center gap-2">' +
                        '<span class="text-amber-300 text-sm">⚡</span>' +
                        '<span class="font-heading font-black text-xs sm:text-sm text-white uppercase tracking-wide">' + escapeHtml(paywall.headline) + '</span>' +
                    '</div>' +
                    '<span class="px-2 py-0.5 rounded-full bg-redAccent/20 border border-redAccent/45 font-mono font-bold text-[9px] text-redAccent uppercase">' + escapeHtml(paywall.limitLabel) + '</span>' +
                '</div>' +
                '<p class="font-mono text-xs text-slate-300 leading-relaxed mb-3.5">' + escapeHtml(paywall.copy) + '</p>' +
                '<div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">' +
                    '<a href="' + escapeHtml(paywall.checkoutUrl) + '" target="_blank" rel="noopener noreferrer" data-stripe-operator-cta="true" class="flex-1 py-2.5 px-3.5 rounded-xl bg-gradient-to-r from-cyanAccent via-emerald-400 to-neon hover:brightness-110 text-background font-heading font-black text-[11px] uppercase tracking-wider text-center shadow-[0_0_20px_rgba(6,182,212,0.35)] transition-all no-underline">' +
                        escapeHtml(paywall.ctaLabel) +
                    '</a>' +
                    (paywall.showSignInBtn
                        ? '<button type="button" onclick="if(typeof window.openAuthModal === \'function\'){ window.openAuthModal(\'signin\'); }" class="py-2.5 px-3.5 rounded-xl bg-cyanAccent/15 hover:bg-cyanAccent text-cyanAccent hover:text-background border border-cyanAccent/40 font-mono font-bold text-[11px] uppercase tracking-wider transition-all cursor-pointer">SIGN IN</button>'
                        : '') +
                '</div>' +
            '</div>'
        );
    }

    async function submitPropAiQuery(questionText) {
        if (propAiInFlight || !modalSelectedPlayer) return;
        const cleanQuestion = String(questionText || '').trim();
        if (!cleanQuestion) return;

        const billing = getBillingEngine();
        if (!propQuotaState) await refreshPropQuotaState();
        if (!propQuotaState.isSignedIn) {
            propQuotaState = billing.getGuestQuotaState();
            updatePropQuotaBadge();
        }

        const input = document.getElementById('prop-ai-input');
        const submitBtn = document.getElementById('prop-ai-submit-btn');

        if (propQuotaState.remaining <= 0) {
            if (input) input.value = '';
            renderPropPaywallResponse(cleanQuestion);
            return;
        }

        if (input) input.value = '';
        propAiInFlight = true;
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = 'THINKING...';
        }

        appendPropAiStreamNode(
            '<div class="self-end max-w-[90%] bg-cyanAccent/15 border border-cyanAccent/40 rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-xs font-mono text-white animate-fade-in">' +
                '<div class="text-[9px] text-cyanAccent uppercase tracking-widest mb-0.5">PROP_PROMPT // ' + escapeHtml(modalSelectedPlayer.team_abbr) + '</div>' +
                '<div>' + escapeHtml(cleanQuestion) + '</div>' +
            '</div>'
        );

        const loadingNode = appendPropAiStreamNode(
            '<div class="self-start w-full bg-black/65 border border-white/10 rounded-xl p-3 font-mono text-xs text-cyanAccent">' +
                '<div class="flex items-center gap-2">' +
                    '<span class="w-2 h-2 rounded-full bg-cyanAccent animate-ping"></span>' +
                    '<span>&gt; SYNTHESIZING ' + escapeHtml(modalSelectedPlayer.player_name.toUpperCase()) + ' PROP ANGLE<span class="cursor-blink">_</span></span>' +
                '</div>' +
            '</div>'
        );

        const fullContextPrompt = buildPropContextPrompt(modalSelectedPlayer, cleanQuestion);

        try {
            const response = await fetch(QUERY_API_ENDPOINT, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    prompt: fullContextPrompt,
                    user_email: propQuotaState.email || null
                })
            });

            const data = await response.json().catch(function () { return null; });
            if (loadingNode) loadingNode.remove();

            const isQuotaExceeded =
                response.status === 402 ||
                (data && (data.error === 'QUOTA_EXCEEDED' || data.code === 'QUOTA_EXCEEDED' || data.status === 'blocked'));

            if (isQuotaExceeded) {
                propQuotaState = (data && data.quota)
                    ? billing.parseQuotaSnapshot(data.quota, propQuotaState)
                    : { ...propQuotaState, remaining: 0 };
                updatePropQuotaBadge();
                if (typeof window.detectUserQuotaTier === 'function') window.detectUserQuotaTier();
                renderPropPaywallResponse(null);
                return;
            }

            if (!response.ok) {
                throw new Error((data && (data.error || data.message)) || ('HTTP ' + response.status));
            }

            if (data && data.quota) {
                propQuotaState = billing.parseQuotaSnapshot(data.quota, propQuotaState);
            } else if (!propQuotaState.isSignedIn) {
                billing.incrementGuestQueriesUsed();
                propQuotaState = billing.getGuestQuotaState();
            } else {
                propQuotaState = { ...propQuotaState, remaining: Math.max(0, propQuotaState.remaining - 1) };
            }
            updatePropQuotaBadge();
            if (typeof window.detectUserQuotaTier === 'function') window.detectUserQuotaTier();

            const replyText = (data && (data.reply || data.response || (data.node_response && (data.node_response.response || data.node_response.insights)))) || null;
            if (replyText) {
                appendPropAiStreamNode(
                    '<div class="self-start w-full bg-studio/90 border border-cyanAccent/35 rounded-2xl p-4 shadow-lg">' +
                        '<div class="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-white/10">' +
                            '<div class="flex items-center gap-2">' +
                                '<span class="w-2 h-2 rounded-full bg-neon"></span>' +
                                '<span class="font-mono text-[10px] font-bold text-cyanAccent uppercase tracking-widest">TERMINAL AI // PROP BRIEFING</span>' +
                            '</div>' +
                            '<span class="font-mono text-[9px] text-slate-500 uppercase">25G VERIFIED</span>' +
                        '</div>' +
                        '<div class="font-mono text-xs text-slate-200 leading-relaxed space-y-2">' + formatTerminalText(replyText) + '</div>' +
                    '</div>'
                );
            } else {
                appendPropAiStreamNode(
                    '<div class="self-start w-full bg-black/70 border border-amber-400/40 rounded-xl p-3 font-mono text-xs text-amber-300">' +
                        'Terminal AI returned an empty payload. Please try your question again.' +
                    '</div>'
                );
            }
        } catch (err) {
            if (loadingNode) loadingNode.remove();
            appendPropAiStreamNode(
                '<div class="self-start w-full bg-black/70 border border-redAccent/45 rounded-xl p-3 font-mono text-xs text-redAccent">' +
                    'Unable to reach Terminal AI right now. Query was not deducted from your quota.' +
                '</div>'
            );
        } finally {
            propAiInFlight = false;
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = 'ASK AI';
            }
        }
    }

    function renderModalOpponentAndLog() {
        if (!modalSelectedPlayer) return;
        const p = modalSelectedPlayer;
        const lg = p.league || 'nba';
        const splitsEl = document.getElementById('prop-modal-opp-splits');
        const thead = document.getElementById('prop-modal-gamelog-head');
        const tbody = document.getElementById('prop-modal-gamelog-body');
        const quickBtn = document.getElementById('prop-modal-quick-opp-btn');

        if (quickBtn && !quickBtn.classList.contains('hidden')) {
            const targetOpp = quickBtn.getAttribute('data-opp-abbr');
            const isQuickActive = targetOpp && modalOpponentFilter === targetOpp;
            quickBtn.className = isQuickActive
                ? 'px-2.5 py-1 rounded-lg bg-cyanAccent text-background border border-cyanAccent font-mono text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer'
                : 'px-2.5 py-1 rounded-lg bg-cyanAccent/15 hover:bg-cyanAccent text-cyanAccent hover:text-background border border-cyanAccent/45 font-mono text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer';
        }

        const splits = computeOpponentSplits(p.gamelog_json, modalOpponentFilter, lg);
        if (splitsEl) {
            if (modalOpponentFilter !== 'ALL' && splits.gp > 0) {
                splitsEl.classList.remove('hidden');
                if (lg === 'nfl') {
                    splitsEl.innerHTML =
                        '<div class="bg-slate-950/80 border border-cyanAccent/35 rounded-xl p-2 text-center">' +
                            '<div class="font-mono text-[8.5px] text-cyanAccent uppercase">VS ' + escapeHtml(modalOpponentFilter) + ' GP</div>' +
                            '<div class="font-mono font-black text-xs text-white mt-0.5">' + splits.gp + '</div>' +
                        '</div>' +
                        '<div class="bg-slate-950/80 border border-white/10 rounded-xl p-2 text-center">' +
                            '<div class="font-mono text-[8.5px] text-slate-400 uppercase">' + escapeHtml(p.primary_stat_label) + '/G</div>' +
                            '<div class="font-mono font-black text-xs text-neon mt-0.5">' + splits.primaryAvg.toFixed(1) + '</div>' +
                        '</div>' +
                        '<div class="bg-slate-950/80 border border-white/10 rounded-xl p-2 text-center">' +
                            '<div class="font-mono text-[8.5px] text-slate-400 uppercase">TOTAL TDs</div>' +
                            '<div class="font-mono font-black text-xs text-cyanAccent mt-0.5">' + splits.tdsTotal + '</div>' +
                        '</div>' +
                        '<div class="col-span-2 bg-slate-950/80 border border-white/10 rounded-xl p-2 text-center">' +
                            '<div class="font-mono text-[8.5px] text-slate-400 uppercase">AVG TDs / GAME</div>' +
                            '<div class="font-mono font-black text-xs text-purple-300 mt-0.5">' + splits.tdAvg.toFixed(2) + '</div>' +
                        '</div>';
                } else if (lg === 'nhl') {
                    splitsEl.innerHTML =
                        '<div class="bg-slate-950/80 border border-cyanAccent/35 rounded-xl p-2 text-center">' +
                            '<div class="font-mono text-[8.5px] text-cyanAccent uppercase">VS ' + escapeHtml(modalOpponentFilter) + ' GP</div>' +
                            '<div class="font-mono font-black text-xs text-white mt-0.5">' + splits.gp + '</div>' +
                        '</div>' +
                        '<div class="bg-slate-950/80 border border-white/10 rounded-xl p-2 text-center">' +
                            '<div class="font-mono text-[8.5px] text-slate-400 uppercase">SOG/G</div>' +
                            '<div class="font-mono font-black text-xs text-cyanAccent mt-0.5">' + splits.sogAvg.toFixed(1) + '</div>' +
                        '</div>' +
                        '<div class="bg-slate-950/80 border border-white/10 rounded-xl p-2 text-center">' +
                            '<div class="font-mono text-[8.5px] text-slate-400 uppercase">PTS/G</div>' +
                            '<div class="font-mono font-black text-xs text-neon mt-0.5">' + splits.ptsAvg.toFixed(2) + '</div>' +
                        '</div>' +
                        '<div class="bg-slate-950/80 border border-white/10 rounded-xl p-2 text-center">' +
                            '<div class="font-mono text-[8.5px] text-slate-400 uppercase">GOALS</div>' +
                            '<div class="font-mono font-black text-xs text-white mt-0.5">' + splits.goalsTotal + '</div>' +
                        '</div>' +
                        '<div class="col-span-2 sm:col-span-1 bg-slate-950/80 border border-white/10 rounded-xl p-2 text-center">' +
                            '<div class="font-mono text-[8.5px] text-slate-400 uppercase">ASSISTS</div>' +
                            '<div class="font-mono font-black text-xs text-purple-300 mt-0.5">' + splits.assistsTotal + '</div>' +
                        '</div>';
                } else {
                    splitsEl.innerHTML =
                        '<div class="bg-slate-950/80 border border-cyanAccent/35 rounded-xl p-2 text-center">' +
                            '<div class="font-mono text-[8.5px] text-cyanAccent uppercase">VS ' + escapeHtml(modalOpponentFilter) + ' GP</div>' +
                            '<div class="font-mono font-black text-xs text-white mt-0.5">' + splits.gp + '</div>' +
                        '</div>' +
                        '<div class="bg-slate-950/80 border border-white/10 rounded-xl p-2 text-center">' +
                            '<div class="font-mono text-[8.5px] text-slate-400 uppercase">PPG</div>' +
                            '<div class="font-mono font-black text-xs text-neon mt-0.5">' + splits.ppg.toFixed(1) + '</div>' +
                        '</div>' +
                        '<div class="bg-slate-950/80 border border-white/10 rounded-xl p-2 text-center">' +
                            '<div class="font-mono text-[8.5px] text-slate-400 uppercase">RPG</div>' +
                            '<div class="font-mono font-black text-xs text-cyanAccent mt-0.5">' + splits.rpg.toFixed(1) + '</div>' +
                        '</div>' +
                        '<div class="bg-slate-950/80 border border-white/10 rounded-xl p-2 text-center">' +
                            '<div class="font-mono text-[8.5px] text-slate-400 uppercase">APG</div>' +
                            '<div class="font-mono font-black text-xs text-purple-300 mt-0.5">' + splits.apg.toFixed(1) + '</div>' +
                        '</div>' +
                        '<div class="col-span-2 sm:col-span-1 bg-slate-950/80 border border-white/10 rounded-xl p-2 text-center">' +
                            '<div class="font-mono text-[8.5px] text-slate-400 uppercase">FG%</div>' +
                            '<div class="font-mono font-black text-xs text-white mt-0.5">' + splits.fgPct.toFixed(1) + '%</div>' +
                        '</div>';
                }
            } else {
                splitsEl.classList.add('hidden');
                splitsEl.innerHTML = '';
            }
        }

        if (thead) {
            if (lg === 'nfl') {
                const volHead = p.pos_bucket === 'QB' ? 'COMP/ATT' : (p.pos_bucket === 'RB' ? 'CAR' : 'REC');
                const extHead = p.pos_bucket === 'QB' ? 'INT/DIFF' : (p.pos_bucket === 'RB' ? 'REC YDS' : 'TAR');
                thead.innerHTML =
                    '<tr>' +
                        '<th class="px-2.5 py-2">DATE</th>' +
                        '<th class="px-2 py-2">OPP</th>' +
                        '<th class="px-2 py-2 text-right">' + escapeHtml(p.primary_stat_label) + '</th>' +
                        '<th class="px-2 py-2 text-right">TD</th>' +
                        '<th class="px-2 py-2 text-right">' + volHead + '</th>' +
                        '<th class="px-2.5 py-2 text-right">' + extHead + '</th>' +
                    '</tr>';
            } else if (lg === 'nhl') {
                thead.innerHTML =
                    '<tr>' +
                        '<th class="px-2.5 py-2">DATE</th>' +
                        '<th class="px-2 py-2">OPP</th>' +
                        '<th class="px-2 py-2 text-right">SOG</th>' +
                        '<th class="px-2 py-2 text-right">G</th>' +
                        '<th class="px-2 py-2 text-right">A</th>' +
                        '<th class="px-2 py-2 text-right">PTS</th>' +
                        '<th class="px-2 py-2 text-right">+/-</th>' +
                        '<th class="px-2.5 py-2 text-right">TOI</th>' +
                    '</tr>';
            } else {
                thead.innerHTML =
                    '<tr>' +
                        '<th class="px-2.5 py-2">DATE</th>' +
                        '<th class="px-2 py-2">OPP</th>' +
                        '<th class="px-2 py-2 text-right">PTS</th>' +
                        '<th class="px-2 py-2 text-right">REB</th>' +
                        '<th class="px-2 py-2 text-right">AST</th>' +
                        '<th class="px-2 py-2 text-right">STL</th>' +
                        '<th class="px-2 py-2 text-right">BLK</th>' +
                        '<th class="px-2 py-2 text-right">FG%</th>' +
                        '<th class="px-2 py-2 text-right">3P%</th>' +
                        '<th class="px-2.5 py-2 text-right">MIN</th>' +
                    '</tr>';
            }
        }

        if (!tbody) return;
        const colSpan = lg === 'nfl' ? 6 : (lg === 'nhl' ? 8 : 10);
        if (splits.games.length === 0) {
            tbody.innerHTML = '<tr><td colspan="' + colSpan + '" class="px-3 py-6 text-center text-slate-500">No games found for this filter.</td></tr>';
            return;
        }

        tbody.innerHTML = splits.games.map(function (g) {
            const val = lg === 'nfl' ? toNum(g.primary, 0) : (lg === 'nhl' ? toNum(g.sog, 0) : toNum(g.pts, 0));
            const cleared = val > p.benchmark_line;
            const rowAccent = cleared
                ? 'border-l-2 border-l-neon bg-emerald-500/[0.06] hover:bg-emerald-500/[0.12]'
                : 'hover:bg-white/[0.04]';
            const primaryCls = cleared ? 'text-neon font-black' : 'text-white font-bold';

            if (lg === 'nfl') {
                return (
                    '<tr class="' + rowAccent + ' transition-colors">' +
                        '<td class="px-2.5 py-2 whitespace-nowrap text-slate-300">' + escapeHtml(formatShortDate(g.date)) + '</td>' +
                        '<td class="px-2 py-2 whitespace-nowrap font-bold text-cyanAccent">' + escapeHtml(g.opp || '—') + '</td>' +
                        '<td class="px-2 py-2 text-right tabular-nums ' + primaryCls + '">' + g.primary + '</td>' +
                        '<td class="px-2 py-2 text-right tabular-nums font-bold text-amber-300">' + g.td + '</td>' +
                        '<td class="px-2 py-2 text-right tabular-nums text-slate-300">' + escapeHtml(g.secondary) + '</td>' +
                        '<td class="px-2.5 py-2 text-right tabular-nums text-slate-400">' + escapeHtml(g.extra) + '</td>' +
                    '</tr>'
                );
            }
            if (lg === 'nhl') {
                const pm = toNum(g.plus_minus, 0);
                const pmTxt = pm > 0 ? `+${pm}` : String(pm);
                return (
                    '<tr class="' + rowAccent + ' transition-colors">' +
                        '<td class="px-2.5 py-2 whitespace-nowrap text-slate-300">' + escapeHtml(formatShortDate(g.date)) + '</td>' +
                        '<td class="px-2 py-2 whitespace-nowrap font-bold text-cyanAccent">' + escapeHtml(g.opp || '—') + '</td>' +
                        '<td class="px-2 py-2 text-right tabular-nums ' + primaryCls + '">' + g.sog + '</td>' +
                        '<td class="px-2 py-2 text-right tabular-nums text-neon">' + g.g + '</td>' +
                        '<td class="px-2 py-2 text-right tabular-nums text-cyanAccent">' + g.a + '</td>' +
                        '<td class="px-2 py-2 text-right tabular-nums font-bold text-white">' + g.pts + '</td>' +
                        '<td class="px-2 py-2 text-right tabular-nums text-slate-300">' + escapeHtml(pmTxt) + '</td>' +
                        '<td class="px-2.5 py-2 text-right tabular-nums text-slate-400">' + escapeHtml(g.toi) + '</td>' +
                    '</tr>'
                );
            }
            return (
                '<tr class="' + rowAccent + ' transition-colors">' +
                    '<td class="px-2.5 py-2 whitespace-nowrap text-slate-300">' + escapeHtml(formatShortDate(g.date)) + '</td>' +
                    '<td class="px-2 py-2 whitespace-nowrap font-bold text-cyanAccent">' + escapeHtml(g.opp || '—') + '</td>' +
                    '<td class="px-2 py-2 text-right tabular-nums ' + primaryCls + '">' + g.pts + '</td>' +
                    '<td class="px-2 py-2 text-right tabular-nums">' + g.reb + '</td>' +
                    '<td class="px-2 py-2 text-right tabular-nums">' + g.ast + '</td>' +
                    '<td class="px-2 py-2 text-right tabular-nums text-slate-300">' + g.stl + '</td>' +
                    '<td class="px-2 py-2 text-right tabular-nums text-slate-300">' + g.blk + '</td>' +
                    '<td class="px-2 py-2 text-right tabular-nums text-slate-300">' + toNum(g.fg_pct, 0).toFixed(1) + '%</td>' +
                    '<td class="px-2 py-2 text-right tabular-nums text-slate-300">' + toNum(g.tp_pct, 0).toFixed(1) + '%</td>' +
                    '<td class="px-2.5 py-2 text-right tabular-nums text-slate-400">' + g.min + '</td>' +
                '</tr>'
            );
        }).join('');
    }

    function populatePropModal(player) {
        const modal = ensurePropModalMounted();
        const panel = document.getElementById('player-prop-panel');
        modalSelectedPlayer = player;
        modalOpponentFilter = 'ALL';
        const lg = player.league || 'nba';

        const avatarSlot = document.getElementById('prop-modal-avatar-slot');
        const teamPosEl = document.getElementById('prop-modal-team-pos');
        const formPillEl = document.getElementById('prop-modal-form-pill');
        const oppPillEl = document.getElementById('prop-modal-opp-pill');
        const nameEl = document.getElementById('prop-modal-player-name');

        if (avatarSlot) avatarSlot.innerHTML = renderPlayerAvatarHtml(player, 'w-14 h-14');
        if (teamPosEl) teamPosEl.textContent = `${lg.toUpperCase()} • ${player.team_abbr} • ${player.position}`;
        if (formPillEl) {
            const fm = getFormBadgeMeta(player.form_score);
            formPillEl.innerHTML = '<span class="px-2 py-0.5 rounded-md border font-mono text-[10px] font-black uppercase tracking-wider ' + fm.cls + '">' + escapeHtml(fm.label) + '</span>';
        }
        if (oppPillEl) {
            const slateWord = lg === 'nfl' ? 'MATCHUP' : 'TONIGHT';
            oppPillEl.innerHTML = player.opponent_abbr
                ? '<span class="px-2 py-0.5 rounded-md bg-cyanAccent/15 border border-cyanAccent/45 font-mono text-[10px] font-black uppercase tracking-wider text-cyanAccent">' + slateWord + ' vs. ' + escapeHtml(player.opponent_abbr) + '</span>'
                : '<span class="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 font-mono text-[10px] uppercase tracking-wider text-slate-400">OFF SLATE</span>';
        }
        if (nameEl) nameEl.textContent = player.player_name;

        const setTxt = function (id, val) {
            const el = document.getElementById(id);
            if (el) el.textContent = val;
        };

        if (lg === 'nfl') {
            setTxt('prop-label-1', 'SEASON ' + player.primary_stat_label);
            setTxt('prop-stat-season-ppg', player.season_primary.toFixed(1));
            setTxt('prop-label-2', 'L5 ' + player.primary_stat_label);
            setTxt('prop-stat-l5-ppg', player.l5_primary.toFixed(1));
            setTxt('prop-label-3', 'GAMES');
            setTxt('prop-stat-mpg', String(player.games_played));
            setTxt('prop-label-4', 'SEASON TDs');
            setTxt('prop-stat-fg-pct', String(player.season_tds));
            setTxt('prop-label-5', 'EXPECTED YDS');
            setTxt('prop-stat-expected-pts', player.expected_primary.toFixed(1));
        } else if (lg === 'nhl') {
            setTxt('prop-label-1', 'SEASON SOG/G');
            setTxt('prop-stat-season-ppg', player.season_sog.toFixed(1));
            setTxt('prop-label-2', 'L5 SOG/G');
            setTxt('prop-stat-l5-ppg', player.l5_sog.toFixed(1));
            setTxt('prop-label-3', 'PTS / G');
            setTxt('prop-stat-mpg', player.season_pts.toFixed(2));
            setTxt('prop-label-4', 'G / A');
            setTxt('prop-stat-fg-pct', `${player.season_goals}G • ${player.season_assists}A`);
            setTxt('prop-label-5', 'EXPECTED SOG');
            setTxt('prop-stat-expected-pts', player.expected_sog.toFixed(1));
        } else {
            setTxt('prop-label-1', 'SEASON PPG');
            setTxt('prop-stat-season-ppg', player.season_ppg.toFixed(1));
            setTxt('prop-label-2', 'L5 PPG');
            setTxt('prop-stat-l5-ppg', player.l5_ppg.toFixed(1));
            setTxt('prop-label-3', 'MPG');
            setTxt('prop-stat-mpg', player.mpg.toFixed(1));
            setTxt('prop-label-4', 'FG%');
            setTxt('prop-stat-fg-pct', `${player.fg_pct.toFixed(1)}%`);
            setTxt('prop-label-5', 'EXPECTED PTS');
            setTxt('prop-stat-expected-pts', player.expected_pts.toFixed(1));
        }
        setTxt('prop-ai-player-label', `${player.player_name} (${player.team_abbr})`);

        const chronological = sortGameLogChronological(player.gamelog_json);
        const logCount = chronological.length || (lg === 'nfl' ? 15 : 25);
        const primaryTitleEl = document.getElementById('prop-primary-chart-title');
        const secondaryTitleEl = document.getElementById('prop-secondary-chart-title');
        const secondaryLegendEl = document.getElementById('prop-secondary-chart-legend');

        if (lg === 'nfl') {
            if (primaryTitleEl) primaryTitleEl.textContent = `${player.primary_stat_label} TREND // LAST ${logCount}G`;
            if (secondaryTitleEl) secondaryTitleEl.textContent = `TOUCHDOWNS // LAST ${logCount}G`;
            if (secondaryLegendEl) secondaryLegendEl.innerHTML = '<span class="text-neon">■ 2+ TD</span><span class="text-cyanAccent">■ 1 TD</span>';
        } else if (lg === 'nhl') {
            if (primaryTitleEl) primaryTitleEl.textContent = `SHOTS ON GOAL // LAST ${logCount}G`;
            if (secondaryTitleEl) secondaryTitleEl.textContent = `GOALS & ASSISTS // LAST ${logCount}G`;
            if (secondaryLegendEl) secondaryLegendEl.innerHTML = '<span class="text-neon">■ G</span><span class="text-cyanAccent">■ A</span>';
        } else {
            if (primaryTitleEl) primaryTitleEl.textContent = 'POINTS TREND // LAST 25G';
            if (secondaryTitleEl) secondaryTitleEl.textContent = 'REBOUNDS & ASSISTS // LAST 25G';
            if (secondaryLegendEl) secondaryLegendEl.innerHTML = '<span class="text-cyanAccent">■ REB</span><span class="text-purple-400">■ AST</span>';
        }

        const modalWlBtn = document.getElementById('prop-modal-watchlist-btn');
        if (modalWlBtn) {
            syncWatchlistStarButtonAppearance(modalWlBtn, getSharedWatchlistApi().isPlayerWatched(lg, player.athlete_id));
        }

        const hitBarEl = document.getElementById('prop-modal-hitrate-bar');
        if (hitBarEl) {
            const hr = computeHitRates(player.gamelog_json, player.benchmark_line, lg);
            if (hr.valid && hr.l20Total > 0) {
                const pillCls = function (pct) {
                    return pct >= 70
                        ? 'px-2.5 py-1 rounded-lg bg-neon/15 border border-neon/45 text-neon font-black prop-hit-hot'
                        : 'px-2.5 py-1 rounded-lg bg-white/5 border border-white/15 text-slate-200 font-bold prop-hit-neutral';
                };
                const dotsHtml = hr.dots.map(function (hit, idx) {
                    const d = hr.dotDetails[idx];
                    const tip = d ? `${d.date || 'Game'} vs ${d.opp || 'OPP'}: ${d.value} ${player.unit_short} (${hit ? 'OVER' : 'UNDER'} ${player.benchmark_line.toFixed(1)})` : (hit ? 'Hit' : 'Miss');
                    return '<span title="' + escapeHtml(tip) + '" class="inline-block w-2.5 h-2.5 rounded-full transition-transform hover:scale-125 ' + (hit ? 'bg-neon shadow-[0_0_6px_rgba(57,255,20,0.7)] prop-dot-hit' : 'bg-slate-700/65 prop-dot-miss') + '"></span>';
                }).join('');

                hitBarEl.innerHTML =
                    '<div class="flex flex-wrap items-center justify-between gap-3">' +
                        '<div class="flex flex-wrap items-center gap-2 font-mono text-[10px] sm:text-[11px] tabular-nums">' +
                            '<span class="text-[9px] font-bold uppercase tracking-widest text-cyanAccent mr-1">HIT RATE vs ' + player.benchmark_line.toFixed(1) + ' ' + escapeHtml(player.unit_short) + '</span>' +
                            '<span class="' + pillCls(hr.l5Pct) + '">L5: ' + hr.l5Hits + '/' + hr.l5Total + ' (' + hr.l5Pct + '%)</span>' +
                            '<span class="' + pillCls(hr.l10Pct) + '">L10: ' + hr.l10Hits + '/' + hr.l10Total + ' (' + hr.l10Pct + '%)</span>' +
                            '<span class="' + pillCls(hr.l20Pct) + '">L20: ' + hr.l20Hits + '/' + hr.l20Total + ' (' + hr.l20Pct + '%)</span>' +
                        '</div>' +
                        '<div class="flex items-center gap-1.5 flex-wrap">' +
                            '<span class="font-mono text-[9px] text-slate-500 uppercase tracking-wider mr-0.5">OLD→NEW</span>' +
                            '<div class="flex items-center gap-1 flex-wrap" aria-label="Chronological ' + hr.l20Total + '-game hit rate dots">' + dotsHtml + '</div>' +
                        '</div>' +
                    '</div>';
                hitBarEl.classList.remove('hidden');
            } else {
                hitBarEl.innerHTML = '';
                hitBarEl.classList.add('hidden');
            }
        }

        const ptsSlot = document.getElementById('prop-pts-chart-slot');
        const rebAstSlot = document.getElementById('prop-reb-ast-chart-slot');
        if (ptsSlot) {
            ptsSlot.innerHTML = buildPointsChartSvg(chronological, player.benchmark_line, lg, player.unit_short);
            bindChartTooltips(ptsSlot);
        }
        if (rebAstSlot) {
            rebAstSlot.innerHTML = buildSecondaryChartSvg(chronological, lg);
            bindChartTooltips(rebAstSlot);
        }

        const insightsList = document.getElementById('prop-smart-insights-list');
        if (insightsList) {
            const deltaSign = player.trend_delta >= 0 ? '+' : '';
            const trendPhrase = player.trend_delta >= 0 ? 'trending up' : 'cooling off';
            let bullets;
            if (lg === 'nfl') {
                bullets = [
                    `Form score ${player.form_score}/100 (${trendPhrase} ${deltaSign}${player.trend_delta.toFixed(1)} ${player.primary_stat_label} vs season)`,
                    `Season profile: ${player.season_primary.toFixed(1)} YPG & ${player.season_tds} TDs (${player.secondary_line || 'Active volume'})`,
                    `Model projects ${player.expected_primary.toFixed(1)} ${player.primary_stat_label} vs benchmark line ${player.benchmark_line.toFixed(1)}`
                ];
            } else if (lg === 'nhl') {
                bullets = [
                    `Form score ${player.form_score}/100 (${trendPhrase} ${deltaSign}${player.trend_delta.toFixed(1)} SOG/G vs season)`,
                    `Averaging ${player.season_sog.toFixed(1)} SOG/G and ${player.season_pts.toFixed(2)} PTS/G (${player.season_goals}G, ${player.season_assists}A)`,
                    `Model projects ${player.expected_sog.toFixed(1)} SOG & ${player.expected_pts_skater.toFixed(2)} PTS next game`
                ];
            } else {
                bullets = [
                    `Form score ${player.form_score}/100 (${trendPhrase} ${deltaSign}${player.pts_trend_delta.toFixed(1)} PTS vs season)`,
                    `Averaging ${player.season_ppg.toFixed(1)} / ${player.season_rpg.toFixed(1)} / ${player.season_apg.toFixed(1)} on ${player.fg_pct.toFixed(1)}% FG`,
                    `Model projects ${player.expected_pts.toFixed(1)} PTS / ${player.expected_reb.toFixed(1)} REB / ${player.expected_ast.toFixed(1)} AST next game`
                ];
            }
            insightsList.innerHTML = bullets.map(function (b) {
                return '<li class="flex items-start gap-2"><span class="text-neon font-bold shrink-0">›</span><span>' + escapeHtml(b) + '</span></li>';
            }).join('');
        }

        const startersEl = document.getElementById('prop-ai-starters');
        if (startersEl) {
            const starterPrompts = lg === 'nfl'
                ? [
                    { q: 'Take Over or Under yardage this week?', cls: 'hover:bg-cyanAccent/15 hover:border-cyanAccent/50 hover:text-cyanAccent' },
                    { q: 'Anytime TD or alt yardage angle?', cls: 'hover:bg-neon/15 hover:border-neon/50 hover:text-neon' },
                    { q: 'How sustainable is this L5 volume?', cls: 'hover:bg-brand/15 hover:border-brand/50 hover:text-brand' }
                ]
                : (lg === 'nhl'
                    ? [
                        { q: 'Take Over or Under SOG tonight?', cls: 'hover:bg-cyanAccent/15 hover:border-cyanAccent/50 hover:text-cyanAccent' },
                        { q: 'Anytime Goal or Point prop angle?', cls: 'hover:bg-neon/15 hover:border-neon/50 hover:text-neon' },
                        { q: 'Is this L5 shot volume sustainable?', cls: 'hover:bg-brand/15 hover:border-brand/50 hover:text-brand' }
                    ]
                    : [
                        { q: 'Take Over or Under tonight?', cls: 'hover:bg-cyanAccent/15 hover:border-cyanAccent/50 hover:text-cyanAccent' },
                        { q: 'Is this L5 trend sustainable?', cls: 'hover:bg-neon/15 hover:border-neon/50 hover:text-neon' },
                        { q: 'Best alt prop angle (REB / AST)?', cls: 'hover:bg-brand/15 hover:border-brand/50 hover:text-brand' }
                    ]);
            startersEl.innerHTML = starterPrompts.map(function (s) {
                return '<button type="button" data-prop-starter="' + escapeHtml(s.q) + '" class="prop-starter-btn px-3 py-1.5 rounded-xl bg-white/5 border border-white/15 font-mono text-[11px] text-slate-200 transition-all cursor-pointer ' + s.cls + '">' + escapeHtml(s.q) + '</button>';
            }).join('');
        }

        const expectedLabel = lg === 'nfl'
            ? `EXPECTED ${player.expected_primary.toFixed(1)} YDS`
            : (lg === 'nhl' ? `EXPECTED ${player.expected_sog.toFixed(1)} SOG` : `EXPECTED ${player.expected_pts.toFixed(1)} PTS`);
        setTxt('prop-gauge-expected', expectedLabel);
        setTxt('prop-gauge-over-label', `OVER ${player.benchmark_line.toFixed(1)} (${player.over_prob}%)`);
        setTxt('prop-gauge-under-label', `UNDER ${player.benchmark_line.toFixed(1)} (${player.under_prob}%)`);
        const overBar = document.getElementById('prop-gauge-over-bar');
        const underBar = document.getElementById('prop-gauge-under-bar');
        if (overBar) overBar.style.width = `${player.over_prob}%`;
        if (underBar) underBar.style.width = `${player.under_prob}%`;
        setTxt('prop-gauge-sub', player.opponent_abbr
            ? `Opponent-adjusted projection calibrated for matchup vs. ${player.opponent_abbr}.`
            : 'Baseline model projection from weighted season and L5 efficiency splits.');

        // Opponent dropdown & quick opp pill
        const oppSelect = document.getElementById('prop-modal-opp-select');
        const quickOppBtn = document.getElementById('prop-modal-quick-opp-btn');
        const uniqueOpps = Array.from(new Set(player.gamelog_json.map(function (g) { return g.opp; }).filter(Boolean))).sort();
        if (oppSelect) {
            oppSelect.innerHTML = '<option value="ALL">All Recent Games (' + player.gamelog_json.length + ')</option>' +
                uniqueOpps.map(function (opp) {
                    return '<option value="' + escapeHtml(opp) + '">vs. ' + escapeHtml(opp) + '</option>';
                }).join('');
            oppSelect.value = 'ALL';
        }
        if (quickOppBtn) {
            if (player.opponent_abbr && uniqueOpps.includes(player.opponent_abbr)) {
                quickOppBtn.setAttribute('data-opp-abbr', player.opponent_abbr);
                quickOppBtn.textContent = `Filter vs. ${player.opponent_abbr}`;
                quickOppBtn.classList.remove('hidden');
            } else {
                quickOppBtn.removeAttribute('data-opp-abbr');
                quickOppBtn.classList.add('hidden');
            }
        }

        renderModalOpponentAndLog();

        const stream = document.getElementById('prop-ai-stream');
        if (stream) {
            stream.innerHTML = '';
            stream.classList.add('hidden');
            stream.classList.remove('flex');
        }
        const scrollBody = document.getElementById('prop-modal-scroll-body');
        if (scrollBody) scrollBody.scrollTop = 0;

        refreshPropQuotaState();

        modal.classList.remove('hidden');
        document.body.style.overflow = 'hidden';
        requestAnimationFrame(function () {
            modal.classList.remove('opacity-0');
            if (panel) panel.classList.remove('translate-x-full');
        });
    }

    async function openPlayerPropModal(athleteIdOrName, leagueOrTeamAbbr, optionalTeamAbbr) {
        if (!athleteIdOrName) return false;
        let targetLeague = activePropLeague || 'nba';
        let teamAbbr = optionalTeamAbbr;
        const maybeLg = leagueOrTeamAbbr ? String(leagueOrTeamAbbr).trim().toLowerCase() : '';
        if (maybeLg === 'nba' || maybeLg === 'nfl' || maybeLg === 'nhl') {
            targetLeague = maybeLg;
        } else if (leagueOrTeamAbbr && !optionalTeamAbbr) {
            // Backward compatibility: (playerName, teamAbbr)
            teamAbbr = leagueOrTeamAbbr;
        }

        let list = cachedPlayersByLeague[targetLeague];
        if (!Array.isArray(list)) {
            list = await fetchPlayerProps(false, targetLeague);
        }
        const player = findPlayerByIdentifier(list, athleteIdOrName, teamAbbr);
        if (!player) return false;
        populatePropModal(player);
        return true;
    }

    function closePlayerPropModal() {
        const modal = document.getElementById('player-prop-modal');
        const panel = document.getElementById('player-prop-panel');
        if (!modal) return;
        modalSelectedPlayer = null;
        modal.classList.add('opacity-0');
        if (panel) panel.classList.add('translate-x-full');
        setTimeout(function () {
            modal.classList.add('hidden');
            document.body.style.overflow = '';
        }, 240);
    }

    // ============================================================
    // RENDER LIVE TRANSACTIONS WIRE SUB-VIEW (NBA, NFL & NHL)
    // ============================================================
    function getLeagueTeamOptionList(league) {
        if (league === 'nfl') return NFL_TEAM_ABBRS;
        if (league === 'nhl') return NHL_TEAM_ABBRS;
        return Object.keys(NBA_TEAM_IDS).sort();
    }

    function syncTxTeamSelectOptions(league) {
        const teamSel = document.getElementById('tx-team-select');
        if (!teamSel) return;
        const list = getLeagueTeamOptionList(league);
        teamSel.innerHTML = '<option value="ALL">All Teams</option>' + list.map(function (abbr) {
            return '<option value="' + abbr + '">' + abbr + '</option>';
        }).join('');
        if (txFilters.team !== 'ALL' && !list.includes(txFilters.team)) {
            txFilters.team = 'ALL';
        }
        teamSel.value = txFilters.team;
    }

    function ensureTransactionsShell() {
        injectPlayerPropThemeStyles();
        const root = document.getElementById('fo-subview-transactions');
        if (!root) return null;
        if (txShellRendered && document.getElementById('tx-cards-grid')) {
            syncTxTeamSelectOptions(activeTxLeague);
            return root;
        }

        const allTeamOptions = getLeagueTeamOptionList(activeTxLeague).map(function (abbr) {
            return '<option value="' + abbr + '">' + abbr + '</option>';
        }).join('');

        root.innerHTML =
            '<section class="sticky top-20 z-30 bg-background/90 backdrop-blur-xl border border-white/10 rounded-2xl p-3 sm:p-4 shadow-xl">' +
                '<div class="flex flex-wrap items-center justify-between gap-2.5">' +
                    '<div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Transactions Category Filter">' +
                        '<button type="button" data-tx-cat="ALL" class="tx-cat-btn px-3 py-1.5 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider bg-white text-background transition-all cursor-pointer">ALL</button>' +
                        '<button type="button" data-tx-cat="TRADES" class="tx-cat-btn px-3 py-1.5 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider bg-cyanAccent/10 text-cyanAccent border border-cyanAccent/30 hover:bg-cyanAccent/20 transition-all cursor-pointer">TRADES</button>' +
                        '<button type="button" data-tx-cat="SIGNINGS" class="tx-cat-btn px-3 py-1.5 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-300 border border-emerald-400/30 hover:bg-emerald-500/20 transition-all cursor-pointer">SIGNINGS</button>' +
                        '<button type="button" data-tx-cat="WAIVERS" class="tx-cat-btn px-3 py-1.5 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider bg-rose-500/10 text-rose-300 border border-rose-400/30 hover:bg-rose-500/20 transition-all cursor-pointer">WAIVERS</button>' +
                    '</div>' +
                    '<div class="flex items-center gap-2 w-full sm:w-auto">' +
                        '<label for="tx-team-select" class="font-mono text-[10px] uppercase tracking-widest text-slate-400 shrink-0">TEAM</label>' +
                        '<select id="tx-team-select" class="w-full sm:w-44 bg-black/60 border border-white/15 focus:border-cyanAccent rounded-xl px-3 py-1.5 font-mono text-xs text-white focus:outline-none cursor-pointer">' +
                            '<option value="ALL">All Teams</option>' +
                            allTeamOptions +
                        '</select>' +
                    '</div>' +
                '</div>' +
            '</section>' +
            '<div id="tx-loading-skeleton" class="hidden grid grid-cols-1 md:grid-cols-2 gap-4">' +
                '<div class="h-28 rounded-2xl bg-studio/50 border border-white/10 animate-pulse"></div>' +
                '<div class="h-28 rounded-2xl bg-studio/50 border border-white/10 animate-pulse"></div>' +
            '</div>' +
            '<div id="tx-cards-grid" class="grid grid-cols-1 md:grid-cols-2 gap-4"></div>' +
            '<div id="tx-empty-state" class="hidden bg-studio/50 border border-white/10 rounded-2xl p-8 text-center">' +
                '<div id="tx-empty-title" class="font-mono text-xs uppercase tracking-widest text-amber-300 mb-2">NO MATCHING TRANSACTIONS</div>' +
                '<p id="tx-empty-desc" class="font-mono text-xs text-slate-400 mb-4">Adjust category or team filter to view recent transactions.</p>' +
                '<button type="button" id="tx-reset-btn" class="px-4 py-2 rounded-xl bg-cyanAccent/15 hover:bg-cyanAccent text-cyanAccent hover:text-background border border-cyanAccent/40 font-mono text-xs font-bold uppercase tracking-wider transition-all cursor-pointer">RESET FILTERS</button>' +
            '</div>';

        txShellRendered = true;
        bindTransactionsEvents();
        return root;
    }

    function syncTransactionsToolbarStyles() {
        document.querySelectorAll('.tx-cat-btn').forEach(function (btn) {
            const cat = btn.getAttribute('data-tx-cat');
            const isActive = cat === txFilters.category;
            if (cat === 'ALL') {
                btn.className = isActive
                    ? 'tx-cat-btn px-3 py-1.5 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider bg-white text-background transition-all cursor-pointer'
                    : 'tx-cat-btn px-3 py-1.5 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider bg-white/5 text-slate-300 hover:text-white border border-white/10 transition-all cursor-pointer';
            } else if (cat === 'TRADES') {
                btn.className = isActive
                    ? 'tx-cat-btn px-3 py-1.5 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider bg-cyanAccent text-background shadow-[0_0_12px_rgba(6,182,212,0.35)] transition-all cursor-pointer'
                    : 'tx-cat-btn px-3 py-1.5 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider bg-cyanAccent/10 text-cyanAccent border border-cyanAccent/30 hover:bg-cyanAccent/20 transition-all cursor-pointer';
            } else if (cat === 'SIGNINGS') {
                btn.className = isActive
                    ? 'tx-cat-btn px-3 py-1.5 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider bg-neon text-background shadow-[0_0_12px_rgba(57,255,20,0.35)] transition-all cursor-pointer'
                    : 'tx-cat-btn px-3 py-1.5 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-300 border border-emerald-400/30 hover:bg-emerald-500/20 transition-all cursor-pointer';
            } else {
                btn.className = isActive
                    ? 'tx-cat-btn px-3 py-1.5 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider bg-rose-400 text-background shadow-[0_0_12px_rgba(244,63,94,0.35)] transition-all cursor-pointer'
                    : 'tx-cat-btn px-3 py-1.5 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider bg-rose-500/10 text-rose-300 border border-rose-400/30 hover:bg-rose-500/20 transition-all cursor-pointer';
            }
        });
    }

    function bindTransactionsEvents() {
        document.querySelectorAll('.tx-cat-btn').forEach(function (btn) {
            btn.addEventListener('click', function () {
                txFilters.category = btn.getAttribute('data-tx-cat') || 'ALL';
                syncTransactionsToolbarStyles();
                renderTransactionsGrid();
            });
        });
        const teamSel = document.getElementById('tx-team-select');
        if (teamSel) {
            teamSel.addEventListener('change', function () {
                txFilters.team = teamSel.value || 'ALL';
                renderTransactionsGrid();
            });
        }
        const resetBtn = document.getElementById('tx-reset-btn');
        if (resetBtn) {
            resetBtn.addEventListener('click', function () {
                if (transactionsLoadErrorByLeague[activeTxLeague]) {
                    loadNbaTransactionsView(true, activeTxLeague);
                    return;
                }
                txFilters = { category: 'ALL', team: 'ALL' };
                if (teamSel) teamSel.value = 'ALL';
                syncTransactionsToolbarStyles();
                renderTransactionsGrid();
            });
        }
    }

    function renderTransactionsGrid() {
        const grid = document.getElementById('tx-cards-grid');
        const emptyEl = document.getElementById('tx-empty-state');
        const skel = document.getElementById('tx-loading-skeleton');
        if (skel) skel.classList.add('hidden');
        if (!grid || !emptyEl) return;

        const leagueLabel = activeTxLeague.toUpperCase();
        const cachedList = cachedTransactionsByLeague[activeTxLeague];
        const loadErr = transactionsLoadErrorByLeague[activeTxLeague];

        if (loadErr && (!cachedList || cachedList.length === 0)) {
            grid.classList.add('hidden');
            grid.innerHTML = '';
            const t = document.getElementById('tx-empty-title');
            const d = document.getElementById('tx-empty-desc');
            const btn = document.getElementById('tx-reset-btn');
            if (t) t.textContent = `LIVE ${leagueLabel} TRANSACTIONS FEED UNAVAILABLE`;
            if (d) d.textContent = `${loadErr} — try refreshing shortly.`;
            if (btn) btn.textContent = 'RETRY FEED';
            emptyEl.classList.remove('hidden');
            return;
        }

        const list = filterTransactions(cachedList || [], txFilters);
        if (list.length === 0) {
            grid.classList.add('hidden');
            grid.innerHTML = '';
            const t = document.getElementById('tx-empty-title');
            const d = document.getElementById('tx-empty-desc');
            const btn = document.getElementById('tx-reset-btn');
            if (t) t.textContent = `NO MATCHING ${leagueLabel} TRANSACTIONS`;
            if (d) d.textContent = `Adjust category or team filter to view recent ${leagueLabel} transactions.`;
            if (btn) btn.textContent = 'RESET FILTERS';
            emptyEl.classList.remove('hidden');
            return;
        }

        emptyEl.classList.add('hidden');
        grid.classList.remove('hidden');

        grid.innerHTML = list.map(function (tx) {
            let badgeCls = 'bg-slate-500/15 border-slate-400/35 text-slate-300';
            if (tx.category === 'TRADE') {
                badgeCls = 'bg-cyanAccent/15 border-cyanAccent/45 text-cyanAccent';
            } else if (tx.category === 'SIGNING') {
                badgeCls = 'bg-neon/15 border-neon/45 text-neon';
            } else if (tx.category === 'WAIVER') {
                badgeCls = 'bg-rose-500/15 border-rose-400/45 text-rose-300';
            }

            let dateDisplay = 'RECENT';
            if (tx.date) {
                const d = new Date(tx.date);
                if (!isNaN(d.getTime())) {
                    dateDisplay = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
                }
            }

            return (
                '<article class="tx-wire-card bg-studio/65 backdrop-blur-xl border border-white/10 hover:border-white/20 rounded-2xl p-4 flex items-start gap-3.5 shadow-lg transition-all">' +
                    '<div class="w-11 h-11 rounded-xl bg-black/60 border border-white/15 flex items-center justify-center shrink-0 overflow-hidden">' +
                        (tx.team_logo
                            ? '<img src="' + escapeHtml(tx.team_logo) + '" alt="' + escapeHtml(tx.team_abbr) + '" loading="lazy" class="w-8 h-8 object-contain" onerror="this.style.display=\'none\';if(this.nextElementSibling)this.nextElementSibling.style.display=\'block\';"><span style="display:none;" class="font-heading font-black text-xs text-slate-200">' + escapeHtml(tx.team_abbr) + '</span>'
                            : '<span class="font-heading font-black text-xs text-slate-200">' + escapeHtml(tx.team_abbr) + '</span>') +
                    '</div>' +
                    '<div class="min-w-0 flex-1 space-y-1.5">' +
                        '<div class="flex flex-wrap items-center justify-between gap-2">' +
                            '<div class="flex items-center gap-2 min-w-0">' +
                                '<span class="font-heading font-bold text-xs text-white truncate">' + escapeHtml(tx.team_name) + '</span>' +
                                '<span class="font-mono text-[10px] text-slate-400 uppercase">' + escapeHtml(dateDisplay) + '</span>' +
                            '</div>' +
                            '<span class="px-2 py-0.5 rounded-md border font-mono text-[9px] font-black uppercase tracking-wider shrink-0 ' + badgeCls + '">' + escapeHtml(tx.category) + '</span>' +
                        '</div>' +
                        '<p class="text-xs sm:text-sm text-slate-200 leading-relaxed">' + escapeHtml(tx.description) + '</p>' +
                    '</div>' +
                '</article>'
            );
        }).join('');
    }

    async function loadNbaTransactionsView(forceReload, league) {
        const nextLeague = (league === 'nfl' || league === 'nhl') ? league : 'nba';
        if (nextLeague !== activeTxLeague) {
            txFilters = { category: 'ALL', team: 'ALL' };
        }
        activeTxLeague = nextLeague;
        ensureTransactionsShell();
        const skel = document.getElementById('tx-loading-skeleton');
        const grid = document.getElementById('tx-cards-grid');
        const emptyEl = document.getElementById('tx-empty-state');

        const isExpired = !Array.isArray(cachedTransactionsByLeague[nextLeague]) || (Date.now() - transactionsFetchedAtByLeague[nextLeague]) >= TRANSACTIONS_CACHE_TTL_MS;
        if (isExpired || forceReload) {
            if (skel) skel.classList.remove('hidden');
            if (grid) grid.classList.add('hidden');
            if (emptyEl) emptyEl.classList.add('hidden');
        }

        await fetchNbaTransactions(Boolean(forceReload), nextLeague);
        syncTransactionsToolbarStyles();
        renderTransactionsGrid();
    }

    const playerPropHelpers = {
        canonicalizeNbaAbbr: canonicalizeNbaAbbr,
        canonicalizeLeagueAbbr: canonicalizeLeagueAbbr,
        normalizePositionBucket: normalizePositionBucket,
        normalizePlayerRow: normalizePlayerRow,
        computeHitRates: computeHitRates,
        resolvePropLean: resolvePropLean,
        computePropRangeMetrics: computePropRangeMetrics,
        renderPropRangeBarHtml: renderPropRangeBarHtml,
        computeSampleReliability: computeSampleReliability,
        renderSampleReliabilityPillHtml: renderSampleReliabilityPillHtml,
        computeCorrelationClusters: computeCorrelationClusters,
        findLatestTelemetryIso: findLatestTelemetryIso,
        formatTelemetryFreshness: formatTelemetryFreshness,
        renderTelemetryFreshnessPillHtml: renderTelemetryFreshnessPillHtml,
        refreshAllFreshnessStamps: refreshAllFreshnessStamps,
        readWatchlist: readWatchlist,
        writeWatchlist: writeWatchlist,
        isTeamWatched: isTeamWatched,
        isPlayerWatched: isPlayerWatched,
        toggleTeamWatchlist: toggleTeamWatchlist,
        togglePlayerWatchlist: togglePlayerWatchlist,
        removeWatchlistItem: removeWatchlistItem,
        computeLeadersStrip: computeLeadersStrip,
        filterAndSortPlayers: filterAndSortPlayers,
        findPlayerByIdentifier: findPlayerByIdentifier,
        sortGameLogChronological: sortGameLogChronological,
        sortGameLogRecentFirst: sortGameLogRecentFirst,
        computeOpponentSplits: computeOpponentSplits,
        buildPointsChartSvg: buildPointsChartSvg,
        buildSecondaryChartSvg: buildSecondaryChartSvg,
        buildRebAstChartSvg: buildRebAstChartSvg,
        buildPropContextPrompt: buildPropContextPrompt,
        classifyTransaction: classifyTransaction,
        normalizeTransaction: normalizeTransaction,
        filterTransactions: filterTransactions
    };

    if (typeof window !== 'undefined') {
        getSharedWatchlistApi();
        ensureFreshnessTickerStarted();
        window.formatTelemetryFreshness = formatTelemetryFreshness;
        window.findLatestTelemetryIso = findLatestTelemetryIso;
        window.renderTelemetryFreshnessPillHtml = renderTelemetryFreshnessPillHtml;
        window.refreshAllFreshnessStamps = refreshAllFreshnessStamps;
        window.loadPlayerPropsView = loadPlayerPropsView;
        window.loadNbaTransactionsView = loadNbaTransactionsView;
        window.openPlayerPropModal = openPlayerPropModal;
        window.closePlayerPropModal = closePlayerPropModal;
        window.fetchFrontOfficePlayerProps = fetchPlayerProps;
        window.getCachedFrontOfficePlayerProps = function (league) {
            const lg = (league === 'nfl' || league === 'nhl') ? league : 'nba';
            return cachedPlayersByLeague[lg];
        };
        window.PlayerPropLabHelpers = playerPropHelpers;

        window.addEventListener('terminal:watchlist-updated', function () {
            const wlApi = getSharedWatchlistApi();
            document.querySelectorAll('[data-watchlist-toggle="player"]').forEach(function (btn) {
                const lg = btn.getAttribute('data-watchlist-league') || activePropLeague || 'nba';
                const aid = btn.getAttribute('data-watchlist-id');
                if (aid) syncWatchlistStarButtonAppearance(btn, wlApi.isPlayerWatched(lg, aid));
            });
            const modalWlBtn = document.getElementById('prop-modal-watchlist-btn');
            if (modalWlBtn && modalSelectedPlayer) {
                syncWatchlistStarButtonAppearance(modalWlBtn, wlApi.isPlayerWatched(modalSelectedPlayer.league || activePropLeague || 'nba', modalSelectedPlayer.athlete_id));
            }
        });
    }

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', injectPlayerPropThemeStyles);
        } else {
            injectPlayerPropThemeStyles();
        }
    }

    if (typeof module === 'object' && module.exports) {
        module.exports = playerPropHelpers;
    }
})();
