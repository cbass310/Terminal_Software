import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const componentsSource = fs.readFileSync(new URL('../assets/js/components.js', import.meta.url), 'utf8');

function loadComponentsHelpers() {
    const sandbox = {
        window: { location: { pathname: '/' } },
        document: {
            addEventListener: () => {},
            getElementById: () => null,
            querySelector: () => null,
            head: { appendChild: () => {} },
            body: { classList: { add: () => {}, toggle: () => {}, contains: () => false }, appendChild: () => {} }
        },
        localStorage: { length: 0, key: () => '', getItem: () => null, setItem: () => {} }
    };
    vm.runInNewContext(componentsSource, sandbox);
    return {
        TERMINAL_GAME_SUBDIRS: sandbox.window.TERMINAL_GAME_SUBDIRS,
        isTerminalGamePage: sandbox.window.isTerminalGamePage
    };
}

test('isTerminalGamePage detects all 18 Terminal Arcade game subdirectories and ignores non-game pages', () => {
    const { TERMINAL_GAME_SUBDIRS, isTerminalGamePage } = loadComponentsHelpers();
    const expected = [
        '/gridiron/', '/hardwood/', '/baseball/', '/hockey/', '/nascar/', '/sportsbook/',
        '/poker/', '/blackjack/', '/solitaire/', '/freecell/', '/lastcard/', '/sudoku/',
        '/Terminal_Tetris/', '/chess/', '/checkers/', '/yatzy/', '/shut-the-box/', '/trace/'
    ];
    assert.deepEqual(Array.from(TERMINAL_GAME_SUBDIRS), expected);

    for (const dir of expected) {
        assert.equal(isTerminalGamePage(`${dir}index.html`), true, `Expected true for ${dir}index.html`);
    }

    const nonGamePaths = ['/', '/index.html', '/games.html', '/dashboard.html', '/terminal-ai.html', '/tutorials/guide.html'];
    for (const p of nonGamePaths) {
        assert.equal(isTerminalGamePage(p), false, `Expected false for ${p}`);
    }
});

test('game pages contain required viewport-fit and touch-controls-only hooks', () => {
    const tetrisHtml = fs.readFileSync(new URL('../Terminal_Tetris/index.html', import.meta.url), 'utf8');
    assert.match(tetrisHtml, /touch-controls-only/);
    assert.match(tetrisHtml, /calc\(100svh - 190px\)/);
    assert.match(tetrisHtml, /calc\(100svh - 110px\)/);

    for (const rel of ['../chess/index.html', '../checkers/index.html', '../sudoku/index.html']) {
        const html = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
        assert.match(html, /board-square-clamp/, `${rel} missing board-square-clamp`);
        assert.match(html, /calc\(100svh - 210px\)/, `${rel} missing 210px clamp`);
        assert.match(html, /calc\(100svh - 120px\)/, `${rel} missing 120px focus clamp`);
        assert.match(html, /lg:flex-row/, `${rel} missing lg:flex-row layout`);
    }

    for (const rel of ['../poker/index.html', '../blackjack/index.html', '../solitaire/index.html', '../lastcard/index.html']) {
        const html = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
        assert.match(html, /max-height:\s*820px/, `${rel} missing compact laptop media query`);
        assert.match(html, /max-height:\s*780px/, `${rel} missing short-laptop 780px media query`);
        assert.match(html, /terminal-focus-mode/, `${rel} missing focus mode styling`);
    }

    const sudokuHtml = fs.readFileSync(new URL('../sudoku/index.html', import.meta.url), 'utf8');
    assert.match(sudokuHtml, /max-height:\s*780px/);
    assert.match(sudokuHtml, /calc\(100svh - 190px\)/);

    assert.match(componentsSource, /max-height:\s*780px/);
    assert.match(componentsSource, /--tce-card-w:\s*62px/);
    assert.match(componentsSource, /--tce-card-h:\s*88px/);

    const dynastySource = fs.readFileSync(new URL('../assets/js/dynasty-engine.js', import.meta.url), 'utf8');
    assert.match(dynastySource, /dynasty-viewport-fit/);
    assert.match(dynastySource, /max-height:\s*200px/);
    assert.match(dynastySource, /height:\s*270px/);
});

test('TerminalCardEngine renders tce-card and size classes for responsive viewport scaling', async () => {
    const mod = await import('../assets/js/card-engine.js');
    const engine = mod.default || mod;

    const standardUp = engine.renderCardHtml({ rank: 'A', suit: 'S', suitName: 'Spades' }, { size: 'md' });
    assert.match(standardUp, /tce-card tce-size-md/);
    assert.match(standardUp, /tce-center-emblem/);

    const standardDown = engine.renderCardHtml(null, { faceDown: true, size: 'md' });
    assert.match(standardDown, /tce-card tce-size-md/);

    const colorUp = engine.renderColorCardHtml({ rank: '7', color: 'cyan' }, { size: 'md' });
    assert.match(colorUp, /tce-card tce-color-card tce-size-md/);
    assert.match(colorUp, /tce-center-emblem/);

    const colorDown = engine.renderColorCardHtml(null, { faceDown: true, size: 'md' });
    assert.match(colorDown, /tce-card tce-color-card tce-size-md/);
});

test('all 15 arcade games and shared engines include strictly scoped @media (max-width: 767px) mobile zero-scroll rules', () => {
    assert.match(componentsSource, /@media\s*\(max-width:\s*767px\)/);
    assert.match(componentsSource, /--tce-card-w:\s*54px/);
    assert.match(componentsSource, /--tce-card-h:\s*76px/);

    const cardEngineSource = fs.readFileSync(new URL('../assets/js/card-engine.js', import.meta.url), 'utf8');
    assert.match(cardEngineSource, /@media\s*\(max-width:\s*767px\)/);
    assert.match(cardEngineSource, /--tce-card-w:\s*54px/);
    assert.match(cardEngineSource, /--tce-card-h:\s*76px/);

    const dynastySource = fs.readFileSync(new URL('../assets/js/dynasty-engine.js', import.meta.url), 'utf8');
    assert.match(dynastySource, /@media\s*\(max-width:\s*767px\)/);
    assert.match(dynastySource, /max-height:\s*210px/);
    assert.match(dynastySource, /height:\s*220px/);
    assert.match(dynastySource, /max-height:\s*300px/);

    const mobileGamePages = [
        '../poker/index.html',
        '../blackjack/index.html',
        '../solitaire/index.html',
        '../freecell/index.html',
        '../lastcard/index.html',
        '../sudoku/index.html',
        '../Terminal_Tetris/index.html',
        '../chess/index.html',
        '../checkers/index.html',
        '../sportsbook/index.html',
        '../squared-circle-tycoon.html'
    ];
    for (const rel of mobileGamePages) {
        const html = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
        assert.match(html, /@media\s*\(max-width:\s*767px\)/, `${rel} missing @media (max-width: 767px) block`);
    }

    const sudokuHtml = fs.readFileSync(new URL('../sudoku/index.html', import.meta.url), 'utf8');
    assert.match(sudokuHtml, /min\(94vw,\s*340px\)/);
    assert.match(sudokuHtml, /repeat\(9,\s*minmax\(0,\s*1fr\)\)/);

    const tetrisHtml = fs.readFileSync(new URL('../Terminal_Tetris/index.html', import.meta.url), 'utf8');
    assert.match(tetrisHtml, /calc\(100svh - 245px\)/);

    for (const rel of ['../chess/index.html', '../checkers/index.html']) {
        const html = fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
        assert.match(html, /min\(94vw,\s*360px\)/, `${rel} missing min(94vw, 360px) mobile board sizing`);
    }
});

