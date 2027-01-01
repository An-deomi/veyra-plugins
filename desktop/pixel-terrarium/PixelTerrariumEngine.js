.pragma library

// Pixel Terrarium — Pure JS Procedural Miniature Biome Engine
// Logical pixel grid: 144x104, rendered via color-bucketed horizontal RLE fillRect()
// onto QML Canvas scaled 2x -> 288x208 for crisp nearest-neighbor pixel art.

var PW = 144;
var PH = 104;

var BAYER4 = [
     0,  8,  2, 10,
    12,  4, 14,  6,
     3, 11,  1,  9,
    15,  7, 13,  5
];

function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
}

function clampByte(v) {
    var n = Math.round(v);
    return n < 0 ? 0 : (n > 255 ? 255 : n);
}

function hexToRgb(hex, fallback) {
    if (typeof hex !== "string")
        return fallback;
    var s = hex.trim();
    if (s.charAt(0) === "#")
        s = s.slice(1);
    if (s.length === 8)
        s = s.slice(2);
    if (s.length === 3) {
        return [
            parseInt(s.charAt(0) + s.charAt(0), 16),
            parseInt(s.charAt(1) + s.charAt(1), 16),
            parseInt(s.charAt(2) + s.charAt(2), 16)
        ];
    }
    if (s.length !== 6)
        return fallback;
    var r = parseInt(s.slice(0, 2), 16);
    var g = parseInt(s.slice(2, 4), 16);
    var b = parseInt(s.slice(4, 6), 16);
    if (isNaN(r) || isNaN(g) || isNaN(b))
        return fallback;
    return [r, g, b];
}

function mixRgb(a, b, t) {
    var k = clamp(t, 0, 1);
    return [
        clampByte(a[0] + (b[0] - a[0]) * k),
        clampByte(a[1] + (b[1] - a[1]) * k),
        clampByte(a[2] + (b[2] - a[2]) * k)
    ];
}

function packArr(rgb) {
    return ((rgb[0] << 16) | (rgb[1] << 8) | rgb[2]) >>> 0;
}

function unpackHex(packed) {
    var h = (packed >>> 0).toString(16);
    while (h.length < 6)
        h = "0" + h;
    return "#" + h;
}

function hash2(x, y) {
    var n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296.0;
}

function resolveTimePhase(timeMode, hourNow) {
    if (timeMode === "day" || timeMode === "dusk" || timeMode === "night")
        return timeMode;
    var h = (typeof hourNow === "number" && isFinite(hourNow)) ? hourNow : (new Date()).getHours();
    if (h >= 6 && h < 17)
        return "day";
    if (h >= 17 && h < 20)
        return "dusk";
    return "night";
}

function timePhaseLabel(phase) {
    if (phase === "day") return "SUNLIT DAY";
    if (phase === "dusk") return "GOLDEN HOUR";
    return "MOONLIT NIGHT";
}

function biomeLabel(biome) {
    if (biome === "aquarium") return "KOI TANK";
    if (biome === "desert") return "DESERT DOME";
    return "MOSS JAR";
}

// ---------------------------------------------------------------------------
// Engine State
// ---------------------------------------------------------------------------
function createState() {
    var fireflies = [];
    for (var i = 0; i < 8; i++) {
        fireflies.push({
            x: 34 + hash2(i, 17) * 76,
            y: 30 + hash2(i, 53) * 42,
            phase: hash2(i, 97) * 6.28318,
            speed: 0.6 + hash2(i, 131) * 0.9
        });
    }

    var fish = [
        { x: 46, y: 46, vx: 0.65, dir: 1, colA: [255, 132, 62], colB: [255, 246, 232], size: 2 },
        { x: 96, y: 58, vx: -0.52, dir: -1, colA: [88, 214, 245], colB: [224, 248, 255], size: 1 },
        { x: 72, y: 38, vx: 0.44, dir: 1, colA: [255, 206, 86], colB: [255, 142, 72], size: 1 }
    ];

    var bubbles = [];
    for (var b = 0; b < 9; b++) {
        bubbles.push({
            x: 102 + (hash2(b, 19) - 0.5) * 14,
            y: 26 + hash2(b, 41) * 58,
            vy: 0.45 + hash2(b, 79) * 0.45,
            wobble: hash2(b, 113) * 6.28
        });
    }

    return {
        buf: new Uint32Array(PW * PH),
        fireflies: fireflies,
        fish: fish,
        bubbles: bubbles,
        pellets: [],
        frogHop: 0
    };
}

