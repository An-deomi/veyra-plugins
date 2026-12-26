"""Generate crisp Neo-Cartoon pixel-art sprite sheets and RenFrames.js for Pixel Ren.

Run manually whenever updating sprite art:
    python3 ~/veyra-plugins/desktop/pixel-ren/generate_sprites.py
"""
from __future__ import annotations

import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
SPRITES_DIR = ROOT / "sprites"
FRAME_W = 40
FRAME_H = 40
COLS = 4

# Antigravity Zero-G canonical palette
PALETTE: dict[str, tuple[int, int, int, int]] = {
    ".": (0, 0, 0, 0),
    "o": (13, 14, 23, 255),      # #0D0E17 crisp bold outline
    "d": (48, 69, 158, 255),     # #30459E deep indigo shadow
    "b": (79, 140, 255, 255),    # #4F8CFF electric blue body mid
    "l": (126, 169, 255, 255),   # #7EA9FF bright blue highlight
    "h": (196, 224, 255, 255),   # #C4E0FF soft specular rim
    "v": (123, 104, 238, 255),   # #7B68EE violet-blue shading
    "a": (167, 139, 250, 255),   # #A78BFA violet accent/spark
    "k": (20, 21, 33, 255),      # #141521 eyes / shades dark
    "w": (244, 237, 228, 255),   # #F4EDE4 warm cream / white glint
    "c": (56, 189, 248, 255),    # #38BDF8 cyan hover ring & glow
    "i": (196, 246, 255, 255),   # #C4F6FF bright ice-cyan core
    "p": (229, 156, 232, 255),   # #E59CE8 soft blush cheeks
    "g": (74, 222, 128, 255),    # #4ADE80 diff green
    "r": (248, 113, 113, 255),   # #F87171 diff coral-red
    "y": (253, 224, 71, 255),    # #FDE047 warm celebration spark
    "s": (148, 163, 184, 255),   # #94A3B8 slate laptop / mug shade
    "m": (71, 85, 105, 255),     # #475569 dark slate
    "f": (111, 78, 55, 255),     # #6F4E37 warm coffee
}

STATES = [
    "idle",
    "idle_coffee",
    "thinking",
    "terminal",
    "editing",
    "reading",
    "browsing",
    "celebrate",
    "sleep",
    "supervising",
    "error",
    "wave",
]


class Grid:
    def __init__(self, w: int = FRAME_W, h: int = FRAME_H) -> None:
        self.w = w
        self.h = h
        self.px = [["." for _ in range(w)] for _ in range(h)]

    def set(self, x: int, y: int, ch: str) -> None:
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[y][x] = ch

    def get(self, x: int, y: int) -> str:
        if 0 <= x < self.w and 0 <= y < self.h:
            return self.px[y][x]
        return "."

    def rect(self, x: int, y: int, w: int, h: int, ch: str) -> None:
        for yy in range(y, y + h):
            for xx in range(x, x + w):
                self.set(xx, yy, ch)

    def hline(self, x1: int, x2: int, y: int, ch: str) -> None:
        for xx in range(min(x1, x2), max(x1, x2) + 1):
            self.set(xx, y, ch)

    def line(self, x0: int, y0: int, x1: int, y1: int, ch: str) -> None:
        dx = abs(x1 - x0)
        dy = -abs(y1 - y0)
        sx = 1 if x0 < x1 else -1
        sy = 1 if y0 < y1 else -1
        err = dx + dy
        while True:
            self.set(x0, y0, ch)
            if x0 == x1 and y0 == y1:
                break
            e2 = 2 * err
            if e2 >= dy:
                err += dy
                x0 += sx
            if e2 <= dx:
                err += dx
                y0 += sy

    def sparkle(self, cx: int, cy: int, ch: str = "w", core: str = "i", big: bool = False) -> None:
        self.set(cx, cy, core if big else ch)
        if big:
            self.set(cx - 1, cy, ch)
            self.set(cx + 1, cy, ch)
            self.set(cx, cy - 1, ch)
            self.set(cx, cy + 1, ch)
        else:
            self.set(cx - 1, cy, "c" if ch == "w" else ch)
            self.set(cx + 1, cy, "c" if ch == "w" else ch)
            self.set(cx, cy - 1, "c" if ch == "w" else ch)
            self.set(cx, cy + 1, "c" if ch == "w" else ch)

    def outline_mask(self, mask: set[tuple[int, int]], ch: str = "o") -> None:
        for x, y in mask:
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if (nx, ny) not in mask and self.get(nx, ny) == ".":
                    self.set(nx, ny, ch)

    def to_image(self) -> Image.Image:
        img = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
        pix = img.load()
        for y in range(self.h):
            for x in range(self.w):
                pix[x, y] = PALETTE[self.px[y][x]]
        return img

    def to_rle(self) -> str:
        flat = "".join("".join(row) for row in self.px)
        out: list[str] = []
        i = 0
        n = len(flat)
        while i < n:
            ch = flat[i]
            j = i + 1
            while j < n and flat[j] == ch:
                j += 1
            run = j - i
            out.append(f"{run}{ch}" if run > 1 else ch)
            i = j
        return "".join(out)


