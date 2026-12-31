import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const rootDir = path.resolve(process.cwd());
const dashboardHtml = fs.readFileSync(path.join(rootDir, 'dashboard.html'), 'utf8');
const sportsJs = fs.readFileSync(path.join(rootDir, 'assets/js/sports.js'), 'utf8');
const ledgerHtml = fs.readFileSync(path.join(rootDir, 'ledger.html'), 'utf8');
const trackerHtml = fs.readFileSync(path.join(rootDir, 'tracker.html'), 'utf8');

function extractHelpersFromHtml(html, startMarker, endMarker) {
  const startIdx = html.indexOf(startMarker);
  const endIdx = html.indexOf(endMarker);
  assert.ok(startIdx !== -1 && endIdx !== -1, `Expected helper block ${startMarker}..${endMarker}`);
  const endBlock = html.indexOf('};', endIdx) + 2;
  const code = html.slice(startIdx, endBlock);
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return sandbox.window;
}

test('dashboard.html & sports.js implement compact Command Banner, animated AI Slate modal, and non-wrapping pick/odds row', () => {
  assert.match(dashboardHtml, /id="terminal-ai-slate-modal"/);
  assert.match(dashboardHtml, /id="terminal-ai-slate-backdrop"/);
  assert.match(dashboardHtml, /id="terminal-ai-slate-panel"/);
  assert.match(dashboardHtml, /id="terminal-ai-slate-grid"/);
  assert.match(dashboardHtml, /terminal-ai-banner-glow/);
  assert.match(dashboardHtml, /id="terminal-ai-slate-modal"[^>]*pointer-events-none/);

  assert.match(sportsJs, /OPEN AI SLATE/);
  assert.match(sportsJs, /LIVE \$\{playWord\} READY/);
  assert.match(sportsJs, /openTerminalAiSlateModal/);
  assert.match(sportsJs, /closeTerminalAiSlateModal/);
  assert.match(sportsJs, /data-pick-odds-row="true" class="flex items-center justify-between gap-2/);
  assert.match(sportsJs, /data-pick-odds-pill="true" class="shrink-0 whitespace-nowrap/);
  assert.doesNotMatch(dashboardHtml, /TERMINAL AI PICKS.*V\d+\.\d+/i);
});

test('ledger.html pure KPI & filter helpers handle mixed, open-only, and negative unit ledgers without NaN', () => {
  const win = extractHelpersFromHtml(
    ledgerHtml,
    'function formatAmericanOdds(entryOdds)',
    'window.VerifiedLedgerHelpers = {'
  );
  const h = win.VerifiedLedgerHelpers;

  // Open-only rows -> zero settled, winRate is em-dash (never NaN)
  const openOnly = h.computeLedgerKpis([
    { status: 'OPEN', pnl_units: null },
    { status: 'OPEN', pnl_units: 0 }
  ]);
  assert.equal(openOnly.recordDisplay, '0 - 0 - 0');
  assert.equal(openOnly.winRateDisplay, '—');
  assert.equal(openOnly.openCount, 2);
  assert.equal(openOnly.netUnitsDisplay, '0.00u');

  // Mixed rows -> W-L-P, win rate %, net units PnL, open count
  const mixed = h.computeLedgerKpis([
    { status: 'WON', pnl_units: 0.91 },
    { status: 'WON', pnl_units: 1.25 },
    { status: 'LOST', pnl_units: -1.0 },
    { status: 'PUSH', pnl_units: 0 },
    { status: 'OPEN', pnl_units: null }
  ]);
  assert.equal(mixed.recordDisplay, '2 - 1 - 1');
  assert.equal(mixed.winRateDisplay, '66.7%');
  assert.equal(mixed.openCount, 1);
  assert.equal(mixed.netUnits, 1.16);
  assert.equal(mixed.netUnitsDisplay, '+1.16u');

  // Negative PnL formatting
  assert.equal(h.formatUnitsPnl(-1.1), '-1.10u');
  assert.equal(h.formatUnitsPnl(3.4), '+3.40u');

  // Status filtering
  const sampleRows = [
    { id: 1, status: 'OPEN' },
    { id: 2, status: 'WON' },
    { id: 3, status: 'LOST' },
    { id: 4, status: 'PUSH' }
  ];
  assert.equal(h.filterLedgerRowsByStatus(sampleRows, 'ALL').length, 4);
  assert.equal(h.filterLedgerRowsByStatus(sampleRows, 'OPEN').length, 1);
  assert.equal(h.filterLedgerRowsByStatus(sampleRows, 'SETTLED').length, 3);
});

test('ledger.html queries unified verified_system_ledger across all 3 verticals and removes legacy table queries', () => {
  assert.match(ledgerHtml, /\.from\('verified_system_ledger'\)/);
  assert.match(ledgerHtml, /data-ledger-tab="terminal_ai"/);
  assert.match(ledgerHtml, /data-ledger-tab="predictions"/);
  assert.match(ledgerHtml, /data-ledger-tab="crypto"/);
  assert.match(ledgerHtml, /data-status-filter="ALL"/);
  assert.match(ledgerHtml, /data-status-filter="OPEN"/);
  assert.match(ledgerHtml, /data-status-filter="SETTLED"/);
  assert.doesNotMatch(ledgerHtml, /from\('ev_live_data'\)/);
  assert.doesNotMatch(ledgerHtml, /from\('prediction_ledger'\)/);
  assert.match(ledgerHtml, /id="global-nav"/);
  assert.match(ledgerHtml, /id="global-footer"/);
  assert.match(ledgerHtml, /ASK TERMINAL/);
});

test('tracker.html settlement PnL math and manual log payload builder are exact', () => {
  const win = extractHelpersFromHtml(
    trackerHtml,
    'function parseAmericanOddsNumber(entryOdds)',
    'window.TrackerLedgerHelpers = {'
  );
  const h = win.TrackerLedgerHelpers;

  assert.equal(h.calculateSettlementPnl(100, -110, 'WIN'), 90.91);
  assert.equal(h.calculateSettlementPnl(100, '+150', 'WON'), 150);
  assert.equal(h.calculateSettlementPnl(100, -110, 'LOSS'), -100);
  assert.equal(h.calculateSettlementPnl(125, +200, 'LOST'), -125);
  assert.equal(h.calculateSettlementPnl(100, -110, 'PUSH'), 0);

  const payload = {
    ...h.buildManualTrackerPayload({
      vertical: 'sports',
      league_or_sector: 'NBA',
      matchup_or_title: 'Lakers vs Timberwolves',
      pick_type: 'SPREAD',
      pick_side: 'Timberwolves -6.5',
      entry_line: '-6.5',
      entry_odds: '-110',
      stake_amount: '100',
      notes: 'Rest advantage'
    }, 'pro@terminal.io')
  };
  assert.deepEqual(payload, {
    user_email: 'pro@terminal.io',
    vertical: 'sports',
    league_or_sector: 'NBA',
    matchup_or_title: 'Lakers vs Timberwolves',
    pick_type: 'SPREAD',
    pick_side: 'Timberwolves -6.5',
    entry_line: -6.5,
    entry_odds: -110,
    stake_amount: 100,
    status: 'OPEN',
    notes: 'Rest advantage'
  });

  const metrics = h.computeSyncedTrackerMetrics([
    { id: 1, status: 'WON', stake_amount: 100, entry_odds: -110, pnl_amount: 90.91, created_at: '2026-12-09T12:00:00Z' },
    { id: 2, status: 'LOST', stake_amount: 100, entry_odds: -110, pnl_amount: -100, created_at: '2026-12-10T12:00:00Z' },
    { id: 3, status: 'OPEN', stake_amount: 100, entry_odds: +145, pnl_amount: null, created_at: '2026-12-10T14:00:00Z' }
  ]);
  assert.equal(metrics.totalPositions, 3);
  assert.equal(metrics.settledCount, 2);
  assert.equal(metrics.cumulativePnl, -9.09);
  assert.equal(metrics.avgRoi, -4.55);
  assert.deepEqual([...metrics.chartData], [0, 90.91, -9.09]);

  // DFS / Props vertical payload & normalization
  const dfsPayload = h.buildManualTrackerPayload({
    vertical: 'dfs_props',
    league_or_sector: 'NBA PROPS',
    matchup_or_title: 'Nuggets vs Suns',
    pick_type: 'PROP',
    pick_side: 'N. Jokic Over 26.5 PTS',
    entry_line: '26.5',
    entry_odds: '-115',
    stake_amount: '50'
  }, 'pro@terminal.io');
  assert.equal(dfsPayload.vertical, 'dfs_props');
  assert.equal(h.normalizeTrackerVertical(dfsPayload), 'dfs_props');
  assert.equal(h.normalizeTrackerVertical({ edge_type: 'EVENT CONTRACTS' }), 'predictions');
  assert.equal(h.normalizeTrackerVertical({ vertical: 'crypto' }), 'crypto');

  // Unified 5-metric portfolio engine ($ USD vs UNITS with 1u = $10 fallback) + inline SVG
  const mixedRows = [
    { id: 1, vertical: 'sports', status: 'WON', stake_amount: 100, entry_odds: -110, pnl_amount: 90.91, created_at: '2026-12-26T12:00:00Z', matchup_or_title: 'BOS vs NYK' },
    { id: 2, vertical: 'dfs_props', status: 'WON', stake_amount: 50, entry_odds: +100, pnl_amount: 50, created_at: '2026-12-28T12:00:00Z', matchup_or_title: 'DEN vs PHX' },
    { id: 3, vertical: 'predictions', status: 'LOST', stake_amount: 40, entry_odds: -110, pnl_amount: -40, created_at: '2026-12-29T12:00:00Z', matchup_or_title: 'Fed Hold' },
    { id: 4, vertical: 'dfs_props', status: 'OPEN', stake_amount: 25, entry_odds: -110, pnl_amount: null, created_at: '2026-12-30T12:00:00Z', matchup_or_title: 'LAL vs MIA' }
  ];

  const usdSummary = h.buildTrackerPortfolioMetrics(mixedRows, { isSandbox: false, unitMode: 'USD', defaultUnitSize: 10 });
  assert.equal(usdSummary.totalPositions, 4);
  assert.equal(usdSummary.settledCount, 3);
  assert.equal(usdSummary.openCount, 1);
  assert.equal(usdSummary.recordDisplay, '2-1-0');
  assert.equal(usdSummary.winRateDisplay, '66.7%');
  assert.equal(usdSummary.netPnlDisplay, '+$100.91');
  assert.equal(usdSummary.roiDisplay, '+53.1%');

  const unitSummary = h.buildTrackerPortfolioMetrics(mixedRows, { isSandbox: false, unitMode: 'UNITS', defaultUnitSize: 10 });
  assert.equal(unitSummary.netPnlDisplay, '+10.09u');

  const dfsOnly = h.filterTrackerRowsByVertical(mixedRows, 'dfs_props');
  assert.equal(dfsOnly.length, 2);

  const svgUsd = h.renderTrackerEquitySvgMarkup(usdSummary);
  assert.match(svgUsd.svgHtml, /id="tracker-equity-svg"/);
  assert.match(svgUsd.svgHtml, /\$0\.00/);
  assert.match(svgUsd.svgHtml, /#10b981/);
  assert.match(svgUsd.svgHtml, /id="tracker-crosshair-line"/);

  const svgUnits = h.renderTrackerEquitySvgMarkup(unitSummary);
  assert.match(svgUnits.svgHtml, /0\.00u/);

  // Empty vertical graceful degradation (no NaN)
  const emptyStats = h.buildTrackerPortfolioMetrics([], { isSandbox: true, unitMode: 'USD', defaultUnitSize: 10 });
  assert.equal(emptyStats.totalPositions, 0);
  assert.equal(emptyStats.winRateDisplay, '—');
  assert.equal(emptyStats.roiDisplay, '—');
  assert.equal(emptyStats.netPnlDisplay, '$0.00');
  assert.equal(h.renderTrackerEquitySvgMarkup(emptyStats).svgHtml, '');
});

test('tracker.html wires user_tracker_ledger, + LOG PLAY modal, settlement buttons, quant tabs, $ / UNITS, and Guest Sandbox Mode', () => {
  assert.match(trackerHtml, /TRACKING SIMULATED PORTFOLIO TRAJECTORY — SPORTS, DFS \/ PROPS, PREDICTIONS &amp; CRYPTO/);
  assert.match(trackerHtml, /id="tracker-tab-all"/);
  assert.match(trackerHtml, /id="tracker-tab-sports"/);
  assert.match(trackerHtml, /id="tracker-tab-dfs_props"/);
  assert.match(trackerHtml, /id="tracker-tab-predictions"/);
  assert.match(trackerHtml, /id="tracker-tab-crypto"/);
  assert.match(trackerHtml, /id="unit-mode-usd"/);
  assert.match(trackerHtml, /id="unit-mode-units"/);
  assert.match(trackerHtml, /id="tracker-timeframe-ALL"/);
  assert.match(trackerHtml, /id="tracker-timeframe-30D"/);
  assert.match(trackerHtml, /id="tracker-timeframe-7D"/);
  assert.match(trackerHtml, /id="tracker-equity-card"/);
  assert.match(trackerHtml, /<option value="dfs_props">DFS \/ Props<\/option>/);
  assert.match(trackerHtml, /from\('user_tracker_ledger'\)/);
  assert.match(trackerHtml, /id="open-manual-log-btn"/);
  assert.match(trackerHtml, /id="manual-log-play-modal"[^>]*pointer-events-none/);
  assert.match(trackerHtml, /GUEST SANDBOX MODE/);
  assert.match(trackerHtml, /data-settle-outcome="WIN"/);
  assert.match(trackerHtml, /data-settle-outcome="LOSS"/);
  assert.match(trackerHtml, /data-settle-outcome="PUSH"/);
  assert.match(trackerHtml, /data-delete-id=/);
  assert.match(trackerHtml, /id="global-nav"/);
  assert.match(trackerHtml, /id="global-footer"/);
});