function dropInteraction(state, normX) {
    if (!state)
        return;
    var baseX = clamp(Math.round((typeof normX === "number" ? normX : 0.5) * PW), 30, PW - 30);
    for (var i = 0; i < 4; i++) {
        if (state.pellets.length >= 16)
            state.pellets.shift();
        state.pellets.push({
            x: baseX + (i - 1.5) * 5 + (Math.random() - 0.5) * 3,
            y: 24 + i * 2,
            vy: 0.35 + Math.random() * 0.28,
            life: 0,
            maxLife: 70 + Math.floor(Math.random() * 35)
        });
    }
    state.frogHop = 12;
}

// ---------------------------------------------------------------------------
// Drawing Helpers
// ---------------------------------------------------------------------------
function setPx(buf, x, y, col) {
    if (x < 0 || x >= PW || y < 0 || y >= PH)
        return;
    buf[y * PW + x] = col;
}

function fillRectPx(buf, x, y, w, h, col) {
    var x0 = x < 0 ? 0 : x;
    var y0 = y < 0 ? 0 : y;
    var x1 = (x + w) > PW ? PW : (x + w);
    var y1 = (y + h) > PH ? PH : (y + h);
    for (var py = y0; py < y1; py++) {
        var row = py * PW;
        for (var px = x0; px < x1; px++) {
            buf[row + px] = col;
        }
    }
}

function blendPx(buf, x, y, rgb, alpha) {
    if (x < 0 || x >= PW || y < 0 || y >= PH)
        return;
    var idx = y * PW + x;
    var dst = buf[idx];
    var dr = (dst >>> 16) & 255;
    var dg = (dst >>> 8) & 255;
    var db = dst & 255;
    var a = clamp(alpha, 0, 1);
    var r = clampByte(dr + (rgb[0] - dr) * a);
    var g = clampByte(dg + (rgb[1] - dg) * a);
    var b = clampByte(db + (rgb[2] - db) * a);
    buf[idx] = ((r << 16) | (g << 8) | b) >>> 0;
}

// ---------------------------------------------------------------------------
// Palette Builder
// ---------------------------------------------------------------------------
function buildColors(timePhase, paletteMode, themeHints) {
    var roomTop, roomBot, glassTint, sunGlow;
    if (timePhase === "day") {
        roomTop = [38, 48, 68];
        roomBot = [24, 30, 44];
        glassTint = [212, 240, 255];
        sunGlow = [255, 244, 198];
    } else if (timePhase === "dusk") {
        roomTop = [44, 28, 52];
        roomBot = [22, 16, 32];
        glassTint = [255, 206, 174];
        sunGlow = [255, 176, 112];
    } else {
        roomTop = [14, 18, 34];
        roomBot = [10, 12, 22];
        glassTint = [166, 202, 255];
        sunGlow = [156, 194, 255];
    }

    if (paletteMode === "matugen" && themeHints) {
        var s0 = hexToRgb(themeHints.surface0, roomBot);
        var acc = hexToRgb(themeHints.accent, [142, 128, 240]);
        var alt = hexToRgb(themeHints.accentAlt, [242, 164, 192]);
        roomTop = mixRgb(s0, acc, 0.22);
        roomBot = mixRgb(s0, [8, 8, 14], 0.45);
        sunGlow = mixRgb(sunGlow, alt, 0.35);
    }

    return {
        roomTop: roomTop,
        roomBot: roomBot,
        shelfTop: [82, 56, 40],
        shelfFront: [54, 36, 26],
        shelfShadow: [16, 12, 18],
        glassEdge: mixRgb(glassTint, [245, 250, 255], 0.55),
        glassSpec: [250, 252, 255],
        corkA: [168, 118, 76],
        corkB: [132, 88, 54],
        sunGlow: sunGlow,
        firefly: timePhase === "night" ? [216, 255, 128] : [255, 244, 168]
    };
}

