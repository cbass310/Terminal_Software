import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();

function createMockStorage() {
    const store = new Map();
    return {
        getItem(key) {
            return store.has(key) ? store.get(key) : null;
        },
        setItem(key, value) {
            store.set(String(key), String(value));
        },
        removeItem(key) {
            store.delete(key);
        },
        clear() {
            store.clear();
        },
        _dump() {
            return Object.fromEntries(store.entries());
        }
    };
}

test('TerminalCardEngine theme state persists to exact shared localStorage keys and normalizes invalid input', () => {
    const mockStorage = createMockStorage();
    const prevStorage = globalThis.localStorage;
    globalThis.localStorage = mockStorage;

    try {
        delete require.cache[require.resolve(path.join(ROOT, 'assets/js/card-engine.js'))];
        const CE = require(path.join(ROOT, 'assets/js/card-engine.js'));

        assert.equal(CE.FACE_THEME_KEY, 'terminal_card_face_theme');
        assert.equal(CE.TABLE_THEME_KEY, 'terminal_table_theme');
        assert.equal(CE.THEME_CHANGE_EVENT, 'terminal-card-theme-change');

        assert.deepEqual(CE.getThemes(), { face: 'neon', table: 'obsidian' });

        const updated = CE.setThemes({ face: 'classic', table: 'emerald' });
        assert.deepEqual(updated, { face: 'classic', table: 'emerald' });
        assert.equal(mockStorage.getItem('terminal_card_face_theme'), 'classic');
        assert.equal(mockStorage.getItem('terminal_table_theme'), 'emerald');
        assert.deepEqual(CE.getThemes(), { face: 'classic', table: 'emerald' });

        // Partial update preserves the other key
        const winter = CE.setThemes({ table: 'winter' });
        assert.deepEqual(winter, { face: 'classic', table: 'winter' });
        assert.equal(mockStorage.getItem('terminal_card_face_theme'), 'classic');
        assert.equal(mockStorage.getItem('terminal_table_theme'), 'winter');

        // Invalid values safely normalize to defaults
        const normalized = CE.setThemes({ face: 'invalid-face', table: 'mars' });
        assert.deepEqual(normalized, { face: 'neon', table: 'obsidian' });
        assert.equal(mockStorage.getItem('terminal_card_face_theme'), 'neon');
        assert.equal(mockStorage.getItem('terminal_table_theme'), 'obsidian');
    } finally {
        if (prevStorage === undefined) {
            delete globalThis.localStorage;
        } else {
            globalThis.localStorage = prevStorage;
        }
    }
});

