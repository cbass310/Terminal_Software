const test = require('node:test');
const assert = require('node:assert/strict');
const {
    stripMascot,
    parseTeamKey,
    buildParsedTeamIndex,
    pickRespinYearKey,
    pickRespinCityKey,
    isPositionAvailableInRoster,
    resolveSlotForPosition,
    positionMatchesFilter,
    isSalaryCapMode,
    getSalaryCapLimit,
    calculatePlayerSalary,
    calculateCapStatus,
    calculateRosterChemistry,
    calculateRosterScore,
    calculateProjectedRecord,
    simulateSeasonOutcome,
    generateScoutingReport,
    readPersonalBest,
    savePersonalBestIfHigher,
    buildLeaderboardPayload,
    detectManufacturerInString,
    getFormationCoordinates,
    formatSeasonRecord,
    resolveEmblemColors,
    getTeamEmblemSvg,
    getTrophySvg,
    determinePlayoffSeeding,
    generateSeasonSchedule,
    generatePlayByPlayHighlight,
    generatePlayoffBracket
} = require('./dynasty-engine.js');

const GRIDIRON_CONFIG = {
    sportId: 'gridiron',
    iqModeKey: 'gridironiq',
    slots: ['QB', 'RB', 'WR1', 'WR2', 'TE', 'DST'],
    filterPositions: ['QB', 'RB', 'WR', 'TE', 'DST'],
    filterGroupMap: { WR1: 'WR', WR2: 'WR', WR: 'WR' },
    positionMap: {
        WR: ['WR1', 'WR2'],
        WR1: ['WR1', 'WR2'],
        WR2: ['WR1', 'WR2']
    },
    statKey: 'av_score',
    statLabel: 'AV',
    dbStatColumn: 'total_av',
    statPrecision: 0,
    weights: { QB: 0.38, DST: 0.22, RB: 0.14, WR1: 0.12, WR2: 0.09, TE: 0.05 },
    maxExpectedScore: 19.5,
    exponent: 2.0,
    totalGames: 17,
    variance: { threshold: 0.85, maxDelta: 1 },
    salaryConfig: {
        minSalary: 1,
        maxSalary: 25,
        maxStatRef: 22.0,
        normalCap: 85,
        hardCap: 68
    },
    scoutingLabels: {
        strengths: {
            QB: 'Elite Quarterback Play',
            DST: 'Lockdown Championship Defense'
        },
        weaknesses: {
            TE: 'Limited Red-Zone Tight End Play',
            RB: 'Stalled Rushing Attack'
        }
    }
};

const HARDWOOD_CONFIG = {
    sportId: 'hardwood',
    iqModeKey: 'hoopiq',
    slots: ['PG', 'SG', 'SF', 'PF', 'C'],
    filterPositions: ['PG', 'SG', 'SF', 'PF', 'C'],
    filterGroupMap: {},
    positionMap: {},
    statKey: 'ws_score',
    statLabel: 'WS',
    dbStatColumn: 'total_ws',
    statPrecision: 1,
    weights: null,
    maxExpectedScore: 54.0,
    exponent: 1.35,
    totalGames: 82,
    variance: { threshold: 0.90, maxDelta: 4 },
    salaryConfig: {
        minSalary: 1,
        maxSalary: 30,
        maxStatRef: 18.5,
        normalCap: 95,
        hardCap: 75
    },
    scoutingLabels: {
        strengths: {
            SG: 'Lethal Perimeter Scoring Backcourt',
            C: 'Dominant Paint & Rim Protection'
        },
        weaknesses: {
            PG: 'Turnover-Prone Point Guard Play',
            PF: 'Undersized Power Forward Rotation'
        }
    }
};