// ---------------------------------------------------------------------------
// Room Backdrop + Wooden Desk Shelf + Enclosure Mask
// ---------------------------------------------------------------------------
function drawRoomBackdrop(buf, col) {
    for (var y = 0; y < PH; y++) {
        var t = clamp(y / 88.0, 0, 1);
        var c0 = packArr(mixRgb(col.roomTop, col.roomBot, Math.floor(t * 4) / 4));
        var c1 = packArr(mixRgb(col.roomTop, col.roomBot, clamp((Math.floor(t * 4) + 1) / 4, 0, 1)));
        var frac = t * 4 - Math.floor(t * 4);
        var row = y * PW;
        var by = (y & 3) * 4;
        for (var x = 0; x < PW; x++) {
            var thr = (BAYER4[by + (x & 3)] + 0.5) / 16.0;
            buf[row + x] = frac > thr ? c1 : c0;
        }
    }
    // Wooden desk shelf at bottom
    fillRectPx(buf, 0, 90, PW, 3, packArr(col.shelfTop));
    fillRectPx(buf, 0, 93, PW, PH - 93, packArr(col.shelfFront));
    // Soft shadow under glass vessel
    fillRectPx(buf, 22, 91, 100, 3, packArr(col.shelfShadow));
}

function insideVessel(x, y, biome) {
    if (biome === "aquarium") {
        // Sleek rectangular glass tank with subtle rounded bottom corners
        if (x < 16 || x > 127 || y < 14 || y > 89)
            return false;
        if (y > 86 && (x < 19 || x > 124))
            return false;
        return true;
    }
    // Apothecary glass jar / dome
    if (y < 18 || y > 89 || x < 20 || x > 123)
        return false;
    if (y < 32) {
        var dx = (x - 71.5) / 51.5;
        var dy = (32 - y) / 14.0;
        return (dx * dx + dy * dy) <= 1.0;
    }
    if (y > 83) {
        var bx = (x - 71.5) / 51.5;
        var by = (y - 83) / 6.5;
        return (bx * bx + by * by) <= 1.0;
    }
    return true;
}

function drawVesselGlassOverlay(buf, col, biome) {
    var edgeCol = packArr(col.glassEdge);
    if (biome === "aquarium") {
        // Crisp glass tank rim
        fillRectPx(buf, 15, 13, 114, 1, edgeCol);
        fillRectPx(buf, 15, 13, 1, 77, edgeCol);
        fillRectPx(buf, 128, 13, 1, 77, edgeCol);
        fillRectPx(buf, 16, 90, 112, 1, edgeCol);
        // Diagonal glass sheen
        for (var i = 0; i < 18; i++) {
            blendPx(buf, 24 + i, 20 + i, col.glassSpec, 0.22);
            blendPx(buf, 25 + i, 20 + i, col.glassSpec, 0.14);
        }
        return;
    }

    // Cork stopper on top of jar
    fillRectPx(buf, 54, 7, 36, 9, packArr(col.corkA));
    fillRectPx(buf, 56, 6, 32, 2, packArr(col.corkB));
    fillRectPx(buf, 54, 14, 36, 2, packArr(col.corkB));
    // Glass neck collar
    fillRectPx(buf, 50, 15, 44, 3, edgeCol);

    // Outline pixels along vessel silhouette
    for (var y = 17; y <= 90; y++) {
        for (var x = 19; x <= 124; x++) {
            if (insideVessel(x, y, biome)) {
                if (!insideVessel(x - 1, y, biome) || !insideVessel(x + 1, y, biome) ||
                    !insideVessel(x, y - 1, biome) || !insideVessel(x, y + 1, biome)) {
                    blendPx(buf, x, y, col.glassEdge, 0.62);
                }
            }
        }
    }
    // Crisp curved glass specular highlight on left shoulder
    for (var s = 0; s < 22; s++) {
        blendPx(buf, 26 + (s < 6 ? (6 - s) : 0), 28 + s, col.glassSpec, 0.28);
        blendPx(buf, 27 + (s < 6 ? (6 - s) : 0), 28 + s, col.glassSpec, 0.16);
    }
}

