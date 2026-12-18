import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rootDir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

const YatzyEngine = require(path.join(rootDir, 'yatzy', 'yatzy-engine.js'));

function loadCardEngineInSandbox() {
    const code = fs.readFileSync(path.join(rootDir, 'assets', 'js', 'card-engine.js'), 'utf8');
    const storage = new Map();
    const sandbox = {
        window: {},
        document: {
            readyState: 'loading',
            addEventListener() {},
            getElementById() { return null; },
            querySelectorAll() { return []; },
            head: { appendChild() {} },
            body: { appendChild() {} },
            createElement() { return { style: {}, classList: { add() {}, remove() {} } }; }
        },
        localStorage: {
            getItem: (k) => (storage.has(k) ? storage.get(k) : null),
            setItem: (k, v) => storage.set(k, String(v)),
            removeItem: (k) => storage.delete(k)
        },
        CustomEvent: function CustomEvent(name, detail) { this.name = name; this.detail = detail; },
        console,
        Math,
        Date,
        Set,
        Map,
        Array,
        Object,
        String,
        Number,
        Boolean
    };
    sandbox.window = sandbox;
    sandbox.self = sandbox;
    vm.runInNewContext(code, sandbox);
    return sandbox.TerminalCardEngine;
}

test('Upper section scoring (Ones through Sixes) and 63-point +35 bonus threshold', () => {
    const empty = YatzyEngine.createEmptyScorecard();

    assert.equal(YatzyEngine.calculateCategoryScore('ones', [1, 1, 3, 4, 1], empty), 3);
    assert.equal(YatzyEngine.calculateCategoryScore('twos', [2, 2, 2, 5, 6], empty), 6);
    assert.equal(YatzyEngine.calculateCategoryScore('threes', [3, 3, 3, 3, 1], empty), 12);
    assert.equal(YatzyEngine.calculateCategoryScore('fours', [4, 4, 2, 6, 1], empty), 8);
    assert.equal(YatzyEngine.calculateCategoryScore('fives', [5, 5, 5, 5, 5], empty), 25);
    assert.equal(YatzyEngine.calculateCategoryScore('sixes', [6, 6, 6, 1, 2], empty), 18);

    // 62 points -> no bonus
    const below = { ...empty, ones: 2, twos: 6, threes: 9, fours: 12, fives: 15, sixes: 18 };
    const belowSummary = YatzyEngine.computeScoreSummary(below, 0);
    assert.equal(belowSummary.upperSum, 62);
    assert.equal(belowSummary.upperBonus, 0);
    assert.equal(belowSummary.upperRemainingForBonus, 1);

    // 63 points -> +35 bonus
    const exact = { ...empty, ones: 3, twos: 6, threes: 9, fours: 12, fives: 15, sixes: 18 };
    const exactSummary = YatzyEngine.computeScoreSummary(exact, 0);
    assert.equal(exactSummary.upperSum, 63);
    assert.equal(exactSummary.upperBonus, 35);
    assert.equal(exactSummary.upperTotal, 98);
    assert.equal(exactSummary.upperRemainingForBonus, 0);
});