const BASEBALL_CONFIG = {
    sportId: 'baseball',
    iqModeKey: 'diamondiq',
    slots: ['C', 'INF', 'OF1', 'OF2', 'SP', 'RP'],
    filterPositions: ['C', 'INF', 'OF', 'SP', 'RP'],
    statKey: 'war_score',
    statLabel: 'WAR',
    dbStatColumn: 'total_war',
    statPrecision: 1,
    weights: null,
    maxExpectedScore: 48.0,
    curveExponent: 1.35,
    seasonGames: 162,
    salaryConfig: {
        minSalary: 1,
        maxSalary: 35,
        maxStatRef: 11.0,
        normalCap: 110,
        hardCap: 85
    }
};

const HOCKEY_CONFIG = {
    sportId: 'hockey',
    iqModeKey: 'rinkiq',
    slots: ['C', 'LW', 'RW', 'D1', 'D2', 'G'],
    filterPositions: ['C', 'LW', 'RW', 'D', 'G'],
    statKey: 'ps_score',
    statLabel: 'PS',
    dbStatColumn: 'total_ps',
    statPrecision: 1,
    weights: null,
    maxExpectedScore: 68.0,
    curveExponent: 1.35,
    seasonGames: 82,
    salaryConfig: {
        minSalary: 1,
        maxSalary: 22,
        maxStatRef: 15.0,
        normalCap: 88,
        hardCap: 70
    }
};

const NASCAR_CONFIG = {
    sportId: 'nascar',
    iqModeKey: 'apexiq',
    slots: ['LEAD', 'NO2', 'NO3', 'CREW'],
    filterPositions: ['LEAD', 'NO2', 'NO3', 'CREW'],
    statKey: 'rating_score',
    statLabel: 'RTG',
    dbStatColumn: 'total_rating',
    statPrecision: 1,
    weights: null,
    maxExpectedScore: 360.0,
    curveExponent: 1.4,
    seasonGames: 36,
    seasonUnit: 'Top-5s',
    chemistryLabels: {
        mode: 'manufacturer',
        primary: 'MFG +2',
        secondary: 'DECADE +1',
        primarySummary: 'MFG',
        secondarySummary: 'ERA'
    },
    salaryConfig: {
        minSalary: 1,
        maxSalary: 20,
        maxStatRef: 98.0,
        normalCap: 60,
        hardCap: 45
    }
};

test('stripMascot and parseTeamKey strip mascot and extract Year + City + Decade cleanly', () => {
    assert.equal(stripMascot('2017 New England Patriots'), '2017 New England');
    assert.equal(stripMascot('1996 Chicago Bulls'), '1996 Chicago');

    const parsed1 = parseTeamKey('1996 Chicago Bulls');
    assert.equal(parsed1.year, '1996');
    assert.equal(parsed1.city, 'Chicago');
    assert.equal(parsed1.decade, 1990);
    assert.equal(parsed1.decadeLabel, '1990s');
    assert.equal(parsed1.maskedName, '1996 Chicago');

    const parsed2 = parseTeamKey('2007 New England Patriots');
    assert.equal(parsed2.year, '2007');
    assert.equal(parsed2.city, 'New England');
    assert.equal(parsed2.decade, 2000);
    assert.equal(parsed2.decadeLabel, '2000s');
});

test('split re-rolls: pickRespinYearKey and pickRespinCityKey with smart fallback', () => {
    const rawKeys = [
        '1996 Chicago Bulls',
        '1997 Chicago Bulls',
        '1996 Seattle SuperSonics',
        '1994 Houston Rockets',
        '1986 Boston Celtics'
    ];
    const index = buildParsedTeamIndex(rawKeys);

    const nextYearKey = pickRespinYearKey('1996 Chicago Bulls', index, () => 0);
    assert.equal(nextYearKey, '1997 Chicago Bulls');

    const fallbackYearKey = pickRespinYearKey('1994 Houston Rockets', index, () => 0);
    assert.ok(fallbackYearKey === '1996 Chicago Bulls' || fallbackYearKey === '1996 Seattle SuperSonics');

    const nextCityKey = pickRespinCityKey('1996 Chicago Bulls', index, () => 0);
    assert.equal(nextCityKey, '1996 Seattle SuperSonics');

    const decadeCityKey = pickRespinCityKey('1994 Houston Rockets', index, () => 0);
    assert.ok(decadeCityKey.startsWith('199'));
    assert.notEqual(decadeCityKey, '1994 Houston Rockets');
});