// ---------------------------------------------------------------------------
// Biome 1: Cozy Moss Jar
// ---------------------------------------------------------------------------
function drawMossBiome(buf, state, col, timePhase, animTick, showCritters, advance) {
    var bgTop = timePhase === "day" ? [64, 108, 92] : (timePhase === "dusk" ? [66, 54, 74] : [18, 34, 42]);
    var bgBot = timePhase === "day" ? [38, 74, 62] : (timePhase === "dusk" ? [36, 34, 52] : [12, 22, 30]);
    var mossLight = timePhase === "night" ? [62, 138, 92] : [102, 184, 96];
    var mossDark = timePhase === "night" ? [34, 84, 58] : [56, 126, 62];
    var soilA = [58, 38, 30];
    var soilB = [40, 26, 22];
    var pebbleA = [108, 106, 114];
    var pebbleB = [76, 76, 84];

    // Interior atmosphere
    for (var y = 18; y <= 89; y++) {
        var t = clamp((y - 18) / 70.0, 0, 1);
        var c = packArr(mixRgb(bgTop, bgBot, t));
        for (var x = 20; x <= 123; x++) {
            if (insideVessel(x, y, "moss"))
                setPx(buf, x, y, c);
        }
    }

    // Subtle sunlit diagonal beam during day/dusk
    if (timePhase !== "night") {
        for (var ry = 20; ry < 76; ry++) {
            for (var rx = 30; rx < 112; rx++) {
                if (!insideVessel(rx, ry, "moss"))
                    continue;
                var beam = Math.abs((rx - 44) - (ry - 20) * 0.55);
                if (beam < 12)
                    blendPx(buf, rx, ry, col.sunGlow, (1.0 - beam / 12.0) * 0.14);
            }
        }
    }

    // Layered moss hills, soil, and pebble drainage
    for (var gx = 20; gx <= 123; gx++) {
        var hillY = 67 - Math.round(Math.sin(gx * 0.08) * 4 + Math.cos(gx * 0.15) * 2);
        for (var gy = hillY; gy <= 89; gy++) {
            if (!insideVessel(gx, gy, "moss"))
                continue;
            if (gy < hillY + 5) {
                var mCol = ((gx + gy) & 1) === 0 && gy < hillY + 2 ? mossLight : mossDark;
                setPx(buf, gx, gy, packArr(mCol));
            } else if (gy < 81) {
                setPx(buf, gx, gy, packArr(hash2(gx, gy) > 0.65 ? soilB : soilA));
            } else {
                setPx(buf, gx, gy, packArr(hash2(gx >> 1, gy >> 1) > 0.5 ? pebbleA : pebbleB));
            }
        }
    }

    // Swaying pixel ferns
    var sway = Math.round(Math.sin(animTick * 0.18) * 1.5);
    var fernPositions = [38, 52, 98, 108];
    var fernCol = packArr(mossLight);
    var fernStem = packArr(mossDark);
    for (var fi = 0; fi < fernPositions.length; fi++) {
        var fx = fernPositions[fi];
        var fh = 12 + (fi % 2) * 5;
        var baseY = 66;
        for (var fy = 0; fy < fh; fy++) {
            var ox = Math.round((fy / fh) * sway);
            setPx(buf, fx + ox, baseY - fy, fernStem);
            if (fy > 2 && fy % 3 === 0) {
                var leafW = Math.max(1, Math.round((fh - fy) / 4));
                fillRectPx(buf, fx + ox - leafW, baseY - fy, leafW, 1, fernCol);
                fillRectPx(buf, fx + ox + 1, baseY - fy, leafW, 1, fernCol);
            }
        }
    }

    // Cozy red-capped glowing mushrooms
    var mush = [[44, 65, 4], [90, 64, 5]];
    var capCol = packArr([234, 86, 86]);
    var stemCol = packArr([236, 224, 200]);
    var dotCol = packArr([255, 250, 240]);
    for (var mi = 0; mi < mush.length; mi++) {
        var mx = mush[mi][0];
        var my = mush[mi][1];
        var mw = mush[mi][2];
        fillRectPx(buf, mx, my - 4, 2, 5, stemCol);
        fillRectPx(buf, mx - Math.floor(mw / 2), my - 6, mw + 2, 3, capCol);
        fillRectPx(buf, mx - Math.floor(mw / 2) + 1, my - 7, mw, 1, capCol);
        setPx(buf, mx, my - 6, dotCol);
        setPx(buf, mx + 2, my - 5, dotCol);
    }

    // Tiny perched pixel frog on central stone
    if (showCritters) {
        if (advance && state.frogHop > 0)
            state.frogHop -= 1;
        var hopY = state.frogHop > 0 ? Math.round(Math.sin((state.frogHop / 12.0) * Math.PI) * 5) : 0;
        var ftx = 68;
        var fty = 65 - hopY;
        var frogCol = packArr([118, 212, 114]);
        var frogBelly = packArr([214, 240, 178]);
        var frogEye = packArr([24, 24, 30]);
        // Stone
        fillRectPx(buf, 64, 66, 12, 4, packArr(pebbleA));
        fillRectPx(buf, 65, 65, 10, 1, packArr(pebbleB));
        // Frog body
        fillRectPx(buf, ftx, fty - 3, 6, 4, frogCol);
        fillRectPx(buf, ftx + 1, fty - 1, 4, 2, frogBelly);
        // Eyes (blink every 28 ticks)
        setPx(buf, ftx + 1, fty - 4, frogCol);
        setPx(buf, ftx + 4, fty - 4, frogCol);
        if ((animTick % 28) !== 0) {
            setPx(buf, ftx + 1, fty - 3, frogEye);
            setPx(buf, ftx + 4, fty - 3, frogEye);
        }
    }

    // Interactive falling shimmer / spores
    for (var pi = state.pellets.length - 1; pi >= 0; pi--) {
        var pl = state.pellets[pi];
        if (advance) {
            pl.y += pl.vy;
            pl.x += Math.sin(animTick * 0.25 + pi) * 0.35;
            pl.life += 1;
            if (pl.life > pl.maxLife || pl.y > 68) {
                state.pellets.splice(pi, 1);
                continue;
            }
        }
        var pxi = Math.round(pl.x);
        var pyi = Math.round(pl.y);
        if (insideVessel(pxi, pyi, "moss")) {
            setPx(buf, pxi, pyi, packArr(col.firefly));
            blendPx(buf, pxi - 1, pyi, col.firefly, 0.35);
            blendPx(buf, pxi + 1, pyi, col.firefly, 0.35);
        }
    }

    // Floating fireflies (extra luminous at night/dusk)
    var ffAlpha = timePhase === "night" ? 0.95 : (timePhase === "dusk" ? 0.72 : 0.38);
    for (var k = 0; k < state.fireflies.length; k++) {
        var ff = state.fireflies[k];
        var fx2 = Math.round(ff.x + Math.sin(animTick * 0.08 * ff.speed + ff.phase) * 7);
        var fy2 = Math.round(ff.y + Math.cos(animTick * 0.06 * ff.speed + ff.phase) * 5);
        var glow = 0.4 + 0.6 * Math.sin(animTick * 0.2 + ff.phase);
        if (insideVessel(fx2, fy2, "moss") && glow > 0.3) {
            blendPx(buf, fx2, fy2, col.firefly, ffAlpha);
            blendPx(buf, fx2 - 1, fy2, col.firefly, ffAlpha * 0.35);
            blendPx(buf, fx2 + 1, fy2, col.firefly, ffAlpha * 0.35);
            blendPx(buf, fx2, fy2 - 1, col.firefly, ffAlpha * 0.35);
            blendPx(buf, fx2, fy2 + 1, col.firefly, ffAlpha * 0.35);
        }
    }
}

