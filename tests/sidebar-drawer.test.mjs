import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const SIDEBAR_PAGES = [
    'dashboard.html',
    'crypto-dashboard.html',
    'predictions-dashboard.html',
    'ledger.html',
    'tracker.html',
    'games.html',
    'calculators.html',
    'education.html'
];

const componentsSrc = fs.readFileSync('assets/js/components.js', 'utf8');

function createClassList(initial = []) {
    const set = new Set(initial);
    return {
        add: (...cls) => cls.forEach((c) => set.add(c)),
        remove: (...cls) => cls.forEach((c) => set.delete(c)),
        contains: (c) => set.has(c)
    };
}

function loadDrawerController() {
    const start = componentsSrc.indexOf('function toggleMobileSidebar(forceOpen)');
    const end = componentsSrc.indexOf('// Inject dark-mode PWA styles immediately');
    assert.ok(start !== -1 && end !== -1, 'toggleMobileSidebar & initMobileSidebarDrawer should exist in assets/js/components.js');
    const code = componentsSrc.slice(start, end);

    const sidebarListeners = {};
    const windowListeners = {};
    const toggleBtnAttrs = {};

    const sidebarEl = {
        id: 'mobile-sidebar',
        dataset: {},
        classList: createClassList(['fixed', '-translate-x-full']),
        addEventListener: (evt, fn) => { sidebarListeners[evt] = fn; }
    };
    const backdropEl = {
        id: 'sidebar-backdrop',
        classList: createClassList(['fixed', 'hidden', 'pointer-events-none'])
    };
    const toggleBtn = {
        setAttribute: (k, v) => { toggleBtnAttrs[k] = v; }
    };

    const sandbox = {
        window: {
            innerWidth: 768,
            addEventListener: (evt, fn) => { windowListeners[evt] = fn; }
        },
        document: {
            getElementById: (id) => (id === 'mobile-sidebar' ? sidebarEl : (id === 'sidebar-backdrop' ? backdropEl : null)),
            querySelectorAll: (sel) => (sel === '[data-sidebar-toggle]' ? [toggleBtn] : [])
        }
    };
    vm.createContext(sandbox);
    vm.runInContext(code, sandbox);

    return {
        toggleMobileSidebar: sandbox.toggleMobileSidebar,
        initMobileSidebarDrawer: sandbox.initMobileSidebarDrawer,
        sidebarEl,
        backdropEl,
        toggleBtnAttrs,
        sidebarListeners,
        windowListeners,
        win: sandbox.window
    };
}

test('All 8 sidebar pages eliminate portrait tablet md:flex-row trap and implement slide-out #mobile-sidebar drawer', () => {
    for (const page of SIDEBAR_PAGES) {
        const html = fs.readFileSync(page, 'utf8');

        assert.ok(!/<main[^>]*md:flex-row/.test(html), `${page}: <main> must not use md:flex-row`);
        assert.ok(!/<main[^>]*\bz-10\b/.test(html), `${page}: <main> must not create a z-10 stacking context trapping #mobile-sidebar beneath #global-nav`);
        assert.ok(html.includes('flex-col lg:flex-row'), `${page}: outer flex wrapper must switch to row at lg`);
        assert.ok(html.includes('id="mobile-sidebar"'), `${page}: must define <aside id="mobile-sidebar">`);
        assert.ok(html.includes('fixed inset-y-0 left-0 z-50 w-64'), `${page}: drawer must be fixed off-canvas below lg`);
        assert.ok(html.includes('transform -translate-x-full transition-transform duration-300 ease-in-out overflow-y-auto'), `${page}: drawer must animate with -translate-x-full`);
        assert.ok(html.includes('lg:static lg:translate-x-0 lg:z-auto'), `${page}: drawer must return to static visible sidebar on desktop lg+`);
        assert.ok(html.includes('id="sidebar-backdrop"') && html.includes('onclick="toggleMobileSidebar()"') && html.includes('hidden pointer-events-none lg:hidden'), `${page}: must include inactive pointer-events-none backdrop overlay`);
        assert.ok(html.includes('data-sidebar-toggle="true"') && html.includes('MENU'), `${page}: must include lg:hidden MENU toggle button`);
        assert.ok(html.includes('data-sidebar-close="true"') && html.includes('✕'), `${page}: must include lg:hidden close button inside drawer`);
        assert.ok(html.includes('w-full flex-1') && html.includes('min-w-0'), `${page}: main content column must have w-full flex-1 min-w-0`);
    }
});

test('components.js top navbar applies whitespace-nowrap and tightened portrait-tablet spacing', () => {
    assert.ok(componentsSrc.includes('hidden md:flex gap-2.5 lg:gap-5 items-center'), 'Navbar should tighten gap on tablet widths');
    assert.ok(componentsSrc.includes('text-[11px] lg:text-xs font-semibold text-white group-hover:text-cyanAccent transition tracking-wide uppercase flex items-center gap-1 focus:outline-none whitespace-nowrap'), 'Resources button should have whitespace-nowrap and tablet font size');
    assert.ok(componentsSrc.includes('text-[11px] lg:text-xs font-semibold text-white group-hover:text-neon transition tracking-wide uppercase flex items-center gap-1 focus:outline-none whitespace-nowrap'), 'Free Tools button should have whitespace-nowrap and tablet font size');
    assert.ok(componentsSrc.includes('Sign Out</button>') && /Sign Out<\/button>/.test(componentsSrc), 'Sign Out button should exist');
    const authSection = componentsSrc.slice(componentsSrc.indexOf('const desktopHtml = isLoggedIn'), componentsSrc.indexOf('const mobileHtml = isLoggedIn'));
    assert.equal((authSection.match(/whitespace-nowrap/g) || []).length, 2, 'Both Sign Out and Sign In desktop buttons must have whitespace-nowrap');
});

test('toggleMobileSidebar and initMobileSidebarDrawer toggle classes, aria-expanded, and auto-close on < 1024px', () => {
    const ctx = loadDrawerController();
    ctx.initMobileSidebarDrawer();

    // Initially closed -> open
    const opened = ctx.toggleMobileSidebar();
    assert.equal(opened, true);
    assert.equal(ctx.sidebarEl.classList.contains('-translate-x-full'), false);
    assert.equal(ctx.backdropEl.classList.contains('hidden'), false);
    assert.equal(ctx.backdropEl.classList.contains('pointer-events-none'), false);
    assert.equal(ctx.toggleBtnAttrs['aria-expanded'], 'true');

    // Clicking a nav link inside drawer on 768px portrait tablet auto-closes it
    ctx.sidebarListeners.click({
        target: {
            closest: () => ({ hasAttribute: () => false })
        }
    });
    assert.equal(ctx.sidebarEl.classList.contains('-translate-x-full'), true);
    assert.equal(ctx.backdropEl.classList.contains('hidden'), true);
    assert.equal(ctx.backdropEl.classList.contains('pointer-events-none'), true);
    assert.equal(ctx.toggleBtnAttrs['aria-expanded'], 'false');

    // Open again, press Escape -> closes
    ctx.toggleMobileSidebar(true);
    ctx.windowListeners.keydown({ key: 'Escape' });
    assert.equal(ctx.sidebarEl.classList.contains('-translate-x-full'), true);

    // Open again, resize to desktop >= 1024 -> cleans up backdrop & resets mobile state
    ctx.toggleMobileSidebar(true);
    ctx.win.innerWidth = 1280;
    ctx.windowListeners.resize();
    assert.equal(ctx.backdropEl.classList.contains('hidden'), true);
    assert.equal(ctx.toggleBtnAttrs['aria-expanded'], 'false');
});