test('position filter pills and flex WR1/WR2 mapping', () => {
    const roster = { QB: null, RB: null, WR1: null, WR2: null, TE: null, DST: null };
    assert.equal(positionMatchesFilter('WR1', 'WR', GRIDIRON_CONFIG), true);
    assert.equal(positionMatchesFilter('WR2', 'WR', GRIDIRON_CONFIG), true);
    assert.equal(positionMatchesFilter('QB', 'WR', GRIDIRON_CONFIG), false);
    assert.equal(positionMatchesFilter('QB', 'ALL', GRIDIRON_CONFIG), true);

    assert.equal(isPositionAvailableInRoster('WR', roster, GRIDIRON_CONFIG), true);
    assert.equal(resolveSlotForPosition('WR2', roster, GRIDIRON_CONFIG), 'WR1');
    roster.WR1 = { name: 'Jerry Rice', position: 'WR1', av_score: 20 };
    assert.equal(resolveSlotForPosition('WR1', roster, GRIDIRON_CONFIG), 'WR2');
    roster.WR2 = { name: 'Randy Moss', position: 'WR2', av_score: 18 };
    assert.equal(isPositionAvailableInRoster('WR', roster, GRIDIRON_CONFIG), false);
});

test('Salary Cap scaling and budget calculation for Gridiron ($85M/$68M) and Hardwood ($95M/$75M)', () => {
    assert.equal(isSalaryCapMode('cap_normal'), true);
    assert.equal(isSalaryCapMode('cap_hard'), true);
    assert.equal(isSalaryCapMode('classic'), false);

    assert.equal(getSalaryCapLimit('cap_normal', GRIDIRON_CONFIG), 85);
    assert.equal(getSalaryCapLimit('cap_hard', GRIDIRON_CONFIG), 68);
    assert.equal(getSalaryCapLimit('cap_normal', HARDWOOD_CONFIG), 95);
    assert.equal(getSalaryCapLimit('cap_hard', HARDWOOD_CONFIG), 75);

    const lowAvPlayer = { name: 'Depth TE', position: 'TE', av_score: 0 };
    const maxAvPlayer = { name: 'MVP QB', position: 'QB', av_score: 22 };
    assert.equal(calculatePlayerSalary(lowAvPlayer, GRIDIRON_CONFIG), 1);
    assert.equal(calculatePlayerSalary(maxAvPlayer, GRIDIRON_CONFIG), 25);

    const maxWsPlayer = { name: '1996 Jordan', position: 'SG', ws_score: 20.4 };
    assert.equal(calculatePlayerSalary(maxWsPlayer, HARDWOOD_CONFIG), 30);

    const capRoster = {
        QB: { name: 'MVP QB', position: 'QB', av_score: 22, draftedSalary: 25 },
        RB: { name: 'Star RB', position: 'RB', av_score: 16, draftedSalary: 18 },
        WR1: null,
        WR2: null,
        TE: null,
        DST: null
    };
    const capStatus = calculateCapStatus(capRoster, 'cap_hard', GRIDIRON_CONFIG);
    assert.equal(capStatus.totalCap, 68);
    assert.equal(capStatus.spent, 43);
    assert.equal(capStatus.remaining, 25);
    assert.equal(capStatus.openSlots, 4);
    // 4 open slots left means 3 slots after this pick must reserve $1M each -> maxAffordableForNextPick = 25 - 3 = 22
    assert.equal(capStatus.maxAffordableForNextPick, 22);
});