// ---------------------------------------------------------------------------
// Biome 2: Koi & Reef Aquarium Tank
// ---------------------------------------------------------------------------
function drawAquariumBiome(buf, state, col, timePhase, animTick, showCritters, advance) {
    var waterTop = timePhase === "day" ? [46, 134, 178] : (timePhase === "dusk" ? [52, 86, 132] : [18, 46, 82]);
    var waterBot = timePhase === "day" ? [20, 68, 108] : (timePhase === "dusk" ? [24, 44, 78] : [10, 24, 48]);
    var sandA = [212, 186, 134];
    var sandB = [174, 148, 104];
    var kelpCol = timePhase === "night" ? [44, 136, 104] : [64, 184, 118];

    // Water gradient + animated surface wave at y=20
    for (var y = 14; y <= 89; y++) {
        for (var x = 16; x <= 127; x++) {
            if (!insideVessel(x, y, "aquarium"))
                continue;
            var waveY = 20 + Math.round(Math.sin(x * 0.14 + animTick * 0.25) * 1.1);
            if (y < waveY) {
                setPx(buf, x, y, packArr(mixRgb(col.roomTop, waterTop, 0.25)));
            } else if (y === waveY) {
                setPx(buf, x, y, packArr(mixRgb(waterTop, [235, 250, 255], 0.55)));
            } else {
                var wt = clamp((y - 20) / 68.0, 0, 1);
                setPx(buf, x, y, packArr(mixRgb(waterTop, waterBot, wt)));
            }
        }
    }

    // Sandy seabed
    for (var sx = 16; sx <= 127; sx++) {
        var bedY = 78 + Math.round(Math.sin(sx * 0.07) * 2);
        for (var sy = bedY; sy <= 89; sy++) {
            if (!insideVessel(sx, sy, "aquarium"))
                continue;
            setPx(buf, sx, sy, packArr(hash2(sx, sy) > 0.6 ? sandB : sandA));
        }
    }

    // Swaying kelp fronds
    var kelps = [28, 36, 112, 118];
    var kPack = packArr(kelpCol);
    for (var ki = 0; ki < kelps.length; ki++) {
        var kx = kelps[ki];
        var kh = 24 + (ki % 2) * 10;
        for (var ky = 0; ky < kh; ky++) {
            var kox = Math.round(Math.sin(animTick * 0.16 + ky * 0.25 + ki) * 2);
            fillRectPx(buf, kx + kox, 78 - ky, 2, 1, kPack);
        }
    }

    // Coral fan on bottom-left
    var coralCol = packArr([236, 114, 148]);
    fillRectPx(buf, 54, 72, 2, 7, coralCol);
    fillRectPx(buf, 50, 70, 3, 2, coralCol);
    fillRectPx(buf, 56, 69, 3, 2, coralCol);
    fillRectPx(buf, 52, 67, 2, 3, coralCol);

    // Rising bubbles
    for (var bi = 0; bi < state.bubbles.length; bi++) {
        var bub = state.bubbles[bi];
        if (advance) {
            bub.y -= bub.vy;
            if (bub.y < 22) {
                bub.y = 77;
                bub.x = 102 + (Math.random() - 0.5) * 14;
            }
        }
        var bx = Math.round(bub.x + Math.sin(animTick * 0.2 + bub.wobble) * 1.6);
        var by = Math.round(bub.y);
        if (insideVessel(bx, by, "aquarium"))
            blendPx(buf, bx, by, [230, 248, 255], 0.72);
    }

    // Falling food pellets
    var pelCol = packArr([244, 196, 114]);
    for (var pi = state.pellets.length - 1; pi >= 0; pi--) {
        var pl = state.pellets[pi];
        if (advance) {
            pl.y += pl.vy * 0.65;
            pl.life += 1;
            if (pl.life > pl.maxLife || pl.y > 78) {
                state.pellets.splice(pi, 1);
                continue;
            }
        }
        fillRectPx(buf, Math.round(pl.x), Math.round(pl.y), 2, 2, pelCol);
    }

    // Swimming pixel fish (seek nearest food pellet if dropped!)
    if (showCritters) {
        for (var fi = 0; fi < state.fish.length; fi++) {
            var f = state.fish[fi];
            if (advance) {
                if (state.pellets.length > 0) {
                    var target = state.pellets[0];
                    var dx = target.x - f.x;
                    var dy = target.y - f.y;
                    f.x += clamp(dx * 0.08, -1.1, 1.1);
                    f.y += clamp(dy * 0.08, -0.7, 0.7);
                    f.dir = dx >= 0 ? 1 : -1;
                    if (Math.abs(dx) < 4 && Math.abs(dy) < 4)
                        state.pellets.shift();
                } else {
                    f.x += f.vx;
                    f.y += Math.sin(animTick * 0.14 + fi * 2.1) * 0.25;
                    if (f.x < 24) { f.x = 24; f.vx = Math.abs(f.vx); f.dir = 1; }
                    if (f.x > 116) { f.x = 116; f.vx = -Math.abs(f.vx); f.dir = -1; }
                    f.y = clamp(f.y, 26, 70);
                }
            }
            var fx = Math.round(f.x);
            var fy = Math.round(f.y);
            var cA = packArr(f.colA);
            var cB = packArr(f.colB);
            var eyeC = packArr([16, 18, 26]);
            var wag = (animTick + fi) % 2 === 0 ? 1 : -1;
            // Body
            fillRectPx(buf, fx - 3, fy - 1, 6, 3, cA);
            fillRectPx(buf, fx - 1, fy - 1, 2, 3, cB);
            // Tail fin
            var tailX = f.dir > 0 ? (fx - 5) : (fx + 3);
            fillRectPx(buf, tailX, fy - 1 + (wag > 0 ? 0 : -1), 2, 3, cB);
            // Eye
            setPx(buf, f.dir > 0 ? (fx + 2) : (fx - 2), fy - 1, eyeC);
        }
    }
}

