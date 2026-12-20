// assets/js/nba-front-office.js
// Shared NBA Quant Front Office Engine (used in Sports Matrix #front-office & /nba/index.html)

(function () {
    'use strict';

    const STRIPE_OPERATOR_LINK = "https://buy.stripe.com/eVqbJ21EV5wj29qajg7kc02";
    function buildStripeCheckoutUrl(email) {
        return email
            ? `${STRIPE_OPERATOR_LINK}?prefilled_email=${encodeURIComponent(email)}&client_reference_id=${encodeURIComponent(email.toLowerCase())}`
            : STRIPE_OPERATOR_LINK;
    }

    const QUERY_API_ENDPOINT = "https://api.terminalsoftware.online/query";
    const QUOTA_API_ENDPOINT = "https://api.terminalsoftware.online/quota";

    const NBA_TEAM_IDS = {
        ATL: 1610612737,
        BOS: 1610612738,
        CLE: 1610612739,
        NOP: 1610612740,
        CHI: 1610612741,
        DAL: 1610612742,
        DEN: 1610612743,
        GSW: 1610612744,
        HOU: 1610612745,
        LAC: 1610612746,
        LAL: 1610612747,
        MIA: 1610612748,
        MIL: 1610612749,
        MIN: 1610612750,
        BKN: 1610612751,
        NYK: 1610612752,
        ORL: 1610612753,
        IND: 1610612754,
        PHI: 1610612755,
        PHX: 1610612756,
        POR: 1610612757,
        SAC: 1610612758,
        SAS: 1610612759,
        OKC: 1610612760,
        TOR: 1610612761,
        UTA: 1610612762,
        MEM: 1610612763,
        WAS: 1610612764,
        DET: 1610612765,
        CHA: 1610612766
    };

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

    const NBA_TEAM_COLORS = {
        ATL: { primary: '#E03A3E', secondary: '#C1D32F' },
        BOS: { primary: '#008348', secondary: '#BA9653' },
        BKN: { primary: '#94A3B8', secondary: '#FFFFFF' },
        CHA: { primary: '#00788C', secondary: '#1D1160' },
        CHI: { primary: '#CE1141', secondary: '#94A3B8' },
        CLE: { primary: '#860038', secondary: '#FDBB30' },
        DAL: { primary: '#00538C', secondary: '#B8C4CA' },
        DEN: { primary: '#FEC524', secondary: '#8B2131' },
        DET: { primary: '#C8102E', secondary: '#1D42BA' },
        GSW: { primary: '#1D428A', secondary: '#FFC72C' },
        HOU: { primary: '#CE1141', secondary: '#C4CED4' },
        IND: { primary: '#FDBB30', secondary: '#002D62' },
        LAC: { primary: '#C8102E', secondary: '#1D428A' },
        LAL: { primary: '#FDB927', secondary: '#552583' },
        MEM: { primary: '#5D76A9', secondary: '#12173F' },
        MIA: { primary: '#98002E', secondary: '#F9A01B' },
        MIL: { primary: '#00471B', secondary: '#EEE1C6' },
        MIN: { primary: '#236192', secondary: '#78BE20' },
        NOP: { primary: '#C8102E', secondary: '#85714D' },
        NYK: { primary: '#F58426', secondary: '#006BB6' },
        OKC: { primary: '#007AC1', secondary: '#EF3B24' },
        ORL: { primary: '#0077C0', secondary: '#C4CED4' },
        PHI: { primary: '#006BB6', secondary: '#ED174C' },
        PHX: { primary: '#E56020', secondary: '#1D1160' },
        POR: { primary: '#E03A3E', secondary: '#94A3B8' },
        SAC: { primary: '#5A2D81', secondary: '#63727A' },
        SAS: { primary: '#C4CED4', secondary: '#64748B' },
        TOR: { primary: '#CE1141', secondary: '#A1A1AA' },
        UTA: { primary: '#002B5C', secondary: '#F9A01B' },
        WAS: { primary: '#002B5C', secondary: '#E31837' }
    };

    const SAMPLE_FALLBACK_TEAMS = [
        {
            team_abbr: 'OKC',
            team_name: 'Oklahoma City Thunder',
            conference: 'WEST',
            seed: 1,
            wins: 24,
            losses: 4,
            record: '24-4',
            l10: '9-1',
            streak: 'W6',
            off_rating: 118.4,
            def_rating: 104.2,
            net_rating: 14.2,
            verdict_tag: 'CONTENDER',
            trajectory: 'RISING',
            baseline_summary: 'Oklahoma City pairs the league\'s #1 half-court defense with elite rim pressure and turnover creation. Their five-out spacing forces opponents into unsustainable midrange diets.',
            future_outlook: 'Model projects a 64-win pace with minimal regression risk because OKC dominates both turnover differential (+5.1/g) and opponent eFG%. Front office retains massive draft capital to add another secondary playmaker or stretch-four insurance before the deadline without touching core rotation equity, making futures prices still slightly undervalued against West rivals.',
            key_metrics: {
                leaders: {
                    pts: { name: 'S. Gilgeous-Alexander', value: '30.6 PPG' },
                    reb: { name: 'I. Hartenstein', value: '12.2 RPG' },
                    ast: { name: 'S. Gilgeous-Alexander', value: '6.1 APG' }
                },
                splits: {
                    off_rtg: 118.4,
                    def_rtg: 104.2,
                    net_rtg: 14.2,
                    pace: 100.4,
                    ppg: 117.8,
                    opp_ppg: 103.5,
                    home_record: '13-2',
                    away_record: '11-2'
                },
                injuries: [
                    { player: 'C. Holmgren', status: 'OUT', detail: 'Right iliac wing fracture — mid-season return target' },
                    { player: 'A. Caruso', status: 'DTD', detail: 'Hip soreness — monitored on back-to-backs' }
                ],
                storylines: [
                    'Generating +5.1 turnover differential per game while holding opponents to a league-best 49.4% eFG.',
                    'Isaiah Hartenstein’s offensive rebounding and short-roll passing stabilized frontcourt minutes without Chet Holmgren.',
                    'Deepest perimeter stopper rotation in the West keeps defensive intensity intact across all 48 minutes.'
                ]
            },
            updated_at: new Date().toISOString()
        },
        {
            team_abbr: 'BOS',
            team_name: 'Boston Celtics',
            conference: 'EAST',
            seed: 1,
            wins: 22,
            losses: 6,
            record: '22-6',
            l10: '8-2',
            streak: 'W3',
            off_rating: 120.1,
            def_rating: 108.9,
            net_rating: 11.2,
            verdict_tag: 'CONTENDER',
            trajectory: 'STEADY',
            baseline_summary: 'Boston leads the NBA in three-point volume while maintaining top-six defensive versatility across switchable wings. Lineup continuity keeps late-game execution near the top of the conference.',
            future_outlook: 'High three-point variance creates occasional single-game upsets, yet Boston\'s shot quality differential (+4.8% expected eFG) confirms structural dominance over a seven-game series. Expect measured veteran minute management through winter with market-implied title odds remaining fairly priced near consensus.',
            key_metrics: {
                leaders: {
                    pts: { name: 'J. Tatum', value: '28.4 PPG' },
                    reb: { name: 'J. Tatum', value: '8.7 RPG' },
                    ast: { name: 'J. Tatum', value: '5.8 APG' }
                },
                splits: {
                    off_rtg: 120.1,
                    def_rtg: 108.9,
                    net_rtg: 11.2,
                    pace: 97.6,
                    ppg: 119.4,
                    opp_ppg: 108.1,
                    home_record: '12-3',
                    away_record: '10-3'
                },
                injuries: [
                    { player: 'K. Porzingis', status: 'QUESTIONABLE', detail: 'Left ankle management — minute cap in effect' }
                ],
                storylines: [
                    'Leading the league in 3PA rate (51.2% of FGA) while posting an elite 2.18 assist-to-turnover ratio.',
                    'Championship core continuity yields a +9.4 half-court net rating even when resting veteran starters.',
                    'Front office remains focused on health preservation and luxury-tax apron flexibility rather than roster churn.'
                ]
            },
            updated_at: new Date().toISOString()
        },
        {
            team_abbr: 'CLE',
            team_name: 'Cleveland Cavaliers',
            conference: 'EAST',
            seed: 2,
            wins: 21,
            losses: 7,
            record: '21-7',
            l10: '7-3',
            streak: 'W2',
            off_rating: 119.3,
            def_rating: 110.1,
            net_rating: 9.2,
            verdict_tag: 'VALUE BUY',
            trajectory: 'RISING',
            baseline_summary: 'Cleveland\'s pace-and-space system unlocks career-high efficiency from both backcourt creators and twin-big rim finishers. Bench net rating has jumped +6.4 points compared to last season.',
            future_outlook: 'Quant models flag Cleveland as an East futures Value Buy: their rim-protection metrics hold up even in staggered single-big lineups, and transition frequency masks half-court wing size concerns. Watch for a subtle consolidation move targeting a 3-and-D wing to solidify playoff matchup floors.',
            key_metrics: {
                leaders: {
                    pts: { name: 'D. Mitchell', value: '24.6 PPG' },
                    reb: { name: 'J. Allen', value: '10.4 RPG' },
                    ast: { name: 'D. Garland', value: '6.8 APG' }
                },
                splits: {
                    off_rtg: 119.3,
                    def_rtg: 110.1,
                    net_rtg: 9.2,
                    pace: 100.8,
                    ppg: 121.2,
                    opp_ppg: 111.4,
                    home_record: '13-1',
                    away_record: '8-6'
                },
                injuries: [],
                storylines: [
                    'Top-three true shooting efficiency (60.4% TS) fueled by Kenny Atkinson’s faster ball-movement offense.',
                    'Staggering Darius Garland and Donovan Mitchell with Evan Mobley keeps bench net rating at +4.8.',
                    '11-3 clutch record backed by top-five paint scoring (53.2 PPG) and elite locker-room cohesion.'
                ]
            },
            updated_at: new Date().toISOString()
        },
        {
            team_abbr: 'DEN',
            team_name: 'Denver Nuggets',
            conference: 'WEST',
            seed: 4,
            wins: 17,
            losses: 11,
            record: '17-11',
            l10: '6-4',
            streak: 'W1',
            off_rating: 116.8,
            def_rating: 113.1,
            net_rating: 3.7,
            verdict_tag: 'VALUE BUY',
            trajectory: 'STEADY',
            baseline_summary: 'Denver\'s starting five still posts an elite +11.6 net rating, though non-starter minutes continue to bleed efficiency. Half-court offensive creation remains matchup-proof in clutch possessions.',
            future_outlook: 'Market pricing discounts Denver for early bench volatility despite top-tier starter synergy. If the front office converts a protected future pick into a reliable backup ball-handler, projected playoff win probability climbs sharply by April, creating asymmetric buy-low timing on West series prices.',
            key_metrics: {
                leaders: {
                    pts: { name: 'N. Jokic', value: '31.0 PPG' },
                    reb: { name: 'N. Jokic', value: '12.9 RPG' },
                    ast: { name: 'N. Jokic', value: '9.6 APG' }
                },
                splits: {
                    off_rtg: 116.8,
                    def_rtg: 113.1,
                    net_rtg: 3.7,
                    pace: 99.6,
                    ppg: 117.1,
                    opp_ppg: 113.4,
                    home_record: '10-4',
                    away_record: '7-7'
                },
                injuries: [
                    { player: 'A. Gordon', status: 'QUESTIONABLE', detail: 'Right calf strain — ramping up conditioning' }
                ],
                storylines: [
                    'Starters post an elite +11.6 net rating, masking a -7.2 differential during non-Jokic bench stints.',
                    'Highest assisted basket rate in the West (68.4% AST%) keeps clutch offense humming at 124.0 ORTG.',
                    'Front office actively exploring secondary shot-creation upgrades without sacrificing core playoff spacing.'
                ]
            },
            updated_at: new Date().toISOString()
        },
        {
            team_abbr: 'NYK',
            team_name: 'New York Knicks',
            conference: 'EAST',
            seed: 3,
            wins: 18,
            losses: 10,
            record: '18-10',
            l10: '7-3',
            streak: 'W2',
            off_rating: 118.2,
            def_rating: 112.6,
            net_rating: 5.6,
            verdict_tag: 'CONTENDER',
            trajectory: 'RISING',
            baseline_summary: 'New York generates top-five offensive efficiency through five-out spacing and relentless offensive rebounding. Rim-defense consistency remains the primary swing factor against elite East drives.',
            future_outlook: 'Starter workload minutes rank near the top of the league, raising subtle fatigue flags in back-to-backs. However, offensive floor spacing has permanently elevated New York\'s ceiling against drop coverages, and second-unit defensive health will determine whether they close the gap on Boston and Cleveland.',
            key_metrics: {
                leaders: {
                    pts: { name: 'J. Brunson', value: '25.8 PPG' },
                    reb: { name: 'K. Towns', value: '13.5 RPG' },
                    ast: { name: 'J. Brunson', value: '7.6 APG' }
                },
                splits: {
                    off_rtg: 118.2,
                    def_rtg: 112.6,
                    net_rtg: 5.6,
                    pace: 96.4,
                    ppg: 116.5,
                    opp_ppg: 110.8,
                    home_record: '10-4',
                    away_record: '8-6'
                },
                injuries: [
                    { player: 'M. Robinson', status: 'OUT', detail: 'Left ankle surgery recovery — targeting Q1 return' }
                ],
                storylines: [
                    'Five-out spacing with Karl-Anthony Towns lifted offensive efficiency into the NBA’s top five.',
                    'Starter workload remains heavy (36.4 MPG across top four), putting a premium on bench health.',
                    '29.8% offensive rebound rate gives New York a reliable second-chance floor on cold shooting nights.'
                ]
            },
            updated_at: new Date().toISOString()
        },
        {
            team_abbr: 'LAL',
            team_name: 'Los Angeles Lakers',
            conference: 'WEST',
            seed: 7,
            wins: 15,
            losses: 13,
            record: '15-13',
            l10: '4-6',
            streak: 'L2',
            off_rating: 113.2,
            def_rating: 115.6,
            net_rating: -2.4,
            verdict_tag: 'FRAUD WATCH',
            trajectory: 'SLIDING',
            baseline_summary: 'Los Angeles owns a winning record on clutch variance, but a -2.4 net rating signals underlying point-differential fragility. Perimeter containment issues consistently force late defensive rotations.',
            future_outlook: 'Pythagorean expectation puts LA roughly three wins ahead of their true scoring margin—classic Fraud Watch regression territory against top-ten West opponents. Unless the front office swings a two-way point-of-attack defender before the deadline, fading overinflated prime-time spreads offers clear edge.',
            key_metrics: {
                leaders: {
                    pts: { name: 'A. Davis', value: '27.4 PPG' },
                    reb: { name: 'A. Davis', value: '11.8 RPG' },
                    ast: { name: 'L. James', value: '8.9 APG' }
                },
                splits: {
                    off_rtg: 113.2,
                    def_rtg: 115.6,
                    net_rtg: -2.4,
                    pace: 99.1,
                    ppg: 112.4,
                    opp_ppg: 114.9,
                    home_record: '10-5',
                    away_record: '5-8'
                },
                injuries: [
                    { player: 'J. Vanderbilt', status: 'OUT', detail: 'Right foot recovery — no firm return timeline' },
                    { player: 'A. Davis', status: 'DTD', detail: 'Left plantar fasciitis — active maintenance' }
                ],
                storylines: [
                    'Pythagorean win% (.435) trails actual record by 3+ games due to unsustainable 9-3 clutch variance.',
                    'Allowing 38.1% opponent 3PT shooting as perimeter point-of-attack containment continues to leak.',
                    'Trade-deadline pressure mounting on front office to convert future picks into two-way wing depth.'
                ]
            },
            updated_at: new Date().toISOString()
        }
    ];

    let allTeams = [];
    let isPreviewFallback = false;
    let activeConference = 'ALL';
    let activeVerdict = 'ALL';
    let activeSort = 'seed';
    let searchQuery = '';
    let selectedTeam = null;
    let isAiInFlight = false;
    let hasInitialized = false;
    let hasLoadedOutlooks = false;
    let activeQuotaState = getBillingEngine().getGuestQuotaState();

    function escapeHtml(str) {
        return String(str === null || str === undefined ? '' : str).replace(/[&<"'>]/g, function (m) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m];
        });
    }

    function getNbaTeamId(abbr) {
        const clean = String(abbr || '').trim().toUpperCase();
        const canonical = NBA_TEAM_ABBR_ALIASES[clean] || clean;
        return NBA_TEAM_IDS[canonical] || null;
    }

    function getNbaLogoUrl(abbr) {
        const teamId = getNbaTeamId(abbr);
        return teamId ? `https://cdn.nba.com/logos/nba/${teamId}/primary/L/logo.svg` : '';
    }

    function getBillingEngine() {
        if (window.TerminalAiBilling) return window.TerminalAiBilling;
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
            formatQuotaPillState: function (state) {
                const s = state || this.getGuestQuotaState();
                return s.isOperator
                    ? { text: `⚡ OPERATOR PRO • ${s.remaining} / ${s.limit} QUERIES LEFT`, showUpgradeBtn: false, variant: s.remaining === 0 ? 'exhausted' : 'operator', checkoutUrl: buildStripeCheckoutUrl(s.email) }
                    : { text: `⚡ FREE TIER • ${s.remaining} / ${s.limit} QUERIES LEFT`, showUpgradeBtn: true, variant: s.remaining === 0 ? 'exhausted' : 'free', checkoutUrl: buildStripeCheckoutUrl(s.email) };
            },
            buildPaywallCardData: function (state) {
                const s = state || this.getGuestQuotaState();
                return {
                    headline: s.isOperator ? 'MONTHLY QUOTA REACHED' : 'FREE TEASER QUERIES EXHAUSTED',
                    copy: 'Unlock 100 monthly Ask Terminal Anything queries across Live Sports, Prediction Markets, and Crypto Radar for $9.99/mo.',
                    ctaLabel: '⚡ UPGRADE TO OPERATOR ($9.99/MO)',
                    checkoutUrl: buildStripeCheckoutUrl(s.email),
                    showSignInBtn: !s.isSignedIn,
                    limitLabel: `0 / ${s.limit || 3} QUERIES LEFT`
                };
            }
        };
    }

    function formatInlineMarkdown(escapedLine) {
        let line = String(escapedLine || '');
        line = line.replace(/(?:&gt;&gt;[ \t]*){2,}/g, '');
        line = line.replace(/\*\*(?=\S)([^\n]*?\S)\*\*/g, '<strong class="text-white font-semibold">$1</strong>');
        line = line.replace(/(^|[\s(\[—–:\-])\*([^\s*](?:[^\n*]*?[^\s*])?)\*(?=$|[\s.,;:!?)\]}—–])/g, '$1<em class="text-slate-100 italic">$2</em>');
        line = line.replace(/\s*\|\s*/g, '<span class="text-slate-500/80 mx-1.5 select-none">|</span>');
        return line;
    }

    function formatTerminalText(text) {
        let safe = escapeHtml(text);
        safe = safe.replace(/\r\n?/g, '\n');
        safe = safe.replace(/(?:&gt;&gt;[ \t]*){2,}/g, '');
        safe = safe.replace(/\|\s*\|/g, '\n\n');
        safe = safe.replace(/\|(?=\s*(?:[*-]\s+|#{1,3}\s+))/g, '\n');

        const lines = safe.split('\n');
        const blocks = [];
        let paraLines = [];
        let listItems = [];

        function flushParagraph() {
            if (!paraLines.length) return;
            blocks.push('<p class="leading-relaxed">' + paraLines.join('<br>') + '</p>');
            paraLines = [];
        }
        function flushList() {
            if (!listItems.length) return;
            blocks.push('<ul class="space-y-1.5 my-1.5 list-none pl-0">' + listItems.join('') + '</ul>');
            listItems = [];
        }

        for (let i = 0; i < lines.length; i++) {
            const rawLine = lines[i];
            const trimmed = rawLine.trim();
            if (!trimmed) {
                flushParagraph();
                flushList();
                continue;
            }
            const h3Match = trimmed.match(/^###\s+(.+)$/);
            if (h3Match) {
                flushParagraph();
                flushList();
                blocks.push('<h4 class="mt-3 first:mt-0 mb-1 font-heading text-[11px] font-extrabold uppercase tracking-wider text-brand">' + formatInlineMarkdown(h3Match[1].trim()) + '</h4>');
                continue;
            }
            const h2Match = trimmed.match(/^#{1,2}\s+(.+)$/);
            if (h2Match) {
                flushParagraph();
                flushList();
                blocks.push('<h3 class="mt-3.5 first:mt-0 mb-1.5 pb-1 border-b border-cyanAccent/25 font-heading text-xs font-black uppercase tracking-widest text-cyanAccent flex items-center gap-1.5"><span class="text-brand select-none">&#9656;</span><span>' + formatInlineMarkdown(h2Match[1].trim()) + '</span></h3>');
                continue;
            }
            const bulletMatch = rawLine.match(/^(\s*)[*-]\s+(.+)$/);
            if (bulletMatch) {
                flushParagraph();
                const indentCls = bulletMatch[1].length >= 2 ? 'pl-5' : 'pl-1';
                listItems.push('<li class="flex items-start gap-2 ' + indentCls + ' leading-relaxed"><span class="text-brand font-bold select-none shrink-0 mt-[1px]">&#9656;</span><span class="min-w-0 flex-1">' + formatInlineMarkdown(bulletMatch[2].trim()) + '</span></li>');
                continue;
            }
            flushList();
            paraLines.push(formatInlineMarkdown(trimmed));
        }

        flushParagraph();
        flushList();
        return blocks.join('');
    }

    function normalizeTeamRow(raw) {
        const rawAbbr = String(raw.team_abbr || raw.abbr || raw.abbreviation || 'NBA').trim().toUpperCase();
        const abbr = NBA_TEAM_ABBR_ALIASES[rawAbbr] || rawAbbr;
        const wins = Number.isFinite(Number(raw.wins)) ? Number(raw.wins) : parseInt(String(raw.record || '0-0').split('-')[0], 10) || 0;
        const losses = Number.isFinite(Number(raw.losses)) ? Number(raw.losses) : parseInt(String(raw.record || '0-0').split('-')[1], 10) || 0;
        const record = raw.record ? String(raw.record) : `${wins}-${losses}`;
        const totalGames = wins + losses;
        const winPct = Number.isFinite(Number(raw.win_pct)) ? Number(raw.win_pct) : (totalGames > 0 ? wins / totalGames : 0);
        const offRating = Number(raw.off_rating ?? raw.ortg ?? 112.0);
        const defRating = Number(raw.def_rating ?? raw.drtg ?? 112.0);
        const netRating = Number.isFinite(Number(raw.net_rating ?? raw.nrtg)) ? Number(raw.net_rating ?? raw.nrtg) : (offRating - defRating);
        const conf = String(raw.conference || 'WEST').trim().toUpperCase().startsWith('E') ? 'EAST' : 'WEST';
        const seed = Number.isFinite(Number(raw.seed)) ? Number(raw.seed) : 15;
        const verdictRaw = String(raw.verdict_tag || raw.verdict || 'VALUE BUY').trim().toUpperCase();
        let verdict = 'VALUE BUY';
        if (verdictRaw.includes('CONTEND')) verdict = 'CONTENDER';
        else if (verdictRaw.includes('FRAUD')) verdict = 'FRAUD WATCH';
        else if (verdictRaw.includes('REBUILD')) verdict = 'REBUILDING';
        else if (verdictRaw.includes('VALUE')) verdict = 'VALUE BUY';

        const trajRaw = String(raw.trajectory || 'STEADY').trim().toUpperCase();
        let trajectory = 'STEADY';
        if (trajRaw.includes('RIS') || trajRaw.includes('UP') || trajRaw.includes('SURG')) trajectory = 'RISING';
        else if (trajRaw.includes('SLID') || trajRaw.includes('DOWN') || trajRaw.includes('FALL')) trajectory = 'SLIDING';

        return {
            id: raw.id || abbr,
            team_abbr: abbr,
            team_name: String(raw.team_name || raw.team || abbr),
            conference: conf,
            seed: seed,
            wins: wins,
            losses: losses,
            record: record,
            win_pct: winPct,
            l10: String(raw.l10 || '5-5'),
            streak: String(raw.streak || 'W1'),
            off_rating: offRating,
            def_rating: defRating,
            net_rating: netRating,
            verdict_tag: verdict,
            trajectory: trajectory,
            baseline_summary: String(raw.baseline_summary || 'Daily quantitative efficiency model active.'),
            future_outlook: String(raw.future_outlook || 'Full front office trade and playoff projection available for Operator members.'),
            key_metrics: raw.key_metrics || null,
            updated_at: raw.updated_at || raw.synced_at || raw.created_at || null
        };
    }

    function renderTeamBadge(abbr, size) {
        const cleanAbbr = String(abbr || 'NBA').trim().toUpperCase();
        const canonical = NBA_TEAM_ABBR_ALIASES[cleanAbbr] || cleanAbbr;
        const colors = NBA_TEAM_COLORS[canonical] || { primary: '#06b6d4', secondary: '#f59e0b' };
        const logoUrl = getNbaLogoUrl(canonical);
        const boxCls = size === 'lg' ? 'w-14 h-14 rounded-2xl text-sm p-1.5' : 'w-12 h-12 rounded-xl text-xs p-1.5';

        const imgHtml = logoUrl
            ? '<img src="' + escapeHtml(logoUrl) + '" alt="' + escapeHtml(canonical) + ' logo" loading="lazy" ' +
                'class="w-9 h-9 object-contain relative z-10 drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)]" ' +
                'onerror="this.classList.add(\'hidden\'); if(this.nextElementSibling) this.nextElementSibling.classList.remove(\'hidden\');">'
            : '';

        const fallbackClass = logoUrl ? 'hidden ' : '';

        return (
            '<div class="' + boxCls + ' relative flex items-center justify-center font-mono font-black tracking-wider text-white uppercase shrink-0 overflow-hidden shadow-lg" ' +
                'style="background: linear-gradient(145deg, ' + colors.primary + '2e, rgba(2,6,23,0.96)); border: 1.5px solid ' + colors.primary + '88; box-shadow: 0 0 18px ' + colors.primary + '26;">' +
                '<span class="absolute top-0 inset-x-0 h-[2px]" style="background: linear-gradient(90deg, ' + colors.primary + ', ' + colors.secondary + ');"></span>' +
                imgHtml +
                '<span data-logo-fallback="true" class="' + fallbackClass + 'relative z-10">' + escapeHtml(canonical) + '</span>' +
            '</div>'
        );
    }

    function getVerdictBadgeHtml(verdict) {
        if (verdict === 'CONTENDER') {
            return '<span class="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/45 text-emerald-300 font-mono text-[10px] font-bold uppercase tracking-wider">CONTENDER</span>';
        }
        if (verdict === 'VALUE BUY') {
            return '<span class="px-2 py-0.5 rounded-md bg-cyanAccent/15 border border-cyanAccent/45 text-cyanAccent font-mono text-[10px] font-bold uppercase tracking-wider">VALUE BUY</span>';
        }
        if (verdict === 'FRAUD WATCH') {
            return '<span class="px-2 py-0.5 rounded-md bg-amber-500/15 border border-rose-400/45 text-amber-300 font-mono text-[10px] font-bold uppercase tracking-wider">FRAUD WATCH</span>';
        }
        return '<span class="px-2 py-0.5 rounded-md bg-slate-500/15 border border-slate-400/35 text-slate-300 font-mono text-[10px] font-bold uppercase tracking-wider">REBUILDING</span>';
    }

    function getTrajectoryHtml(trajectory) {
        if (trajectory === 'RISING') {
            return '<span class="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-neon">▲ RISING</span>';
        }
        if (trajectory === 'SLIDING') {
            return '<span class="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-rose-400">▼ SLIDING</span>';
        }
        return '<span class="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">● STEADY</span>';
    }

    function formatLeaderStatValue(rawVal, unitSuffix) {
        if (rawVal === null || rawVal === undefined || rawVal === '') return '—';
        const str = String(rawVal).trim();
        if (!str) return '—';
        if (/[a-z]/i.test(str)) return str;
        return `${str} ${unitSuffix}`;
    }

    function parseKeyMetricsData(team) {
        const rawKm = team && team.key_metrics;
        let km = rawKm;
        if (typeof km === 'string') {
            try { km = JSON.parse(km); } catch (e) { km = [km]; }
        }

        const isObj = Boolean(km && typeof km === 'object' && !Array.isArray(km));
        const rawLeaders = isObj && km.leaders && typeof km.leaders === 'object' ? km.leaders : {};
        const rawSplits = isObj && km.splits && typeof km.splits === 'object' ? km.splits : {};
        const rawInjuries = isObj && Array.isArray(km.injuries) ? km.injuries : [];
        let rawStorylines = isObj && Array.isArray(km.storylines) ? km.storylines : [];

        if (!rawStorylines.length && Array.isArray(km)) {
            rawStorylines = km.map(function (entry) {
                if (entry && typeof entry === 'object') {
                    const label = entry.label || entry.name || entry.metric || Object.keys(entry)[0] || '';
                    const val = entry.value !== undefined ? entry.value : (label ? entry[label] : '');
                    return label && val !== undefined ? `${label}: ${val}` : String(label || val);
                }
                return String(entry);
            }).filter(Boolean);
        }

        const leaders = {
            pts: {
                name: rawLeaders.pts && rawLeaders.pts.name ? String(rawLeaders.pts.name) : '—',
                value: rawLeaders.pts ? formatLeaderStatValue(rawLeaders.pts.value, 'PPG') : 'Awaiting Sync'
            },
            reb: {
                name: rawLeaders.reb && rawLeaders.reb.name ? String(rawLeaders.reb.name) : '—',
                value: rawLeaders.reb ? formatLeaderStatValue(rawLeaders.reb.value, 'RPG') : 'Awaiting Sync'
            },
            ast: {
                name: rawLeaders.ast && rawLeaders.ast.name ? String(rawLeaders.ast.name) : '—',
                value: rawLeaders.ast ? formatLeaderStatValue(rawLeaders.ast.value, 'APG') : 'Awaiting Sync'
            }
        };

        const offNum = Number(rawSplits.off_rtg ?? (team && team.off_rating));
        const defNum = Number(rawSplits.def_rtg ?? (team && team.def_rating));
        const netNum = Number(rawSplits.net_rtg ?? (team && team.net_rating));
        const paceNum = Number(rawSplits.pace);
        const ppgNum = Number(rawSplits.ppg);
        const oppPpgNum = Number(rawSplits.opp_ppg);

        const splits = {
            off_rtg: Number.isFinite(offNum) ? offNum.toFixed(1) : '—',
            def_rtg: Number.isFinite(defNum) ? defNum.toFixed(1) : '—',
            net_rtg_num: Number.isFinite(netNum) ? netNum : null,
            net_rtg: Number.isFinite(netNum) ? ((netNum >= 0 ? '+' : '') + netNum.toFixed(1)) : '—',
            pace: Number.isFinite(paceNum) && paceNum > 0 ? paceNum.toFixed(1) : '—',
            ppg: Number.isFinite(ppgNum) && ppgNum > 0 ? ppgNum.toFixed(1) : '—',
            opp_ppg: Number.isFinite(oppPpgNum) && oppPpgNum > 0 ? oppPpgNum.toFixed(1) : '—',
            home_record: rawSplits.home_record ? String(rawSplits.home_record) : '—',
            away_record: rawSplits.away_record ? String(rawSplits.away_record) : '—'
        };

        const injuries = rawInjuries
            .filter(function (item) { return item && (item.player || item.name); })
            .map(function (item) {
                return {
                    player: String(item.player || item.name),
                    status: String(item.status || 'DTD').trim().toUpperCase(),
                    detail: String(item.detail || item.note || 'Rotation status monitored')
                };
            });

        const storylines = rawStorylines
            .map(function (s) { return String(s || '').trim(); })
            .filter(Boolean);

        return { leaders, splits, injuries, storylines };
    }

    function renderDossierLeaders(leaders) {
        const container = document.getElementById('dossier-leaders-grid');
        if (!container) return;

        const cards = [
            { label: 'SCORING', accent: 'text-neon', data: leaders.pts },
            { label: 'REBOUNDS', accent: 'text-cyanAccent', data: leaders.reb },
            { label: 'ASSISTS', accent: 'text-brand', data: leaders.ast }
        ];

        container.innerHTML = cards.map(function (card) {
            return (
                '<div class="bg-black/50 border border-white/10 rounded-xl p-3 min-w-0">' +
                    '<div class="font-mono text-[9px] font-bold uppercase tracking-widest text-slate-400">' + card.label + '</div>' +
                    '<div class="font-heading font-bold text-xs sm:text-sm text-white truncate mt-1">' + escapeHtml(card.data.name) + '</div>' +
                    '<div class="font-mono font-black text-xs tabular-nums mt-0.5 ' + card.accent + '">' + escapeHtml(card.data.value) + '</div>' +
                '</div>'
            );
        }).join('');
    }

    function renderDossierSplits(splits) {
        const container = document.getElementById('dossier-splits-grid');
        if (!container) return;

        const netColor = splits.net_rtg_num === null
            ? 'text-slate-300'
            : (splits.net_rtg_num >= 4 ? 'text-neon' : (splits.net_rtg_num >= 0 ? 'text-emerald-300' : 'text-rose-400'));

        const cells = [
            { label: 'OFF RTG', val: splits.off_rtg, cls: 'text-cyanAccent' },
            { label: 'DEF RTG', val: splits.def_rtg, cls: 'text-slate-200' },
            { label: 'NET RTG', val: splits.net_rtg, cls: netColor },
            { label: 'PACE', val: splits.pace, cls: 'text-slate-200' },
            { label: 'PPG', val: splits.ppg, cls: 'text-white' },
            { label: 'OPP PPG', val: splits.opp_ppg, cls: 'text-slate-300' },
            { label: 'HOME', val: splits.home_record, cls: 'text-emerald-300' },
            { label: 'AWAY', val: splits.away_record, cls: 'text-amber-300' }
        ];

        container.innerHTML = cells.map(function (cell) {
            return (
                '<div class="bg-black/50 border border-white/10 rounded-xl px-2.5 py-2 text-center">' +
                    '<div class="font-mono text-[9px] uppercase tracking-wider text-slate-400">' + cell.label + '</div>' +
                    '<div class="font-mono font-bold text-xs sm:text-sm tabular-nums mt-0.5 ' + cell.cls + '">' + escapeHtml(cell.val) + '</div>' +
                '</div>'
            );
        }).join('');
    }

    function renderDossierInjuries(injuries) {
        const container = document.getElementById('dossier-injuries-list');
        if (!container) return;

        if (!injuries || injuries.length === 0) {
            container.innerHTML =
                '<div class="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/45 text-emerald-300 font-mono text-[11px] font-bold uppercase tracking-wider">' +
                    '✓ NO MAJOR ROTATION INJURIES REPORTED' +
                '</div>';
            return;
        }

        container.innerHTML = injuries.map(function (inj) {
            const isSevere = inj.status === 'OUT' || inj.status === 'DOUBTFUL';
            const pillCls = isSevere
                ? 'bg-rose-500/15 border-rose-400/45 text-rose-300'
                : 'bg-amber-500/15 border-amber-400/45 text-amber-300';
            const rowBorder = isSevere ? 'border-rose-500/25' : 'border-amber-500/25';

            return (
                '<div class="bg-black/50 border ' + rowBorder + ' rounded-xl px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">' +
                    '<div class="flex items-center gap-2.5 min-w-0">' +
                        '<span class="px-2 py-0.5 rounded-md border font-mono text-[9px] font-black uppercase tracking-wider shrink-0 ' + pillCls + '">' + escapeHtml(inj.status) + '</span>' +
                        '<span class="font-heading font-bold text-xs sm:text-sm text-white truncate">' + escapeHtml(inj.player) + '</span>' +
                    '</div>' +
                    '<span class="font-mono text-[11px] text-slate-400 leading-snug">' + escapeHtml(inj.detail) + '</span>' +
                '</div>'
            );
        }).join('');
    }

    function renderDossierStorylines(storylines) {
        const container = document.getElementById('dossier-storylines-list');
        if (!container) return;

        const items = storylines && storylines.length
            ? storylines
            : ['Efficiency and schedule-adjusted rating model active for this matchup window.'];

        container.innerHTML = items.map(function (note) {
            return (
                '<li class="flex items-start gap-2.5 text-xs sm:text-sm text-slate-200 leading-relaxed">' +
                    '<span class="text-cyanAccent font-mono font-bold select-none shrink-0 mt-0.5">&#9656;</span>' +
                    '<span>' + escapeHtml(note) + '</span>' +
                '</li>'
            );
        }).join('');
    }

    function formatSyncTimestamp(isoString) {
        if (!isoString) return isPreviewFallback ? 'PREVIEW SAMPLE' : 'LIVE';
        const dt = new Date(isoString);
        if (isNaN(dt.getTime())) return 'LIVE';
        return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' • ' + dt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    }

    function updateTelemetryStrip() {
        const total = allTeams.length;
        const contenders = allTeams.filter(function (t) { return t.verdict_tag === 'CONTENDER'; }).length;
        const valueBuys = allTeams.filter(function (t) { return t.verdict_tag === 'VALUE BUY'; }).length;
        const fraudWatch = allTeams.filter(function (t) { return t.verdict_tag === 'FRAUD WATCH'; }).length;

        let latestIso = null;
        allTeams.forEach(function (t) {
            if (t.updated_at && (!latestIso || new Date(t.updated_at) > new Date(latestIso))) {
                latestIso = t.updated_at;
            }
        });

        const elTotal = document.getElementById('stat-teams-tracked');
        const elCont = document.getElementById('stat-contenders');
        const elVal = document.getElementById('stat-value-buys');
        const elFraud = document.getElementById('stat-fraud-watch');
        const elSync = document.getElementById('stat-last-sync');

        if (elTotal) elTotal.textContent = String(total);
        if (elCont) elCont.textContent = String(contenders);
        if (elVal) elVal.textContent = String(valueBuys);
        if (elFraud) elFraud.textContent = String(fraudWatch);
        if (elSync) elSync.textContent = isPreviewFallback ? 'PREVIEW SAMPLE' : formatSyncTimestamp(latestIso);
    }

    function getFilteredSortedTeams() {
        const q = searchQuery.trim().toLowerCase();
        const filtered = allTeams.filter(function (t) {
            if (activeConference !== 'ALL' && t.conference !== activeConference) return false;
            if (activeVerdict !== 'ALL' && t.verdict_tag !== activeVerdict) return false;
            if (q) {
                const haystack = (t.team_name + ' ' + t.team_abbr).toLowerCase();
                if (!haystack.includes(q)) return false;
            }
            return true;
        });

        filtered.sort(function (a, b) {
            if (activeSort === 'net_rating') {
                return b.net_rating - a.net_rating;
            }
            if (activeSort === 'win_pct') {
                return b.win_pct - a.win_pct || b.net_rating - a.net_rating;
            }
            if (a.seed !== b.seed) return a.seed - b.seed;
            if (a.conference !== b.conference) return a.conference.localeCompare(b.conference);
            return b.net_rating - a.net_rating;
        });

        return filtered;
    }

    function renderTeamGrid() {
        const grid = document.getElementById('nba-teams-grid');
        const emptyEl = document.getElementById('nba-empty-filter-state');
        const skel = document.getElementById('nba-loading-skeleton');
        if (skel) skel.classList.add('hidden');
        if (!grid || !emptyEl) return;

        const teams = getFilteredSortedTeams();
        if (teams.length === 0) {
            grid.classList.add('hidden');
            grid.innerHTML = '';
            emptyEl.classList.remove('hidden');
            return;
        }

        emptyEl.classList.add('hidden');
        grid.classList.remove('hidden');

        grid.innerHTML = teams.map(function (t) {
            const netStr = (t.net_rating >= 0 ? '+' : '') + t.net_rating.toFixed(1);
            const netColor = t.net_rating >= 4 ? 'text-neon' : (t.net_rating >= 0 ? 'text-emerald-300' : 'text-rose-400');

            return (
                '<article data-team-abbr="' + escapeHtml(t.team_abbr) + '" tabindex="0" role="button" aria-label="Open ' + escapeHtml(t.team_name) + ' Dossier" ' +
                    'class="nba-team-card terminal-panel group bg-studio/65 hover:bg-studio/90 backdrop-blur-xl border border-white/10 hover:border-cyanAccent/50 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-xl hover:shadow-[0_0_28px_rgba(6,182,212,0.16)] transition-all duration-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-cyanAccent">' +
                    '<div class="space-y-3.5">' +
                        '<div class="flex items-center justify-between gap-2">' +
                            '<div class="flex items-center gap-2 min-w-0">' +
                                '<span class="px-2 py-0.5 rounded bg-white/5 border border-white/10 font-mono text-[9px] font-bold uppercase tracking-wider text-slate-300 shrink-0">' + escapeHtml(t.conference) + ' #' + escapeHtml(t.seed) + '</span>' +
                                getTrajectoryHtml(t.trajectory) +
                            '</div>' +
                            '<div class="shrink-0">' + getVerdictBadgeHtml(t.verdict_tag) + '</div>' +
                        '</div>' +
                        '<div class="flex items-center gap-3 min-w-0">' +
                            renderTeamBadge(t.team_abbr, 'md') +
                            '<h2 class="font-heading font-black text-sm sm:text-base text-white group-hover:text-cyanAccent transition-colors leading-snug">' + escapeHtml(t.team_name) + '</h2>' +
                        '</div>' +

                        '<div class="grid grid-cols-2 sm:flex sm:items-center sm:justify-between gap-2.5 sm:gap-2 bg-black/50 border border-white/10 rounded-xl px-3 py-2.5 text-center">' +
                            '<div class="shrink-0">' +
                                '<div class="font-mono text-[9px] text-slate-500 uppercase">RECORD</div>' +
                                '<div class="font-mono font-bold text-xs text-white tabular-nums mt-0.5">' + escapeHtml(t.record) + '</div>' +
                            '</div>' +
                            '<div class="shrink-0">' +
                                '<div class="font-mono text-[9px] text-slate-500 uppercase">L10 / STRK</div>' +
                                '<div class="font-mono font-bold text-[10px] sm:text-[11px] text-slate-200 tabular-nums mt-0.5">' + escapeHtml(t.l10) + ' • ' + escapeHtml(t.streak) + '</div>' +
                            '</div>' +
                            '<div class="shrink-0">' +
                                '<div class="font-mono text-[9px] text-slate-500 uppercase">OFF / DEF</div>' +
                                '<div class="font-mono font-bold text-[10px] sm:text-[11px] text-slate-300 tabular-nums mt-0.5">' + t.off_rating.toFixed(1) + '/' + t.def_rating.toFixed(1) + '</div>' +
                            '</div>' +
                            '<div class="shrink-0">' +
                                '<div class="font-mono text-[9px] text-slate-500 uppercase">NET RTG</div>' +
                                '<div class="font-mono font-black text-xs tabular-nums mt-0.5 ' + netColor + '">' + escapeHtml(netStr) + '</div>' +
                            '</div>' +
                        '</div>' +

                        '<p class="text-xs text-slate-300 leading-relaxed line-clamp-3">' + escapeHtml(t.baseline_summary) + '</p>' +
                    '</div>' +

                    '<div class="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">' +
                        '<span class="font-mono text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-500">QUANT TELEMETRY</span>' +
                        '<span class="font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-cyanAccent group-hover:text-neon group-hover:translate-x-0.5 transition-all whitespace-nowrap">OPEN DOSSIER &amp; ASK AI →</span>' +
                    '</div>' +
                '</article>'
            );
        }).join('');

        grid.querySelectorAll('.nba-team-card').forEach(function (card) {
            const abbr = card.getAttribute('data-team-abbr');
            card.addEventListener('click', function () { openTeamDossier(abbr); });
            card.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openTeamDossier(abbr);
                }
            });
        });
    }

    function syncFilterButtonStyles() {
        document.querySelectorAll('.conf-filter-btn').forEach(function (btn) {
            const val = btn.getAttribute('data-conf-filter');
            if (val === activeConference) {
                btn.className = 'conf-filter-btn px-3 py-1.5 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider bg-white text-background transition-all cursor-pointer shrink-0';
            } else {
                btn.className = 'conf-filter-btn px-3 py-1.5 rounded-lg font-mono text-[11px] font-bold uppercase tracking-wider bg-white/5 text-slate-300 hover:text-white border border-white/10 transition-all cursor-pointer shrink-0';
            }
        });

        document.querySelectorAll('.verdict-filter-btn').forEach(function (btn) {
            const val = btn.getAttribute('data-verdict-filter');
            const isActive = val === activeVerdict;
            if (val === 'ALL') {
                btn.className = isActive
                    ? 'verdict-filter-btn px-2.5 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-white text-background transition-all cursor-pointer shrink-0'
                    : 'verdict-filter-btn px-2.5 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-white/5 text-slate-300 hover:text-white border border-white/10 transition-all cursor-pointer shrink-0';
            } else if (val === 'CONTENDER') {
                btn.className = isActive
                    ? 'verdict-filter-btn px-2.5 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-emerald-400 text-background shadow-[0_0_12px_rgba(52,211,153,0.4)] transition-all cursor-pointer shrink-0'
                    : 'verdict-filter-btn px-2.5 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-300 border border-emerald-400/30 hover:bg-emerald-500/20 transition-all cursor-pointer shrink-0';
            } else if (val === 'VALUE BUY') {
                btn.className = isActive
                    ? 'verdict-filter-btn px-2.5 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-cyanAccent text-background shadow-[0_0_12px_rgba(6,182,212,0.4)] transition-all cursor-pointer shrink-0'
                    : 'verdict-filter-btn px-2.5 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-cyanAccent/10 text-cyanAccent border border-cyanAccent/30 hover:bg-cyanAccent/20 transition-all cursor-pointer shrink-0';
            } else if (val === 'FRAUD WATCH') {
                btn.className = isActive
                    ? 'verdict-filter-btn px-2.5 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-amber-400 text-background shadow-[0_0_12px_rgba(245,158,11,0.4)] transition-all cursor-pointer shrink-0'
                    : 'verdict-filter-btn px-2.5 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-amber-500/10 text-amber-300 border border-amber-400/30 hover:bg-amber-500/20 transition-all cursor-pointer shrink-0';
            } else {
                btn.className = isActive
                    ? 'verdict-filter-btn px-2.5 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-slate-300 text-background transition-all cursor-pointer shrink-0'
                    : 'verdict-filter-btn px-2.5 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-slate-500/15 text-slate-300 border border-white/15 hover:bg-slate-500/25 transition-all cursor-pointer shrink-0';
            }
        });
    }

    // ============================================================
    // QUOTA & OPERATOR TIER SYNC
    // ============================================================
    function updateQuotaUI() {
        const billing = getBillingEngine();
        if (!activeQuotaState.isSignedIn) {
            activeQuotaState = billing.getGuestQuotaState();
        }
        const pillState = billing.formatQuotaPillState(activeQuotaState);
        const pillEl = document.getElementById('nba-quota-pill');
        const textEl = document.getElementById('nba-quota-text');
        const upgradeBtn = document.getElementById('nba-upgrade-cta-btn');
        const authHint = document.getElementById('nba-auth-hint');
        const dossierQuotaBadge = document.getElementById('dossier-ai-quota-badge');

        if (textEl) textEl.textContent = pillState.text;
        if (dossierQuotaBadge) {
            dossierQuotaBadge.textContent = activeQuotaState.isOperator
                ? `⚡ OPERATOR • ${activeQuotaState.remaining} / ${activeQuotaState.limit} LEFT`
                : `⚡ FREE • ${activeQuotaState.remaining} / ${activeQuotaState.limit} LEFT`;
            dossierQuotaBadge.className = activeQuotaState.isOperator
                ? 'font-mono text-[10px] font-bold uppercase text-emerald-300'
                : (activeQuotaState.remaining === 0 ? 'font-mono text-[10px] font-bold uppercase text-redAccent' : 'font-mono text-[10px] font-bold uppercase text-amber-300');
        }

        if (pillEl) {
            pillEl.setAttribute('data-quota-variant', pillState.variant);
            if (pillState.variant === 'operator') {
                pillEl.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider transition-all';
                pillEl.style.background = 'linear-gradient(90deg, rgba(6,182,212,0.22), rgba(16,185,129,0.24))';
                pillEl.style.border = '1px solid rgba(52,211,153,0.6)';
                pillEl.style.color = '#6ee7b7';
                pillEl.style.boxShadow = '0 0 16px rgba(16,185,129,0.32)';
            } else if (pillState.variant === 'exhausted') {
                pillEl.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider transition-all';
                pillEl.style.background = 'rgba(239,68,68,0.18)';
                pillEl.style.border = '1px solid rgba(239,68,68,0.55)';
                pillEl.style.color = '#f87171';
                pillEl.style.boxShadow = '0 0 14px rgba(239,68,68,0.28)';
            } else {
                pillEl.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider transition-all';
                pillEl.style.background = 'rgba(245,158,11,0.16)';
                pillEl.style.border = '1px solid rgba(251,191,36,0.45)';
                pillEl.style.color = '#fcd34d';
                pillEl.style.boxShadow = '0 0 12px rgba(245,158,11,0.2)';
            }
        }

        if (upgradeBtn) {
            upgradeBtn.setAttribute('href', pillState.checkoutUrl);
            upgradeBtn.classList.toggle('hidden', !pillState.showUpgradeBtn);
        }

        if (authHint) {
            if (activeQuotaState.isOperator) {
                authHint.textContent = `Operator Active: ${activeQuotaState.email || 'Pro Tier'}`;
                authHint.className = 'font-mono text-[10px] text-emerald-400 uppercase tracking-wider';
            } else if (activeQuotaState.isSignedIn && activeQuotaState.email) {
                authHint.textContent = `Signed in: ${activeQuotaState.email}`;
                authHint.className = 'font-mono text-[10px] text-slate-400 uppercase tracking-wider';
            } else {
                authHint.textContent = 'Sign in to sync Operator Pro unlocks';
                authHint.className = 'font-mono text-[10px] text-slate-500 uppercase tracking-wider';
            }
        }

        const paywallCta = document.getElementById('dossier-paywall-cta');
        if (paywallCta) {
            paywallCta.setAttribute('href', buildStripeCheckoutUrl(activeQuotaState.email));
        }
        const paywallSignIn = document.getElementById('dossier-paywall-signin-btn');
        if (paywallSignIn) {
            paywallSignIn.classList.toggle('hidden', Boolean(activeQuotaState.isSignedIn));
        }

        if (selectedTeam) {
            renderDossierOutlookSection(selectedTeam);
        }
    }

    async function detectNbaQuotaTier() {
        const billing = getBillingEngine();
        try {
            const activeDb = window.db || (typeof db !== 'undefined' ? db : null);
            if (!activeDb || !activeDb.auth) {
                activeQuotaState = billing.getGuestQuotaState();
                updateQuotaUI();
                return;
            }
            const { data: { session } } = await activeDb.auth.getSession();
            if (!session || !session.user || !session.user.email) {
                activeQuotaState = billing.getGuestQuotaState();
                updateQuotaUI();
                if (typeof window.syncStripeOperatorLinks === 'function') {
                    window.syncStripeOperatorLinks('');
                }
                return;
            }

            const userEmail = String(session.user.email).trim();
            activeQuotaState = {
                isOperator: false,
                isSignedIn: true,
                tier: 'free',
                remaining: billing.FREE_LIMIT,
                limit: billing.FREE_LIMIT,
                used: 0,
                email: userEmail
            };

            if (typeof window.syncStripeOperatorLinks === 'function') {
                window.syncStripeOperatorLinks(userEmail);
            }

            // 1. Authoritative /quota check
            try {
                const resp = await fetch(`${QUOTA_API_ENDPOINT}?email=${encodeURIComponent(userEmail)}`, {
                    method: 'GET',
                    headers: { 'Accept': 'application/json' }
                });
                if (resp.ok) {
                    const data = await resp.json();
                    activeQuotaState = billing.parseQuotaSnapshot(data, {
                        ...activeQuotaState,
                        isSignedIn: true,
                        email: userEmail
                    });
                    if (data && String(data.plan_tier || (data.quota && data.quota.plan_tier) || '').toLowerCase() === 'operator') {
                        activeQuotaState.isOperator = true;
                        activeQuotaState.tier = 'operator';
                    }
                }
            } catch (e) {}

            // 2. Fallback check against ai_subscriptions if /quota did not confirm operator
            if (!activeQuotaState.isOperator) {
                try {
                    const { data: subRow } = await activeDb
                        .from('ai_subscriptions')
                        .select('plan_tier, status, query_limit, queries_used')
                        .eq('user_email', userEmail.toLowerCase())
                        .maybeSingle();
                    if (subRow && String(subRow.plan_tier || '').toLowerCase() === 'operator' && String(subRow.status || 'active').toLowerCase() !== 'canceled') {
                        const limit = Number(subRow.query_limit || billing.OPERATOR_LIMIT);
                        const used = Number(subRow.queries_used || 0);
                        activeQuotaState = {
                            ...activeQuotaState,
                            isOperator: true,
                            tier: 'operator',
                            limit: limit,
                            used: used,
                            remaining: Math.max(0, limit - used)
                        };
                    }
                } catch (e) {}
            }
        } catch (e) {}
        updateQuotaUI();
    }

    // Hook into global auth refresh without clobbering any existing page-level detector
    const prevDetectUserQuotaTier = typeof window.detectUserQuotaTier === 'function' ? window.detectUserQuotaTier : null;
    window.detectUserQuotaTier = function () {
        if (prevDetectUserQuotaTier) {
            try { prevDetectUserQuotaTier(); } catch (e) {}
        }
        return detectNbaQuotaTier();
    };

    function handlePostCheckoutUpgradeBanner() {
        try {
            const params = new URLSearchParams(window.location.search);
            if (params.get('upgraded') !== 'true') return;
            const banner = document.getElementById('operator-upgraded-banner');
            if (banner) banner.classList.remove('hidden');
            params.delete('upgraded');
            const nextSearch = params.toString();
            const cleanUrl = window.location.pathname + (nextSearch ? '?' + nextSearch : '') + (window.location.hash || '');
            window.history.replaceState({}, document.title, cleanUrl);
        } catch (e) {}
    }

    // ============================================================
    // DOSSIER MODAL & OPERATOR GATING
    // ============================================================
    function renderDossierOutlookSection(team) {
        const tierBadge = document.getElementById('dossier-outlook-tier-badge');
        const unlockedBox = document.getElementById('dossier-outlook-unlocked');
        const lockedBox = document.getElementById('dossier-outlook-locked');
        const fullEl = document.getElementById('dossier-future-outlook-full');
        const teaserEl = document.getElementById('dossier-future-outlook-teaser');
        const blurredEl = document.getElementById('dossier-future-outlook-blurred');

        const outlookText = String(team.future_outlook || '');
        const isOperator = Boolean(activeQuotaState.isOperator || activeQuotaState.tier === 'operator');

        if (isOperator) {
            if (tierBadge) {
                tierBadge.textContent = 'OPERATOR UNLOCKED';
                tierBadge.className = 'px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/50 font-mono text-[9px] font-bold uppercase text-emerald-300';
            }
            if (fullEl) fullEl.textContent = outlookText;
            if (unlockedBox) unlockedBox.classList.remove('hidden');
            if (lockedBox) lockedBox.classList.add('hidden');
        } else {
            if (tierBadge) {
                tierBadge.textContent = 'OPERATOR TIER';
                tierBadge.className = 'px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 font-mono text-[9px] font-bold uppercase text-amber-300';
            }
            const splitIdx = Math.min(100, outlookText.length);
            const teaser = outlookText.slice(0, splitIdx);
            const remainder = outlookText.slice(splitIdx) || ' Full playoff futures modeling, trade deadline targets, and sharp market pricing discrepancies are reserved for Operator members.';
            if (teaserEl) teaserEl.textContent = teaser;
            if (blurredEl) blurredEl.textContent = remainder;
            if (unlockedBox) unlockedBox.classList.add('hidden');
            if (lockedBox) lockedBox.classList.remove('hidden');
        }
    }

    function openTeamDossier(abbr) {
        const team = allTeams.find(function (t) { return t.team_abbr === abbr; });
        if (!team) return;
        selectedTeam = team;

        const modal = document.getElementById('nba-dossier-modal');
        const panel = document.getElementById('nba-dossier-panel');
        const badgeSlot = document.getElementById('dossier-badge-slot');
        const confSeedEl = document.getElementById('dossier-conf-seed');
        const verdictEl = document.getElementById('dossier-verdict-pill');
        const trajEl = document.getElementById('dossier-trajectory-pill');
        const nameEl = document.getElementById('dossier-team-name');

        if (badgeSlot) badgeSlot.innerHTML = renderTeamBadge(team.team_abbr, 'lg');
        if (confSeedEl) confSeedEl.textContent = `${team.conference} #${team.seed}`;
        if (verdictEl) verdictEl.innerHTML = getVerdictBadgeHtml(team.verdict_tag);
        if (trajEl) trajEl.innerHTML = getTrajectoryHtml(team.trajectory);
        if (nameEl) nameEl.textContent = team.team_name;

        const recEl = document.getElementById('dossier-stat-record');
        const seedEl = document.getElementById('dossier-stat-seed');
        const l10El = document.getElementById('dossier-stat-l10');
        const strkEl = document.getElementById('dossier-stat-streak');
        const offEl = document.getElementById('dossier-stat-off');
        const defEl = document.getElementById('dossier-stat-def');
        const netEl = document.getElementById('dossier-stat-net');

        if (recEl) recEl.textContent = team.record;
        if (seedEl) seedEl.textContent = `#${team.seed}`;
        if (l10El) l10El.textContent = team.l10;
        if (strkEl) strkEl.textContent = team.streak;
        if (offEl) offEl.textContent = team.off_rating.toFixed(1);
        if (defEl) defEl.textContent = team.def_rating.toFixed(1);
        if (netEl) {
            const netStr = (team.net_rating >= 0 ? '+' : '') + team.net_rating.toFixed(1);
            netEl.textContent = netStr;
            netEl.className = 'font-mono font-black text-xs sm:text-sm tabular-nums mt-0.5 ' + (team.net_rating >= 4 ? 'text-neon' : (team.net_rating >= 0 ? 'text-emerald-300' : 'text-rose-400'));
        }

        const baseEl = document.getElementById('dossier-baseline-summary');
        const teamLabelEl = document.getElementById('dossier-ai-team-label');
        if (baseEl) baseEl.textContent = team.baseline_summary;
        if (teamLabelEl) teamLabelEl.textContent = `${team.team_name} (${team.team_abbr})`;

        const parsedKm = parseKeyMetricsData(team);
        renderDossierLeaders(parsedKm.leaders);
        renderDossierSplits(parsedKm.splits);
        renderDossierInjuries(parsedKm.injuries);
        renderDossierStorylines(parsedKm.storylines);

        const stream = document.getElementById('dossier-ai-stream');
        if (stream) {
            stream.innerHTML = '';
            stream.classList.add('hidden');
            stream.classList.remove('flex');
        }
        const aiInput = document.getElementById('dossier-ai-input');
        if (aiInput) aiInput.value = '';

        const scrollBody = document.getElementById('dossier-scroll-body');
        renderDossierOutlookSection(team);
        updateQuotaUI();

        if (modal && panel) {
            document.body.style.overflow = 'hidden';
            modal.classList.remove('hidden');
            requestAnimationFrame(function () {
                if (scrollBody) scrollBody.scrollTop = 0;
                modal.classList.remove('opacity-0');
                panel.classList.remove('translate-x-full');
            });
        }
    }

    function closeTeamDossier() {
        const modal = document.getElementById('nba-dossier-modal');
        const panel = document.getElementById('nba-dossier-panel');
        if (!modal || !panel) return;
        modal.classList.add('opacity-0');
        panel.classList.add('translate-x-full');
        setTimeout(function () {
            modal.classList.add('hidden');
            document.body.style.overflow = '';
        }, 260);
    }

    // ============================================================
    // CONTEXT-LOADED ASK TERMINAL AI CO-PILOT
    // ============================================================
    function buildTeamContextPrompt(team, userQuestion) {
        const parsedKm = parseKeyMetricsData(team);
        const leadersLine =
            `Scoring: ${parsedKm.leaders.pts.name} (${parsedKm.leaders.pts.value}) | ` +
            `Rebounds: ${parsedKm.leaders.reb.name} (${parsedKm.leaders.reb.value}) | ` +
            `Assists: ${parsedKm.leaders.ast.name} (${parsedKm.leaders.ast.value})`;
        const splitsLine =
            `OFF ${parsedKm.splits.off_rtg} | DEF ${parsedKm.splits.def_rtg} | NET ${parsedKm.splits.net_rtg} | ` +
            `PACE ${parsedKm.splits.pace} | PPG ${parsedKm.splits.ppg} | OPP PPG ${parsedKm.splits.opp_ppg} | ` +
            `HOME ${parsedKm.splits.home_record} | AWAY ${parsedKm.splits.away_record}`;
        const injuriesLine = parsedKm.injuries.length
            ? parsedKm.injuries.map(function (i) { return `${i.player} [${i.status}] - ${i.detail}`; }).join('; ')
            : 'No major rotation injuries reported';
        const storylinesLine = parsedKm.storylines.length
            ? parsedKm.storylines.map(function (s) { return `- ${s}`; }).join('\n')
            : '- Quantitative efficiency model active';

        return (
            `[NBA QUANT FRONT OFFICE CONTEXT]\n` +
            `Team: ${team.team_name} (${team.team_abbr})\n` +
            `Standing: ${team.conference} #${team.seed} | Record: ${team.record} | L10: ${team.l10} | Streak: ${team.streak}\n` +
            `Efficiency: OFF ${team.off_rating.toFixed(1)} / DEF ${team.def_rating.toFixed(1)} / NET ${(team.net_rating >= 0 ? '+' : '') + team.net_rating.toFixed(1)}\n` +
            `Model Verdict: ${team.verdict_tag} (${team.trajectory})\n` +
            `Baseline Summary: ${team.baseline_summary}\n` +
            `Team Leaders: ${leadersLine}\n` +
            `Advanced Splits: ${splitsLine}\n` +
            `Active Injury Watch: ${injuriesLine}\n` +
            `Morale, Chemistry & Storylines:\n${storylinesLine}\n\n` +
            `User Question: ${userQuestion}`
        );
    }

    function extractReplyFromPayload(data) {
        if (!data) return null;
        if (typeof data === 'string' && data.trim()) return data.trim();
        if (typeof data.reply === 'string' && data.reply.trim()) return data.reply.trim();
        if (typeof data.response === 'string' && data.response.trim()) return data.response.trim();
        if (data.node_response) {
            if (typeof data.node_response.response === 'string' && data.node_response.response.trim()) return data.node_response.response.trim();
            if (typeof data.node_response.insights === 'string' && data.node_response.insights.trim()) return data.node_response.insights.trim();
            if (typeof data.node_response.action === 'string' && data.node_response.action.trim()) return data.node_response.action.trim();
        }
        return null;
    }

    function appendDossierStreamNode(htmlContent) {
        const stream = document.getElementById('dossier-ai-stream');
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

    function renderDossierPaywallResponse(attemptedQuestion) {
        if (attemptedQuestion) {
            appendDossierStreamNode(
                '<div class="self-end max-w-[90%] bg-cyanAccent/15 border border-cyanAccent/40 rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-xs font-mono text-white">' +
                    '<div class="text-[9px] text-cyanAccent uppercase tracking-widest mb-0.5">OPERATOR_PROMPT //</div>' +
                    '<div>' + escapeHtml(attemptedQuestion) + '</div>' +
                '</div>'
            );
        }

        const paywall = getBillingEngine().buildPaywallCardData(activeQuotaState);
        appendDossierStreamNode(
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

    async function submitDossierAiQuery(questionText) {
        if (isAiInFlight || !selectedTeam) return;
        const cleanQuestion = String(questionText || '').trim();
        if (!cleanQuestion) return;

        const billing = getBillingEngine();
        const input = document.getElementById('dossier-ai-input');
        const submitBtn = document.getElementById('dossier-ai-submit-btn');

        if (!activeQuotaState.isSignedIn) {
            activeQuotaState = billing.getGuestQuotaState();
            updateQuotaUI();
            if (activeQuotaState.remaining <= 0) {
                if (input) input.value = '';
                renderDossierPaywallResponse(cleanQuestion);
                return;
            }
        } else if (activeQuotaState.remaining <= 0) {
            if (input) input.value = '';
            renderDossierPaywallResponse(cleanQuestion);
            return;
        }

        if (input) input.value = '';
        isAiInFlight = true;
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = 'THINKING...';
        }

        appendDossierStreamNode(
            '<div class="self-end max-w-[90%] bg-cyanAccent/15 border border-cyanAccent/40 rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-xs font-mono text-white animate-fade-in">' +
                '<div class="text-[9px] text-cyanAccent uppercase tracking-widest mb-0.5">OPERATOR_PROMPT // ' + escapeHtml(selectedTeam.team_abbr) + '</div>' +
                '<div>' + escapeHtml(cleanQuestion) + '</div>' +
            '</div>'
        );

        const loadingNode = appendDossierStreamNode(
            '<div class="self-start w-full bg-black/65 border border-white/10 rounded-xl p-3 font-mono text-xs text-cyanAccent animate-fade-in">' +
                '<div class="flex items-center gap-2">' +
                    '<span class="w-2 h-2 rounded-full bg-cyanAccent animate-ping"></span>' +
                    '<span>&gt; SYNTHESIZING ' + escapeHtml(selectedTeam.team_abbr) + ' FRONT OFFICE INTEL<span class="cursor-blink">_</span></span>' +
                '</div>' +
            '</div>'
        );

        const fullContextPrompt = buildTeamContextPrompt(selectedTeam, cleanQuestion);

        try {
            const response = await fetch(QUERY_API_ENDPOINT, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    prompt: fullContextPrompt,
                    user_email: activeQuotaState.email || null
                })
            });

            const data = await response.json().catch(function () { return null; });
            if (loadingNode) loadingNode.remove();

            const isQuotaExceeded =
                response.status === 402 ||
                (data && (data.error === 'QUOTA_EXCEEDED' || data.code === 'QUOTA_EXCEEDED' || data.status === 'blocked'));

            if (isQuotaExceeded) {
                if (data && data.quota) {
                    activeQuotaState = billing.parseQuotaSnapshot(data.quota, activeQuotaState);
                } else {
                    activeQuotaState = { ...activeQuotaState, remaining: 0 };
                }
                updateQuotaUI();
                renderDossierPaywallResponse(null);
                return;
            }

            if (!response.ok) {
                throw new Error((data && (data.error || data.message)) || ('HTTP ' + response.status));
            }

            if (data && data.quota) {
                activeQuotaState = billing.parseQuotaSnapshot(data.quota, activeQuotaState);
            } else if (!activeQuotaState.isSignedIn) {
                billing.incrementGuestQueriesUsed();
                activeQuotaState = billing.getGuestQuotaState();
            } else {
                activeQuotaState = {
                    ...activeQuotaState,
                    remaining: Math.max(0, activeQuotaState.remaining - 1)
                };
            }
            updateQuotaUI();

            const replyText = extractReplyFromPayload(data);
            if (replyText) {
                appendDossierStreamNode(
                    '<div class="self-start w-full bg-studio/90 border border-cyanAccent/35 rounded-2xl p-4 shadow-lg animate-fade-in">' +
                        '<div class="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-white/10">' +
                            '<div class="flex items-center gap-2">' +
                                '<span class="w-2 h-2 rounded-full bg-neon"></span>' +
                                '<span class="font-mono text-[10px] font-bold text-cyanAccent uppercase tracking-widest">TERMINAL AI // ' + escapeHtml(selectedTeam.team_abbr) + ' BRIEFING</span>' +
                            '</div>' +
                            '<span class="font-mono text-[9px] text-slate-500 uppercase">QUANT VERIFIED</span>' +
                        '</div>' +
                        '<div class="font-mono text-xs text-slate-200 leading-relaxed space-y-2">' + formatTerminalText(replyText) + '</div>' +
                    '</div>'
                );
            } else {
                appendDossierStreamNode(
                    '<div class="self-start w-full bg-black/70 border border-amber-400/40 rounded-xl p-3 font-mono text-xs text-amber-300">' +
                        'Terminal AI returned an empty payload. Please try your question again.' +
                    '</div>'
                );
            }
        } catch (err) {
            if (loadingNode) loadingNode.remove();
            appendDossierStreamNode(
                '<div class="self-start w-full bg-black/70 border border-redAccent/45 rounded-xl p-3 font-mono text-xs text-redAccent">' +
                    'Unable to reach Terminal AI right now. Query was not deducted from your quota.' +
                '</div>'
            );
        } finally {
            isAiInFlight = false;
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = 'ASK AI';
            }
        }
    }

    // ============================================================
    // SUPABASE DATA HYDRATION
    // ============================================================
    async function loadNbaOutlooks(forceReload) {
        if (hasLoadedOutlooks && !forceReload) return;
        hasLoadedOutlooks = true;
        const previewBanner = document.getElementById('preview-mode-banner');
        try {
            const activeDb = window.db || (typeof db !== 'undefined' ? db : null);
            if (!activeDb || typeof activeDb.from !== 'function') {
                throw new Error('Supabase client unavailable');
            }
            const { data, error } = await activeDb
                .from('nba_team_outlooks')
                .select('*')
                .order('conference', { ascending: true })
                .order('seed', { ascending: true });

            if (!error && Array.isArray(data) && data.length > 0) {
                isPreviewFallback = false;
                allTeams = data.map(normalizeTeamRow);
                if (previewBanner) previewBanner.classList.add('hidden');
            } else {
                isPreviewFallback = true;
                allTeams = SAMPLE_FALLBACK_TEAMS.map(normalizeTeamRow);
                if (previewBanner) previewBanner.classList.remove('hidden');
            }
        } catch (err) {
            isPreviewFallback = true;
            allTeams = SAMPLE_FALLBACK_TEAMS.map(normalizeTeamRow);
            if (previewBanner) previewBanner.classList.remove('hidden');
        }

        updateTelemetryStrip();
        renderTeamGrid();
    }

    function bindEvents() {
        document.querySelectorAll('.conf-filter-btn').forEach(function (btn) {
            btn.addEventListener('click', function () {
                activeConference = btn.getAttribute('data-conf-filter') || 'ALL';
                syncFilterButtonStyles();
                renderTeamGrid();
            });
        });

        document.querySelectorAll('.verdict-filter-btn').forEach(function (btn) {
            btn.addEventListener('click', function () {
                activeVerdict = btn.getAttribute('data-verdict-filter') || 'ALL';
                syncFilterButtonStyles();
                renderTeamGrid();
            });
        });

        const searchEl = document.getElementById('nba-search-input');
        if (searchEl) {
            searchEl.addEventListener('input', function () {
                searchQuery = searchEl.value || '';
                renderTeamGrid();
            });
        }

        const sortEl = document.getElementById('nba-sort-select');
        if (sortEl) {
            sortEl.addEventListener('change', function () {
                activeSort = sortEl.value || 'seed';
                renderTeamGrid();
            });
        }

        const resetBtn = document.getElementById('nba-reset-filters-btn');
        if (resetBtn) {
            resetBtn.addEventListener('click', function () {
                activeConference = 'ALL';
                activeVerdict = 'ALL';
                activeSort = 'seed';
                searchQuery = '';
                if (searchEl) searchEl.value = '';
                if (sortEl) sortEl.value = 'seed';
                syncFilterButtonStyles();
                renderTeamGrid();
            });
        }

        const closeDossierBtn = document.getElementById('close-dossier-btn');
        const modalBackdrop = document.getElementById('nba-dossier-modal');
        if (closeDossierBtn) closeDossierBtn.addEventListener('click', closeTeamDossier);
        if (modalBackdrop) {
            modalBackdrop.addEventListener('click', function (e) {
                if (e.target === modalBackdrop) closeTeamDossier();
            });
        }

        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') {
                const modal = document.getElementById('nba-dossier-modal');
                if (modal && !modal.classList.contains('hidden')) {
                    closeTeamDossier();
                }
            }
        });

        document.querySelectorAll('.nba-starter-btn').forEach(function (btn) {
            btn.addEventListener('click', function () {
                const promptText = btn.getAttribute('data-starter-prompt');
                if (promptText) submitDossierAiQuery(promptText);
            });
        });

        const aiForm = document.getElementById('dossier-ai-form');
        if (aiForm) {
            aiForm.addEventListener('submit', function (e) {
                e.preventDefault();
                const input = document.getElementById('dossier-ai-input');
                if (input && input.value.trim()) {
                    submitDossierAiQuery(input.value.trim());
                }
            });
        }
    }

    function initNbaFrontOffice() {
        const grid = document.getElementById('nba-teams-grid');
        if (!grid) return;

        if (!hasInitialized) {
            hasInitialized = true;
            handlePostCheckoutUpgradeBanner();
            syncFilterButtonStyles();
            bindEvents();
        }
        updateQuotaUI();
        detectNbaQuotaTier();
        loadNbaOutlooks(false);
    }

    window.NBA_TEAM_IDS = NBA_TEAM_IDS;
    window.getNbaLogoUrl = getNbaLogoUrl;
    window.initNbaFrontOffice = initNbaFrontOffice;
    window.openNbaTeamDossier = openTeamDossier;
    window.closeNbaTeamDossier = closeTeamDossier;
    window.NbaFrontOfficeHelpers = {
        parseKeyMetricsData: parseKeyMetricsData,
        buildTeamContextPrompt: buildTeamContextPrompt,
        SAMPLE_FALLBACK_TEAMS: SAMPLE_FALLBACK_TEAMS
    };

    if (typeof document !== 'undefined') {
        document.addEventListener('DOMContentLoaded', function () {
            if (document.body && document.body.getAttribute('data-nba-autoload') === 'true') {
                initNbaFrontOffice();
            }
        });
    }
})();
