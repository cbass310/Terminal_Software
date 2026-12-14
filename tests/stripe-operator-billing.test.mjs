import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const EXPECTED_STRIPE_LINK = 'https://buy.stripe.com/eVqbJ21EV5wj29qajg7kc02';

function loadBillingFromComponents() {
    const src = fs.readFileSync('assets/js/components.js', 'utf8');
    const startIdx = src.indexOf('const STRIPE_OPERATOR_LINK =');
    const endIdx = src.indexOf('function isTerminalGamePage');
    assert.ok(startIdx !== -1 && endIdx > startIdx, 'Billing block must exist in assets/js/components.js');
    const snippet = src.slice(startIdx, endIdx);

    const sandbox = {
        window: {},
        document: undefined,
        localStorage: undefined,
        encodeURIComponent
    };
    vm.createContext(sandbox);
    vm.runInContext(snippet, sandbox);
    return {
        STRIPE_OPERATOR_LINK: sandbox.window.STRIPE_OPERATOR_LINK,
        buildStripeCheckoutUrl: sandbox.window.buildStripeCheckoutUrl,
        TerminalAiBilling: sandbox.window.TerminalAiBilling
    };
}

function createMemoryStorage() {
    const map = new Map();
    return {
        getItem(k) { return map.has(k) ? map.get(k) : null; },
        setItem(k, v) { map.set(k, String(v)); },
        removeItem(k) { map.delete(k); }
    };
}

test('STRIPE_OPERATOR_LINK and buildStripeCheckoutUrl construct exact prefilled Stripe URLs', () => {
    const { STRIPE_OPERATOR_LINK, buildStripeCheckoutUrl } = loadBillingFromComponents();
    assert.equal(STRIPE_OPERATOR_LINK, EXPECTED_STRIPE_LINK);

    assert.equal(buildStripeCheckoutUrl(null), EXPECTED_STRIPE_LINK);
    assert.equal(buildStripeCheckoutUrl(''), EXPECTED_STRIPE_LINK);
    assert.equal(buildStripeCheckoutUrl('   '), EXPECTED_STRIPE_LINK);

    assert.equal(
        buildStripeCheckoutUrl('Trader.One+VIP@Example.COM'),
        `${EXPECTED_STRIPE_LINK}?prefilled_email=${encodeURIComponent('Trader.One+VIP@Example.COM')}&client_reference_id=${encodeURIComponent('trader.one+vip@example.com')}`
    );
});

test('Guest teaser quota uses terminal_guest_queries localStorage key with 3-query cap', () => {
    const { TerminalAiBilling } = loadBillingFromComponents();
    const storage = createMemoryStorage();

    assert.equal(TerminalAiBilling.GUEST_STORAGE_KEY, 'terminal_guest_queries');
    assert.equal(TerminalAiBilling.getGuestQueriesUsed(storage), 0);

    let state = TerminalAiBilling.getGuestQuotaState(storage);
    assert.equal(state.remaining, 3);
    assert.equal(state.limit, 3);
    assert.equal(state.isSignedIn, false);

    TerminalAiBilling.incrementGuestQueriesUsed(storage);
    TerminalAiBilling.incrementGuestQueriesUsed(storage);
    assert.equal(storage.getItem('terminal_guest_queries'), '2');
    state = TerminalAiBilling.getGuestQuotaState(storage);
    assert.equal(state.remaining, 1);

    TerminalAiBilling.incrementGuestQueriesUsed(storage);
    TerminalAiBilling.incrementGuestQueriesUsed(storage);
    state = TerminalAiBilling.getGuestQuotaState(storage);
    assert.equal(state.remaining, 0);

    storage.setItem('terminal_guest_queries', 'not-a-number');
    assert.equal(TerminalAiBilling.getGuestQueriesUsed(storage), 0);
});

test('parseQuotaSnapshot and formatQuotaPillState handle Free and Operator Pro server shapes', () => {
    const { TerminalAiBilling } = loadBillingFromComponents();

    const freeSnap = TerminalAiBilling.parseQuotaSnapshot(
        { tier: 'free', remaining: 2, limit: 3 },
        { isSignedIn: true, email: 'free@test.io' }
    );
    assert.equal(freeSnap.isOperator, false);
    assert.equal(freeSnap.remaining, 2);
    assert.equal(freeSnap.limit, 3);

    const freePill = TerminalAiBilling.formatQuotaPillState(freeSnap);
    assert.equal(freePill.text, '⚡ FREE TIER • 2 / 3 QUERIES LEFT');
    assert.equal(freePill.showUpgradeBtn, true);
    assert.equal(freePill.variant, 'free');
    assert.ok(freePill.checkoutUrl.includes('prefilled_email=free%40test.io'));

    const opSnap = TerminalAiBilling.parseQuotaSnapshot(
        { quota: { plan: 'operator_pro', used: 7, monthly_limit: 100 } },
        { isSignedIn: true, email: 'pro@test.io' }
    );
    assert.equal(opSnap.isOperator, true);
    assert.equal(opSnap.remaining, 93);
    assert.equal(opSnap.limit, 100);

    const opPill = TerminalAiBilling.formatQuotaPillState(opSnap);
    assert.equal(opPill.text, '⚡ OPERATOR PRO • 93 / 100 QUERIES LEFT');
    assert.equal(opPill.showUpgradeBtn, false);
    assert.equal(opPill.variant, 'operator');

    const clamped = TerminalAiBilling.parseQuotaSnapshot({ tier: 'free', remaining: -5, limit: 3 });
    assert.equal(clamped.remaining, 0);
});