// ---------------------------------------------------------------------------
// Biome 3: Desert Cactus Dome
// ---------------------------------------------------------------------------
function drawDesertBiome(buf, state, col, timePhase, animTick, showCritters, advance) {
    var skyTop = timePhase === "day" ? [98, 174, 218] : (timePhase === "dusk" ? [146, 76, 108] : [20, 22, 52]);
    var skyBot = timePhase === "day" ? [232, 206, 158] : (timePhase === "dusk" ? [242, 148, 92] : [42, 36, 76]);
    var sandTop = timePhase === "night" ? [126, 94, 74] : [224, 168, 106];
    var sandBot = timePhase === "night" ? [86, 62, 52] : [182, 118, 74];
    var cacA = timePhase === "night" ? [48, 112, 74] : [76, 164, 92];
    var cacB = timePhase === "night" ? [32, 82, 56] : [52, 126, 68];

    // Sky inside dome
    for (var y = 18; y <= 89; y++) {
        var t = clamp((y - 18) / 56.0, 0, 1);
        var c = packArr(mixRgb(skyTop, skyBot, t));
        for (var x = 20; x <= 123; x++) {
            if (insideVessel(x, y, "desert"))
                setPx(buf, x, y, c);
        }
    }

    // Mini sun or crescent moon inside dome sky
    var orbCol = packArr(timePhase === "night" ? [244, 240, 218] : [255, 234, 146]);
    for (var dy = -4; dy <= 4; dy++) {
        for (var dx = -4; dx <= 4; dx++) {
            if (dx * dx + dy * dy <= 16)
                setPx(buf, 96 + dx, 36 + dy, orbCol);
        }
    }

    // Sand dunes + terracotta base layer
    for (var gx = 20; gx <= 123; gx++) {
        var duneY = 69 + Math.round(Math.sin(gx * 0.065) * 4);
        for (var gy = duneY; gy <= 89; gy++) {
            if (!insideVessel(gx, gy, "desert"))
                continue;
            setPx(buf, gx, gy, packArr(gy < duneY + 5 ? sandTop : sandBot));
        }
    }

    // Saguaro cactus with pink flower
    var cx = 56;
    fillRectPx(buf, cx, 42, 6, 30, packArr(cacA));
    fillRectPx(buf, cx + 2, 42, 2, 30, packArr(cacB));
    // Left & right arms
    fillRectPx(buf, cx - 7, 52, 7, 4, packArr(cacA));
    fillRectPx(buf, cx - 7, 46, 4, 7, packArr(cacA));
    fillRectPx(buf, cx + 6, 56, 7, 4, packArr(cacA));
    fillRectPx(buf, cx + 9, 49, 4, 8, packArr(cacA));
    // Tiny pink cactus blossoms
    var flower = packArr([255, 128, 174]);
    fillRectPx(buf, cx + 1, 40, 4, 2, flower);
    fillRectPx(buf, cx - 6, 44, 2, 2, flower);

    // Small barrel cactus on right
    fillRectPx(buf, 92, 62, 10, 9, packArr(cacA));
    fillRectPx(buf, 94, 60, 6, 2, packArr(cacA));
    fillRectPx(buf, 96, 58, 2, 2, flower);

    // Tiny pixel gecko on sand
    if (showCritters) {
        var gx0 = 76;
        var gy0 = 71;
        var gCol = packArr([244, 184, 92]);
        var gEye = packArr([20, 18, 26]);
        var tailWig = (Math.floor(animTick / 4) % 2) === 0 ? 0 : -1;
        fillRectPx(buf, gx0, gy0, 6, 2, gCol);
        fillRectPx(buf, gx0 - 2, gy0 - 1, 3, 2, gCol);
        setPx(buf, gx0 - 1, gy0 - 1, gEye);
        fillRectPx(buf, gx0 + 6, gy0 + tailWig, 4, 1, gCol);
    }

    // Drifting golden dust motes / interactive sparks
    for (var pi = state.pellets.length - 1; pi >= 0; pi--) {
        var pl = state.pellets[pi];
        if (advance) {
            pl.y += pl.vy * 0.6;
            pl.x += Math.sin(animTick * 0.2 + pi) * 0.4;
            pl.life += 1;
            if (pl.life > pl.maxLife || pl.y > 72) {
                state.pellets.splice(pi, 1);
                continue;
            }
        }
        var px = Math.round(pl.x);
        var py = Math.round(pl.y);
        if (insideVessel(px, py, "desert"))
            setPx(buf, px, py, packArr([255, 244, 178]));
    }
}

