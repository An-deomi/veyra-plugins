.pragma library

// Pixel Moon — Pure JS Procedural Rooftop Night-Sky Diorama Engine
// Logical pixel grid: 144x104, rendered via color-bucketed horizontal RLE fillRect()
// onto QML Canvas scaled 2x -> 288x208 for crisp nearest-neighbor pixel art.

var PW = 144;
var PH = 104;

var SYNODIC_MONTH = 29.53058867;
// Reference New Moon: 2000-01-06 18:14:00 UTC
var REF_NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14, 0);

// 4x4 Bayer ordered dithering matrix (normalized 0..15)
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
        s = s.slice(2); // strip #AARRGGBB alpha prefix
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

function packRgb(r, g, b) {
    return ((clampByte(r) << 16) | (clampByte(g) << 8) | clampByte(b)) >>> 0;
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

// Deterministic hash for stars, city lights, and craters
function hash2(x, y) {
    var n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296.0;
}

// ---------------------------------------------------------------------------
// Astronomical Lunar Phase Calculator
// ---------------------------------------------------------------------------
function getMoonMetrics(dateOrMs, phaseOverride) {
    var phase;
    if (typeof phaseOverride === "number" && isFinite(phaseOverride) && phaseOverride >= 0) {
        phase = phaseOverride - Math.floor(phaseOverride);
    } else {
        var ms = (typeof dateOrMs === "number") ? dateOrMs : (dateOrMs ? dateOrMs.getTime() : Date.now());
        var daysSinceRef = (ms - REF_NEW_MOON_MS) / 86400000.0;
        var cycles = daysSinceRef / SYNODIC_MONTH;
        phase = cycles - Math.floor(cycles);
        if (phase < 0)
            phase += 1.0;
    }

    var ageDays = phase * SYNODIC_MONTH;
    var illumFrac = 0.5 * (1.0 - Math.cos(2.0 * Math.PI * phase));
    var illumination = Math.round(illumFrac * 100);

    var name;
    var shortName;
    if (phase < 0.03 || phase >= 0.97) {
        name = "New Moon";
        shortName = "NEW";
    } else if (phase < 0.22) {
        name = "Waxing Crescent";
        shortName = "WAX CRES";
    } else if (phase < 0.28) {
        name = "First Quarter";
        shortName = "1ST QTR";
    } else if (phase < 0.47) {
        name = "Waxing Gibbous";
        shortName = "WAX GIBB";
    } else if (phase < 0.53) {
        name = "Full Moon";
        shortName = "FULL";
    } else if (phase < 0.72) {
        name = "Waning Gibbous";
        shortName = "WAN GIBB";
    } else if (phase < 0.78) {
        name = "Last Quarter";
        shortName = "LAST QTR";
    } else {
        name = "Waning Crescent";
        shortName = "WAN CRES";
    }

    var fullDelta = (0.5 - phase);
    if (fullDelta < 0)
        fullDelta += 1.0;
    var daysToFull = Math.round(fullDelta * SYNODIC_MONTH * 10) / 10;

    return {
        phase: phase,
        ageDays: Math.round(ageDays * 10) / 10,
        illumination: illumination,
        illumFrac: illumFrac,
        name: name,
        shortName: shortName,
        daysToFull: daysToFull
    };
}

// ---------------------------------------------------------------------------
// Engine State
// ---------------------------------------------------------------------------
function createState() {
    var stars = [];
    for (var i = 0; i < 48; i++) {
        var sx = Math.floor(hash2(i * 7 + 13, 29) * (PW - 4)) + 2;
        var sy = Math.floor(hash2(i * 11 + 5, 71) * 58) + 2;
        var tier = hash2(i, 101) > 0.80 ? 2 : (hash2(i, 199) > 0.45 ? 1 : 0);
        var speed = 0.7 + hash2(i, 307) * 1.4;
        var offset = hash2(i, 401) * 6.28318;
        stars.push({ x: sx, y: sy, tier: tier, speed: speed, offset: offset });
    }

    // Soft pixel clouds
    var clouds = [
        { x: 18, y: 20, w: 30, h: 6, speed: 0.42 },
        { x: 86, y: 36, w: 24, h: 5, speed: 0.28 },
        { x: 52, y: 48, w: 20, h: 4, speed: 0.19 }
    ];

    // Smoke puffs for cottage chimney
    var smoke = [];
    for (var s = 0; s < 5; s++) {
        smoke.push({ phase: s / 5.0 });
    }

    return {
        buf: new Uint32Array(PW * PH),
        stars: stars,
        clouds: clouds,
        smoke: smoke,
        meteor: {
            active: false,
            x: 0,
            y: 0,
            vx: -2.4,
            vy: 1.05,
            life: 0,
            maxLife: 18,
            cooldown: 24
        }
    };
}

function triggerMeteor(state) {
    if (!state || !state.meteor)
        return;
    var m = state.meteor;
    m.active = true;
    m.x = 34 + Math.floor(Math.random() * 96);
    m.y = 6 + Math.floor(Math.random() * 18);
    m.vx = -2.5 - Math.random() * 0.9;
    m.vy = 0.95 + Math.random() * 0.45;
    m.life = 0;
    m.maxLife = 15 + Math.floor(Math.random() * 6);
    m.cooldown = 45 + Math.floor(Math.random() * 45);
}

// ---------------------------------------------------------------------------
// Palette Builder (Midnight / Matugen / Dusk)
// ---------------------------------------------------------------------------
function buildPalette(paletteMode, themeHints) {
    var mode = (paletteMode === "matugen" || paletteMode === "dusk") ? paletteMode : "midnight";

    if (mode === "dusk") {
        return {
            skyTop: [14, 11, 30],
            skyMid: [34, 21, 58],
            skyHor: [76, 39, 78],
            moonLit: [255, 241, 214],
            moonMid: [224, 200, 174],
            moonCrater: [194, 168, 148],
            moonDark: [36, 26, 56],
            halo: [188, 138, 198],
            starBright: [255, 246, 232],
            starDim: [164, 132, 186],
            cloud: [62, 38, 82],
            bgRidge: [26, 17, 42],
            midStruct: [19, 13, 33],
            fgRoof: [12, 9, 22],
            fgEdge: [52, 34, 74],
            winWarm: [255, 198, 108],
            winSoft: [232, 146, 86],
            beacon: [255, 92, 112],
            catLight: [236, 226, 214],
            catDark: [18, 15, 30],
            catEye: [255, 214, 118],
            smoke: [108, 86, 128]
        };
    }

    if (mode === "matugen" && themeHints) {
        var s0 = hexToRgb(themeHints.surface0, [14, 16, 28]);
        var acc = hexToRgb(themeHints.accent, [148, 132, 236]);
        var alt = hexToRgb(themeHints.accentAlt, [242, 166, 196]);
        var skyTop = mixRgb(s0, [6, 8, 18], 0.45);
        var skyMid = mixRgb(s0, acc, 0.22);
        var skyHor = mixRgb(s0, mixRgb(acc, alt, 0.4), 0.34);
        return {
            skyTop: skyTop,
            skyMid: skyMid,
            skyHor: skyHor,
            moonLit: mixRgb([252, 248, 234], acc, 0.10),
            moonMid: mixRgb([214, 210, 204], acc, 0.16),
            moonCrater: mixRgb([178, 176, 180], acc, 0.22),
            moonDark: mixRgb(skyMid, [20, 24, 40], 0.35),
            halo: mixRgb(acc, [220, 228, 255], 0.45),
            starBright: [248, 248, 255],
            starDim: mixRgb(acc, [180, 190, 220], 0.5),
            cloud: mixRgb(skyHor, acc, 0.18),
            bgRidge: mixRgb(s0, acc, 0.12),
            midStruct: mixRgb(s0, [8, 9, 16], 0.38),
            fgRoof: mixRgb(s0, [5, 6, 12], 0.62),
            fgEdge: mixRgb(s0, acc, 0.28),
            winWarm: mixRgb([255, 208, 120], alt, 0.18),
            winSoft: mixRgb([224, 152, 92], alt, 0.25),
            beacon: [255, 92, 108],
            catLight: [236, 232, 224],
            catDark: mixRgb(s0, [10, 12, 18], 0.55),
            catEye: [255, 220, 122],
            smoke: mixRgb(skyHor, [200, 206, 220], 0.32)
        };
    }

    // Default: Midnight Indigo (classic cozy lo-fi rooftop)
    return {
        skyTop: [10, 14, 30],
        skyMid: [18, 26, 54],
        skyHor: [34, 48, 86],
        moonLit: [252, 246, 224],
        moonMid: [222, 214, 192],
        moonCrater: [184, 178, 164],
        moonDark: [26, 35, 66],
        halo: [142, 170, 226],
        starBright: [248, 250, 255],
        starDim: [130, 152, 204],
        cloud: [44, 58, 98],
        bgRidge: [20, 28, 52],
        midStruct: [15, 20, 38],
        fgRoof: [10, 13, 24],
        fgEdge: [42, 54, 86],
        winWarm: [255, 206, 114],
        winSoft: [226, 152, 76],
        beacon: [255, 86, 102],
        catLight: [238, 232, 218],
        catDark: [16, 19, 32],
        catEye: [255, 218, 116],
        smoke: [98, 112, 148]
    };
}

// ---------------------------------------------------------------------------
// Pixel Drawing Helpers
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
// Scene Layers
// ---------------------------------------------------------------------------
function drawSky(buf, pal) {
    var horizonY = 74;
    for (var y = 0; y < PH; y++) {
        var t = clamp(y / horizonY, 0, 1);
        var cA, cB, localT;
        if (t < 0.55) {
            cA = pal.skyTop;
            cB = pal.skyMid;
            localT = t / 0.55;
        } else {
            cA = pal.skyMid;
            cB = pal.skyHor;
            localT = (t - 0.55) / 0.45;
        }
        // Quantize into 5 bands with Bayer 4x4 ordered dithering
        var steps = 5;
        var scaled = localT * steps;
        var band = Math.floor(scaled);
        var frac = scaled - band;
        var col0 = packArr(mixRgb(cA, cB, clamp(band / steps, 0, 1)));
        var col1 = packArr(mixRgb(cA, cB, clamp((band + 1) / steps, 0, 1)));
        var row = y * PW;
        var by = (y & 3) * 4;
        for (var x = 0; x < PW; x++) {
            var thr = (BAYER4[by + (x & 3)] + 0.5) / 16.0;
            buf[row + x] = (frac > thr) ? col1 : col0;
        }
    }
}

function drawStars(buf, state, pal, animTick, moonCx, moonCy) {
    var bright = packArr(pal.starBright);
    var dim = packArr(pal.starDim);
    for (var i = 0; i < state.stars.length; i++) {
        var st = state.stars[i];
        var dx = st.x - moonCx;
        var dy = st.y - moonCy;
        if (dx * dx + dy * dy < 320)
            continue; // keep immediate moon halo uncluttered

        var pulse = 0.5 + 0.5 * Math.sin(animTick * 0.14 * st.speed + st.offset);
        if (st.tier === 0) {
            if (pulse > 0.35)
                setPx(buf, st.x, st.y, dim);
        } else if (st.tier === 1) {
            setPx(buf, st.x, st.y, pulse > 0.58 ? bright : dim);
        } else {
            // Plus-shaped twinkling star
            setPx(buf, st.x, st.y, bright);
            if (pulse > 0.52) {
                setPx(buf, st.x - 1, st.y, dim);
                setPx(buf, st.x + 1, st.y, dim);
                setPx(buf, st.x, st.y - 1, dim);
                setPx(buf, st.x, st.y + 1, dim);
            }
        }
    }
}

function drawMoon(buf, pal, metrics, cx, cy, r) {
    var phase = metrics.phase;
    var illum = metrics.illumFrac;

    // Soft pixel halo (strength scales with illumination)
    var haloR = r + 7;
    var haloStrength = 0.08 + illum * 0.24;
    for (var hy = -haloR; hy <= haloR; hy++) {
        for (var hx = -haloR; hx <= haloR; hx++) {
            var d2 = hx * hx + hy * hy;
            if (d2 <= r * r || d2 > haloR * haloR)
                continue;
            var dist = Math.sqrt(d2) - r;
            var falloff = 1.0 - dist / (haloR - r);
            var bayer = (BAYER4[((cy + hy) & 3) * 4 + ((cx + hx) & 3)] + 0.5) / 16.0;
            if (falloff * 0.85 > bayer * 0.72) {
                blendPx(buf, cx + hx, cy + hy, pal.halo, haloStrength * falloff);
            }
        }
    }

    // Sun direction vector for Northern Hemisphere phase geometry:
    // phase 0.0 = New (sz = -1), 0.25 = First Quarter (sx = +1 right lit),
    // 0.5 = Full (sz = +1), 0.75 = Last Quarter (sx = -1 left lit)
    var alpha = phase * 2.0 * Math.PI;
    var sx = Math.sin(alpha);
    var sz = -Math.cos(alpha);

    // Subtle hand-placed maria/craters (in normalized moon coordinates)
    var craters = [
        { x: -0.28, y: -0.24, r: 0.26 },
        { x:  0.22, y: -0.10, r: 0.22 },
        { x: -0.10, y:  0.26, r: 0.20 },
        { x:  0.34, y:  0.24, r: 0.14 },
        { x: -0.44, y:  0.14, r: 0.15 }
    ];

    var colLit = packArr(pal.moonLit);
    var colMid = packArr(pal.moonMid);
    var colCrater = packArr(pal.moonCrater);
    var colDark = packArr(pal.moonDark);
    var colDarkRim = packArr(mixRgb(pal.moonDark, pal.halo, 0.22));

    for (var dy = -r; dy <= r; dy++) {
        for (var dx = -r; dx <= r; dx++) {
            var d2m = dx * dx + dy * dy;
            if (d2m > r * r + 1)
                continue;
            var nx = dx / r;
            var ny = dy / r;
            var nz2 = 1.0 - nx * nx - ny * ny;
            var nz = nz2 > 0 ? Math.sqrt(nz2) : 0;

            var ndotl = nx * sx + nz * sz;
            var bayerM = (BAYER4[((cy + dy) & 3) * 4 + ((cx + dx) & 3)] + 0.5) / 16.0;

            var inCrater = false;
            for (var ci = 0; ci < craters.length; ci++) {
                var cr = craters[ci];
                var cdx = nx - cr.x;
                var cdy = ny - cr.y;
                if (cdx * cdx + cdy * cdy < cr.r * cr.r) {
                    inCrater = true;
                    break;
                }
            }

            var pxCol;
            if (ndotl > 0.18) {
                pxCol = inCrater ? colCrater : (ndotl > 0.48 ? colLit : colMid);
            } else if (ndotl > -0.06) {
                // Dithered terminator band
                var bandT = (ndotl + 0.06) / 0.24;
                if (bandT > bayerM)
                    pxCol = inCrater ? colCrater : colMid;
                else
                    pxCol = colDark;
            } else {
                // Earthshine on dark side + subtle rim on New Moon
                var rim = (d2m >= (r - 1) * (r - 1)) ? colDarkRim : colDark;
                pxCol = rim;
            }
            setPx(buf, cx + dx, cy + dy, pxCol);
        }
    }
}

function drawClouds(buf, state, pal, animTick) {
    for (var i = 0; i < state.clouds.length; i++) {
        var c = state.clouds[i];
        var cx = Math.floor((c.x + animTick * c.speed) % (PW + c.w + 16)) - c.w - 4;
        var cy = c.y;
        var hw = c.w * 0.5;
        var hh = c.h * 0.5;
        for (var dy = -Math.ceil(hh); dy <= Math.ceil(hh); dy++) {
            for (var dx = -Math.ceil(hw); dx <= Math.ceil(hw); dx++) {
                var nx = dx / hw;
                var ny = dy / hh;
                // Slightly puffy asymmetric cloud silhouette
                var puff = nx * nx + ny * ny - 0.18 * Math.cos(nx * 3.14);
                if (puff > 1.0)
                    continue;
                var px = cx + dx;
                var py = cy + dy;
                if (px < 0 || px >= PW || py < 0 || py >= PH)
                    continue;
                var bayer = (BAYER4[(py & 3) * 4 + (px & 3)] + 0.5) / 16.0;
                if ((1.0 - puff) * 1.15 > bayer * 0.9) {
                    blendPx(buf, px, py, pal.cloud, 0.42);
                }
            }
        }
    }
}

function updateAndDrawMeteor(buf, state, pal, enabled, advance) {
    var m = state.meteor;
    if (!enabled) {
        m.active = false;
        return;
    }
    if (advance) {
        if (m.active) {
            m.x += m.vx;
            m.y += m.vy;
            m.life += 1;
            if (m.life >= m.maxLife || m.x < -12 || m.y > 68) {
                m.active = false;
            }
        } else {
            m.cooldown -= 1;
            if (m.cooldown <= 0) {
                triggerMeteor(state);
            }
        }
    }
    if (!m.active)
        return;

    var headCol = packArr(pal.starBright);
    var trailLen = 8;
    for (var t = 0; t < trailLen; t++) {
        var tx = Math.round(m.x - m.vx * t * 0.45);
        var ty = Math.round(m.y - m.vy * t * 0.45);
        if (t === 0) {
            setPx(buf, tx, ty, headCol);
        } else {
            var a = (1.0 - t / trailLen) * 0.78;
            blendPx(buf, tx, ty, pal.starBright, a);
        }
    }
}

// ---------------------------------------------------------------------------
// Rooftop Cats (Shiero & Kuro silhouettes watching the moon!)
// ---------------------------------------------------------------------------
function drawRooftopCats(buf, pal, ledgeY, animTick) {
    var light = packArr(pal.catLight);
    var dark = packArr(pal.catDark);
    var eye = packArr(pal.catEye);
    var earTwitch = ((animTick % 29) === 0) ? 1 : 0;
    var tailPhase = Math.floor(animTick / 4) % 4;

    // Cat 1 (Shiero - light silhouette on left-center of parapet, facing moon)
    var x1 = 44;
    var y1 = ledgeY;
    // Body
    fillRectPx(buf, x1, y1 - 5, 5, 5, light);
    fillRectPx(buf, x1 + 1, y1 - 6, 4, 1, light);
    // Head
    fillRectPx(buf, x1 + 2, y1 - 9, 4, 3, light);
    // Ears
    setPx(buf, x1 + 2, y1 - 10, light);
    setPx(buf, x1 + 5, y1 - 10 + earTwitch, light);
    // Swaying tail
    var t1 = (tailPhase === 1 || tailPhase === 2) ? 1 : 0;
    setPx(buf, x1 - 1, y1 - 1, light);
    setPx(buf, x1 - 2, y1 - 2, light);
    setPx(buf, x1 - 2 - t1, y1 - 3, light);
    setPx(buf, x1 - 2 - t1, y1 - 4, light);

    // Cat 2 (Kuro - dark silhouette sitting right beside Shiero)
    var x2 = 54;
    var y2 = ledgeY;
    // Body
    fillRectPx(buf, x2, y2 - 4, 5, 4, dark);
    fillRectPx(buf, x2 + 1, y2 - 5, 3, 1, dark);
    // Head
    fillRectPx(buf, x2 + 1, y2 - 8, 4, 3, dark);
    // Ears
    setPx(buf, x2 + 1, y2 - 9, dark);
    setPx(buf, x2 + 4, y2 - 9, dark);
    // Blinking tiny golden eyes (every ~36 ticks)
    if ((animTick % 37) !== 0) {
        setPx(buf, x2 + 2, y2 - 7, eye);
        setPx(buf, x2 + 4, y2 - 7, eye);
    }
    // Tail curled right
    var t2 = (tailPhase === 0 || tailPhase === 3) ? 1 : 0;
    setPx(buf, x2 + 5, y2 - 1, dark);
    setPx(buf, x2 + 6, y2 - 2, dark);
    setPx(buf, x2 + 6 + t2, y2 - 3, dark);
}

// ---------------------------------------------------------------------------
// Rooftop 1: Midnight City Apartment
// ---------------------------------------------------------------------------
function drawCityRooftop(buf, pal, animTick, showCats) {
    var ridge = packArr(pal.bgRidge);
    var mid = packArr(pal.midStruct);
    var fg = packArr(pal.fgRoof);
    var edge = packArr(pal.fgEdge);
    var winW = packArr(pal.winWarm);
    var winS = packArr(pal.winSoft);
    var beacon = packArr(pal.beacon);

    // Distant skyline
    var bgBuildings = [
        [0, 62, 16], [15, 56, 14], [28, 66, 18], [45, 58, 16],
        [60, 64, 15], [74, 54, 18], [91, 61, 16], [106, 52, 20], [125, 60, 19]
    ];
    for (var i = 0; i < bgBuildings.length; i++) {
        var b = bgBuildings[i];
        fillRectPx(buf, b[0], b[1], b[2], PH - b[1], ridge);
    }

    // Midground buildings with warm windows
    var midBuildings = [
        [4, 68, 22], [32, 64, 24], [64, 70, 20], [92, 62, 26], [122, 67, 22]
    ];
    for (var m = 0; m < midBuildings.length; m++) {
        var mb = midBuildings[m];
        fillRectPx(buf, mb[0], mb[1], mb[2], PH - mb[1], mid);
        // Tiny apartment windows
        for (var wy = mb[1] + 4; wy < 84; wy += 5) {
            for (var wx = mb[0] + 3; wx < mb[0] + mb[2] - 4; wx += 5) {
                var h = hash2(wx, wy);
                if (h > 0.56) {
                    var slowToggle = ((Math.floor(animTick / 45) + wx) % 7 === 0) && h < 0.62;
                    if (!slowToggle) {
                        fillRectPx(buf, wx, wy, 2, 2, h > 0.78 ? winW : winS);
                    }
                }
            }
        }
    }

    // Classic rooftop water tower on left
    var wx0 = 14;
    fillRectPx(buf, wx0 + 2, 74, 2, 12, fg);
    fillRectPx(buf, wx0 + 10, 74, 2, 12, fg);
    fillRectPx(buf, wx0 + 4, 78, 6, 1, fg);
    fillRectPx(buf, wx0, 62, 14, 12, fg);
    fillRectPx(buf, wx0, 65, 14, 1, edge);
    fillRectPx(buf, wx0, 70, 14, 1, edge);
    // Conical roof
    for (var r = 0; r < 5; r++) {
        fillRectPx(buf, wx0 + r + 1, 61 - r, 12 - r * 2, 1, fg);
    }

    // Radio mast on right with blinking red beacon
    var mx = 114;
    fillRectPx(buf, mx, 48, 1, 36, fg);
    fillRectPx(buf, mx - 2, 56, 5, 1, fg);
    fillRectPx(buf, mx - 1, 52, 3, 1, fg);
    if ((Math.floor(animTick / 6) % 2) === 0) {
        setPx(buf, mx, 47, beacon);
        blendPx(buf, mx - 1, 47, pal.beacon, 0.35);
        blendPx(buf, mx + 1, 47, pal.beacon, 0.35);
        blendPx(buf, mx, 46, pal.beacon, 0.35);
    }

    // Foreground rooftop parapet
    var ledgeY = 86;
    fillRectPx(buf, 0, ledgeY, PW, PH - ledgeY, fg);
    fillRectPx(buf, 0, ledgeY, PW, 2, edge);
    // Rooftop AC unit on right
    fillRectPx(buf, 118, ledgeY - 8, 18, 8, fg);
    fillRectPx(buf, 118, ledgeY - 8, 18, 1, edge);
    fillRectPx(buf, 121, ledgeY - 6, 6, 4, mid);
    fillRectPx(buf, 130, ledgeY - 5, 4, 1, edge);
    fillRectPx(buf, 130, ledgeY - 3, 4, 1, edge);

    if (showCats)
        drawRooftopCats(buf, pal, ledgeY, animTick);
}

// ---------------------------------------------------------------------------
// Rooftop 2: Old Damascus Courtyard Rooftop
// ---------------------------------------------------------------------------
function drawDamascusRooftop(buf, pal, animTick, showCats) {
    var ridge = packArr(pal.bgRidge);
    var mid = packArr(pal.midStruct);
    var fg = packArr(pal.fgRoof);
    var edge = packArr(pal.fgEdge);
    var winW = packArr(pal.winWarm);
    var winS = packArr(pal.winSoft);

    // Mount Qasioun hillside silhouette in background with scattered hillside lights
    for (var x = 0; x < PW; x++) {
        var hillY = 66 - Math.round(Math.sin(x * 0.028 + 0.4) * 9 + Math.cos(x * 0.06) * 3);
        fillRectPx(buf, x, hillY, 1, PH - hillY, ridge);
        if (x % 6 === 2 && hash2(x, 77) > 0.45) {
            var ly = hillY + 3 + Math.floor(hash2(x, 91) * 8);
            if (ly < 76)
                setPx(buf, x, ly, hash2(x, 55) > 0.5 ? winW : winS);
        }
    }

    // Old city midground domes & minaret
    fillRectPx(buf, 0, 74, PW, 16, mid);
    // Classic dome (center-left)
    var dcx = 30;
    var dcy = 74;
    for (var dy = -11; dy <= 0; dy++) {
        for (var dx = -12; dx <= 12; dx++) {
            if ((dx * dx) / 144.0 + (dy * dy) / 121.0 <= 1.0)
                setPx(buf, dcx + dx, dcy + dy, mid);
        }
    }
    fillRectPx(buf, dcx, dcy - 14, 1, 3, mid); // finial

    // Slender minaret on right-mid
    var minX = 114;
    fillRectPx(buf, minX, 54, 6, 26, mid);
    fillRectPx(buf, minX - 1, 62, 8, 2, mid); // balcony
    fillRectPx(buf, minX + 1, 49, 4, 5, mid);
    fillRectPx(buf, minX + 2, 45, 2, 4, mid);
    // Warm balcony light
    setPx(buf, minX + 2, 61, winW);
    setPx(buf, minX + 3, 61, winW);

    // Warm glowing arched windows in midground
    var arches = [14, 52, 74, 92];
    for (var ai = 0; ai < arches.length; ai++) {
        var ax = arches[ai];
        fillRectPx(buf, ax, 77, 3, 4, winS);
        setPx(buf, ax + 1, 76, winW);
    }

    // Foreground Damascene stone parapet with crenelated edge
    var ledgeY = 86;
    fillRectPx(buf, 0, ledgeY, PW, PH - ledgeY, fg);
    fillRectPx(buf, 0, ledgeY, PW, 2, edge);
    // Subtle stone blocks
    for (var bx = 0; bx < PW; bx += 14) {
        fillRectPx(buf, bx, ledgeY + 2, 1, 7, edge);
        fillRectPx(buf, bx + 7, ledgeY + 9, 1, 8, edge);
    }
    fillRectPx(buf, 0, ledgeY + 9, PW, 1, edge);

    // Hanging courtyard brass lantern on right post with soft amber flicker
    var lx = 124;
    fillRectPx(buf, lx + 4, ledgeY - 18, 2, 18, fg);
    fillRectPx(buf, lx - 2, ledgeY - 18, 7, 1, fg);
    fillRectPx(buf, lx - 1, ledgeY - 17, 1, 3, fg);
    // Lantern body
    fillRectPx(buf, lx - 3, ledgeY - 14, 5, 6, fg);
    var flicker = ((animTick % 7) < 5) ? winW : winS;
    fillRectPx(buf, lx - 2, ledgeY - 13, 3, 4, flicker);
    // Warm lantern glow halo
    for (var gy = -5; gy <= 5; gy++) {
        for (var gx = -5; gx <= 5; gx++) {
            var gd2 = gx * gx + gy * gy;
            if (gd2 > 4 && gd2 <= 25) {
                blendPx(buf, lx - 1 + gx, ledgeY - 11 + gy, pal.winWarm, 0.18 * (1.0 - gd2 / 26.0));
            }
        }
    }

    // Potted jasmine bush silhouette on left ledge
    fillRectPx(buf, 10, ledgeY - 5, 7, 5, fg);
    fillRectPx(buf, 9, ledgeY - 6, 9, 1, edge);
    fillRectPx(buf, 11, ledgeY - 10, 5, 4, fg);
    setPx(buf, 12, ledgeY - 9, packArr(pal.starBright)); // tiny white jasmine blossom
    setPx(buf, 15, ledgeY - 8, packArr(pal.starBright));

    if (showCats)
        drawRooftopCats(buf, pal, ledgeY, animTick);
}

// ---------------------------------------------------------------------------
// Rooftop 3: Cozy Sloped Cottage & Chimney
// ---------------------------------------------------------------------------
function drawCottageRooftop(buf, pal, state, animTick, showCats) {
    var ridge = packArr(pal.bgRidge);
    var mid = packArr(pal.midStruct);
    var fg = packArr(pal.fgRoof);
    var edge = packArr(pal.fgEdge);
    var winW = packArr(pal.winWarm);
    var winS = packArr(pal.winSoft);

    // Distant pine tree line
    for (var x = 0; x < PW; x++) {
        var treeH = 74 - Math.round((Math.sin(x * 0.19) * 3) + (hash2(x >> 2, 19) * 7));
        fillRectPx(buf, x, treeH, 1, PH - treeH, ridge);
    }

    // Rising chimney smoke puffs
    var chimX = 22;
    var chimTopY = 66;
    for (var si = 0; si < state.smoke.length; si++) {
        var p = (state.smoke[si].phase + animTick * 0.018) % 1.0;
        var sx = Math.round(chimX + 3 + Math.sin(p * 5.0) * 3 + p * 12);
        var sy = Math.round(chimTopY - 2 - p * 26);
        var rad = p < 0.35 ? 2 : 3;
        var alpha = (1.0 - p) * 0.48;
        for (var dy = -rad; dy <= rad; dy++) {
            for (var dx = -rad; dx <= rad; dx++) {
                if (dx * dx + dy * dy <= rad * rad) {
                    blendPx(buf, sx + dx, sy + dy, pal.smoke, alpha);
                }
            }
        }
    }

    // Brick chimney on left
    fillRectPx(buf, chimX, chimTopY, 8, 22, fg);
    fillRectPx(buf, chimX - 1, chimTopY, 10, 2, edge);

    // Foreground flat roof ridge + tiled slope below
    var ledgeY = 84;
    fillRectPx(buf, 0, ledgeY, PW, PH - ledgeY, fg);
    fillRectPx(buf, 0, ledgeY, PW, 2, edge);
    // Scalloped roof tiles pattern
    for (var ty = ledgeY + 4; ty < PH; ty += 5) {
        var off = ((ty - ledgeY) % 10 === 4) ? 0 : 4;
        for (var tx = off; tx < PW; tx += 8) {
            fillRectPx(buf, tx, ty, 6, 1, mid);
            setPx(buf, tx, ty - 1, edge);
        }
    }

    // Cozy glowing dormer window on right
    var dx0 = 104;
    var dy0 = 72;
    fillRectPx(buf, dx0, dy0, 18, 14, fg);
    // Gable roof over dormer
    for (var gr = 0; gr < 6; gr++) {
        fillRectPx(buf, dx0 - 2 + gr, dy0 - gr, 22 - gr * 2, 1, fg);
        setPx(buf, dx0 - 2 + gr, dy0 - gr, edge);
        setPx(buf, dx0 + 19 - gr, dy0 - gr, edge);
    }
    // Warm window panes
    fillRectPx(buf, dx0 + 4, dy0 + 3, 4, 4, winW);
    fillRectPx(buf, dx0 + 10, dy0 + 3, 4, 4, winW);
    fillRectPx(buf, dx0 + 4, dy0 + 8, 4, 4, winS);
    fillRectPx(buf, dx0 + 10, dy0 + 8, 4, 4, winS);

    if (showCats)
        drawRooftopCats(buf, pal, ledgeY, animTick);
}

// ---------------------------------------------------------------------------
// Main Frame Render + RLE Canvas Painter
// ---------------------------------------------------------------------------
function renderFrame(state, opts) {
    if (!state || !state.buf)
        return;

    var buf = state.buf;
    var rooftop = (opts && opts.rooftop) ? opts.rooftop : "city";
    var paletteMode = (opts && opts.palette) ? opts.palette : "midnight";
    var showCats = opts ? Boolean(opts.showCats) : true;
    var showMeteor = opts ? Boolean(opts.showShootingStars) : true;
    var animTick = (opts && typeof opts.animTick === "number") ? opts.animTick : 0;
    var advance = opts ? Boolean(opts.advance) : false;
    var metrics = (opts && opts.metrics) ? opts.metrics : getMoonMetrics(Date.now(), -1);
    var themeHints = opts ? opts.themeHints : null;

    var pal = buildPalette(paletteMode, themeHints);

    // Moon position sits comfortably in the upper-right sky
    var moonCx = 104;
    var moonCy = 27;
    var moonR = 13;

    // Cache static sky + 3D spherical moon buffer per palette/phase so ticks skip 15k px sky+moon math
    var phaseKey = Math.round((metrics ? metrics.phase : 0) * 1000);
    var hintKey = (paletteMode === "matugen" && themeHints)
        ? (String(themeHints.surface0 || "") + "|" + String(themeHints.accent || "") + "|" + String(themeHints.accentAlt || ""))
        : "";
    var bgCacheKey = paletteMode + "|" + phaseKey + "|" + hintKey;
    if (!state._skyMoonBuf || state._skyMoonKey !== bgCacheKey) {
        if (!state._skyMoonBuf || state._skyMoonBuf.length !== buf.length)
            state._skyMoonBuf = new Uint32Array(buf.length);
        drawSky(state._skyMoonBuf, pal);
        drawMoon(state._skyMoonBuf, pal, metrics, moonCx, moonCy, moonR);
        state._skyMoonKey = bgCacheKey;
    }
    buf.set(state._skyMoonBuf);
    drawStars(buf, state, pal, animTick, moonCx, moonCy);
    drawClouds(buf, state, pal, animTick);
    updateAndDrawMeteor(buf, state, pal, showMeteor, advance);

    if (rooftop === "damascus") {
        drawDamascusRooftop(buf, pal, animTick, showCats);
    } else if (rooftop === "cottage") {
        drawCottageRooftop(buf, pal, state, animTick, showCats);
    } else {
        drawCityRooftop(buf, pal, animTick, showCats);
    }
}

// Dirty-pixel color-bucketed horizontal run-length fillRect() painter for crisp QML Canvas.
// On incremental ticks, only pixels changed since state._prevBuf are painted (~10-40x faster).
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
