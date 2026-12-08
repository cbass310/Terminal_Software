// api.js - Terminal Software: Core Data & Game Engine
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import {
    americanToImplied,
    shiftOdds,
    formatAmericanOdds,
    stepLineTowardTrue,
    recordEscrowWager,
    settleMarketOutcome
} from './bookmaker.js';

// 🚨 SECURE CREDENTIALS
const SUPABASE_URL = 'https://pkyvpckvpnfksykhuqew.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBreXZwY2t2cG5ma3N5a2h1cWV3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY1NzY2MzUsImV4cCI6MjA5MjE1MjYzNX0.k1dOad6WRSmTnuc1__cWDEtZCHN89vDQvOyyH5OWUHo';
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const STARTING_BANKROLL = 250000;

export const UPGRADE_CATALOG = {
    autoLineSync: {
        id: 'autoLineSync',
        name: 'Auto-Line Sync',
        cost: 5000,
        description: 'Auto-moves stale lines closer to the true institutional line each tick.'
    },
    vigBoost: {
        id: 'vigBoost',
        name: 'Vig Boost (+2% Margin)',
        cost: 3500,
        description: '+2% house margin on retail & square wagers.'
    }
};

const FALLBACK_INSTITUTIONAL_SLATE = [
    { id: 'sim-101', match_name: 'Kansas City Chiefs @ Buffalo Bills', market: 'Spread', target: 'Buffalo Bills -2.5', odds: -110, status: 'active' },
    { id: 'sim-102', match_name: 'Boston Celtics @ Denver Nuggets', market: 'Moneyline', target: 'Denver Nuggets', odds: -135, status: 'active' },
    { id: 'sim-103', match_name: 'Los Angeles Dodgers @ New York Yankees', market: 'Total Runs', target: 'Over 8.5', odds: -105, status: 'active' },
    { id: 'sim-104', match_name: 'Arsenal @ Manchester City', market: 'Asian Handicap', target: 'Manchester City -0.5', odds: -120, status: 'active' },
    { id: 'sim-105', match_name: 'Edmonton Oilers @ Florida Panthers', market: 'Puck Line', target: 'Edmonton Oilers +1.5', odds: -150, status: 'active' },
    { id: 'sim-106', match_name: 'Baltimore Ravens @ Cincinnati Bengals', market: 'Total Points', target: 'Over 51.5', odds: -110, status: 'active' }
];

// ----------------------------------------------------
// THE MASTER LEDGER (Game State)
// ----------------------------------------------------
export const GameState = {
    mode: 'sandbox',          // 'sandbox' or 'endurance'
    currentDay: 1,
    maxDays: 30,
    bankroll: STARTING_BANKROLL,
    escrowHandle: 0,          // Unsettled wagers held in escrow
    marketEscrow: {},         // Wager pool held per market ID
    activeLines: {},          // True real-world lines from Supabase
    playerLines: {},          // Lines currently offered by the player
    liabilities: {},          // Net payout exposure per market ID
    sharpBans: {},            // Market ID -> remaining ticks of sharp syndicate ban
    sharpExploited: {},       // Market ID -> boolean flag if sharp hit stale line
    upgrades: {
        autoLineSync: false,
        vigBoost: false
    },
    realizedProfit: 0
};

// UI Elements
const terminalLog = document.getElementById('terminal-log');
const statusText = document.getElementById('connection-status');
const marketBoard = document.getElementById('market-board');
const uiBankroll = document.getElementById('ui-bankroll');
const uiEscrow = document.getElementById('ui-escrow');
const uiLiability = document.getElementById('ui-liability');
const uiRealizedPnl = document.getElementById('ui-realized-pnl');
const uiTimer = document.getElementById('ui-timer');

let marketInterval = null;
let realtimeChannel = null;

// ----------------------------------------------------
// UTILITY: LOGGING & UI SYNC
// ----------------------------------------------------
function logToTerminal(message, colorClass = 'text-slate-400') {
    if (!terminalLog) return;
    const time = new Date().toLocaleTimeString('en-US', { hour12: false });
    const entry = document.createElement('div');
    entry.className = colorClass;
    entry.textContent = `[${time}] ${message}`;
    terminalLog.appendChild(entry);
    terminalLog.scrollTop = terminalLog.scrollHeight;
}

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    }[ch]));
}