test('Lower section scoring: 3K, 4K, Full House, Small/Large Straights, Yatzy, Chance', () => {
    const empty = YatzyEngine.createEmptyScorecard();

    // 3 of a Kind & 4 of a Kind
    assert.equal(YatzyEngine.calculateCategoryScore('three_of_a_kind', [4, 4, 4, 2, 6], empty), 20);
    assert.equal(YatzyEngine.calculateCategoryScore('three_of_a_kind', [4, 4, 2, 2, 6], empty), 0);
    assert.equal(YatzyEngine.calculateCategoryScore('four_of_a_kind', [5, 5, 5, 5, 2], empty), 22);
    assert.equal(YatzyEngine.calculateCategoryScore('four_of_a_kind', [5, 5, 5, 2, 2], empty), 0);

    // Full House (exact 3 + 2, NOT 5 of a kind unless Joker unlocked)
    assert.equal(YatzyEngine.calculateCategoryScore('full_house', [3, 3, 3, 6, 6], empty), 25);
    assert.equal(YatzyEngine.calculateCategoryScore('full_house', [3, 3, 3, 3, 3], empty), 0);

    // Small Straight (unordered & with duplicates)
    assert.equal(YatzyEngine.calculateCategoryScore('small_straight', [4, 2, 1, 3, 2], empty), 30);
    assert.equal(YatzyEngine.calculateCategoryScore('small_straight', [5, 3, 2, 4, 5], empty), 30);
    assert.equal(YatzyEngine.calculateCategoryScore('small_straight', [6, 4, 5, 3, 1], empty), 30);
    assert.equal(YatzyEngine.calculateCategoryScore('small_straight', [1, 2, 3, 5, 6], empty), 0);

    // Large Straight (1-5 and 2-6)
    assert.equal(YatzyEngine.calculateCategoryScore('large_straight', [5, 3, 1, 4, 2], empty), 40);
    assert.equal(YatzyEngine.calculateCategoryScore('large_straight', [2, 6, 4, 3, 5], empty), 40);
    assert.equal(YatzyEngine.calculateCategoryScore('large_straight', [1, 2, 3, 4, 4], empty), 0);

    // Yatzy & Chance
    assert.equal(YatzyEngine.calculateCategoryScore('yatzy', [6, 6, 6, 6, 6], empty), 50);
    assert.equal(YatzyEngine.calculateCategoryScore('yatzy', [6, 6, 6, 6, 5], empty), 0);
    assert.equal(YatzyEngine.calculateCategoryScore('chance', [1, 3, 4, 5, 6], empty), 19);
});

test('Extra Yatzy +100 automatic bonus and Joker scoring rules', () => {
    // Case A: Already scored 50 in Yatzy, rolls five 4s, Fours (Upper) is still open
    const scoresOpenUpper = { ...YatzyEngine.createEmptyScorecard(), yatzy: 50 };
    const dice4s = [4, 4, 4, 4, 4];
    const jokerA = YatzyEngine.getJokerContext(dice4s, scoresOpenUpper);
    assert.equal(jokerA.earnsExtraYatzyBonus, true);
    assert.equal(jokerA.matchingUpperOpen, true);
    assert.equal(jokerA.jokerLowerUnlocked, false);
    assert.equal(YatzyEngine.calculateCategoryScore('fours', dice4s, scoresOpenUpper), 20);
    assert.equal(YatzyEngine.calculateCategoryScore('full_house', dice4s, scoresOpenUpper), 0);

    // Case B: Matching Upper (Fours) is already filled -> Joker unlocks FH 25 / SmStr 30 / LgStr 40
    const scoresFilledUpper = { ...scoresOpenUpper, fours: 12 };
    const jokerB = YatzyEngine.getJokerContext(dice4s, scoresFilledUpper);
    assert.equal(jokerB.earnsExtraYatzyBonus, true);
    assert.equal(jokerB.matchingUpperOpen, false);
    assert.equal(jokerB.jokerLowerUnlocked, true);
    assert.equal(YatzyEngine.calculateCategoryScore('full_house', dice4s, scoresFilledUpper), 25);
    assert.equal(YatzyEngine.calculateCategoryScore('small_straight', dice4s, scoresFilledUpper), 30);
    assert.equal(YatzyEngine.calculateCategoryScore('large_straight', dice4s, scoresFilledUpper), 40);

    // Applying the Extra Yatzy awards +100 automatically in state machine
    const state = YatzyEngine.createGameState({ mode: 'classic', seed: 1234 });
    state.player.scores.yatzy = 50;
    state.player.scores.fours = 12;
    state.dice = [4, 4, 4, 4, 4];
    state.hasRolledThisTurn = true;
    state.rollsLeft = 2;

    const res = YatzyEngine.applyCategoryScore(state, 'large_straight', 'player');
    assert.equal(res.ok, true);
    assert.equal(res.points, 40);
    assert.equal(res.extraYatzyAwarded, true);
    assert.equal(state.player.extraYatzyCount, 1);
    assert.equal(res.summary.extraYatzyBonus, 100);
    assert.equal(res.summary.totalYatzys, 2);
    assert.equal(res.summary.grandTotal, 50 + 12 + 40 + 100);

    // Case C: If player scratched Yatzy (0), another 5-of-a-kind does NOT award +100 bonus
    const scoresZeroYatzy = { ...YatzyEngine.createEmptyScorecard(), yatzy: 0, fours: 12 };
    const jokerC = YatzyEngine.getJokerContext(dice4s, scoresZeroYatzy);
    assert.equal(jokerC.earnsExtraYatzyBonus, false);
    assert.equal(jokerC.jokerLowerUnlocked, false);
});