test('Neon Chemistry Links calculate +2 for Same City (Cyan) and +1 for Same Decade (Amber)', () => {
    const hardwoodRoster = {
        PG: { name: 'Steve Kerr', position: 'PG', ws_score: 8.4, teamKey: '1996 Chicago Bulls' },
        SG: { name: 'Michael Jordan', position: 'SG', ws_score: 20.4, teamKey: '1989 Chicago Bulls' },
        SF: { name: 'Detlef Schrempf', position: 'SF', ws_score: 10.2, teamKey: '1996 Seattle SuperSonics' },
        PF: null,
        C: null
    };

    const chem = calculateRosterChemistry(hardwoodRoster, HARDWOOD_CONFIG);
    // PG (1996 Chicago) + SG (1989 Chicago) -> Same City (+2, Cyan)
    // PG (1996 Chicago) + SF (1996 Seattle) -> Same Decade 1990s (+1, Amber)
    // Total = +3 CHEM
    assert.equal(chem.cityLinksCount, 1);
    assert.equal(chem.decadeLinksCount, 1);
    assert.equal(chem.totalBonus, 3);
    assert.equal(chem.links.length, 2);
    assert.ok(chem.scoreBoost > 0);
});

test('weighted and cumulative scoring with live projected record in Classic vs IQ mode', () => {
    const gridironRoster = {
        QB: { name: 'Tom Brady', position: 'QB', av_score: 19.5 },
        RB: null, WR1: null, WR2: null, TE: null, DST: null
    };
    assert.equal(calculateProjectedRecord(gridironRoster, GRIDIRON_CONFIG, 'classic').formatted, '17-0');
    assert.equal(calculateProjectedRecord(gridironRoster, GRIDIRON_CONFIG, 'gridironiq').formatted, '-- / --');

    const hardwoodRoster = {
        PG: { name: 'Stephen Curry', position: 'PG', ws_score: 10.8 },
        SG: { name: 'Michael Jordan', position: 'SG', ws_score: 10.8 },
        SF: null, PF: null, C: null
    };
    assert.equal(calculateProjectedRecord(hardwoodRoster, HARDWOOD_CONFIG, 'classic').formatted, '82-0');
    assert.equal(calculateProjectedRecord(hardwoodRoster, HARDWOOD_CONFIG, 'hoopiq').formatted, '-- / --');
});

test('post-game scouting report identifies highest strength and lowest weakness', () => {
    const roster = {
        QB: { name: 'Patrick Mahomes', position: 'QB', av_score: 22 },
        RB: { name: 'Barry Sanders', position: 'RB', av_score: 16 },
        WR1: { name: 'Jerry Rice', position: 'WR1', av_score: 18 },
        WR2: { name: 'Marvin Harrison', position: 'WR2', av_score: 15 },
        TE: { name: 'Backup TE', position: 'TE', av_score: 4 },
        DST: { name: '85 Bears', position: 'DST', av_score: 20 }
    };

    const report = generateScoutingReport(roster, GRIDIRON_CONFIG);
    assert.equal(report.strengthSlot, 'QB');
    assert.equal(report.strengthTitle, 'Elite Quarterback Play');
    assert.equal(report.weaknessSlot, 'TE');
    assert.equal(report.weaknessTitle, 'Limited Red-Zone Tight End Play');
});

test('personal best tracker persists highest win total per sport and mode including Salary Cap', () => {
    const store = new Map();
    const mockStorage = {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, v)
    };

    assert.equal(readPersonalBest('hardwood', 'classic', mockStorage), null);
    savePersonalBestIfHigher('hardwood', 'classic', 64, 18, 45.2, mockStorage);
    assert.equal(readPersonalBest('hardwood', 'classic', mockStorage).wins, 64);

    // Salary Cap modes normalize to 'cap' personal best key
    savePersonalBestIfHigher('hardwood', 'cap_normal', 68, 14, 48.0, mockStorage);
    assert.equal(readPersonalBest('hardwood', 'cap', mockStorage).wins, 68);
    savePersonalBestIfHigher('hardwood', 'cap_hard', 72, 10, 50.1, mockStorage);
    assert.equal(readPersonalBest('hardwood', 'cap', mockStorage).wins, 72);
});

