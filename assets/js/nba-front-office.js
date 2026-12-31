// assets/js/nba-front-office.js
// Shared Quant Front Office Engine (NBA & NFL — used in Sports Matrix #front-office & /nba/index.html)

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

    const NFL_LOGO_ABBR_ALIASES = {
        WAS: 'wsh',
        WSH: 'wsh',
        LA: 'lar',
        LAR: 'lar',
        STL: 'lar',
        JAC: 'jax',
        JAX: 'jax',
        OAK: 'lv',
        SD: 'lac'
    };

    const NFL_TEAM_ABBR_ALIASES = {
        WAS: 'WSH',
        LA: 'LAR',
        JAC: 'JAX',
        OAK: 'LV',
        SD: 'LAC',
        STL: 'LAR'
    };

    const NFL_TEAM_COLORS = {
        ARI: { primary: '#97233F', secondary: '#FFB612' },
        ATL: { primary: '#A71930', secondary: '#A5ACAF' },
        BAL: { primary: '#241773', secondary: '#9E7C0C' },
        BUF: { primary: '#00338D', secondary: '#C60C30' },
        CAR: { primary: '#0085CA', secondary: '#BFC0BF' },
        CHI: { primary: '#0B162A', secondary: '#C83803' },
        CIN: { primary: '#FB4F14', secondary: '#FFFFFF' },
        CLE: { primary: '#FF3C00', secondary: '#5D3624' },
        DAL: { primary: '#003594', secondary: '#869397' },
        DEN: { primary: '#FB4F14', secondary: '#002244' },
        DET: { primary: '#0076B6', secondary: '#B0B7BC' },
        GB: { primary: '#203731', secondary: '#FFB612' },
        HOU: { primary: '#03202F', secondary: '#A71930' },
        IND: { primary: '#002C5F', secondary: '#A2AAAD' },
        JAX: { primary: '#006778', secondary: '#D7A22A' },
        KC: { primary: '#E31837', secondary: '#FFB81C' },
        LAC: { primary: '#0080C6', secondary: '#FFC20E' },
        LAR: { primary: '#003594', secondary: '#FFA300' },
        LV: { primary: '#A5ACAF', secondary: '#FFFFFF' },
        MIA: { primary: '#008E97', secondary: '#FC4C02' },
        MIN: { primary: '#4F2683', secondary: '#FFC62F' },
        NE: { primary: '#002244', secondary: '#C60C30' },
        NO: { primary: '#D3BC8D', secondary: '#9F8958' },
        NYG: { primary: '#0B2265', secondary: '#A71930' },
        NYJ: { primary: '#125740', secondary: '#FFFFFF' },
        PHI: { primary: '#004C54', secondary: '#A5ACAF' },
        PIT: { primary: '#FFB612', secondary: '#A5ACAF' },
        SEA: { primary: '#002244', secondary: '#69BE28' },
        SF: { primary: '#AA0000', secondary: '#B3995D' },
        TB: { primary: '#D50A0A', secondary: '#B1BABF' },
        TEN: { primary: '#4B92DB', secondary: '#C8102E' },
        WSH: { primary: '#5A1414', secondary: '#FFB612' }
    };

    const NHL_TEAM_ABBR_ALIASES = {
        LA: 'LAK',
        NJ: 'NJD',
        SJ: 'SJS',
        TB: 'TBL',
        MON: 'MTL',
        WAS: 'WSH',
        CLB: 'CBJ',
        ARI: 'UTA',
        UTAH: 'UTA'
    };

    const NHL_TEAM_COLORS = {
        ANA: { primary: '#F47A38', secondary: '#B9975B' },
        BOS: { primary: '#FFB81C', secondary: '#FFFFFF' },
        BUF: { primary: '#003087', secondary: '#FFB81C' },
        CAR: { primary: '#CC0000', secondary: '#A2AAAD' },
        CBJ: { primary: '#002654', secondary: '#CE1126' },
        CGY: { primary: '#D2001C', secondary: '#F1BE48' },
        CHI: { primary: '#CF0A2C', secondary: '#FF671B' },
        COL: { primary: '#6F263D', secondary: '#236192' },
        DAL: { primary: '#006847', secondary: '#8F8F8C' },
        DET: { primary: '#CE1126', secondary: '#FFFFFF' },
        EDM: { primary: '#FF4C00', secondary: '#041E42' },
        FLA: { primary: '#C8102E', secondary: '#B9975B' },
        LAK: { primary: '#A2AAAD', secondary: '#FFFFFF' },
        MIN: { primary: '#154734', secondary: '#A6192E' },
        MTL: { primary: '#AF1E2D', secondary: '#192168' },
        NJD: { primary: '#CE1126', secondary: '#FFFFFF' },
        NSH: { primary: '#FFB81C', secondary: '#041E42' },
        NYI: { primary: '#00539B', secondary: '#F47D30' },
        NYR: { primary: '#0038A8', secondary: '#CE1126' },
        OTT: { primary: '#DA1A32', secondary: '#B79257' },
        PHI: { primary: '#F74902', secondary: '#FFFFFF' },
        PIT: { primary: '#FCB514', secondary: '#CFC493' },
        SEA: { primary: '#99D9D9', secondary: '#001628' },
        SJS: { primary: '#006D75', secondary: '#EA7200' },
        STL: { primary: '#002F87', secondary: '#FCB514' },
        TBL: { primary: '#002868', secondary: '#FFFFFF' },
        TOR: { primary: '#00205B', secondary: '#FFFFFF' },
        UTA: { primary: '#69B3E7', secondary: '#FFFFFF' },
        VAN: { primary: '#00205B', secondary: '#00843D' },
        VGK: { primary: '#B4975A', secondary: '#333F42' },
        WPG: { primary: '#041E42', secondary: '#004C97' },
        WSH: { primary: '#C8102E', secondary: '#041E42' }
    };

    const LEAGUE_CONFIG = {
        nba: {
            table: 'nba_team_outlooks',
            label: 'NBA',
            teamCount: 30,
            leagueLogoUrl: 'https://a.espncdn.com/i/teamlogos/leagues/500/nba.png',
            titleHtml: 'NBA QUANT <span class="bg-gradient-to-r from-cyanAccent via-brand to-neon bg-clip-text text-transparent">FRONT OFFICE</span>',
            subtitle: 'Daily AI-Synthesized Team Outlooks, Net Ratings & Market Verdicts',
            confs: ['EAST', 'WEST'],
            sortOptions: [
                { value: 'seed', label: 'Seed' },
                { value: 'net_rating', label: 'Net Rating (High → Low)' },
                { value: 'win_pct', label: 'Win %' }
            ],
            paywallCopy: 'Unlock full 30-team future outlooks, trade/market angles, and 100 monthly Terminal AI queries.',
            aiMetricsLabel: 'live efficiency ratings, verdict & key metrics.',
            leadersSubtitle: 'PER GAME',
            starters: [
                'Biggest roster flaw?',
                'Buy or fade playoff odds?',
                'Realistic trade target?'
            ]
        },
        nfl: {
            table: 'nfl_team_outlooks',
            label: 'NFL',
            teamCount: 32,
            leagueLogoUrl: 'https://a.espncdn.com/i/teamlogos/leagues/500/nfl.png',
            titleHtml: 'NFL QUANT <span class="bg-gradient-to-r from-cyanAccent via-brand to-neon bg-clip-text text-transparent">FRONT OFFICE</span>',
            subtitle: 'Daily AI-Synthesized Team Outlooks, Point Differentials & Market Verdicts',
            confs: ['AFC', 'NFC'],
            sortOptions: [
                { value: 'seed', label: 'Seed' },
                { value: 'point_diff', label: 'Point Diff (High → Low)' },
                { value: 'win_pct', label: 'Win %' }
            ],
            paywallCopy: 'Unlock full 32-team future outlooks, playoff/futures angles, and 100 monthly Terminal AI queries.',
            aiMetricsLabel: 'live scoring differentials, verdict & key metrics.',
            leadersSubtitle: 'SEASON LEADERS',
            starters: [
                'Biggest roster vulnerability?',
                'Buy or fade their playoff odds?',
                'Key matchup weakness?'
            ]
        },
        nhl: {
            table: 'nhl_team_outlooks',
            label: 'NHL',
            teamCount: 32,
            leagueLogoUrl: 'https://a.espncdn.com/i/teamlogos/leagues/500/nhl.png',
            titleHtml: 'NHL QUANT <span class="bg-gradient-to-r from-cyanAccent via-brand to-neon bg-clip-text text-transparent">FRONT OFFICE</span>',
            subtitle: 'Daily AI-Synthesized Team Outlooks, Goal Differentials & Market Verdicts',
            confs: ['EASTERN', 'WESTERN'],
            sortOptions: [
                { value: 'seed', label: 'Seed' },
                { value: 'points', label: 'Points (High → Low)' },
                { value: 'goal_diff', label: 'Goal Diff (High → Low)' },
                { value: 'point_pct', label: 'Point %' }
            ],
            paywallCopy: 'Unlock full 32-team future outlooks, Cup/playoff & trade angles, and 100 monthly Terminal AI queries.',
            aiMetricsLabel: 'live goal differentials, verdict & key metrics.',
            leadersSubtitle: 'SEASON LEADERS',
            starters: [
                'Is their goaltending sustainable?',
                'Buy or fade their Cup odds?',
                'Biggest trade deadline need?'
            ]
        },
        ncaab: {
            table: 'ncaab_team_outlooks',
            label: 'NCAAB',
            teamCount: 40,
            leagueLogoUrl: 'https://a.espncdn.com/i/teamlogos/ncaa/500/ncaa.png',
            titleHtml: 'NCAAB QUANT <span class="bg-gradient-to-r from-cyanAccent via-brand to-neon bg-clip-text text-transparent">FRONT OFFICE</span>',
            subtitle: 'Daily AI-Synthesized Top 25 & Bubble Outlooks, Efficiency Margins & Tournament Verdicts',
            confs: ['AP TOP 25', 'BUBBLE / RV'],
            sortOptions: [
                { value: 'seed', label: 'AP Rank / Seed' },
                { value: 'net_rating', label: 'Scoring Margin (High → Low)' },
                { value: 'win_pct', label: 'Win %' }
            ],
            paywallCopy: 'Unlock full Top 25 & Bubble future outlooks, March Madness ceiling angles, and 100 monthly Terminal AI queries.',
            aiMetricsLabel: 'AP rank, scoring margins, verdict & tournament key metrics.',
            leadersSubtitle: 'PER GAME',
            starters: [
                'Final Four ceiling?',
                'Overrated or undervalued by AP poll?',
                'Biggest tournament weakness?'
            ]
        }
    };

    const NCAAB_TEAM_ABBR_ALIASES = {
        CONN: 'UCONN',
        KAN: 'KU',
        ALA: 'BAMA'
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

    const SAMPLE_NFL_FALLBACK_TEAMS = [
        {
            team_abbr: 'BUF',
            team_name: 'Buffalo Bills',
            conference: 'AFC',
            division: 'AFC East',
            seed: 1,
            wins: 12,
            losses: 2,
            ties: 0,
            win_pct: 0.857,
            division_record: '2-2',
            streak: 'W2',
            points_for: 424,
            points_against: 309,
            point_diff: 115,
            ppg: 30.3,
            opp_ppg: 22.1,
            verdict_tag: 'CONTENDER',
            trajectory: 'RISING',
            baseline_summary: 'Buffalo commands the AFC East with a stellar 12-2 record and an elite +115 point differential. Balanced pass-run explosive efficiency keeps their red-zone conversion among the NFL elite.',
            future_outlook: 'As the current AFC No. 1 seed, Buffalo holds a strong path toward home-field advantage throughout the conference playoffs. Balanced home and away splits demonstrate structural resilience in cold-weather games.',
            key_metrics: {
                leaders: {
                    pass: { name: 'J. Allen', value: '3,377 YDS / 24 TD' },
                    rush: { name: 'J. Cook III', value: '1,441 YDS / 13 TD' },
                    rec: { name: 'K. Shakir', value: '860 YDS / 4 TD' }
                },
                splits: {
                    ppg: 30.3,
                    opp_ppg: 22.1,
                    point_diff: 115,
                    points_for: 424,
                    points_against: 309,
                    div_record: '2-2',
                    home_record: '6-1',
                    away_record: '6-1'
                },
                injuries: [],
                storylines: [
                    'Securing the AFC No. 1 seed behind a top-three scoring offense (30.3 PPG).',
                    'Elite ground balance from James Cook III prevents defenses from sitting in two-high shells.'
                ]
            },
            updated_at: new Date().toISOString()
        },
        {
            team_abbr: 'SF',
            team_name: 'San Francisco 49ers',
            conference: 'NFC',
            division: 'NFC West',
            seed: 1,
            wins: 13,
            losses: 1,
            ties: 0,
            win_pct: 0.929,
            division_record: '5-0',
            streak: 'W7',
            points_for: 427,
            points_against: 279,
            point_diff: 148,
            ppg: 30.5,
            opp_ppg: 19.9,
            verdict_tag: 'CONTENDER',
            trajectory: 'RISING',
            baseline_summary: 'San Francisco owns the league-best +148 point differential and an undefeated 5-0 division mark. Elite yards-after-catch efficiency pairs with a sub-20 PPG defense.',
            future_outlook: 'Dominating both lines of scrimmage positions San Francisco as the clear NFC favorite. Expect aggressive clock control and trench dominance in January.',
            key_metrics: {
                leaders: {
                    pass: { name: 'B. Purdy', value: '3,410 YDS / 26 TD' },
                    rush: { name: 'C. McCaffrey', value: '1,290 YDS / 14 TD' },
                    rec: { name: 'G. Kittle', value: '910 YDS / 8 TD' }
                },
                splits: {
                    ppg: 30.5,
                    opp_ppg: 19.9,
                    point_diff: 148,
                    points_for: 427,
                    points_against: 279,
                    div_record: '5-0',
                    home_record: '7-0',
                    away_record: '6-1'
                },
                injuries: [],
                storylines: [
                    'Undefeated inside the NFC West while outscoring opponents by +10.6 PPG.',
                    'Third-down conversion rate and turnover margin both rank inside the NFC top three.'
                ]
            },
            updated_at: new Date().toISOString()
        }
    ];

    const SAMPLE_NHL_FALLBACK_TEAMS = [
        {
            team_abbr: 'CAR',
            team_name: 'Carolina Hurricanes',
            conference: 'Eastern',
            division: 'Metropolitan',
            seed: 1,
            games_played: 35,
            wins: 27,
            losses: 5,
            ot_losses: 3,
            points: 57,
            point_pct: 0.814,
            last_10: '8-2-0',
            streak: 'W1',
            goals_for: 142,
            goals_against: 73,
            goal_diff: 69,
            gf_per_game: 4.06,
            ga_per_game: 2.09,
            team_logo: 'https://assets.nhle.com/logos/nhl/svg/CAR_dark.svg',
            verdict_tag: 'CONTENDER',
            trajectory: 'RISING',
            baseline_summary: 'Carolina leads the Eastern Conference with a dominant 27-5-3 mark and a +69 goal differential. Their stifling five-on-five shot suppression pairs with a 4.06 GF/G attack.',
            future_outlook: 'Underlying expected-goal share confirms Carolina as a top Stanley Cup contender with minimal PDO inflation. Trade deadline depth at center could lock down the Eastern bracket.',
            key_metrics: {
                leaders: {
                    pts: { name: 'Sebastian Aho', value: '47 PTS (19G, 28A)' },
                    goals: { name: 'Sebastian Aho', value: '19 G (35 GP)' },
                    goalie: { name: 'Pyotr Kochetkov', value: '.913 SV% • 1.81 GAA' }
                },
                splits: {
                    gf_per_game: 4.06,
                    ga_per_game: 2.09,
                    goal_diff: 69,
                    goals_for: 142,
                    goals_against: 73,
                    point_pct: 0.814,
                    home_record: '13-2-2',
                    away_record: '14-3-1'
                },
                injuries: [],
                storylines: [
                    'Pyotr Kochetkov anchoring the league’s stingiest crease with a 1.81 GAA.',
                    'League-best +69 goal differential driven by dominant 5-on-5 forechecking.'
                ]
            },
            updated_at: new Date().toISOString()
        }
    ];

    const SAMPLE_NCAAB_FALLBACK_TEAMS = [
        {
            team_abbr: 'DUKE',
            espn_id: '150',
            logo_url: 'https://a.espncdn.com/i/teamlogos/ncaa/500/150.png',
            team_name: 'Duke Blue Devils',
            conference: 'ACC',
            division: 'AP TOP 25',
            seed: 1,
            wins: 11,
            losses: 1,
            win_pct: 0.917,
            last_10: '9-1',
            streak: 'W7',
            off_rating: 83.4,
            def_rating: 62.8,
            net_rating: 20.6,
            verdict_tag: 'CONTENDER',
            trajectory: 'RISING',
            baseline_summary: 'Elite two-way length and top-3 defensive efficiency anchor the AP #1 resume across non-conference tests.',
            future_outlook: 'Final Four favorite profile with rim protection and switchable perimeter defenders built for March half-court battles.',
            key_metrics: {
                leaders: {
                    pts: { name: 'C. Boozer', value: '19.8 PPG' },
                    reb: { name: 'C. Boozer', value: '9.4 RPG' },
                    ast: { name: 'T. Proctor', value: '4.6 APG' }
                },
                splits: { ppg: 83.4, opp_ppg: 62.8, ap_points: 1520, home_record: '7-0', away_record: '4-1' },
                injuries: [],
                storylines: ['No. 1 overall defensive rating among power-conference contenders.', 'Undefeated in Cameron Indoor Stadium through December.']
            },
            updated_at: new Date().toISOString()
        },
        {
            team_abbr: 'AUB',
            espn_id: '2',
            logo_url: 'https://a.espncdn.com/i/teamlogos/ncaa/500/2.png',
            team_name: 'Auburn Tigers',
            conference: 'SEC',
            division: 'AP TOP 25',
            seed: 2,
            wins: 11,
            losses: 1,
            win_pct: 0.917,
            last_10: '9-1',
            streak: 'W4',
            off_rating: 87.2,
            def_rating: 66.5,
            net_rating: 20.7,
            verdict_tag: 'CONTENDER',
            trajectory: 'RISING',
            baseline_summary: 'Physical frontcourt scoring and relentless transition tempo keep Auburn among the nation’s toughest covers.',
            future_outlook: 'SEC gauntlet battle-tested roster holds immense 1-seed equity and balanced interior scoring depth.',
            key_metrics: {
                leaders: {
                    pts: { name: 'J. Broome', value: '18.6 PPG' },
                    reb: { name: 'J. Broome', value: '10.8 RPG' },
                    ast: { name: 'C. Jones', value: '4.9 APG' }
                },
                splits: { ppg: 87.2, opp_ppg: 66.5, ap_points: 1478, home_record: '6-0', away_record: '5-1' },
                injuries: [],
                storylines: ['Top-5 offensive rebound rate fuels extra possessions every half.', 'SEC net efficiency leader heading into conference play.']
            },
            updated_at: new Date().toISOString()
        },
        {
            team_abbr: 'HOU',
            espn_id: '248',
            logo_url: 'https://a.espncdn.com/i/teamlogos/ncaa/500/248.png',
            team_name: 'Houston Cougars',
            conference: 'Big 12',
            division: 'AP TOP 25',
            seed: 6,
            wins: 9,
            losses: 3,
            win_pct: 0.750,
            last_10: '7-3',
            streak: 'W3',
            off_rating: 76.8,
            def_rating: 57.9,
            net_rating: 18.9,
            verdict_tag: 'VALUE BUY',
            trajectory: 'STEADY',
            baseline_summary: 'Suppressive perimeter blitzes and sub-58 PPG allowed keep Houston’s floor higher than any Big 12 squad.',
            future_outlook: 'Slow-tempo defensive squeeze creates natural futures buy-low windows after early neutral-site losses.',
            key_metrics: {
                leaders: {
                    pts: { name: 'L. Cryer', value: '15.4 PPG' },
                    reb: { name: 'J. Roberts', value: '7.1 RPG' },
                    ast: { name: 'M. Uzan', value: '4.8 APG' }
                },
                splits: { ppg: 76.8, opp_ppg: 57.9, ap_points: 1184, home_record: '6-0', away_record: '3-3' },
                injuries: [],
                storylines: ['Holding opponents under 38% from the floor.', 'Turnover differential ranks Top 3 nationally.']
            },
            updated_at: new Date().toISOString()
        },
        {
            team_abbr: 'UNC',
            espn_id: '153',
            logo_url: 'https://a.espncdn.com/i/teamlogos/ncaa/500/153.png',
            team_name: 'North Carolina Tar Heels',
            conference: 'ACC',
            division: 'BUBBLE / RV',
            seed: 28,
            wins: 8,
            losses: 5,
            win_pct: 0.615,
            last_10: '6-4',
            streak: 'W1',
            off_rating: 81.9,
            def_rating: 76.4,
            net_rating: 5.5,
            verdict_tag: 'BUBBLE WATCH',
            trajectory: 'SLIDING',
            baseline_summary: 'High-pace backcourt scoring still pops, yet paint defense gaps leave slim Quad 1 margin for error.',
            future_outlook: 'Must stack ACC road wins in January and February to climb safely inside the NCAA Tournament cutline.',
            key_metrics: {
                leaders: {
                    pts: { name: 'R. Davis', value: '17.9 PPG' },
                    reb: { name: 'J. Withers', value: '5.8 RPG' },
                    ast: { name: 'E. Cadeau', value: '6.1 APG' }
                },
                splits: { ppg: 81.9, opp_ppg: 76.4, ap_points: 42, home_record: '6-1', away_record: '2-4' },
                injuries: [],
                storylines: ['Fast-break efficiency remains top-15 nationally.', 'Defensive rebounding consistency drives bubble volatility.']
            },
            updated_at: new Date().toISOString()
        }
    ];

    let activeLeague = 'nba';
    let activeFrontOfficeSubView = 'teams';
    const teamsByLeague = { nba: null, nfl: null, nhl: null, ncaab: null };
    const previewFallbackByLeague = { nba: false, nfl: false, nhl: false, ncaab: false };
    const loadPromisesByLeague = { nba: null, nfl: null, nhl: null, ncaab: null };

    const NCAAB_ESPN_SCOREBOARD_URL = 'https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/scoreboard?groups=50&limit=100';
    let ncaabSlateByEspnId = {};
    let ncaabSlateByAbbr = {};
    let ncaabSlateFetchTs = 0;
    let ncaabSlatePromise = null;

    const FLIP_WINDOW_MS = 72 * 60 * 60 * 1000;

    let allTeams = [];
    let isPreviewFallback = false;
    let activeConference = 'ALL';
    let activeVerdict = 'ALL';
    let playingTonightOnly = false;
    let moversFlipsOnly = false;
    let activeSort = 'seed';
    let searchQuery = '';
    let selectedTeam = null;
    let isAiInFlight = false;
    let isCompareAiInFlight = false;
    let compareAbbrA = '';
    let compareAbbrB = '';
    let hasInitialized = false;
    let dossierCopyFeedbackTimer = null;
    let pendingDeepLinkTeam = null;
    let deepLinkTeamHandled = false;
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

    function getNflCanonicalAbbr(abbr) {
        const clean = String(abbr || 'NFL').trim().toUpperCase();
        return NFL_TEAM_ABBR_ALIASES[clean] || clean;
    }

    function getNflLogoUrl(abbr) {
        const clean = String(abbr || '').trim().toUpperCase();
        if (!clean) return '';
        const logoAbbr = NFL_LOGO_ABBR_ALIASES[clean] || clean.toLowerCase();
        return `https://a.espncdn.com/i/teamlogos/nfl/500/${logoAbbr}.png`;
    }

    function getNhlCanonicalAbbr(abbr) {
        const clean = String(abbr || 'NHL').trim().toUpperCase();
        return NHL_TEAM_ABBR_ALIASES[clean] || clean;
    }

    function getNhlLogoUrl(abbr, rawTeamLogo) {
        const explicitUrl = String(rawTeamLogo || '').trim();
        if (explicitUrl) return explicitUrl;
        const canonical = getNhlCanonicalAbbr(abbr);
        if (!canonical) return '';
        return `https://assets.nhle.com/logos/nhl/svg/${canonical}_dark.svg`;
    }

    function getNcaabCanonicalAbbr(abbr) {
        const clean = String(abbr || 'NCAA').trim().toUpperCase();
        return NCAAB_TEAM_ABBR_ALIASES[clean] || clean;
    }

    function getNcaabLogoUrl(abbr, rawLogoUrl, espnId) {
        const explicitUrl = String(rawLogoUrl || '').trim();
        if (explicitUrl) return explicitUrl;
        const cleanId = String(espnId || '').trim();
        if (cleanId) return `https://a.espncdn.com/i/teamlogos/ncaa/500/${cleanId}.png`;
        return '';
    }

    function parseNcaabScoreboardEvents(events) {
        const byId = {};
        const byAbbr = {};
        (Array.isArray(events) ? events : []).forEach(function (ev) {
            const comp = ev && ev.competitions && ev.competitions[0];
            if (!comp || !Array.isArray(comp.competitors)) return;
            const st = comp.status && comp.status.type ? comp.status.type : {};
            const state = String(st.state || 'pre').toLowerCase();
            if (state === 'post') return;

            const isLive = state === 'in';
            const away = comp.competitors.find(function (c) { return c.homeAway === 'away'; });
            const home = comp.competitors.find(function (c) { return c.homeAway === 'home'; });
            if (!away || !home || !away.team || !home.team) return;

            const awayAbbr = getNcaabCanonicalAbbr(away.team.abbreviation || '');
            const homeAbbr = getNcaabCanonicalAbbr(home.team.abbreviation || '');
            const awayId = String(away.team.id || '').trim();
            const homeId = String(home.team.id || '').trim();
            const odds = comp.odds && comp.odds[0] ? comp.odds[0] : null;
            const spread = odds && odds.details ? String(odds.details) : null;
            const total = odds && odds.overUnder !== null && odds.overUnder !== undefined ? odds.overUnder : null;
            const awayML = odds && odds.awayTeamOdds && odds.awayTeamOdds.moneyLine !== undefined ? String(odds.awayTeamOdds.moneyLine) : null;
            const homeML = odds && odds.homeTeamOdds && odds.homeTeamOdds.moneyLine !== undefined ? String(odds.homeTeamOdds.moneyLine) : null;
            const statusText = isLive
                ? (String(st.shortDetail || 'LIVE').replace(/^in progress\s*/i, '').trim() || 'LIVE')
                : (String(st.shortDetail || 'TONIGHT'));

            const awayEntry = {
                opponentAbbr: homeAbbr,
                opponentEspnId: homeId,
                opponentName: home.team.displayName || home.team.shortDisplayName || homeAbbr,
                isHome: false,
                isLive: isLive,
                statusText: statusText,
                spread: spread,
                total: total,
                moneyline: awayML,
                opponentMoneyline: homeML,
                awayAbbr: awayAbbr,
                homeAbbr: homeAbbr
            };
            const homeEntry = {
                opponentAbbr: awayAbbr,
                opponentEspnId: awayId,
                opponentName: away.team.displayName || away.team.shortDisplayName || awayAbbr,
                isHome: true,
                isLive: isLive,
                statusText: statusText,
                spread: spread,
                total: total,
                moneyline: homeML,
                opponentMoneyline: awayML,
                awayAbbr: awayAbbr,
                homeAbbr: homeAbbr
            };

            if (awayId) byId[awayId] = awayEntry;
            if (homeId) byId[homeId] = homeEntry;
            if (awayAbbr) byAbbr[awayAbbr] = awayEntry;
            if (homeAbbr) byAbbr[homeAbbr] = homeEntry;
        });
        return { byId: byId, byAbbr: byAbbr };
    }

    async function fetchNcaabLiveSlate(force) {
        if (typeof fetch !== 'function') return { byId: ncaabSlateByEspnId, byAbbr: ncaabSlateByAbbr };
        const now = Date.now();
        if (!force && ncaabSlateFetchTs && (now - ncaabSlateFetchTs) < 60000) {
            return { byId: ncaabSlateByEspnId, byAbbr: ncaabSlateByAbbr };
        }
        if (!force && ncaabSlatePromise) return ncaabSlatePromise;

        ncaabSlatePromise = (async function () {
            try {
                const resp = await fetch(NCAAB_ESPN_SCOREBOARD_URL, { method: 'GET' });
                if (resp.ok) {
                    const data = await resp.json();
                    const parsed = parseNcaabScoreboardEvents(data && data.events);
                    ncaabSlateByEspnId = parsed.byId;
                    ncaabSlateByAbbr = parsed.byAbbr;
                    ncaabSlateFetchTs = Date.now();
                    if (activeLeague === 'ncaab' && Array.isArray(teamsByLeague.ncaab)) {
                        syncFilterButtonStyles();
                        renderTeamGrid();
                    }
                }
            } catch (e) {}
            ncaabSlatePromise = null;
            return { byId: ncaabSlateByEspnId, byAbbr: ncaabSlateByAbbr };
        })();
        return ncaabSlatePromise;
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

    function normalizeVerdict(raw) {
        const verdictRaw = String(raw.verdict_tag || raw.verdict || 'VALUE BUY').trim().toUpperCase();
        if (verdictRaw.includes('CONTEND')) return 'CONTENDER';
        if (verdictRaw.includes('FRAUD')) return 'FRAUD WATCH';
        if (verdictRaw.includes('BUBBLE')) return 'BUBBLE WATCH';
        if (verdictRaw.includes('REBUILD')) return 'REBUILDING';
        if (verdictRaw.includes('VALUE')) return 'VALUE BUY';
        return 'VALUE BUY';
    }

    function normalizeTrajectory(raw) {
        const trajRaw = String(raw.trajectory || 'STEADY').trim().toUpperCase();
        if (trajRaw.includes('RIS') || trajRaw.includes('UP') || trajRaw.includes('SURG')) return 'RISING';
        if (trajRaw.includes('SLID') || trajRaw.includes('DOWN') || trajRaw.includes('FALL')) return 'SLIDING';
        return 'STEADY';
    }

    function parseJsonObjectMaybe(rawKm) {
        let km = rawKm;
        if (typeof km === 'string') {
            try { km = JSON.parse(km); } catch (e) { return null; }
        }
        return (km && typeof km === 'object' && !Array.isArray(km)) ? km : null;
    }

    function normalizeTeamRow(raw, league) {
        const targetLeague = (league === 'nfl' || league === 'nhl' || league === 'ncaab') ? league : 'nba';
        if (targetLeague === 'nhl') {
            const rawAbbr = String(raw.team_abbr || raw.abbr || raw.abbreviation || 'NHL').trim().toUpperCase();
            const abbr = getNhlCanonicalAbbr(rawAbbr);
            const kmObj = parseJsonObjectMaybe(raw.key_metrics) || {};
            const kmSplits = (kmObj.splits && typeof kmObj.splits === 'object') ? kmObj.splits : {};

            const wins = Number.isFinite(Number(raw.wins)) ? Number(raw.wins) : 0;
            const losses = Number.isFinite(Number(raw.losses)) ? Number(raw.losses) : 0;
            const recordRaw = String(raw.record || kmObj.record || '').trim();
            const recordParts = recordRaw ? recordRaw.split('-') : [];
            const otLossesRaw = Number(raw.ot_losses);
            const otLosses = (Number.isFinite(otLossesRaw) && otLossesRaw > 0)
                ? otLossesRaw
                : (recordParts.length >= 3 && Number.isFinite(Number(recordParts[2])) ? Number(recordParts[2]) : 0);
            const record = recordRaw || `${wins}-${losses}-${otLosses}`;

            const pointsRaw = Number(raw.points);
            const kmPoints = Number(kmObj.points);
            const points = (Number.isFinite(pointsRaw) && pointsRaw > 0)
                ? pointsRaw
                : ((Number.isFinite(kmPoints) && kmPoints > 0) ? kmPoints : (wins * 2 + otLosses));

            const gpRaw = Number(raw.games_played);
            const gamesPlayed = (Number.isFinite(gpRaw) && gpRaw > 0) ? gpRaw : (wins + losses + otLosses);

            const pctRaw = Number(raw.point_pct);
            const kmPct = Number(kmObj.point_pct ?? kmSplits.point_pct);
            const pointPct = (Number.isFinite(pctRaw) && pctRaw > 0)
                ? pctRaw
                : ((Number.isFinite(kmPct) && kmPct > 0) ? kmPct : (gamesPlayed > 0 ? points / (gamesPlayed * 2) : 0));

            const conf = String(raw.conference || 'Eastern').trim().toUpperCase().startsWith('W') ? 'WESTERN' : 'EASTERN';
            const confShort = conf === 'WESTERN' ? 'WEST' : 'EAST';
            const seed = Number.isFinite(Number(raw.seed)) ? Number(raw.seed) : 16;

            const gfRaw = Number(raw.goals_for);
            const kmGf = Number(kmSplits.goals_for);
            const goalsFor = (Number.isFinite(gfRaw) && gfRaw > 0) ? gfRaw : (Number.isFinite(kmGf) ? kmGf : 0);

            const gaRaw = Number(raw.goals_against);
            const kmGa = Number(kmSplits.goals_against);
            const goalsAgainst = (Number.isFinite(gaRaw) && gaRaw > 0) ? gaRaw : (Number.isFinite(kmGa) ? kmGa : 0);

            const gdRaw = Number(raw.goal_diff);
            const kmGd = Number(kmSplits.goal_diff);
            const goalDiff = (raw.goal_diff !== null && raw.goal_diff !== undefined && Number.isFinite(gdRaw) && gdRaw !== 0)
                ? gdRaw
                : (Number.isFinite(kmGd) ? kmGd : (goalsFor - goalsAgainst));

            const gfgRaw = Number(raw.gf_per_game);
            const kmGfg = Number(kmSplits.gf_per_game);
            const gfPerGame = (raw.gf_per_game !== null && raw.gf_per_game !== undefined && Number.isFinite(gfgRaw) && gfgRaw > 0)
                ? gfgRaw
                : (Number.isFinite(kmGfg) ? kmGfg : (gamesPlayed > 0 ? goalsFor / gamesPlayed : 0));

            const gagRaw = Number(raw.ga_per_game);
            const kmGag = Number(kmSplits.ga_per_game);
            const gaPerGame = (raw.ga_per_game !== null && raw.ga_per_game !== undefined && Number.isFinite(gagRaw) && gagRaw > 0)
                ? gagRaw
                : (Number.isFinite(kmGag) ? kmGag : (gamesPlayed > 0 ? goalsAgainst / gamesPlayed : 0));

            return {
                league: 'nhl',
                id: raw.id || abbr,
                team_abbr: abbr,
                team_name: String(raw.team_name || raw.team || abbr),
                conference: conf,
                conf_short: confShort,
                division: String(raw.division || kmObj.division || ''),
                seed: seed,
                games_played: gamesPlayed,
                wins: wins,
                losses: losses,
                ot_losses: otLosses,
                points: points,
                point_pct: pointPct,
                win_pct: pointPct,
                record: record,
                last_10: String(raw.last_10 || kmObj.last_10 || kmObj.l10 || '5-5-0'),
                streak: String(raw.streak || 'W1'),
                goals_for: goalsFor,
                goals_against: goalsAgainst,
                goal_diff: goalDiff,
                gf_per_game: gfPerGame,
                ga_per_game: gaPerGame,
                team_logo: raw.team_logo ? String(raw.team_logo).trim() : '',
                verdict_tag: normalizeVerdict(raw),
                prev_verdict_tag: raw.prev_verdict_tag ? normalizeVerdict({ verdict_tag: raw.prev_verdict_tag }) : null,
                prev_seed: (raw.prev_seed !== null && raw.prev_seed !== undefined && Number.isFinite(Number(raw.prev_seed))) ? Number(raw.prev_seed) : null,
                verdict_changed_at: raw.verdict_changed_at ? String(raw.verdict_changed_at).trim() : null,
                trajectory: normalizeTrajectory(raw),
                baseline_summary: String(raw.baseline_summary || 'Daily quantitative efficiency model active.'),
                future_outlook: String(raw.future_outlook || 'Full front office Cup and playoff projection available for Operator members.'),
                key_metrics: raw.key_metrics || null,
                updated_at: raw.updated_at || raw.synced_at || raw.created_at || null
            };
        }

        if (targetLeague === 'nfl') {
            const rawAbbr = String(raw.team_abbr || raw.abbr || raw.abbreviation || 'NFL').trim().toUpperCase();
            const abbr = getNflCanonicalAbbr(rawAbbr);
            const wins = Number.isFinite(Number(raw.wins)) ? Number(raw.wins) : 0;
            const losses = Number.isFinite(Number(raw.losses)) ? Number(raw.losses) : 0;
            const ties = Number.isFinite(Number(raw.ties)) ? Number(raw.ties) : 0;
            const record = raw.record ? String(raw.record) : (ties > 0 ? `${wins}-${losses}-${ties}` : `${wins}-${losses}`);
            const totalGames = wins + losses + ties;
            const winPct = Number.isFinite(Number(raw.win_pct))
                ? Number(raw.win_pct)
                : (totalGames > 0 ? (wins + 0.5 * ties) / totalGames : 0);
            const conf = String(raw.conference || 'AFC').trim().toUpperCase().startsWith('N') ? 'NFC' : 'AFC';
            const seed = Number.isFinite(Number(raw.seed)) ? Number(raw.seed) : 16;
            const pointsFor = Number.isFinite(Number(raw.points_for)) ? Number(raw.points_for) : 0;
            const pointsAgainst = Number.isFinite(Number(raw.points_against)) ? Number(raw.points_against) : 0;
            const pointDiff = Number.isFinite(Number(raw.point_diff)) ? Number(raw.point_diff) : (pointsFor - pointsAgainst);
            const ppg = Number.isFinite(Number(raw.ppg)) ? Number(raw.ppg) : 0;
            const oppPpg = Number.isFinite(Number(raw.opp_ppg)) ? Number(raw.opp_ppg) : 0;
            const splitsObj = raw.key_metrics && typeof raw.key_metrics === 'object' && raw.key_metrics.splits ? raw.key_metrics.splits : {};
            const divRecord = String(raw.division_record || splitsObj.div_record || '0-0');

            return {
                league: 'nfl',
                id: raw.id || abbr,
                team_abbr: abbr,
                team_name: String(raw.team_name || raw.team || abbr),
                conference: conf,
                division: String(raw.division || ''),
                seed: seed,
                wins: wins,
                losses: losses,
                ties: ties,
                record: record,
                win_pct: winPct,
                division_record: divRecord,
                streak: String(raw.streak || 'W1'),
                points_for: pointsFor,
                points_against: pointsAgainst,
                point_diff: pointDiff,
                ppg: ppg,
                opp_ppg: oppPpg,
                verdict_tag: normalizeVerdict(raw),
                prev_verdict_tag: raw.prev_verdict_tag ? normalizeVerdict({ verdict_tag: raw.prev_verdict_tag }) : null,
                prev_seed: (raw.prev_seed !== null && raw.prev_seed !== undefined && Number.isFinite(Number(raw.prev_seed))) ? Number(raw.prev_seed) : null,
                verdict_changed_at: raw.verdict_changed_at ? String(raw.verdict_changed_at).trim() : null,
                trajectory: normalizeTrajectory(raw),
                baseline_summary: String(raw.baseline_summary || 'Daily quantitative efficiency model active.'),
                future_outlook: String(raw.future_outlook || 'Full front office playoff and futures projection available for Operator members.'),
                key_metrics: raw.key_metrics || null,
                updated_at: raw.updated_at || raw.synced_at || raw.created_at || null
            };
        }

        if (targetLeague === 'ncaab') {
            const rawAbbr = String(raw.team_abbr || raw.abbr || raw.abbreviation || 'NCAA').trim().toUpperCase();
            const abbr = getNcaabCanonicalAbbr(rawAbbr);
            const kmObj = parseJsonObjectMaybe(raw.key_metrics) || {};
            const kmSplits = (kmObj.splits && typeof kmObj.splits === 'object') ? kmObj.splits : {};
            const espnId = String(raw.espn_id || kmObj.espn_id || '').trim();
            const logoUrl = getNcaabLogoUrl(abbr, raw.logo_url || raw.team_logo, espnId);

            const wins = Number.isFinite(Number(raw.wins)) ? Number(raw.wins) : parseInt(String(raw.record || '0-0').split('-')[0], 10) || 0;
            const losses = Number.isFinite(Number(raw.losses)) ? Number(raw.losses) : parseInt(String(raw.record || '0-0').split('-')[1], 10) || 0;
            const record = raw.record ? String(raw.record) : `${wins}-${losses}`;
            const totalGames = wins + losses;
            const winPct = Number.isFinite(Number(raw.win_pct)) ? Number(raw.win_pct) : (totalGames > 0 ? wins / totalGames : 0);

            const offNum = Number(raw.off_rating ?? kmSplits.ppg ?? kmSplits.off_rtg ?? 75.0);
            const defNum = Number(raw.def_rating ?? kmSplits.opp_ppg ?? kmSplits.def_rtg ?? 70.0);
            const netRaw = Number(raw.net_rating ?? kmSplits.margin ?? kmSplits.net_rtg);
            const netRating = Number.isFinite(netRaw) ? netRaw : (offNum - defNum);

            const seedRaw = Number(raw.seed);
            const seed = Number.isFinite(seedRaw) && seedRaw > 0 ? Math.round(seedRaw) : 99;
            const conf = String(raw.conference || 'NCAA D1').trim();
            const divStr = String(raw.division || (seed <= 25 ? 'AP TOP 25' : 'BUBBLE / RV')).trim();
            const tierBucket = (divStr.toUpperCase().includes('TOP 25') || seed <= 25) ? 'AP TOP 25' : 'BUBBLE / RV';

            return {
                league: 'ncaab',
                id: raw.id || abbr,
                team_abbr: abbr,
                espn_id: espnId,
                team_logo: logoUrl,
                logo_url: logoUrl,
                team_name: String(raw.team_name || raw.team || abbr),
                conference: conf,
                division: divStr,
                tier_bucket: tierBucket,
                seed: seed,
                wins: wins,
                losses: losses,
                record: record,
                win_pct: winPct,
                l10: String(raw.last_10 || raw.l10 || '7-3'),
                streak: String(raw.streak || 'W1'),
                off_rating: Number.isFinite(offNum) ? offNum : 75.0,
                def_rating: Number.isFinite(defNum) ? defNum : 70.0,
                net_rating: Number.isFinite(netRating) ? netRating : 5.0,
                verdict_tag: normalizeVerdict(raw),
                prev_verdict_tag: raw.prev_verdict_tag ? normalizeVerdict({ verdict_tag: raw.prev_verdict_tag }) : null,
                prev_seed: (raw.prev_seed !== null && raw.prev_seed !== undefined && Number.isFinite(Number(raw.prev_seed))) ? Number(raw.prev_seed) : null,
                verdict_changed_at: raw.verdict_changed_at ? String(raw.verdict_changed_at).trim() : null,
                trajectory: normalizeTrajectory(raw),
                baseline_summary: String(raw.baseline_summary || 'Daily tournament efficiency model active.'),
                future_outlook: String(raw.future_outlook || 'Full Top 25 & Bubble March Madness outlook available for Operator members.'),
                key_metrics: raw.key_metrics || null,
                updated_at: raw.updated_at || raw.synced_at || raw.created_at || null
            };
        }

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

        return {
            league: 'nba',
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
            verdict_tag: normalizeVerdict(raw),
            prev_verdict_tag: raw.prev_verdict_tag ? normalizeVerdict({ verdict_tag: raw.prev_verdict_tag }) : null,
            prev_seed: (raw.prev_seed !== null && raw.prev_seed !== undefined && Number.isFinite(Number(raw.prev_seed))) ? Number(raw.prev_seed) : null,
            verdict_changed_at: raw.verdict_changed_at ? String(raw.verdict_changed_at).trim() : null,
            trajectory: normalizeTrajectory(raw),
            baseline_summary: String(raw.baseline_summary || 'Daily quantitative efficiency model active.'),
            future_outlook: String(raw.future_outlook || 'Full front office trade and playoff projection available for Operator members.'),
            key_metrics: raw.key_metrics || null,
            updated_at: raw.updated_at || raw.synced_at || raw.created_at || null
        };
    }

    function renderTeamBadge(abbr, size, league, teamLogoOverride, espnIdOverride) {
        const targetLeague = (league === 'nfl' || league === 'nhl' || league === 'ncaab') ? league : 'nba';
        const cleanAbbr = String(abbr || targetLeague.toUpperCase()).trim().toUpperCase();
        const canonical = targetLeague === 'nhl'
            ? getNhlCanonicalAbbr(cleanAbbr)
            : (targetLeague === 'nfl'
                ? getNflCanonicalAbbr(cleanAbbr)
                : (targetLeague === 'ncaab'
                    ? getNcaabCanonicalAbbr(cleanAbbr)
                    : (NBA_TEAM_ABBR_ALIASES[cleanAbbr] || cleanAbbr)));
        const palette = targetLeague === 'nhl'
            ? NHL_TEAM_COLORS
            : (targetLeague === 'nfl' ? NFL_TEAM_COLORS : (targetLeague === 'nba' ? NBA_TEAM_COLORS : {}));
        const colors = palette[canonical] || { primary: '#06b6d4', secondary: '#f59e0b' };
        const logoUrl = targetLeague === 'nhl'
            ? getNhlLogoUrl(canonical, teamLogoOverride)
            : (targetLeague === 'nfl'
                ? getNflLogoUrl(canonical)
                : (targetLeague === 'ncaab'
                    ? getNcaabLogoUrl(canonical, teamLogoOverride, espnIdOverride)
                    : getNbaLogoUrl(canonical)));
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
                '<span data-logo-fallback="true" class="' + fallbackClass + 'relative z-10 text-[10px]">' + escapeHtml(canonical.slice(0, 4)) + '</span>' +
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
        if (verdict === 'BUBBLE WATCH') {
            return '<span class="px-2 py-0.5 rounded-md bg-purpleAccent/15 border border-purpleAccent/45 text-purple-300 font-mono text-[10px] font-bold uppercase tracking-wider">BUBBLE WATCH</span>';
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

    function getSeedDelta(team) {
        if (!team || team.prev_seed === null || team.prev_seed === undefined || team.seed === null || team.seed === undefined) {
            return 0;
        }
        const prev = Number(team.prev_seed);
        const curr = Number(team.seed);
        if (!Number.isFinite(prev) || !Number.isFinite(curr)) return 0;
        return Math.trunc(prev - curr);
    }

    function getSeedDeltaPillHtml(team) {
        const delta = getSeedDelta(team);
        if (delta === 0) return '';
        if (delta > 0) {
            return '<span class="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/45 text-emerald-300 font-mono text-[9px] font-black uppercase tracking-wider shrink-0" title="Climbed ' + delta + ' seed' + (delta === 1 ? '' : 's') + ' from #' + escapeHtml(team.prev_seed) + '">▲ +' + delta + '</span>';
        }
        return '<span class="inline-flex items-center px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-400/45 text-rose-300 font-mono text-[9px] font-black uppercase tracking-wider shrink-0" title="Dropped ' + Math.abs(delta) + ' seed' + (Math.abs(delta) === 1 ? '' : 's') + ' from #' + escapeHtml(team.prev_seed) + '">▼ ' + delta + '</span>';
    }

    function isRecentFlip(team, nowMs) {
        if (!team || !team.prev_verdict_tag || !team.verdict_tag || !team.verdict_changed_at) return false;
        const prev = normalizeVerdict({ verdict_tag: team.prev_verdict_tag });
        const curr = normalizeVerdict({ verdict_tag: team.verdict_tag });
        if (!prev || !curr || prev === curr) return false;
        const changedMs = Date.parse(String(team.verdict_changed_at));
        if (!Number.isFinite(changedMs)) return false;
        const refNow = Number.isFinite(nowMs) ? nowMs : Date.now();
        const ageMs = refNow - changedMs;
        return ageMs >= -300000 && ageMs <= FLIP_WINDOW_MS;
    }

    function isTeamMoverOrFlip(team, nowMs) {
        return isRecentFlip(team, nowMs) || getSeedDelta(team) !== 0;
    }

    function formatRelativeFlipAge(isoTs, nowMs) {
        if (!isoTs) return '';
        const changedMs = Date.parse(String(isoTs));
        if (!Number.isFinite(changedMs)) return '';
        const refNow = Number.isFinite(nowMs) ? nowMs : Date.now();
        const diffMs = Math.max(0, refNow - changedMs);
        const mins = Math.floor(diffMs / 60000);
        if (mins < 1) return 'Updated just now';
        if (mins < 60) return `Updated ${mins}m ago`;
        const hours = Math.floor(mins / 60);
        if (hours < 24) return `Updated ${hours}h ago`;
        const days = Math.floor(hours / 24);
        return `Updated ${days}d ago`;
    }

    function getVerdictFlipBadgeHtml(team, nowMs) {
        if (!isRecentFlip(team, nowMs)) return '';
        const v = normalizeVerdict({ verdict_tag: team.verdict_tag });
        let label = '⚡ SHIFTED → REBUILDING';
        let theme = 'bg-slate-500/20 border-slate-400/45 text-slate-200';
        if (v === 'CONTENDER') {
            label = '⚡ UPGRADED → CONTENDER';
            theme = 'bg-neon/15 border-neon/55 text-neon shadow-[0_0_12px_rgba(57,255,20,0.22)]';
        } else if (v === 'FRAUD WATCH') {
            label = '⚡ NEW FRAUD WATCH';
            theme = 'bg-amber-500/15 border-rose-400/50 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.2)]';
        } else if (v === 'VALUE BUY') {
            label = '⚡ NEW VALUE BUY';
            theme = 'bg-cyanAccent/15 border-cyanAccent/55 text-cyanAccent shadow-[0_0_12px_rgba(6,182,212,0.22)]';
        } else if (v === 'BUBBLE WATCH') {
            label = '⚡ SHIFTED → BUBBLE WATCH';
            theme = 'bg-purpleAccent/15 border-purpleAccent/50 text-purple-300 shadow-[0_0_12px_rgba(168,85,247,0.2)]';
        }
        return '<span class="inline-flex items-center px-2 py-0.5 rounded-md border font-mono text-[9px] font-black uppercase tracking-wider animate-pulse whitespace-nowrap ' + theme + '">' + label + '</span>';
    }

    function getVerdictFlipCardBorderClass(team, nowMs) {
        if (!isRecentFlip(team, nowMs)) {
            return 'border-white/10 hover:border-cyanAccent/50 shadow-xl hover:shadow-[0_0_28px_rgba(6,182,212,0.16)]';
        }
        const v = normalizeVerdict({ verdict_tag: team.verdict_tag });
        if (v === 'CONTENDER') {
            return 'border-neon/45 hover:border-neon shadow-[0_0_24px_rgba(57,255,20,0.14)] hover:shadow-[0_0_30px_rgba(57,255,20,0.25)]';
        }
        if (v === 'FRAUD WATCH') {
            return 'border-amber-400/45 hover:border-rose-400 shadow-[0_0_24px_rgba(245,158,11,0.14)] hover:shadow-[0_0_30px_rgba(244,63,94,0.22)]';
        }
        if (v === 'VALUE BUY') {
            return 'border-cyanAccent/45 hover:border-cyanAccent shadow-[0_0_24px_rgba(6,182,212,0.16)] hover:shadow-[0_0_30px_rgba(6,182,212,0.28)]';
        }
        if (v === 'BUBBLE WATCH') {
            return 'border-purpleAccent/45 hover:border-purpleAccent shadow-[0_0_24px_rgba(168,85,247,0.16)] hover:shadow-[0_0_30px_rgba(168,85,247,0.28)]';
        }
        return 'border-slate-400/45 hover:border-cyanAccent/55 shadow-[0_0_20px_rgba(148,163,184,0.12)]';
    }

    function getVerdictFlipDossierStripHtml(team, nowMs) {
        if (!isRecentFlip(team, nowMs)) return '';
        const prev = escapeHtml(normalizeVerdict({ verdict_tag: team.prev_verdict_tag }));
        const curr = escapeHtml(normalizeVerdict({ verdict_tag: team.verdict_tag }));
        const relAge = escapeHtml(formatRelativeFlipAge(team.verdict_changed_at, nowMs));
        return (
            '<div class="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-400/35">' +
                '<span class="font-mono text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-amber-300">⚡ VERDICT FLIP: ' + prev + ' → ' + curr + '</span>' +
                (relAge ? '<span class="font-mono text-[10px] text-slate-300 uppercase tracking-wider">' + relAge + '</span>' : '') +
            '</div>'
        );
    }

    function formatLeaderStatValue(rawVal, unitSuffix) {
        if (rawVal === null || rawVal === undefined || rawVal === '') return '—';
        const str = String(rawVal).trim();
        if (!str) return '—';
        if (/[a-z%]/i.test(str)) return str;
        return unitSuffix ? `${str} ${unitSuffix}` : str;
    }

    function parseKeyMetricsData(team) {
        const targetLeague = (team && (team.league === 'nfl' || team.league === 'nhl' || team.league === 'ncaab')) ? team.league : 'nba';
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

        if (targetLeague === 'nhl') {
            const leaders = {
                pts: {
                    name: rawLeaders.pts && rawLeaders.pts.name ? String(rawLeaders.pts.name) : '—',
                    value: rawLeaders.pts ? formatLeaderStatValue(rawLeaders.pts.value, 'PTS') : 'Awaiting Sync'
                },
                goals: {
                    name: rawLeaders.goals && rawLeaders.goals.name ? String(rawLeaders.goals.name) : '—',
                    value: rawLeaders.goals ? formatLeaderStatValue(rawLeaders.goals.value, 'G') : 'Awaiting Sync'
                },
                goalie: {
                    name: rawLeaders.goalie && rawLeaders.goalie.name ? String(rawLeaders.goalie.name) : '—',
                    value: rawLeaders.goalie ? formatLeaderStatValue(rawLeaders.goalie.value, '') : 'Awaiting Sync'
                }
            };

            const gfgNum = Number(rawSplits.gf_per_game ?? (team && team.gf_per_game));
            const gagNum = Number(rawSplits.ga_per_game ?? (team && team.ga_per_game));
            const gdNum = Number(rawSplits.goal_diff ?? (team && team.goal_diff));
            const gfNum = Number(rawSplits.goals_for ?? (team && team.goals_for));
            const gaNum = Number(rawSplits.goals_against ?? (team && team.goals_against));
            const pctNum = Number(rawSplits.point_pct ?? (team && team.point_pct));

            const splits = {
                gf_per_game: Number.isFinite(gfgNum) && gfgNum > 0 ? gfgNum.toFixed(2) : '—',
                ga_per_game: Number.isFinite(gagNum) && gagNum > 0 ? gagNum.toFixed(2) : '—',
                goal_diff_num: Number.isFinite(gdNum) ? gdNum : null,
                goal_diff: Number.isFinite(gdNum) ? ((gdNum >= 0 ? '+' : '') + Math.round(gdNum)) : '—',
                goals_for: Number.isFinite(gfNum) && gfNum > 0 ? String(Math.round(gfNum)) : '—',
                goals_against: Number.isFinite(gaNum) && gaNum > 0 ? String(Math.round(gaNum)) : '—',
                point_pct: Number.isFinite(pctNum) && pctNum > 0 ? pctNum.toFixed(3) : '—',
                home_record: rawSplits.home_record ? String(rawSplits.home_record) : '—',
                away_record: rawSplits.away_record ? String(rawSplits.away_record) : '—'
            };

            return { leaders, splits, injuries, storylines };
        }

        if (targetLeague === 'nfl') {
            const leaders = {
                pass: {
                    name: rawLeaders.pass && rawLeaders.pass.name ? String(rawLeaders.pass.name) : '—',
                    value: rawLeaders.pass ? formatLeaderStatValue(rawLeaders.pass.value, 'YDS') : 'Awaiting Sync'
                },
                rush: {
                    name: rawLeaders.rush && rawLeaders.rush.name ? String(rawLeaders.rush.name) : '—',
                    value: rawLeaders.rush ? formatLeaderStatValue(rawLeaders.rush.value, 'YDS') : 'Awaiting Sync'
                },
                rec: {
                    name: rawLeaders.rec && rawLeaders.rec.name ? String(rawLeaders.rec.name) : '—',
                    value: rawLeaders.rec ? formatLeaderStatValue(rawLeaders.rec.value, 'YDS') : 'Awaiting Sync'
                }
            };

            const ppgNum = Number(rawSplits.ppg ?? (team && team.ppg));
            const oppPpgNum = Number(rawSplits.opp_ppg ?? (team && team.opp_ppg));
            const diffNum = Number(rawSplits.point_diff ?? (team && team.point_diff));
            const pfNum = Number(rawSplits.points_for ?? (team && team.points_for));
            const paNum = Number(rawSplits.points_against ?? (team && team.points_against));

            const splits = {
                ppg: Number.isFinite(ppgNum) && ppgNum > 0 ? ppgNum.toFixed(1) : '—',
                opp_ppg: Number.isFinite(oppPpgNum) && oppPpgNum > 0 ? oppPpgNum.toFixed(1) : '—',
                point_diff_num: Number.isFinite(diffNum) ? diffNum : null,
                point_diff: Number.isFinite(diffNum) ? ((diffNum >= 0 ? '+' : '') + Math.round(diffNum)) : '—',
                points_for: Number.isFinite(pfNum) && pfNum > 0 ? String(Math.round(pfNum)) : '—',
                points_against: Number.isFinite(paNum) && paNum > 0 ? String(Math.round(paNum)) : '—',
                div_record: rawSplits.div_record ? String(rawSplits.div_record) : (team && team.division_record ? String(team.division_record) : '—'),
                home_record: rawSplits.home_record ? String(rawSplits.home_record) : '—',
                away_record: rawSplits.away_record ? String(rawSplits.away_record) : '—'
            };

            return { leaders, splits, injuries, storylines };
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

        if (targetLeague === 'ncaab') {
            const ppgNum = Number(rawSplits.ppg ?? (team && team.off_rating));
            const oppNum = Number(rawSplits.opp_ppg ?? (team && team.def_rating));
            const marginNum = Number(rawSplits.margin ?? rawSplits.net_rtg ?? (team && team.net_rating));
            const apPtsRaw = Number(isObj ? (km.ap_points ?? rawSplits.ap_points) : NaN);

            const splits = {
                ppg: Number.isFinite(ppgNum) && ppgNum > 0 ? ppgNum.toFixed(1) : '—',
                opp_ppg: Number.isFinite(oppNum) && oppNum > 0 ? oppNum.toFixed(1) : '—',
                margin_num: Number.isFinite(marginNum) ? marginNum : null,
                margin: Number.isFinite(marginNum) ? ((marginNum >= 0 ? '+' : '') + marginNum.toFixed(1)) : '—',
                ap_points: Number.isFinite(apPtsRaw) && apPtsRaw > 0 ? String(Math.round(apPtsRaw)) : '—',
                conference: team && team.conference ? String(team.conference) : '—',
                win_pct: team && Number.isFinite(team.win_pct) ? `${(team.win_pct * 100).toFixed(1)}%` : '—',
                home_record: rawSplits.home_record ? String(rawSplits.home_record) : '—',
                away_record: rawSplits.away_record ? String(rawSplits.away_record) : '—'
            };

            return { leaders, splits, injuries, storylines };
        }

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

        return { leaders, splits, injuries, storylines };
    }

    function renderDossierLeaders(leaders, league, teamAbbr) {
        const container = document.getElementById('dossier-leaders-grid');
        if (!container) return;

        let cards;
        if (league === 'nhl') {
            cards = [
                { label: 'POINTS', accent: 'text-neon', data: leaders.pts || { name: '—', value: 'Awaiting Sync' } },
                { label: 'GOALS', accent: 'text-cyanAccent', data: leaders.goals || { name: '—', value: 'Awaiting Sync' } },
                { label: 'GOALTENDING', accent: 'text-brand', data: leaders.goalie || { name: '—', value: 'Awaiting Sync' } }
            ];
        } else if (league === 'nfl') {
            cards = [
                { label: 'PASSING', accent: 'text-cyanAccent', data: leaders.pass || { name: '—', value: 'Awaiting Sync' } },
                { label: 'RUSHING', accent: 'text-neon', data: leaders.rush || { name: '—', value: 'Awaiting Sync' } },
                { label: 'RECEIVING', accent: 'text-brand', data: leaders.rec || { name: '—', value: 'Awaiting Sync' } }
            ];
        } else {
            cards = [
                { label: 'SCORING', accent: 'text-neon', data: leaders.pts || { name: '—', value: 'Awaiting Sync' } },
                { label: 'REBOUNDS', accent: 'text-cyanAccent', data: leaders.reb || { name: '—', value: 'Awaiting Sync' } },
                { label: 'ASSISTS', accent: 'text-brand', data: leaders.ast || { name: '—', value: 'Awaiting Sync' } }
            ];
        }

        const lg = league || 'nba';
        container.innerHTML = cards.map(function (card) {
            const pName = card.data && card.data.name ? String(card.data.name).trim() : '—';
            const clickable = lg !== 'ncaab' && card.label !== 'GOALTENDING' && pName && pName !== '—';
            if (clickable) {
                return (
                    '<button type="button" data-open-prop-player="' + escapeHtml(pName) + '" data-open-prop-league="' + escapeHtml(lg) + '" data-open-prop-team="' + escapeHtml(teamAbbr || '') + '" ' +
                        'title="View Props & Trends for ' + escapeHtml(pName) + '" ' +
                        'class="dossier-leader-prop-btn text-left bg-black/50 hover:bg-cyanAccent/10 border border-white/10 hover:border-cyanAccent/50 rounded-xl p-3 min-w-0 transition-all cursor-pointer group">' +
                        '<div class="flex items-center justify-between gap-1">' +
                            '<span class="font-mono text-[9px] font-bold uppercase tracking-widest text-slate-400">' + card.label + '</span>' +
                            '<span class="font-mono text-[8.5px] font-bold text-cyanAccent/80 group-hover:text-cyanAccent uppercase">PROPS →</span>' +
                        '</div>' +
                        '<div class="font-heading font-bold text-xs sm:text-sm text-white group-hover:text-cyanAccent truncate mt-1 transition-colors">' + escapeHtml(pName) + '</div>' +
                        '<div class="font-mono font-black text-xs tabular-nums mt-0.5 ' + card.accent + '">' + escapeHtml(card.data.value) + '</div>' +
                    '</button>'
                );
            }
            return (
                '<div class="bg-black/50 border border-white/10 rounded-xl p-3 min-w-0">' +
                    '<div class="font-mono text-[9px] font-bold uppercase tracking-widest text-slate-400">' + card.label + '</div>' +
                    '<div class="font-heading font-bold text-xs sm:text-sm text-white truncate mt-1">' + escapeHtml(pName) + '</div>' +
                    '<div class="font-mono font-black text-xs tabular-nums mt-0.5 ' + card.accent + '">' + escapeHtml(card.data.value) + '</div>' +
                '</div>'
            );
        }).join('');

        container.querySelectorAll('.dossier-leader-prop-btn').forEach(function (btn) {
            btn.addEventListener('click', function () {
                const name = btn.getAttribute('data-open-prop-player');
                const propLg = btn.getAttribute('data-open-prop-league');
                const team = btn.getAttribute('data-open-prop-team');
                if (name && typeof window.openPlayerPropModal === 'function') {
                    window.openPlayerPropModal(name, propLg || lg, team || undefined);
                }
            });
        });
    }

    function renderDossierSplits(splits, league) {
        const container = document.getElementById('dossier-splits-grid');
        if (!container) return;

        let cells;
        if (league === 'nhl') {
            const gdColor = splits.goal_diff_num === null
                ? 'text-slate-300'
                : (splits.goal_diff_num >= 15 ? 'text-neon' : (splits.goal_diff_num >= 0 ? 'text-emerald-300' : 'text-rose-400'));

            cells = [
                { label: 'GF/G', val: splits.gf_per_game, cls: 'text-cyanAccent' },
                { label: 'GA/G', val: splits.ga_per_game, cls: 'text-slate-200' },
                { label: 'GOAL DIFF', val: splits.goal_diff, cls: gdColor },
                { label: 'POINT %', val: splits.point_pct, cls: 'text-white' },
                { label: 'GOALS FOR', val: splits.goals_for, cls: 'text-slate-200' },
                { label: 'GOALS AGN', val: splits.goals_against, cls: 'text-slate-300' },
                { label: 'HOME', val: splits.home_record, cls: 'text-emerald-300' },
                { label: 'AWAY', val: splits.away_record, cls: 'text-amber-300' }
            ];
        } else if (league === 'nfl') {
            const diffColor = splits.point_diff_num === null
                ? 'text-slate-300'
                : (splits.point_diff_num >= 40 ? 'text-neon' : (splits.point_diff_num >= 0 ? 'text-emerald-300' : 'text-rose-400'));

            cells = [
                { label: 'PPG', val: splits.ppg, cls: 'text-cyanAccent' },
                { label: 'OPP PPG', val: splits.opp_ppg, cls: 'text-slate-200' },
                { label: 'PT DIFF', val: splits.point_diff, cls: diffColor },
                { label: 'DIV REC', val: splits.div_record, cls: 'text-slate-200' },
                { label: 'PTS FOR', val: splits.points_for, cls: 'text-white' },
                { label: 'PTS AGN', val: splits.points_against, cls: 'text-slate-300' },
                { label: 'HOME', val: splits.home_record, cls: 'text-emerald-300' },
                { label: 'AWAY', val: splits.away_record, cls: 'text-amber-300' }
            ];
        } else if (league === 'ncaab') {
            const marginColor = splits.margin_num === null
                ? 'text-slate-300'
                : (splits.margin_num >= 12 ? 'text-neon' : (splits.margin_num >= 0 ? 'text-emerald-300' : 'text-rose-400'));

            cells = [
                { label: 'PPG', val: splits.ppg, cls: 'text-cyanAccent' },
                { label: 'OPP PPG', val: splits.opp_ppg, cls: 'text-slate-200' },
                { label: 'MARGIN', val: splits.margin, cls: marginColor },
                { label: 'WIN %', val: splits.win_pct, cls: 'text-white' },
                { label: 'CONF', val: splits.conference, cls: 'text-slate-200' },
                { label: 'AP PTS', val: splits.ap_points, cls: 'text-brand' },
                { label: 'HOME', val: splits.home_record, cls: 'text-emerald-300' },
                { label: 'AWAY', val: splits.away_record, cls: 'text-amber-300' }
            ];
        } else {
            const netColor = splits.net_rtg_num === null
                ? 'text-slate-300'
                : (splits.net_rtg_num >= 4 ? 'text-neon' : (splits.net_rtg_num >= 0 ? 'text-emerald-300' : 'text-rose-400'));

            cells = [
                { label: 'OFF RTG', val: splits.off_rtg, cls: 'text-cyanAccent' },
                { label: 'DEF RTG', val: splits.def_rtg, cls: 'text-slate-200' },
                { label: 'NET RTG', val: splits.net_rtg, cls: netColor },
                { label: 'PACE', val: splits.pace, cls: 'text-slate-200' },
                { label: 'PPG', val: splits.ppg, cls: 'text-white' },
                { label: 'OPP PPG', val: splits.opp_ppg, cls: 'text-slate-300' },
                { label: 'HOME', val: splits.home_record, cls: 'text-emerald-300' },
                { label: 'AWAY', val: splits.away_record, cls: 'text-amber-300' }
            ];
        }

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
            const st = inj.status;
            const isSevere = st === 'OUT' || st === 'DOUBTFUL' || st === 'IR' || st === 'PUP' || st === 'SUSP';
            const isActive = st === 'ACTIVE' || st === 'HEALTHY' || st === 'PROBABLE';
            const pillCls = isSevere
                ? 'bg-rose-500/15 border-rose-400/45 text-rose-300'
                : (isActive
                    ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-300'
                    : 'bg-amber-500/15 border-amber-400/45 text-amber-300');
            const rowBorder = isSevere
                ? 'border-rose-500/25'
                : (isActive ? 'border-emerald-500/20' : 'border-amber-500/25');

            return (
                '<div class="bg-black/50 border ' + rowBorder + ' rounded-xl px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">' +
                    '<div class="flex items-center gap-2.5 min-w-0">' +
                        '<span class="px-2 py-0.5 rounded-md border font-mono text-[9px] font-black uppercase tracking-wider shrink-0 ' + pillCls + '">' + escapeHtml(st) + '</span>' +
                        '<span class="font-heading font-bold text-xs sm:text-sm text-white truncate">' + escapeHtml(inj.player) + '</span>' +
                    '</div>' +
                    (inj.detail
                        ? '<span class="font-mono text-[11px] text-slate-400 leading-snug">' + escapeHtml(inj.detail) + '</span>'
                        : '') +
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
        if (elSync) {
            if (isPreviewFallback) {
                elSync.removeAttribute('data-freshness-iso');
                elSync.textContent = 'PREVIEW SAMPLE';
            } else if (latestIso && typeof window !== 'undefined' && typeof window.renderTelemetryFreshnessPillHtml === 'function') {
                elSync.innerHTML = window.renderTelemetryFreshnessPillHtml(latestIso, 'short');
            } else {
                elSync.textContent = formatSyncTimestamp(latestIso);
            }
        }
    }

    function canonicalizeTeamAbbr(league, rawAbbr) {
        const lg = (league === 'nfl' || league === 'nhl' || league === 'ncaab') ? league : 'nba';
        const clean = String(rawAbbr || '').trim().toUpperCase();
        if (!clean) return '';
        if (lg === 'nhl') return getNhlCanonicalAbbr(clean);
        if (lg === 'nfl') return getNflCanonicalAbbr(clean);
        if (lg === 'ncaab') return getNcaabCanonicalAbbr(clean);
        return NBA_TEAM_ABBR_ALIASES[clean] || clean;
    }

    function getLiveSlateEntry(league, teamAbbr, espnId) {
        const lg = (league === 'nfl' || league === 'nhl' || league === 'ncaab') ? league : 'nba';
        const canonical = canonicalizeTeamAbbr(lg, teamAbbr);
        const raw = String(teamAbbr || '').trim().toUpperCase();

        if (lg === 'ncaab') {
            const cleanId = espnId ? String(espnId).trim() : '';
            if (cleanId && ncaabSlateByEspnId[cleanId]) return ncaabSlateByEspnId[cleanId];
            if (canonical && ncaabSlateByAbbr[canonical]) return ncaabSlateByAbbr[canonical];
            if (raw && ncaabSlateByAbbr[raw]) return ncaabSlateByAbbr[raw];
        }

        if (typeof window === 'undefined' || !window.terminalLiveSlate) return null;
        const map = window.terminalLiveSlate[lg];
        if (!map || typeof map !== 'object') return null;
        if (canonical && map[canonical]) return map[canonical];
        return raw && map[raw] ? map[raw] : null;
    }

    function getTeamPowerMetric(team) {
        if (!team) return 0;
        if (team.league === 'nhl') return Number(team.goal_diff) || 0;
        if (team.league === 'nfl') return Number(team.point_diff) || 0;
        return Number(team.net_rating) || 0;
    }

    function getFilteredSortedTeams() {
        const q = searchQuery.trim().toLowerCase();
        const nowMs = Date.now();
        const filtered = allTeams.filter(function (t) {
            if (activeConference !== 'ALL') {
                if (t.league === 'ncaab') {
                    if (t.tier_bucket !== activeConference && t.division !== activeConference) return false;
                } else if (t.conference !== activeConference) {
                    return false;
                }
            }
            if (activeVerdict !== 'ALL' && t.verdict_tag !== activeVerdict) return false;
            if (playingTonightOnly && !getLiveSlateEntry(t.league, t.team_abbr, t.espn_id)) return false;
            if (moversFlipsOnly && !isTeamMoverOrFlip(t, nowMs)) return false;
            if (q) {
                const haystack = (t.team_name + ' ' + t.team_abbr + ' ' + (t.conference || '') + ' ' + (t.division || '')).toLowerCase();
                if (!haystack.includes(q)) return false;
            }
            return true;
        });

        filtered.sort(function (a, b) {
            if (moversFlipsOnly) {
                const aFlip = isRecentFlip(a, nowMs) ? 1 : 0;
                const bFlip = isRecentFlip(b, nowMs) ? 1 : 0;
                if (bFlip !== aFlip) return bFlip - aFlip;
                if (aFlip && bFlip) {
                    const aChanged = Date.parse(String(a.verdict_changed_at || '')) || 0;
                    const bChanged = Date.parse(String(b.verdict_changed_at || '')) || 0;
                    if (bChanged !== aChanged) return bChanged - aChanged;
                }
            }
            if (activeSort === 'points') {
                return (Number(b.points) || 0) - (Number(a.points) || 0) || getTeamPowerMetric(b) - getTeamPowerMetric(a);
            }
            if (activeSort === 'net_rating' || activeSort === 'point_diff' || activeSort === 'goal_diff') {
                return getTeamPowerMetric(b) - getTeamPowerMetric(a);
            }
            if (activeSort === 'win_pct' || activeSort === 'point_pct') {
                return b.win_pct - a.win_pct || getTeamPowerMetric(b) - getTeamPowerMetric(a);
            }
            if (a.seed !== b.seed) return a.seed - b.seed;
            if (a.conference !== b.conference) return a.conference.localeCompare(b.conference);
            return getTeamPowerMetric(b) - getTeamPowerMetric(a);
        });

        return filtered;
    }

    // ============================================================
    // WATCHLIST & CHEAT SHEET THEME STYLES + WATCHLIST STRIP
    // ============================================================
    let watchlistCollapsed = false;
    let watchlistPlayerHydrateInFlight = {};

    function injectFrontOfficeExtrasThemeStyles() {
        if (typeof document === 'undefined') return;
        if (document.getElementById('front-office-extras-theme-css')) return;
        const styleEl = document.createElement('style');
        styleEl.id = 'front-office-extras-theme-css';
        styleEl.textContent = `
            html[data-theme="light"] #fo-watchlist-panel {
                background-color: #ffffff !important;
                border-color: #cbd5e1 !important;
                box-shadow: 0 4px 14px rgba(15, 23, 42, 0.06) !important;
            }
            html[data-theme="light"] .fo-watchlist-pill {
                background-color: #f8fafc !important;
                border-color: #cbd5e1 !important;
                color: #0f172a !important;
            }
            html[data-theme="light"] .fo-watchlist-pill:hover {
                border-color: #0284c7 !important;
                background-color: #f0f9ff !important;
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
            html[data-theme="light"] #compare-cheat-sheet-card {
                background-color: #ffffff !important;
                border-color: #cbd5e1 !important;
            }
            html[data-theme="light"] .fo-cheat-table thead {
                background-color: #f1f5f9 !important;
                color: #475569 !important;
            }
            html[data-theme="light"] .fo-cheat-row {
                color: #0f172a !important;
            }
            html[data-theme="light"] .fo-cheat-row:hover {
                background-color: #f8fafc !important;
            }
            html[data-theme="light"] .fo-cheat-row-hot {
                background-color: #ecfdf5 !important;
            }
            html[data-theme="light"] .fo-cheat-row-hot:hover {
                background-color: #d1fae5 !important;
            }
            html[data-theme="light"] .fo-cheat-dot-hit {
                background-color: #10b981 !important;
                box-shadow: none !important;
            }
            html[data-theme="light"] .fo-cheat-dot-miss {
                background-color: #cbd5e1 !important;
            }
            html[data-theme="light"] #btn-save-cheat-sheet {
                background-color: #0369a1 !important;
                border-color: #0369a1 !important;
                color: #ffffff !important;
            }
            html[data-theme="light"] #btn-save-cheat-sheet:hover {
                background-color: #0284c7 !important;
            }
            html[data-theme="light"] #compare-matchup-edges-card {
                background-color: #ffffff !important;
                border-color: #cbd5e1 !important;
                box-shadow: 0 4px 14px rgba(15, 23, 42, 0.06) !important;
            }
            html[data-theme="light"] .fo-edge-card {
                background-color: #f8fafc !important;
                border-color: #cbd5e1 !important;
            }
            html[data-theme="light"] .fo-edge-card-title {
                color: #0f172a !important;
            }
            html[data-theme="light"] .fo-edge-ranks {
                color: #0369a1 !important;
            }
            html[data-theme="light"] .fo-edge-values {
                color: #475569 !important;
            }
            html[data-theme="light"] #compare-top-edges-ai-link {
                background-color: #f0f9ff !important;
                border-color: #0284c7 !important;
                color: #0369a1 !important;
            }
            html[data-theme="light"] #compare-top-edges-ai-link:hover {
                background-color: #e0f2fe !important;
            }
        `;
        document.head.appendChild(styleEl);
    }

    const FO_WATCHLIST_KEY = 'terminal_front_office_watchlist';
    let foWatchlistMemoryFallback = { teams: [], players: [] };

    function getFoWatchlistApi() {
        if (typeof window !== 'undefined' && window.FrontOfficeWatchlist) {
            return window.FrontOfficeWatchlist;
        }
        const normalize = function (raw) {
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
            return { teams: dedupe(obj.teams, true), players: dedupe(obj.players, false) };
        };
        const read = function () {
            try {
                if (typeof localStorage !== 'undefined' && localStorage) {
                    const raw = localStorage.getItem(FO_WATCHLIST_KEY);
                    if (!raw) return { teams: [], players: [] };
                    return normalize(JSON.parse(raw));
                }
            } catch (e) {}
            return normalize(foWatchlistMemoryFallback);
        };
        const write = function (next) {
            const normalized = normalize(next);
            foWatchlistMemoryFallback = normalized;
            try {
                if (typeof localStorage !== 'undefined' && localStorage) {
                    localStorage.setItem(FO_WATCHLIST_KEY, JSON.stringify(normalized));
                }
            } catch (e) {}
            if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
                window.dispatchEvent(new CustomEvent('terminal:watchlist-updated', { detail: normalized }));
            }
            return normalized;
        };
        const api = {
            STORAGE_KEY: FO_WATCHLIST_KEY,
            read: read,
            write: write,
            makeTeamKey: function (league, abbr) {
                return String(league || 'nba').trim().toLowerCase() + ':' + String(abbr || '').trim().toUpperCase();
            },
            makePlayerKey: function (league, aid) {
                return String(league || 'nba').trim().toLowerCase() + ':' + String(aid || '').trim();
            },
            isTeamWatched: function (league, abbr) {
                return read().teams.indexOf(api.makeTeamKey(league, abbr)) !== -1;
            },
            isPlayerWatched: function (league, aid) {
                return read().players.indexOf(api.makePlayerKey(league, aid)) !== -1;
            },
            toggleTeam: function (league, abbr) {
                const key = api.makeTeamKey(league, abbr);
                if (!abbr) return false;
                const wl = read();
                const idx = wl.teams.indexOf(key);
                let watched;
                if (idx !== -1) {
                    wl.teams.splice(idx, 1);
                    watched = false;
                } else {
                    wl.teams.push(key);
                    watched = true;
                }
                write(wl);
                return watched;
            },
            togglePlayer: function (league, aid) {
                const key = api.makePlayerKey(league, aid);
                if (!aid) return false;
                const wl = read();
                const idx = wl.players.indexOf(key);
                let watched;
                if (idx !== -1) {
                    wl.players.splice(idx, 1);
                    watched = false;
                } else {
                    wl.players.push(key);
                    watched = true;
                }
                write(wl);
                return watched;
            },
            remove: function (kind, compositeKey) {
                const wl = read();
                if (kind === 'team') {
                    wl.teams = wl.teams.filter(function (k) { return k !== compositeKey; });
                } else if (kind === 'player') {
                    wl.players = wl.players.filter(function (k) { return k !== compositeKey; });
                }
                write(wl);
                return wl;
            }
        };
        if (typeof window !== 'undefined' && !window.FrontOfficeWatchlist) {
            window.FrontOfficeWatchlist = api;
        }
        return api;
    }

    function syncFoStarButtonAppearance(btn, watched) {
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

    function renderWatchlistStrip() {
        const container = document.getElementById('fo-watchlist-container');
        if (!container) return;

        const wlApi = getFoWatchlistApi();
        const wl = wlApi.read();
        const totalAll = wl.teams.length + wl.players.length;
        if (totalAll === 0) {
            container.innerHTML = '';
            container.classList.add('hidden');
            return;
        }

        const lg = activeLeague || 'nba';
        const teamKeys = wl.teams.filter(function (k) { return k.startsWith(lg + ':'); });
        const playerKeys = wl.players.filter(function (k) { return k.startsWith(lg + ':'); });

        const cachedProps = (typeof window !== 'undefined' && typeof window.getCachedFrontOfficePlayerProps === 'function')
            ? window.getCachedFrontOfficePlayerProps(lg)
            : null;
        if (playerKeys.length > 0 && !Array.isArray(cachedProps) && !watchlistPlayerHydrateInFlight[lg]
            && typeof window !== 'undefined' && typeof window.fetchFrontOfficePlayerProps === 'function') {
            watchlistPlayerHydrateInFlight[lg] = true;
            window.fetchFrontOfficePlayerProps(false, lg).finally(function () {
                watchlistPlayerHydrateInFlight[lg] = false;
                renderWatchlistStrip();
            });
        }

        const otherLeagueCounts = {};
        wl.teams.concat(wl.players).forEach(function (k) {
            const parts = k.split(':');
            const entryLg = parts[0];
            if (entryLg && entryLg !== lg) {
                otherLeagueCounts[entryLg] = (otherLeagueCounts[entryLg] || 0) + 1;
            }
        });
        const otherBadgesHtml = Object.keys(otherLeagueCounts).map(function (otherLg) {
            return '<button type="button" data-wl-jump-league="' + escapeHtml(otherLg) + '" class="px-2 py-0.5 rounded-md bg-white/5 hover:bg-cyanAccent/15 border border-white/15 hover:border-cyanAccent/45 font-mono text-[9px] font-bold uppercase text-slate-300 hover:text-cyanAccent transition-all cursor-pointer">' +
                escapeHtml(otherLg.toUpperCase()) + ' (' + otherLeagueCounts[otherLg] + ')' +
            '</button>';
        }).join('');

        const pills = [];
        teamKeys.forEach(function (compKey) {
            const abbr = compKey.slice(lg.length + 1);
            const pool = Array.isArray(teamsByLeague[lg]) ? teamsByLeague[lg] : allTeams;
            const team = pool.find(function (t) { return t.team_abbr === abbr; });
            const slate = getLiveSlateEntry(lg, abbr, team ? team.espn_id : null);
            const verdict = team ? String(team.verdict_tag || 'TRACKED').toUpperCase() : 'TEAM';
            const verdictCls = verdict === 'CONTENDER'
                ? 'text-emerald-400'
                : (verdict === 'VALUE BUY' ? 'text-cyanAccent' : (verdict === 'FRAUD WATCH' ? 'text-rose-400' : 'text-amber-300'));
            const tonightDot = slate
                ? '<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-neon/15 border border-neon/40 font-mono text-[8.5px] font-black uppercase text-neon"><span class="w-1.5 h-1.5 rounded-full bg-neon animate-pulse"></span>TONIGHT</span>'
                : '';

            pills.push(
                '<div class="fo-watchlist-pill group/wl inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1.5 rounded-xl bg-black/50 border border-white/15 hover:border-cyanAccent/55 transition-all">' +
                    '<button type="button" data-wl-open-team="' + escapeHtml(abbr) + '" data-wl-league="' + escapeHtml(lg) + '" class="inline-flex items-center gap-1.5 text-left cursor-pointer">' +
                        '<span class="font-mono text-[10px] font-black uppercase text-white">' + escapeHtml(abbr) + '</span>' +
                        '<span class="font-mono text-[9px] font-bold uppercase ' + verdictCls + '">' + escapeHtml(verdict) + '</span>' +
                        tonightDot +
                    '</button>' +
                    '<button type="button" data-wl-remove="team" data-wl-key="' + escapeHtml(compKey) + '" title="Remove ' + escapeHtml(abbr) + ' from Watchlist" aria-label="Remove ' + escapeHtml(abbr) + ' from Watchlist" class="w-5 h-5 rounded-md hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 font-mono text-xs leading-none flex items-center justify-center transition-colors cursor-pointer">×</button>' +
                '</div>'
            );
        });

        playerKeys.forEach(function (compKey) {
            const aid = compKey.slice(lg.length + 1);
            const player = Array.isArray(cachedProps)
                ? cachedProps.find(function (p) { return String(p.athlete_id) === String(aid); })
                : null;
            const displayName = player ? player.player_name : ('Player #' + aid);
            const teamAbbr = player ? player.team_abbr : '';
            const formScore = player ? player.form_score : null;
            const slate = teamAbbr ? getLiveSlateEntry(lg, teamAbbr, null) : null;
            const tonightDot = slate
                ? '<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-neon/15 border border-neon/40 font-mono text-[8.5px] font-black uppercase text-neon"><span class="w-1.5 h-1.5 rounded-full bg-neon animate-pulse"></span>TONIGHT</span>'
                : '';

            pills.push(
                '<div class="fo-watchlist-pill group/wl inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1.5 rounded-xl bg-black/50 border border-white/15 hover:border-cyanAccent/55 transition-all">' +
                    '<button type="button" data-wl-open-player="' + escapeHtml(aid) + '" data-wl-league="' + escapeHtml(lg) + '" class="inline-flex items-center gap-1.5 text-left cursor-pointer">' +
                        '<span class="font-mono text-[10px] font-black text-white truncate max-w-[140px]">' + escapeHtml(displayName) + '</span>' +
                        (teamAbbr ? '<span class="font-mono text-[9px] text-slate-400 uppercase">' + escapeHtml(teamAbbr) + '</span>' : '') +
                        (formScore !== null ? '<span class="font-mono text-[9px] font-black text-cyanAccent">F:' + formScore + '</span>' : '') +
                        tonightDot +
                    '</button>' +
                    '<button type="button" data-wl-remove="player" data-wl-key="' + escapeHtml(compKey) + '" title="Remove ' + escapeHtml(displayName) + ' from Watchlist" aria-label="Remove ' + escapeHtml(displayName) + ' from Watchlist" class="w-5 h-5 rounded-md hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 font-mono text-xs leading-none flex items-center justify-center transition-colors cursor-pointer">×</button>' +
                '</div>'
            );
        });

        const activeCount = teamKeys.length + playerKeys.length;
        const bodyHtml = watchlistCollapsed
            ? ''
            : ('<div class="flex flex-wrap items-center gap-2 pt-2.5">' +
                (pills.length > 0
                    ? pills.join('')
                    : '<span class="font-mono text-[10px] text-slate-400">No ' + escapeHtml(lg.toUpperCase()) + ' teams or players starred yet.</span>') +
               '</div>');

        container.innerHTML =
            '<div id="fo-watchlist-panel" class="bg-studio/65 backdrop-blur-xl border border-amber-400/25 rounded-2xl px-3.5 py-2.5 shadow-lg">' +
                '<div class="flex flex-wrap items-center justify-between gap-2">' +
                    '<button type="button" id="fo-watchlist-collapse-btn" aria-expanded="' + (!watchlistCollapsed ? 'true' : 'false') + '" class="inline-flex items-center gap-2 font-mono text-[10px] sm:text-[11px] font-black uppercase tracking-widest text-amber-300 hover:text-amber-200 transition-colors cursor-pointer">' +
                        '<span>★ MY WATCHLIST</span>' +
                        '<span class="px-1.5 py-0.5 rounded bg-amber-400/15 border border-amber-400/35 text-[9px] tabular-nums">' + activeCount + ' IN ' + escapeHtml(lg.toUpperCase()) + '</span>' +
                        '<span class="text-slate-400 text-[10px]">' + (watchlistCollapsed ? '▸' : '▾') + '</span>' +
                    '</button>' +
                    '<div class="flex flex-wrap items-center gap-1.5">' +
                        otherBadgesHtml +
                    '</div>' +
                '</div>' +
                bodyHtml +
            '</div>';
        container.classList.remove('hidden');

        const collapseBtn = document.getElementById('fo-watchlist-collapse-btn');
        if (collapseBtn) {
            collapseBtn.addEventListener('click', function () {
                watchlistCollapsed = !watchlistCollapsed;
                renderWatchlistStrip();
            });
        }

        container.querySelectorAll('[data-wl-jump-league]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                const target = btn.getAttribute('data-wl-jump-league');
                if (target) setActiveLeague(target);
            });
        });

        container.querySelectorAll('[data-wl-open-team]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                const abbr = btn.getAttribute('data-wl-open-team');
                if (abbr) openTeamDossier(abbr);
            });
        });

        container.querySelectorAll('[data-wl-open-player]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                const aid = btn.getAttribute('data-wl-open-player');
                const pLg = btn.getAttribute('data-wl-league') || lg;
                if (aid && typeof window.openPlayerPropModal === 'function') {
                    window.openPlayerPropModal(aid, pLg);
                }
            });
        });

        container.querySelectorAll('[data-wl-remove]').forEach(function (btn) {
            btn.addEventListener('click', function (e) {
                e.stopPropagation();
                const kind = btn.getAttribute('data-wl-remove');
                const compKey = btn.getAttribute('data-wl-key');
                if (kind && compKey) {
                    getFoWatchlistApi().remove(kind, compKey);
                }
            });
        });
    }

    function toggleFrontOfficeDossierWatchlist() {
        if (!selectedTeam) return;
        const lg = selectedTeam.league || activeLeague || 'nba';
        const nowWatched = getFoWatchlistApi().toggleTeam(lg, selectedTeam.team_abbr);
        const btn = document.getElementById('dossier-watchlist-btn');
        if (btn) syncFoStarButtonAppearance(btn, nowWatched);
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
            const emptyTitleEl = document.getElementById('nba-empty-filter-title');
            const emptyDescEl = document.getElementById('nba-empty-filter-desc');
            if (moversFlipsOnly) {
                if (emptyTitleEl) emptyTitleEl.textContent = 'No Recent Flips Or Movers';
                if (emptyDescEl) emptyDescEl.textContent = 'No verdict flips or seed shifts in the last 72h — updates daily at 8:30 AM EST';
            } else {
                const cfg = getActiveLeagueConfig();
                if (emptyTitleEl) emptyTitleEl.textContent = 'No Teams Match Current Filters';
                if (emptyDescEl) emptyDescEl.textContent = `Reset conference, verdict, or search filters to view the full ${cfg.teamCount}-team board.`;
            }
            emptyEl.classList.remove('hidden');
            return;
        }

        emptyEl.classList.add('hidden');
        grid.classList.remove('hidden');

        grid.innerHTML = teams.map(function (t) {
            let statsBarHtml;
            let confSeedLabel = `${t.conference} #${t.seed}`;
            let extraConfPillHtml = '';
            let telemetryFooterLabel = 'QUANT TELEMETRY';

            if (t.league === 'nhl') {
                confSeedLabel = `${t.conf_short || t.conference} #${t.seed}`;
                telemetryFooterLabel = 'NHL QUANT TELEMETRY';
                const gdNum = Math.round(t.goal_diff || 0);
                const gdStr = (gdNum >= 0 ? '+' : '') + String(gdNum);
                const gdColor = gdNum >= 15 ? 'text-neon' : (gdNum >= 0 ? 'text-emerald-300' : 'text-rose-400');

                statsBarHtml =
                    '<div class="grid grid-cols-2 gap-2.5 bg-black/50 border border-white/10 rounded-xl px-3 py-2.5 text-center">' +
                        '<div class="min-w-0">' +
                            '<div class="font-mono text-[9px] text-slate-500 uppercase">RECORD (PTS)</div>' +
                            '<div class="font-mono font-bold text-[11px] text-white tabular-nums mt-0.5 whitespace-nowrap">' + escapeHtml(t.record) + ' • ' + escapeHtml(t.points) + ' PTS</div>' +
                        '</div>' +
                        '<div class="min-w-0">' +
                            '<div class="font-mono text-[9px] text-slate-500 uppercase">L10 / STRK</div>' +
                            '<div class="font-mono font-bold text-[11px] text-slate-200 tabular-nums mt-0.5 whitespace-nowrap">' + escapeHtml(t.last_10) + ' • ' + escapeHtml(t.streak) + '</div>' +
                        '</div>' +
                        '<div class="min-w-0">' +
                            '<div class="font-mono text-[9px] text-slate-500 uppercase">GF / GA</div>' +
                            '<div class="font-mono font-bold text-[11px] text-slate-300 tabular-nums mt-0.5 whitespace-nowrap">' + t.gf_per_game.toFixed(2) + ' / ' + t.ga_per_game.toFixed(2) + '</div>' +
                        '</div>' +
                        '<div class="min-w-0">' +
                            '<div class="font-mono text-[9px] text-slate-500 uppercase">GOAL DIFF</div>' +
                            '<div class="font-mono font-black text-xs tabular-nums mt-0.5 ' + gdColor + '">' + escapeHtml(gdStr) + '</div>' +
                        '</div>' +
                    '</div>';
            } else if (t.league === 'nfl') {
                telemetryFooterLabel = 'NFL QUANT TELEMETRY';
                const diffNum = Math.round(t.point_diff || 0);
                const diffStr = (diffNum >= 0 ? '+' : '') + String(diffNum);
                const diffColor = diffNum >= 40 ? 'text-neon' : (diffNum >= 0 ? 'text-emerald-300' : 'text-rose-400');

                statsBarHtml =
                    '<div class="grid grid-cols-2 sm:flex sm:items-center sm:justify-between gap-2.5 sm:gap-2 bg-black/50 border border-white/10 rounded-xl px-3 py-2.5 text-center">' +
                        '<div class="shrink-0">' +
                            '<div class="font-mono text-[9px] text-slate-500 uppercase">RECORD</div>' +
                            '<div class="font-mono font-bold text-xs text-white tabular-nums mt-0.5">' + escapeHtml(t.record) + '</div>' +
                        '</div>' +
                        '<div class="shrink-0">' +
                            '<div class="font-mono text-[9px] text-slate-500 uppercase">DIV / STRK</div>' +
                            '<div class="font-mono font-bold text-[10px] sm:text-[11px] text-slate-200 tabular-nums mt-0.5">' + escapeHtml(t.division_record) + ' • ' + escapeHtml(t.streak) + '</div>' +
                        '</div>' +
                        '<div class="shrink-0">' +
                            '<div class="font-mono text-[9px] text-slate-500 uppercase">PPG / OPP</div>' +
                            '<div class="font-mono font-bold text-[10px] sm:text-[11px] text-slate-300 tabular-nums mt-0.5">' + t.ppg.toFixed(1) + '/' + t.opp_ppg.toFixed(1) + '</div>' +
                        '</div>' +
                        '<div class="shrink-0">' +
                            '<div class="font-mono text-[9px] text-slate-500 uppercase">PT DIFF</div>' +
                            '<div class="font-mono font-black text-xs tabular-nums mt-0.5 ' + diffColor + '">' + escapeHtml(diffStr) + '</div>' +
                        '</div>' +
                    '</div>';
            } else if (t.league === 'ncaab') {
                confSeedLabel = t.seed <= 25 ? `#${t.seed} AP` : (t.seed < 99 ? `BUBBLE #${t.seed}` : 'RV');
                extraConfPillHtml = '<span class="px-2 py-0.5 rounded bg-cyanAccent/10 border border-cyanAccent/30 font-mono text-[9px] font-bold uppercase tracking-wider text-cyanAccent shrink-0">' + escapeHtml(t.conference) + '</span>';
                telemetryFooterLabel = 'NCAAB QUANT TELEMETRY';
                const marginStr = (t.net_rating >= 0 ? '+' : '') + t.net_rating.toFixed(1);
                const marginColor = t.net_rating >= 12 ? 'text-neon' : (t.net_rating >= 0 ? 'text-emerald-300' : 'text-rose-400');

                statsBarHtml =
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
                            '<div class="font-mono text-[9px] text-slate-500 uppercase">PPG / OPP</div>' +
                            '<div class="font-mono font-bold text-[10px] sm:text-[11px] text-slate-300 tabular-nums mt-0.5">' + t.off_rating.toFixed(1) + '/' + t.def_rating.toFixed(1) + '</div>' +
                        '</div>' +
                        '<div class="shrink-0">' +
                            '<div class="font-mono text-[9px] text-slate-500 uppercase">MARGIN</div>' +
                            '<div class="font-mono font-black text-xs tabular-nums mt-0.5 ' + marginColor + '">' + escapeHtml(marginStr) + '</div>' +
                        '</div>' +
                    '</div>';
            } else {
                const netStr = (t.net_rating >= 0 ? '+' : '') + t.net_rating.toFixed(1);
                const netColor = t.net_rating >= 4 ? 'text-neon' : (t.net_rating >= 0 ? 'text-emerald-300' : 'text-rose-400');

                statsBarHtml =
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
                    '</div>';
            }

            const slateEntry = getLiveSlateEntry(t.league, t.team_abbr, t.espn_id);
            let tonightPillHtml = '';
            if (slateEntry) {
                const dir = slateEntry.isHome ? 'vs.' : '@';
                const spreadPart = slateEntry.spread ? ` • ${slateEntry.spread}` : '';
                const pillLabel = slateEntry.isLive
                    ? `LIVE ${dir} ${slateEntry.opponentAbbr}${spreadPart}`
                    : `TONIGHT ${dir} ${slateEntry.opponentAbbr}${spreadPart}`;
                const pillTheme = slateEntry.isLive
                    ? 'bg-neon/15 hover:bg-neon/25 border-neon/55 text-neon shadow-[0_0_12px_rgba(57,255,20,0.22)]'
                    : 'bg-cyanAccent/15 hover:bg-cyanAccent/25 border-cyanAccent/45 text-cyanAccent shadow-[0_0_10px_rgba(6,182,212,0.16)]';
                const dotCls = slateEntry.isLive ? 'bg-neon animate-pulse' : 'bg-amber-400 animate-pulse';
                tonightPillHtml =
                    '<button type="button" data-tonight-compare="true" data-team-a="' + escapeHtml(t.team_abbr) + '" data-team-b="' + escapeHtml(slateEntry.opponentAbbr) + '" data-team-league="' + escapeHtml(t.league) + '" ' +
                        'title="Compare ' + escapeHtml(t.team_abbr) + ' vs ' + escapeHtml(slateEntry.opponentAbbr) + '" ' +
                        'class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-mono text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer max-w-full truncate ' + pillTheme + '">' +
                        '<span class="w-1.5 h-1.5 rounded-full shrink-0 ' + dotCls + '"></span>' +
                        '<span class="truncate">' + escapeHtml(pillLabel) + '</span>' +
                        '<span class="opacity-75 shrink-0">⚔</span>' +
                    '</button>';
            }

            const seedDeltaHtml = getSeedDeltaPillHtml(t);
            const flipBadgeHtml = getVerdictFlipBadgeHtml(t);
            const flipBorderCls = getVerdictFlipCardBorderClass(t);
            const wlApi = getFoWatchlistApi();
            const isTeamSaved = wlApi.isTeamWatched(t.league, t.team_abbr);
            const starChar = isTeamSaved ? '★' : '☆';
            const starBtnCls = isTeamSaved
                ? 'bg-amber-400/20 border-amber-400/60 text-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.25)]'
                : 'bg-white/5 hover:bg-amber-400/10 border-white/15 hover:border-amber-400/50 text-slate-400 hover:text-amber-300';

            return (
                '<article data-team-abbr="' + escapeHtml(t.team_abbr) + '" tabindex="0" role="button" aria-label="Open ' + escapeHtml(t.team_name) + ' Dossier" ' +
                    'class="nba-team-card terminal-panel group bg-studio/65 hover:bg-studio/90 backdrop-blur-xl border ' + flipBorderCls + ' rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all duration-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-cyanAccent">' +
                    '<div class="space-y-3.5">' +
                        '<div class="flex items-start justify-between gap-2">' +
                            '<div class="flex flex-wrap items-center gap-1.5 min-w-0">' +
                                '<span class="px-2 py-0.5 rounded bg-white/5 border border-white/10 font-mono text-[9px] font-bold uppercase tracking-wider text-slate-300 shrink-0">' + escapeHtml(confSeedLabel) + '</span>' +
                                extraConfPillHtml +
                                seedDeltaHtml +
                                getTrajectoryHtml(t.trajectory) +
                            '</div>' +
                            '<div class="flex items-start gap-1.5 shrink-0">' +
                                '<div class="flex flex-col items-end gap-1 shrink-0">' +
                                    flipBadgeHtml +
                                    getVerdictBadgeHtml(t.verdict_tag) +
                                '</div>' +
                                '<button type="button" data-watchlist-toggle="team" data-watchlist-league="' + escapeHtml(t.league) + '" data-watchlist-id="' + escapeHtml(t.team_abbr) + '" data-watched="' + (isTeamSaved ? 'true' : 'false') + '" aria-pressed="' + (isTeamSaved ? 'true' : 'false') + '" title="' + (isTeamSaved ? 'Remove from My Watchlist' : 'Add to My Watchlist') + '" aria-label="Toggle ' + escapeHtml(t.team_name) + ' Watchlist" ' +
                                    'class="fo-watchlist-star-btn shrink-0 w-7 h-7 rounded-lg border flex items-center justify-center text-xs leading-none transition-all cursor-pointer ' + starBtnCls + '">' +
                                    starChar +
                                '</button>' +
                            '</div>' +
                        '</div>' +
                        '<div class="flex items-center gap-3 min-w-0">' +
                            renderTeamBadge(t.team_abbr, 'md', t.league, t.logo_url || t.team_logo, t.espn_id) +
                            '<h2 class="font-heading font-black text-sm sm:text-base text-white group-hover:text-cyanAccent transition-colors leading-snug">' + escapeHtml(t.team_name) + '</h2>' +
                        '</div>' +
                        tonightPillHtml +
                        statsBarHtml +

                        '<p class="text-xs text-slate-300 leading-relaxed line-clamp-3">' + escapeHtml(t.baseline_summary) + '</p>' +
                    '</div>' +

                    '<div class="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">' +
                        '<span class="font-mono text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-500">' + telemetryFooterLabel + '</span>' +
                        '<span class="font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-cyanAccent group-hover:text-neon group-hover:translate-x-0.5 transition-all whitespace-nowrap">OPEN DOSSIER &amp; ASK AI →</span>' +
                    '</div>' +
                '</article>'
            );
        }).join('');

        grid.querySelectorAll('[data-watchlist-toggle="team"]').forEach(function (starBtn) {
            starBtn.addEventListener('click', function (e) {
                e.stopPropagation();
                const starLg = starBtn.getAttribute('data-watchlist-league') || activeLeague;
                const abbr = starBtn.getAttribute('data-watchlist-id');
                if (!abbr) return;
                const nowWatched = getFoWatchlistApi().toggleTeam(starLg, abbr);
                syncFoStarButtonAppearance(starBtn, nowWatched);
            });
            starBtn.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.stopPropagation();
                }
            });
        });

        grid.querySelectorAll('[data-tonight-compare="true"]').forEach(function (btn) {
            btn.addEventListener('click', function (e) {
                e.stopPropagation();
                const lg = btn.getAttribute('data-team-league') || activeLeague;
                const teamA = btn.getAttribute('data-team-a');
                const teamB = btn.getAttribute('data-team-b');
                if (typeof window.openFrontOfficeCompare === 'function') {
                    window.openFrontOfficeCompare(lg, teamA, teamB);
                }
            });
        });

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

        renderWatchlistStrip();
    }

    function syncLeagueChromeUI() {
        const cfg = LEAGUE_CONFIG[activeLeague] || LEAGUE_CONFIG.nba;

        document.querySelectorAll('.league-switch-btn').forEach(function (btn) {
            const lg = btn.getAttribute('data-league-tab');
            const isActive = lg === activeLeague;
            btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
            if (isActive) {
                btn.className = 'league-switch-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyanAccent/15 border border-cyanAccent/55 font-mono text-[10px] font-black uppercase tracking-widest text-cyanAccent shadow-[0_0_12px_rgba(6,182,212,0.22)] transition-all cursor-pointer';
            } else {
                btn.className = 'league-switch-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 hover:border-cyanAccent/40 font-mono text-[10px] font-bold uppercase tracking-widest text-slate-300 hover:text-white transition-all cursor-pointer';
            }

            const dotEl = btn.querySelector('[data-league-dot]');
            if (dotEl) {
                dotEl.className = isActive
                    ? 'w-1.5 h-1.5 rounded-full bg-neon animate-pulse'
                    : 'w-1.5 h-1.5 rounded-full bg-emerald-400/75';
            }
            const lblEl = btn.querySelector('[data-league-label]');
            if (lblEl) {
                const baseName = lg === 'nhl' ? 'NHL' : (lg === 'nfl' ? 'NFL' : (lg === 'ncaab' ? 'NCAAB' : 'NBA'));
                lblEl.textContent = isActive ? `${baseName} LIVE` : baseName;
            }
        });

        const logoEl = document.getElementById('front-office-league-logo');
        const logoFallbackEl = document.getElementById('front-office-league-logo-fallback');
        const titleEl = document.getElementById('front-office-title');
        const subtitleEl = document.getElementById('front-office-subtitle');

        if (logoEl && cfg.leagueLogoUrl) {
            logoEl.setAttribute('src', cfg.leagueLogoUrl);
            logoEl.setAttribute('alt', cfg.label);
            logoEl.classList.remove('hidden');
            if (logoFallbackEl) {
                logoFallbackEl.textContent = cfg.label;
                logoFallbackEl.classList.add('hidden');
            }
        } else if (titleEl) {
            titleEl.innerHTML = cfg.titleHtml;
        }
        if (subtitleEl) subtitleEl.textContent = cfg.subtitle;

        const teamsLabelEl = document.getElementById('fo-subview-teams-label');
        if (teamsLabelEl) {
            teamsLabelEl.textContent = `TEAMS (${cfg.teamCount || 30})`;
        }

        const confLabelEl = document.getElementById('front-office-conf-label');
        if (confLabelEl) {
            confLabelEl.textContent = activeLeague === 'ncaab' ? 'TIER' : 'CONF';
        }

        const confBtn1 = document.getElementById('conf-filter-btn-1');
        const confBtn2 = document.getElementById('conf-filter-btn-2');
        if (confBtn1) {
            confBtn1.setAttribute('data-conf-filter', cfg.confs[0]);
            confBtn1.textContent = cfg.confs[0];
        }
        if (confBtn2) {
            confBtn2.setAttribute('data-conf-filter', cfg.confs[1]);
            confBtn2.textContent = cfg.confs[1];
        }

        const verdictBtn4 = document.getElementById('verdict-filter-btn-4');
        if (verdictBtn4) {
            const fourthVerdict = activeLeague === 'ncaab' ? 'BUBBLE WATCH' : 'REBUILDING';
            verdictBtn4.setAttribute('data-verdict-filter', fourthVerdict);
            verdictBtn4.textContent = fourthVerdict;
        }

        const sortEl = document.getElementById('nba-sort-select');
        if (sortEl && Array.isArray(cfg.sortOptions)) {
            sortEl.innerHTML = cfg.sortOptions.map(function (opt) {
                return '<option value="' + escapeHtml(opt.value) + '">' + escapeHtml(opt.label) + '</option>';
            }).join('');
            const validValues = cfg.sortOptions.map(function (o) { return o.value; });
            if (!validValues.includes(activeSort)) {
                activeSort = 'seed';
            }
            sortEl.value = activeSort;
        }

        const paywallCopyEl = document.getElementById('dossier-paywall-copy');
        if (paywallCopyEl) paywallCopyEl.textContent = cfg.paywallCopy;

        const aiMetricsEl = document.getElementById('dossier-ai-metrics-label');
        if (aiMetricsEl) aiMetricsEl.textContent = cfg.aiMetricsLabel;

        const leadersSubEl = document.getElementById('dossier-leaders-subtitle');
        if (leadersSubEl) leadersSubEl.textContent = cfg.leadersSubtitle;

        const starterBtns = document.querySelectorAll('.nba-starter-btn');
        starterBtns.forEach(function (btn, idx) {
            const promptText = cfg.starters[idx];
            if (promptText) {
                btn.setAttribute('data-starter-prompt', promptText);
                btn.textContent = promptText;
            }
        });

        syncSubViewChromeUI();
    }

    function syncSubViewChromeUI() {
        const switcher = document.getElementById('nba-subview-switcher');
        if (switcher) {
            switcher.classList.remove('hidden');
        }

        const isCollege = activeLeague === 'ncaab';
        if (isCollege && activeFrontOfficeSubView !== 'teams') {
            activeFrontOfficeSubView = 'teams';
        }

        const effectiveView = isCollege ? 'teams' : activeFrontOfficeSubView;
        const teamsTelemetry = document.getElementById('fo-teams-telemetry-strip');
        const teamsView = document.getElementById('fo-subview-teams');
        const propsView = document.getElementById('fo-subview-props');
        const txView = document.getElementById('fo-subview-transactions');
        const propsBtn = document.getElementById('fo-subview-btn-props');
        const txBtn = document.getElementById('fo-subview-btn-transactions');

        if (propsBtn) propsBtn.classList.toggle('hidden', isCollege);
        if (txBtn) txBtn.classList.toggle('hidden', isCollege);

        if (teamsTelemetry) teamsTelemetry.classList.toggle('hidden', effectiveView !== 'teams');
        if (teamsView) teamsView.classList.toggle('hidden', effectiveView !== 'teams');
        if (propsView) propsView.classList.toggle('hidden', effectiveView !== 'props');
        if (txView) txView.classList.toggle('hidden', effectiveView !== 'transactions');

        const propsLabelEl = document.getElementById('fo-subview-props-label');
        if (propsLabelEl) {
            propsLabelEl.textContent = '📊 PLAYER PROPS';
        }

        document.querySelectorAll('.fo-subview-btn').forEach(function (btn) {
            const viewKey = btn.getAttribute('data-fo-subview');
            const isActive = viewKey === effectiveView;
            btn.disabled = false;
            btn.removeAttribute('aria-disabled');
            btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
            if (viewKey === 'teams') {
                btn.className = isActive
                    ? 'fo-subview-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white text-background font-mono text-[10px] sm:text-[11px] font-black uppercase tracking-wider shadow-[0_0_12px_rgba(255,255,255,0.2)] transition-all cursor-pointer'
                    : 'fo-subview-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-slate-300 hover:text-white font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider transition-all cursor-pointer';
            } else if (viewKey === 'props') {
                btn.className = isActive
                    ? 'fo-subview-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-cyanAccent text-background border border-cyanAccent font-mono text-[10px] sm:text-[11px] font-black uppercase tracking-wider shadow-[0_0_14px_rgba(6,182,212,0.35)] transition-all cursor-pointer' + (isCollege ? ' hidden' : '')
                    : 'fo-subview-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/5 hover:bg-cyanAccent/15 border border-white/15 hover:border-cyanAccent/50 text-slate-300 hover:text-cyanAccent font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider transition-all cursor-pointer' + (isCollege ? ' hidden' : '');
            } else {
                btn.className = isActive
                    ? 'fo-subview-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-neon text-background border border-neon font-mono text-[10px] sm:text-[11px] font-black uppercase tracking-wider shadow-[0_0_14px_rgba(57,255,20,0.35)] transition-all cursor-pointer' + (isCollege ? ' hidden' : '')
                    : 'fo-subview-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/5 hover:bg-neon/15 border border-white/15 hover:border-neon/50 text-slate-300 hover:text-neon font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider transition-all cursor-pointer' + (isCollege ? ' hidden' : '');
            }
        });
    }

    function setFrontOfficeSubView(nextView) {
        if (activeLeague === 'ncaab') {
            activeFrontOfficeSubView = 'teams';
            syncSubViewChromeUI();
            return;
        }
        const clean = (nextView === 'props' || nextView === 'transactions') ? nextView : 'teams';
        activeFrontOfficeSubView = clean;
        syncSubViewChromeUI();
        if (activeFrontOfficeSubView === 'props' && typeof window.loadPlayerPropsView === 'function') {
            window.loadPlayerPropsView(false, activeLeague);
        } else if (activeFrontOfficeSubView === 'transactions' && typeof window.loadNbaTransactionsView === 'function') {
            window.loadNbaTransactionsView(false, activeLeague);
        }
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
            } else if (val === 'BUBBLE WATCH') {
                btn.className = isActive
                    ? 'verdict-filter-btn px-2.5 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-purpleAccent text-background shadow-[0_0_12px_rgba(168,85,247,0.4)] transition-all cursor-pointer shrink-0'
                    : 'verdict-filter-btn px-2.5 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-purpleAccent/15 text-purple-300 border border-purpleAccent/40 hover:bg-purpleAccent/25 transition-all cursor-pointer shrink-0';
            } else {
                btn.className = isActive
                    ? 'verdict-filter-btn px-2.5 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-slate-300 text-background transition-all cursor-pointer shrink-0'
                    : 'verdict-filter-btn px-2.5 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-slate-500/15 text-slate-300 border border-white/15 hover:bg-slate-500/25 transition-all cursor-pointer shrink-0';
            }
        });
        const tonightBtn = document.getElementById('btn-playing-tonight-filter');
        const tonightCountEl = document.getElementById('playing-tonight-count');
        const slateCount = allTeams.filter(function (t) { return Boolean(getLiveSlateEntry(t.league, t.team_abbr, t.espn_id)); }).length;
        if (tonightCountEl) {
            tonightCountEl.textContent = String(slateCount);
            tonightCountEl.classList.toggle('hidden', slateCount === 0);
        }
        if (tonightBtn) {
            tonightBtn.setAttribute('aria-pressed', playingTonightOnly ? 'true' : 'false');
            tonightBtn.className = playingTonightOnly
                ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-black uppercase tracking-wider bg-neon text-background border border-neon shadow-[0_0_16px_rgba(57,255,20,0.38)] transition-all cursor-pointer shrink-0'
                : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-white/5 text-slate-300 hover:text-white border border-white/15 hover:border-neon/50 transition-all cursor-pointer shrink-0';
            const dot = document.getElementById('playing-tonight-dot');
            if (dot) {
                dot.className = playingTonightOnly
                    ? 'w-1.5 h-1.5 rounded-full bg-background animate-pulse'
                    : 'w-1.5 h-1.5 rounded-full bg-neon animate-pulse';
            }
        }

        const moversBtn = document.getElementById('btn-movers-flips-filter');
        const moversCountEl = document.getElementById('movers-flips-count');
        const nowMs = Date.now();
        const moversCount = allTeams.filter(function (t) { return isTeamMoverOrFlip(t, nowMs); }).length;
        if (moversCountEl) {
            moversCountEl.textContent = String(moversCount);
            moversCountEl.className = moversFlipsOnly
                ? 'px-1.5 py-0.2 rounded bg-background/20 text-background font-black text-[9px] tabular-nums'
                : 'px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 font-black text-[9px] tabular-nums';
        }
        if (moversBtn) {
            moversBtn.setAttribute('aria-pressed', moversFlipsOnly ? 'true' : 'false');
            moversBtn.className = moversFlipsOnly
                ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-black uppercase tracking-wider bg-amber-400 text-background border border-amber-300 shadow-[0_0_16px_rgba(245,158,11,0.4)] transition-all cursor-pointer shrink-0'
                : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-white/5 text-slate-300 hover:text-white border border-white/15 hover:border-amber-400/50 transition-all cursor-pointer shrink-0';
        }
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
        const compareQuotaBadge = document.getElementById('compare-ai-quota-badge');

        if (textEl) textEl.textContent = pillState.text;
        const badgeText = activeQuotaState.isOperator
            ? `⚡ OPERATOR • ${activeQuotaState.remaining} / ${activeQuotaState.limit} LEFT`
            : `⚡ FREE • ${activeQuotaState.remaining} / ${activeQuotaState.limit} LEFT`;
        const badgeCls = activeQuotaState.isOperator
            ? 'font-mono text-[10px] font-bold uppercase text-emerald-300'
            : (activeQuotaState.remaining === 0 ? 'font-mono text-[10px] font-bold uppercase text-redAccent' : 'font-mono text-[10px] font-bold uppercase text-amber-300');
        if (dossierQuotaBadge) {
            dossierQuotaBadge.textContent = badgeText;
            dossierQuotaBadge.className = badgeCls;
        }
        if (compareQuotaBadge) {
            compareQuotaBadge.textContent = badgeText;
            compareQuotaBadge.className = badgeCls;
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

        const openCompareModal = document.getElementById('front-office-compare-modal');
        if (openCompareModal && !openCompareModal.classList.contains('hidden')) {
            const cmpA = allTeams.find(function (t) { return t.team_abbr === compareAbbrA; });
            const cmpB = allTeams.find(function (t) { return t.team_abbr === compareAbbrB; });
            if (cmpA && cmpB) {
                renderComparatorSimulator(cmpA, cmpB, findLiveMatchupForPair(cmpA, cmpB));
            }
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

    if (typeof window !== 'undefined') {
        const prevDetectUserQuotaTier = typeof window.detectUserQuotaTier === 'function' ? window.detectUserQuotaTier : null;
        window.detectUserQuotaTier = function () {
            if (prevDetectUserQuotaTier) {
                try { prevDetectUserQuotaTier(); } catch (e) {}
            }
            return detectNbaQuotaTier();
        };
    }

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

    function parseFrontOfficeDeepLinkParams(searchInput, hashInput) {
        try {
            let params;
            if (searchInput && typeof searchInput.get === 'function') {
                params = searchInput;
            } else {
                const raw = String(searchInput || '').trim();
                params = new URLSearchParams(raw.startsWith('?') ? raw.slice(1) : raw);
            }
            const reqLeague = String(params.get('league') || '').trim().toLowerCase();
            const league = (reqLeague === 'nba' || reqLeague === 'nfl' || reqLeague === 'nhl' || reqLeague === 'ncaab')
                ? reqLeague
                : null;
            const rawTeam = String(params.get('team') || '').trim();
            const team = rawTeam ? rawTeam.toUpperCase() : null;
            const hashStr = String(hashInput || '').trim().toLowerCase();
            const tabStr = String(params.get('tab') || '').trim().toLowerCase();
            const isFrontOfficeRoute = hashStr === '#front-office' || tabStr === 'front-office' || Boolean(team);
            return {
                league: league,
                team: team,
                isFrontOfficeRoute: isFrontOfficeRoute
            };
        } catch (e) {
            return { league: null, team: null, isFrontOfficeRoute: false };
        }
    }

    function buildFrontOfficeDossierShareUrl(league, teamAbbr, baseOrigin) {
        const safeLeague = (league && LEAGUE_CONFIG[String(league).toLowerCase()])
            ? String(league).toLowerCase()
            : 'nba';
        const cleanTeam = String(teamAbbr || '').trim().toUpperCase();
        const origin = String(baseOrigin || 'https://terminalsoftware.online').replace(/\/+$/, '');
        return `${origin}/dashboard.html?league=${encodeURIComponent(safeLeague)}&team=${encodeURIComponent(cleanTeam)}#front-office`;
    }

    function syncFrontOfficeDossierUrl(league, teamAbbr) {
        try {
            if (typeof window === 'undefined' || !window.history || typeof window.history.replaceState !== 'function') return;
            if (!document.getElementById('view-front-office')) return;
            const url = new URL(window.location.href);
            if (teamAbbr) {
                const safeLeague = (league && LEAGUE_CONFIG[String(league).toLowerCase()])
                    ? String(league).toLowerCase()
                    : activeLeague;
                url.searchParams.set('league', safeLeague);
                url.searchParams.set('team', String(teamAbbr).trim().toUpperCase());
                url.hash = '#front-office';
            } else {
                url.searchParams.delete('team');
            }
            window.history.replaceState(null, '', url.pathname + (url.search || '') + (url.hash || ''));
        } catch (e) {}
    }

    function resolveDeepLinkTeamMatch(league, rawTeamQuery, teamsList) {
        const list = Array.isArray(teamsList) ? teamsList : [];
        const raw = String(rawTeamQuery || '').trim();
        if (!raw || list.length === 0) return null;
        const canonical = canonicalizeTeamAbbr(league, raw);
        const upperRaw = raw.toUpperCase();
        return (
            list.find(function (t) { return String(t.team_abbr || '').toUpperCase() === canonical; }) ||
            list.find(function (t) { return String(t.team_abbr || '').toUpperCase() === upperRaw; }) ||
            list.find(function (t) { return String(t.team_name || '').toLowerCase() === raw.toLowerCase(); }) ||
            null
        );
    }

    function resetDossierCopyBtnVisual(btn) {
        if (!btn) return;
        btn.textContent = '🔗 COPY LINK';
        btn.classList.remove('border-neon/60', 'text-neon', 'bg-neon/15');
        btn.classList.add('border-white/15', 'text-slate-300', 'bg-white/5');
    }

    function copyTeamDossierLink() {
        if (!selectedTeam) return;
        const league = selectedTeam.league || activeLeague || 'nba';
        const url = buildFrontOfficeDossierShareUrl(league, selectedTeam.team_abbr);
        const btn = document.getElementById('dossier-copy-link-btn');
        const showCopied = function () {
            if (!btn) return;
            if (dossierCopyFeedbackTimer) {
                clearTimeout(dossierCopyFeedbackTimer);
                dossierCopyFeedbackTimer = null;
            }
            btn.textContent = '✓ LINK COPIED';
            btn.classList.add('border-neon/60', 'text-neon', 'bg-neon/15');
            btn.classList.remove('border-white/15', 'text-slate-300', 'bg-white/5');
            dossierCopyFeedbackTimer = setTimeout(function () {
                resetDossierCopyBtnVisual(document.getElementById('dossier-copy-link-btn'));
                dossierCopyFeedbackTimer = null;
            }, 2000);
        };
        const fallbackCopy = function () {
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
            } catch (e) {}
            showCopied();
        };
        if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(url).then(showCopied).catch(fallbackCopy);
        } else {
            fallbackCopy();
        }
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
        const cfg = LEAGUE_CONFIG[team.league] || LEAGUE_CONFIG.nba;

        const modal = document.getElementById('nba-dossier-modal');
        const panel = document.getElementById('nba-dossier-panel');
        const badgeSlot = document.getElementById('dossier-badge-slot');
        const confSeedEl = document.getElementById('dossier-conf-seed');
        const seedDeltaEl = document.getElementById('dossier-seed-delta-pill');
        const verdictEl = document.getElementById('dossier-verdict-pill');
        const trajEl = document.getElementById('dossier-trajectory-pill');
        const nameEl = document.getElementById('dossier-team-name');
        const flipStripEl = document.getElementById('dossier-verdict-flip-strip');
        const dossierWlBtn = document.getElementById('dossier-watchlist-btn');
        if (dossierWlBtn) {
            syncFoStarButtonAppearance(dossierWlBtn, getFoWatchlistApi().isTeamWatched(team.league, team.team_abbr));
        }

        if (badgeSlot) badgeSlot.innerHTML = renderTeamBadge(team.team_abbr, 'lg', team.league, team.logo_url || team.team_logo, team.espn_id);
        if (confSeedEl) {
            if (team.league === 'nhl') {
                confSeedEl.textContent = team.division
                    ? `${team.conf_short || team.conference} #${team.seed} • ${team.division}`
                    : `${team.conf_short || team.conference} #${team.seed}`;
            } else if (team.league === 'ncaab') {
                const rankLabel = team.seed <= 25 ? `#${team.seed} AP` : (team.seed < 99 ? `BUBBLE #${team.seed}` : 'RV');
                confSeedEl.textContent = `${rankLabel} • ${team.conference}`;
            } else {
                confSeedEl.textContent = team.league === 'nfl' && team.division
                    ? `${team.conference} #${team.seed} • ${team.division}`
                    : `${team.conference} #${team.seed}`;
            }
        }
        if (seedDeltaEl) {
            const deltaHtml = getSeedDeltaPillHtml(team);
            if (deltaHtml) {
                seedDeltaEl.innerHTML = deltaHtml;
                seedDeltaEl.classList.remove('hidden');
            } else {
                seedDeltaEl.innerHTML = '';
                seedDeltaEl.classList.add('hidden');
            }
        }
        if (verdictEl) verdictEl.innerHTML = getVerdictBadgeHtml(team.verdict_tag);
        if (trajEl) trajEl.innerHTML = getTrajectoryHtml(team.trajectory);
        if (nameEl) nameEl.textContent = team.team_name;
        if (flipStripEl) {
            const stripHtml = getVerdictFlipDossierStripHtml(team);
            if (stripHtml) {
                flipStripEl.innerHTML = stripHtml;
                flipStripEl.classList.remove('hidden');
            } else {
                flipStripEl.innerHTML = '';
                flipStripEl.classList.add('hidden');
            }
        }
        const dossierFreshEl = document.getElementById('dossier-freshness-stamp');
        if (dossierFreshEl) {
            const rowIso = team.updated_at || team.created_at || null;
            if (rowIso && typeof window !== 'undefined' && typeof window.renderTelemetryFreshnessPillHtml === 'function') {
                dossierFreshEl.innerHTML = window.renderTelemetryFreshnessPillHtml(rowIso, 'dossier');
                dossierFreshEl.classList.remove('hidden');
            } else {
                dossierFreshEl.innerHTML = '';
                dossierFreshEl.classList.add('hidden');
            }
        }

        const headerStatsGrid = document.getElementById('dossier-header-stats-grid');
        const boxPoints = document.getElementById('dossier-box-points');
        const statPoints = document.getElementById('dossier-stat-points');
        const boxCol7 = document.getElementById('dossier-box-col7');

        const lblCol3 = document.getElementById('dossier-label-col3');
        const lblCol5 = document.getElementById('dossier-label-col5');
        const lblCol6 = document.getElementById('dossier-label-col6');
        const lblCol7 = document.getElementById('dossier-label-col7');

        const recEl = document.getElementById('dossier-stat-record');
        const seedEl = document.getElementById('dossier-stat-seed');
        const l10El = document.getElementById('dossier-stat-l10');
        const strkEl = document.getElementById('dossier-stat-streak');
        const offEl = document.getElementById('dossier-stat-off');
        const defEl = document.getElementById('dossier-stat-def');
        const netEl = document.getElementById('dossier-stat-net');

        if (recEl) recEl.textContent = team.record;
        if (seedEl) seedEl.textContent = team.league === 'ncaab' && team.seed >= 99 ? 'RV' : `#${team.seed}`;
        if (strkEl) strkEl.textContent = team.streak;

        if (team.league === 'nhl') {
            if (headerStatsGrid) headerStatsGrid.className = 'grid grid-cols-4 gap-2';
            if (boxPoints) boxPoints.classList.remove('hidden');
            if (statPoints) statPoints.textContent = String(team.points);
            if (boxCol7) boxCol7.className = 'bg-black/50 border border-white/10 rounded-xl p-2.5 text-center';

            if (lblCol3) lblCol3.textContent = 'L10';
            if (lblCol5) lblCol5.textContent = 'GF/G';
            if (lblCol6) lblCol6.textContent = 'GA/G';
            if (lblCol7) lblCol7.textContent = 'GOAL DIFF';

            if (recEl) recEl.classList.add('whitespace-nowrap');
            if (l10El) {
                l10El.textContent = team.last_10;
                l10El.classList.add('whitespace-nowrap');
            }
            if (offEl) offEl.textContent = team.gf_per_game.toFixed(2);
            if (defEl) defEl.textContent = team.ga_per_game.toFixed(2);
            if (netEl) {
                const gdNum = Math.round(team.goal_diff || 0);
                const gdStr = (gdNum >= 0 ? '+' : '') + String(gdNum);
                netEl.textContent = gdStr;
                netEl.className = 'font-mono font-black text-xs sm:text-sm tabular-nums mt-0.5 ' + (gdNum >= 15 ? 'text-neon' : (gdNum >= 0 ? 'text-emerald-300' : 'text-rose-400'));
            }
        } else if (team.league === 'nfl') {
            if (headerStatsGrid) headerStatsGrid.className = 'grid grid-cols-4 sm:grid-cols-7 gap-2';
            if (boxPoints) boxPoints.classList.add('hidden');
            if (boxCol7) boxCol7.className = 'col-span-2 sm:col-span-1 bg-black/50 border border-white/10 rounded-xl p-2.5 text-center';

            if (lblCol3) lblCol3.textContent = 'DIV';
            if (lblCol5) lblCol5.textContent = 'PPG';
            if (lblCol6) lblCol6.textContent = 'OPP PPG';
            if (lblCol7) lblCol7.textContent = 'PT DIFF';

            if (l10El) l10El.textContent = team.division_record;
            if (offEl) offEl.textContent = team.ppg.toFixed(1);
            if (defEl) defEl.textContent = team.opp_ppg.toFixed(1);
            if (netEl) {
                const diffNum = Math.round(team.point_diff || 0);
                const diffStr = (diffNum >= 0 ? '+' : '') + String(diffNum);
                netEl.textContent = diffStr;
                netEl.className = 'font-mono font-black text-xs sm:text-sm tabular-nums mt-0.5 ' + (diffNum >= 40 ? 'text-neon' : (diffNum >= 0 ? 'text-emerald-300' : 'text-rose-400'));
            }
        } else if (team.league === 'ncaab') {
            if (headerStatsGrid) headerStatsGrid.className = 'grid grid-cols-4 sm:grid-cols-7 gap-2';
            if (boxPoints) boxPoints.classList.add('hidden');
            if (boxCol7) boxCol7.className = 'col-span-2 sm:col-span-1 bg-black/50 border border-white/10 rounded-xl p-2.5 text-center';

            if (lblCol3) lblCol3.textContent = 'L10';
            if (lblCol5) lblCol5.textContent = 'PPG';
            if (lblCol6) lblCol6.textContent = 'OPP PPG';
            if (lblCol7) lblCol7.textContent = 'MARGIN';

            if (l10El) l10El.textContent = team.l10;
            if (offEl) offEl.textContent = team.off_rating.toFixed(1);
            if (defEl) defEl.textContent = team.def_rating.toFixed(1);
            if (netEl) {
                const marginStr = (team.net_rating >= 0 ? '+' : '') + team.net_rating.toFixed(1);
                netEl.textContent = marginStr;
                netEl.className = 'font-mono font-black text-xs sm:text-sm tabular-nums mt-0.5 ' + (team.net_rating >= 12 ? 'text-neon' : (team.net_rating >= 0 ? 'text-emerald-300' : 'text-rose-400'));
            }
        } else {
            if (headerStatsGrid) headerStatsGrid.className = 'grid grid-cols-4 sm:grid-cols-7 gap-2';
            if (boxPoints) boxPoints.classList.add('hidden');
            if (boxCol7) boxCol7.className = 'col-span-2 sm:col-span-1 bg-black/50 border border-white/10 rounded-xl p-2.5 text-center';

            if (lblCol3) lblCol3.textContent = 'L10';
            if (lblCol5) lblCol5.textContent = 'OFF';
            if (lblCol6) lblCol6.textContent = 'DEF';
            if (lblCol7) lblCol7.textContent = 'NET';

            if (l10El) l10El.textContent = team.l10;
            if (offEl) offEl.textContent = team.off_rating.toFixed(1);
            if (defEl) defEl.textContent = team.def_rating.toFixed(1);
            if (netEl) {
                const netStr = (team.net_rating >= 0 ? '+' : '') + team.net_rating.toFixed(1);
                netEl.textContent = netStr;
                netEl.className = 'font-mono font-black text-xs sm:text-sm tabular-nums mt-0.5 ' + (team.net_rating >= 4 ? 'text-neon' : (team.net_rating >= 0 ? 'text-emerald-300' : 'text-rose-400'));
            }
        }

        const baseEl = document.getElementById('dossier-baseline-summary');
        const teamLabelEl = document.getElementById('dossier-ai-team-label');
        const aiMetricsEl = document.getElementById('dossier-ai-metrics-label');
        const leadersSubEl = document.getElementById('dossier-leaders-subtitle');
        const paywallCopyEl = document.getElementById('dossier-paywall-copy');

        if (baseEl) baseEl.textContent = team.baseline_summary;
        if (teamLabelEl) teamLabelEl.textContent = `${team.team_name} (${team.team_abbr})`;
        if (aiMetricsEl) aiMetricsEl.textContent = cfg.aiMetricsLabel;
        if (leadersSubEl) leadersSubEl.textContent = cfg.leadersSubtitle;
        if (paywallCopyEl) paywallCopyEl.textContent = cfg.paywallCopy;

        const parsedKm = parseKeyMetricsData(team);
        renderDossierLeaders(parsedKm.leaders, team.league, team.team_abbr);
        renderDossierSplits(parsedKm.splits, team.league);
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
        if (dossierCopyFeedbackTimer) {
            clearTimeout(dossierCopyFeedbackTimer);
            dossierCopyFeedbackTimer = null;
        }
        resetDossierCopyBtnVisual(document.getElementById('dossier-copy-link-btn'));
        renderDossierOutlookSection(team);
        updateQuotaUI();
        syncFrontOfficeDossierUrl(team.league || activeLeague, team.team_abbr);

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
        selectedTeam = null;
        syncFrontOfficeDossierUrl(null, null);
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
        const injuriesLine = parsedKm.injuries.length
            ? parsedKm.injuries.map(function (i) { return `${i.player} [${i.status}]${i.detail ? ' - ' + i.detail : ''}`; }).join('; ')
            : 'No major rotation injuries reported';
        const storylinesLine = parsedKm.storylines.length
            ? parsedKm.storylines.map(function (s) { return `- ${s}`; }).join('\n')
            : '- Quantitative efficiency model active';

        if (team.league === 'nhl') {
            const gdStr = (team.goal_diff >= 0 ? '+' : '') + Math.round(team.goal_diff || 0);
            const leadersLine =
                `Points: ${parsedKm.leaders.pts.name} (${parsedKm.leaders.pts.value}) | ` +
                `Goals: ${parsedKm.leaders.goals.name} (${parsedKm.leaders.goals.value}) | ` +
                `Goaltending: ${parsedKm.leaders.goalie.name} (${parsedKm.leaders.goalie.value})`;
            const splitsLine =
                `GF/G ${parsedKm.splits.gf_per_game} | GA/G ${parsedKm.splits.ga_per_game} | GOAL DIFF ${gdStr} | ` +
                `POINT % ${parsedKm.splits.point_pct} | GF ${parsedKm.splits.goals_for} | GA ${parsedKm.splits.goals_against} | ` +
                `HOME ${parsedKm.splits.home_record} | AWAY ${parsedKm.splits.away_record}`;

            return (
                `[NHL QUANT FRONT OFFICE CONTEXT]\n` +
                `Team: ${team.team_name} (${team.team_abbr})\n` +
                `Standing: ${team.conference} #${team.seed}${team.division ? ' (' + team.division + ')' : ''} | Record: ${team.record} (${team.points} PTS) | L10: ${team.last_10} | Streak: ${team.streak}\n` +
                `Scoring & Differential: GF/G ${team.gf_per_game.toFixed(2)} | GA/G ${team.ga_per_game.toFixed(2)} | GOAL DIFF ${gdStr} (GF ${team.goals_for} / GA ${team.goals_against})\n` +
                `Model Verdict: ${team.verdict_tag} (${team.trajectory})\n` +
                `Baseline Summary: ${team.baseline_summary}\n` +
                `Team Leaders: ${leadersLine}\n` +
                `Efficiency Splits: ${splitsLine}\n` +
                `Active Injury Watch: ${injuriesLine}\n` +
                `Morale, Chemistry & Storylines:\n${storylinesLine}\n\n` +
                `User Question: ${userQuestion}`
            );
        }

        if (team.league === 'nfl') {
            const diffStr = (team.point_diff >= 0 ? '+' : '') + Math.round(team.point_diff || 0);
            const leadersLine =
                `Passing: ${parsedKm.leaders.pass.name} (${parsedKm.leaders.pass.value}) | ` +
                `Rushing: ${parsedKm.leaders.rush.name} (${parsedKm.leaders.rush.value}) | ` +
                `Receiving: ${parsedKm.leaders.rec.name} (${parsedKm.leaders.rec.value})`;
            const splitsLine =
                `PPG ${parsedKm.splits.ppg} | OPP PPG ${parsedKm.splits.opp_ppg} | PT DIFF ${diffStr} | ` +
                `PTS FOR ${parsedKm.splits.points_for} | PTS AGN ${parsedKm.splits.points_against} | ` +
                `DIV ${parsedKm.splits.div_record} | HOME ${parsedKm.splits.home_record} | AWAY ${parsedKm.splits.away_record}`;

            return (
                `[NFL QUANT FRONT OFFICE CONTEXT]\n` +
                `Team: ${team.team_name} (${team.team_abbr})\n` +
                `Standing: ${team.conference} #${team.seed}${team.division ? ' (' + team.division + ')' : ''} | Record: ${team.record} | DIV REC: ${team.division_record} | Streak: ${team.streak}\n` +
                `Scoring & Differential: PPG ${team.ppg.toFixed(1)} | OPP PPG ${team.opp_ppg.toFixed(1)} | PT DIFF ${diffStr} (PF ${team.points_for} / PA ${team.points_against})\n` +
                `Model Verdict: ${team.verdict_tag} (${team.trajectory})\n` +
                `Baseline Summary: ${team.baseline_summary}\n` +
                `Team Leaders: ${leadersLine}\n` +
                `Efficiency Splits: ${splitsLine}\n` +
                `Active Injury Watch: ${injuriesLine}\n` +
                `Morale, Chemistry & Storylines:\n${storylinesLine}\n\n` +
                `User Question: ${userQuestion}`
            );
        }

        if (team.league === 'ncaab') {
            const marginStr = (team.net_rating >= 0 ? '+' : '') + team.net_rating.toFixed(1);
            const rankStr = team.seed <= 25 ? `#${team.seed} AP` : `Bubble #${team.seed}`;
            const leadersLine =
                `Scoring: ${parsedKm.leaders.pts.name} (${parsedKm.leaders.pts.value}) | ` +
                `Rebounds: ${parsedKm.leaders.reb.name} (${parsedKm.leaders.reb.value}) | ` +
                `Assists: ${parsedKm.leaders.ast.name} (${parsedKm.leaders.ast.value})`;
            const splitsLine =
                `PPG ${parsedKm.splits.ppg} | OPP PPG ${parsedKm.splits.opp_ppg} | MARGIN ${marginStr} | ` +
                `AP PTS ${parsedKm.splits.ap_points} | HOME ${parsedKm.splits.home_record} | AWAY ${parsedKm.splits.away_record}`;

            return (
                `[NCAAB QUANT FRONT OFFICE CONTEXT]\n` +
                `Team: ${team.team_name} (${team.team_abbr})\n` +
                `Rank & Conference: ${rankStr} • ${team.conference} (${team.division || 'AP TOP 25'}) | Record: ${team.record} | L10: ${team.l10} | Streak: ${team.streak}\n` +
                `Scoring & Margin: PPG ${team.off_rating.toFixed(1)} / OPP PPG ${team.def_rating.toFixed(1)} / MARGIN ${marginStr}\n` +
                `Model Verdict: ${team.verdict_tag} (${team.trajectory})\n` +
                `Baseline Summary: ${team.baseline_summary}\n` +
                `Team Leaders: ${leadersLine}\n` +
                `Efficiency Splits: ${splitsLine}\n` +
                `Active Injury Watch: ${injuriesLine}\n` +
                `Tournament Resume & Storylines:\n${storylinesLine}\n\n` +
                `User Question: ${userQuestion}`
            );
        }

        const leadersLine =
            `Scoring: ${parsedKm.leaders.pts.name} (${parsedKm.leaders.pts.value}) | ` +
            `Rebounds: ${parsedKm.leaders.reb.name} (${parsedKm.leaders.reb.value}) | ` +
            `Assists: ${parsedKm.leaders.ast.name} (${parsedKm.leaders.ast.value})`;
        const splitsLine =
            `OFF ${parsedKm.splits.off_rtg} | DEF ${parsedKm.splits.def_rtg} | NET ${parsedKm.splits.net_rtg} | ` +
            `PACE ${parsedKm.splits.pace} | PPG ${parsedKm.splits.ppg} | OPP PPG ${parsedKm.splits.opp_ppg} | ` +
            `HOME ${parsedKm.splits.home_record} | AWAY ${parsedKm.splits.away_record}`;

        return (
            `[NBA QUANT FRONT OFFICE CONTEXT]\n` +
            `Team: ${team.team_name} (${team.team_abbr})\n` +
            `Standing: ${team.conference} #${team.seed} | Record: ${team.record} | L10: ${team.l10} | Streak: ${team.streak}\n` +
            `Efficiency: OFF ${team.off_rating.toFixed(1)} / DEF ${team.def_rating.toFixed(1)} / NET ${(team.net_rating >= 0 ? '+' : '') + team.net_rating.toFixed(1)}\n` +
            `Model Verdict: ${team.verdict_tag} (${team.trajectory})\n` +
            `Baseline Summary: ${team.baseline_summary}\n` +
            `Team Leaders: ${leadersLine}\n` +
            `Efficiency Splits: ${splitsLine}\n` +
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
    // HEAD-TO-HEAD MATCHUP COMPARATOR & LIVE SLATE CROSS-LINKING
    // ============================================================
    function parseRecordWinPct(recStr) {
        const parts = String(recStr || '').trim().split('-').map(function (p) { return parseFloat(p); });
        if (parts.length < 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) return null;
        const w = parts[0];
        const l = parts[1];
        const otl = parts.length >= 3 && Number.isFinite(parts[2]) ? parts[2] : 0;
        const gp = w + l + otl;
        if (gp <= 0) return null;
        return (w + 0.5 * otl) / gp;
    }

    function parseStreakNumeric(str) {
        const m = String(str || '').trim().toUpperCase().match(/^([WL])(\d+)$/);
        if (!m) return null;
        const num = parseInt(m[2], 10);
        return m[1] === 'W' ? num : -num;
    }

    function pickStatWinner(numA, numB, higherIsBetter) {
        if (!Number.isFinite(numA) || !Number.isFinite(numB)) return 'tie';
        if (Math.abs(numA - numB) < 0.0001) return 'tie';
        if (higherIsBetter) return numA > numB ? 'A' : 'B';
        return numA < numB ? 'A' : 'B';
    }

    function buildComparatorStatRows(teamA, teamB) {
        if (!teamA || !teamB) return [];
        const lg = teamA.league || 'nba';
        const kmA = parseKeyMetricsData(teamA);
        const kmB = parseKeyMetricsData(teamB);

        if (lg === 'nhl') {
            return [
                {
                    label: 'POINTS',
                    valA: String(teamA.points ?? '—'),
                    valB: String(teamB.points ?? '—'),
                    winner: pickStatWinner(Number(teamA.points), Number(teamB.points), true)
                },
                {
                    label: 'GF/G',
                    valA: Number.isFinite(teamA.gf_per_game) ? teamA.gf_per_game.toFixed(2) : '—',
                    valB: Number.isFinite(teamB.gf_per_game) ? teamB.gf_per_game.toFixed(2) : '—',
                    winner: pickStatWinner(teamA.gf_per_game, teamB.gf_per_game, true)
                },
                {
                    label: 'GA/G',
                    valA: Number.isFinite(teamA.ga_per_game) ? teamA.ga_per_game.toFixed(2) : '—',
                    valB: Number.isFinite(teamB.ga_per_game) ? teamB.ga_per_game.toFixed(2) : '—',
                    winner: pickStatWinner(teamA.ga_per_game, teamB.ga_per_game, false)
                },
                {
                    label: 'GOAL DIFF',
                    valA: (teamA.goal_diff >= 0 ? '+' : '') + Math.round(teamA.goal_diff || 0),
                    valB: (teamB.goal_diff >= 0 ? '+' : '') + Math.round(teamB.goal_diff || 0),
                    winner: pickStatWinner(teamA.goal_diff, teamB.goal_diff, true)
                },
                {
                    label: 'L10',
                    valA: teamA.last_10 || '—',
                    valB: teamB.last_10 || '—',
                    winner: pickStatWinner(parseRecordWinPct(teamA.last_10), parseRecordWinPct(teamB.last_10), true)
                }
            ];
        }

        if (lg === 'nfl') {
            return [
                {
                    label: 'PPG',
                    valA: Number.isFinite(teamA.ppg) ? teamA.ppg.toFixed(1) : '—',
                    valB: Number.isFinite(teamB.ppg) ? teamB.ppg.toFixed(1) : '—',
                    winner: pickStatWinner(teamA.ppg, teamB.ppg, true)
                },
                {
                    label: 'OPP PPG',
                    valA: Number.isFinite(teamA.opp_ppg) ? teamA.opp_ppg.toFixed(1) : '—',
                    valB: Number.isFinite(teamB.opp_ppg) ? teamB.opp_ppg.toFixed(1) : '—',
                    winner: pickStatWinner(teamA.opp_ppg, teamB.opp_ppg, false)
                },
                {
                    label: 'PT DIFF',
                    valA: (teamA.point_diff >= 0 ? '+' : '') + Math.round(teamA.point_diff || 0),
                    valB: (teamB.point_diff >= 0 ? '+' : '') + Math.round(teamB.point_diff || 0),
                    winner: pickStatWinner(teamA.point_diff, teamB.point_diff, true)
                },
                {
                    label: 'DIV REC',
                    valA: teamA.division_record || '—',
                    valB: teamB.division_record || '—',
                    winner: pickStatWinner(parseRecordWinPct(teamA.division_record), parseRecordWinPct(teamB.division_record), true)
                },
                {
                    label: 'STREAK',
                    valA: teamA.streak || '—',
                    valB: teamB.streak || '—',
                    winner: pickStatWinner(parseStreakNumeric(teamA.streak), parseStreakNumeric(teamB.streak), true)
                }
            ];
        }

        if (lg === 'ncaab') {
            return [
                {
                    label: 'PPG',
                    valA: Number.isFinite(teamA.off_rating) ? teamA.off_rating.toFixed(1) : '—',
                    valB: Number.isFinite(teamB.off_rating) ? teamB.off_rating.toFixed(1) : '—',
                    winner: pickStatWinner(teamA.off_rating, teamB.off_rating, true)
                },
                {
                    label: 'OPP PPG',
                    valA: Number.isFinite(teamA.def_rating) ? teamA.def_rating.toFixed(1) : '—',
                    valB: Number.isFinite(teamB.def_rating) ? teamB.def_rating.toFixed(1) : '—',
                    winner: pickStatWinner(teamA.def_rating, teamB.def_rating, false)
                },
                {
                    label: 'MARGIN',
                    valA: (teamA.net_rating >= 0 ? '+' : '') + teamA.net_rating.toFixed(1),
                    valB: (teamB.net_rating >= 0 ? '+' : '') + teamB.net_rating.toFixed(1),
                    winner: pickStatWinner(teamA.net_rating, teamB.net_rating, true)
                },
                {
                    label: 'WIN %',
                    valA: Number.isFinite(teamA.win_pct) ? `${(teamA.win_pct * 100).toFixed(1)}%` : '—',
                    valB: Number.isFinite(teamB.win_pct) ? `${(teamB.win_pct * 100).toFixed(1)}%` : '—',
                    winner: pickStatWinner(teamA.win_pct, teamB.win_pct, true)
                },
                {
                    label: 'L10',
                    valA: teamA.l10 || '—',
                    valB: teamB.l10 || '—',
                    winner: pickStatWinner(parseRecordWinPct(teamA.l10), parseRecordWinPct(teamB.l10), true)
                }
            ];
        }

        const ppgA = parseFloat(kmA.splits.ppg);
        const ppgB = parseFloat(kmB.splits.ppg);
        const oppA = parseFloat(kmA.splits.opp_ppg);
        const oppB = parseFloat(kmB.splits.opp_ppg);

        return [
            {
                label: 'OFF RTG',
                valA: teamA.off_rating.toFixed(1),
                valB: teamB.off_rating.toFixed(1),
                winner: pickStatWinner(teamA.off_rating, teamB.off_rating, true)
            },
            {
                label: 'DEF RTG',
                valA: teamA.def_rating.toFixed(1),
                valB: teamB.def_rating.toFixed(1),
                winner: pickStatWinner(teamA.def_rating, teamB.def_rating, false)
            },
            {
                label: 'NET RTG',
                valA: (teamA.net_rating >= 0 ? '+' : '') + teamA.net_rating.toFixed(1),
                valB: (teamB.net_rating >= 0 ? '+' : '') + teamB.net_rating.toFixed(1),
                winner: pickStatWinner(teamA.net_rating, teamB.net_rating, true)
            },
            {
                label: 'PPG',
                valA: kmA.splits.ppg,
                valB: kmB.splits.ppg,
                winner: pickStatWinner(ppgA, ppgB, true)
            },
            {
                label: 'OPP PPG',
                valA: kmA.splits.opp_ppg,
                valB: kmB.splits.opp_ppg,
                winner: pickStatWinner(oppA, oppB, false)
            },
            {
                label: 'L10',
                valA: teamA.l10 || '—',
                valB: teamB.l10 || '—',
                winner: pickStatWinner(parseRecordWinPct(teamA.l10), parseRecordWinPct(teamB.l10), true)
            }
        ];
    }

    function findLiveMatchupForPair(teamA, teamB) {
        if (!teamA || !teamB) return null;
        const lg = teamA.league || activeLeague;
        const sA = getLiveSlateEntry(lg, teamA.team_abbr, teamA.espn_id);
        const aMatchesB = sA && (
            (sA.opponentEspnId && teamB.espn_id && String(sA.opponentEspnId) === String(teamB.espn_id)) ||
            canonicalizeTeamAbbr(lg, sA.opponentAbbr) === teamB.team_abbr
        );
        if (aMatchesB) {
            return {
                isLive: Boolean(sA.isLive),
                statusText: sA.statusText || (sA.isLive ? 'LIVE' : 'TONIGHT'),
                isTeamAHome: Boolean(sA.isHome),
                spread: sA.spread || null,
                total: sA.total !== null && sA.total !== undefined ? sA.total : null,
                moneylineA: sA.moneyline || null,
                moneylineB: sA.opponentMoneyline || null
            };
        }
        const sB = getLiveSlateEntry(lg, teamB.team_abbr, teamB.espn_id);
        const bMatchesA = sB && (
            (sB.opponentEspnId && teamA.espn_id && String(sB.opponentEspnId) === String(teamA.espn_id)) ||
            canonicalizeTeamAbbr(lg, sB.opponentAbbr) === teamA.team_abbr
        );
        if (bMatchesA) {
            return {
                isLive: Boolean(sB.isLive),
                statusText: sB.statusText || (sB.isLive ? 'LIVE' : 'TONIGHT'),
                isTeamAHome: !sB.isHome,
                spread: sB.spread || null,
                total: sB.total !== null && sB.total !== undefined ? sB.total : null,
                moneylineA: sB.opponentMoneyline || null,
                moneylineB: sB.moneyline || null
            };
        }
        return null;
    }

    function formatLeadersSummaryForPrompt(team) {
        const km = parseKeyMetricsData(team);
        if (team.league === 'nhl') {
            return `PTS: ${km.leaders.pts.name} (${km.leaders.pts.value}), G: ${km.leaders.goals.name} (${km.leaders.goals.value}), G: ${km.leaders.goalie.name} (${km.leaders.goalie.value})`;
        }
        if (team.league === 'nfl') {
            return `PASS: ${km.leaders.pass.name} (${km.leaders.pass.value}), RUSH: ${km.leaders.rush.name} (${km.leaders.rush.value}), REC: ${km.leaders.rec.name} (${km.leaders.rec.value})`;
        }
        return `PTS: ${km.leaders.pts.name} (${km.leaders.pts.value}), REB: ${km.leaders.reb.name} (${km.leaders.reb.value}), AST: ${km.leaders.ast.name} (${km.leaders.ast.value})`;
    }

    function formatTeamBlockForMatchupPrompt(team, label) {
        const km = parseKeyMetricsData(team);
        const injLine = km.injuries.length
            ? km.injuries.map(function (i) { return `${i.player} [${i.status}]${i.detail ? ' - ' + i.detail : ''}`; }).join('; ')
            : 'No major rotation injuries reported';
        const storyLine = km.storylines.length ? km.storylines.join(' | ') : team.baseline_summary;

        let metricLine = '';
        if (team.league === 'nhl') {
            const gdStr = (team.goal_diff >= 0 ? '+' : '') + Math.round(team.goal_diff || 0);
            metricLine = `PTS ${team.points} | GF/G ${team.gf_per_game.toFixed(2)} | GA/G ${team.ga_per_game.toFixed(2)} | GOAL DIFF ${gdStr} | L10 ${team.last_10} | STRK ${team.streak}`;
        } else if (team.league === 'nfl') {
            const diffStr = (team.point_diff >= 0 ? '+' : '') + Math.round(team.point_diff || 0);
            metricLine = `PPG ${team.ppg.toFixed(1)} | OPP PPG ${team.opp_ppg.toFixed(1)} | PT DIFF ${diffStr} | DIV ${team.division_record} | STRK ${team.streak}`;
        } else if (team.league === 'ncaab') {
            const marginStr = (team.net_rating >= 0 ? '+' : '') + team.net_rating.toFixed(1);
            metricLine = `PPG ${team.off_rating.toFixed(1)} | OPP PPG ${team.def_rating.toFixed(1)} | MARGIN ${marginStr} | L10 ${team.l10} | STRK ${team.streak}`;
        } else {
            const netStr = (team.net_rating >= 0 ? '+' : '') + team.net_rating.toFixed(1);
            metricLine = `OFF ${team.off_rating.toFixed(1)} | DEF ${team.def_rating.toFixed(1)} | NET ${netStr} | L10 ${team.l10} | STRK ${team.streak}`;
        }

        return (
            `[${label}] ${team.team_name} (${team.team_abbr}) — ${team.conference} #${team.seed} | Record: ${team.record}\n` +
            `Metrics: ${metricLine}\n` +
            `Verdict: ${team.verdict_tag} (${team.trajectory}) | Summary: ${team.baseline_summary}\n` +
            `Leaders: ${formatLeadersSummaryForPrompt(team)}\n` +
            `Injuries: ${injLine}\n` +
            `Storylines: ${storyLine}`
        );
    }

    function buildMatchupContextPrompt(teamA, teamB, liveMatchup, userQuestion) {
        const lgLabel = String(teamA.league || 'nba').toUpperCase();
        const oddsBlock = liveMatchup
            ? `\n[LIVE MARKET ODDS] Status: ${liveMatchup.statusText} | Matchup: ${liveMatchup.isTeamAHome ? `${teamB.team_abbr} @ ${teamA.team_abbr}` : `${teamA.team_abbr} @ ${teamB.team_abbr}`} | Spread: ${liveMatchup.spread || 'N/A'} | Total O/U: ${liveMatchup.total !== null ? liveMatchup.total : 'N/A'} | ML: ${teamA.team_abbr} ${liveMatchup.moneylineA || 'N/A'} / ${teamB.team_abbr} ${liveMatchup.moneylineB || 'N/A'}\n`
            : '';

        return (
            `[${lgLabel} HEAD-TO-HEAD FRONT OFFICE MATCHUP CONTEXT]\n` +
            formatTeamBlockForMatchupPrompt(teamA, 'TEAM A') + '\n\n' +
            formatTeamBlockForMatchupPrompt(teamB, 'TEAM B') + '\n' +
            oddsBlock +
            `\nUser Question: ${userQuestion}`
        );
    }

    function ensureCompareModalContainer() {
        if (typeof document === 'undefined') return null;
        let modal = document.getElementById('front-office-compare-modal');
        if (modal) return modal;

        modal = document.createElement('div');
        modal.id = 'front-office-compare-modal';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('aria-label', 'Head-to-Head Matchup Comparator');
        modal.className = 'hidden fixed inset-0 z-[960] bg-black/85 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-5 opacity-0 transition-opacity duration-200 overflow-y-auto';

        modal.innerHTML =
            '<div id="compare-modal-panel" class="w-full max-w-4xl my-auto max-h-[92vh] overflow-y-auto custom-scrollbar rounded-3xl bg-studio/95 border border-purpleAccent/40 shadow-[0_0_65px_rgba(2,6,23,0.95),0_0_38px_rgba(168,85,247,0.22)] flex flex-col">' +
                '<!-- Modal Header -->' +
                '<div class="sticky top-0 z-20 bg-black/85 backdrop-blur-xl border-b border-white/10 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">' +
                    '<div class="flex items-center gap-2.5 min-w-0">' +
                        '<span class="px-2 py-0.5 rounded-full bg-purpleAccent/20 border border-purpleAccent/50 font-mono text-[10px] font-black uppercase tracking-widest text-purple-300 shrink-0">&#9876;&#65039; H2H</span>' +
                        '<h2 id="compare-modal-title" class="font-impact text-lg sm:text-2xl font-black uppercase tracking-wide text-white truncate">HEAD-TO-HEAD MATCHUP COMPARATOR</h2>' +
                    '</div>' +
                    '<button type="button" id="close-compare-modal-btn" aria-label="Close Matchup Comparator" class="shrink-0 w-8 h-8 rounded-xl bg-white/5 hover:bg-white/15 border border-white/15 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer font-mono text-sm font-bold">&#10005;</button>' +
                '</div>' +

                '<div class="p-4 sm:p-6 space-y-5">' +
                    '<!-- 1. Team Selector Header + Swap -->' +
                    '<div class="bg-black/50 border border-white/10 rounded-2xl p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-11 gap-2.5 items-center">' +
                        '<div class="sm:col-span-5">' +
                            '<label for="compare-select-a" class="block font-mono text-[9px] uppercase tracking-widest text-cyanAccent mb-1">TEAM A (AWAY / CHALLENGER)</label>' +
                            '<select id="compare-select-a" class="w-full bg-studio border border-white/15 focus:border-cyanAccent rounded-xl px-3 py-2 font-mono text-xs sm:text-sm text-white focus:outline-none cursor-pointer"></select>' +
                        '</div>' +
                        '<div class="sm:col-span-1 flex justify-center pt-1 sm:pt-4">' +
                            '<button type="button" id="compare-swap-btn" title="Swap Teams" class="px-3 py-2 rounded-xl bg-white/5 hover:bg-cyanAccent/20 border border-white/15 hover:border-cyanAccent/50 text-slate-200 hover:text-cyanAccent font-mono text-xs font-black transition-all cursor-pointer">&#8644; SWAP</button>' +
                        '</div>' +
                        '<div class="sm:col-span-5">' +
                            '<label for="compare-select-b" class="block font-mono text-[9px] uppercase tracking-widest text-neon mb-1">TEAM B (HOME / BENCHMARK)</label>' +
                            '<select id="compare-select-b" class="w-full bg-studio border border-white/15 focus:border-neon rounded-xl px-3 py-2 font-mono text-xs sm:text-sm text-white focus:outline-none cursor-pointer"></select>' +
                        '</div>' +
                    '</div>' +

                    '<!-- 2. Conditional Live Odds Banner -->' +
                    '<div id="compare-live-odds-banner" class="hidden rounded-2xl border border-neon/45 bg-gradient-to-r from-neon/10 via-cyanAccent/10 to-purpleAccent/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-[0_0_22px_rgba(57,255,20,0.14)]"></div>' +

                    '<!-- 3. Side-by-Side Quant Tale of the Tape -->' +
                    '<div id="compare-tale-of-tape" class="space-y-4"></div>' +

                    '<!-- 3A. Player Prop Cheat Sheet & 1-Click PNG Export -->' +
                    '<div id="compare-cheat-sheet-slot"></div>' +

                    '<!-- 3A-2. Top Matchup Edges Rank-Gap Engine -->' +
                    '<div id="compare-matchup-edges-slot"></div>' +

                    '<!-- 3B. Quant Matchup Simulator -->' +
                    '<div id="compare-simulator-slot"></div>' +

                    '<!-- 4. 1-Click Terminal AI Matchup Breakdown -->' +
                    '<div class="bg-black/60 border border-cyanAccent/35 rounded-2xl p-4 sm:p-5 space-y-3 shadow-[0_0_28px_rgba(6,182,212,0.14)]">' +
                        '<div class="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">' +
                            '<div class="flex items-center gap-2">' +
                                '<span class="w-2 h-2 rounded-full bg-neon animate-pulse"></span>' +
                                '<h3 class="font-heading font-extrabold text-xs uppercase tracking-widest text-white">TERMINAL AI // MATCHUP SYNTHESIS</h3>' +
                            '</div>' +
                            '<span id="compare-ai-quota-badge" class="font-mono text-[10px] font-bold uppercase text-amber-300">⚡ FREE • 3 / 3 LEFT</span>' +
                        '</div>' +

                        '<button type="button" id="compare-ai-breakdown-btn" class="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-cyanAccent via-emerald-400 to-neon hover:brightness-110 text-background font-heading font-black text-xs sm:text-sm uppercase tracking-wider shadow-[0_0_24px_rgba(6,182,212,0.35)] transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">' +
                            '<span>&#9889; BREAK DOWN MATCHUP WITH TERMINAL AI</span>' +
                        '</button>' +

                        '<div class="flex flex-wrap gap-2">' +
                            '<button type="button" data-compare-chip="Who has the biggest statistical edge?" class="compare-chip-btn px-3 py-1.5 rounded-xl bg-white/5 hover:bg-cyanAccent/15 border border-white/15 hover:border-cyanAccent/50 font-mono text-[11px] text-slate-200 hover:text-cyanAccent transition-all cursor-pointer">Who has the biggest statistical edge?</button>' +
                            '<button type="button" data-compare-chip="How do injuries swing this matchup?" class="compare-chip-btn px-3 py-1.5 rounded-xl bg-white/5 hover:bg-neon/15 border border-white/15 hover:border-neon/50 font-mono text-[11px] text-slate-200 hover:text-neon transition-all cursor-pointer">How do injuries swing this matchup?</button>' +
                            '<button type="button" data-compare-chip="Buy or fade the favorite?" class="compare-chip-btn px-3 py-1.5 rounded-xl bg-white/5 hover:bg-brand/15 border border-white/15 hover:border-brand/50 font-mono text-[11px] text-slate-200 hover:text-brand transition-all cursor-pointer">Buy or fade the favorite?</button>' +
                        '</div>' +

                        '<div id="compare-ai-stream" class="hidden flex-col gap-3 max-h-80 overflow-y-auto custom-scrollbar pr-1 pt-2 border-t border-white/10"></div>' +

                        '<form id="compare-ai-form" class="flex items-center gap-2 bg-studio/80 border border-white/15 focus-within:border-cyanAccent rounded-xl p-1.5 transition-colors">' +
                            '<input type="text" id="compare-ai-input" autocomplete="off" placeholder="Ask follow-up about this head-to-head..." class="w-full bg-transparent text-white placeholder-slate-500 font-mono text-xs sm:text-sm px-2.5 py-2 focus:outline-none">' +
                            '<button type="submit" id="compare-ai-submit-btn" class="shrink-0 px-3.5 py-2 rounded-lg bg-gradient-to-r from-cyanAccent to-cyan-500 hover:from-cyan-400 hover:to-cyanAccent text-background font-heading font-black text-[11px] uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">ASK AI</button>' +
                        '</form>' +
                    '</div>' +
                '</div>' +
            '</div>';

        document.body.appendChild(modal);

        modal.addEventListener('click', function (e) {
            if (e.target === modal) closeMatchupComparator();
        });
        const closeBtn = document.getElementById('close-compare-modal-btn');
        if (closeBtn) closeBtn.addEventListener('click', closeMatchupComparator);

        const selA = document.getElementById('compare-select-a');
        const selB = document.getElementById('compare-select-b');
        const swapBtn = document.getElementById('compare-swap-btn');
        if (selA) {
            selA.addEventListener('change', function () {
                compareAbbrA = selA.value;
                renderComparatorContent();
            });
        }
        if (selB) {
            selB.addEventListener('change', function () {
                compareAbbrB = selB.value;
                renderComparatorContent();
            });
        }
        if (swapBtn) {
            swapBtn.addEventListener('click', function () {
                const tmp = compareAbbrA;
                compareAbbrA = compareAbbrB;
                compareAbbrB = tmp;
                if (selA) selA.value = compareAbbrA;
                if (selB) selB.value = compareAbbrB;
                renderComparatorContent();
            });
        }

        const breakdownBtn = document.getElementById('compare-ai-breakdown-btn');
        if (breakdownBtn) {
            breakdownBtn.addEventListener('click', function () {
                const tA = allTeams.find(function (t) { return t.team_abbr === compareAbbrA; });
                const tB = allTeams.find(function (t) { return t.team_abbr === compareAbbrB; });
                if (!tA || !tB) return;
                submitCompareAiQuery(`Provide a complete quantitative matchup breakdown comparing ${tA.team_name} vs ${tB.team_name}, highlighting the decisive statistical edges, injury impacts, and market value angle.`);
            });
        }

        modal.querySelectorAll('.compare-chip-btn').forEach(function (chip) {
            chip.addEventListener('click', function () {
                const q = chip.getAttribute('data-compare-chip');
                if (q) submitCompareAiQuery(q);
            });
        });

        const compareForm = document.getElementById('compare-ai-form');
        if (compareForm) {
            compareForm.addEventListener('submit', function (e) {
                e.preventDefault();
                const input = document.getElementById('compare-ai-input');
                if (input && input.value.trim()) {
                    submitCompareAiQuery(input.value.trim());
                }
            });
        }

        return modal;
    }

    function renderComparatorInjuriesHtml(injuries) {
        if (!injuries || injuries.length === 0) {
            return '<div class="px-2.5 py-2 rounded-lg bg-emerald-500/10 border border-emerald-400/35 text-emerald-300 font-mono text-[10px] font-bold uppercase tracking-wider">✓ No major injuries reported</div>';
        }
        return injuries.map(function (inj) {
            const st = inj.status;
            const isSevere = st === 'OUT' || st === 'DOUBTFUL' || st === 'IR' || st === 'PUP' || st === 'SUSP';
            const cls = isSevere
                ? 'bg-rose-500/15 border-rose-400/45 text-rose-300'
                : 'bg-amber-500/15 border-amber-400/45 text-amber-300';
            return (
                '<div class="flex items-center justify-between gap-2 bg-black/45 border border-white/10 rounded-lg px-2.5 py-1.5">' +
                    '<span class="font-heading font-bold text-[11px] text-white truncate">' + escapeHtml(inj.player) + '</span>' +
                    '<span class="px-1.5 py-0.5 rounded border font-mono text-[9px] font-black uppercase shrink-0 ' + cls + '">' + escapeHtml(st) + '</span>' +
                '</div>'
            );
        }).join('');
    }

    function renderComparatorLeadersRowsHtml(kmA, kmB, league, abbrA, abbrB) {
        const rows = league === 'nhl'
            ? [
                { label: 'POINTS', a: kmA.leaders.pts, b: kmB.leaders.pts },
                { label: 'GOALS', a: kmA.leaders.goals, b: kmB.leaders.goals },
                { label: 'GOALTENDING', a: kmA.leaders.goalie, b: kmB.leaders.goalie }
            ]
            : (league === 'nfl'
                ? [
                    { label: 'PASSING', a: kmA.leaders.pass, b: kmB.leaders.pass },
                    { label: 'RUSHING', a: kmA.leaders.rush, b: kmB.leaders.rush },
                    { label: 'RECEIVING', a: kmA.leaders.rec, b: kmB.leaders.rec }
                ]
                : [
                    { label: 'SCORING', a: kmA.leaders.pts, b: kmB.leaders.pts },
                    { label: 'REBOUNDS', a: kmA.leaders.reb, b: kmB.leaders.reb },
                    { label: 'ASSISTS', a: kmA.leaders.ast, b: kmB.leaders.ast }
                ]);

        const lg = league || 'nba';
        return rows.map(function (r) {
            const nameA = r.a && r.a.name ? String(r.a.name).trim() : '—';
            const nameB = r.b && r.b.name ? String(r.b.name).trim() : '—';
            const clickable = lg !== 'ncaab' && r.label !== 'GOALTENDING';
            const cellA = (clickable && nameA && nameA !== '—')
                ? '<button type="button" data-open-prop-player="' + escapeHtml(nameA) + '" data-open-prop-league="' + escapeHtml(lg) + '" data-open-prop-team="' + escapeHtml(abbrA || '') + '" class="compare-leader-prop-btn text-left font-heading font-bold text-[11px] sm:text-xs text-white hover:text-cyanAccent underline decoration-cyanAccent/40 hover:decoration-cyanAccent underline-offset-2 truncate max-w-full cursor-pointer transition-colors">' + escapeHtml(nameA) + '</button>'
                : '<div class="font-heading font-bold text-[11px] sm:text-xs text-white truncate">' + escapeHtml(nameA) + '</div>';
            const cellB = (clickable && nameB && nameB !== '—')
                ? '<button type="button" data-open-prop-player="' + escapeHtml(nameB) + '" data-open-prop-league="' + escapeHtml(lg) + '" data-open-prop-team="' + escapeHtml(abbrB || '') + '" class="compare-leader-prop-btn text-right font-heading font-bold text-[11px] sm:text-xs text-white hover:text-neon underline decoration-neon/40 hover:decoration-neon underline-offset-2 truncate max-w-full cursor-pointer transition-colors ml-auto block">' + escapeHtml(nameB) + '</button>'
                : '<div class="font-heading font-bold text-[11px] sm:text-xs text-white truncate">' + escapeHtml(nameB) + '</div>';

            return (
                '<div class="grid grid-cols-11 gap-2 items-center bg-black/45 border border-white/10 rounded-xl px-3 py-2">' +
                    '<div class="col-span-4 min-w-0">' +
                        cellA +
                        '<div class="font-mono text-[10px] text-cyanAccent font-bold truncate">' + escapeHtml(r.a.value) + '</div>' +
                    '</div>' +
                    '<div class="col-span-3 text-center font-mono text-[9px] font-black uppercase tracking-widest text-slate-400">' + r.label + '</div>' +
                    '<div class="col-span-4 text-right min-w-0">' +
                        cellB +
                        '<div class="font-mono text-[10px] text-neon font-bold truncate">' + escapeHtml(r.b.value) + '</div>' +
                    '</div>' +
                '</div>'
            );
        }).join('');
    }

    function renderComparatorContent() {
        const teamA = allTeams.find(function (t) { return t.team_abbr === compareAbbrA; }) || allTeams[0];
        const teamB = allTeams.find(function (t) { return t.team_abbr === compareAbbrB; }) || allTeams[1] || allTeams[0];
        if (!teamA || !teamB) return;

        compareAbbrA = teamA.team_abbr;
        compareAbbrB = teamB.team_abbr;

        const titleEl = document.getElementById('compare-modal-title');
        if (titleEl) {
            titleEl.textContent = `${(teamA.league || activeLeague).toUpperCase()} MATCHUP COMPARATOR`;
        }

        const bannerEl = document.getElementById('compare-live-odds-banner');
        const liveMatchup = findLiveMatchupForPair(teamA, teamB);
        if (bannerEl) {
            if (liveMatchup) {
                const statusBadge = liveMatchup.isLive
                    ? `<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-neon/20 border border-neon/55 text-neon font-mono text-[10px] font-black uppercase tracking-widest animate-pulse"><span class="w-1.5 h-1.5 rounded-full bg-neon"></span>LIVE NOW</span>`
                    : `<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyanAccent/20 border border-cyanAccent/50 text-cyanAccent font-mono text-[10px] font-black uppercase tracking-widest">TONIGHT • ${escapeHtml(liveMatchup.statusText)}</span>`;
                const spreadHtml = liveMatchup.spread
                    ? `<span class="px-2.5 py-1 rounded-lg bg-black/70 border border-white/15 font-mono text-xs font-black text-white">SPR: <span class="text-neon">${escapeHtml(liveMatchup.spread)}</span></span>`
                    : '';
                const totalHtml = liveMatchup.total !== null
                    ? `<span class="px-2.5 py-1 rounded-lg bg-black/70 border border-white/15 font-mono text-xs font-black text-white">O/U: <span class="text-cyanAccent">${escapeHtml(String(liveMatchup.total))}</span></span>`
                    : '';
                const mlHtml = (liveMatchup.moneylineA || liveMatchup.moneylineB)
                    ? `<span class="px-2.5 py-1 rounded-lg bg-black/70 border border-white/15 font-mono text-[11px] font-bold text-slate-300">${escapeHtml(teamA.team_abbr)} ${escapeHtml(liveMatchup.moneylineA || '—')} / ${escapeHtml(teamB.team_abbr)} ${escapeHtml(liveMatchup.moneylineB || '—')}</span>`
                    : '';
                bannerEl.innerHTML =
                    '<div class="flex items-center gap-2">' + statusBadge +
                        '<span class="font-mono text-xs font-bold text-white uppercase tracking-wider">' + escapeHtml(teamA.team_abbr) + ' vs ' + escapeHtml(teamB.team_abbr) + ' ACTIVE MARKET</span>' +
                    '</div>' +
                    '<div class="flex flex-wrap items-center gap-2">' + spreadHtml + totalHtml + mlHtml + '</div>';
                bannerEl.classList.remove('hidden');
            } else {
                bannerEl.innerHTML = '';
                bannerEl.classList.add('hidden');
            }
        }

        const container = document.getElementById('compare-tale-of-tape');
        if (!container) return;

        const statRows = buildComparatorStatRows(teamA, teamB);
        const kmA = parseKeyMetricsData(teamA);
        const kmB = parseKeyMetricsData(teamB);

        const statsHtml = statRows.map(function (row) {
            const clsA = row.winner === 'A'
                ? 'text-neon font-black drop-shadow-[0_0_8px_rgba(57,255,20,0.45)]'
                : 'text-slate-300 font-bold';
            const clsB = row.winner === 'B'
                ? 'text-neon font-black drop-shadow-[0_0_8px_rgba(57,255,20,0.45)]'
                : 'text-slate-300 font-bold';
            const pillA = row.winner === 'A' ? '<span class="ml-1 text-[9px] text-neon">&#9664;</span>' : '';
            const pillB = row.winner === 'B' ? '<span class="mr-1 text-[9px] text-neon">&#9654;</span>' : '';
            return (
                '<div class="grid grid-cols-3 items-center bg-black/50 border border-white/10 rounded-xl px-3 py-2 font-mono text-xs sm:text-sm">' +
                    '<div class="text-left tabular-nums ' + clsA + '">' + escapeHtml(row.valA) + pillA + '</div>' +
                    '<div class="text-center text-[10px] font-bold uppercase tracking-widest text-slate-400">' + escapeHtml(row.label) + '</div>' +
                    '<div class="text-right tabular-nums ' + clsB + '">' + pillB + escapeHtml(row.valB) + '</div>' +
                '</div>'
            );
        }).join('');

        const metaLineA = teamA.league === 'ncaab'
            ? `${teamA.record} • ${teamA.seed <= 25 ? '#' + teamA.seed + ' AP' : 'BUBBLE #' + teamA.seed} (${teamA.conference})`
            : `${teamA.record} • ${teamA.conf_short || teamA.conference} #${teamA.seed}`;
        const metaLineB = teamB.league === 'ncaab'
            ? `${teamB.record} • ${teamB.seed <= 25 ? '#' + teamB.seed + ' AP' : 'BUBBLE #' + teamB.seed} (${teamB.conference})`
            : `${teamB.record} • ${teamB.conf_short || teamB.conference} #${teamB.seed}`;

        container.innerHTML =
            '<!-- Side-by-Side Franchise Headers -->' +
            '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
                '<div class="bg-black/45 border border-cyanAccent/35 rounded-2xl p-4 flex items-center justify-between gap-3">' +
                    '<div class="flex items-center gap-3 min-w-0">' +
                        renderTeamBadge(teamA.team_abbr, 'md', teamA.league, teamA.logo_url || teamA.team_logo, teamA.espn_id) +
                        '<div class="min-w-0">' +
                            '<div class="font-heading font-black text-sm sm:text-base text-white truncate">' + escapeHtml(teamA.team_name) + '</div>' +
                            '<div class="font-mono text-[10px] text-slate-300 mt-0.5">' + escapeHtml(metaLineA) + '</div>' +
                            '<div class="flex flex-wrap items-center gap-1.5 mt-1.5">' + getVerdictBadgeHtml(teamA.verdict_tag) + getTrajectoryHtml(teamA.trajectory) + '</div>' +
                        '</div>' +
                    '</div>' +
                '</div>' +
                '<div class="bg-black/45 border border-neon/35 rounded-2xl p-4 flex items-center justify-between gap-3">' +
                    '<div class="flex items-center gap-3 min-w-0">' +
                        renderTeamBadge(teamB.team_abbr, 'md', teamB.league, teamB.logo_url || teamB.team_logo, teamB.espn_id) +
                        '<div class="min-w-0">' +
                            '<div class="font-heading font-black text-sm sm:text-base text-white truncate">' + escapeHtml(teamB.team_name) + '</div>' +
                            '<div class="font-mono text-[10px] text-slate-300 mt-0.5">' + escapeHtml(metaLineB) + '</div>' +
                            '<div class="flex flex-wrap items-center gap-1.5 mt-1.5">' + getVerdictBadgeHtml(teamB.verdict_tag) + getTrajectoryHtml(teamB.trajectory) + '</div>' +
                        '</div>' +
                    '</div>' +
                '</div>' +
            '</div>' +

            '<!-- Quant Tale of the Tape Stat Rows -->' +
            '<div class="bg-black/35 border border-white/10 rounded-2xl p-3.5 sm:p-4 space-y-2">' +
                '<div class="flex items-center justify-between pb-1.5 border-b border-white/10 font-mono text-[9px] uppercase tracking-widest text-slate-400">' +
                    '<span class="text-cyanAccent font-bold">' + escapeHtml(teamA.team_abbr) + '</span>' +
                    '<span>QUANT TALE OF THE TAPE (EDGE IN GREEN)</span>' +
                    '<span class="text-neon font-bold">' + escapeHtml(teamB.team_abbr) + '</span>' +
                '</div>' +
                statsHtml +
            '</div>' +

            '<!-- Leaders Matchup -->' +
            '<div class="bg-black/35 border border-white/10 rounded-2xl p-3.5 sm:p-4 space-y-2">' +
                '<div class="flex items-center justify-between pb-1.5 border-b border-white/10 font-mono text-[9px] uppercase tracking-widest text-slate-400">' +
                    '<span class="text-cyanAccent font-bold">' + escapeHtml(teamA.team_abbr) + ' LEADERS</span>' +
                    '<span>STAR LEADERS MATCHUP</span>' +
                    '<span class="text-neon font-bold">' + escapeHtml(teamB.team_abbr) + ' LEADERS</span>' +
                '</div>' +
                renderComparatorLeadersRowsHtml(kmA, kmB, teamA.league, teamA.team_abbr, teamB.team_abbr) +
            '</div>' +

            '<!-- Side-by-Side Injury Watch -->' +
            '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
                '<div class="bg-black/35 border border-white/10 rounded-2xl p-3.5 space-y-2">' +
                    '<div class="font-mono text-[10px] font-bold uppercase tracking-widest text-rose-300">' + escapeHtml(teamA.team_abbr) + ' INJURY WATCH</div>' +
                    '<div class="space-y-1.5">' + renderComparatorInjuriesHtml(kmA.injuries) + '</div>' +
                '</div>' +
                '<div class="bg-black/35 border border-white/10 rounded-2xl p-3.5 space-y-2">' +
                    '<div class="font-mono text-[10px] font-bold uppercase tracking-widest text-rose-300">' + escapeHtml(teamB.team_abbr) + ' INJURY WATCH</div>' +
                    '<div class="space-y-1.5">' + renderComparatorInjuriesHtml(kmB.injuries) + '</div>' +
                '</div>' +
            '</div>';

        container.querySelectorAll('.compare-leader-prop-btn').forEach(function (btn) {
            btn.addEventListener('click', function () {
                const name = btn.getAttribute('data-open-prop-player');
                const propLg = btn.getAttribute('data-open-prop-league');
                const team = btn.getAttribute('data-open-prop-team');
                if (name && typeof window.openPlayerPropModal === 'function') {
                    window.openPlayerPropModal(name, propLg || teamA.league || activeLeague, team || undefined);
                }
            });
        });

        renderComparatorCheatSheet(teamA, teamB, liveMatchup);
        renderComparatorTopEdges(teamA, teamB);
        renderComparatorSimulator(teamA, teamB, liveMatchup);
    }

    let cheatSheetRequestSeq = 0;

    function computeCheatSheetRowHitRates(player, league) {
        if (typeof window !== 'undefined' && window.PlayerPropLabHelpers && typeof window.PlayerPropLabHelpers.computeHitRates === 'function') {
            return window.PlayerPropLabHelpers.computeHitRates(player.gamelog_json, player.benchmark_line, league);
        }
        const lg = (league === 'nfl' || league === 'nhl') ? league : 'nba';
        const line = Number(player && player.benchmark_line) || 0;
        let log = Array.isArray(player && player.gamelog_json) ? player.gamelog_json.slice(0, 25) : [];
        if (typeof (player && player.gamelog_json) === 'string') {
            try {
                const parsed = JSON.parse(player.gamelog_json);
                if (Array.isArray(parsed)) log = parsed.slice(0, 25);
            } catch (e) {}
        }
        if (!log.length || !(line > 0)) {
            return { valid: false, l5Hits: 0, l5Total: 0, l5Pct: 0, l10Hits: 0, l10Total: 0, l10Pct: 0, l20Hits: 0, l20Total: 0, l20Pct: 0, dots: [] };
        }
        const recent = log.slice().sort(function (a, b) {
            return (Date.parse(b && b.date || '') || 0) - (Date.parse(a && a.date || '') || 0);
        });
        const valOf = function (g) {
            if (!g || typeof g !== 'object') return 0;
            if (lg === 'nfl') return Number(g.primary !== undefined ? g.primary : (g.yds !== undefined ? g.yds : g.pts)) || 0;
            if (lg === 'nhl') return Number(g.sog !== undefined ? g.sog : g.primary) || 0;
            return Number(g.pts !== undefined ? g.pts : g.primary) || 0;
        };
        const l5 = recent.slice(0, 5);
        const l10 = recent.slice(0, 10);
        const l20 = recent.slice(0, 20);
        const count = function (arr) { return arr.filter(function (g) { return valOf(g) > line; }).length; };
        const l5Hits = count(l5);
        const l10Hits = count(l10);
        const l20Hits = count(l20);
        return {
            valid: true,
            l5Hits: l5Hits,
            l5Total: l5.length,
            l5Pct: l5.length ? Math.round((l5Hits / l5.length) * 100) : 0,
            l10Hits: l10Hits,
            l10Total: l10.length,
            l10Pct: l10.length ? Math.round((l10Hits / l10.length) * 100) : 0,
            l20Hits: l20Hits,
            l20Total: l20.length,
            l20Pct: l20.length ? Math.round((l20Hits / l20.length) * 100) : 0,
            dots: l20.slice().reverse().map(function (g) { return valOf(g) > line; })
        };
    }

    function buildMatchupCheatSheetRows(teamA, teamB, allProps, league) {
        const lg = String(league || (teamA && teamA.league) || 'nba').toLowerCase();
        if (lg === 'ncaab' || !teamA || !teamB) return [];
        const abbrA = canonicalizeTeamAbbr(lg, teamA.team_abbr);
        const abbrB = canonicalizeTeamAbbr(lg, teamB.team_abbr);
        const list = Array.isArray(allProps) ? allProps : [];

        const matched = list.filter(function (p) {
            if (!p) return false;
            const pTeam = canonicalizeTeamAbbr(lg, p.team_abbr);
            return pTeam === abbrA || pTeam === abbrB;
        }).map(function (p) {
            const pTeam = canonicalizeTeamAbbr(lg, p.team_abbr);
            const lineVal = Number(p.benchmark_line) || 0;
            const projVal = lg === 'nba'
                ? (Number(p.expected_pts) || Number(p.expected_primary) || 0)
                : (Number(p.expected_primary) || Number(p.expected_sog) || 0);
            const overProb = Math.round(Number(p.over_prob !== undefined ? p.over_prob : p.over_pts_prob) || 50);
            const hr = computeCheatSheetRowHitRates(p, lg);
            const isHot = (hr.l10Total > 0 && hr.l10Pct >= 70) || (hr.l20Total > 0 && hr.l20Pct >= 70);
            const unit = lg === 'nhl' ? 'SOG' : (lg === 'nfl' ? (p.primary_stat_label || 'YDS') : 'PTS');
            return {
                athlete_id: String(p.athlete_id || ''),
                player_name: String(p.player_name || ''),
                team_abbr: pTeam,
                position: String(p.position || ''),
                unit_short: unit,
                benchmark_line: lineVal,
                projected: projVal,
                over_prob: overProb,
                form_score: Number(p.form_score) || 50,
                hitRates: hr,
                isHotHit: isHot
            };
        });

        matched.sort(function (a, b) {
            return (b.over_prob - a.over_prob)
                || (b.hitRates.l20Pct - a.hitRates.l20Pct)
                || (b.hitRates.l10Pct - a.hitRates.l10Pct)
                || (b.form_score - a.form_score);
        });

        return matched;
    }

    function drawCanvasRoundedRect(ctx, x, y, w, h, r) {
        const radius = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.arcTo(x + w, y, x + w, y + h, radius);
        ctx.arcTo(x + w, y + h, x, y + h, radius);
        ctx.arcTo(x, y + h, x, y, radius);
        ctx.arcTo(x, y, x + w, y, radius);
        ctx.closePath();
    }

    function exportMatchupCheatSheetPng(teamA, teamB, rows, league) {
        if (typeof document === 'undefined' || !teamA || !teamB) return false;
        const lg = String(league || teamA.league || 'nba').toLowerCase();
        const canvas = document.createElement('canvas');
        canvas.width = 1200;
        canvas.height = 675;
        const ctx = canvas.getContext('2d');
        if (!ctx) return false;

        // 1. Background gradient & subtle cyber grid
        const bgGrad = ctx.createLinearGradient(0, 0, 1200, 675);
        bgGrad.addColorStop(0, '#020617');
        bgGrad.addColorStop(0.55, '#070f22');
        bgGrad.addColorStop(1, '#0b1428');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, 1200, 675);

        const glowA = ctx.createRadialGradient(180, 90, 20, 180, 90, 380);
        glowA.addColorStop(0, 'rgba(6, 182, 212, 0.16)');
        glowA.addColorStop(1, 'rgba(6, 182, 212, 0)');
        ctx.fillStyle = glowA;
        ctx.fillRect(0, 0, 1200, 675);

        const glowB = ctx.createRadialGradient(1020, 120, 20, 1020, 120, 360);
        glowB.addColorStop(0, 'rgba(57, 255, 20, 0.12)');
        glowB.addColorStop(1, 'rgba(57, 255, 20, 0)');
        ctx.fillStyle = glowB;
        ctx.fillRect(0, 0, 1200, 675);

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
        ctx.lineWidth = 1;
        for (let gx = 40; gx < 1200; gx += 40) {
            ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, 675); ctx.stroke();
        }
        for (let gy = 40; gy < 675; gy += 40) {
            ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(1200, gy); ctx.stroke();
        }

        // Outer border frame
        drawCanvasRoundedRect(ctx, 20, 20, 1160, 635, 18);
        ctx.strokeStyle = 'rgba(6, 182, 212, 0.35)';
        ctx.lineWidth = 2;
        ctx.stroke();

        // 2. Top Header
        ctx.fillStyle = '#06b6d4';
        ctx.font = 'bold 13px monospace';
        ctx.fillText('TERMINAL A.I. // MATCHUP CHEAT SHEET', 48, 56);

        // League pill on top right
        drawCanvasRoundedRect(ctx, 1005, 36, 148, 28, 14);
        ctx.fillStyle = 'rgba(57, 255, 20, 0.14)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(57, 255, 20, 0.5)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = '#39FF14';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(lg.toUpperCase() + ' QUANT MATRIX', 1079, 54);
        ctx.textAlign = 'left';

        // Matchup Title
        const matchupTitle = `${teamA.team_name}  vs.  ${teamB.team_name}`;
        ctx.fillStyle = '#f8fafc';
        ctx.font = matchupTitle.length > 38 ? 'bold 26px system-ui, -apple-system, sans-serif' : 'bold 31px system-ui, -apple-system, sans-serif';
        ctx.fillText(matchupTitle, 48, 96);

        // 3. Team Offense / Defense Summary Strip (2 cards side by side)
        const formatTeamMetrics = function (t) {
            const rec = t.record || `${t.wins}-${t.losses}`;
            const km = parseKeyMetricsData(t.key_metrics);
            const splits = (km && km.splits && typeof km.splits === 'object') ? km.splits : {};
            const ranks = (km && km.ranks && typeof km.ranks === 'object') ? km.ranks : {};
            if (lg === 'nba') {
                const offR = splits.off_rtg !== undefined ? Number(splits.off_rtg).toFixed(1) : Number(t.off_rating || 0).toFixed(1);
                const defR = splits.def_rtg !== undefined ? Number(splits.def_rtg).toFixed(1) : Number(t.def_rating || 0).toFixed(1);
                const netR = splits.net_rtg !== undefined ? Number(splits.net_rtg).toFixed(1) : Number(t.net_rating || 0).toFixed(1);
                const offRankStr = ranks.off_rtg ? ` (#${ranks.off_rtg})` : '';
                const defRankStr = ranks.def_rtg ? ` (#${ranks.def_rtg})` : '';
                return `${t.team_abbr} (${rec})  •  OFF ${offR}${offRankStr}  •  DEF ${defR}${defRankStr}  •  NET ${Number(netR) >= 0 ? '+' : ''}${netR}`;
            }
            if (lg === 'nhl') {
                return `${t.team_abbr} (${rec})  •  GF/G ${Number(t.gf_per_game || 0).toFixed(2)}  •  GA/G ${Number(t.ga_per_game || 0).toFixed(2)}  •  DIFF ${Number(t.goal_diff || 0) >= 0 ? '+' : ''}${Number(t.goal_diff || 0)}`;
            }
            return `${t.team_abbr} (${rec})  •  PPG ${Number(t.ppg || 0).toFixed(1)}  •  OPP ${Number(t.opp_ppg || 0).toFixed(1)}  •  DIFF ${Number(t.point_diff || 0) >= 0 ? '+' : ''}${Number(t.point_diff || 0)}`;
        };

        drawCanvasRoundedRect(ctx, 48, 116, 540, 44, 10);
        ctx.fillStyle = 'rgba(6, 182, 212, 0.1)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(6, 182, 212, 0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 13px monospace';
        ctx.fillText(formatTeamMetrics(teamA), 62, 143);

        drawCanvasRoundedRect(ctx, 612, 116, 540, 44, 10);
        ctx.fillStyle = 'rgba(57, 255, 20, 0.08)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(57, 255, 20, 0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 13px monospace';
        ctx.fillText(formatTeamMetrics(teamB), 626, 143);

        // 4. Player Prop Table Header
        const tableY = 182;
        drawCanvasRoundedRect(ctx, 48, tableY, 1104, 36, 8);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.stroke();

        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 12px monospace';
        ctx.fillText('PLAYER / TEAM', 66, tableY + 23);
        ctx.fillText('LINE', 370, tableY + 23);
        ctx.fillText('PROJ', 465, tableY + 23);
        ctx.fillText('EDGE', 560, tableY + 23);
        ctx.fillText('L5', 650, tableY + 23);
        ctx.fillText('L10', 735, tableY + 23);
        ctx.fillText('L20 HIT TREND (OLD → NEW)', 830, tableY + 23);

        // 5. Up to 8 Player Rows
        const displayRows = (Array.isArray(rows) ? rows : []).slice(0, 8);
        const rowHeight = 48;
        if (displayRows.length === 0) {
            ctx.fillStyle = '#94a3b8';
            ctx.font = '15px monospace';
            ctx.fillText('No player prop telemetry synced yet for this matchup.', 66, tableY + 86);
        } else {
            displayRows.forEach(function (r, idx) {
                const ry = tableY + 46 + idx * rowHeight;
                const hr = r.hitRates || {};
                drawCanvasRoundedRect(ctx, 48, ry, 1104, rowHeight - 6, 8);
                ctx.fillStyle = r.isHotHit ? 'rgba(16, 185, 129, 0.12)' : 'rgba(255, 255, 255, 0.03)';
                ctx.fill();
                ctx.strokeStyle = r.isHotHit ? 'rgba(57, 255, 20, 0.35)' : 'rgba(255, 255, 255, 0.08)';
                ctx.lineWidth = 1;
                ctx.stroke();

                ctx.fillStyle = '#f8fafc';
                ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
                const pName = `${r.player_name} (${r.team_abbr})`;
                ctx.fillText(pName.length > 30 ? pName.slice(0, 29) + '…' : pName, 66, ry + 26);

                ctx.font = 'bold 13px monospace';
                ctx.fillStyle = '#cbd5e1';
                ctx.fillText(`${r.benchmark_line.toFixed(1)} ${r.unit_short}`, 370, ry + 26);

                ctx.fillStyle = '#38bdf8';
                ctx.fillText(`${r.projected.toFixed(1)}`, 465, ry + 26);

                ctx.fillStyle = r.over_prob >= 58 ? '#39FF14' : (r.over_prob <= 42 ? '#fb7185' : '#e2e8f0');
                ctx.fillText(`${r.over_prob}%`, 560, ry + 26);

                ctx.fillStyle = hr.l5Pct >= 70 ? '#39FF14' : '#e2e8f0';
                ctx.fillText(hr.valid ? `${hr.l5Hits}/${hr.l5Total}` : '--', 650, ry + 26);

                ctx.fillStyle = hr.l10Pct >= 70 ? '#39FF14' : '#e2e8f0';
                ctx.fillText(hr.valid ? `${hr.l10Hits}/${hr.l10Total} (${hr.l10Pct}%)` : '--', 735, ry + 26);

                // Draw L20 hit dots
                const dots = Array.isArray(hr.dots) ? hr.dots.slice(0, 20) : [];
                const dotStartX = 838;
                const dotY = ry + 21;
                dots.forEach(function (hit, dIdx) {
                    ctx.beginPath();
                    ctx.arc(dotStartX + dIdx * 12, dotY, 4.2, 0, Math.PI * 2);
                    ctx.fillStyle = hit ? '#39FF14' : 'rgba(100, 116, 139, 0.45)';
                    ctx.fill();
                });
                if (hr.valid) {
                    ctx.fillStyle = hr.l20Pct >= 70 ? '#39FF14' : '#94a3b8';
                    ctx.font = 'bold 12px monospace';
                    ctx.fillText(`${hr.l20Pct}%`, dotStartX + 20 * 12 + 8, ry + 26);
                }
            });
        }

        // 6. Footer Watermark
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.beginPath();
        ctx.moveTo(48, 616);
        ctx.lineTo(1152, 616);
        ctx.stroke();

        ctx.fillStyle = '#06b6d4';
        ctx.font = 'bold 13px monospace';
        ctx.fillText('terminalsoftware.online // SPORTS MATRIX', 48, 640);

        ctx.fillStyle = '#64748b';
        ctx.font = '12px monospace';
        ctx.textAlign = 'right';
        ctx.fillText('GENERATED ' + new Date().toISOString().slice(0, 10), 1152, 640);
        ctx.textAlign = 'left';

        try {
            const dataUrl = canvas.toDataURL('image/png');
            const a = document.createElement('a');
            a.href = dataUrl;
            a.download = `terminal-cheat-sheet-${lg}-${teamA.team_abbr}-vs-${teamB.team_abbr}.png`.toLowerCase();
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            return true;
        } catch (err) {
            return false;
        }
    }

    async function renderComparatorCheatSheet(teamA, teamB) {
        const slot = document.getElementById('compare-cheat-sheet-slot');
        if (!slot || !teamA || !teamB) return;
        const lg = String(teamA.league || activeLeague || 'nba').toLowerCase();

        if (lg === 'ncaab') {
            slot.innerHTML = '';
            slot.classList.add('hidden');
            return;
        }

        slot.classList.remove('hidden');
        const seq = ++cheatSheetRequestSeq;

        let propsList = (typeof window !== 'undefined' && typeof window.getCachedFrontOfficePlayerProps === 'function')
            ? window.getCachedFrontOfficePlayerProps(lg)
            : null;

        if (!Array.isArray(propsList) && typeof window !== 'undefined' && typeof window.fetchFrontOfficePlayerProps === 'function') {
            slot.innerHTML =
                '<div id="compare-cheat-sheet-card" class="bg-black/45 border border-white/10 rounded-2xl p-4 flex items-center justify-between gap-2">' +
                    '<span class="font-mono text-[10px] font-bold uppercase tracking-widest text-cyanAccent">PLAYER PROP CHEAT SHEET // LOADING TELEMETRY...</span>' +
                '</div>';
            try {
                propsList = await window.fetchFrontOfficePlayerProps(false, lg);
            } catch (e) {
                propsList = [];
            }
        }

        if (seq !== cheatSheetRequestSeq) return;

        const rows = buildMatchupCheatSheetRows(teamA, teamB, propsList || [], lg);
        const topRows = rows.slice(0, 10);

        const bodyHtml = topRows.length === 0
            ? '<div class="px-4 py-4 font-mono text-[11px] text-slate-400">No tracked player prop telemetry found for ' + escapeHtml(teamA.team_abbr) + ' vs ' + escapeHtml(teamB.team_abbr) + '. Open Player Props to refresh.</div>'
            : (
                '<div class="overflow-x-auto custom-scrollbar">' +
                    '<table class="fo-cheat-table w-full text-left font-mono text-[11px] border-collapse">' +
                        '<thead class="bg-slate-950/90 text-[9px] text-slate-400 uppercase tracking-wider border-b border-white/10">' +
                            '<tr>' +
                                '<th class="px-3 py-2">PLAYER / TEAM</th>' +
                                '<th class="px-2.5 py-2 text-right">LINE</th>' +
                                '<th class="px-2.5 py-2 text-right">PROJ</th>' +
                                '<th class="px-2.5 py-2 text-right">L5</th>' +
                                '<th class="px-2.5 py-2 text-right">L10</th>' +
                                '<th class="px-3 py-2 text-right">L20 DOTS</th>' +
                            '</tr>' +
                        '</thead>' +
                        '<tbody class="divide-y divide-white/5">' +
                            topRows.map(function (r) {
                                const hr = r.hitRates;
                                const rowCls = r.isHotHit
                                    ? 'fo-cheat-row fo-cheat-row-hot bg-emerald-500/10 hover:bg-emerald-500/15'
                                    : 'fo-cheat-row hover:bg-white/5';
                                const l5Txt = hr.valid ? `${hr.l5Hits}/${hr.l5Total}` : '--';
                                const l10Txt = hr.valid ? `${hr.l10Hits}/${hr.l10Total} (${hr.l10Pct}%)` : '--';
                                const l5Cls = (hr.valid && hr.l5Pct >= 70) ? 'text-neon font-black' : 'text-slate-200';
                                const l10Cls = (hr.valid && hr.l10Pct >= 70) ? 'text-neon font-black' : 'text-slate-200';
                                const dotsHtml = (hr.valid && hr.dots.length > 0)
                                    ? hr.dots.map(function (hit) {
                                        return '<span class="inline-block w-1.5 h-1.5 rounded-full ' + (hit ? 'bg-neon fo-cheat-dot-hit' : 'bg-slate-700/65 fo-cheat-dot-miss') + '"></span>';
                                    }).join('')
                                    : '<span class="text-slate-500">--</span>';

                                return (
                                    '<tr data-cheat-athlete-id="' + escapeHtml(r.athlete_id) + '" data-cheat-team="' + escapeHtml(r.team_abbr) + '" tabindex="0" role="button" class="' + rowCls + ' cursor-pointer transition-colors">' +
                                        '<td class="px-3 py-2.5">' +
                                            '<div class="font-bold text-white truncate max-w-[175px]">' + escapeHtml(r.player_name) + '</div>' +
                                            '<div class="text-[9px] text-slate-400 uppercase">' + escapeHtml(r.team_abbr) + (r.position ? ' • ' + escapeHtml(r.position) : '') + ' • OVER ' + r.over_prob + '%</div>' +
                                        '</td>' +
                                        '<td class="px-2.5 py-2.5 text-right tabular-nums text-slate-300 whitespace-nowrap">' + r.benchmark_line.toFixed(1) + ' <span class="text-[9px] opacity-70">' + escapeHtml(r.unit_short) + '</span></td>' +
                                        '<td class="px-2.5 py-2.5 text-right tabular-nums font-black text-cyanAccent whitespace-nowrap">' + r.projected.toFixed(1) + '</td>' +
                                        '<td class="px-2.5 py-2.5 text-right tabular-nums whitespace-nowrap ' + l5Cls + '">' + l5Txt + '</td>' +
                                        '<td class="px-2.5 py-2.5 text-right tabular-nums whitespace-nowrap ' + l10Cls + '">' + l10Txt + '</td>' +
                                        '<td class="px-3 py-2.5 text-right whitespace-nowrap">' +
                                            '<div class="inline-flex items-center justify-end gap-[2px]">' + dotsHtml + '</div>' +
                                        '</td>' +
                                    '</tr>'
                                );
                            }).join('') +
                        '</tbody>' +
                    '</table>' +
                '</div>'
            );

        slot.innerHTML =
            '<div id="compare-cheat-sheet-card" class="bg-black/45 border border-white/10 rounded-2xl overflow-hidden">' +
                '<div class="px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">' +
                    '<div class="flex items-center gap-2">' +
                        '<span class="font-mono text-[10px] font-bold uppercase tracking-widest text-neon">PLAYER PROP CHEAT SHEET</span>' +
                        '<span class="px-2 py-0.5 rounded bg-white/5 border border-white/10 font-mono text-[9px] text-slate-400 uppercase">' + topRows.length + ' PROPS</span>' +
                    '</div>' +
                    '<button type="button" id="btn-save-cheat-sheet" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyanAccent/15 hover:bg-cyanAccent text-cyanAccent hover:text-background border border-cyanAccent/45 font-mono text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap">' +
                        '📸 SAVE CHEAT SHEET' +
                    '</button>' +
                '</div>' +
                bodyHtml +
            '</div>';

        const saveBtn = document.getElementById('btn-save-cheat-sheet');
        if (saveBtn) {
            saveBtn.addEventListener('click', function () {
                const ok = exportMatchupCheatSheetPng(teamA, teamB, rows, lg);
                if (ok) {
                    const orig = saveBtn.textContent;
                    saveBtn.textContent = '✓ SAVED PNG';
                    setTimeout(function () { saveBtn.textContent = orig; }, 1800);
                }
            });
        }

        slot.querySelectorAll('[data-cheat-athlete-id]').forEach(function (tr) {
            const openProp = function () {
                const aid = tr.getAttribute('data-cheat-athlete-id');
                const pTeam = tr.getAttribute('data-cheat-team');
                if (aid && typeof window.openPlayerPropModal === 'function') {
                    window.openPlayerPropModal(aid, lg, pTeam || undefined);
                }
            };
            tr.addEventListener('click', openProp);
            tr.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openProp();
                }
            });
        });
    }

    function parseFiniteMetric(val, positiveOnly) {
        if (val === null || val === undefined || val === '' || val === '—') return null;
        const num = Number(val);
        if (!Number.isFinite(num)) return null;
        if (positiveOnly && num <= 0) return null;
        return num;
    }

    function parseRecordWinPct(recordStr) {
        if (!recordStr || recordStr === '—') return null;
        const parts = String(recordStr).trim().split('-').map(function (n) { return Number(n); });
        if (parts.length < 2 || parts.some(function (n) { return !Number.isFinite(n) || n < 0; })) return null;
        const total = parts.reduce(function (acc, n) { return acc + n; }, 0);
        if (total <= 0) return null;
        return parts[0] / total;
    }

    function extractTeamRankingMetrics(team, league) {
        const lg = (league === 'nfl' || league === 'nhl' || league === 'ncaab') ? league : 'nba';
        const km = parseKeyMetricsData(Object.assign({}, team, { league: lg }));
        const splits = km.splits || {};

        if (lg === 'nhl') {
            return {
                off: parseFiniteMetric(splits.gf_per_game !== '—' ? splits.gf_per_game : (team && team.gf_per_game), true),
                def: parseFiniteMetric(splits.ga_per_game !== '—' ? splits.ga_per_game : (team && team.ga_per_game), true),
                net: parseFiniteMetric(splits.goal_diff_num !== null && splits.goal_diff_num !== undefined ? splits.goal_diff_num : (team && team.goal_diff), false),
                win_pct: parseFiniteMetric(team && (team.point_pct !== undefined && team.point_pct !== null ? team.point_pct : team.win_pct), false),
                home_pct: parseRecordWinPct(splits.home_record),
                away_pct: parseRecordWinPct(splits.away_record),
                pace: null
            };
        }

        if (lg === 'nfl') {
            return {
                off: parseFiniteMetric(splits.ppg !== '—' ? splits.ppg : (team && team.ppg), true),
                def: parseFiniteMetric(splits.opp_ppg !== '—' ? splits.opp_ppg : (team && team.opp_ppg), true),
                net: parseFiniteMetric(splits.point_diff_num !== null && splits.point_diff_num !== undefined ? splits.point_diff_num : (team && team.point_diff), false),
                win_pct: parseFiniteMetric(team && team.win_pct, false),
                home_pct: parseRecordWinPct(splits.home_record),
                away_pct: parseRecordWinPct(splits.away_record),
                pace: null
            };
        }

        if (lg === 'ncaab') {
            return {
                off: parseFiniteMetric(splits.ppg !== '—' ? splits.ppg : (team && team.off_rating), true),
                def: parseFiniteMetric(splits.opp_ppg !== '—' ? splits.opp_ppg : (team && team.def_rating), true),
                net: parseFiniteMetric(splits.margin_num !== null && splits.margin_num !== undefined ? splits.margin_num : (team && team.net_rating), false),
                win_pct: parseFiniteMetric(team && team.win_pct, false),
                home_pct: parseRecordWinPct(splits.home_record),
                away_pct: parseRecordWinPct(splits.away_record),
                pace: parseFiniteMetric(splits.pace, true)
            };
        }

        return {
            off: parseFiniteMetric(splits.off_rtg !== '—' ? splits.off_rtg : (team && team.off_rating), true),
            def: parseFiniteMetric(splits.def_rtg !== '—' ? splits.def_rtg : (team && team.def_rating), true),
            net: parseFiniteMetric(splits.net_rtg_num !== null && splits.net_rtg_num !== undefined ? splits.net_rtg_num : (team && team.net_rating), false),
            win_pct: parseFiniteMetric(team && team.win_pct, false),
            home_pct: parseRecordWinPct(splits.home_record),
            away_pct: parseRecordWinPct(splits.away_record),
            pace: parseFiniteMetric(splits.pace, true)
        };
    }

    function getLeagueRankMetricLabels(league) {
        const lg = (league === 'nfl' || league === 'nhl' || league === 'ncaab') ? league : 'nba';
        if (lg === 'nhl') {
            return {
                offLabel: 'Goals/G',
                defLabel: 'GA/G',
                netLabel: 'Goal Diff',
                homeLabel: 'Home Ice',
                fmtOff: function (v) { return v.toFixed(2); },
                fmtDef: function (v) { return v.toFixed(2); },
                fmtNet: function (v) { return (v >= 0 ? '+' : '') + Math.round(v); }
            };
        }
        if (lg === 'nfl') {
            return {
                offLabel: 'PPG',
                defLabel: 'Opp PPG',
                netLabel: 'Point Diff',
                homeLabel: 'Home Field',
                fmtOff: function (v) { return v.toFixed(1); },
                fmtDef: function (v) { return v.toFixed(1); },
                fmtNet: function (v) { return (v >= 0 ? '+' : '') + Math.round(v); }
            };
        }
        if (lg === 'ncaab') {
            return {
                offLabel: 'PPG',
                defLabel: 'Opp PPG',
                netLabel: 'Eff. Margin',
                homeLabel: 'Home Court',
                fmtOff: function (v) { return v.toFixed(1); },
                fmtDef: function (v) { return v.toFixed(1); },
                fmtNet: function (v) { return (v >= 0 ? '+' : '') + v.toFixed(1); }
            };
        }
        return {
            offLabel: 'Off Rtg',
            defLabel: 'Def Rtg',
            netLabel: 'Net Rating',
            homeLabel: 'Home Court',
            fmtOff: function (v) { return v.toFixed(1); },
            fmtDef: function (v) { return v.toFixed(1); },
            fmtNet: function (v) { return (v >= 0 ? '+' : '') + v.toFixed(1); }
        };
    }

    function computeLeagueRankings(teamsList, league) {
        const lg = (league === 'nfl' || league === 'nhl' || league === 'ncaab') ? league : 'nba';
        const list = Array.isArray(teamsList) ? teamsList : [];
        const byAbbr = {};
        const counts = {};
        const metricSpecs = [
            { key: 'off', lowerBetter: false },
            { key: 'def', lowerBetter: true },
            { key: 'net', lowerBetter: false },
            { key: 'win_pct', lowerBetter: false },
            { key: 'home_pct', lowerBetter: false },
            { key: 'away_pct', lowerBetter: false },
            { key: 'pace', lowerBetter: false }
        ];

        const extractedList = list.map(function (t) {
            const abbr = String((t && t.team_abbr) || '').trim().toUpperCase();
            const vals = extractTeamRankingMetrics(t, lg);
            if (abbr) {
                byAbbr[abbr] = { ranks: {}, values: vals };
            }
            return { abbr: abbr, vals: vals };
        }).filter(function (entry) { return Boolean(entry.abbr); });

        metricSpecs.forEach(function (spec) {
            const valid = extractedList
                .filter(function (item) {
                    const v = item.vals[spec.key];
                    return v !== null && v !== undefined && Number.isFinite(v);
                })
                .map(function (item) {
                    return { abbr: item.abbr, val: item.vals[spec.key] };
                });

            if (valid.length < 2) {
                counts[spec.key] = valid.length;
                return;
            }

            valid.sort(function (a, b) {
                return spec.lowerBetter ? (a.val - b.val) : (b.val - a.val);
            });

            counts[spec.key] = valid.length;
            let currentRank = 1;
            for (let i = 0; i < valid.length; i++) {
                if (i > 0 && Math.abs(valid[i].val - valid[i - 1].val) > 1e-9) {
                    currentRank = i + 1;
                }
                if (byAbbr[valid[i].abbr]) {
                    byAbbr[valid[i].abbr].ranks[spec.key] = currentRank;
                }
            }
        });

        return {
            league: lg,
            totalTeams: extractedList.length,
            counts: counts,
            byAbbr: byAbbr
        };
    }

    function classifyMatchupEdgeTier(absGap, favoredRole, isTightSlate) {
        const gapVal = Number.isFinite(Number(absGap)) ? Math.abs(Math.round(Number(absGap))) : 0;
        const tightNote = isTightSlate ? (gapVal === 0 ? 'EVEN MATCHUP' : 'SLIGHT EDGE') : '';
        if (gapVal >= 15) {
            const isDef = favoredRole === 'def';
            return {
                tier: 'strong',
                badgeText: isDef ? '▲ STRONG DEFENSIVE EDGE' : '▲ STRONG OFFENSIVE EDGE',
                badgeClass: 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300',
                gapClass: 'text-emerald-300 border-emerald-400/40 bg-emerald-500/10',
                tightNote: tightNote
            };
        }
        if (gapVal >= 8) {
            return {
                tier: 'moderate',
                badgeText: '▲ MODERATE EDGE',
                badgeClass: 'bg-cyanAccent/15 border-cyanAccent/50 text-cyanAccent',
                gapClass: 'text-cyanAccent border-cyanAccent/40 bg-cyanAccent/10',
                tightNote: tightNote
            };
        }
        return {
            tier: 'tight',
            badgeText: '• TIGHT MATCHUP',
            badgeClass: 'bg-slate-500/15 border-slate-400/40 text-slate-300',
            gapClass: 'text-slate-300 border-slate-400/35 bg-slate-500/10',
            tightNote: tightNote || (gapVal === 0 ? 'EVEN MATCHUP' : 'SLIGHT EDGE')
        };
    }

    function computeTopMatchupEdges(teamA, teamB, leagueTeams, league) {
        const lg = (league || (teamA && teamA.league) || 'nba').toLowerCase();
        const pool = (Array.isArray(leagueTeams) && leagueTeams.length > 0)
            ? leagueTeams
            : [teamA, teamB].filter(Boolean);
        const rankings = computeLeagueRankings(pool, lg);
        if (!teamA || !teamB || teamA.team_abbr === teamB.team_abbr) {
            return { league: lg, totalTeams: rankings.totalTeams, edges: [], isTightSlate: true };
        }

        const abbrA = String(teamA.team_abbr || '').toUpperCase();
        const abbrB = String(teamB.team_abbr || '').toUpperCase();
        const entryA = rankings.byAbbr[abbrA];
        const entryB = rankings.byAbbr[abbrB];
        if (!entryA || !entryB) {
            return { league: lg, totalTeams: rankings.totalTeams, edges: [], isTightSlate: true };
        }

        const rA = entryA.ranks || {};
        const vA = entryA.values || {};
        const rB = entryB.ranks || {};
        const vB = entryB.values || {};
        const labels = getLeagueRankMetricLabels(lg);
        const candidates = [];

        function pushCandidate(spec) {
            if (!Number.isFinite(spec.leftRank) || !Number.isFinite(spec.rightRank)) return;
            const rawGap = spec.rightRank - spec.leftRank;
            const absGap = Math.abs(rawGap);
            candidates.push({
                id: spec.id,
                priority: spec.priority,
                headline: spec.headline,
                leftRank: spec.leftRank,
                rightRank: spec.rightRank,
                absGap: absGap,
                favoredTeam: rawGap > 0 ? spec.leftFavorsTeam : (rawGap < 0 ? spec.rightFavorsTeam : 'EVEN'),
                favoredRole: spec.resolveRole(rawGap),
                metricReadout: spec.metricReadout
            });
        }

        if (Number.isFinite(rA.off) && Number.isFinite(rB.def)) {
            pushCandidate({
                id: 'a_off_vs_b_def',
                priority: 1,
                headline: abbrA + ' Offense vs. ' + abbrB + ' Defense',
                leftRank: rA.off,
                rightRank: rB.def,
                leftFavorsTeam: abbrA,
                rightFavorsTeam: abbrB,
                resolveRole: function (rawGap) { return rawGap >= 0 ? 'off' : 'def'; },
                metricReadout: labels.fmtOff(vA.off) + ' ' + labels.offLabel + ' vs ' + labels.fmtDef(vB.def) + ' ' + labels.defLabel
            });
        }

        if (Number.isFinite(rB.off) && Number.isFinite(rA.def)) {
            pushCandidate({
                id: 'b_off_vs_a_def',
                priority: 2,
                headline: abbrB + ' Offense vs. ' + abbrA + ' Defense',
                leftRank: rB.off,
                rightRank: rA.def,
                leftFavorsTeam: abbrB,
                rightFavorsTeam: abbrA,
                resolveRole: function (rawGap) { return rawGap >= 0 ? 'off' : 'def'; },
                metricReadout: labels.fmtOff(vB.off) + ' ' + labels.offLabel + ' vs ' + labels.fmtDef(vA.def) + ' ' + labels.defLabel
            });
        }

        if (Number.isFinite(rA.net) && Number.isFinite(rB.net)) {
            pushCandidate({
                id: 'net_efficiency',
                priority: 3,
                headline: abbrA + ' ' + labels.netLabel + ' vs. ' + abbrB,
                leftRank: rA.net,
                rightRank: rB.net,
                leftFavorsTeam: abbrA,
                rightFavorsTeam: abbrB,
                resolveRole: function (rawGap) {
                    const favRanks = rawGap >= 0 ? rA : rB;
                    return (Number.isFinite(favRanks.def) && Number.isFinite(favRanks.off) && favRanks.def < favRanks.off) ? 'def' : 'off';
                },
                metricReadout: labels.fmtNet(vA.net) + ' vs ' + labels.fmtNet(vB.net) + ' ' + labels.netLabel
            });
        }

        if (Number.isFinite(rA.away_pct) && Number.isFinite(rB.home_pct)) {
            pushCandidate({
                id: 'away_vs_home',
                priority: 4,
                headline: abbrA + ' Road Form vs. ' + abbrB + ' ' + labels.homeLabel,
                leftRank: rA.away_pct,
                rightRank: rB.home_pct,
                leftFavorsTeam: abbrA,
                rightFavorsTeam: abbrB,
                resolveRole: function (rawGap) {
                    const favRanks = rawGap >= 0 ? rA : rB;
                    return (Number.isFinite(favRanks.def) && Number.isFinite(favRanks.off) && favRanks.def < favRanks.off) ? 'def' : 'off';
                },
                metricReadout: (vA.away_pct * 100).toFixed(0) + '% Road vs ' + (vB.home_pct * 100).toFixed(0) + '% Home'
            });
        }

        if (Number.isFinite(rA.win_pct) && Number.isFinite(rB.win_pct)) {
            pushCandidate({
                id: 'win_pct',
                priority: 5,
                headline: abbrA + ' Win% vs. ' + abbrB + ' Win%',
                leftRank: rA.win_pct,
                rightRank: rB.win_pct,
                leftFavorsTeam: abbrA,
                rightFavorsTeam: abbrB,
                resolveRole: function () { return 'off'; },
                metricReadout: (vA.win_pct * 100).toFixed(1) + '% vs ' + (vB.win_pct * 100).toFixed(1) + '%'
            });
        }

        candidates.sort(function (x, y) {
            if (y.absGap !== x.absGap) return y.absGap - x.absGap;
            return x.priority - y.priority;
        });

        const hasBigGap = candidates.some(function (c) { return c.absGap >= 10; });
        const isTightSlate = !hasBigGap;
        let selected;
        if (hasBigGap) {
            const bigCount = candidates.filter(function (c) { return c.absGap >= 10; }).length;
            const takeCount = Math.min(4, Math.max(3, bigCount));
            selected = candidates.slice(0, takeCount);
        } else {
            selected = candidates.slice(0, Math.min(3, candidates.length));
        }

        const edges = selected.map(function (c) {
            const tierInfo = classifyMatchupEdgeTier(c.absGap, c.favoredRole, isTightSlate);
            return Object.assign({}, c, tierInfo);
        });

        return {
            league: lg,
            totalTeams: rankings.totalTeams,
            isTightSlate: isTightSlate,
            edges: edges
        };
    }

    function buildTopEdgesAiHref(teamA, teamB, edgesResult, league, pathname) {
        const lg = String(league || (teamA && teamA.league) || activeLeague || 'nba').toUpperCase();
        const nameA = teamA && teamA.team_name ? teamA.team_name : (teamA && teamA.team_abbr ? teamA.team_abbr : 'Team A');
        const nameB = teamB && teamB.team_name ? teamB.team_name : (teamB && teamB.team_abbr ? teamB.team_abbr : 'Team B');
        const abbrA = teamA && teamA.team_abbr ? teamA.team_abbr : '';
        const abbrB = teamB && teamB.team_abbr ? teamB.team_abbr : '';
        const edges = edgesResult && Array.isArray(edgesResult.edges) ? edgesResult.edges : [];
        const edgeSummary = edges.slice(0, 3).map(function (e) {
            return e.headline + ' (#' + e.leftRank + ' vs #' + e.rightRank + ', GAP ' + e.absGap + ')';
        }).join('; ');

        const promptText = edgeSummary
            ? 'Break down the key ' + lg + ' matchup edges between ' + nameA + ' (' + abbrA + ') and ' + nameB + ' (' + abbrB + '): ' + edgeSummary + '.'
            : 'Break down the key ' + lg + ' matchup edges between ' + nameA + ' (' + abbrA + ') and ' + nameB + ' (' + abbrB + ').';

        let pathPrefix = 'terminal-ai.html';
        try {
            const curPath = pathname !== undefined ? String(pathname) : (typeof window !== 'undefined' && window.location ? window.location.pathname : '');
            if (curPath.includes('/nba/')) {
                pathPrefix = '../terminal-ai.html';
            }
        } catch (_e) {}

        const qs = new URLSearchParams({ q: promptText }).toString();
        return pathPrefix + '?' + qs;
    }

    function renderComparatorTopEdges(teamA, teamB) {
        const slot = document.getElementById('compare-matchup-edges-slot');
        if (!slot) return;

        const lg = (teamA && teamA.league) || activeLeague || 'nba';
        const pool = (Array.isArray(teamsByLeague[lg]) && teamsByLeague[lg].length > 0)
            ? teamsByLeague[lg]
            : allTeams;

        if (!teamA || !teamB || teamA.team_abbr === teamB.team_abbr) {
            slot.innerHTML =
                '<div id="compare-matchup-edges-card" class="bg-black/45 border border-cyanAccent/30 rounded-2xl p-4 sm:p-5">' +
                    '<div class="font-mono text-[10px] font-bold uppercase tracking-widest text-cyanAccent mb-1">TOP MATCHUP EDGES</div>' +
                    '<div class="font-mono text-xs text-slate-400">Select two distinct teams above to compute live league-wide rank gaps.</div>' +
                '</div>';
            return;
        }

        const result = computeTopMatchupEdges(teamA, teamB, pool, lg);
        const aiHref = buildTopEdgesAiHref(teamA, teamB, result, lg);
        const edges = result.edges || [];

        const cardsHtml = edges.length > 0
            ? '<div class="grid grid-cols-1 ' + (edges.length >= 4 ? 'sm:grid-cols-2' : 'md:grid-cols-3') + ' gap-2.5">' +
                edges.map(function (edge) {
                    const favoredLabel = edge.favoredTeam && edge.favoredTeam !== 'EVEN'
                        ? '<span class="font-mono text-[9px] font-black uppercase tracking-wider text-slate-300">EDGE: <span class="text-white">' + escapeHtml(edge.favoredTeam) + '</span></span>'
                        : '<span class="font-mono text-[9px] font-black uppercase tracking-wider text-slate-400">DEADLOCK</span>';
                    const tightTagHtml = edge.tightNote
                        ? '<span class="px-1.5 py-0.5 rounded bg-white/5 border border-white/10 font-mono text-[8px] font-bold uppercase tracking-wider text-slate-300">' + escapeHtml(edge.tightNote) + '</span>'
                        : '';

                    return (
                        '<div class="fo-edge-card rounded-xl bg-black/55 border border-white/10 p-3 flex flex-col justify-between gap-2 min-w-0">' +
                            '<div class="space-y-1 min-w-0">' +
                                '<div class="flex items-center justify-between gap-2">' +
                                    '<span class="px-2 py-0.5 rounded-md border font-mono text-[9px] font-black uppercase tracking-wider truncate ' + edge.badgeClass + '">' + escapeHtml(edge.badgeText) + '</span>' +
                                    tightTagHtml +
                                '</div>' +
                                '<div class="fo-edge-card-title font-heading font-black text-xs sm:text-[13px] text-white leading-snug pt-0.5">' + escapeHtml(edge.headline) + '</div>' +
                            '</div>' +
                            '<div class="pt-1.5 border-t border-white/10 space-y-1">' +
                                '<div class="flex items-center justify-between gap-2">' +
                                    '<span class="fo-edge-ranks font-mono text-[11px] font-black text-cyanAccent tabular-nums">#' + edge.leftRank + ' vs. #' + edge.rightRank + ' • GAP ' + edge.absGap + '</span>' +
                                    favoredLabel +
                                '</div>' +
                                (edge.metricReadout
                                    ? '<div class="fo-edge-values font-mono text-[10px] text-slate-400 truncate tabular-nums">' + escapeHtml(edge.metricReadout) + '</div>'
                                    : '') +
                            '</div>' +
                        '</div>'
                    );
                }).join('') +
              '</div>'
            : '<div class="font-mono text-xs text-slate-400 py-2">Awaiting full league efficiency sync to compute rank mismatches.</div>';

        const countTag = result.totalTeams > 0
            ? '<span class="px-2 py-0.5 rounded bg-white/5 border border-white/10 font-mono text-[9px] text-slate-400 uppercase tabular-nums">RANKED ACROSS ' + result.totalTeams + ' ' + escapeHtml(lg.toUpperCase()) + ' TEAMS</span>'
            : '';

        slot.innerHTML =
            '<div id="compare-matchup-edges-card" class="bg-black/45 border border-cyanAccent/30 rounded-2xl p-4 sm:p-5 space-y-3 shadow-[0_0_24px_rgba(6,182,212,0.12)]">' +
                '<div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pb-2.5 border-b border-white/10">' +
                    '<div class="flex flex-wrap items-center gap-2 min-w-0">' +
                        '<span class="w-2 h-2 rounded-full bg-cyanAccent animate-pulse shrink-0"></span>' +
                        '<h3 class="font-heading font-extrabold text-xs uppercase tracking-widest text-white">TOP MATCHUP EDGES</h3>' +
                        countTag +
                    '</div>' +
                    '<a id="compare-top-edges-ai-link" href="' + escapeHtml(aiHref) + '" class="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyanAccent/15 hover:bg-cyanAccent/25 border border-cyanAccent/50 text-cyanAccent font-mono text-[10px] font-black uppercase tracking-wider transition-all no-underline whitespace-nowrap shrink-0">' +
                        '⚡ Ask Terminal AI About This Matchup' +
                    '</a>' +
                '</div>' +
                cardsHtml +
            '</div>';
    }

    function renderComparatorSimulator(teamA, teamB, liveMatchup) {
        const simSlot = document.getElementById('compare-simulator-slot');
        if (!simSlot || !teamA || !teamB) return;
        if (typeof window.renderMatchupSimulator !== 'function') return;
        const isOperator = Boolean(activeQuotaState && (activeQuotaState.isOperator || activeQuotaState.tier === 'operator'));
        window.renderMatchupSimulator(
            simSlot,
            teamA.league || activeLeague,
            teamA,
            teamB,
            liveMatchup || null,
            isOperator,
            { userEmail: (activeQuotaState && activeQuotaState.email) || '' }
        );
    }

    function appendCompareStreamNode(htmlContent) {
        const stream = document.getElementById('compare-ai-stream');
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

    function renderComparePaywallResponse(attemptedQuestion) {
        if (attemptedQuestion) {
            appendCompareStreamNode(
                '<div class="self-end max-w-[90%] bg-cyanAccent/15 border border-cyanAccent/40 rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-xs font-mono text-white">' +
                    '<div class="text-[9px] text-cyanAccent uppercase tracking-widest mb-0.5">OPERATOR_PROMPT //</div>' +
                    '<div>' + escapeHtml(attemptedQuestion) + '</div>' +
                '</div>'
            );
        }

        const paywall = getBillingEngine().buildPaywallCardData(activeQuotaState);
        appendCompareStreamNode(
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

    async function submitCompareAiQuery(questionText) {
        if (isCompareAiInFlight) return;
        const teamA = allTeams.find(function (t) { return t.team_abbr === compareAbbrA; });
        const teamB = allTeams.find(function (t) { return t.team_abbr === compareAbbrB; });
        if (!teamA || !teamB) return;

        const cleanQuestion = String(questionText || '').trim();
        if (!cleanQuestion) return;

        const billing = getBillingEngine();
        const input = document.getElementById('compare-ai-input');
        const submitBtn = document.getElementById('compare-ai-submit-btn');
        const breakdownBtn = document.getElementById('compare-ai-breakdown-btn');

        if (!activeQuotaState.isSignedIn) {
            activeQuotaState = billing.getGuestQuotaState();
            updateQuotaUI();
            if (activeQuotaState.remaining <= 0) {
                if (input) input.value = '';
                renderComparePaywallResponse(cleanQuestion);
                return;
            }
        } else if (activeQuotaState.remaining <= 0) {
            if (input) input.value = '';
            renderComparePaywallResponse(cleanQuestion);
            return;
        }

        if (input) input.value = '';
        isCompareAiInFlight = true;
        if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'THINKING...'; }
        if (breakdownBtn) breakdownBtn.disabled = true;

        appendCompareStreamNode(
            '<div class="self-end max-w-[90%] bg-cyanAccent/15 border border-cyanAccent/40 rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-xs font-mono text-white">' +
                '<div class="text-[9px] text-cyanAccent uppercase tracking-widest mb-0.5">MATCHUP_PROMPT // ' + escapeHtml(teamA.team_abbr) + ' vs ' + escapeHtml(teamB.team_abbr) + '</div>' +
                '<div>' + escapeHtml(cleanQuestion) + '</div>' +
            '</div>'
        );

        const loadingNode = appendCompareStreamNode(
            '<div class="self-start w-full bg-black/65 border border-white/10 rounded-xl p-3 font-mono text-xs text-cyanAccent">' +
                '<div class="flex items-center gap-2">' +
                    '<span class="w-2 h-2 rounded-full bg-cyanAccent animate-ping"></span>' +
                    '<span>&gt; SYNTHESIZING ' + escapeHtml(teamA.team_abbr) + ' vs ' + escapeHtml(teamB.team_abbr) + ' MATCHUP EDGE<span class="cursor-blink">_</span></span>' +
                '</div>' +
            '</div>'
        );

        const liveMatchup = findLiveMatchupForPair(teamA, teamB);
        const fullPrompt = buildMatchupContextPrompt(teamA, teamB, liveMatchup, cleanQuestion);

        try {
            const response = await fetch(QUERY_API_ENDPOINT, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    prompt: fullPrompt,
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
                renderComparePaywallResponse(null);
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
                appendCompareStreamNode(
                    '<div class="self-start w-full bg-studio/90 border border-cyanAccent/35 rounded-2xl p-4 shadow-lg">' +
                        '<div class="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-white/10">' +
                            '<div class="flex items-center gap-2">' +
                                '<span class="w-2 h-2 rounded-full bg-neon"></span>' +
                                '<span class="font-mono text-[10px] font-bold text-cyanAccent uppercase tracking-widest">TERMINAL AI // ' + escapeHtml(teamA.team_abbr) + ' vs ' + escapeHtml(teamB.team_abbr) + '</span>' +
                            '</div>' +
                            '<span class="font-mono text-[9px] text-slate-500 uppercase">QUANT VERIFIED</span>' +
                        '</div>' +
                        '<div class="font-mono text-xs text-slate-200 leading-relaxed space-y-2">' + formatTerminalText(replyText) + '</div>' +
                    '</div>'
                );
            } else {
                appendCompareStreamNode(
                    '<div class="self-start w-full bg-black/70 border border-amber-400/40 rounded-xl p-3 font-mono text-xs text-amber-300">' +
                        'Terminal AI returned an empty payload. Please try your question again.' +
                    '</div>'
                );
            }
        } catch (err) {
            if (loadingNode) loadingNode.remove();
            appendCompareStreamNode(
                '<div class="self-start w-full bg-black/70 border border-redAccent/45 rounded-xl p-3 font-mono text-xs text-redAccent">' +
                    'Unable to reach Terminal AI right now. Query was not deducted from your quota.' +
                '</div>'
            );
        } finally {
            isCompareAiInFlight = false;
            if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'ASK AI'; }
            if (breakdownBtn) breakdownBtn.disabled = false;
        }
    }

    function populateCompareSelectors(preferredA, preferredB) {
        const selA = document.getElementById('compare-select-a');
        const selB = document.getElementById('compare-select-b');
        if (!selA || !selB || allTeams.length === 0) return;

        const sortedTeams = allTeams.slice().sort(function (x, y) {
            return x.team_abbr.localeCompare(y.team_abbr);
        });

        const optsHtml = sortedTeams.map(function (t) {
            return '<option value="' + escapeHtml(t.team_abbr) + '">' + escapeHtml(t.team_abbr) + ' — ' + escapeHtml(t.team_name) + ' (' + escapeHtml(t.record) + ')</option>';
        }).join('');

        selA.innerHTML = optsHtml;
        selB.innerHTML = optsHtml;

        const canonA = preferredA ? canonicalizeTeamAbbr(activeLeague, preferredA) : '';
        const canonB = preferredB ? canonicalizeTeamAbbr(activeLeague, preferredB) : '';

        const matchA = sortedTeams.find(function (t) { return t.team_abbr === canonA; });
        const matchB = sortedTeams.find(function (t) { return t.team_abbr === canonB; });

        compareAbbrA = matchA ? matchA.team_abbr : (allTeams[0] ? allTeams[0].team_abbr : sortedTeams[0].team_abbr);
        const fallbackB = allTeams.find(function (t) { return t.team_abbr !== compareAbbrA; }) || sortedTeams[0];
        compareAbbrB = matchB ? matchB.team_abbr : fallbackB.team_abbr;

        selA.value = compareAbbrA;
        selB.value = compareAbbrB;
    }

    function openMatchupComparatorModal(preferredA, preferredB) {
        const modal = ensureCompareModalContainer();
        if (!modal || allTeams.length === 0) return;

        populateCompareSelectors(preferredA, preferredB);
        renderComparatorContent();
        updateQuotaUI();

        const stream = document.getElementById('compare-ai-stream');
        if (stream) {
            stream.innerHTML = '';
            stream.classList.add('hidden');
            stream.classList.remove('flex');
        }
        const input = document.getElementById('compare-ai-input');
        if (input) input.value = '';

        document.body.style.overflow = 'hidden';
        modal.classList.remove('hidden');
        requestAnimationFrame(function () {
            const panel = document.getElementById('compare-modal-panel');
            if (panel) panel.scrollTop = 0;
            modal.classList.remove('opacity-0');
        });
    }

    function closeMatchupComparator() {
        if (typeof window.stopMatchupSimulatorAnimation === 'function') {
            window.stopMatchupSimulatorAnimation();
        }
        const modal = document.getElementById('front-office-compare-modal');
        if (!modal) return;
        modal.classList.add('opacity-0');
        setTimeout(function () {
            modal.classList.add('hidden');
            document.body.style.overflow = '';
        }, 220);
    }

    // ============================================================
    // SUPABASE DATA HYDRATION & LEAGUE SWITCHING
    // ============================================================
    function applyLeagueViewFromCache(league) {
        const previewBanner = document.getElementById('preview-mode-banner');
        const previewCount = document.getElementById('preview-mode-count');
        allTeams = teamsByLeague[league] || [];
        isPreviewFallback = Boolean(previewFallbackByLeague[league]);
        if (previewBanner) {
            previewBanner.classList.toggle('hidden', !isPreviewFallback);
        }
        if (previewCount && isPreviewFallback) {
            previewCount.textContent = `Displaying ${allTeams.length} Sample Front Office Dossiers`;
        }
        syncFilterButtonStyles();
        updateTelemetryStrip();
        renderTeamGrid();
    }

    function loadLeagueOutlooks(league, forceReload) {
        const targetLeague = (league === 'nfl' || league === 'nhl' || league === 'ncaab') ? league : 'nba';
        if (targetLeague === 'ncaab') {
            fetchNcaabLiveSlate(Boolean(forceReload));
        }
        if (!forceReload && Array.isArray(teamsByLeague[targetLeague])) {
            if (targetLeague === activeLeague) {
                applyLeagueViewFromCache(targetLeague);
            }
            return Promise.resolve(teamsByLeague[targetLeague]);
        }

        if (!forceReload && loadPromisesByLeague[targetLeague]) {
            return loadPromisesByLeague[targetLeague];
        }

        const cfg = LEAGUE_CONFIG[targetLeague] || LEAGUE_CONFIG.nba;
        const skel = document.getElementById('nba-loading-skeleton');
        const grid = document.getElementById('nba-teams-grid');
        const emptyEl = document.getElementById('nba-empty-filter-state');
        if (targetLeague === activeLeague) {
            if (skel) skel.classList.remove('hidden');
            if (grid) grid.classList.add('hidden');
            if (emptyEl) emptyEl.classList.add('hidden');
        }

        const fallbackList = targetLeague === 'nhl'
            ? SAMPLE_NHL_FALLBACK_TEAMS
            : (targetLeague === 'nfl'
                ? SAMPLE_NFL_FALLBACK_TEAMS
                : (targetLeague === 'ncaab' ? SAMPLE_NCAAB_FALLBACK_TEAMS : SAMPLE_FALLBACK_TEAMS));

        const promise = (async function () {
            let loadedTeams = null;
            let usedFallback = false;

            try {
                const activeDb = window.db || (typeof db !== 'undefined' ? db : null);
                if (!activeDb || typeof activeDb.from !== 'function') {
                    throw new Error('Supabase client unavailable');
                }
                let query = activeDb.from(cfg.table).select('*');
                if (targetLeague === 'ncaab') {
                    query = query.order('seed', { ascending: true });
                } else {
                    query = query.order('conference', { ascending: true }).order('seed', { ascending: true });
                }
                const { data, error } = await query;

                if (!error && Array.isArray(data) && data.length > 0) {
                    loadedTeams = data.map(function (row) { return normalizeTeamRow(row, targetLeague); });
                    usedFallback = false;
                } else {
                    loadedTeams = fallbackList.map(function (row) { return normalizeTeamRow(row, targetLeague); });
                    usedFallback = true;
                }
            } catch (err) {
                loadedTeams = fallbackList.map(function (row) { return normalizeTeamRow(row, targetLeague); });
                usedFallback = true;
            }

            teamsByLeague[targetLeague] = loadedTeams;
            previewFallbackByLeague[targetLeague] = usedFallback;
            loadPromisesByLeague[targetLeague] = null;

            if (targetLeague === activeLeague) {
                applyLeagueViewFromCache(targetLeague);
            }
            return loadedTeams;
        })();

        loadPromisesByLeague[targetLeague] = promise;
        return promise;
    }

    function setActiveLeague(league) {
        const requested = String(league || 'nba').toLowerCase();
        const nextLeague = (requested === 'nfl' || requested === 'nhl' || requested === 'ncaab') ? requested : 'nba';
        if (nextLeague === activeLeague && Array.isArray(teamsByLeague[nextLeague])) {
            renderWatchlistStrip();
            return Promise.resolve(teamsByLeague[nextLeague]);
        }

        if (selectedTeam) {
            closeTeamDossier();
        }

        activeLeague = nextLeague;
        if (nextLeague === 'ncaab') {
            activeFrontOfficeSubView = 'teams';
        } else if (activeFrontOfficeSubView !== 'props' && activeFrontOfficeSubView !== 'transactions') {
            activeFrontOfficeSubView = 'teams';
        }
        activeConference = 'ALL';
        activeVerdict = 'ALL';
        playingTonightOnly = false;
        moversFlipsOnly = false;
        searchQuery = '';
        activeSort = 'seed';

        const searchEl = document.getElementById('nba-search-input');
        if (searchEl) searchEl.value = '';

        syncLeagueChromeUI();
        syncFilterButtonStyles();
        renderWatchlistStrip();
        if (activeFrontOfficeSubView === 'props' && typeof window.loadPlayerPropsView === 'function') {
            window.loadPlayerPropsView(false, nextLeague);
        } else if (activeFrontOfficeSubView === 'transactions' && typeof window.loadNbaTransactionsView === 'function') {
            window.loadNbaTransactionsView(false, nextLeague);
        }
        return loadLeagueOutlooks(nextLeague, false);
    }

    async function openFrontOfficeDossier(league, teamAbbr) {
        const targetLeague = (league && LEAGUE_CONFIG[String(league).toLowerCase()])
            ? String(league).toLowerCase()
            : activeLeague;
        if (typeof window.switchTab === 'function' && document.getElementById('view-front-office')) {
            window.switchTab('front-office');
        }
        initNbaFrontOffice();
        await setActiveLeague(targetLeague);
        setFrontOfficeSubView('teams');
        const canonical = canonicalizeTeamAbbr(targetLeague, teamAbbr);
        if (canonical) {
            openTeamDossier(canonical);
        }
    }

    async function openFrontOfficeCompare(league, teamAbbrA, teamAbbrB) {
        const targetLeague = (league && LEAGUE_CONFIG[String(league).toLowerCase()])
            ? String(league).toLowerCase()
            : activeLeague;
        if (typeof window.switchTab === 'function' && document.getElementById('view-front-office')) {
            window.switchTab('front-office');
        }
        initNbaFrontOffice();
        await setActiveLeague(targetLeague);
        setFrontOfficeSubView('teams');
        openMatchupComparatorModal(teamAbbrA, teamAbbrB);
    }

    function buildFrontOfficeStudioPayload(team) {
        if (!team) return null;
        const league = String(team.league || activeLeague || 'nba').toLowerCase();
        const teamSlug = String(team.team_abbr || team.team_name || 'team')
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '');
        const kmObj = parseJsonObjectMaybe(team.key_metrics) || {};
        const kmSplits = (kmObj.splits && typeof kmObj.splits === 'object') ? kmObj.splits : {};
        const pointDiff = (league === 'nba' || league === 'ncaab')
            ? Number((team.net_rating ?? 0).toFixed(1))
            : (league === 'nhl' ? Math.round(team.goal_diff || 0) : Math.round(team.point_diff || 0));
        const logoUrl = league === 'nhl'
            ? getNhlLogoUrl(team.team_abbr, team.team_logo)
            : (league === 'nfl'
                ? getNflLogoUrl(team.team_abbr)
                : (league === 'ncaab'
                    ? getNcaabLogoUrl(team.team_abbr, team.logo_url || team.team_logo, team.espn_id)
                    : getNbaLogoUrl(team.team_abbr)));
        const pythagRaw = kmObj.pythag_wins ?? kmSplits.pythag_wins ?? team.pythag_wins ?? null;

        return {
            vertical: 'front_office',
            event_id: 'fo_' + league + '_' + teamSlug,
            title: team.team_name || team.team_abbr,
            league: league.toUpperCase(),
            context: {
                team_abbr: team.team_abbr,
                team_name: team.team_name || team.team_abbr,
                logo: logoUrl,
                record: team.record || '—',
                verdict: team.verdict_tag || 'FRONT OFFICE',
                point_diff: pointDiff,
                pythag_wins: pythagRaw
            }
        };
    }

    function bindEvents() {
        document.querySelectorAll('.league-switch-btn').forEach(function (btn) {
            btn.addEventListener('click', function () {
                const targetLeague = btn.getAttribute('data-league-tab');
                if (targetLeague) setActiveLeague(targetLeague);
            });
        });

        document.querySelectorAll('.fo-subview-btn').forEach(function (btn) {
            btn.addEventListener('click', function () {
                const nextView = btn.getAttribute('data-fo-subview');
                if (nextView) setFrontOfficeSubView(nextView);
            });
        });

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

        const tonightBtn = document.getElementById('btn-playing-tonight-filter');
        if (tonightBtn) {
            tonightBtn.addEventListener('click', function () {
                playingTonightOnly = !playingTonightOnly;
                syncFilterButtonStyles();
                renderTeamGrid();
            });
        }

        const moversBtn = document.getElementById('btn-movers-flips-filter');
        if (moversBtn) {
            moversBtn.addEventListener('click', function () {
                moversFlipsOnly = !moversFlipsOnly;
                syncFilterButtonStyles();
                renderTeamGrid();
            });
        }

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
                playingTonightOnly = false;
                moversFlipsOnly = false;
                activeSort = 'seed';
                searchQuery = '';
                if (searchEl) searchEl.value = '';
                if (sortEl) sortEl.value = 'seed';
                syncFilterButtonStyles();
                renderTeamGrid();
            });
        }

        const dossierStudioBtn = document.getElementById('dossier-studio-btn');
        if (dossierStudioBtn) {
            dossierStudioBtn.addEventListener('click', function () {
                if (!selectedTeam || typeof window.openBroadcastStudio !== 'function') return;
                const studioPayload = buildFrontOfficeStudioPayload(selectedTeam);
                if (studioPayload) window.openBroadcastStudio(studioPayload);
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
                const compareModal = document.getElementById('front-office-compare-modal');
                if (compareModal && !compareModal.classList.contains('hidden')) {
                    closeMatchupComparator();
                    return;
                }
                const modal = document.getElementById('nba-dossier-modal');
                if (modal && !modal.classList.contains('hidden')) {
                    closeTeamDossier();
                }
            }
        });

        window.addEventListener('terminal:slate-updated', function () {
            syncFilterButtonStyles();
            if (allTeams.length > 0) {
                renderTeamGrid();
            }
            const compareModal = document.getElementById('front-office-compare-modal');
            if (compareModal && !compareModal.classList.contains('hidden')) {
                renderComparatorContent();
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

        const deepLink = parseFrontOfficeDeepLinkParams(window.location.search, window.location.hash);
        if (!deepLinkTeamHandled && deepLink.team) {
            pendingDeepLinkTeam = {
                league: deepLink.league || activeLeague || 'nba',
                team: deepLink.team
            };
        }

        if (!hasInitialized) {
            hasInitialized = true;
            injectFrontOfficeExtrasThemeStyles();
            getFoWatchlistApi();
            handlePostCheckoutUpgradeBanner();
            if (deepLink.league) {
                activeLeague = deepLink.league;
            }
            ensureCompareModalContainer();
            syncLeagueChromeUI();
            syncFilterButtonStyles();
            renderWatchlistStrip();
            bindEvents();
        } else if (deepLink.league && deepLink.league !== activeLeague && !deepLinkTeamHandled) {
            activeLeague = deepLink.league;
            syncLeagueChromeUI();
            syncFilterButtonStyles();
            renderWatchlistStrip();
        }

        updateQuotaUI();
        detectNbaQuotaTier();
        loadLeagueOutlooks(activeLeague, false).then(function (loadedTeams) {
            renderWatchlistStrip();
            if (!deepLinkTeamHandled && pendingDeepLinkTeam) {
                const targetLeague = pendingDeepLinkTeam.league || activeLeague;
                const reqTeam = pendingDeepLinkTeam.team;
                if (targetLeague === activeLeague) {
                    const match = resolveDeepLinkTeamMatch(targetLeague, reqTeam, loadedTeams || allTeams);
                    deepLinkTeamHandled = true;
                    pendingDeepLinkTeam = null;
                    if (match) {
                        setFrontOfficeSubView('teams');
                        openTeamDossier(match.team_abbr);
                    }
                }
            }
        });
    }

    const frontOfficeHelpers = {
        canonicalizeTeamAbbr: canonicalizeTeamAbbr,
        parseFrontOfficeDeepLinkParams: parseFrontOfficeDeepLinkParams,
        buildFrontOfficeDossierShareUrl: buildFrontOfficeDossierShareUrl,
        resolveDeepLinkTeamMatch: resolveDeepLinkTeamMatch,
        getLiveSlateEntry: getLiveSlateEntry,
        parseKeyMetricsData: parseKeyMetricsData,
        buildTeamContextPrompt: buildTeamContextPrompt,
        buildComparatorStatRows: buildComparatorStatRows,
        buildMatchupContextPrompt: buildMatchupContextPrompt,
        buildMatchupCheatSheetRows: buildMatchupCheatSheetRows,
        computeCheatSheetRowHitRates: computeCheatSheetRowHitRates,
        computeLeagueRankings: computeLeagueRankings,
        classifyMatchupEdgeTier: classifyMatchupEdgeTier,
        computeTopMatchupEdges: computeTopMatchupEdges,
        buildTopEdgesAiHref: buildTopEdgesAiHref,
        findLiveMatchupForPair: findLiveMatchupForPair,
        buildFrontOfficeStudioPayload: buildFrontOfficeStudioPayload,
        normalizeTeamRow: normalizeTeamRow,
        getNflLogoUrl: getNflLogoUrl,
        getNhlLogoUrl: getNhlLogoUrl,
        getNcaabLogoUrl: getNcaabLogoUrl,
        parseNcaabScoreboardEvents: parseNcaabScoreboardEvents,
        getSeedDelta: getSeedDelta,
        getSeedDeltaPillHtml: getSeedDeltaPillHtml,
        isRecentFlip: isRecentFlip,
        isTeamMoverOrFlip: isTeamMoverOrFlip,
        formatRelativeFlipAge: formatRelativeFlipAge,
        getVerdictFlipBadgeHtml: getVerdictFlipBadgeHtml,
        getVerdictFlipDossierStripHtml: getVerdictFlipDossierStripHtml,
        SAMPLE_FALLBACK_TEAMS: SAMPLE_FALLBACK_TEAMS,
        SAMPLE_NFL_FALLBACK_TEAMS: SAMPLE_NFL_FALLBACK_TEAMS,
        SAMPLE_NHL_FALLBACK_TEAMS: SAMPLE_NHL_FALLBACK_TEAMS,
        SAMPLE_NCAAB_FALLBACK_TEAMS: SAMPLE_NCAAB_FALLBACK_TEAMS
    };

    if (typeof window !== 'undefined') {
        window.NBA_TEAM_IDS = NBA_TEAM_IDS;
        window.getNbaLogoUrl = getNbaLogoUrl;
        window.getNflLogoUrl = getNflLogoUrl;
        window.getNhlLogoUrl = getNhlLogoUrl;
        window.getNcaabLogoUrl = getNcaabLogoUrl;
        window.setFrontOfficeLeague = setActiveLeague;
        window.setFrontOfficeSubView = setFrontOfficeSubView;
        window.initNbaFrontOffice = initNbaFrontOffice;
        window.openNbaTeamDossier = openTeamDossier;
        window.closeNbaTeamDossier = closeTeamDossier;
        window.copyFrontOfficeDossierLink = copyTeamDossierLink;
        window.toggleFrontOfficeDossierWatchlist = toggleFrontOfficeDossierWatchlist;
        window.renderFrontOfficeWatchlistStrip = renderWatchlistStrip;
        window.openFrontOfficeDossier = openFrontOfficeDossier;
        window.openFrontOfficeCompare = openFrontOfficeCompare;
        window.closeFrontOfficeCompare = closeMatchupComparator;
        window.NbaFrontOfficeHelpers = frontOfficeHelpers;

        window.addEventListener('terminal:watchlist-updated', function () {
            const wlApi = getFoWatchlistApi();
            document.querySelectorAll('[data-watchlist-toggle="team"]').forEach(function (btn) {
                const starLg = btn.getAttribute('data-watchlist-league') || activeLeague || 'nba';
                const abbr = btn.getAttribute('data-watchlist-id');
                if (abbr) syncFoStarButtonAppearance(btn, wlApi.isTeamWatched(starLg, abbr));
            });
            const dossierWlBtn = document.getElementById('dossier-watchlist-btn');
            if (dossierWlBtn && selectedTeam) {
                syncFoStarButtonAppearance(dossierWlBtn, wlApi.isTeamWatched(selectedTeam.league || activeLeague || 'nba', selectedTeam.team_abbr));
            }
            renderWatchlistStrip();
        });
    }

    if (typeof module === 'object' && module.exports) {
        module.exports = frontOfficeHelpers;
    }

    if (typeof document !== 'undefined') {
        document.addEventListener('DOMContentLoaded', function () {
            injectFrontOfficeExtrasThemeStyles();
            const deepLink = parseFrontOfficeDeepLinkParams(window.location.search, window.location.hash);
            if (document.body && document.body.getAttribute('data-nba-autoload') === 'true') {
                initNbaFrontOffice();
            } else if (deepLink.isFrontOfficeRoute && document.getElementById('view-front-office')) {
                if (typeof window.switchTab === 'function') {
                    window.switchTab('front-office');
                } else {
                    initNbaFrontOffice();
                }
            }
        });
    }
})();
