import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');

function loadScriptHelpers(relPath, helperKey) {
    const src = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
    const windowObj = {
        addEventListener() {},
        removeEventListener() {},
        location: { href: '' },
        localStorage: { getItem: () => null, setItem: () => {} },
        matchMedia: () => ({ matches: false })
    };
    const makeStubEl = () => ({
        classList: { add() {}, remove() {}, contains: () => true, replace() {} },
        style: {},
        innerHTML: '',
        textContent: '',
        innerText: '',
        setAttribute() {},
        addEventListener() {},
        remove() {},
        querySelectorAll: () => []
    });
    const sandbox = {
        window: windowObj,
        document: {
            addEventListener() {},
            getElementById: () => makeStubEl(),
            querySelectorAll: () => [],
            createElement: () => makeStubEl(),
            body: { appendChild() {} }
        },
        localStorage: windowObj.localStorage,
        navigator: { serviceWorker: null },
        console,
        setTimeout: () => 0,
        clearTimeout() {},
        setInterval: () => 0,
        clearInterval() {},
        requestAnimationFrame: (cb) => cb(),
        fetch: async () => ({ ok: false, json: async () => ({}) }),
        URL,
        Date,
        Math,
        Number,
        String,
        Array,
        Object,
        Set,
        Map,
        RegExp,
        Error,
        encodeURIComponent
    };
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(src, sandbox, { filename: relPath });
    return sandbox.window[helperKey];
}

test('PredictionsAiSignalsHelpers pure formatters and tracker payload', () => {
    const H = loadScriptHelpers('assets/js/predictions.js', 'PredictionsAiSignalsHelpers');
    assert.ok(H, 'PredictionsAiSignalsHelpers must be exposed on window');

    assert.equal(H.formatResolveDatePill('2026-12-24'), 'EST. RESOLVE: DEC 24');
    assert.equal(H.formatResolveDatePill('2026-07-04T18:00:00Z'), 'EST. RESOLVE: JUL 04');
    assert.equal(H.formatResolveDatePill(null), 'EST. RESOLVE: TBD');
    assert.equal(H.formatResolveDatePill('invalid-date'), 'EST. RESOLVE: TBD');

    assert.equal(H.formatPredictionOddsPill('62¢ (-163)'), '62¢ (-163)');
    assert.equal(H.formatPredictionOddsPill(-163), '-163');
    assert.equal(H.formatPredictionOddsPill(145), '+145');
    assert.equal(H.formatPredictionOddsPill(''), '');

    assert.equal(H.getPredictionEngineBadgeMeta('GEMINI_AI').label, 'AI');
    assert.equal(H.getPredictionEngineBadgeMeta('MATH_FALLBACK').label, 'MATH');

    assert.equal(H.getPredictionPickSideMeta('YES').textClass, 'text-emerald-400');
    assert.equal(H.getPredictionPickSideMeta('NO').textClass, 'text-rose-400');

    const payload = {
        ...H.buildPredictionTrackerPayload({
            source_id: 'poly-fed-cut-2026',
            league_or_sector: 'FINANCE',
            matchup_or_title: 'Fed cuts rates by 25bps at Dec FOMC?',
            pick_type: 'EVENT_CONTRACT',
            pick_side: 'YES',
            entry_line: 0.62,
            entry_odds: '62¢ (-163)',
            event_date: '2026-12-18'
        }, 'quant@terminal.io')
    };

    assert.deepEqual(payload, {
        user_email: 'quant@terminal.io',
        vertical: 'predictions',
        stake_amount: 100,
        status: 'OPEN',
        source_id: 'poly-fed-cut-2026',
        league_or_sector: 'FINANCE',
        matchup_or_title: 'Fed cuts rates by 25bps at Dec FOMC?',
        pick_type: 'EVENT_CONTRACT',
        pick_side: 'YES',
        entry_line: 0.62,
        entry_odds: '62¢ (-163)',
        event_date: '2026-12-18'
    });

    const prompt = H.buildPredictionAskAiPrompt({
        league_or_sector: 'POLITICS',
        matchup_or_title: 'US Tariff Bill Passes Senate Before Q3?',
        pick_side: 'NO',
        entry_odds: '58¢ (-138)',
        event_date: '2026-06-30',
        rationale: 'Whip counts show insufficient bipartisan floor votes.'
    });
    assert.match(prompt, /US Tariff Bill Passes Senate Before Q3\?/);
    assert.match(prompt, /NO at 58¢ \(-138\)/);
    assert.match(prompt, /EST\. RESOLVE: JUN 30/);
});