test('Hardwood leaderboard payload saves hoopiq under mode "hoopiq" consistently', () => {
    const mockUser = {
        email: 'operator@terminalsoftware.online',
        user_metadata: { operator_handle: 'C_BASS' }
    };
    const payload = buildLeaderboardPayload(mockUser, 'hoopiq', 74, 8, 49.56, HARDWOOD_CONFIG);
    assert.equal(payload.mode, 'hoopiq');
    assert.equal(payload.total_ws, 49.6);
});

test('Baseball (diamond) flex OF -> OF1/OF2 mapping, 162-game math, and $110M/$85M salary cap', () => {
    const roster = { C: null, INF: null, OF1: null, OF2: null, SP: null, RP: null };
    assert.equal(positionMatchesFilter('OF', 'OF', BASEBALL_CONFIG), true);
    assert.equal(positionMatchesFilter('OF1', 'OF', BASEBALL_CONFIG), true);
    assert.equal(positionMatchesFilter('SP', 'OF', BASEBALL_CONFIG), false);

    assert.equal(resolveSlotForPosition('OF', roster, BASEBALL_CONFIG), 'OF1');
    roster.OF1 = { name: 'Babe Ruth', pos: 'OF', war_score: 12.6 };
    assert.equal(resolveSlotForPosition('OF', roster, BASEBALL_CONFIG), 'OF2');
    roster.OF2 = { name: 'Mookie Betts', pos: 'OF', war_score: 8.6 };
    assert.equal(isPositionAvailableInRoster('OF', roster, BASEBALL_CONFIG), false);

    assert.equal(getSalaryCapLimit('cap_normal', BASEBALL_CONFIG), 110);
    assert.equal(getSalaryCapLimit('cap_hard', BASEBALL_CONFIG), 85);

    const coords = getFormationCoordinates('baseball');
    assert.ok(coords.C && coords.INF && coords.OF1 && coords.OF2 && coords.SP && coords.RP);
});

test('Hockey (rink) flex D -> D1/D2 mapping, 82-game math, and $88M/$70M salary cap', () => {
    const roster = { C: null, LW: null, RW: null, D1: null, D2: null, G: null };
    assert.equal(positionMatchesFilter('D', 'D', HOCKEY_CONFIG), true);
    assert.equal(positionMatchesFilter('D2', 'D', HOCKEY_CONFIG), true);
    assert.equal(resolveSlotForPosition('D', roster, HOCKEY_CONFIG), 'D1');
    roster.D1 = { name: 'Bobby Orr', pos: 'D', ps_score: 16.4 };
    assert.equal(resolveSlotForPosition('D', roster, HOCKEY_CONFIG), 'D2');
    roster.D2 = { name: 'Nicklas Lidstrom', pos: 'D', ps_score: 13.8 };
    assert.equal(isPositionAvailableInRoster('D', roster, HOCKEY_CONFIG), false);

    assert.equal(getSalaryCapLimit('cap_normal', HOCKEY_CONFIG), 88);
    assert.equal(getSalaryCapLimit('cap_hard', HOCKEY_CONFIG), 70);

    const coords = getFormationCoordinates('hockey');
    assert.ok(coords.C && coords.LW && coords.RW && coords.D1 && coords.D2 && coords.G);
});

