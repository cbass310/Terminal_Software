import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const propLab = require('../assets/js/player-prop-lab.js');

test('formatTelemetryFreshness classifies <30m LIVE, 30-120m SYNCED, and >120m STALE tiers accurately', () => {
    const now = Date.parse('2026-12-31T20:00:00.000Z');

    // < 30 min: pulsing emerald LIVE • SYNCED Xm AGO
    const liveInfo = propLab.formatTelemetryFreshness('2026-12-31T19:48:00.000Z', now);
    assert.equal(liveInfo.tier, 'live');
    assert.equal(liveInfo.elapsedMinutes, 12);
    assert.equal(liveInfo.label, 'LIVE • SYNCED 12m AGO');
    assert.match(liveInfo.dotClass, /animate-pulse/);
    assert.match(liveInfo.dotClass, /#10b981/);

    // 30-120 min (45m -> SYNCED 45m AGO; 95m -> SYNCED 1h AGO)
    const recentMinInfo = propLab.formatTelemetryFreshness('2026-12-31T19:15:00.000Z', now);
    assert.equal(recentMinInfo.tier, 'recent');
    assert.equal(recentMinInfo.elapsedMinutes, 45);
    assert.equal(recentMinInfo.label, 'SYNCED 45m AGO');
    assert.doesNotMatch(recentMinInfo.dotClass, /animate-pulse/);

    const recentHrInfo = propLab.formatTelemetryFreshness('2026-12-31T18:25:00.000Z', now);
    assert.equal(recentHrInfo.tier, 'recent');
    assert.equal(recentHrInfo.elapsedMinutes, 95);
    assert.equal(recentHrInfo.label, 'SYNCED 1h AGO');

    // > 120 min (4h -> STALE • 4h AGO (MARKET MAY HAVE MOVED))
    const staleInfo = propLab.formatTelemetryFreshness('2026-12-31T15:40:00.000Z', now);
    assert.equal(staleInfo.tier, 'stale');
    assert.equal(staleInfo.elapsedMinutes, 260);
    assert.match(staleInfo.label, /STALE • 4h AGO \(MARKET MAY HAVE MOVED\)/);
    assert.equal(staleInfo.dossierLabel, '⚠️ DOSSIER SYNCED 4h AGO');
});

test('findLatestTelemetryIso picks newest timestamp across updated_at, created_at, and timestamp fields', () => {
    const newest = propLab.findLatestTelemetryIso([
        { created_at: '2026-12-31T15:00:00Z' },
        { updated_at: '2026-12-31T19:50:00Z', created_at: '2026-12-31T12:00:00Z' },
        { timestamp: '2026-12-31T18:30:00Z' }
    ]);
    assert.equal(newest, '2026-12-31T19:50:00Z');
    assert.equal(propLab.findLatestTelemetryIso([]), null);
});

test('renderTelemetryFreshnessPillHtml renders full, short, and dossier stamps with data-freshness-iso attributes', () => {
    const now = Date.parse('2026-12-31T20:00:00.000Z');
    const fullHtml = propLab.renderTelemetryFreshnessPillHtml('2026-12-31T19:52:00.000Z', 'full', now);
    assert.match(fullHtml, /data-freshness-iso="2026-12-31T19:52:00\.000Z"/);
    assert.match(fullHtml, /data-freshness-mode="full"/);
    assert.match(fullHtml, /LIVE • SYNCED 8m AGO/);

    const dossierHtml = propLab.renderTelemetryFreshnessPillHtml('2026-12-31T18:00:00.000Z', 'dossier', now);
    assert.match(dossierHtml, /data-freshness-mode="dossier"/);
    assert.match(dossierHtml, /DOSSIER SYNCED 2h AGO/);

    const shortHtml = propLab.renderTelemetryFreshnessPillHtml('2026-12-31T19:55:00.000Z', 'short', now);
    assert.match(shortHtml, /data-freshness-mode="short"/);
    assert.match(shortHtml, /LIVE • 5m AGO/);
});

test('dashboard.html, nba/index.html, Sports Matrix, Prop Lab, and Front Office wire freshness slots cleanly', () => {
    const dashHtml = fs.readFileSync(path.join(ROOT, 'dashboard.html'), 'utf8');
    const nbaHtml = fs.readFileSync(path.join(ROOT, 'nba', 'index.html'), 'utf8');
    const propJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'player-prop-lab.js'), 'utf8');
    const foJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'nba-front-office.js'), 'utf8');
    const sportsJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'sports.js'), 'utf8');
    const liveOddsJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'live-odds.js'), 'utf8');

    assert.match(dashHtml, /id="sports-ev-freshness-slot"/);
    assert.match(dashHtml, /id="sports-matrix-freshness-slot"/);
    assert.match(dashHtml, /id="sports-arb-freshness-slot"/);
    assert.match(dashHtml, /id="sports-dfs-freshness-slot"/);
    assert.match(dashHtml, /id="dossier-freshness-stamp"/);
    assert.match(nbaHtml, /id="dossier-freshness-stamp"/);

    assert.match(propJs, /id="prop-lab-freshness-slot"/);
    assert.match(propJs, /setInterval\(refreshAllFreshnessStamps,\s*60000\)/);
    assert.match(foJs, /dossier-freshness-stamp/);
    assert.match(sportsJs, /sports-ev-freshness-slot/);
    assert.match(liveOddsJs, /sports-matrix-freshness-slot/);
});