test('buildPaywallCardData renders distinct headlines for guest/free vs Operator Pro', () => {
    const { TerminalAiBilling } = loadBillingFromComponents();

    const guestPaywall = TerminalAiBilling.buildPaywallCardData({
        isOperator: false,
        isSignedIn: false,
        remaining: 0,
        limit: 3,
        email: null
    });
    assert.equal(guestPaywall.headline, 'FREE TEASER QUERIES EXHAUSTED');
    assert.equal(guestPaywall.showSignInBtn, true);
    assert.equal(guestPaywall.ctaLabel, '⚡ UPGRADE TO OPERATOR ($9.99/MO)');
    assert.equal(guestPaywall.checkoutUrl, EXPECTED_STRIPE_LINK);
    assert.equal(
        guestPaywall.copy,
        'Unlock 100 monthly Ask Terminal Anything queries across Live Sports, Prediction Markets, and Crypto Radar for $9.99/mo.'
    );

    const signedFreePaywall = TerminalAiBilling.buildPaywallCardData({
        isOperator: false,
        isSignedIn: true,
        remaining: 0,
        limit: 3,
        email: 'user@terminal.dev'
    });
    assert.equal(signedFreePaywall.headline, 'FREE TEASER QUERIES EXHAUSTED');
    assert.equal(signedFreePaywall.showSignInBtn, false);
    assert.ok(signedFreePaywall.checkoutUrl.includes('client_reference_id=user%40terminal.dev'));

    const operatorPaywall = TerminalAiBilling.buildPaywallCardData({
        isOperator: true,
        isSignedIn: true,
        remaining: 0,
        limit: 100,
        email: 'vip@terminal.dev'
    });
    assert.equal(operatorPaywall.headline, 'MONTHLY QUOTA REACHED');
    assert.equal(operatorPaywall.showSignInBtn, false);
    assert.equal(operatorPaywall.limitLabel, '0 / 100 QUERIES LEFT');
});

test('All four target surfaces contain required Stripe wiring, quota endpoints, and store highlights', () => {
    const components = fs.readFileSync('assets/js/components.js', 'utf8');
    const terminalAi = fs.readFileSync('terminal-ai.html', 'utf8');
    const storeHtml = fs.readFileSync('store.html', 'utf8');
    const dashStoreHtml = fs.readFileSync('dashboard-store.html', 'utf8');

    // components.js checks
    assert.ok(components.includes(EXPECTED_STRIPE_LINK));
    assert.ok(components.includes('https://api.terminalsoftware.online'));
    assert.ok(components.includes('/quota'));
    assert.ok(components.includes('user_email:'));
    assert.ok(components.includes('response.status === 402'));
    assert.ok(components.includes('QUOTA_EXCEEDED'));
    assert.ok(components.includes('id="terminal-ai-modal" class="hidden pointer-events-none'));

    // terminal-ai.html checks
    assert.ok(terminalAi.includes(EXPECTED_STRIPE_LINK));
    assert.ok(terminalAi.includes('https://api.terminalsoftware.online/quota'));
    assert.ok(terminalAi.includes('user_email:'));
    assert.ok(terminalAi.includes('response.status === 402'));
    assert.ok(terminalAi.includes('QUOTA_EXCEEDED'));
    assert.ok(terminalAi.includes('✓ TERMINAL AI OPERATOR ACTIVATED — 100 MONTHLY QUERIES UNLOCKED'));
    assert.ok(terminalAi.includes('window.history.replaceState'));
    assert.ok(terminalAi.includes('function formatTerminalText('), 'Fixed Markdown parser must remain intact');

    // store.html & dashboard-store.html checks
    for (const [name, html] of [['store.html', storeHtml], ['dashboard-store.html', dashStoreHtml]]) {
        assert.ok(html.includes(EXPECTED_STRIPE_LINK), `${name} must include Stripe Operator link`);
        assert.ok(html.includes('Terminal AI Operator'), `${name} must include Terminal AI Operator title`);
        assert.ok(html.includes('$9.99'), `${name} must include $9.99 price`);
        assert.ok(html.includes('100 Monthly Ask Terminal Anything Queries'), `${name} highlight 1`);
        assert.ok(html.includes('Live Search Grounding (Sports, Polymarket &amp; Crypto)'), `${name} highlight 2`);
        assert.ok(html.includes('3 Free Teaser Queries Included on Signup'), `${name} highlight 3`);
        assert.ok(html.includes('Instant Activation via Stripe'), `${name} highlight 4`);
        assert.ok(html.includes('Activate Operator ($9.99/mo)'), `${name} CTA label`);
        assert.ok(html.includes('data-stripe-operator-cta="true"'), `${name} dynamic Stripe CTA hook`);
        if (name === 'store.html') {
            const match = html.match(/<section id="ask-terminal-anything-section">[\s\S]*?<\/section>/);
            assert.ok(match, 'store.html must contain #ask-terminal-anything-section');
            assert.ok(!/\bV\d+\.\d+\b/i.test(match[0]), 'store.html AI Operator section must not contain version numbers');
        } else {
            assert.ok(!/\bV\d+\.\d+\b/i.test(html), `${name} must not contain version numbers`);
        }
    }
});