test('renderCardHtml renders Neon and Classic Crisp faces and woven backs accurately', () => {
    const mockStorage = createMockStorage();
    const prevStorage = globalThis.localStorage;
    globalThis.localStorage = mockStorage;

    try {
        delete require.cache[require.resolve(path.join(ROOT, 'assets/js/card-engine.js'))];
        const CE = require(path.join(ROOT, 'assets/js/card-engine.js'));

        const heartAce = { id: 'AH', rank: 'A', value: 14, suit: 'H', suitName: 'Hearts', suitSymbol: '♥' };
        const spadeKing = { id: 'KS', rank: 'K', value: 13, suit: 'S', suitName: 'Spades', suitSymbol: '♠' };

        // Neon default
        CE.setThemes({ face: 'neon', table: 'obsidian' });
        const neonHeart = CE.renderCardHtml(heartAce);
        assert.match(neonHeart, /tce-card tce-size-md tce-theme-neon/);
        assert.match(neonHeart, /text-rose-400/);
        assert.match(neonHeart, /tce-center-emblem/);

        const neonBack = CE.renderCardHtml(heartAce, { faceDown: true });
        assert.match(neonBack, /tce-theme-neon/);
        assert.match(neonBack, /bg-\[#0f172a\]/);

        // Classic Crisp
        CE.setThemes({ face: 'classic', table: 'emerald' });
        const classicHeart = CE.renderCardHtml(heartAce);
        assert.match(classicHeart, /tce-card tce-size-md tce-theme-classic/);
        assert.match(classicHeart, /bg-white/);
        assert.match(classicHeart, /text-red-600/);

        const classicSpade = CE.renderCardHtml(spadeKing);
        assert.match(classicSpade, /tce-theme-classic/);
        assert.match(classicSpade, /bg-white/);
        assert.match(classicSpade, /text-slate-900/);

        const classicBack = CE.renderCardHtml(heartAce, { faceDown: true });
        assert.match(classicBack, /tce-theme-classic/);
        assert.match(classicBack, /tce-classic-back-pattern/);
    } finally {
        if (prevStorage === undefined) {
            delete globalThis.localStorage;
        } else {
            globalThis.localStorage = prevStorage;
        }
    }
});

test('renderColorCardHtml renders Neon and Classic Crisp vibrant solid cards for Last Card', () => {
    const mockStorage = createMockStorage();
    const prevStorage = globalThis.localStorage;
    globalThis.localStorage = mockStorage;

    try {
        delete require.cache[require.resolve(path.join(ROOT, 'assets/js/card-engine.js'))];
        const CE = require(path.join(ROOT, 'assets/js/card-engine.js'));

        const roseSeven = { id: 'CA_rose_7_1', type: 'colorAction', color: 'rose', rank: '7', value: 7, isAction: false, isWild: false };
        const wildFour = { id: 'CA_WILD4_1', type: 'colorAction', color: 'wild', rank: '+4', value: 50, isAction: true, isWild: true };

        CE.setThemes({ face: 'neon', table: 'obsidian' });
        const neonCard = CE.renderColorCardHtml(roseSeven);
        assert.match(neonCard, /tce-card tce-color-card tce-size-md tce-theme-neon/);
        assert.match(neonCard, /via-\[#0f172a\]/);

        CE.setThemes({ face: 'classic', table: 'winter' });
        const classicCard = CE.renderColorCardHtml(roseSeven);
        assert.match(classicCard, /tce-card tce-color-card tce-size-md tce-theme-classic/);
        assert.match(classicCard, /from-rose-500 via-red-500 to-rose-700/);
        assert.match(classicCard, /bg-white\/95/);
        assert.match(classicCard, /rounded-full/);

        const classicWild = CE.renderColorCardHtml(wildFour);
        assert.match(classicWild, /tce-theme-classic/);
        assert.match(classicWild, /text-slate-900/);

        const classicColorBack = CE.renderColorCardHtml(roseSeven, { faceDown: true });
        assert.match(classicColorBack, /tce-classic-color-back-pattern/);
    } finally {
        if (prevStorage === undefined) {
            delete globalThis.localStorage;
        } else {
            globalThis.localStorage = prevStorage;
        }
    }
});

test('All 5 Terminal Arcade card games wire the shared theme engine, table surface, live listener, and zero version tags', () => {
    const pages = [
        {
            file: 'solitaire/index.html',
            headerBtn: 'btn-sol-theme-header',
            utilBtn: 'btn-sol-theme-util',
            usesModal: true
        },
        {
            file: 'blackjack/index.html',
            headerBtn: 'btn-bj-theme-header',
            utilBtn: 'btn-bj-theme-dock',
            usesModal: true
        },
        {
            file: 'poker/index.html',
            headerBtn: 'btn-poker-theme-header',
            utilBtn: 'btn-poker-theme-tray',
            usesModal: true
        },
        {
            file: 'lastcard/index.html',
            headerBtn: 'btn-lc-theme-header',
            utilBtn: 'btn-lc-theme-dock',
            usesModal: true
        },
        {
            file: 'freecell/index.html',
            headerBtn: 'btn-open-theme-header',
            utilBtn: 'btn-dock-theme',
            usesModal: false
        }
    ];

    for (const p of pages) {
        const html = fs.readFileSync(path.join(ROOT, p.file), 'utf8');
        assert.ok(html.includes('assets/js/card-engine.js'), `${p.file} must load card-engine.js`);
        assert.ok(html.includes('data-tce-table-surface'), `${p.file} must mark its table surface with data-tce-table-surface`);
        assert.ok(html.includes('terminal-card-theme-change'), `${p.file} must listen for terminal-card-theme-change`);
        assert.ok(html.includes(p.headerBtn), `${p.file} must include header theme button ${p.headerBtn}`);
        assert.ok(html.includes(p.utilBtn), `${p.file} must include secondary theme control ${p.utilBtn}`);

        if (p.usesModal) {
            assert.ok(html.includes('TerminalCardEngine.openThemeModal('), `${p.file} must trigger TerminalCardEngine.openThemeModal()`);
        } else {
            assert.ok(html.includes('CE.getThemes') && html.includes('CE.setThemes'), `${p.file} must sync with CE.getThemes/CE.setThemes`);
        }

        // Preserve global shell
        assert.ok(html.includes('id="global-nav"'), `${p.file} must keep global-nav`);
        assert.ok(html.includes('id="global-footer"'), `${p.file} must keep global-footer`);

        // Ensure no version strings like v1.0 / v2.1 appear in visible HTML
        const bodyOnly = html.split('<script')[0];
        assert.doesNotMatch(bodyOnly, /\bv\d+\.\d+(?:\.\d+)?\b/i, `${p.file} must not display version numbers in UI`);
    }
});