test('NASCAR (apex) manufacturer chemistry (+2 MFG / +1 DECADE), 4-bay layout, and Top-5s seasonUnit', () => {
    assert.equal(detectManufacturerInString('1998 Hendrick Chevrolet Garage'), 'Chevrolet');
    assert.equal(detectManufacturerInString('1987 RCR Chevrolet Garage'), 'Chevrolet');
    assert.equal(detectManufacturerInString('1997 Roush Ford Garage'), 'Ford');
    assert.equal(detectManufacturerInString('2019 Gibbs Toyota Garage'), 'Toyota');

    const nascarRoster = {
        LEAD: { name: 'Jeff Gordon', pos: 'LEAD', rating_score: 99.4, teamKey: '1998 Hendrick Chevrolet Garage' },
        NO2: { name: 'Dale Earnhardt', pos: 'NO2', rating_score: 99.2, teamKey: '1987 RCR Chevrolet Garage' },
        NO3: { name: 'Mark Martin', pos: 'NO3', rating_score: 96.1, teamKey: '1997 Roush Ford Garage' },
        CREW: null
    };

    const chem = calculateRosterChemistry(nascarRoster, NASCAR_CONFIG);
    // LEAD (1998 Chevrolet) + NO2 (1987 Chevrolet) -> Same Manufacturer (+2, Cyan)
    // LEAD (1998 Chevrolet) + NO3 (1997 Ford) -> Same Decade 1990s (+1, Amber)
    assert.equal(chem.cityLinksCount, 1);
    assert.equal(chem.decadeLinksCount, 1);
    assert.equal(chem.totalBonus, 3);
    assert.equal(chem.links[0].label, 'CHEVROLET (+2)');

    assert.equal(getSalaryCapLimit('cap_normal', NASCAR_CONFIG), 60);
    assert.equal(getSalaryCapLimit('cap_hard', NASCAR_CONFIG), 45);
    assert.equal(formatSeasonRecord(30, 6, NASCAR_CONFIG), '30-6');

    const coords = getFormationCoordinates('nascar');
    assert.ok(coords.LEAD && coords.NO2 && coords.NO3 && coords.CREW);
});

test('Custom Color-Coded Sport SVG Emblem Engine & Championship Trophy SVG across all 5 sports', () => {
    const lvColors = resolveEmblemColors('2022 Las Vegas');
    assert.deepEqual(lvColors, ['#1e293b', '#cbd5e1']);

    const baltColors = resolveEmblemColors('2000 Baltimore');
    assert.deepEqual(baltColors, ['#581c87', '#f59e0b']);

    const kcColors = resolveEmblemColors('2019 Kansas City');
    assert.deepEqual(kcColors, ['#dc2626', '#facc15']);

    const chevyColors = resolveEmblemColors('1998 Chevrolet');
    assert.deepEqual(chevyColors, ['#eab308', '#111827']);

    for (const sport of ['gridiron', 'hardwood', 'baseball', 'hockey', 'nascar']) {
        const emblem = getTeamEmblemSvg(sport, '1996 Chicago', 'w-6 h-6');
        assert.ok(emblem.includes('<svg'));
        assert.ok(emblem.includes('#dc2626'));
        const trophy = getTrophySvg(sport, 'w-14 h-14');
        assert.ok(trophy.includes('<svg'));
        assert.ok(trophy.includes('#facc15'));
    }
});

