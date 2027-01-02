#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DATA_PATH = path.join(ROOT, 'data', 'pseo-tools.json');
const TOOLS_DIR = path.join(ROOT, 'tools');
const SITEMAP_PATH = path.join(ROOT, 'sitemap.xml');
const LLMS_PATH = path.join(ROOT, 'llms.txt');
const BASE_URL = 'https://terminalsoftware.online';
const LASTMOD = '2027-01-02';

const VALID_TYPES = new Set(['arb', 'kelly', 'promo', 'odds']);

function escapeHtml(str = '') {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function validateTools(tools) {
    if (!Array.isArray(tools) || tools.length === 0) {
        throw new Error('Quality Gate failed: data/pseo-tools.json must contain a non-empty array.');
    }

    const seenSlugs = new Set();
    const seenTitles = new Set();
    const seenDescriptions = new Set();
    const seenH1s = new Set();

    for (const tool of tools) {
        if (!tool || typeof tool !== 'object') {
            throw new Error('Quality Gate failed: invalid tool entry.');
        }
        if (!/^[a-z0-9-]+$/.test(String(tool.slug || ''))) {
            throw new Error(`Quality Gate failed: invalid slug "${tool.slug}".`);
        }
        if (!VALID_TYPES.has(tool.toolType)) {
            throw new Error(`Quality Gate failed: unsupported toolType "${tool.toolType}" for "${tool.slug}".`);
        }
        if (seenSlugs.has(tool.slug)) {
            throw new Error(`Quality Gate failed: duplicate slug "${tool.slug}".`);
        }
        seenSlugs.add(tool.slug);

        if (!tool.title || tool.title.length < 20 || seenTitles.has(tool.title)) {
            throw new Error(`Quality Gate failed: title missing, too short, or duplicate for "${tool.slug}".`);
        }
        seenTitles.add(tool.title);

        if (!tool.metaDescription || tool.metaDescription.length < 80 || seenDescriptions.has(tool.metaDescription)) {
            throw new Error(`Quality Gate failed: metaDescription missing, too short, or duplicate for "${tool.slug}".`);
        }
        seenDescriptions.add(tool.metaDescription);

        if (!tool.h1 || tool.h1.length < 8 || seenH1s.has(tool.h1)) {
            throw new Error(`Quality Gate failed: h1 missing, too short, or duplicate for "${tool.slug}".`);
        }
        seenH1s.add(tool.h1);

        if (!tool.directAnswer || tool.directAnswer.length < 60) {
            throw new Error(`Quality Gate failed: directAnswer missing or too thin for "${tool.slug}".`);
        }
        if (!tool.formulaDisplay || !tool.formulaExplanation) {
            throw new Error(`Quality Gate failed: formulaDisplay/formulaExplanation missing for "${tool.slug}".`);
        }
        if (!tool.workedExample || !Array.isArray(tool.workedExample.inputs) || tool.workedExample.inputs.length < 2 || !Array.isArray(tool.workedExample.steps) || tool.workedExample.steps.length < 2 || !tool.workedExample.result) {
            throw new Error(`Quality Gate failed: workedExample incomplete for "${tool.slug}".`);
        }
        if (!Array.isArray(tool.faqs) || tool.faqs.length < 2) {
            throw new Error(`Quality Gate failed: faqs must include at least 2 Q&As for "${tool.slug}".`);
        }
    }

    for (const tool of tools) {
        if (!Array.isArray(tool.relatedSlugs)) {
            throw new Error(`Quality Gate failed: relatedSlugs missing for "${tool.slug}".`);
        }
        for (const rel of tool.relatedSlugs) {
            if (!seenSlugs.has(rel) || rel === tool.slug) {
                throw new Error(`Quality Gate failed: invalid relatedSlug "${rel}" in "${tool.slug}".`);
            }
        }
    }
}

function renderWidgetHtml(tool) {
    if (tool.toolType === 'arb') {
        return `
        <div id="tool-arb" class="terminal-panel bg-studio/70 backdrop-blur-xl p-6 sm:p-10 rounded-3xl border border-white/10 shadow-2xl">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-5 border-b border-white/10">
                <div>
                    <span class="text-[10px] font-mono font-bold text-neon uppercase tracking-widest block mb-1">TWO-WAY HEDGE ALLOCATOR</span>
                    <h2 class="font-heading text-2xl sm:text-3xl font-black text-white uppercase tracking-wide">Arbitrage Split Calculator</h2>
                </div>
                <button type="button" onclick="resetArbDefaults()" class="self-start sm:self-auto text-[10px] font-mono font-bold uppercase tracking-widest px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 transition-colors cursor-pointer">
                    Reset Example
                </button>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-5 mb-6">
                <div class="bg-black/40 p-4 rounded-2xl border border-white/10">
                    <label for="arb-total-stake" class="text-[10px] font-mono text-slate-400 uppercase tracking-widest mb-2 block">Total Investment Size ($)</label>
                    <div class="relative">
                        <span class="absolute inset-y-0 left-3.5 flex items-center text-neon font-mono font-bold pointer-events-none">$</span>
                        <input type="number" id="arb-total-stake" value="1000" min="1" step="any" class="w-full bg-background/80 border border-white/15 rounded-xl py-3 pl-8 pr-4 text-white font-mono text-lg tabular-nums focus:outline-none focus:border-neon transition-colors" oninput="calculateArb()">
                    </div>
                </div>
                <div class="bg-black/40 p-4 rounded-2xl border border-white/10 flex flex-col justify-center">
                    <span class="text-[10px] font-mono text-slate-400 uppercase tracking-widest mb-1 block">Combined Market Hold</span>
                    <span id="arb-combined-prob" class="font-mono font-black text-2xl text-cyanAccent tabular-nums">96.52%</span>
                    <span id="arb-status-note" class="text-[10px] font-mono text-emerald-400 uppercase tracking-wider mt-1">Risk-Free Gap: 3.48%</span>
                </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-5 mb-8">
                <div class="bg-black/40 p-5 rounded-2xl border border-white/10">
                    <label for="arb-odds-1" class="text-[10px] font-mono text-neon uppercase tracking-widest mb-2 block">Side 1 Odds (American)</label>
                    <input type="number" id="arb-odds-1" value="150" placeholder="+150" step="1" class="w-full bg-background/80 border border-white/15 rounded-xl py-3 px-4 text-white font-mono text-lg tabular-nums focus:outline-none focus:border-neon transition-colors" oninput="calculateArb()">
                    <div class="mt-4 pt-4 border-t border-white/10 flex justify-between items-center">
                        <span class="text-[10px] font-mono text-slate-400 uppercase tracking-widest">Side 1 Stake:</span>
                        <span id="arb-stake-1" class="font-mono font-bold text-white text-xl tabular-nums">$414.42</span>
                    </div>
                </div>
                <div class="bg-black/40 p-5 rounded-2xl border border-white/10">
                    <label for="arb-odds-2" class="text-[10px] font-mono text-cyanAccent uppercase tracking-widest mb-2 block">Side 2 Odds (American)</label>
                    <input type="number" id="arb-odds-2" value="-130" placeholder="-130" step="1" class="w-full bg-background/80 border border-white/15 rounded-xl py-3 px-4 text-white font-mono text-lg tabular-nums focus:outline-none focus:border-cyanAccent transition-colors" oninput="calculateArb()">
                    <div class="mt-4 pt-4 border-t border-white/10 flex justify-between items-center">
                        <span class="text-[10px] font-mono text-slate-400 uppercase tracking-widest">Side 2 Stake:</span>
                        <span id="arb-stake-2" class="font-mono font-bold text-white text-xl tabular-nums">$585.58</span>
                    </div>
                </div>
            </div>

            <div class="bg-background/85 border border-neon/35 rounded-2xl p-6 shadow-[inset_0_0_30px_rgba(57,255,20,0.06)]">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-5 pb-5 border-b border-white/10">
                    <div>
                        <span class="text-[10px] font-mono text-neon uppercase tracking-widest mb-1 block">Guaranteed Net Profit</span>
                        <span id="arb-profit" class="font-mono font-black text-3xl sm:text-4xl text-neon tabular-nums">+$36.04</span>
                    </div>
                    <div class="sm:text-right">
                        <span class="text-[10px] font-mono text-slate-400 uppercase tracking-widest mb-1 block">Guaranteed ROI</span>
                        <span id="arb-roi" class="font-mono font-black text-3xl sm:text-4xl text-neon tabular-nums">+3.60%</span>
                    </div>
                </div>
                <div class="pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <p class="text-[11px] font-mono text-slate-400">Formula: <span class="text-slate-200">Stake = Total × ((1 / Dec) / Total_Prob)</span></p>
                    <button type="button" onclick="askAIForStandaloneTool()" class="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyanAccent/15 hover:bg-cyanAccent/25 text-cyanAccent border border-cyanAccent/40 hover:border-cyanAccent font-mono text-[11px] font-bold uppercase tracking-wider shadow-[0_0_16px_rgba(6,182,212,0.18)] transition-all cursor-pointer">
                        <span>&#9889; Ask AI to Explain This Calculation</span>
                    </button>
                </div>
            </div>
        </div>`;
    }

    if (tool.toolType === 'kelly') {
        return `
        <div id="tool-kelly" class="terminal-panel bg-studio/70 backdrop-blur-xl p-6 sm:p-10 rounded-3xl border border-white/10 shadow-2xl">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-5 border-b border-white/10">
                <div>
                    <span class="text-[10px] font-mono font-bold text-cyanAccent uppercase tracking-widest block mb-1">CAPITAL ALLOCATION MODEL</span>
                    <h2 class="font-heading text-2xl sm:text-3xl font-black text-white uppercase tracking-wide">Kelly Criterion Calculator</h2>
                </div>
                <button type="button" onclick="resetKellyDefaults()" class="self-start sm:self-auto text-[10px] font-mono font-bold uppercase tracking-widest px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 transition-colors cursor-pointer">
                    Reset Example
                </button>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-5 mb-6">
                <div class="bg-black/40 p-4 rounded-2xl border border-white/10">
                    <label for="kelly-bankroll" class="text-[10px] font-mono text-slate-400 uppercase tracking-widest mb-2 block">Total Bankroll ($)</label>
                    <div class="relative">
                        <span class="absolute inset-y-0 left-3.5 flex items-center text-cyanAccent font-mono font-bold pointer-events-none">$</span>
                        <input type="number" id="kelly-bankroll" value="1000" min="1" step="any" class="w-full bg-background/80 border border-white/15 rounded-xl py-3 pl-8 pr-4 text-white font-mono text-lg tabular-nums focus:outline-none focus:border-cyanAccent transition-colors" oninput="calculateKelly()">
                    </div>
                </div>
                <div class="bg-black/40 p-4 rounded-2xl border border-white/10">
                    <label for="kelly-fraction" class="text-[10px] font-mono text-slate-400 uppercase tracking-widest mb-2 block">Fractional Kelly Multiplier</label>
                    <div class="relative">
                        <select id="kelly-fraction" class="w-full bg-background/80 border border-white/15 rounded-xl py-3 px-4 pr-10 text-white font-mono text-sm sm:text-base focus:outline-none focus:border-cyanAccent transition-colors appearance-none cursor-pointer" onchange="calculateKelly()">
                            <option value="1" class="bg-studio text-white">Full Kelly (1.0x)</option>
                            <option value="0.5" selected class="bg-studio text-white">Half Kelly (0.5x)</option>
                            <option value="0.25" class="bg-studio text-white">Quarter Kelly (0.25x)</option>
                        </select>
                        <svg class="w-4 h-4 text-cyanAccent absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>
                    </div>
                </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-5 mb-8">
                <div class="bg-black/40 p-4 rounded-2xl border border-white/10">
                    <label for="kelly-odds" class="text-[10px] font-mono text-neon uppercase tracking-widest mb-2 block">Market Odds (American)</label>
                    <input type="number" id="kelly-odds" value="-110" placeholder="-110" step="1" class="w-full bg-background/80 border border-white/15 rounded-xl py-3 px-4 text-white font-mono text-lg tabular-nums focus:outline-none focus:border-neon transition-colors" oninput="calculateKelly()">
                </div>
                <div class="bg-black/40 p-4 rounded-2xl border border-white/10">
                    <label for="kelly-prob" class="text-[10px] font-mono text-cyanAccent uppercase tracking-widest mb-2 block">Estimated Win Probability (%)</label>
                    <input type="number" id="kelly-prob" value="55" placeholder="55" min="0.1" max="99.9" step="0.1" class="w-full bg-background/80 border border-white/15 rounded-xl py-3 px-4 text-white font-mono text-lg tabular-nums focus:outline-none focus:border-cyanAccent transition-colors" oninput="calculateKelly()">
                </div>
            </div>

            <div class="bg-background/85 border border-cyanAccent/35 rounded-2xl p-6 shadow-[inset_0_0_30px_rgba(6,182,212,0.06)]">
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-5 pb-5 border-b border-white/10">
                    <div>
                        <span class="text-[10px] font-mono text-cyanAccent uppercase tracking-widest mb-1 block">Recommended Allocation</span>
                        <span id="kelly-wager-amt" class="font-mono font-black text-3xl sm:text-4xl text-white tabular-nums">$27.50</span>
                    </div>
                    <div>
                        <span class="text-[10px] font-mono text-slate-400 uppercase tracking-widest mb-1 block">% of Bankroll</span>
                        <span id="kelly-wager-pct" class="font-mono font-black text-3xl sm:text-4xl text-neon tabular-nums">2.75%</span>
                    </div>
                    <div>
                        <span class="text-[10px] font-mono text-slate-400 uppercase tracking-widest mb-1 block">Market Implied %</span>
                        <span id="kelly-implied-pct" class="font-mono font-bold text-2xl sm:text-3xl text-slate-200 tabular-nums">52.38%</span>
                        <span id="kelly-edge-note" class="block text-[10px] font-mono text-emerald-400 uppercase tracking-wider mt-0.5">+2.62% Probability Edge</span>
                    </div>
                </div>

                <div class="pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <p class="text-[11px] font-mono text-slate-400">Formula: <span class="text-slate-200">f* = ((b × p) − q) / b</span> × Kelly Multiplier</p>
                    <button type="button" onclick="askAIForStandaloneTool()" class="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyanAccent/15 hover:bg-cyanAccent/25 text-cyanAccent border border-cyanAccent/40 hover:border-cyanAccent font-mono text-[11px] font-bold uppercase tracking-wider shadow-[0_0_16px_rgba(6,182,212,0.18)] transition-all cursor-pointer">
                        <span>&#9889; Ask AI to Explain This Calculation</span>
                    </button>
                </div>
            </div>
        </div>`;
    }

    if (tool.toolType === 'promo') {
        return `
        <div id="tool-promo" class="terminal-panel bg-studio/70 backdrop-blur-xl p-6 sm:p-10 rounded-3xl border border-white/10 shadow-2xl">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-5 border-b border-white/10">
                <div>
                    <span class="text-[10px] font-mono font-bold text-cyanAccent uppercase tracking-widest block mb-1">BONUS CONVERSION ENGINE</span>
                    <h2 class="font-heading text-2xl sm:text-3xl font-black text-white uppercase tracking-wide">Promo &amp; Bonus Bet Converter</h2>
                </div>
                <div class="flex items-center gap-2">
                    <button type="button" onclick="resetPromoDefaults()" class="text-[10px] font-mono font-bold uppercase tracking-widest px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 transition-colors cursor-pointer">
                        Reset Example
                    </button>
                    <button type="button" onclick="clearPromoCalculator()" class="text-[10px] font-mono font-bold uppercase tracking-widest px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white border border-white/10 transition-colors cursor-pointer">
                        Clear
                    </button>
                </div>
            </div>

            <div class="grid grid-cols-1 xl:grid-cols-12 gap-7">
                <div class="xl:col-span-5 space-y-5">
                    <div class="bg-black/40 p-4 rounded-2xl border border-white/10">
                        <label for="promo-stake" class="block text-[10px] font-mono text-slate-400 uppercase tracking-widest mb-2">Bonus Credit Amount ($)</label>
                        <div class="relative">
                            <span class="absolute inset-y-0 left-3.5 flex items-center text-cyanAccent font-mono font-bold pointer-events-none">$</span>
                            <input type="number" id="promo-stake" value="100" placeholder="100" step="any" oninput="calculatePromo()" class="w-full bg-background/80 border border-white/15 rounded-xl py-3 pl-8 pr-4 text-white focus:outline-none focus:border-cyanAccent font-mono text-lg tabular-nums transition-colors">
                        </div>
                    </div>
                    <div class="bg-black/40 p-4 rounded-2xl border border-white/10">
                        <label for="promo-fb-odds" class="block text-[10px] font-mono text-cyanAccent uppercase tracking-widest mb-2">Bonus Side Odds (+)</label>
                        <input type="number" id="promo-fb-odds" value="350" placeholder="+350" step="1" oninput="calculatePromo()" class="w-full bg-background/80 border border-white/15 rounded-xl py-3 px-4 text-white focus:outline-none focus:border-cyanAccent font-mono text-lg tabular-nums transition-colors">
                    </div>
                    <div class="bg-black/40 p-4 rounded-2xl border border-white/10">
                        <label for="promo-hedge-odds" class="block text-[10px] font-mono text-slate-400 uppercase tracking-widest mb-2">Opposite Hedge Odds (-)</label>
                        <input type="number" id="promo-hedge-odds" value="-300" placeholder="-300" step="1" oninput="calculatePromo()" class="w-full bg-background/80 border border-white/15 rounded-xl py-3 px-4 text-white focus:outline-none focus:border-cyanAccent font-mono text-lg tabular-nums transition-colors">
                    </div>
                </div>

                <div class="xl:col-span-7 bg-background/85 border border-cyanAccent/30 rounded-2xl p-6 relative overflow-hidden flex flex-col justify-between shadow-[inset_0_0_30px_rgba(6,182,212,0.06)]">
                    <div>
                        <span class="font-mono text-[10px] text-cyanAccent font-bold uppercase tracking-widest mb-5 block">Execution Strategy</span>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                            <div class="bg-studio/80 border border-white/10 rounded-xl p-4">
                                <span class="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-widest mb-1 block">Hedge Stake Required</span>
                                <span id="promo-out-stake" class="font-mono font-black text-3xl text-white tabular-nums">$262.50</span>
                            </div>
                            <div class="bg-studio/80 border border-neon/35 rounded-xl p-4 shadow-[inset_0_0_20px_rgba(57,255,20,0.06)]">
                                <span class="text-[10px] font-mono font-bold text-neon uppercase tracking-widest mb-1 block">Locked-In Cash Value</span>
                                <span id="promo-out-profit" class="font-mono font-black text-3xl text-neon tabular-nums">+$87.50</span>
                            </div>
                        </div>
                        <div class="bg-white/5 border border-white/10 rounded-xl p-5 mb-6">
                            <div class="flex justify-between items-center mb-3">
                                <span class="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-widest">Conversion Efficiency</span>
                                <span id="promo-out-conversion" class="font-mono font-black text-xl text-white tabular-nums">87.50%</span>
                            </div>
                            <div class="w-full bg-studio rounded-full h-2.5 overflow-hidden mb-3 border border-white/5">
                                <div id="promo-conversion-bar" class="bg-gradient-to-r from-neon to-emerald-400 h-2.5 rounded-full transition-all duration-500" style="width: 87.5%"></div>
                            </div>
                            <p class="text-[10px] text-slate-400 font-mono uppercase tracking-wider leading-relaxed">Benchmark &gt;70%. Pair higher positive odds with a tight opposite hedge line to maximize retained cash value.</p>
                        </div>
                    </div>
                    <div class="pt-4 border-t border-white/10 flex justify-end">
                        <button type="button" onclick="askAIForStandaloneTool()" class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyanAccent/15 hover:bg-cyanAccent/25 text-cyanAccent border border-cyanAccent/40 hover:border-cyanAccent font-mono text-[11px] font-bold uppercase tracking-wider shadow-[0_0_16px_rgba(6,182,212,0.18)] transition-all cursor-pointer">
                            <span>&#9889; Ask AI to Explain This Calculation</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>`;
    }

    return `
        <div id="tool-odds" class="terminal-panel bg-studio/70 backdrop-blur-xl p-6 sm:p-10 rounded-3xl border border-white/10 shadow-2xl">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-5 border-b border-white/10">
                <div>
                    <span class="text-[10px] font-mono font-bold text-brand uppercase tracking-widest block mb-1">PROBABILITY TRANSLATOR</span>
                    <h2 class="font-heading text-2xl sm:text-3xl font-black text-white uppercase tracking-wide">Odds &amp; Implied Probability Converter</h2>
                </div>
                <button type="button" onclick="resetOddsDefaults()" class="self-start sm:self-auto text-[10px] font-mono font-bold uppercase tracking-widest px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 transition-colors cursor-pointer">
                    Reset Example
                </button>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-5 mb-8">
                <div class="bg-black/40 p-4 rounded-2xl border border-white/10">
                    <label for="conv-american" class="text-[10px] font-mono text-brand uppercase tracking-widest mb-2 block">American Odds</label>
                    <input type="number" id="conv-american" value="-110" placeholder="-110" step="1" class="w-full bg-background/80 border border-white/15 rounded-xl py-3.5 px-4 text-white font-mono text-xl tabular-nums focus:outline-none focus:border-brand transition-colors" oninput="convertOdds('american')">
                </div>
                <div class="bg-black/40 p-4 rounded-2xl border border-white/10">
                    <label for="conv-decimal" class="text-[10px] font-mono text-cyanAccent uppercase tracking-widest mb-2 block">Decimal Odds</label>
                    <input type="number" id="conv-decimal" value="1.91" placeholder="1.91" step="0.01" class="w-full bg-background/80 border border-white/15 rounded-xl py-3.5 px-4 text-white font-mono text-xl tabular-nums focus:outline-none focus:border-cyanAccent transition-colors" oninput="convertOdds('decimal')">
                </div>
                <div class="bg-black/40 p-4 rounded-2xl border border-white/10">
                    <label for="conv-prob-input" class="text-[10px] font-mono text-neon uppercase tracking-widest mb-2 block">Implied Prob (%)</label>
                    <input type="number" id="conv-prob-input" value="52.38" placeholder="52.38" min="0.1" max="99.9" step="0.1" class="w-full bg-background/80 border border-white/15 rounded-xl py-3.5 px-4 text-white font-mono text-xl tabular-nums focus:outline-none focus:border-neon transition-colors" oninput="convertOdds('implied')">
                </div>
            </div>

            <div class="bg-background/85 border border-brand/35 rounded-2xl p-6 shadow-[inset_0_0_30px_rgba(245,158,11,0.06)]">
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-5 pb-5 border-b border-white/10">
                    <div>
                        <span class="text-[10px] font-mono text-brand uppercase tracking-widest mb-1 block">Implied Probability</span>
                        <span id="conv-implied" class="font-mono font-black text-3xl sm:text-4xl text-white tabular-nums">52.38%</span>
                    </div>
                    <div>
                        <span class="text-[10px] font-mono text-slate-400 uppercase tracking-widest mb-1 block">Fractional Odds</span>
                        <span id="conv-fractional" class="font-mono font-black text-3xl sm:text-4xl text-cyanAccent tabular-nums">10/11</span>
                    </div>
                    <div>
                        <span class="text-[10px] font-mono text-slate-400 uppercase tracking-widest mb-1 block">Payout Multiplier</span>
                        <span id="conv-multiplier" class="font-mono font-black text-3xl sm:text-4xl text-neon tabular-nums">1.91x</span>
                    </div>
                </div>
                <div class="pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <p class="text-[11px] font-mono text-slate-400">Break-even win rate needed to stay neutral at this market price.</p>
                    <button type="button" onclick="askAIForStandaloneTool()" class="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyanAccent/15 hover:bg-cyanAccent/25 text-cyanAccent border border-cyanAccent/40 hover:border-cyanAccent font-mono text-[11px] font-bold uppercase tracking-wider shadow-[0_0_16px_rgba(6,182,212,0.18)] transition-all cursor-pointer">
                        <span>&#9889; Ask AI to Explain This Calculation</span>
                    </button>
                </div>
            </div>
        </div>`;
}

function renderWidgetScript(tool) {
    return `
    <script>
        function americanToDecimal(american) {
            if (!american || isNaN(american)) return 0;
            if (american >= 100) return (american / 100) + 1;
            if (american <= -100) return (100 / Math.abs(american)) + 1;
            if (american > 0) return (american / 100) + 1;
            if (american < 0) return (100 / Math.abs(american)) + 1;
            return 1;
        }
        function decimalToAmerican(decimal) {
            if (!decimal || isNaN(decimal) || decimal <= 1) return 0;
            if (decimal >= 2.0) return Math.round((decimal - 1) * 100);
            return Math.round(-100 / (decimal - 1));
        }
        function decimalToImplied(decimal) {
            if (!decimal || isNaN(decimal) || decimal <= 0) return 0;
            return (1 / decimal) * 100;
        }
        function impliedToDecimal(impliedPct) {
            if (!impliedPct || isNaN(impliedPct) || impliedPct <= 0 || impliedPct >= 100) return 0;
            return 100 / impliedPct;
        }
        function decimalToFractional(decimal) {
            if (!decimal || isNaN(decimal) || decimal <= 1) return '--';
            const net = decimal - 1;
            const tolerance = 1.0E-3;
            let h1 = 1, h2 = 0, k1 = 0, k2 = 1;
            let b = net;
            for (let i = 0; i < 12; i++) {
                const a = Math.floor(b);
                let aux = h1; h1 = a * h1 + h2; h2 = aux;
                aux = k1; k1 = a * k1 + k2; k2 = aux;
                if (Math.abs(net - h1 / k1) < net * tolerance) break;
                const diff = b - a;
                if (diff < 1e-9) break;
                b = 1 / diff;
            }
            return h1 + '/' + k1;
        }
        function calculateArb() {
            const totalEl = document.getElementById('arb-total-stake');
            if (!totalEl) return;
            const totalStake = parseFloat(totalEl.value);
            const odds1 = parseFloat(document.getElementById('arb-odds-1').value);
            const odds2 = parseFloat(document.getElementById('arb-odds-2').value);
            const s1 = document.getElementById('arb-stake-1');
            const s2 = document.getElementById('arb-stake-2');
            const profitEl = document.getElementById('arb-profit');
            const roiEl = document.getElementById('arb-roi');
            const probEl = document.getElementById('arb-combined-prob');
            const noteEl = document.getElementById('arb-status-note');
            if (isNaN(totalStake) || totalStake <= 0 || isNaN(odds1) || isNaN(odds2) || odds1 === 0 || odds2 === 0) {
                s1.innerText = '$0.00'; s2.innerText = '$0.00'; profitEl.innerText = '$0.00'; roiEl.innerText = '0.00%';
                probEl.innerText = '--'; noteEl.innerText = 'Enter valid inputs';
                return;
            }
            const dec1 = americanToDecimal(odds1);
            const dec2 = americanToDecimal(odds2);
            const prob1 = 1 / dec1;
            const prob2 = 1 / dec2;
            const totalProb = prob1 + prob2;
            const stake1 = (totalStake * prob1) / totalProb;
            const stake2 = (totalStake * prob2) / totalProb;
            const profit = (stake1 * dec1) - totalStake;
            const roi = (profit / totalStake) * 100;
            s1.innerText = '$' + stake1.toFixed(2);
            s2.innerText = '$' + stake2.toFixed(2);
            probEl.innerText = (totalProb * 100).toFixed(2) + '%';
            if (profit > 0) {
                profitEl.innerText = '+$' + profit.toFixed(2);
                profitEl.className = 'font-mono font-black text-3xl sm:text-4xl text-neon tabular-nums';
                roiEl.innerText = '+' + roi.toFixed(2) + '%';
                roiEl.className = 'font-mono font-black text-3xl sm:text-4xl text-neon tabular-nums';
                noteEl.innerText = 'Risk-Free Arbitrage Gap: ' + ((1 - totalProb) * 100).toFixed(2) + '%';
                noteEl.className = 'text-[10px] font-mono text-emerald-400 uppercase tracking-wider mt-1';
            } else {
                profitEl.innerText = '-$' + Math.abs(profit).toFixed(2);
                profitEl.className = 'font-mono font-black text-3xl sm:text-4xl text-redAccent tabular-nums';
                roiEl.innerText = roi.toFixed(2) + '%';
                roiEl.className = 'font-mono font-black text-3xl sm:text-4xl text-redAccent tabular-nums';
                noteEl.innerText = 'Market Hold: +' + ((totalProb - 1) * 100).toFixed(2) + '% (No Arb)';
                noteEl.className = 'text-[10px] font-mono text-redAccent uppercase tracking-wider mt-1';
            }
        }
        function resetArbDefaults() {
            document.getElementById('arb-total-stake').value = '1000';
            document.getElementById('arb-odds-1').value = '150';
            document.getElementById('arb-odds-2').value = '-130';
            calculateArb();
        }
        function calculateKelly() {
            const bankrollEl = document.getElementById('kelly-bankroll');
            if (!bankrollEl) return;
            const bankroll = parseFloat(bankrollEl.value);
            const odds = parseFloat(document.getElementById('kelly-odds').value);
            const trueProbPct = parseFloat(document.getElementById('kelly-prob').value);
            const fraction = parseFloat(document.getElementById('kelly-fraction').value);
            const wagerAmtEl = document.getElementById('kelly-wager-amt');
            const wagerPctEl = document.getElementById('kelly-wager-pct');
            const impliedEl = document.getElementById('kelly-implied-pct');
            const edgeNoteEl = document.getElementById('kelly-edge-note');
            if (isNaN(bankroll) || bankroll <= 0 || isNaN(odds) || isNaN(trueProbPct)) {
                wagerPctEl.innerText = '0.00%'; wagerAmtEl.innerText = '$0.00'; impliedEl.innerText = '0.00%';
                edgeNoteEl.innerText = 'Enter valid inputs'; return;
            }
            const decOdds = americanToDecimal(odds);
            if (decOdds <= 1) { wagerPctEl.innerText = '0.00%'; wagerAmtEl.innerText = '$0.00'; impliedEl.innerText = '0.00%'; return; }
            const b = decOdds - 1;
            const p = trueProbPct / 100;
            const q = 1 - p;
            const impliedPct = decimalToImplied(decOdds);
            const probDiff = trueProbPct - impliedPct;
            impliedEl.innerText = impliedPct.toFixed(2) + '%';
            let kellyPct = ((b * p) - q) / b;
            if (kellyPct <= 0) {
                wagerPctEl.innerText = '0.00%';
                wagerPctEl.className = 'font-mono font-black text-3xl sm:text-4xl text-redAccent tabular-nums';
                wagerAmtEl.innerText = '$0.00';
                wagerAmtEl.className = 'font-mono font-black text-3xl sm:text-4xl text-redAccent tabular-nums';
                edgeNoteEl.innerText = probDiff.toFixed(2) + '% Below Market Implied — Pass';
                edgeNoteEl.className = 'block text-[10px] font-mono text-redAccent uppercase tracking-wider mt-0.5';
                return;
            }
            kellyPct = kellyPct * fraction;
            const wagerAmt = bankroll * kellyPct;
            wagerPctEl.innerText = (kellyPct * 100).toFixed(2) + '%';
            wagerPctEl.className = 'font-mono font-black text-3xl sm:text-4xl text-neon tabular-nums';
            wagerAmtEl.innerText = '$' + wagerAmt.toFixed(2);
            wagerAmtEl.className = 'font-mono font-black text-3xl sm:text-4xl text-white tabular-nums';
            edgeNoteEl.innerText = '+' + probDiff.toFixed(2) + '% Probability Edge';
            edgeNoteEl.className = 'block text-[10px] font-mono text-emerald-400 uppercase tracking-wider mt-0.5';
        }
        function resetKellyDefaults() {
            document.getElementById('kelly-bankroll').value = '1000';
            document.getElementById('kelly-fraction').value = '0.5';
            document.getElementById('kelly-odds').value = '-110';
            document.getElementById('kelly-prob').value = '55';
            calculateKelly();
        }
        function calculatePromo() {
            const stakeEl = document.getElementById('promo-stake');
            if (!stakeEl) return;
            const stake = parseFloat(stakeEl.value);
            const fbOdds = parseFloat(document.getElementById('promo-fb-odds').value);
            const hedgeOdds = parseFloat(document.getElementById('promo-hedge-odds').value);
            if (isNaN(stake) || isNaN(fbOdds) || isNaN(hedgeOdds) || stake <= 0) { clearPromoOutputs(); return; }
            const fbDec = americanToDecimal(fbOdds);
            const hedgeDec = americanToDecimal(hedgeOdds);
            if (fbDec <= 1 || hedgeDec <= 1) { clearPromoOutputs(); return; }
            const fbWinnings = stake * (fbDec - 1);
            const hedgeStake = fbWinnings / hedgeDec;
            const guaranteedProfit = hedgeStake * (hedgeDec - 1);
            const conversionRate = (guaranteedProfit / stake) * 100;
            document.getElementById('promo-out-stake').innerText = '$' + hedgeStake.toFixed(2);
            document.getElementById('promo-out-profit').innerText = '+$' + guaranteedProfit.toFixed(2);
            document.getElementById('promo-out-conversion').innerText = conversionRate.toFixed(2) + '%';
            const visualWidth = Math.max(0, Math.min(conversionRate, 100));
            document.getElementById('promo-conversion-bar').style.width = visualWidth + '%';
        }
        function clearPromoOutputs() {
            document.getElementById('promo-out-stake').innerText = '$0.00';
            document.getElementById('promo-out-profit').innerText = '+$0.00';
            document.getElementById('promo-out-conversion').innerText = '0.00%';
            document.getElementById('promo-conversion-bar').style.width = '0%';
        }
        function clearPromoCalculator() {
            document.getElementById('promo-stake').value = '';
            document.getElementById('promo-fb-odds').value = '';
            document.getElementById('promo-hedge-odds').value = '';
            clearPromoOutputs();
        }
        function resetPromoDefaults() {
            document.getElementById('promo-stake').value = '100';
            document.getElementById('promo-fb-odds').value = '350';
            document.getElementById('promo-hedge-odds').value = '-300';
            calculatePromo();
        }
        function convertOdds(source) {
            const americanInput = document.getElementById('conv-american');
            if (!americanInput) return;
            const decimalInput = document.getElementById('conv-decimal');
            const probInput = document.getElementById('conv-prob-input');
            const impliedOutput = document.getElementById('conv-implied');
            const fractionalOutput = document.getElementById('conv-fractional');
            const multiplierOutput = document.getElementById('conv-multiplier');
            let dec = 0;
            if (source === 'american') {
                const am = parseFloat(americanInput.value);
                if (isNaN(am) || am === 0) return;
                dec = americanToDecimal(am);
                decimalInput.value = dec.toFixed(2);
                probInput.value = decimalToImplied(dec).toFixed(2);
            } else if (source === 'decimal') {
                dec = parseFloat(decimalInput.value);
                if (isNaN(dec) || dec <= 1) return;
                americanInput.value = decimalToAmerican(dec);
                probInput.value = decimalToImplied(dec).toFixed(2);
            } else if (source === 'implied') {
                const pct = parseFloat(probInput.value);
                if (isNaN(pct) || pct <= 0 || pct >= 100) return;
                dec = impliedToDecimal(pct);
                decimalInput.value = dec.toFixed(2);
                americanInput.value = decimalToAmerican(dec);
            }
            if (dec <= 1) return;
            impliedOutput.innerText = decimalToImplied(dec).toFixed(2) + '%';
            fractionalOutput.innerText = decimalToFractional(dec);
            multiplierOutput.innerText = dec.toFixed(2) + 'x';
        }
        function resetOddsDefaults() {
            document.getElementById('conv-american').value = '-110';
            convertOdds('american');
        }
        function askAIForStandaloneTool() {
            const toolType = '${tool.toolType}';
            let prompt = '';
            if (toolType === 'arb') {
                const t = document.getElementById('arb-total-stake').value || '1000';
                const o1 = document.getElementById('arb-odds-1').value || '+150';
                const o2 = document.getElementById('arb-odds-2').value || '-130';
                const p = document.getElementById('arb-profit').innerText;
                const r = document.getElementById('arb-roi').innerText;
                prompt = 'Explain this 2-way arbitrage hedge calculation step by step: Total Stake $' + t + ' split across ' + o1 + ' and ' + o2 + ' producing ' + p + ' guaranteed net (' + r + ' ROI).';
            } else if (toolType === 'kelly') {
                const b = document.getElementById('kelly-bankroll').value || '1000';
                const o = document.getElementById('kelly-odds').value || '-110';
                const pr = document.getElementById('kelly-prob').value || '55';
                const amt = document.getElementById('kelly-wager-amt').innerText;
                const pct = document.getElementById('kelly-wager-pct').innerText;
                prompt = 'Explain my Kelly Criterion calculation step by step: Bankroll $' + b + ', Market Odds ' + o + ', Estimated Win Probability ' + pr + '%, recommended allocation ' + amt + ' (' + pct + ').';
            } else if (toolType === 'promo') {
                const s = document.getElementById('promo-stake').value || '100';
                const f = document.getElementById('promo-fb-odds').value || '+350';
                const h = document.getElementById('promo-hedge-odds').value || '-300';
                const p = document.getElementById('promo-out-profit').innerText;
                const c = document.getElementById('promo-out-conversion').innerText;
                prompt = 'Explain this Bonus Bet Promo conversion step by step: $' + s + ' SNR credit at ' + f + ' hedged at ' + h + ' locking in ' + p + ' (' + c + ' conversion rate).';
            } else {
                const am = document.getElementById('conv-american').value || '-110';
                const imp = document.getElementById('conv-implied').innerText;
                const frac = document.getElementById('conv-fractional').innerText;
                const mult = document.getElementById('conv-multiplier').innerText;
                prompt = 'Explain American odds ' + am + ' converting to ' + mult + ' decimal, ' + frac + ' fractional, and ' + imp + ' implied probability.';
            }
            if (typeof window.openTerminalAIWithPrompt === 'function') {
                window.openTerminalAIWithPrompt(prompt);
            } else {
                window.location.href = '../terminal-ai.html';
            }
        }
        document.addEventListener('DOMContentLoaded', () => {
            if (typeof renderGlobalComponents === 'function') renderGlobalComponents();
            if (typeof setupSmartNavbar === 'function') setupSmartNavbar();
            calculateArb();
            calculateKelly();
            calculatePromo();
            convertOdds('american');
        });
    </script>`;
}

function renderToolPageHtml(tool, toolBySlug) {
    const canonical = `${BASE_URL}/tools/${tool.slug}.html`;
    const jsonLd = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'SoftwareApplication',
                '@id': `${canonical}#software`,
                name: tool.h1,
                applicationCategory: 'FinanceApplication',
                operatingSystem: 'Web Browser',
                url: canonical,
                image: `${BASE_URL}/assets/img/og-terminal-ai.png?v=1`,
                description: tool.metaDescription,
                provider: {
                    '@type': 'Organization',
                    '@id': `${BASE_URL}/#organization`,
                    name: 'Terminal Software',
                    url: `${BASE_URL}/`
                },
                offers: {
                    '@type': 'Offer',
                    price: '0.00',
                    priceCurrency: 'USD'
                }
            },
            {
                '@type': 'BreadcrumbList',
                '@id': `${canonical}#breadcrumbs`,
                itemListElement: [
                    { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE_URL}/` },
                    { '@type': 'ListItem', position: 2, name: 'Calculators', item: `${BASE_URL}/calculators.html` },
                    { '@type': 'ListItem', position: 3, name: tool.h1, item: canonical }
                ]
            }
        ]
    };

    const inputsHtml = tool.workedExample.inputs
        .map((inp) => `<li class="flex items-start gap-2.5"><span class="text-cyanAccent font-bold">&gt;</span><span>${escapeHtml(inp)}</span></li>`)
        .join('\n                        ');

    const stepsHtml = tool.workedExample.steps
        .map((st, idx) => `<li class="flex items-start gap-3"><span class="font-mono text-xs font-black text-neon shrink-0 mt-0.5">0${idx + 1}.</span><span>${escapeHtml(st)}</span></li>`)
        .join('\n                        ');

    const faqsHtml = tool.faqs
        .map((item) => `
                    <article class="bg-black/35 border border-white/10 rounded-2xl p-5">
                        <h3 class="font-heading text-base font-bold text-white mb-2">${escapeHtml(item.q)}</h3>
                        <p class="text-sm text-slate-300 leading-relaxed">${escapeHtml(item.a)}</p>
                    </article>`)
        .join('\n');

    const relatedHtml = tool.relatedSlugs
        .map((slug) => {
            const rel = toolBySlug.get(slug);
            return `
                    <a href="../tools/${rel.slug}.html" class="group block p-4 rounded-2xl bg-black/40 border border-white/10 hover:border-cyanAccent/50 transition-all no-underline">
                        <span class="block font-mono text-[10px] font-bold uppercase tracking-widest text-cyanAccent mb-1">STANDALONE TOOL</span>
                        <span class="font-heading font-black text-sm text-white group-hover:text-cyanAccent transition-colors">${escapeHtml(rel.h1)} &rarr;</span>
                    </a>`;
        })
        .join('\n');

    return `<!DOCTYPE html>
<html lang="en" class="scroll-smooth">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover">
    <meta name="theme-color" content="#020617">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
    <meta name="apple-mobile-web-app-title" content="Terminal">
    <link rel="icon" type="image/svg+xml" href="../favicon.svg">
    <link rel="apple-touch-icon" sizes="180x180" href="../assets/icons/apple-touch-icon.png">
    <link rel="manifest" href="../manifest.json">
    <title>${escapeHtml(tool.title)}</title>
    <meta name="description" content="${escapeHtml(tool.metaDescription)}">
    <link rel="canonical" href="${canonical}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="Terminal Software">
    <meta property="og:url" content="${canonical}">
    <meta property="og:title" content="${escapeHtml(tool.title)}">
    <meta property="og:description" content="${escapeHtml(tool.metaDescription)}">
    <meta property="og:image" content="${BASE_URL}/assets/img/og-terminal-ai.png?v=1">
    <meta property="og:image:alt" content="${escapeHtml(tool.h1)} by Terminal Software">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:site" content="@Terminal_Soft">
    <meta name="twitter:title" content="${escapeHtml(tool.title)}">
    <meta name="twitter:description" content="${escapeHtml(tool.metaDescription)}">
    <meta name="twitter:image" content="${BASE_URL}/assets/img/og-terminal-ai.png?v=1">
    <meta name="twitter:image:alt" content="${escapeHtml(tool.h1)} by Terminal Software">
    <script type="application/ld+json">
${JSON.stringify(jsonLd, null, 2).split('\n').map((l) => '    ' + l).join('\n')}
    </script>

    <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,800;0,900;1,900&family=Inter:wght@400;500;600;700&family=Space+Mono:ital,wght@0,400;0,700;1,400;1,700&display=swap" rel="stylesheet">
    <script src="https://cdn.tailwindcss.com"></script>
    <script>
        tailwind.config = {
            theme: {
                extend: {
                    colors: {
                        brand: { DEFAULT: '#f59e0b', hover: '#d97706' },
                        studio: '#0f172a',
                        background: '#020617',
                        cyanAccent: '#06b6d4',
                        redAccent: '#ef4444',
                        purpleAccent: '#a855f7',
                        neon: '#39FF14'
                    },
                    fontFamily: {
                        heading: ['Montserrat', 'sans-serif'],
                        sans: ['Inter', 'sans-serif'],
                        mono: ['Space Mono', 'monospace']
                    }
                }
            }
        }
    </script>
    <style>
        input[type=number]::-webkit-inner-spin-button,
        input[type=number]::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
        input[type=number] { -moz-appearance: textfield; }
        .terminal-panel { position: relative; }
        .terminal-panel::before,
        .terminal-panel::after {
            content: '';
            position: absolute;
            width: 14px;
            height: 14px;
            border: 1px solid rgba(6, 182, 212, 0.45);
            pointer-events: none;
            z-index: 2;
        }
        .terminal-panel::before { top: 10px; left: 10px; border-right: none; border-bottom: none; border-top-left-radius: 6px; }
        .terminal-panel::after { bottom: 10px; right: 10px; border-left: none; border-top: none; border-bottom-right-radius: 6px; }
    </style>
</head>
<body class="bg-background text-slate-300 font-sans antialiased selection:bg-cyanAccent selection:text-background flex flex-col min-h-screen relative overflow-x-clip">

    <div class="fixed top-0 left-1/2 -translate-x-1/2 w-[900px] h-[420px] bg-cyanAccent/10 blur-[160px] rounded-full pointer-events-none -z-10"></div>
    <div class="fixed bottom-0 right-0 w-[600px] h-[500px] bg-neon/5 blur-[150px] rounded-full pointer-events-none -z-10"></div>

    <nav id="global-nav" class="bg-background/80 backdrop-blur-md sticky top-0 z-50 border-b border-white/10"></nav>

    <header class="pt-10 pb-6 relative z-10 text-center">
        <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <nav aria-label="Breadcrumb" class="flex items-center justify-center gap-2 font-mono text-[11px] text-slate-400 mb-5">
                <a href="../index.html" class="hover:text-cyanAccent transition-colors">Home</a>
                <span aria-hidden="true">/</span>
                <a href="../calculators.html" class="hover:text-cyanAccent transition-colors">Calculators</a>
                <span aria-hidden="true">/</span>
                <span class="text-white font-bold">${escapeHtml(tool.h1)}</span>
            </nav>
            <div class="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-cyanAccent/10 border border-cyanAccent/30 text-cyanAccent font-mono text-[10px] font-bold uppercase tracking-widest mb-4">
                <span class="w-1.5 h-1.5 rounded-full bg-cyanAccent animate-pulse"></span>
                ${escapeHtml(tool.eyebrow)}
            </div>
            <h1 class="font-heading text-3xl sm:text-5xl font-black text-white mb-3 uppercase tracking-tight">
                ${escapeHtml(tool.h1)}
            </h1>
            <p class="text-slate-300 text-sm sm:text-base max-w-2xl mx-auto leading-relaxed">
                ${escapeHtml(tool.subtitle)}
            </p>
        </div>
    </header>

    <main class="flex-grow pb-20 relative z-10">
        <div class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">

            <!-- LIVE INTERACTIVE CALCULATOR -->
            ${renderWidgetHtml(tool)}

            <!-- ANSWER-FIRST GEO EXPLANATION & MATHEMATICAL FORMULA -->
            <section class="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div class="lg:col-span-7 bg-studio/60 border border-white/10 rounded-3xl p-6 sm:p-8 space-y-4">
                    <span class="font-mono text-[10px] font-bold uppercase tracking-widest text-cyanAccent block">KEY CONCEPT &amp; METHODOLOGY</span>
                    <h2 class="font-heading text-2xl font-black text-white uppercase tracking-tight">How the Math Works</h2>
                    <p class="text-slate-300 text-sm sm:text-base leading-relaxed">${escapeHtml(tool.directAnswer)}</p>
                    <p class="text-slate-400 text-sm leading-relaxed">${escapeHtml(tool.formulaExplanation)}</p>
                    <div class="bg-black/50 border border-cyanAccent/30 rounded-2xl p-4 font-mono text-xs sm:text-sm text-cyanAccent overflow-x-auto">
                        ${escapeHtml(tool.formulaDisplay)}
                    </div>
                </div>

                <!-- WORKED NUMERICAL EXAMPLE -->
                <div class="lg:col-span-5 bg-studio/60 border border-neon/25 rounded-3xl p-6 sm:p-8 space-y-4">
                    <span class="font-mono text-[10px] font-bold uppercase tracking-widest text-neon block">WORKED EXAMPLE</span>
                    <h2 class="font-heading text-xl font-black text-white uppercase tracking-tight">${escapeHtml(tool.workedExample.scenario)}</h2>
                    <ul class="space-y-1.5 font-mono text-xs text-slate-300 bg-black/40 p-4 rounded-2xl border border-white/10">
                        ${inputsHtml}
                    </ul>
                    <ol class="space-y-2 text-xs sm:text-sm text-slate-300">
                        ${stepsHtml}
                    </ol>
                    <div class="bg-neon/10 border border-neon/35 rounded-xl px-4 py-3 font-mono text-xs font-black text-neon">
                        Result: ${escapeHtml(tool.workedExample.result)}
                    </div>
                </div>
            </section>

            <!-- PRACTICAL Q&A REFERENCE -->
            <section class="bg-studio/50 border border-white/10 rounded-3xl p-6 sm:p-8 space-y-5">
                <div>
                    <span class="font-mono text-[10px] font-bold uppercase tracking-widest text-brand block mb-1">QUANTITATIVE REFERENCE</span>
                    <h2 class="font-heading text-2xl font-black text-white uppercase tracking-tight">Frequently Asked Questions</h2>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                    ${faqsHtml}
                </div>
            </section>

            <!-- CROSS-LINKS TO SIBLING TOOLS & TERMINAL SUITES -->
            <section class="space-y-5">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <h2 class="font-heading text-xl font-black text-white uppercase tracking-tight">More Quantitative Tools</h2>
                    <div class="flex flex-wrap items-center gap-3 font-mono text-xs">
                        <a href="../calculators.html" class="text-cyanAccent hover:underline">All Calculators &rarr;</a>
                        <a href="../dashboard.html" class="text-neon hover:underline">Live Sports Matrix &rarr;</a>
                        <a href="../terminal-ai.html" class="text-brand hover:underline">Ask Terminal AI &rarr;</a>
                    </div>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                    ${relatedHtml}
                </div>
            </section>

        </div>
    </main>

    <footer id="global-footer" class="bg-background py-12 border-t border-slate-800 mt-auto relative z-20"></footer>

    <script src="../assets/js/auth.js"></script>
    <script src="../assets/js/components.js"></script>
    ${renderWidgetScript(tool)}
</body>
</html>
`;
}

function collectPublicUrls(tools) {
    const urls = [];
    const rootOrder = [
        { loc: `${BASE_URL}/`, changefreq: 'weekly', priority: '1.0' },
        { loc: `${BASE_URL}/terminal-ai.html`, changefreq: 'daily', priority: '0.95' },
        { loc: `${BASE_URL}/gridiron-mogul.html`, changefreq: 'weekly', priority: '0.95' },
        { loc: `${BASE_URL}/greenbar.html`, changefreq: 'weekly', priority: '0.95' },
        { loc: `${BASE_URL}/greenbar/`, changefreq: 'weekly', priority: '0.90' },
        { loc: `${BASE_URL}/dashboard.html`, changefreq: 'daily', priority: '0.90' },
        { loc: `${BASE_URL}/nba/`, changefreq: 'daily', priority: '0.85' },
        { loc: `${BASE_URL}/crypto-dashboard.html`, changefreq: 'daily', priority: '0.85' },
        { loc: `${BASE_URL}/predictions-dashboard.html`, changefreq: 'daily', priority: '0.85' },
        { loc: `${BASE_URL}/games.html`, changefreq: 'weekly', priority: '0.90' },
        { loc: `${BASE_URL}/squared-circle-tycoon.html`, changefreq: 'weekly', priority: '0.90' },
        { loc: `${BASE_URL}/store.html`, changefreq: 'weekly', priority: '0.85' },
        { loc: `${BASE_URL}/ledger.html`, changefreq: 'hourly', priority: '0.85' },
        { loc: `${BASE_URL}/calculators.html`, changefreq: 'monthly', priority: '0.85' },
        { loc: `${BASE_URL}/ev-calculator.html`, changefreq: 'monthly', priority: '0.80' }
    ];
    urls.push(...rootOrder);

    for (const tool of tools) {
        urls.push({
            loc: `${BASE_URL}/tools/${tool.slug}.html`,
            changefreq: 'monthly',
            priority: '0.85'
        });
    }

    const extraPages = [
        { loc: `${BASE_URL}/education.html`, changefreq: 'monthly', priority: '0.80' },
        { loc: `${BASE_URL}/api.html`, changefreq: 'weekly', priority: '0.80' },
        { loc: `${BASE_URL}/docs.html`, changefreq: 'weekly', priority: '0.80' },
        { loc: `${BASE_URL}/operator.html`, changefreq: 'monthly', priority: '0.75' },
        { loc: `${BASE_URL}/dashboard-store.html`, changefreq: 'monthly', priority: '0.75' },
        { loc: `${BASE_URL}/b2b.html`, changefreq: 'monthly', priority: '0.70' },
        { loc: `${BASE_URL}/about.html`, changefreq: 'yearly', priority: '0.60' },
        { loc: `${BASE_URL}/mods.html`, changefreq: 'weekly', priority: '0.60' },
        { loc: `${BASE_URL}/leaderboard.html`, changefreq: 'daily', priority: '0.60' },
        { loc: `${BASE_URL}/pickem.html`, changefreq: 'weekly', priority: '0.60' },
        { loc: `${BASE_URL}/login.html`, changefreq: 'monthly', priority: '0.40' },
        { loc: `${BASE_URL}/tos.html`, changefreq: 'yearly', priority: '0.30' },
        { loc: `${BASE_URL}/privacy.html`, changefreq: 'yearly', priority: '0.30' }
    ];
    urls.push(...extraPages);

    const arcadeDirs = [
        'gridiron', 'hardwood', 'baseball', 'hockey', 'nascar', 'sportsbook',
        'poker', 'blackjack', 'solitaire', 'freecell', 'lastcard', 'sudoku',
        'Terminal_Tetris', 'chess', 'checkers', 'yatzy', 'shut-the-box', 'trace'
    ];
    for (const dir of arcadeDirs) {
        if (fs.existsSync(path.join(ROOT, dir, 'index.html'))) {
            urls.push({ loc: `${BASE_URL}/${dir}/`, changefreq: 'weekly', priority: '0.75' });
        }
    }

    const tutorialsDir = path.join(ROOT, 'tutorials');
    const excludedTutorials = new Set(['tutorial-base.html', 'ev-calculator-template.html']);
    for (const fname of fs.readdirSync(tutorialsDir).sort()) {
        if (!fname.endsWith('.html') || excludedTutorials.has(fname)) continue;
        urls.push({ loc: `${BASE_URL}/tutorials/${fname}`, changefreq: 'monthly', priority: '0.70' });
    }

    return urls;
}

function writeSitemap(tools) {
    const entries = collectPublicUrls(tools);
    const body = entries
        .map(
            (u) => `  <url>\n    <loc>${u.loc}</loc>\n    <lastmod>${LASTMOD}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
        )
        .join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
    fs.writeFileSync(SITEMAP_PATH, xml, 'utf8');
    return entries.length;
}

function syncLlmsTxt(tools) {
    if (!fs.existsSync(LLMS_PATH)) return;
    const current = fs.readFileSync(LLMS_PATH, 'utf8');
    const startMarker = '<!-- PSEO-TOOLS-START -->';
    const endMarker = '<!-- PSEO-TOOLS-END -->';
    if (!current.includes(startMarker) || !current.includes(endMarker)) return;

    const lines = [
        '- [Quantitative Tools Hub](https://terminalsoftware.online/calculators.html): Multi-tool workspace housing Kelly Criterion, Promo Converter, and Implied Odds Converter with AI explanations.',
        '- [EV & Quantitative Toolkit](https://terminalsoftware.online/ev-calculator.html): Standalone browser toolkit for bankroll sizing, bonus hedging, and odds probability conversions.',
        ...tools.map((t) => `- [${t.h1}](${BASE_URL}/tools/${t.slug}.html): ${t.metaDescription}`)
    ];

    const replacement = `${startMarker}\n${lines.join('\n')}\n${endMarker}`;
    const updated = current.replace(
        new RegExp(`${startMarker}[\\s\\S]*?${endMarker}`),
        () => replacement
    );
    fs.writeFileSync(LLMS_PATH, updated, 'utf8');
}

function main() {
    const tools = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
    validateTools(tools);

    const toolBySlug = new Map(tools.map((t) => [t.slug, t]));
    fs.mkdirSync(TOOLS_DIR, { recursive: true });

    for (const tool of tools) {
        const html = renderToolPageHtml(tool, toolBySlug);
        const outPath = path.join(TOOLS_DIR, `${tool.slug}.html`);
        fs.writeFileSync(outPath, html, 'utf8');
    }

    const sitemapCount = writeSitemap(tools);
    syncLlmsTxt(tools);

    console.log(`Built ${tools.length} PSEO tool pages in /tools/, synced ${sitemapCount} URLs into sitemap.xml, and updated llms.txt.`);
}

main();
