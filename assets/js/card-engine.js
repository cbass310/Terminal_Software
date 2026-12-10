/**
 * Terminal Software — Shared Playing Card Engine (assets/js/card-engine.js)
 * Zero-dependency Vanilla JS engine powering Grid Poker (Daily 4x4), Blackjack +EV Blitz,
 * Terminal Solitaire, and Last Card (Color Clash).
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
                // One '0' per color, two of 1-9 and action cards per color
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
    // 3. CRISP DARK-MODE NEON SVG CARD RENDERER
    // ============================================================================
    function getSuitSvg(suit, className = 'w-6 h-6') {
        switch (suit) {
            case 'S': // Spades — Ice Cyan
                return `<svg viewBox="0 0 24 24" class="${className}" fill="currentColor" aria-hidden="true">
                    <path d="M12 2C7 8 4 11.5 4 14.5C4 17.2 6.1 19 8.5 19C10 19 11.2 18.2 11.7 17.2L10.3 22H13.7L12.3 17.2C12.8 18.2 14 19 15.5 19C17.9 19 20 17.2 20 14.5C20 11.5 17 8 12 2Z"/>
                </svg>`;
            case 'H': // Hearts — Neon Rose
                return `<svg viewBox="0 0 24 24" class="${className}" fill="currentColor" aria-hidden="true">
                    <path d="M12 21.35L10.55 20.03C5.4 15.36 2 12.28 2 8.5C2 5.42 4.42 3 7.5 3C9.24 3 10.91 3.81 12 5.09C13.09 3.81 14.76 3 16.5 3C19.58 3 22 5.42 22 8.5C22 12.28 18.6 15.36 13.45 20.04L12 21.35Z"/>
                </svg>`;
            case 'D': // Diamonds — Neon Amber
                return `<svg viewBox="0 0 24 24" class="${className}" fill="currentColor" aria-hidden="true">
                    <polygon points="12 2 21 12 12 22 3 12 12 2"/>
                </svg>`;
            case 'C': // Clubs — Crisp Ice White / Cyan
                return `<svg viewBox="0 0 24 24" class="${className}" fill="currentColor" aria-hidden="true">
                    <path d="M12 3.5a3.8 3.8 0 0 0-3.8 3.8c0 1.3.65 2.45 1.65 3.13A4.1 4.1 0 0 0 4.5 14.3a4.1 4.1 0 0 0 4.1 4.1c1.38 0 2.6-.68 3.35-1.72L10.4 21.5h3.2l-1.55-4.82c.75 1.04 1.97 1.72 3.35 1.72a4.1 4.1 0 0 0 4.1-4.1 4.1 4.1 0 0 0-5.35-3.87c1-.68 1.65-1.83 1.65-3.13A3.8 3.8 0 0 0 12 3.5z"/>
                </svg>`;
            default:
                return '';
        }
    }

    function getSuitVisualPalette(suit) {
        switch (suit) {
            case 'S': // Spades: Crisp Cyan
                return {
                    border: 'border-cyan-400/50 hover:border-cyan-300',
                    selectedRing: 'ring-2 ring-cyan-400 border-cyan-300 shadow-[0_0_24px_rgba(6,182,212,0.55)] -translate-y-2',
                    glow: 'shadow-[0_0_15px_rgba(6,182,212,0.18)]',
                    text: 'text-cyan-300',
                    subtleBg: 'from-cyan-500/15 via-[#0f172a] to-[#020617]',
                    badgeBg: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30'
                };
            case 'H': // Hearts: Neon Rose
                return {
                    border: 'border-rose-500/55 hover:border-rose-400',
                    selectedRing: 'ring-2 ring-rose-400 border-rose-300 shadow-[0_0_24px_rgba(244,63,94,0.55)] -translate-y-2',
                    glow: 'shadow-[0_0_15px_rgba(244,63,94,0.2)]',
                    text: 'text-rose-400',
                    subtleBg: 'from-rose-500/15 via-[#0f172a] to-[#020617]',
                    badgeBg: 'bg-rose-500/15 text-rose-300 border-rose-400/30'
                };
            case 'D': // Diamonds: Neon Amber
                return {
                    border: 'border-amber-400/55 hover:border-amber-300',
                    selectedRing: 'ring-2 ring-amber-400 border-amber-300 shadow-[0_0_24px_rgba(245,158,11,0.55)] -translate-y-2',
                    glow: 'shadow-[0_0_15px_rgba(245,158,11,0.2)]',
                    text: 'text-amber-400',
                    subtleBg: 'from-amber-500/15 via-[#0f172a] to-[#020617]',
                    badgeBg: 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                };
            case 'C': // Clubs: Ice White / Emerald-Cyan tint
            default:
                return {
                    border: 'border-slate-300/45 hover:border-white',
                    selectedRing: 'ring-2 ring-white border-white shadow-[0_0_24px_rgba(248,250,252,0.5)] -translate-y-2',
                    glow: 'shadow-[0_0_15px_rgba(226,232,240,0.14)]',
                    text: 'text-slate-100',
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
            dataAttrs = ''
        } = options;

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
            return `
                <div class="tce-card tce-size-${size} ${sz.box} bg-[#0f172a] border border-cyan-500/30 relative overflow-hidden flex items-center justify-center select-none shadow-lg ${extraClasses}" ${dataAttrs}>
                    <div class="absolute inset-1.5 rounded-lg border border-dashed border-cyan-400/25 bg-[radial-gradient(circle_at_center,rgba(6,182,212,0.12)_0%,transparent_75%)] flex items-center justify-center">
                        <span class="font-mono text-[10px] font-bold text-cyan-400/60 tracking-widest">&gt;_</span>
                    </div>
                </div>
            `;
        }

        const palette = getSuitVisualPalette(card.suit);
        const stateClasses = selected
            ? palette.selectedRing
            : `${palette.border} ${palette.glow} ${disabled ? 'opacity-60 cursor-not-allowed' : 'hover:-translate-y-1 cursor-pointer'}`;

        const clickAttr = (!disabled && onClick) ? `onclick="${onClick}"` : '';

        return `
            <div
                ${clickAttr}
                ${dataAttrs}
                class="tce-card tce-size-${size} group/card relative ${sz.box} bg-gradient-to-br ${palette.subtleBg} border ${stateClasses} transition-all duration-200 flex flex-col justify-between select-none overflow-hidden ${extraClasses}"
                aria-label="${card.rank} of ${card.suitName || card.suit}"
            >
                <!-- Top-left corner rank + mini suit -->
                <div class="flex items-center justify-between w-full leading-none z-10">
                    <div class="flex flex-col items-center ${palette.text}">
                        <span class="tce-rank font-mono font-black ${sz.rank} tracking-tighter leading-none">${card.rank}</span>
                        <span class="tce-corner-suit mt-0.5">${getSuitSvg(card.suit, sz.cornerSuit)}</span>
                    </div>
                    <span class="tce-suit-code font-mono text-[8px] uppercase tracking-widest opacity-35 ${palette.text} hidden sm:inline">${card.suit}</span>
                </div>

                <!-- Large Center Suit Emblem -->
                <div class="tce-center-emblem inset-0 flex items-center justify-center pointer-events-none my-auto ${palette.text} drop-shadow-[0_0_10px_currentColor]">
                    ${getSuitSvg(card.suit, sz.centerSuit)}
                </div>

                <!-- Bottom-right mirrored corner rank -->
                <div class="flex items-center justify-end w-full leading-none z-10">
                    <div class="flex items-center gap-0.5 ${palette.text} opacity-80">
                        <span class="tce-rank-bottom font-mono font-bold text-[10px] sm:text-xs leading-none">${card.rank}</span>
                    </div>
                </div>
            </div>
        `;
    }

    // ============================================================================
    // 3B. COLOR ACTION CARD RENDERER (Last Card // Color Clash)
    // ============================================================================
    function getColorActionPalette(colorCode) {
        const norm = String(colorCode || '').toLowerCase();
        switch (norm) {
            case 'cyan':
                return {
                    label: 'CYAN',
                    border: 'border-cyan-400/65 hover:border-cyan-300',
                    playableRing: 'ring-2 ring-cyan-400/80 border-cyan-300 shadow-[0_0_22px_rgba(6,182,212,0.5)] -translate-y-1.5',
                    glow: 'shadow-[0_0_16px_rgba(6,182,212,0.22)]',
                    text: 'text-cyan-300',
                    bg: 'from-cyan-500/25 via-[#0f172a] to-[#020617]',
                    centerRing: 'border-cyan-400/40 bg-cyan-500/10',
                    pill: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50',
                    dot: 'bg-cyan-400 shadow-[0_0_10px_rgba(6,182,212,0.9)]'
                };
            case 'rose':
                return {
                    label: 'ROSE',
                    border: 'border-rose-500/65 hover:border-rose-400',
                    playableRing: 'ring-2 ring-rose-400/85 border-rose-300 shadow-[0_0_22px_rgba(244,63,94,0.5)] -translate-y-1.5',
                    glow: 'shadow-[0_0_16px_rgba(244,63,94,0.22)]',
                    text: 'text-rose-400',
                    bg: 'from-rose-500/25 via-[#0f172a] to-[#020617]',
                    centerRing: 'border-rose-500/40 bg-rose-500/10',
                    pill: 'bg-rose-500/20 text-rose-300 border-rose-400/50',
                    dot: 'bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.9)]'
                };
            case 'amber':
                return {
                    label: 'AMBER',
                    border: 'border-amber-400/65 hover:border-amber-300',
                    playableRing: 'ring-2 ring-amber-400/85 border-amber-300 shadow-[0_0_22px_rgba(245,158,11,0.5)] -translate-y-1.5',
                    glow: 'shadow-[0_0_16px_rgba(245,158,11,0.22)]',
                    text: 'text-amber-300',
                    bg: 'from-amber-500/25 via-[#0f172a] to-[#020617]',
                    centerRing: 'border-amber-400/40 bg-amber-500/10',
                    pill: 'bg-amber-500/20 text-amber-300 border-amber-400/50',
                    dot: 'bg-amber-400 shadow-[0_0_10px_rgba(245,158,11,0.9)]'
                };
            case 'emerald':
            case 'neon':
                return {
                    label: 'EMERALD',
                    border: 'border-emerald-400/65 hover:border-emerald-300',
                    playableRing: 'ring-2 ring-emerald-400/85 border-emerald-300 shadow-[0_0_22px_rgba(16,185,129,0.5)] -translate-y-1.5',
                    glow: 'shadow-[0_0_16px_rgba(16,185,129,0.22)]',
                    text: 'text-emerald-300',
                    bg: 'from-emerald-500/25 via-[#0f172a] to-[#020617]',
                    centerRing: 'border-emerald-400/40 bg-emerald-500/10',
                    pill: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50',
                    dot: 'bg-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.9)]'
                };
            case 'wild':
            default:
                return {
                    label: 'WILD',
                    border: 'border-purple-400/65 hover:border-white',
                    playableRing: 'ring-2 ring-purple-400 border-white shadow-[0_0_24px_rgba(168,85,247,0.55)] -translate-y-1.5',
                    glow: 'shadow-[0_0_18px_rgba(168,85,247,0.28)]',
                    text: 'text-white',
                    bg: 'from-purple-500/25 via-[#0f172a] to-[#020617]',
                    centerRing: 'border-white/30 bg-white/5',
                    pill: 'bg-purple-500/20 text-purple-200 border-purple-400/50',
                    dot: 'bg-gradient-to-r from-cyan-400 via-rose-500 to-amber-400'
                };
        }
    }

    function getColorActionCenterHtml(card, sz) {
        const rank = String(card.rank || '');
        if (rank === 'SKIP') {
            return `
                <svg viewBox="0 0 24 24" class="${sz.centerIcon}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="12" cy="12" r="8.5"/>
                    <line x1="6.2" y1="6.2" x2="17.8" y2="17.8"/>
                </svg>
            `;
        }
        if (rank === 'REV') {
            return `
                <svg viewBox="0 0 24 24" class="${sz.centerIcon}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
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
                <div class="grid grid-cols-2 gap-1 p-1.5 rounded-xl bg-black/50 border border-white/20 shadow-inner">
                    <span class="w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-sm bg-cyan-400 shadow-[0_0_6px_rgba(6,182,212,0.8)]"></span>
                    <span class="w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-sm bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.8)]"></span>
                    <span class="w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-sm bg-amber-400 shadow-[0_0_6px_rgba(245,158,11,0.8)]"></span>
                    <span class="w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-sm bg-emerald-400 shadow-[0_0_6px_rgba(16,185,129,0.8)]"></span>
                </div>
            `;
        }
        if (rank === '+4') {
            return `
                <div class="flex flex-col items-center justify-center">
                    <span class="font-mono font-black ${sz.centerText} tracking-tighter leading-none text-white drop-shadow-[0_0_10px_rgba(244,63,94,0.8)]">+4</span>
                    <div class="flex items-center gap-1 mt-1">
                        <span class="w-1.5 h-1.5 rounded-full bg-cyan-400"></span>
                        <span class="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                        <span class="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
                        <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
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
            activeWildColor = null
        } = options;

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
            return `
                <div ${onClick && !disabled ? `onclick="${onClick}"` : ''} class="tce-card tce-color-card tce-size-${size} ${sz.box} bg-[#0f172a] border border-rose-500/35 relative overflow-hidden flex items-center justify-center select-none shadow-lg ${onClick && !disabled ? 'cursor-pointer hover:border-rose-400 hover:-translate-y-0.5' : ''} transition-all ${extraClasses}" ${dataAttrs}>
                    <div class="absolute inset-1.5 rounded-lg border border-dashed border-rose-400/30 bg-[radial-gradient(circle_at_center,rgba(244,63,94,0.16)_0%,transparent_75%)] flex flex-col items-center justify-center gap-0.5">
                        <span class="font-mono text-[9px] font-black text-rose-400 tracking-widest">LAST</span>
                        <span class="font-mono text-[8px] font-bold text-cyan-400 tracking-widest">CARD</span>
                    </div>
                </div>
            `;
        }

        const effectiveColor = (card.isWild && activeWildColor) ? activeWildColor : card.color;
        const palette = getColorActionPalette(effectiveColor);
        const highlightActive = playable || selected;

        const stateClasses = highlightActive
            ? `${palette.playableRing} cursor-pointer`
            : disabled
                ? `${palette.border} opacity-45 saturate-50 cursor-not-allowed`
                : `${palette.border} ${palette.glow} hover:-translate-y-1 cursor-pointer`;

        const clickAttr = (!disabled && onClick) ? `onclick="${onClick}"` : '';
        const cornerLabel = card.rank === 'SKIP' ? 'Ø' : card.rank === 'REV' ? '⇄' : card.rank === 'WILD' ? '★' : card.rank;

        return `
            <div
                ${clickAttr}
                ${dataAttrs}
                class="tce-card tce-color-card tce-size-${size} group/card relative ${sz.box} bg-gradient-to-br ${palette.bg} border ${stateClasses} transition-all duration-200 flex flex-col justify-between select-none overflow-hidden ${extraClasses}"
                aria-label="${palette.label} ${card.rank}"
            >
                <!-- Top-left corner rank + color code -->
                <div class="flex items-center justify-between w-full leading-none z-10">
                    <span class="tce-rank font-mono font-black ${sz.cornerRank} ${palette.text} tracking-tighter leading-none">${cornerLabel}</span>
                    <span class="tce-suit-code font-mono text-[7px] sm:text-[8px] font-bold uppercase tracking-widest opacity-60 ${palette.text}">${palette.label.slice(0, 3)}</span>
                </div>

                <!-- Center Neon Emblem -->
                <div class="tce-center-emblem my-auto mx-auto flex items-center justify-center rounded-2xl border ${palette.centerRing} w-11 h-11 sm:w-14 sm:h-14 ${palette.text} drop-shadow-[0_0_10px_currentColor]">
                    ${getColorActionCenterHtml(card, sz)}
                </div>

                <!-- Bottom-right mirrored corner rank -->
                <div class="flex items-center justify-between w-full leading-none z-10">
                    <span class="w-1.5 h-1.5 rounded-full ${palette.dot}"></span>
                    <span class="tce-rank-bottom font-mono font-black text-[10px] sm:text-xs ${palette.text} opacity-85 leading-none">${cornerLabel}</span>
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

        // Standard consecutive 4 cards (e.g. 7-8-9-10, 11-12-13-14)
        if (unique[3] - unique[0] === 3) {
            return true;
        }
        // Ace-low 4-card straight: A-2-3-4 -> sorted unique values are [2, 3, 4, 14]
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

        // Count rank frequencies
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

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', injectMobileCardVars);
        } else {
            injectMobileCardVars();
        }
    }

    return {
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