test('Season schedule calibration, playoff seeding, play-by-play highlights, and 4-round playoff bracket', () => {
    const sampleDb = {
        '2007 New England Patriots': [{ name: 'Tom Brady', position: 'QB', av_score: 21 }],
        '1985 Chicago Bears': [{ name: 'Walter Payton', position: 'RB', av_score: 18 }],
        '2000 Baltimore Ravens': [{ name: 'Ray Lewis', position: 'DST', av_score: 20 }],
        '2019 Kansas City Chiefs': [{ name: 'Patrick Mahomes', position: 'QB', av_score: 19 }],
        '1992 Dallas Cowboys': [{ name: 'Emmitt Smith', position: 'RB', av_score: 17 }],
        '1996 Green Bay Packers': [{ name: 'Brett Favre', position: 'QB', av_score: 18 }]
    };

    const sampleRoster = {
        QB: { name: 'Patrick Mahomes', position: 'QB', av_score: 22, teamKey: '2019 Kansas City Chiefs' },
        RB: { name: 'Barry Sanders', position: 'RB', av_score: 18, teamKey: '1997 Detroit Lions' },
        WR1: { name: 'Jerry Rice', position: 'WR1', av_score: 20, teamKey: '1989 San Francisco 49ers' },
        WR2: { name: 'Randy Moss', position: 'WR2', av_score: 19, teamKey: '2007 New England Patriots' },
        TE: { name: 'Travis Kelce', position: 'TE', av_score: 16, teamKey: '2019 Kansas City Chiefs' },
        DST: { name: '1985 Chicago', position: 'DST', av_score: 21, teamKey: '1985 Chicago Bears' }
    };

    // 17-0 Undefeated Gridiron schedule
    const gridiron17 = generateSeasonSchedule(sampleRoster, 17, 0, sampleDb, GRIDIRON_CONFIG);
    assert.equal(gridiron17.rows.length, 17);
    assert.equal(gridiron17.rows[16].cumulativeWins, 17);
    assert.equal(gridiron17.rows[16].cumulativeLosses, 0);
    // Ensure stripMascot was applied to opponent names
    assert.ok(!gridiron17.rows[0].opponentCity.includes('PATRIOTS'));

    const seed1 = determinePlayoffSeeding(17, GRIDIRON_CONFIG);
    assert.equal(seed1.qualified, true);
    assert.equal(seed1.seed, 1);
    assert.equal(seed1.hasFirstRoundBye, true);

    const missedSeed = determinePlayoffSeeding(6, GRIDIRON_CONFIG);
    assert.equal(missedSeed.qualified, false);

    // 82-game Hardwood schedule
    const hardwood65 = generateSeasonSchedule({}, 65, 17, { '1996 Chicago Bulls': [], '1986 Boston Celtics': [] }, HARDWOOD_CONFIG);
    assert.equal(hardwood65.totalGames, 82);
    assert.equal(hardwood65.rows[hardwood65.rows.length - 1].cumulativeWins, 65);
    assert.equal(hardwood65.rows[hardwood65.rows.length - 1].cumulativeLosses, 17);

    // 162-game Baseball schedule
    const baseball104 = generateSeasonSchedule({}, 104, 58, { '1927 New York Yankees': [], '2004 Boston Red Sox': [] }, BASEBALL_CONFIG);
    assert.equal(baseball104.totalGames, 162);
    assert.equal(baseball104.rows[baseball104.rows.length - 1].cumulativeWins, 104);
    assert.equal(baseball104.rows[baseball104.rows.length - 1].cumulativeLosses, 58);

    // 36-race NASCAR schedule
    const nascar28 = generateSeasonSchedule({}, 28, 8, { '1998 Hendrick Chevrolet Garage': [] }, NASCAR_CONFIG);
    assert.equal(nascar28.rows.length, 36);
    assert.equal(nascar28.rows[35].cumulativeWins, 28);
    assert.ok(nascar28.rows[0].opponentCity.includes('DAYTONA'));

    // Live Play-by-Play Highlight uses actual drafted player names
    const highlight = generatePlayByPlayHighlight(sampleRoster, GRIDIRON_CONFIG, { rowIndex: 0, isWin: true }, () => 0);
    assert.ok(
        highlight.includes('PATRICK MAHOMES') ||
        highlight.includes('JERRY RICE') ||
        highlight.includes('BARRY SANDERS') ||
        highlight.includes('1985 CHICAGO')
    );

    // 4-Round Playoff Bracket for undefeated Seed #1 Gridiron team (with Round 1 Bye & Championship victory)
    const bracket = generatePlayoffBracket(sampleRoster, 17, seed1, sampleDb, GRIDIRON_CONFIG);
    assert.equal(bracket.rounds.length, 4);
    assert.equal(bracket.rounds[0].isBye, true);
    assert.equal(bracket.isChampion, true);
    assert.equal(bracket.championshipTitle, 'GRIDIRON BOWL CHAMPIONS');
});