test('Daily Slate determinism via TerminalCardEngine.getDailySeed()', () => {
    const CardEngine = loadCardEngineInSandbox();
    const seedA = CardEngine.getDailySeed('YATZY_2026-08-15');
    const seedB = CardEngine.getDailySeed('YATZY_2026-08-15');
    const seedOther = CardEngine.getDailySeed('YATZY_2026-08-16');

    assert.equal(seedA, seedB);
    assert.notEqual(seedA, seedOther);

    const game1 = YatzyEngine.createGameState({ mode: 'daily', dateStr: '2026-08-15', seed: seedA });
    const game2 = YatzyEngine.createGameState({ mode: 'daily', dateStr: '2026-08-15', seed: seedB });

    const r1 = YatzyEngine.rollDiceForState(game1, 'player');
    const r2 = YatzyEngine.rollDiceForState(game2, 'player');
    assert.deepEqual(r1.dice, r2.dice);

    // Hold indices 0 and 4 in both games, roll again -> exact same result
    assert.equal(YatzyEngine.toggleHoldDie(game1, 0), true);
    assert.equal(YatzyEngine.toggleHoldDie(game1, 4), true);
    assert.equal(YatzyEngine.toggleHoldDie(game2, 0), true);
    assert.equal(YatzyEngine.toggleHoldDie(game2, 4), true);

    const r1b = YatzyEngine.rollDiceForState(game1, 'player');
    const r2b = YatzyEngine.rollDiceForState(game2, 'player');
    assert.deepEqual(r1b.dice, r2b.dice);
    assert.equal(r1b.dice[0], r1.dice[0]);
    assert.equal(r1b.dice[4], r1.dice[4]);
});

test('State machine guards and complete 13-round VS. Quant Bot simulation', () => {
    const state = YatzyEngine.createGameState({ mode: 'bot', seed: 987654 });

    // Cannot hold or score before rolling
    assert.equal(YatzyEngine.toggleHoldDie(state, 0), false);
    assert.equal(YatzyEngine.applyCategoryScore(state, 'chance', 'player').ok, false);

    // Play full 13 rounds for both Player and Quant Bot
    for (let round = 1; round <= 13; round++) {
        assert.equal(state.round, round);
        assert.equal(state.turnOwner, 'player');
        assert.equal(state.rollsLeft, 3);

        // Player rolls once & picks highest preview category
        const pr = YatzyEngine.rollDiceForState(state, 'player');
        assert.equal(pr.ok, true);
        const pCat = YatzyEngine.chooseBotCategory(state.dice, state.player.scores, state.player.extraYatzyCount);
        const pApply = YatzyEngine.applyCategoryScore(state, pCat, 'player');
        assert.equal(pApply.ok, true);
        assert.equal(state.turnOwner, 'bot');

        // Bot takes up to 3 smart rolls
        let bRoll = YatzyEngine.rollDiceForState(state, 'bot');
        assert.equal(bRoll.ok, true);
        for (let step = 0; step < 2; step++) {
            const holds = YatzyEngine.chooseBotHolds(state.dice, state.bot.scores, state.rollsLeft);
            assert.equal(holds.length, 5);
            state.held = holds;
            if (holds.every(Boolean)) break;
            const nextRoll = YatzyEngine.rollDiceForState(state, 'bot');
            assert.equal(nextRoll.ok, true);
        }
        const bCat = YatzyEngine.chooseBotCategory(state.dice, state.bot.scores, state.bot.extraYatzyCount);
        const bApply = YatzyEngine.applyCategoryScore(state, bCat, 'bot');
        assert.equal(bApply.ok, true);
    }

    assert.equal(state.completed, true);
    const pSum = YatzyEngine.computeScoreSummary(state.player.scores, state.player.extraYatzyCount);
    const bSum = YatzyEngine.computeScoreSummary(state.bot.scores, state.bot.extraYatzyCount);
    assert.equal(pSum.filledCount, 13);
    assert.equal(bSum.filledCount, 13);
    assert.ok(bSum.grandTotal > 100, `Expected Quant Bot to score >100 pts, got ${bSum.grandTotal}`);

    // Share summary & Rank Tiers
    assert.equal(YatzyEngine.getYatzyRankTier(280).label, '[S] GRANDMASTER');
    assert.equal(YatzyEngine.getYatzyRankTier(240).label, '[A] SHARK');
    assert.equal(YatzyEngine.getYatzyRankTier(195).label, '[B] OPERATOR');
    assert.equal(YatzyEngine.getYatzyRankTier(140).label, '[C] SOLVED');

    const share = YatzyEngine.buildShareSummary(state);
    assert.match(share, /TERMINAL YATZY/);
    assert.match(share, /BOT_QUANT/);
});

