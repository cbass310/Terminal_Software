/**
 * Terminal Software — Shared Playing Card Engine (assets/js/card-engine.js)
 * Zero-dependency Vanilla JS engine powering Grid Poker (Daily 4x4), Blackjack +EV Blitz,
 * Terminal Solitaire, Terminal FreeCell, and Last Card (Color Clash).
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.TerminalCardEngine = factory();
    }
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    // ============================================================================
    // 0. SHARED CARD FACE & TABLE BACKDROP THEME ENGINE
    // ============================================================================
    const FACE_THEME_KEY = 'terminal_card_face_theme';
    const TABLE_THEME_KEY = 'terminal_table_theme';
    const THEME_CHANGE_EVENT = 'terminal-card-theme-change';

    let memoryThemeState = {
        face: 'neon',
        table: 'obsidian'
    };
    let activeModalOnChange = null;
    let themeModalEscapeBound = false;

    function normalizeFaceTheme(val) {
        return String(val || '').toLowerCase() === 'classic' ? 'classic' : 'neon';
    }

    function normalizeTableTheme(val) {
        const norm = String(val || '').toLowerCase();
        if (norm === 'emerald' || norm === 'winter') return norm;
        return 'obsidian';
    }

    function readStorageSafe(key) {
        try {
            if (typeof localStorage !== 'undefined' && localStorage) {
                return localStorage.getItem(key);
            }
        } catch (_e) {}
        return null;
    }

    function writeStorageSafe(key, value) {
        try {
            if (typeof localStorage !== 'undefined' && localStorage) {
                localStorage.setItem(key, value);
            }
        } catch (_e) {}
    }

    function getThemes() {
        const storedFace = readStorageSafe(FACE_THEME_KEY);
        const storedTable = readStorageSafe(TABLE_THEME_KEY);
        const face = storedFace ? normalizeFaceTheme(storedFace) : memoryThemeState.face;
        const table = storedTable ? normalizeTableTheme(storedTable) : memoryThemeState.table;
        memoryThemeState = { face, table };
        return { face, table };
    }

    function injectThemeStyles() {
        if (typeof document === 'undefined' || !document.head) return;
        if (document.getElementById('tce-shared-theme-styles')) return;
        const style = document.createElement('style');
        style.id = 'tce-shared-theme-styles';
        style.textContent = `
            .tce-table-surface {
                transition: background 260ms ease, border-color 260ms ease, box-shadow 260ms ease;
            }
            .tce-table-obsidian {
                background: radial-gradient(ellipse at 50% 0%, rgba(14, 165, 233, 0.14), rgba(15, 23, 42, 0.92) 55%, rgba(2, 6, 23, 0.98) 100%) !important;
                border-color: rgba(255, 255, 255, 0.11) !important;
            }
            .tce-table-emerald {
                background:
                    radial-gradient(ellipse at 50% 18%, rgba(16, 185, 129, 0.30), rgba(6, 78, 59, 0.92) 48%, rgba(2, 44, 34, 0.98) 100%) !important;
                border-color: rgba(52, 211, 153, 0.36) !important;
                box-shadow: inset 0 0 80px rgba(0, 0, 0, 0.42), 0 22px 45px rgba(0, 0, 0, 0.45) !important;
            }
            .tce-table-winter {
                background:
                    radial-gradient(ellipse at 50% 12%, rgba(56, 189, 248, 0.24), rgba(15, 42, 54, 0.92) 48%, rgba(7, 22, 30, 0.98) 100%) !important;
                border-color: rgba(125, 211, 252, 0.32) !important;
                box-shadow: inset 0 0 80px rgba(0, 0, 0, 0.42), 0 22px 45px rgba(0, 0, 0, 0.45) !important;
            }
            /* Keep subtle secondary labels crisp on Emerald Felt & Winter Pine backdrops */
            .tce-table-emerald .text-slate-500,
            .tce-table-emerald .text-slate-400 {
                color: rgba(209, 250, 229, 0.84);
            }
            .tce-table-winter .text-slate-500,
            .tce-table-winter .text-slate-400 {
                color: rgba(224, 242, 254, 0.82);
            }
            /* Classic card back diamond weave texture */
            .tce-classic-back-pattern {
                background-color: #10254a;
                background-image:
                    repeating-linear-gradient(45deg, rgba(56, 189, 248, 0.14) 0px, rgba(56, 189, 248, 0.14) 2px, transparent 2px, transparent 8px),
                    repeating-linear-gradient(-45deg, rgba(56, 189, 248, 0.14) 0px, rgba(56, 189, 248, 0.14) 2px, transparent 2px, transparent 8px);
            }
            .tce-classic-color-back-pattern {
                background-color: #1f1024;
                background-image:
                    repeating-linear-gradient(45deg, rgba(244, 63, 94, 0.18) 0px, rgba(244, 63, 94, 0.18) 2px, transparent 2px, transparent 8px),
                    repeating-linear-gradient(-45deg, rgba(245, 158, 11, 0.15) 0px, rgba(245, 158, 11, 0.15) 2px, transparent 2px, transparent 8px);
            }
        `;
        document.head.appendChild(style);
    }

    function applyTableThemeClass(el, tableTheme) {
        if (!el || !el.classList) return;
        el.classList.add('tce-table-surface');
        el.classList.remove('tce-table-obsidian', 'tce-table-emerald', 'tce-table-winter');
        el.classList.add(`tce-table-${normalizeTableTheme(tableTheme)}`);
    }

    function applyThemesToDOM(themes, explicitTarget) {
        const current = themes || getThemes();
        if (typeof document === 'undefined') return current;

        injectThemeStyles();

        if (document.documentElement) {
            document.documentElement.setAttribute('data-card-theme', current.face);
            document.documentElement.setAttribute('data-table-theme', current.table);
        }
        if (document.body) {
            document.body.setAttribute('data-card-theme', current.face);
            document.body.setAttribute('data-table-theme', current.table);
        }

        const surfaces = document.querySelectorAll('[data-tce-table-surface]');
        surfaces.forEach((el) => applyTableThemeClass(el, current.table));
        if (explicitTarget) {
            applyTableThemeClass(explicitTarget, current.table);
        }

        syncThemeModalUI(current);
        return current;
    }

    function setThemes(partial = {}, options = {}) {
        const prev = getThemes();
        const next = {
            face: partial.face !== undefined ? normalizeFaceTheme(partial.face) : prev.face,
            table: partial.table !== undefined ? normalizeTableTheme(partial.table) : prev.table
        };

        memoryThemeState = next;
        writeStorageSafe(FACE_THEME_KEY, next.face);
        writeStorageSafe(TABLE_THEME_KEY, next.table);

        applyThemesToDOM(next, options.targetEl);

        if (typeof window !== 'undefined' && typeof CustomEvent === 'function' && typeof window.dispatchEvent === 'function') {
            try {
                window.dispatchEvent(new CustomEvent(THEME_CHANGE_EVENT, { detail: Object.assign({}, next) }));
            } catch (_e) {}
        }

        if (typeof activeModalOnChange === 'function') {
            try {
                activeModalOnChange(Object.assign({}, next));
            } catch (_e) {}
        }

        return next;
    }

    function syncThemeModalUI(themes) {
        if (typeof document === 'undefined') return;
        const current = themes || getThemes();

        const neonBtn = document.getElementById('tce-face-btn-neon');
        const classicBtn = document.getElementById('tce-face-btn-classic');
        if (neonBtn && classicBtn) {
            const activeCls = 'bg-cyanAccent/15 border-cyanAccent ring-1 ring-cyanAccent shadow-[0_0_16px_rgba(6,182,212,0.22)]';
            const idleCls = 'bg-[#020617]/75 border-white/10 hover:border-white/25';
            neonBtn.className = `p-3 rounded-xl border text-left transition-all cursor-pointer ${current.face === 'neon' ? activeCls : idleCls}`;
            classicBtn.className = `p-3 rounded-xl border text-left transition-all cursor-pointer ${current.face === 'classic' ? activeCls : idleCls}`;
        }

        ['obsidian', 'emerald', 'winter'].forEach((key) => {
            const btn = document.getElementById(`tce-table-btn-${key}`);
            if (!btn) return;
            const activeCls = 'bg-cyanAccent/15 border-cyanAccent ring-1 ring-cyanAccent shadow-[0_0_14px_rgba(6,182,212,0.22)]';
            const idleCls = 'bg-[#020617]/75 border-white/10 hover:border-white/25';
            btn.className = `p-2.5 rounded-xl border text-center transition-all cursor-pointer ${current.table === key ? activeCls : idleCls}`;
        });
    }

    function ensureThemeModalElement() {
        if (typeof document === 'undefined' || !document.body) return null;
        let modal = document.getElementById('tce-theme-modal');
        if (modal) return modal;

        modal = document.createElement('div');
        modal.id = 'tce-theme-modal';
        modal.className = 'hidden pointer-events-none fixed inset-0 z-[120] bg-black/75 backdrop-blur-md items-center justify-center p-4';
        modal.innerHTML = `
            <div class="w-full max-w-md bg-[#0f172a] border border-cyan-400/35 rounded-2xl p-5 shadow-[0_0_50px_rgba(0,0,0,0.85)] text-slate-200 relative">
                <div class="flex items-center justify-between pb-3 mb-4 border-b border-white/10">
                    <div>
                        <h2 class="font-impact text-xl text-white uppercase tracking-widest leading-tight">Table &amp; Card Studio</h2>
                        <p class="font-mono text-[10px] text-slate-400 uppercase tracking-wider mt-0.5">Synced across all Terminal Arcade card games</p>
                    </div>
                    <button id="tce-theme-close-x" type="button" aria-label="Close Theme Picker" class="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer transition-colors">✕</button>
                </div>

                <!-- Card Face Picker -->
                <div class="mb-4">
                    <div class="font-mono text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">CARD FACE STYLE</div>
                    <div class="grid grid-cols-2 gap-2.5">
                        <button id="tce-face-btn-neon" type="button" data-tce-face-choice="neon" class="p-3 rounded-xl border text-left transition-all cursor-pointer">
                            <div class="flex items-center justify-between mb-1.5">
                                <span class="font-mono text-xs font-black text-cyan-300">TERMINAL NEON</span>
                                <span class="px-1.5 py-0.5 rounded bg-[#020617] border border-rose-500/60 text-rose-400 font-mono text-[10px] font-black">A♥</span>
                            </div>
                            <p class="font-mono text-[9px] text-slate-400 leading-snug">Dark slate cards with glowing cyber suits</p>
                        </button>
                        <button id="tce-face-btn-classic" type="button" data-tce-face-choice="classic" class="p-3 rounded-xl border text-left transition-all cursor-pointer">
                            <div class="flex items-center justify-between mb-1.5">
                                <span class="font-mono text-xs font-black text-white">CLASSIC CRISP</span>
                                <span class="px-1.5 py-0.5 rounded bg-white border border-slate-300 text-red-600 font-mono text-[10px] font-black shadow-sm">A♥</span>
                            </div>
                            <p class="font-mono text-[9px] text-slate-400 leading-snug">Bright high-contrast cards for crisp readability</p>
                        </button>
                    </div>
                </div>

                <!-- Table Backdrop Picker -->
                <div class="mb-5">
                    <div class="font-mono text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">TABLE BACKDROP</div>
                    <div class="grid grid-cols-3 gap-2">
                        <button id="tce-table-btn-obsidian" type="button" data-tce-table-choice="obsidian" class="p-2.5 rounded-xl border text-center transition-all cursor-pointer">
                            <div class="w-full h-7 rounded-lg mb-1.5 bg-[#020617] border border-cyan-500/40 shadow-inner"></div>
                            <span class="font-mono text-[10px] font-bold text-white uppercase">OBSIDIAN</span>
                        </button>
                        <button id="tce-table-btn-emerald" type="button" data-tce-table-choice="emerald" class="p-2.5 rounded-xl border text-center transition-all cursor-pointer">
                            <div class="w-full h-7 rounded-lg mb-1.5 bg-gradient-to-br from-emerald-600 via-emerald-800 to-emerald-950 border border-emerald-400/50 shadow-inner"></div>
                            <span class="font-mono text-[10px] font-bold text-emerald-300 uppercase">EMERALD FELT</span>
                        </button>
                        <button id="tce-table-btn-winter" type="button" data-tce-table-choice="winter" class="p-2.5 rounded-xl border text-center transition-all cursor-pointer">
                            <div class="w-full h-7 rounded-lg mb-1.5 bg-gradient-to-br from-sky-800 via-slate-900 to-slate-950 border border-sky-300/45 shadow-inner"></div>
                            <span class="font-mono text-[10px] font-bold text-sky-200 uppercase">WINTER PINE</span>
                        </button>
                    </div>
                </div>

                <button id="tce-theme-done-btn" type="button" class="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-sky-400 text-[#020617] font-mono text-xs font-black uppercase tracking-widest cursor-pointer transition-all">
                    DONE
                </button>
            </div>
        `;

        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeThemeModal();
        });

        const closeX = modal.querySelector('#tce-theme-close-x');
        const doneBtn = modal.querySelector('#tce-theme-done-btn');
        if (closeX) closeX.addEventListener('click', closeThemeModal);
        if (doneBtn) doneBtn.addEventListener('click', closeThemeModal);

        modal.querySelectorAll('[data-tce-face-choice]').forEach((btn) => {
            btn.addEventListener('click', () => {
                setThemes({ face: btn.getAttribute('data-tce-face-choice') });
            });
        });

        modal.querySelectorAll('[data-tce-table-choice]').forEach((btn) => {
            btn.addEventListener('click', () => {
                setThemes({ table: btn.getAttribute('data-tce-table-choice') });
            });
        });

        document.body.appendChild(modal);

        if (!themeModalEscapeBound) {
            themeModalEscapeBound = true;
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    const m = document.getElementById('tce-theme-modal');
                    if (m && !m.classList.contains('hidden')) {
                        closeThemeModal();
                    }
                }
            });
        }

        return modal;
    }

    function openThemeModal(onChangeCallback) {
        if (typeof onChangeCallback === 'function') {
            activeModalOnChange = onChangeCallback;
        }
        const modal = ensureThemeModalElement();
        if (!modal) return;
        syncThemeModalUI(getThemes());
        modal.classList.remove('hidden', 'pointer-events-none');
        modal.classList.add('flex');
    }

    function closeThemeModal() {
        if (typeof document === 'undefined') return;
        const modal = document.getElementById('tce-theme-modal');
        if (!modal) return;
        modal.classList.add('hidden', 'pointer-events-none');
        modal.classList.remove('flex');
    }

    // ============================================================================
    // 1. DAILY SEEDED PRNG (getDailySeed + mulberry32)
    // ============================================================================
    function getTodayDateStr(dateObj) {
        const d = dateObj instanceof Date ? dateObj : new Date();
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    function getDailySeed(dateStr) {
        const str = (dateStr && String(dateStr).trim()) || getTodayDateStr();
        const normalized = `TERMINAL_ARCADE_SEED::${str}`;
        let h = 2166136261 >>> 0;
        for (let i = 0; i < normalized.length; i++) {
            h ^= normalized.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return h >>> 0;
    }

    function mulberry32(seed) {
        let a = (seed >>> 0) || 1;
        return function () {
            let t = (a += 0x6D2B79F5);
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function shuffleDeck(deck, seedOrRng) {
        const copy = Array.isArray(deck) ? deck.slice() : [];
        let rng = Math.random;
        if (typeof seedOrRng === 'function') {
            rng = seedOrRng;
        } else if (typeof seedOrRng === 'number') {
            rng = mulberry32(seedOrRng);
        } else if (typeof seedOrRng === 'string' && seedOrRng.trim()) {
            rng = mulberry32(getDailySeed(seedOrRng.trim()));
        }

        for (let i = copy.length - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            const temp = copy[i];
            copy[i] = copy[j];
            copy[j] = temp;
        }
        return copy;
    }

    // ============================================================================
    // 2. DECK BUILDER ('standard52' & 'colorAction')
    // ============================================================================
    const STANDARD_SUITS = [
        { code: 'S', name: 'Spades', symbol: '♠', colorGroup: 'cyberCyan' },
        { code: 'H', name: 'Hearts', symbol: '♥', colorGroup: 'neonRose' },
        { code: 'D', name: 'Diamonds', symbol: '♦', colorGroup: 'neonAmber' },
        { code: 'C', name: 'Clubs', symbol: '♣', colorGroup: 'iceWhite' }
    ];

    const STANDARD_RANKS = [
        { rank: '2', value: 2 },
        { rank: '3', value: 3 },
        { rank: '4', value: 4 },
        { rank: '5', value: 5 },
        { rank: '6', value: 6 },
        { rank: '7', value: 7 },
        { rank: '8', value: 8 },
        { rank: '9', value: 9 },
        { rank: '10', value: 10 },
        { rank: 'J', value: 11 },
        { rank: 'Q', value: 12 },
        { rank: 'K', value: 13 },
        { rank: 'A', value: 14 }
    ];

    function createDeck(type = 'standard52') {
        if (type === 'colorAction') {
            const colors = [
                { code: 'cyan', label: 'CYAN' },
                { code: 'rose', label: 'ROSE' },
                { code: 'amber', label: 'AMBER' },
                { code: 'emerald', label: 'EMERALD' }
            ];
            const actionRanks = ['SKIP', 'REV', '+2'];
            const deck = [];
            let seq = 1;

            colors.forEach(cObj => {
                const color = cObj.code;
                deck.push({
                    id: `CA_${color}_0_${seq++}`,
                    type: 'colorAction',
                    color: color,
                    colorLabel: cObj.label,
                    rank: '0',
                    value: 0,
                    isAction: false,
                    isWild: false
                });

                for (let copy = 0; copy < 2; copy++) {
                    for (let n = 1; n <= 9; n++) {
                        deck.push({
                            id: `CA_${color}_${n}_${seq++}`,
                            type: 'colorAction',
                            color: color,
                            colorLabel: cObj.label,
                            rank: String(n),
                            value: n,
                            isAction: false,
                            isWild: false
                        });
                    }
                    actionRanks.forEach(action => {
                        deck.push({
                            id: `CA_${color}_${action}_${seq++}`,
                            type: 'colorAction',
                            color: color,
                            colorLabel: cObj.label,
                            rank: action,
                            value: 20,
                            isAction: true,
                            isWild: false
                        });
                    });
                }
            });

            // 4 WILD and 4 +4 cards
            for (let w = 0; w < 4; w++) {
                deck.push({
                    id: `CA_WILD_${seq++}`,
                    type: 'colorAction',
                    color: 'wild',
                    colorLabel: 'WILD',
                    rank: 'WILD',
                    value: 50,
                    isAction: true,
                    isWild: true
                });
                deck.push({
                    id: `CA_WILD4_${seq++}`,
                    type: 'colorAction',
                    color: 'wild',
                    colorLabel: 'WILD',
                    rank: '+4',
                    value: 50,
                    isAction: true,
                    isWild: true
                });
            }

            return deck;
        }

        // Default: 'standard52'
        const deck = [];
        STANDARD_SUITS.forEach(suitObj => {
            STANDARD_RANKS.forEach(rankObj => {
                deck.push({
                    id: `${rankObj.rank}${suitObj.code}`,
                    type: 'standard52',
                    rank: rankObj.rank,
                    value: rankObj.value,
                    suit: suitObj.code,
                    suitName: suitObj.name,
                    suitSymbol: suitObj.symbol,
                    colorGroup: suitObj.colorGroup
                });
            });
        });
        return deck;
    }

    // ============================================================================
    // 3. CRISP SVG CARD RENDERER (TERMINAL NEON & CLASSIC CRISP)
    // ============================================================================
    function getSuitSvg(suit, className = 'w-6 h-6') {
        switch (suit) {
            case 'S':
                return `<svg viewBox="0 0 24 24" class="${className}" fill="currentColor" aria-hidden="true">
                    <path d="M12 2C7 8 4 11.5 4 14.5C4 17.2 6.1 19 8.5 19C10 19 11.2 18.2 11.7 17.2L10.3 22H13.7L12.3 17.2C12.8 18.2 14 19 15.5 19C17.9 19 20 17.2 20 14.5C20 11.5 17 8 12 2Z"/>
                </svg>`;
            case 'H':
                return `<svg viewBox="0 0 24 24" class="${className}" fill="currentColor" aria-hidden="true">
                    <path d="M12 21.35L10.55 20.03C5.4 15.36 2 12.28 2 8.5C2 5.42 4.42 3 7.5 3C9.24 3 10.91 3.81 12 5.09C13.09 3.81 14.76 3 16.5 3C19.58 3 22 5.42 22 8.5C22 12.28 18.6 15.36 13.45 20.04L12 21.35Z"/>
                </svg>`;
            case 'D':
                return `<svg viewBox="0 0 24 24" class="${className}" fill="currentColor" aria-hidden="true">
                    <polygon points="12 2 21 12 12 22 3 12 12 2"/>
                </svg>`;
            case 'C':
                return `<svg viewBox="0 0 24 24" class="${className}" fill="currentColor" aria-hidden="true">
                    <path d="M12 3.5a3.8 3.8 0 0 0-3.8 3.8c0 1.3.65 2.45 1.65 3.13A4.1 4.1 0 0 0 4.5 14.3a4.1 4.1 0 0 0 4.1 4.1c1.38 0 2.6-.68 3.35-1.72L10.4 21.5h3.2l-1.55-4.82c.75 1.04 1.97 1.72 3.35 1.72a4.1 4.1 0 0 0 4.1-4.1 4.1 4.1 0 0 0-5.35-3.87c1-.68 1.65-1.83 1.65-3.13A3.8 3.8 0 0 0 12 3.5z"/>
                </svg>`;
            default:
                return '';
        }
    }

    function getSuitVisualPalette(suit, faceThemeOverride) {
        const faceTheme = faceThemeOverride ? normalizeFaceTheme(faceThemeOverride) : getThemes().face;

        if (faceTheme === 'classic') {
            const isRed = suit === 'H' || suit === 'D';
            return {
                isClassic: true,
                border: 'border-slate-300 hover:border-sky-500',
                selectedRing: 'ring-2 ring-sky-400 border-sky-400 shadow-[0_0_22px_rgba(56,189,248,0.65)] -translate-y-2',
                glow: 'shadow-[0_3px_10px_rgba(2,6,23,0.45)]',
                text: isRed ? 'text-red-600' : 'text-slate-900',
                bgClass: 'bg-white',
                subtleBg: 'from-white via-white to-slate-50',
                badgeBg: isRed
                    ? 'bg-red-50 text-red-600 border-red-200'
                    : 'bg-slate-100 text-slate-900 border-slate-300'
            };
        }

        switch (suit) {
            case 'S':
                return {
                    isClassic: false,
                    border: 'border-cyan-400/50 hover:border-cyan-300',
                    selectedRing: 'ring-2 ring-cyan-400 border-cyan-300 shadow-[0_0_24px_rgba(6,182,212,0.55)] -translate-y-2',
                    glow: 'shadow-[0_0_15px_rgba(6,182,212,0.18)]',
                    text: 'text-cyan-300',
                    bgClass: 'bg-gradient-to-br from-cyan-500/15 via-[#0f172a] to-[#020617]',
                    subtleBg: 'from-cyan-500/15 via-[#0f172a] to-[#020617]',
                    badgeBg: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30'
                };
            case 'H':
                return {
                    isClassic: false,
                    border: 'border-rose-500/55 hover:border-rose-400',
                    selectedRing: 'ring-2 ring-rose-400 border-rose-300 shadow-[0_0_24px_rgba(244,63,94,0.55)] -translate-y-2',
                    glow: 'shadow-[0_0_15px_rgba(244,63,94,0.2)]',
                    text: 'text-rose-400',
                    bgClass: 'bg-gradient-to-br from-rose-500/15 via-[#0f172a] to-[#020617]',
                    subtleBg: 'from-rose-500/15 via-[#0f172a] to-[#020617]',
                    badgeBg: 'bg-rose-500/15 text-rose-300 border-rose-400/30'
                };
            case 'D':
                return {
                    isClassic: false,
                    border: 'border-amber-400/55 hover:border-amber-300',
                    selectedRing: 'ring-2 ring-amber-400 border-amber-300 shadow-[0_0_24px_rgba(245,158,11,0.55)] -translate-y-2',
                    glow: 'shadow-[0_0_15px_rgba(245,158,11,0.2)]',
                    text: 'text-amber-400',
                    bgClass: 'bg-gradient-to-br from-amber-500/15 via-[#0f172a] to-[#020617]',
                    subtleBg: 'from-amber-500/15 via-[#0f172a] to-[#020617]',
                    badgeBg: 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                };
            case 'C':
            default:
                return {
                    isClassic: false,
                    border: 'border-slate-300/45 hover:border-white',
                    selectedRing: 'ring-2 ring-white border-white shadow-[0_0_24px_rgba(248,250,252,0.5)] -translate-y-2',
                    glow: 'shadow-[0_0_15px_rgba(226,232,240,0.14)]',
                    text: 'text-slate-100',
                    bgClass: 'bg-gradient-to-br from-slate-400/15 via-[#0f172a] to-[#020617]',
                    subtleBg: 'from-slate-400/15 via-[#0f172a] to-[#020617]',
                    badgeBg: 'bg-white/10 text-slate-100 border-white/25'
                };
        }
    }

    function renderCardHtml(card, options = {}) {
        const {
            selected = false,
            faceDown = false,
            disabled = false,
            size = 'md',
            onClick = '',
            extraClasses = '',
            dataAttrs = '',
            faceTheme: faceThemeOpt = null
        } = options;

        const faceTheme = faceThemeOpt ? normalizeFaceTheme(faceThemeOpt) : getThemes().face;
        const isClassic = faceTheme === 'classic';

        const sizeMap = {
            sm: {
                box: 'w-14 h-20 rounded-xl p-1.5',
                rank: 'text-xs',
                cornerSuit: 'w-2.5 h-2.5',
                centerSuit: 'w-6 h-6'
            },
            md: {
                box: 'w-20 h-28 sm:w-24 sm:h-32 rounded-2xl p-2.5',
                rank: 'text-sm sm:text-base',
                cornerSuit: 'w-3 h-3',
                centerSuit: 'w-8 h-8 sm:w-10 sm:h-10'
            },
            grid: {
                box: 'w-full h-full min-h-[76px] sm:min-h-[96px] rounded-xl sm:rounded-2xl p-2 sm:p-2.5',
                rank: 'text-xs sm:text-base',
                cornerSuit: 'w-2.5 h-2.5 sm:w-3.5 sm:h-3.5',
                centerSuit: 'w-7 h-7 sm:w-9 sm:h-9'
            },
            lg: {
                box: 'w-24 h-36 sm:w-28 sm:h-40 rounded-2xl p-3',
                rank: 'text-base sm:text-lg',
                cornerSuit: 'w-3.5 h-3.5',
                centerSuit: 'w-11 h-11'
            }
        };

        const sz = sizeMap[size] || sizeMap.md;

        if (faceDown || !card) {
            if (isClassic) {
                return `
                    <div class="tce-card tce-size-${size} tce-theme-classic ${sz.box} bg-white border-2 border-slate-200 relative overflow-hidden flex items-center justify-center select-none shadow-[0_3px_10px_rgba(2,6,23,0.45)] ${extraClasses}" ${dataAttrs}>
                        <div class="absolute inset-1 rounded-lg tce-classic-back-pattern border border-sky-300/50 flex items-center justify-center">
                            <span class="font-mono text-[10px] font-black text-sky-200 tracking-widest bg-[#0c1a3a]/85 px-1.5 py-0.5 rounded border border-sky-300/35">&gt;_</span>
                        </div>
                    </div>
                `;
            }
            return `
                <div class="tce-card tce-size-${size} tce-theme-neon ${sz.box} bg-[#0f172a] border border-cyan-500/30 relative overflow-hidden flex items-center justify-center select-none shadow-lg ${extraClasses}" ${dataAttrs}>
                    <div class="absolute inset-1.5 rounded-lg border border-dashed border-cyan-400/25 bg-[radial-gradient(circle_at_center,rgba(6,182,212,0.12)_0%,transparent_75%)] flex items-center justify-center">
                        <span class="font-mono text-[10px] font-bold text-cyan-400/60 tracking-widest">&gt;_</span>
                    </div>
                </div>
            `;
        }

        const palette = getSuitVisualPalette(card.suit, faceTheme);
        const stateClasses = selected
            ? palette.selectedRing
            : `${palette.border} ${palette.glow} ${disabled ? 'opacity-60 cursor-not-allowed' : 'hover:-translate-y-1 cursor-pointer'}`;

        const clickAttr = (!disabled && onClick) ? `onclick="${onClick}"` : '';
        const centerGlow = isClassic ? '' : 'drop-shadow-[0_0_10px_currentColor]';

        return `
            <div
                ${clickAttr}
                ${dataAttrs}
                class="tce-card tce-size-${size} tce-theme-${faceTheme} group/card relative ${sz.box} ${palette.bgClass} border ${stateClasses} transition-all duration-200 flex flex-col justify-between select-none overflow-hidden ${extraClasses}"
                aria-label="${card.rank} of ${card.suitName || card.suit}"
            >
                <!-- Top-left corner rank + mini suit -->
                <div class="flex items-center justify-between w-full leading-none z-10">
                    <div class="flex flex-col items-center ${palette.text}">
                        <span class="tce-rank font-mono font-black ${sz.rank} tracking-tighter leading-none">${card.rank}</span>
                        <span class="tce-corner-suit mt-0.5">${getSuitSvg(card.suit, sz.cornerSuit)}</span>
                    </div>
                    <span class="tce-suit-code font-mono text-[8px] uppercase tracking-widest ${isClassic ? 'opacity-45' : 'opacity-35'} ${palette.text} hidden sm:inline">${card.suit}</span>
                </div>

                <!-- Large Center Suit Emblem -->
                <div class="tce-center-emblem inset-0 flex items-center justify-center pointer-events-none my-auto ${palette.text} ${centerGlow}">
                    ${getSuitSvg(card.suit, sz.centerSuit)}
                </div>

                <!-- Bottom-right mirrored corner rank -->
                <div class="flex items-center justify-end w-full leading-none z-10">
                    <div class="flex items-center gap-0.5 ${palette.text} ${isClassic ? 'opacity-90' : 'opacity-80'}">
                        <span class="tce-rank-bottom font-mono font-bold text-[10px] sm:text-xs leading-none">${card.rank}</span>
                    </div>
                </div>
            </div>
        `;
    }

    // ============================================================================
    // 3B. COLOR ACTION CARD RENDERER (Last Card // Color Clash)
    // ============================================================================
    function getColorActionPalette(colorCode, faceThemeOverride) {
        const norm = String(colorCode || '').toLowerCase();
        const faceTheme = faceThemeOverride ? normalizeFaceTheme(faceThemeOverride) : getThemes().face;

        if (faceTheme === 'classic') {
            switch (norm) {
                case 'cyan':
                    return {
                        isClassic: true,
                        label: 'CYAN',
                        border: 'border-2 border-white/95 hover:border-white',
                        playableRing: 'ring-2 ring-white border-2 border-white shadow-[0_0_24px_rgba(34,211,238,0.85)] -translate-y-1.5',
                        glow: 'shadow-[0_4px_14px_rgba(2,6,23,0.5)]',
                        text: 'text-white',
                        centerText: 'text-cyan-700',
                        bg: 'from-cyan-500 via-sky-500 to-cyan-700',
                        centerRing: 'border-white bg-white/95 shadow-inner',
                        pill: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50',
                        dot: 'bg-white shadow-sm'
                    };
                case 'rose':
                    return {
                        isClassic: true,
                        label: 'ROSE',
                        border: 'border-2 border-white/95 hover:border-white',
                        playableRing: 'ring-2 ring-white border-2 border-white shadow-[0_0_24px_rgba(244,63,94,0.85)] -translate-y-1.5',
                        glow: 'shadow-[0_4px_14px_rgba(2,6,23,0.5)]',
                        text: 'text-white',
                        centerText: 'text-rose-600',
                        bg: 'from-rose-500 via-red-500 to-rose-700',
                        centerRing: 'border-white bg-white/95 shadow-inner',
                        pill: 'bg-rose-500/20 text-rose-300 border-rose-400/50',
                        dot: 'bg-white shadow-sm'
                    };
                case 'amber':
                    return {
                        isClassic: true,
                        label: 'AMBER',
                        border: 'border-2 border-white/95 hover:border-white',
                        playableRing: 'ring-2 ring-white border-2 border-white shadow-[0_0_24px_rgba(251,191,36,0.9)] -translate-y-1.5',
                        glow: 'shadow-[0_4px_14px_rgba(2,6,23,0.5)]',
                        text: 'text-slate-950',
                        centerText: 'text-amber-600',
                        bg: 'from-amber-300 via-amber-400 to-orange-500',
                        centerRing: 'border-white bg-white/95 shadow-inner',
                        pill: 'bg-amber-500/20 text-amber-300 border-amber-400/50',
                        dot: 'bg-slate-950/80 shadow-sm'
                    };
                case 'emerald':
                case 'neon':
                    return {
                        isClassic: true,
                        label: 'EMERALD',
                        border: 'border-2 border-white/95 hover:border-white',
                        playableRing: 'ring-2 ring-white border-2 border-white shadow-[0_0_24px_rgba(16,185,129,0.85)] -translate-y-1.5',
                        glow: 'shadow-[0_4px_14px_rgba(2,6,23,0.5)]',
                        text: 'text-white',
                        centerText: 'text-emerald-700',
                        bg: 'from-emerald-500 via-green-500 to-emerald-700',
                        centerRing: 'border-white bg-white/95 shadow-inner',
                        pill: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50',
                        dot: 'bg-white shadow-sm'
                    };
                case 'wild':
                default:
                    return {
                        isClassic: true,
                        label: 'WILD',
                        border: 'border-2 border-white/95 hover:border-white',
                        playableRing: 'ring-2 ring-amber-300 border-2 border-white shadow-[0_0_24px_rgba(255,255,255,0.65)] -translate-y-1.5',
                        glow: 'shadow-[0_4px_14px_rgba(2,6,23,0.55)]',
                        text: 'text-white',
                        centerText: 'text-slate-900',
                        bg: 'from-slate-900 via-slate-800 to-slate-950',
                        centerRing: 'border-white bg-white/95 shadow-inner',
                        pill: 'bg-purple-500/20 text-purple-200 border-purple-400/50',
                        dot: 'bg-gradient-to-r from-cyan-400 via-rose-500 to-amber-400'
                    };
            }
        }

        switch (norm) {
            case 'cyan':
                return {
                    isClassic: false,
                    label: 'CYAN',
                    border: 'border-cyan-400/65 hover:border-cyan-300',
                    playableRing: 'ring-2 ring-cyan-400/80 border-cyan-300 shadow-[0_0_22px_rgba(6,182,212,0.5)] -translate-y-1.5',
                    glow: 'shadow-[0_0_16px_rgba(6,182,212,0.22)]',
                    text: 'text-cyan-300',
                    centerText: 'text-cyan-300',
                    bg: 'from-cyan-500/25 via-[#0f172a] to-[#020617]',
                    centerRing: 'border-cyan-400/40 bg-cyan-500/10',
                    pill: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50',
                    dot: 'bg-cyan-400 shadow-[0_0_10px_rgba(6,182,212,0.9)]'
                };
            case 'rose':
                return {
                    isClassic: false,
                    label: 'ROSE',
                    border: 'border-rose-500/65 hover:border-rose-400',
                    playableRing: 'ring-2 ring-rose-400/85 border-rose-300 shadow-[0_0_22px_rgba(244,63,94,0.5)] -translate-y-1.5',
                    glow: 'shadow-[0_0_16px_rgba(244,63,94,0.22)]',
                    text: 'text-rose-400',
                    centerText: 'text-rose-400',
                    bg: 'from-rose-500/25 via-[#0f172a] to-[#020617]',
                    centerRing: 'border-rose-500/40 bg-rose-500/10',
                    pill: 'bg-rose-500/20 text-rose-300 border-rose-400/50',
                    dot: 'bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.9)]'
                };
            case 'amber':
                return {
                    isClassic: false,
                    label: 'AMBER',
                    border: 'border-amber-400/65 hover:border-amber-300',
                    playableRing: 'ring-2 ring-amber-400/85 border-amber-300 shadow-[0_0_22px_rgba(245,158,11,0.5)] -translate-y-1.5',
                    glow: 'shadow-[0_0_16px_rgba(245,158,11,0.22)]',
                    text: 'text-amber-300',
                    centerText: 'text-amber-300',
                    bg: 'from-amber-500/25 via-[#0f172a] to-[#020617]',
                    centerRing: 'border-amber-400/40 bg-amber-500/10',
                    pill: 'bg-amber-500/20 text-amber-300 border-amber-400/50',
                    dot: 'bg-amber-400 shadow-[0_0_10px_rgba(245,158,11,0.9)]'
                };
            case 'emerald':
            case 'neon':
                return {
                    isClassic: false,
                    label: 'EMERALD',
                    border: 'border-emerald-400/65 hover:border-emerald-300',
                    playableRing: 'ring-2 ring-emerald-400/85 border-emerald-300 shadow-[0_0_22px_rgba(16,185,129,0.5)] -translate-y-1.5',
                    glow: 'shadow-[0_0_16px_rgba(16,185,129,0.22)]',
                    text: 'text-emerald-300',
                    centerText: 'text-emerald-300',
                    bg: 'from-emerald-500/25 via-[#0f172a] to-[#020617]',
                    centerRing: 'border-emerald-400/40 bg-emerald-500/10',
                    pill: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50',
                    dot: 'bg-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.9)]'
                };
            case 'wild':
            default:
                return {
                    isClassic: false,
                    label: 'WILD',
                    border: 'border-purple-400/65 hover:border-white',
                    playableRing: 'ring-2 ring-purple-400 border-white shadow-[0_0_24px_rgba(168,85,247,0.55)] -translate-y-1.5',
                    glow: 'shadow-[0_0_18px_rgba(168,85,247,0.28)]',
                    text: 'text-white',
                    centerText: 'text-white',
                    bg: 'from-purple-500/25 via-[#0f172a] to-[#020617]',
                    centerRing: 'border-white/30 bg-white/5',
                    pill: 'bg-purple-500/20 text-purple-200 border-purple-400/50',
                    dot: 'bg-gradient-to-r from-cyan-400 via-rose-500 to-amber-400'
                };
        }
    }

    function getColorActionCenterHtml(card, sz, isClassic) {
        const rank = String(card.rank || '');
        if (rank === 'SKIP') {
            return `
                <svg viewBox="0 0 24 24" class="${sz.centerIcon}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="12" cy="12" r="8.5"/>
                    <line x1="6.2" y1="6.2" x2="17.8" y2="17.8"/>
                </svg>
            `;
        }
        if (rank === 'REV') {
            return `
                <svg viewBox="0 0 24 24" class="${sz.centerIcon}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="17 2 21 6 17 10"/>
                    <path d="M3 11V9a4 4 0 0 1 4-4h14"/>
                    <polyline points="7 22 3 18 7 14"/>
                    <path d="M21 13v2a4 4 0 0 1-4 4H3"/>
                </svg>
            `;
        }
        if (rank === '+2') {
            return `<span class="font-mono font-black ${sz.centerText} tracking-tighter leading-none">+2</span>`;
        }
        if (rank === 'WILD') {
            return `
                <div class="grid grid-cols-2 gap-1 p-1 rounded-lg ${isClassic ? 'bg-slate-900 border border-slate-700' : 'bg-black/50 border border-white/20'} shadow-inner">
                    <span class="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-sm bg-cyan-400"></span>
                    <span class="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-sm bg-rose-500"></span>
                    <span class="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-sm bg-amber-400"></span>
                    <span class="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-sm bg-emerald-400"></span>
                </div>
            `;
        }
        if (rank === '+4') {
            return `
                <div class="flex flex-col items-center justify-center">
                    <span class="font-mono font-black ${sz.centerText} tracking-tighter leading-none ${isClassic ? 'text-slate-900' : 'text-white drop-shadow-[0_0_10px_rgba(244,63,94,0.8)]'}">+4</span>
                    <div class="flex items-center gap-0.5 mt-0.5">
                        <span class="w-1.5 h-1.5 rounded-full bg-cyan-500"></span>
                        <span class="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                        <span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                        <span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                    </div>
                </div>
            `;
        }
        return `<span class="font-mono font-black ${sz.centerText} tracking-tighter leading-none">${rank}</span>`;
    }

    function renderColorCardHtml(card, options = {}) {
        const {
            playable = false,
            selected = false,
            faceDown = false,
            disabled = false,
            size = 'md',
            onClick = '',
            extraClasses = '',
            dataAttrs = '',
            activeWildColor = null,
            faceTheme: faceThemeOpt = null
        } = options;

        const faceTheme = faceThemeOpt ? normalizeFaceTheme(faceThemeOpt) : getThemes().face;
        const isClassic = faceTheme === 'classic';

        const sizeMap = {
            xs: {
                box: 'w-11 h-16 rounded-lg p-1',
                cornerRank: 'text-[9px]',
                centerText: 'text-base',
                centerIcon: 'w-4 h-4'
            },
            sm: {
                box: 'w-14 h-20 sm:w-16 sm:h-24 rounded-xl p-1.5',
                cornerRank: 'text-[10px] sm:text-xs',
                centerText: 'text-lg sm:text-xl',
                centerIcon: 'w-5 h-5 sm:w-6 sm:h-6'
            },
            md: {
                box: 'w-20 h-28 sm:w-24 sm:h-34 rounded-2xl p-2 sm:p-2.5',
                cornerRank: 'text-xs sm:text-sm',
                centerText: 'text-2xl sm:text-3xl',
                centerIcon: 'w-7 h-7 sm:w-8 sm:h-8'
            },
            lg: {
                box: 'w-24 h-36 sm:w-28 sm:h-40 rounded-2xl p-3',
                cornerRank: 'text-sm sm:text-base',
                centerText: 'text-3xl sm:text-4xl',
                centerIcon: 'w-9 h-9 sm:w-10 sm:h-10'
            }
        };

        const sz = sizeMap[size] || sizeMap.md;

        if (faceDown || !card) {
            if (isClassic) {
                return `
                    <div ${onClick && !disabled ? `onclick="${onClick}"` : ''} class="tce-card tce-color-card tce-size-${size} tce-theme-classic ${sz.box} bg-white border-2 border-slate-200 relative overflow-hidden flex items-center justify-center select-none shadow-[0_4px_12px_rgba(2,6,23,0.45)] ${onClick && !disabled ? 'cursor-pointer hover:-translate-y-0.5' : ''} transition-all ${extraClasses}" ${dataAttrs}>
                        <div class="absolute inset-1 rounded-lg tce-classic-color-back-pattern border border-rose-400/50 flex flex-col items-center justify-center gap-0.5">
                            <span class="px-1.5 py-0.5 rounded-full bg-rose-600 text-white font-mono text-[8px] font-black tracking-widest shadow">LAST</span>
                            <span class="font-mono text-[7px] font-black text-amber-300 tracking-widest">CARD</span>
                        </div>
                    </div>
                `;
            }
            return `
                <div ${onClick && !disabled ? `onclick="${onClick}"` : ''} class="tce-card tce-color-card tce-size-${size} tce-theme-neon ${sz.box} bg-[#0f172a] border border-rose-500/35 relative overflow-hidden flex items-center justify-center select-none shadow-lg ${onClick && !disabled ? 'cursor-pointer hover:border-rose-400 hover:-translate-y-0.5' : ''} transition-all ${extraClasses}" ${dataAttrs}>
                    <div class="absolute inset-1.5 rounded-lg border border-dashed border-rose-400/30 bg-[radial-gradient(circle_at_center,rgba(244,63,94,0.16)_0%,transparent_75%)] flex flex-col items-center justify-center gap-0.5">
                        <span class="font-mono text-[9px] font-black text-rose-400 tracking-widest">LAST</span>
                        <span class="font-mono text-[8px] font-bold text-cyan-400 tracking-widest">CARD</span>
                    </div>
                </div>
            `;
        }

        const effectiveColor = (card.isWild && activeWildColor) ? activeWildColor : card.color;
        const palette = getColorActionPalette(effectiveColor, faceTheme);
        const highlightActive = playable || selected;

        const stateClasses = highlightActive
            ? `${palette.playableRing} cursor-pointer`
            : disabled
                ? `${palette.border} ${isClassic ? 'opacity-65 saturate-75' : 'opacity-45 saturate-50'} cursor-not-allowed`
                : `${palette.border} ${palette.glow} hover:-translate-y-1 cursor-pointer`;

        const clickAttr = (!disabled && onClick) ? `onclick="${onClick}"` : '';
        const cornerLabel = card.rank === 'SKIP' ? 'Ø' : card.rank === 'REV' ? '⇄' : card.rank === 'WILD' ? '★' : card.rank;
        const centerShape = isClassic
            ? `rounded-full border-2 ${palette.centerRing} w-11 h-11 sm:w-14 sm:h-14 ${palette.centerText}`
            : `rounded-2xl border ${palette.centerRing} w-11 h-11 sm:w-14 sm:h-14 ${palette.centerText} drop-shadow-[0_0_10px_currentColor]`;

        return `
            <div
                ${clickAttr}
                ${dataAttrs}
                class="tce-card tce-color-card tce-size-${size} tce-theme-${faceTheme} group/card relative ${sz.box} bg-gradient-to-br ${palette.bg} border ${stateClasses} transition-all duration-200 flex flex-col justify-between select-none overflow-hidden ${extraClasses}"
                aria-label="${palette.label} ${card.rank}"
            >
                <!-- Top-left corner rank + color code -->
                <div class="flex items-center justify-between w-full leading-none z-10">
                    <span class="tce-rank font-mono font-black ${sz.cornerRank} ${palette.text} tracking-tighter leading-none">${cornerLabel}</span>
                    <span class="tce-suit-code font-mono text-[7px] sm:text-[8px] font-bold uppercase tracking-widest ${isClassic ? 'opacity-85' : 'opacity-60'} ${palette.text}">${palette.label.slice(0, 3)}</span>
                </div>

                <!-- Center Emblem -->
                <div class="tce-center-emblem my-auto mx-auto flex items-center justify-center ${centerShape}">
                    ${getColorActionCenterHtml(card, sz, isClassic)}
                </div>

                <!-- Bottom-right mirrored corner rank -->
                <div class="flex items-center justify-between w-full leading-none z-10">
                    <span class="w-1.5 h-1.5 rounded-full ${palette.dot}"></span>
                    <span class="tce-rank-bottom font-mono font-black text-[10px] sm:text-xs ${palette.text} ${isClassic ? 'opacity-95' : 'opacity-85'} leading-none">${cornerLabel}</span>
                </div>
            </div>
        `;
    }

    // ============================================================================
    // 4. POKER HAND EVALUATOR (4-Card Grid Poker Hands)
    // ============================================================================
    const GRID_POKER_PAYTABLE = [
        { name: 'Straight Flush', shortName: 'STR FLUSH', points: 500, tier: 'S', emoji: '🟪', desc: '4 consecutive ranks in the same suit' },
        { name: 'Four of a Kind', shortName: '4 OF A KIND', points: 400, tier: 'S', emoji: '🟪', desc: 'All 4 cards of the same rank' },
        { name: 'Flush', shortName: 'FLUSH', points: 200, tier: 'A', emoji: '🟦', desc: 'All 4 cards of the same suit' },
        { name: 'Straight', shortName: 'STRAIGHT', points: 175, tier: 'A', emoji: '🟦', desc: '4 consecutive ranks in any suit' },
        { name: 'Three of a Kind', shortName: '3 OF A KIND', points: 125, tier: 'B', emoji: '🟩', desc: '3 cards of the same rank' },
        { name: 'Two Pair', shortName: 'TWO PAIR', points: 100, tier: 'B', emoji: '🟩', desc: '2 separate pairs of matching ranks' },
        { name: 'One Pair', shortName: 'ONE PAIR', points: 50, tier: 'C', emoji: '🟨', desc: '1 pair of matching ranks' },
        { name: 'High Card', shortName: 'HIGH CARD', points: 0, tier: 'D', emoji: '⬜', desc: 'No matching pair, straight, or flush' }
    ];

    function isFourCardStraight(values) {
        if (!Array.isArray(values) || values.length !== 4) return false;
        const unique = Array.from(new Set(values)).sort((a, b) => a - b);
        if (unique.length !== 4) return false;

        if (unique[3] - unique[0] === 3) {
            return true;
        }
        if (unique[0] === 2 && unique[1] === 3 && unique[2] === 4 && unique[3] === 14) {
            return true;
        }
        return false;
    }

    function evaluateHand(cards) {
        const validCards = Array.isArray(cards) ? cards.filter(Boolean) : [];
        if (validCards.length < 4) {
            return {
                name: 'Incomplete',
                shortName: `${validCards.length}/4`,
                points: 0,
                tier: 'NONE',
                emoji: '⬛',
                isComplete: false
            };
        }

        const hand = validCards.slice(0, 4);
        const values = hand.map(c => Number(c.value));
        const suits = hand.map(c => c.suit);

        const isFlush = suits.every(s => s === suits[0]);
        const isStraight = isFourCardStraight(values);

        const countsMap = {};
        values.forEach(v => {
            countsMap[v] = (countsMap[v] || 0) + 1;
        });
        const freq = Object.values(countsMap).sort((a, b) => b - a);

        if (isStraight && isFlush) {
            return { name: 'Straight Flush', shortName: 'STR FLUSH', points: 500, tier: 'S', emoji: '🟪', isComplete: true };
        }
        if (freq[0] === 4) {
            return { name: 'Four of a Kind', shortName: '4 OF A KIND', points: 400, tier: 'S', emoji: '🟪', isComplete: true };
        }
        if (isFlush) {
            return { name: 'Flush', shortName: 'FLUSH', points: 200, tier: 'A', emoji: '🟦', isComplete: true };
        }
        if (isStraight) {
            return { name: 'Straight', shortName: 'STRAIGHT', points: 175, tier: 'A', emoji: '🟦', isComplete: true };
        }
        if (freq[0] === 3) {
            return { name: 'Three of a Kind', shortName: '3 OF A KIND', points: 125, tier: 'B', emoji: '🟩', isComplete: true };
        }
        if (freq[0] === 2 && freq[1] === 2) {
            return { name: 'Two Pair', shortName: 'TWO PAIR', points: 100, tier: 'B', emoji: '🟩', isComplete: true };
        }
        if (freq[0] === 2) {
            return { name: 'One Pair', shortName: 'ONE PAIR', points: 50, tier: 'C', emoji: '🟨', isComplete: true };
        }
        return { name: 'High Card', shortName: 'HIGH CARD', points: 0, tier: 'D', emoji: '⬜', isComplete: true };
    }

    function getPaytable() {
        return GRID_POKER_PAYTABLE.slice();
    }

    function injectMobileCardVars() {
        if (typeof document === 'undefined' || !document.head) return;
        if (document.getElementById('tce-mobile-card-vars')) return;
        const style = document.createElement('style');
        style.id = 'tce-mobile-card-vars';
        style.textContent = `
            @media (max-width: 767px) {
                :root {
                    --tce-card-w: 54px;
                    --tce-card-h: 76px;
                    --tce-card-sm-w: 46px;
                    --tce-card-sm-h: 64px;
                    --tce-card-lg-w: 62px;
                    --tce-card-lg-h: 88px;
                }
            }
        `;
        document.head.appendChild(style);
    }

    function bootSharedCardEngine() {
        injectMobileCardVars();
        injectThemeStyles();
        applyThemesToDOM(getThemes());
    }

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', bootSharedCardEngine);
        } else {
            bootSharedCardEngine();
        }
    }

    return {
        FACE_THEME_KEY,
        TABLE_THEME_KEY,
        THEME_CHANGE_EVENT,
        getThemes,
        setThemes,
        applyThemesToDOM,
        openThemeModal,
        closeThemeModal,
        getTodayDateStr,
        getDailySeed,
        mulberry32,
        shuffleDeck,
        createDeck,
        getSuitSvg,
        getSuitVisualPalette,
        renderCardHtml,
        getColorActionPalette,
        renderColorCardHtml,
        evaluateHand,
        getPaytable
    };
});
