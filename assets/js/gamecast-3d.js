// assets/js/gamecast-3d.js
// Terminal Software — Lazy-Loaded Procedural Three.js 3D Stadium Football Gamecast
// Dynamically imports Three.js 0.188.0 only when mounted. Zero page-load overhead.

(function (globalScope) {
    'use strict';

    const THREE_CDN_URL = 'https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.js';
    const CAMERA_PRESETS = ['Broadcast', 'All-22 Overhead', 'Endzone'];

    // =========================================================================
    // 1. PURE TELEMETRY & GEOMETRY MATH HELPERS (TESTABLE VIA node:test)
    // =========================================================================

    function clampNum(val, min, max) {
        const n = Number(val);
        if (!Number.isFinite(n)) return min;
        return Math.max(min, Math.min(max, n));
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
     * Extract target player + outcome callout label (e.g. "R. Odunze (TOUCHDOWN)")
     * directly from play-by-play text for the floating 3D target pill.
     */
    function extractPlayTargetLabel(text, badge, yards) {
        const clean = String(text || '').replace(/^\([^)]+\)\s*/, '').trim();
        let player = '';
        // Pass target: "pass ... to R. Odunze" or "intended for S. Williams"
        const passToMatch = clean.match(/\b(?:pass(?:\s+\w+)*\s+to|intended\s+for)\s+([A-Z][A-Za-z'.-]*(?:\s+[A-Z][A-Za-z'.-]+){0,2}?)(?=\s+(?:for|at|to|pushed|ran|ob|is|was|TOUCHDOWN|INTERCEPTED|,|$))/i);
        if (passToMatch && passToMatch[1]) {
            player = passToMatch[1].trim();
        } else {
            // Rush / ball carrier at start: "K. Monangai right end..."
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
     * Parse play type badge and lateral/depth field target from play text + type.
     */
    function parsePlayDirectionAndType(lastPlay = {}, attackDir = 1) {
        const text = String(lastPlay?.text || '').trim();
        const type = String(lastPlay?.type || '').trim();
        const lower = `${type} ${text}`.toLowerCase();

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
        const isPass = !isSack && (/\bpass\b|\bcomplete\b|\bincomplete\b|\bthrown\b/.test(lower));
        const isRush = !isPass && !isFieldGoal && !isPunt && !isKickoff && (
            /\brush(?:es|ed|ing)?\b|\brun\b|\bscramble\b|\bup the middle\b|\bleft guard\b|\bright guard\b|\bleft tackle\b|\bright tackle\b|\bleft end\b|\bright end\b/.test(lower)
        );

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

        // Lateral factor from offense perspective: -1 (offense left) to +1 (offense right)
        let lateralFactor = 0;
        let depth = 'short';
        if (/\bdeep\b/.test(lower)) depth = 'deep';

        if (/\bdeep left\b/.test(lower)) lateralFactor = -0.62;
        else if (/\bdeep right\b/.test(lower)) lateralFactor = 0.62;
        else if (/\bshort left\b/.test(lower)) lateralFactor = -0.48;
        else if (/\bshort right\b/.test(lower)) lateralFactor = 0.48;
        else if (/\bleft end\b|\bleft sideline\b/.test(lower)) lateralFactor = -0.74;
        else if (/\bright end\b|\bright sideline\b/.test(lower)) lateralFactor = 0.74;
        else if (/\bleft tackle\b|\bleft guard\b|\bleft\b/.test(lower)) lateralFactor = -0.40;
        else if (/\bright tackle\b|\bright guard\b|\bright\b/.test(lower)) lateralFactor = 0.40;
        else if (/\bmiddle\b/.test(lower)) lateralFactor = 0;

        // World Z: Away (attackDir > 0) faces +X so offense left is -Z; Home (attackDir < 0) faces -X so offense left is +Z
        const sideSign = attackDir >= 0 ? 1 : -1;
        const targetZ = clampNum(lateralFactor * sideSign * 22, -23, 23);

        let category = 'play';
        if (isPass) category = 'pass';
        else if (isRush || isSack) category = 'rush';
        else if (isFieldGoal || isPunt || isKickoff) category = 'kick';

        const targetLabel = extractPlayTargetLabel(text, badge, lastPlay?.yards);

        return {
            badge,
            category,
            depth,
            lateralFactor,
            targetZ,
            isTouchdown,
            isTurnover,
            isIncomplete,
            isScoring: Boolean(lastPlay?.isScoring) || isTouchdown,
            targetLabel
        };
    }

    function formatPeriodClockLabel(period, clock) {
        const p = Number(period) || 1;
        const pLabel = p <= 4 ? `Q${p}` : (p === 5 ? 'OT' : `${p - 4}OT`);
        const clk = String(clock || '').trim();
        return clk ? `${pLabel} ${clk}` : pLabel;
    }

    function formatScoreBugText(gameState) {
        const awayAbbr = String(gameState?.away?.abbr || 'AWY').toUpperCase();
        const homeAbbr = String(gameState?.home?.abbr || 'HME').toUpperCase();
        const awayScore = gameState?.away?.score !== undefined && gameState?.away?.score !== null ? gameState.away.score : 0;
        const homeScore = gameState?.home?.score !== undefined && gameState?.home?.score !== null ? gameState.home.score : 0;
        const clockPart = formatPeriodClockLabel(gameState?.period, gameState?.clock);
        return `${awayAbbr} ${awayScore} - ${homeScore} ${homeAbbr} • ${clockPart}`;
    }

    function normalizeGameState(rawState = {}) {
        const awayAbbr = String(rawState?.away?.abbr || 'AWY').trim().toUpperCase() || 'AWY';
        const homeAbbr = String(rawState?.home?.abbr || 'HME').trim().toUpperCase() || 'HME';
        const awayContrast = ensureSafeJerseyContrast(rawState?.away?.color, rawState?.away?.altColor, '#0284c7', '#e2e8f0');
        const homeContrast = ensureSafeJerseyContrast(rawState?.home?.color, rawState?.home?.altColor, '#16a34a', '#f8fafc');

        const possAbbr = String(rawState?.possessionAbbr || awayAbbr).trim().toUpperCase();
        let attackDir = Number(rawState?.attackDir);
        if (attackDir !== 1 && attackDir !== -1) {
            attackDir = possAbbr === homeAbbr ? -1 : 1;
        }

        const endYardLine = clampNum(rawState?.endYardLine ?? 50, 0, 100);
        const startYardLine = rawState?.startYardLine !== null && rawState?.startYardLine !== undefined
            ? clampNum(rawState.startYardLine, 0, 100)
            : endYardLine;
        const firstDownYardLine = rawState?.firstDownYardLine !== null && rawState?.firstDownYardLine !== undefined
            ? clampNum(rawState.firstDownYardLine, 0, 100)
            : null;

        const rawLast = rawState?.lastPlay || {};
        return {
            away: {
                abbr: awayAbbr,
                color: awayContrast.primary,
                altColor: awayContrast.alt,
                score: Number.isFinite(Number(rawState?.away?.score)) ? Number(rawState.away.score) : 0
            },
            home: {
                abbr: homeAbbr,
                color: homeContrast.primary,
                altColor: homeContrast.alt,
                score: Number.isFinite(Number(rawState?.home?.score)) ? Number(rawState.home.score) : 0
            },
            clock: String(rawState?.clock || '').trim(),
            period: Number(rawState?.period || 1) || 1,
            possessionAbbr: possAbbr,
            possessionSide: possAbbr === homeAbbr ? 'home' : 'away',
            attackDir,
            downDistance: String(rawState?.downDistance || 'LIVE SNAP').trim(),
            ballOnText: String(rawState?.ballOnText || '50').trim(),
            startYardLine,
            endYardLine,
            firstDownYardLine,
            lastPlay: {
                id: String(rawLast.id || ''),
                text: String(rawLast.text || 'Live snap telemetry synced.').replace(/espn/gi, 'Terminal').trim(),
                type: String(rawLast.type || '').replace(/espn/gi, 'Terminal').trim(),
                yards: Number.isFinite(Number(rawLast.yards)) ? Number(rawLast.yards) : Math.round((endYardLine - startYardLine) * attackDir),
                isScoring: Boolean(rawLast.isScoring),
                isTouchdown: Boolean(rawLast.isTouchdown),
                isTurnover: Boolean(rawLast.isTurnover)
            }
        };
    }

    function getCameraPresetPose(presetName, losX, targetX, attackDir) {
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
        // Default: Panoramic Stadium Broadcast framing full curved bowl, upper roof canopy, midfield logo, & goalposts
        return {
            position: { x: clampNum(focusX - dir * 20, -52, 52), y: 36, z: 54 },
            lookAt: { x: clampNum(focusX + dir * 7, -44, 44), y: 2.0, z: -4 }
        };
    }

    /**
     * Build 11 Offensive & 11 Defensive slots in world X/Z anchored at startYardLine.
     * Index 10 of offense is the highlighted skill player (RB for rush, WR for pass).
     */
    function buildOffenseDefenseFormations(anchorYardLine, attackDir, playInfo) {
        const dir = attackDir >= 0 ? 1 : -1;
        const losX = yardToWorldX(anchorYardLine);
        const clampX = (x) => clampNum(x, -56, 56);
        const clampZ = (z) => clampNum(z, -24.5, 24.5);

        const offOffsets = [
            { role: 'C', dx: -0.9, dz: 0 },
            { role: 'LG', dx: -1.1, dz: -2.1 },
            { role: 'RG', dx: -1.1, dz: 2.1 },
            { role: 'LT', dx: -1.3, dz: -4.2 },
            { role: 'RT', dx: -1.3, dz: 4.2 },
            { role: 'TE', dx: -1.5, dz: 6.4 },
            { role: 'QB', dx: -5.0, dz: 0 },
            { role: 'WR_SLOT', dx: -2.2, dz: -9.5 },
            { role: 'WR_X', dx: -1.3, dz: -16.8 },
            { role: 'RB', dx: -6.4, dz: 2.3 },
            { role: 'WR_Z', dx: -1.5, dz: 16.5 }
        ];

        const sideSign = dir;
        const targetIsLeft = (playInfo?.lateralFactor || 0) < -0.15;
        const isRush = playInfo?.category === 'rush';
        const highlightedOffIdx = isRush ? 9 : (targetIsLeft ? 8 : 10);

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

        const defense = defOffsets.map((p) => ({
            role: p.role,
            x: clampX(losX + p.dx * dir),
            z: clampZ(p.dz * sideSign),
            isTarget: false
        }));

        return { offense, defense, highlightedOffIdx, losX };
    }

    // =========================================================================
    // 2. THREE.JS PROCEDURAL STADIUM ENGINE (LAZY-LOADED ONLY ON MOUNT)
    // =========================================================================

    let threePromise = null;
    function loadThreeModule() {
        if (!threePromise) {
            threePromise = import(THREE_CDN_URL);
        }
        return threePromise;
    }

    let activeSession = null;

    /**
     * Sample a smooth rounded-rectangle / super-ellipse stadium perimeter point.
     * Exponent n=4 gives crisp straight sidelines/endzones with sweeping curved corners.
     */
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

    /**
     * Build a continuous 360-degree sloped bowl / fascia ring BufferGeometry.
     */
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

    function createFieldCanvasTexture(THREE, gameState) {
        const canvas = document.createElement('canvas');
        canvas.width = 2048;
        canvas.height = 1024;
        const ctx = canvas.getContext('2d');
        const W = canvas.width;
        const H = canvas.height;

        // 120 yards total: 10yd Away EZ + 100yd Field + 10yd Home EZ
        const ezW = W / 12;
        const fieldW = W - ezW * 2;

        // Rich alternating 5-yard mowed turf bands
        const numStripes = 24;
        const stripeW = W / numStripes;
        for (let i = 0; i < numStripes; i++) {
            ctx.fillStyle = i % 2 === 0 ? '#134e2a' : '#185e33';
            ctx.fillRect(i * stripeW, 0, stripeW + 1, H);
        }

        // Subtle turf grain texture
        ctx.fillStyle = 'rgba(255,255,255,0.018)';
        for (let y = 0; y < H; y += 6) {
            ctx.fillRect(0, y, W, 2);
        }

        // Paint Left Endzone (Away) & Right Endzone (Home) with team primary color + diagonal accent pattern
        const paintEndzone = (startX, endX, primaryHex, altHex, abbr, rotRad) => {
            ctx.save();
            ctx.fillStyle = primaryHex;
            ctx.globalAlpha = 0.88;
            ctx.fillRect(startX, 0, endX - startX, H);

            ctx.beginPath();
            ctx.rect(startX, 0, endX - startX, H);
            ctx.clip();
            ctx.globalAlpha = 0.16;
            ctx.fillStyle = altHex;
            for (let s = startX - H; s < endX + H; s += 42) {
                ctx.beginPath();
                ctx.moveTo(s, 0);
                ctx.lineTo(s + 18, 0);
                ctx.lineTo(s - H + 18, H);
                ctx.lineTo(s - H, H);
                ctx.closePath();
                ctx.fill();
            }

            // Crisp inner endzone white box frame
            ctx.globalAlpha = 0.9;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 8;
            ctx.strokeRect(startX + 10, 10, (endX - startX) - 20, H - 20);

            // Bold endzone wordmark
            ctx.translate((startX + endX) * 0.5, H * 0.5);
            ctx.rotate(rotRad);
            ctx.font = '900 108px "Oswald", "Impact", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineWidth = 10;
            ctx.strokeStyle = altHex;
            ctx.strokeText(abbr, 0, 0);
            ctx.fillStyle = '#ffffff';
            ctx.fillText(abbr, 0, 0);
            ctx.restore();
        };

        paintEndzone(0, ezW, gameState.away.color, gameState.away.altColor, gameState.away.abbr.slice(0, 6), -Math.PI / 2);
        paintEndzone(W - ezW, W, gameState.home.color, gameState.home.altColor, gameState.home.abbr.slice(0, 6), Math.PI / 2);

        // White outer sidelines & endlines
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 14;
        ctx.strokeRect(6, 6, W - 12, H - 12);

        // Goal lines + 5-yard lines
        for (let yd = 0; yd <= 100; yd += 5) {
            const x = ezW + (yd / 100) * fieldW;
            const isGoal = yd === 0 || yd === 100;
            const isMid = yd === 50;
            ctx.strokeStyle = isGoal ? '#ffffff' : (isMid ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.78)');
            ctx.lineWidth = isGoal ? 9 : (isMid ? 5.5 : 3.2);
            ctx.beginPath();
            ctx.moveTo(x, 8);
            ctx.lineTo(x, H - 8);
            ctx.stroke();
        }

        // 1-yard sideline & inner hash marks
        ctx.strokeStyle = 'rgba(255,255,255,0.72)';
        ctx.lineWidth = 2.4;
        const topHashY = H * 0.37;
        const botHashY = H * 0.63;
        for (let yd = 1; yd < 100; yd++) {
            if (yd % 5 === 0) continue;
            const x = ezW + (yd / 100) * fieldW;
            ctx.beginPath();
            ctx.moveTo(x, 14);
            ctx.lineTo(x, 30);
            ctx.moveTo(x, H - 30);
            ctx.lineTo(x, H - 14);
            ctx.moveTo(x, topHashY - 8);
            ctx.lineTo(x, topHashY + 8);
            ctx.moveTo(x, botHashY - 8);
            ctx.lineTo(x, botHashY + 8);
            ctx.stroke();
        }

        // Yard Numbers (10 - 50 - 10) with directional triangles
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.font = '900 46px "Oswald", "Arial Black", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let yd = 10; yd <= 90; yd += 10) {
            const label = yd <= 50 ? String(yd) : String(100 - yd);
            const x = ezW + (yd / 100) * fieldW;
            ctx.fillText(label, x, H * 0.845);
            if (yd !== 50) {
                const triDir = yd < 50 ? -1 : 1;
                const tx = x + triDir * 36;
                ctx.beginPath();
                ctx.moveTo(tx + triDir * 8, H * 0.845);
                ctx.lineTo(tx - triDir * 4, H * 0.845 - 8);
                ctx.lineTo(tx - triDir * 4, H * 0.845 + 8);
                ctx.closePath();
                ctx.fill();
            }
            ctx.save();
            ctx.translate(x, H * 0.155);
            ctx.rotate(Math.PI);
            ctx.fillText(label, 0, 0);
            ctx.restore();
        }
        ctx.restore();

        // Bold 50-Yard Midfield Home Team Crest (100% procedural to guarantee zero CORS WebGL taint)
        ctx.save();
        ctx.translate(W / 2, H / 2);
        // Outer glow ring
        ctx.fillStyle = gameState.home.color;
        ctx.beginPath();
        ctx.arc(0, 0, 74, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 7;
        ctx.strokeStyle = gameState.home.altColor;
        ctx.stroke();

        // Inner dark contrast emblem
        ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
        ctx.beginPath();
        ctx.arc(0, 0, 56, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 44px "Oswald", "Impact", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(gameState.home.abbr.slice(0, 4), 0, 2);
        ctx.restore();

        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        return tex;
    }

    function createCrowdCanvasTexture(THREE, awayColor, homeColor) {
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#0a111f';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Stepped concrete row lines
        ctx.fillStyle = '#131d31';
        for (let y = 0; y < canvas.height; y += 8) {
            ctx.fillRect(0, y, canvas.width, 3);
        }

        // Stadium crowd dots + aisle dividers
        const palette = [homeColor, awayColor, '#f8fafc', '#38bdf8', '#f59e0b', '#64748b', '#475569'];
        for (let y = 3; y < canvas.height; y += 6) {
            for (let x = 2; x < canvas.width; x += 5) {
                if (x % 128 < 6) continue; // Stairwell aisle gap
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

        // Glowing top & bottom LED accent trim
        ctx.fillStyle = '#06b6d4';
        ctx.fillRect(0, 2, canvas.width, 4);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(0, canvas.height - 6, canvas.width, 4);

        ctx.font = '900 26px "Space Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const segments = [
            `${gameState.away.abbr} @ ${gameState.home.abbr}`,
            'TERMINAL MATRIX // 3D STADIUM',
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

    function createPlayerMeshFactory(THREE, registry, sharedGeo) {
        return function makePlayer(jerseyHex, helmetHex, pantsHex, trimHex) {
            const group = new THREE.Group();

            const matShadow = trackDisposable(registry, new THREE.MeshBasicMaterial({
                color: 0x020617,
                transparent: true,
                opacity: 0.48,
                depthWrite: false
            }));
            const shadow = new THREE.Mesh(sharedGeo.shadowDisc, matShadow);
            shadow.rotation.x = -Math.PI / 2;
            shadow.position.y = 0.03;
            group.add(shadow);

            const matPants = trackDisposable(registry, new THREE.MeshStandardMaterial({
                color: pantsHex,
                roughness: 0.6,
                metalness: 0.1
            }));
            const legs = new THREE.Mesh(sharedGeo.legs, matPants);
            legs.position.y = 0.62;
            group.add(legs);

            const matJersey = trackDisposable(registry, new THREE.MeshStandardMaterial({
                color: jerseyHex,
                roughness: 0.42,
                metalness: 0.16
            }));
            const torso = new THREE.Mesh(sharedGeo.torso, matJersey);
            torso.position.y = 1.65;
            torso.scale.set(1.24, 1.0, 0.9);
            group.add(torso);

            const matHelmet = trackDisposable(registry, new THREE.MeshStandardMaterial({
                color: helmetHex,
                roughness: 0.25,
                metalness: 0.58
            }));
            const helmet = new THREE.Mesh(sharedGeo.helmet, matHelmet);
            helmet.position.y = 2.62;
            group.add(helmet);

            const matVisor = trackDisposable(registry, new THREE.MeshBasicMaterial({ color: trimHex || 0x0f172a }));
            const visor = new THREE.Mesh(sharedGeo.visor, matVisor);
            visor.position.set(0.32, 2.58, 0);
            group.add(visor);

            return group;
        };
    }

    function createGoalpostGroup(THREE, registry, xPos) {
        const group = new THREE.Group();
        const mat = trackDisposable(registry, new THREE.MeshStandardMaterial({
            color: 0xfacc15,
            emissive: 0x854d0e,
            emissiveIntensity: 0.35,
            roughness: 0.28,
            metalness: 0.65
        }));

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
            skyHex: isLight ? 0xcbd5e1 : 0x030712,
            fogHex: isLight ? 0xcbd5e1 : 0x030712,
            bowlHex: isLight ? 0x94a3b8 : 0xffffff,
            ambientIntensity: isLight ? 1.65 : 0.92,
            sunIntensity: isLight ? 1.95 : 1.5,
            rimIntensity: isLight ? 0.55 : 1.05
        };
    }

    function getBadgeStyleClass(playInfo) {
        if (playInfo.isTouchdown) return 'bg-emerald-500/20 border-neon/70 text-neon';
        if (playInfo.isTurnover || playInfo.badge === 'PENALTY') return 'bg-red-500/20 border-red-400/70 text-red-300';
        return 'bg-cyanAccent/20 border-cyanAccent/60 text-cyanAccent';
    }

    function buildHudAndTickerMarkup(gameState, presetName) {
        const awayUpper = escapeHudHtml(gameState.away.abbr);
        const homeUpper = escapeHudHtml(gameState.home.abbr);
        const awayScore = escapeHudHtml(String(gameState.away.score));
        const homeScore = escapeHudHtml(String(gameState.home.score));
        const clockLabel = escapeHudHtml(formatPeriodClockLabel(gameState.period, gameState.clock));
        const fullScoreBug = escapeHudHtml(formatScoreBugText(gameState));

        const playInfo = parsePlayDirectionAndType(gameState.lastPlay, gameState.attackDir);
        const badgeColorCls = getBadgeStyleClass(playInfo);
        const possHome = gameState.possessionSide === 'home';

        return {
            hudHtml: `
                <div data-gamecast-3d-hud="true" class="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-3 overflow-hidden">
                    <!-- Top Bar: Score Bug (Left) + Orbit Hint (Right) -->
                    <div class="flex items-start justify-between gap-2">
                        <div id="gamecast-3d-scorebug" title="${fullScoreBug}" style="background:rgba(9,15,26,0.9); color:#f8fafc; border-color:rgba(255,255,255,0.2);" class="pointer-events-auto inline-flex flex-col px-3 py-1.5 rounded-lg backdrop-blur-md border font-mono shadow-xl">
                            <div class="flex items-center gap-1.5 text-[11px] sm:text-xs font-black tracking-wider leading-tight">
                                <span class="w-1.5 h-1.5 rounded-full bg-neon animate-pulse shrink-0"></span>
                                <span style="color:${!possHome ? '#22d3ee' : '#f8fafc'};">${awayUpper} ${awayScore}</span>
                                <span style="color:#64748b;">-</span>
                                <span style="color:${possHome ? '#fbbf24' : '#f8fafc'};">${homeScore} ${homeUpper}</span>
                            </div>
                            <span id="gamecast-3d-scorebug-text" class="sr-only">${fullScoreBug}</span>
                            <span id="gamecast-3d-scorebug-clock" style="color:#94a3b8;" class="text-[9px] font-bold tracking-widest mt-0.5">${clockLabel}</span>
                        </div>
                        <span style="background:rgba(9,15,26,0.78); color:#cbd5e1; border-color:rgba(255,255,255,0.14);" class="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md backdrop-blur-sm border font-mono text-[9px] uppercase tracking-widest">
                            DRAG TO ORBIT
                        </span>
                    </div>

                    <!-- Floating Target Callout Pill (Positioned dynamically in screen space) -->
                    <div id="gamecast-3d-target-callout" class="pointer-events-none absolute hidden flex-col items-center -translate-x-1/2 -translate-y-full z-10">
                        <div style="background:rgba(9,15,26,0.92); color:#f8fafc; border-color:rgba(255,255,255,0.28);" class="px-2.5 py-1 rounded-md border backdrop-blur-md font-mono text-[9px] sm:text-[10px] font-black tracking-wide whitespace-nowrap shadow-[0_4px_16px_rgba(0,0,0,0.65)]">
                            <span id="gamecast-3d-target-label">${escapeHudHtml(playInfo.targetLabel)}</span>
                        </div>
                        <div class="w-px h-4 bg-gradient-to-b from-white/80 to-cyanAccent/30"></div>
                    </div>

                    <!-- Bottom Bar: Replay (Left) + Camera Preset (Right) -->
                    <div class="flex items-end justify-between gap-2">
                        <button
                            type="button"
                            id="gamecast-3d-replay-btn"
                            style="background:rgba(9,15,26,0.88); color:#f8fafc; border-color:rgba(255,255,255,0.22);"
                            class="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:border-cyanAccent/70 font-mono text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer shadow-lg"
                        >
                            <span>&#8635; REPLAY</span>
                        </button>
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
            `,
            tickerHtml: `
                <div class="flex items-center gap-2 px-3 py-1.5 mt-2 rounded-lg bg-black/75 border border-white/10 font-mono text-[10px] sm:text-[11px] min-w-0">
                    <span id="gamecast-3d-play-badge" class="px-1.5 py-0.5 rounded border font-black uppercase tracking-wider shrink-0 ${badgeColorCls}">${escapeHudHtml(playInfo.badge)}</span>
                    <span id="gamecast-3d-play-text" class="text-slate-200 truncate">${escapeHudHtml(gameState.lastPlay.text)}</span>
                </div>
            `
        };
    }

    // =========================================================================
    // 3. PUBLIC LIFECYCLE API: mount / update / unmount / replay / cycleCameraPreset
    // =========================================================================

    function disposeSession(session) {
        if (!session) return;
        session.disposed = true;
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
        }
    }

    async function mount(containerEl, rawGameState) {
        if (!containerEl) return null;

        unmount();

        const gameState = normalizeGameState(rawGameState);
        const mountToken = {};

        containerEl.innerHTML = `
            <div data-gamecast-3d-loader="true" class="absolute inset-0 flex flex-col items-center justify-center bg-[#020617] text-center p-4">
                <div class="w-8 h-8 border-2 border-cyanAccent/30 border-t-cyanAccent rounded-full animate-spin mb-2"></div>
                <span class="font-mono text-[10px] font-bold text-cyanAccent uppercase tracking-widest">Initializing 3D Stadium...</span>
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
            fieldMesh: null,
            fieldTexture: null,
            crowdTexture: null,
            ribbonMesh: null,
            ribbonTexture: null,
            bowlMeshes: [],
            lights: {},
            losGroup: null,
            firstDownGroup: null,
            offenseMeshes: [],
            defenseMeshes: [],
            targetRingMesh: null,
            targetOuterRingMesh: null,
            targetGlowDiscMesh: null,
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
            disposed: false,
            gameState,
            presetIdx: 0,
            orbitYaw: 0,
            orbitPitch: 0,
            isDragging: false,
            dragLastX: 0,
            dragLastY: 0,
            animProgress: 0,
            animStartMs: 0,
            animDurationMs: 2600,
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
                        <span class="font-mono text-xs font-bold text-red-400 uppercase tracking-wider mb-1">3D Stadium Engine Unavailable</span>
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
                    <span class="font-mono text-[10px] text-slate-400">Switch back to 2D view for live field telemetry.</span>
                </div>
            `;
            activeSession = null;
            return null;
        }

        renderer.setPixelRatio(Math.min(globalScope.devicePixelRatio || 1, 2));
        renderer.setSize(width, height, false);
        renderer.domElement.className = 'block w-full h-full touch-none select-none cursor-grab active:cursor-grabbing';
        renderer.domElement.setAttribute('aria-label', 'Interactive 3D Stadium Gamecast');
        session.renderer = renderer;

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(theme.skyHex);
        scene.fog = new THREE.FogExp2(theme.fogHex, 0.0026);
        session.scene = scene;

        const camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 480);
        session.camera = camera;

        // Stadium Lighting (Bright field lights + cool cyan night rim)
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

        session.lights = { ambientLight, sunLight, rimLight };

        // Playing Field (120 x 53.3)
        session.fieldTexture = createFieldCanvasTexture(THREE, gameState);
        const fieldGeo = trackDisposable(session.disposables, new THREE.PlaneGeometry(120, 53.3));
        const fieldMat = trackDisposable(session.disposables, new THREE.MeshStandardMaterial({
            map: session.fieldTexture,
            roughness: 0.85,
            metalness: 0.04
        }));
        const fieldMesh = new THREE.Mesh(fieldGeo, fieldMat);
        fieldMesh.rotation.x = -Math.PI / 2;
        scene.add(fieldMesh);
        session.fieldMesh = fieldMesh;

        // Sideline Track & Apron + Orange Endzone Corner Pylons
        const apronGeo = trackDisposable(session.disposables, new THREE.PlaneGeometry(190, 130));
        const apronMat = trackDisposable(session.disposables, new THREE.MeshStandardMaterial({
            color: 0x0b1220,
            roughness: 0.94,
            metalness: 0.06
        }));
        const apronMesh = new THREE.Mesh(apronGeo, apronMat);
        apronMesh.rotation.x = -Math.PI / 2;
        apronMesh.position.y = -0.04;
        scene.add(apronMesh);

        // White Sideline Limit Box
        const borderGeo = trackDisposable(session.disposables, new THREE.RingGeometry(1, 1.01, 4));
        void borderGeo; // keep clean
        const benchGeo = trackDisposable(session.disposables, new THREE.BoxGeometry(22, 0.9, 1.8));
        const benchMat = trackDisposable(session.disposables, new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 }));
        [[-15, -30.5], [15, -30.5], [-15, 30.5], [15, 30.5]].forEach(([bx, bz]) => {
            const bench = new THREE.Mesh(benchGeo, benchMat);
            bench.position.set(bx, 0.45, bz);
            scene.add(bench);
        });

        // Neon Orange Endzone Pylons
        const pylonGeo = trackDisposable(session.disposables, new THREE.BoxGeometry(0.42, 1.05, 0.42));
        const pylonMat = trackDisposable(session.disposables, new THREE.MeshStandardMaterial({
            color: 0xf97316,
            emissive: 0xea580c,
            emissiveIntensity: 0.4
        }));
        [[-50, -26.6], [-50, 26.6], [50, -26.6], [50, 26.6], [-60, -26.6], [-60, 26.6], [60, -26.6], [60, 26.6]].forEach(([px, pz]) => {
            const pylon = new THREE.Mesh(pylonGeo, pylonMat);
            pylon.position.set(px, 0.52, pz);
            scene.add(pylon);
        });

        // 360-DEGREE ENCLOSED MULTI-TIERED CURVED STADIUM BOWL
        session.crowdTexture = createCrowdCanvasTexture(THREE, gameState.away.color, gameState.home.color);
        const bowlMat = trackDisposable(session.disposables, new THREE.MeshStandardMaterial({
            color: theme.bowlHex,
            map: session.crowdTexture,
            roughness: 0.85,
            metalness: 0.12,
            side: THREE.DoubleSide
        }));

        // Sideline Retaining Wall (Field -> Lower Bowl)
        const wallGeo = trackDisposable(session.disposables, createStadiumTierGeometry(THREE, 66, 33, 0, 68, 35, 2.2, 96, 12));
        const wallMat = trackDisposable(session.disposables, new THREE.MeshStandardMaterial({
            color: 0x1e293b,
            roughness: 0.7,
            metalness: 0.3,
            side: THREE.DoubleSide
        }));
        scene.add(new THREE.Mesh(wallGeo, wallMat));

        // Lower Seating Bowl
        const lowerTierGeo = trackDisposable(session.disposables, createStadiumTierGeometry(THREE, 68, 35, 2.2, 84, 48, 12.5, 96, 14));
        const lowerTier = new THREE.Mesh(lowerTierGeo, bowlMat);
        scene.add(lowerTier);
        session.bowlMeshes.push(lowerTier);

        // 360-Degree Illuminated LED Ribbon Board
        session.ribbonTexture = createRibbonBoardTexture(THREE, gameState);
        const ribbonGeo = trackDisposable(session.disposables, createStadiumTierGeometry(THREE, 84, 48, 12.5, 84.5, 48.5, 14.8, 96, 6));
        const ribbonMat = trackDisposable(session.disposables, new THREE.MeshBasicMaterial({
            map: session.ribbonTexture,
            side: THREE.DoubleSide
        }));
        const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
        scene.add(ribbonMesh);
        session.ribbonMesh = ribbonMesh;

        // Upper Seating Bowl
        const upperTierGeo = trackDisposable(session.disposables, createStadiumTierGeometry(THREE, 84.5, 48.5, 14.8, 102, 62, 26.8, 96, 16));
        const upperTier = new THREE.Mesh(upperTierGeo, bowlMat);
        scene.add(upperTier);
        session.bowlMeshes.push(upperTier);

        // Stadium Canopy Roof Ring + Structural Steel Truss Ribs + Floodlights
        const canopyGeo = trackDisposable(session.disposables, createStadiumTierGeometry(THREE, 92, 54, 28.5, 104, 64, 27.2, 96, 12));
        const canopyMat = trackDisposable(session.disposables, new THREE.MeshStandardMaterial({
            color: 0x1e293b,
            roughness: 0.5,
            metalness: 0.6,
            side: THREE.DoubleSide
        }));
        scene.add(new THREE.Mesh(canopyGeo, canopyMat));

        const ribGeo = trackDisposable(session.disposables, new THREE.BoxGeometry(0.9, 1.4, 15));
        const ribMat = trackDisposable(session.disposables, new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.4 }));
        const lightPodGeo = trackDisposable(session.disposables, new THREE.BoxGeometry(3.2, 0.9, 0.7));
        const lightPodMat = trackDisposable(session.disposables, new THREE.MeshBasicMaterial({ color: 0xe0f2fe }));

        const numRibs = 28;
        for (let r = 0; r < numRibs; r++) {
            const theta = (r / numRibs) * Math.PI * 2;
            const pEdge = stadiumRingPoint(theta, 95, 56.5);
            const rib = new THREE.Mesh(ribGeo, ribMat);
            rib.position.set(pEdge.x, 28.2, pEdge.z);
            rib.lookAt(0, 28.2, 0);
            scene.add(rib);

            // Bright Stadium Roof Floodlight Pods along canopy inner edge
            const pLight = stadiumRingPoint(theta, 90, 52.5);
            const pod = new THREE.Mesh(lightPodGeo, lightPodMat);
            pod.position.set(pLight.x, 27.8, pLight.z);
            pod.lookAt(0, 0, 0);
            scene.add(pod);
        }

        // 3D Yellow Uprights at both End Zones
        scene.add(createGoalpostGroup(THREE, session.disposables, -60));
        scene.add(createGoalpostGroup(THREE, session.disposables, 60));

        // Telemetry Laser Lines (LOS cyan + First Down amber)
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

        // Shared Player Geometries
        const sharedPlayerGeo = {
            shadowDisc: trackDisposable(session.disposables, new THREE.CircleGeometry(0.78, 14)),
            legs: trackDisposable(session.disposables, new THREE.CylinderGeometry(0.28, 0.24, 1.1, 10)),
            torso: trackDisposable(session.disposables, new THREE.CapsuleGeometry(0.36, 0.62, 6, 12)),
            helmet: trackDisposable(session.disposables, new THREE.SphereGeometry(0.34, 12, 10)),
            visor: trackDisposable(session.disposables, new THREE.BoxGeometry(0.16, 0.14, 0.34))
        };
        const makePlayer = createPlayerMeshFactory(THREE, session.disposables, sharedPlayerGeo);

        const buildSquads = () => {
            session.offenseMeshes.forEach((m) => scene.remove(m));
            session.defenseMeshes.forEach((m) => scene.remove(m));
            session.offenseMeshes = [];
            session.defenseMeshes = [];

            const st = session.gameState;
            const offTeam = st.possessionSide === 'home' ? st.home : st.away;
            const defTeam = st.possessionSide === 'home' ? st.away : st.home;
            const offIsHome = st.possessionSide === 'home';

            const offJersey = offIsHome ? offTeam.color : '#f8fafc';
            const offHelmet = offIsHome ? offTeam.altColor : offTeam.color;
            const defJersey = !offIsHome ? defTeam.color : '#f8fafc';
            const defHelmet = !offIsHome ? defTeam.altColor : defTeam.color;

            for (let i = 0; i < 11; i++) {
                const om = makePlayer(offJersey, offHelmet, '#e2e8f0', '#06b6d4');
                scene.add(om);
                session.offenseMeshes.push(om);

                const dm = makePlayer(defJersey, defHelmet, '#cbd5e1', '#1e293b');
                scene.add(dm);
                session.defenseMeshes.push(dm);
            }
        };
        session.buildSquads = buildSquads;
        buildSquads();

        // Active Ball Carrier / Target Concentric Ground Burst Rings
        const ringGeo = trackDisposable(session.disposables, new THREE.RingGeometry(0.95, 1.55, 28));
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

        const outerRingGeo = trackDisposable(session.disposables, new THREE.RingGeometry(2.0, 2.45, 32));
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

        const glowDiscGeo = trackDisposable(session.disposables, new THREE.CircleGeometry(2.1, 24));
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

        // 3D Football with Cyan Halo
        const fbGroup = new THREE.Group();
        const fbGeo = trackDisposable(session.disposables, new THREE.SphereGeometry(0.42, 14, 12));
        const fbMat = trackDisposable(session.disposables, new THREE.MeshStandardMaterial({
            color: 0x92400e,
            emissive: 0x06b6d4,
            emissiveIntensity: 0.55,
            roughness: 0.35
        }));
        const fbMesh = new THREE.Mesh(fbGeo, fbMat);
        fbMesh.scale.set(1.55, 0.92, 0.92);
        fbGroup.add(fbMesh);

        const fbHaloGeo = trackDisposable(session.disposables, new THREE.SphereGeometry(0.75, 12, 10));
        const fbHaloMat = trackDisposable(session.disposables, new THREE.MeshBasicMaterial({
            color: 0x22d3ee,
            transparent: true,
            opacity: 0.34,
            depthWrite: false
        }));
        const fbHalo = new THREE.Mesh(fbHaloGeo, fbHaloMat);
        fbHalo.scale.set(1.45, 0.95, 0.95);
        fbGroup.add(fbHalo);
        scene.add(fbGroup);
        session.footballGroup = fbGroup;

        // 3D Thick Glowing Tube Play Trajectory + Turf Shadow Trail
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

        // Touchdown Golden-Amber Vertical Light Beam (Outer Aura + Bright Inner Core)
        const tdPillarGeo = trackDisposable(session.disposables, new THREE.CylinderGeometry(1.5, 2.7, 56, 24, 1, true));
        const tdPillarMat = trackDisposable(session.disposables, new THREE.MeshBasicMaterial({
            color: 0xf59e0b,
            transparent: true,
            opacity: 0,
            side: THREE.DoubleSide,
            depthWrite: false
        }));
        const tdPillar = new THREE.Mesh(tdPillarGeo, tdPillarMat);
        tdPillar.position.y = 28;
        tdPillar.visible = false;
        scene.add(tdPillar);
        session.tdPillarMesh = tdPillar;

        const tdCoreGeo = trackDisposable(session.disposables, new THREE.CylinderGeometry(0.55, 1.05, 56, 20, 1, true));
        const tdCoreMat = trackDisposable(session.disposables, new THREE.MeshBasicMaterial({
            color: 0xfef08a,
            transparent: true,
            opacity: 0,
            side: THREE.DoubleSide,
            depthWrite: false
        }));
        const tdCore = new THREE.Mesh(tdCoreGeo, tdCoreMat);
        tdCore.position.y = 28;
        tdCore.visible = false;
        scene.add(tdCore);
        session.tdCorePillarMesh = tdCore;

        const tdRingGeo = trackDisposable(session.disposables, new THREE.RingGeometry(2.2, 4.4, 32));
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

        // Mount canvas + HUD overlay inside containerEl, plus ticker strip directly below containerEl
        containerEl.innerHTML = '';
        containerEl.appendChild(renderer.domElement);

        const initialMarkup = buildHudAndTickerMarkup(gameState, CAMERA_PRESETS[session.presetIdx]);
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
        };
        bindHudButtons();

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
            session.rafId = requestAnimationFrame(renderLoop);
        };
        session.rafId = requestAnimationFrame(renderLoop);

        return session;
    }

    function applyStateToScene(session, gameState, triggerAnim) {
        if (!session || session.disposed) return;
        const THREE = session.THREE;
        session.gameState = gameState;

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

        // Update HUD Scorebug, Target Callout Label & Single-Line Play Ticker
        const scoreBugContainer = session.containerEl.querySelector('#gamecast-3d-scorebug');
        if (scoreBugContainer) {
            const awayUpper = escapeHudHtml(gameState.away.abbr);
            const homeUpper = escapeHudHtml(gameState.home.abbr);
            const possHome = gameState.possessionSide === 'home';
            const topRow = scoreBugContainer.firstElementChild;
            if (topRow) {
                topRow.innerHTML = `
                    <span class="w-1.5 h-1.5 rounded-full bg-neon animate-pulse shrink-0"></span>
                    <span style="color:${!possHome ? '#22d3ee' : '#f8fafc'};">${awayUpper} ${escapeHudHtml(String(gameState.away.score))}</span>
                    <span style="color:#64748b;">-</span>
                    <span style="color:${possHome ? '#fbbf24' : '#f8fafc'};">${escapeHudHtml(String(gameState.home.score))} ${homeUpper}</span>
                `;
            }
            const srText = session.containerEl.querySelector('#gamecast-3d-scorebug-text');
            if (srText) srText.textContent = formatScoreBugText(gameState);
            const clkEl = session.containerEl.querySelector('#gamecast-3d-scorebug-clock');
            if (clkEl) clkEl.textContent = formatPeriodClockLabel(gameState.period, gameState.clock);
        }

        const playInfo = parsePlayDirectionAndType(gameState.lastPlay, gameState.attackDir);
        const calloutLabelEl = session.containerEl.querySelector('#gamecast-3d-target-label');
        if (calloutLabelEl) calloutLabelEl.textContent = playInfo.targetLabel;

        if (session.tickerEl) {
            const markup = buildHudAndTickerMarkup(gameState, CAMERA_PRESETS[session.presetIdx]);
            session.tickerEl.innerHTML = markup.tickerHtml;
        }

        const playKey = `${gameState.lastPlay.id}|${gameState.lastPlay.text}|${gameState.startYardLine}|${gameState.endYardLine}`;
        const isNewPlay = playKey !== session.lastPlayKey;
        session.lastPlayKey = playKey;

        const formation = buildOffenseDefenseFormations(gameState.startYardLine, gameState.attackDir, playInfo);
        formation.offense.forEach((slot, idx) => {
            const mesh = session.offenseMeshes[idx];
            if (!mesh) return;
            mesh.position.set(slot.x, 0, slot.z);
            mesh.rotation.y = gameState.attackDir >= 0 ? 0 : Math.PI;
        });
        formation.defense.forEach((slot, idx) => {
            const mesh = session.defenseMeshes[idx];
            if (!mesh) return;
            mesh.position.set(slot.x, 0, slot.z);
            mesh.rotation.y = gameState.attackDir >= 0 ? Math.PI : 0;
        });

        const qbSlot = formation.offense[6] || { x: formation.losX - 4 * gameState.attackDir, z: 0 };
        const runnerSlot = formation.offense[formation.highlightedOffIdx] || qbSlot;
        const startX = playInfo.category === 'pass' ? qbSlot.x : runnerSlot.x;
        const startZ = playInfo.category === 'pass' ? qbSlot.z : runnerSlot.z;
        const endX = yardToWorldX(gameState.endYardLine);
        const endZ = Math.abs(endX - formation.losX) < 1 && !playInfo.isTouchdown ? runnerSlot.z : playInfo.targetZ;

        const span = Math.hypot(endX - startX, endZ - startZ);
        const arcPeak = playInfo.category === 'pass'
            ? clampNum(5.5 + span * 0.28, 6.0, 15.0)
            : (playInfo.category === 'kick' ? clampNum(8.0 + span * 0.25, 8.5, 16.5) : 0);

        session.animParams = {
            playInfo,
            formation,
            startX,
            startZ,
            endX,
            endZ,
            runnerStartX: runnerSlot.x,
            runnerStartZ: runnerSlot.z,
            arcPeak
        };

        // Highlight target ring colors
        const ringColorHex = playInfo.isTouchdown ? 0xfbbf24 : (playInfo.category === 'rush' ? 0x39ff14 : 0x22d3ee);
        if (session.targetRingMesh) session.targetRingMesh.material.color.setHex(ringColorHex);
        if (session.targetOuterRingMesh) session.targetOuterRingMesh.material.color.setHex(ringColorHex);
        if (session.targetGlowDiscMesh) session.targetGlowDiscMesh.material.color.setHex(ringColorHex);

        // Build Thick 3D Tube Curves for Air Arc & Turf Trail
        if (THREE && span >= 1.5) {
            if (session.airTubeGeo) {
                session.airTubeGeo.dispose();
                session.airTubeGeo = null;
            }
            if (session.turfTubeGeo) {
                session.turfTubeGeo.dispose();
                session.turfTubeGeo = null;
            }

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
                const midX = (startX + endX) * 0.5;
                const midZ = (startZ + endZ) * 0.5;
                const airCurve = new THREE.QuadraticBezierCurve3(
                    new THREE.Vector3(startX, 1.8, startZ),
                    new THREE.Vector3(midX, 1.8 + arcPeak * 2, midZ),
                    new THREE.Vector3(endX, 1.4, endZ)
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

        if (triggerAnim || isNewPlay) {
            session.animStartMs = performance.now();
            session.animProgress = 0;
        }
    }

    function stepSceneAnimation(session, nowMs) {
        if (!session || session.disposed || !session.animParams) return;
        const p = session.animParams;
        const elapsed = Math.max(0, nowMs - session.animStartMs);
        const rawT = clampNum(elapsed / session.animDurationMs, 0, 1);
        const t = 1 - Math.pow(1 - rawT, 3);
        session.animProgress = rawT;

        const targetMesh = session.offenseMeshes[p.formation.highlightedOffIdx];
        let ballX = p.endX;
        let ballY = 0.7;
        let ballZ = p.endZ;

        if (p.playInfo.category === 'pass') {
            const recT = clampNum(rawT * 1.12, 0, 1);
            const recEase = 1 - Math.pow(1 - recT, 2.2);
            const rx = p.runnerStartX + (p.endX - p.runnerStartX) * recEase;
            const rz = p.runnerStartZ + (p.endZ - p.runnerStartZ) * recEase;
            if (targetMesh) targetMesh.position.set(rx, 0, rz);

            ballX = p.startX + (p.endX - p.startX) * t;
            ballZ = p.startZ + (p.endZ - p.startZ) * t;
            ballY = 1.8 + 4 * p.arcPeak * rawT * (1 - rawT);
            if (rawT >= 1) ballY = 1.45;
        } else if (p.playInfo.category === 'rush') {
            const curveZ = p.startZ + (p.endZ - p.startZ) * Math.sin(t * Math.PI * 0.5);
            ballX = p.startX + (p.endX - p.startX) * t;
            ballZ = curveZ;
            ballY = 1.55;
            if (targetMesh) targetMesh.position.set(ballX, 0, ballZ);
        } else if (p.playInfo.category === 'kick') {
            ballX = p.startX + (p.endX - p.startX) * t;
            ballZ = p.startZ + (p.endZ - p.startZ) * t;
            ballY = 0.5 + 4 * p.arcPeak * rawT * (1 - rawT);
        } else {
            ballX = p.endX;
            ballZ = p.endZ;
            ballY = 1.5;
            if (targetMesh) targetMesh.position.set(ballX, 0, ballZ);
        }

        if (session.footballGroup) {
            session.footballGroup.position.set(ballX, ballY, ballZ);
            session.footballGroup.rotation.z = p.playInfo.category === 'pass' ? Math.cos(rawT * Math.PI) * 0.35 : 0;
            session.footballGroup.rotation.x = nowMs * 0.012;
        }

        // Ground target ring burst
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

        // Touchdown Golden-Amber Light Beam
        if (session.tdPillarMesh && session.tdCorePillarMesh && session.tdRingMesh) {
            if (p.playInfo.isTouchdown && rawT >= 0.38) {
                const tdFade = clampNum((rawT - 0.38) / 0.24, 0, 1);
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

        // Smooth Auto-Tracking Camera + Dragged Orbit Offset
        if (session.camera && session.THREE) {
            const THREE = session.THREE;
            const presetName = CAMERA_PRESETS[session.presetIdx];
            const pose = getCameraPresetPose(presetName, p.formation.losX, p.endX, session.gameState.attackDir);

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
            } else {
                session.currentCamPos.lerp(targetCamPos, 0.08);
                session.currentLookAt.lerp(targetLook, 0.08);
            }
            session.camera.position.copy(session.currentCamPos);
            session.camera.lookAt(session.currentLookAt);

            // Project 3D target coordinates to 2D screen overlay for the floating callout pill
            const calloutEl = session.containerEl.querySelector('#gamecast-3d-target-callout');
            if (calloutEl) {
                const proj = new THREE.Vector3(targetAnchorX, 2.2, targetAnchorZ).project(session.camera);
                const cw = session.containerEl.clientWidth || 640;
                const ch = session.containerEl.clientHeight || 360;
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
        }
    }

    function update(rawGameState) {
        if (!activeSession || activeSession.disposed) return false;
        const nextState = normalizeGameState(rawGameState);
        const prev = activeSession.gameState;
        const colorsChanged = (
            prev.away.color !== nextState.away.color ||
            prev.home.color !== nextState.home.color ||
            prev.away.abbr !== nextState.away.abbr ||
            prev.home.abbr !== nextState.home.abbr ||
            prev.possessionSide !== nextState.possessionSide
        );

        if (colorsChanged && activeSession.THREE && activeSession.fieldMesh) {
            if (activeSession.fieldTexture) activeSession.fieldTexture.dispose();
            activeSession.fieldTexture = createFieldCanvasTexture(activeSession.THREE, nextState);
            activeSession.fieldMesh.material.map = activeSession.fieldTexture;
            activeSession.fieldMesh.material.needsUpdate = true;
            if (activeSession.ribbonMesh) {
                if (activeSession.ribbonTexture) activeSession.ribbonTexture.dispose();
                activeSession.ribbonTexture = createRibbonBoardTexture(activeSession.THREE, nextState);
                activeSession.ribbonMesh.material.map = activeSession.ribbonTexture;
                activeSession.ribbonMesh.material.needsUpdate = true;
            }
            if (typeof activeSession.buildSquads === 'function') {
                activeSession.buildSquads();
            }
        }

        // Preserve user's orbitYaw, orbitPitch, and camera preset on 15s live auto-refresh!
        applyStateToScene(activeSession, nextState, false);
        return true;
    }

    function replay() {
        if (!activeSession || activeSession.disposed) return false;
        activeSession.animStartMs = performance.now();
        activeSession.animProgress = 0;
        return true;
    }

    function cycleCameraPreset() {
        if (!activeSession || activeSession.disposed) return CAMERA_PRESETS[0];
        activeSession.presetIdx = (activeSession.presetIdx + 1) % CAMERA_PRESETS.length;
        activeSession.orbitYaw = 0;
        activeSession.orbitPitch = 0;
        const presetName = CAMERA_PRESETS[activeSession.presetIdx];
        const camBtn = activeSession.containerEl.querySelector('#gamecast-3d-cam-btn');
        if (camBtn) {
            camBtn.innerHTML = `<span>&#127909; CAM &bull; ${escapeHudHtml(presetName)}</span>`;
        }
        return presetName;
    }

    const api = {
        THREE_CDN_URL,
        CAMERA_PRESETS,
        mount,
        update,
        unmount,
        replay,
        cycleCameraPreset,
        isMounted: () => Boolean(activeSession && !activeSession.disposed),
        // Exported helpers for Node unit tests
        yardToWorldX,
        ensureSafeJerseyContrast,
        extractPlayTargetLabel,
        parsePlayDirectionAndType,
        formatScoreBugText,
        normalizeGameState,
        getCameraPresetPose,
        buildOffenseDefenseFormations
    };

    if (typeof window !== 'undefined') {
        window.TerminalGamecast3D = api;
    }
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