test('Ecosystem wiring, shared themes, zero version strings, and trademark compliance', () => {
    const yatzyHtml = fs.readFileSync(path.join(rootDir, 'yatzy', 'index.html'), 'utf8');
    const yatzyJs = fs.readFileSync(path.join(rootDir, 'yatzy', 'yatzy-engine.js'), 'utf8');
    const gamesHtml = fs.readFileSync(path.join(rootDir, 'games.html'), 'utf8');
    const componentsJs = fs.readFileSync(path.join(rootDir, 'assets', 'js', 'components.js'), 'utf8');

    // Never use the trademarked word anywhere in Yatzy or games.html
    const forbiddenTrademark = new RegExp('yah' + 'tzee', 'i');
    assert.equal(forbiddenTrademark.test(yatzyHtml), false, 'Forbidden trademark found in yatzy/index.html');
    assert.equal(forbiddenTrademark.test(yatzyJs), false, 'Forbidden trademark found in yatzy/yatzy-engine.js');
    assert.equal(forbiddenTrademark.test(gamesHtml), false, 'Forbidden trademark found in games.html');

    // No visible version numbers (e.g. v1.0, v2.4) in yatzy/index.html
    const visibleHtml = yatzyHtml.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
    assert.equal(/\bv\d+\.\d+\b/i.test(visibleHtml), false, 'Version number found in visible HTML');

    // Shared Terminal Software shell & card-engine integration in yatzy/index.html
    assert.ok(yatzyHtml.includes('<nav id="global-nav"'));
    assert.ok(yatzyHtml.includes('<footer id="global-footer"'));
    assert.ok(yatzyHtml.includes('../assets/js/auth.js'));
    assert.ok(yatzyHtml.includes('../assets/js/components.js'));
    assert.ok(yatzyHtml.includes('../assets/js/card-engine.js'));
    assert.ok(yatzyHtml.includes('/arcade-manifest.json'));
    assert.ok(yatzyHtml.includes('/assets/icons/arcade-icon.png'));
    assert.ok(yatzyHtml.includes('window.TerminalCardEngine'));
    assert.ok(yatzyHtml.includes('getDailySeed('));
    assert.ok(yatzyHtml.includes('openThemeModal('));
    assert.ok(yatzyHtml.includes('terminal-card-theme-change'));
    assert.ok(yatzyHtml.includes('data-tce-table-surface'));
    assert.ok(yatzyHtml.includes('terminal_best_yatzy'));
    assert.ok(yatzyHtml.includes('yatzy_leaderboard'));

    // games.html catalog & Hall of Fame wiring
    assert.ok(gamesHtml.includes("id: 'terminal-yatzy'"));
    assert.ok(gamesHtml.includes("href: 'yatzy/index.html'"));
    assert.ok(gamesHtml.includes("bestStorageKey: 'terminal_best_yatzy'"));
    assert.ok(gamesHtml.includes("table: 'yatzy_leaderboard'"));
    assert.ok(gamesHtml.includes('18 ONLINE'));

    // components.js must register '/yatzy/' in all 5 subdir arrays
    const yatzySubdirMatches = componentsJs.match(/['"]\/yatzy\/['"]/g) || [];
    assert.equal(yatzySubdirMatches.length, 5, `Expected 5 '/yatzy/' entries in components.js, found ${yatzySubdirMatches.length}`);
});
