import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();
const ledgerHtml = fs.readFileSync(path.join(ROOT, 'ledger.html'), 'utf8');
const dashboardHtml = fs.readFileSync(path.join(ROOT, 'dashboard.html'), 'utf8');
const sportsJs = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'sports.js'), 'utf8');
const swJs = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

function loadLedgerHelpers() {
    const startIdx = ledgerHtml.indexOf('function formatAmericanOdds(entryOdds)');
    const endMarker = 'window.VerifiedLedgerHelpers = {';
    const endIdx = ledgerHtml.indexOf(endMarker);
    assert.ok(startIdx !== -1 && endIdx !== -1, 'Expected VerifiedLedgerHelpers block in ledger.html');
    const endBlock = ledgerHtml.indexOf('};', endIdx) + 2;
    const code = ledgerHtml.slice(startIdx, endBlock);
    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInContext(code, sandbox);
    return sandbox.window.VerifiedLedgerHelpers;
}

function loadSportsSparklineHelpers() {
    const startMarker = 'function buildTerminalAiPicksMap(rows)';
    const endMarker = 'window.TerminalAiPicksHelpers = {';
    const startIdx = sportsJs.indexOf(startMarker);
    const endIdx = sportsJs.indexOf(endMarker);
    assert.ok(startIdx !== -1 && endIdx !== -1, 'Expected TerminalAiPicksHelpers block in sports.js');
    const endBlock = sportsJs.indexOf('};', endIdx) + 2;
    const snippet = sportsJs.slice(startIdx, endBlock);
    const sandbox = {
        window: { terminalAiPicksMap: new Map() },
        escapeHtml(str) {
            return String(str ?? '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        }
    };
    vm.createContext(sandbox);
    vm.runInContext(snippet, sandbox);
    return sandbox.window.TerminalAiPicksHelpers;
}

test('buildEquityCurveSeries orders settled plays chronologically, ignores OPEN/PENDING, and computes KPIs accurately', () => {
    const h = loadLedgerHelpers();

    // Reverse chronological input + OPEN + PENDING rows
    const rows = [
        { id: 4, status: 'PENDING', pnl_units: null, created_at: '2026-12-28T12:00:00Z' },
        { id: 3, status: 'WON', pnl_units: 1.5, settled_at: '2026-12-26T20:00:00Z', matchup_or_title: 'LAL vs GSW' },
        { id: 2, status: 'LOST', pnl_units: -1.0, graded_at: '2026-12-25T20:00:00Z', matchup_or_title: 'KC vs LV' },
        { id: 5, status: 'OPEN', pnl_units: null, created_at: '2026-12-29T12:00:00Z' },
        { id: 1, status: 'WON', pnl_units: 0.91, created_at: '2026-12-24T20:00:00Z', matchup_or_title: 'BOS vs NYK' },
        { id: 6, status: 'PUSH', pnl_units: 0, settled_at: '2026-12-27T20:00:00Z', matchup_or_title: 'EDM vs VAN' }
    ];

    const series = h.buildEquityCurveSeries(rows);
    assert.equal(series.gradedCount, 4);
    assert.equal(series.openCount, 2);
    assert.equal(series.recordDisplay, '2-1-1');
    assert.equal(series.winRateDisplay, '66.7%');
    assert.equal(series.netUnits, 1.41);
    assert.equal(series.netUnitsDisplay, '+1.41u');
    assert.equal(series.roiDisplay, '+47.0%');

    // Anchor baseline + 4 plays in ascending chronological order
    assert.equal(series.points.length, 5);
    assert.equal(series.points[0].playCount, 0);
    assert.equal(series.points[0].cumulativeUnits, 0);
    assert.equal(series.points[1].label, 'BOS vs NYK');
    assert.equal(series.points[1].cumulativeUnits, 0.91);
    assert.equal(series.points[2].label, 'KC vs LV');
    assert.equal(series.points[2].cumulativeUnits, -0.09);
    assert.equal(series.points[3].label, 'LAL vs GSW');
    assert.equal(series.points[3].cumulativeUnits, 1.41);
    assert.equal(series.points[4].label, 'EDM vs VAN');
    assert.equal(series.points[4].cumulativeUnits, 1.41);

    // SVG output checks (emerald positive, 0.00u dashed baseline, crosshair)
    const chartPos = h.renderEquitySvgMarkup(series);
    assert.match(chartPos.svgHtml, /id="ledger-equity-svg"/);
    assert.match(chartPos.svgHtml, /0\.00u/);
    assert.match(chartPos.svgHtml, /stroke-dasharray="4 4"/);
    assert.match(chartPos.svgHtml, /#10b981/);
    assert.match(chartPos.svgHtml, /id="equity-crosshair-line"/);

    // Negative net units switches stroke/gradient to rose
    const negSeries = h.buildEquityCurveSeries([
        { status: 'LOST', pnl_units: -1.0, created_at: '2026-12-24T12:00:00Z' },
        { status: 'LOST', pnl_units: -1.0, created_at: '2026-12-25T12:00:00Z' }
    ]);
    assert.equal(negSeries.netUnitsDisplay, '-2.00u');
    const chartNeg = h.renderEquitySvgMarkup(negSeries);
    assert.match(chartNeg.svgHtml, /#f43f5e/);
});

test('filterLedgerRowsByTimeframe and zero-settled-row graceful handling prevent NaN', () => {
    const h = loadLedgerHelpers();
    const nowMs = Date.parse('2026-12-31T12:00:00Z');
    const sample = [
        { status: 'WON', pnl_units: 1.0, created_at: '2026-12-29T12:00:00Z' },
        { status: 'LOST', pnl_units: -1.0, created_at: '2026-12-10T12:00:00Z' },
        { status: 'WON', pnl_units: 1.0, created_at: '2026-10-01T12:00:00Z' }
    ];

    assert.equal(h.filterLedgerRowsByTimeframe(sample, 'ALL', nowMs).length, 3);
    assert.equal(h.filterLedgerRowsByTimeframe(sample, '30D', nowMs).length, 2);
    assert.equal(h.filterLedgerRowsByTimeframe(sample, '7D', nowMs).length, 1);

    const emptySeries = h.buildEquityCurveSeries([{ status: 'OPEN' }]);
    assert.equal(emptySeries.gradedCount, 0);
    assert.equal(emptySeries.netUnitsDisplay, '0.00u');
    assert.equal(emptySeries.winRateDisplay, '—');
    assert.equal(emptySeries.roiDisplay, '—');
    assert.equal(h.renderEquitySvgMarkup(emptySeries).svgHtml, '');
});

test('Dashboard verified sparkline renders 60x20 inline SVG cleanly and hides on zero settled rows', () => {
    const sh = loadSportsSparklineHelpers();

    // Zero settled rows -> empty string (never NaN or broken box)
    assert.equal(sh.computeDashboardVerifiedSparkline([]), null);
    assert.equal(sh.computeDashboardVerifiedSparkline([{ status: 'OPEN' }]), null);
    assert.equal(sh.renderDashboardVerifiedSparklineHtml(null), '');

    // Positive ledger sparkline
    const posSummary = sh.computeDashboardVerifiedSparkline([
        { status: 'WON', pnl_units: 1.1, created_at: '2026-12-25T10:00:00Z' },
        { status: 'LOST', pnl_units: -1.0, created_at: '2026-12-26T10:00:00Z' },
        { status: 'WON', pnl_units: 1.5, created_at: '2026-12-27T10:00:00Z' }
    ]);
    assert.equal(posSummary.netUnitsDisplay, '+1.60u');
    assert.equal(posSummary.winRateDisplay, '66.7% WIN');
    const posHtml = sh.renderDashboardVerifiedSparklineHtml(posSummary);
    assert.match(posHtml, /id="dashboard-verified-sparkline-pill"/);
    assert.match(posHtml, /href="ledger\.html"/);
    assert.match(posHtml, /width="60" height="20"/);
    assert.match(posHtml, /VERIFIED LEDGER: \+1\.60u \(66\.7% WIN\)/);
    assert.match(posHtml, /#10b981/);

    // Negative ledger sparkline uses rose styling
    const negSummary = sh.computeDashboardVerifiedSparkline([
        { status: 'LOST', pnl_units: -1.0, created_at: '2026-12-25T10:00:00Z' },
        { status: 'WON', pnl_units: 0.5, created_at: '2026-12-26T10:00:00Z' }
    ]);
    const negHtml = sh.renderDashboardVerifiedSparklineHtml(negSummary);
    assert.match(negHtml, /VERIFIED LEDGER: -0\.50u \(50\.0% WIN\)/);
    assert.match(negHtml, /#f43f5e/);
});

test('HTML and script wiring across ledger.html, dashboard.html, sports.js, and sw.js is intact', () => {
    const h = loadLedgerHelpers();
    assert.match(h.renderLedgerRowBenchmarkBadgeHtml({ vertical: 'dfs_props' }, 'all'), /BENCHMARK LINE/);
    assert.match(h.renderLedgerRowBenchmarkBadgeHtml({ vertical: '' }, 'dfs_props'), /BENCHMARK LINE/);
    assert.equal(h.renderLedgerRowBenchmarkBadgeHtml({ vertical: 'terminal_ai' }, 'terminal_ai'), '');

    assert.match(ledgerHtml, /id="tab-all"/);
    assert.match(ledgerHtml, /id="tab-dfs_props"/);
    assert.match(ledgerHtml, /data-ledger-tab="dfs_props"/);
    assert.match(ledgerHtml, /id="ledger-equity-card"/);
    assert.match(ledgerHtml, /id="ledger-equity-chart-wrap"/);
    assert.match(ledgerHtml, /data-timeframe-filter="30D"/);
    assert.match(ledgerHtml, /data-timeframe-filter="7D"/);
    assert.match(dashboardHtml, /assets\/js\/sports\.js\?v=sparkline-1/);
    assert.match(dashboardHtml, /assets\/js\/player-prop-lab\.js\?v=7/);
    assert.match(sportsJs, /select\('status,pnl_units,vertical,created_at,settled_at'\)/);
    assert.match(swJs, /terminal-arcade-cache-v(?:3[6-9]|[4-9]\d)/);
});
