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
    buildLeaderboardPayload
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
