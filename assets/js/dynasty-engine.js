// /assets/js/dynasty-engine.js
// Terminal Software - Unified Sports Dynasty Simulator Engine (All 5 Sports: Gridiron, Hardwood, Baseball, Hockey, NASCAR)
// Pure Vanilla JS · Zero External Dependencies · GitHub Pages + Tailwind CDN + Supabase v2 Compatible

(function (global) {
    'use strict';

    const KNOWN_MANUFACTURERS = [
        'chevrolet', 'chevy', 'ford', 'toyota', 'dodge', 'pontiac', 'plymouth', 'buick', 'oldsmobile', 'hudson', 'mercury'
    ];

    function normalizeManufacturerName(raw) {
        if (!raw) return '';
        const lower = String(raw).toLowerCase().trim();
        if (lower === 'chevy' || lower === 'chevrolet') return 'Chevrolet';
        return lower.charAt(0).toUpperCase() + lower.slice(1);
    }

    function detectManufacturerInString(str) {
        if (!str || typeof str !== 'string') return '';
        const tokens = str.replace(/[()[\],./-]/g, ' ').split(/\s+/);
        for (let i = 0; i < tokens.length; i++) {
            const lower = tokens[i].toLowerCase();
            if (KNOWN_MANUFACTURERS.indexOf(lower) !== -1) {
                return normalizeManufacturerName(lower);
            }
        }
        return '';
    }

    // --- 1. IP PROTECTION MASK & TEAM KEY PARSER ---
    // Strips the mascot (last word) from the database string so team names render as Year + City only
    function stripMascot(fullName) {
        if (!fullName || typeof fullName !== 'string') return 'UNKNOWN';
        const parts = fullName.trim().split(/\s+/);
        if (parts.length > 2) {
            parts.pop();
            return parts.join(' ');
        }
        return fullName.trim();
    }

    // Parses keys like "1996 Chicago Bulls", "1998 New York Yankees", or "1998 Hendrick Chevrolet"
    function parseTeamKey(fullKey) {
        if (!fullKey || typeof fullKey !== 'string') {
            return {
                year: '----',
                yearNum: 0,
                city: 'UNKNOWN',
                manufacturer: '',
                decade: 0,
                decadeLabel: '',
                maskedName: 'UNKNOWN',
                fullKey: ''
            };
        }
        const maskedName = stripMascot(fullKey);
        const parts = maskedName.split(/\s+/);
        const firstToken = parts[0] || '';
        const isYear = /^\d{4}$/.test(firstToken);
        const year = isYear ? firstToken : '----';
        const city = isYear ? (parts.slice(1).join(' ') || maskedName) : maskedName;
        const yearNum = isYear ? parseInt(year, 10) : 0;
        const decade = isYear ? Math.floor(yearNum / 10) * 10 : 0;
        const decadeLabel = decade > 0 ? (decade + 's') : '';
        const manufacturer = detectManufacturerInString(fullKey) || city;

        return {
            year: year,
            yearNum: yearNum,
            city: city,
            manufacturer: manufacturer,
            decade: decade,
            decadeLabel: decadeLabel,
            maskedName: maskedName,
            fullKey: fullKey
        };
    }

    function buildParsedTeamIndex(teamKeys) {
        return (teamKeys || []).map(parseTeamKey);
    }

    // Smart Fallback Logic for Respin Year (keeps current city locked if multi-year exists; otherwise nearest available year)
    function pickRespinYearKey(currentKey, parsedTeams, rngFn) {
        if (!Array.isArray(parsedTeams) || parsedTeams.length === 0) return currentKey;
        const rand = typeof rngFn === 'function' ? rngFn : Math.random;
        const current = parseTeamKey(currentKey);

        // 1. Same city, different year/fullKey
        const sameCityDifferentYear = parsedTeams.filter(function (t) {
            return t.city.toLowerCase() === current.city.toLowerCase() && t.fullKey !== current.fullKey;
        });

        if (sameCityDifferentYear.length > 0) {
            const idx = Math.floor(rand() * sameCityDifferentYear.length);
            return sameCityDifferentYear[idx].fullKey;
        }

        // 2. Fallback if this city only has 1 year in the JSON: pick nearest available year from another team
        const otherTeams = parsedTeams.filter(function (t) {
            return t.fullKey !== current.fullKey && t.year !== current.year;
        });
        if (otherTeams.length === 0) return currentKey;

        otherTeams.sort(function (a, b) {
            return Math.abs(a.yearNum - current.yearNum) - Math.abs(b.yearNum - current.yearNum);
        });
        const minDiff = Math.abs(otherTeams[0].yearNum - current.yearNum);
        const nearestPool = otherTeams.filter(function (t) {
            return Math.abs(t.yearNum - current.yearNum) === minDiff;
        });
        return nearestPool[Math.floor(rand() * nearestPool.length)].fullKey;
    }

    // Smart Fallback Logic for Respin Team/City (keeps current year locked; falls back to same decade, then any different city)
    function pickRespinCityKey(currentKey, parsedTeams, rngFn) {
        if (!Array.isArray(parsedTeams) || parsedTeams.length === 0) return currentKey;
        const rand = typeof rngFn === 'function' ? rngFn : Math.random;
        const current = parseTeamKey(currentKey);

        // 1. Exact same year, different city
        const sameYearDifferentCity = parsedTeams.filter(function (t) {
            return t.year === current.year && t.city.toLowerCase() !== current.city.toLowerCase();
        });
        if (sameYearDifferentCity.length > 0) {
            return sameYearDifferentCity[Math.floor(rand() * sameYearDifferentCity.length)].fullKey;
        }

        // 2. Same decade, different city
        const sameDecadeDifferentCity = parsedTeams.filter(function (t) {
            return t.decade === current.decade && t.city.toLowerCase() !== current.city.toLowerCase();
        });
        if (sameDecadeDifferentCity.length > 0) {
            return sameDecadeDifferentCity[Math.floor(rand() * sameDecadeDifferentCity.length)].fullKey;
        }

        // 3. Any different city
        const anyDifferentCity = parsedTeams.filter(function (t) {
            return t.city.toLowerCase() !== current.city.toLowerCase();
        });
        if (anyDifferentCity.length > 0) {
            return anyDifferentCity[Math.floor(rand() * anyDifferentCity.length)].fullKey;
        }

        return currentKey;
    }

    function countYearsForCity(city, parsedTeams) {
        if (!city || !Array.isArray(parsedTeams)) return 0;
        const target = city.toLowerCase();
        return parsedTeams.filter(function (t) {
            return t.city.toLowerCase() === target;
        }).length;
    }

    // --- 2. FLEX / DUPLICATE POSITION MAPPING & FILTER PILLS (ALL 5 SPORTS) ---
    const DEFAULT_FLEX_MAP = {
        WR: ['WR1', 'WR2'],
        WR1: ['WR1', 'WR2'],
        WR2: ['WR1', 'WR2'],
        OF: ['OF1', 'OF2'],
        OF1: ['OF1', 'OF2'],
        OF2: ['OF1', 'OF2'],
        D: ['D1', 'D2'],
        D1: ['D1', 'D2'],
        D2: ['D1', 'D2']
    };

    function getEligibleSlots(position, config) {
        if (config && config.positionMap && Array.isArray(config.positionMap[position])) {
            return config.positionMap[position];
        }
        if (DEFAULT_FLEX_MAP[position]) {
            return DEFAULT_FLEX_MAP[position];
        }
        return [position];
    }

    function isPositionAvailableInRoster(position, roster, config) {
        const eligibleSlots = getEligibleSlots(position, config);
        return eligibleSlots.some(function (slot) {
            return Object.prototype.hasOwnProperty.call(roster, slot) && roster[slot] === null;
        });
    }

    function resolveSlotForPosition(position, roster, config) {
        const eligibleSlots = getEligibleSlots(position, config);
        for (let i = 0; i < eligibleSlots.length; i++) {
            const slot = eligibleSlots[i];
            if (Object.prototype.hasOwnProperty.call(roster, slot) && roster[slot] === null) {
                return slot;
            }
        }
        return null;
    }

    function normalizeFilterPosition(playerPosition, config) {
        if (!playerPosition) return '';
        if (config && config.filterGroupMap && config.filterGroupMap[playerPosition]) {
            return config.filterGroupMap[playerPosition];
        }
        if (playerPosition === 'WR1' || playerPosition === 'WR2') return 'WR';
        if (playerPosition === 'OF1' || playerPosition === 'OF2') return 'OF';
        if (playerPosition === 'D1' || playerPosition === 'D2') return 'D';
        return playerPosition;
    }

    function positionMatchesFilter(playerPosition, activeFilter, config) {
        if (!activeFilter || activeFilter === 'ALL') return true;
        if (playerPosition === activeFilter) return true;
        return normalizeFilterPosition(playerPosition, config) === activeFilter;
    }

    function compactPlayerName(fullName) {
        if (!fullName || typeof fullName !== 'string') return 'EMPTY';
        const trimmed = fullName.trim();
        if (trimmed.length <= 13) return trimmed;
        const parts = trimmed.split(/\s+/);
        if (parts.length >= 2) {
            const firstInitial = parts[0].charAt(0).toUpperCase();
            const lastName = parts.slice(1).join(' ');
            const candidate = firstInitial + '. ' + lastName;
            return candidate.length <= 15 ? candidate : lastName.substring(0, 14);
        }
        return trimmed.substring(0, 13);
    }

    function normalizeSportId(sportId) {
        const raw = String(sportId || 'gridiron').toLowerCase();
        if (raw === 'diamond') return 'baseball';
        if (raw === 'rink') return 'hockey';
        if (raw === 'apex') return 'nascar';
        return raw;
    }

    function getTotalGamesFromConfig(config) {
        if (!config) return 17;
        if (typeof config.seasonGames === 'number') return config.seasonGames;
        if (typeof config.totalGames === 'number') return config.totalGames;
        return 17;
    }

    function getExponentFromConfig(config) {
        if (!config) return 2.0;
        if (typeof config.curveExponent === 'number') return config.curveExponent;
        if (typeof config.exponent === 'number') return config.exponent;
        return 2.0;
    }

    // --- 3. SALARY CAP ENGINE ---
    function isSalaryCapMode(mode) {
        return mode === 'cap' || mode === 'cap_normal' || mode === 'cap_hard';
    }

    function getDefaultSalarySettings(sportId) {
        const normSport = normalizeSportId(sportId);
        if (normSport === 'hardwood') return { minSalary: 1, maxSalary: 30, maxStatRef: 18.5, normalCap: 95, hardCap: 75 };
        if (normSport === 'baseball') return { minSalary: 1, maxSalary: 35, maxStatRef: 10.5, normalCap: 110, hardCap: 85 };
        if (normSport === 'hockey')   return { minSalary: 1, maxSalary: 22, maxStatRef: 14.5, normalCap: 88, hardCap: 70 };
        if (normSport === 'nascar')   return { minSalary: 1, maxSalary: 20, maxStatRef: 98.0, normalCap: 60, hardCap: 45 };
        return { minSalary: 1, maxSalary: 25, maxStatRef: 22.0, normalCap: 85, hardCap: 68 };
    }

    function getSalaryCapLimit(mode, config) {
        const defaults = getDefaultSalarySettings(config && config.sportId);
        const sc = (config && config.salaryConfig) || {};
        if (mode === 'cap_hard') {
            if (typeof sc.hardCap === 'number') return sc.hardCap;
            if (config && typeof config.hardCap === 'number') return config.hardCap;
            return defaults.hardCap;
        }
        if (typeof sc.normalCap === 'number') return sc.normalCap;
        if (config && typeof config.normalCap === 'number') return config.normalCap;
        return defaults.normalCap;
    }

    function calculatePlayerSalary(playerOrStat, config) {
        const statKey = (config && config.statKey) || 'av_score';
        const rawStat = (playerOrStat && typeof playerOrStat === 'object')
            ? Number(playerOrStat[statKey] || 0)
            : Number(playerOrStat || 0);

        const defaults = getDefaultSalarySettings(config && config.sportId);
        const sc = (config && config.salaryConfig) || {};
        const minSalary = typeof sc.minSalary === 'number' ? sc.minSalary : defaults.minSalary;
        const maxSalary = typeof sc.maxSalary === 'number' ? sc.maxSalary : defaults.maxSalary;
        const maxStatRef = typeof sc.maxStatRef === 'number' ? sc.maxStatRef : defaults.maxStatRef;

        const ratio = Math.max(0, Math.min(1, rawStat / maxStatRef));
        const scaled = Math.round(minSalary + ratio * (maxSalary - minSalary));
        return Math.max(minSalary, Math.min(maxSalary, scaled));
    }

    function calculateCapStatus(roster, mode, config) {
        const slots = (config && config.slots) || Object.keys(roster);
        const defaults = getDefaultSalarySettings(config && config.sportId);
        const sc = (config && config.salaryConfig) || {};
        const minSalary = typeof sc.minSalary === 'number' ? sc.minSalary : defaults.minSalary;
        const totalCap = getSalaryCapLimit(mode, config);

        let spent = 0;
        let filledCount = 0;

        slots.forEach(function (slot) {
            const p = roster[slot];
            if (p) {
                const sal = typeof p.draftedSalary === 'number'
                    ? p.draftedSalary
                    : calculatePlayerSalary(p, config);
                spent += sal;
                filledCount++;
            }
        });

        const remaining = Math.max(0, totalCap - spent);
        const openSlots = Math.max(0, slots.length - filledCount);
        const reservedForFutureSlots = openSlots > 1 ? (openSlots - 1) * minSalary : 0;
        const maxAffordableForNextPick = Math.max(minSalary, remaining - reservedForFutureSlots);

        return {
            totalCap: totalCap,
            spent: spent,
            remaining: remaining,
            openSlots: openSlots,
            maxAffordableForNextPick: maxAffordableForNextPick
        };
    }

    // --- 4. NEON CHEMISTRY LINKS (CITY / MANUFACTURER & DECADE) ---
    function extractPlayerOrigin(player) {
        if (!player || typeof player !== 'object') {
            return { city: '', manufacturer: '', decade: 0, decadeLabel: '', year: '' };
        }
        const parsedFromKey = player.teamKey ? parseTeamKey(player.teamKey) : null;
        const city = player.city
            ? String(player.city).trim()
            : (parsedFromKey && parsedFromKey.city !== 'UNKNOWN' ? parsedFromKey.city : '');
        const manufacturer = player.manufacturer
            ? normalizeManufacturerName(player.manufacturer)
            : (parsedFromKey ? parsedFromKey.manufacturer : (detectManufacturerInString(city) || city));
        const decade = Number(player.decade) || (parsedFromKey ? parsedFromKey.decade : 0);
        const decadeLabel = player.decadeLabel || (decade > 0 ? (decade + 's') : '');
        const year = player.year || (parsedFromKey ? parsedFromKey.year : '');

        return {
            city: city,
            manufacturer: manufacturer,
            decade: decade,
            decadeLabel: decadeLabel,
            year: year
        };
    }

    function usesManufacturerChemistry(config) {
        if (!config) return false;
        if (normalizeSportId(config.sportId) === 'nascar') return true;
        if (config.chemistryLabels && config.chemistryLabels.mode === 'manufacturer') return true;
        if (config.chemistryLabels && typeof config.chemistryLabels.primary === 'string' &&
            config.chemistryLabels.primary.toLowerCase().indexOf('manufacturer') !== -1) {
            return true;
        }
        return false;
    }

    function calculateRosterChemistry(roster, config) {
        const slots = (config && config.slots) || Object.keys(roster);
        const isMfgMode = usesManufacturerChemistry(config);
        const links = [];
        let totalBonus = 0;
        let cityLinksCount = 0;
        let decadeLinksCount = 0;

        for (let i = 0; i < slots.length; i++) {
            const slotA = slots[i];
            const playerA = roster[slotA];
            if (!playerA) continue;
            const originA = extractPlayerOrigin(playerA);

            for (let j = i + 1; j < slots.length; j++) {
                const slotB = slots[j];
                const playerB = roster[slotB];
                if (!playerB) continue;
                const originB = extractPlayerOrigin(playerB);

                const primaryValA = isMfgMode ? (originA.manufacturer || originA.city) : originA.city;
                const primaryValB = isMfgMode ? (originB.manufacturer || originB.city) : originB.city;

                const samePrimary = Boolean(
                    primaryValA &&
                    primaryValB &&
                    primaryValA !== 'UNKNOWN' &&
                    primaryValA.toLowerCase() === primaryValB.toLowerCase()
                );
                const sameDecade = Boolean(
                    originA.decade > 0 &&
                    originB.decade > 0 &&
                    originA.decade === originB.decade
                );

                if (samePrimary) {
                    totalBonus += 2;
                    cityLinksCount++;
                    links.push({
                        fromSlot: slotA,
                        toSlot: slotB,
                        type: isMfgMode ? 'manufacturer' : 'city',
                        bonus: 2,
                        color: '#06b6d4',
                        label: primaryValA.toUpperCase() + ' (+2)'
                    });
                } else if (sameDecade) {
                    totalBonus += 1;
                    decadeLinksCount++;
                    links.push({
                        fromSlot: slotA,
                        toSlot: slotB,
                        type: 'decade',
                        bonus: 1,
                        color: '#f59e0b',
                        label: originA.decadeLabel + ' (+1)'
                    });
                }
            }
        }

        // Convert chemistry points into a balanced score multiplier/bonus
        const maxExpectedScore = (config && config.maxExpectedScore) || 19.5;
        const perPointScoreBoost = maxExpectedScore * 0.012; // +1.2% of maxExpectedScore per chem point
        const scoreBoost = Math.min(maxExpectedScore * 0.15, totalBonus * perPointScoreBoost);

        return {
            totalBonus: totalBonus,
            cityLinksCount: cityLinksCount,
            manufacturerLinksCount: isMfgMode ? cityLinksCount : 0,
            decadeLinksCount: decadeLinksCount,
            links: links,
            scoreBoost: scoreBoost
        };
    }

    // --- 5. CONFIG-DRIVEN SCORING & LIVE PACE PROJECTION ---
    function formatSeasonRecord(wins, losses, config) {
        if (config && config.seasonUnit && config.seasonUnitFormat === 'unit') {
            return wins + ' ' + config.seasonUnit;
        }
        return wins + '-' + losses;
    }

    function calculateRosterScore(roster, config) {
        const slots = (config && config.slots) || Object.keys(roster);
        const statKey = (config && config.statKey) || 'av_score';
        const weights = (config && config.weights) || null;

        let totalScore = 0;
        let filledWeightSum = 0;
        let totalWeightSum = 0;
        let filledCount = 0;

        for (let i = 0; i < slots.length; i++) {
            const slot = slots[i];
            const slotWeight = weights && typeof weights[slot] === 'number' ? weights[slot] : 1;
            totalWeightSum += slotWeight;

            const player = roster[slot];
            if (player && typeof player[statKey] === 'number') {
                totalScore += player[statKey] * slotWeight;
                filledWeightSum += slotWeight;
                filledCount++;
            }
        }

        const chem = calculateRosterChemistry(roster, config);
        const baseProjectedFullScore = filledWeightSum > 0
            ? (totalScore / filledWeightSum) * totalWeightSum
            : 0;
        const projectedFullScore = filledCount > 0 ? (baseProjectedFullScore + chem.scoreBoost) : 0;

        return {
            rawScore: totalScore,
            chemistryBonus: chem.totalBonus,
            chemistryScoreBoost: chem.scoreBoost,
            totalScore: totalScore + chem.scoreBoost,
            projectedFullScore: projectedFullScore,
            filledCount: filledCount,
            totalSlots: slots.length,
            isFull: filledCount === slots.length
        };
    }

    function calculateProjectedRecord(roster, config, activeMode) {
        const iqModeKey = (config && config.iqModeKey) || 'gridironiq';
        if (activeMode === iqModeKey) {
            return { formatted: '-- / --', wins: null, losses: null, isMasked: true };
        }

        const scoreStats = calculateRosterScore(roster, config);
        if (scoreStats.filledCount === 0) {
            return { formatted: '-- / --', wins: null, losses: null, isMasked: false };
        }

        const maxExpectedScore = (config && config.maxExpectedScore) || 19.5;
        const exponent = getExponentFromConfig(config);
        const totalGames = getTotalGamesFromConfig(config);

        let winRatio = scoreStats.projectedFullScore / maxExpectedScore;
        if (winRatio > 1) winRatio = 1;
        if (winRatio < 0) winRatio = 0;

        const winPercentage = Math.pow(winRatio, exponent);
        const wins = Math.max(0, Math.min(totalGames, Math.round(winPercentage * totalGames)));
        const losses = totalGames - wins;

        return {
            formatted: formatSeasonRecord(wins, losses, config),
            unitSummary: (config && config.seasonUnit) ? (wins + ' ' + config.seasonUnit) : (wins + '-' + losses),
            wins: wins,
            losses: losses,
            projectedFullScore: scoreStats.projectedFullScore,
            chemistryBonus: scoreStats.chemistryBonus,
            isMasked: false
        };
    }

    function simulateSeasonOutcome(totalScore, config, rngValue, rngDeltaValue) {
        const maxExpectedScore = (config && config.maxExpectedScore) || 19.5;
        const exponent = getExponentFromConfig(config);
        const totalGames = getTotalGamesFromConfig(config);
        const varianceThreshold = (config && config.variance && typeof config.variance.threshold === 'number')
            ? config.variance.threshold
            : 0.85;
        const varianceMaxDelta = (config && config.variance && typeof config.variance.maxDelta === 'number')
            ? config.variance.maxDelta
            : (totalGames >= 150 ? 5 : (totalGames >= 70 ? 4 : (totalGames >= 30 ? 2 : 1)));

        let winRatio = totalScore / maxExpectedScore;
        if (winRatio > 1) winRatio = 1;
        if (winRatio < 0) winRatio = 0;

        const winPercentage = Math.pow(winRatio, exponent);
        let wins = Math.round(winPercentage * totalGames);

        const rng = typeof rngValue === 'number' ? rngValue : Math.random();
        const deltaRng = typeof rngDeltaValue === 'number' ? rngDeltaValue : Math.random();
        const delta = varianceMaxDelta > 1 ? Math.floor(deltaRng * varianceMaxDelta + 1) : 1;

        if (rng > varianceThreshold && wins < totalGames) {
            wins += delta;
        } else if (rng < (1 - varianceThreshold) && wins > 0) {
            wins -= delta;
        }

        if (wins > totalGames) wins = totalGames;
        if (wins < 0) wins = 0;

        return {
            wins: wins,
            losses: totalGames - wins,
            formatted: formatSeasonRecord(wins, totalGames - wins, config),
            unitSummary: (config && config.seasonUnit) ? (wins + ' ' + config.seasonUnit) : (wins + '-' + (totalGames - wins))
        };
    }

    function resolveTierForWins(wins, config) {
        const tiers = (config && Array.isArray(config.tiers) && config.tiers.length > 0)
            ? config.tiers
            : [
                { minWins: 17, code: 'S', label: 'INVINCIBLE LEGEND', message: 'PERFECT SEASON ACHIEVED', color: 'neon', glow: true },
                { minWins: 13, code: 'A', label: 'DYNASTY', message: 'ELITE CHAMPIONSHIP CONTENDER', color: 'amberAccent', glow: false },
                { minWins: 9, code: 'C', label: 'WILDCARD', message: 'PLAYOFF BUBBLE SQUAD', color: 'cyanAccent', glow: false },
                { minWins: 0, code: 'F', label: 'BUST', message: 'FRONT OFFICE FIRED', color: 'redAccent', glow: false }
            ];

        for (let i = 0; i < tiers.length; i++) {
            if (wins >= tiers[i].minWins) {
                return tiers[i];
            }
        }
        return tiers[tiers.length - 1];
    }

    // --- 6. POST-GAME SCOUTING REPORT GENERATOR ---
    function generateScoutingReport(roster, config) {
        const slots = (config && config.slots) || Object.keys(roster);
        const statKey = (config && config.statKey) || 'av_score';
        const statLabel = (config && config.statLabel) || 'AV';
        const scoutingLabels = (config && config.scoutingLabels) || {};
        const strengthMap = scoutingLabels.strengths || {};
        const weaknessMap = scoutingLabels.weaknesses || {};

        let bestSlot = null;
        let bestPlayer = null;
        let bestStat = -Infinity;

        let worstSlot = null;
        let worstPlayer = null;
        let worstStat = Infinity;

        slots.forEach(function (slot) {
            const p = roster[slot];
            if (!p || typeof p[statKey] !== 'number') return;
            const val = p[statKey];
            if (val > bestStat) {
                bestStat = val;
                bestSlot = slot;
                bestPlayer = p;
            }
            if (val < worstStat) {
                worstStat = val;
                worstSlot = slot;
                worstPlayer = p;
            }
        });

        const strengthTitle = (bestSlot && strengthMap[bestSlot])
            ? strengthMap[bestSlot]
            : ('Elite ' + (bestSlot || 'Core') + ' Production');
        const weaknessTitle = (worstSlot && weaknessMap[worstSlot])
            ? weaknessMap[worstSlot]
            : ('Vulnerable ' + (worstSlot || 'Depth') + ' Output');

        const strengthDetail = bestPlayer
            ? (bestPlayer.name + ' (' + bestSlot + ' · ' + statLabel + ' ' + bestStat + ')')
            : 'Balanced lineup execution';
        const weaknessDetail = worstPlayer
            ? (worstPlayer.name + ' (' + worstSlot + ' · ' + statLabel + ' ' + worstStat + ')')
            : 'No glaring roster holes';

        return {
            strengthSlot: bestSlot,
            strengthTitle: strengthTitle,
            strengthDetail: strengthDetail,
            strengthStat: bestStat === -Infinity ? 0 : bestStat,
            weaknessSlot: worstSlot,
            weaknessTitle: weaknessTitle,
            weaknessDetail: weaknessDetail,
            weaknessStat: worstStat === Infinity ? 0 : worstStat
        };
    }

    // --- 7. PERSONAL BEST TRACKER (LOCALSTORAGE) ---
    function normalizeBestModeKey(mode) {
        if (isSalaryCapMode(mode)) return 'cap';
        return mode || 'classic';
    }

    function getPersonalBestKey(sportId, mode) {
        return 'terminal_best_' + (sportId || 'gridiron') + '_' + normalizeBestModeKey(mode);
    }

    function readPersonalBest(sportId, mode, storage) {
        const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
        if (!store) return null;
        try {
            const raw = store.getItem(getPersonalBestKey(sportId, mode));
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed.wins === 'number' && typeof parsed.losses === 'number') {
                return parsed;
            }
        } catch (e) {
            // ignore corrupted storage
        }
        return null;
    }

    function savePersonalBestIfHigher(sportId, mode, wins, losses, totalScore, storage) {
        const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
        if (!store || mode === 'duel') return null;
        const current = readPersonalBest(sportId, mode, store);
        const isBetter = !current || wins > current.wins || (wins === current.wins && totalScore > (current.totalScore || 0));
        if (isBetter) {
            const record = {
                wins: wins,
                losses: losses,
                totalScore: totalScore,
                mode: mode,
                updatedAt: new Date().toISOString()
            };
            try {
                store.setItem(getPersonalBestKey(sportId, mode), JSON.stringify(record));
            } catch (e) {
                // ignore quota errors
            }
            return record;
        }
        return current;
    }

    function buildLeaderboardPayload(sessionUser, activeMode, wins, losses, totalScore, config) {
        const opHandle = (sessionUser && sessionUser.user_metadata && sessionUser.user_metadata.operator_handle)
            ? sessionUser.user_metadata.operator_handle
            : null;

        const precision = (config && typeof config.statPrecision === 'number') ? config.statPrecision : 0;
        const factor = Math.pow(10, precision);
        const safeStat = isNaN(totalScore) ? 0 : Math.round(totalScore * factor) / factor;
        const dbStatColumn = (config && config.dbStatColumn) || 'total_av';

        const payload = {
            user_email: sessionUser ? sessionUser.email : null,
            operator_handle: opHandle,
            mode: activeMode,
            wins: wins,
            losses: losses
        };
        payload[dbStatColumn] = safeStat;
        return payload;
    }

    // --- 8. INTERACTIVE SVG TACTICAL FORMATIONS FOR ALL 5 SPORTS + NEON CHEMISTRY LINKS ---
    function getFormationCoordinates(sportId) {
        const normSport = normalizeSportId(sportId);
        if (normSport === 'hardwood') {
            return {
                PG: { left: '50%', top: '20%', x: 200, y: 64,  label: 'POINT GUARD' },
                SG: { left: '81%', top: '39%', x: 324, y: 125, label: 'SHOOTING GUARD' },
                SF: { left: '19%', top: '41%', x: 76,  y: 131, label: 'SMALL FORWARD' },
                PF: { left: '29%', top: '74%', x: 116, y: 237, label: 'POWER FORWARD' },
                C:  { left: '71%', top: '74%', x: 284, y: 237, label: 'CENTER' }
            };
        }
        if (normSport === 'baseball') {
            return {
                OF1: { left: '23%', top: '21%', x: 92,  y: 67,  label: 'OUTFIELD 1 (LF/CF)' },
                OF2: { left: '77%', top: '21%', x: 308, y: 67,  label: 'OUTFIELD 2 (RF/CF)' },
                INF: { left: '50%', top: '37%', x: 200, y: 118, label: 'ALL-STAR INFIELDER' },
                SP:  { left: '34%', top: '61%', x: 136, y: 195, label: 'STARTING PITCHER (ACE)' },
                RP:  { left: '76%', top: '61%', x: 304, y: 195, label: 'RELIEF / CLOSER (BULLPEN)' },
                C:   { left: '50%', top: '84%', x: 200, y: 269, label: 'CATCHER' }
            };
        }
        if (normSport === 'hockey') {
            return {
                LW: { left: '21%', top: '24%', x: 84,  y: 77,  label: 'LEFT WING' },
                C:  { left: '50%', top: '19%', x: 200, y: 61,  label: 'CENTER' },
                RW: { left: '79%', top: '24%', x: 316, y: 77,  label: 'RIGHT WING' },
                D1: { left: '29%', top: '54%', x: 116, y: 173, label: 'LEFT DEFENSEMAN' },
                D2: { left: '71%', top: '54%', x: 284, y: 173, label: 'RIGHT DEFENSEMAN' },
                G:  { left: '50%', top: '82%', x: 200, y: 262, label: 'GOALTENDER' }
            };
        }
        if (normSport === 'nascar') {
            return {
                LEAD: { left: '28%', top: '28%', x: 112, y: 90,  label: 'LEAD FRANCHISE CAR' },
                NO2:  { left: '72%', top: '28%', x: 288, y: 90,  label: 'NO. 2 TEAM CAR' },
                NO3:  { left: '28%', top: '72%', x: 112, y: 230, label: 'NO. 3 TEAM CAR' },
                CREW: { left: '72%', top: '72%', x: 288, y: 230, label: 'CREW CHIEF & PIT CREW' }
            };
        }
        return {
            DST: { left: '50%', top: '14%', x: 200, y: 45,  label: 'DEFENSE / ST' },
            WR1: { left: '16%', top: '38%', x: 64,  y: 122, label: 'WIDE RECEIVER 1' },
            TE:  { left: '70%', top: '42%', x: 280, y: 134, label: 'TIGHT END' },
            WR2: { left: '84%', top: '34%', x: 336, y: 109, label: 'WIDE RECEIVER 2' },
            QB:  { left: '50%', top: '57%', x: 200, y: 182, label: 'QUARTERBACK' },
            RB:  { left: '50%', top: '81%', x: 200, y: 259, label: 'RUNNING BACK' }
        };
    }

    function renderChemistrySvgLinks(links, coords) {
        if (!Array.isArray(links) || links.length === 0) return '';
        let svgLines = '<g class="chemistry-links">';
        links.forEach(function (link) {
            const from = coords[link.fromSlot];
            const to = coords[link.toSlot];
            if (!from || !to) return;

            const isPrimary = link.type === 'city' || link.type === 'manufacturer';
            const strokeColor = isPrimary ? '#06b6d4' : '#f59e0b';
            const dashAttr = isPrimary ? '' : ' stroke-dasharray="7 5"';

            // Outer neon glow
            svgLines +=
                '<line x1="' + from.x + '" y1="' + from.y + '" x2="' + to.x + '" y2="' + to.y + '" ' +
                'stroke="' + strokeColor + '" stroke-width="7" stroke-opacity="0.26" stroke-linecap="round"/>';
            // Inner glowing core line
            svgLines +=
                '<line x1="' + from.x + '" y1="' + from.y + '" x2="' + to.x + '" y2="' + to.y + '" ' +
                'stroke="' + strokeColor + '" stroke-width="2.4" stroke-opacity="0.95" stroke-linecap="round"' + dashAttr +
                ' data-chem-link="' + link.fromSlot + '-' + link.toSlot + '" data-chem-type="' + link.type + '"/>';
        });
        svgLines += '</g>';
        return svgLines;
    }

    function getFormationSvgBackground(sportId, chemistryLinks) {
        const normSport = normalizeSportId(sportId);
        const coords = getFormationCoordinates(normSport);
        const chemGroup = renderChemistrySvgLinks(chemistryLinks, coords);

        if (normSport === 'hardwood') {
            return (
                '<svg viewBox="0 0 400 320" class="w-full h-full opacity-90 pointer-events-none" fill="none" xmlns="http://www.w3.org/2000/svg">' +
                    '<defs>' +
                        '<radialGradient id="courtGlow" cx="50%" cy="65%" r="60%">' +
                            '<stop offset="0%" stop-color="#f97316" stop-opacity="0.16"/>' +
                            '<stop offset="100%" stop-color="#020617" stop-opacity="0"/>' +
                        '</radialGradient>' +
                    '</defs>' +
                    '<rect x="4" y="4" width="392" height="312" rx="16" fill="url(#courtGlow)" stroke="rgba(255,255,255,0.12)" stroke-width="1.5"/>' +
                    '<line x1="4" y1="24" x2="396" y2="24" stroke="rgba(249,115,22,0.28)" stroke-width="1.5" stroke-dasharray="6 4"/>' +
                    '<path d="M 155 24 A 45 45 0 0 0 245 24" stroke="rgba(249,115,22,0.35)" stroke-width="1.5"/>' +
                    '<path d="M 38 316 L 38 215 A 165 155 0 0 1 362 215 L 362 316" stroke="rgba(6,182,212,0.4)" stroke-width="2"/>' +
                    '<rect x="136" y="176" width="128" height="140" fill="rgba(249,115,22,0.06)" stroke="rgba(249,115,22,0.45)" stroke-width="1.8"/>' +
                    '<path d="M 152 176 A 48 48 0 0 1 248 176" stroke="rgba(249,115,22,0.45)" stroke-width="1.5"/>' +
                    '<path d="M 152 176 A 48 48 0 0 0 248 176" stroke="rgba(249,115,22,0.25)" stroke-width="1.5" stroke-dasharray="4 4"/>' +
                    '<path d="M 172 288 A 28 28 0 0 1 228 288" stroke="rgba(57,255,20,0.45)" stroke-width="1.5"/>' +
                    '<line x1="176" y1="296" x2="224" y2="296" stroke="rgba(255,255,255,0.5)" stroke-width="2.5"/>' +
                    '<circle cx="200" cy="285" r="8" stroke="#f97316" stroke-width="2"/>' +
                    chemGroup +
                '</svg>'
            );
        }

        if (normSport === 'baseball') {
            // Neon Emerald Baseball Diamond tactical diagram
            return (
                '<svg viewBox="0 0 400 320" class="w-full h-full opacity-90 pointer-events-none" fill="none" xmlns="http://www.w3.org/2000/svg">' +
                    '<defs>' +
                        '<radialGradient id="diamondGlow" cx="50%" cy="62%" r="62%">' +
                            '<stop offset="0%" stop-color="#10b981" stop-opacity="0.18"/>' +
                            '<stop offset="100%" stop-color="#020617" stop-opacity="0"/>' +
                        '</radialGradient>' +
                    '</defs>' +
                    '<rect x="4" y="4" width="392" height="312" rx="16" fill="url(#diamondGlow)" stroke="rgba(255,255,255,0.12)" stroke-width="1.5"/>' +
                    '<!-- Outfield Wall Arc -->' +
                    '<path d="M 34 152 A 180 140 0 0 1 366 152" stroke="rgba(16,185,129,0.45)" stroke-width="2"/>' +
                    '<path d="M 52 166 A 160 125 0 0 1 348 166" stroke="rgba(16,185,129,0.2)" stroke-width="1.2" stroke-dasharray="5 5"/>' +
                    '<!-- Foul Lines -->' +
                    '<line x1="200" y1="276" x2="34" y2="152" stroke="rgba(16,185,129,0.4)" stroke-width="1.5"/>' +
                    '<line x1="200" y1="276" x2="366" y2="152" stroke="rgba(16,185,129,0.4)" stroke-width="1.5"/>' +
                    '<!-- Infield Diamond -->' +
                    '<polygon points="200,132 276,204 200,276 124,204" fill="rgba(16,185,129,0.06)" stroke="rgba(16,185,129,0.55)" stroke-width="1.8"/>' +
                    '<!-- Bases & Mound -->' +
                    '<rect x="196" y="128" width="8" height="8" transform="rotate(45 200 132)" fill="#10b981"/>' +
                    '<rect x="272" y="200" width="8" height="8" transform="rotate(45 276 204)" fill="#10b981"/>' +
                    '<rect x="120" y="200" width="8" height="8" transform="rotate(45 124 204)" fill="#10b981"/>' +
                    '<circle cx="200" cy="204" r="12" fill="rgba(16,185,129,0.12)" stroke="rgba(16,185,129,0.5)" stroke-width="1.5"/>' +
                    '<circle cx="200" cy="276" r="6" fill="#ffffff" fill-opacity="0.7"/>' +
                    '<text x="374" y="298" fill="rgba(16,185,129,0.5)" font-family="Space Mono, monospace" font-size="8" text-anchor="end">DIAMOND MATRIX</text>' +
                    chemGroup +
                '</svg>'
            );
        }

        if (normSport === 'hockey') {
            // Neon Ice-Blue Hockey Rink tactical diagram
            return (
                '<svg viewBox="0 0 400 320" class="w-full h-full opacity-90 pointer-events-none" fill="none" xmlns="http://www.w3.org/2000/svg">' +
                    '<defs>' +
                        '<radialGradient id="rinkGlow" cx="50%" cy="55%" r="62%">' +
                            '<stop offset="0%" stop-color="#38bdf8" stop-opacity="0.18"/>' +
                            '<stop offset="100%" stop-color="#020617" stop-opacity="0"/>' +
                        '</radialGradient>' +
                    '</defs>' +
                    '<rect x="10" y="6" width="380" height="308" rx="48" fill="url(#rinkGlow)" stroke="rgba(56,189,248,0.35)" stroke-width="1.8"/>' +
                    '<!-- Red Center Line & Blue Line -->' +
                    '<line x1="14" y1="28" x2="386" y2="28" stroke="rgba(239,68,68,0.45)" stroke-width="2" stroke-dasharray="6 4"/>' +
                    '<line x1="10" y1="118" x2="390" y2="118" stroke="rgba(56,189,248,0.5)" stroke-width="2.5"/>' +
                    '<!-- Goal Line -->' +
                    '<line x1="22" y1="278" x2="378" y2="278" stroke="rgba(239,68,68,0.4)" stroke-width="1.5"/>' +
                    '<!-- Faceoff Circles -->' +
                    '<circle cx="106" cy="195" r="38" stroke="rgba(56,189,248,0.35)" stroke-width="1.5"/>' +
                    '<circle cx="106" cy="195" r="3" fill="#38bdf8"/>' +
                    '<circle cx="294" cy="195" r="38" stroke="rgba(56,189,248,0.35)" stroke-width="1.5"/>' +
                    '<circle cx="294" cy="195" r="3" fill="#38bdf8"/>' +
                    '<!-- Goal Crease -->' +
                    '<path d="M 176 278 A 24 24 0 0 1 224 278 Z" fill="rgba(56,189,248,0.16)" stroke="#38bdf8" stroke-width="1.8"/>' +
                    '<rect x="184" y="278" width="32" height="10" stroke="rgba(255,255,255,0.45)" stroke-width="1.5"/>' +
                    '<text x="364" y="112" fill="rgba(56,189,248,0.55)" font-family="Space Mono, monospace" font-size="8" text-anchor="end">BLUE LINE</text>' +
                    chemGroup +
                '</svg>'
            );
        }

        if (normSport === 'nascar') {
            // Neon Racing-Red 4-Bay Pit/Garage Grid diagram
            return (
                '<svg viewBox="0 0 400 320" class="w-full h-full opacity-90 pointer-events-none" fill="none" xmlns="http://www.w3.org/2000/svg">' +
                    '<defs>' +
                        '<radialGradient id="apexGlow" cx="50%" cy="50%" r="62%">' +
                            '<stop offset="0%" stop-color="#ef4444" stop-opacity="0.18"/>' +
                            '<stop offset="100%" stop-color="#020617" stop-opacity="0"/>' +
                        '</radialGradient>' +
                    '</defs>' +
                    '<rect x="4" y="4" width="392" height="312" rx="16" fill="url(#apexGlow)" stroke="rgba(255,255,255,0.14)" stroke-width="1.5"/>' +
                    '<!-- Pit Lane Center Divider & Telemetry Grid -->' +
                    '<line x1="200" y1="16" x2="200" y2="304" stroke="rgba(239,68,68,0.4)" stroke-width="1.5" stroke-dasharray="6 6"/>' +
                    '<line x1="16" y1="160" x2="384" y2="160" stroke="rgba(239,68,68,0.4)" stroke-width="1.5" stroke-dasharray="6 6"/>' +
                    '<!-- 4 Garage / Pit Bays -->' +
                    '<rect x="28" y="26" width="154" height="118" rx="12" fill="rgba(239,68,68,0.05)" stroke="rgba(239,68,68,0.38)" stroke-width="1.5"/>' +
                    '<text x="38" y="42" fill="rgba(239,68,68,0.65)" font-family="Space Mono, monospace" font-size="8">BAY 01 // LEAD CAR</text>' +
                    '<rect x="218" y="26" width="154" height="118" rx="12" fill="rgba(239,68,68,0.05)" stroke="rgba(239,68,68,0.38)" stroke-width="1.5"/>' +
                    '<text x="228" y="42" fill="rgba(239,68,68,0.65)" font-family="Space Mono, monospace" font-size="8">BAY 02 // NO.2 CAR</text>' +
                    '<rect x="28" y="176" width="154" height="118" rx="12" fill="rgba(239,68,68,0.05)" stroke="rgba(239,68,68,0.38)" stroke-width="1.5"/>' +
                    '<text x="38" y="192" fill="rgba(239,68,68,0.65)" font-family="Space Mono, monospace" font-size="8">BAY 03 // NO.3 CAR</text>' +
                    '<rect x="218" y="176" width="154" height="118" rx="12" fill="rgba(245,158,11,0.05)" stroke="rgba(245,158,11,0.4)" stroke-width="1.5"/>' +
                    '<text x="228" y="192" fill="rgba(245,158,11,0.75)" font-family="Space Mono, monospace" font-size="8">WAR ROOM // PIT CREW</text>' +
                    chemGroup +
                '</svg>'
            );
        }

        // Gridiron tactical football field diagram
        return (
            '<svg viewBox="0 0 400 320" class="w-full h-full opacity-90 pointer-events-none" fill="none" xmlns="http://www.w3.org/2000/svg">' +
                '<defs>' +
                    '<radialGradient id="fieldGlow" cx="50%" cy="50%" r="60%">' +
                        '<stop offset="0%" stop-color="#f59e0b" stop-opacity="0.14"/>' +
                        '<stop offset="100%" stop-color="#020617" stop-opacity="0"/>' +
                    '</radialGradient>' +
                '</defs>' +
                '<rect x="4" y="4" width="392" height="312" rx="16" fill="url(#fieldGlow)" stroke="rgba(255,255,255,0.12)" stroke-width="1.5"/>' +
                '<line x1="12" y1="64" x2="388" y2="64" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>' +
                '<line x1="12" y1="124" x2="388" y2="124" stroke="rgba(245,158,11,0.45)" stroke-width="1.8" stroke-dasharray="6 4"/>' +
                '<line x1="12" y1="184" x2="388" y2="184" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>' +
                '<line x1="12" y1="244" x2="388" y2="244" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>' +
                '<line x1="145" y1="30" x2="145" y2="290" stroke="rgba(255,255,255,0.06)" stroke-width="2" stroke-dasharray="3 12"/>' +
                '<line x1="255" y1="30" x2="255" y2="290" stroke="rgba(255,255,255,0.06)" stroke-width="2" stroke-dasharray="3 12"/>' +
                '<path d="M 64 120 L 64 78 L 110 60" stroke="rgba(6,182,212,0.35)" stroke-width="1.5" stroke-dasharray="3 3"/>' +
                '<path d="M 280 132 L 280 95 L 240 74" stroke="rgba(6,182,212,0.35)" stroke-width="1.5" stroke-dasharray="3 3"/>' +
                '<path d="M 336 108 L 336 62" stroke="rgba(6,182,212,0.35)" stroke-width="1.5" stroke-dasharray="3 3"/>' +
                '<text x="376" y="120" fill="rgba(245,158,11,0.5)" font-family="Space Mono, monospace" font-size="8" text-anchor="end">LOS</text>' +
                chemGroup +
            '</svg>'
        );
    }

    // --- MAIN ENGINE INITIALIZER ---
    function initDynastyEngine(userConfig) {
        const rawConfig = userConfig || {};
        const config = Object.assign({
            sportId: 'gridiron',
            sportName: 'Gridiron',
            emoji: '🏈',
            dataUrl: rawConfig.dataFile || 'football_data.json',
            leaderboardTable: 'gridiron_leaderboard',
            iqModeKey: 'gridironiq',
            iqModeLabel: '🧠 GridironIQ',
            iqTabId: 'tab-gridironiq',
            slots: ['QB', 'RB', 'WR1', 'WR2', 'TE', 'DST'],
            filterPositions: ['QB', 'RB', 'WR', 'TE', 'DST'],
            filterGroupMap: { WR1: 'WR', WR2: 'WR', WR: 'WR', OF1: 'OF', OF2: 'OF', OF: 'OF', D1: 'D', D2: 'D', D: 'D' },
            positionMap: DEFAULT_FLEX_MAP,
            statKey: 'av_score',
            statLabel: 'AV',
            dbStatColumn: 'total_av',
            statPrecision: 0,
            weights: { QB: 0.38, DST: 0.22, RB: 0.14, WR1: 0.12, WR2: 0.09, TE: 0.05 },
            maxExpectedScore: 19.5,
            exponent: typeof rawConfig.curveExponent === 'number' ? rawConfig.curveExponent : 2.0,
            totalGames: typeof rawConfig.seasonGames === 'number' ? rawConfig.seasonGames : 17,
            seasonUnit: null,
            chemistryLabels: {
                primary: 'CITY +2',
                secondary: 'DECADE +1',
                primarySummary: 'CITY',
                secondarySummary: 'ERA'
            },
            variance: { threshold: 0.85, maxDelta: 1 },
            salaryConfig: null,
            rosterTitle: 'Final Dynasty Roster',
            accentHex: '#f59e0b',
            classicHoverClass: 'hover:bg-yellow-400',
            classicShadowClass: 'shadow-[0_0_15px_rgba(245,158,11,0.4)]',
            classicTabShadowClass: 'shadow-[0_0_15px_rgba(245,158,11,0.2)]',
            scoutingLabels: {
                strengths: {
                    QB: 'Elite Quarterback Play',
                    RB: 'Punishing Ground Game',
                    WR1: 'Dominant Aerial Attack',
                    WR2: 'Explosive Deep Threat Corps',
                    TE: 'Mismatch Middle-Field Target',
                    DST: 'Lockdown Championship Defense'
                },
                weaknesses: {
                    QB: 'Inconsistent Pocket Passing',
                    RB: 'Stalled Rushing Attack',
                    WR1: 'Lack of Perimeter Separation',
                    WR2: 'Thin Secondary Receiver Depth',
                    TE: 'Limited Red-Zone Tight End Play',
                    DST: 'Vulnerable Defensive Unit'
                }
            },
            share: {
                url: 'terminalsoftware.online/gridiron',
                simTitle: '🏈 Gridiron Simulator',
                duelTitle: '🏈 Gridiron 1v1 Duel',
                challengeTitle: '🏈 Gridiron Challenge!',
                perfectTarget: '17-0'
            },
            tiers: [
                { minWins: 17, code: 'S', label: 'INVINCIBLE LEGEND', message: 'PERFECT SEASON ACHIEVED', color: 'neon', glow: true },
                { minWins: 13, code: 'A', label: 'DYNASTY', message: 'ELITE CHAMPIONSHIP CONTENDER', color: 'amberAccent', glow: false },
                { minWins: 9, code: 'C', label: 'WILDCARD', message: 'PLAYOFF BUBBLE SQUAD', color: 'cyanAccent', glow: false },
                { minWins: 0, code: 'F', label: 'BUST', message: 'FRONT OFFICE FIRED', color: 'redAccent', glow: false }
            ]
        }, rawConfig);

        // Normalize config aliases if caller passed dataFile, seasonGames, or curveExponent
        if (rawConfig.dataFile && !rawConfig.dataUrl) config.dataUrl = rawConfig.dataFile;
        if (typeof rawConfig.seasonGames === 'number' && typeof rawConfig.totalGames !== 'number') config.totalGames = rawConfig.seasonGames;
        if (typeof rawConfig.curveExponent === 'number' && typeof rawConfig.exponent !== 'number') config.exponent = rawConfig.curveExponent;

        let activeMode = 'classic';
        let database = {};
        let availableTeams = [];
        let parsedTeamIndex = [];
        let currentRoll = null;
        let cityRespinsLeft = 2;
        let yearRespinsLeft = 2;
        let activePosFilter = 'ALL';
        let finalWins = 0;
        let finalLosses = 0;
        let lastRivalTeamName = null;

        let currentLbMode = 'classic';
        let currentLbTime = 'all_time';

        const roster = {};
        config.slots.forEach(function (slot) {
            roster[slot] = null;
        });

        global.stripMascot = stripMascot;

        function getElements() {
            return {
                btnBackToGames: document.getElementById('btn-back-to-games'),
                spinnerDisplay: document.getElementById('slot-machine-display'),
                rollCityDisplay: document.getElementById('roll-city-display'),
                rollYearDisplay: document.getElementById('roll-year-display'),
                btnSpin: document.getElementById('btn-spin'),
                btnRespinCity: document.getElementById('btn-respin-city'),
                btnRespinYear: document.getElementById('btn-respin-year'),
                respinCityCounter: document.getElementById('respin-city-counter'),
                respinYearCounter: document.getElementById('respin-year-counter'),
                btnReroll: document.getElementById('btn-reroll'),
                rerollCounter: document.getElementById('reroll-counter'),
                draftOptionsContainer: document.getElementById('draft-options-container'),
                positionFilterPills: document.getElementById('position-filter-pills'),
                playerButtonsContainer: document.getElementById('player-buttons'),
                rosterSlotsContainer: document.getElementById('roster-slots'),
                chemistryBonusBadge: document.getElementById('chemistry-bonus-badge'),
                capSpacePanel: document.getElementById('cap-space-panel'),
                capSpaceText: document.getElementById('cap-space-remaining'),
                capSpaceBar: document.getElementById('cap-space-bar'),
                capModeLabel: document.getElementById('cap-mode-label'),
                btnSimulate: document.getElementById('btn-simulate'),
                projectedRecordDisplay: document.getElementById('projected-record'),
                screenLobby: document.getElementById('screen-lobby'),
                screenGame: document.getElementById('screen-game'),
                screenResults: document.getElementById('screen-results'),
                screenLeaderboard: document.getElementById('screen-leaderboard'),
                podiumContainer: document.getElementById('leaderboard-podium'),
                leaderboardBody: document.getElementById('leaderboard-body'),
                scoutingReportBox: document.getElementById('scouting-report-box'),
                bestBadgeClassic: document.getElementById('best-badge-classic'),
                bestBadgeIQ: document.getElementById('best-badge-iq'),
                bestBadgeCap: document.getElementById('best-badge-cap'),
                howToToggleBtn: document.getElementById('btn-toggle-howto'),
                howToContent: document.getElementById('howto-content'),
                howToChevron: document.getElementById('howto-chevron')
            };
        }

        function getModeAccentName() {
            if (activeMode === config.iqModeKey) return 'neon';
            if (activeMode === 'duel') return 'redAccent';
            if (isSalaryCapMode(activeMode)) return 'purpleAccent';
            return 'amberAccent';
        }

        // --- PERSONAL BEST BADGES ON LOBBY ---
        function updatePersonalBestBadgesUI() {
            const els = getElements();
            const classicBest = readPersonalBest(config.sportId, 'classic');
            const iqBest = readPersonalBest(config.sportId, config.iqModeKey);
            const capBest = readPersonalBest(config.sportId, 'cap');

            if (els.bestBadgeClassic) {
                els.bestBadgeClassic.innerText = classicBest
                    ? ('BEST: ' + classicBest.wins + '-' + classicBest.losses)
                    : 'BEST: --';
            }
            if (els.bestBadgeIQ) {
                els.bestBadgeIQ.innerText = iqBest
                    ? ('BEST: ' + iqBest.wins + '-' + iqBest.losses)
                    : 'BEST: --';
            }
            if (els.bestBadgeCap) {
                els.bestBadgeCap.innerText = capBest
                    ? ('BEST: ' + capBest.wins + '-' + capBest.losses)
                    : 'BEST: --';
            }
        }

        // --- SALARY CAP BAR UI ---
        function updateCapSpaceUI() {
            const els = getElements();
            if (!els.capSpacePanel) return;

            if (!isSalaryCapMode(activeMode)) {
                els.capSpacePanel.classList.add('hidden');
                return;
            }

            els.capSpacePanel.classList.remove('hidden');
            const capStatus = calculateCapStatus(roster, activeMode, config);
            const pct = Math.max(0, Math.min(100, Math.round((capStatus.remaining / capStatus.totalCap) * 100)));

            if (els.capModeLabel) {
                els.capModeLabel.innerText = activeMode === 'cap_hard'
                    ? 'HARD CAP ($' + capStatus.totalCap + 'M)'
                    : 'NORMAL CAP ($' + capStatus.totalCap + 'M)';
            }
            if (els.capSpaceText) {
                els.capSpaceText.innerText = '$' + capStatus.remaining + 'M / $' + capStatus.totalCap + 'M';
            }
            if (els.capSpaceBar) {
                els.capSpaceBar.style.width = pct + '%';
                els.capSpaceBar.className = 'h-full transition-all duration-300 rounded-full ' +
                    (pct > 40 ? 'bg-purpleAccent' : (pct > 18 ? 'bg-amberAccent' : 'bg-redAccent'));
            }
        }

        // --- CHEMISTRY BONUS BADGE UI ---
        function updateChemistryBadgeUI(chem) {
            const els = getElements();
            if (!els.chemistryBonusBadge) return;

            const c = chem || calculateRosterChemistry(roster, config);
            const isMfg = usesManufacturerChemistry(config);
            const labels = config.chemistryLabels || {};
            const primaryBadgeLabel = labels.primary || (isMfg ? 'MFG +2' : 'CITY +2');
            const secondaryBadgeLabel = labels.secondary || 'DECADE +1';
            const primaryWord = labels.primarySummary || (isMfg ? 'MFG' : 'CITY');
            const secondaryWord = labels.secondarySummary || 'ERA';

            if (c.totalBonus > 0) {
                const details = [];
                if (c.cityLinksCount > 0) details.push(c.cityLinksCount + ' ' + primaryWord);
                if (c.decadeLinksCount > 0) details.push(c.decadeLinksCount + ' ' + secondaryWord);
                els.chemistryBonusBadge.innerHTML =
                    '<div class="flex items-center justify-between w-full gap-2">' +
                        '<span class="font-mono font-black text-xs text-neon flex items-center gap-1.5">' +
                            '<span>⚡ +' + c.totalBonus + ' CHEM</span>' +
                            '<span class="text-[9px] text-slate-400 font-normal">(' + details.join(' · ') + ')</span>' +
                        '</span>' +
                        '<span class="text-[9px] font-mono text-slate-400 flex items-center gap-2">' +
                            '<span class="inline-flex items-center gap-1"><span class="w-2 h-0.5 bg-cyanAccent inline-block"></span>' + primaryBadgeLabel + '</span>' +
                            '<span class="inline-flex items-center gap-1"><span class="w-2 h-0.5 bg-amberAccent inline-block"></span>' + secondaryBadgeLabel + '</span>' +
                        '</span>' +
                    '</div>';
                els.chemistryBonusBadge.className = 'mt-2.5 px-3 py-1.5 rounded-xl bg-neon/5 border border-neon/30 flex items-center justify-between transition-all';
            } else {
                els.chemistryBonusBadge.innerHTML =
                    '<div class="flex items-center justify-between w-full gap-2">' +
                        '<span class="font-mono font-bold text-[10px] text-slate-400">⚡ +0 CHEM</span>' +
                        '<span class="text-[9px] font-mono text-slate-500 flex items-center gap-2">' +
                            '<span class="inline-flex items-center gap-1"><span class="w-2 h-0.5 bg-cyanAccent inline-block"></span>' + primaryBadgeLabel + '</span>' +
                            '<span class="inline-flex items-center gap-1"><span class="w-2 h-0.5 bg-amberAccent inline-block"></span>' + secondaryBadgeLabel + '</span>' +
                        '</span>' +
                    '</div>';
                els.chemistryBonusBadge.className = 'mt-2.5 px-3 py-1.5 rounded-xl bg-black/40 border border-white/5 flex items-center justify-between transition-all';
            }
        }

        // --- INTERACTIVE SVG FORMATION BOARD ---
        function renderFormationBoard() {
            const els = getElements();
            if (!els.rosterSlotsContainer) return;

            const coords = getFormationCoordinates(config.sportId);
            const chem = calculateRosterChemistry(roster, config);
            const svgBg = getFormationSvgBackground(config.sportId, chem.links);
            const colorAccent = getModeAccentName();

            let nodesHtml = '';
            config.slots.forEach(function (slot) {
                const pos = coords[slot] || { left: '50%', top: '50%', label: slot };
                const player = roster[slot];

                if (!player) {
                    nodesHtml +=
                        '<div data-slot="' + slot + '" title="' + pos.label + ' (Empty)" style="left:' + pos.left + ';top:' + pos.top + ';" ' +
                            'class="-translate-x-1/2 -translate-y-1/2 absolute flex flex-col items-center justify-center transition-all duration-300 select-none group">' +
                            '<div class="w-11 h-11 rounded-full bg-slate-950/90 border border-white/20 group-hover:border-white/40 flex flex-col items-center justify-center shadow-[0_0_15px_rgba(0,0,0,0.8)]">' +
                                '<span class="font-heading font-black text-[11px] text-slate-300 tracking-wider leading-none">' + slot + '</span>' +
                                '<span class="font-mono text-[8px] text-slate-600 empty-slot mt-0.5 leading-none">EMPTY</span>' +
                            '</div>' +
                        '</div>';
                } else {
                    const statVal = activeMode === config.iqModeKey ? '??' : player[config.statKey];
                    const shortName = compactPlayerName(player.name);
                    const origin = extractPlayerOrigin(player);
                    const originTag = usesManufacturerChemistry(config) && origin.manufacturer
                        ? (origin.year ? (origin.year + ' ' + origin.manufacturer) : origin.manufacturer)
                        : (origin.year ? (origin.year + ' ' + origin.city) : '');
                    const subTag = isSalaryCapMode(activeMode) && typeof player.draftedSalary === 'number'
                        ? ('$' + player.draftedSalary + 'M')
                        : originTag;

                    nodesHtml +=
                        '<div data-slot="' + slot + '" title="' + slot + ': ' + player.name + ' (' + config.statLabel + ': ' + statVal + ')" style="left:' + pos.left + ';top:' + pos.top + ';" ' +
                            'class="-translate-x-1/2 -translate-y-1/2 absolute flex flex-col items-center justify-center transition-all duration-300 select-none z-10">' +
                            '<div class="px-2.5 py-1 rounded-xl bg-slate-950/95 border-2 border-' + colorAccent + ' shadow-[0_0_18px_rgba(0,0,0,0.9)] flex flex-col items-center min-w-[86px] max-w-[118px]">' +
                                '<div class="flex items-center justify-between w-full gap-1.5 mb-0.5">' +
                                    '<span class="text-[9px] font-black font-mono px-1.5 py-0.2 rounded bg-' + colorAccent + '/20 text-' + colorAccent + ' leading-tight">' + slot + '</span>' +
                                    '<span class="text-[9px] font-mono font-bold text-' + colorAccent + ' leading-tight">' + config.statLabel + ':' + statVal + '</span>' +
                                '</div>' +
                                '<div class="text-[10px] font-bold text-white truncate w-full text-center leading-tight">' + shortName + '</div>' +
                                (subTag ? '<div class="text-[8px] font-mono text-slate-400 truncate w-full text-center leading-tight mt-0.5">' + subTag + '</div>' : '') +
                            '</div>' +
                        '</div>';
                }
            });

            els.rosterSlotsContainer.className = 'relative w-full h-[310px] sm:h-[325px] rounded-2xl bg-slate-950/80 border border-white/10 overflow-hidden shadow-inner';
            els.rosterSlotsContainer.innerHTML = svgBg + nodesHtml;

            updateChemistryBadgeUI(chem);
            updateCapSpaceUI();
        }

        function updateProjectedRecordUI() {
            const els = getElements();
            if (!els.projectedRecordDisplay) return;

            const projection = calculateProjectedRecord(roster, config, activeMode);
            els.projectedRecordDisplay.innerText = projection.formatted;
            els.projectedRecordDisplay.classList.remove('text-slate-600', 'text-neon', 'text-amberAccent', 'text-cyanAccent', 'text-redAccent', 'text-purpleAccent');

            if (projection.wins === null) {
                els.projectedRecordDisplay.classList.add('text-slate-600');
                return;
            }

            const tier = resolveTierForWins(projection.wins, config);
            if (tier.color === 'neon' || tier.color === 'amberAccent') {
                els.projectedRecordDisplay.classList.add('text-neon');
            } else if (tier.color === 'cyanAccent') {
                els.projectedRecordDisplay.classList.add('text-cyanAccent');
            } else {
                els.projectedRecordDisplay.classList.add('text-redAccent');
            }
        }

        function isRosterFull() {
            return config.slots.every(function (slot) {
                return roster[slot] !== null;
            });
        }

        function updateRollDisplayUI(teamKey, isSpinning) {
            const els = getElements();
            const parsed = parseTeamKey(teamKey);
            const themeColor = activeMode === config.iqModeKey
                ? 'text-neon'
                : (activeMode === 'duel' ? 'text-redAccent' : (isSalaryCapMode(activeMode) ? 'text-purpleAccent' : 'text-amberAccent'));

            if (els.rollCityDisplay) {
                els.rollCityDisplay.innerHTML = isSpinning
                    ? '<span class="spinning-text text-slate-300">' + parsed.city.toUpperCase() + '</span>'
                    : '<span class="locked-in ' + themeColor + '">' + parsed.city.toUpperCase() + '</span>';
            }
            if (els.rollYearDisplay) {
                els.rollYearDisplay.innerHTML = isSpinning
                    ? '<span class="spinning-text text-slate-300">' + parsed.year + '</span>'
                    : '<span class="locked-in ' + themeColor + '">' + parsed.year + '</span>';
            }
            if (els.spinnerDisplay) {
                els.spinnerDisplay.innerHTML = isSpinning
                    ? '<span class="spinning-text">' + parsed.maskedName + '</span>'
                    : '<span class="locked-in ' + themeColor + '">' + parsed.maskedName + '</span>';
            }
        }

        function updateRespinButtonsUI() {
            const els = getElements();
            if (els.respinCityCounter) els.respinCityCounter.innerText = cityRespinsLeft;
            if (els.respinYearCounter) els.respinYearCounter.innerText = yearRespinsLeft;
            if (els.rerollCounter) els.rerollCounter.innerText = cityRespinsLeft + yearRespinsLeft;

            const hasActiveRoll = Boolean(currentRoll) && !isRosterFull();

            if (els.btnRespinCity) {
                if (!hasActiveRoll) {
                    els.btnRespinCity.classList.add('hidden');
                } else {
                    els.btnRespinCity.classList.remove('hidden');
                    els.btnRespinCity.disabled = cityRespinsLeft <= 0;
                    if (cityRespinsLeft <= 0) {
                        els.btnRespinCity.classList.add('opacity-40', 'cursor-not-allowed');
                    } else {
                        els.btnRespinCity.classList.remove('opacity-40', 'cursor-not-allowed');
                    }
                }
            }

            if (els.btnRespinYear) {
                if (!hasActiveRoll) {
                    els.btnRespinYear.classList.add('hidden');
                } else {
                    els.btnRespinYear.classList.remove('hidden');
                    const parsed = parseTeamKey(currentRoll);
                    const cityYearsCount = countYearsForCity(parsed.city, parsedTeamIndex);
                    els.btnRespinYear.disabled = yearRespinsLeft <= 0;
                    if (yearRespinsLeft <= 0) {
                        els.btnRespinYear.classList.add('opacity-40', 'cursor-not-allowed');
                    } else {
                        els.btnRespinYear.classList.remove('opacity-40', 'cursor-not-allowed');
                    }
                    els.btnRespinYear.title = cityYearsCount > 1
                        ? ('Respin another historical year for ' + parsed.city)
                        : ('Only 1 historical era for ' + parsed.city + ' — shifts to nearest available year');
                }
            }
        }

        function executeSpinAnimation(resolveTargetTeamFn) {
            const els = getElements();
            if (els.btnSpin) els.btnSpin.classList.add('hidden');
            if (els.draftOptionsContainer) els.draftOptionsContainer.classList.add('hidden');

            if (!availableTeams.length) {
                if (els.rollCityDisplay) els.rollCityDisplay.innerHTML = '<span class="text-redAccent">OFFLINE</span>';
                if (els.rollYearDisplay) els.rollYearDisplay.innerHTML = '<span class="text-redAccent">ERR</span>';
                if (els.spinnerDisplay) els.spinnerDisplay.innerHTML = '<span class="text-redAccent">ERROR: DATABASE OFFLINE</span>';
                return;
            }

            let spinCount = 0;
            const spinInterval = setInterval(function () {
                const previewKey = availableTeams[Math.floor(Math.random() * availableTeams.length)];
                updateRollDisplayUI(previewKey, true);
                spinCount++;

                if (spinCount > 12) {
                    clearInterval(spinInterval);
                    currentRoll = resolveTargetTeamFn();
                    updateRollDisplayUI(currentRoll, false);
                    updateRespinButtonsUI();
                    renderDraftOptions(currentRoll);
                }
            }, 45);
        }

        function handleInitialSpin() {
            if (isRosterFull()) return;
            activePosFilter = 'ALL';
            executeSpinAnimation(function () {
                return availableTeams[Math.floor(Math.random() * availableTeams.length)];
            });
        }

        function handleRespinCity() {
            if (isRosterFull() || !currentRoll || cityRespinsLeft <= 0) return;
            cityRespinsLeft--;
            const lockedRoll = currentRoll;
            executeSpinAnimation(function () {
                return pickRespinCityKey(lockedRoll, parsedTeamIndex);
            });
        }

        function handleRespinYear() {
            if (isRosterFull() || !currentRoll || yearRespinsLeft <= 0) return;
            yearRespinsLeft--;
            const lockedRoll = currentRoll;
            executeSpinAnimation(function () {
                return pickRespinYearKey(lockedRoll, parsedTeamIndex);
            });
        }

        // --- POSITION FILTER PILLS ---
        function isFilterPositionFilled(filterPos) {
            if (filterPos === 'ALL') return false;
            return !isPositionAvailableInRoster(filterPos, roster, config);
        }

        function renderPositionFilterPills(teamName) {
            const els = getElements();
            if (!els.positionFilterPills) return;

            const defaultFilterPills = [];
            config.slots.forEach(function (s) {
                const norm = normalizeFilterPosition(s, config);
                if (defaultFilterPills.indexOf(norm) === -1) defaultFilterPills.push(norm);
            });

            const pills = ['ALL'].concat(config.filterPositions || defaultFilterPills);
            const colorAccent = getModeAccentName();

            els.positionFilterPills.innerHTML = '';
            pills.forEach(function (pos) {
                const isFilled = isFilterPositionFilled(pos);
                const isActive = activePosFilter === pos;

                const btn = document.createElement('button');
                btn.type = 'button';
                btn.setAttribute('data-filter-pos', pos);

                if (isActive) {
                    btn.className = 'px-2.5 py-1 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider border border-' + colorAccent + ' bg-' + colorAccent + '/20 text-white transition-all';
                } else if (isFilled) {
                    btn.className = 'px-2.5 py-1 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider border border-white/5 bg-white/5 text-slate-600 line-through opacity-50 transition-all';
                } else {
                    btn.className = 'px-2.5 py-1 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider border border-white/10 bg-black/40 text-slate-400 hover:text-white hover:border-white/30 transition-all';
                }

                btn.innerText = isFilled ? (pos + ' ✓') : pos;
                btn.onclick = function () {
                    activePosFilter = pos;
                    renderDraftOptions(teamName);
                };
                els.positionFilterPills.appendChild(btn);
            });
        }

        function renderDraftOptions(teamName) {
            const els = getElements();
            const players = database[teamName] || [];
            if (!els.playerButtonsContainer || !els.draftOptionsContainer) return;

            renderPositionFilterPills(teamName);

            const capModeActive = isSalaryCapMode(activeMode);
            const capStatus = capModeActive ? calculateCapStatus(roster, activeMode, config) : null;

            const eligibleForOpenSlots = players.filter(function (p) {
                return isPositionAvailableInRoster(p.position || p.pos, roster, config);
            });

            let restructuredPlayerRef = null;
            if (capModeActive && capStatus && eligibleForOpenSlots.length > 0) {
                const anyAffordable = eligibleForOpenSlots.some(function (p) {
                    return calculatePlayerSalary(p, config) <= capStatus.maxAffordableForNextPick;
                });
                if (!anyAffordable) {
                    const sortedByCheapest = eligibleForOpenSlots.slice().sort(function (a, b) {
                        return calculatePlayerSalary(a, config) - calculatePlayerSalary(b, config);
                    });
                    restructuredPlayerRef = sortedByCheapest[0];
                }
            }

            els.playerButtonsContainer.innerHTML = '';
            let hasAvailablePlayers = false;
            let delayIndex = 0;

            players.forEach(function (player) {
                const playerPos = player.position || player.pos || '';
                if (!isPositionAvailableInRoster(playerPos, roster, config)) return;
                if (!positionMatchesFilter(playerPos, activePosFilter, config)) return;
                hasAvailablePlayers = true;

                const rawStat = player[config.statKey];
                const displayStat = activeMode === config.iqModeKey ? '??' : rawStat;
                const colorAccent = getModeAccentName();

                let playerSalary = calculatePlayerSalary(player, config);
                let isRestructured = false;
                if (capModeActive && restructuredPlayerRef === player) {
                    playerSalary = capStatus.maxAffordableForNextPick;
                    isRestructured = true;
                }
                const isOverCap = capModeActive && capStatus && (playerSalary > capStatus.maxAffordableForNextPick);

                const btn = document.createElement('button');
                btn.type = 'button';
                btn.style.animationDelay = (delayIndex * 50) + 'ms';
                delayIndex++;

                let rightSideHtml = '<div class="font-mono text-[10px] lg:text-xs text-slate-400">' + config.statLabel + ': ' + displayStat + '</div>';
                if (capModeActive) {
                    const salaryBadgeClass = isOverCap
                        ? 'text-redAccent border-redAccent/40 bg-redAccent/10'
                        : (isRestructured ? 'text-neon border-neon/40 bg-neon/10' : 'text-purpleAccent border-purpleAccent/40 bg-purpleAccent/10');
                    const salaryLabel = isOverCap
                        ? ('$' + playerSalary + 'M · OVER CAP')
                        : (isRestructured ? ('$' + playerSalary + 'M · RESTRUCTURED') : ('$' + playerSalary + 'M'));
                    rightSideHtml =
                        '<div class="flex items-center gap-2">' +
                            '<span class="font-mono text-[10px] font-bold px-2 py-0.5 rounded-md border ' + salaryBadgeClass + '">' + salaryLabel + '</span>' +
                            '<span class="font-mono text-[10px] lg:text-xs text-slate-400">' + config.statLabel + ': ' + displayStat + '</span>' +
                        '</div>';
                }

                if (isOverCap) {
                    btn.disabled = true;
                    btn.className = 'animate-waterfall w-full text-left bg-black/25 border border-white/5 p-3 rounded-xl flex justify-between items-center opacity-40 cursor-not-allowed';
                } else {
                    btn.className = 'animate-waterfall w-full text-left bg-black/40 border border-white/5 hover:border-' + colorAccent + ' hover:bg-' + colorAccent + '/5 p-3 rounded-xl transition-all group flex justify-between items-center transform-gpu will-change-transform active:scale-95';
                    btn.onclick = function () {
                        draftPlayer(player, teamName, playerSalary);
                    };
                }

                btn.innerHTML =
                    '<div><span class="font-bold text-white text-sm lg:text-base group-hover:text-' + colorAccent + ' transition-colors">' + player.name + '</span> <span class="text-slate-500 ml-2 font-mono text-[10px] lg:text-xs">' + playerPos + '</span></div>' +
                    rightSideHtml;

                els.playerButtonsContainer.appendChild(btn);
            });

            if (!hasAvailablePlayers) {
                const msg = activePosFilter !== 'ALL'
                    ? ('No available ' + activePosFilter + ' prospects on this squad. Switch filter to ALL or respin.')
                    : 'All positions for this era are already filled on your roster. Re-roll required.';
                els.playerButtonsContainer.innerHTML = '<div class="text-slate-500 text-center py-4 font-mono text-xs">' + msg + '</div>';
            }
            els.draftOptionsContainer.classList.remove('hidden');
        }

        function draftPlayer(player, sourceTeamKey, overrideSalary) {
            const els = getElements();
            const playerPos = player.position || player.pos || '';
            const assignedSlot = resolveSlotForPosition(playerPos, roster, config);
            if (!assignedSlot) return;

            const rollKey = sourceTeamKey || currentRoll || player.teamKey || '';
            const parsedOrigin = parseTeamKey(rollKey);
            const salary = typeof overrideSalary === 'number'
                ? overrideSalary
                : calculatePlayerSalary(player, config);

            const draftedRecord = Object.assign({}, player, {
                teamKey: rollKey,
                city: parsedOrigin.city !== 'UNKNOWN' ? parsedOrigin.city : (player.city || ''),
                manufacturer: parsedOrigin.manufacturer || (player.manufacturer || ''),
                year: parsedOrigin.year !== '----' ? parsedOrigin.year : (player.year || ''),
                decade: parsedOrigin.decade || player.decade || 0,
                decadeLabel: parsedOrigin.decadeLabel || (player.decade ? (player.decade + 's') : ''),
                draftedSalary: salary
            });

            roster[assignedSlot] = draftedRecord;
            activePosFilter = 'ALL';

            const colorAccent = getModeAccentName();

            renderFormationBoard();
            updateProjectedRecordUI();

            if (els.draftOptionsContainer) els.draftOptionsContainer.classList.add('hidden');
            if (els.btnRespinCity) els.btnRespinCity.classList.add('hidden');
            if (els.btnRespinYear) els.btnRespinYear.classList.add('hidden');
            if (els.btnReroll) els.btnReroll.classList.add('hidden');

            if (isRosterFull()) {
                if (els.rollCityDisplay) els.rollCityDisplay.innerHTML = '<span class="text-' + colorAccent + '">ROSTER LOCKED</span>';
                if (els.rollYearDisplay) els.rollYearDisplay.innerHTML = '<span class="text-' + colorAccent + '">READY</span>';
                if (els.spinnerDisplay) {
                    els.spinnerDisplay.innerHTML = '<span class="text-' + colorAccent + '">DRAFT COMPLETE</span>';
                }
                if (els.btnSpin) els.btnSpin.classList.add('hidden');
                if (els.btnSimulate) {
                    els.btnSimulate.disabled = false;
                    els.btnSimulate.classList.replace('bg-slate-800', 'bg-' + colorAccent);
                    els.btnSimulate.classList.replace('text-slate-500', (activeMode === 'duel' || isSalaryCapMode(activeMode)) ? 'text-white' : 'text-background');
                    els.btnSimulate.classList.replace('cursor-not-allowed', 'hover:brightness-110');
                    els.btnSimulate.innerText = activeMode === 'duel' ? 'Execute 1v1 Duel' : 'Simulate Season';
                }
            } else {
                if (els.rollCityDisplay) els.rollCityDisplay.innerHTML = '<span class="text-slate-600">AWAITING SPIN</span>';
                if (els.rollYearDisplay) els.rollYearDisplay.innerHTML = '<span class="text-slate-600">----</span>';
                if (els.spinnerDisplay) {
                    els.spinnerDisplay.innerHTML = '<span class="text-slate-600">AWAITING SPIN...</span>';
                }
                if (els.btnSpin) {
                    els.btnSpin.classList.remove('hidden');
                    els.btnSpin.innerText = 'Next Round';
                }
            }
        }

        function renderScoutingReportUI() {
            const els = getElements();
            if (!els.scoutingReportBox) return;

            const report = generateScoutingReport(roster, config);
            const strengthStatStr = ' · ' + config.statLabel + ':' + report.strengthStat;
            const weaknessStatStr = ' · ' + config.statLabel + ':' + report.weaknessStat;

            els.scoutingReportBox.classList.remove('hidden');
            els.scoutingReportBox.innerHTML =
                '<div class="bg-neon/5 border border-neon/30 rounded-xl p-4 flex items-start gap-3">' +
                    '<div class="w-7 h-7 rounded-lg bg-neon/15 border border-neon/40 text-neon flex items-center justify-center font-mono font-black text-xs shrink-0">✓</div>' +
                    '<div class="min-w-0">' +
                        '<div class="text-[10px] font-mono font-bold text-neon uppercase tracking-widest">STRENGTH · ' + (report.strengthSlot || 'CORE') + strengthStatStr + '</div>' +
                        '<div class="text-white font-bold text-xs sm:text-sm mt-0.5">' + report.strengthTitle + '</div>' +
                        '<div class="text-slate-400 font-mono text-[10px] truncate mt-0.5">' + (roster[report.strengthSlot] ? roster[report.strengthSlot].name : '') + '</div>' +
                    '</div>' +
                '</div>' +
                '<div class="bg-redAccent/5 border border-redAccent/30 rounded-xl p-4 flex items-start gap-3">' +
                    '<div class="w-7 h-7 rounded-lg bg-redAccent/15 border border-redAccent/40 text-redAccent flex items-center justify-center font-mono font-black text-xs shrink-0">✕</div>' +
                    '<div class="min-w-0">' +
                        '<div class="text-[10px] font-mono font-bold text-redAccent uppercase tracking-widest">WEAKNESS · ' + (report.weaknessSlot || 'DEPTH') + weaknessStatStr + '</div>' +
                        '<div class="text-white font-bold text-xs sm:text-sm mt-0.5">' + report.weaknessTitle + '</div>' +
                        '<div class="text-slate-400 font-mono text-[10px] truncate mt-0.5">' + (roster[report.weaknessSlot] ? roster[report.weaknessSlot].name : '') + '</div>' +
                    '</div>' +
                '</div>';
        }

        function runSimulation() {
            const els = getElements();
            if (!els.btnSimulate) return;

            els.btnSimulate.disabled = true;
            els.btnSimulate.innerText = 'CALCULATING...';
            els.btnSimulate.classList.add('animate-pulse');

            setTimeout(async function () {
                const scoreStats = calculateRosterScore(roster, config);
                const playerTotalScore = scoreStats.totalScore;
                const chem = calculateRosterChemistry(roster, config);

                const rosterGrid = document.getElementById('result-roster-grid');
                const headerText = document.getElementById('result-header-text');
                const gridTitle = document.getElementById('roster-grid-title');
                const recordDisplay = document.getElementById('result-record-display');
                const tierBadge = document.getElementById('result-tier-badge');
                const messageDisplay = document.getElementById('result-message-display');

                if (rosterGrid) rosterGrid.innerHTML = '';

                let tierHTML = '';
                let messageHtml = '';

                if (activeMode === 'duel') {
                    const rivalTeamName = availableTeams[Math.floor(Math.random() * availableTeams.length)];
                    lastRivalTeamName = rivalTeamName;
                    const rivalPlayers = database[rivalTeamName] || [];
                    const rivalRoster = {};
                    config.slots.forEach(function (s) {
                        rivalRoster[s] = null;
                    });

                    const sortedPlayers = rivalPlayers.slice().sort(function (a, b) {
                        return (b[config.statKey] || 0) - (a[config.statKey] || 0);
                    });

                    sortedPlayers.forEach(function (p) {
                        const targetSlot = resolveSlotForPosition(p.position || p.pos, rivalRoster, config);
                        if (targetSlot && !rivalRoster[targetSlot]) {
                            rivalRoster[targetSlot] = p;
                        }
                    });

                    const rivalScoreStats = calculateRosterScore(rivalRoster, config);
                    const rivalTotalScore = rivalScoreStats.totalScore;

                    const playerFinal = playerTotalScore * (0.9 + (Math.random() * 0.2));
                    const rivalFinal = rivalTotalScore * (0.9 + (Math.random() * 0.2));
                    const isWin = playerFinal > rivalFinal;

                    finalWins = isWin ? 1 : 0;
                    finalLosses = isWin ? 0 : 1;

                    if (headerText) headerText.innerText = '1V1 DUEL OUTCOME';
                    if (recordDisplay) {
                        recordDisplay.innerText = isWin ? 'VICTORY' : 'DEFEAT';
                        recordDisplay.className = 'text-6xl md:text-7xl lg:text-8xl font-black tracking-tighter ' + (isWin ? 'text-neon' : 'text-redAccent');
                    }

                    const outcomeColor = isWin ? 'neon' : 'redAccent';
                    tierHTML = '<span class="text-' + outcomeColor + '">[⚔️] NEURAL NET MATCHUP</span>';
                    if (tierBadge) {
                        tierBadge.className = 'absolute top-0 right-0 bg-' + outcomeColor + '/10 text-' + outcomeColor + ' font-black px-4 py-1 rounded-bl-xl tracking-widest text-xs border-b border-l border-' + outcomeColor + '/30';
                    }

                    messageHtml = '<div class="text-slate-400">vs. Neural Net GM: <span class="text-white font-bold">' + stripMascot(rivalTeamName) + '</span></div>';

                    if (gridTitle) gridTitle.innerText = 'Head-to-Head Roster Comparison';
                    if (rosterGrid) {
                        rosterGrid.className = 'grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4 font-mono text-[10px] sm:text-xs';

                        let dualHtml = '<div><h4 class="text-white mb-3 border-b border-white/10 pb-1.5 uppercase tracking-widest">Your Dynasty</h4>';
                        config.slots.forEach(function (slot) {
                            const p = roster[slot];
                            const pName = p ? p.name : 'N/A';
                            const pStat = p ? p[config.statKey] : '0';
                            dualHtml += '<div class="flex justify-between items-center border-b border-white/5 pb-1.5 mb-1.5"><div class="text-slate-500 w-10">' + slot + '</div><div class="text-white font-bold">' + pName + '</div><div class="text-slate-400 text-[10px]">' + config.statLabel + ':' + pStat + '</div></div>';
                        });
                        dualHtml += '</div><div><h4 class="text-redAccent mb-3 border-b border-white/10 pb-1.5 uppercase tracking-widest">Rival Syndicate</h4>';
                        config.slots.forEach(function (slot) {
                            const p = rivalRoster[slot];
                            const pName = p ? p.name : 'N/A';
                            const pStat = p ? p[config.statKey] : '0';
                            dualHtml += '<div class="flex justify-between items-center border-b border-white/5 pb-1.5 mb-1.5"><div class="text-slate-500 w-10">' + slot + '</div><div class="text-white font-bold">' + pName + '</div><div class="text-slate-400 text-[10px]">' + config.statLabel + ':' + pStat + '</div></div>';
                        });
                        dualHtml += '</div>';
                        rosterGrid.innerHTML = dualHtml;
                    }
                } else {
                    const outcome = simulateSeasonOutcome(playerTotalScore, config);
                    finalWins = outcome.wins;
                    finalLosses = outcome.losses;

                    savePersonalBestIfHigher(config.sportId, activeMode, finalWins, finalLosses, playerTotalScore);
                    updatePersonalBestBadgesUI();

                    const tier = resolveTierForWins(finalWins, config);
                    tierHTML = '<span class="text-' + tier.color + '">[' + tier.code + '] ' + tier.label + '</span>';
                    messageHtml = '<div class="text-' + tier.color + '">' + tier.message + '</div>';

                    if (config.seasonUnit) {
                        messageHtml +=
                            '<div class="text-slate-400 font-mono text-xs tracking-widest uppercase">' +
                                finalWins + ' ' + config.seasonUnit + ' / ' + getTotalGamesFromConfig(config) + ' Races' +
                            '</div>';
                    }

                    if (chem.totalBonus > 0) {
                        messageHtml +=
                            '<div class="inline-flex items-center justify-center gap-1.5 px-3 py-0.5 rounded-full bg-neon/10 border border-neon/30 text-neon font-mono text-[11px] font-bold whitespace-nowrap">' +
                                '⚡ +' + chem.totalBonus + ' CHEMISTRY BOOST APPLIED' +
                            '</div>';
                    }

                    if (tierBadge) {
                        const glowClass = tier.glow ? ' shadow-[0_0_15px_rgba(57,255,20,0.2)]' : '';
                        tierBadge.className = 'absolute top-0 right-0 bg-' + tier.color + '/10 text-' + tier.color + ' font-black px-4 py-1 rounded-bl-xl tracking-widest text-xs border-b border-l border-' + tier.color + '/30' + glowClass;
                    }

                    if (headerText) {
                        headerText.innerText = config.seasonUnit
                            ? ('FINAL SIMULATED RECORD (' + config.seasonUnit.toUpperCase() + ')')
                            : 'FINAL SIMULATED RECORD';
                    }
                    if (recordDisplay) {
                        recordDisplay.innerText = outcome.formatted;
                        recordDisplay.className = 'text-6xl md:text-7xl lg:text-8xl font-black text-white tracking-tighter';
                    }

                    if (gridTitle) {
                        gridTitle.innerHTML = activeMode === config.iqModeKey
                            ? (config.rosterTitle + ' <span class="ml-2 text-neon font-mono text-[10px]">[TELEMETRY UNLOCKED]</span>')
                            : config.rosterTitle;
                    }
                    if (rosterGrid) {
                        rosterGrid.className = 'grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3 font-mono text-[10px] sm:text-xs';
                        config.slots.forEach(function (slot) {
                            const p = roster[slot];
                            const statDisplay = p ? p[config.statKey] : 0;
                            const salarySuffix = (isSalaryCapMode(activeMode) && p && typeof p.draftedSalary === 'number')
                                ? (' <span class="text-purpleAccent ml-1">$' + p.draftedSalary + 'M</span>')
                                : '';
                            rosterGrid.innerHTML +=
                                '<div class="flex justify-between items-center border-b border-white/5 pb-1.5">' +
                                    '<div class="text-slate-500 w-10">' + slot + '</div>' +
                                    '<div class="text-white font-bold">' + (p ? p.name : 'N/A') + '</div>' +
                                    '<div class="text-slate-300 text-[10px] font-mono">' + config.statLabel + ':' + statDisplay + salarySuffix + '</div>' +
                                '</div>';
                        });
                    }
                }

                renderScoutingReportUI();

                if (tierBadge) tierBadge.innerHTML = tierHTML;
                if (messageDisplay) {
                    messageDisplay.className = 'font-mono mt-2 text-sm md:text-lg tracking-wide flex flex-col items-center justify-center gap-2.5';
                    messageDisplay.innerHTML = messageHtml;
                }

                if (activeMode !== 'duel') {
                    const isLoggedIn = await pushToLeaderboard(finalWins, finalLosses, playerTotalScore);
                    const authCard = document.getElementById('auth-action-card');
                    if (!isLoggedIn) {
                        if (authCard) authCard.classList.remove('hidden');
                    } else {
                        if (authCard) authCard.classList.add('hidden');
                        if (messageDisplay) {
                            messageDisplay.innerHTML +=
                                '<div class="mt-2 text-neon text-[10px] sm:text-xs font-mono tracking-widest uppercase flex justify-center items-center gap-2">' +
                                    '<span class="w-2 h-2 rounded-full bg-neon animate-pulse"></span>' +
                                    'Score Synced to Global Ledger' +
                                '</div>';
                        }
                    }
                }

                if (els.btnBackToGames) els.btnBackToGames.classList.add('hidden');
                if (els.screenGame) els.screenGame.classList.add('hidden');
                if (els.screenResults) els.screenResults.classList.remove('hidden');
            }, 1500);
        }

        // --- 9. SHAREABLE DYNASTY IMAGE CARD (HTML5 CANVAS) ---
        function generateDynastyCardCanvas() {
            const canvas = document.createElement('canvas');
            canvas.width = 1200;
            canvas.height = 675;
            const ctx = canvas.getContext('2d');
            if (!ctx) return canvas;

            const accentColor = activeMode === config.iqModeKey
                ? '#39ff14'
                : (activeMode === 'duel' ? '#ef4444' : (isSalaryCapMode(activeMode) ? '#a855f7' : (config.accentHex || '#f59e0b')));

            const chem = calculateRosterChemistry(roster, config);

            const bgGrad = ctx.createLinearGradient(0, 0, 1200, 675);
            bgGrad.addColorStop(0, '#020617');
            bgGrad.addColorStop(0.55, '#0f172a');
            bgGrad.addColorStop(1, '#020617');
            ctx.fillStyle = bgGrad;
            ctx.fillRect(0, 0, 1200, 675);

            const radial = ctx.createRadialGradient(950, 140, 20, 950, 140, 380);
            radial.addColorStop(0, accentColor + '28');
            radial.addColorStop(1, 'rgba(2,6,23,0)');
            ctx.fillStyle = radial;
            ctx.fillRect(0, 0, 1200, 675);

            ctx.strokeStyle = 'rgba(255,255,255,0.14)';
            ctx.lineWidth = 3;
            ctx.strokeRect(24, 24, 1152, 627);

            ctx.fillStyle = accentColor;
            ctx.font = 'bold 18px "Space Mono", monospace';
            ctx.fillText('TERMINAL SOFTWARE // DYNASTY TELEMETRY', 56, 74);

            const sportHeading = (config.sportName + ' ' + config.share.perfectTarget + ' SIMULATOR').toUpperCase();
            ctx.fillStyle = '#ffffff';
            ctx.font = '900 44px "Montserrat", sans-serif';
            ctx.fillText(sportHeading, 56, 126);

            const modeText = activeMode === 'duel'
                ? '1V1 AI DUEL'
                : (activeMode === config.iqModeKey
                    ? config.iqModeKey.toUpperCase()
                    : (activeMode === 'cap_hard' ? 'HARD CAP MODE' : (isSalaryCapMode(activeMode) ? 'NORMAL CAP MODE' : 'CLASSIC MODE')));
            ctx.fillStyle = 'rgba(255,255,255,0.08)';
            ctx.fillRect(910, 68, 230, 48);
            ctx.strokeStyle = accentColor;
            ctx.lineWidth = 2;
            ctx.strokeRect(910, 68, 230, 48);
            ctx.fillStyle = accentColor;
            ctx.font = 'bold 17px "Space Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillText(modeText, 1025, 98);
            ctx.textAlign = 'left';

            ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
            ctx.fillRect(56, 162, 460, 420);
            ctx.strokeStyle = 'rgba(255,255,255,0.1)';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(56, 162, 460, 420);

            ctx.fillStyle = '#94a3b8';
            ctx.font = 'bold 16px "Space Mono", monospace';
            ctx.fillText(activeMode === 'duel' ? '1V1 DUEL OUTCOME' : 'FINAL SIMULATED RECORD', 88, 208);

            const recordStr = activeMode === 'duel'
                ? (finalWins === 1 ? 'VICTORY' : 'DEFEAT')
                : formatSeasonRecord(finalWins, finalLosses, config);
            ctx.fillStyle = '#ffffff';
            ctx.font = '900 84px "Montserrat", sans-serif';
            ctx.fillText(recordStr, 88, 300);

            const tier = resolveTierForWins(finalWins, config);
            const tierStr = activeMode === 'duel'
                ? ('vs. ' + stripMascot(lastRivalTeamName || 'NEURAL NET GM'))
                : ('[' + tier.code + '] ' + tier.label);
            ctx.fillStyle = accentColor;
            ctx.font = 'bold 21px "Space Mono", monospace';
            ctx.fillText(tierStr, 88, 344);

            ctx.fillStyle = chem.totalBonus > 0 ? '#39ff14' : '#64748b';
            ctx.font = 'bold 16px "Space Mono", monospace';
            ctx.fillText('⚡ CHEMISTRY BONUS: +' + chem.totalBonus + ' CHEM', 88, 382);

            const report = generateScoutingReport(roster, config);
            ctx.fillStyle = '#39ff14';
            ctx.font = 'bold 15px "Space Mono", monospace';
            ctx.fillText('✓ STRENGTH: ' + report.strengthTitle, 88, 434);
            ctx.fillStyle = '#cbd5e1';
            ctx.font = '14px "Space Mono", monospace';
            ctx.fillText('  ' + report.strengthDetail, 88, 458);

            ctx.fillStyle = '#ef4444';
            ctx.font = 'bold 15px "Space Mono", monospace';
            ctx.fillText('✕ WEAKNESS: ' + report.weaknessTitle, 88, 506);
            ctx.fillStyle = '#cbd5e1';
            ctx.font = '14px "Space Mono", monospace';
            ctx.fillText('  ' + report.weaknessDetail, 88, 530);

            ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
            ctx.fillRect(544, 162, 596, 420);
            ctx.strokeStyle = 'rgba(255,255,255,0.1)';
            ctx.strokeRect(544, 162, 596, 420);

            ctx.fillStyle = '#94a3b8';
            ctx.font = 'bold 16px "Space Mono", monospace';
            ctx.fillText(config.rosterTitle.toUpperCase(), 576, 206);

            const rowStartY = 232;
            const rowHeight = Math.min(54, Math.floor(320 / config.slots.length));

            config.slots.forEach(function (slot, idx) {
                const y = rowStartY + idx * rowHeight;
                const p = roster[slot];
                const pName = p ? p.name : 'EMPTY';
                const pStat = p ? p[config.statKey] : 0;
                const salaryStr = (isSalaryCapMode(activeMode) && p && typeof p.draftedSalary === 'number')
                    ? (' ($' + p.draftedSalary + 'M)')
                    : '';

                ctx.fillStyle = accentColor + '24';
                ctx.fillRect(576, y, 64, 34);
                ctx.strokeStyle = accentColor;
                ctx.lineWidth = 1.2;
                ctx.strokeRect(576, y, 64, 34);

                ctx.fillStyle = accentColor;
                ctx.font = 'bold 16px "Space Mono", monospace';
                ctx.textAlign = 'center';
                ctx.fillText(slot, 608, y + 23);
                ctx.textAlign = 'left';

                ctx.fillStyle = '#ffffff';
                ctx.font = 'bold 21px "Montserrat", sans-serif';
                ctx.fillText(pName, 660, y + 24);

                ctx.fillStyle = '#cbd5e1';
                ctx.font = 'bold 16px "Space Mono", monospace';
                ctx.textAlign = 'right';
                ctx.fillText(config.statLabel + ': ' + pStat + salaryStr, 1108, y + 23);
                ctx.textAlign = 'left';
            });

            ctx.fillStyle = '#64748b';
            ctx.font = 'bold 16px "Space Mono", monospace';
            ctx.fillText('BUILD YOUR DYNASTY -> ' + config.share.url, 56, 622);

            ctx.fillStyle = accentColor;
            ctx.textAlign = 'right';
            ctx.fillText('TERMINALSOFTWARE.ONLINE', 1140, 622);
            ctx.textAlign = 'left';

            return canvas;
        }

        function formatRosterLines() {
            return config.slots.map(function (slot) {
                const p = roster[slot];
                return slot + ': ' + (p ? p.name : 'N/A');
            }).join('\n');
        }

        async function pushToLeaderboard(wins, losses, totalScore) {
            if (typeof global.db === 'undefined') {
                console.warn('⚠️ pushToLeaderboard: window.db is undefined. Operating in Guest Mode.');
                return false;
            }

            try {
                const authResp = await global.db.auth.getSession();
                const session = authResp && authResp.data ? authResp.data.session : null;
                const authError = authResp ? authResp.error : null;

                if (authError || !session || !session.user) {
                    return false;
                }

                const payload = buildLeaderboardPayload(session.user, activeMode, wins, losses, totalScore, config);
                const insertResp = await global.db.from(config.leaderboardTable).insert([payload]);

                if (insertResp && insertResp.error) {
                    console.error('🚨 Leaderboard Database Push Failed:', insertResp.error);
                    return true;
                }
                return true;
            } catch (err) {
                console.error('🚨 Critical Database connection error:', err);
                return false;
            }
        }

        async function checkLeaderboardAuth() {
            if (typeof global.db !== 'undefined') {
                try {
                    const authResp = await global.db.auth.getSession();
                    const session = authResp && authResp.data ? authResp.data.session : null;
                    const signupBtn = document.getElementById('lb-signup-btn');
                    if (!signupBtn) return;
                    if (session && session.user) {
                        signupBtn.classList.add('hidden');
                    } else {
                        signupBtn.classList.remove('hidden');
                    }
                } catch (e) {
                    console.warn('Auth check warning:', e);
                }
            }
        }

        async function fetchLeaderboardData() {
            const els = getElements();
            const tabClassic = document.getElementById('tab-classic');
            const tabIQ = document.getElementById(config.iqTabId) ||
                document.getElementById('tab-' + config.iqModeKey) ||
                document.getElementById('tab-gridironiq') ||
                document.getElementById('tab-hoopiq');

            if (tabClassic && tabIQ) {
                if (currentLbMode === 'classic') {
                    tabClassic.className = 'px-6 py-2 border border-amberAccent text-amberAccent bg-amberAccent/10 rounded-xl font-bold tracking-widest uppercase text-xs transition-all ' + config.classicTabShadowClass;
                    tabIQ.className = 'px-6 py-2 border border-slate-600 text-slate-500 rounded-xl font-bold tracking-widest uppercase text-xs hover:text-white hover:border-white/30 transition-all';
                } else {
                    tabIQ.className = 'px-6 py-2 border border-neon text-neon bg-neon/10 rounded-xl font-bold tracking-widest uppercase text-xs transition-all shadow-[0_0_15px_rgba(57,255,20,0.2)]';
                    tabClassic.className = 'px-6 py-2 border border-slate-600 text-slate-500 rounded-xl font-bold tracking-widest uppercase text-xs hover:text-white hover:border-white/30 transition-all';
                }
            }

            const btnAll = document.getElementById('time-all');
            const btnDaily = document.getElementById('time-daily');
            const btnWeekly = document.getElementById('time-weekly');

            [btnAll, btnDaily, btnWeekly].forEach(function (btn) {
                if (btn) {
                    btn.className = 'px-3 py-1 rounded-full text-[10px] font-bold tracking-widest uppercase text-slate-500 hover:text-white transition-all';
                }
            });

            if (currentLbTime === 'all_time' && btnAll) btnAll.className = 'px-3 py-1 rounded-full text-[10px] font-bold tracking-widest uppercase bg-white/10 text-white transition-all';
            if (currentLbTime === 'daily' && btnDaily) btnDaily.className = 'px-3 py-1 rounded-full text-[10px] font-bold tracking-widest uppercase bg-white/10 text-white transition-all';
            if (currentLbTime === 'weekly' && btnWeekly) btnWeekly.className = 'px-3 py-1 rounded-full text-[10px] font-bold tracking-widest uppercase bg-white/10 text-white transition-all';

            if (els.podiumContainer) els.podiumContainer.innerHTML = '';
            if (els.leaderboardBody) {
                els.leaderboardBody.innerHTML = '<tr><td colspan="4" class="py-12 text-center text-slate-500 font-mono animate-pulse">QUERYING MATRIX...</td></tr>';
            }

            if (typeof global.db === 'undefined') {
                if (els.leaderboardBody) {
                    els.leaderboardBody.innerHTML = '<tr><td colspan="4" class="py-12 text-center text-redAccent font-mono">DATABASE OFFLINE (GUEST MODE)</td></tr>';
                }
                return;
            }

            try {
                let query = global.db.from(config.leaderboardTable).select('*').eq('mode', currentLbMode);

                const now = new Date();
                if (currentLbTime === 'daily') {
                    const yesterday = new Date(now.getTime() - (24 * 60 * 60 * 1000));
                    query = query.gte('created_at', yesterday.toISOString());
                } else if (currentLbTime === 'weekly') {
                    const lastWeek = new Date(now.getTime() - (7 * 24 * 60 * 60 * 1000));
                    query = query.gte('created_at', lastWeek.toISOString());
                }

                query = query
                    .order('wins', { ascending: false })
                    .order(config.dbStatColumn, { ascending: false })
                    .limit(50);

                const result = await query;
                const data = result ? result.data : null;
                const error = result ? result.error : null;

                if (error) throw error;
                if (!data || data.length === 0) {
                    if (els.leaderboardBody) {
                        els.leaderboardBody.innerHTML = '<tr><td colspan="4" class="py-12 text-center text-slate-500 font-mono">NO RECORDS FOUND FOR THIS TIMEFRAME</td></tr>';
                    }
                    return;
                }

                const top3 = data.slice(0, 3);
                const rest = data.slice(3);

                const podiumOrder = [
                    { player: top3[1], rank: 2, color: 'cyanAccent', bg: 'bg-cyanAccent/10', border: 'border-cyanAccent/50', medal: '🥈', height: 'h-24 sm:h-32' },
                    { player: top3[0], rank: 1, color: 'amberAccent', bg: 'bg-amberAccent/10', border: 'border-amberAccent/50', medal: '👑', height: 'h-32 sm:h-40' },
                    { player: top3[2], rank: 3, color: 'purpleAccent', bg: 'bg-purpleAccent/10', border: 'border-purpleAccent/50', medal: '🥉', height: 'h-16 sm:h-24' }
                ];

                let podiumHtml = '';
                podiumOrder.forEach(function (item) {
                    if (!item.player) {
                        podiumHtml += '<div class="flex flex-col items-center justify-end opacity-20"><div class="w-12 h-12 sm:w-16 sm:h-16 rounded-full bg-white/5 mb-3 sm:mb-4"></div><div class="w-full ' + item.height + ' bg-white/5 rounded-t-2xl"></div></div>';
                        return;
                    }
                    const p = item.player;
                    const rawHandle = p.operator_handle || (p.user_email ? p.user_email.split('@')[0] : 'GUEST');
                    const handle = rawHandle.length > 15 ? rawHandle.substring(0, 15) + '...' : rawHandle;
                    const initials = rawHandle.substring(0, 2).toUpperCase();
                    const statVal = p[config.dbStatColumn] !== undefined ? p[config.dbStatColumn] : 0;

                    podiumHtml +=
                        '<div class="flex flex-col items-center justify-end transform transition hover:-translate-y-2">' +
                            '<div class="relative mb-2 sm:mb-3 group cursor-default">' +
                                '<div class="absolute inset-0 ' + item.bg + ' blur-xl rounded-full transition-all group-hover:blur-2xl"></div>' +
                                '<div class="w-12 h-12 sm:w-16 sm:h-16 rounded-full border-2 ' + item.border + ' bg-studio flex items-center justify-center relative z-10 shadow-[0_0_15px_currentColor] text-' + item.color + '">' +
                                    '<span class="font-black text-lg sm:text-xl tracking-tighter">' + initials + '</span>' +
                                    '<div class="absolute -top-2 -right-2 text-base sm:text-xl filter drop-shadow-md">' + item.medal + '</div>' +
                                '</div>' +
                            '</div>' +
                            '<div class="text-white font-bold text-[10px] sm:text-xs truncate w-full text-center px-1 mb-1">' + handle + '</div>' +
                            '<div class="text-' + item.color + ' font-mono font-black text-sm sm:text-base leading-none mb-1">' + p.wins + '-' + p.losses + '</div>' +
                            '<div class="text-slate-500 font-mono text-[8px] sm:text-[9px] uppercase tracking-widest mb-3 sm:mb-4">' + config.statLabel + ': ' + statVal + '</div>' +
                            '<div class="w-full ' + item.height + ' ' + item.bg + ' border-t border-l border-r ' + item.border + ' rounded-t-xl sm:rounded-t-2xl flex items-start justify-center pt-3 sm:pt-4 relative overflow-hidden">' +
                                '<div class="absolute inset-0 bg-gradient-to-b from-white/10 to-transparent pointer-events-none"></div>' +
                                '<div class="font-black text-2xl sm:text-4xl text-white/20 relative z-10">' + item.rank + '</div>' +
                            '</div>' +
                        '</div>';
                });

                if (els.podiumContainer) els.podiumContainer.innerHTML = podiumHtml;

                if (rest.length === 0) {
                    if (els.leaderboardBody) {
                        els.leaderboardBody.innerHTML = '<tr><td colspan="4" class="py-12 text-center text-slate-600 font-mono text-[10px] uppercase tracking-widest">No further operators found.</td></tr>';
                    }
                } else {
                    let tableHtml = '';
                    rest.forEach(function (row, index) {
                        const rank = index + 4;
                        const rawHandle = row.operator_handle || (row.user_email ? row.user_email.split('@')[0] : 'GUEST');
                        const safeHandle = rawHandle.length > 20 ? rawHandle.substring(0, 20) + '...' : rawHandle;
                        const statVal = row[config.dbStatColumn] !== undefined ? row[config.dbStatColumn] : 0;

                        tableHtml +=
                            '<tr class="hover:bg-white/5 transition-colors border-b border-white/5 group">' +
                                '<td class="py-3 px-4 text-slate-500 font-bold w-16 text-center group-hover:text-white transition-colors">#' + rank + '</td>' +
                                '<td class="py-3 px-4 text-slate-300 font-medium text-left group-hover:text-white transition-colors">' + safeHandle + '</td>' +
                                '<td class="py-3 px-4 text-cyanAccent font-mono font-bold text-center">' + row.wins + '-' + row.losses + '</td>' +
                                '<td class="py-3 px-4 text-slate-500 font-mono text-right text-[10px] group-hover:text-slate-400 transition-colors">' + statVal + '</td>' +
                            '</tr>';
                    });
                    if (els.leaderboardBody) els.leaderboardBody.innerHTML = tableHtml;
                }
            } catch (err) {
                console.error('Leaderboard Error:', err);
                if (els.leaderboardBody) {
                    els.leaderboardBody.innerHTML = '<tr><td colspan="4" class="py-12 text-center text-redAccent font-mono">CRITICAL ERROR: FAILED TO RETRIEVE TELEMETRY</td></tr>';
                }
            }
        }

        // --- GLOBAL WINDOW HANDLERS ---
        global.toggleHowToPlay = function () {
            const els = getElements();
            if (!els.howToContent) return;
            const isHidden = els.howToContent.classList.contains('hidden');
            if (isHidden) {
                els.howToContent.classList.remove('hidden');
                if (els.howToToggleBtn) els.howToToggleBtn.setAttribute('aria-expanded', 'true');
                if (els.howToChevron) els.howToChevron.style.transform = 'rotate(180deg)';
            } else {
                els.howToContent.classList.add('hidden');
                if (els.howToToggleBtn) els.howToToggleBtn.setAttribute('aria-expanded', 'false');
                if (els.howToChevron) els.howToChevron.style.transform = 'rotate(0deg)';
            }
        };

        global.startGame = function (mode, subDifficulty) {
            const els = getElements();
            if (mode === 'cap') {
                activeMode = subDifficulty === 'hard' ? 'cap_hard' : 'cap_normal';
            } else {
                activeMode = mode;
            }

            if (els.btnBackToGames) els.btnBackToGames.classList.add('hidden');
            if (els.screenLobby) els.screenLobby.classList.add('hidden');
            if (els.screenResults) els.screenResults.classList.add('hidden');
            if (els.screenLeaderboard) els.screenLeaderboard.classList.add('hidden');
            if (els.screenGame) els.screenGame.classList.remove('hidden');

            renderFormationBoard();
            updateProjectedRecordUI();

            if (els.btnSpin) {
                if (activeMode === config.iqModeKey) {
                    els.btnSpin.className = 'bg-neon text-background font-black px-8 py-2.5 rounded-xl uppercase text-sm tracking-widest hover:bg-green-400 transition-colors shadow-[0_0_15px_rgba(57,255,20,0.4)]';
                } else if (activeMode === 'duel') {
                    els.btnSpin.className = 'bg-redAccent text-white font-black px-8 py-2.5 rounded-xl uppercase text-sm tracking-widest hover:bg-red-500 transition-colors shadow-[0_0_15px_rgba(239,68,68,0.4)]';
                } else if (isSalaryCapMode(activeMode)) {
                    els.btnSpin.className = 'bg-purpleAccent text-white font-black px-8 py-2.5 rounded-xl uppercase text-sm tracking-widest hover:bg-purple-500 transition-colors shadow-[0_0_15px_rgba(168,85,247,0.4)]';
                } else {
                    els.btnSpin.className = 'bg-amberAccent text-background font-black px-8 py-2.5 rounded-xl uppercase text-sm tracking-widest ' + config.classicHoverClass + ' transition-colors ' + config.classicShadowClass;
                }
            }
        };

        global.resetGame = function () {
            const els = getElements();
            cityRespinsLeft = 2;
            yearRespinsLeft = 2;
            currentRoll = null;
            activePosFilter = 'ALL';
            config.slots.forEach(function (slot) {
                roster[slot] = null;
            });

            if (els.respinCityCounter) els.respinCityCounter.innerText = cityRespinsLeft;
            if (els.respinYearCounter) els.respinYearCounter.innerText = yearRespinsLeft;
            if (els.rerollCounter) els.rerollCounter.innerText = cityRespinsLeft + yearRespinsLeft;

            if (els.btnRespinCity) {
                els.btnRespinCity.disabled = false;
                els.btnRespinCity.classList.remove('opacity-40', 'cursor-not-allowed');
                els.btnRespinCity.classList.add('hidden');
            }
            if (els.btnRespinYear) {
                els.btnRespinYear.disabled = false;
                els.btnRespinYear.classList.remove('opacity-40', 'cursor-not-allowed');
                els.btnRespinYear.classList.add('hidden');
            }
            if (els.btnReroll) {
                els.btnReroll.disabled = false;
                els.btnReroll.classList.remove('opacity-50', 'cursor-not-allowed', 'hidden');
            }

            if (els.rollCityDisplay) {
                els.rollCityDisplay.innerHTML = '<span class="animate-pulse text-slate-500">AWAITING SPIN...</span>';
            }
            if (els.rollYearDisplay) {
                els.rollYearDisplay.innerHTML = '<span class="animate-pulse text-slate-500">----</span>';
            }
            if (els.spinnerDisplay) {
                els.spinnerDisplay.innerHTML = '<span class="animate-pulse">AWAITING SPIN...</span>';
            }

            if (els.btnSpin) {
                els.btnSpin.classList.remove('hidden');
                els.btnSpin.innerText = 'Spin Wheel';
            }
            if (els.draftOptionsContainer) {
                els.draftOptionsContainer.classList.add('hidden');
            }

            renderFormationBoard();
            updateProjectedRecordUI();
            updatePersonalBestBadgesUI();

            if (els.btnSimulate) {
                els.btnSimulate.disabled = true;
                els.btnSimulate.innerText = 'Draft Incomplete';
                els.btnSimulate.className = 'w-full mt-3 bg-slate-800 text-slate-500 font-black py-3 rounded-xl uppercase text-sm tracking-widest cursor-not-allowed transition-colors';
            }

            if (els.btnBackToGames) els.btnBackToGames.classList.remove('hidden');
            if (els.screenResults) els.screenResults.classList.add('hidden');
            if (els.screenGame) els.screenGame.classList.add('hidden');
            if (els.screenLeaderboard) els.screenLeaderboard.classList.add('hidden');
            if (els.screenLobby) els.screenLobby.classList.remove('hidden');
        };

        global.shareSquad = function () {
            const btn = document.getElementById('btn-share');
            const rosterLines = formatRosterLines();
            const chem = calculateRosterChemistry(roster, config);
            const chemLine = chem.totalBonus > 0 ? ('\n⚡ Chemistry: +' + chem.totalBonus + ' CHEM') : '';
            let shareText = '';

            if (activeMode === 'duel') {
                const outcome = finalWins === 1 ? 'Defeated' : 'Destroyed by';
                shareText = config.share.duelTitle + '\nI just ' + outcome + ' the Neural Net GM!' + chemLine + '\n\n' + rosterLines + '\n\nCan you beat the AI? ' + config.share.url;
            } else {
                const modeName = activeMode === config.iqModeKey
                    ? config.iqModeLabel
                    : (activeMode === 'cap_hard' ? '💰 Hard Cap' : (isSalaryCapMode(activeMode) ? '💰 Normal Cap' : '💯 Classic'));
                shareText = config.share.simTitle + '\n🏆 Record: ' + formatSeasonRecord(finalWins, finalLosses, config) + '\n' + modeName + chemLine + '\n\n' + rosterLines + '\n\nCan you beat the math? ' + config.share.url;
            }

            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(shareText).then(function () {
                    if (!btn) return;
                    const originalText = btn.innerHTML;
                    btn.innerHTML = '<span>✅</span> Copied!';
                    btn.classList.replace('bg-cyanAccent', 'bg-neon');
                    btn.classList.replace('hover:bg-cyan-400', 'hover:bg-green-400');
                    setTimeout(function () {
                        btn.innerHTML = originalText;
                        btn.classList.replace('bg-neon', 'bg-cyanAccent');
                        btn.classList.replace('hover:bg-green-400', 'hover:bg-cyan-400');
                    }, 3000);
                }).catch(function (err) {
                    console.error('Clipboard failed', err);
                });
            }
        };

        global.copySquadImage = function () {
            const btn = document.getElementById('btn-copy-image');
            const canvas = generateDynastyCardCanvas();

            function flashCopied(label) {
                if (!btn) return;
                const orig = btn.innerHTML;
                btn.innerHTML = label;
                setTimeout(function () {
                    btn.innerHTML = orig;
                }, 3000);
            }

            if (canvas.toBlob && navigator.clipboard && typeof global.ClipboardItem !== 'undefined') {
                canvas.toBlob(function (blob) {
                    if (!blob) {
                        global.shareSquad();
                        flashCopied('Copied Text!');
                        return;
                    }
                    navigator.clipboard.write([new global.ClipboardItem({ 'image/png': blob })]).then(function () {
                        flashCopied('✅ Image Copied!');
                    }).catch(function () {
                        global.shareSquad();
                        flashCopied('✅ Text Copied!');
                    });
                }, 'image/png');
            } else {
                global.shareSquad();
                flashCopied('✅ Text Copied!');
            }
        };

        global.saveSquadImage = function () {
            const btn = document.getElementById('btn-save-image');
            const canvas = generateDynastyCardCanvas();
            const dataUrl = canvas.toDataURL('image/png');
            const link = document.createElement('a');
            const recordSlug = activeMode === 'duel' ? (finalWins === 1 ? 'victory' : 'defeat') : (finalWins + '-' + finalLosses);
            link.download = 'terminal-' + config.sportId + '-dynasty-' + recordSlug + '.png';
            link.href = dataUrl;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

            if (btn) {
                const orig = btn.innerHTML;
                btn.innerHTML = '✅ Saved PNG!';
                setTimeout(function () {
                    btn.innerHTML = orig;
                }, 3000);
            }
        };

        global.createChallenge = function () {
            const btn = document.getElementById('btn-challenge');
            const modeName = activeMode === config.iqModeKey
                ? config.iqModeLabel
                : (activeMode === 'cap_hard' ? '💰 Hard Cap' : (isSalaryCapMode(activeMode) ? '💰 Normal Cap' : '💯 Classic'));
            const rosterLines = formatRosterLines();
            const shareText = config.share.challengeTitle + '\nMy Dynasty went ' + formatSeasonRecord(finalWins, finalLosses, config) + ' (' + modeName + ').\n\n' + rosterLines + '\n\nThink you can draft a better ' + config.share.perfectTarget + ' squad? Prove it: ' + config.share.url;

            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(shareText).then(function () {
                    if (!btn) return;
                    const originalText = btn.innerHTML;
                    btn.innerHTML = 'Copied!';
                    btn.classList.replace('bg-redAccent', 'bg-neon');
                    btn.classList.replace('hover:bg-red-500', 'hover:bg-green-400');
                    setTimeout(function () {
                        btn.innerHTML = originalText;
                        btn.classList.replace('bg-neon', 'bg-redAccent');
                        btn.classList.replace('hover:bg-green-400', 'hover:bg-red-500');
                    }, 3000);
                }).catch(function (err) {
                    console.error('Clipboard failed', err);
                });
            }
        };

        global.viewLeaderboard = function () {
            const els = getElements();
            if (els.btnBackToGames) els.btnBackToGames.classList.add('hidden');
            if (els.screenLobby) els.screenLobby.classList.add('hidden');
            if (els.screenGame) els.screenGame.classList.add('hidden');
            if (els.screenResults) els.screenResults.classList.add('hidden');
            if (els.screenLeaderboard) els.screenLeaderboard.classList.remove('hidden');

            checkLeaderboardAuth();
            fetchLeaderboardData();
        };

        global.changeLeaderboardMode = function (mode) {
            currentLbMode = mode;
            fetchLeaderboardData();
        };

        global.changeLeaderboardTime = function (timeRange) {
            currentLbTime = timeRange;
            fetchLeaderboardData();
        };

        global.generateDynastyCardCanvas = generateDynastyCardCanvas;

        async function loadDataAndBind() {
            const els = getElements();
            updatePersonalBestBadgesUI();
            renderFormationBoard();

            if (els.howToToggleBtn && !els.howToToggleBtn.hasAttribute('data-bound')) {
                els.howToToggleBtn.setAttribute('data-bound', 'true');
                els.howToToggleBtn.addEventListener('click', global.toggleHowToPlay);
            }

            try {
                const response = await fetch(config.dataUrl);
                database = await response.json();
                Object.keys(database).forEach(function (teamKey) {
                    const list = database[teamKey];
                    if (Array.isArray(list)) {
                        list.forEach(function (p) {
                            if (p && !p.position && p.pos) p.position = p.pos;
                            if (p && !p.pos && p.position) p.pos = p.position;
                        });
                    }
                });
                availableTeams = Object.keys(database);
                parsedTeamIndex = buildParsedTeamIndex(availableTeams);

                if (els.btnSpin) els.btnSpin.addEventListener('click', handleInitialSpin);
                if (els.btnRespinCity) els.btnRespinCity.addEventListener('click', handleRespinCity);
                if (els.btnRespinYear) els.btnRespinYear.addEventListener('click', handleRespinYear);
                if (els.btnReroll) els.btnReroll.addEventListener('click', handleRespinCity);
                if (els.btnSimulate) els.btnSimulate.addEventListener('click', runSimulation);
            } catch (error) {
                if (els.rollCityDisplay) els.rollCityDisplay.innerHTML = '<span class="text-redAccent">ERROR: OFFLINE</span>';
                if (els.spinnerDisplay) {
                    els.spinnerDisplay.innerHTML = '<span class="text-redAccent">ERROR: DATABASE OFFLINE</span>';
                }
            }
        }

        if (typeof document !== 'undefined') {
            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', loadDataAndBind);
            } else {
                loadDataAndBind();
            }
        }

        return {
            config: config,
            roster: roster,
            getActiveMode: function () { return activeMode; },
            getCurrentLbMode: function () { return currentLbMode; },
            draftPlayer: draftPlayer,
            updateProjectedRecordUI: updateProjectedRecordUI,
            renderFormationBoard: renderFormationBoard,
            generateDynastyCardCanvas: generateDynastyCardCanvas
        };
    }

    global.initDynastyEngine = initDynastyEngine;

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = {
            initDynastyEngine: initDynastyEngine,
            stripMascot: stripMascot,
            parseTeamKey: parseTeamKey,
            detectManufacturerInString: detectManufacturerInString,
            buildParsedTeamIndex: buildParsedTeamIndex,
            pickRespinYearKey: pickRespinYearKey,
            pickRespinCityKey: pickRespinCityKey,
            countYearsForCity: countYearsForCity,
            getEligibleSlots: getEligibleSlots,
            isPositionAvailableInRoster: isPositionAvailableInRoster,
            resolveSlotForPosition: resolveSlotForPosition,
            normalizeFilterPosition: normalizeFilterPosition,
            positionMatchesFilter: positionMatchesFilter,
            compactPlayerName: compactPlayerName,
            isSalaryCapMode: isSalaryCapMode,
            getSalaryCapLimit: getSalaryCapLimit,
            calculatePlayerSalary: calculatePlayerSalary,
            calculateCapStatus: calculateCapStatus,
            extractPlayerOrigin: extractPlayerOrigin,
            calculateRosterChemistry: calculateRosterChemistry,
            formatSeasonRecord: formatSeasonRecord,
            getFormationCoordinates: getFormationCoordinates,
            getFormationSvgBackground: getFormationSvgBackground,
            calculateRosterScore: calculateRosterScore,
            calculateProjectedRecord: calculateProjectedRecord,
            simulateSeasonOutcome: simulateSeasonOutcome,
            resolveTierForWins: resolveTierForWins,
            generateScoutingReport: generateScoutingReport,
            getPersonalBestKey: getPersonalBestKey,
            readPersonalBest: readPersonalBest,
            savePersonalBestIfHigher: savePersonalBestIfHigher,
            buildLeaderboardPayload: buildLeaderboardPayload
        };
    }
})(typeof window !== 'undefined' ? window : globalThis);