// ---------------------------------------------------------------------------
// Main Frame Render + RLE Canvas Painter
// ---------------------------------------------------------------------------
function renderFrame(state, opts) {
    if (!state || !state.buf)
        return;

    var buf = state.buf;
    var biome = (opts && opts.biome) ? opts.biome : "moss";
    var timePhase = (opts && opts.timePhase) ? opts.timePhase : "day";
    var paletteMode = (opts && opts.palette) ? opts.palette : "natural";
    var showCritters = opts ? Boolean(opts.showCritters) : true;
    var animTick = (opts && typeof opts.animTick === "number") ? opts.animTick : 0;
    var advance = opts ? Boolean(opts.advance) : false;
    var themeHints = opts ? opts.themeHints : null;

    var col = buildColors(timePhase, paletteMode, themeHints);
    var hintKey = (paletteMode === "matugen" && themeHints)
        ? (String(themeHints.surface0 || "") + "|" + String(themeHints.accent || "") + "|" + String(themeHints.accentAlt || ""))
        : "";
    var roomKey = timePhase + "|" + paletteMode + "|" + hintKey;
    if (!state._roomBuf || state._roomKey !== roomKey) {
        if (!state._roomBuf || state._roomBuf.length !== buf.length)
            state._roomBuf = new Uint32Array(buf.length);
        drawRoomBackdrop(state._roomBuf, col);
        state._roomKey = roomKey;
    }
    buf.set(state._roomBuf);

    if (biome === "aquarium") {
        drawAquariumBiome(buf, state, col, timePhase, animTick, showCritters, advance);
    } else if (biome === "desert") {
        drawDesertBiome(buf, state, col, timePhase, animTick, showCritters, advance);
    } else {
        drawMossBiome(buf, state, col, timePhase, animTick, showCritters, advance);
    }

    drawVesselGlassOverlay(buf, col, biome);
}