def draw_hover_ring(g: Grid, cx: int = 20, cy: int = 34, rx: float = 8.5, ry: float = 2.4, bright: int = 0) -> None:
    """Glowing cyan elliptical zero-G hover ring beneath Ren."""
    outer_pts: set[tuple[int, int]] = set()
    inner_pts: set[tuple[int, int]] = set()
    for y in range(cy - 4, cy + 5):
        for x in range(cx - 11, cx + 12):
            nx = (x - cx) / rx
            ny = (y - cy) / ry
            d = nx * nx + ny * ny
            if 0.60 <= d <= 1.28:
                outer_pts.add((x, y))
            if 0.78 <= d <= 1.04:
                inner_pts.add((x, y))
    for x, y in outer_pts:
        if g.get(x, y) == ".":
            g.set(x, y, "c" if (y >= cy or bright % 2 == 0) else "l")
    for x, y in inner_pts:
        # Brighter top rim and sparkling core on front edge
        if y == cy + 2 or (y == cy + 1 and abs(x - cx) <= 4) or (bright % 2 == 1 and abs(x - cx) >= 6):
            g.set(x, y, "i")
        elif y >= cy:
            g.set(x, y, "i" if (x + bright) % 3 == 0 else "c")
        else:
            g.set(x, y, "c")