test('CryptoAiSetupsHelpers pure formatters, direction badges, and tracker payload', () => {
    const H = loadScriptHelpers('assets/js/crypto.js', 'CryptoAiSetupsHelpers');
    assert.ok(H, 'CryptoAiSetupsHelpers must be exposed on window');

    assert.equal(H.formatCryptoPrice(98450), '$98,450.00');
    assert.equal(H.formatCryptoPrice('$142.85'), '$142.85');
    assert.equal(H.formatCryptoPrice(0.425), '$0.4250');
    assert.equal(H.formatCryptoPrice(0.000024), '$0.000024');
    assert.equal(H.formatCryptoPrice(null), '—');

    assert.equal(H.getCryptoDirectionMeta({ pick_side: 'LONG BTC/USD' }).label, 'LONG');
    assert.match(H.getCryptoDirectionMeta({ pick_side: 'LONG BTC/USD' }).classes, /emerald/);
    assert.equal(H.getCryptoDirectionMeta({ pick_side: 'SHORT SOL/USD' }).label, 'SHORT');
    assert.match(H.getCryptoDirectionMeta({ pick_side: 'SHORT SOL/USD' }).classes, /rose/);

    assert.equal(H.formatCryptoOddsPill('ADX 28.4'), 'ADX 28.4');
    assert.equal(H.formatCryptoOddsPill(31.2), 'ADX 31.2');
    assert.equal(H.formatCryptoOddsPill('-110'), '-110');

    assert.equal(H.getCryptoEngineBadgeMeta('GEMINI_AI').label, 'AI');
    assert.equal(H.getCryptoEngineBadgeMeta('MATH_FALLBACK').label, 'MATH');

    const payload = {
        ...H.buildCryptoTrackerPayload({
            source_id: 'kraken-btc-usd-adx',
            league_or_sector: 'CRYPTO ADX',
            matchup_or_title: 'BTC / USD',
            pick_type: 'LONG',
            pick_side: 'LONG BTC/USD',
            entry_line: 98450,
            entry_odds: 'ADX 28.4',
            event_date: '2026-12-10'
        }, 'trader@terminal.io')
    };

    assert.deepEqual(payload, {
        user_email: 'trader@terminal.io',
        vertical: 'crypto',
        stake_amount: 100,
        status: 'OPEN',
        source_id: 'kraken-btc-usd-adx',
        league_or_sector: 'CRYPTO ADX',
        matchup_or_title: 'BTC / USD',
        pick_type: 'LONG',
        pick_side: 'LONG BTC/USD',
        entry_line: 98450,
        entry_odds: 'ADX 28.4',
        event_date: '2026-12-10'
    });

    const prompt = H.buildCryptoAskAiPrompt({
        matchup_or_title: 'SOL / USD',
        pick_side: 'SHORT SOL/USD',
        entry_line: 185.5,
        target_price: 171.25,
        stop_price: 192.0,
        entry_odds: 'ADX 33.7',
        rationale: 'Breakdown below 80H support with surging bearish ADX.'
    });
    assert.match(prompt, /SHORT setup on SOL \/ USD/);
    assert.match(prompt, /Entry \$185\.50 \(ADX 33\.7\)/);
    assert.match(prompt, /Target \$171\.25/);
    assert.match(prompt, /Stop \$192\.00/);
});

test('HTML structural checks for Predictions, Crypto, and Ledger settlement captions', () => {
    const predHtml = fs.readFileSync(path.join(ROOT, 'predictions-dashboard.html'), 'utf8');
    const cryptoHtml = fs.readFileSync(path.join(ROOT, 'crypto-dashboard.html'), 'utf8');
    const ledgerHtml = fs.readFileSync(path.join(ROOT, 'ledger.html'), 'utf8');

    // Predictions modal & banner
    assert.match(predHtml, /id="predictions-ai-signals-section"/);
    assert.match(predHtml, /id="predictions-ai-slate-modal"[^>]*pointer-events-none/);
    assert.match(predHtml, /Event contracts auto-grade upon official Polymarket resolution \(typically 7(&#8211;|–)14 days\)\./);
    assert.doesNotMatch(predHtml, /V4\.\d/i);

    // Crypto modal & banner
    assert.match(cryptoHtml, /id="crypto-ai-setups-section"/);
    assert.match(cryptoHtml, /id="crypto-ai-slate-modal"[^>]*pointer-events-none/);
    assert.match(cryptoHtml, /Crypto ADX setups auto-grade on Target\/Stop hit or 24h close via Kraken telemetry\./);
    assert.doesNotMatch(cryptoHtml, /V4\.\d/i);

    // Ledger settlement caption
    assert.match(ledgerHtml, /id="ledger-predictions-note"[^>]*hidden/);
    assert.match(ledgerHtml, /Note: Event contracts remain OPEN until official Polymarket settlement \(typically 7(&#8211;|–)14 days\)\./);
    assert.match(ledgerHtml, /if \(vertical === 'predictions'\)/);
    assert.doesNotMatch(ledgerHtml, /V4\.\d/i);
});
