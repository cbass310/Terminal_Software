// assets/js/gamecast-3d.js
// Terminal Software — Lazy-Loaded Procedural Three.js 3D Stadium Football Gamecast
// Phase 1 Upgrade: Articulated 22-Player Limb Choreography, Tackler Callouts & Dynamic Camera Tracking
// Dynamically imports Three.js 0.188.0 only when mounted. Zero page-load overhead.

(function (globalScope) {
    'use strict';

    const THREE_CDN_URL = 'https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.js';
    const CAMERA_PRESETS = ['Broadcast', 'All-22 Overhead', 'Endzone'];
    const BASKETBALL_CAMERA_PRESETS = ['BROADCAST', 'OVERHEAD', 'BASELINE'];
    const HOCKEY_CAMERA_PRESETS = ['BROADCAST', 'OVERHEAD', 'GOAL CAM'];

    function getActivePresetsForState(gameState) {
        if (gameState?.sportType === 'basketball') return BASKETBALL_CAMERA_PRESETS;
        if (gameState?.sportType === 'hockey') return HOCKEY_CAMERA_PRESETS;
        return CAMERA_PRESETS;
    }

    // =========================================================================
    // 1. PURE TELEMETRY, TACKLER & CHOREOGRAPHY HELPERS (TESTABLE VIA node:test)
    // =========================================================================

    function clampNum(val, min, max) {
        const n = Number(val);
        if (!Number.isFinite(n)) return min;
        return Math.max(min, Math.min(max, n));
    }

    function lerpNum(a, b, t) {
        return a + (b - a) * clampNum(t, 0, 1);
    }

    function normalizeHex(raw, fallback = '#1e293b') {
        const cleaned = String(raw || '').trim().replace(/^#/, '');
        if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
            return `#${cleaned.toLowerCase()}`;
        }
        return fallback;
    }

    function hexLuminance(hex) {
        const clean = normalizeHex(hex, '#000000').slice(1);
        const r = parseInt(clean.slice(0, 2), 16) / 255;
        const g = parseInt(clean.slice(2, 4), 16) / 255;
        const b = parseInt(clean.slice(4, 6), 16) / 255;
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }

    function ensureSafeJerseyContrast(primaryRaw, altRaw, fallbackPrimary = '#1d4ed8', fallbackAlt = '#f8fafc') {
        let primary = normalizeHex(primaryRaw, fallbackPrimary);
        let alt = normalizeHex(altRaw, fallbackAlt);
        if (hexLuminance(primary) < 0.03) {
            primary = fallbackPrimary;
        }
        if (Math.abs(hexLuminance(primary) - hexLuminance(alt)) < 0.12) {
            alt = hexLuminance(primary) > 0.45 ? '#0f172a' : '#f8fafc';
        }
        return { primary, alt };
    }

    function hexRgbTuple(hex) {
        const clean = normalizeHex(hex, '#000000').slice(1);
        return [
            parseInt(clean.slice(0, 2), 16),
            parseInt(clean.slice(2, 4), 16),
            parseInt(clean.slice(4, 6), 16)
        ];
    }

    function rgbTupleToHex(r, g, b) {
        const clampByte = (v) => Math.max(0, Math.min(255, Math.round(v)));
        return '#' + [clampByte(r), clampByte(g), clampByte(b)]
            .map((v) => v.toString(16).padStart(2, '0'))
            .join('');
    }

    function boostHexLightness(hex, targetLum = 0.28) {
        const [r, g, b] = hexRgbTuple(hex);
        const curLum = hexLuminance(hex);
        if (curLum >= targetLum) return normalizeHex(hex, '#06b6d4');
        // Blend cleanly toward bright tinted highlight so hue stays saturated and luminous
        const denom = Math.max(0.001, 1 - curLum);
        const mix = clampNum((targetLum - curLum) / denom, 0, 0.85);
        return rgbTupleToHex(
            r + (255 - r) * mix,
            g + (255 - g) * mix,
            b + (255 - b) * mix
        );
    }

    function hexChroma(hex) {
        const [r, g, b] = hexRgbTuple(hex);
        return (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    }

    /**
     * Guarantee a vibrant, visible studio accent color for volumetric beams,
     * neon rims, and key paint—never returning pitch-black lights for dark teams
     * (e.g., Raiders, Nets, Penguins, Kings).
     */
    function getStudioGlowColor(primaryHex, altHex, fallbackAccent = '#06b6d4') {
        const primary = normalizeHex(primaryHex, '');
        const alt = normalizeHex(altHex, '');
        const fallback = normalizeHex(fallbackAccent, '#06b6d4');

        const pLum = primary ? hexLuminance(primary) : 0;
        const pChroma = primary ? hexChroma(primary) : 0;
        const aLum = alt ? hexLuminance(alt) : 0;
        const aChroma = alt ? hexChroma(alt) : 0;

        // If primary is luminous enough (or dark-but-richly-saturated like navy/emerald/burgundy), use/boost it
        if (primary && (pLum >= 0.14 || (pLum >= 0.045 && pChroma >= 0.22))) {
            return pLum < 0.24 ? boostHexLightness(primary, 0.26) : primary;
        }

        // Ultra-dark / near-black primary: promote altColor if distinct and luminous (avoid dull grays if cyan/gold fallback fits)
        if (alt && (aLum >= 0.16 || (aLum >= 0.05 && aChroma >= 0.22))) {
            // Pure white alt on black (e.g. Nets) looks sleek with subtle ice-cyan/silver lift or boosted alt
            if (aLum > 0.92 && aChroma < 0.05) {
                return '#38bdf8';
            }
            return aLum < 0.24 ? boostHexLightness(alt, 0.28) : alt;
        }

        return hexLuminance(fallback) < 0.22 ? boostHexLightness(fallback, 0.26) : fallback;
    }

    function getStudioSurfacePaintColor(primaryHex, altHex, fallbackPaint = '#1e3a8a') {
        const primary = normalizeHex(primaryHex, '');
        if (primary && (hexLuminance(primary) >= 0.055 || hexChroma(primary) >= 0.18)) {
            return hexLuminance(primary) < 0.09 ? boostHexLightness(primary, 0.12) : primary;
        }
        const alt = normalizeHex(altHex, '');
        if (alt && hexLuminance(alt) >= 0.08 && hexLuminance(alt) <= 0.88) {
            return alt;
        }
        return normalizeHex(fallbackPaint, '#1e3a8a');
    }

    function escapeHudHtml(unsafe) {
        if (unsafe === null || unsafe === undefined) return '';
        return String(unsafe)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    /**
     * Map 0..100 yardLine (0 = Away GL, 50 = Midfield, 100 = Home GL)
     * onto Three.js world X in [-50 .. +50].
     */
    function yardToWorldX(yardLine) {
        return clampNum(yardLine, 0, 100) - 50;
    }

    /**
     * Extract primary tackler name from trailing parentheses in play-by-play text,
     * e.g. "K. Monangai right end pushed ob at CHI 39 for 12 yards (A. Booker)." -> "A. Booker"
     */
    function extractTacklerName(text) {
        const str = String(text || '').trim();
        if (!str) return '';
        // Ignore score or formation parens like (CHI 6 - GB 0), (Shotgun), (No Huddle)
        const parenMatches = [...str.matchAll(/\(([^)]+)\)/g)];
        for (let i = parenMatches.length - 1; i >= 0; i--) {
            const inner = parenMatches[i][1].trim();
            if (!inner) continue;
            if (/^(?:shotgun|no huddle|pistol|wildcat|field goal|punt|kickoff|penal)/i.test(inner)) continue;
            if (/^\s*[A-Z]{2,5}\s+\d+\s*[-–]\s*[A-Z]{2,5}\s+\d+\s*$/i.test(inner)) continue;
            if (/^\s*\d+\s*[-–]\s*\d+\s*$/.test(inner)) continue;
            // First defender if multiple listed like "T. Hopper; J. Bullard"
            const firstToken = inner.split(/[;,]/)[0].trim();
            if (/^[A-Z]\.?\s*[A-Za-z'.-]+(?:\s+[A-Za-z'.-]+){0,2}$/.test(firstToken) || firstToken.length >= 3) {
                return firstToken;
            }
        }
        // Fallback: "sacked by M. Sweat" / "INTERCEPTED by D. Thieneman"
        const byMatch = str.match(/\b(?:sacked|intercepted|forced|recovered|blocked)\s+by\s+([A-Z]\.[A-Za-z'.-]+(?:\s+[A-Za-z'.-]+)?)/i);
        return byMatch && byMatch[1] ? byMatch[1].trim() : '';
    }

    /**
     * Extract target player + outcome callout label (e.g. "R. Odunze (TOUCHDOWN)")
     * directly from play-by-play text for the floating 3D target pill.
     */
    function extractPlayTargetLabel(text, badge, yards) {
        const clean = String(text || '').replace(/^\([^)]+\)\s*/, '').trim();
        let player = '';
        const passToMatch = clean.match(/\b(?:pass(?:\s+\w+)*\s+to|intended\s+for)\s+([A-Z][A-Za-z'.-]*(?:\s+[A-Z][A-Za-z'.-]+){0,2}?)(?=\s+(?:for|at|to|pushed|ran|ob|is|was|TOUCHDOWN|INTERCEPTED|,|$))/i);
        if (passToMatch && passToMatch[1]) {
            player = passToMatch[1].trim();
        } else {
            const rushMatch = clean.match(/^([A-Z]\.[A-Za-z'.-]+(?:\s+[A-Z][A-Za-z'.-]+)?|[A-Z][a-z'.-]+\s+[A-Z][A-Za-z'.-]+)\s+(?:right|left|up|middle|rush|scrambles|kneels)/i);
            if (rushMatch && rushMatch[1]) {
                player = rushMatch[1].trim();
            }
        }
        let ydsNum = Number(yards);
        if (!Number.isFinite(ydsNum)) {
            const mYds = clean.match(/\bfor\s+(-?\d+)\s*(?:yds?|yards?)\b/i);
            if (mYds) ydsNum = parseInt(mYds[1], 10);
        }
        const suffix = badge === 'TOUCHDOWN'
            ? 'TOUCHDOWN'
            : (badge === 'INTERCEPTION'
                ? 'INTERCEPTED'
                : (Number.isFinite(ydsNum) && ydsNum !== 0 ? `${ydsNum > 0 ? `+${ydsNum}` : ydsNum} YDS` : badge));

        if (player) return `${player} (${suffix})`;
        if (Number.isFinite(ydsNum) && ydsNum !== 0) return `${badge} (${ydsNum > 0 ? `+${ydsNum}` : ydsNum} YDS)`;
        return badge;
    }

    /**
     * Parse play type badge, Shotgun/Under-Center alignment, lateral/depth target, and tackler.
     */
    function parsePlayDirectionAndType(lastPlay = {}, attackDir = 1) {
        const text = String(lastPlay?.text || '').trim();
        const type = String(lastPlay?.type || '').trim();
        const lower = `${type} ${text}`.toLowerCase();

        const isShotgun = /\bshotgun\b|\bpistol\b/.test(lower);
        const isTouchdown = Boolean(lastPlay?.isTouchdown) || /\btouchdown\b/.test(lower);
        const isInterception = /\binterception\b|\bintercepted\b/.test(lower);
        const isFumble = /\bfumble\b/.test(lower);
        const isTurnover = Boolean(lastPlay?.isTurnover) || isInterception || isFumble;
        const isPenalty = /\bpenalty\b/.test(lower);
        const isSack = /\bsack(?:ed)?\b/.test(lower);
        const isFieldGoal = /\bfield goal\b/.test(lower);
        const isPunt = /\bpunt(?:ed|s)?\b/.test(lower);
        const isKickoff = /\bkickoff\b|\bkicks\b/.test(lower);
        const isIncomplete = /\bincomplete\b/.test(lower);
        const isOutOfBounds = /\bpushed ob\b|\bran ob\b|\bout of bounds\b/.test(lower);
        const isPass = !isSack && (/\bpass\b|\bcomplete\b|\bincomplete\b|\bthrown\b/.test(lower));
        const isRush = !isPass && !isFieldGoal && !isPunt && !isKickoff && (
            /\brush(?:es|ed|ing)?\b|\brun\b|\bscramble\b|\bup the middle\b|\bleft guard\b|\bright guard\b|\bleft tackle\b|\bright tackle\b|\bleft end\b|\bright end\b/.test(lower)
        );
        const isSweepOrPitch = /\bleft end\b|\bright end\b|\bpitch\b|\btoss\b/.test(lower);

        let badge = 'PLAY';
        if (isTouchdown) badge = 'TOUCHDOWN';
        else if (isInterception) badge = 'INTERCEPTION';
        else if (isFumble) badge = 'FUMBLE';
        else if (isPenalty) badge = 'PENALTY';
        else if (isSack) badge = 'SACK';
        else if (isFieldGoal) badge = 'FIELD GOAL';
        else if (isPunt) badge = 'PUNT';
        else if (isKickoff) badge = 'KICKOFF';
        else if (isPass) badge = 'PASS';
        else if (isRush) badge = 'RUSH';

        let lateralFactor = 0;
        let depth = 'short';
        if (/\bdeep\b/.test(lower)) depth = 'deep';

        if (/\bdeep left\b/.test(lower)) lateralFactor = -0.62;
        else if (/\bdeep right\b/.test(lower)) lateralFactor = 0.62;
        else if (/\bshort left\b/.test(lower)) lateralFactor = -0.48;
        else if (/\bshort right\b/.test(lower)) lateralFactor = 0.48;
        else if (/\bleft end\b|\bleft sideline\b/.test(lower)) lateralFactor = -0.74;
        else if (/\bright end\b|\bright sideline\b/.test(lower)) lateralFactor = 0.74;
        else if (/\bleft tackle\b|\bleft guard\b|\bleft\b/.test(lower)) lateralFactor = -0.36;
        else if (/\bright tackle\b|\bright guard\b|\bright\b/.test(lower)) lateralFactor = 0.36;
        else if (/\bmiddle\b/.test(lower)) lateralFactor = 0;

        const sideSign = attackDir >= 0 ? 1 : -1;
        const targetZ = clampNum(lateralFactor * sideSign * 22, -23, 23);

        let category = 'play';
        if (isPass) category = 'pass';
        else if (isSack) category = 'sack';
        else if (isRush) category = 'rush';
        else if (isFieldGoal || isPunt || isKickoff) category = 'kick';

        const targetLabel = extractPlayTargetLabel(text, badge, lastPlay?.yards);
        const tacklerName = extractTacklerName(text);

        return {
            badge,
            category,
            depth,
            lateralFactor,
            targetZ,
            isShotgun,
            isSweepOrPitch,
            isTouchdown,
            isTurnover,
            isIncomplete,
            isOutOfBounds,
            isSack,
            isScoring: Boolean(lastPlay?.isScoring) || isTouchdown,
            targetLabel,
            tacklerName
        };
    }

    function formatPeriodClockLabel(period, clock, sportType, leagueKey) {
        const p = Number(period) || 1;
        let pLabel;
        if (sportType === 'hockey') {
            pLabel = p === 1 ? '1ST' : (p === 2 ? '2ND' : (p === 3 ? '3RD' : (p === 4 ? 'OT' : `${p - 3}OT`)));
        } else if (sportType === 'basketball' && leagueKey === 'ncaab') {
            pLabel = p === 1 ? '1ST' : (p === 2 ? '2ND' : (p === 3 ? 'OT' : `${p - 2}OT`));
        } else {
            pLabel = p <= 4 ? `Q${p}` : (p === 5 ? 'OT' : `${p - 4}OT`);
        }
        const clk = String(clock || '').trim();
        return clk ? `${pLabel} ${clk}` : pLabel;
    }

    function formatScoreBugText(gameState) {
        const awayAbbr = String(gameState?.away?.abbr || 'AWY').toUpperCase();
        const homeAbbr = String(gameState?.home?.abbr || 'HME').toUpperCase();
        const awayScore = gameState?.away?.score !== undefined && gameState?.away?.score !== null ? gameState.away.score : 0;
        const homeScore = gameState?.home?.score !== undefined && gameState?.home?.score !== null ? gameState.home.score : 0;
        const clockPart = gameState?.periodDisplay
            ? String(gameState.periodDisplay).trim()
            : formatPeriodClockLabel(gameState?.period, gameState?.clock, gameState?.sportType, gameState?.leagueKey);
        if (gameState?.sportType === 'hockey') {
            const awaySog = Number.isFinite(Number(gameState?.away?.sog)) ? Number(gameState.away.sog) : 0;
            const homeSog = Number.isFinite(Number(gameState?.home?.sog)) ? Number(gameState.home.sog) : 0;
            return `${awayAbbr} ${awayScore} - ${homeScore} ${homeAbbr} • ${clockPart} • SOG ${awaySog}-${homeSog}`;
        }
        return `${awayAbbr} ${awayScore} - ${homeScore} ${homeAbbr} • ${clockPart}`;
    }

    function isNonScrimmagePlay(play, sportType = 'football') {
        if (!play || typeof play !== 'object') return true;
        const typeText = String(play?.type?.text || play?.type?.abbreviation || play?.type || '').trim();
        const text = String(play?.text || play?.shortText || '').trim();
        if (!typeText && !text) return true;

        if (sportType === 'hockey') {
            if (Boolean(play.scoringPlay) || Boolean(play.shootingPlay) || Boolean(play.isGoal) || Boolean(play.isShotOnGoal)) return false;
            const combined = `${typeText} ${text}`.trim();
            const hasHockeyAction = /\b(?:goal|scores?|scored|shot|slap\s*shot|wrist\s*shot|snap\s*shot|backhand|tip-?in|wrap-?around|deflected|save|saved|missed|blocked|hit|hits|penalty|major|minor|faceoff)\b/i.test(combined);
            if (/^(?:end\s*(?:of\s*)?period|start\s*(?:of\s*)?period|tv\s*timeout|official\s*timeout|commercial\s*timeout|media\s*timeout|team\s*timeout|timeout|stoppage|intermission|delay\s*of\s*game|challenge|instant\s*replay)/i.test(typeText) && !/\b(?:goal|scores?|shot|save|hit|penalty|blocked|missed)\b/i.test(text)) {
                return true;
            }
            const hasHockeyStoppage = /\b(?:end\s+of\s+(?:the\s+)?(?:\d+(?:st|nd|rd|th)|first|second|third|overtime)?\s*period|tv\s+timeout|official\s+timeout|commercial\s+timeout|media\s+timeout|intermission|stoppage\s+in\s+play|stoppage\b)\b/i.test(combined);
            return hasHockeyStoppage && !hasHockeyAction;
        }

        if (sportType === 'basketball') {
            if (Boolean(play.isScoring) || Boolean(play.isMake) || Boolean(play.scoringPlay) || Boolean(play.shootingPlay)) return false;
            if (/^(?:official\s*(?:tv)?\s*timeout|tv\s*timeout|full\s*timeout|short\s*timeout|20\s*sec\.?\s*timeout|timeout|substitution|end\s*period|end\s*of\s*(?:period|quarter|half|game)|start\s*period|jump\s*ball|jumpball|delay\s*of\s*game|instant\s*replay)/i.test(typeText)) {
                return true;
            }
            const combined = `${typeText} ${text}`.trim();
            const hasStoppage = /\b(?:official\s*(?:tv)?\s*timeout|tv\s*timeout|full\s+timeout|short\s+timeout|20\s*sec\.?\s*timeout|enters\s+the\s+game\s+for|substitution|end\s+of\s+(?:the\s+)?(?:1st|2nd|3rd|4th|first|second|third|fourth)?\s*(?:quarter|half|period|game)|jump\s+ball|vs\.\s+.+\(.*wins\s+tip)\b/i.test(combined);
            const hasAction = /\b(?:makes?|miss(?:es|ed)?|three\s+point|3-pt|3pt|jumper|jump\s+shot|layup|dunk|hook\s+shot|tip\s+shot|free\s+throw|turnover|steal|block|rebound|foul)\b/i.test(combined);
            return hasStoppage && !hasAction;
        }

        if (/^(?:timeout|official\s+timeout|tv\s+timeout|media\s+timeout|injury\s+timeout|team\s+timeout|charged\s+timeout|end\s+period|end\s+quarter|end\s+of\s+(?:1st|2nd|3rd|4th|first|second|third|fourth|the)?\s*(?:quarter|half|period|game|regulation)|two[-\s]?minute\s+warning|2[-\s]?minute\s+warning|halftime|coin\s+toss|start\s+of\s+(?:period|quarter|half|game))/i.test(typeText)) {
            return true;
        }
        if (/^timeout\b/i.test(text)) return true;
        const combined = `${typeText} ${text}`.trim();
        const hasStoppage = /\b(?:official\s+timeout|tv\s+timeout|media\s+timeout|injury\s+timeout|team\s+timeout|charged\s+timeout|timeout\s+#?\d*(?:\s+by|\s+at)?|end\s+(?:of\s+)?(?:1st|2nd|3rd|4th|first|second|third|fourth|the)?\s*(?:quarter|half|period|game|regulation)|end\s+quarter|end\s+period|two[-\s]?minute\s+warning|2[-\s]?minute\s+warning|halftime|coin\s+toss)\b/i.test(combined);
        const hasScrimmage = /\b(?:pass(?:es|ed|ing)?|rush(?:es|ed|ing)?|sacked|punt(?:s|ed|ing)?|field\s+goal|kickoff|kicks|kneels|spiked|extra\s+point|two-point|scrambles|intercepted|fumble)\b/i.test(combined);
        return hasStoppage && !hasScrimmage;
    }

    function normalizeGameState(rawState = {}) {
        const sportType = rawState?.sportType === 'basketball'
            ? 'basketball'
            : (rawState?.sportType === 'hockey' ? 'hockey' : 'football');
        const leagueKey = String(
            rawState?.leagueKey || (sportType === 'basketball' ? 'nba' : (sportType === 'hockey' ? 'nhl' : 'nfl'))
        ).trim().toLowerCase();
        const awayAbbr = String(rawState?.away?.abbr || 'AWY').trim().toUpperCase() || 'AWY';
        const homeAbbr = String(rawState?.home?.abbr || 'HME').trim().toUpperCase() || 'HME';
        const awayContrast = ensureSafeJerseyContrast(rawState?.away?.color, rawState?.away?.altColor, '#0284c7', '#e2e8f0');
        const homeContrast = ensureSafeJerseyContrast(rawState?.home?.color, rawState?.home?.altColor, '#16a34a', '#f8fafc');

        const possAbbr = String(rawState?.possessionAbbr || ((sportType === 'basketball' || sportType === 'hockey') ? homeAbbr : awayAbbr)).trim().toUpperCase();
        let attackDir = Number(rawState?.attackDir);
        if (attackDir !== 1 && attackDir !== -1) {
            attackDir = possAbbr === homeAbbr ? -1 : 1;
        }
        const playAttackDir = (Number(rawState?.playAttackDir) === 1 || Number(rawState?.playAttackDir) === -1)
            ? Number(rawState.playAttackDir)
            : attackDir;

        const endYardLine = clampNum(rawState?.endYardLine ?? 50, 0, 100);
        const startYardLine = rawState?.startYardLine !== null && rawState?.startYardLine !== undefined
            ? clampNum(rawState.startYardLine, 0, 100)
            : endYardLine;
        const firstDownYardLine = rawState?.firstDownYardLine !== null && rawState?.firstDownYardLine !== undefined
            ? clampNum(rawState.firstDownYardLine, 0, 100)
            : null;

        const period = Number(rawState?.period || 1) || 1;
        const clock = String(rawState?.clock || '').trim();
        const periodDisplay = String(
            rawState?.periodDisplay || formatPeriodClockLabel(period, clock, sportType, leagueKey)
        ).trim();

        const rawLast = rawState?.lastPlay || {};
        const shotSliceCap = sportType === 'hockey' ? 15 : 12;
        const recentShots = Array.isArray(rawState?.recentShots)
            ? rawState.recentShots.slice(-shotSliceCap).map((s, idx, arr) => ({
                id: String(s?.id || idx),
                x: Number.isFinite(Number(s?.x)) ? Number(s.x) : null,
                y: Number.isFinite(Number(s?.y)) ? Number(s.y) : null,
                made: Boolean(s?.made || s?.isGoal),
                isGoal: Boolean(s?.isGoal || s?.made),
                isShotOnGoal: Boolean(s?.isShotOnGoal),
                isMissOrBlock: Boolean(s?.isMissOrBlock),
                teamAbbr: String(s?.teamAbbr || '').trim().toUpperCase(),
                side: s?.side === 'away' ? 'away' : 'home',
                points: Number(s?.points || 0) || 0,
                text: String(s?.text || '').replace(/espn/gi, 'Terminal').trim(),
                distance: Number.isFinite(Number(s?.distance)) ? Number(s.distance) : null,
                isLatest: Boolean(s?.isLatest) || idx === arr.length - 1
            }))
            : [];

        const awaySog = Number.isFinite(Number(rawState?.away?.sog)) ? Number(rawState.away.sog) : 0;
        const homeSog = Number.isFinite(Number(rawState?.home?.sog)) ? Number(rawState.home.sog) : 0;

        return {
            sportType,
            leagueKey,
            away: {
                abbr: awayAbbr,
                location: String(rawState?.away?.location || '').trim(),
                name: String(rawState?.away?.name || '').trim(),
                color: awayContrast.primary,
                altColor: awayContrast.alt,
                rawColor: normalizeHex(rawState?.away?.color, awayContrast.primary),
                rawAltColor: normalizeHex(rawState?.away?.altColor, awayContrast.alt),
                score: Number.isFinite(Number(rawState?.away?.score)) ? Number(rawState.away.score) : 0,
                sog: awaySog
            },
            home: {
                abbr: homeAbbr,
                location: String(rawState?.home?.location || '').trim(),
                name: String(rawState?.home?.name || '').trim(),
                color: homeContrast.primary,
                altColor: homeContrast.alt,
                rawColor: normalizeHex(rawState?.home?.color, homeContrast.primary),
                rawAltColor: normalizeHex(rawState?.home?.altColor, homeContrast.alt),
                score: Number.isFinite(Number(rawState?.home?.score)) ? Number(rawState.home.score) : 0,
                sog: homeSog
            },
            clock,
            period,
            periodDisplay,
            possessionAbbr: possAbbr,
            possessionSide: possAbbr === homeAbbr ? 'home' : 'away',
            attackDir,
            playAttackDir,
            downDistance: sportType === 'basketball'
                ? periodDisplay
                : (sportType === 'hockey'
                    ? String(rawState?.downDistance || `SOG ${awaySog}-${homeSog}`).trim()
                    : String(rawState?.downDistance || 'LIVE SNAP').trim()),
            ballOnText: String(rawState?.ballOnText || '50').trim(),
            startYardLine,
            endYardLine,
            firstDownYardLine,
            recentShots,
            isRecap: Boolean(rawState?.isRecap),
            recapStatusLabel: String(rawState?.recapStatusLabel || (rawState?.isRecap ? 'FINAL' : '')).trim(),
            chyronText: String(rawState?.chyronText || '').replace(/espn/gi, 'Terminal').trim(),
            lastPlay: {
                id: String(rawLast.id || ''),
                text: String(rawLast.text || (sportType === 'basketball'
                    ? 'Live possession synced.'
                    : (sportType === 'hockey' ? 'Live ice telemetry synced.' : 'Live snap telemetry synced.'))).replace(/espn/gi, 'Terminal').trim(),
                type: String(rawLast.type || '').replace(/espn/gi, 'Terminal').trim(),
                teamAbbr: String(rawLast.teamAbbr || possAbbr).trim().toUpperCase(),
                side: rawLast.side === 'away' ? 'away' : (rawLast.side === 'home' ? 'home' : (possAbbr === homeAbbr ? 'home' : 'away')),
                coordinate: (rawLast.coordinate && Number.isFinite(Number(rawLast.coordinate.x)) && Number.isFinite(Number(rawLast.coordinate.y)))
                    ? { x: Number(rawLast.coordinate.x), y: Number(rawLast.coordinate.y) }
                    : null,
                points: Number(rawLast.points || 0) || 0,
                isMake: Boolean(rawLast.isMake),
                isMiss: Boolean(rawLast.isMiss),
                isGoal: Boolean(rawLast.isGoal),
                isShotOnGoal: Boolean(rawLast.isShotOnGoal),
                isFreeThrow: Boolean(rawLast.isFreeThrow),
                isThreePointer: Boolean(rawLast.isThreePointer),
                distance: Number.isFinite(Number(rawLast.distance)) ? Number(rawLast.distance) : null,
                yards: Number.isFinite(Number(rawLast.yards)) ? Number(rawLast.yards) : Math.round((endYardLine - startYardLine) * playAttackDir),
                isScoring: Boolean(rawLast.isScoring) || Boolean(rawLast.isMake) || Boolean(rawLast.isGoal),
                isTouchdown: Boolean(rawLast.isTouchdown),
                isTurnover: Boolean(rawLast.isTurnover)
            }
        };
    }

    function getHockeyCameraPresetPose(presetName, rinkDir, targetSpot = { x: 0, z: 0 }, puckWorldPos = null, animRawT = 1) {
        const dir = rinkDir >= 0 ? 1 : -1;
        const targetNetX = dir * 53.4;
        const zoneMidX = dir * 26.0;
        const nameUpper = String(presetName || 'BROADCAST').toUpperCase();

        if (nameUpper === 'OVERHEAD') {
            return {
                position: { x: dir * 6, y: 74, z: 22 },
                lookAt: { x: dir * 12, y: 0.5, z: 0 }
            };
        }
        if (nameUpper === 'GOAL CAM') {
            return {
                position: { x: dir * 67.5, y: 11.2, z: 4.5 },
                lookAt: { x: dir * 24.0, y: 1.8, z: 0 }
            };
        }
        // BROADCAST: Studio Diorama hero framing — floating beveled rink slab + overhead beams + floor glow
        const px = puckWorldPos && Number.isFinite(puckWorldPos.x) ? puckWorldPos.x : (targetSpot?.x ?? zoneMidX);
        const pz = puckWorldPos && Number.isFinite(puckWorldPos.z) ? puckWorldPos.z : (targetSpot?.z ?? 0);
        const blendT = clampNum(animRawT, 0, 1);
        const trackX = lerpNum(dir * 9.0, (px + targetNetX) * 0.44, blendT * 0.68);
        const trackZ = lerpNum(0, pz * 0.24, blendT * 0.72);
        return {
            position: {
                x: clampNum(trackX - dir * 6.0, -36, 36),
                y: 31.5 - blendT * 2.5,
                z: 55.0 - blendT * 4.0
            },
            lookAt: {
                x: clampNum(trackX + dir * 2.8, -38, 38),
                y: 0.4,
                z: clampNum(trackZ, -12, 12)
            }
        };
    }

    function getBasketballCameraPresetPose(presetName, courtDir, targetSpot = { x: 0, z: 0 }, ballWorldPos = null, animRawT = 1) {
        const dir = courtDir >= 0 ? 1 : -1;
        const hoopX = dir * 41.75;
        const halfCenterX = dir * 20.5;
        const nameUpper = String(presetName || 'BROADCAST').toUpperCase();

        if (nameUpper === 'OVERHEAD') {
            return {
                position: { x: dir * 6, y: 54, z: 19 },
                lookAt: { x: dir * 16, y: 0.5, z: 0 }
            };
        }
        if (nameUpper === 'BASELINE') {
            return {
                position: { x: dir * 56, y: 12.5, z: 5.5 },
                lookAt: { x: dir * 20, y: 2.4, z: 0 }
            };
        }
        // BROADCAST: Studio Diorama hero framing capturing floating court slab, hoops & volumetric beams
        const bx = ballWorldPos && Number.isFinite(ballWorldPos.x) ? ballWorldPos.x : (targetSpot?.x ?? halfCenterX);
        const bz = ballWorldPos && Number.isFinite(ballWorldPos.z) ? ballWorldPos.z : (targetSpot?.z ?? 0);
        const blendT = clampNum(animRawT, 0, 1);
        const trackX = lerpNum(halfCenterX, (bx + hoopX) * 0.44, blendT * 0.6);
        const trackZ = lerpNum(0, bz * 0.22, blendT * 0.68);
        return {
            position: {
                x: clampNum(trackX - dir * 4.5, -34, 34),
                y: 25.5 - blendT * 2.0,
                z: 46.5 - blendT * 3.0
            },
            lookAt: {
                x: clampNum(trackX + dir * 2.0, -35, 35),
                y: 0.8,
                z: clampNum(trackZ, -10, 10)
            }
        };
    }

    function getCameraPresetPose(presetName, losX, targetX, attackDir, ballWorldPos = null, animRawT = 1) {
        const focusX = clampNum((losX + targetX) * 0.5, -42, 42);
        const dir = attackDir >= 0 ? 1 : -1;
        if (presetName === 'All-22 Overhead') {
            return {
                position: { x: focusX - dir * 5, y: 60, z: 24 },
                lookAt: { x: focusX + dir * 4, y: 0.5, z: 0 }
            };
        }
        if (presetName === 'Endzone') {
            return {
                position: { x: clampNum(losX - dir * 24, -64, 64), y: 15.5, z: 0 },
                lookAt: { x: clampNum(losX + dir * 20, -56, 56), y: 2.0, z: 0 }
            };
        }
        // Broadcast: Dynamic TV tracking camera (Pre-Snap LOS -> Live Ball Pan/Zoom -> Post-Play Settle)
        const trackX = ballWorldPos && Number.isFinite(ballWorldPos.x) ? ballWorldPos.x : focusX;
        const trackZ = ballWorldPos && Number.isFinite(ballWorldPos.z) ? ballWorldPos.z : 0;
        let camFocusX = losX + dir * 3;
        let camFocusZ = -2.2;
        let zoomT = 0;

        if (animRawT < 0.14) {
            // Pre-snap: cleanly frames LOS, formations & floating studio diorama edge
            camFocusX = losX + dir * 2;
            camFocusZ = -2.2;
            zoomT = 0;
        } else if (animRawT <= 0.88) {
            const playEase = clampNum((animRawT - 0.14) / 0.74, 0, 1);
            camFocusX = lerpNum(losX + dir * 2, trackX + dir * 2.5, playEase);
            camFocusZ = lerpNum(-2.2, trackZ * 0.38 - 1.4, playEase);
            zoomT = Math.sin(playEase * Math.PI * 0.75) * 0.85;
        } else {
            // Post-play settle: gently focus ending spot / touchdown pillar
            camFocusX = lerpNum(trackX + dir * 2, targetX, 0.75);
            camFocusZ = lerpNum(trackZ * 0.36 - 1.4, trackZ * 0.34 - 1.2, 0.75);
            zoomT = 0.55;
        }

        return {
            position: {
                x: clampNum(camFocusX - dir * (18 - zoomT * 4.5), -52, 52),
                y: 33.5 - zoomT * 5.5,
                z: 54.5 - zoomT * 8.5
            },
            lookAt: {
                x: clampNum(camFocusX, -48, 48),
                y: 0.6 + zoomT * 0.3,
                z: clampNum(camFocusZ, -16, 12)
            }
        };
    }

    /**
     * Build 11 Offensive & 11 Defensive pre-snap positions anchored at startYardLine.
     * Supports Shotgun vs Under-Center QB/RB alignment + selects closest pursuit defender.
     */
    function buildOffenseDefenseFormations(anchorYardLine, attackDir, playInfo) {
        const dir = attackDir >= 0 ? 1 : -1;
        const losX = yardToWorldX(anchorYardLine);
        const clampX = (x) => clampNum(x, -56, 56);
        const clampZ = (z) => clampNum(z, -24.5, 24.5);
        const isShotgun = Boolean(playInfo?.isShotgun);

        const offOffsets = [
            { role: 'C', dx: -0.85, dz: 0 },
            { role: 'LG', dx: -1.05, dz: -2.1 },
            { role: 'RG', dx: -1.05, dz: 2.1 },
            { role: 'LT', dx: -1.25, dz: -4.2 },
            { role: 'RT', dx: -1.25, dz: 4.2 },
            { role: 'TE', dx: -1.45, dz: 6.4 },
            { role: 'QB', dx: isShotgun ? -4.8 : -1.85, dz: 0 },
            { role: 'WR_SLOT', dx: -2.1, dz: -9.5 },
            { role: 'WR_X', dx: -1.2, dz: -16.8 },
            { role: 'RB', dx: isShotgun ? -5.1 : -6.2, dz: isShotgun ? 2.4 : 0.4 },
            { role: 'WR_Z', dx: -1.35, dz: 16.5 }
        ];

        const sideSign = dir;
        const lat = playInfo?.lateralFactor || 0;
        const isRushOrSack = playInfo?.category === 'rush' || playInfo?.category === 'sack';
        const highlightedOffIdx = playInfo?.category === 'sack'
            ? 6
            : (isRushOrSack ? 9 : (lat < -0.18 ? 8 : (lat === 0 ? 7 : 10)));

        const offense = offOffsets.map((p, idx) => ({
            role: p.role,
            x: clampX(losX + p.dx * dir),
            z: clampZ(p.dz * sideSign),
            isTarget: idx === highlightedOffIdx
        }));

        const defOffsets = [
            { role: 'DT1', dx: 1.0, dz: -1.8 },
            { role: 'DT2', dx: 1.0, dz: 1.8 },
            { role: 'DE1', dx: 1.1, dz: -4.9 },
            { role: 'DE2', dx: 1.1, dz: 5.1 },
            { role: 'MLB', dx: 4.5, dz: 0 },
            { role: 'WLB', dx: 4.8, dz: -4.8 },
            { role: 'SLB', dx: 4.8, dz: 5.4 },
            { role: 'CB1', dx: 4.6, dz: -16.4 },
            { role: 'CB2', dx: 4.6, dz: 16.2 },
            { role: 'SS', dx: 10.8, dz: 6.8 },
            { role: 'FS', dx: 12.6, dz: -5.8 }
        ];

        // Choose primary pursuit tackler defender closest to play zone
        let tacklerDefIdx = 4; // MLB default
        if (playInfo?.category === 'sack') tacklerDefIdx = 3; // DE2 edge rusher
        else if (playInfo?.category === 'pass') {
            if (playInfo.depth === 'deep') tacklerDefIdx = lat < 0 ? 10 : 9; // FS / SS
            else tacklerDefIdx = lat < -0.18 ? 7 : (lat > 0.18 ? 8 : 4); // CB1 / CB2 / MLB
        } else if (playInfo?.category === 'rush') {
            tacklerDefIdx = lat < -0.2 ? 5 : (lat > 0.2 ? 6 : 4); // WLB / SLB / MLB
        }

        const defense = defOffsets.map((p, idx) => ({
            role: p.role,
            x: clampX(losX + p.dx * dir),
            z: clampZ(p.dz * sideSign),
            isTarget: false,
            isTackler: idx === tacklerDefIdx
        }));

        return { offense, defense, highlightedOffIdx, tacklerDefIdx, losX };
    }

    /**
     * Evaluate articulated player positions & poses for a given play timeline progress rawT in [0..1].
     * Pure deterministic choreography used by the 60fps animation loop & unit tests.
     */
    function evaluatePlayChoreography(animParams, rawT) {
        const p = animParams;
        const dir = p.attackDir >= 0 ? 1 : -1;
        const endX = p.endX;
        const endZ = p.endZ;
        const preSnapEnd = 0.14;
        const isPreSnap = rawT < preSnapEnd;

        const offStates = p.formation.offense.map((slot) => ({
            x: slot.x,
            z: slot.z,
            rotY: dir >= 0 ? 0 : Math.PI,
            pose: 'idle',
            speed: 0
        }));
        const defStates = p.formation.defense.map((slot) => ({
            x: slot.x,
            z: slot.z,
            rotY: dir >= 0 ? Math.PI : 0,
            pose: 'idle',
            speed: 0
        }));

        const qbSlot = p.formation.offense[6];
        const rbSlot = p.formation.offense[9];
        const losX = p.formation.losX;

        // 1. Pre-snap alignment (3-point OL/DL stance)
        if (isPreSnap) {
            for (let i = 0; i <= 5; i++) offStates[i].pose = 'threePoint';
            for (let i = 0; i <= 3; i++) defStates[i].pose = 'threePoint';
            return {
                phase: 'pre_snap',
                offStates,
                defStates,
                ball: { x: p.formation.offense[0].x, y: 0.45, z: 0 },
                tackleImpact: 0,
                celebrating: false
            };
        }

        const postSnapT = clampNum((rawT - preSnapEnd) / (1 - preSnapEnd), 0, 1);

        // 2. Active Trench Clash (OL indices 0..5 vs DL indices 0..3)
        const clashBlend = clampNum(postSnapT * 3.5, 0, 1);
        for (let i = 0; i <= 5; i++) {
            const pushDist = (p.playInfo.category === 'rush' ? 1.4 : 0.45) * clashBlend * dir;
            offStates[i].x = clampNum(p.formation.offense[i].x + pushDist, -56, 56);
            offStates[i].pose = 'trenchBlock';
            offStates[i].speed = 1.2;
        }
        for (let i = 0; i <= 3; i++) {
            const dl = p.formation.defense[i];
            if (p.playInfo.category === 'sack' && i === p.formation.tacklerDefIdx) {
                // Edge rusher beats tackle & chases QB
                const rushT = clampNum(postSnapT / 0.85, 0, 1);
                const ease = 1 - Math.pow(1 - rushT, 2);
                defStates[i].x = lerpNum(dl.x, endX, ease);
                defStates[i].z = lerpNum(dl.z, endZ, ease);
                defStates[i].rotY = Math.atan2(-(endZ - dl.z), endX - dl.x);
                defStates[i].pose = rushT > 0.78 ? 'tackleLunge' : 'sprint';
                defStates[i].speed = 3.2;
            } else {
                const holdX = p.playInfo.category === 'rush' ? 0.55 : -0.35;
                defStates[i].x = clampNum(dl.x + holdX * clashBlend * dir, -56, 56);
                defStates[i].pose = 'trenchBlock';
                defStates[i].speed = 1.2;
            }
        }

        // 3. Play-Type Specific Skill Player & Ball Choreography
        let ball = { x: qbSlot.x, y: 1.5, z: qbSlot.z };
        let phase = 'action';
        let tackleImpact = 0;
        let celebrating = false;

        if (p.playInfo.category === 'pass') {
            const dropEnd = 0.25;
            const throwStart = 0.25;
            const throwEnd = 0.65;
            const catchX = p.catchX !== undefined ? p.catchX : endX;
            const catchZ = p.catchZ !== undefined ? p.catchZ : endZ;

            // QB Dropback + Plant & Throw
            const dropT = clampNum(postSnapT / dropEnd, 0, 1);
            const qbDropX = clampNum(qbSlot.x - (p.playInfo.isShotgun ? 2.4 : 5.4) * dir * dropT, -56, 56);
            offStates[6].x = qbDropX;
            offStates[6].z = qbSlot.z;
            if (postSnapT < throwStart) {
                offStates[6].pose = 'sprint';
                offStates[6].speed = 2.0;
            } else if (postSnapT < throwStart + 0.14) {
                offStates[6].pose = 'qbThrow';
                offStates[6].speed = (postSnapT - throwStart) / 0.14;
            } else {
                offStates[6].pose = 'idle';
            }

            // RB checks down / pass blocks
            offStates[9].x = clampNum(rbSlot.x + 1.8 * dir * Math.min(1, postSnapT * 2), -56, 56);
            offStates[9].z = clampNum(rbSlot.z + 2.5 * dir * Math.min(1, postSnapT * 1.6), -24, 24);
            offStates[9].pose = postSnapT < 0.55 ? 'sprint' : 'idle';
            offStates[9].speed = 1.8;

            // Route-running for all 3 WRs (7: WR_SLOT, 8: WR_X, 10: WR_Z)
            [7, 8, 10].forEach((idx) => {
                const slot = p.formation.offense[idx];
                if (idx === p.formation.highlightedOffIdx) {
                    // Primary target runs to catch spot, then YAC to endX/endZ
                    if (postSnapT <= throwEnd) {
                        const routeT = clampNum(postSnapT / throwEnd, 0, 1);
                        const routeEase = 1 - Math.pow(1 - routeT, 1.8);
                        // Subtle stem before breaking laterally at ~35%
                        const stemX = lerpNum(slot.x, catchX, routeEase);
                        const stemZ = routeT < 0.35
                            ? lerpNum(slot.z, slot.z, 1)
                            : lerpNum(slot.z, catchZ, clampNum((routeT - 0.35) / 0.65, 0, 1));
                        offStates[idx].x = stemX;
                        offStates[idx].z = stemZ;
                        offStates[idx].rotY = Math.atan2(-(catchZ - slot.z), catchX - slot.x);
                        offStates[idx].pose = routeT > 0.85 ? 'catchPose' : 'sprint';
                        offStates[idx].speed = 3.6;
                    } else {
                        const yacT = clampNum((postSnapT - throwEnd) / (1 - throwEnd), 0, 1);
                        const yacEase = 1 - Math.pow(1 - yacT, 1.5);
                        offStates[idx].x = lerpNum(catchX, endX, yacEase);
                        offStates[idx].z = lerpNum(catchZ, endZ, yacEase);
                        const movedDist = Math.hypot(endX - catchX, endZ - catchZ);
                        if (movedDist > 0.8) {
                            offStates[idx].rotY = Math.atan2(-(endZ - catchZ), endX - catchX);
                        }
                        if (p.playInfo.isTouchdown && postSnapT > 0.84) {
                            offStates[idx].pose = 'tdCelebrate';
                            celebrating = true;
                        } else {
                            offStates[idx].pose = movedDist > 0.8 && yacT < 0.92 ? 'sprint' : 'idle';
                            offStates[idx].speed = movedDist > 0.8 ? 3.5 : 0;
                        }
                    }
                } else {
                    // Decoy receivers run crisp secondary routes (slant / go)
                    const decoyT = clampNum(postSnapT / 0.85, 0, 1);
                    const decoyDepth = (idx === 8 ? 18 : 13) * dir;
                    const slantShift = (idx === 7 ? 5 : -3) * dir;
                    const tx = clampNum(slot.x + decoyDepth, -56, 56);
                    const tz = clampNum(slot.z + (decoyT > 0.4 ? slantShift : 0), -23.5, 23.5);
                    offStates[idx].x = lerpNum(slot.x, tx, decoyT);
                    offStates[idx].z = lerpNum(slot.z, tz, decoyT);
                    offStates[idx].rotY = Math.atan2(-(tz - slot.z), tx - slot.x);
                    offStates[idx].pose = decoyT < 0.95 ? 'sprint' : 'idle';
                    offStates[idx].speed = 2.8;
                }
            });

            // Ball trajectory (Snap -> QB Dropback -> Spiral Throw Arc -> YAC)
            if (postSnapT < throwStart) {
                phase = 'dropback';
                const snapT = clampNum(postSnapT / 0.10, 0, 1);
                ball = {
                    x: lerpNum(p.formation.offense[0].x, qbDropX, snapT),
                    y: lerpNum(0.5, 1.55, snapT),
                    z: 0
                };
            } else if (postSnapT <= throwEnd) {
                phase = 'pass_flight';
                const fT = clampNum((postSnapT - throwStart) / (throwEnd - throwStart), 0, 1);
                ball = {
                    x: lerpNum(qbDropX, catchX, fT),
                    y: 1.75 + 4 * p.arcPeak * fT * (1 - fT),
                    z: lerpNum(qbSlot.z, catchZ, fT)
                };
            } else {
                phase = p.playInfo.isTouchdown ? 'touchdown' : 'yac';
                const targetPlayer = offStates[p.formation.highlightedOffIdx];
                ball = {
                    x: targetPlayer.x,
                    y: p.playInfo.isIncomplete ? 0.35 : 1.55,
                    z: targetPlayer.z
                };
            }
        } else if (p.playInfo.category === 'rush' || p.playInfo.category === 'sack') {
            const isSackPlay = p.playInfo.category === 'sack';
            const carrierIdx = isSackPlay ? 6 : 9;
            const carrierStart = p.formation.offense[carrierIdx];

            if (isSackPlay) {
                phase = 'sack';
                const dropT = clampNum(postSnapT / 0.72, 0, 1);
                offStates[6].x = lerpNum(carrierStart.x, endX, dropT);
                offStates[6].z = lerpNum(carrierStart.z, endZ, dropT);
                offStates[6].pose = dropT < 0.75 ? 'sprint' : 'idle';
                offStates[6].speed = 2.0;
                ball = { x: offStates[6].x, y: 1.45, z: offStates[6].z };
            } else {
                const handoffEnd = 0.22;
                const meshX = clampNum(losX - 2.6 * dir, -56, 56);
                const meshZ = lerpNum(qbSlot.z, rbSlot.z, 0.55);

                // QB turns & extends arms in handoff/pitch
                offStates[6].x = clampNum(qbSlot.x - 1.1 * dir * Math.min(1, postSnapT * 3), -56, 56);
                offStates[6].pose = postSnapT < handoffEnd + 0.12 ? 'qbThrow' : 'idle';
                offStates[6].speed = 0.45;

                // WRs run downfield stalk-blocking routes
                [7, 8, 10].forEach((idx) => {
                    const slot = p.formation.offense[idx];
                    const routeT = clampNum(postSnapT / 0.85, 0, 1);
                    const tx = clampNum(slot.x + 8 * dir, -56, 56);
                    offStates[idx].x = lerpNum(slot.x, tx, routeT);
                    offStates[idx].pose = routeT < 0.9 ? 'sprint' : 'idle';
                    offStates[idx].speed = 2.3;
                });

                if (postSnapT < handoffEnd) {
                    phase = 'handoff';
                    const hT = clampNum(postSnapT / handoffEnd, 0, 1);
                    offStates[9].x = lerpNum(rbSlot.x, meshX, hT);
                    offStates[9].z = lerpNum(rbSlot.z, meshZ, hT);
                    offStates[9].pose = 'sprint';
                    offStates[9].speed = 2.8;
                    ball = p.playInfo.isSweepOrPitch && hT > 0.45
                        ? { x: lerpNum(qbSlot.x, meshX, hT), y: 1.7 + Math.sin((hT - 0.45) * Math.PI * 1.8) * 1.2, z: lerpNum(qbSlot.z, meshZ, hT) }
                        : { x: offStates[9].x, y: 1.45, z: offStates[9].z };
                } else {
                    phase = p.playInfo.isTouchdown ? 'touchdown' : 'rush';
                    const runT = clampNum((postSnapT - handoffEnd) / (1 - handoffEnd), 0, 1);
                    const runEase = 1 - Math.pow(1 - runT, 1.85);
                    const rx = lerpNum(meshX, endX, runEase);
                    const rz = lerpNum(meshZ, endZ, Math.sin(runEase * Math.PI * 0.5));
                    offStates[9].x = rx;
                    offStates[9].z = rz;
                    offStates[9].rotY = Math.atan2(-(endZ - meshZ), endX - meshX);
                    if (p.playInfo.isTouchdown && postSnapT > 0.84) {
                        offStates[9].pose = 'tdCelebrate';
                        celebrating = true;
                    } else {
                        offStates[9].pose = runT < 0.92 ? 'sprint' : 'idle';
                        offStates[9].speed = 3.8;
                    }
                    ball = { x: rx, y: 1.55, z: rz };
                }
            }
        } else if (p.playInfo.category === 'kick') {
            phase = 'kick';
            const fT = clampNum(postSnapT / 0.92, 0, 1);
            ball = {
                x: lerpNum(p.startX, endX, fT),
                y: 0.6 + 4 * p.arcPeak * fT * (1 - fT),
                z: lerpNum(p.startZ, endZ, fT)
            };
        } else {
            ball = { x: endX, y: 1.5, z: endZ };
        }

        // 4. Pursuit Defenders (Indices 4..10; tacklerDefIdx converges on endX/endZ and lunges!)
        const shouldShowTackle = !p.playInfo.isTouchdown && !p.playInfo.isIncomplete && (
            Boolean(p.playInfo.tacklerName) || p.playInfo.category === 'rush' || p.playInfo.category === 'pass' || p.playInfo.category === 'sack'
        );
        for (let i = 4; i <= 10; i++) {
            const slot = p.formation.defense[i];
            if (i === p.formation.tacklerDefIdx && shouldShowTackle) {
                const pT = clampNum(postSnapT / 0.88, 0, 1);
                const ease = 1 - Math.pow(1 - pT, 1.5);
                const contactOffset = -1.1 * dir;
                const tx = clampNum(endX + contactOffset, -56, 56);
                const tz = clampNum(endZ + (slot.z > endZ ? 0.65 : -0.65), -24, 24);
                defStates[i].x = lerpNum(slot.x, tx, ease);
                defStates[i].z = lerpNum(slot.z, tz, ease);
                defStates[i].rotY = Math.atan2(-(tz - slot.z), tx - slot.x);
                if (postSnapT >= 0.80) {
                    defStates[i].pose = 'tackleLunge';
                    tackleImpact = clampNum((postSnapT - 0.80) / 0.20, 0, 1);
                } else {
                    defStates[i].pose = 'sprint';
                    defStates[i].speed = 3.4;
                }
            } else {
                // Other secondary / LB coverage drifts toward ball zone
                const driftT = clampNum(postSnapT * 0.85, 0, 1);
                const tx = clampNum(lerpNum(slot.x, endX, 0.35), -56, 56);
                const tz = clampNum(lerpNum(slot.z, endZ, 0.32), -24, 24);
                defStates[i].x = lerpNum(slot.x, tx, driftT);
                defStates[i].z = lerpNum(slot.z, tz, driftT);
                defStates[i].rotY = Math.atan2(-(tz - slot.z), tx - slot.x);
                defStates[i].pose = driftT < 0.88 ? 'sprint' : 'idle';
                defStates[i].speed = 2.4;
            }
        }

        return {
            phase,
            offStates,
            defStates,
            ball,
            tackleImpact,
            celebrating
        };
    }

    // =========================================================================
    // 1B. PHASE 2: X'S & O'S PLAYBOOK CARD & FREE WEB SPEECH ANNOUNCER HELPERS
    // =========================================================================

    const NFL_CITY_NAMES = {
        ARI: 'Arizona', ATL: 'Atlanta', BAL: 'Baltimore', BUF: 'Buffalo',
        CAR: 'Carolina', CHI: 'Chicago', CIN: 'Cincinnati', CLE: 'Cleveland',
        DAL: 'Dallas', DEN: 'Denver', DET: 'Detroit', GB: 'Green Bay',
        HOU: 'Houston', IND: 'Indianapolis', JAX: 'Jacksonville', JAC: 'Jacksonville',
        KC: 'Kansas City', LV: 'Las Vegas', LAC: 'Los Angeles', LAR: 'Los Angeles',
        LA: 'Los Angeles', MIA: 'Miami', MIN: 'Minnesota', NE: 'New England',
        NO: 'New Orleans', NYG: 'New York', NYJ: 'New York', PHI: 'Philadelphia',
        PIT: 'Pittsburgh', SF: 'San Francisco', SEA: 'Seattle', TB: 'Tampa Bay',
        TEN: 'Tennessee', WAS: 'Washington', WSH: 'Washington'
    };

    /**
     * Parse structured X's & O's Playbook telemetry from gameState.
     */
    function parsePlaybookCall(gameState) {
        const lastPlay = gameState?.lastPlay || {};
        const text = String(lastPlay.text || '').trim();
        const type = String(lastPlay.type || '').trim();
        const lower = `${type} ${text}`.toLowerCase();
        const playInfo = parsePlayDirectionAndType(lastPlay, gameState?.attackDir || 1);

        // Formation
        let formation = 'SINGLEBACK';
        if (/\bpunt\s+formation\b|\bpunt(?:s|ed)?\b/i.test(text) || playInfo.badge === 'PUNT') {
            formation = 'PUNT';
        } else if (/\bfield\s+goal\s+formation\b|\bfield\s+goal\b/i.test(text) || playInfo.badge === 'FIELD GOAL') {
            formation = 'FIELD GOAL';
        } else if (/\bshotgun\b/i.test(text)) {
            formation = 'SHOTGUN';
        } else if (/\bpistol\b/i.test(text)) {
            formation = 'PISTOL';
        }

        // Direction side
        let side = 'middle';
        if (/\bleft\b/.test(lower)) side = 'left';
        else if (/\bright\b/.test(lower)) side = 'right';

        // Concept
        let concept = 'LIVE PLAY';
        if (playInfo.isSack || /\bsack(?:ed)?\b/i.test(lower)) {
            concept = 'BLITZ / SACK';
        } else if (formation === 'PUNT') {
            concept = 'PUNT UNIT';
        } else if (formation === 'FIELD GOAL') {
            concept = 'FG KICK';
        } else if (playInfo.badge === 'KICKOFF') {
            concept = 'KICKOFF';
        } else if (playInfo.badge === 'PENALTY') {
            concept = 'PENALTY FLAG';
        } else if (playInfo.category === 'pass') {
            if (/\bscreen\b/i.test(lower)) concept = 'SCREEN PASS';
            else if (/\bdeep middle\b/i.test(lower)) concept = 'POST / SEAM';
            else if (/\bdeep (?:left|right)\b/i.test(lower)) concept = 'GO / CORNER';
            else if (/\bshort middle\b/i.test(lower)) concept = 'SLANT / DRAG';
            else if (/\bshort (?:left|right)\b/i.test(lower)) concept = 'OUT / FLAT';
            else concept = side === 'middle' ? 'SLANT / DRAG' : 'OUT / FLAT';
        } else if (playInfo.category === 'rush') {
            if (/\bscramble\b/i.test(lower)) concept = 'QB SCRAMBLE';
            else if (/\b(?:left|right) end\b/i.test(lower)) concept = 'OUTSIDE SWEEP';
            else if (/\b(?:left|right) tackle\b/i.test(lower)) concept = 'OFF-TACKLE';
            else concept = 'INSIDE ZONE / DIVE';
        }

        // Yardage / Result Tag
        const yards = Number.isFinite(Number(lastPlay.yards)) ? Math.round(Number(lastPlay.yards)) : 0;
        let resultTag = `${yards > 0 ? `+${yards}` : yards} YDS`;
        let resultTone = yards > 0 ? 'neon' : (yards < 0 ? 'red' : 'slate');

        if (playInfo.isTouchdown) {
            resultTag = 'TD';
            resultTone = 'gold';
        } else if (playInfo.isInterception || /\binterception\b|\bintercepted\b/i.test(lower)) {
            resultTag = 'INT';
            resultTone = 'red';
        } else if (playInfo.isTurnover || /\bfumble\b/i.test(lower)) {
            resultTag = 'FUM';
            resultTone = 'red';
        } else if (playInfo.isIncomplete) {
            resultTag = 'INC';
            resultTone = 'amber';
        }

        return {
            formation,
            concept,
            side,
            depth: playInfo.depth,
            category: playInfo.category,
            badge: playInfo.badge,
            yards,
            resultTag,
            resultTone,
            footerLabel: `${formation} • ${concept}`
        };
    }

    /**
     * Render compact X's & O's SVG playbook diagram (viewBox="0 0 180 95").
     */
    function renderPlaybookSvgDiagram(playbook, playInfo, isLight) {
        const lineColor = isLight ? '#0284c7' : '#22d3ee';
        const hashColor = isLight ? 'rgba(15,23,42,0.22)' : 'rgba(255,255,255,0.22)';
        const offStroke = isLight ? '#0284c7' : '#e2e8f0';
        const offFill = isLight ? '#e0f2fe' : '#0f172a';
        const defStroke = isLight ? '#dc2626' : '#f87171';
        const decoyColor = isLight ? 'rgba(14,116,144,0.38)' : 'rgba(56,189,248,0.38)';

        const routeColor = playbook.resultTone === 'gold'
            ? '#f59e0b'
            : (playbook.resultTone === 'red'
                ? '#ef4444'
                : (playbook.category === 'rush' ? (isLight ? '#16a34a' : '#39ff14') : (isLight ? '#0284c7' : '#22d3ee')));

        // 11 Offense coordinates (0..180, LOS y=46)
        const isShotgun = playbook.formation === 'SHOTGUN';
        const isPistol = playbook.formation === 'PISTOL';
        const isPunt = playbook.formation === 'PUNT';

        let offNodes;
        if (isPunt) {
            offNodes = [
                { id: 'C', x: 90, y: 53 }, { id: 'LG', x: 76, y: 53 }, { id: 'RG', x: 104, y: 53 },
                { id: 'LT', x: 62, y: 53 }, { id: 'RT', x: 118, y: 53 }, { id: 'TE1', x: 48, y: 53 },
                { id: 'TE2', x: 132, y: 53 }, { id: 'PP', x: 78, y: 66 }, { id: 'P', x: 90, y: 84 },
                { id: 'G1', x: 24, y: 53 }, { id: 'G2', x: 156, y: 53 }
            ];
        } else {
            const qbY = isShotgun ? 67 : (isPistol ? 63 : 56);
            const rbX = isShotgun ? 105 : 90;
            const rbY = isShotgun ? 69 : (isPistol ? 77 : 74);
            offNodes = [
                { id: 'C', x: 90, y: 53 },
                { id: 'LG', x: 78, y: 53 },
                { id: 'RG', x: 102, y: 53 },
                { id: 'LT', x: 66, y: 53 },
                { id: 'RT', x: 114, y: 53 },
                { id: 'TE', x: 128, y: 55 },
                { id: 'QB', x: 90, y: qbY },
                { id: 'WR_SLOT', x: 44, y: 57 },
                { id: 'WR_X', x: 20, y: 53 },
                { id: 'RB', x: rbX, y: rbY },
                { id: 'WR_Z', x: 158, y: 54 }
            ];
        }

        // 11 Defense X markers above LOS (y=14..38)
        const defNodes = [
            { x: 76, y: 39 }, { x: 102, y: 39 }, { x: 62, y: 39 }, { x: 116, y: 39 },
            { x: 90, y: 28 }, { x: 68, y: 28 }, { x: 112, y: 28 },
            { x: 22, y: 34 }, { x: 156, y: 34 },
            { x: 58, y: 15 }, { x: 124, y: 15 }
        ];

        const offSvg = offNodes.map((n) => (
            `<circle cx="${n.x}" cy="${n.y}" r="3.4" fill="${offFill}" stroke="${offStroke}" stroke-width="1.35" />`
        )).join('');

        const defSvg = defNodes.map((d) => (
            `<g stroke="${defStroke}" stroke-width="1.4" stroke-linecap="round">
                <line x1="${d.x - 2.6}" y1="${d.y - 2.6}" x2="${d.x + 2.6}" y2="${d.y + 2.6}" />
                <line x1="${d.x + 2.6}" y1="${d.y - 2.6}" x2="${d.x - 2.6}" y2="${d.y + 2.6}" />
            </g>`
        )).join('');

        // Primary route & decoy routes
        const sideShift = playbook.side === 'left' ? -1 : (playbook.side === 'right' ? 1 : 0);
        const qbNode = offNodes[6];
        const rbNode = offNodes[9] || qbNode;

        let primaryPath = '';
        let ballFlightSvg = '';
        let decoyPaths = '';

        if (playbook.category === 'pass') {
            const targetX = playbook.side === 'left' ? 20 : (playbook.side === 'right' ? 158 : 44);
            const targetStartY = 54;
            const destX = playbook.side === 'left'
                ? (playbook.depth === 'deep' ? 16 : 28)
                : (playbook.side === 'right' ? (playbook.depth === 'deep' ? 164 : 150) : 92);
            const destY = playbook.depth === 'deep' ? 12 : 27;

            if (playbook.concept === 'SCREEN PASS') {
                const screenX = playbook.side === 'right' ? 142 : 36;
                primaryPath = `M ${rbNode.x} ${rbNode.y} Q ${(rbNode.x + screenX) / 2} 64 ${screenX} 48 L ${screenX} 26`;
                ballFlightSvg = `<line x1="${qbNode.x}" y1="${qbNode.y}" x2="${screenX}" y2="48" stroke="${lineColor}" stroke-width="1.2" stroke-dasharray="3 2.5" opacity="0.85" />`;
            } else {
                const breakY = playbook.depth === 'deep' ? 30 : 34;
                primaryPath = `M ${targetX} ${targetStartY} L ${targetX} ${breakY} L ${destX} ${destY}`;
                ballFlightSvg = `<path d="M ${qbNode.x} ${qbNode.y} Q ${(qbNode.x + destX) / 2} ${(qbNode.y + destY) / 2 - 12} ${destX} ${destY}" fill="none" stroke="${lineColor}" stroke-width="1.3" stroke-dasharray="3 2.5" opacity="0.9" />`;
            }

            // Subtle secondary decoy routes
            decoyPaths = `
                <path d="M 20 53 L 20 18" fill="none" stroke="${decoyColor}" stroke-width="1.1" />
                <path d="M 44 57 L 44 36 L 78 24" fill="none" stroke="${decoyColor}" stroke-width="1.1" />
                <path d="M 128 55 L 128 36 L 146 28" fill="none" stroke="${decoyColor}" stroke-width="1.1" />
                <path d="M 158 54 L 158 20" fill="none" stroke="${decoyColor}" stroke-width="1.1" />
            `;
        } else if (playbook.category === 'sack') {
            primaryPath = `M 116 39 Q 112 58 ${qbNode.x + 3} ${qbNode.y}`;
            decoyPaths = `<path d="M 20 53 L 20 26 M 158 54 L 158 26" fill="none" stroke="${decoyColor}" stroke-width="1.0" />`;
        } else if (playbook.category === 'rush') {
            const laneX = playbook.concept === 'OUTSIDE SWEEP'
                ? (sideShift < 0 ? 32 : 148)
                : (playbook.concept === 'OFF-TACKLE'
                    ? (sideShift < 0 ? 58 : 122)
                    : (sideShift < 0 ? 78 : (sideShift > 0 ? 102 : 90)));
            const endY = playbook.yards < 0 ? 54 : 18;
            primaryPath = `M ${rbNode.x} ${rbNode.y} Q ${(rbNode.x + laneX) / 2} 62 ${laneX} ${endY}`;
            decoyPaths = `<path d="M 20 53 L 22 36 M 158 54 L 156 36" fill="none" stroke="${decoyColor}" stroke-width="1.0" />`;
        } else {
            primaryPath = `M 90 ${qbNode.y} L ${90 + sideShift * 28} 20`;
        }

        const arrowId = `pb-arrow-${playInfo?.badge || 'play'}`.replace(/[^a-zA-Z0-9_-]/g, '');

        return `
            <svg viewBox="0 0 180 95" class="w-full h-auto block select-none" role="img" aria-label="Last Play X's and O's Diagram: ${escapeHudHtml(playbook.footerLabel)}">
                <defs>
                    <marker id="${arrowId}" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                        <path d="M 0 1 L 7 4 L 0 7 z" fill="${routeColor}" />
                    </marker>
                </defs>

                <!-- Line of Scrimmage & Subtle Field Ticks -->
                <line x1="8" y1="46" x2="172" y2="46" stroke="${lineColor}" stroke-opacity="0.55" stroke-width="1.2" stroke-dasharray="4 3" />
                <line x1="64" y1="22" x2="64" y2="25" stroke="${hashColor}" stroke-width="1" />
                <line x1="116" y1="22" x2="116" y2="25" stroke="${hashColor}" stroke-width="1" />
                <line x1="64" y1="68" x2="64" y2="71" stroke="${hashColor}" stroke-width="1" />
                <line x1="116" y1="68" x2="116" y2="71" stroke="${hashColor}" stroke-width="1" />

                <!-- Secondary Decoy Routes -->
                ${decoyPaths}

                <!-- Ball Flight Path (Pass) -->
                ${ballFlightSvg}

                <!-- Highlighted Play Arrow -->
                <path d="${primaryPath}" fill="none" stroke="${routeColor}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" marker-end="url(#${arrowId})" />

                <!-- Defense (X) & Offense (O) -->
                ${defSvg}
                ${offSvg}
            </svg>
        `;
    }

    // =========================================================================
    // 1C. BASKETBALL TELEMETRY, NCAAB COORDINATE FALLBACK, 5v5 CHOREOGRAPHY & SHOT CHART
    // =========================================================================

    function hashStringDeterministic(str) {
        let h = 2166136261;
        const s = String(str || '');
        for (let i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return (h >>> 0);
    }

    function extractBasketballDefenderName(text) {
        const str = String(text || '').trim();
        if (!str) return null;
        // e.g. "V. Wembanyama blocks S. Curry's ..." or "blocked by V. Wembanyama"
        let m = str.match(/^([A-Z]\.?\s*[A-Za-z'.-]+(?:\s+[A-Za-z'.-]+)?)\s+blocks\b/i);
        if (m && m[1]) return { kind: 'BLOCK', name: m[1].trim() };
        m = str.match(/\bblocked\s+by\s+([A-Z]\.?\s*[A-Za-z'.-]+(?:\s+[A-Za-z'.-]+)?)/i);
        if (m && m[1]) return { kind: 'BLOCK', name: m[1].trim() };
        // e.g. "A. Caruso steals ..." / "J. Holiday steal" / "stolen by A. Caruso"
        m = str.match(/^([A-Z]\.?\s*[A-Za-z'.-]+(?:\s+[A-Za-z'.-]+)?)\s+steals?\b/i);
        if (m && m[1]) return { kind: 'STEAL', name: m[1].trim() };
        m = str.match(/\(\s*([A-Z]\.?\s*[A-Za-z'.-]+(?:\s+[A-Za-z'.-]+)?)\s+steals?\s*\)/i);
        if (m && m[1]) return { kind: 'STEAL', name: m[1].trim() };
        m = str.match(/\bstolen\s+by\s+([A-Z]\.?\s*[A-Za-z'.-]+(?:\s+[A-Za-z'.-]+)?)/i);
        if (m && m[1]) return { kind: 'STEAL', name: m[1].trim() };
        return null;
    }

    function parseBasketballPlay(gameState = {}) {
        const lastPlay = gameState?.lastPlay || {};
        const text = String(lastPlay.text || '').trim();
        const type = String(lastPlay.type || '').trim();
        const lower = `${type} ${text}`.toLowerCase();

        const isThree = Boolean(lastPlay.isThreePointer) || /\bthree\s*point|\b3-pt|\b3pt\b/i.test(lower);
        const isDunk = /\bdunk\b/i.test(lower);
        const isLayup = /\blayup\b|\bfinger\s+roll\b/i.test(lower);
        const isTip = /\btip\s+shot\b|\bputback\b/i.test(lower);
        const isHook = /\bhook\b/i.test(lower);
        const isFreeThrow = Boolean(lastPlay.isFreeThrow) || /\bfree\s+throw\b/i.test(lower);
        const isFade = /\bfadeaway\b/i.test(lower);
        const isPullup = /\bpullup\b|\bpull-up\b|\bstep\s*back\b/i.test(lower);
        const isDriving = /\bdriving\b|\bdrive\b/i.test(lower);
        const isTurnover = Boolean(lastPlay.isTurnover) || /\bturnover\b|\btraveling\b|\bsteals?\b|\bbad\s+pass\b|\blost\s+ball\b/i.test(lower);
        const isRebound = !isTurnover && /\brebound\b/i.test(lower);
        const isFoul = !isTurnover && /\bfoul\b/i.test(lower);
        const defenderEvent = extractBasketballDefenderName(text);

        const isMake = Boolean(lastPlay.isMake) || Boolean(lastPlay.isScoring) || /\bmakes?\b/i.test(lower);
        const isMiss = !isMake && (Boolean(lastPlay.isMiss) || /\bmiss(?:es|ed)?\b/i.test(lower) || defenderEvent?.kind === 'BLOCK');
        const isShot = isThree || isDunk || isLayup || isTip || isHook || isFreeThrow || /\bjumper\b|\bjump\s+shot\b|\bfloater\b|\bshot\b/i.test(lower);

        let points = Number(lastPlay.points || 0) || 0;
        if (isMake && points === 0) {
            points = isThree ? 3 : (isFreeThrow ? 1 : 2);
        }

        const distMatch = text.match(/\b(\d{1,2})[-\s]?(?:ft|foot|feet)\b/i);
        const distance = Number.isFinite(Number(lastPlay.distance))
            ? Number(lastPlay.distance)
            : (distMatch ? parseInt(distMatch[1], 10) : null);

        let category = 'play';
        if (isDunk) category = 'dunk';
        else if (isLayup || isTip) category = 'layup';
        else if (isFreeThrow) category = 'ft';
        else if (isThree) category = 'three';
        else if (isShot) category = 'jumper';
        else if (defenderEvent?.kind === 'BLOCK') category = 'block';
        else if (defenderEvent?.kind === 'STEAL' || isTurnover) category = 'turnover';
        else if (isRebound) category = 'rebound';
        else if (isFoul) category = 'foul';

        // Extract primary player & assist player
        let playerName = '';
        const cleanStart = text.replace(/^\([^)]+\)\s*/, '').trim();
        if (defenderEvent && /^([A-Z]\.?\s*[A-Za-z'.-]+(?:\s+[A-Za-z'.-]+)?)\s+blocks\b/i.test(cleanStart)) {
            const mBlocked = cleanStart.match(/\bblocks\s+([A-Z]\.?\s*[A-Za-z'.-]+(?:'s)?)/i);
            if (mBlocked && mBlocked[1]) playerName = mBlocked[1].replace(/'s$/i, '').trim();
        }
        if (!playerName) {
            const mActor = cleanStart.match(/^([A-Z]\.?\s*[A-Za-z'.-]+(?:\s+[A-Za-z'.-]+)?)(?=\s+(?:makes?|miss(?:es|ed)?|drills|hits|driving|turnover|bad\s+pass|lost\s+ball|personal\s+foul|shooting\s+foul|offensive|defensive|steals?|blocks?))/i);
            if (mActor && mActor[1]) playerName = mActor[1].trim();
        }
        let assistName = '';
        const mAssist = text.match(/\(([^)]+)\)/g);
        if (mAssist) {
            for (const tok of mAssist) {
                const inner = tok.slice(1, -1).trim();
                const am = inner.match(/^([A-Z]\.?\s*[A-Za-z'.-]+(?:\s+[A-Za-z'.-]+)?)\s+assists?$/i);
                if (am && am[1]) {
                    assistName = am[1].trim();
                    break;
                }
            }
        }

        let badge = 'LIVE PLAY';
        if (isThree) badge = isMake ? 'MADE 3PT' : 'MISSED 3PT';
        else if (isDunk) badge = isMake ? 'MADE DUNK' : 'DUNK ATT';
        else if (isLayup) badge = isMake ? 'MADE LAYUP' : 'MISSED LAYUP';
        else if (isFreeThrow) badge = isMake ? 'FREE THROW' : 'MISSED FT';
        else if (isShot) badge = isMake ? 'MADE JUMPER' : 'MISSED SHOT';
        else if (defenderEvent?.kind === 'BLOCK') badge = 'BLOCK';
        else if (isTurnover) badge = 'TURNOVER';
        else if (isRebound) badge = 'REBOUND';
        else if (isFoul) badge = 'FOUL';

        // Footer concept + result tag
        let conceptLabel = 'HALF-COURT SET';
        if (isDunk) conceptLabel = isDriving ? 'DRIVING DUNK' : 'RIM DUNK';
        else if (isLayup) conceptLabel = isDriving ? 'DRIVING LAYUP' : 'RIM LAYUP';
        else if (isTip) conceptLabel = 'TIP SHOT';
        else if (isFreeThrow) conceptLabel = 'FREE THROW';
        else if (isThree) conceptLabel = `${distance ? `${distance} FT ` : ''}3PT ${isPullup ? 'PULLUP' : (isFade ? 'FADE' : 'JUMPER')}`;
        else if (isHook) conceptLabel = `${distance ? `${distance} FT ` : ''}HOOK SHOT`;
        else if (isShot) conceptLabel = `${distance ? `${distance} FT ` : ''}${isPullup ? 'PULLUP' : (isFade ? 'FADEAWAY' : 'JUMPER')}`;
        else if (defenderEvent?.kind === 'BLOCK') conceptLabel = 'SHOT BLOCKED';
        else if (defenderEvent?.kind === 'STEAL') conceptLabel = 'STEAL / TOV';
        else if (isTurnover) conceptLabel = 'TURNOVER';
        else if (isRebound) conceptLabel = 'BOARD CONTROL';
        else if (isFoul) conceptLabel = 'FOUL CALL';

        let resultTag = 'PLAY';
        let resultTone = 'slate';
        if (isMake && points === 3) {
            resultTag = '+3 PTS';
            resultTone = 'gold';
        } else if (isMake && points === 2) {
            resultTag = '+2 PTS';
            resultTone = 'neon';
        } else if (isMake && points === 1) {
            resultTag = '+1 PT';
            resultTone = 'neon';
        } else if (isMiss) {
            resultTag = defenderEvent?.kind === 'BLOCK' ? 'BLK' : 'MISS';
            resultTone = defenderEvent?.kind === 'BLOCK' ? 'red' : 'amber';
        } else if (defenderEvent?.kind === 'BLOCK') {
            resultTag = 'BLK';
            resultTone = 'red';
        } else if (isTurnover) {
            resultTag = 'TOV';
            resultTone = 'red';
        } else if (isRebound) {
            resultTag = 'REB';
            resultTone = 'slate';
        } else if (isFoul) {
            resultTag = 'FOUL';
            resultTone = 'amber';
        }

        const targetLabel = playerName
            ? `${playerName} (${resultTag === 'PLAY' ? badge : resultTag})`
            : `${badge}${points > 0 ? ` (+${points} PTS)` : ''}`;
        const defenderLabel = defenderEvent ? `${defenderEvent.kind}: ${defenderEvent.name}` : '';

        return {
            category,
            isShot,
            isThree,
            isDunk,
            isLayup,
            isFreeThrow,
            isMake,
            isMiss,
            isTurnover,
            isRebound,
            points,
            distance,
            playerName,
            assistName,
            defenderEvent,
            defenderLabel,
            targetLabel,
            badge,
            conceptLabel,
            resultTag,
            resultTone
        };
    }

    /**
     * Resolve basketball shot/event coordinates onto the 94x50 3D court (and normalized half-court distance).
     * Uses real feed coordinates when valid, and parses play text/distance seamlessly when missing (NCAAB fallback).
     */
    function resolveBasketballCourtSpot(shotOrPlay = {}, attackSide = 'away') {
        const dir = attackSide === 'home' ? -1 : 1; // away attacks +41.75 hoop; home attacks -41.75 hoop
        const hoopX = dir * 41.75;

        const coord = shotOrPlay?.coordinate || (Number.isFinite(Number(shotOrPlay?.x)) && Number.isFinite(Number(shotOrPlay?.y))
            ? { x: Number(shotOrPlay.x), y: Number(shotOrPlay.y) }
            : null);

        if (coord && Number.isFinite(Number(coord.x)) && Number.isFinite(Number(coord.y)) && Math.abs(coord.x) <= 100 && Math.abs(coord.y) <= 100) {
            const cx = clampNum(coord.x, 0, 50);
            const cy = clampNum(coord.y, 0, 94);
            const distFromBaseline = cy <= 47 ? cy : (94 - cy);
            const worldX = dir * (47 - clampNum(distFromBaseline, 2.5, 45));
            const worldZ = clampNum((cx - 25) * dir, -23.5, 23.5);
            const distToHoop = Math.hypot(hoopX - worldX, worldZ);
            return { x: worldX, z: worldZ, distFromBaseline, distToHoop, resolvedFromFallback: false };
        }

        // NCAAB / text-based coordinate fallback
        const text = String(shotOrPlay?.text || '').toLowerCase();
        const hash = hashStringDeterministic(text || 'bball');
        const distMatch = text.match(/\b(\d{1,2})[-\s]?(?:ft|foot|feet)\b/i);
        const parsedDist = Number.isFinite(Number(shotOrPlay?.distance))
            ? Number(shotOrPlay.distance)
            : (distMatch ? parseInt(distMatch[1], 10) : null);

        let worldX;
        let worldZ;

        if (/\bfree\s+throw\b/.test(text)) {
            worldX = dir * 28.0; // 19 ft FT line (47 - 19 = 28)
            worldZ = 0;
        } else if (/\bdunk\b|\blayup\b|\btip\s+shot\b|\bputback\b/.test(text)) {
            const sideSign = (hash % 2 === 0 ? 1 : -1);
            worldX = hoopX - dir * 3.2;
            worldZ = /\bdriving\b/.test(text) ? sideSign * 2.4 : sideSign * 1.4;
        } else if (/\bhook\b|\bfloater\b/.test(text)) {
            const sideSign = (hash % 2 === 0 ? 1 : -1);
            worldX = hoopX - dir * 8.5;
            worldZ = sideSign * 3.6;
        } else if (/\bthree\s*point|\b3-pt|\b3pt\b/.test(text) || (parsedDist !== null && parsedDist >= 22)) {
            const radius = clampNum(parsedDist || 24.5, 22.0, 28.5);
            let angleRad;
            if (/\bcorner\b/.test(text)) {
                angleRad = (hash % 2 === 0 ? 1 : -1) * 1.42;
            } else if (/\btop\b/.test(text)) {
                angleRad = ((hash % 5) - 2) * 0.12;
            } else {
                const slots = [-1.18, -0.78, -0.35, 0.35, 0.78, 1.18];
                angleRad = slots[hash % slots.length];
            }
            worldX = clampNum(hoopX - dir * Math.cos(angleRad) * radius, dir > 0 ? 4 : -44, dir > 0 ? 44 : -4);
            worldZ = clampNum(Math.sin(angleRad) * radius, -22.5, 22.5);
        } else if (/\bturnover\b|\bsteals?\b/.test(text)) {
            worldX = dir * (18 + (hash % 12));
            worldZ = ((hash % 7) - 3) * 3.2;
        } else {
            // Mid-range jumper / pullup / fadeaway / generic action
            const radius = clampNum(parsedDist || (13 + (hash % 7)), 7, 20);
            const slots = [-0.95, -0.55, 0, 0.55, 0.95];
            const angleRad = slots[hash % slots.length];
            worldX = clampNum(hoopX - dir * Math.cos(angleRad) * radius, dir > 0 ? 8 : -43, dir > 0 ? 43 : -8);
            worldZ = clampNum(Math.sin(angleRad) * radius, -18, 18);
        }

        const distToHoop = Math.hypot(hoopX - worldX, worldZ);
        const distFromBaseline = Math.abs(dir * 47 - worldX);
        return { x: worldX, z: worldZ, distFromBaseline, distToHoop, resolvedFromFallback: true };
    }

    function buildBasketballFormations(courtDir, spot, bballInfo) {
        const dir = courtDir >= 0 ? 1 : -1;
        const hoopX = dir * 41.75;
        const clampX = (x) => clampNum(x, -45.5, 45.5);
        const clampZ = (z) => clampNum(z, -23.5, 23.5);

        // 5-out / 4-out-1-in offensive spacing oriented in attacking half-court
        const offBase = [
            { role: 'PG', x: clampX(hoopX - dir * 27.5), z: 0 },
            { role: 'SG', x: clampX(hoopX - dir * 20.5), z: -15.5 },
            { role: 'SF', x: clampX(hoopX - dir * 19.5), z: 15.5 },
            { role: 'PF', x: clampX(hoopX - dir * 9.5), z: -19.5 },
            { role: 'C', x: clampX(hoopX - dir * 8.5), z: 6.2 }
        ];

        // Choose shooter/handler slot closest to target spot
        let shooterIdx = 0;
        if (bballInfo?.isFreeThrow) {
            shooterIdx = 0;
        } else if (bballInfo?.isDunk || bballInfo?.isLayup) {
            shooterIdx = Math.abs(spot.z) < 5 ? 4 : (spot.z < 0 ? 1 : 2);
        } else {
            let bestDist = Infinity;
            offBase.forEach((slot, i) => {
                const d = Math.hypot(slot.x - spot.x, slot.z - spot.z);
                if (d < bestDist) {
                    bestDist = d;
                    shooterIdx = i;
                }
            });
        }

        // For perimeter jumpers, place shooter directly at start spot near resolved arc;
        // for drives/dunks/layups, start handler slightly outside lane so drive trail animates clearly.
        if (bballInfo?.isDunk || bballInfo?.isLayup) {
            offBase[shooterIdx].x = clampX(hoopX - dir * 17.5);
            offBase[shooterIdx].z = clampNum(spot.z * 2.2, -12, 12);
        } else if (bballInfo?.isFreeThrow) {
            offBase[shooterIdx].x = clampX(hoopX - dir * 13.75); // FT line = 19 ft from baseline = 13.75 from hoop
            offBase[shooterIdx].z = 0;
        } else if (bballInfo?.isShot) {
            offBase[shooterIdx].x = clampX(spot.x);
            offBase[shooterIdx].z = clampZ(spot.z);
        }

        const offense = offBase.map((s, idx) => ({
            ...s,
            isTarget: idx === shooterIdx
        }));

        const defense = offense.map((s, idx) => {
            const dx = clampX(lerpNum(s.x, hoopX, 0.24));
            const dz = clampZ(lerpNum(s.z, 0, 0.2));
            return {
                role: `D${idx + 1}`,
                x: dx,
                z: dz,
                isDefender: idx === shooterIdx
            };
        });

        return { offense, defense, shooterIdx, defenderIdx: shooterIdx, hoopX };
    }

    function evaluateBasketballChoreography(animParams, rawT) {
        const p = animParams;
        const dir = p.courtDir >= 0 ? 1 : -1;
        const hoopX = p.formation.hoopX;
        const hoopZ = 0;
        const rimY = 4.35;
        const shooterIdx = p.formation.shooterIdx;
        const shooterSlot = p.formation.offense[shooterIdx] || { x: hoopX - dir * 18, z: 0 };
        const defIdx = p.formation.defenderIdx;
        const defSlot = p.formation.defense[defIdx] || { x: hoopX - dir * 12, z: 0 };

        const offStates = p.formation.offense.map((slot) => ({
            x: slot.x,
            z: slot.z,
            rotY: Math.atan2(-(hoopZ - slot.z), hoopX - slot.x),
            pose: 'idle',
            speed: 0
        }));
        const defStates = p.formation.defense.map((slot, idx) => {
            const mark = offStates[idx] || shooterSlot;
            return {
                x: slot.x,
                z: slot.z,
                rotY: Math.atan2(-(mark.z - slot.z), mark.x - slot.x),
                pose: 'idle',
                speed: 0
            };
        });

        let ball = { x: shooterSlot.x, y: 1.75, z: shooterSlot.z };
        let phase = 'setup';
        let netSwish = 0;
        let impactProgress = 0;
        let celebrating = false;

        const info = p.bballInfo;
        const isDrive = info.isDunk || info.isLayup;

        if (isDrive) {
            const driveEndX = clampNum(hoopX - dir * 1.9, -45, 45);
            const driveEndZ = clampNum(p.targetZ * 0.45, -2.5, 2.5);
            if (rawT < 0.72) {
                phase = 'drive';
                const dT = clampNum(rawT / 0.72, 0, 1);
                const ease = 1 - Math.pow(1 - dT, 1.5);
                offStates[shooterIdx].x = lerpNum(shooterSlot.x, driveEndX, ease);
                offStates[shooterIdx].z = lerpNum(shooterSlot.z, driveEndZ, ease);
                offStates[shooterIdx].rotY = Math.atan2(-(driveEndZ - shooterSlot.z), driveEndX - shooterSlot.x);
                offStates[shooterIdx].pose = dT > 0.78 ? 'tdCelebrate' : 'sprint';
                offStates[shooterIdx].speed = 3.6;

                defStates[defIdx].x = clampNum(lerpNum(defSlot.x, driveEndX - dir * 1.1, ease * 0.85), -45, 45);
                defStates[defIdx].z = clampNum(lerpNum(defSlot.z, driveEndZ + 1.1, ease * 0.85), -23, 23);
                defStates[defIdx].pose = 'sprint';
                defStates[defIdx].speed = 3.1;

                ball = {
                    x: lerpNum(offStates[shooterIdx].x, hoopX, clampNum((dT - 0.72) / 0.28, 0, 1)),
                    y: dT > 0.75 ? lerpNum(2.4, rimY, (dT - 0.75) / 0.25) : 1.35 + Math.abs(Math.sin(dT * Math.PI * 5)) * 0.55,
                    z: lerpNum(offStates[shooterIdx].z, hoopZ, clampNum((dT - 0.72) / 0.28, 0, 1))
                };
            } else {
                offStates[shooterIdx].x = driveEndX;
                offStates[shooterIdx].z = driveEndZ;
                const finT = clampNum((rawT - 0.72) / 0.28, 0, 1);
                if (info.isMake) {
                    phase = 'make';
                    celebrating = true;
                    netSwish = Math.sin(finT * Math.PI);
                    offStates[shooterIdx].pose = 'tdCelebrate';
                    ball = { x: hoopX, y: lerpNum(rimY, 0.45, finT), z: hoopZ };
                } else {
                    phase = 'miss';
                    impactProgress = finT;
                    offStates[shooterIdx].pose = 'catchPose';
                    ball = {
                        x: lerpNum(hoopX, hoopX - dir * 5.2, finT),
                        y: Math.max(0.42, rimY - 3.9 * finT + Math.sin(finT * Math.PI) * 1.8),
                        z: lerpNum(hoopZ, 3.2, finT)
                    };
                }
                if (info.defenderEvent) {
                    defStates[defIdx].pose = 'tackleLunge';
                    impactProgress = Math.max(impactProgress, finT);
                }
            }
        } else if (info.isShot) {
            const releaseStart = 0.16;
            const flightEnd = 0.72;
            const shotX = shooterSlot.x;
            const shotZ = shooterSlot.z;

            if (rawT < releaseStart) {
                phase = 'setup';
                offStates[shooterIdx].pose = 'catchPose';
                ball = { x: shotX, y: 1.9, z: shotZ };
            } else if (rawT <= flightEnd) {
                phase = 'shot_flight';
                const fT = clampNum((rawT - releaseStart) / (flightEnd - releaseStart), 0, 1);
                offStates[shooterIdx].pose = fT < 0.28 ? 'tdCelebrate' : 'catchPose';
                defStates[defIdx].x = lerpNum(defSlot.x, shotX, 0.35 * Math.min(1, fT * 2));
                defStates[defIdx].pose = (info.defenderEvent?.kind === 'BLOCK' && fT < 0.45) ? 'tackleLunge' : 'sprint';
                defStates[defIdx].speed = 2.6;

                ball = {
                    x: lerpNum(shotX, hoopX, fT),
                    y: lerpNum(2.5, rimY, fT) + 4 * p.arcPeak * fT * (1 - fT),
                    z: lerpNum(shotZ, hoopZ, fT)
                };
            } else {
                const resT = clampNum((rawT - flightEnd) / (1 - flightEnd), 0, 1);
                if (info.isMake) {
                    phase = 'make';
                    celebrating = true;
                    netSwish = Math.sin(resT * Math.PI);
                    offStates[shooterIdx].pose = 'tdCelebrate';
                    ball = { x: hoopX, y: lerpNum(rimY, 0.42, resT), z: hoopZ };
                } else {
                    phase = 'miss';
                    impactProgress = resT;
                    offStates[shooterIdx].pose = 'idle';
                    const reboundZ = (shotZ >= 0 ? -1 : 1) * 3.8;
                    ball = {
                        x: lerpNum(hoopX, hoopX - dir * 6.2, resT),
                        y: Math.max(0.42, rimY - 3.9 * resT + Math.sin(resT * Math.PI) * 2.1),
                        z: lerpNum(hoopZ, reboundZ, resT)
                    };
                }
            }
        } else {
            // Turnover / Steal / Block / Rebound / Foul disruption
            const actT = clampNum(rawT / 0.78, 0, 1);
            offStates[shooterIdx].x = lerpNum(shooterSlot.x, p.targetX, actT * 0.5);
            offStates[shooterIdx].z = lerpNum(shooterSlot.z, p.targetZ, actT * 0.5);
            offStates[shooterIdx].pose = actT < 0.75 ? 'sprint' : 'idle';
            offStates[shooterIdx].speed = 2.4;

            if (info.defenderEvent) {
                phase = info.defenderEvent.kind === 'BLOCK' ? 'block' : 'steal';
                defStates[defIdx].x = lerpNum(defSlot.x, offStates[shooterIdx].x - dir * 1.1, actT);
                defStates[defIdx].z = lerpNum(defSlot.z, offStates[shooterIdx].z, actT);
                defStates[defIdx].pose = rawT >= 0.48 ? 'tackleLunge' : 'sprint';
                defStates[defIdx].speed = 3.2;
                if (rawT >= 0.48) impactProgress = clampNum((rawT - 0.48) / 0.52, 0, 1);
            }
            ball = { x: offStates[shooterIdx].x, y: 1.45 + Math.abs(Math.sin(rawT * Math.PI * 3)) * 0.35, z: offStates[shooterIdx].z };
        }

        // Subtle off-ball motion on remaining offensive & defensive players
        offStates.forEach((st, idx) => {
            if (idx === shooterIdx) return;
            const drift = Math.sin(rawT * Math.PI) * 1.6 * (idx % 2 === 0 ? 1 : -1);
            st.z = clampNum(st.z + drift, -23.5, 23.5);
            st.pose = rawT > 0.15 && rawT < 0.7 ? 'sprint' : 'idle';
            st.speed = 1.4;
        });

        return {
            phase,
            offStates,
            defStates,
            ball,
            netSwish,
            tackleImpact: impactProgress,
            celebrating
        };
    }

    /**
     * Render inline Half-Court Shot Chart SVG (viewBox="0 0 180 110") for bottom-right Basketball HUD card.
     */
    function renderBasketballShotChartSvg(gameState, bballInfo, isLight) {
        const lineColor = isLight ? '#0284c7' : '#38bdf8';
        const courtStroke = isLight ? 'rgba(15,23,42,0.34)' : 'rgba(255,255,255,0.28)';
        const arcColor = isLight ? 'rgba(2,132,199,0.52)' : 'rgba(56,189,248,0.48)';
        const paintFill = isLight ? 'rgba(2,132,199,0.08)' : 'rgba(6,182,212,0.1)';

        // Map shot coords (0..50 width, 0..47 baseline distance) onto viewBox="0 0 180 110"
        // Hoop at top center (90, 16), Baseline at y=10, Half-court line at y=102
        const mapShotToMini = (s) => {
            const side = s?.side || gameState.possessionSide || 'away';
            const dir = side === 'home' ? -1 : 1;
            const spot = resolveBasketballCourtSpot(s, side);
            const baselineDist = clampNum(Math.abs(dir * 47 - spot.x), 2, 46);
            // Rotate local lateral z back to 0..50 court width
            const courtWidthOffset = clampNum(spot.z * dir, -24, 24);
            const sx = clampNum(90 + (courtWidthOffset / 25) * 80, 10, 170);
            const sy = clampNum(10 + (baselineDist / 47) * 92, 12, 100);
            return {
                sx: Math.round(sx * 10) / 10,
                sy: Math.round(sy * 10) / 10,
                made: Boolean(s?.made),
                side,
                isLatest: Boolean(s?.isLatest)
            };
        };

        const rawShots = Array.isArray(gameState?.recentShots) && gameState.recentShots.length > 0
            ? gameState.recentShots.slice(-12)
            : (bballInfo.isShot
                ? [{
                    text: gameState?.lastPlay?.text,
                    coordinate: gameState?.lastPlay?.coordinate,
                    distance: bballInfo.distance,
                    made: bballInfo.isMake,
                    side: gameState?.lastPlay?.side || gameState?.possessionSide || 'away',
                    isLatest: true
                }]
                : []);

        const mapped = rawShots.map((s, idx) => mapShotToMini({
            ...s,
            isLatest: s.isLatest || idx === rawShots.length - 1
        }));

        const latest = mapped.find((m) => m.isLatest) || mapped[mapped.length - 1] || null;
        const arcFlightSvg = latest
            ? `<path d="M ${latest.sx} ${latest.sy} Q ${(latest.sx + 90) / 2} ${Math.min(latest.sy, 16) - 8} 90 16" fill="none" stroke="${latest.made ? (isLight ? '#16a34a' : '#39ff14') : '#f59e0b'}" stroke-width="1.35" stroke-dasharray="3 2.5" opacity="0.9" />`
            : '';

        const markersSvg = mapped.map((m) => {
            const color = m.made
                ? (m.side === 'away' ? (isLight ? '#0284c7' : '#22d3ee') : (isLight ? '#16a34a' : '#39ff14'))
                : (isLight ? '#94a3b8' : '#64748b');
            const ringSvg = m.isLatest
                ? `<circle cx="${m.sx}" cy="${m.sy}" r="6.8" fill="none" stroke="${m.made ? color : '#f59e0b'}" stroke-width="1.2" opacity="0.85" />`
                : '';

            if (m.made) {
                return `
                    <g>
                        ${ringSvg}
                        <circle cx="${m.sx}" cy="${m.sy}" r="${m.isLatest ? 3.8 : 2.9}" fill="${color}" stroke="#020617" stroke-width="0.9" />
                    </g>
                `;
            }
            const d = m.isLatest ? 3.1 : 2.4;
            return `
                <g>
                    ${ringSvg}
                    <line x1="${m.sx - d}" y1="${m.sy - d}" x2="${m.sx + d}" y2="${m.sy + d}" stroke="${m.isLatest ? '#f59e0b' : color}" stroke-width="1.4" stroke-linecap="round" />
                    <line x1="${m.sx + d}" y1="${m.sy - d}" x2="${m.sx - d}" y2="${m.sy + d}" stroke="${m.isLatest ? '#f59e0b' : color}" stroke-width="1.4" stroke-linecap="round" />
                </g>
            `;
        }).join('');

        return `
            <svg viewBox="0 0 180 110" class="w-full h-auto block select-none" role="img" aria-label="Last Play Half-Court Shot Chart: ${escapeHudHtml(bballInfo.conceptLabel)}">
                <!-- Half-Court Boundary -->
                <rect x="8" y="10" width="164" height="92" fill="none" stroke="${courtStroke}" stroke-width="1.2" />
                <!-- Paint / Key -->
                <rect x="64" y="10" width="52" height="39" fill="${paintFill}" stroke="${courtStroke}" stroke-width="1.1" />
                <!-- Free Throw Circle -->
                <circle cx="90" cy="49" r="16" fill="none" stroke="${courtStroke}" stroke-width="1.0" />
                <!-- 3-Point Arc -->
                <path d="M 22 10 L 22 30 A 70 70 0 0 0 158 30 L 158 10" fill="none" stroke="${arcColor}" stroke-width="1.2" />
                <!-- Backboard & Rim -->
                <line x1="78" y1="13" x2="102" y2="13" stroke="${lineColor}" stroke-width="1.6" />
                <circle cx="90" cy="17" r="3.2" fill="none" stroke="#f59e0b" stroke-width="1.5" />

                <!-- Dashed Shot Flight Arc to Rim -->
                ${arcFlightSvg}

                <!-- Plotted Recent Shots (Last 12) -->
                ${markersSvg}
            </svg>
        `;
    }

    function renderBasketballShotChartCardHtml(gameState, isExpanded = true, isLight = false) {
        const bballInfo = parseBasketballPlay(gameState);

        const toneStyles = {
            gold: isLight ? 'background:rgba(245,158,11,0.16); color:#b45309; border-color:rgba(217,119,6,0.5);' : 'background:rgba(245,158,11,0.2); color:#fcd34d; border-color:rgba(251,191,36,0.55);',
            neon: isLight ? 'background:rgba(22,163,74,0.15); color:#15803d; border-color:rgba(22,163,74,0.5);' : 'background:rgba(57,255,20,0.16); color:#4ade80; border-color:rgba(57,255,20,0.55);',
            red: isLight ? 'background:rgba(220,38,38,0.15); color:#b91c1c; border-color:rgba(220,38,38,0.5);' : 'background:rgba(239,68,68,0.2); color:#fca5a5; border-color:rgba(248,113,113,0.55);',
            amber: isLight ? 'background:rgba(217,119,6,0.15); color:#b45309; border-color:rgba(217,119,6,0.45);' : 'background:rgba(245,158,11,0.18); color:#fde68a; border-color:rgba(251,191,36,0.45);',
            slate: isLight ? 'background:rgba(100,116,139,0.15); color:#334155; border-color:rgba(100,116,139,0.35);' : 'background:rgba(148,163,184,0.16); color:#cbd5e1; border-color:rgba(148,163,184,0.35);'
        };
        const pillStyle = toneStyles[bballInfo.resultTone] || toneStyles.slate;

        const cardStyle = isLight
            ? 'background:rgba(255,255,255,0.92); border-color:#cbd5e1; color:#0f172a;'
            : 'background:rgba(2,6,23,0.85); border-color:rgba(6,182,212,0.32); color:#f8fafc;';
        const headerBorder = isLight ? 'border-color:#e2e8f0;' : 'border-color:rgba(255,255,255,0.1);';
        const subTextColor = isLight ? 'color:#475569;' : 'color:#94a3b8;';

        if (!isExpanded) {
            return `
                <button
                    type="button"
                    id="gamecast-3d-playbook-toggle-btn"
                    style="${cardStyle}"
                    class="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border backdrop-blur-md font-mono text-[9.5px] font-black uppercase tracking-wider shadow-lg hover:border-cyanAccent transition-all cursor-pointer"
                >
                    <span>&#128203; SHOT CHART</span>
                </button>
            `;
        }

        const svgShotChart = renderBasketballShotChartSvg(gameState, bballInfo, isLight);

        return `
            <div
                id="gamecast-3d-playbook-card"
                style="${cardStyle}"
                class="pointer-events-auto w-[184px] sm:w-[196px] rounded-lg border backdrop-blur-md shadow-2xl overflow-hidden transition-all"
            >
                <div style="${headerBorder}" class="flex items-center justify-between px-2 py-1 border-b">
                    <span class="px-1.5 py-0.5 rounded bg-cyanAccent/15 border border-cyanAccent/40 font-mono text-[8.5px] font-black text-cyanAccent uppercase tracking-wider">LAST PLAY</span>
                    <button
                        type="button"
                        id="gamecast-3d-playbook-collapse-btn"
                        aria-label="Collapse Shot Chart Card"
                        style="${subTextColor}"
                        class="px-1.5 py-0.5 rounded hover:bg-cyanAccent/15 font-mono text-[11px] leading-none font-bold cursor-pointer"
                    >&#9662;</button>
                </div>

                <div id="gamecast-3d-playbook-diagram" title="Click diagram to replay 3D play" class="px-1.5 pt-1 cursor-pointer hover:opacity-95 transition-opacity">
                    ${svgShotChart}
                </div>

                <div style="${headerBorder}" class="flex items-center justify-between gap-1.5 px-2 py-1 border-t font-mono">
                    <span style="${subTextColor}" class="text-[8px] font-bold uppercase tracking-tight truncate">${escapeHudHtml(bballInfo.conceptLabel)}</span>
                    <span style="${pillStyle}" class="px-1.5 py-0.5 rounded border text-[8.5px] font-black uppercase tracking-wider shrink-0">${escapeHudHtml(bballInfo.resultTag)}</span>
                </div>
            </div>
        `;
    }

    // =========================================================================
    // 1D. HOCKEY (NHL) TELEMETRY, 6v6 ICE CHOREOGRAPHY, RINK SHOT CHART & ANNOUNCER
    // =========================================================================

    function parseHockeyPlay(gameState = {}) {
        const lastPlay = gameState?.lastPlay || {};
        const text = String(lastPlay.text || '').trim();
        const type = String(lastPlay.type || '').trim();
        const lower = `${type} ${text}`.toLowerCase();

        const isBlocked = /\bblocked\b/i.test(lower);
        const isMissed = /\bmissed\b|\bwide\b|\bpost\b|\bcrossbar\b|\bover net\b/i.test(lower);
        const isGoal = !isBlocked && !isMissed && (Boolean(lastPlay.isGoal) || /\bgoal\b|\bscores?\b/i.test(lower)) && !/\bdisallowed\b|\bno goal\b/i.test(lower);
        const isPowerPlay = /\bpower[-\s]?play\b|\bppg\b/i.test(lower);
        const isShortHanded = /\bshort[-\s]?handed\b|\bshg\b/i.test(lower);
        const isEmptyNet = /\bempty[-\s]?net\b|\beng\b/i.test(lower);
        const isPenalty = !isGoal && /\bpenalty\b|\bminor\b|\bmajor\b|\bmisconduct\b|\btripping\b|\bhooking\b|\bslashing\b|\bholding\b|\binterference\b|\bhigh-sticking\b|\broughing\b|\bboarding\b|\bcross-checking\b/i.test(lower);
        const isHit = !isGoal && !isPenalty && !isBlocked && /\bhit\b|\bhits\b/i.test(lower);

        let shotType = 'SHOT';
        if (/\bslap\s*shot\b/i.test(lower)) shotType = 'SLAP SHOT';
        else if (/\bwrist\s*shot\b/i.test(lower)) shotType = 'WRIST SHOT';
        else if (/\bsnap\s*shot\b/i.test(lower)) shotType = 'SNAP SHOT';
        else if (/\bbackhand\b/i.test(lower)) shotType = 'BACKHAND';
        else if (/\btip-?in\b/i.test(lower)) shotType = 'TIP-IN';
        else if (/\bwrap-?around\b/i.test(lower)) shotType = 'WRAP-AROUND';
        else if (/\bdeflected\b|\bdeflection\b/i.test(lower)) shotType = 'DEFLECTION';
        else if (/\bbreakaway\b/i.test(lower)) shotType = 'BREAKAWAY';

        const isShotAttempt = isGoal || isBlocked || isMissed || Boolean(lastPlay.isShotOnGoal) ||
            /\bshot\b|\bsaved?\b|\bslap\s*shot\b|\bwrist\s*shot\b|\bsnap\s*shot\b|\bbackhand\b|\btip-?in\b|\bwrap-?around\b|\bdeflected\b|\bbreakaway\b/i.test(lower);
        const isSave = !isGoal && !isBlocked && !isMissed && !isPenalty && !isHit && isShotAttempt;

        let distance = Number.isFinite(Number(lastPlay.distance)) ? Number(lastPlay.distance) : null;
        if (distance === null) {
            const distMatch = text.match(/\b(\d{1,3})\s*(?:ft|foot|feet)\b/i);
            if (distMatch) distance = parseInt(distMatch[1], 10);
        }

        // Primary player extraction
        let playerName = '';
        let pm = text.match(/^(?:goal\s+scored\s+by\s+|penalty\s+(?:on|to)\s+)?([A-Z]\.?\s*[A-Za-z'.-]+(?:\s+[A-Za-z'.-]+){0,2}?)(?=\s+(?:slap|wrist|snap|backhand|tip|wrap|deflected|scores?|shot|hits?|hit\b|missed|blocked|minor|major|for\b|,|\(|-|$))/i);
        if (!pm || !pm[1]) {
            pm = text.match(/^([A-Z][a-z'.-]+\s+[A-Z][A-Za-z'.-]+)\s+(?:slap|wrist|snap|backhand|tip|wrap|scores?|shot|hits?|missed|blocked|goal)/i);
        }
        if (pm && pm[1] && !/^(?:Official|Commercial|TV|End|Start|Power|Empty|Shot|Goal|Save|Penalty)/i.test(pm[1].trim())) {
            playerName = pm[1].trim();
        }

        // Assist extraction (Goal)
        let assistNames = [];
        const assistMatch = text.match(/(?:assists?\s*:|assisted\s+by)\s*([^)]+)/i);
        if (assistMatch && assistMatch[1]) {
            assistNames = assistMatch[1]
                .split(/[,;&]+/)
                .map((s) => s.replace(/\(\d+\)/g, '').replace(/\.$/, '').trim())
                .filter((s) => s.length >= 2 && !/none/i.test(s));
        }

        // Goalie / Blocker / Hit Target defender callout
        let defenderEvent = null;
        const goalieMatch = text.match(/\b(?:saved?\s+by|save\s+by|shot\s+on\s+goal.*?on|past|against)\s+([A-Z]\.?\s*[A-Za-z'.-]+(?:\s+[A-Za-z'.-]+)?)/i);
        const blockerMatch = text.match(/\bblocked\s+by\s+([A-Z]\.?\s*[A-Za-z'.-]+(?:\s+[A-Za-z'.-]+)?)/i);
        const hitTargetMatch = text.match(/\bhits?\s+(?:on\s+)?([A-Z]\.?\s*[A-Za-z'.-]+(?:\s+[A-Za-z'.-]+)?)/i);

        const cleanName = (raw) => String(raw || '').replace(/[.,;:]+$/, '').trim();
        if (isBlocked && blockerMatch?.[1]) {
            defenderEvent = { kind: 'BLOCK', name: cleanName(blockerMatch[1]) };
        } else if (isSave && goalieMatch?.[1]) {
            defenderEvent = { kind: 'SAVE', name: cleanName(goalieMatch[1]) };
        } else if (isHit) {
            const hitName = cleanName(playerName || hitTargetMatch?.[1]);
            if (hitName) defenderEvent = { kind: 'HIT', name: hitName };
        } else if (isPenalty && playerName) {
            defenderEvent = { kind: 'PENALTY', name: cleanName(playerName) };
        }

        let badge = 'PLAY';
        if (isGoal) badge = 'GOAL';
        else if (isBlocked) badge = 'BLOCK';
        else if (isMissed) badge = 'MISS';
        else if (isSave) badge = 'SAVE';
        else if (isHit) badge = 'HIT';
        else if (isPenalty) badge = 'PENALTY';

        let conceptLabel = 'ZONE ACTION';
        if (isGoal) {
            if (isPowerPlay) conceptLabel = 'POWER PLAY GOAL';
            else if (isShortHanded) conceptLabel = 'SHORT-HANDED GOAL';
            else if (isEmptyNet) conceptLabel = 'EMPTY NET GOAL';
            else conceptLabel = `${shotType}${distance ? ` • ${distance} FT` : ' GOAL'}`;
        } else if (isPenalty) {
            const penMatch = lower.match(/\b(tripping|hooking|slashing|holding|interference|high-sticking|roughing|boarding|cross-checking|delay of game)\b/i);
            conceptLabel = penMatch ? penMatch[1].toUpperCase() : 'PENALTY CALL';
        } else if (isHit) {
            conceptLabel = 'BODY CHECK';
        } else if (isBlocked) {
            conceptLabel = `${shotType} BLOCKED`;
        } else if (isMissed) {
            conceptLabel = `${shotType} WIDE`;
        } else if (isShotAttempt) {
            conceptLabel = `${shotType}${distance ? ` • ${distance} FT` : ''}`;
        }

        let resultTag = 'ICE';
        let resultTone = 'slate';
        if (isGoal) {
            resultTag = 'GOAL';
            resultTone = (isPowerPlay || isShortHanded || isEmptyNet) ? 'gold' : 'neon';
        } else if (isSave) {
            resultTag = defenderEvent ? 'SAVE' : 'SOG';
            resultTone = 'cyan';
        } else if (isBlocked) {
            resultTag = 'BLK';
            resultTone = 'amber';
        } else if (isMissed) {
            resultTag = 'MISS';
            resultTone = 'slate';
        } else if (isHit) {
            resultTag = 'HIT';
            resultTone = 'amber';
        } else if (isPenalty) {
            resultTag = 'PEN';
            resultTone = 'red';
        }

        const targetLabel = playerName
            ? `${playerName} (${resultTag === 'ICE' ? badge : resultTag})`
            : badge;
        const defenderLabel = defenderEvent ? `${defenderEvent.kind}: ${defenderEvent.name}` : '';

        return {
            badge,
            shotType,
            distance,
            isGoal,
            isSave,
            isBlocked,
            isMissed,
            isShotAttempt,
            isHit,
            isPenalty,
            isPowerPlay,
            isShortHanded,
            isEmptyNet,
            isTouchdown: isGoal,
            isTurnover: isPenalty,
            playerName,
            assistNames,
            defenderEvent,
            defenderLabel,
            targetLabel,
            conceptLabel,
            resultTag,
            resultTone
        };
    }

    function resolveHockeyIceSpot(shotOrPlay = {}, attackSide = 'away') {
        const coord = shotOrPlay?.coordinate || (Number.isFinite(Number(shotOrPlay?.x)) && Number.isFinite(Number(shotOrPlay?.y))
            ? { x: Number(shotOrPlay.x), y: Number(shotOrPlay.y) }
            : null);

        if (coord && Number.isFinite(Number(coord.x)) && Number.isFinite(Number(coord.y)) && Math.abs(coord.x) <= 100 && Math.abs(coord.y) <= 42.5) {
            const rawX = clampNum(coord.x, -98, 98);
            const rawY = clampNum(coord.y, -41, 41);
            const rinkDir = Math.abs(rawX) >= 10 ? (rawX >= 0 ? 1 : -1) : (attackSide === 'home' ? -1 : 1);
            const worldX = clampNum(rawX * 0.6, -57.5, 57.5);
            const worldZ = clampNum(-rawY * 0.6, -24.0, 24.0);
            return { x: worldX, z: worldZ, rinkDir, rawX, rawY, resolvedFromFallback: false };
        }

        const dir = attackSide === 'home' ? -1 : 1;
        const text = String(shotOrPlay?.text || '').toLowerCase();
        const hash = hashStringDeterministic(text || 'nhl');
        const distMatch = text.match(/\b(\d{1,3})\s*(?:ft|foot|feet)\b/i);
        const parsedDist = Number.isFinite(Number(shotOrPlay?.distance))
            ? Number(shotOrPlay.distance)
            : (distMatch ? parseInt(distMatch[1], 10) : null);

        let rawX = dir * 64;
        let rawY = ((hash % 7) - 3) * 6;

        if (/\bwrap-?around\b/.test(text)) {
            rawX = dir * 88;
            rawY = (hash % 2 === 0 ? 1 : -1) * 9;
        } else if (/\btip-?in\b|\bdeflected\b/.test(text)) {
            rawX = dir * 80;
            rawY = ((hash % 5) - 2) * 2.5;
        } else if (/\bbreakaway\b/.test(text)) {
            rawX = dir * 72;
            rawY = ((hash % 3) - 1) * 3.0;
        } else if (/\bempty[-\s]?net\b/.test(text)) {
            rawX = dir * 32;
            rawY = ((hash % 5) - 2) * 4.5;
        } else if (/\bslap\s*shot\b/.test(text)) {
            rawX = dir * (44 + (hash % 14));
            rawY = (hash % 2 === 0 ? 1 : -1) * (12 + (hash % 14));
        } else if (/\bbackhand\b/.test(text)) {
            rawX = dir * 78;
            rawY = ((hash % 5) - 2) * 4.0;
        } else if (/\bwrist\s*shot\b|\bsnap\s*shot\b|\bshot\b/.test(text)) {
            const ft = clampNum(parsedDist || (22 + (hash % 18)), 8, 55);
            rawX = dir * clampNum(89 - ft * 0.85, 28, 84);
            rawY = ((hash % 7) - 3) * 5.2;
        } else if (/\bhit\b|\bpenalty\b/.test(text)) {
            rawX = dir * (22 + (hash % 46));
            rawY = (hash % 2 === 0 ? 1 : -1) * 34;
        }

        const worldX = clampNum(rawX * 0.6, -57.5, 57.5);
        const worldZ = clampNum(-rawY * 0.6, -24.0, 24.0);
        return { x: worldX, z: worldZ, rinkDir: dir, rawX, rawY, resolvedFromFallback: true };
    }

    function buildHockeyFormations(rinkDir, spot, hockeyInfo) {
        const dir = rinkDir >= 0 ? 1 : -1;
        const targetNetX = dir * 53.4;
        const ownNetX = -dir * 53.4;
        const clampX = (x) => clampNum(x, -56, 56);
        const clampZ = (z) => clampNum(z, -23.5, 23.5);

        // 5 Attacking Skaters + 1 Own Goalie (index 5)
        const offBase = [
            { role: 'LW', x: clampX(dir * 38.0), z: -13.5, isGoalie: false },
            { role: 'C', x: clampX(dir * 42.5), z: 0.5, isGoalie: false },
            { role: 'RW', x: clampX(dir * 38.5), z: 13.5, isGoalie: false },
            { role: 'LD', x: clampX(dir * 20.5), z: -11.0, isGoalie: false },
            { role: 'RD', x: clampX(dir * 20.5), z: 11.0, isGoalie: false },
            { role: 'G_OFF', x: clampX(ownNetX + dir * 1.4), z: 0, isGoalie: true }
        ];

        let shooterIdx = 1;
        let bestDist = Infinity;
        for (let i = 0; i < 5; i++) {
            const d = Math.hypot(offBase[i].x - spot.x, offBase[i].z - spot.z);
            if (d < bestDist) {
                bestDist = d;
                shooterIdx = i;
            }
        }
        offBase[shooterIdx].x = clampX(spot.x - dir * (hockeyInfo?.isShotAttempt ? 5.2 : 3.5));
        offBase[shooterIdx].z = clampZ(spot.z + (spot.z >= 0 ? -1.8 : 1.8));

        const offense = offBase.map((s, idx) => ({
            ...s,
            isTarget: idx === shooterIdx
        }));

        // 5 Defending Skaters + 1 Crease Goalie (index 5 at targetNetX)
        const defense = [
            { role: 'D1', x: clampX(targetNetX - dir * 7.5), z: -4.8, isGoalie: false },
            { role: 'D2', x: clampX(targetNetX - dir * 7.5), z: 4.8, isGoalie: false },
            { role: 'C_D', x: clampX(targetNetX - dir * 16.0), z: clampZ(spot.z * 0.45), isGoalie: false },
            { role: 'LW_D', x: clampX(targetNetX - dir * 24.5), z: -12.5, isGoalie: false },
            { role: 'RW_D', x: clampX(targetNetX - dir * 24.5), z: 12.5, isGoalie: false },
            { role: 'G_DEF', x: clampX(targetNetX - dir * 1.35), z: clampNum(spot.z * 0.14, -1.4, 1.4), isGoalie: true }
        ];

        let defenderIdx = hockeyInfo?.isSave ? 5 : 0;
        if (hockeyInfo?.isBlocked || hockeyInfo?.isHit) {
            defenderIdx = 2;
            defense[defenderIdx].x = clampX(lerpNum(spot.x, targetNetX, hockeyInfo.isBlocked ? 0.36 : 0.05));
            defense[defenderIdx].z = clampZ(lerpNum(spot.z, 0, hockeyInfo.isBlocked ? 0.3 : 0.0));
        }

        return { offense, defense, shooterIdx, defenderIdx, targetNetX, ownNetX };
    }

    function evaluateHockeyChoreography(animParams, rawT) {
        const p = animParams;
        const dir = p.rinkDir >= 0 ? 1 : -1;
        const targetNetX = p.formation.targetNetX;
        const shooterIdx = p.formation.shooterIdx;
        const shooterSlot = p.formation.offense[shooterIdx] || { x: dir * 32, z: 0 };
        const defIdx = p.formation.defenderIdx;
        const defSlot = p.formation.defense[defIdx] || { x: targetNetX - dir * 1.35, z: 0 };
        const goalieDefSlot = p.formation.defense[5] || { x: targetNetX - dir * 1.35, z: 0 };
        const info = p.hockeyInfo;

        const offStates = p.formation.offense.map((slot) => ({
            x: slot.x,
            z: slot.z,
            rotY: slot.isGoalie
                ? (dir >= 0 ? 0 : Math.PI)
                : Math.atan2(-(0 - slot.z), targetNetX - slot.x),
            pose: 'idle',
            speed: 0
        }));
        const defStates = p.formation.defense.map((slot, idx) => ({
            x: slot.x,
            z: slot.z,
            rotY: slot.isGoalie
                ? (dir >= 0 ? Math.PI : 0)
                : Math.atan2(-(offStates[idx]?.z || 0 - slot.z), (offStates[idx]?.x || spotXFallback(p)) - slot.x),
            pose: 'idle',
            speed: 0
        }));

        function spotXFallback(params) {
            return params?.targetX ?? (dir * 34);
        }

        let puck = { x: shooterSlot.x, y: 0.14, z: shooterSlot.z };
        let phase = 'glide';
        let goalLightPulse = 0;
        let netRipple = 0;
        let impactProgress = 0;
        let celebrating = false;

        if (info.isHit || info.isPenalty) {
            const clashT = clampNum(rawT / 0.65, 0, 1);
            const ease = 1 - Math.pow(1 - clashT, 1.6);
            offStates[shooterIdx].x = lerpNum(shooterSlot.x, p.targetX, ease);
            offStates[shooterIdx].z = lerpNum(shooterSlot.z, p.targetZ, ease);
            offStates[shooterIdx].rotY = Math.atan2(-(p.targetZ - shooterSlot.z), p.targetX - shooterSlot.x);
            offStates[shooterIdx].pose = clashT < 0.85 ? 'sprint' : 'catchPose';
            offStates[shooterIdx].speed = 3.2;

            defStates[defIdx].x = lerpNum(defSlot.x, p.targetX + dir * 0.9, ease);
            defStates[defIdx].z = lerpNum(defSlot.z, p.targetZ, ease);
            defStates[defIdx].rotY = Math.atan2(-(p.targetZ - defSlot.z), p.targetX - defSlot.x);
            defStates[defIdx].pose = rawT >= 0.55 ? 'tackleLunge' : 'sprint';
            defStates[defIdx].speed = 3.4;

            if (rawT >= 0.55) {
                phase = info.isHit ? 'hit' : 'penalty';
                impactProgress = clampNum((rawT - 0.55) / 0.45, 0, 1);
            }
            puck = { x: offStates[shooterIdx].x, y: 0.14, z: offStates[shooterIdx].z };
        } else {
            // Skater glides from start to release spot (0..0.38), shoots puck (0.38..0.72), result (0.72..1.0)
            const glideEnd = 0.36;
            const shotEnd = 0.72;
            const relX = p.targetX;
            const relZ = p.targetZ;

            if (rawT < glideEnd) {
                phase = 'glide';
                const gT = clampNum(rawT / glideEnd, 0, 1);
                offStates[shooterIdx].x = lerpNum(shooterSlot.x, relX, gT);
                offStates[shooterIdx].z = lerpNum(shooterSlot.z, relZ, gT);
                offStates[shooterIdx].rotY = Math.atan2(-(0 - relZ), targetNetX - relX);
                offStates[shooterIdx].pose = 'sprint';
                offStates[shooterIdx].speed = 3.2;
                puck = { x: offStates[shooterIdx].x + dir * 0.7, y: 0.14, z: offStates[shooterIdx].z };
            } else if (rawT <= shotEnd) {
                phase = 'shot_flight';
                const fT = clampNum((rawT - glideEnd) / (shotEnd - glideEnd), 0, 1);
                offStates[shooterIdx].x = relX;
                offStates[shooterIdx].z = relZ;
                offStates[shooterIdx].rotY = Math.atan2(-(0 - relZ), targetNetX - relX);
                offStates[shooterIdx].pose = fT < 0.35 ? 'qbThrow' : 'catchPose';

                // Goalie slides laterally into shooter's lane
                defStates[5].z = lerpNum(goalieDefSlot.z, clampNum(relZ * 0.12, -1.6, 1.6), fT);
                defStates[5].pose = 'threePoint';

                if (info.isBlocked) {
                    const blkX = lerpNum(relX, targetNetX, 0.38);
                    const blkZ = lerpNum(relZ, 0, 0.34);
                    puck = {
                        x: lerpNum(relX, blkX, fT),
                        y: 0.18 + Math.sin(fT * Math.PI) * 0.85,
                        z: lerpNum(relZ, blkZ, fT)
                    };
                    defStates[defIdx].pose = 'tackleLunge';
                } else {
                    const destX = info.isMissed ? targetNetX + dir * 3.8 : (info.isGoal ? targetNetX + dir * 1.1 : targetNetX - dir * 1.2);
                    const destZ = info.isMissed ? (relZ >= 0 ? -4.8 : 4.8) : clampNum(relZ * 0.08, -1.1, 1.1);
                    puck = {
                        x: lerpNum(relX, destX, fT),
                        y: 0.2 + Math.sin(fT * Math.PI * 0.8) * (info.isGoal ? 1.15 : 0.72),
                        z: lerpNum(relZ, destZ, fT)
                    };
                }
            } else {
                const resT = clampNum((rawT - shotEnd) / (1 - shotEnd), 0, 1);
                offStates[shooterIdx].x = relX;
                offStates[shooterIdx].z = relZ;
                defStates[5].z = clampNum(relZ * 0.12, -1.6, 1.6);

                if (info.isGoal) {
                    phase = 'goal';
                    celebrating = true;
                    goalLightPulse = 0.5 + 0.5 * Math.sin(resT * Math.PI * 5);
                    netRipple = Math.sin(resT * Math.PI);
                    offStates[shooterIdx].pose = 'tdCelebrate';
                    puck = { x: targetNetX + dir * 1.1, y: 0.18, z: 0 };
                } else if (info.isBlocked) {
                    phase = 'block';
                    impactProgress = resT;
                    const blkX = lerpNum(relX, targetNetX, 0.38);
                    const blkZ = lerpNum(relZ, 0, 0.34);
                    defStates[defIdx].pose = 'tackleLunge';
                    puck = {
                        x: lerpNum(blkX, blkX - dir * 4.5, resT),
                        y: 0.15,
                        z: lerpNum(blkZ, blkZ + (blkZ >= 0 ? 4.2 : -4.2), resT)
                    };
                } else if (info.isMissed) {
                    phase = 'miss';
                    impactProgress = resT;
                    const rimZ = relZ >= 0 ? -4.8 : 4.8;
                    puck = {
                        x: lerpNum(targetNetX + dir * 3.8, targetNetX - dir * 2.5, resT),
                        y: 0.15,
                        z: lerpNum(rimZ, rimZ * 1.65, resT)
                    };
                } else {
                    phase = 'save';
                    impactProgress = resT;
                    defStates[5].pose = 'tackleLunge';
                    puck = {
                        x: lerpNum(targetNetX - dir * 1.4, targetNetX - dir * 4.2, resT * 0.7),
                        y: 0.16,
                        z: lerpNum(defStates[5].z, defStates[5].z + 2.8, resT)
                    };
                }
            }
        }

        // Subtle off-ball skate glide on support skaters
        for (let i = 0; i < 5; i++) {
            if (i === shooterIdx) continue;
            const drift = Math.sin(rawT * Math.PI) * 1.8 * (i % 2 === 0 ? 1 : -1);
            offStates[i].x = clampNum(offStates[i].x + dir * drift * 0.65, -55, 55);
            offStates[i].pose = rawT > 0.15 && rawT < 0.7 ? 'sprint' : 'idle';
            offStates[i].speed = 1.6;
        }

        return {
            phase,
            offStates,
            defStates,
            puck,
            goalLightPulse,
            netRipple,
            tackleImpact: impactProgress,
            celebrating
        };
    }

    function renderHockeyShotChartSvg(gameState, hockeyInfo, isLight) {
        const boardStroke = isLight ? 'rgba(15,23,42,0.34)' : 'rgba(56,189,248,0.42)';
        const iceFill = isLight ? '#eff6ff' : '#0b1623';
        const creaseFill = isLight ? 'rgba(2,132,199,0.16)' : 'rgba(6,182,212,0.22)';

        // Map x in [-100..100] -> [10..170], y in [-42.5..42.5] -> [85..10]
        const mapShot = (s) => {
            const side = s?.side || gameState.possessionSide || 'home';
            const spot = resolveHockeyIceSpot(s, side);
            const sx = clampNum(90 + (spot.x / 60) * 80, 14, 166);
            const sy = clampNum(47.5 + (spot.z / 25.5) * 37.5, 13, 82);
            return { sx: Math.round(sx * 10) / 10, sy: Math.round(sy * 10) / 10, spot };
        };

        const shots = Array.isArray(gameState?.recentShots) ? gameState.recentShots : [];
        const dotsSvg = shots.slice(-15).map((s) => {
            const { sx, sy } = mapShot(s);
            const col = s.side === 'away' ? '#22d3ee' : '#39ff14';
            const pulse = s.isLatest
                ? `<circle cx="${sx}" cy="${sy}" r="5.5" fill="none" stroke="${s.isGoal ? '#fbbf24' : col}" stroke-width="1.2" stroke-opacity="0.85" />`
                : '';
            if (s.isGoal) {
                return `${pulse}<polygon points="${sx},${sy - 4.2} ${sx + 1.3},${sy - 1.3} ${sx + 4.2},${sy} ${sx + 1.3},${sy + 1.3} ${sx},${sy + 4.2} ${sx - 1.3},${sy + 1.3} ${sx - 4.2},${sy} ${sx - 1.3},${sy - 1.3}" fill="#fbbf24" stroke="#020617" stroke-width="0.7" />`;
            }
            if (s.isMissOrBlock) {
                return `${pulse}<circle cx="${sx}" cy="${sy}" r="2.2" fill="none" stroke="${col}" stroke-width="1.2" stroke-opacity="0.85" />`;
            }
            return `${pulse}<circle cx="${sx}" cy="${sy}" r="${s.isLatest ? 3.2 : 2.5}" fill="${col}" fill-opacity="0.95" stroke="#020617" stroke-width="0.8" />`;
        }).join('');

        // Shot vector arrow from active spot to target net
        let vectorSvg = '';
        if (hockeyInfo?.isShotAttempt) {
            const cur = mapShot({ ...gameState.lastPlay, distance: hockeyInfo.distance });
            const netSvgX = cur.spot.rinkDir >= 0 ? 161 : 19;
            const netSvgY = 47.5;
            const vecColor = hockeyInfo.isGoal ? '#fbbf24' : (hockeyInfo.isBlocked ? '#f59e0b' : '#22d3ee');
            vectorSvg = `
                <line x1="${cur.sx}" y1="${cur.sy}" x2="${netSvgX}" y2="${netSvgY}" stroke="${vecColor}" stroke-width="1.6" stroke-dasharray="3 2" stroke-linecap="round" />
                <circle cx="${cur.sx}" cy="${cur.sy}" r="3.4" fill="${vecColor}" stroke="#020617" stroke-width="0.9" />
            `;
        }

        return `
            <svg viewBox="0 0 180 95" class="w-full h-auto block select-none" role="img" aria-label="Last Play Rink Shot Chart: ${escapeHudHtml(hockeyInfo?.conceptLabel || 'Shot Chart')}">
                <rect x="6" y="7" width="168" height="81" rx="22" ry="22" fill="${iceFill}" stroke="${boardStroke}" stroke-width="1.4" />
                <line x1="20" y1="15" x2="20" y2="80" stroke="#ef4444" stroke-opacity="0.45" stroke-width="1" />
                <line x1="160" y1="15" x2="160" y2="80" stroke="#ef4444" stroke-opacity="0.45" stroke-width="1" />
                <line x1="69" y1="8" x2="69" y2="87" stroke="#3b82f6" stroke-opacity="0.6" stroke-width="2" />
                <line x1="111" y1="8" x2="111" y2="87" stroke="#3b82f6" stroke-opacity="0.6" stroke-width="2" />
                <line x1="90" y1="8" x2="90" y2="87" stroke="#ef4444" stroke-opacity="0.55" stroke-width="1.4" stroke-dasharray="3 2" />
                <circle cx="90" cy="47.5" r="10" fill="none" stroke="#38bdf8" stroke-opacity="0.45" stroke-width="1" />
                <path d="M 20 41.5 A 6 6 0 0 1 20 53.5 Z" fill="${creaseFill}" stroke="#06b6d4" stroke-width="1" />
                <path d="M 160 41.5 A 6 6 0 0 0 160 53.5 Z" fill="${creaseFill}" stroke="#06b6d4" stroke-width="1" />
                ${dotsSvg}
                ${vectorSvg}
            </svg>
        `;
    }

    function renderHockeyShotChartCardHtml(gameState, isExpanded = true, isLight = false) {
        const hockeyInfo = parseHockeyPlay(gameState);
        const toneStyles = {
            gold: isLight ? 'background:rgba(245,158,11,0.16); color:#b45309; border-color:rgba(217,119,6,0.5);' : 'background:rgba(245,158,11,0.2); color:#fcd34d; border-color:rgba(251,191,36,0.55);',
            neon: isLight ? 'background:rgba(22,163,74,0.15); color:#15803d; border-color:rgba(22,163,74,0.5);' : 'background:rgba(57,255,20,0.16); color:#4ade80; border-color:rgba(57,255,20,0.55);',
            cyan: isLight ? 'background:rgba(2,132,199,0.15); color:#0369a1; border-color:rgba(2,132,199,0.45);' : 'background:rgba(6,182,212,0.18); color:#38bdf8; border-color:rgba(6,182,212,0.5);',
            red: isLight ? 'background:rgba(220,38,38,0.15); color:#b91c1c; border-color:rgba(220,38,38,0.5);' : 'background:rgba(239,68,68,0.2); color:#fca5a5; border-color:rgba(248,113,113,0.55);',
            amber: isLight ? 'background:rgba(217,119,6,0.15); color:#b45309; border-color:rgba(217,119,6,0.45);' : 'background:rgba(245,158,11,0.18); color:#fde68a; border-color:rgba(251,191,36,0.45);',
            slate: isLight ? 'background:rgba(100,116,139,0.15); color:#334155; border-color:rgba(100,116,139,0.35);' : 'background:rgba(148,163,184,0.16); color:#cbd5e1; border-color:rgba(148,163,184,0.35);'
        };
        const pillStyle = toneStyles[hockeyInfo.resultTone] || toneStyles.slate;
        const cardStyle = isLight
            ? 'background:rgba(255,255,255,0.92); border-color:#cbd5e1; color:#0f172a;'
            : 'background:rgba(2,6,23,0.85); border-color:rgba(6,182,212,0.32); color:#f8fafc;';
        const headerBorder = isLight ? 'border-color:#e2e8f0;' : 'border-color:rgba(255,255,255,0.1);';
        const subTextColor = isLight ? 'color:#475569;' : 'color:#94a3b8;';

        if (!isExpanded) {
            return `
                <button
                    type="button"
                    id="gamecast-3d-playbook-toggle-btn"
                    style="${cardStyle}"
                    class="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border backdrop-blur-md font-mono text-[9.5px] font-black uppercase tracking-wider shadow-lg hover:border-cyanAccent transition-all cursor-pointer"
                >
                    <span>&#128203; SHOT CHART</span>
                </button>
            `;
        }

        const svgChart = renderHockeyShotChartSvg(gameState, hockeyInfo, isLight);
        return `
            <div
                id="gamecast-3d-playbook-card"
                style="${cardStyle}"
                class="pointer-events-auto w-[184px] sm:w-[196px] rounded-lg border backdrop-blur-md shadow-2xl overflow-hidden transition-all"
            >
                <div style="${headerBorder}" class="flex items-center justify-between px-2 py-1 border-b">
                    <span class="px-1.5 py-0.5 rounded bg-cyanAccent/15 border border-cyanAccent/40 font-mono text-[8.5px] font-black text-cyanAccent uppercase tracking-wider">LAST PLAY</span>
                    <button
                        type="button"
                        id="gamecast-3d-playbook-collapse-btn"
                        aria-label="Collapse Shot Chart Card"
                        style="${subTextColor}"
                        class="px-1.5 py-0.5 rounded hover:bg-cyanAccent/15 font-mono text-[11px] leading-none font-bold cursor-pointer"
                    >&#9662;</button>
                </div>

                <div id="gamecast-3d-playbook-diagram" title="Click diagram to replay 3D play" class="px-1.5 pt-1 cursor-pointer hover:opacity-95 transition-opacity">
                    ${svgChart}
                </div>

                <div style="${headerBorder}" class="flex items-center justify-between gap-1.5 px-2 py-1 border-t font-mono">
                    <span style="${subTextColor}" class="text-[8px] font-bold uppercase tracking-tight truncate">${escapeHudHtml(hockeyInfo.conceptLabel)}</span>
                    <span style="${pillStyle}" class="px-1.5 py-0.5 rounded border text-[8.5px] font-black uppercase tracking-wider shrink-0">${escapeHudHtml(hockeyInfo.resultTag)}</span>
                </div>
            </div>
        `;
    }

    function formatHockeyPlayForSpeech(gameState) {
        const st = normalizeGameState(gameState);
        const rawText = String(st.lastPlay?.text || '').trim();
        if (!rawText || isNonScrimmagePlay(st.lastPlay, 'hockey')) return '';

        const info = parseHockeyPlay(st);
        const lastName = (n) => String(n || '').replace(/^[A-Z]\.\s*/g, '').replace(/^[A-Z][a-z'.-]+\s+/, '').trim() || n;

        if (info.isGoal && info.playerName) {
            const scorer = lastName(info.playerName);
            const shotPhrase = info.shotType !== 'SHOT' ? ` on a ${info.shotType.toLowerCase()}` : '';
            const distPhrase = info.distance ? ` from ${info.distance} feet` : '';
            const assistsPhrase = info.assistNames.length
                ? `, assisted by ${info.assistNames.map(lastName).join(' and ')}`
                : '';
            return `${scorer} scores${shotPhrase}${distPhrase}${assistsPhrase}!`;
        }
        if (info.isSave && info.defenderEvent?.name) {
            const goalie = lastName(info.defenderEvent.name);
            const shooter = info.playerName ? ` against ${lastName(info.playerName)}` : '';
            return `Big save by ${goalie}${shooter}!`;
        }

        let script = rawText
            .replace(/\b[A-Z]\.\s*([A-Z][A-Za-z'-]+)/g, '$1')
            .replace(/\b(\d+)-ft\b/gi, '$1-foot')
            .replace(/\bft\b/gi, 'feet')
            .replace(/\s*\(\s*\)\s*/g, ' ')
            .replace(/\s{2,}/g, ' ')
            .trim();
        if (script && !/[.!?]$/.test(script)) script += info.isHit || info.isPenalty ? '!' : '.';
        return script;
    }

    function renderPlaybookCardHtml(gameState, isExpanded = true, isLight = false) {
        if (gameState?.sportType === 'basketball') {
            return renderBasketballShotChartCardHtml(gameState, isExpanded, isLight);
        }
        if (gameState?.sportType === 'hockey') {
            return renderHockeyShotChartCardHtml(gameState, isExpanded, isLight);
        }
        const playbook = parsePlaybookCall(gameState);
        const playInfo = parsePlayDirectionAndType(gameState?.lastPlay, gameState?.attackDir || 1);

        const toneStyles = {
            gold: isLight ? 'background:rgba(245,158,11,0.16); color:#b45309; border-color:rgba(217,119,6,0.5);' : 'background:rgba(245,158,11,0.2); color:#fcd34d; border-color:rgba(251,191,36,0.55);',
            neon: isLight ? 'background:rgba(22,163,74,0.15); color:#15803d; border-color:rgba(22,163,74,0.5);' : 'background:rgba(57,255,20,0.16); color:#4ade80; border-color:rgba(57,255,20,0.55);',
            red: isLight ? 'background:rgba(220,38,38,0.15); color:#b91c1c; border-color:rgba(220,38,38,0.5);' : 'background:rgba(239,68,68,0.2); color:#fca5a5; border-color:rgba(248,113,113,0.55);',
            amber: isLight ? 'background:rgba(217,119,6,0.15); color:#b45309; border-color:rgba(217,119,6,0.45);' : 'background:rgba(245,158,11,0.18); color:#fde68a; border-color:rgba(251,191,36,0.45);',
            slate: isLight ? 'background:rgba(100,116,139,0.15); color:#334155; border-color:rgba(100,116,139,0.35);' : 'background:rgba(148,163,184,0.16); color:#cbd5e1; border-color:rgba(148,163,184,0.35);'
        };
        const pillStyle = toneStyles[playbook.resultTone] || toneStyles.slate;

        const cardStyle = isLight
            ? 'background:rgba(255,255,255,0.92); border-color:#cbd5e1; color:#0f172a;'
            : 'background:rgba(2,6,23,0.85); border-color:rgba(6,182,212,0.32); color:#f8fafc;';
        const headerBorder = isLight ? 'border-color:#e2e8f0;' : 'border-color:rgba(255,255,255,0.1);';
        const subTextColor = isLight ? 'color:#475569;' : 'color:#94a3b8;';

        if (!isExpanded) {
            return `
                <button
                    type="button"
                    id="gamecast-3d-playbook-toggle-btn"
                    style="${cardStyle}"
                    class="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border backdrop-blur-md font-mono text-[9.5px] font-black uppercase tracking-wider shadow-lg hover:border-cyanAccent transition-all cursor-pointer"
                >
                    <span>&#128203; PLAYBOOK</span>
                </button>
            `;
        }

        const svgDiagram = renderPlaybookSvgDiagram(playbook, playInfo, isLight);

        return `
            <div
                id="gamecast-3d-playbook-card"
                style="${cardStyle}"
                class="pointer-events-auto w-[184px] sm:w-[196px] rounded-lg border backdrop-blur-md shadow-2xl overflow-hidden transition-all"
            >
                <!-- Header Strip -->
                <div style="${headerBorder}" class="flex items-center justify-between px-2 py-1 border-b">
                    <span class="px-1.5 py-0.5 rounded bg-cyanAccent/15 border border-cyanAccent/40 font-mono text-[8.5px] font-black text-cyanAccent uppercase tracking-wider">LAST PLAY</span>
                    <button
                        type="button"
                        id="gamecast-3d-playbook-collapse-btn"
                        aria-label="Collapse Playbook Card"
                        style="${subTextColor}"
                        class="px-1.5 py-0.5 rounded hover:bg-cyanAccent/15 font-mono text-[11px] leading-none font-bold cursor-pointer"
                    >&#9662;</button>
                </div>

                <!-- Clickable X's & O's Diagram (Click to Replay 3D Animation) -->
                <div id="gamecast-3d-playbook-diagram" title="Click diagram to replay 3D play" class="px-1.5 pt-1 cursor-pointer hover:opacity-95 transition-opacity">
                    ${svgDiagram}
                </div>

                <!-- Footer Row -->
                <div style="${headerBorder}" class="flex items-center justify-between gap-1.5 px-2 py-1 border-t font-mono">
                    <span style="${subTextColor}" class="text-[8px] font-bold uppercase tracking-tight truncate">${escapeHudHtml(playbook.footerLabel)}</span>
                    <span style="${pillStyle}" class="px-1.5 py-0.5 rounded border text-[8.5px] font-black uppercase tracking-wider shrink-0">${escapeHudHtml(playbook.resultTag)}</span>
                </div>
            </div>
        `;
    }

    function formatBasketballPlayForSpeech(gameState) {
        const st = normalizeGameState(gameState);
        const rawText = String(st.lastPlay?.text || '').trim();
        if (!rawText || isNonScrimmagePlay(st.lastPlay, 'basketball')) return '';

        const info = parseBasketballPlay(st);
        let script = rawText;

        // Clean player initials cleanly: "S. Curry" / "V.Wembanyama" -> "Curry" / "Wembanyama"
        script = script.replace(/\b[A-Z]\.\s*([A-Z][A-Za-z'-]+)/g, '$1');

        // Expand basketball shorthand to natural announcer cadence
        script = script
            .replace(/\bmakes\s+(\d+)-foot\s+three\s+point\s+jumper\b/gi, 'drills a $1-foot three-pointer')
            .replace(/\bmakes\s+three\s+point\s+jumper\b/gi, 'drills the three-pointer')
            .replace(/\bmakes\s+(\d+)-foot\s+two\s+point\s+shot\b/gi, 'hits the $1-foot jumper')
            .replace(/\b(\d+)-foot\b/gi, '$1-foot')
            .replace(/\bthree\s+point\s+jumper\b/gi, 'three-pointer')
            .replace(/\b3-pt\b|\b3pt\b/gi, 'three-point')
            .replace(/\bmakes\s+(?:a\s+)?(?:driving\s+)?dunk\b/gi, 'throws down the dunk')
            .replace(/\bmakes\s+(?:a\s+)?driving\s+layup\b/gi, 'scores the driving layup')
            .replace(/\bfree\s+throw\b/gi, 'free throw')
            .replace(/\b(?:personal|shooting)\s+foul\b/gi, 'foul');

        // Convert trailing "(J. Green assists)" into ", assisted by Green"
        script = script.replace(/\s*\(\s*([A-Z][A-Za-z'.-]+)\s+assists?\s*\)\.?/gi, ', assisted by $1!');
        script = script.replace(/\s*\(\s*([A-Z][A-Za-z'.-]+)\s+steals?\s*\)\.?/gi, ', stolen by $1!');

        if (info.defenderEvent?.kind === 'BLOCK' && !/blocked by/i.test(script)) {
            const blockerLast = info.defenderEvent.name.replace(/^[A-Z]\.\s*/g, '');
            script = `${script.replace(/\.$/, '')}. Blocked by ${blockerLast}!`;
        } else if (info.defenderEvent?.kind === 'STEAL' && !/stolen by/i.test(script)) {
            const stealerLast = info.defenderEvent.name.replace(/^[A-Z]\.\s*/g, '');
            script = `${script.replace(/\.$/, '')}. Stolen by ${stealerLast}!`;
        }

        script = script.replace(/\s{2,}/g, ' ').trim();
        if (script && !/[.!?]$/.test(script)) script += info.isMake ? '!' : '.';
        return script;
    }

    function ordinalDownWord(d) {
        const map = { '1': 'First', '2': 'Second', '3': 'Third', '4': 'Fourth' };
        return map[String(d)] || `${d}th`;
    }

    /**
     * Format terse football, basketball, or hockey play-by-play text into natural broadcast commentary.
     */
    function formatPlayForSpeech(gameState) {
        const st = normalizeGameState(gameState);
        if (st.sportType === 'basketball') {
            return formatBasketballPlayForSpeech(st);
        }
        if (st.sportType === 'hockey') {
            return formatHockeyPlayForSpeech(st);
        }
        const rawText = String(st.lastPlay?.text || '').trim();
        if (!rawText) return '';

        const playInfo = parsePlayDirectionAndType(st.lastPlay, st.attackDir);

        // Team expansion lookup: prefer explicit gameState location/name, then NFL city map
        const awayName = st.away.location || st.away.name || NFL_CITY_NAMES[st.away.abbr] || st.away.abbr;
        const homeName = st.home.location || st.home.name || NFL_CITY_NAMES[st.home.abbr] || st.home.abbr;

        const expandAbbrs = (s) => {
            let out = s;
            if (st.away.abbr && awayName !== st.away.abbr) {
                const reAway = new RegExp(`\\b${st.away.abbr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g');
                out = out.replace(reAway, awayName);
            }
            if (st.home.abbr && homeName !== st.home.abbr) {
                const reHome = new RegExp(`\\b${st.home.abbr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g');
                out = out.replace(reHome, homeName);
            }
            return out;
        };

        // Optional Down & Distance lead-in
        let downPrefix = '';
        const dd = String(st.downDistance || '').trim();
        const ddMatch = dd.match(/^(\d)(?:ST|ND|RD|TH)\s*&\s*(\d+|GOAL)$/i);
        if (ddMatch) {
            const ord = ordinalDownWord(ddMatch[1]);
            const distWord = /goal/i.test(ddMatch[2]) ? 'goal' : ddMatch[2];
            downPrefix = `${ord} and ${distWord}. `;
        }

        let script = rawText;

        // Clean formation parentheticals cleanly at start
        script = script
            .replace(/^\(No Huddle,\s*Shotgun\)\s*/i, 'No huddle out of the shotgun, ')
            .replace(/^\(Shotgun\)\s*/i, 'Out of the shotgun, ')
            .replace(/^\(Pistol\)\s*/i, 'Out of the pistol, ')
            .replace(/^\(No Huddle\)\s*/i, 'No huddle, ')
            .replace(/^\((?:Punt|Field Goal)\s+formation\)\s*/i, '');

        // Convert trailing tackler parenthetical "(A. Booker)" / "(T. Hopper; J. Bullard)" into natural speech
        const trailingTackler = extractTacklerName(rawText);
        script = script.replace(/\s*\(([^)]+)\)\.?\s*$/, (full, inner) => {
            const cleanedInner = inner.trim();
            if (/^\s*[A-Z]{2,5}\s+\d+\s*[-–]\s*[A-Z]{2,5}\s+\d+\s*$/i.test(cleanedInner)) {
                return '.';
            }
            if (trailingTackler) {
                const cleanLast = trailingTackler.replace(/^[A-Z]\.\s*/g, '');
                return `, tackled by ${cleanLast}.`;
            }
            return '.';
        });

        // Strip score paren anywhere else in text
        script = script.replace(/\s*\(\s*[A-Z]{2,5}\s+\d+\s*[-–]\s*[A-Z]{2,5}\s+\d+\s*\)/g, '');

        // Clean abbreviated player names: "J.Jacobs" / "J. Jacobs" / "R.Odunze" -> "Jacobs" / "Odunze"
        script = script.replace(/\b[A-Z]\.\s*([A-Z][A-Za-z'-]+)/g, '$1');

        // Clean football shorthand & negative yardage
        script = script
            .replace(/\bpushed ob\b/gi, 'pushed out of bounds')
            .replace(/\bran ob\b/gi, 'ran out of bounds')
            .replace(/\bob at\b/gi, 'out of bounds at')
            .replace(/\bfor -(\d+)\s*(?:yds?|yards?)\b/gi, 'for a loss of $1 yards')
            .replace(/\bfor no gain\b/gi, 'for no gain')
            .replace(/\byds\b/gi, 'yards')
            .replace(/\byd\b/gi, 'yard');

        // Expand team abbreviations (e.g. GB 24 -> Green Bay 24)
        script = expandAbbrs(script);
        script = script.replace(/\s{2,}/g, ' ').trim();
        if (script && !/[.!?]$/.test(script)) script += '.';

        // Append hype ending on big plays if not already emphasized
        const lowerScript = script.toLowerCase();
        if (playInfo.isTouchdown && !/touchdown!/.test(lowerScript)) {
            script = `${script.replace(/,?\s*touchdown\.?$/i, '')} Touchdown!`.trim();
        } else if (playInfo.badge === 'INTERCEPTION' && !/intercepted!/.test(lowerScript)) {
            script += ' Intercepted!';
        } else if (playInfo.isSack && !/sacked!/.test(lowerScript)) {
            script += ' Sacked!';
        } else if (/\b1st down\b|\bfirst down\b/i.test(rawText) && !/first down!/.test(lowerScript)) {
            script += ' First down!';
        }

        return `${downPrefix}${script}`.replace(/\s{2,}/g, ' ').trim();
    }

    /**
     * Rank browser SpeechSynthesis voices to pick the most natural English broadcaster voice.
     */
    function pickPreferredBroadcastVoice(voices) {
        if (!Array.isArray(voices) || voices.length === 0) return null;
        const scoreVoice = (v) => {
            const name = String(v?.name || '').toLowerCase();
            const lang = String(v?.lang || '').toLowerCase();
            if (!lang.startsWith('en')) return -100;
            let score = 0;
            if (lang === 'en-us' || lang === 'en_us') score += 20;
            if (name.includes('microsoft') && name.includes('online') && name.includes('natural')) score += 60;
            else if (name.includes('google us english')) score += 50;
            else if (name.includes('natural')) score += 40;
            else if (name.includes('samantha') || name.includes('alex') || name.includes('daniel')) score += 30;
            if (v?.default) score += 5;
            return score;
        };
        let best = null;
        let bestScore = -999;
        voices.forEach((v) => {
            const sc = scoreVoice(v);
            if (sc > bestScore) {
                bestScore = sc;
                best = v;
            }
        });
        return bestScore >= 0 ? best : null;
    }

    // =========================================================================
    // 2. THREE.JS PROCEDURAL STADIUM ENGINE (LAZY-LOADED ONLY ON MOUNT)
    // =========================================================================

    let threePromise = null;
    let loadedThreeModule = null;
    function loadThreeModule() {
        if (!threePromise) {
            threePromise = import(THREE_CDN_URL).then((mod) => {
                loadedThreeModule = mod;
                return mod;
            });
        }
        return threePromise;
    }

    let activeSession = null;

    function createRoundedRectShape(THREE, width, depth, radius = 3) {
        const hw = width * 0.5;
        const hd = depth * 0.5;
        const r = Math.max(0.2, Math.min(radius, hw * 0.45, hd * 0.45));
        const shape = new THREE.Shape();
        shape.moveTo(-hw + r, -hd);
        shape.lineTo(hw - r, -hd);
        shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
        shape.lineTo(hw, hd - r);
        shape.quadraticCurveTo(hw, hd, hw - r, hd);
        shape.lineTo(-hw + r, hd);
        shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
        shape.lineTo(-hw, -hd + r);
        shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
        return shape;
    }

    function createVolumetricBeamTexture(THREE) {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');
        const W = canvas.width;
        const H = canvas.height;
        const img = ctx.createImageData(W, H);
        const data = img.data;
        for (let y = 0; y < H; y++) {
            const v = y / (H - 1); // 0 = top apex, 1 = bottom splash
            const topFade = Math.min(1, v / 0.18);
            const botFade = Math.pow(Math.max(0, 1 - v), 0.72);
            const vAlpha = Math.sin(topFade * Math.PI * 0.5) * botFade;
            for (let x = 0; x < W; x++) {
                const u = x / (W - 1);
                // Soft lateral falloff around cylinder/cone wrap
                const edgeFade = Math.pow(Math.sin(u * Math.PI), 0.75);
                const alpha = clampNum(vAlpha * (0.45 + 0.55 * edgeFade), 0, 1);
                const idx = (y * W + x) * 4;
                data[idx] = 255;
                data[idx + 1] = 255;
                data[idx + 2] = 255;
                data[idx + 3] = Math.round(alpha * 255);
            }
        }
        ctx.putImageData(img, 0, 0);
        const tex = new THREE.CanvasTexture(canvas);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        return tex;
    }

    function createUnderSlabGlowTexture(THREE, glowHex1, glowHex2, isLightMode) {
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');
        const W = canvas.width;
        const H = canvas.height;

        const [r1, g1, b1] = hexRgbTuple(glowHex1);
        const [r2, g2, b2] = hexRgbTuple(glowHex2);

        const gradLeft = ctx.createRadialGradient(W * 0.34, H * 0.5, 16, W * 0.34, H * 0.5, W * 0.44);
        gradLeft.addColorStop(0, `rgba(${r1}, ${g1}, ${b1}, ${isLightMode ? 0.24 : 0.46})`);
        gradLeft.addColorStop(0.55, `rgba(${r1}, ${g1}, ${b1}, ${isLightMode ? 0.09 : 0.18})`);
        gradLeft.addColorStop(1, `rgba(${r1}, ${g1}, ${b1}, 0)`);
        ctx.fillStyle = gradLeft;
        ctx.fillRect(0, 0, W, H);

        const gradRight = ctx.createRadialGradient(W * 0.66, H * 0.5, 16, W * 0.66, H * 0.5, W * 0.44);
        gradRight.addColorStop(0, `rgba(${r2}, ${g2}, ${b2}, ${isLightMode ? 0.22 : 0.42})`);
        gradRight.addColorStop(0.55, `rgba(${r2}, ${g2}, ${b2}, ${isLightMode ? 0.08 : 0.16})`);
        gradRight.addColorStop(1, `rgba(${r2}, ${g2}, ${b2}, 0)`);
        ctx.fillStyle = gradRight;
        ctx.fillRect(0, 0, W, H);

        // Crisp dark drop shadow directly beneath slab core so it visibly floats
        const shadowGrad = ctx.createRadialGradient(W * 0.5, H * 0.5, 18, W * 0.5, H * 0.5, W * 0.36);
        shadowGrad.addColorStop(0, `rgba(2, 6, 23, ${isLightMode ? 0.38 : 0.88})`);
        shadowGrad.addColorStop(0.65, `rgba(2, 6, 23, ${isLightMode ? 0.16 : 0.48})`);
        shadowGrad.addColorStop(1, 'rgba(2, 6, 23, 0)');
        ctx.fillStyle = shadowGrad;
        ctx.fillRect(0, 0, W, H);

        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
    }

    function createStudioFloorTexture(THREE, glowHex1, glowHex2, isLightMode) {
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');
        const W = canvas.width;
        const H = canvas.height;

        const baseOuter = isLightMode ? '#dbe4ef' : '#020617';
        const centerSheen = isLightMode ? '#f8fafc' : '#0d182b';
        ctx.fillStyle = baseOuter;
        ctx.fillRect(0, 0, W, H);

        const floorGrad = ctx.createRadialGradient(W * 0.5, H * 0.5, 18, W * 0.5, H * 0.5, W * 0.48);
        floorGrad.addColorStop(0, centerSheen);
        floorGrad.addColorStop(0.5, isLightMode ? '#e6eef7' : '#070f1e');
        floorGrad.addColorStop(1, baseOuter);
        ctx.fillStyle = floorGrad;
        ctx.fillRect(0, 0, W, H);

        // Subtle studio floor architectural rings
        ctx.strokeStyle = isLightMode ? 'rgba(15, 23, 42, 0.06)' : 'rgba(148, 163, 184, 0.08)';
        ctx.lineWidth = 1.5;
        [0.18, 0.28, 0.38].forEach((r) => {
            ctx.beginPath();
            ctx.arc(W * 0.5, H * 0.5, W * r, 0, Math.PI * 2);
            ctx.stroke();
        });

        // Subtle dual team-color specular bounce wash across center studio floor
        const [r1, g1, b1] = hexRgbTuple(glowHex1);
        const [r2, g2, b2] = hexRgbTuple(glowHex2);
        const wash1 = ctx.createRadialGradient(W * 0.4, H * 0.5, 10, W * 0.4, H * 0.5, W * 0.26);
        wash1.addColorStop(0, `rgba(${r1}, ${g1}, ${b1}, ${isLightMode ? 0.14 : 0.22})`);
        wash1.addColorStop(1, `rgba(${r1}, ${g1}, ${b1}, 0)`);
        ctx.fillStyle = wash1;
        ctx.fillRect(0, 0, W, H);

        const wash2 = ctx.createRadialGradient(W * 0.6, H * 0.5, 10, W * 0.6, H * 0.5, W * 0.26);
        wash2.addColorStop(0, `rgba(${r2}, ${g2}, ${b2}, ${isLightMode ? 0.12 : 0.20})`);
        wash2.addColorStop(1, `rgba(${r2}, ${g2}, ${b2}, 0)`);
        ctx.fillStyle = wash2;
        ctx.fillRect(0, 0, W, H);

        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
    }

    /**
     * Build the luxury Studio Diorama architectural plinth, specular floor plane,
     * under-slab drop glow, and dual volumetric team spotlight beams.
     */
    function buildStudioDioramaStage(scene, width, depth, homeColors = {}, isLightMode = false, stageOpts = {}) {
        const THREE = stageOpts.THREE || loadedThreeModule;
        const registry = stageOpts.registry || activeSession?.disposables || [];
        if (!THREE || !scene) return null;

        const awayColors = stageOpts.awayColors || {};
        const resolveDualGlow = (hc, ac) => {
            const c1 = getStudioGlowColor(hc?.rawColor || hc?.color, hc?.rawAltColor || hc?.altColor, '#06b6d4');
            const secondaryCandidate = ac?.rawColor || ac?.color || hc?.rawAltColor || hc?.altColor;
            let c2 = getStudioGlowColor(secondaryCandidate, ac?.rawAltColor || ac?.altColor || hc?.rawAltColor, '#f59e0b');
            if (c2 === c1) {
                c2 = getStudioGlowColor(hc?.rawAltColor || hc?.altColor, '#f59e0b', '#06b6d4');
            }
            return { c1, c2 };
        };

        let { c1: glowHex1, c2: glowHex2 } = resolveDualGlow(homeColors, awayColors);
        let curLight = Boolean(isLightMode);

        const stageGroup = new THREE.Group();
        const slabW = width + 4.4;
        const slabD = depth + 4.4;
        const cornerR = width >= 122 ? 17.5 : 3.2;

        // 1. Beveled Floating Tabletop Plinth (top sits flush beneath y = 0 playing surface)
        const plinthShape = createRoundedRectShape(THREE, slabW, slabD, cornerR);
        const plinthGeo = trackDisposable(registry, new THREE.ExtrudeGeometry(plinthShape, {
            depth: 2.7,
            bevelEnabled: true,
            bevelThickness: 0.78,
            bevelSize: 1.15,
            bevelSegments: 3,
            curveSegments: 16
        }));
        const plinthMat = trackDisposable(registry, new THREE.MeshStandardMaterial({
            color: curLight ? 0x1e293b : 0x0b1220,
            roughness: 0.62,
            metalness: 0.34
        }));
        const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
        plinthMesh.rotation.x = Math.PI / 2;
        plinthMesh.position.y = -0.82;
        stageGroup.add(plinthMesh);

        // Metallic + emissive beveled edge collar wrapping the slab shoulder
        const rimShape = createRoundedRectShape(THREE, slabW + 2.55, slabD + 2.55, cornerR + 0.9);
        const rimGeo = trackDisposable(registry, new THREE.ExtrudeGeometry(rimShape, {
            depth: 0.24,
            bevelEnabled: true,
            bevelThickness: 0.09,
            bevelSize: 0.14,
            bevelSegments: 2,
            curveSegments: 16
        }));
        const rimMat = trackDisposable(registry, new THREE.MeshStandardMaterial({
            color: 0x475569,
            emissive: new THREE.Color(glowHex1),
            emissiveIntensity: curLight ? 0.22 : 0.45,
            roughness: 0.24,
            metalness: 0.86
        }));
        const rimMesh = new THREE.Mesh(rimGeo, rimMat);
        rimMesh.rotation.x = Math.PI / 2;
        rimMesh.position.y = -0.14;
        stageGroup.add(rimMesh);

        // 2. Specular Studio Floor Plane (subtle matte reflection catching slab bounce)
        const floorGeo = trackDisposable(registry, new THREE.PlaneGeometry(width + 260, depth + 240));
        let floorTex = trackDisposable(registry, createStudioFloorTexture(THREE, glowHex1, glowHex2, curLight));
        const floorMat = trackDisposable(registry, new THREE.MeshStandardMaterial({
            map: floorTex,
            roughness: curLight ? 0.34 : 0.20,
            metalness: curLight ? 0.18 : 0.52
        }));
        const floorMesh = new THREE.Mesh(floorGeo, floorMat);
        floorMesh.rotation.x = -Math.PI / 2;
        floorMesh.position.y = -6.95;
        stageGroup.add(floorMesh);

        // Under-Slab Drop Glow & Contact Shadow
        const dropGeo = trackDisposable(registry, new THREE.PlaneGeometry(slabW + 46, slabD + 44));
        let dropTex = trackDisposable(registry, createUnderSlabGlowTexture(THREE, glowHex1, glowHex2, curLight));
        const dropMat = trackDisposable(registry, new THREE.MeshBasicMaterial({
            map: dropTex,
            transparent: true,
            depthWrite: false,
            opacity: 1
        }));
        const dropMesh = new THREE.Mesh(dropGeo, dropMat);
        dropMesh.rotation.x = -Math.PI / 2;
        dropMesh.position.y = -6.88;
        stageGroup.add(dropMesh);

        // 3. Dual Volumetric Team Spotlight Beams + Center Overhead Key Cone
        const beamTex = trackDisposable(registry, createVolumetricBeamTexture(THREE));
        const beamH = 54;
        const beamGeo = trackDisposable(registry, new THREE.ConeGeometry(Math.max(width, depth) * 0.26, beamH, 32, 1, true));
        // Shift cone so local origin sits at the spotlight head (apex) and +0..-beamH aims down -Y
        beamGeo.translate(0, -beamH * 0.5, 0);

        const makeBeam = (pos, aim, colorHex, opacityDark, opacityLight, scaleXZ = 1) => {
            const mat = trackDisposable(registry, new THREE.MeshBasicMaterial({
                map: beamTex,
                color: new THREE.Color(colorHex),
                transparent: true,
                opacity: curLight ? opacityLight : opacityDark,
                blending: curLight ? THREE.NormalBlending : THREE.AdditiveBlending,
                depthWrite: false,
                side: THREE.DoubleSide
            }));
            const mesh = new THREE.Mesh(beamGeo, mat);
            mesh.position.set(pos[0], pos[1], pos[2]);
            mesh.scale.set(scaleXZ, 1, scaleXZ);
            // Orient -Y cone axis smoothly toward aim target
            const dirVec = new THREE.Vector3(aim[0] - pos[0], aim[1] - pos[1], aim[2] - pos[2]).normalize();
            mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dirVec);
            stageGroup.add(mesh);
            return { mesh, mat, opacityDark, opacityLight };
        };

        const beamLeft = makeBeam(
            [-width * 0.28, 36, -depth * 0.48],
            [-width * 0.14, 0, 2],
            glowHex1,
            0.22,
            0.09,
            1.0
        );
        const beamRight = makeBeam(
            [width * 0.28, 36, -depth * 0.48],
            [width * 0.14, 0, 2],
            glowHex2,
            0.20,
            0.08,
            1.0
        );
        const beamCenter = makeBeam(
            [0, 44, -depth * 0.30],
            [0, 0, 0],
            '#e0f2fe',
            0.09,
            0.04,
            1.2
        );

        // Matching Bounce PointLights so playing surface & specular floor catch team light
        const homeBounce = new THREE.PointLight(glowHex1, curLight ? 1.15 : 2.1, 150, 1.5);
        homeBounce.position.set(-width * 0.22, 16, -depth * 0.2);
        stageGroup.add(homeBounce);

        const altBounce = new THREE.PointLight(glowHex2, curLight ? 1.05 : 1.9, 150, 1.5);
        altBounce.position.set(width * 0.22, 16, -depth * 0.2);
        stageGroup.add(altBounce);

        const underBounce = new THREE.PointLight(glowHex1, curLight ? 0.45 : 1.25, 110, 1.6);
        underBounce.position.set(0, -4.4, 0);
        stageGroup.add(underBounce);

        scene.add(stageGroup);

        const syncTextures = () => {
            floorTex = trackDisposable(registry, createStudioFloorTexture(THREE, glowHex1, glowHex2, curLight));
            floorMat.map = floorTex;
            floorMat.roughness = curLight ? 0.34 : 0.20;
            floorMat.metalness = curLight ? 0.18 : 0.52;
            floorMat.needsUpdate = true;

            dropTex = trackDisposable(registry, createUnderSlabGlowTexture(THREE, glowHex1, glowHex2, curLight));
            dropMat.map = dropTex;
            dropMat.needsUpdate = true;
        };

        return {
            group: stageGroup,
            floorMesh,
            plinthMesh,
            rimMesh,
            beams: [beamLeft, beamRight, beamCenter],
            updateColors(nextHomeColors = {}, nextAwayColors = {}) {
                const resolved = resolveDualGlow(nextHomeColors, nextAwayColors);
                if (resolved.c1 === glowHex1 && resolved.c2 === glowHex2) return;
                glowHex1 = resolved.c1;
                glowHex2 = resolved.c2;
                rimMat.emissive.set(glowHex1);
                beamLeft.mat.color.set(glowHex1);
                beamRight.mat.color.set(glowHex2);
                homeBounce.color.set(glowHex1);
                altBounce.color.set(glowHex2);
                underBounce.color.set(glowHex1);
                syncTextures();
            },
            applyTheme(nextIsLight) {
                curLight = Boolean(nextIsLight);
                plinthMat.color.setHex(curLight ? 0x1e293b : 0x0b1220);
                rimMat.emissiveIntensity = curLight ? 0.22 : 0.45;
                [beamLeft, beamRight, beamCenter].forEach((b) => {
                    b.mat.opacity = curLight ? b.opacityLight : b.opacityDark;
                    b.mat.blending = curLight ? THREE.NormalBlending : THREE.AdditiveBlending;
                    b.mat.needsUpdate = true;
                });
                homeBounce.intensity = curLight ? 1.15 : 2.1;
                altBounce.intensity = curLight ? 1.05 : 1.9;
                underBounce.intensity = curLight ? 0.45 : 1.25;
                syncTextures();
            }
        };
    }

    function stadiumRingPoint(theta, rx, rz, exp = 4.2) {
        const c = Math.cos(theta);
        const s = Math.sin(theta);
        const absC = Math.pow(Math.abs(c), 2 / exp);
        const absS = Math.pow(Math.abs(s), 2 / exp);
        return {
            x: (c >= 0 ? 1 : -1) * absC * rx,
            z: (s >= 0 ? 1 : -1) * absS * rz
        };
    }

    function createStadiumTierGeometry(THREE, rxInner, rzInner, yInner, rxOuter, rzOuter, yOuter, segments = 96, uTile = 10) {
        const positions = [];
        const uvs = [];
        const indices = [];

        for (let i = 0; i <= segments; i++) {
            const frac = i / segments;
            const theta = frac * Math.PI * 2;
            const pIn = stadiumRingPoint(theta, rxInner, rzInner);
            const pOut = stadiumRingPoint(theta, rxOuter, rzOuter);

            positions.push(pIn.x, yInner, pIn.z);
            uvs.push(frac * uTile, 0);

            positions.push(pOut.x, yOuter, pOut.z);
            uvs.push(frac * uTile, 1);
        }

        for (let i = 0; i < segments; i++) {
            const a = i * 2;
            const b = a + 1;
            const c = a + 2;
            const d = a + 3;
            indices.push(a, c, b);
            indices.push(b, c, d);
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        return geo;
    }

    function drawProceduralCrestEmblem(ctx, x, y, radius, primaryHex, altHex, abbrText) {
        const paintFill = getStudioSurfacePaintColor(primaryHex, altHex, '#1d4ed8');
        const accentHex = getStudioGlowColor(altHex, primaryHex, '#f8fafc');
        ctx.save();
        ctx.translate(x, y);

        // Outer ambient rim ring
        ctx.fillStyle = paintFill;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = Math.max(4, radius * 0.09);
        ctx.strokeStyle = accentHex;
        ctx.stroke();

        // Geometric shield inner crest
        const s = radius * 0.72;
        ctx.fillStyle = 'rgba(2, 6, 23, 0.84)';
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.86, -s * 0.45);
        ctx.lineTo(s * 0.74, s * 0.35);
        ctx.lineTo(0, s * 0.98);
        ctx.lineTo(-s * 0.74, s * 0.35);
        ctx.lineTo(-s * 0.86, -s * 0.45);
        ctx.closePath();
        ctx.fill();
        ctx.lineWidth = Math.max(2.5, radius * 0.05);
        ctx.strokeStyle = 'rgba(255,255,255,0.88)';
        ctx.stroke();

        // Team monogram
        ctx.fillStyle = '#ffffff';
        ctx.font = `900 ${Math.round(radius * 0.56)}px "Oswald", "Impact", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(abbrText || 'TEAM').slice(0, 4), 0, radius * 0.03);
        ctx.restore();
    }

    function createFieldCanvasTexture(THREE, gameState, maxAniso = 8) {
        const canvas = document.createElement('canvas');
        canvas.width = 2048;
        canvas.height = 1024;
        const ctx = canvas.getContext('2d');
        const W = canvas.width;
        const H = canvas.height;

        // Crisp white outer sideline apron + bench zones framing the turf
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, W, 24);
        ctx.fillRect(0, H - 24, W, 24);

        const padY = 26;
        const turfH = H - padY * 2;
        const ezW = W / 12;
        const fieldW = W - ezW * 2;

        // Alternating rich mowed grass stripes
        const numStripes = 24;
        const stripeW = W / numStripes;
        for (let i = 0; i < numStripes; i++) {
            ctx.fillStyle = i % 2 === 0 ? '#124c28' : '#195f34';
            ctx.fillRect(i * stripeW, padY, stripeW + 1, turfH);
        }

        // Subtle deterministic turf micro-grain & broadcast light sheen
        for (let i = 0; i < 4200; i++) {
            const gx = ((i * 263 + 17) % (W - 8)) + 4;
            const gy = padY + ((i * 157 + 31) % (turfH - 8)) + 4;
            ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.032)' : 'rgba(2,6,23,0.05)';
            ctx.fillRect(gx, gy, 3, 2);
        }
        const turfSheen = ctx.createRadialGradient(W * 0.5, H * 0.5, 40, W * 0.5, H * 0.5, W * 0.48);
        turfSheen.addColorStop(0, 'rgba(255,255,255,0.09)');
        turfSheen.addColorStop(1, 'rgba(2,6,23,0.16)');
        ctx.fillStyle = turfSheen;
        ctx.fillRect(0, padY, W, turfH);

        const awayWord = String(gameState.away.name || gameState.away.location || gameState.away.abbr || 'AWAY').toUpperCase().slice(0, 14);
        const homeWord = String(gameState.home.name || gameState.home.location || gameState.home.abbr || 'HOME').toUpperCase().slice(0, 14);

        const paintEndzone = (startX, endX, primaryHex, altHex, labelText, rotRad) => {
            const paintColor = getStudioSurfacePaintColor(primaryHex, altHex, '#1e3a8a');
            const trimColor = getStudioGlowColor(altHex, primaryHex, '#f8fafc');
            ctx.save();
            ctx.fillStyle = paintColor;
            ctx.fillRect(startX, padY, endX - startX, turfH);

            ctx.beginPath();
            ctx.rect(startX, padY, endX - startX, turfH);
            ctx.clip();
            ctx.globalAlpha = 0.18;
            ctx.fillStyle = trimColor;
            for (let s = startX - turfH; s < endX + turfH; s += 42) {
                ctx.beginPath();
                ctx.moveTo(s, padY);
                ctx.lineTo(s + 18, padY);
                ctx.lineTo(s - turfH + 18, padY + turfH);
                ctx.lineTo(s - turfH, padY + turfH);
                ctx.closePath();
                ctx.fill();
            }

            ctx.globalAlpha = 0.94;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 8;
            ctx.strokeRect(startX + 8, padY + 8, (endX - startX) - 16, turfH - 16);

            ctx.translate((startX + endX) * 0.5, H * 0.5);
            ctx.rotate(rotRad);
            const fontSize = labelText.length > 8 ? 78 : (labelText.length > 5 ? 92 : 108);
            ctx.font = `900 ${fontSize}px "Oswald", "Impact", sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineWidth = 10;
            ctx.strokeStyle = trimColor;
            ctx.strokeText(labelText, 0, 0);
            ctx.fillStyle = '#ffffff';
            ctx.fillText(labelText, 0, 0);
            ctx.restore();
        };

        paintEndzone(0, ezW, gameState.away.rawColor || gameState.away.color, gameState.away.rawAltColor || gameState.away.altColor, awayWord, -Math.PI / 2);
        paintEndzone(W - ezW, W, gameState.home.rawColor || gameState.home.color, gameState.home.rawAltColor || gameState.home.altColor, homeWord, Math.PI / 2);

        // Crisp white outer turf perimeter
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 12;
        ctx.strokeRect(4, padY, W - 8, turfH);

        for (let yd = 0; yd <= 100; yd += 5) {
            const x = ezW + (yd / 100) * fieldW;
            const isGoal = yd === 0 || yd === 100;
            const isMid = yd === 50;
            ctx.strokeStyle = isGoal ? '#ffffff' : (isMid ? 'rgba(255,255,255,0.96)' : 'rgba(255,255,255,0.82)');
            ctx.lineWidth = isGoal ? 9 : (isMid ? 5.5 : 3.2);
            ctx.beginPath();
            ctx.moveTo(x, padY + 4);
            ctx.lineTo(x, H - padY - 4);
            ctx.stroke();
        }

        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 2.4;
        const isNcaafField = gameState?.leagueKey === 'ncaaf';
        const topHashY = H * (isNcaafField ? 0.30 : 0.39);
        const botHashY = H * (isNcaafField ? 0.70 : 0.61);
        for (let yd = 1; yd < 100; yd++) {
            if (yd % 5 === 0) continue;
            const x = ezW + (yd / 100) * fieldW;
            ctx.beginPath();
            ctx.moveTo(x, padY + 8);
            ctx.lineTo(x, padY + 24);
            ctx.moveTo(x, H - padY - 24);
            ctx.lineTo(x, H - padY - 8);
            ctx.moveTo(x, topHashY - 8);
            ctx.lineTo(x, topHashY + 8);
            ctx.moveTo(x, botHashY - 8);
            ctx.lineTo(x, botHashY + 8);
            ctx.stroke();
        }

        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.font = '900 46px "Oswald", "Arial Black", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let yd = 10; yd <= 90; yd += 10) {
            const label = yd <= 50 ? String(yd) : String(100 - yd);
            const x = ezW + (yd / 100) * fieldW;
            ctx.fillText(label, x, H * 0.835);
            if (yd !== 50) {
                const triDir = yd < 50 ? -1 : 1;
                const tx = x + triDir * 36;
                ctx.beginPath();
                ctx.moveTo(tx + triDir * 8, H * 0.835);
                ctx.lineTo(tx - triDir * 4, H * 0.835 - 8);
                ctx.lineTo(tx - triDir * 4, H * 0.835 + 8);
                ctx.closePath();
                ctx.fill();
            }
            ctx.save();
            ctx.translate(x, H * 0.165);
            ctx.rotate(Math.PI);
            ctx.fillText(label, 0, 0);
            ctx.restore();
        }
        ctx.restore();

        drawProceduralCrestEmblem(
            ctx,
            W * 0.5,
            H * 0.5,
            76,
            gameState.home.rawColor || gameState.home.color,
            gameState.home.rawAltColor || gameState.home.altColor,
            gameState.home.abbr
        );

        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.max(4, Math.min(16, Number(maxAniso) || 8));
        return tex;
    }

    function createBasketballCourtCanvasTexture(THREE, gameState, maxAniso = 8) {
        const canvas = document.createElement('canvas');
        canvas.width = 2048;
        canvas.height = 1024;
        const ctx = canvas.getContext('2d');
        const W = canvas.width;
        const H = canvas.height;

        const homePaint = getStudioSurfacePaintColor(
            gameState.home.rawColor || gameState.home.color,
            gameState.home.rawAltColor || gameState.home.altColor,
            '#1e3a8a'
        );
        const homeTrim = getStudioGlowColor(
            gameState.home.rawAltColor || gameState.home.altColor,
            gameState.home.rawColor || gameState.home.color,
            '#facc15'
        );

        // Rich home-team colored outer arena apron
        ctx.fillStyle = homePaint;
        ctx.fillRect(0, 0, W, H);
        const apronVignette = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.25, W * 0.5, H * 0.5, W * 0.62);
        apronVignette.addColorStop(0, 'rgba(2, 6, 23, 0.14)');
        apronVignette.addColorStop(1, 'rgba(2, 6, 23, 0.45)');
        ctx.fillStyle = apronVignette;
        ctx.fillRect(0, 0, W, H);

        // Outer apron trim border
        ctx.strokeStyle = homeTrim;
        ctx.lineWidth = 6;
        ctx.strokeRect(10, 10, W - 20, H - 20);

        const padX = Math.round(W * 0.056); // ~94 ft inside
        const padY = Math.round(H * 0.072); // ~50 ft inside
        const cw = W - padX * 2;
        const ch = H - padY * 2;
        const pxPerFtX = cw / 94;
        const pxPerFtY = ch / 50;

        // Realistic maple hardwood planks (or classic Boston Celtic parquet when home.abbr === 'BOS')
        ctx.save();
        ctx.beginPath();
        ctx.rect(padX, padY, cw, ch);
        ctx.clip();

        const isBostonParquet = String(gameState.home.abbr || '').toUpperCase() === 'BOS';
        if (isBostonParquet) {
            const tileSize = 48;
            const tones = ['#d7a96f', '#c9975b', '#ddb37a', '#be8b4e'];
            for (let ty = padY, r = 0; ty < padY + ch; ty += tileSize, r++) {
                for (let tx = padX, c = 0; tx < padX + cw; tx += tileSize, c++) {
                    const horizontal = (r + c) % 2 === 0;
                    const slat = tileSize / 5;
                    for (let k = 0; k < 5; k++) {
                        ctx.fillStyle = tones[(r + c + k) % tones.length];
                        if (horizontal) {
                            ctx.fillRect(tx, ty + k * slat, tileSize + 0.5, slat + 0.5);
                        } else {
                            ctx.fillRect(tx + k * slat, ty, slat + 0.5, tileSize + 0.5);
                        }
                    }
                    ctx.strokeStyle = 'rgba(72, 42, 14, 0.22)';
                    ctx.lineWidth = 1;
                    ctx.strokeRect(tx, ty, tileSize, tileSize);
                }
            }
        } else {
            const plankH = 14;
            for (let y = padY, row = 0; y < padY + ch; y += plankH, row++) {
                const shade = row % 3 === 0 ? '#cfa166' : (row % 3 === 1 ? '#c59458' : '#d6a96f');
                ctx.fillStyle = shade;
                ctx.fillRect(padX, y, cw, plankH + 1);
                ctx.fillStyle = 'rgba(92, 54, 18, 0.16)';
                ctx.fillRect(padX, y + plankH - 1.5, cw, 1.5);
            }
            // Subtle board plank vertical seams
            ctx.fillStyle = 'rgba(92, 54, 18, 0.12)';
            for (let row = 0, y = padY; y < padY + ch; row++, y += plankH) {
                for (let sx = padX + ((row * 137) % 180); sx < padX + cw; sx += 180) {
                    ctx.fillRect(sx, y, 1.5, plankH);
                }
            }
        }

        // Faint glossy lacquer spotlight reflection across midcourt
        const sheen = ctx.createRadialGradient(W * 0.5, H * 0.5, 40, W * 0.5, H * 0.5, cw * 0.56);
        sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
        sheen.addColorStop(0.5, 'rgba(255,255,255,0.06)');
        sheen.addColorStop(1, 'rgba(0,0,0,0.10)');
        ctx.fillStyle = sheen;
        ctx.fillRect(padX, padY, cw, ch);
        ctx.restore();

        // Team-colored paint keys (19 ft deep x 16 ft wide) with gold/white key lines & altColor inner trim
        const keyW = 19 * pxPerFtX;
        const keyH = 16 * pxPerFtY;
        const keyTop = H * 0.5 - keyH * 0.5;
        [padX, padX + cw - keyW].forEach((kx) => {
            ctx.fillStyle = homePaint;
            ctx.globalAlpha = 0.90;
            ctx.fillRect(kx, keyTop, keyW, keyH);
            ctx.globalAlpha = 1;
            ctx.strokeStyle = homeTrim;
            ctx.lineWidth = 3;
            ctx.strokeRect(kx + 6, keyTop + 6, keyW - 12, keyH - 12);
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 4;
            ctx.strokeRect(kx, keyTop, keyW, keyH);
        });

        // Bold baseline & sideline studio apron typography
        const cityLabel = String(gameState.home.location || gameState.home.abbr || 'HOME').toUpperCase().slice(0, 14);
        const mascotLabel = String(gameState.home.name || gameState.home.abbr || 'ARENA').toUpperCase().slice(0, 14);
        ctx.save();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.font = '900 42px "Oswald", "Montserrat", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.save();
        ctx.translate(padX * 0.5, H * 0.5);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText(cityLabel, 0, 0);
        ctx.restore();
        ctx.save();
        ctx.translate(W - padX * 0.5, H * 0.5);
        ctx.rotate(Math.PI / 2);
        ctx.fillText(mascotLabel, 0, 0);
        ctx.restore();

        // Crisp sideline banner text
        const sidelineText = `${cityLabel} ${mascotLabel}`.trim().slice(0, 26);
        ctx.font = '800 24px "Space Mono", monospace';
        ctx.fillStyle = 'rgba(248, 250, 252, 0.78)';
        ctx.fillText(sidelineText, W * 0.5, H - padY * 0.5);
        ctx.restore();

        // Outer border & half-court line
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 6;
        ctx.strokeRect(padX, padY, cw, ch);
        ctx.beginPath();
        ctx.moveTo(W * 0.5, padY);
        ctx.lineTo(W * 0.5, padY + ch);
        ctx.stroke();

        // Free throw circles & restricted area arcs
        const ftRadius = 6 * pxPerFtY;
        [padX + keyW, padX + cw - keyW].forEach((ftX, i) => {
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(ftX, H * 0.5, ftRadius, 0, Math.PI * 2);
            ctx.stroke();

            const hoopX = i === 0 ? (padX + 5.25 * pxPerFtX) : (padX + cw - 5.25 * pxPerFtX);
            ctx.beginPath();
            ctx.arc(hoopX, H * 0.5, 4 * pxPerFtY, i === 0 ? -Math.PI / 2 : Math.PI / 2, i === 0 ? Math.PI / 2 : -Math.PI / 2);
            ctx.stroke();
        });

        // 3-point arcs (23.75 ft NBA / 22.15 ft NCAAB & WNBA)
        const isCollegeOrWnba = gameState?.leagueKey === 'ncaab' || gameState?.leagueKey === 'wnba';
        const threeR = (isCollegeOrWnba ? 22.15 : 23.75) * pxPerFtX;
        const cornerOffset = (isCollegeOrWnba ? 21.6 : 22.0) * pxPerFtY;
        const leftHoopPx = padX + 5.25 * pxPerFtX;
        const rightHoopPx = padX + cw - 5.25 * pxPerFtX;

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4.5;
        const lDy = cornerOffset;
        const lDx = Math.sqrt(Math.max(10, threeR * threeR - lDy * lDy));
        const lAng = Math.asin(Math.min(0.99, lDy / threeR));
        ctx.beginPath();
        ctx.moveTo(padX, H * 0.5 - lDy);
        ctx.lineTo(leftHoopPx + lDx, H * 0.5 - lDy);
        ctx.arc(leftHoopPx, H * 0.5, threeR, -lAng, lAng);
        ctx.lineTo(padX, H * 0.5 + lDy);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(padX + cw, H * 0.5 - lDy);
        ctx.lineTo(rightHoopPx - lDx, H * 0.5 - lDy);
        ctx.arc(rightHoopPx, H * 0.5, threeR, Math.PI - lAng, Math.PI + lAng);
        ctx.lineTo(padX + cw, H * 0.5 + lDy);
        ctx.stroke();

        // Sharp procedural center-court crest
        drawProceduralCrestEmblem(
            ctx,
            W * 0.5,
            H * 0.5,
            68,
            gameState.home.rawColor || gameState.home.color,
            gameState.home.rawAltColor || gameState.home.altColor,
            gameState.home.abbr
        );

        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.max(4, Math.min(16, Number(maxAniso) || 8));
        return tex;
    }

    function createBasketballHoopsGroup(THREE, registry, homeColor = '#1d4ed8', homeAltColor = '#f8fafc') {
        const hoops = [];
        const padPaint = getStudioSurfacePaintColor(homeColor, homeAltColor, '#1d4ed8');
        const poleMat = trackDisposable(registry, new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.36, metalness: 0.72 }));
        const padMat = trackDisposable(registry, new THREE.MeshStandardMaterial({
            color: new THREE.Color(padPaint),
            roughness: 0.45,
            metalness: 0.18
        }));
        const glassMat = trackDisposable(registry, new THREE.MeshBasicMaterial({
            color: 0xe0f2fe,
            transparent: true,
            opacity: 0.30,
            side: THREE.DoubleSide
        }));
        const frameMat = trackDisposable(registry, new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
        const rimMat = trackDisposable(registry, new THREE.MeshStandardMaterial({
            color: 0xf97316,
            emissive: 0xea580c,
            emissiveIntensity: 0.48,
            roughness: 0.28,
            metalness: 0.52
        }));
        const netMat = trackDisposable(registry, new THREE.MeshBasicMaterial({
            color: 0xf8fafc,
            wireframe: true,
            transparent: true,
            opacity: 0.88
        }));

        const baseGeo = trackDisposable(registry, new THREE.BoxGeometry(1.75, 1.55, 1.85));
        const postGeo = trackDisposable(registry, new THREE.CylinderGeometry(0.24, 0.28, 5.2, 12));
        const armGeo = trackDisposable(registry, new THREE.BoxGeometry(7.2, 0.32, 0.32));
        const boardGeo = trackDisposable(registry, new THREE.BoxGeometry(0.14, 2.35, 3.85));
        const rimGeo = trackDisposable(registry, new THREE.TorusGeometry(0.48, 0.065, 10, 24));
        const netGeo = trackDisposable(registry, new THREE.CylinderGeometry(0.44, 0.24, 0.78, 10, 2, true));
        const edgeVGeo = trackDisposable(registry, new THREE.BoxGeometry(0.18, 2.4, 0.08));
        const edgeHGeo = trackDisposable(registry, new THREE.BoxGeometry(0.18, 0.08, 3.9));

        [-1, 1].forEach((dir) => {
            const grp = new THREE.Group();
            const baseX = dir * 49.4;
            const hoopX = dir * 41.75;

            const base = new THREE.Mesh(baseGeo, padMat);
            base.position.set(baseX, 0.78, 0);
            grp.add(base);

            const post = new THREE.Mesh(postGeo, poleMat);
            post.position.set(baseX, 2.6, 0);
            grp.add(post);

            const arm = new THREE.Mesh(armGeo, poleMat);
            arm.position.set(dir * 45.8, 5.05, 0);
            grp.add(arm);

            const boardX = dir * 42.65;
            const board = new THREE.Mesh(boardGeo, glassMat);
            board.position.set(boardX, 5.15, 0);
            grp.add(board);

            // Backboard outer frame trim
            const bLeft = new THREE.Mesh(edgeVGeo, frameMat);
            bLeft.position.set(boardX, 5.15, -1.92);
            grp.add(bLeft);
            const bRight = new THREE.Mesh(edgeVGeo, frameMat);
            bRight.position.set(boardX, 5.15, 1.92);
            grp.add(bRight);
            const bTop = new THREE.Mesh(edgeHGeo, frameMat);
            bTop.position.set(boardX, 6.32, 0);
            grp.add(bTop);
            const bBot = new THREE.Mesh(edgeHGeo, frameMat);
            bBot.position.set(boardX, 3.98, 0);
            grp.add(bBot);

            // Shooter's square outline bars on backboard
            const sqTop = new THREE.Mesh(trackDisposable(registry, new THREE.BoxGeometry(0.18, 0.08, 1.2)), frameMat);
            sqTop.position.set(boardX, 5.28, 0);
            grp.add(sqTop);
            const sqBot = new THREE.Mesh(trackDisposable(registry, new THREE.BoxGeometry(0.18, 0.08, 1.2)), frameMat);
            sqBot.position.set(boardX, 4.42, 0);
            grp.add(sqBot);

            const rim = new THREE.Mesh(rimGeo, rimMat);
            rim.rotation.x = Math.PI / 2;
            rim.position.set(hoopX, 4.35, 0);
            grp.add(rim);

            const net = new THREE.Mesh(netGeo, netMat);
            net.position.set(hoopX, 3.94, 0);
            grp.add(net);

            const swishGeo = trackDisposable(registry, new THREE.RingGeometry(0.55, 1.15, 24));
            const swishMat = trackDisposable(registry, new THREE.MeshBasicMaterial({
                color: 0x39ff14,
                transparent: true,
                opacity: 0,
                side: THREE.DoubleSide,
                depthWrite: false
            }));
            const swishRing = new THREE.Mesh(swishGeo, swishMat);
            swishRing.rotation.x = -Math.PI / 2;
            swishRing.position.set(hoopX, 4.36, 0);
            swishRing.visible = false;
            grp.add(swishRing);

            hoops.push({ dir, group: grp, net, swishRing, swishMat, padMat });
        });

        return hoops;
    }

    function createHockeyRinkCanvasTexture(THREE, gameState, maxAniso = 8) {
        const canvas = document.createElement('canvas');
        canvas.width = 2048;
        canvas.height = 1024;
        const ctx = canvas.getContext('2d');
        const W = canvas.width;
        const H = canvas.height;
        const marginX = 48;
        const marginY = 48;
        const rW = W - marginX * 2;
        const rH = H - marginY * 2;
        const cornerR = (28 / 200) * rW;

        const drawRoundedRinkPath = (x, y, w, h, r) => {
            ctx.beginPath();
            ctx.moveTo(x + r, y);
            ctx.lineTo(x + w - r, y);
            ctx.quadraticCurveTo(x + w, y, x + w, y + r);
            ctx.lineTo(x + w, y + h - r);
            ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
            ctx.lineTo(x + r, y + h);
            ctx.quadraticCurveTo(x, y + h, x, y + h - r);
            ctx.lineTo(x, y + r);
            ctx.quadraticCurveTo(x, y, x + r, y);
            ctx.closePath();
        };

        // Dark architectural apron outside rounded corners
        ctx.fillStyle = '#070d19';
        ctx.fillRect(0, 0, W, H);

        ctx.save();
        drawRoundedRinkPath(marginX, marginY, rW, rH, cornerR);
        ctx.clip();

        // Glossy frosted ice sheet
        const iceGrad = ctx.createRadialGradient(W * 0.5, H * 0.5, 90, W * 0.5, H * 0.5, W * 0.55);
        iceGrad.addColorStop(0, '#f4fbff');
        iceGrad.addColorStop(0.55, '#e2f3fe');
        iceGrad.addColorStop(1, '#c3e8fc');
        ctx.fillStyle = iceGrad;
        ctx.fillRect(marginX, marginY, rW, rH);

        // Subtle skate-scuff specular sheen arcs
        ctx.strokeStyle = 'rgba(255,255,255,0.48)';
        ctx.lineWidth = 1.6;
        for (let s = 0; s < 65; s++) {
            const sx = marginX + ((s * 173) % rW);
            const sy = marginY + ((s * 97) % rH);
            const sr = 24 + (s % 5) * 14;
            ctx.beginPath();
            ctx.arc(sx, sy, sr, (s % 4) * 0.6, (s % 4) * 0.6 + 1.15);
            ctx.stroke();
        }

        const toPxX = (ftX) => marginX + ((ftX + 100) / 200) * rW;
        const toPxY = (ftY) => marginY + ((ftY + 42.5) / 85) * rH;
        const pxPerFtX = rW / 200;

        // Goal lines (±89 ft)
        [-89, 89].forEach((gx) => {
            ctx.strokeStyle = '#dc2626';
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.moveTo(toPxX(gx), marginY);
            ctx.lineTo(toPxX(gx), H - marginY);
            ctx.stroke();
        });

        // Two blue lines (±25 ft)
        [-25, 25].forEach((bx) => {
            ctx.fillStyle = '#1d4ed8';
            ctx.fillRect(toPxX(bx) - 10, marginY, 20, rH);
        });

        // Red center line (x = 0) with crisp white dash pattern
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(toPxX(0) - 9, marginY, 18, rH);
        ctx.fillStyle = '#f8fafc';
        for (let y = marginY + 18; y < H - marginY - 18; y += 52) {
            ctx.fillRect(toPxX(0) - 4, y, 8, 22);
        }

        // Center-ice team badge + faceoff circle (15 ft radius)
        const cRadius = 15 * pxPerFtX;
        drawProceduralCrestEmblem(
            ctx,
            W * 0.5,
            H * 0.5,
            cRadius * 0.72,
            gameState.home.rawColor || gameState.home.color,
            gameState.home.rawAltColor || gameState.home.altColor,
            gameState.home.abbr
        );
        ctx.save();
        ctx.translate(W * 0.5, H * 0.5);
        ctx.strokeStyle = '#1d4ed8';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(0, 0, cRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // 4 End-zone faceoff circles
        const zoneCircles = [[-69, -22], [-69, 22], [69, -22], [69, 22]];
        zoneCircles.forEach(([fx, fy]) => {
            const cx = toPxX(fx);
            const cy = toPxY(fy);
            ctx.strokeStyle = '#dc2626';
            ctx.lineWidth = 4.5;
            ctx.beginPath();
            ctx.arc(cx, cy, cRadius, 0, Math.PI * 2);
            ctx.stroke();

            [-14, 14].forEach((hx) => {
                ctx.beginPath();
                ctx.moveTo(cx + hx, cy - cRadius - 14);
                ctx.lineTo(cx + hx, cy - cRadius);
                ctx.moveTo(cx + hx, cy + cRadius);
                ctx.lineTo(cx + hx, cy + cRadius + 14);
                ctx.stroke();
            });

            ctx.fillStyle = '#dc2626';
            ctx.beginPath();
            ctx.arc(cx, cy, 10, 0, Math.PI * 2);
            ctx.fill();
        });

        // 4 Neutral-zone dots
        [[-20, -22], [-20, 22], [20, -22], [20, 22]].forEach(([dx, dy]) => {
            ctx.fillStyle = '#dc2626';
            ctx.beginPath();
            ctx.arc(toPxX(dx), toPxY(dy), 9, 0, Math.PI * 2);
            ctx.fill();
        });

        // Behind-the-net goalie trapezoids
        [[-100, -89], [100, 89]].forEach(([bx, gx]) => {
            ctx.strokeStyle = '#dc2626';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(toPxX(gx), toPxY(-11));
            ctx.lineTo(toPxX(bx), toPxY(-14));
            ctx.moveTo(toPxX(gx), toPxY(11));
            ctx.lineTo(toPxX(bx), toPxY(14));
            ctx.stroke();
        });

        // Light-blue half-circle goal creases
        [[-89, 1], [89, -1]].forEach(([gx, dir]) => {
            const cx = toPxX(gx);
            const cy = toPxY(0);
            const cr = 6 * pxPerFtX;
            ctx.fillStyle = 'rgba(56,189,248,0.52)';
            ctx.strokeStyle = '#dc2626';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(cx, cy, cr, dir > 0 ? -Math.PI / 2 : Math.PI / 2, dir > 0 ? Math.PI / 2 : -Math.PI / 2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        });

        ctx.restore();

        // Crisp yellow kickplate outline
        drawRoundedRinkPath(marginX, marginY, rW, rH, cornerR);
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 10;
        ctx.stroke();

        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.max(4, Math.min(16, Number(maxAniso) || 8));
        return tex;
    }

    function createHockeyBoardsAndGlass(THREE, registry, isLight = false, glowHex = '#06b6d4') {
        const group = new THREE.Group();
        const halfW = 60;
        const halfH = 25.5;
        const cornerR = 16.8;
        const innerW = halfW - cornerR;
        const innerH = halfH - cornerR;

        const pts = [];
        const arcSegs = 12;
        const corners = [
            { cx: innerW, cz: -innerH, a0: -Math.PI / 2, a1: 0 },
            { cx: innerW, cz: innerH, a0: 0, a1: Math.PI / 2 },
            { cx: -innerW, cz: innerH, a0: Math.PI / 2, a1: Math.PI },
            { cx: -innerW, cz: -innerH, a0: Math.PI, a1: Math.PI * 1.5 }
        ];
        corners.forEach((c) => {
            for (let s = 0; s <= arcSegs; s++) {
                const a = c.a0 + (s / arcSegs) * (c.a1 - c.a0);
                pts.push({ x: c.cx + Math.cos(a) * cornerR, z: c.cz + Math.sin(a) * cornerR });
            }
        });

        const boardMat = trackDisposable(registry, new THREE.MeshStandardMaterial({
            color: isLight ? 0xf8fafc : 0xe2e8f0,
            roughness: 0.42,
            metalness: 0.1,
            side: THREE.DoubleSide
        }));
        const kickMat = trackDisposable(registry, new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide }));
        // Glowing team-colored LED/neon top dasher rim
        const neonRimMat = trackDisposable(registry, new THREE.MeshStandardMaterial({
            color: new THREE.Color(glowHex),
            emissive: new THREE.Color(glowHex),
            emissiveIntensity: isLight ? 0.55 : 0.95,
            roughness: 0.2,
            metalness: 0.4,
            side: THREE.DoubleSide
        }));
        const glassFarMat = trackDisposable(registry, new THREE.MeshBasicMaterial({
            color: 0xe0f2fe,
            transparent: true,
            opacity: isLight ? 0.18 : 0.22,
            side: THREE.DoubleSide,
            depthWrite: false
        }));
        const glassNearMat = trackDisposable(registry, new THREE.MeshBasicMaterial({
            color: 0xe0f2fe,
            transparent: true,
            opacity: 0.06,
            side: THREE.DoubleSide,
            depthWrite: false
        }));

        for (let i = 0; i < pts.length; i++) {
            const p0 = pts[i];
            const p1 = pts[(i + 1) % pts.length];
            const dx = p1.x - p0.x;
            const dz = p1.z - p0.z;
            const segLen = Math.hypot(dx, dz);
            if (segLen < 0.05) continue;

            const mx = (p0.x + p1.x) * 0.5;
            const mz = (p0.z + p1.z) * 0.5;
            const yaw = -Math.atan2(dz, dx);

            // Far-rail player bench cutouts (away/home bench bays recessed behind top straightaway)
            const isFarBenchCutout = mz < -24.5 && ((mx > -34 && mx < -10) || (mx > 10 && mx < 34));

            const boardSeg = new THREE.Mesh(
                trackDisposable(registry, new THREE.BoxGeometry(segLen + 0.1, isFarBenchCutout ? 2.55 : 3.2, 0.35)),
                boardMat
            );
            boardSeg.position.set(mx, isFarBenchCutout ? 1.38 : 1.7, mz);
            boardSeg.rotation.y = yaw;
            group.add(boardSeg);

            const kickSeg = new THREE.Mesh(trackDisposable(registry, new THREE.BoxGeometry(segLen + 0.1, 0.42, 0.42)), kickMat);
            kickSeg.position.set(mx, 0.22, mz);
            kickSeg.rotation.y = yaw;
            group.add(kickSeg);

            const railSeg = new THREE.Mesh(trackDisposable(registry, new THREE.BoxGeometry(segLen + 0.1, 0.22, 0.46)), neonRimMat);
            railSeg.position.set(mx, isFarBenchCutout ? 2.72 : 3.32, mz);
            railSeg.rotation.y = yaw;
            group.add(railSeg);

            if (!isFarBenchCutout) {
                const isNearCamSide = mz > 8;
                const glassSeg = new THREE.Mesh(
                    trackDisposable(registry, new THREE.BoxGeometry(segLen + 0.05, isNearCamSide ? 2.6 : 4.2, 0.1)),
                    isNearCamSide ? glassNearMat : glassFarMat
                );
                glassSeg.position.set(mx, isNearCamSide ? 4.65 : 5.45, mz);
                glassSeg.rotation.y = yaw;
                group.add(glassSeg);
            }
        }

        // Recessed far player bench alcoves + matte bench seats
        const benchWallMat = trackDisposable(registry, new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 }));
        const benchSeatMat = trackDisposable(registry, new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 }));
        [-22, 22].forEach((bx) => {
            const backWall = new THREE.Mesh(trackDisposable(registry, new THREE.BoxGeometry(22.5, 2.5, 0.25)), benchWallMat);
            backWall.position.set(bx, 1.25, -27.4);
            group.add(backWall);
            const seat = new THREE.Mesh(trackDisposable(registry, new THREE.BoxGeometry(21.5, 0.65, 1.4)), benchSeatMat);
            seat.position.set(bx, 0.55, -26.5);
            group.add(seat);
        });

        return { group, neonRimMat, boardMat };
    }

    function createHockeyNetsGroup(THREE, registry) {
        const nets = [];
        const postMat = trackDisposable(registry, new THREE.MeshStandardMaterial({
            color: 0xef4444,
            emissive: 0x991b1b,
            emissiveIntensity: 0.35,
            roughness: 0.35,
            metalness: 0.45
        }));
        const meshMat = trackDisposable(registry, new THREE.MeshBasicMaterial({
            color: 0xf8fafc,
            wireframe: true,
            transparent: true,
            opacity: 0.78
        }));

        const postGeo = trackDisposable(registry, new THREE.CylinderGeometry(0.11, 0.11, 2.35, 10));
        const crossGeo = trackDisposable(registry, new THREE.CylinderGeometry(0.11, 0.11, 3.8, 10));
        const netBackGeo = trackDisposable(registry, new THREE.BoxGeometry(1.75, 2.3, 3.65));

        [-1, 1].forEach((dir) => {
            const grp = new THREE.Group();
            const goalX = dir * 53.4;

            const leftPost = new THREE.Mesh(postGeo, postMat);
            leftPost.position.set(goalX, 1.18, -1.85);
            grp.add(leftPost);

            const rightPost = new THREE.Mesh(postGeo, postMat);
            rightPost.position.set(goalX, 1.18, 1.85);
            grp.add(rightPost);

            const crossbar = new THREE.Mesh(crossGeo, postMat);
            crossbar.rotation.x = Math.PI / 2;
            crossbar.position.set(goalX, 2.34, 0);
            grp.add(crossbar);

            const netMesh = new THREE.Mesh(netBackGeo, meshMat);
            netMesh.position.set(goalX + dir * 0.92, 1.16, 0);
            grp.add(netMesh);

            // Red goal lamp behind net + glow halo
            const lampMat = trackDisposable(registry, new THREE.MeshBasicMaterial({ color: 0x450a0a }));
            const lampMesh = new THREE.Mesh(trackDisposable(registry, new THREE.SphereGeometry(0.48, 14, 12)), lampMat);
            lampMesh.position.set(goalX + dir * 2.9, 2.4, 0);
            grp.add(lampMesh);

            const lampHaloMat = trackDisposable(registry, new THREE.MeshBasicMaterial({
                color: 0xef4444,
                transparent: true,
                opacity: 0,
                depthWrite: false
            }));
            const lampHalo = new THREE.Mesh(trackDisposable(registry, new THREE.SphereGeometry(1.65, 14, 12)), lampHaloMat);
            lampHalo.position.set(goalX + dir * 2.9, 2.4, 0);
            lampHalo.visible = false;
            grp.add(lampHalo);

            nets.push({ dir, group: grp, netMesh, lampMesh, lampMat, lampHalo, lampHaloMat });
        });

        return nets;
    }

    function createCrowdCanvasTexture(THREE, awayColor, homeColor) {
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#0a111f';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = '#131d31';
        for (let y = 0; y < canvas.height; y += 8) {
            ctx.fillRect(0, y, canvas.width, 3);
        }

        const palette = [homeColor, awayColor, '#f8fafc', '#38bdf8', '#f59e0b', '#64748b', '#475569'];
        for (let y = 3; y < canvas.height; y += 6) {
            for (let x = 2; x < canvas.width; x += 5) {
                if (x % 128 < 6) continue;
                const idx = (x * 17 + y * 31) % palette.length;
                ctx.fillStyle = palette[idx];
                ctx.globalAlpha = idx >= 5 ? 0.55 : 0.9;
                ctx.fillRect(x, y, 3, 3.5);
            }
        }
        ctx.globalAlpha = 1;
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        return tex;
    }

    function createRibbonBoardTexture(THREE, gameState) {
        const canvas = document.createElement('canvas');
        canvas.width = 1024;
        canvas.height = 64;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#040914';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = '#06b6d4';
        ctx.fillRect(0, 2, canvas.width, 4);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(0, canvas.height - 6, canvas.width, 4);

        ctx.font = '900 26px "Space Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const segments = [
            `${gameState.away.abbr} @ ${gameState.home.abbr}`,
            gameState.sportType === 'basketball'
                ? 'TERMINAL MATRIX // 3D ARENA'
                : (gameState.sportType === 'hockey' ? 'TERMINAL MATRIX // 3D ICE' : 'TERMINAL MATRIX // 3D STADIUM'),
            `${gameState.home.abbr} ${gameState.home.score} - ${gameState.away.score} ${gameState.away.abbr}`,
            'LIVE TELEMETRY ACTIVE'
        ];
        const segW = canvas.width / segments.length;
        segments.forEach((txt, i) => {
            ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#38bdf8';
            ctx.fillText(txt, segW * (i + 0.5), canvas.height * 0.5);
        });

        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        return tex;
    }

    function trackDisposable(registry, obj) {
        if (obj) registry.push(obj);
        return obj;
    }

    /**
     * Build a sleek limb-free tactical 3D player pawn (helmet + facemask + padded torso + shadow/base ring).
     * Supports optional isGoalie wider pad silhouette for NHL hockey creases.
     * Local facing direction is +Z (+rotation.x tilts forward toward +Z).
     */
    function createTacticalPlayerFactory(THREE, registry, sharedGeo) {
        return function makePlayer(jerseyHex, helmetHex, _pantsHex, trimHex, opts = {}) {
            const isGoalie = Boolean(opts?.isGoalie);
            const root = new THREE.Group();

            const matShadow = trackDisposable(registry, new THREE.MeshBasicMaterial({
                color: 0x020617,
                transparent: true,
                opacity: 0.48,
                depthWrite: false
            }));
            const shadow = new THREE.Mesh(sharedGeo.shadowDisc, matShadow);
            shadow.rotation.x = -Math.PI / 2;
            shadow.position.y = 0.03;
            if (isGoalie) shadow.scale.set(1.25, 1.15, 1);
            root.add(shadow);

            const ringColorHex = new THREE.Color(jerseyHex || '#38bdf8').getHex();
            const matBaseRing = trackDisposable(registry, new THREE.MeshBasicMaterial({
                color: ringColorHex,
                transparent: true,
                opacity: 0.72,
                side: THREE.DoubleSide,
                depthWrite: false
            }));
            const baseRing = new THREE.Mesh(sharedGeo.baseRing, matBaseRing);
            baseRing.rotation.x = -Math.PI / 2;
            baseRing.position.y = 0.05;
            if (isGoalie) baseRing.scale.set(1.22, 1.22, 1);
            root.add(baseRing);

            const bodyGroup = new THREE.Group();
            root.add(bodyGroup);

            const matJersey = trackDisposable(registry, new THREE.MeshStandardMaterial({
                color: jerseyHex,
                roughness: 0.36,
                metalness: 0.18
            }));
            const matHelmet = trackDisposable(registry, new THREE.MeshStandardMaterial({
                color: helmetHex,
                roughness: 0.22,
                metalness: 0.6
            }));
            const matTrim = trackDisposable(registry, new THREE.MeshStandardMaterial({
                color: trimHex || '#0f172a',
                roughness: 0.38,
                metalness: 0.38
            }));

            // Padded Capsule Torso + Shoulder Pads (wider stance silhouette for goalies)
            const torso = new THREE.Mesh(sharedGeo.torso, matJersey);
            torso.position.y = 0.90;
            torso.scale.set(isGoalie ? 1.48 : 1.22, 1.0, isGoalie ? 1.22 : 1.02);
            bodyGroup.add(torso);

            const pads = new THREE.Mesh(sharedGeo.pads, matJersey);
            pads.position.y = 1.54;
            if (isGoalie) pads.scale.set(1.36, 1.18, 1.15);
            bodyGroup.add(pads);

            // Helmet + Facemask Bar (protruding along +Z)
            const helmet = new THREE.Mesh(sharedGeo.helmet, matHelmet);
            helmet.position.y = 2.12;
            bodyGroup.add(helmet);

            const facemask = new THREE.Mesh(sharedGeo.facemask, matTrim);
            facemask.position.set(0, 2.06, 0.33);
            bodyGroup.add(facemask);

            root.userData.pawn = {
                bodyGroup,
                baseRing,
                baseRingMat: matBaseRing,
                defaultRingHex: ringColorHex,
                currentYaw: 0
            };

            return root;
        };
    }

    function applyTacticalPlayerPose(playerGroup, poseName, speed, nowMs, seedOffset) {
        const pawn = playerGroup?.userData?.pawn;
        if (!pawn || !pawn.bodyGroup) return;

        const tSec = (nowMs || 0) * 0.001 + seedOffset;
        let bodyY = 0;
        let tiltX = 0;
        let ringScale = 1.0;
        let ringOpacity = 0.72;
        let ringHex = pawn.defaultRingHex;

        if (poseName === 'threePoint') {
            bodyY = -0.16;
            tiltX = 0.32;
        } else if (poseName === 'trenchBlock') {
            const clash = Math.sin(tSec * 12);
            bodyY = -0.06 + Math.abs(clash) * 0.05;
            tiltX = 0.26 + clash * 0.06;
        } else if (poseName === 'sprint') {
            const sprintNorm = clampNum((speed || 2.5) / 3.8, 0.25, 1.0);
            const stridePulse = Math.abs(Math.sin(tSec * (sprintNorm * 14)));
            bodyY = stridePulse * 0.06;
            tiltX = 0.10 + sprintNorm * 0.18;
        } else if (poseName === 'qbThrow') {
            const throwT = clampNum(speed || 0.5, 0, 1);
            tiltX = throwT < 0.45
                ? -0.12
                : lerpNum(-0.12, 0.16, (throwT - 0.45) / 0.55);
            bodyY = 0.04;
        } else if (poseName === 'catchPose') {
            bodyY = 0.14;
            tiltX = -0.05;
            ringScale = 1.16;
            ringOpacity = 0.88;
        } else if (poseName === 'tackleLunge') {
            const hopCycle = Math.sin(clampNum((tSec % 0.65) / 0.65, 0, 1) * Math.PI);
            bodyY = hopCycle * 0.24;
            tiltX = 0.40;
            ringScale = 1.32 + hopCycle * 0.35;
            ringOpacity = 0.96;
            ringHex = 0xf97316;
        } else if (poseName === 'tdCelebrate') {
            const jump = Math.abs(Math.sin(tSec * 6.5));
            bodyY = jump * 0.46;
            tiltX = -0.08;
            ringScale = 1.35 + jump * 0.45;
            ringOpacity = 0.98;
            ringHex = 0xfbbf24;
        } else {
            const breath = Math.sin(tSec * 2.4);
            bodyY = breath * 0.02;
            tiltX = 0.03;
        }

        pawn.bodyGroup.position.y = bodyY;
        pawn.bodyGroup.rotation.x = tiltX;
        if (pawn.baseRing && pawn.baseRingMat) {
            pawn.baseRing.scale.set(ringScale, ringScale, 1);
            pawn.baseRingMat.opacity = ringOpacity;
            if (pawn.baseRingMat.color.getHex() !== ringHex) {
                pawn.baseRingMat.color.setHex(ringHex);
            }
        }
    }

    function createGoalpostGroup(THREE, registry, xPos, padColorHex = '#1d4ed8', padAltHex = '#f8fafc') {
        const group = new THREE.Group();
        const mat = trackDisposable(registry, new THREE.MeshStandardMaterial({
            color: 0xfacc15,
            emissive: 0x854d0e,
            emissiveIntensity: 0.42,
            roughness: 0.24,
            metalness: 0.72
        }));
        const padMat = trackDisposable(registry, new THREE.MeshStandardMaterial({
            color: new THREE.Color(getStudioSurfacePaintColor(padColorHex, padAltHex, '#1e3a8a')),
            roughness: 0.48,
            metalness: 0.16
        }));

        const pad = new THREE.Mesh(trackDisposable(registry, new THREE.CylinderGeometry(0.42, 0.48, 1.45, 14)), padMat);
        pad.position.set(xPos, 0.72, 0);
        group.add(pad);

        const base = new THREE.Mesh(trackDisposable(registry, new THREE.CylinderGeometry(0.18, 0.22, 3.3, 10)), mat);
        base.position.set(xPos, 1.65, 0);
        group.add(base);

        const crossbar = new THREE.Mesh(trackDisposable(registry, new THREE.CylinderGeometry(0.13, 0.13, 6.2, 10)), mat);
        crossbar.rotation.x = Math.PI / 2;
        crossbar.position.set(xPos, 3.3, 0);
        group.add(crossbar);

        const uprightGeo = trackDisposable(registry, new THREE.CylinderGeometry(0.1, 0.1, 8.8, 10));
        const leftUp = new THREE.Mesh(uprightGeo, mat);
        leftUp.position.set(xPos, 7.7, -3.05);
        group.add(leftUp);

        const rightUp = new THREE.Mesh(uprightGeo, mat);
        rightUp.position.set(xPos, 7.7, 3.05);
        group.add(rightUp);

        return group;
    }

    function getThemeColors() {
        const isLight = typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'light';
        return {
            isLight,
            skyHex: isLight ? 0xdbe4ef : 0x020617,
            fogHex: isLight ? 0xdbe4ef : 0x020617,
            bowlHex: isLight ? 0x94a3b8 : 0xffffff,
            ambientIntensity: isLight ? 1.55 : 0.82,
            sunIntensity: isLight ? 1.85 : 1.45,
            rimIntensity: isLight ? 0.60 : 1.10
        };
    }

    function getBadgeStyleClass(playInfo) {
        if (playInfo.isTouchdown) return 'bg-emerald-500/20 border-neon/70 text-neon';
        if (playInfo.isTurnover || playInfo.badge === 'PENALTY') return 'bg-red-500/20 border-red-400/70 text-red-300';
        return 'bg-cyanAccent/20 border-cyanAccent/60 text-cyanAccent';
    }

    function isSpeechSupported() {
        return typeof globalScope !== 'undefined'
            && Boolean(globalScope.speechSynthesis)
            && typeof globalScope.SpeechSynthesisUtterance !== 'undefined';
    }

    function renderLiveCallButtonMarkup(enabled, speaking) {
        if (!isSpeechSupported()) return '';
        const styleStr = enabled
            ? 'background:rgba(6,40,32,0.92); color:#4ade80; border-color:rgba(57,255,20,0.72); box-shadow:0 0 12px rgba(57,255,20,0.3);'
            : 'background:rgba(9,15,26,0.88); color:#94a3b8; border-color:rgba(255,255,255,0.18);';
        const label = enabled ? '&#128266; LIVE CALL' : '&#128263; LIVE CALL';
        const pulseDot = (enabled && speaking)
            ? '<span class="w-1.5 h-1.5 rounded-full bg-neon animate-pulse shrink-0"></span>'
            : '';
        return `
            <button
                type="button"
                id="gamecast-3d-livecall-btn"
                aria-pressed="${enabled ? 'true' : 'false'}"
                style="${styleStr}"
                class="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:border-cyanAccent font-mono text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer shadow-lg"
            >
                ${pulseDot}<span>${label}</span>
            </button>
        `;
    }

    function renderScoreBugHtml(gameState, isLight = false) {
        const awayUpper = escapeHudHtml(gameState.away.abbr);
        const homeUpper = escapeHudHtml(gameState.home.abbr);
        const awayScore = escapeHudHtml(String(gameState.away.score));
        const homeScore = escapeHudHtml(String(gameState.home.score));
        const clockLabelText = (gameState.sportType === 'basketball' || gameState.sportType === 'hockey')
            ? (gameState.periodDisplay || formatPeriodClockLabel(gameState.period, gameState.clock, gameState.sportType, gameState.leagueKey))
            : formatPeriodClockLabel(gameState.period, gameState.clock, gameState.sportType, gameState.leagueKey);
        const clockLabel = escapeHudHtml(clockLabelText);
        const downDistRaw = gameState.sportType === 'basketball'
            ? ''
            : (gameState.sportType === 'hockey'
                ? `SOG ${Number.isFinite(Number(gameState.away?.sog)) ? Number(gameState.away.sog) : 0}-${Number.isFinite(Number(gameState.home?.sog)) ? Number(gameState.home.sog) : 0}`
                : String(gameState.downDistance || '').trim());
        const hasDownDist = Boolean(downDistRaw && downDistRaw.toUpperCase() !== 'LIVE SNAP');
        const clockAndDown = gameState.isRecap
            ? `<span style="color:${isLight ? '#059669' : '#39ff14'};font-weight:900;">${escapeHudHtml(gameState.recapStatusLabel || 'FINAL')}</span> &bull; ${clockLabel}`
            : (hasDownDist ? `${clockLabel} &bull; ${escapeHudHtml(downDistRaw)}` : clockLabel);
        const fullScoreBug = escapeHudHtml(formatScoreBugText(gameState));

        const possHome = gameState.possessionSide === 'home';
        const bgStyle = isLight
            ? 'background:rgba(255,255,255,0.92); color:#0f172a; border-color:rgba(15,23,42,0.16);'
            : 'background:rgba(9,15,26,0.9); color:#f8fafc; border-color:rgba(255,255,255,0.18);';
        const mutedColor = isLight ? '#64748b' : '#94a3b8';
        const dividerBg = isLight ? 'rgba(15,23,42,0.18)' : 'rgba(255,255,255,0.22)';
        const awayTextColor = !possHome ? (isLight ? '#0284c7' : '#22d3ee') : (isLight ? '#0f172a' : '#f8fafc');
        const homeTextColor = possHome ? (isLight ? '#d97706' : '#fbbf24') : (isLight ? '#0f172a' : '#f8fafc');
        const possDot = '<span data-poss-dot="true" title="Possession" class="w-1.5 h-1.5 rounded-full bg-neon animate-pulse shrink-0" style="box-shadow:0 0 8px #39ff14;"></span>';

        return `
            <div id="gamecast-3d-scorebug" title="${fullScoreBug}" style="${bgStyle}" class="pointer-events-auto inline-flex items-center gap-2 px-2.5 py-1 rounded-full backdrop-blur-md border font-mono shadow-xl max-w-full overflow-hidden">
                <div class="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-black tracking-wider leading-none whitespace-nowrap">
                    <span data-team-accent="away" aria-hidden="true" class="w-1 h-3 rounded-full shrink-0" style="background:${escapeHudHtml(gameState.away.color)};"></span>
                    ${!possHome ? possDot : ''}
                    <span style="color:${awayTextColor};">${awayUpper} ${awayScore}</span>
                    <span style="color:${mutedColor};">-</span>
                    <span style="color:${homeTextColor};">${homeScore} ${homeUpper}</span>
                    ${possHome ? possDot : ''}
                    <span data-team-accent="home" aria-hidden="true" class="w-1 h-3 rounded-full shrink-0" style="background:${escapeHudHtml(gameState.home.color)};"></span>
                </div>
                <span data-scorebug-divider="true" aria-hidden="true" class="w-px h-3.5 shrink-0" style="background:${dividerBg};"></span>
                <span id="gamecast-3d-scorebug-clock" style="color:${mutedColor};" class="text-[9px] sm:text-[10px] font-bold tracking-wider leading-none whitespace-nowrap truncate">${clockAndDown}</span>
                <span id="gamecast-3d-scorebug-text" class="sr-only">${fullScoreBug}</span>
            </div>
        `;
    }

    function buildHudAndTickerMarkup(gameState, presetName, uiOpts = {}) {
        const isBasketball = gameState.sportType === 'basketball';
        const isHockey = gameState.sportType === 'hockey';
        const activeAttackDir = gameState.playAttackDir || gameState.attackDir;
        const playInfo = isHockey
            ? parseHockeyPlay(gameState)
            : (isBasketball
                ? parseBasketballPlay(gameState)
                : parsePlayDirectionAndType(gameState.lastPlay, activeAttackDir));
        const badgeColorCls = getBadgeStyleClass(playInfo);
        const targetLabelText = playInfo.targetLabel || 'PLAY';
        const defenderLabelText = (isBasketball || isHockey)
            ? (playInfo.defenderLabel || '')
            : (playInfo.tacklerName ? `TACKLE: ${playInfo.tacklerName}` : '');

        const isLight = uiOpts.isLight !== undefined ? Boolean(uiOpts.isLight) : getThemeColors().isLight;
        const playbookExpanded = uiOpts.playbookExpanded !== undefined ? Boolean(uiOpts.playbookExpanded) : true;
        const liveCallEnabled = Boolean(uiOpts.liveCallEnabled);
        const isSpeaking = Boolean(uiOpts.isSpeaking);

        return {
            hudHtml: `
                <div data-gamecast-3d-hud="true" class="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-3 overflow-hidden">
                    <!-- Top Bar: Slim Broadcast Score Bug (Left) + Orbit Hint (Right) -->
                    <div class="flex items-start justify-between gap-2">
                        <div id="gamecast-3d-scorebug-slot" class="inline-flex min-w-0 max-w-full">
                            ${renderScoreBugHtml(gameState, isLight)}
                        </div>
                        <span style="background:rgba(9,15,26,0.78); color:#cbd5e1; border-color:rgba(255,255,255,0.14);" class="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md backdrop-blur-sm border font-mono text-[9px] uppercase tracking-widest shrink-0">
                            DRAG TO ORBIT
                        </span>
                    </div>

                    <!-- Floating Target Callout Pill (Positioned dynamically in screen space) -->
                    <div id="gamecast-3d-target-callout" class="pointer-events-none absolute hidden flex-col items-center -translate-x-1/2 -translate-y-full z-10">
                        <div style="background:rgba(9,15,26,0.92); color:#f8fafc; border-color:rgba(255,255,255,0.28);" class="px-2.5 py-1 rounded-md border backdrop-blur-md font-mono text-[9px] sm:text-[10px] font-black tracking-wide whitespace-nowrap shadow-[0_4px_16px_rgba(0,0,0,0.65)]">
                            <span id="gamecast-3d-target-label">${escapeHudHtml(targetLabelText)}</span>
                        </div>
                        <div class="w-px h-4 bg-gradient-to-b from-white/80 to-cyanAccent/30"></div>
                    </div>

                    <!-- Secondary Floating Defender / Tackler Callout Pill (Red/Amber at point of contact) -->
                    <div id="gamecast-3d-tackler-callout" class="pointer-events-none absolute hidden flex-col items-center -translate-x-1/2 z-10">
                        <div style="background:rgba(127,29,29,0.92); color:#fef2f2; border-color:rgba(245,158,11,0.75);" class="px-2 py-0.5 rounded-md border backdrop-blur-md font-mono text-[8.5px] sm:text-[9.5px] font-black tracking-wide whitespace-nowrap shadow-[0_4px_14px_rgba(239,68,68,0.4)]">
                            <span id="gamecast-3d-tackler-label">${escapeHudHtml(defenderLabelText)}</span>
                        </div>
                    </div>

                    <!-- Bottom-Right Anchored X's & O's LAST PLAY Playbook / Shot Chart Card (Above CAM Button) -->
                    <div id="gamecast-3d-playbook-slot" class="pointer-events-none absolute right-2.5 sm:right-3 bottom-11 z-20">
                        ${renderPlaybookCardHtml(gameState, playbookExpanded, isLight)}
                    </div>

                    <!-- Bottom Bar: Replay (Left) + Live Call & Camera Preset (Right) -->
                    <div class="flex items-end justify-between gap-2">
                        <button
                            type="button"
                            id="gamecast-3d-replay-btn"
                            style="background:rgba(9,15,26,0.88); color:#f8fafc; border-color:rgba(255,255,255,0.22);"
                            class="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:border-cyanAccent/70 font-mono text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer shadow-lg"
                        >
                            <span>&#8635; REPLAY</span>
                        </button>
                        <div class="flex items-center gap-1.5">
                            <span id="gamecast-3d-livecall-slot" class="inline-flex">${renderLiveCallButtonMarkup(liveCallEnabled, isSpeaking)}</span>
                            <button
                                type="button"
                                id="gamecast-3d-cam-btn"
                                style="background:rgba(9,15,26,0.88); color:#38bdf8; border-color:rgba(6,182,212,0.45);"
                                class="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:border-cyanAccent font-mono text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer shadow-lg"
                            >
                                <span>&#127909; CAM &bull; ${escapeHudHtml(presetName)}</span>
                            </button>
                        </div>
                    </div>
                </div>
            `,
            tickerHtml: `
                <div class="flex items-center gap-2 px-3 py-1.5 mt-2 rounded-lg bg-black/75 border border-white/10 font-mono text-[10px] sm:text-[11px] min-w-0">
                    <span id="gamecast-3d-play-badge" class="px-1.5 py-0.5 rounded border font-black uppercase tracking-wider shrink-0 ${badgeColorCls}">${escapeHudHtml(playInfo.badge)}</span>
                    <span id="gamecast-3d-play-text" class="text-slate-200 truncate">${escapeHudHtml(gameState.chyronText || gameState.lastPlay.text)}</span>
                </div>
            `
        };
    }

    function stopSpeech(session) {
        if (session) {
            session.isSpeaking = false;
        }
        if (isSpeechSupported()) {
            try {
                globalScope.speechSynthesis.cancel();
            } catch (_e) {}
        }
        if (session && !session.disposed) {
            syncLiveCallButton(session);
        }
    }

    function syncLiveCallButton(session) {
        if (!session || session.disposed || !session.containerEl) return;
        const slot = session.containerEl.querySelector('#gamecast-3d-livecall-slot');
        if (!slot) return;
        slot.innerHTML = renderLiveCallButtonMarkup(session.liveCallEnabled, session.isSpeaking);
        const btn = slot.querySelector('#gamecast-3d-livecall-btn');
        if (btn) {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                toggleLiveCall(session);
            });
        }
    }

    function speakPlayForSession(session, forceSpeak = false) {
        if (!session || session.disposed || !session.liveCallEnabled || !isSpeechSupported()) return false;
        const st = session.gameState;
        if (!st?.lastPlay || isNonScrimmagePlay(st.lastPlay, st.sportType)) return false;
        const speechKey = `${st.period}-${st.clock}-${st.lastPlay?.text || ''}`;
        if (!forceSpeak && speechKey === session.lastSpokenPlayKey) {
            return false;
        }
        const script = formatPlayForSpeech(st);
        if (!script) return false;

        session.lastSpokenPlayKey = speechKey;
        try {
            globalScope.speechSynthesis.cancel();
            const utt = new globalScope.SpeechSynthesisUtterance(script);
            const voices = globalScope.speechSynthesis.getVoices ? globalScope.speechSynthesis.getVoices() : [];
            const chosen = pickPreferredBroadcastVoice(voices);
            if (chosen) utt.voice = chosen;
            utt.rate = 1.06;
            utt.pitch = 1.02;
            utt.volume = 1.0;
            utt.onstart = () => {
                if (session.disposed || activeSession !== session) return;
                session.isSpeaking = true;
                syncLiveCallButton(session);
            };
            utt.onend = () => {
                if (session.disposed || activeSession !== session) return;
                session.isSpeaking = false;
                syncLiveCallButton(session);
            };
            utt.onerror = () => {
                if (session.disposed || activeSession !== session) return;
                session.isSpeaking = false;
                syncLiveCallButton(session);
            };
            globalScope.speechSynthesis.speak(utt);
            return true;
        } catch (_e) {
            return false;
        }
    }

    function toggleLiveCall(session) {
        if (!session || session.disposed || !isSpeechSupported()) return;
        session.liveCallEnabled = !session.liveCallEnabled;
        if (session.liveCallEnabled) {
            syncLiveCallButton(session);
            speakPlayForSession(session, true);
        } else {
            stopSpeech(session);
        }
    }

    function refreshPlaybookSlot(session) {
        if (!session || session.disposed || !session.containerEl) return;
        const slot = session.containerEl.querySelector('#gamecast-3d-playbook-slot');
        if (!slot) return;
        const isLight = getThemeColors().isLight;
        slot.innerHTML = renderPlaybookCardHtml(session.gameState, session.playbookExpanded, isLight);

        const toggleBtn = slot.querySelector('#gamecast-3d-playbook-toggle-btn');
        if (toggleBtn) {
            toggleBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                session.playbookExpanded = true;
                refreshPlaybookSlot(session);
            });
        }
        const collapseBtn = slot.querySelector('#gamecast-3d-playbook-collapse-btn');
        if (collapseBtn) {
            collapseBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                session.playbookExpanded = false;
                refreshPlaybookSlot(session);
            });
        }
        const diagram = slot.querySelector('#gamecast-3d-playbook-diagram');
        if (diagram) {
            diagram.addEventListener('click', (e) => {
                e.stopPropagation();
                replay();
            });
        }
    }

    // =========================================================================
    // 3. PUBLIC LIFECYCLE API: mount / update / unmount / replay / cycleCameraPreset
    // =========================================================================

    function disposeSession(session) {
        if (!session) return;
        session.disposed = true;
        cancelRecapExport();
        stopSpeech(session);
        if (session.removeVoicesListener) {
            session.removeVoicesListener();
            session.removeVoicesListener = null;
        }
        if (session.rafId !== null) {
            cancelAnimationFrame(session.rafId);
            session.rafId = null;
        }
        if (session.resizeObserver) {
            session.resizeObserver.disconnect();
            session.resizeObserver = null;
        }
        if (session.themeObserver) {
            session.themeObserver.disconnect();
            session.themeObserver = null;
        }
        if (session.removeWindowResize) {
            session.removeWindowResize();
            session.removeWindowResize = null;
        }
        if (session.removePointerListeners) {
            session.removePointerListeners();
            session.removePointerListeners = null;
        }

        if (Array.isArray(session.disposables)) {
            session.disposables.forEach((item) => {
                try {
                    if (item && typeof item.dispose === 'function') item.dispose();
                } catch (_e) {}
            });
            session.disposables.length = 0;
        }
        ['fieldTexture', 'crowdTexture', 'ribbonTexture', 'airTubeGeo', 'turfTubeGeo'].forEach((k) => {
            if (session[k]) {
                try { session[k].dispose(); } catch (_e) {}
                session[k] = null;
            }
        });
        if (session.renderer) {
            try {
                session.renderer.dispose();
                if (typeof session.renderer.forceContextLoss === 'function') {
                    session.renderer.forceContextLoss();
                }
            } catch (_e) {}
            session.renderer = null;
        }
        if (session.tickerEl && session.tickerEl.parentNode) {
            session.tickerEl.parentNode.removeChild(session.tickerEl);
        }
        if (session.containerEl) {
            session.containerEl.innerHTML = '';
        }
    }

    function unmount() {
        if (activeSession) {
            disposeSession(activeSession);
            activeSession = null;
        } else if (isSpeechSupported()) {
            try { globalScope.speechSynthesis.cancel(); } catch (_e) {}
        }
    }

    async function mount(containerEl, rawGameState) {
        if (!containerEl) return null;

        unmount();

        const gameState = normalizeGameState(rawGameState);
        const isBasketball = gameState.sportType === 'basketball';
        const isHockey = gameState.sportType === 'hockey';
        const viewLabel = isHockey ? '3D Ice Rink' : (isBasketball ? '3D Arena' : '3D Stadium');
        const activePresets = getActivePresetsForState(gameState);
        const mountToken = {};
        const viewportW = containerEl.clientWidth || globalScope.innerWidth || 640;

        containerEl.innerHTML = `
            <div data-gamecast-3d-loader="true" class="absolute inset-0 flex flex-col items-center justify-center bg-[#020617] text-center p-4">
                <div class="w-8 h-8 border-2 border-cyanAccent/30 border-t-cyanAccent rounded-full animate-spin mb-2"></div>
                <span class="font-mono text-[10px] font-bold text-cyanAccent uppercase tracking-widest">Initializing ${viewLabel}...</span>
            </div>
        `;

        const session = {
            token: mountToken,
            containerEl,
            tickerEl: null,
            THREE: null,
            renderer: null,
            scene: null,
            camera: null,
            disposables: [],
            sportType: gameState.sportType,
            presets: activePresets,
            fieldMesh: null,
            fieldTexture: null,
            dioramaStage: null,
            hockeyBoards: null,
            maxAniso: 8,
            hoops: [],
            hockeyNets: [],
            lights: {},
            losGroup: null,
            firstDownGroup: null,
            offenseMeshes: [],
            defenseMeshes: [],
            targetRingMesh: null,
            targetOuterRingMesh: null,
            targetGlowDiscMesh: null,
            impactRingMesh: null,
            footballGroup: null,
            airArcMesh: null,
            airTubeGeo: null,
            turfTrailMesh: null,
            turfTubeGeo: null,
            tdPillarMesh: null,
            tdCorePillarMesh: null,
            tdRingMesh: null,
            rafId: null,
            resizeObserver: null,
            themeObserver: null,
            removeWindowResize: null,
            removePointerListeners: null,
            removeVoicesListener: null,
            disposed: false,
            gameState,
            playbookExpanded: viewportW >= 640,
            liveCallEnabled: false,
            isSpeaking: false,
            lastSpokenPlayKey: '',
            presetIdx: 0,
            orbitYaw: 0,
            orbitPitch: 0,
            userHasOrbited: false,
            isDragging: false,
            dragLastX: 0,
            dragLastY: 0,
            animProgress: 0,
            animStartMs: 0,
            animDurationMs: isBasketball ? 3200 : (isHockey ? 3000 : 3600),
            animParams: null,
            lastPlayKey: '',
            currentCamPos: null,
            currentLookAt: null
        };
        activeSession = session;

        let THREE;
        try {
            THREE = await loadThreeModule();
        } catch (err) {
            if (activeSession === session && !session.disposed) {
                containerEl.innerHTML = `
                    <div class="absolute inset-0 flex flex-col items-center justify-center bg-[#020617] text-center p-4">
                        <span class="font-mono text-xs font-bold text-red-400 uppercase tracking-wider mb-1">${viewLabel} Engine Unavailable</span>
                        <span class="font-mono text-[10px] text-slate-400">Switch back to 2D view to continue live tracking.</span>
                    </div>
                `;
            }
            return null;
        }

        if (activeSession !== session || session.disposed || !containerEl.isConnected) {
            return null;
        }

        session.THREE = THREE;
        const theme = getThemeColors();
        const width = Math.max(containerEl.clientWidth || 640, 300);
        const height = Math.max(containerEl.clientHeight || 360, 169);

        let renderer;
        try {
            renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', alpha: false });
        } catch (webglErr) {
            containerEl.innerHTML = `
                <div class="absolute inset-0 flex flex-col items-center justify-center bg-[#020617] text-center p-4">
                    <span class="font-mono text-xs font-bold text-amber-300 uppercase tracking-wider mb-1">WebGL Context Unavailable</span>
                    <span class="font-mono text-[10px] text-slate-400">Switch back to 2D view for live telemetry.</span>
                </div>
            `;
            activeSession = null;
            return null;
        }

        renderer.setPixelRatio(Math.min(globalScope.devicePixelRatio || 1, 2));
        renderer.setSize(width, height, false);
        renderer.domElement.className = 'block w-full h-full touch-none select-none cursor-grab active:cursor-grabbing';
        renderer.domElement.setAttribute('aria-label', `Interactive ${viewLabel} Gamecast`);
        session.renderer = renderer;

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(theme.skyHex);
        scene.fog = new THREE.FogExp2(theme.fogHex, (isBasketball || isHockey) ? 0.0022 : 0.0026);
        session.scene = scene;

        const camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 480);
        session.camera = camera;

        const ambientLight = new THREE.AmbientLight(0xffffff, theme.ambientIntensity);
        scene.add(ambientLight);

        const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 0.72);
        scene.add(hemiLight);

        const sunLight = new THREE.DirectionalLight(0xf8fafc, theme.sunIntensity);
        sunLight.position.set(22, 74, 34);
        scene.add(sunLight);

        const rimLight = new THREE.DirectionalLight(0x06b6d4, theme.rimIntensity);
        rimLight.position.set(-42, 34, -46);
        scene.add(rimLight);

        session.lights = { ambientLight, sunLight, rimLight, hemiLight };
        const maxAniso = (renderer.capabilities && typeof renderer.capabilities.getMaxAnisotropy === 'function')
            ? Math.max(4, Math.min(16, renderer.capabilities.getMaxAnisotropy()))
            : 8;
        session.maxAniso = maxAniso;

        if (isHockey) {
            // 200 x 85 Proportional NHL Ice Rink Sheet on floating Studio Diorama plinth (126 x 54)
            session.dioramaStage = buildStudioDioramaStage(scene, 126, 54, gameState.home, theme.isLight, {
                THREE,
                registry: session.disposables,
                awayColors: gameState.away
            });

            session.fieldTexture = createHockeyRinkCanvasTexture(THREE, gameState, maxAniso);
            const fieldGeo = trackDisposable(session.disposables, new THREE.PlaneGeometry(126, 54));
            const fieldMat = trackDisposable(session.disposables, new THREE.MeshStandardMaterial({
                map: session.fieldTexture,
                roughness: 0.14,
                metalness: 0.20
            }));
            const fieldMesh = new THREE.Mesh(fieldGeo, fieldMat);
            fieldMesh.rotation.x = -Math.PI / 2;
            scene.add(fieldMesh);
            session.fieldMesh = fieldMesh;

            // Dasher Boards, Yellow Kickplate, Recessed Far Benches, Acrylic Glass & Glowing Team LED Top Rim
            const hockeyGlowHex = getStudioGlowColor(
                gameState.home.rawColor || gameState.home.color,
                gameState.home.rawAltColor || gameState.home.altColor,
                '#06b6d4'
            );
            session.hockeyBoards = createHockeyBoardsAndGlass(THREE, session.disposables, theme.isLight, hockeyGlowHex);
            scene.add(session.hockeyBoards.group);

            // 3D Hockey Goal Nets + Red Goal Lamps
            session.hockeyNets = createHockeyNetsGroup(THREE, session.disposables);
            session.hockeyNets.forEach((n) => scene.add(n.group));
        } else if (isBasketball) {
            // 94 x 50 Hardwood Basketball Court + Team Apron on floating Studio Diorama plinth (105 x 57.5)
            session.dioramaStage = buildStudioDioramaStage(scene, 105, 57.5, gameState.home, theme.isLight, {
                THREE,
                registry: session.disposables,
                awayColors: gameState.away
            });

            session.fieldTexture = createBasketballCourtCanvasTexture(THREE, gameState, maxAniso);
            const fieldGeo = trackDisposable(session.disposables, new THREE.PlaneGeometry(105, 57.5));
            const fieldMat = trackDisposable(session.disposables, new THREE.MeshStandardMaterial({
                map: session.fieldTexture,
                roughness: 0.26,
                metalness: 0.12
            }));
            const fieldMesh = new THREE.Mesh(fieldGeo, fieldMat);
            fieldMesh.rotation.x = -Math.PI / 2;
            scene.add(fieldMesh);
            session.fieldMesh = fieldMesh;

            // Courtside Benches & Scorer's Table seated cleanly inside the floating apron
            const benchGeo = trackDisposable(session.disposables, new THREE.BoxGeometry(15, 0.88, 1.65));
            const benchMat = trackDisposable(session.disposables, new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.28 }));
            [[-18, -27.8], [18, -27.8], [0, 27.8]].forEach(([bx, bz]) => {
                const bench = new THREE.Mesh(benchGeo, benchMat);
                bench.position.set(bx, 0.44, bz);
                scene.add(bench);
            });

            // Left & Right Basketball Stanchions, Team Base Pads, Glass Backboards, Orange Rims & Nets
            session.hoops = createBasketballHoopsGroup(
                THREE,
                session.disposables,
                gameState.home.rawColor || gameState.home.color,
                gameState.home.rawAltColor || gameState.home.altColor
            );
            session.hoops.forEach((h) => scene.add(h.group));
        } else {
            // 120 x 53.3 Football Field on floating Studio Diorama plinth
            session.dioramaStage = buildStudioDioramaStage(scene, 120, 53.3, gameState.home, theme.isLight, {
                THREE,
                registry: session.disposables,
                awayColors: gameState.away
            });

            session.fieldTexture = createFieldCanvasTexture(THREE, gameState, maxAniso);
            const fieldGeo = trackDisposable(session.disposables, new THREE.PlaneGeometry(120, 53.3));
            const fieldMat = trackDisposable(session.disposables, new THREE.MeshStandardMaterial({
                map: session.fieldTexture,
                roughness: 0.80,
                metalness: 0.06
            }));
            const fieldMesh = new THREE.Mesh(fieldGeo, fieldMat);
            fieldMesh.rotation.x = -Math.PI / 2;
            scene.add(fieldMesh);
            session.fieldMesh = fieldMesh;

            const benchGeo = trackDisposable(session.disposables, new THREE.BoxGeometry(20, 0.78, 1.55));
            const benchMat = trackDisposable(session.disposables, new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.25 }));
            [[-16, -27.4], [16, -27.4], [-16, 27.4], [16, 27.4]].forEach(([bx, bz]) => {
                const bench = new THREE.Mesh(benchGeo, benchMat);
                bench.position.set(bx, 0.39, bz);
                scene.add(bench);
            });

            const pylonGeo = trackDisposable(session.disposables, new THREE.BoxGeometry(0.42, 1.05, 0.42));
            const pylonMat = trackDisposable(session.disposables, new THREE.MeshStandardMaterial({
                color: 0xf97316,
                emissive: 0xea580c,
                emissiveIntensity: 0.42
            }));
            [[-50, -25.8], [-50, 25.8], [50, -25.8], [50, 25.8], [-60, -25.8], [-60, 25.8], [60, -25.8], [60, 25.8]].forEach(([px, pz]) => {
                const pylon = new THREE.Mesh(pylonGeo, pylonMat);
                pylon.position.set(px, 0.52, pz);
                scene.add(pylon);
            });

            scene.add(createGoalpostGroup(
                THREE,
                session.disposables,
                -60,
                gameState.away.rawColor || gameState.away.color,
                gameState.away.rawAltColor || gameState.away.altColor
            ));
            scene.add(createGoalpostGroup(
                THREE,
                session.disposables,
                60,
                gameState.home.rawColor || gameState.home.color,
                gameState.home.rawAltColor || gameState.home.altColor
            ));

            const createLaserLine = (hexColor) => {
                const grp = new THREE.Group();
                const lineGeo = trackDisposable(session.disposables, new THREE.BoxGeometry(0.42, 0.09, 53.3));
                const lineMat = trackDisposable(session.disposables, new THREE.MeshBasicMaterial({ color: hexColor }));
                const bar = new THREE.Mesh(lineGeo, lineMat);
                bar.position.y = 0.06;
                grp.add(bar);

                const curtainGeo = trackDisposable(session.disposables, new THREE.PlaneGeometry(53.3, 1.35));
                const curtainMat = trackDisposable(session.disposables, new THREE.MeshBasicMaterial({
                    color: hexColor,
                    transparent: true,
                    opacity: 0.16,
                    side: THREE.DoubleSide,
                    depthWrite: false
                }));
                const curtain = new THREE.Mesh(curtainGeo, curtainMat);
                curtain.rotation.y = Math.PI / 2;
                curtain.position.y = 0.68;
                grp.add(curtain);
                scene.add(grp);
                return grp;
            };
            session.losGroup = createLaserLine(0x06b6d4);
            session.firstDownGroup = createLaserLine(0xf59e0b);
        }

        // Shared Tactical Pawn Geometries (limb-free, zero extra draw-call leaks)
        const sharedPlayerGeo = {
            shadowDisc: trackDisposable(session.disposables, new THREE.CircleGeometry(0.84, 16)),
            baseRing: trackDisposable(session.disposables, new THREE.RingGeometry(0.56, 0.72, 20)),
            torso: trackDisposable(session.disposables, new THREE.CapsuleGeometry(0.42, 0.88, 8, 14)),
            pads: trackDisposable(session.disposables, new THREE.BoxGeometry(1.12, 0.34, 0.70)),
            helmet: trackDisposable(session.disposables, new THREE.SphereGeometry(0.37, 14, 12)),
            facemask: trackDisposable(session.disposables, new THREE.BoxGeometry(0.38, 0.18, 0.22))
        };
        const makePlayer = createTacticalPlayerFactory(THREE, session.disposables, sharedPlayerGeo);

        const buildSquads = () => {
            session.offenseMeshes.forEach((m) => scene.remove(m));
            session.defenseMeshes.forEach((m) => scene.remove(m));
            session.offenseMeshes = [];
            session.defenseMeshes = [];

            const st = session.gameState;
            const squadSize = st.sportType === 'basketball' ? 5 : (st.sportType === 'hockey' ? 6 : 11);
            const offTeam = st.possessionSide === 'home' ? st.home : st.away;
            const defTeam = st.possessionSide === 'home' ? st.away : st.home;
            const offIsHome = st.possessionSide === 'home';

            const offJersey = offIsHome ? offTeam.color : '#f8fafc';
            const offHelmet = offIsHome ? offTeam.altColor : offTeam.color;
            const defJersey = !offIsHome ? defTeam.color : '#f8fafc';
            const defHelmet = !offIsHome ? defTeam.altColor : defTeam.color;

            for (let i = 0; i < squadSize; i++) {
                const isGoalie = st.sportType === 'hockey' && i === 5;
                const om = makePlayer(offJersey, offHelmet, '#e2e8f0', '#06b6d4', { isGoalie });
                scene.add(om);
                session.offenseMeshes.push(om);

                const dm = makePlayer(defJersey, defHelmet, '#cbd5e1', '#1e293b', { isGoalie });
                scene.add(dm);
                session.defenseMeshes.push(dm);
            }
        };
        session.buildSquads = buildSquads;
        buildSquads();

        // Active Ball Carrier / Shooter Concentric Ground Burst Rings
        const ringGeo = trackDisposable(session.disposables, new THREE.RingGeometry((isBasketball || isHockey) ? 0.8 : 0.95, (isBasketball || isHockey) ? 1.32 : 1.55, 28));
        const ringMat = trackDisposable(session.disposables, new THREE.MeshBasicMaterial({
            color: 0x39ff14,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.92,
            depthWrite: false
        }));
        const targetRing = new THREE.Mesh(ringGeo, ringMat);
        targetRing.rotation.x = -Math.PI / 2;
        targetRing.position.y = 0.09;
        scene.add(targetRing);
        session.targetRingMesh = targetRing;

        const outerRingGeo = trackDisposable(session.disposables, new THREE.RingGeometry((isBasketball || isHockey) ? 1.65 : 2.0, (isBasketball || isHockey) ? 2.05 : 2.45, 32));
        const outerRingMat = trackDisposable(session.disposables, new THREE.MeshBasicMaterial({
            color: 0x06b6d4,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.6,
            depthWrite: false
        }));
        const targetOuterRing = new THREE.Mesh(outerRingGeo, outerRingMat);
        targetOuterRing.rotation.x = -Math.PI / 2;
        targetOuterRing.position.y = 0.08;
        scene.add(targetOuterRing);
        session.targetOuterRingMesh = targetOuterRing;

        const glowDiscGeo = trackDisposable(session.disposables, new THREE.CircleGeometry((isBasketball || isHockey) ? 1.7 : 2.1, 24));
        const glowDiscMat = trackDisposable(session.disposables, new THREE.MeshBasicMaterial({
            color: 0x22d3ee,
            transparent: true,
            opacity: 0.22,
            depthWrite: false
        }));
        const glowDisc = new THREE.Mesh(glowDiscGeo, glowDiscMat);
        glowDisc.rotation.x = -Math.PI / 2;
        glowDisc.position.y = 0.06;
        scene.add(glowDisc);
        session.targetGlowDiscMesh = glowDisc;

        // Tackle / Rim / Save / Block / Hit Impact Shockwave Ring
        const impactGeo = trackDisposable(session.disposables, new THREE.RingGeometry(1.1, 1.85, 28));
        const impactMat = trackDisposable(session.disposables, new THREE.MeshBasicMaterial({
            color: 0xef4444,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0,
            depthWrite: false
        }));
        const impactRing = new THREE.Mesh(impactGeo, impactMat);
        impactRing.rotation.x = -Math.PI / 2;
        impactRing.position.y = 0.11;
        impactRing.visible = false;
        scene.add(impactRing);
        session.impactRingMesh = impactRing;

        // 3D Ball / Puck (Football Ellipsoid | Basketball Sphere | Hockey Puck Cylinder) with Glow Halo
        const fbGroup = new THREE.Group();
        const fbGeo = trackDisposable(
            session.disposables,
            isHockey
                ? new THREE.CylinderGeometry(0.45, 0.45, 0.22, 16)
                : new THREE.SphereGeometry(isBasketball ? 0.45 : 0.42, 16, 14)
        );
        const fbMat = trackDisposable(session.disposables, new THREE.MeshStandardMaterial({
            color: isHockey ? 0x0f172a : (isBasketball ? 0xea580c : 0x92400e),
            emissive: isHockey ? 0x22d3ee : (isBasketball ? 0xf97316 : 0x06b6d4),
            emissiveIntensity: isHockey ? 0.35 : (isBasketball ? 0.42 : 0.55),
            roughness: isHockey ? 0.25 : (isBasketball ? 0.42 : 0.35)
        }));
        const fbMesh = new THREE.Mesh(fbGeo, fbMat);
        if (!isBasketball && !isHockey) {
            fbMesh.scale.set(1.55, 0.92, 0.92);
        }
        fbGroup.add(fbMesh);

        const fbHaloGeo = trackDisposable(session.disposables, new THREE.SphereGeometry(0.75, 12, 10));
        const fbHaloMat = trackDisposable(session.disposables, new THREE.MeshBasicMaterial({
            color: isHockey ? 0x38bdf8 : (isBasketball ? 0xfbbf24 : 0x22d3ee),
            transparent: true,
            opacity: isHockey ? 0.26 : 0.32,
            depthWrite: false
        }));
        const fbHalo = new THREE.Mesh(fbHaloGeo, fbHaloMat);
        if (!isBasketball && !isHockey) {
            fbHalo.scale.set(1.45, 0.95, 0.95);
        }
        fbGroup.add(fbHalo);
        scene.add(fbGroup);
        session.footballGroup = fbGroup;

        // 3D Thick Glowing Tube Play Trajectory + Floor Trail
        const airArcMat = trackDisposable(session.disposables, new THREE.MeshBasicMaterial({
            color: 0x22d3ee,
            transparent: true,
            opacity: 0.92
        }));
        const airArcMesh = new THREE.Mesh(new THREE.BufferGeometry(), airArcMat);
        airArcMesh.visible = false;
        scene.add(airArcMesh);
        session.airArcMesh = airArcMesh;

        const turfTrailMat = trackDisposable(session.disposables, new THREE.MeshBasicMaterial({
            color: 0xe0f2fe,
            transparent: true,
            opacity: 0.55
        }));
        const turfTrailMesh = new THREE.Mesh(new THREE.BufferGeometry(), turfTrailMat);
        turfTrailMesh.visible = false;
        scene.add(turfTrailMesh);
        session.turfTrailMesh = turfTrailMesh;

        // Touchdown / Highlight Make Golden-Amber Light Beam
        const tdPillarGeo = trackDisposable(session.disposables, new THREE.CylinderGeometry(1.5, 2.7, isBasketball ? 24 : 56, 24, 1, true));
        const tdPillarMat = trackDisposable(session.disposables, new THREE.MeshBasicMaterial({
            color: 0xf59e0b,
            transparent: true,
            opacity: 0,
            side: THREE.DoubleSide,
            depthWrite: false
        }));
        const tdPillar = new THREE.Mesh(tdPillarGeo, tdPillarMat);
        tdPillar.position.y = isBasketball ? 12 : 28;
        tdPillar.visible = false;
        scene.add(tdPillar);
        session.tdPillarMesh = tdPillar;

        const tdCoreGeo = trackDisposable(session.disposables, new THREE.CylinderGeometry(0.55, 1.05, isBasketball ? 24 : 56, 20, 1, true));
        const tdCoreMat = trackDisposable(session.disposables, new THREE.MeshBasicMaterial({
            color: 0xfef08a,
            transparent: true,
            opacity: 0,
            side: THREE.DoubleSide,
            depthWrite: false
        }));
        const tdCore = new THREE.Mesh(tdCoreGeo, tdCoreMat);
        tdCore.position.y = isBasketball ? 12 : 28;
        tdCore.visible = false;
        scene.add(tdCore);
        session.tdCorePillarMesh = tdCore;

        const tdRingGeo = trackDisposable(session.disposables, new THREE.RingGeometry(1.8, 3.6, 32));
        const tdRingMat = trackDisposable(session.disposables, new THREE.MeshBasicMaterial({
            color: 0xfbbf24,
            transparent: true,
            opacity: 0,
            side: THREE.DoubleSide,
            depthWrite: false
        }));
        const tdRing = new THREE.Mesh(tdRingGeo, tdRingMat);
        tdRing.rotation.x = -Math.PI / 2;
        tdRing.position.y = 0.12;
        tdRing.visible = false;
        scene.add(tdRing);
        session.tdRingMesh = tdRing;

        containerEl.innerHTML = '';
        containerEl.appendChild(renderer.domElement);

        const initialMarkup = buildHudAndTickerMarkup(gameState, activePresets[session.presetIdx], {
            isLight: theme.isLight,
            playbookExpanded: session.playbookExpanded,
            liveCallEnabled: session.liveCallEnabled,
            isSpeaking: session.isSpeaking
        });
        const hudHolder = document.createElement('div');
        hudHolder.innerHTML = initialMarkup.hudHtml;
        if (hudHolder.firstElementChild) {
            containerEl.appendChild(hudHolder.firstElementChild);
        }

        const tickerEl = document.createElement('div');
        tickerEl.id = 'gamecast-3d-ticker';
        tickerEl.innerHTML = initialMarkup.tickerHtml;
        if (containerEl.parentNode) {
            containerEl.parentNode.insertBefore(tickerEl, containerEl.nextSibling);
        }
        session.tickerEl = tickerEl;

        const bindHudButtons = () => {
            const replayBtn = containerEl.querySelector('#gamecast-3d-replay-btn');
            const camBtn = containerEl.querySelector('#gamecast-3d-cam-btn');
            if (replayBtn) {
                replayBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    replay();
                });
            }
            if (camBtn) {
                camBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    cycleCameraPreset();
                });
            }
            syncLiveCallButton(session);
            refreshPlaybookSlot(session);
        };
        bindHudButtons();

        if (isSpeechSupported()) {
            const onVoicesChanged = () => {
                if (!session.disposed && typeof globalScope.speechSynthesis.getVoices === 'function') {
                    globalScope.speechSynthesis.getVoices();
                }
            };
            if (typeof globalScope.speechSynthesis.addEventListener === 'function') {
                globalScope.speechSynthesis.addEventListener('voiceschanged', onVoicesChanged);
                session.removeVoicesListener = () => globalScope.speechSynthesis.removeEventListener('voiceschanged', onVoicesChanged);
            }
        }

        // Pointer drag-to-orbit listeners
        const canvasEl = renderer.domElement;
        const onPointerDown = (ev) => {
            session.isDragging = true;
            session.dragLastX = ev.clientX;
            session.dragLastY = ev.clientY;
        };
        const onPointerMove = (ev) => {
            if (!session.isDragging) return;
            const dx = ev.clientX - session.dragLastX;
            const dy = ev.clientY - session.dragLastY;
            session.dragLastX = ev.clientX;
            session.dragLastY = ev.clientY;
            if (Math.abs(dx) > 0 || Math.abs(dy) > 0) {
                session.userHasOrbited = true;
            }
            session.orbitYaw = clampNum(session.orbitYaw - dx * 0.006, -1.15, 1.15);
            session.orbitPitch = clampNum(session.orbitPitch + dy * 0.004, -0.32, 0.55);
        };
        const onPointerUp = () => {
            session.isDragging = false;
        };
        canvasEl.addEventListener('pointerdown', onPointerDown);
        globalScope.addEventListener('pointermove', onPointerMove);
        globalScope.addEventListener('pointerup', onPointerUp);
        globalScope.addEventListener('pointercancel', onPointerUp);
        session.removePointerListeners = () => {
            canvasEl.removeEventListener('pointerdown', onPointerDown);
            globalScope.removeEventListener('pointermove', onPointerMove);
            globalScope.removeEventListener('pointerup', onPointerUp);
            globalScope.removeEventListener('pointercancel', onPointerUp);
        };

        const syncSize = () => {
            if (session.disposed || !session.renderer || !session.camera) return;
            const cw = Math.max(containerEl.clientWidth || 0, 300);
            const ch = Math.max(containerEl.clientHeight || 0, 169);
            session.camera.aspect = cw / ch;
            session.camera.updateProjectionMatrix();
            session.renderer.setSize(cw, ch, false);
        };
        if (typeof ResizeObserver !== 'undefined') {
            session.resizeObserver = new ResizeObserver(syncSize);
            session.resizeObserver.observe(containerEl);
        }
        const winResize = () => syncSize();
        globalScope.addEventListener('resize', winResize);
        session.removeWindowResize = () => globalScope.removeEventListener('resize', winResize);

        const applyThemeToScene = () => {
            if (session.disposed || !session.scene) return;
            const nextTheme = getThemeColors();
            session.scene.background.setHex(nextTheme.skyHex);
            session.scene.fog.color.setHex(nextTheme.fogHex);
            if (session.lights.ambientLight) session.lights.ambientLight.intensity = nextTheme.ambientIntensity;
            if (session.lights.sunLight) session.lights.sunLight.intensity = nextTheme.sunIntensity;
            if (session.lights.rimLight) session.lights.rimLight.intensity = nextTheme.rimIntensity;
            if (session.dioramaStage && typeof session.dioramaStage.applyTheme === 'function') {
                session.dioramaStage.applyTheme(nextTheme.isLight);
            }
            if (session.hockeyBoards?.neonRimMat) {
                session.hockeyBoards.neonRimMat.emissiveIntensity = nextTheme.isLight ? 0.55 : 0.95;
            }
            if (session.hockeyBoards?.boardMat) {
                session.hockeyBoards.boardMat.color.setHex(nextTheme.isLight ? 0xf8fafc : 0xe2e8f0);
            }
            refreshScoreBugSlot(session);
            refreshPlaybookSlot(session);
        };
        if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
            session.themeObserver = new MutationObserver(applyThemeToScene);
            session.themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
        }

        applyStateToScene(session, gameState, true);

        const renderLoop = (nowMs) => {
            if (session.disposed || activeSession !== session) return;
            stepSceneAnimation(session, nowMs || performance.now());
            session.renderer.render(session.scene, session.camera);
            if (typeof session.exportHook === 'function') {
                session.exportHook();
            }
            session.rafId = requestAnimationFrame(renderLoop);
        };
        session.rafId = requestAnimationFrame(renderLoop);

        return session;
    }

    function refreshScoreBugSlot(session) {
        if (!session || session.disposed || !session.containerEl) return;
        const slot = session.containerEl.querySelector('#gamecast-3d-scorebug-slot');
        const isLight = getThemeColors().isLight;
        if (slot) {
            slot.innerHTML = renderScoreBugHtml(session.gameState, isLight);
        } else {
            const oldBug = session.containerEl.querySelector('#gamecast-3d-scorebug');
            if (oldBug) {
                oldBug.outerHTML = renderScoreBugHtml(session.gameState, isLight);
            }
        }
    }

    function applyStateToScene(session, gameState, triggerAnim) {
        if (!session || session.disposed) return;
        const THREE = session.THREE;
        session.gameState = gameState;
        const isBasketball = gameState.sportType === 'basketball';
        const isHockey = gameState.sportType === 'hockey';
        const activePresets = session.presets || getActivePresetsForState(gameState);
        const presetName = activePresets[session.presetIdx % activePresets.length];

        refreshScoreBugSlot(session);

        if (session.tickerEl) {
            const markup = buildHudAndTickerMarkup(gameState, presetName, {
                isLight: getThemeColors().isLight,
                playbookExpanded: session.playbookExpanded,
                liveCallEnabled: session.liveCallEnabled,
                isSpeaking: session.isSpeaking
            });
            session.tickerEl.innerHTML = markup.tickerHtml;
        }

        refreshPlaybookSlot(session);

        const playKey = (isBasketball || isHockey)
            ? `${gameState.lastPlay.id}|${gameState.lastPlay.text}|${gameState.period}|${gameState.clock}`
            : `${gameState.lastPlay.id}|${gameState.lastPlay.text}|${gameState.startYardLine}|${gameState.endYardLine}`;
        const isNewPlay = playKey !== session.lastPlayKey;
        session.lastPlayKey = playKey;

        // If a truly new play arrives, return dynamic camera tracking cleanly to the play
        if (isNewPlay && !triggerAnim) {
            session.userHasOrbited = false;
            session.orbitYaw = 0;
            session.orbitPitch = 0;
        }

        // Only announce new plays when Live Call is ON (deduplicated by period-clock-text)
        if (!triggerAnim && session.liveCallEnabled) {
            speakPlayForSession(session, false);
        }

        if (session.airTubeGeo) {
            session.airTubeGeo.dispose();
            session.airTubeGeo = null;
        }
        if (session.turfTubeGeo) {
            session.turfTubeGeo.dispose();
            session.turfTubeGeo = null;
        }

        if (isHockey) {
            const attackSide = gameState.possessionSide === 'home' ? 'home' : 'away';
            const hockeyInfo = parseHockeyPlay(gameState);

            const calloutLabelEl = session.containerEl.querySelector('#gamecast-3d-target-label');
            if (calloutLabelEl) calloutLabelEl.textContent = hockeyInfo.targetLabel || 'PLAY';

            const tacklerLabelEl = session.containerEl.querySelector('#gamecast-3d-tackler-label');
            if (tacklerLabelEl) tacklerLabelEl.textContent = hockeyInfo.defenderLabel || '';

            const spot = resolveHockeyIceSpot(
                { ...gameState.lastPlay, distance: hockeyInfo.distance ?? gameState.lastPlay.distance },
                attackSide
            );
            const rinkDir = spot.rinkDir;
            const formation = buildHockeyFormations(rinkDir, spot, hockeyInfo);
            const targetNetX = formation.targetNetX;

            formation.offense.forEach((slot, idx) => {
                const mesh = session.offenseMeshes[idx];
                if (!mesh) return;
                const heading = slot.isGoalie
                    ? (rinkDir >= 0 ? 0 : Math.PI)
                    : Math.atan2(-(0 - slot.z), targetNetX - slot.x);
                const yaw = heading + Math.PI / 2;
                mesh.position.set(slot.x, 0, slot.z);
                mesh.rotation.y = yaw;
                if (mesh.userData?.pawn) mesh.userData.pawn.currentYaw = yaw;
            });
            formation.defense.forEach((slot, idx) => {
                const mesh = session.defenseMeshes[idx];
                if (!mesh) return;
                const heading = slot.isGoalie
                    ? (rinkDir >= 0 ? Math.PI : 0)
                    : Math.atan2(-(spot.z - slot.z), spot.x - slot.x);
                const yaw = heading + Math.PI / 2;
                mesh.position.set(slot.x, 0, slot.z);
                mesh.rotation.y = yaw;
                if (mesh.userData?.pawn) mesh.userData.pawn.currentYaw = yaw;
            });

            const shooterSlot = formation.offense[formation.shooterIdx] || { x: rinkDir * 32, z: 0 };
            session.animParams = {
                sportType: 'hockey',
                rinkDir,
                hockeyInfo,
                formation,
                targetX: spot.x,
                targetZ: spot.z,
                startX: shooterSlot.x,
                startZ: shooterSlot.z,
                endX: targetNetX,
                endZ: 0
            };

            const ringColorHex = hockeyInfo.isGoal
                ? 0xfbbf24
                : ((hockeyInfo.isHit || hockeyInfo.isPenalty || hockeyInfo.isBlocked) ? 0xf97316 : 0x22d3ee);
            if (session.targetRingMesh) session.targetRingMesh.material.color.setHex(ringColorHex);
            if (session.targetOuterRingMesh) session.targetOuterRingMesh.material.color.setHex(ringColorHex);
            if (session.targetGlowDiscMesh) session.targetGlowDiscMesh.material.color.setHex(ringColorHex);

            const shotDestX = hockeyInfo.isBlocked
                ? lerpNum(spot.x, targetNetX, 0.38)
                : (hockeyInfo.isMissed ? targetNetX + rinkDir * 3.8 : (hockeyInfo.isGoal ? targetNetX + rinkDir * 1.1 : targetNetX - rinkDir * 1.2));
            const shotDestZ = hockeyInfo.isBlocked
                ? lerpNum(spot.z, 0, 0.34)
                : (hockeyInfo.isMissed ? (spot.z >= 0 ? -4.8 : 4.8) : clampNum(spot.z * 0.08, -1.1, 1.1));
            const span = Math.hypot(shotDestX - spot.x, shotDestZ - spot.z);

            if (THREE && hockeyInfo.isShotAttempt && span >= 1.5) {
                const midX = (spot.x + shotDestX) * 0.5;
                const midZ = (spot.z + shotDestZ) * 0.5;
                const liftY = hockeyInfo.isGoal ? 1.35 : 0.85;
                const airCurve = new THREE.QuadraticBezierCurve3(
                    new THREE.Vector3(spot.x, 0.2, spot.z),
                    new THREE.Vector3(midX, 0.2 + liftY * 1.5, midZ),
                    new THREE.Vector3(shotDestX, hockeyInfo.isGoal ? 0.55 : 0.35, shotDestZ)
                );
                session.airTubeGeo = new THREE.TubeGeometry(airCurve, 28, 0.14, 8, false);
                session.airArcMesh.geometry = session.airTubeGeo;
                session.airArcMesh.material.color.setHex(hockeyInfo.isGoal ? 0xfbbf24 : (hockeyInfo.isBlocked ? 0xf97316 : 0x22d3ee));
                session.airArcMesh.visible = true;

                const iceCurve = new THREE.CatmullRomCurve3([
                    new THREE.Vector3(shooterSlot.x, 0.12, shooterSlot.z),
                    new THREE.Vector3(spot.x, 0.12, spot.z),
                    new THREE.Vector3(shotDestX, 0.12, shotDestZ)
                ]);
                session.turfTubeGeo = new THREE.TubeGeometry(iceCurve, 24, 0.12, 8, false);
                session.turfTrailMesh.geometry = session.turfTubeGeo;
                session.turfTrailMesh.material.color.setHex(hockeyInfo.isGoal ? 0x39ff14 : 0x38bdf8);
                session.turfTrailMesh.visible = true;
            } else {
                if (session.airArcMesh) session.airArcMesh.visible = false;
                if (session.turfTrailMesh) session.turfTrailMesh.visible = false;
            }
        } else if (isBasketball) {
            const attackSide = gameState.possessionSide === 'home' ? 'home' : 'away';
            const courtDir = attackSide === 'home' ? -1 : 1;
            const bballInfo = parseBasketballPlay(gameState);

            const calloutLabelEl = session.containerEl.querySelector('#gamecast-3d-target-label');
            if (calloutLabelEl) calloutLabelEl.textContent = bballInfo.targetLabel || 'PLAY';

            const tacklerLabelEl = session.containerEl.querySelector('#gamecast-3d-tackler-label');
            if (tacklerLabelEl) tacklerLabelEl.textContent = bballInfo.defenderLabel || '';

            const spot = resolveBasketballCourtSpot(
                { ...gameState.lastPlay, distance: bballInfo.distance ?? gameState.lastPlay.distance },
                attackSide
            );
            const formation = buildBasketballFormations(courtDir, spot, bballInfo);
            const hoopX = formation.hoopX;
            const hoopZ = 0;

            formation.offense.forEach((slot, idx) => {
                const mesh = session.offenseMeshes[idx];
                if (!mesh) return;
                const yaw = Math.atan2(-(hoopZ - slot.z), hoopX - slot.x) + Math.PI / 2;
                mesh.position.set(slot.x, 0, slot.z);
                mesh.rotation.y = yaw;
                if (mesh.userData?.pawn) mesh.userData.pawn.currentYaw = yaw;
            });
            formation.defense.forEach((slot, idx) => {
                const mesh = session.defenseMeshes[idx];
                if (!mesh) return;
                const mark = formation.offense[idx] || { x: hoopX, z: 0 };
                const yaw = Math.atan2(-(mark.z - slot.z), mark.x - slot.x) + Math.PI / 2;
                mesh.position.set(slot.x, 0, slot.z);
                mesh.rotation.y = yaw;
                if (mesh.userData?.pawn) mesh.userData.pawn.currentYaw = yaw;
            });

            const shooterSlot = formation.offense[formation.shooterIdx] || { x: hoopX - courtDir * 18, z: 0 };
            const isDrive = bballInfo.isDunk || bballInfo.isLayup;
            const span = Math.hypot(hoopX - shooterSlot.x, hoopZ - shooterSlot.z);
            const arcPeak = bballInfo.isFreeThrow ? 4.2 : clampNum(3.6 + span * 0.22, 4.4, 9.8);

            session.animParams = {
                sportType: 'basketball',
                courtDir,
                bballInfo,
                formation,
                targetX: spot.x,
                targetZ: spot.z,
                startX: shooterSlot.x,
                startZ: shooterSlot.z,
                endX: hoopX,
                endZ: hoopZ,
                arcPeak
            };

            const ringColorHex = bballInfo.isMake
                ? ((bballInfo.isThree || bballInfo.isDunk) ? 0xfbbf24 : 0x39ff14)
                : (bballInfo.isMiss || bballInfo.defenderEvent ? 0xf97316 : 0x22d3ee);
            if (session.targetRingMesh) session.targetRingMesh.material.color.setHex(ringColorHex);
            if (session.targetOuterRingMesh) session.targetOuterRingMesh.material.color.setHex(ringColorHex);
            if (session.targetGlowDiscMesh) session.targetGlowDiscMesh.material.color.setHex(ringColorHex);

            if (THREE && isDrive && span >= 1.5) {
                const driveEndX = clampNum(hoopX - courtDir * 1.9, -45, 45);
                const driveEndZ = clampNum(spot.z * 0.45, -2.5, 2.5);
                const pts = [];
                for (let i = 0; i <= 18; i++) {
                    const t = i / 18;
                    pts.push(new THREE.Vector3(
                        lerpNum(shooterSlot.x, driveEndX, t),
                        0.12,
                        lerpNum(shooterSlot.z, driveEndZ, Math.sin(t * Math.PI * 0.5))
                    ));
                }
                const driveCurve = new THREE.CatmullRomCurve3(pts);
                session.turfTubeGeo = new THREE.TubeGeometry(driveCurve, 24, 0.18, 8, false);
                session.turfTrailMesh.geometry = session.turfTubeGeo;
                session.turfTrailMesh.material.color.setHex(bballInfo.isMake ? 0x39ff14 : 0x22d3ee);
                session.turfTrailMesh.visible = true;
                if (session.airArcMesh) session.airArcMesh.visible = false;
            } else if (THREE && bballInfo.isShot && span >= 1.5) {
                const midX = (shooterSlot.x + hoopX) * 0.5;
                const midZ = (shooterSlot.z + hoopZ) * 0.5;
                const airCurve = new THREE.QuadraticBezierCurve3(
                    new THREE.Vector3(shooterSlot.x, 2.5, shooterSlot.z),
                    new THREE.Vector3(midX, 3.425 + 2 * arcPeak, midZ),
                    new THREE.Vector3(hoopX, 4.35, hoopZ)
                );
                session.airTubeGeo = new THREE.TubeGeometry(airCurve, 36, 0.16, 8, false);
                session.airArcMesh.geometry = session.airTubeGeo;
                session.airArcMesh.material.color.setHex(bballInfo.isMake ? (bballInfo.isThree ? 0xfbbf24 : 0x39ff14) : 0x38bdf8);
                session.airArcMesh.visible = true;
                if (session.turfTrailMesh) session.turfTrailMesh.visible = false;
            } else {
                if (session.airArcMesh) session.airArcMesh.visible = false;
                if (session.turfTrailMesh) session.turfTrailMesh.visible = false;
            }
        } else {
            const activeAttackDir = gameState.playAttackDir || gameState.attackDir;

            const losWorldX = yardToWorldX(gameState.endYardLine);
            if (session.losGroup) {
                session.losGroup.position.x = losWorldX;
            }
            if (session.firstDownGroup) {
                if (gameState.firstDownYardLine !== null && Math.abs(gameState.firstDownYardLine - gameState.endYardLine) >= 0.8) {
                    session.firstDownGroup.visible = true;
                    session.firstDownGroup.position.x = yardToWorldX(gameState.firstDownYardLine);
                } else {
                    session.firstDownGroup.visible = false;
                }
            }

            const playInfo = parsePlayDirectionAndType(gameState.lastPlay, activeAttackDir);
            const calloutLabelEl = session.containerEl.querySelector('#gamecast-3d-target-label');
            if (calloutLabelEl) calloutLabelEl.textContent = playInfo.targetLabel;

            const tacklerLabelEl = session.containerEl.querySelector('#gamecast-3d-tackler-label');
            if (tacklerLabelEl) {
                tacklerLabelEl.textContent = playInfo.tacklerName ? `TACKLE: ${playInfo.tacklerName}` : '';
            }

            const formation = buildOffenseDefenseFormations(gameState.startYardLine, activeAttackDir, playInfo);
            const initialOffYaw = (activeAttackDir >= 0 ? 0 : Math.PI) + Math.PI / 2;
            const initialDefYaw = (activeAttackDir >= 0 ? Math.PI : 0) + Math.PI / 2;
            formation.offense.forEach((slot, idx) => {
                const mesh = session.offenseMeshes[idx];
                if (!mesh) return;
                mesh.position.set(slot.x, 0, slot.z);
                mesh.rotation.y = initialOffYaw;
                if (mesh.userData?.pawn) mesh.userData.pawn.currentYaw = initialOffYaw;
            });
            formation.defense.forEach((slot, idx) => {
                const mesh = session.defenseMeshes[idx];
                if (!mesh) return;
                mesh.position.set(slot.x, 0, slot.z);
                mesh.rotation.y = initialDefYaw;
                if (mesh.userData?.pawn) mesh.userData.pawn.currentYaw = initialDefYaw;
            });

            const qbSlot = formation.offense[6] || { x: formation.losX - 4 * activeAttackDir, z: 0 };
            const runnerSlot = formation.offense[formation.highlightedOffIdx] || qbSlot;
            const startX = playInfo.category === 'pass' ? qbSlot.x : runnerSlot.x;
            const startZ = playInfo.category === 'pass' ? qbSlot.z : runnerSlot.z;
            const endX = yardToWorldX(gameState.endYardLine);
            const endZ = Math.abs(endX - formation.losX) < 1 && !playInfo.isTouchdown ? runnerSlot.z : playInfo.targetZ;

            // Support YAC on big pass gains: catch occurs ~72% toward endX if gain > 16 yds
            const netGainX = (endX - formation.losX) * activeAttackDir;
            const hasYac = playInfo.category === 'pass' && netGainX > 16 && !playInfo.isIncomplete;
            const catchX = hasYac ? lerpNum(formation.losX, endX, 0.72) : endX;
            const catchZ = hasYac ? lerpNum(runnerSlot.z, endZ, 0.85) : endZ;

            const span = Math.hypot(catchX - startX, catchZ - startZ);
            const arcPeak = playInfo.category === 'pass'
                ? clampNum(5.5 + span * 0.28, 6.0, 15.0)
                : (playInfo.category === 'kick' ? clampNum(8.0 + span * 0.25, 8.5, 16.5) : 0);

            session.animParams = {
                sportType: 'football',
                playInfo,
                formation,
                attackDir: activeAttackDir,
                startX,
                startZ,
                catchX,
                catchZ,
                endX,
                endZ,
                runnerStartX: runnerSlot.x,
                runnerStartZ: runnerSlot.z,
                arcPeak
            };

            const ringColorHex = playInfo.isTouchdown ? 0xfbbf24 : (playInfo.category === 'rush' ? 0x39ff14 : 0x22d3ee);
            if (session.targetRingMesh) session.targetRingMesh.material.color.setHex(ringColorHex);
            if (session.targetOuterRingMesh) session.targetOuterRingMesh.material.color.setHex(ringColorHex);
            if (session.targetGlowDiscMesh) session.targetGlowDiscMesh.material.color.setHex(ringColorHex);

            if (THREE && Math.hypot(endX - startX, endZ - startZ) >= 1.5) {
                const turfPts = [];
                const segs = 24;
                for (let i = 0; i <= segs; i++) {
                    const t = i / segs;
                    const tx = startX + (endX - startX) * t;
                    const tz = playInfo.category === 'rush'
                        ? startZ + (endZ - startZ) * Math.sin(t * Math.PI * 0.5)
                        : startZ + (endZ - startZ) * t;
                    turfPts.push(new THREE.Vector3(tx, 0.14, tz));
                }
                const turfCurve = new THREE.CatmullRomCurve3(turfPts);
                session.turfTubeGeo = new THREE.TubeGeometry(turfCurve, 32, playInfo.category === 'rush' ? 0.24 : 0.16, 8, false);
                session.turfTrailMesh.geometry = session.turfTubeGeo;
                session.turfTrailMesh.material.color.setHex(playInfo.category === 'rush' ? 0x39ff14 : 0xe0f2fe);
                session.turfTrailMesh.visible = true;

                if (arcPeak > 0.5) {
                    const midX = (startX + catchX) * 0.5;
                    const midZ = (startZ + catchZ) * 0.5;
                    const airCurve = new THREE.QuadraticBezierCurve3(
                        new THREE.Vector3(startX, 1.8, startZ),
                        new THREE.Vector3(midX, 1.8 + arcPeak * 2, midZ),
                        new THREE.Vector3(catchX, 1.4, catchZ)
                    );
                    session.airTubeGeo = new THREE.TubeGeometry(airCurve, 36, 0.22, 8, false);
                    session.airArcMesh.geometry = session.airTubeGeo;
                    session.airArcMesh.material.color.setHex(playInfo.isTouchdown ? 0x38bdf8 : 0x22d3ee);
                    session.airArcMesh.visible = true;
                } else {
                    session.airArcMesh.visible = false;
                }
            } else {
                if (session.airArcMesh) session.airArcMesh.visible = false;
                if (session.turfTrailMesh) session.turfTrailMesh.visible = false;
            }
        }

        if (triggerAnim || isNewPlay) {
            session.animStartMs = performance.now();
            session.animProgress = 0;
        }
    }

    function stepPawnRotationSmoothly(mesh, headingRad) {
        const targetYaw = headingRad + Math.PI / 2;
        const pawn = mesh?.userData?.pawn;
        if (!pawn) {
            mesh.rotation.y = targetYaw;
            return;
        }
        let delta = targetYaw - pawn.currentYaw;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        pawn.currentYaw += delta * 0.2;
        mesh.rotation.y = pawn.currentYaw;
    }

    function stepSceneAnimation(session, nowMs) {
        if (!session || session.disposed || !session.animParams) return;
        const p = session.animParams;
        const isBasketball = p.sportType === 'basketball';
        const isHockey = p.sportType === 'hockey';
        const elapsed = Math.max(0, nowMs - session.animStartMs);
        const rawT = clampNum(elapsed / session.animDurationMs, 0, 1);
        session.animProgress = rawT;

        const choreo = isHockey
            ? evaluateHockeyChoreography(p, rawT)
            : (isBasketball ? evaluateBasketballChoreography(p, rawT) : evaluatePlayChoreography(p, rawT));
        const activeBallPos = isHockey ? choreo.puck : choreo.ball;

        // Apply positions, smooth facing rotation & sleek tactical pawn cues
        choreo.offStates.forEach((st, idx) => {
            const mesh = session.offenseMeshes[idx];
            if (!mesh) return;
            mesh.position.set(st.x, 0, st.z);
            stepPawnRotationSmoothly(mesh, st.rotY);
            applyTacticalPlayerPose(mesh, st.pose, st.speed, nowMs, idx * 0.7);
        });
        choreo.defStates.forEach((st, idx) => {
            const mesh = session.defenseMeshes[idx];
            if (!mesh) return;
            mesh.position.set(st.x, 0, st.z);
            stepPawnRotationSmoothly(mesh, st.rotY);
            applyTacticalPlayerPose(mesh, st.pose, st.speed, nowMs, (idx + 11) * 0.65);
        });

        // Position & spin ball / puck
        if (session.footballGroup && activeBallPos) {
            session.footballGroup.position.set(activeBallPos.x, activeBallPos.y, activeBallPos.z);
            if (isHockey) {
                session.footballGroup.rotation.z = 0;
                session.footballGroup.rotation.x = 0;
                session.footballGroup.rotation.y = nowMs * 0.018;
            } else if (isBasketball) {
                session.footballGroup.rotation.z = 0;
                session.footballGroup.rotation.x = nowMs * 0.012;
                session.footballGroup.rotation.y = nowMs * 0.008;
            } else {
                session.footballGroup.rotation.z = choreo.phase === 'pass_flight' ? Math.cos(rawT * Math.PI) * 0.35 : 0;
                session.footballGroup.rotation.x = nowMs * 0.015;
            }
        }

        // Hockey red goal lamp flash & net ripple on GOAL
        if (isHockey && Array.isArray(session.hockeyNets)) {
            session.hockeyNets.forEach((net) => {
                const isTargetNet = net.dir * p.rinkDir > 0;
                if (isTargetNet && choreo.goalLightPulse > 0) {
                    if (net.lampMat) net.lampMat.color.setHex(choreo.goalLightPulse > 0.35 ? 0xff1e1e : 0x991b1b);
                    if (net.lampHalo && net.lampHaloMat) {
                        net.lampHalo.visible = true;
                        const s = 1 + choreo.goalLightPulse * 0.55;
                        net.lampHalo.scale.set(s, s, s);
                        net.lampHaloMat.opacity = 0.68 * choreo.goalLightPulse;
                    }
                    if (net.netMesh) {
                        net.netMesh.scale.set(1 + choreo.netRipple * 0.14, 1, 1 + choreo.netRipple * 0.08);
                    }
                } else {
                    if (net.lampMat) net.lampMat.color.setHex(0x450a0a);
                    if (net.lampHalo) net.lampHalo.visible = false;
                    if (net.netMesh) net.netMesh.scale.set(1, 1, 1);
                }
            });
        }

        // Basketball hoop net swish + rim halo flash on makes
        if (isBasketball && Array.isArray(session.hoops)) {
            session.hoops.forEach((hoop) => {
                const isTargetHoop = hoop.dir * p.courtDir > 0;
                if (isTargetHoop && choreo.netSwish > 0) {
                    if (hoop.net) {
                        hoop.net.scale.set(1 + choreo.netSwish * 0.24, 1 - choreo.netSwish * 0.14, 1 + choreo.netSwish * 0.24);
                    }
                    if (hoop.swishRing && hoop.swishMat) {
                        hoop.swishRing.visible = true;
                        const s = 1 + choreo.netSwish * 0.65;
                        hoop.swishRing.scale.set(s, s, 1);
                        hoop.swishMat.opacity = 0.88 * choreo.netSwish;
                    }
                } else {
                    if (hoop.net) hoop.net.scale.set(1, 1, 1);
                    if (hoop.swishRing) hoop.swishRing.visible = false;
                }
            });
        }

        // Ground target ring follows primary ball carrier / shooter
        const targetIdx = (isBasketball || isHockey) ? p.formation.shooterIdx : p.formation.highlightedOffIdx;
        const targetMesh = session.offenseMeshes[targetIdx];
        const targetAnchorX = targetMesh ? targetMesh.position.x : p.endX;
        const targetAnchorZ = targetMesh ? targetMesh.position.z : p.endZ;
        const pulse = 1 + Math.sin(nowMs * 0.008) * 0.14;
        if (session.targetRingMesh) {
            session.targetRingMesh.position.set(targetAnchorX, 0.09, targetAnchorZ);
            session.targetRingMesh.scale.set(pulse, pulse, 1);
        }
        if (session.targetOuterRingMesh) {
            session.targetOuterRingMesh.position.set(targetAnchorX, 0.08, targetAnchorZ);
            const outerPulse = 1 + Math.cos(nowMs * 0.006) * 0.18;
            session.targetOuterRingMesh.scale.set(outerPulse, outerPulse, 1);
        }
        if (session.targetGlowDiscMesh) {
            session.targetGlowDiscMesh.position.set(targetAnchorX, 0.06, targetAnchorZ);
        }

        // Impact Shockwave Ring (Tackle / Rim Miss / Save / Block / Hit / Penalty)
        if (session.impactRingMesh) {
            const isScoreEvent = (isBasketball || isHockey) ? choreo.celebrating : p.playInfo.isTouchdown;
            if (choreo.tackleImpact > 0 && !isScoreEvent) {
                let impX = p.endX;
                let impZ = p.endZ;
                let impColor = 0xef4444;
                if (isHockey) {
                    if (p.hockeyInfo.isSave) {
                        impX = p.formation.targetNetX - p.rinkDir * 1.35;
                        impZ = 0;
                        impColor = 0x22d3ee;
                    } else if (p.hockeyInfo.isBlocked) {
                        impX = lerpNum(p.targetX, p.formation.targetNetX, 0.38);
                        impZ = lerpNum(p.targetZ, 0, 0.34);
                        impColor = 0xf59e0b;
                    } else if (p.hockeyInfo.isMissed) {
                        impX = p.formation.targetNetX + p.rinkDir * 3.8;
                        impZ = p.targetZ >= 0 ? -4.8 : 4.8;
                        impColor = 0x94a3b8;
                    } else {
                        impX = p.targetX;
                        impZ = p.targetZ;
                        impColor = 0xf97316;
                    }
                } else if (isBasketball) {
                    impX = p.bballInfo.isShot ? p.formation.hoopX : p.targetX;
                    impZ = p.bballInfo.isShot ? 0 : p.targetZ;
                }
                session.impactRingMesh.visible = true;
                session.impactRingMesh.material.color.setHex(impColor);
                session.impactRingMesh.position.set(impX, 0.11, impZ);
                const wave = 1 + choreo.tackleImpact * 2.2;
                session.impactRingMesh.scale.set(wave, wave, 1);
                session.impactRingMesh.material.opacity = (1 - choreo.tackleImpact * 0.65) * 0.85;
            } else {
                session.impactRingMesh.visible = false;
            }
        }

        // Touchdown / Highlight Make / NHL Goal Golden-Amber Light Beam
        if (session.tdPillarMesh && session.tdCorePillarMesh && session.tdRingMesh) {
            if (isHockey) {
                if (choreo.celebrating && p.hockeyInfo.isGoal && rawT >= 0.72) {
                    const gFade = clampNum((rawT - 0.72) / 0.18, 0, 1);
                    const shimmer = 0.85 + 0.15 * Math.sin(nowMs * 0.008);

                    session.tdRingMesh.visible = true;
                    session.tdRingMesh.position.set(p.formation.targetNetX, 0.12, 0);
                    const rPulse = 1 + 0.25 * Math.sin(nowMs * 0.009);
                    session.tdRingMesh.scale.set(rPulse, rPulse, 1);
                    session.tdRingMesh.material.opacity = 0.78 * gFade;

                    session.tdPillarMesh.visible = true;
                    session.tdPillarMesh.position.set(p.formation.targetNetX, 20 * gFade, 0);
                    session.tdPillarMesh.scale.set(1, Math.max(0.1, gFade * 0.7), 1);
                    session.tdPillarMesh.material.opacity = 0.28 * shimmer * gFade;

                    session.tdCorePillarMesh.visible = true;
                    session.tdCorePillarMesh.position.set(p.formation.targetNetX, 20 * gFade, 0);
                    session.tdCorePillarMesh.scale.set(1, Math.max(0.1, gFade * 0.7), 1);
                    session.tdCorePillarMesh.material.opacity = 0.35 * shimmer * gFade;
                } else {
                    session.tdPillarMesh.visible = false;
                    session.tdCorePillarMesh.visible = false;
                    session.tdRingMesh.visible = false;
                }
            } else if (isBasketball) {
                if (choreo.celebrating && p.bballInfo.isMake && rawT >= 0.72) {
                    const makeFade = clampNum((rawT - 0.72) / 0.18, 0, 1);
                    const shimmer = 0.85 + 0.15 * Math.sin(nowMs * 0.007);
                    const isHighlight = p.bballInfo.isThree || p.bballInfo.isDunk;

                    session.tdRingMesh.visible = true;
                    session.tdRingMesh.position.set(p.formation.hoopX, 0.12, 0);
                    const rPulse = 1 + 0.22 * Math.sin(nowMs * 0.007);
                    session.tdRingMesh.scale.set(rPulse, rPulse, 1);
                    session.tdRingMesh.material.opacity = 0.72 * makeFade;

                    if (isHighlight) {
                        session.tdPillarMesh.visible = true;
                        session.tdPillarMesh.position.set(p.formation.hoopX, 12 * makeFade, 0);
                        session.tdPillarMesh.scale.set(1, Math.max(0.1, makeFade), 1);
                        session.tdPillarMesh.material.opacity = 0.24 * shimmer * makeFade;

                        session.tdCorePillarMesh.visible = true;
                        session.tdCorePillarMesh.position.set(p.formation.hoopX, 12 * makeFade, 0);
                        session.tdCorePillarMesh.scale.set(1, Math.max(0.1, makeFade), 1);
                        session.tdCorePillarMesh.material.opacity = 0.30 * shimmer * makeFade;
                    } else {
                        session.tdPillarMesh.visible = false;
                        session.tdCorePillarMesh.visible = false;
                    }
                } else {
                    session.tdPillarMesh.visible = false;
                    session.tdCorePillarMesh.visible = false;
                    session.tdRingMesh.visible = false;
                }
            } else if (p.playInfo.isTouchdown && rawT >= 0.62) {
                const tdFade = clampNum((rawT - 0.62) / 0.22, 0, 1);
                const shimmer = 0.88 + 0.12 * Math.sin(nowMs * 0.006);

                session.tdPillarMesh.visible = true;
                session.tdPillarMesh.position.set(p.endX, 28 * tdFade, p.endZ);
                session.tdPillarMesh.scale.set(1, Math.max(0.1, tdFade), 1);
                session.tdPillarMesh.material.opacity = 0.36 * shimmer * tdFade;

                session.tdCorePillarMesh.visible = true;
                session.tdCorePillarMesh.position.set(p.endX, 28 * tdFade, p.endZ);
                session.tdCorePillarMesh.scale.set(1, Math.max(0.1, tdFade), 1);
                session.tdCorePillarMesh.material.opacity = 0.45 * shimmer * tdFade;

                session.tdRingMesh.visible = true;
                session.tdRingMesh.position.set(p.endX, 0.12, p.endZ);
                const rPulse = 1 + 0.22 * Math.sin(nowMs * 0.007);
                session.tdRingMesh.scale.set(rPulse, rPulse, 1);
                session.tdRingMesh.material.opacity = 0.72 * tdFade;
            } else {
                session.tdPillarMesh.visible = false;
                session.tdCorePillarMesh.visible = false;
                session.tdRingMesh.visible = false;
            }
        }

        // Dynamic Broadcast Camera Tracking + Respect User Orbit
        if (session.camera && session.THREE) {
            const THREE = session.THREE;
            const activePresets = session.presets || CAMERA_PRESETS;
            const presetName = activePresets[session.presetIdx % activePresets.length];
            const pose = isHockey
                ? getHockeyCameraPresetPose(
                    presetName,
                    p.rinkDir,
                    { x: p.targetX, z: p.targetZ },
                    activeBallPos,
                    session.userHasOrbited ? 1.0 : rawT
                )
                : (isBasketball
                    ? getBasketballCameraPresetPose(
                        presetName,
                        p.courtDir,
                        { x: p.targetX, z: p.targetZ },
                        activeBallPos,
                        session.userHasOrbited ? 1.0 : rawT
                    )
                    : getCameraPresetPose(
                        presetName,
                        p.formation.losX,
                        p.endX,
                        p.attackDir,
                        activeBallPos,
                        session.userHasOrbited ? 1.0 : rawT
                    ));

            const offset = new THREE.Vector3(
                pose.position.x - pose.lookAt.x,
                pose.position.y - pose.lookAt.y,
                pose.position.z - pose.lookAt.z
            );
            const spherical = new THREE.Spherical().setFromVector3(offset);
            spherical.theta = clampNum(spherical.theta + session.orbitYaw, -Math.PI * 0.85, Math.PI * 0.85);
            spherical.phi = clampNum(spherical.phi - session.orbitPitch, 0.22, Math.PI * 0.44);
            const rotatedOffset = new THREE.Vector3().setFromSpherical(spherical);

            const targetCamPos = new THREE.Vector3(
                pose.lookAt.x + rotatedOffset.x,
                Math.max(4.5, pose.lookAt.y + rotatedOffset.y),
                pose.lookAt.z + rotatedOffset.z
            );
            const targetLook = new THREE.Vector3(pose.lookAt.x, pose.lookAt.y, pose.lookAt.z);

            if (!session.currentCamPos) {
                session.currentCamPos = targetCamPos.clone();
                session.currentLookAt = targetLook.clone();
            } else if (session.userHasOrbited) {
                // Smoothly track user drag angle without snapping back
                session.currentCamPos.lerp(targetCamPos, 0.14);
                session.currentLookAt.lerp(targetLook, 0.14);
            } else {
                session.currentCamPos.lerp(targetCamPos, 0.08);
                session.currentLookAt.lerp(targetLook, 0.08);
            }
            session.camera.position.copy(session.currentCamPos);
            session.camera.lookAt(session.currentLookAt);

            const cw = session.containerEl.clientWidth || 640;
            const ch = session.containerEl.clientHeight || 360;

            // Project 3D target callout pill
            const calloutEl = session.containerEl.querySelector('#gamecast-3d-target-callout');
            if (calloutEl) {
                const proj = new THREE.Vector3(targetAnchorX, 2.35, targetAnchorZ).project(session.camera);
                const sx = (proj.x * 0.5 + 0.5) * cw;
                const sy = (-proj.y * 0.5 + 0.5) * ch;
                if (proj.z < 1 && sx > 72 && sx < cw - 72 && sy > 48 && sy < ch - 36) {
                    calloutEl.classList.remove('hidden');
                    calloutEl.classList.add('flex');
                    calloutEl.style.left = `${Math.round(sx)}px`;
                    calloutEl.style.top = `${Math.round(sy)}px`;
                } else {
                    calloutEl.classList.add('hidden');
                    calloutEl.classList.remove('flex');
                }
            }

            // Project secondary red/amber defender pill near tackler / blocker / stealer / goalie
            const tacklerEl = session.containerEl.querySelector('#gamecast-3d-tackler-callout');
            if (tacklerEl) {
                const hasDefender = isHockey
                    ? Boolean(p.hockeyInfo.defenderEvent) && rawT >= 0.45
                    : (isBasketball
                        ? Boolean(p.bballInfo.defenderEvent) && rawT >= 0.45
                        : (Boolean(p.playInfo.tacklerName) && !p.playInfo.isTouchdown && rawT >= 0.72));
                const defIdx = (isBasketball || isHockey) ? p.formation.defenderIdx : p.formation.tacklerDefIdx;
                const tacklerMesh = session.defenseMeshes[defIdx];
                if (hasDefender && tacklerMesh) {
                    const tProj = new THREE.Vector3(tacklerMesh.position.x, 1.2, tacklerMesh.position.z).project(session.camera);
                    const tx = (tProj.x * 0.5 + 0.5) * cw;
                    const ty = (-tProj.y * 0.5 + 0.5) * ch + 18;
                    if (tProj.z < 1 && tx > 68 && tx < cw - 68 && ty > 34 && ty < ch - 28) {
                        tacklerEl.classList.remove('hidden');
                        tacklerEl.classList.add('flex');
                        tacklerEl.style.left = `${Math.round(tx)}px`;
                        tacklerEl.style.top = `${Math.round(ty)}px`;
                    } else {
                        tacklerEl.classList.add('hidden');
                        tacklerEl.classList.remove('flex');
                    }
                } else {
                    tacklerEl.classList.add('hidden');
                    tacklerEl.classList.remove('flex');
                }
            }
        }
    }

    function update(rawGameState) {
        if (!activeSession || activeSession.disposed) return false;
        let nextState = normalizeGameState(rawGameState);
        const prev = activeSession.gameState;
        if (isNonScrimmagePlay(nextState.lastPlay, nextState.sportType) && !isNonScrimmagePlay(prev.lastPlay, prev.sportType)) {
            nextState = {
                ...nextState,
                playAttackDir: prev.playAttackDir,
                startYardLine: prev.startYardLine,
                endYardLine: prev.endYardLine,
                lastPlay: prev.lastPlay
            };
        }
        const colorsChanged = (
            prev.away.color !== nextState.away.color ||
            prev.home.color !== nextState.home.color ||
            prev.away.abbr !== nextState.away.abbr ||
            prev.home.abbr !== nextState.home.abbr ||
            prev.possessionSide !== nextState.possessionSide
        );

        if (colorsChanged && activeSession.THREE && activeSession.fieldMesh) {
            const maxAniso = activeSession.maxAniso || 8;
            if (activeSession.fieldTexture) activeSession.fieldTexture.dispose();
            activeSession.fieldTexture = nextState.sportType === 'hockey'
                ? createHockeyRinkCanvasTexture(activeSession.THREE, nextState, maxAniso)
                : (nextState.sportType === 'basketball'
                    ? createBasketballCourtCanvasTexture(activeSession.THREE, nextState, maxAniso)
                    : createFieldCanvasTexture(activeSession.THREE, nextState, maxAniso));
            activeSession.fieldMesh.material.map = activeSession.fieldTexture;
            activeSession.fieldMesh.material.needsUpdate = true;

            if (activeSession.dioramaStage && typeof activeSession.dioramaStage.updateColors === 'function') {
                activeSession.dioramaStage.updateColors(nextState.home, nextState.away);
            }
            if (activeSession.hockeyBoards?.neonRimMat) {
                const hockeyGlow = getStudioGlowColor(
                    nextState.home.rawColor || nextState.home.color,
                    nextState.home.rawAltColor || nextState.home.altColor,
                    '#06b6d4'
                );
                activeSession.hockeyBoards.neonRimMat.color.set(hockeyGlow);
                activeSession.hockeyBoards.neonRimMat.emissive.set(hockeyGlow);
            }
            if (Array.isArray(activeSession.hoops)) {
                const padHex = getStudioSurfacePaintColor(
                    nextState.home.rawColor || nextState.home.color,
                    nextState.home.rawAltColor || nextState.home.altColor,
                    '#1d4ed8'
                );
                activeSession.hoops.forEach((h) => {
                    if (h?.padMat) h.padMat.color.set(padHex);
                });
            }
            if (typeof activeSession.buildSquads === 'function') {
                activeSession.buildSquads();
            }
        }

        applyStateToScene(activeSession, nextState, false);
        return true;
    }

    function replay() {
        if (!activeSession || activeSession.disposed) return false;
        activeSession.userHasOrbited = false;
        activeSession.orbitYaw = 0;
        activeSession.orbitPitch = 0;
        activeSession.animStartMs = performance.now();
        activeSession.animProgress = 0;
        if (activeSession.liveCallEnabled) {
            speakPlayForSession(activeSession, true);
        }
        return true;
    }

    function cycleCameraPreset() {
        const presets = activeSession?.presets || CAMERA_PRESETS;
        if (!activeSession || activeSession.disposed) return presets[0];
        activeSession.presetIdx = (activeSession.presetIdx + 1) % presets.length;
        activeSession.userHasOrbited = false;
        activeSession.orbitYaw = 0;
        activeSession.orbitPitch = 0;
        const presetName = presets[activeSession.presetIdx];
        const camBtn = activeSession.containerEl.querySelector('#gamecast-3d-cam-btn');
        if (camBtn) {
            camBtn.innerHTML = `<span>&#127909; CAM &bull; ${escapeHudHtml(presetName)}</span>`;
        }
        return presetName;
    }

    const RECORDER_MIME_CANDIDATES = [
        { mimeType: 'video/mp4;codecs=avc1,mp4a.40.2', ext: 'mp4' },
        { mimeType: 'video/mp4', ext: 'mp4' },
        { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
        { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
        { mimeType: 'video/webm', ext: 'webm' }
    ];

    function selectRecorderMimeType(isTypeSupportedFn) {
        const fn = typeof isTypeSupportedFn === 'function'
            ? isTypeSupportedFn
            : (typeof globalScope.MediaRecorder !== 'undefined' && typeof globalScope.MediaRecorder.isTypeSupported === 'function'
                ? (m) => globalScope.MediaRecorder.isTypeSupported(m)
                : () => false);
        for (let i = 0; i < RECORDER_MIME_CANDIDATES.length; i++) {
            const candidate = RECORDER_MIME_CANDIDATES[i];
            try {
                if (fn(candidate.mimeType)) return candidate;
            } catch (_e) {}
        }
        return { mimeType: '', ext: 'webm' };
    }

    function isVideoExportSupported() {
        return Boolean(
            typeof globalScope.MediaRecorder !== 'undefined' &&
            typeof globalScope.HTMLCanvasElement !== 'undefined' &&
            typeof globalScope.HTMLCanvasElement.prototype.captureStream === 'function'
        );
    }

    function drawRoundedRectPath(ctx, x, y, w, h, r) {
        const radius = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.lineTo(x + w - radius, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
        ctx.lineTo(x + w, y + h - radius);
        ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
        ctx.lineTo(x + radius, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
        ctx.lineTo(x, y + radius);
        ctx.quadraticCurveTo(x, y, x + radius, y);
        ctx.closePath();
    }

    function truncateCanvasText(ctx, text, maxWidth) {
        const raw = String(text || '').trim();
        if (!raw || !ctx || typeof ctx.measureText !== 'function') return raw;
        if (ctx.measureText(raw).width <= maxWidth) return raw;
        let trimmed = raw;
        while (trimmed.length > 4 && ctx.measureText(`${trimmed}...`).width > maxWidth) {
            trimmed = trimmed.slice(0, -1);
        }
        return `${trimmed.trimEnd()}...`;
    }

    function drawBroadcastExportFrame(ctx, webglCanvas, overlay = {}, width = 1280, height = 720) {
        if (!ctx) return;
        ctx.save();
        ctx.fillStyle = '#020617';
        ctx.fillRect(0, 0, width, height);

        if (webglCanvas) {
            try {
                ctx.drawImage(webglCanvas, 0, 0, width, height);
            } catch (_e) {}
        }

        const awayAbbr = String(overlay?.awayAbbr || 'AWY').toUpperCase();
        const homeAbbr = String(overlay?.homeAbbr || 'HME').toUpperCase();
        const awayScore = overlay?.awayScore !== undefined && overlay?.awayScore !== null ? String(overlay.awayScore) : '0';
        const homeScore = overlay?.homeScore !== undefined && overlay?.homeScore !== null ? String(overlay.homeScore) : '0';
        const awayColor = String(overlay?.awayColor || '#06b6d4');
        const homeColor = String(overlay?.homeColor || '#39ff14');
        const statusTag = String(overlay?.statusTag || 'FINAL').toUpperCase();

        // 1. Top-Left Broadcast Score Bug (FINAL)
        const scoreLabel = `${awayAbbr} ${awayScore}  -  ${homeScore} ${homeAbbr}`;
        ctx.font = 'bold 20px "Space Mono", monospace';
        const scoreTextWidth = ctx.measureText ? ctx.measureText(scoreLabel).width : 210;
        const statusTextWidth = ctx.measureText ? ctx.measureText(statusTag).width : 64;
        const bugW = Math.min(width - 64, Math.max(290, scoreTextWidth + statusTextWidth + 96));
        const bugH = 44;
        const bugX = 28;
        const bugY = 24;

        ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
        drawRoundedRectPath(ctx, bugX, bugY, bugW, bugH, 22);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Away & Home team accent pills
        ctx.fillStyle = awayColor;
        drawRoundedRectPath(ctx, bugX + 14, bugY + 11, 5, 22, 2.5);
        ctx.fill();
        ctx.fillStyle = homeColor;
        drawRoundedRectPath(ctx, bugX + 28 + scoreTextWidth + 12, bugY + 11, 5, 22, 2.5);
        ctx.fill();

        ctx.fillStyle = '#f8fafc';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 19px "Space Mono", monospace';
        ctx.fillText(scoreLabel, bugX + 28, bugY + bugH / 2 + 1);

        const divX = bugX + 28 + scoreTextWidth + 28;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.fillRect(divX, bugY + 10, 1.5, 24);

        ctx.fillStyle = '#39ff14';
        ctx.font = 'bold 16px "Space Mono", monospace';
        ctx.fillText(statusTag, divX + 12, bugY + bugH / 2 + 1);

        // 2. Top-Right TERMINALSOFTWARE.ONLINE Watermark
        const wmText = 'TERMINALSOFTWARE.ONLINE';
        ctx.font = 'bold 13px "Space Mono", monospace';
        const wmTextW = ctx.measureText ? ctx.measureText(wmText).width : 200;
        const wmW = wmTextW + 28;
        const wmH = 32;
        const wmX = width - wmW - 28;
        const wmY = 28;
        ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
        drawRoundedRectPath(ctx, wmX, wmY, wmW, wmH, 16);
        ctx.fill();
        ctx.strokeStyle = 'rgba(6, 182, 212, 0.4)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(wmText, wmX + 14, wmY + wmH / 2 + 1);

        // 3. Active Host Speaker Pill (Above Chyron)
        const speaker = String(overlay?.speaker || '').trim().toUpperCase();
        if (speaker === 'TONY' || speaker === 'MARCUS') {
            const isTony = speaker === 'TONY';
            const hostLabel = `${speaker} • ON MIC`;
            ctx.font = 'bold 14px "Space Mono", monospace';
            const hostW = (ctx.measureText ? ctx.measureText(hostLabel).width : 120) + 42;
            const hostH = 32;
            const hostX = 28;
            const hostY = height - 118;

            ctx.fillStyle = isTony ? 'rgba(8, 47, 73, 0.92)' : 'rgba(6, 78, 59, 0.92)';
            drawRoundedRectPath(ctx, hostX, hostY, hostW, hostH, 16);
            ctx.fill();
            ctx.strokeStyle = isTony ? '#22d3ee' : '#39ff14';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            ctx.fillStyle = isTony ? '#22d3ee' : '#39ff14';
            ctx.beginPath();
            ctx.arc(hostX + 16, hostY + hostH / 2, 4.5, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#f8fafc';
            ctx.fillText(hostLabel, hostX + 28, hostY + hostH / 2 + 1);
        }

        // 4. Bottom Highlight Play Chyron Bar
        const barH = 74;
        const barY = height - barH;
        const barGrad = ctx.createLinearGradient(0, barY, 0, height);
        barGrad.addColorStop(0, 'rgba(2, 6, 23, 0.90)');
        barGrad.addColorStop(1, 'rgba(2, 6, 23, 0.98)');
        ctx.fillStyle = barGrad;
        ctx.fillRect(0, barY, width, barH);

        ctx.fillStyle = '#06b6d4';
        ctx.fillRect(0, barY, width, 2);

        const playBadge = String(overlay?.playBadge || 'HIGHLIGHT').toUpperCase();
        ctx.font = 'bold 14px "Space Mono", monospace';
        const badgeTextW = ctx.measureText ? ctx.measureText(playBadge).width : 84;
        const badgeW = Math.min(200, badgeTextW + 24);
        const badgeX = 28;
        const badgeY = barY + 20;
        ctx.fillStyle = 'rgba(6, 182, 212, 0.2)';
        drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, 32, 8);
        ctx.fill();
        ctx.strokeStyle = 'rgba(6, 182, 212, 0.65)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = '#67e8f9';
        ctx.fillText(playBadge, badgeX + 12, badgeY + 17);

        const chyronRaw = String(overlay?.chyronText || overlay?.playText || `${awayAbbr} vs ${homeAbbr} Final Highlight`).trim();
        const textX = badgeX + badgeW + 18;
        const maxTextW = width - textX - 28;
        ctx.font = 'bold 19px "Inter", "Liberation Sans", sans-serif';
        const chyronFitted = truncateCanvasText(ctx, chyronRaw, maxTextW);
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(chyronFitted, textX, barY + 37);

        ctx.restore();
    }

    let activeExportState = null;

    function cleanupExportResources(exp) {
        if (!exp) return;
        if (exp.progressTimer) {
            clearInterval(exp.progressTimer);
            exp.progressTimer = null;
        }
        if (exp.safetyTimer) {
            clearTimeout(exp.safetyTimer);
            exp.safetyTimer = null;
        }
        if (activeSession && activeSession.exportHook === exp.exportHook) {
            activeSession.exportHook = null;
        }
        if (exp.audioSource) {
            try { exp.audioSource.onended = null; } catch (_e) {}
            try { exp.audioSource.stop(); } catch (_e) {}
            try { exp.audioSource.disconnect(); } catch (_e) {}
            exp.audioSource = null;
        }
        if (exp.mediaStream && typeof exp.mediaStream.getTracks === 'function') {
            exp.mediaStream.getTracks().forEach((tr) => {
                try { tr.stop(); } catch (_e) {}
            });
            exp.mediaStream = null;
        }
        if (exp.audioCtx) {
            try { exp.audioCtx.close(); } catch (_e) {}
            exp.audioCtx = null;
        }
        if (activeExportState === exp) {
            activeExportState = null;
        }
    }

    function cancelRecapExport() {
        const exp = activeExportState;
        if (!exp) return false;
        exp.cancelled = true;
        if (exp.mediaRecorder && exp.mediaRecorder.state !== 'inactive') {
            try { exp.mediaRecorder.stop(); } catch (_e) {}
        }
        cleanupExportResources(exp);
        return true;
    }

    async function startRecapExport(options = {}) {
        const session = activeSession;
        if (!session || session.disposed || !session.renderer || !session.renderer.domElement) {
            const err = new Error('Launch 3D Recap before exporting.');
            if (typeof options.onError === 'function') options.onError(err);
            throw err;
        }
        if (!isVideoExportSupported()) {
            const err = new Error('Browser video recording is not supported on this device.');
            if (typeof options.onError === 'function') options.onError(err);
            throw err;
        }

        const audioUrl = String(options.audioUrl || '').trim();
        if (!audioUrl) {
            const err = new Error('Load Tony & Marcus Recap Audio before exporting.');
            if (typeof options.onError === 'function') options.onError(err);
            throw err;
        }

        cancelRecapExport();

        const exp = {
            cancelled: false,
            audioCtx: null,
            audioSource: null,
            mediaStream: null,
            mediaRecorder: null,
            progressTimer: null,
            safetyTimer: null,
            exportHook: null
        };
        activeExportState = exp;

        try {
            const AudioCtxCtor = globalScope.AudioContext || globalScope.webkitAudioContext;
            if (!AudioCtxCtor) {
                throw new Error('Web Audio API unavailable for clip audio mixing.');
            }

            const audioRes = await fetch(audioUrl);
            if (!audioRes.ok) {
                throw new Error(`Audio fetch failed (HTTP ${audioRes.status})`);
            }
            const arrayBuf = await audioRes.arrayBuffer();
            if (exp.cancelled || activeSession !== session || session.disposed) return null;

            const audioCtx = new AudioCtxCtor();
            exp.audioCtx = audioCtx;
            if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
                await audioCtx.resume();
            }
            const decodedBuffer = await audioCtx.decodeAudioData(arrayBuf.slice(0));
            if (exp.cancelled || activeSession !== session || session.disposed) {
                cleanupExportResources(exp);
                return null;
            }

            const dest = audioCtx.createMediaStreamDestination();
            const source = audioCtx.createBufferSource();
            source.buffer = decodedBuffer;
            source.connect(dest);
            source.connect(audioCtx.destination);
            exp.audioSource = source;

            const compositeCanvas = document.createElement('canvas');
            compositeCanvas.width = 1280;
            compositeCanvas.height = 720;
            const ctx = compositeCanvas.getContext('2d');

            const drawComposite = () => {
                if (exp.cancelled || session.disposed || !session.renderer) return;
                const overlay = typeof options.getOverlayState === 'function'
                    ? (options.getOverlayState() || {})
                    : {};
                drawBroadcastExportFrame(ctx, session.renderer.domElement, {
                    awayAbbr: session.gameState?.away?.abbr,
                    homeAbbr: session.gameState?.home?.abbr,
                    awayScore: session.gameState?.away?.score,
                    homeScore: session.gameState?.home?.score,
                    awayColor: session.gameState?.away?.color,
                    homeColor: session.gameState?.home?.color,
                    statusTag: 'FINAL',
                    ...overlay
                }, 1280, 720);
            };

            drawComposite();
            exp.exportHook = drawComposite;
            session.exportHook = drawComposite;

            const videoStream = compositeCanvas.captureStream(30);
            const combinedStream = new globalScope.MediaStream([
                ...videoStream.getVideoTracks(),
                ...dest.stream.getAudioTracks()
            ]);
            exp.mediaStream = combinedStream;

            const chosen = selectRecorderMimeType();
            const recorderOpts = chosen.mimeType ? { mimeType: chosen.mimeType, videoBitsPerSecond: 4000000 } : undefined;
            const recorder = recorderOpts
                ? new globalScope.MediaRecorder(combinedStream, recorderOpts)
                : new globalScope.MediaRecorder(combinedStream);
            exp.mediaRecorder = recorder;

            const chunks = [];
            recorder.ondataavailable = (ev) => {
                if (ev && ev.data && ev.data.size > 0) {
                    chunks.push(ev.data);
                }
            };

            const durationSec = decodedBuffer.duration || 1;
            const awaySafe = String(session.gameState?.away?.abbr || 'away').replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'away';
            const homeSafe = String(session.gameState?.home?.abbr || 'home').replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'home';
            const filename = `terminal-recap-${awaySafe}-${homeSafe}.${chosen.ext}`;

            const completionPromise = new Promise((resolve, reject) => {
                recorder.onstop = () => {
                    const wasCancelled = exp.cancelled;
                    cleanupExportResources(exp);
                    if (wasCancelled) {
                        resolve(null);
                        return;
                    }
                    try {
                        const blob = new Blob(chunks, { type: chosen.mimeType || 'video/webm' });
                        const dlUrl = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = dlUrl;
                        a.download = filename;
                        a.style.display = 'none';
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        setTimeout(() => URL.revokeObjectURL(dlUrl), 10000);
                        if (typeof options.onComplete === 'function') {
                            options.onComplete({ filename, ext: chosen.ext, mimeType: chosen.mimeType, bytes: blob.size });
                        }
                        resolve({ filename, ext: chosen.ext, mimeType: chosen.mimeType, bytes: blob.size });
                    } catch (dlErr) {
                        if (typeof options.onError === 'function') options.onError(dlErr);
                        reject(dlErr);
                    }
                };
                recorder.onerror = (ev) => {
                    const recErr = ev?.error || new Error('MediaRecorder encoding error');
                    cleanupExportResources(exp);
                    if (typeof options.onError === 'function') options.onError(recErr);
                    reject(recErr);
                };
            });

            const startTime = audioCtx.currentTime;
            if (typeof options.onProgress === 'function') {
                options.onProgress(0, durationSec);
            }

            exp.progressTimer = setInterval(() => {
                if (exp.cancelled || !exp.audioCtx) return;
                const elapsed = Math.min(durationSec, Math.max(0, exp.audioCtx.currentTime - startTime));
                if (typeof options.onProgress === 'function') {
                    options.onProgress(elapsed, durationSec);
                }
            }, 140);

            const finalizeRecording = () => {
                if (exp.cancelled) return;
                if (exp.mediaRecorder && exp.mediaRecorder.state !== 'inactive') {
                    try { exp.mediaRecorder.stop(); } catch (_e) {}
                }
            };

            source.onended = finalizeRecording;
            exp.safetyTimer = setTimeout(finalizeRecording, Math.ceil((durationSec + 0.6) * 1000));

            recorder.start(250);
            source.start(0);
            return await completionPromise;
        } catch (err) {
            cleanupExportResources(exp);
            if (typeof options.onError === 'function') options.onError(err);
            throw err;
        }
    }

    const api = {
        THREE_CDN_URL,
        CAMERA_PRESETS,
        BASKETBALL_CAMERA_PRESETS,
        HOCKEY_CAMERA_PRESETS,
        RECORDER_MIME_CANDIDATES,
        mount,
        update,
        unmount,
        replay,
        cycleCameraPreset,
        isMounted: () => Boolean(activeSession && !activeSession.disposed),
        isVideoExportSupported,
        selectRecorderMimeType,
        drawBroadcastExportFrame,
        startRecapExport,
        cancelRecapExport,
        // Exported helpers for Node unit tests
        yardToWorldX,
        ensureSafeJerseyContrast,
        getStudioGlowColor,
        getStudioSurfacePaintColor,
        getThemeColors,
        buildStudioDioramaStage,
        extractTacklerName,
        extractPlayTargetLabel,
        parsePlayDirectionAndType,
        isNonScrimmagePlay,
        formatScoreBugText,
        renderScoreBugHtml,
        normalizeGameState,
        getCameraPresetPose,
        getBasketballCameraPresetPose,
        getHockeyCameraPresetPose,
        buildOffenseDefenseFormations,
        evaluatePlayChoreography,
        parsePlaybookCall,
        renderPlaybookSvgDiagram,
        renderPlaybookCardHtml,
        formatPlayForSpeech,
        pickPreferredBroadcastVoice,
        extractBasketballDefenderName,
        parseBasketballPlay,
        resolveBasketballCourtSpot,
        buildBasketballFormations,
        evaluateBasketballChoreography,
        renderBasketballShotChartSvg,
        renderBasketballShotChartCardHtml,
        formatBasketballPlayForSpeech,
        parseHockeyPlay,
        resolveHockeyIceSpot,
        buildHockeyFormations,
        evaluateHockeyChoreography,
        renderHockeyShotChartSvg,
        renderHockeyShotChartCardHtml,
        formatHockeyPlayForSpeech
    };

    if (typeof window !== 'undefined') {
        window.TerminalGamecast3D = api;
    }
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