def draw_blob_body(
    g: Grid,
    cx: int = 20,
    top_y: int = 7,
    shift_y: int = 0,
    tilt_x: int = 0,
    sparkle_phase: int = 0,
    hip_bulge_right: bool = False,
) -> tuple[int, int]:
    """Draw Ren's iconic dome-headed wavy-hemmed zero-G body with sparkles & outline."""
    top = top_y + shift_y
    height = 20
    mask: set[tuple[int, int]] = set()

    for dy in range(height):
        y = top + dy
        # Dome profile widening softly toward bottom hem
        if dy == 0:
            hw = 4
        elif dy == 1:
            hw = 6
        elif dy == 2:
            hw = 7
        elif dy == 3:
            hw = 8
        elif dy <= 5:
            hw = 9
        elif dy <= 10:
            hw = 9 if dy < 9 else 10
        elif dy <= 15:
            hw = 10
        else:
            hw = 10

        # Subtle calm head-tilt offset on upper rows
        tx = 0
        if tilt_x != 0:
            if dy <= 5:
                tx = tilt_x
            elif dy <= 11:
                tx = tilt_x // 2

        extra_r = 1 if (hip_bulge_right and 11 <= dy <= 14) else 0
        for x in range(cx - hw + tx, cx + hw + 1 + tx + extra_r):
            # 3-lobe wavy bottom hem (matching reference silhouette)
            if dy == height - 1:
                rel = x - (cx + tx)
                # Keep 3 rounded lobes around rel = -7, 0, +7
                if abs(rel) <= 2 or abs(rel + 7) <= 2 or abs(rel - 7) <= 2:
                    mask.add((x, y))
            elif dy == height - 2:
                rel = x - (cx + tx)
                if abs(rel) == 4 or abs(rel) == 10:
                    continue
                mask.add((x, y))
            else:
                mask.add((x, y))

    # Draw bold #0D0E17 pixel outline first around body silhouette
    g.outline_mask(mask, "o")

    # Fill body with rich zero-G blue/indigo-violet shading
    for x, y in mask:
        dy = y - top
        rel = x - (cx + (tilt_x if dy <= 5 else tilt_x // 2 if dy <= 11 else 0))
        if dy <= 2 and -5 <= rel <= 3:
            col = "h" if (dy == 0 or (dy == 1 and -4 <= rel <= 1)) else "l"
        elif dy <= 5 and -8 <= rel <= -3:
            col = "h" if (rel <= -6 and dy in (2, 3)) else "l"
        elif dy <= 12 and -9 <= rel <= -6:
            col = "l" if rel >= -8 else "b"
        elif dy >= 17:
            col = "v" if abs(rel) <= 6 else "d"
        elif dy >= 15 and (rel >= 5 or rel <= -8):
            col = "d"
        elif rel >= 8:
            col = "v" if dy <= 13 else "d"
        elif rel >= 6 and dy >= 8:
            col = "v" if dy % 2 == 0 else "b"
        elif dy <= 7 and -2 <= rel <= 5:
            col = "b"
        else:
            col = "b"
        # Soft inner bottom hem highlight on each lobe
        if dy == height - 2 and (abs(rel) <= 1 or abs(rel + 7) <= 1 or abs(rel - 7) <= 1):
            col = "l"
        g.set(x, y, col)

    # Soft inner specular curved shine streak on upper-left dome
    tx_top = tilt_x
    for sx, sy in ((cx - 6 + tx_top, top + 4), (cx - 6 + tx_top, top + 5), (cx - 5 + tx_top, top + 3), (cx - 4 + tx_top, top + 2), (cx - 3 + tx_top, top + 1)):
        if (sx, sy) in mask:
            g.set(sx, sy, "h")

    # Signature scattered 4-point sparkles inside Ren's jelly body
    sparkles = [
        (cx - 5 + tx_top, top + 6, True),
        (cx + 6 + tx_top, top + 5, False),
        (cx - 7, top + 13, True),
        (cx + 5, top + 14, True),
        (cx - 1, top + 16, False),
        (cx + 7, top + 11, False),
        (cx - 4, top + 17, False),
    ]
    for idx, (sx, sy, is_cross) in enumerate(sparkles):
        if (sx, sy) not in mask:
            continue
        bright = (idx + sparkle_phase) % 3 == 0
        g.set(sx, sy, "w" if bright else "i")
        if is_cross and (idx + sparkle_phase) % 2 == 0:
            for nx, ny in ((sx - 1, sy), (sx + 1, sy), (sx, sy - 1), (sx, sy + 1)):
                if (nx, ny) in mask and g.get(nx, ny) in ("b", "l", "v", "d"):
                    g.set(nx, ny, "l" if not bright else "i")

    # Soft rim-bright edge dots along lower dome
    for lx, ly in ((cx + 2 + tx_top, top + 1), (cx + 4 + tx_top, top + 2)):
        if (lx, ly) in mask:
            g.set(lx, ly, "l")

    return cx + (tilt_x // 2 if tilt_x else 0), top


def draw_hand(g: Grid, pts: list[tuple[int, int]], fill: str = "b", hi: str = "l", over_body: bool = True) -> None:
    """Draw a solid filled rounded pixel mitten with bold #0D0E17 outline."""
    mask = set(pts)
    for x, y in mask:
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if (nx, ny) not in mask:
                existing = g.get(nx, ny)
                if over_body or existing == ".":
                    if existing not in ("k", "p"):
                        g.set(nx, ny, "o")
    min_y = min(y for _, y in mask)
    for x, y in mask:
        g.set(x, y, hi if y == min_y else fill)


def draw_mitten(g: Grid, x: int, y: int, w: int = 3, h: int = 3, over_body: bool = True) -> None:
    """Solid rounded mitten block with zero hollow gaps."""
    pts = [(xx, yy) for yy in range(y, y + h) for xx in range(x, x + w)]
    draw_hand(g, pts, over_body=over_body)


def draw_face(
    g: Grid,
    cx: int,
    top: int,
    mode: str = "chill",
    eye_dx: int = 0,
) -> None:
    """Draw Ren's expressive chill half-lidded eyes, blush cheeks, and tiny smile."""
    ey = top + 7
    lx = cx - 4 + eye_dx
    rx = cx + 2 + eye_dx

    # Blush cheeks (soft pink-lavender ovals)
    g.set(lx - 1, ey + 3, "p")
    g.set(lx, ey + 3, "p")
    g.set(rx + 1, ey + 3, "p")
    g.set(rx + 2, ey + 3, "p")

    if mode == "chill":
        # Crisp 1px flat bold dark top eyelid ("o") overhanging rounded dark pupil underneath
        for ex in (lx, rx):
            g.hline(ex, ex + 2, ey, "o")
            g.set(ex, ey + 1, "w")
            g.set(ex + 1, ey + 1, "k")
            g.set(ex + 2, ey + 1, "k")
        # Tiny cozy smile
        g.set(cx - 1 + eye_dx, ey + 3, "k")
        g.set(cx + eye_dx, ey + 4, "k")
        g.set(cx + 1 + eye_dx, ey + 3, "k")
    elif mode == "blink":
        for ex in (lx, rx):
            g.hline(ex, ex + 2, ey + 1, "o")
        g.set(cx - 1 + eye_dx, ey + 3, "k")
        g.set(cx + eye_dx, ey + 4, "k")
        g.set(cx + 1 + eye_dx, ey + 3, "k")
    elif mode == "glance":
        # Same crisp 1px flat dark top eyelid with gaze shifted toward eye_dx
        for ex in (lx, rx):
            g.hline(ex, ex + 2, ey, "o")
            px = ex + (1 if eye_dx >= 0 else 0)
            g.set(px, ey + 1, "k")
            g.set(px + 1, ey + 1, "k")
            g.set(ex + (0 if eye_dx >= 0 else 2), ey + 1, "w")
        g.set(cx + eye_dx, ey + 3, "k")
        g.set(cx + 1 + eye_dx, ey + 3, "k")
    elif mode == "smug":
        # Half-lidded left eye, raised curved brow cleanly ABOVE right eye, cheeky smirk
        g.hline(lx, lx + 2, ey - 1, "d")
        g.rect(lx, ey, 3, 2, "k")
        g.set(lx, ey + 1, "w")
        g.rect(rx, ey, 2, 2, "k")
        g.set(rx, ey + 1, "w")
        g.hline(rx, rx + 2, ey - 2, "k")
        g.set(rx + 1, ey - 3, "k")
        g.set(cx - 1, ey + 3, "k")
        g.set(cx, ey + 4, "k")
        g.set(cx + 1, ey + 3, "k")
        g.set(cx + 2, ey + 3, "k")
    elif mode == "happy":
        for ex in (lx, rx):
            g.set(ex, ey + 1, "k")
            g.set(ex + 1, ey, "k")
            g.set(ex + 2, ey + 1, "k")
        g.set(cx - 1, ey + 3, "k")
        g.set(cx, ey + 4, "k")
        g.set(cx + 1, ey + 3, "k")
    elif mode == "celebrate":
        draw_shades(g, cx, top)
        g.hline(cx - 2, cx + 2, ey + 3, "k")
        g.set(cx - 1, ey + 4, "k")
        g.set(cx, ey + 4, "p")
        g.set(cx + 1, ey + 4, "k")
    elif mode == "puzzled":
        for ex, dy_e in ((lx, 0), (rx, -1)):
            g.hline(ex, ex + 1, ey - 1 + dy_e, "d")
            g.rect(ex, ey + dy_e, 2, 2, "k")
            g.set(ex, ey + 1 + dy_e, "w")
        g.set(cx, ey + 3, "k")
        g.set(cx + 1, ey + 3, "k")


def draw_shades(g: Grid, cx: int = 20, top: int = 7) -> None:
    """Cool pixel sunglasses with diagonal specular white stripes."""
    ey = top + 6
    # Bridge & temple arms
    g.hline(cx - 9, cx + 9, ey, "o")
    g.hline(cx - 9, cx + 9, ey + 1, "o")
    # Left lens
    g.rect(cx - 7, ey, 6, 4, "k")
    g.hline(cx - 6, cx - 3, ey + 4, "o")
    # Left lens outer rim
    g.hline(cx - 7, cx - 2, ey - 1, "o")
    g.set(cx - 8, ey + 1, "o")
    g.set(cx - 8, ey + 2, "o")
    g.set(cx - 7, ey + 3, "o")
    g.set(cx - 2, ey + 3, "o")
    # Right lens
    g.rect(cx + 1, ey, 6, 4, "k")
    g.hline(cx + 2, cx + 5, ey + 4, "o")
    g.hline(cx + 1, cx + 6, ey - 1, "o")
    g.set(cx + 7, ey + 1, "o")
    g.set(cx + 7, ey + 2, "o")
    g.set(cx + 6, ey + 3, "o")
    g.set(cx + 1, ey + 3, "o")
    # Crisp white diagonal reflection stripes
    g.set(cx - 5, ey, "w")
    g.set(cx - 6, ey + 1, "w")
    g.set(cx - 3, ey + 1, "s")
    g.set(cx - 4, ey + 2, "s")
    g.set(cx + 3, ey, "w")
    g.set(cx + 2, ey + 1, "w")
    g.set(cx + 5, ey + 1, "s")
    g.set(cx + 4, ey + 2, "s")


def draw_coffee_mug(g: Grid, x: int = 30, y: int = 16, steam_phase: int = 0) -> None:
    """Floating warm-cream ceramic mug with dark coffee and rising steam wisps."""
    mug_body: set[tuple[int, int]] = set()
    for yy in range(y, y + 6):
        for xx in range(x, x + 5):
            mug_body.add((xx, yy))
    # Handle on right side
    mug_body.add((x + 5, y + 1))
    mug_body.add((x + 6, y + 2))
    mug_body.add((x + 6, y + 3))
    mug_body.add((x + 5, y + 4))
    g.outline_mask(mug_body, "o")
    for yy in range(y, y + 6):
        for xx in range(x, x + 5):
            if yy == y:
                g.set(xx, yy, "f" if x + 1 <= xx <= x + 3 else "w")
            elif xx == x + 4 or yy == y + 5:
                g.set(xx, yy, "s")
            else:
                g.set(xx, yy, "w")
    g.set(x + 5, y + 1, "w")
    g.set(x + 6, y + 2, "s")
    g.set(x + 6, y + 3, "s")
    g.set(x + 5, y + 4, "s")
    # Rising gentle pixel steam
    offs = steam_phase % 2
    g.set(x + 1, y - 2 - offs, "w")
    g.set(x + 2, y - 3 - offs, "s")
    g.set(x + 1, y - 4 - offs, "w")
    g.set(x + 3, y - 2 - (1 - offs), "s")
    g.set(x + 4, y - 3 - (1 - offs), "w")


def draw_laptop(g: Grid, x: int = 23, y: int = 20, typing_frame: int = 0) -> None:
    """Chunky tilted mini laptop shifted down-right with bright cyan glow and bold outline."""
    lid_pts: list[tuple[int, int]] = []
    for row in range(8):
        ly = y - 3 + row
        x_start = x + 9 - (row // 2)
        for lx in range(x_start, x_start + 7):
            if 0 <= lx < FRAME_W - 1 and 0 <= ly < FRAME_H:
                lid_pts.append((lx, ly))
    base_pts: list[tuple[int, int]] = []
    for by in range(y + 4, y + 8):
        shift = by - (y + 4)
        for bx in range(x - 1 + shift, x + 8 + shift):
            if 0 <= bx < FRAME_W - 1 and 0 <= by < FRAME_H:
                base_pts.append((bx, by))

    all_pts = set(lid_pts + base_pts)
    # Full dark outline even across Ren's torso for crisp separation
    for px, py in all_pts:
        for nx, ny in ((px - 1, py), (px + 1, py), (px, py - 1), (px, py + 1)):
            if (nx, ny) not in all_pts:
                g.set(nx, ny, "o")

    # Lid casing
    for px, py in lid_pts:
        g.set(px, py, "s" if py <= y - 1 or px <= x + 8 else "m")
    # Bright glowing cyan lid emblem + rim spill facing Ren
    g.rect(x + 9, y - 1, 4, 3, "c")
    g.rect(x + 10, y, 2, 1, "i")
    g.set(x + 10, y - 1, "w")
    for row in range(1, 7):
        gx_edge = x + 8 - (row // 2)
        g.set(gx_edge, y - 3 + row, "i")
        if row in (2, 3, 4):
            g.set(gx_edge + 1, y - 3 + row, "w" if row == 3 else "c")

    # Base keyboard deck with luminous cyan keybed
    for px, py in base_pts:
        g.set(px, py, "m" if py >= y + 6 else "s")
    g.hline(x, x + 6, y + 4, "w")
    g.hline(x + 1, x + 7, y + 5, "i")
    g.hline(x + 2, x + 7, y + 6, "c")

    if typing_frame % 2 == 0:
        g.set(x + 3, y - 1, "y")
        g.set(x + 4, y - 2, "y")
        g.set(x + 1, y - 2, "w")
        g.set(x + 5, y, "y")
    else:
        g.set(x + 2, y - 1, "y")
        g.set(x + 5, y - 2, "y")
        g.set(x, y - 1, "w")
        g.set(x + 4, y + 1, "i")


def draw_sleep_puddle(g: Grid, frame: int) -> None:
    """Melted flat cozy jelly puddle pose on the ground with NO hover ring + Zzz."""
    squash = 1 if frame % 2 == 0 else 0
    base_y = 33
    mask: set[tuple[int, int]] = set()
    # Wide melted puddle mound
    rows = [
        (base_y - 10 + squash, 15, 25),
        (base_y - 9 + squash, 13, 27),
        (base_y - 8 + squash, 12, 28),
        (base_y - 7 + squash, 11, 29),
        (base_y - 6, 9, 30),
        (base_y - 5, 8, 31),
        (base_y - 4, 6, 33),
        (base_y - 3, 5, 34),
        (base_y - 2, 4, 35),
        (base_y - 1, 5, 34),
        (base_y, 7, 32),
    ]
    for y, x0, x1 in rows:
        for x in range(x0, x1 + 1):
            mask.add((x, y))
    # Little cozy melted arms tucked on front edges
    for x in range(11, 16):
        mask.add((x, base_y + 1))
    for x in range(25, 29):
        mask.add((x, base_y + 1))

    g.outline_mask(mask, "o")
    for x, y in mask:
        dy = y - (base_y - 10 + squash)
        if dy <= 2 and 14 <= x <= 23:
            col = "h" if dy == 0 else "l"
        elif x <= 14 and dy <= 5:
            col = "l"
        elif y >= base_y - 1:
            col = "d" if (x % 3 == 0) else "v"
        elif x >= 27:
            col = "v"
        else:
            col = "b"
        g.set(x, y, col)

    # Scattered gentle sparkles inside puddle
    for sx, sy in ((15, base_y - 7 + squash), (24, base_y - 6), (9, base_y - 2), (30, base_y - 2)):
        if (sx, sy) in mask:
            g.set(sx, sy, "i" if frame % 2 == 0 else "w")
    # Specular sheen arc
    g.set(16, base_y - 9 + squash, "h")
    g.set(17, base_y - 9 + squash, "h")
    g.set(22, base_y - 8 + squash, "l")

    # Closed peaceful eyes - - + blush + tiny sleeping curve
    ey = base_y - 4
    g.hline(15, 17, ey, "k")
    g.hline(23, 25, ey, "k")
    g.set(14, ey + 1, "p")
    g.set(15, ey + 1, "p")
    g.set(25, ey + 1, "p")
    g.set(26, ey + 1, "p")
    g.set(19, ey + 2, "k")
    g.set(20, ey + 1, "k")
    g.set(21, ey + 2, "k")

    # Rising diagonal Z z z (gentle float phase)
    z_shift = frame % 4
    def draw_z(zx: int, zy: int, size: int, ch: str) -> None:
        if size == 3:
            g.hline(zx, zx + 2, zy, ch)
            g.set(zx + 1, zy + 1, ch)
            g.hline(zx, zx + 2, zy + 2, ch)
        else:
            g.hline(zx, zx + 3, zy, ch)
            g.set(zx + 2, zy + 1, ch)
            g.set(zx + 1, zy + 2, ch)
            g.hline(zx, zx + 3, zy + 3, ch)

    draw_z(26, 17 - (z_shift % 2), 3, "a")
    draw_z(30, 12 - (z_shift % 2), 3, "l")
    draw_z(33, 6 - (z_shift % 2), 4, "i")


def build_frame(state: str, f: int) -> Grid:
    g = Grid()
    if state == "sleep":
        draw_sleep_puddle(g, f)
        return g

    # Subtle internal vertical bounce offset on celebration (two happy hops across 4 frames)
    bob = 0
    tilt_x = 0
    hip_right = False
    if state == "celebrate":
        bob = -2 if f in (1, 3) else 0
    elif state == "error":
        tilt_x = -1 if f in (0, 2) else 0
    elif state == "supervising":
        hip_right = True

    if state != "sleep":
        draw_hover_ring(g, cx=20, cy=34, bright=f)

    bcx, btop = draw_blob_body(
        g,
        cx=20,
        top_y=7,
        shift_y=bob,
        tilt_x=tilt_x,
        sparkle_phase=f,
        hip_bulge_right=hip_right,
    )

    if state == "idle":
        draw_face(g, bcx, btop, "blink" if f == 3 else "chill")
        hy = btop + 12
        draw_mitten(g, 5, hy, 3, 3)
        draw_mitten(g, 32, hy, 3, 3)

    elif state == "idle_coffee":
        draw_face(g, bcx, btop, "chill")
        hy = btop + 12
        draw_mitten(g, 5, hy, 3, 3)
        draw_mitten(g, 27, hy - 1, 3, 2)
        draw_coffee_mug(g, x=31, y=btop + 8, steam_phase=f)

    elif state == "thinking":
        draw_face(g, bcx, btop, "glance", eye_dx=1)
        draw_mitten(g, 5, btop + 12, 3, 3)
        draw_mitten(g, 26, btop + 12, 3, 2)
        dots = [(29, 5, "a"), (32, 3, "c"), (35, 2, "i")]
        for i, (dx, dy, dc) in enumerate(dots):
            if i <= (f % 3):
                g.rect(dx, dy, 2, 2, dc)
            else:
                g.set(dx, dy, "m")

    elif state == "terminal":
        draw_face(g, bcx, btop, "chill", eye_dx=1)
        draw_laptop(g, x=23, y=btop + 13, typing_frame=f)
        l_off = -1 if f % 2 == 0 else 0
        r_off = 0 if f % 2 == 0 else -1
        draw_mitten(g, 19, btop + 15 + l_off, 3, 2)
        draw_mitten(g, 24, btop + 15 + r_off, 3, 2)

    elif state == "editing":
        draw_face(g, bcx, btop, "chill", eye_dx=-1)
        # Left floating diff block (green + / coral red -)
        g.hline(2, 6, 9, "g")
        g.hline(1, 3, 11, "s")
        g.hline(5, 7, 11, "g")
        g.hline(2, 6, 13, "r")
        g.hline(2, 8, 15, "s")
        g.hline(2, 5, 17, "g")
        g.hline(1, 4, 24, "r")
        g.hline(2, 6, 26, "s")
        # Right floating diff block
        g.hline(32, 36, 9, "r")
        g.hline(33, 37, 11, "s")
        g.hline(33, 36, 13, "g")
        g.hline(32, 38, 15, "s")
        g.hline(33, 37, 23, "g")
        g.hline(32, 36, 25, "r")
        # Blinking caret cursor inside code
        if f % 2 == 0:
            g.set(7, 13, "i")
            g.set(37, 13, "i")
        # Left solid mitten pointing toward diff lines
        draw_mitten(g, 6, btop + 10, 3, 2)
        draw_mitten(g, 32, btop + 12, 3, 3)

    elif state == "reading":
        draw_face(g, bcx, btop, "glance", eye_dx=(-1 if f in (0, 1) else 1))
        # Floating open warm-cream book with dark indigo cover rim below chin
        bx, by = 13, btop + 12
        book_pts = [(x, y) for y in range(by, by + 7) for x in range(bx, bx + 14)]
        g.outline_mask(set(book_pts), "o")
        for x, y in book_pts:
            if y == by + 6:
                g.set(x, y, "d")
            elif x in (bx, bx + 13):
                g.set(x, y, "m")
            elif x in (bx + 6, bx + 7):
                g.set(x, y, "s")
            elif y == by + 5:
                g.set(x, y, "s")
            else:
                g.set(x, y, "w")
        g.hline(bx + 2, bx + 4, by + 1, "c")
        g.hline(bx + 2, bx + 5, by + 3, "a")
        g.hline(bx + 9, bx + 11, by + 1, "a")
        g.hline(bx + 8, bx + 11, by + 3, "c")
        draw_mitten(g, 10, by + 2, 3, 3)
        draw_mitten(g, 27, by + 2, 3, 3)

    elif state == "browsing":
        draw_face(g, bcx, btop, "chill", eye_dx=1)
        draw_mitten(g, 5, btop + 12, 3, 3)
        # Floating glowing cyan pixel globe with scrolling continents
        gx, gy = 33, btop + 10
        globe_pts: set[tuple[int, int]] = set()
        for yy in range(gy - 4, gy + 5):
            for xx in range(gx - 4, gx + 5):
                if (xx - gx) ** 2 + (yy - gy) ** 2 <= 17:
                    globe_pts.add((xx, yy))
        g.outline_mask(globe_pts, "o")
        for xx, yy in globe_pts:
            if (xx - gx) + (yy - gy) >= 4:
                g.set(xx, yy, "d")
            elif (xx - gx) + (yy - gy) <= -3:
                g.set(xx, yy, "c")
            else:
                g.set(xx, yy, "b")
        land = [(0, -2), (1, -2), (1, -1), (2, -1), (-2, 0), (-1, 0), (-1, 1), (0, 1), (2, 2), (1, 2)]
        for lx, ly in land:
            wx = ((lx + f) % 7) - 3 + gx
            wy = ly + gy
            if (wx, wy) in globe_pts:
                g.set(wx, wy, "g" if ly <= 0 else "i")
        g.set(gx - 2, gy - 2, "w")
        g.set(gx - 1, gy - 3, "i")
        draw_mitten(g, 26, btop + 12, 3, 2)

    elif state == "celebrate":
        draw_face(g, bcx, btop, "celebrate")
        # Both solid mitten hands raised cheering
        up = 1 if f % 2 == 0 else 0
        draw_mitten(g, 5, btop + 7 - up, 3, 3)
        draw_mitten(g, 32, btop + 7 - up, 3, 3)
        # Radiating burst rays & sparkles around crown
        ray_col = ["y", "c", "a"]
        if f % 2 == 0:
            g.sparkle(6, 5, "y", "w", big=True)
            g.sparkle(34, 6, "c", "i", big=True)
            g.sparkle(4, 19, "c", "i", big=False)
            g.sparkle(35, 19, "y", "w", big=False)
            g.line(13, 3, 12, 1, ray_col[0])
            g.line(27, 3, 28, 1, ray_col[1])
            g.set(20, 1, "a")
            g.set(20, 2, "a")
        else:
            g.sparkle(8, 3, "c", "i", big=True)
            g.sparkle(32, 4, "y", "w", big=True)
            g.sparkle(5, 22, "a", "w", big=False)
            g.sparkle(34, 21, "c", "i", big=False)
            g.line(11, 5, 9, 3, "y")
            g.line(29, 5, 31, 3, "a")
            g.set(17, 2, "i")
            g.set(23, 2, "y")

    elif state == "supervising":
        draw_face(g, bcx, btop, "smug")
        # Left solid mitten palm-up presenting orbiting stars
        draw_mitten(g, 5, btop + 12, 3, 2)
        # Right solid mitten smugly tucked on hip
        draw_mitten(g, 29, btop + 12, 3, 3)
        # Tiny guiding sparkle above left palm
        if f % 2 == 0:
            g.sparkle(6, btop + 8, "c", "i", big=False)

    elif state == "error":
        draw_face(g, bcx, btop, "puzzled")
        draw_mitten(g, 5, btop + 12, 3, 3)
        draw_mitten(g, 32, btop + 12, 3, 3)
        # Calm tiny warm-cream / cyan pixel '?' floating above-right (NO red flashing)
        qy = 2 + (1 if f % 2 == 1 else 0)
        qx = 31
        qpts = [(qx, qy + 1), (qx + 1, qy), (qx + 2, qy), (qx + 3, qy + 1), (qx + 3, qy + 2), (qx + 2, qy + 3), (qx + 1, qy + 4), (qx + 1, qy + 6)]
        g.outline_mask(set(qpts), "o")
        for px, py in qpts:
            g.set(px, py, "w" if py <= qy + 2 else "c")

    elif state == "wave":
        draw_face(g, bcx, btop, "happy")
        # Chill salute / waving solid mitten on viewer's left
        sway = 1 if f % 2 == 1 else 0
        draw_mitten(g, 5 + sway, btop + 5, 3, 3)
        draw_mitten(g, 32, btop + 12, 3, 3)
        if f % 2 == 0:
            g.sparkle(4, btop + 2, "c", "i", big=False)
            g.sparkle(34, btop + 5, "w", "i", big=False)
        else:
            g.sparkle(3, btop + 6, "a", "w", big=False)

    return g


def build_shades_overlay() -> Grid:
    g = Grid()
    draw_shades(g, cx=20, top=7)
    return g


def build_star_frame(f: int) -> Grid:
    """16x16 chubby glowing cyan 5-point pixel star orb with short points & :) face."""
    g = Grid(16, 16)
    mask: set[tuple[int, int]] = set()
    rows = [
        (2, 7, 8),
        (3, 6, 9),
        (4, 5, 10),
        (5, 2, 13),
        (6, 2, 13),
        (7, 3, 12),
        (8, 3, 12),
        (9, 4, 11),
        (10, 4, 11),
        (11, 4, 6),
        (11, 9, 11),
    ]
    for y, x0, x1 in rows:
        for x in range(x0, x1 + 1):
            mask.add((x, y))

    for x, y in mask:
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if (nx, ny) not in mask:
                g.set(nx, ny, "o")
    for x, y in mask:
        if y <= 4 or (f % 2 == 1 and y == 5):
            g.set(x, y, "i")
        elif y >= 10:
            g.set(x, y, "b")
        else:
            g.set(x, y, "c")
    g.set(7, 3, "w")
    g.set(6, 6, "k")
    g.set(9, 6, "k")
    g.set(7, 8, "k")
    g.set(8, 8, "k")
    if f % 2 == 1:
        g.set(2, 2, "i")
        g.set(13, 3, "w")
    else:
        g.set(14, 9, "i")
    return g


def main() -> None:
    SPRITES_DIR.mkdir(parents=True, exist_ok=True)

    sheet = Image.new("RGBA", (FRAME_W * COLS, FRAME_H * len(STATES)), (0, 0, 0, 0))
    frames_js: dict[str, list[str]] = {}

    for row_idx, state in enumerate(STATES):
        row_rle: list[str] = []
        for col_idx in range(COLS):
            grid = build_frame(state, col_idx)
            sheet.paste(grid.to_image(), (col_idx * FRAME_W, row_idx * FRAME_H))
            row_rle.append(grid.to_rle())
        frames_js[state] = row_rle

    sheet.save(SPRITES_DIR / "ren_sheet.png", optimize=True)

    shades_grid = build_shades_overlay()
    shades_grid.to_image().save(SPRITES_DIR / "shades_overlay.png", optimize=True)

    star_sheet = Image.new("RGBA", (32, 16), (0, 0, 0, 0))
    star_rle: list[str] = []
    for f in range(2):
        sg = build_star_frame(f)
        star_sheet.paste(sg.to_image(), (f * 16, 0))
        star_rle.append(sg.to_rle())
    star_sheet.save(SPRITES_DIR / "star_subagent.png", optimize=True)

    # Emit compact RLE JS library for live Matugen Sync Canvas rendering
    js_lines = [
        ".pragma library",
        "// Auto-generated by generate_sprites.py — do not edit manually.",
        f"var FRAME_W = {FRAME_W};",
        f"var FRAME_H = {FRAME_H};",
        "var STAR_SIZE = 16;",
        "var STATE_ROWS = " + json.dumps({s: i for i, s in enumerate(STATES)}) + ";",
        "var FRAMES = " + json.dumps(frames_js, separators=(",", ":")) + ";",
        "var SHADES = " + json.dumps(shades_grid.to_rle()) + ";",
        "var STARS = " + json.dumps(star_rle, separators=(",", ":")) + ";",
        "",
        "function drawRle(ctx, rle, w, palette) {",
        "    if (!rle || !ctx) return;",
        "    var idx = 0;",
        "    var i = 0;",
        "    var n = rle.length;",
        "    while (i < n) {",
        "        var count = 0;",
        "        while (i < n) {",
        "            var code = rle.charCodeAt(i);",
        "            if (code >= 48 && code <= 57) {",
        "                count = count * 10 + (code - 48);",
        "                i++;",
        "            } else {",
        "                break;",
        "            }",
        "        }",
        "        if (count === 0) count = 1;",
        "        if (i >= n) break;",
        "        var ch = rle.charAt(i++);",
        "        if (ch !== '.') {",
        "            var col = palette[ch];",
        "            if (col) {",
        "                ctx.fillStyle = col;",
        "                for (var k = 0; k < count; k++) {",
        "                    var p = idx + k;",
        "                    ctx.fillRect(p % w, Math.floor(p / w), 1, 1);",
        "                }",
        "            }",
        "        }",
        "        idx += count;",
        "    }",
        "}",
        "",
    ]
    (ROOT / "RenFrames.js").write_text("\n".join(js_lines), encoding="utf-8")

    # Render 4x contact sheet to artifact scratch dir for visual inspection
    scratch_dir = Path("/home/andeomi/.gemini/antigravity/brain/a90223a0-7bde-4f3e-8a42-e5785055453a/scratch")
    scratch_dir.mkdir(parents=True, exist_ok=True)
    scale = 3
    label_w = 112
    pad = 8
    cell_w = FRAME_W * scale
    cell_h = FRAME_H * scale
    canvas = Image.new("RGBA", (label_w + COLS * (cell_w + pad) + pad, len(STATES) * (cell_h + pad) + pad + 24), (20, 21, 33, 255))
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default()
    draw.text((label_w + pad, 6), "Ren 40x40 Pixel Sprite Sheet (3x Preview) — Zero-G Palette", fill=(244, 237, 228, 255), font=font)
    for row_idx, state in enumerate(STATES):
        y = 24 + pad + row_idx * (cell_h + pad)
        draw.text((pad, y + cell_h // 2 - 5), state, fill=(167, 139, 250, 255), font=font)
        for col_idx in range(COLS):
            x = label_w + pad + col_idx * (cell_w + pad)
            draw.rectangle([x, y, x + cell_w - 1, y + cell_h - 1], fill=(27, 29, 46, 255), outline=(56, 62, 92, 255))
            crop = sheet.crop((col_idx * FRAME_W, row_idx * FRAME_H, (col_idx + 1) * FRAME_W, (row_idx + 1) * FRAME_H))
            up = crop.resize((cell_w, cell_h), Image.Resampling.NEAREST)
            canvas.paste(up, (x, y), up)

    # Bottom row preview: star_subagent + shades_overlay
    canvas_final = Image.new("RGBA", (canvas.width, canvas.height + 76), (20, 21, 33, 255))
    canvas_final.paste(canvas, (0, 0))
    d2 = ImageDraw.Draw(canvas_final)
    by = canvas.height + 8
    d2.text((pad, by + 20), "star + shades", fill=(56, 189, 248, 255), font=font)
    for i in range(2):
        sc = star_sheet.crop((i * 16, 0, (i + 1) * 16, 16)).resize((48, 48), Image.Resampling.NEAREST)
        x = label_w + pad + i * 64
        d2.rectangle([x, by, x + 48, by + 48], fill=(27, 29, 46, 255), outline=(56, 62, 92, 255))
        canvas_final.paste(sc, (x, by), sc)
    sh = shades_grid.to_image().resize((80, 80), Image.Resampling.NEAREST)
    sx = label_w + pad + 160
    d2.rectangle([sx, by - 4, sx + 80, by + 76], fill=(27, 29, 46, 255), outline=(56, 62, 92, 255))
    canvas_final.paste(sh, (sx, by - 4), sh)

    preview_path = scratch_dir / "ren_preview.png"
    canvas_final.save(preview_path)
    print(f"Generated sprites in {SPRITES_DIR} and preview at {preview_path}")


if __name__ == "__main__":
    main()