// Dirty-pixel color-bucketed horizontal run-length fillRect() painter for crisp QML Canvas.
// On incremental ticks, only pixels changed since state._prevBuf are painted (~10-30x faster).
function paintCanvasRLE(state, ctx, forceFull) {
    if (!state || !state.buf || !ctx)
        return { colors: 0, runs: 0 };

    var buf = state.buf;
    var prev = state._prevBuf;
    var incremental = !forceFull && prev && prev.length === buf.length;
    var buckets = Object.create(null);
    var colorKeys = [];

    if (incremental) {
        for (var y = 0; y < PH; y++) {
            var row = y * PW;
            var x = 0;
            while (x < PW) {
                var col = buf[row + x];
                if (col === prev[row + x]) {
                    x++;
                    continue;
                }
                var start = x;
                x++;
                while (x < PW && buf[row + x] === col && buf[row + x] !== prev[row + x])
                    x++;
                var list = buckets[col];
                if (!list) {
                    list = [];
                    buckets[col] = list;
                    colorKeys.push(col);
                }
                list.push(start, y, x - start);
            }
        }
        var totalRuns = 0;
        for (var i = 0; i < colorKeys.length; i++) {
            var key = colorKeys[i];
            var runs = buckets[key];
            ctx.fillStyle = unpackHex(key);
            for (var j = 0; j < runs.length; j += 3) {
                ctx.fillRect(runs[j], runs[j + 1], runs[j + 2], 1);
                totalRuns++;
            }
        }
        prev.set(buf);
        return { colors: colorKeys.length, runs: totalRuns };
    }

    var counts = Object.create(null);
    var bgCol = 0;
    var bgCount = -1;
    for (var fy = 0; fy < PH; fy++) {
        var frow = fy * PW;
        var fx = 0;
        while (fx < PW) {
            var fcol = buf[frow + fx];
            var fstart = fx;
            fx++;
            while (fx < PW && buf[frow + fx] === fcol)
                fx++;
            var flen = fx - fstart;
            var flist = buckets[fcol];
            if (!flist) {
                flist = [];
                buckets[fcol] = flist;
                counts[fcol] = 0;
                colorKeys.push(fcol);
            }
            flist.push(fstart, fy, flen);
            var ncnt = counts[fcol] + flen;
            counts[fcol] = ncnt;
            if (ncnt > bgCount) {
                bgCount = ncnt;
                bgCol = fcol;
            }
        }
    }

    ctx.fillStyle = unpackHex(bgCol);
    ctx.fillRect(0, 0, PW, PH);
    var fullRuns = 1;
    for (var fi = 0; fi < colorKeys.length; fi++) {
        var fkey = colorKeys[fi];
        if (fkey === bgCol)
            continue;
        var fruns = buckets[fkey];
        ctx.fillStyle = unpackHex(fkey);
        for (var fj = 0; fj < fruns.length; fj += 3) {
            ctx.fillRect(fruns[fj], fruns[fj + 1], fruns[fj + 2], 1);
            fullRuns++;
        }
    }

    if (!state._prevBuf || state._prevBuf.length !== buf.length)
        state._prevBuf = new Uint32Array(buf.length);
    state._prevBuf.set(buf);
    return { colors: colorKeys.length, runs: fullRuns };
}
