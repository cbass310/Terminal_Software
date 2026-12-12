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

    function buildRosterSnapshot(roster, config) {
        if (!roster || typeof roster !== 'object') return [];
        const slots = (config && Array.isArray(config.slots) && config.slots.length > 0)
            ? config.slots
            : Object.keys(roster);
        const statKey = (config && config.statKey) || 'av_score';
        const precision = (config && typeof config.statPrecision === 'number') ? config.statPrecision : 1;
        const factor = Math.pow(10, precision);

        const snapshot = [];
        for (let i = 0; i < slots.length; i++) {
            const slot = slots[i];
            const p = roster[slot];
            if (!p) continue;

            const origin = extractPlayerOrigin(p);
            let era = '';
            if (p.teamKey) {
                era = stripMascot(p.teamKey);
            } else if (origin.year && origin.city) {
                era = origin.year + ' ' + origin.city;
            } else {
                era = origin.year || origin.city || origin.decadeLabel || '';
            }

            const rawVal = Number(p[statKey] || 0);
            const cleanScore = Number.isFinite(rawVal) ? Math.round(rawVal * factor) / factor : 0;

            snapshot.push({
                pos: String(slot),
                name: String(p.name || 'UNKNOWN'),
                era: String(era),
                score: cleanScore
            });
        }
        return snapshot;
    }

    function computeRunXpEstimate(wins, losses, mode) {
        if (global.OperatorLegacy && typeof global.OperatorLegacy.computeRunXP === 'function') {
            return global.OperatorLegacy.computeRunXP({ wins: wins, losses: losses, mode: mode });
        }
        const w = Math.max(0, Number(wins) || 0);
        const l = Math.max(0, Number(losses) || 0);
        const winPct = w / Math.max(1, w + l);
        const modeStr = String(mode || '').toLowerCase();
        const modeMult = modeStr.includes('iq') ? 1.25 : ((modeStr.includes('1v1') || modeStr.includes('duel')) ? 1.15 : 1.0);
        const perfectBonus = (l === 0 && w > 0) ? 500 : 0;
        return Math.round((150 + winPct * 350) * modeMult) + perfectBonus;
    }

    function buildLeaderboardPayload(sessionUser, activeMode, wins, losses, totalScore, config, roster) {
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
        if (roster && typeof roster === 'object') {
            payload.roster_json = buildRosterSnapshot(roster, config);
        }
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

    // --- 8B. CUSTOM COLOR-CODED SPORT SVG EMBLEM ENGINE & CHAMPIONSHIP TROPHY SVGS (ZERO IP RISK) ---
    const CITY_OEM_COLOR_MAP = {
        'LAS VEGAS': ['#1e293b', '#cbd5e1'],
        'OAKLAND': ['#1e293b', '#cbd5e1'],
        'BALTIMORE': ['#581c87', '#f59e0b'],
        'KANSAS CITY': ['#dc2626', '#facc15'],
        'DALLAS': ['#1d4ed8', '#e2e8f0'],
        'GREEN BAY': ['#15803d', '#facc15'],
        'BOSTON': ['#16a34a', '#ffffff'],
        'NEW ENGLAND': ['#1e3a8a', '#ef4444'],
        'CHICAGO': ['#dc2626', '#111827'],
        'LOS ANGELES': ['#7e22ce', '#facc15'],
        'NEW YORK': ['#1e3a8a', '#ef4444'],
        'BROOKLYN': ['#18181b', '#f8fafc'],
        'DETROIT': ['#b91c1c', '#f8fafc'],
        'MIAMI': ['#06b6d4', '#f97316'],
        'FLORIDA': ['#06b6d4', '#f97316'],
        'SAN FRANCISCO': ['#b91c1c', '#facc15'],
        'GOLDEN STATE': ['#1d4ed8', '#facc15'],
        'PITTSBURGH': ['#facc15', '#111827'],
        'PHILADELPHIA': ['#047857', '#e2e8f0'],
        'SEATTLE': ['#0284c7', '#39ff14'],
        'DENVER': ['#ea580c', '#1e3a8a'],
        'COLORADO': ['#881337', '#38bdf8'],
        'MINNESOTA': ['#6d28d9', '#facc15'],
        'ATLANTA': ['#dc2626', '#facc15'],
        'HOUSTON': ['#b91c1c', '#38bdf8'],
        'TAMPA BAY': ['#dc2626', '#fbbf24'],
        'TAMPA': ['#dc2626', '#fbbf24'],
        'WASHINGTON': ['#7f1d1d', '#f59e0b'],
        'CLEVELAND': ['#ea580c', '#facc15'],
        'CINCINNATI': ['#f97316', '#111827'],
        'BUFFALO': ['#2563eb', '#ef4444'],
        'INDIANAPOLIS': ['#1d4ed8', '#ffffff'],
        'INDIANA': ['#1d4ed8', '#facc15'],
        'ARIZONA': ['#b91c1c', '#f59e0b'],
        'PHOENIX': ['#7e22ce', '#f97316'],
        'CAROLINA': ['#0284c7', '#e2e8f0'],
        'CHARLOTTE': ['#0d9488', '#a855f7'],
        'NEW ORLEANS': ['#ca8a04', '#0f172a'],
        'JACKSONVILLE': ['#0d9488', '#eab308'],
        'TENNESSEE': ['#0284c7', '#ef4444'],
        'NASHVILLE': ['#eab308', '#1e3a8a'],
        'ST. LOUIS': ['#dc2626', '#facc15'],
        'ST LOUIS': ['#dc2626', '#facc15'],
        'SAN DIEGO': ['#0284c7', '#facc15'],
        'SAN ANTONIO': ['#334155', '#e2e8f0'],
        'MILWAUKEE': ['#15803d', '#fef08a'],
        'TORONTO': ['#1d4ed8', '#ffffff'],
        'MONTREAL': ['#dc2626', '#1d4ed8'],
        'EDMONTON': ['#1d4ed8', '#f97316'],
        'VANCOUVER': ['#1d4ed8', '#10b981'],
        'CALGARY': ['#dc2626', '#facc15'],
        'WINNIPEG': ['#1e3a8a', '#38bdf8'],
        'OTTAWA': ['#dc2626', '#facc15'],
        'VEGAS': ['#ca8a04', '#1e293b'],
        'SAN JOSE': ['#0d9488', '#f97316'],
        'ANAHEIM': ['#ea580c', '#facc15'],
        'DALLAS STARS': ['#15803d', '#facc15'],
        'ORLANDO': ['#2563eb', '#e2e8f0'],
        'PORTLAND': ['#dc2626', '#e2e8f0'],
        'SACRAMENTO': ['#7e22ce', '#cbd5e1'],
        'UTAH': ['#1e3a8a', '#facc15'],
        'MEMPHIS': ['#0284c7', '#38bdf8'],
        'OKLAHOMA CITY': ['#0284c7', '#f97316'],
        'CHEVROLET': ['#eab308', '#111827'],
        'CHEVY': ['#eab308', '#111827'],
        'HENDRICK': ['#eab308', '#dc2626'],
        'RCR': ['#111827', '#dc2626'],
        'DEI': ['#dc2626', '#111827'],
        'STEWART-HAAS': ['#dc2626', '#facc15'],
        'TRACKHOUSE': ['#06b6d4', '#f97316'],
        'JUNIOR': ['#2563eb', '#facc15'],
        'FORD': ['#2563eb', '#f8fafc'],
        'ROUSH': ['#2563eb', '#ef4444'],
        'PENSKE': ['#facc15', '#dc2626'],
        'WOOD': ['#dc2626', '#facc15'],
        'YATES': ['#2563eb', '#f97316'],
        'KULWICKI': ['#f97316', '#ffffff'],
        'TOYOTA': ['#dc2626', '#e2e8f0'],
        'GIBBS': ['#dc2626', '#facc15'],
        '23XI': ['#dc2626', '#38bdf8'],
        'TRUX': ['#ea580c', '#111827'],
        'DODGE': ['#b91c1c', '#94a3b8'],
        'PETTY': ['#0284c7', '#ef4444'],
        'EVERNHAM': ['#dc2626', '#ffffff'],
        'PONTIAC': ['#f97316', '#1e293b'],
        'PLYMOUTH': ['#0284c7', '#facc15'],
        'HUDSON': ['#1e3a8a', '#facc15'],
        'BUICK': ['#ca8a04', '#111827'],
        'OLDSMOBILE': ['#dc2626', '#e2e8f0'],
        'MERCURY': ['#2563eb', '#facc15'],
        'YOUR DYNASTY': ['#06b6d4', '#39ff14'],
        'USER_DYNASTY': ['#06b6d4', '#39ff14']
    };

    const FALLBACK_EMBLEM_PALETTES = [
        ['#dc2626', '#facc15'],
        ['#2563eb', '#e2e8f0'],
        ['#16a34a', '#ffffff'],
        ['#7e22ce', '#f59e0b'],
        ['#0284c7', '#39ff14'],
        ['#ea580c', '#f8fafc'],
        ['#0d9488', '#facc15'],
        ['#b91c1c', '#38bdf8'],
        ['#ca8a04', '#f8fafc'],
        ['#4f46e5', '#38bdf8'],
        ['#059669', '#fbbf24'],
        ['#e11d48', '#fde047']
    ];

    function resolveEmblemColors(cityOrOem) {
        if (!cityOrOem || typeof cityOrOem !== 'string') {
            return ['#06b6d4', '#39ff14'];
        }
        const cleaned = stripMascot(cityOrOem)
            .replace(/^\d{4}\s+/, '')
            .trim()
            .toUpperCase();

        if (CITY_OEM_COLOR_MAP[cleaned]) {
            return CITY_OEM_COLOR_MAP[cleaned];
        }

        const mfg = detectManufacturerInString(cleaned);
        if (mfg && CITY_OEM_COLOR_MAP[mfg.toUpperCase()]) {
            return CITY_OEM_COLOR_MAP[mfg.toUpperCase()];
        }

        const keys = Object.keys(CITY_OEM_COLOR_MAP);
        for (let i = 0; i < keys.length; i++) {
            const k = keys[i];
            if (cleaned.indexOf(k) !== -1 || k.indexOf(cleaned) !== -1) {
                return CITY_OEM_COLOR_MAP[k];
            }
        }

        let hash = 0;
        for (let c = 0; c < cleaned.length; c++) {
            hash = ((hash << 5) - hash) + cleaned.charCodeAt(c);
            hash |= 0;
        }
        const paletteIdx = Math.abs(hash) % FALLBACK_EMBLEM_PALETTES.length;
        return FALLBACK_EMBLEM_PALETTES[paletteIdx];
    }

    function getTeamEmblemSvg(sportId, cityOrOem, sizeClass) {
        const normSport = normalizeSportId(sportId);
        const cls = sizeClass || 'w-6 h-6';
        const colors = resolveEmblemColors(cityOrOem);
        const primary = colors[0];
        const secondary = colors[1];

        if (normSport === 'hardwood') {
            // Basketball Emblem SVG (colored basketball with seam lines + subtle outer glow ring)
            return (
                '<svg viewBox="0 0 36 36" class="' + cls + ' shrink-0 inline-block" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
                    '<circle cx="18" cy="18" r="15.5" stroke="' + secondary + '" stroke-opacity="0.4" stroke-width="1.2"/>' +
                    '<circle cx="18" cy="18" r="13" fill="' + primary + '" stroke="' + secondary + '" stroke-width="1.8"/>' +
                    '<path d="M 5 18 H 31" stroke="' + secondary + '" stroke-width="1.6" stroke-linecap="round"/>' +
                    '<path d="M 18 5 V 31" stroke="' + secondary + '" stroke-width="1.6" stroke-linecap="round"/>' +
                    '<path d="M 9.5 8.5 C 14.5 13, 14.5 23, 9.5 27.5" stroke="' + secondary + '" stroke-width="1.6" stroke-linecap="round" fill="none"/>' +
                    '<path d="M 26.5 8.5 C 21.5 13, 21.5 23, 26.5 27.5" stroke="' + secondary + '" stroke-width="1.6" stroke-linecap="round" fill="none"/>' +
                '</svg>'
            );
        }

        if (normSport === 'baseball') {
            // Stitched Baseball / Cap Shield SVG
            return (
                '<svg viewBox="0 0 36 36" class="' + cls + ' shrink-0 inline-block" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
                    '<path d="M18 3 L31 8.5 V18.5 C31 26.2 25.4 31.8 18 34 C10.6 31.8 5 26.2 5 18.5 V8.5 L18 3 Z" fill="' + primary + '" stroke="' + secondary + '" stroke-width="1.8"/>' +
                    '<circle cx="18" cy="18.5" r="8.8" fill="#0f172a" fill-opacity="0.35" stroke="' + secondary + '" stroke-width="1.4"/>' +
                    '<path d="M 12.2 12.5 C 15.8 16, 15.8 21, 12.2 24.5" stroke="' + secondary + '" stroke-width="1.6" stroke-dasharray="2 2" stroke-linecap="round"/>' +
                    '<path d="M 23.8 12.5 C 20.2 16, 20.2 21, 23.8 24.5" stroke="' + secondary + '" stroke-width="1.6" stroke-dasharray="2 2" stroke-linecap="round"/>' +
                '</svg>'
            );
        }

        if (normSport === 'hockey') {
            // Hockey Crest Shield SVG (tactical shield with crossed-sticks silhouette)
            return (
                '<svg viewBox="0 0 36 36" class="' + cls + ' shrink-0 inline-block" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
                    '<path d="M18 2.5 L31.5 7.5 V18 C31.5 26.3 25.6 31.9 18 34 C10.4 31.9 4.5 26.3 4.5 18 V7.5 L18 2.5 Z" fill="' + primary + '" stroke="' + secondary + '" stroke-width="1.8"/>' +
                    '<path d="M 10 10 L 25 25 M 25 25 H 28.5" stroke="' + secondary + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' +
                    '<path d="M 26 10 L 11 25 M 11 25 H 7.5" stroke="' + secondary + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' +
                    '<ellipse cx="18" cy="26.5" rx="4" ry="1.6" fill="' + secondary + '"/>' +
                '</svg>'
            );
        }

        if (normSport === 'nascar') {
            // Stock Car / Racing Shield SVG (racing badge with sleek stock car silhouette & checkered accent)
            return (
                '<svg viewBox="0 0 36 36" class="' + cls + ' shrink-0 inline-block" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
                    '<polygon points="18,3 33,9 29,31 18,34 7,31 3,9" fill="' + primary + '" stroke="' + secondary + '" stroke-width="1.8" stroke-linejoin="round"/>' +
                    '<path d="M 7.5 21 L 11 15.5 H 22.5 L 28.5 19.5 V 23 H 7.5 Z" fill="' + secondary + '"/>' +
                    '<circle cx="12.5" cy="23.2" r="2.6" fill="#020617" stroke="' + secondary + '" stroke-width="1.4"/>' +
                    '<circle cx="24" cy="23.2" r="2.6" fill="#020617" stroke="' + secondary + '" stroke-width="1.4"/>' +
                    '<line x1="11" y1="10" x2="25" y2="10" stroke="' + secondary + '" stroke-width="1.6" stroke-dasharray="2.5 2.5"/>' +
                '</svg>'
            );
        }

        // Default: Gridiron Side-Profile Football Helmet SVG (colored shell, center stripe, contrasting facemask bars)
        return (
            '<svg viewBox="0 0 36 36" class="' + cls + ' shrink-0 inline-block" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
                '<path d="M 16.5 5 C 8.8 5, 4 10.6, 4 18.2 C 4 23.6, 7.2 27.6, 12.2 28.5 L 14.5 23.5 H 21.5 V 15.5 H 28.2 C 27.4 9.2, 22.6 5, 16.5 5 Z" fill="' + primary + '" stroke="' + secondary + '" stroke-width="1.8" stroke-linejoin="round"/>' +
                '<path d="M 9.2 7.4 C 13.5 6.3, 18.8 6.8, 22.5 9.8" stroke="' + secondary + '" stroke-width="2.2" stroke-linecap="round"/>' +
                '<circle cx="12.5" cy="20.5" r="2.1" fill="#020617" stroke="' + secondary + '" stroke-width="1.3"/>' +
                '<path d="M 21.5 16.5 H 32 V 26.5 H 19.5 M 21.5 20 H 32 M 20.5 23.5 H 32 M 26.8 16.5 V 26.5" stroke="' + secondary + '" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' +
            '</svg>'
        );
    }

    function getTrophySvg(sportId, sizeClass) {
        const normSport = normalizeSportId(sportId);
        const cls = sizeClass || 'w-14 h-14';

        if (normSport === 'hardwood') {
            return (
                '<svg viewBox="0 0 64 64" class="' + cls + ' shrink-0 inline-block drop-shadow-[0_0_16px_rgba(250,204,21,0.55)]" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
                    '<circle cx="34" cy="18" r="11" fill="#facc15" stroke="#fef08a" stroke-width="2"/>' +
                    '<path d="M 23 18 H 45 M 34 7 V 29" stroke="#92400e" stroke-width="1.6"/>' +
                    '<path d="M 22 46 L 27 25 L 36 29 L 33 46 Z" fill="#eab308" stroke="#fef08a" stroke-width="1.6"/>' +
                    '<rect x="17" y="46" width="30" height="10" rx="3" fill="#1e293b" stroke="#facc15" stroke-width="2"/>' +
                '</svg>'
            );
        }

        if (normSport === 'baseball') {
            return (
                '<svg viewBox="0 0 64 64" class="' + cls + ' shrink-0 inline-block drop-shadow-[0_0_16px_rgba(250,204,21,0.55)]" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
                    '<ellipse cx="32" cy="36" rx="18" ry="8" fill="#eab308" stroke="#fef08a" stroke-width="2"/>' +
                    '<line x1="16" y1="34" x2="16" y2="12" stroke="#fef08a" stroke-width="2"/>' +
                    '<line x1="23" y1="36" x2="23" y2="9" stroke="#fef08a" stroke-width="2"/>' +
                    '<line x1="32" y1="37" x2="32" y2="7" stroke="#facc15" stroke-width="2.4"/>' +
                    '<line x1="41" y1="36" x2="41" y2="9" stroke="#fef08a" stroke-width="2"/>' +
                    '<line x1="48" y1="34" x2="48" y2="12" stroke="#fef08a" stroke-width="2"/>' +
                    '<circle cx="32" cy="7" r="3" fill="#39ff14"/>' +
                    '<rect x="16" y="44" width="32" height="12" rx="3" fill="#1e293b" stroke="#facc15" stroke-width="2"/>' +
                '</svg>'
            );
        }

        if (normSport === 'hockey') {
            return (
                '<svg viewBox="0 0 64 64" class="' + cls + ' shrink-0 inline-block drop-shadow-[0_0_16px_rgba(56,189,248,0.55)]" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
                    '<path d="M 22 10 H 42 C 42 18, 38 22, 32 22 C 26 22, 22 18, 22 10 Z" fill="#facc15" stroke="#fef08a" stroke-width="2"/>' +
                    '<rect x="25" y="22" width="14" height="7" rx="2" fill="#eab308" stroke="#fef08a" stroke-width="1.5"/>' +
                    '<rect x="21" y="29" width="22" height="9" rx="3" fill="#ca8a04" stroke="#fef08a" stroke-width="1.5"/>' +
                    '<rect x="17" y="38" width="30" height="11" rx="4" fill="#eab308" stroke="#fef08a" stroke-width="1.8"/>' +
                    '<rect x="14" y="49" width="36" height="8" rx="2" fill="#0f172a" stroke="#facc15" stroke-width="2"/>' +
                '</svg>'
            );
        }

        if (normSport === 'nascar') {
            return (
                '<svg viewBox="0 0 64 64" class="' + cls + ' shrink-0 inline-block drop-shadow-[0_0_16px_rgba(250,204,21,0.55)]" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
                    '<path d="M 18 12 H 46 L 42 32 C 40 38, 24 38, 22 32 Z" fill="#facc15" stroke="#fef08a" stroke-width="2"/>' +
                    '<path d="M 18 16 H 10 C 10 25, 15 28, 21 28" stroke="#facc15" stroke-width="2.5" stroke-linecap="round"/>' +
                    '<path d="M 46 16 H 54 C 54 25, 49 28, 43 28" stroke="#facc15" stroke-width="2.5" stroke-linecap="round"/>' +
                    '<rect x="28" y="36" width="8" height="10" fill="#eab308"/>' +
                    '<rect x="16" y="46" width="32" height="10" rx="3" fill="#1e293b" stroke="#facc15" stroke-width="2"/>' +
                '</svg>'
            );
        }

        // Gridiron Championship Trophy (angled football atop triangular silver-gold spire)
        return (
            '<svg viewBox="0 0 64 64" class="' + cls + ' shrink-0 inline-block drop-shadow-[0_0_16px_rgba(250,204,21,0.55)]" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
                '<ellipse cx="32" cy="16" rx="13" ry="8" transform="rotate(-18 32 16)" fill="#facc15" stroke="#fef08a" stroke-width="2"/>' +
                '<line x1="26" y1="16" x2="38" y2="12" stroke="#92400e" stroke-width="1.8" stroke-linecap="round"/>' +
                '<polygon points="32,22 21,48 43,48" fill="#eab308" stroke="#fef08a" stroke-width="1.8" stroke-linejoin="round"/>' +
                '<rect x="16" y="48" width="32" height="9" rx="2.5" fill="#1e293b" stroke="#facc15" stroke-width="2"/>' +
            '</svg>'
        );
    }

    // --- 8C. VISUAL SEASON SCHEDULE, PLAY-BY-PLAY TICKER & PLAYOFF SEEDING / BRACKET ENGINE ---
    const NASCAR_CUP_TRACKS = [
        'DAYTONA 500', 'ATLANTA', 'LAS VEGAS', 'PHOENIX', 'BRISTOL', 'COTA',
        'RICHMOND', 'MARTINSVILLE', 'TEXAS', 'TALLADEGA', 'DOVER', 'KANSAS',
        'DARLINGTON', 'CHARLOTTE 600', 'GATEWAY', 'SONOMA', 'IOWA', 'NEW HAMPSHIRE',
        'NASHVILLE', 'CHICAGO STREET', 'POCONO', 'INDIANAPOLIS', 'RICHMOND II', 'MICHIGAN',
        'DAYTONA NIGHT', 'DARLINGTON SO.', 'ATLANTA II', 'WATKINS GLEN', 'BRISTOL NIGHT', 'KANSAS II',
        'TALLADEGA II', 'CHARLOTTE ROVAL', 'LAS VEGAS II', 'HOMESTEAD', 'MARTINSVILLE II', 'PHOENIX FINALE'
    ];

    function computeDatabaseTeamStrength(teamKey, database, config) {
        const players = (database && database[teamKey]) || [];
        const statKey = (config && config.statKey) || 'av_score';
        if (!Array.isArray(players) || players.length === 0) return 10;
        let sum = 0;
        for (let i = 0; i < players.length; i++) {
            sum += Number(players[i][statKey] || 0);
        }
        return sum / Math.max(1, players.length);
    }

    function determinePlayoffSeeding(wins, config) {
        const normSport = normalizeSportId(config && config.sportId);
        const totalGames = getTotalGamesFromConfig(config);

        if (normSport === 'gridiron') {
            if (wins >= 14) {
                return {
                    qualified: true,
                    seed: 1,
                    hasFirstRoundBye: true,
                    badgeText: 'SEED #1 • QUALIFIED FOR PLAYOFFS',
                    subText: 'BYE — SEED #1 SKIPS ROUND 1'
                };
            }
            if (wins >= 9) {
                const seed = wins >= 13 ? 2 : (wins >= 12 ? 3 : (wins >= 11 ? 4 : (wins === 10 ? 5 : 6)));
                return {
                    qualified: true,
                    seed: seed,
                    hasFirstRoundBye: false,
                    badgeText: 'SEED #' + seed + ' • QUALIFIED FOR PLAYOFFS',
                    subText: 'WILD CARD ROUND QUALIFIER'
                };
            }
            return {
                qualified: false,
                seed: null,
                hasFirstRoundBye: false,
                badgeText: 'ELIMINATED • MISSED PLAYOFFS',
                subText: 'BELOW 9-WIN POSTSEASON CUTLINE'
            };
        }

        if (normSport === 'hardwood' || normSport === 'hockey') {
            if (wins >= 58) {
                return {
                    qualified: true,
                    seed: 1,
                    hasFirstRoundBye: false,
                    badgeText: 'SEED #1 • QUALIFIED FOR PLAYOFFS',
                    subText: 'HOME-COURT / HOME-ICE ADVANTAGE LOCKED'
                };
            }
            if (wins >= 42) {
                const seed = wins >= 54 ? 2 : (wins >= 50 ? 3 : (wins >= 47 ? 4 : (wins >= 45 ? 5 : 6)));
                return {
                    qualified: true,
                    seed: seed,
                    hasFirstRoundBye: false,
                    badgeText: 'SEED #' + seed + ' • QUALIFIED FOR PLAYOFFS',
                    subText: 'BEST-OF-7 POSTSEASON BRACKET'
                };
            }
            return {
                qualified: false,
                seed: null,
                hasFirstRoundBye: false,
                badgeText: 'ELIMINATED • MISSED PLAYOFFS',
                subText: 'BELOW 42-WIN POSTSEASON CUTLINE'
            };
        }

        if (normSport === 'baseball') {
            if (wins >= 102) {
                return {
                    qualified: true,
                    seed: 1,
                    hasFirstRoundBye: true,
                    badgeText: 'SEED #1 • QUALIFIED FOR PLAYOFFS',
                    subText: 'BYE — SEED #1 SKIPS WILD CARD SERIES'
                };
            }
            if (wins >= 86) {
                const seed = wins >= 98 ? 2 : (wins >= 94 ? 3 : (wins >= 90 ? 4 : (wins >= 88 ? 5 : 6)));
                return {
                    qualified: true,
                    seed: seed,
                    hasFirstRoundBye: seed <= 2,
                    badgeText: 'SEED #' + seed + ' • QUALIFIED FOR PLAYOFFS',
                    subText: seed <= 2 ? 'FIRST-ROUND BYE SECURED' : 'OCTOBER POSTSEASON QUALIFIER'
                };
            }
            return {
                qualified: false,
                seed: null,
                hasFirstRoundBye: false,
                badgeText: 'ELIMINATED • MISSED PLAYOFFS',
                subText: 'BELOW 86-WIN OCTOBER CUTLINE'
            };
        }

        if (normSport === 'nascar') {
            if (wins >= 28) {
                return {
                    qualified: true,
                    seed: 1,
                    hasFirstRoundBye: false,
                    badgeText: 'SEED #1 • QUALIFIED FOR PLAYOFFS',
                    subText: 'REGULAR SEASON CHAMPION • MAX PLAYOFF POINTS'
                };
            }
            if (wins >= 18) {
                const seed = wins >= 25 ? 2 : (wins >= 22 ? 3 : (wins >= 20 ? 4 : 6));
                return {
                    qualified: true,
                    seed: seed,
                    hasFirstRoundBye: false,
                    badgeText: 'SEED #' + seed + ' • QUALIFIED FOR PLAYOFFS',
                    subText: 'LOCKED INTO ROUND OF 16 CHASE'
                };
            }
            return {
                qualified: false,
                seed: null,
                hasFirstRoundBye: false,
                badgeText: 'ELIMINATED • MISSED PLAYOFFS',
                subText: 'MISSED TOP-16 CHASE CUTLINE'
            };
        }

        const ratio = wins / Math.max(1, totalGames);
        return {
            qualified: ratio >= 0.52,
            seed: ratio >= 0.78 ? 1 : (ratio >= 0.52 ? 4 : null),
            hasFirstRoundBye: ratio >= 0.78,
            badgeText: ratio >= 0.52 ? 'QUALIFIED FOR PLAYOFFS' : 'ELIMINATED • MISSED PLAYOFFS',
            subText: ''
        };
    }

    function generateRealisticGameScore(normSport, isWin, rngFn) {
        const rand = typeof rngFn === 'function' ? rngFn : Math.random;
        if (normSport === 'hardwood') {
            const winPts = 108 + Math.floor(rand() * 22);
            const margin = 3 + Math.floor(rand() * 16);
            const losePts = winPts - margin;
            return isWin ? (winPts + '-' + losePts) : (losePts + '-' + winPts);
        }
        if (normSport === 'baseball') {
            const winRuns = 3 + Math.floor(rand() * 7);
            const margin = 1 + Math.floor(rand() * Math.min(5, winRuns));
            const loseRuns = Math.max(0, winRuns - margin);
            return isWin ? (winRuns + '-' + loseRuns) : (loseRuns + '-' + winRuns);
        }
        if (normSport === 'hockey') {
            const winGoals = 2 + Math.floor(rand() * 5);
            const margin = 1 + Math.floor(rand() * Math.min(3, winGoals));
            const loseGoals = Math.max(0, winGoals - margin);
            return isWin ? (winGoals + '-' + loseGoals) : (loseGoals + '-' + winGoals);
        }
        if (normSport === 'nascar') {
            if (isWin) {
                const pos = rand() < 0.45 ? 1 : (2 + Math.floor(rand() * 4));
                return 'P' + pos;
            }
            const lossPos = 6 + Math.floor(rand() * 19);
            return 'P' + lossPos;
        }
        // Gridiron NFL scores
        const nflWinScores = [24, 27, 28, 30, 31, 34, 35, 38, 42];
        const nflMargins = [3, 4, 6, 7, 10, 14, 17, 21];
        const winScore = nflWinScores[Math.floor(rand() * nflWinScores.length)];
        const margin = nflMargins[Math.floor(rand() * nflMargins.length)];
        const loseScore = Math.max(3, winScore - margin);
        return isWin ? (winScore + '-' + loseScore) : (loseScore + '-' + winScore);
    }

    function generatePlayByPlayHighlight(roster, config, stepObj, rngFn) {
        const rand = typeof rngFn === 'function' ? rngFn : Math.random;
        const normSport = normalizeSportId(config && config.sportId);

        function pickName(slot, fallback) {
            const p = roster && roster[slot];
            return (p && p.name) ? p.name.toUpperCase() : fallback;
        }

        if (normSport === 'hardwood') {
            const pg = pickName('PG', 'POINT GUARD');
            const sg = pickName('SG', 'SHOOTING GUARD');
            const sf = pickName('SF', 'SMALL FORWARD');
            const pf = pickName('PF', 'POWER FORWARD');
            const c = pickName('C', 'CENTER');
            const lines = [
                'Q4 00:42 • ' + pg + ' STEP-BACK 3PT — DAGGER',
                'Q3 06:15 • ' + c + ' MONSTER BLOCK & TRANSITION SLAM',
                'Q4 01:18 • ' + sg + ' PULL-UP JUMPER FROM THE LOGO',
                'Q2 03:49 • ' + sf + ' EURO-STEP AND-1 FINISH',
                'Q4 00:11 • ' + pf + ' CLUTCH PUTBACK DUNK IN TRAFFIC'
            ];
            return lines[Math.floor(rand() * lines.length)];
        }

        if (normSport === 'baseball') {
            const inf = pickName('INF', 'INFIELDER');
            const of1 = pickName('OF1', 'OUTFIELDER');
            const of2 = pickName('OF2', 'RIGHT FIELDER');
            const sp = pickName('SP', 'ACE PITCHER');
            const rp = pickName('RP', 'CLOSER');
            const c = pickName('C', 'CATCHER');
            const lines = [
                'BOT 8 • ' + inf + ' 2-RUN HR TO DEEP LEFT FIELD',
                'TOP 9 • ' + rp + ' 101 MPH FASTBALL — STRIKES OUT THE SIDE',
                'BOT 6 • ' + of1 + ' BASES-LOADED DOUBLE OFF THE WALL',
                'TOP 7 • ' + sp + ' 11TH STRIKEOUT OF THE NIGHT',
                'BOT 9 • ' + of2 + ' WALK-OFF LINE DRIVE SINGLE (RBI BY ' + c + ')'
            ];
            return lines[Math.floor(rand() * lines.length)];
        }

        if (normSport === 'hockey') {
            const c = pickName('C', 'CENTER');
            const lw = pickName('LW', 'LEFT WING');
            const rw = pickName('RW', 'RIGHT WING');
            const d1 = pickName('D1', 'DEFENSEMAN');
            const g = pickName('G', 'GOALTENDER');
            const lines = [
                '3RD 04:18 • ' + c + ' BAR-DOWN PPG (AST: ' + lw + ')',
                'OT 02:11 • ' + g + ' ROBBERY GLOVE SAVE ON BREAKAWAY',
                '2ND 11:04 • ' + d1 + ' BLUE-LINE ONE-TIMER TOP SHELF',
                '3RD 01:09 • ' + rw + ' BREAKAWAY BACKHAND WINNER'
            ];
            return lines[Math.floor(rand() * lines.length)];
        }

        if (normSport === 'nascar') {
            const lead = pickName('LEAD', 'LEAD CAR');
            const no2 = pickName('NO2', 'NO. 2 CAR');
            const no3 = pickName('NO3', 'NO. 3 CAR');
            const crew = pickName('CREW', 'PIT CREW');
            const lines = [
                'LAP 198/200 • ' + lead + ' SLINGSHOT PASS FOR THE LEAD ON TURN 4',
                'PIT ROAD • ' + crew + ' 11.4s 4-TIRE STOP GAINS 4 SPOTS',
                'STAGE 3 • ' + no2 + ' DRAFTS PAST PACK ON THE HIGH BANKING',
                'WHITE FLAG • ' + no3 + ' HOLDS OFF PACK AT THE OVAL STRIPE'
            ];
            return lines[Math.floor(rand() * lines.length)];
        }

        // Default: Gridiron
        const qb = pickName('QB', 'QUARTERBACK');
        const rb = pickName('RB', 'RUNNING BACK');
        const wr1 = pickName('WR1', 'WIDE RECEIVER');
        const wr2 = pickName('WR2', 'SLOT RECEIVER');
        const te = pickName('TE', 'TIGHT END');
        const dst = pickName('DST', 'DEFENSE');
        const lines = [
            'Q1 13:16 • TD ' + qb + ' -> ' + wr1 + ' • 29 YD PASS',
            'Q4 01:42 • ' + dst + ' GAME-SEALING 4TH DOWN SACK',
            'Q3 08:24 • ' + rb + ' 44-YD BREAKAWAY TOUCHDOWN RUN',
            'Q2 00:34 • TD ' + qb + ' -> ' + te + ' • RED-ZONE SEAM STRIKE',
            'Q4 03:12 • ' + qb + ' -> ' + wr2 + ' • 38-YD SIDELINE TOE-TAP'
        ];
        return lines[Math.floor(rand() * lines.length)];
    }

    /**
     * Generates a sport-specific visual schedule calibrated so the final win-loss total
     * matches the exact `targetWins` and `targetLosses` from `simulateSeasonOutcome`.
     */
    function generateSeasonSchedule(roster, targetWins, targetLosses, database, config, rngFn) {
        const rand = typeof rngFn === 'function' ? rngFn : Math.random;
        const normSport = normalizeSportId(config && config.sportId);
        const totalGames = getTotalGamesFromConfig(config);
        const safeWins = Math.max(0, Math.min(totalGames, Number(targetWins) || 0));

        // Extract unique cities/franchises from database via stripMascot() + parseTeamKey()
        const rawTeamKeys = database ? Object.keys(database) : [];
        const uniqueOpponents = [];
        const seenCities = {};

        for (let i = 0; i < rawTeamKeys.length; i++) {
            const key = rawTeamKeys[i];
            const parsed = parseTeamKey(key);
            const cleanCity = (parsed.city && parsed.city !== 'UNKNOWN' ? parsed.city : stripMascot(key)).toUpperCase();
            if (!seenCities[cleanCity]) {
                seenCities[cleanCity] = true;
                uniqueOpponents.push({
                    teamKey: key,
                    maskedName: stripMascot(key).toUpperCase(),
                    cityName: cleanCity,
                    strength: computeDatabaseTeamStrength(key, database, config)
                });
            }
        }

        if (uniqueOpponents.length === 0) {
            const fallbackCities = [
                'LAS VEGAS', 'KANSAS CITY', 'BALTIMORE', 'DALLAS', 'GREEN BAY', 'SAN FRANCISCO',
                'BUFFALO', 'DETROIT', 'PHILADELPHIA', 'MIAMI', 'CINCINNATI', 'CHICAGO',
                'LOS ANGELES', 'NEW YORK', 'SEATTLE', 'PITTSBURGH', 'HOUSTON', 'MINNESOTA'
            ];
            for (let f = 0; f < fallbackCities.length; f++) {
                uniqueOpponents.push({
                    teamKey: fallbackCities[f],
                    maskedName: fallbackCities[f],
                    cityName: fallbackCities[f],
                    strength: 10 + (f % 7)
                });
            }
        }

        // Determine number of visual schedule rows
        // Gridiron: 17 rows (Weeks 1..17, 1 game per row)
        // NASCAR: 36 rows (Races 1..36, 1 race per row)
        // Hardwood & Hockey: 16 rows (covering all 82 games cleanly in 5-6 game series/checkpoints)
        // Baseball: 18 rows (covering all 162 games cleanly in 9-game series blocks)
        let rowCount = totalGames;
        if (normSport === 'hardwood' || normSport === 'hockey') {
            rowCount = 16;
        } else if (normSport === 'baseball') {
            rowCount = 18;
        }

        // Build game-by-game outcomes of length `totalGames` with exact `safeWins` wins
        const gameSlotStrengths = [];
        for (let g = 0; g < totalGames; g++) {
            const opp = uniqueOpponents[g % uniqueOpponents.length];
            gameSlotStrengths.push({
                gameIndex: g,
                opp: opp,
                weight: opp.strength + (rand() * 3.5)
            });
        }

        // Assign losses to the highest-weight opponent slots so tougher opponents are the losses
        const sortedByDifficulty = gameSlotStrengths.slice().sort(function (a, b) {
            return b.weight - a.weight;
        });
        const lossGameIndices = {};
        const targetLossCount = totalGames - safeWins;
        for (let l = 0; l < targetLossCount; l++) {
            lossGameIndices[sortedByDifficulty[l].gameIndex] = true;
        }

        // Determine user's dominant city or OEM for the user's own emblem
        let userEmblemCity = 'YOUR DYNASTY';
        const slots = (config && config.slots) || Object.keys(roster || {});
        for (let s = 0; s < slots.length; s++) {
            const p = roster && roster[slots[s]];
            if (p) {
                const origin = extractPlayerOrigin(p);
                if (usesManufacturerChemistry(config) && origin.manufacturer) {
                    userEmblemCity = origin.manufacturer;
                    break;
                }
                if (origin.city && origin.city !== 'UNKNOWN') {
                    userEmblemCity = origin.city;
                    break;
                }
            }
        }

        const rows = [];
        let runningWins = 0;
        let runningLosses = 0;

        for (let r = 0; r < rowCount; r++) {
            const startGameIdx = Math.floor((r * totalGames) / rowCount);
            const endGameIdx = Math.floor(((r + 1) * totalGames) / rowCount) - 1;

            let batchWins = 0;
            let batchLosses = 0;
            for (let g = startGameIdx; g <= endGameIdx; g++) {
                if (lossGameIndices[g]) {
                    batchLosses++;
                } else {
                    batchWins++;
                }
            }

            runningWins += batchWins;
            runningLosses += batchLosses;

            const opp = uniqueOpponents[(r * 3 + 1) % uniqueOpponents.length];
            const isHome = (r % 2) === 0;
            const venuePrefix = isHome ? 'VS' : 'AT';
            const rowIsWin = batchWins > batchLosses || (batchWins === batchLosses && !lossGameIndices[endGameIdx]);

            let rowLabel = 'WEEK ' + (r + 1);
            let displayOpponent = opp.cityName;
            if (normSport === 'nascar') {
                rowLabel = 'RACE ' + (r + 1 < 10 ? '0' + (r + 1) : (r + 1));
                displayOpponent = NASCAR_CUP_TRACKS[r % NASCAR_CUP_TRACKS.length];
            } else if (normSport === 'hardwood' || normSport === 'hockey') {
                rowLabel = 'GM ' + (endGameIdx + 1 < 10 ? '0' + (endGameIdx + 1) : (endGameIdx + 1));
            } else if (normSport === 'baseball') {
                rowLabel = 'GM ' + (endGameIdx + 1);
            }

            const scoreText = generateRealisticGameScore(normSport, rowIsWin, rand);
            const highlightText = generatePlayByPlayHighlight(roster, config, { rowIndex: r, isWin: rowIsWin }, rand);

            rows.push({
                rowIndex: r,
                rowLabel: rowLabel,
                venuePrefix: normSport === 'nascar' ? 'AT' : venuePrefix,
                isHome: isHome,
                opponentCity: displayOpponent,
                opponentEmblemKey: normSport === 'nascar' ? opp.cityName : displayOpponent,
                userEmblemKey: userEmblemCity,
                scoreText: scoreText,
                isWin: rowIsWin,
                batchWins: batchWins,
                batchLosses: batchLosses,
                cumulativeWins: runningWins,
                cumulativeLosses: runningLosses,
                highlight: highlightText
            });
        }

        return {
            sportId: normSport,
            totalGames: totalGames,
            targetWins: safeWins,
            targetLosses: totalGames - safeWins,
            userEmblemKey: userEmblemCity,
            rows: rows,
            seeding: determinePlayoffSeeding(safeWins, config)
        };
    }

    /**
     * Generates a 4-round interactive playoff bracket for qualified teams.
     */
    function generatePlayoffBracket(roster, regularSeasonWins, seeding, database, config, rngFn) {
        const rand = typeof rngFn === 'function' ? rngFn : Math.random;
        const normSport = normalizeSportId(config && config.sportId);
        const totalGames = getTotalGamesFromConfig(config);
        const winRatio = regularSeasonWins / Math.max(1, totalGames);
        const isPerfectSeason = regularSeasonWins >= totalGames;

        // Round names by sport
        let roundDefs = [
            { roundNumber: 1, title: 'WILD CARD ROUND', shortTitle: 'WILD CARD', format: 'single' },
            { roundNumber: 2, title: 'DIVISIONAL ROUND', shortTitle: 'DIVISIONAL', format: 'single' },
            { roundNumber: 3, title: 'CONFERENCE CHAMPIONSHIP', shortTitle: 'CONF. CHAMP', format: 'single' },
            { roundNumber: 4, title: 'GRIDIRON BOWL', shortTitle: 'GRIDIRON BOWL', format: 'single' }
        ];
        let championshipTitle = 'GRIDIRON BOWL CHAMPIONS';

        if (normSport === 'hardwood') {
            roundDefs = [
                { roundNumber: 1, title: 'FIRST ROUND', shortTitle: 'ROUND 1', format: 'bo7' },
                { roundNumber: 2, title: 'CONFERENCE SEMIFINALS', shortTitle: 'CONF. SEMIS', format: 'bo7' },
                { roundNumber: 3, title: 'CONFERENCE FINALS', shortTitle: 'CONF. FINALS', format: 'bo7' },
                { roundNumber: 4, title: 'WORLD FINALS', shortTitle: 'WORLD FINALS', format: 'bo7' }
            ];
            championshipTitle = 'HARDWOOD WORLD CHAMPIONS';
        } else if (normSport === 'hockey') {
            roundDefs = [
                { roundNumber: 1, title: 'FIRST ROUND', shortTitle: 'ROUND 1', format: 'bo7' },
                { roundNumber: 2, title: 'SECOND ROUND', shortTitle: 'ROUND 2', format: 'bo7' },
                { roundNumber: 3, title: 'CONFERENCE FINALS', shortTitle: 'CONF. FINALS', format: 'bo7' },
                { roundNumber: 4, title: 'CUP FINALS', shortTitle: 'CUP FINALS', format: 'bo7' }
            ];
            championshipTitle = 'LORD OF THE RINK CUP CHAMPIONS';
        } else if (normSport === 'baseball') {
            roundDefs = [
                { roundNumber: 1, title: 'WILD CARD SERIES', shortTitle: 'WILD CARD', format: 'bo3' },
                { roundNumber: 2, title: 'DIVISION SERIES', shortTitle: 'ALDS / NLDS', format: 'bo5' },
                { roundNumber: 3, title: 'LEAGUE CHAMPIONSHIP SERIES', shortTitle: 'ALCS / NLCS', format: 'bo7' },
                { roundNumber: 4, title: 'WORLD SERIES', shortTitle: 'WORLD SERIES', format: 'bo7' }
            ];
            championshipTitle = 'FALL CLASSIC WORLD CHAMPIONS';
        } else if (normSport === 'nascar') {
            roundDefs = [
                { roundNumber: 1, title: 'ROUND OF 16 (DARLINGTON / BRISTOL)', shortTitle: 'ROUND OF 16', format: 'chase' },
                { roundNumber: 2, title: 'ROUND OF 12 (TALLADEGA / ROVAL)', shortTitle: 'ROUND OF 12', format: 'chase' },
                { roundNumber: 3, title: 'ROUND OF 8 (LAS VEGAS / MARTINSVILLE)', shortTitle: 'ROUND OF 8', format: 'chase' },
                { roundNumber: 4, title: 'CHAMPIONSHIP 4 FINALE (PHOENIX)', shortTitle: 'CHAMP 4 FINALE', format: 'chase_final' }
            ];
            championshipTitle = 'CUP SERIES DYNASTY CHAMPIONS';
        }

        // Gather contender opponent cities from database
        const rawKeys = database ? Object.keys(database) : [];
        const contenderCities = [];
        const seen = {};
        for (let i = 0; i < rawKeys.length; i++) {
            const p = parseTeamKey(rawKeys[i]);
            const city = (p.city && p.city !== 'UNKNOWN' ? p.city : stripMascot(rawKeys[i])).toUpperCase();
            if (!seen[city]) {
                seen[city] = true;
                contenderCities.push(city);
            }
        }
        const fallbackContenders = ['KANSAS CITY', 'SAN FRANCISCO', 'BALTIMORE', 'BOSTON', 'LOS ANGELES', 'DETROIT', 'DALLAS', 'GREEN BAY'];
        while (contenderCities.length < 6) {
            contenderCities.push(fallbackContenders[contenderCities.length % fallbackContenders.length]);
        }

        // Determine user emblem key
        let userEmblemKey = 'YOUR DYNASTY';
        const slots = (config && config.slots) || Object.keys(roster || {});
        for (let s = 0; s < slots.length; s++) {
            const pl = roster && roster[slots[s]];
            if (pl) {
                const origin = extractPlayerOrigin(pl);
                userEmblemKey = usesManufacturerChemistry(config) && origin.manufacturer
                    ? origin.manufacturer
                    : (origin.city || 'YOUR DYNASTY');
                break;
            }
        }

        const rounds = [];
        let eliminatedInRound = null;
        let eliminatedRoundTitle = null;

        for (let r = 0; r < roundDefs.length; r++) {
            const def = roundDefs[r];
            const oppCity = contenderCities[(r * 2 + 1) % contenderCities.length];
            const isRound1Bye = Boolean(r === 0 && seeding && seeding.hasFirstRoundBye);

            // Round win probability: perfect season guarantees championship; top seeds have ~85-92% per round; lower seeds ~62-75%
            const baseWinProb = isPerfectSeason
                ? 1.0
                : Math.min(0.95, Math.max(0.55, 0.42 + (winRatio * 0.56) - (r * 0.03)));

            let userWonRound = true;
            if (!isRound1Bye && eliminatedInRound === null) {
                userWonRound = isPerfectSeason ? true : (rand() < baseWinProb);
            } else if (eliminatedInRound !== null) {
                userWonRound = false;
            }

            let scoreBadge = '';
            if (isRound1Bye) {
                scoreBadge = 'BYE — AUTO ADVANCE ✓';
            } else if (def.format === 'bo7') {
                const oppWins = userWonRound ? (1 + Math.floor(rand() * 3)) : 4;
                const usrWins = userWonRound ? 4 : (1 + Math.floor(rand() * 3));
                scoreBadge = 'SERIES ' + usrWins + '-' + oppWins;
            } else if (def.format === 'bo5') {
                const oppWins = userWonRound ? (Math.floor(rand() * 3)) : 3;
                const usrWins = userWonRound ? 3 : (1 + Math.floor(rand() * 2));
                scoreBadge = 'SERIES ' + usrWins + '-' + oppWins;
            } else if (def.format === 'bo3') {
                scoreBadge = userWonRound ? 'SERIES 2-0' : 'SERIES 1-2';
            } else if (def.format === 'chase') {
                scoreBadge = userWonRound ? ('ADVANCE • P' + (1 + Math.floor(rand() * 3)) + ' AVG') : 'CUTLINE ELIMINATED (P11)';
            } else if (def.format === 'chase_final') {
                scoreBadge = userWonRound ? 'P1 • PHOENIX WINNER' : 'P3 • RUNNER-UP';
            } else {
                scoreBadge = generateRealisticGameScore(normSport, userWonRound, rand);
            }

            if (!userWonRound && eliminatedInRound === null) {
                eliminatedInRound = def.roundNumber;
                eliminatedRoundTitle = def.title;
            }

            rounds.push({
                roundNumber: def.roundNumber,
                title: def.title,
                shortTitle: def.shortTitle,
                isBye: isRound1Bye,
                opponentCity: isRound1Bye ? 'FIRST-ROUND BYE' : oppCity,
                opponentSeed: isRound1Bye ? null : Math.max(1, 8 - r - 1),
                userEmblemKey: userEmblemKey,
                userWon: userWonRound,
                scoreBadge: scoreBadge,
                highlight: isRound1Bye
                    ? 'TOP SEED PRIVILEGE • RESTING STARTERS FOR DIVISIONAL ROUND'
                    : generatePlayByPlayHighlight(roster, config, { rowIndex: r, isWin: userWonRound }, rand)
            });
        }

        const isChampion = eliminatedInRound === null;

        return {
            sportId: normSport,
            seeding: seeding,
            userEmblemKey: userEmblemKey,
            rounds: rounds,
            revealedRoundCount: 0,
            isComplete: false,
            isChampion: isChampion,
            championshipTitle: championshipTitle,
            eliminatedInRound: eliminatedInRound,
            eliminatedRoundTitle: eliminatedRoundTitle,
            postseasonSummaryText: isChampion
                ? ('🏆 ' + championshipTitle + ' (4-0 POSTSEASON)')
                : ('ELIMINATED IN ' + (eliminatedRoundTitle || 'PLAYOFFS'))
        };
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
        let seasonScheduleState = null;
        let playoffState = null;
        let seasonSimTimer = null;
        let seasonSimMode = 'match'; // 'match' | 'instant'
        let seasonRevealedCount = 0;
        let lastLeaderboardSyncStatus = false;
        let lastEarnedXP = 0;

        let currentLbMode = 'classic';
        let currentLbTime = 'all_time';

        const roster = {};
        config.slots.forEach(function (slot) {
            roster[slot] = null;
        });

        global.stripMascot = stripMascot;
        global.getTeamEmblemSvg = getTeamEmblemSvg;
        global.getTrophySvg = getTrophySvg;

        function ensureDynamicScreensExist() {
            if (typeof document === 'undefined') return;
            const resultsEl = document.getElementById('screen-results');
            const parentEl = resultsEl ? resultsEl.parentNode : document.querySelector('main');
            if (!parentEl) return;

            if (!document.getElementById('screen-season')) {
                const seasonDiv = document.createElement('div');
                seasonDiv.id = 'screen-season';
                seasonDiv.className = 'hidden max-w-4xl mx-auto mt-4';
                parentEl.insertBefore(seasonDiv, resultsEl);
            }
            if (!document.getElementById('screen-playoffs')) {
                const playoffsDiv = document.createElement('div');
                playoffsDiv.id = 'screen-playoffs';
                playoffsDiv.className = 'hidden max-w-4xl mx-auto mt-4';
                parentEl.insertBefore(playoffsDiv, resultsEl);
            }
        }

        function getElements() {
            ensureDynamicScreensExist();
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
                screenSeason: document.getElementById('screen-season'),
                screenPlayoffs: document.getElementById('screen-playoffs'),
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

        function stopSeasonSimTimer() {
            if (seasonSimTimer) {
                clearInterval(seasonSimTimer);
                seasonSimTimer = null;
            }
        }

        function populateResultsScreenDOM(postseasonPlayed) {
            const chem = calculateRosterChemistry(roster, config);
            const rosterGrid = document.getElementById('result-roster-grid');
            const headerText = document.getElementById('result-header-text');
            const gridTitle = document.getElementById('roster-grid-title');
            const recordDisplay = document.getElementById('result-record-display');
            const tierBadge = document.getElementById('result-tier-badge');
            const messageDisplay = document.getElementById('result-message-display');

            if (rosterGrid) rosterGrid.innerHTML = '';

            const tier = resolveTierForWins(finalWins, config);
            const isChamp = Boolean(postseasonPlayed && playoffState && playoffState.isChampion);

            const tierHTML = isChamp
                ? ('<span class="text-amberAccent flex items-center gap-1.5">🏆 PLAYOFF CHAMPIONS · [' + tier.code + '] ' + tier.label + '</span>')
                : ('<span class="text-' + tier.color + '">[' + tier.code + '] ' + tier.label + '</span>');

            let messageHtml = '';
            if (isChamp) {
                messageHtml +=
                    '<div class="inline-flex items-center justify-center gap-2 px-4 py-1.5 rounded-full bg-amberAccent/15 border border-amberAccent/50 text-amberAccent font-mono text-xs sm:text-sm font-black tracking-widest uppercase shadow-[0_0_20px_rgba(245,158,11,0.3)]">' +
                        getTrophySvg(config.sportId, 'w-5 h-5') +
                        '<span>🏆 ' + playoffState.championshipTitle + '</span>' +
                    '</div>';
            }

            messageHtml += '<div class="text-' + tier.color + '">' + tier.message + '</div>';

            if (postseasonPlayed && playoffState) {
                const postColor = playoffState.isChampion ? 'text-amberAccent' : 'text-cyanAccent';
                messageHtml +=
                    '<div class="font-mono text-xs tracking-widest uppercase ' + postColor + ' font-bold">' +
                        'POSTSEASON RUN: ' + playoffState.postseasonSummaryText +
                    '</div>';
            } else if (seasonScheduleState && seasonScheduleState.seeding) {
                const seedColor = seasonScheduleState.seeding.qualified ? 'text-cyanAccent' : 'text-slate-400';
                messageHtml +=
                    '<div class="font-mono text-xs tracking-widest uppercase ' + seedColor + '">' +
                        'POSTSEASON STATUS: ' + seasonScheduleState.seeding.badgeText +
                    '</div>';
            }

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

            if (lastEarnedXP > 0) {
                messageHtml +=
                    '<div id="result-xp-earned-badge" class="mt-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-1 rounded-full bg-neon/15 border border-neon/50 text-neon font-mono text-xs font-black tracking-widest uppercase shadow-[0_0_16px_rgba(57,255,20,0.25)] whitespace-nowrap">' +
                        '⚡ +' + lastEarnedXP + ' XP EARNED' +
                    '</div>';
            }

            if (lastLeaderboardSyncStatus) {
                messageHtml +=
                    '<div class="mt-1 text-neon text-[10px] sm:text-xs font-mono tracking-widest uppercase flex justify-center items-center gap-2">' +
                        '<span class="w-2 h-2 rounded-full bg-neon animate-pulse"></span>' +
                        'Score Synced to Global Ledger' +
                    '</div>';
            }

            if (tierBadge) {
                const badgeColor = isChamp ? 'amberAccent' : tier.color;
                const glowClass = (isChamp || tier.glow) ? ' shadow-[0_0_15px_rgba(245,158,11,0.3)]' : '';
                tierBadge.className = 'absolute top-0 right-0 bg-' + badgeColor + '/10 text-' + badgeColor + ' font-black px-4 py-1 rounded-bl-xl tracking-widest text-xs border-b border-l border-' + badgeColor + '/30' + glowClass;
                tierBadge.innerHTML = tierHTML;
            }

            if (headerText) {
                headerText.innerText = config.seasonUnit
                    ? ('FINAL SIMULATED RECORD (' + config.seasonUnit.toUpperCase() + ')')
                    : 'FINAL SIMULATED RECORD';
            }
            if (recordDisplay) {
                recordDisplay.innerText = formatSeasonRecord(finalWins, finalLosses, config);
                recordDisplay.className = 'text-6xl md:text-7xl lg:text-8xl font-black text-white tracking-tighter tabular-nums';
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

            renderScoutingReportUI();

            if (messageDisplay) {
                messageDisplay.className = 'font-mono mt-2 text-sm md:text-lg tracking-wide flex flex-col items-center justify-center gap-2.5';
                messageDisplay.innerHTML = messageHtml;
            }

            const authCard = document.getElementById('auth-action-card');
            if (authCard) {
                if (lastLeaderboardSyncStatus) {
                    authCard.classList.add('hidden');
                } else {
                    authCard.classList.remove('hidden');
                }
            }
        }

        function renderSeasonScheduleView() {
            const els = getElements();
            if (!els.screenSeason || !seasonScheduleState) return;

            const rows = seasonScheduleState.rows;
            const totalRows = rows.length;
            const isComplete = seasonRevealedCount >= totalRows;
            const currentRow = seasonRevealedCount > 0 ? rows[Math.min(seasonRevealedCount - 1, totalRows - 1)] : null;
            const liveWins = currentRow ? currentRow.cumulativeWins : 0;
            const liveLosses = currentRow ? currentRow.cumulativeLosses : 0;
            const seeding = seasonScheduleState.seeding;
            const normSport = seasonScheduleState.sportId;

            let rowsHtml = '';
            for (let i = 0; i < seasonRevealedCount && i < totalRows; i++) {
                const r = rows[i];
                const prefixColor = r.venuePrefix === 'VS' ? 'text-cyanAccent' : 'text-amberAccent';
                const statusBadge = r.isWin
                    ? '<span class="w-6 h-6 rounded-lg bg-neon/15 border border-neon/40 text-neon font-mono font-black text-xs inline-flex items-center justify-center shrink-0">✓</span>'
                    : '<span class="w-6 h-6 rounded-lg bg-redAccent/15 border border-redAccent/40 text-redAccent font-mono font-black text-xs inline-flex items-center justify-center shrink-0">✕</span>';
                const scoreColor = r.isWin ? 'text-white' : 'text-slate-400';

                rowsHtml +=
                    '<div data-season-row="' + i + '" class="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-black/50 border ' + (r.isWin ? 'border-white/10' : 'border-redAccent/20') + ' font-mono text-xs transition-all">' +
                        '<div class="flex items-center gap-2.5 min-w-0">' +
                            '<span class="text-[10px] text-slate-500 font-bold w-16 shrink-0 uppercase tracking-wider">' + r.rowLabel + '</span>' +
                            getTeamEmblemSvg(normSport, r.userEmblemKey, 'w-5 h-5') +
                            '<span class="text-[10px] font-black ' + prefixColor + ' w-6 text-center shrink-0">' + r.venuePrefix + '</span>' +
                            getTeamEmblemSvg(normSport, r.opponentEmblemKey, 'w-5 h-5') +
                            '<span class="text-white font-bold truncate uppercase tracking-wide">' + r.opponentCity + '</span>' +
                        '</div>' +
                        '<div class="flex items-center gap-3 shrink-0">' +
                            '<span class="text-[10px] text-slate-500 hidden sm:inline tabular-nums">(' + r.cumulativeWins + '-' + r.cumulativeLosses + ')</span>' +
                            '<span class="font-bold tabular-nums ' + scoreColor + ' w-14 text-right">' + r.scoreText + '</span>' +
                            statusBadge +
                        '</div>' +
                    '</div>';
            }

            if (seasonRevealedCount === 0) {
                rowsHtml = '<div class="py-12 text-center font-mono text-xs text-slate-500 animate-pulse">INITIALIZING SEASON SCHEDULE MATRIX...</div>';
            }

            const tickerText = currentRow
                ? currentRow.highlight
                : 'BROADCAST FEED ONLINE • SIMULATING OPENING TIP / KICKOFF...';

            const seedBadgeHtml = isComplete
                ? (seeding.qualified
                    ? ('<div class="inline-flex flex-col items-center sm:items-end">' +
                        '<span class="px-3.5 py-1.5 rounded-xl bg-neon/15 border border-neon/40 text-neon font-mono text-xs font-black uppercase tracking-widest shadow-[0_0_15px_rgba(57,255,20,0.2)]">' + seeding.badgeText + '</span>' +
                        (seeding.subText ? '<span class="text-[10px] font-mono text-cyanAccent mt-1 uppercase tracking-widest">' + seeding.subText + '</span>' : '') +
                      '</div>')
                    : ('<div class="inline-flex flex-col items-center sm:items-end">' +
                        '<span class="px-3.5 py-1.5 rounded-xl bg-redAccent/15 border border-redAccent/40 text-redAccent font-mono text-xs font-black uppercase tracking-widest">' + seeding.badgeText + '</span>' +
                        (seeding.subText ? '<span class="text-[10px] font-mono text-slate-500 mt-1 uppercase tracking-widest">' + seeding.subText + '</span>' : '') +
                      '</div>'))
                : ('<div class="inline-flex flex-col items-center sm:items-end">' +
                    '<span class="px-3.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-slate-400 font-mono text-xs font-bold uppercase tracking-widest animate-pulse">SIMULATING (' + seasonRevealedCount + '/' + totalRows + ')...</span>' +
                  '</div>');

            const matchBtnClass = seasonSimMode === 'match'
                ? 'bg-cyanAccent text-background font-black shadow-[0_0_12px_rgba(6,182,212,0.4)]'
                : 'text-slate-400 hover:text-white';
            const instantBtnClass = seasonSimMode === 'instant'
                ? 'bg-amberAccent text-background font-black shadow-[0_0_12px_rgba(245,158,11,0.4)]'
                : 'text-slate-400 hover:text-white';

            const playoffBtnHtml = seeding.qualified
                ? ('<button type="button" id="btn-start-playoffs" onclick="openPlayoffsScreen()" ' + (!isComplete ? 'disabled ' : '') +
                    'class="flex-1 py-3.5 px-6 rounded-xl font-heading font-black uppercase text-xs sm:text-sm tracking-widest transition-all ' +
                    (isComplete
                        ? 'bg-amberAccent text-background hover:brightness-110 shadow-[0_0_20px_rgba(245,158,11,0.45)] cursor-pointer'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed') + '">' +
                    '🏆 START PLAYOFFS →' +
                  '</button>')
                : ('<button type="button" disabled class="flex-1 py-3.5 px-6 rounded-xl font-mono font-bold uppercase text-xs tracking-widest bg-redAccent/10 border border-redAccent/30 text-redAccent/80 cursor-not-allowed">' +
                    'MISSED PLAYOFFS' +
                  '</button>');

            els.screenSeason.innerHTML =
                '<div class="bg-studio/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 sm:p-7 shadow-2xl relative overflow-hidden">' +
                    '<!-- Top Header + Segmented Mode Toggle -->' +
                    '<div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 mb-4 border-b border-white/10">' +
                        '<div>' +
                            '<div class="text-[10px] font-mono text-cyanAccent uppercase tracking-widest">REGULAR SEASON SIMULATOR</div>' +
                            '<h2 class="text-xl sm:text-2xl font-black text-white uppercase tracking-wide font-heading mt-0.5">' + config.sportName + ' ' + seasonScheduleState.totalGames + '-Game Slate</h2>' +
                        '</div>' +
                        '<div class="inline-flex items-center p-1 rounded-xl bg-black/60 border border-white/10 self-start sm:self-auto">' +
                            '<button type="button" id="btn-sim-mode-match" onclick="switchSeasonSimMode(\'match\')" class="px-3.5 py-1.5 rounded-lg font-mono text-[10px] uppercase tracking-widest transition-all ' + matchBtnClass + '">MATCH BY MATCH</button>' +
                            '<button type="button" id="btn-sim-mode-instant" onclick="switchSeasonSimMode(\'instant\')" class="px-3.5 py-1.5 rounded-lg font-mono text-[10px] uppercase tracking-widest transition-all ' + instantBtnClass + '">INSTANT RESULT</button>' +
                        '</div>' +
                    '</div>' +

                    '<!-- Scrollable Schedule List -->' +
                    '<div id="season-schedule-scroll" class="space-y-2 max-h-[340px] overflow-y-auto custom-scrollbar pr-1.5 mb-4">' +
                        rowsHtml +
                    '</div>' +

                    '<!-- Live Broadcast Play-by-Play Ticker -->' +
                    '<div class="bg-black/70 border border-cyanAccent/30 rounded-xl px-4 py-2.5 mb-5 flex items-center gap-3">' +
                        '<span class="px-2 py-0.5 rounded bg-cyanAccent/20 text-cyanAccent font-mono font-black text-[9px] uppercase tracking-widest shrink-0">LIVE WIRE</span>' +
                        '<div id="season-live-ticker" class="font-mono text-xs text-slate-200 truncate">' + tickerText + '</div>' +
                    '</div>' +

                    '<!-- Live Record Readout & Seeding Footer -->' +
                    '<div class="bg-black/50 border border-white/10 rounded-2xl p-4 sm:p-5 mb-5 flex flex-col sm:flex-row items-center justify-between gap-4">' +
                        '<div class="text-center sm:text-left">' +
                            '<div class="text-[10px] font-mono text-slate-500 uppercase tracking-widest">' + (config.seasonUnit ? ('SEASON RECORD (' + config.seasonUnit.toUpperCase() + ')') : 'REGULAR SEASON RECORD') + '</div>' +
                            '<div id="season-live-record" class="text-4xl sm:text-5xl font-black text-white tracking-tighter tabular-nums mt-0.5">' + liveWins + '-' + liveLosses + '</div>' +
                        '</div>' +
                        seedBadgeHtml +
                    '</div>' +

                    '<!-- Action Buttons -->' +
                    '<div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">' +
                        '<button type="button" id="btn-view-season-card" onclick="openResultsScreenFromSeason(false)" ' + (!isComplete ? 'disabled ' : '') +
                            'class="flex-1 py-3.5 px-6 rounded-xl font-mono font-bold uppercase text-xs sm:text-sm tracking-widest border transition-all ' +
                            (isComplete
                                ? 'bg-white/5 hover:bg-white/10 border-white/20 text-white cursor-pointer'
                                : 'bg-black/30 border-white/5 text-slate-600 cursor-not-allowed') + '">' +
                            'VIEW SEASON CARD' +
                        '</button>' +
                        playoffBtnHtml +
                    '</div>' +
                '</div>';

            const scrollEl = document.getElementById('season-schedule-scroll');
            if (scrollEl) {
                scrollEl.scrollTop = scrollEl.scrollHeight;
            }
        }

        function startMatchByMatchAnimation() {
            stopSeasonSimTimer();
            if (!seasonScheduleState) return;
            const totalRows = seasonScheduleState.rows.length;
            const intervalMs = seasonScheduleState.sportId === 'nascar' ? 85 : 130;

            seasonSimTimer = setInterval(function () {
                if (seasonRevealedCount < totalRows) {
                    seasonRevealedCount++;
                    renderSeasonScheduleView();
                } else {
                    stopSeasonSimTimer();
                }
            }, intervalMs);
        }

        global.switchSeasonSimMode = function (mode) {
            if (!seasonScheduleState) return;
            seasonSimMode = mode === 'instant' ? 'instant' : 'match';
            if (seasonSimMode === 'instant') {
                stopSeasonSimTimer();
                seasonRevealedCount = seasonScheduleState.rows.length;
                renderSeasonScheduleView();
            } else {
                seasonRevealedCount = 0;
                renderSeasonScheduleView();
                startMatchByMatchAnimation();
            }
        };

        global.openResultsScreenFromSeason = function (fromPlayoffs) {
            stopSeasonSimTimer();
            const els = getElements();
            populateResultsScreenDOM(Boolean(fromPlayoffs));
            if (els.screenSeason) els.screenSeason.classList.add('hidden');
            if (els.screenPlayoffs) els.screenPlayoffs.classList.add('hidden');
            if (els.screenGame) els.screenGame.classList.add('hidden');
            if (els.screenResults) els.screenResults.classList.remove('hidden');
        };

        function renderPlayoffBracketView() {
            const els = getElements();
            if (!els.screenPlayoffs || !playoffState) return;

            const rounds = playoffState.rounds;
            const revealed = playoffState.revealedRoundCount;
            const normSport = playoffState.sportId;

            let roundsHtml = '';
            for (let i = 0; i < rounds.length; i++) {
                const r = rounds[i];
                const isRevealed = i < revealed;
                const isLockedByElimination = playoffState.eliminatedInRound !== null && r.roundNumber > playoffState.eliminatedInRound;

                if (!isRevealed) {
                    roundsHtml +=
                        '<div data-playoff-round="' + r.roundNumber + '" class="rounded-2xl border border-white/10 bg-black/40 p-4 flex items-center justify-between opacity-65">' +
                            '<div class="flex items-center gap-3">' +
                                '<span class="w-7 h-7 rounded-lg bg-white/5 border border-white/10 font-mono font-bold text-xs text-slate-400 flex items-center justify-center">R' + r.roundNumber + '</span>' +
                                '<div>' +
                                    '<div class="text-xs font-black text-white uppercase tracking-wider font-heading">' + r.title + '</div>' +
                                    '<div class="text-[10px] font-mono text-slate-500 uppercase tracking-widest">' + (isLockedByElimination ? 'BRACKET LOCKED' : 'AWAITING SIMULATION...') + '</div>' +
                                '</div>' +
                            '</div>' +
                            '<span class="font-mono text-[10px] text-slate-500 uppercase tracking-widest">LOCKED</span>' +
                        '</div>';
                } else {
                    const borderClass = r.userWon ? 'border-neon/40 bg-neon/5' : 'border-redAccent/40 bg-redAccent/5';
                    const outcomePill = r.userWon
                        ? '<span class="px-3 py-1 rounded-lg bg-neon/15 border border-neon/40 text-neon font-mono font-black text-xs">' + r.scoreBadge + ' ✓</span>'
                        : '<span class="px-3 py-1 rounded-lg bg-redAccent/15 border border-redAccent/40 text-redAccent font-mono font-black text-xs">' + r.scoreBadge + ' ✕</span>';

                    roundsHtml +=
                        '<div data-playoff-round="' + r.roundNumber + '" class="rounded-2xl border ' + borderClass + ' p-4 transition-all">' +
                            '<div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">' +
                                '<div class="flex items-center gap-3 min-w-0">' +
                                    '<span class="w-7 h-7 rounded-lg bg-black/60 border border-white/15 font-mono font-black text-xs text-amberAccent flex items-center justify-center shrink-0">R' + r.roundNumber + '</span>' +
                                    '<div class="min-w-0">' +
                                        '<div class="text-[10px] font-mono text-slate-400 uppercase tracking-widest">' + r.title + '</div>' +
                                        '<div class="flex items-center gap-2 mt-1 flex-wrap">' +
                                            getTeamEmblemSvg(normSport, r.userEmblemKey, 'w-5 h-5') +
                                            '<span class="text-xs font-black text-white uppercase">YOUR DYNASTY (SEED #' + (playoffState.seeding.seed || 1) + ')</span>' +
                                            (r.isBye
                                                ? '<span class="text-xs font-mono font-bold text-neon">• FIRST-ROUND BYE</span>'
                                                : ('<span class="text-[10px] font-mono text-cyanAccent font-bold">VS</span>' +
                                                   getTeamEmblemSvg(normSport, r.opponentCity, 'w-5 h-5') +
                                                   '<span class="text-xs font-bold text-slate-200 uppercase">' + r.opponentCity + '</span>')) +
                                        '</div>' +
                                    '</div>' +
                                '</div>' +
                                '<div class="shrink-0 self-start sm:self-center">' + outcomePill + '</div>' +
                            '</div>' +
                            '<div class="mt-2.5 pt-2 border-t border-white/10 font-mono text-[11px] text-slate-300 flex items-center gap-2">' +
                                '<span class="text-cyanAccent font-bold">PLAY:</span>' +
                                '<span class="truncate">' + r.highlight + '</span>' +
                            '</div>' +
                        '</div>';
                }
            }

            let climaxBannerHtml = '';
            if (playoffState.isComplete) {
                if (playoffState.isChampion) {
                    climaxBannerHtml =
                        '<div class="mt-5 p-6 rounded-2xl bg-gradient-to-r from-amberAccent/20 via-yellow-500/15 to-amberAccent/20 border-2 border-amberAccent/60 text-center shadow-[0_0_30px_rgba(245,158,11,0.25)]">' +
                            '<div class="flex justify-center mb-2">' + getTrophySvg(normSport, 'w-16 h-16') + '</div>' +
                            '<div class="font-mono text-xs font-bold text-amberAccent uppercase tracking-widest">UNDISPUTED POSTSEASON DYNASTY</div>' +
                            '<h3 class="text-2xl sm:text-3xl font-black text-white uppercase tracking-wider font-heading mt-1">🏆 ' + playoffState.championshipTitle + '</h3>' +
                            '<p class="font-mono text-xs text-slate-300 mt-1">Regular Season: ' + formatSeasonRecord(finalWins, finalLosses, config) + ' • Postseason Bracket Swept</p>' +
                        '</div>';
                } else {
                    climaxBannerHtml =
                        '<div class="mt-5 p-5 rounded-2xl bg-redAccent/10 border border-redAccent/40 text-center">' +
                            '<div class="font-mono text-xs font-black text-redAccent uppercase tracking-widest">POSTSEASON RUN ENDED</div>' +
                            '<h3 class="text-xl sm:text-2xl font-black text-white uppercase tracking-wider font-heading mt-1">ELIMINATED IN ' + (playoffState.eliminatedRoundTitle || 'PLAYOFFS') + '</h3>' +
                            '<p class="font-mono text-xs text-slate-400 mt-1">Regular Season Record: ' + formatSeasonRecord(finalWins, finalLosses, config) + '</p>' +
                        '</div>';
                }
            }

            const controlsHtml = !playoffState.isComplete
                ? ('<div class="mt-5 flex flex-col sm:flex-row gap-3">' +
                    '<button type="button" id="btn-sim-next-round" onclick="simNextPlayoffRound()" class="flex-1 py-3.5 px-6 rounded-xl bg-cyanAccent text-background font-heading font-black uppercase text-xs sm:text-sm tracking-widest hover:brightness-110 transition-all shadow-[0_0_15px_rgba(6,182,212,0.4)] cursor-pointer">' +
                        'SIM NEXT ROUND →' +
                    '</button>' +
                    '<button type="button" id="btn-sim-full-playoffs" onclick="simFullPlayoffs()" class="flex-1 py-3.5 px-6 rounded-xl bg-amberAccent text-background font-heading font-black uppercase text-xs sm:text-sm tracking-widest hover:brightness-110 transition-all shadow-[0_0_15px_rgba(245,158,11,0.4)] cursor-pointer">' +
                        'SIM FULL PLAYOFFS ⚡' +
                    '</button>' +
                  '</div>')
                : ('<div class="mt-5 flex justify-center">' +
                    '<button type="button" id="btn-view-championship-card" onclick="openResultsScreenFromSeason(true)" class="w-full sm:w-auto min-w-[280px] py-4 px-8 rounded-xl ' +
                        (playoffState.isChampion
                            ? 'bg-amberAccent text-background shadow-[0_0_25px_rgba(245,158,11,0.5)]'
                            : 'bg-cyanAccent text-background shadow-[0_0_20px_rgba(6,182,212,0.4)]') +
                        ' font-heading font-black uppercase text-xs sm:text-sm tracking-widest hover:brightness-110 transition-all cursor-pointer">' +
                        (playoffState.isChampion ? '🏆 VIEW CHAMPIONSHIP CARD →' : 'VIEW SEASON CARD →') +
                    '</button>' +
                  '</div>');

            els.screenPlayoffs.innerHTML =
                '<div class="bg-studio/85 backdrop-blur-md border border-white/10 rounded-2xl p-5 sm:p-7 shadow-2xl relative overflow-hidden">' +
                    '<div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 mb-4 border-b border-white/10">' +
                        '<div>' +
                            '<div class="text-[10px] font-mono text-amberAccent uppercase tracking-widest">4-ROUND KNOCKOUT BRACKET</div>' +
                            '<h2 class="text-xl sm:text-2xl font-black text-white uppercase tracking-wide font-heading mt-0.5">' + config.sportName + ' Postseason Tournament</h2>' +
                        '</div>' +
                        '<div class="font-mono text-xs text-neon font-bold uppercase tracking-widest">' +
                            playoffState.seeding.badgeText +
                        '</div>' +
                    '</div>' +
                    '<div class="space-y-3">' +
                        roundsHtml +
                    '</div>' +
                    climaxBannerHtml +
                    controlsHtml +
                '</div>';
        }

        global.openPlayoffsScreen = function () {
            stopSeasonSimTimer();
            const els = getElements();
            if (!seasonScheduleState || !seasonScheduleState.seeding || !seasonScheduleState.seeding.qualified) {
                return;
            }
            playoffState = generatePlayoffBracket(
                roster,
                finalWins,
                seasonScheduleState.seeding,
                database,
                config
            );
            // Automatically reveal Round 1 if it's a First-Round Bye so user immediately sees their BYE ✓
            if (playoffState.rounds.length > 0 && playoffState.rounds[0].isBye) {
                playoffState.revealedRoundCount = 1;
            }
            if (els.screenSeason) els.screenSeason.classList.add('hidden');
            if (els.screenPlayoffs) els.screenPlayoffs.classList.remove('hidden');
            renderPlayoffBracketView();
        };

        global.simNextPlayoffRound = function () {
            if (!playoffState || playoffState.isComplete) return;
            const nextIdx = playoffState.revealedRoundCount;
            if (nextIdx < playoffState.rounds.length) {
                const roundObj = playoffState.rounds[nextIdx];
                playoffState.revealedRoundCount = nextIdx + 1;
                if (!roundObj.userWon || playoffState.revealedRoundCount >= playoffState.rounds.length) {
                    playoffState.isComplete = true;
                }
                renderPlayoffBracketView();
            }
        };

        global.simFullPlayoffs = function () {
            if (!playoffState || playoffState.isComplete) return;
            if (playoffState.eliminatedInRound !== null) {
                playoffState.revealedRoundCount = playoffState.eliminatedInRound;
            } else {
                playoffState.revealedRoundCount = playoffState.rounds.length;
            }
            playoffState.isComplete = true;
            renderPlayoffBracketView();
        };

        function runSimulation() {
            const els = getElements();
            if (!els.btnSimulate) return;

            els.btnSimulate.disabled = true;
            els.btnSimulate.innerText = 'CALCULATING...';
            els.btnSimulate.classList.add('animate-pulse');

            setTimeout(async function () {
                const scoreStats = calculateRosterScore(roster, config);
                const playerTotalScore = scoreStats.totalScore;

                if (activeMode === 'duel') {
                    const rosterGrid = document.getElementById('result-roster-grid');
                    const headerText = document.getElementById('result-header-text');
                    const gridTitle = document.getElementById('roster-grid-title');
                    const recordDisplay = document.getElementById('result-record-display');
                    const tierBadge = document.getElementById('result-tier-badge');
                    const messageDisplay = document.getElementById('result-message-display');

                    if (rosterGrid) rosterGrid.innerHTML = '';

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
                    seasonScheduleState = null;
                    playoffState = null;

                    if (headerText) headerText.innerText = '1V1 DUEL OUTCOME';
                    if (recordDisplay) {
                        recordDisplay.innerText = isWin ? 'VICTORY' : 'DEFEAT';
                        recordDisplay.className = 'text-6xl md:text-7xl lg:text-8xl font-black tracking-tighter ' + (isWin ? 'text-neon' : 'text-redAccent');
                    }

                    const outcomeColor = isWin ? 'neon' : 'redAccent';
                    const tierHTML = '<span class="text-' + outcomeColor + '">[⚔️] NEURAL NET MATCHUP</span>';
                    if (tierBadge) {
                        tierBadge.className = 'absolute top-0 right-0 bg-' + outcomeColor + '/10 text-' + outcomeColor + ' font-black px-4 py-1 rounded-bl-xl tracking-widest text-xs border-b border-l border-' + outcomeColor + '/30';
                        tierBadge.innerHTML = tierHTML;
                    }

                    const messageHtml = '<div class="text-slate-400">vs. Neural Net GM: <span class="text-white font-bold">' + stripMascot(rivalTeamName) + '</span></div>';
                    if (messageDisplay) {
                        messageDisplay.className = 'font-mono mt-2 text-sm md:text-lg tracking-wide flex flex-col items-center justify-center gap-2.5';
                        messageDisplay.innerHTML = messageHtml;
                    }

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

                    renderScoutingReportUI();

                    if (els.btnBackToGames) els.btnBackToGames.classList.add('hidden');
                    if (els.screenGame) els.screenGame.classList.add('hidden');
                    if (els.screenSeason) els.screenSeason.classList.add('hidden');
                    if (els.screenPlayoffs) els.screenPlayoffs.classList.add('hidden');
                    if (els.screenResults) els.screenResults.classList.remove('hidden');
                    return;
                }

                // Classic, IQ, and Salary Cap modes: launch Visual Season Simulator (#screen-season)
                const outcome = simulateSeasonOutcome(playerTotalScore, config);
                finalWins = outcome.wins;
                finalLosses = outcome.losses;

                savePersonalBestIfHigher(config.sportId, activeMode, finalWins, finalLosses, playerTotalScore);
                updatePersonalBestBadgesUI();

                seasonScheduleState = generateSeasonSchedule(roster, finalWins, finalLosses, database, config);
                playoffState = null;
                seasonSimMode = 'match';
                seasonRevealedCount = 0;

                // Push regular season record to Supabase immediately so leaderboard scores are never lost
                lastEarnedXP = computeRunXpEstimate(finalWins, finalLosses, activeMode);
                lastLeaderboardSyncStatus = await pushToLeaderboard(finalWins, finalLosses, playerTotalScore);
                // Also pre-populate #screen-results DOM so it is always ready
                populateResultsScreenDOM(false);

                if (els.btnBackToGames) els.btnBackToGames.classList.add('hidden');
                if (els.screenGame) els.screenGame.classList.add('hidden');
                if (els.screenPlayoffs) els.screenPlayoffs.classList.add('hidden');
                if (els.screenResults) els.screenResults.classList.add('hidden');
                if (els.screenSeason) {
                    els.screenSeason.classList.remove('hidden');
                    renderSeasonScheduleView();
                    startMatchByMatchAnimation();
                } else if (els.screenResults) {
                    els.screenResults.classList.remove('hidden');
                }
            }, 650);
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

            if (playoffState && playoffState.isChampion) {
                ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
                ctx.fillRect(620, 68, 272, 48);
                ctx.strokeStyle = '#facc15';
                ctx.lineWidth = 2;
                ctx.strokeRect(620, 68, 272, 48);
                ctx.fillStyle = '#facc15';
                ctx.font = 'bold 16px "Space Mono", monospace';
                ctx.textAlign = 'center';
                ctx.fillText('🏆 PLAYOFF CHAMPIONS', 756, 98);
                ctx.textAlign = 'left';
            }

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

                const payload = buildLeaderboardPayload(session.user, activeMode, wins, losses, totalScore, config, roster);
                let insertResp = await global.db.from(config.leaderboardTable).insert([payload]);

                if (insertResp && insertResp.error) {
                    const errMsg = String(insertResp.error.message || insertResp.error.details || '');
                    if (errMsg.toLowerCase().includes('roster_json')) {
                        const fallbackPayload = Object.assign({}, payload);
                        delete fallbackPayload.roster_json;
                        insertResp = await global.db.from(config.leaderboardTable).insert([fallbackPayload]);
                    }
                }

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
            stopSeasonSimTimer();
            const els = getElements();
            if (mode === 'cap') {
                activeMode = subDifficulty === 'hard' ? 'cap_hard' : 'cap_normal';
            } else {
                activeMode = mode;
            }

            if (els.btnBackToGames) els.btnBackToGames.classList.add('hidden');
            if (els.screenLobby) els.screenLobby.classList.add('hidden');
            if (els.screenSeason) els.screenSeason.classList.add('hidden');
            if (els.screenPlayoffs) els.screenPlayoffs.classList.add('hidden');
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
            stopSeasonSimTimer();
            const els = getElements();
            cityRespinsLeft = 2;
            yearRespinsLeft = 2;
            currentRoll = null;
            activePosFilter = 'ALL';
            seasonScheduleState = null;
            playoffState = null;
            seasonRevealedCount = 0;
            lastLeaderboardSyncStatus = false;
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
            if (els.screenSeason) els.screenSeason.classList.add('hidden');
            if (els.screenPlayoffs) els.screenPlayoffs.classList.add('hidden');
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
            const champLine = (playoffState && playoffState.isChampion) ? ('\n🏆 ' + playoffState.championshipTitle) : '';
            let shareText = '';

            if (activeMode === 'duel') {
                const outcome = finalWins === 1 ? 'Defeated' : 'Destroyed by';
                shareText = config.share.duelTitle + '\nI just ' + outcome + ' the Neural Net GM!' + chemLine + '\n\n' + rosterLines + '\n\nCan you beat the AI? ' + config.share.url;
            } else {
                const modeName = activeMode === config.iqModeKey
                    ? config.iqModeLabel
                    : (activeMode === 'cap_hard' ? '💰 Hard Cap' : (isSalaryCapMode(activeMode) ? '💰 Normal Cap' : '💯 Classic'));
                shareText = config.share.simTitle + '\n🏆 Record: ' + formatSeasonRecord(finalWins, finalLosses, config) + champLine + '\n' + modeName + chemLine + '\n\n' + rosterLines + '\n\nCan you beat the math? ' + config.share.url;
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
            stopSeasonSimTimer();
            const els = getElements();
            if (els.btnBackToGames) els.btnBackToGames.classList.add('hidden');
            if (els.screenLobby) els.screenLobby.classList.add('hidden');
            if (els.screenGame) els.screenGame.classList.add('hidden');
            if (els.screenSeason) els.screenSeason.classList.add('hidden');
            if (els.screenPlayoffs) els.screenPlayoffs.classList.add('hidden');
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

        function injectDynastyViewportFitStyles() {
            if (typeof document === 'undefined' || document.getElementById('dynasty-viewport-fit')) return;
            const style = document.createElement('style');
            style.id = 'dynasty-viewport-fit';
            style.textContent = `
                @media (max-height: 780px) and (min-width: 768px) {
                    body.terminal-game-page main > header {
                        padding-top: 0.3rem !important;
                        padding-bottom: 0.35rem !important;
                        margin-bottom: 0.5rem !important;
                    }
                    body.terminal-game-page main > header h1 {
                        font-size: 1.45rem !important;
                        line-height: 1.1 !important;
                    }
                    #screen-game {
                        gap: 0.75rem !important;
                    }
                    #screen-game > div:first-child {
                        display: flex;
                        flex-direction: column;
                        gap: 0.6rem !important;
                    }
                    #screen-game > div:first-child > * {
                        margin-top: 0 !important;
                    }
                    #screen-game > div:first-child > div:first-child {
                        padding: 0.75rem !important;
                    }
                    #screen-game > div:first-child > div:first-child > div:first-child {
                        margin-bottom: 0.4rem !important;
                    }
                    #screen-game > div:first-child > div:first-child .grid {
                        gap: 0.5rem !important;
                    }
                    #screen-game > div:first-child > div:first-child .grid > div {
                        padding: 0.5rem 0.65rem !important;
                    }
                    #roll-city-display,
                    #roll-year-display {
                        font-size: 1.15rem !important;
                        min-height: 1.5rem !important;
                    }
                    #btn-respin-city,
                    #btn-respin-year {
                        margin-top: 0.35rem !important;
                        padding-top: 0.25rem !important;
                        padding-bottom: 0.25rem !important;
                        font-size: 10px !important;
                    }
                    #screen-game > div:first-child > div:first-child > div:last-child {
                        margin-top: 0.5rem !important;
                    }
                    #btn-spin,
                    #btn-reroll {
                        padding-top: 0.45rem !important;
                        padding-bottom: 0.45rem !important;
                        font-size: 0.78rem !important;
                    }
                    #draft-options-container {
                        padding: 0.75rem !important;
                    }
                    #draft-options-container > div:first-child {
                        margin-bottom: 0.4rem !important;
                    }
                    #position-filter-pills {
                        margin-bottom: 0.4rem !important;
                        padding-bottom: 0.35rem !important;
                    }
                    #player-buttons {
                        max-height: 200px !important;
                    }
                    #screen-game > div:last-child {
                        padding: 0.75rem !important;
                        top: 3.25rem !important;
                    }
                    #screen-game > div:last-child > div:first-child {
                        margin-bottom: 0.4rem !important;
                        padding-bottom: 0.35rem !important;
                    }
                    #cap-space-panel {
                        margin-bottom: 0.4rem !important;
                        padding: 0.3rem 0.65rem !important;
                    }
                    #roster-slots {
                        height: 270px !important;
                    }
                    #chemistry-bonus-badge {
                        margin-top: 0.45rem !important;
                        padding: 0.3rem 0.65rem !important;
                    }
                    #btn-simulate {
                        margin-top: 0.5rem !important;
                        padding-top: 0.55rem !important;
                        padding-bottom: 0.55rem !important;
                        font-size: 0.78rem !important;
                    }
                }
                body.terminal-focus-mode #screen-game > div:last-child {
                    top: 0.5rem !important;
                }
                body.terminal-focus-mode #roster-slots {
                    height: 300px !important;
                }
                body.terminal-focus-mode #player-buttons {
                    max-height: 235px !important;
                }
                /* Mobile-First Zero-Scroll Layout (phones 375px-430px, strictly <= 767px) */
                @media (max-width: 767px) {
                    #screen-game {
                        gap: 0.5rem !important;
                    }
                    #screen-game > div:first-child {
                        display: flex !important;
                        flex-direction: column !important;
                        gap: 0.5rem !important;
                    }
                    #screen-game > div:first-child > * {
                        margin-top: 0 !important;
                    }
                    /* Compact Franchise Matrix Header */
                    #screen-game > div:first-child > div:first-child {
                        padding: 0.625rem !important;
                        margin-bottom: 0.25rem !important;
                        border-radius: 0.9rem !important;
                    }
                    #screen-game > div:first-child > div:first-child > div:first-child {
                        margin-bottom: 0.3rem !important;
                    }
                    #screen-game > div:first-child > div:first-child .grid {
                        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
                        gap: 0.35rem !important;
                    }
                    #screen-game > div:first-child > div:first-child .grid > div {
                        padding: 0.4rem 0.45rem !important;
                        border-radius: 0.65rem !important;
                    }
                    #roll-city-display,
                    #roll-year-display {
                        font-size: 0.92rem !important;
                        min-height: 1.25rem !important;
                    }
                    #btn-respin-city,
                    #btn-respin-year {
                        margin-top: 0.25rem !important;
                        padding: 0.22rem 0.3rem !important;
                        font-size: 9px !important;
                    }
                    #screen-game > div:first-child > div:first-child > div:last-child {
                        margin-top: 0.4rem !important;
                        gap: 0.4rem !important;
                    }
                    #btn-spin,
                    #btn-reroll {
                        padding: 0.42rem 0.9rem !important;
                        font-size: 0.72rem !important;
                        border-radius: 0.65rem !important;
                    }
                    /* Compact Prospect Draft Panel */
                    #draft-options-container {
                        padding: 0.625rem !important;
                        border-radius: 0.9rem !important;
                    }
                    #draft-options-container > div:first-child {
                        margin-bottom: 0.3rem !important;
                    }
                    #position-filter-pills {
                        margin-bottom: 0.3rem !important;
                        padding-bottom: 0.25rem !important;
                        gap: 0.25rem !important;
                    }
                    #position-filter-pills button {
                        padding: 0.16rem 0.42rem !important;
                        font-size: 9.5px !important;
                    }
                    #player-buttons {
                        max-height: 210px !important;
                        overflow-y: auto !important;
                    }
                    #player-buttons button {
                        padding: 0.375rem 0.625rem !important;
                        font-size: 0.75rem !important;
                        border-radius: 0.65rem !important;
                    }
                    /* Compact SVG Tactical Formation / Court / Diamond / Rink / Pit Grid */
                    #screen-game > div:last-child {
                        position: static !important;
                        padding: 0.625rem !important;
                        border-radius: 0.9rem !important;
                    }
                    #screen-game > div:last-child > div:first-child {
                        margin-bottom: 0.3rem !important;
                        padding-bottom: 0.25rem !important;
                    }
                    #cap-space-panel {
                        margin-bottom: 0.3rem !important;
                        padding: 0.28rem 0.5rem !important;
                    }
                    #roster-slots {
                        height: 220px !important;
                        border-radius: 0.85rem !important;
                    }
                    #chemistry-bonus-badge {
                        margin-top: 0.35rem !important;
                        padding: 0.25rem 0.5rem !important;
                    }
                    #btn-simulate {
                        margin-top: 0.4rem !important;
                        padding: 0.52rem 0.75rem !important;
                        font-size: 0.75rem !important;
                    }
                    /* Compact Season Mode Schedule & Playoff Trigger */
                    #screen-season {
                        margin-top: 0.25rem !important;
                    }
                    #screen-season > div {
                        padding: 0.625rem !important;
                        border-radius: 0.9rem !important;
                    }
                    #season-schedule-scroll {
                        max-height: 300px !important;
                        margin-bottom: 0.5rem !important;
                    }
                }
            `;
            document.head.appendChild(style);
        }

        if (typeof document !== 'undefined') {
            injectDynastyViewportFitStyles();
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
            getSeasonScheduleState: function () { return seasonScheduleState; },
            getPlayoffState: function () { return playoffState; },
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
            resolveEmblemColors: resolveEmblemColors,
            getTeamEmblemSvg: getTeamEmblemSvg,
            getTrophySvg: getTrophySvg,
            determinePlayoffSeeding: determinePlayoffSeeding,
            generateSeasonSchedule: generateSeasonSchedule,
            generatePlayByPlayHighlight: generatePlayByPlayHighlight,
            generatePlayoffBracket: generatePlayoffBracket,
            calculateRosterScore: calculateRosterScore,
            calculateProjectedRecord: calculateProjectedRecord,
            simulateSeasonOutcome: simulateSeasonOutcome,
            resolveTierForWins: resolveTierForWins,
            generateScoutingReport: generateScoutingReport,
            getPersonalBestKey: getPersonalBestKey,
            readPersonalBest: readPersonalBest,
            savePersonalBestIfHigher: savePersonalBestIfHigher,
            buildRosterSnapshot: buildRosterSnapshot,
            computeRunXpEstimate: computeRunXpEstimate,
            buildLeaderboardPayload: buildLeaderboardPayload
        };
    }
})(typeof window !== 'undefined' ? window : globalThis);
