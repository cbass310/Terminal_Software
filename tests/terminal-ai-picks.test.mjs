import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const rootDir = path.resolve(process.cwd());
const sportsJsPath = path.join(rootDir, 'assets/js/sports.js');
const liveBridgeJsPath = path.join(rootDir, 'assets/js/live-bridge.js');
const dashboardHtmlPath = path.join(rootDir, 'dashboard.html');

function loadTerminalAiPicksHelpers() {
  const source = fs.readFileSync(sportsJsPath, 'utf8');
  const startMarker = 'function buildTerminalAiPicksMap(rows)';
  const endMarker = 'window.TerminalAiPicksHelpers = {';
  const startIdx = source.indexOf(startMarker);
  const endIdx = source.indexOf(endMarker);
  assert.ok(startIdx !== -1 && endIdx !== -1, 'Expected Terminal AI Picks helpers in assets/js/sports.js');

  const endBlockIdx = source.indexOf('};', endIdx) + 2;
  const snippet = source.slice(startIdx, endBlockIdx);

  const sandbox = {
    window: {
      terminalAiPicksMap: new Map()
    },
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
  return {
    helpers: sandbox.window.TerminalAiPicksHelpers,
    windowObj: sandbox.window
  };
}

test('buildTerminalAiPicksMap keys open picks by String(source_id) and skips invalid rows', () => {
  const { helpers } = loadTerminalAiPicksHelpers();
  const rows = [
    { id: 1, source_id: 401704999, pick_side: 'BOS -4.5', entry_odds: -110 },
    { id: 2, source_id: ' 401705001 ', pick_side: 'OVER 224.5', entry_odds: '-108' },
    { id: 3, source_id: null, pick_side: 'IGNORED' },
    { id: 4, source_id: '', pick_side: 'IGNORED 2' },
    // Duplicate source_id preserves first (most recent created_at desc)
    { id: 5, source_id: '401704999', pick_side: 'OLDER PICK', entry_odds: +120 }
  ];

  const map = helpers.buildTerminalAiPicksMap(rows);
  assert.equal(map.size, 2);
  assert.equal(map.get('401704999')?.pick_side, 'BOS -4.5');
  assert.equal(map.get('401705001')?.pick_side, 'OVER 224.5');
  assert.equal(helpers.buildTerminalAiPicksMap(null).size, 0);
});

test('getEngineBadgeMeta maps GEMINI_AI to cyan AI pill and MATH_FALLBACK to amber MATH pill', () => {
  const { helpers } = loadTerminalAiPicksHelpers();
  const aiMeta = helpers.getEngineBadgeMeta('GEMINI_AI');
  assert.equal(aiMeta.label, 'AI');
  assert.match(aiMeta.classes, /cyanAccent/);

  const mathMeta = helpers.getEngineBadgeMeta('MATH_FALLBACK');
  assert.equal(mathMeta.label, 'MATH');
  assert.match(mathMeta.classes, /brand/);

  const fallbackMeta = helpers.getEngineBadgeMeta('');
  assert.equal(fallbackMeta.label, 'AI');
});

test('formatPickOddsDisplay formats American odds cleanly', () => {
  const { helpers } = loadTerminalAiPicksHelpers();
  assert.equal(helpers.formatPickOddsDisplay(-110), '-110');
  assert.equal(helpers.formatPickOddsDisplay(145), '+145');
  assert.equal(helpers.formatPickOddsDisplay('+130'), '+130');
  assert.equal(helpers.formatPickOddsDisplay('-105'), '-105');
  assert.equal(helpers.formatPickOddsDisplay(null), '');
  assert.equal(helpers.formatPickOddsDisplay(''), '');
});

test('buildTrackerLedgerPayload constructs exact Supabase user_tracker_ledger row schema', () => {
  const { helpers } = loadTerminalAiPicksHelpers();
  const pick = {
    source_id: 401704999,
    league_or_sector: 'NBA',
    matchup_or_title: 'Celtics vs Knicks',
    pick_type: 'SPREAD',
    pick_side: 'Celtics -4.5',
    entry_line: -4.5,
    entry_odds: -110,
    event_date: '2026-12-10T23:30:00Z'
  };

  const payload = helpers.buildTrackerLedgerPayload(pick, '  pro@terminal.io ');
  assert.deepEqual({ ...payload }, {
    user_email: 'pro@terminal.io',
    vertical: 'sports',
    stake_amount: 100,
    status: 'OPEN',
    source_id: '401704999',
    league_or_sector: 'NBA',
    matchup_or_title: 'Celtics vs Knicks',
    pick_type: 'SPREAD',
    pick_side: 'Celtics -4.5',
    entry_line: -4.5,
    entry_odds: -110,
    event_date: '2026-12-10T23:30:00Z'
  });

  assert.throws(() => helpers.buildTrackerLedgerPayload(pick, ''), /User email is required/);
  assert.throws(() => helpers.buildTrackerLedgerPayload(null, 'a@b.com'), /Invalid Terminal AI pick/);
});

test('buildAskAiPickPrompt embeds matchup, pick, odds, and rationale', () => {
  const { helpers } = loadTerminalAiPicksHelpers();
  const prompt = helpers.buildAskAiPickPrompt({
    league_or_sector: 'NBA',
    pick_type: 'SPREAD',
    matchup_or_title: 'Celtics vs Knicks',
    pick_side: 'Celtics -4.5',
    entry_odds: -110,
    rationale: 'Boston holds +8.4 net rating edge in half-court sets.'
  });
  assert.match(prompt, /NBA SPREAD/);
  assert.match(prompt, /Celtics vs Knicks/);
  assert.match(prompt, /Celtics -4\.5 \(-110\)/);
  assert.match(prompt, /Boston holds \+8\.4 net rating edge/);
});

test('renderScoreboardAiPickPillHtml escapes HTML and renders glowing AI PICK pill', () => {
  const { helpers } = loadTerminalAiPicksHelpers();
  const html = helpers.renderScoreboardAiPickPillHtml({
    pick_side: 'NYK <script>alert(1)</script> +3.5',
    entry_odds: 105,
    rationale: 'Value "edge" & tempo'
  });
  assert.match(html, /data-ai-pick-badge="true"/);
  assert.match(html, /⚡ AI PICK: NYK &lt;script&gt;alert\(1\)&lt;\/script&gt; \+3\.5 \(\+105\)/);
  assert.doesNotMatch(html, /<script>/);
  assert.equal(helpers.renderScoreboardAiPickPillHtml(null), '');
});

test('dashboard.html & live-bridge.js wire Terminal AI Picks strip without version tags or overflow-hidden regressions', () => {
  const dashHtml = fs.readFileSync(dashboardHtmlPath, 'utf8');
  const bridgeJs = fs.readFileSync(liveBridgeJsPath, 'utf8');
  const sportsJs = fs.readFileSync(sportsJsPath, 'utf8');

  assert.match(dashHtml, /id="terminal-ai-picks-section"/);
  assert.match(dashHtml, /href="ledger\.html"/);
  assert.match(dashHtml, /overflow-x-clip/);
  assert.match(dashHtml, /id="global-nav"/);
  assert.match(dashHtml, /id="global-footer"/);
  assert.doesNotMatch(dashHtml, /TERMINAL AI PICKS.*V\d+\.\d+/i);

  assert.match(bridgeJs, /getTerminalAiPickBySourceId\(game\.id\)/);
  assert.match(bridgeJs, /renderScoreboardAiPickPillHtml/);
  assert.match(bridgeJs, /window\.renderBridgeBoard\s*=\s*renderBridgeBoard/);

  assert.match(sportsJs, /from\('verified_system_ledger'\)/);
  assert.match(sportsJs, /\.eq\('vertical',\s*'terminal_ai'\)/);
  assert.match(sportsJs, /\.eq\('status',\s*'OPEN'\)/);
  assert.match(sportsJs, /NEXT TERMINAL AI SLATE DROPS AT/);
  assert.match(sportsJs, /from\('user_tracker_ledger'\)\.insert/);
});
