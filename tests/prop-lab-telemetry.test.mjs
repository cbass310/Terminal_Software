import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const propLab = require('../assets/js/player-prop-lab.js');

test('computePropRangeMetrics & renderPropRangeBarHtml scale gamelog bounds, fallback ±35%, and lean colors cleanly', () => {
    const overPlayer = {
        league: 'nba',
        benchmark_line: 22.5,
        expected_primary: 26.5,
        over_prob: 65,
        under_prob: 35,
        gamelog_json: [{ pts: 10 }, { pts: 20 }, { pts: 30 }, { pts: 25 }]
    };
    const overMetrics = propLab.computePropRangeMetrics(overPlayer, 'nba');
    assert.equal(overMetrics.minVal, 10);
    assert.equal(overMetrics.maxVal, 30);
    assert.equal(overMetrics.lean, 'OVER');
    assert.equal(overMetrics.isOverLean, true);
    assert.equal(overMetrics.usedFallback, false);
    assert.ok(overMetrics.projPct > overMetrics.linePct);

    const overHtml = propLab.renderPropRangeBarHtml(overPlayer, 'nba');
    assert.match(overHtml, /prop-range-row/);
    assert.match(overHtml, /#22d3ee/);
    assert.match(overHtml, /#10b981/);

    // Empty gamelog falls back to ±35% around line and amber UNDER lean
    const fallbackUnderPlayer = {
        league: 'nfl',
        benchmark_line: 200,
        expected_primary: 175,
        over_prob: 38,
        under_prob: 62,
        gamelog_json: []
    };
    const underMetrics = propLab.computePropRangeMetrics(fallbackUnderPlayer, 'nfl');
    assert.equal(underMetrics.minVal, 130); // 200 * 0.65
    assert.equal(underMetrics.maxVal, 270); // 200 * 1.35
    assert.equal(underMetrics.lean, 'UNDER');
    assert.equal(underMetrics.usedFallback, true);
    assert.ok(underMetrics.projPct < underMetrics.linePct);

    const underHtml = propLab.renderPropRangeBarHtml(fallbackUnderPlayer, 'nfl');
    assert.match(underHtml, /#f59e0b/);
});

test('computeSampleReliability classifies HIGH, MED, and VOLATILE tiers accurately using games_played and CV', () => {
    // HIGH: >= 12 games and CV <= 0.30
    const steadyLog = Array.from({ length: 15 }, (_, i) => ({ pts: i % 2 === 0 ? 24 : 26 }));
    const highRel = propLab.computeSampleReliability({ league: 'nba', games_played: 30, gamelog_json: steadyLog }, 'nba');
    assert.equal(highRel.tier, 'HIGH');
    assert.ok(highRel.cv <= 0.30);
    assert.match(propLab.renderSampleReliabilityPillHtml({ league: 'nba', games_played: 30, gamelog_json: steadyLog }, 'nba'), /data-prop-reliability="HIGH"/);

    // MED (sample 6-11 GP even with low CV)
    const medSampleLog = Array.from({ length: 8 }, (_, i) => ({ pts: i % 2 === 0 ? 20 : 22 }));
    const medRelGp = propLab.computeSampleReliability({ league: 'nba', games_played: 8, gamelog_json: medSampleLog }, 'nba');
    assert.equal(medRelGp.tier, 'MED');

    // MED (variance 0.30 < CV <= 0.45 with >= 12 GP)
    // mean = 20, values alternating 13 and 27 -> stdDev = 7 -> CV = 0.35
    const modVarLog = Array.from({ length: 14 }, (_, i) => ({ pts: i % 2 === 0 ? 13 : 27 }));
    const medRelCv = propLab.computeSampleReliability({ league: 'nba', games_played: 24, gamelog_json: modVarLog }, 'nba');
    assert.equal(medRelCv.tier, 'MED');
    assert.ok(medRelCv.cv > 0.30 && medRelCv.cv <= 0.45);

    // VOLATILE (< 6 games)
    const tinyLog = [{ pts: 20 }, { pts: 21 }, { pts: 19 }, { pts: 22 }];
    const volGp = propLab.computeSampleReliability({ league: 'nba', games_played: 4, gamelog_json: tinyLog }, 'nba');
    assert.equal(volGp.tier, 'VOLATILE');

    // VOLATILE (CV > 0.45) — mean = 20, values alternating 5 and 35 -> stdDev = 15 -> CV = 0.75
    const wildLog = Array.from({ length: 16 }, (_, i) => ({ pts: i % 2 === 0 ? 5 : 35 }));
    const volCv = propLab.computeSampleReliability({ league: 'nba', games_played: 24, gamelog_json: wildLog }, 'nba');
    assert.equal(volCv.tier, 'VOLATILE');
    assert.ok(volCv.cv > 0.45);
});

test('computeCorrelationClusters detects >=3 same-team or same-game directional clusters and ignores smaller groups', () => {
    const mockPlayers = [
        // 4 BOS OVERS
        { team_abbr: 'BOS', opponent_abbr: 'NYK', over_prob: 62, under_prob: 38, expected_primary: 28, benchmark_line: 25.5 },
        { team_abbr: 'BOS', opponent_abbr: 'NYK', over_prob: 60, under_prob: 40, expected_primary: 21, benchmark_line: 19.5 },
        { team_abbr: 'BOS', opponent_abbr: 'NYK', over_prob: 59, under_prob: 41, expected_primary: 17, benchmark_line: 15.5 },
        { team_abbr: 'BOS', opponent_abbr: 'NYK', over_prob: 56, under_prob: 44, expected_primary: 14, benchmark_line: 12.5 },
        // 3 LAL UNDERS
        { team_abbr: 'LAL', opponent_abbr: 'DEN', over_prob: 39, under_prob: 61, expected_primary: 22, benchmark_line: 24.5 },
        { team_abbr: 'LAL', opponent_abbr: 'DEN', over_prob: 42, under_prob: 58, expected_primary: 16, benchmark_line: 18.5 },
        { team_abbr: 'LAL', opponent_abbr: 'DEN', over_prob: 44, under_prob: 56, expected_primary: 11, benchmark_line: 12.5 },
        // 2 MIA + 1 PHI same-game OVER cluster = 3 MIA/PHI GAME OVERS
        { team_abbr: 'MIA', opponent_abbr: 'PHI', over_prob: 63, under_prob: 37, expected_primary: 24, benchmark_line: 21.5 },
        { team_abbr: 'MIA', opponent_abbr: 'PHI', over_prob: 57, under_prob: 43, expected_primary: 18, benchmark_line: 16.5 },
        { team_abbr: 'PHI', opponent_abbr: 'MIA', over_prob: 61, under_prob: 39, expected_primary: 27, benchmark_line: 24.5 },
        // Only 2 GSW OVERS (below threshold)
        { team_abbr: 'GSW', opponent_abbr: 'PHX', over_prob: 60, under_prob: 40, expected_primary: 29, benchmark_line: 26.5 },
        { team_abbr: 'GSW', opponent_abbr: 'PHX', over_prob: 58, under_prob: 42, expected_primary: 15, benchmark_line: 13.5 }
    ];

    const res = propLab.computeCorrelationClusters(mockPlayers);
    assert.equal(res.hasClusters, true);
    assert.match(res.summaryText, /4 BOS OVERS/);
    assert.match(res.summaryText, /3 LAL UNDERS/);
    assert.match(res.summaryText, /3 MIA\/PHI GAME OVERS/);
    assert.doesNotMatch(res.summaryText, /GSW/);

    const noCluster = propLab.computeCorrelationClusters(mockPlayers.slice(-2));
    assert.equal(noCluster.hasClusters, false);
    assert.equal(noCluster.summaryText, '');

    const propJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'player-prop-lab.js'), 'utf8');
    assert.match(propJs, /id="props-correlation-banner"/);
    assert.match(propJs, /id="props-correlation-more-btn"/);
    assert.match(propJs, /id="props-correlation-dismiss-btn"/);

    // >4 clusters caps visible topClusters at 4 sorted by count desc and surfaces hiddenCount
    const manyClusterPlayers = [
        ...mockPlayers,
        { team_abbr: 'MIL', opponent_abbr: 'ORL', over_prob: 65, under_prob: 35, expected_primary: 31, benchmark_line: 27.5 },
        { team_abbr: 'MIL', opponent_abbr: 'ORL', over_prob: 64, under_prob: 36, expected_primary: 21, benchmark_line: 18.5 },
        { team_abbr: 'MIL', opponent_abbr: 'ORL', over_prob: 62, under_prob: 38, expected_primary: 16, benchmark_line: 13.5 },
        { team_abbr: 'MIL', opponent_abbr: 'ORL', over_prob: 60, under_prob: 40, expected_primary: 14, benchmark_line: 11.5 },
        { team_abbr: 'MIL', opponent_abbr: 'ORL', over_prob: 59, under_prob: 41, expected_primary: 12, benchmark_line: 9.5 },
        { team_abbr: 'CLE', opponent_abbr: 'IND', over_prob: 35, under_prob: 65, expected_primary: 18, benchmark_line: 21.5 },
        { team_abbr: 'CLE', opponent_abbr: 'IND', over_prob: 37, under_prob: 63, expected_primary: 14, benchmark_line: 16.5 },
        { team_abbr: 'CLE', opponent_abbr: 'IND', over_prob: 38, under_prob: 62, expected_primary: 11, benchmark_line: 13.5 },
        { team_abbr: 'CLE', opponent_abbr: 'IND', over_prob: 40, under_prob: 60, expected_primary: 9, benchmark_line: 11.5 },
        { team_abbr: 'OKC', opponent_abbr: 'MEM', over_prob: 61, under_prob: 39, expected_primary: 29, benchmark_line: 26.5 },
        { team_abbr: 'OKC', opponent_abbr: 'MEM', over_prob: 60, under_prob: 40, expected_primary: 20, benchmark_line: 17.5 },
        { team_abbr: 'OKC', opponent_abbr: 'MEM', over_prob: 58, under_prob: 42, expected_primary: 14, benchmark_line: 11.5 }
    ];
    const capped = propLab.computeCorrelationClusters(manyClusterPlayers);
    assert.equal(capped.topClusters.length, 4);
    assert.equal(capped.topClusters[0].label, '5 MIL OVERS');
    assert.ok(capped.hiddenCount >= 2);
    assert.equal(capped.extraClusters.length, capped.hiddenCount);
    assert.match(capped.compactSummaryText, /5 MIL OVERS/);
    assert.ok(capped.compactSummaryText.split(' • ').length <= 4);
});