function getTotalLiability() {
    return Object.values(GameState.liabilities).reduce((sum, val) => sum + (Number(val) || 0), 0);
}

function updateLedgerUI() {
    const totalLiab = getTotalLiability();
    if (uiBankroll) {
        uiBankroll.innerText = `$${Math.max(0, GameState.bankroll).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    if (uiEscrow) {
        uiEscrow.innerText = `$${GameState.escrowHandle.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    if (uiLiability) {
        uiLiability.innerText = `$${totalLiab.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    if (uiRealizedPnl) {
        const netDiff = GameState.bankroll - STARTING_BANKROLL;
        const prefix = netDiff >= 0 ? '+' : '-';
        uiRealizedPnl.innerText = `${prefix}$${Math.abs(netDiff).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        uiRealizedPnl.className = netDiff >= 0 ? 'text-neon font-bold' : 'text-redAccent font-bold';
    }
    updateUpgradeBarUI();
}

// ----------------------------------------------------
// 1. LIVE GLOBAL LEDGER (viewLeaderboard)
// ----------------------------------------------------
export async function loadGlobalLeaderboard() {
    const leaderboardBody = document.getElementById('leaderboard-body');
    if (!leaderboardBody) return;

    leaderboardBody.innerHTML = `
        <tr>
            <td colspan="5" class="text-center py-8 text-slate-400 font-mono animate-pulse">
                Synchronizing Global Ledger with Terminal Mainframe...
            </td>
        </tr>
    `;

    try {
        const { data, error } = await supabase
            .from('offshore_tycoon_leaderboard')
            .select('*')
            .order('final_bankroll', { ascending: false })
            .limit(25);

        if (error) throw error;

        if (!data || data.length === 0) {
            leaderboardBody.innerHTML = `
                <tr>
                    <td colspan="5" class="text-center py-8 text-slate-500 font-mono uppercase tracking-widest">
                        No syndicate records committed to ledger yet.
                    </td>
                </tr>
            `;
            return;
        }

        leaderboardBody.innerHTML = data.map((row, idx) => {
            const rank = idx + 1;
            const rawHandle = row.operator_handle || (row.user_email ? row.user_email.split('@')[0] : 'GUEST_SYNDICATE');
            const handle = escapeHtml(rawHandle);
            const finalBankroll = Number(row.final_bankroll ?? 0);
            const computedRoi = ((finalBankroll - STARTING_BANKROLL) / STARTING_BANKROLL) * 100;
            const roiVal = typeof row.roi_percentage === 'number' ? row.roi_percentage : computedRoi;
            const roiFormatted = `${roiVal >= 0 ? '+' : ''}${Number(roiVal).toFixed(2)}%`;
            const roiClass = roiVal >= 0 ? 'text-neon font-bold' : 'text-redAccent font-bold';
            const survived = Boolean(row.survived);

            const rankBadge = rank === 1
                ? '<span class="text-amberAccent font-black">👑 #1</span>'
                : rank === 2
                    ? '<span class="text-cyanAccent font-black">🥈 #2</span>'
                    : rank === 3
                        ? '<span class="text-purpleAccent font-black">🥉 #3</span>'
                        : `<span class="text-slate-400 font-bold">#${rank}</span>`;

            const statusBadge = survived
                ? '<span class="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest bg-neon/10 text-neon border border-neon/30">SURVIVED</span>'
                : '<span class="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest bg-redAccent/10 text-redAccent border border-redAccent/30">LIQUIDATED</span>';

            return `
                <tr class="hover:bg-white/5 transition-colors border-b border-white/5">
                    <td class="py-4 px-6 text-center">${rankBadge}</td>
                    <td class="py-4 px-6 text-white font-bold tracking-wide">${handle}</td>
                    <td class="py-4 px-6 text-right text-slate-200 font-bold">$${finalBankroll.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td class="py-4 px-6 text-right ${roiClass}">${roiFormatted}</td>
                    <td class="py-4 px-6 text-center">${statusBadge}</td>
                </tr>
            `;
        }).join('');
    } catch (err) {
        console.error('Global Ledger fetch error:', err);
        leaderboardBody.innerHTML = `
            <tr>
                <td colspan="5" class="text-center py-8 text-redAccent font-mono">
                    > LEDGER SYNC ERROR: ${escapeHtml(err.message || 'Unable to query offshore_tycoon_leaderboard')}
                </td>
            </tr>
        `;
    }
}

window.loadGlobalLeaderboard = loadGlobalLeaderboard;

// ----------------------------------------------------
// UI RENDERING & PLAYER ACTION
// ----------------------------------------------------
function renderActionConsole() {
    if (!marketBoard) return;
    marketBoard.innerHTML = '';

    const ids = Object.keys(GameState.playerLines);
    if (ids.length === 0) {
        marketBoard.innerHTML = '<div class="text-slate-600 animate-pulse">Awaiting market telemetry...</div>';
        return;
    }

    ids.forEach((id) => {
        const game = GameState.playerLines[id];
        const trueOdds = GameState.activeLines[id]?.odds ?? game.odds;
        const escrow = GameState.marketEscrow[id] || 0;
        const liab = GameState.liabilities[id] || 0;
        const banTicks = GameState.sharpBans[id] || 0;
        const isBanned = banTicks > 0;

        const playerProb = americanToImplied(game.odds);
        const trueProb = americanToImplied(trueOdds);
        const isStaleForSharps = (playerProb - trueProb) > 0.03;

        const borderClass = isBanned
            ? 'border-amberAccent'
            : isStaleForSharps
                ? 'border-redAccent'
                : 'border-neon';

        const sharpBtnHtml = isBanned
            ? `<button onclick="toggleSharpBan('${id}')" class="px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-wider bg-amberAccent/20 border border-amberAccent text-amberAccent hover:bg-amberAccent/30 transition-colors" title="Click to lift sharp limit">
                SHARPS BANNED (${banTicks}d) [-20% VOL]
               </button>`
            : `<button onclick="toggleSharpBan('${id}')" class="px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-wider bg-black/60 border border-redAccent/40 text-redAccent hover:bg-redAccent hover:text-white transition-colors" title="Temporarily block sharp syndicate attacks on this line (-20% retail volume)">
                LIMIT / BAN SHARP
               </button>`;

        const row = document.createElement('div');
        row.className = `flex flex-col gap-2.5 bg-[#111111] p-3.5 border-l-2 ${borderClass} hover:bg-[#1a1a1a] transition-colors rounded-r-lg`;

        row.innerHTML = `
            <div class="flex justify-between items-start gap-3">
                <div class="flex flex-col min-w-0">
                    <div class="flex items-center gap-2 flex-wrap">
                        <span class="text-white font-bold truncate">${escapeHtml(game.match_name)}</span>
                        ${isStaleForSharps && !isBanned ? '<span class="px-1.5 py-0.5 text-[9px] font-bold uppercase bg-redAccent/20 text-redAccent border border-redAccent/40 rounded animate-pulse shrink-0">SHARP EXPOSED</span>' : ''}
                    </div>
                    <span class="text-slate-500 text-xs truncate">${escapeHtml(game.market)} | ${escapeHtml(game.target)}</span>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    <div class="flex flex-col text-right mr-1">
                        <span class="text-slate-600 text-[10px] uppercase">True Line</span>
                        <span class="text-slate-400 text-xs" id="true-line-${id}">${formatAmericanOdds(trueOdds)}</span>
                    </div>
                    <button onclick="adjustLine('${id}', 'down')" aria-label="Decrease odds for ${escapeHtml(game.target)}" class="px-2.5 py-1 bg-slate-800 hover:bg-redAccent text-white transition-colors rounded">-</button>
                    <span class="text-neon font-bold w-14 text-center text-base" id="player-line-${id}">
                        ${formatAmericanOdds(game.odds)}
                    </span>
                    <button onclick="adjustLine('${id}', 'up')" aria-label="Increase odds for ${escapeHtml(game.target)}" class="px-2.5 py-1 bg-slate-800 hover:bg-neon hover:text-black text-white transition-colors rounded">+</button>
                </div>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/5">
                <div class="flex items-center gap-3 text-[10px] font-mono">
                    <span class="text-cyanAccent">ESCROW: $${escrow.toLocaleString()}</span>
                    <span class="text-redAccent">LIAB: $${liab.toLocaleString()}</span>
                </div>
                ${sharpBtnHtml}
            </div>
        `;
        marketBoard.appendChild(row);
    });
}

window.adjustLine = function(gameId, direction) {
    if (!GameState.playerLines[gameId]) return;
    const currentLine = GameState.playerLines[gameId].odds;
    const newLine = shiftOdds(currentLine, direction);

    GameState.playerLines[gameId].odds = newLine;
    const displayLine = formatAmericanOdds(newLine);

    const lineEl = document.getElementById(`player-line-${gameId}`);
    if (lineEl) lineEl.innerText = displayLine;
    logToTerminal(`> LINE SHIFT: [${GameState.playerLines[gameId].target}] adjusted to ${displayLine}`);
    renderActionConsole();
};

// ----------------------------------------------------
// 3. SHARP SYNDICATE DEFENSE & UPGRADES
// ----------------------------------------------------
window.toggleSharpBan = function(gameId) {
    const game = GameState.playerLines[gameId];
    if (!game) return;

    if ((GameState.sharpBans[gameId] || 0) > 0) {
        delete GameState.sharpBans[gameId];
        logToTerminal(`> 🔓 SHARP LIMIT LIFTED: [${game.target}] reopened to full market volume.`, 'text-slate-300');
    } else {
        GameState.sharpBans[gameId] = 5; // Block sharp syndicate attacks for 5 ticks/days
        logToTerminal(`> 🛡️ SHARP BAN ACTIVE: Blocked syndicate action on [${game.target}] for 5 days (-20% retail volume).`, 'text-amberAccent font-bold');
    }
    renderActionConsole();
};

window.toggleUpgradesBar = function() {
    const panel = document.getElementById('syndicate-upgrades-panel');
    const chevron = document.getElementById('upgrades-chevron');
    if (!panel) return;
    panel.classList.toggle('hidden');
    if (chevron) {
        chevron.classList.toggle('rotate-180');
    }
};

function getAvailableUpgradeBudget() {
    // Allow spending realized profits above $250k OR operational reserve from bankroll
    return Math.max(0, GameState.bankroll);
}

function updateUpgradeBarUI() {
    const netProfit = Math.max(0, GameState.bankroll - STARTING_BANKROLL);
    const profitEl = document.getElementById('ui-upgrade-profit');
    if (profitEl) {
        profitEl.innerText = `$${netProfit.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }

    const activeCountEl = document.getElementById('ui-upgrades-active-count');
    if (activeCountEl) {
        const activeCount = Object.values(GameState.upgrades).filter(Boolean).length;
        activeCountEl.innerText = `${activeCount} / 2 ACTIVE`;
    }

    Object.values(UPGRADE_CATALOG).forEach((upg) => {
        const btn = document.getElementById(`btn-upgrade-${upg.id}`);
        if (!btn) return;
        const isOwned = Boolean(GameState.upgrades[upg.id]);
        if (isOwned) {
            btn.disabled = true;
            btn.innerText = 'ACTIVE // DEPLOYED';
            btn.className = 'px-4 py-2 rounded-lg text-xs font-black uppercase tracking-widest bg-neon/20 text-neon border border-neon/40 cursor-default shrink-0';
        } else {
            const canAfford = getAvailableUpgradeBudget() >= upg.cost;
            btn.disabled = !canAfford;
            btn.innerText = `DEPLOY ($${upg.cost.toLocaleString()})`;
            btn.className = canAfford
                ? 'px-4 py-2 rounded-lg text-xs font-black uppercase tracking-widest bg-cyanAccent text-background hover:bg-white transition-colors cursor-pointer shrink-0'
                : 'px-4 py-2 rounded-lg text-xs font-black uppercase tracking-widest bg-slate-800 text-slate-500 cursor-not-allowed shrink-0';
        }
    });
}

window.purchaseUpgrade = function(upgradeId) {
    const upg = UPGRADE_CATALOG[upgradeId];
    if (!upg) return;
    if (GameState.upgrades[upgradeId]) return;

    if (GameState.bankroll < upg.cost) {
        logToTerminal(`> ❌ INSUFFICIENT FUNDS: ${upg.name} requires $${upg.cost.toLocaleString()}.`, 'text-redAccent');
        return;
    }

    GameState.bankroll -= upg.cost;
    GameState.upgrades[upgradeId] = true;
    logToTerminal(`> ⚡ SYNDICATE UPGRADE DEPLOYED: [${upg.name}] online (-$${upg.cost.toLocaleString()}).`, 'text-neon font-bold');

    if (upgradeId === 'autoLineSync') {
        runAutoLineSync();
    }

    updateLedgerUI();
    renderActionConsole();
};

function runAutoLineSync() {
    if (!GameState.upgrades.autoLineSync) return;
    let syncedCount = 0;
    Object.keys(GameState.playerLines).forEach((id) => {
        const playerOdds = parseInt(GameState.playerLines[id].odds, 10);
        const trueOdds = parseInt(GameState.activeLines[id]?.odds, 10);
        if (!isNaN(playerOdds) && !isNaN(trueOdds) && playerOdds !== trueOdds) {
            const nextOdds = stepLineTowardTrue(playerOdds, trueOdds);
            GameState.playerLines[id].odds = nextOdds;
            syncedCount++;
        }
    });
    if (syncedCount > 0) {
        logToTerminal(`> ⚙️ AUTO-LINE SYNC: Adjusted ${syncedCount} stale market(s) toward true institutional odds.`, 'text-cyanAccent');
    }
}

function decrementSharpBans() {
    Object.keys(GameState.sharpBans).forEach((id) => {
        if (GameState.sharpBans[id] > 0) {
            GameState.sharpBans[id] -= 1;
            if (GameState.sharpBans[id] <= 0) {
                delete GameState.sharpBans[id];
                const target = GameState.playerLines[id]?.target || id;
                logToTerminal(`> 🔓 SHARP BAN EXPIRED: [${target}] returned to 100% retail volume.`, 'text-slate-400');
            }
        }
    });
}

// ----------------------------------------------------
// 2. TRUE TWO-SIDED BOOKMAKING & DAILY SETTLEMENT
// ----------------------------------------------------
function bootMarketSimulation() {
    logToTerminal('> 🤖 AI Betting Syndicates Online. Two-Sided Escrow Engine Active.', 'text-yellow-500');

    // Global market ticks every 4 seconds
    marketInterval = setInterval(() => {
        // 1. Simulate institutional true-line drift on a market so lines stay dynamic
        simulateInstitutionalDrift();

        // 2. If Auto-Line Sync upgrade is active, move stale lines closer to true lines
        if (GameState.upgrades.autoLineSync) {
            runAutoLineSync();
        }

        // 3. Process Incoming Betting Action into Escrow Handle
        processIncomingBets();

        // 4. End-of-tick & 5-Day Settlement Resolution
        const isFiveDaySweep = (GameState.currentDay % 5 === 0);
        resolveActiveMarkets(isFiveDaySweep);

        // 5. Decrement temporary Sharp Ban timers
        decrementSharpBans();

        // 6. Refresh UI
        updateLedgerUI();
        renderActionConsole();

        // 7. Liquidation Check
        if (GameState.bankroll <= 0) {
            triggerLiquidation();
            return;
        }

        // 8. Endurance Mode Progression
        if (GameState.mode === 'endurance') {
            GameState.currentDay++;

            if (uiTimer) {
                uiTimer.innerText = `DAY: ${Math.min(GameState.currentDay, GameState.maxDays)} / ${GameState.maxDays}`;
            }

            if (GameState.currentDay > GameState.maxDays) {
                triggerEnduranceVictory();
            }
        }
    }, 4000);
}

function simulateInstitutionalDrift() {
    const activeIds = Object.keys(GameState.activeLines);
    if (activeIds.length === 0) return;

    const pickId = activeIds[Math.floor(Math.random() * activeIds.length)];
    const dir = Math.random() < 0.5 ? 'up' : 'down';
    const currentTrue = GameState.activeLines[pickId].odds;
    const shiftedTrue = shiftOdds(currentTrue, dir);
    GameState.activeLines[pickId].odds = shiftedTrue;
}

function processIncomingBets() {
    const activeGameIds = Object.keys(GameState.playerLines);
    if (activeGameIds.length === 0) return;

    // Process 2 incoming bet flows per tick so two-sided books build escrow across markets
    const numBets = Math.min(2, activeGameIds.length);
    for (let i = 0; i < numBets; i++) {
        const randomGameId = activeGameIds[Math.floor(Math.random() * activeGameIds.length)];
        const playerLine = GameState.playerLines[randomGameId];
        const trueLine = GameState.activeLines[randomGameId];

        const playerProb = americanToImplied(playerLine.odds);
        const trueProb = americanToImplied(trueLine.odds);
        const edge = playerProb - trueProb;

        if (edge < -0.02) {
            simulateBet(randomGameId, 'SQUARE', 600, 'text-green-400');
        } else if (edge > 0.03) {
            simulateBet(randomGameId, 'SHARP_SYNDICATE', 6500, 'text-redAccent font-bold bg-red-900/20 p-1');
        } else {
            simulateBet(randomGameId, 'RETAIL', 1200, 'text-slate-300');
        }
    }
}

function simulateBet(gameId, bettorType, baseAmount, cssClass) {
    const rawWager = Math.floor(baseAmount * (0.6 + Math.random() * 0.8));
    const targetName = GameState.playerLines[gameId]?.target || gameId;

    const result = recordEscrowWager(GameState, gameId, rawWager, bettorType);

    if (result.blocked) {
        logToTerminal(`> 🛡️ SHARP BLOCKED: Syndicate tried to hammer ${targetName}, blocked by LIMIT/BAN!`, 'text-amberAccent font-bold');
        // Still allow reduced retail flow on that market
        const fallbackRetail = recordEscrowWager(GameState, gameId, 450, 'RETAIL');
        logToTerminal(`> [RETAIL (-20% VOL)] Escrow +$${fallbackRetail.wager.toLocaleString()} (Liab +$${fallbackRetail.liabilityAdded.toLocaleString()}) on ${targetName}`, 'text-slate-400');
        return;
    }

    if (bettorType === 'SHARP_SYNDICATE') {
        GameState.sharpExploited[gameId] = true;
        logToTerminal(`🚨 EXPLOIT: Sharp action hammering ${targetName}! Escrow +$${result.wager.toLocaleString()} | Liab +$${result.liabilityAdded.toLocaleString()}`, cssClass);
    } else {
        const volTag = result.isBanned ? ' [-20% VOL]' : '';
        const vigTag = GameState.upgrades.vigBoost ? ' [+2% VIG]' : '';
        logToTerminal(`> [${bettorType}${volTag}${vigTag}] Escrow +$${result.wager.toLocaleString()} (Liab +$${result.liabilityAdded.toLocaleString()}) on ${targetName}`, cssClass);
    }

    updateLedgerUI();
}

export function resolveActiveMarkets(fullSweep = false) {
    const candidateIds = Object.keys(GameState.marketEscrow).filter(
        (id) => (GameState.marketEscrow[id] || 0) > 0
    );

    if (candidateIds.length === 0) return;

    // On a regular tick resolve 1 active market with escrow; every 5 days resolve up to all active markets with escrow
    const subset = fullSweep
        ? candidateIds
        : [candidateIds[Math.floor(Math.random() * candidateIds.length)]];

    if (fullSweep && subset.length > 0) {
        logToTerminal(`> 📊 5-DAY CLEARING HOUSE: Settling ${subset.length} active market(s)...`, 'text-cyanAccent font-bold');
    }

    subset.forEach((gameId) => {
        const trueLine = GameState.activeLines[gameId];
        const playerLine = GameState.playerLines[gameId];
        if (!trueLine || !playerLine) return;

        // Implied win probability from the true institutional line
        let trueWinProb = americanToImplied(trueLine.odds);

        // If sharp syndicates exploited a stale line, their side carries positive EV edge
        if (GameState.sharpExploited[gameId]) {
            trueWinProb = Math.min(0.82, trueWinProb + 0.08);
        }

        const bettorWins = Math.random() < trueWinProb;
        const settlement = settleMarketOutcome(GameState, gameId, bettorWins);
        delete GameState.sharpExploited[gameId];

        if (settlement.settled) {
            if (settlement.bettorWins) {
                logToTerminal(
                    `> 📉 SETTLED [${playerLine.target}]: Bettors cashed (${(trueWinProb * 100).toFixed(1)}% prob). Paid -$${settlement.liability.toLocaleString()} from bankroll.`,
                    'text-redAccent font-bold'
                );
            } else {
                logToTerminal(
                    `> 💰 SETTLED [${playerLine.target}]: House won! Absorbed +$${settlement.escrow.toLocaleString()} escrow into bankroll.`,
                    'text-neon font-bold'
                );
            }
        }
    });

    updateLedgerUI();
    renderActionConsole();
}

window.settleSlateNow = function() {
    resolveActiveMarkets(true);
};

// ----------------------------------------------------
// ENDGAME STATES & DATABASE PUSH
// ----------------------------------------------------
function triggerLiquidation() {
    clearInterval(marketInterval);
    GameState.bankroll = 0;
    updateLedgerUI();
    if (uiBankroll) {
        uiBankroll.innerText = '$0.00';
        uiBankroll.classList.replace('text-neon', 'text-redAccent');
    }

    logToTerminal('> 🚨 CRITICAL MARGIN CALL: LIQUIDITY DRAINED.', 'text-redAccent font-bold text-lg');
    logToTerminal('> ALL ACTIVE MARKETS FROZEN. SYNDICATE HAS TAKEN OVER.', 'text-redAccent');

    pushScoreToDatabase(false);

    if (typeof window.showGameOverScreen === 'function') {
        window.showGameOverScreen(false, 0);
    }
}

function triggerEnduranceVictory() {
    clearInterval(marketInterval);
    // Final clearinghouse settlement of any remaining escrow at Day 30
    resolveActiveMarkets(true);

    if (GameState.bankroll <= 0) {
        triggerLiquidation();
        return;
    }

    logToTerminal('> 🏆 ENDURANCE PROTOCOL COMPLETE. 30 DAYS SURVIVED.', 'text-cyan-400 font-bold text-lg');

    pushScoreToDatabase(true);

    if (typeof window.showGameOverScreen === 'function') {
        window.showGameOverScreen(true, GameState.bankroll);
    }
}

async function pushScoreToDatabase(survived) {
    if (GameState.mode !== 'endurance') return;

    logToTerminal('> Syncing ledger to Terminal Mainframe...', 'text-slate-500');

    const finalROI = ((GameState.bankroll - STARTING_BANKROLL) / STARTING_BANKROLL) * 100;
    const totalLiab = getTotalLiability();

    const { data: { session } } = await supabase.auth.getSession();
    const userEmail = session ? session.user.email : 'guest@terminalsoftware.online';

    const payload = {
        user_email: userEmail,
        operator_handle: session ? userEmail.split('@')[0] : 'GUEST_SYNDICATE',
        final_bankroll: Math.round(GameState.bankroll),
        total_liability: Math.round(totalLiab),
        roi_percentage: parseFloat(finalROI.toFixed(2)),
        survived: survived
    };

    const { error } = await supabase
        .from('offshore_tycoon_leaderboard')
        .insert([payload]);

    if (error) {
        logToTerminal(`> ❌ ERROR SYNCING SCORE: ${error.message}`, 'text-redAccent');
    } else {
        logToTerminal('> ✅ SCORE COMMITTED TO GLOBAL LEDGER.', 'text-neon font-bold');
    }
}

// ----------------------------------------------------
// INITIALIZATION & SUPABASE PIPELINE
// ----------------------------------------------------
function handleMarketMovement(newRow) {
    if (!newRow || !newRow.id) return;

    GameState.activeLines[newRow.id] = newRow;
    if (!GameState.playerLines[newRow.id]) {
        GameState.playerLines[newRow.id] = { ...newRow };
    }
    logToTerminal(`> MARKET SHIFT: ${newRow.match_name} true line moved to ${formatAmericanOdds(newRow.odds)}`, 'text-cyan-400');

    if (GameState.upgrades.autoLineSync) {
        runAutoLineSync();
    }
    renderActionConsole();
}

window.abortGameEngine = function() {
    if (marketInterval) clearInterval(marketInterval);
    if (realtimeChannel) {
        supabase.removeChannel(realtimeChannel);
        realtimeChannel = null;
    }
    logToTerminal('> SYSTEM ABORT: Live feed severed.', 'text-yellow-500');
};

window.bootEngine = async function(selectedMode) {
    if (marketInterval) clearInterval(marketInterval);

    // Reset State
    GameState.mode = selectedMode;
    GameState.currentDay = 1;
    GameState.bankroll = STARTING_BANKROLL;
    GameState.escrowHandle = 0;
    GameState.marketEscrow = {};
    GameState.activeLines = {};
    GameState.playerLines = {};
    GameState.liabilities = {};
    GameState.sharpBans = {};
    GameState.sharpExploited = {};
    GameState.upgrades = {
        autoLineSync: false,
        vigBoost: false
    };

    if (uiBankroll) {
        uiBankroll.classList.remove('text-redAccent');
        uiBankroll.classList.add('text-neon');
    }
    if (uiTimer) uiTimer.innerText = `DAY: 1 / ${GameState.maxDays}`;
    if (terminalLog) terminalLog.innerHTML = '';

    updateLedgerUI();
    logToTerminal(`> Booting Market Simulator // MODE: ${selectedMode.toUpperCase()}`, 'text-neon');

    // 1. Fetch initial active slate from Supabase (with fallback to recent ev_live_data rows if none are marked 'active')
    let slate = [];
    const { data, error } = await supabase
        .from('ev_live_data')
        .select('*')
        .eq('status', 'active')
        .limit(10);

    if (error) {
        logToTerminal(`> TELEMETRY NOTICE: ${error.message} — activating institutional backup feed.`, 'text-amberAccent');
    } else if (data && data.length > 0) {
        slate = data;
    } else {
        const { data: recentData } = await supabase
            .from('ev_live_data')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(8);
        if (recentData && recentData.length > 0) {
            slate = recentData;
        }
    }

    if (slate.length === 0) {
        slate = FALLBACK_INSTITUTIONAL_SLATE;
    }

    logToTerminal(`> Pulled ${slate.length} live market lines into the matrix.`);

    slate.forEach((game) => {
        const parsedOdds = parseInt(game.odds, 10);
        const normalizedGame = {
            ...game,
            odds: isNaN(parsedOdds) ? -110 : parsedOdds
        };
        GameState.activeLines[game.id] = { ...normalizedGame };
        GameState.playerLines[game.id] = { ...normalizedGame };
        GameState.marketEscrow[game.id] = 0;
        GameState.liabilities[game.id] = 0;
    });

    renderActionConsole();
    updateLedgerUI();

    if (statusText) {
        statusText.innerText = '[ PIPELINE SECURE: REALTIME TELEMETRY ACTIVE ]';
        statusText.className = 'text-neon font-bold text-sm font-mono';
    }

    // Start the simulation loop immediately so gameplay never stalls waiting for websocket handshake
    bootMarketSimulation();

    // 2. Establish Realtime Feed for external line updates
    realtimeChannel = supabase.channel('public:ev_live_data')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'ev_live_data' }, (payload) => handleMarketMovement(payload.new))
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'ev_live_data' }, (payload) => handleMarketMovement(payload.new))
        .subscribe((status) => {
            if (status === 'SUBSCRIBED') {
                logToTerminal('> WebSocket connected. Realtime market stream synchronized.', 'text-neon');
            }
        });
};
