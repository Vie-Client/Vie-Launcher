#!/usr/bin/env python3
"""Import the authentic Vie Client dragon logo and generate Vie Launcher assets.

Outputs:
  - src/assets/vie-logo.png (512x512 RGBA, tightly cropped original dragon, NOT redrawn)
  - assets/icon.png (512x512) & assets/icon.ico (256/64/48/32/16)
      Original Vie Client dragon centered on a matte obsidian squircle.
  - src/assets/default-vie-skin.png (64x64)
      Default Minecraft character skin (obsidian tunic, crimson sash, gold trim).
  - src/assets/mc-scene-sunset.png (1600x900)
  - src/assets/mc-scene-night.png (1600x900)
  - src/assets/mc-scene-cherry.png (1600x900)
      Atmospheric Minecraft shader-style sky & voxel landscape banners.
"""

from __future__ import annotations

import struct
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
ASSETS_DIR = ROOT / "assets"
SRC_ASSETS_DIR = ROOT / "src" / "assets"
CLIENT_ICON_SRC = ROOT.parent / "src" / "main" / "resources" / "assets" / "vie_client" / "icon.png"


def clamp01(arr: np.ndarray) -> np.ndarray:
    return np.clip(arr, 0.0, 1.0)


def smoothstep(edge0: float, edge1: float, x: np.ndarray) -> np.ndarray:
    t = clamp01((x - edge0) / (edge1 - edge0 + 1e-12))
    return t * t * (3.0 - 2.0 * t)


def value_noise_1d(x: np.ndarray, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n_knots = 512
    knots = rng.uniform(-1.0, 1.0, size=n_knots)
    xi = np.floor(x).astype(np.int64)
    xf = x - xi
    u = xf * xf * (3.0 - 2.0 * xf)
    return knots[xi % n_knots] * (1.0 - u) + knots[(xi + 1) % n_knots] * u


def fbm_1d(x: np.ndarray, seed: int, octaves: int = 5) -> np.ndarray:
    val = np.zeros_like(x, dtype=np.float64)
    amp = 0.5
    freq = 1.0
    for i in range(octaves):
        val += amp * value_noise_1d(x * freq, seed + i * 31)
        freq *= 2.05
        amp *= 0.5
    return val


def fbm_2d(h: int, w: int, scale_x: float, scale_y: float, seed: int, octaves: int = 4) -> np.ndarray:
    rng = np.random.default_rng(seed)
    out = np.zeros((h, w), dtype=np.float32)
    amp = 0.5
    total = 0.0
    for i in range(octaves):
        gw = max(4, int(scale_x * (2**i)))
        gh = max(4, int(scale_y * (2**i)))
        grid = rng.uniform(0.0, 1.0, size=(gh, gw)).astype(np.float32)
        img = Image.fromarray((grid * 255.0).astype(np.uint8), mode="L").resize(
            (w, h), resample=Image.Resampling.BICUBIC
        )
        out += amp * (np.asarray(img, dtype=np.float32) / 255.0)
        total += amp
        amp *= 0.52
    return out / max(total, 1e-6)


# ---------------------------------------------------------------------------
# 1. Import Authentic Vie Client Dragon Logo (never redrawn)
# ---------------------------------------------------------------------------

def load_cropped_dragon() -> Image.Image:
    fallback = SRC_ASSETS_DIR / "vie-logo.png"
    src_path = CLIENT_ICON_SRC if CLIENT_ICON_SRC.exists() else fallback
    if not src_path.exists():
        raise FileNotFoundError(f"Could not find Vie Client dragon logo at {CLIENT_ICON_SRC}")

    im = Image.open(src_path).convert("RGBA")
    bbox = im.getbbox()
    if bbox is None:
        raise ValueError(f"Dragon logo image is fully transparent: {src_path}")
    return im.crop(bbox)


def build_square_dragon_logo(dragon: Image.Image, out_path: Path, size: int = 512) -> None:
    dw, dh = dragon.size
    target = int(size * 0.92)
    scale = min(target / dw, target / dh)
    nw = max(1, int(round(dw * scale)))
    nh = max(1, int(round(dh * scale)))
    resized = dragon.resize((nw, nh), resample=Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    canvas.alpha_composite(resized, ((size - nw) // 2, (size - nh) // 2))
    out_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out_path, optimize=True)


def render_app_icon(dragon: Image.Image, size: int) -> Image.Image:
    """Composite the authentic dragon on a matte obsidian squircle."""
    ss = 1024
    yy, xx = np.mgrid[0:ss, 0:ss].astype(np.float32)
    nx = (xx + 0.5) / ss * 2.0 - 1.0
    ny = (yy + 0.5) / ss * 2.0 - 1.0

    # Modern rounded squircle SDF
    bx, by, br = 0.90, 0.90, 0.42
    dx = np.abs(nx) - bx + br
    dy = np.abs(ny) - by + br
    sdf = np.hypot(np.maximum(dx, 0.0), np.maximum(dy, 0.0)) + np.minimum(np.maximum(dx, dy), 0.0) - br
    aa = 2.5 / ss
    mask = clamp01(0.5 - sdf / aa)

    # Matte obsidian studio gradient (#181820 top -> #0B0B0F edges)
    dist = np.hypot(nx * 0.9, (ny + 0.25) * 0.95)
    t = clamp01(dist / 1.25)
    r = 0.098 * (1.0 - t) + 0.044 * t
    g = 0.094 * (1.0 - t) + 0.044 * t
    b = 0.125 * (1.0 - t) + 0.058 * t

    # Subtle warm ember undertone behind dragon body
    ember = np.exp(-((nx) ** 2 + (ny - 0.10) ** 2) / 0.48) * 0.11
    r += ember * 0.92
    g += ember * 0.22
    b += ember * 0.12

    # Crisp hairline bevel rim
    rim_band = clamp01(0.5 - (np.abs(sdf + 0.018) - 0.008) / aa)
    top_spec = clamp01(0.65 - ny * 0.55)
    r = r * (1.0 - rim_band * 0.9) + (0.20 + 0.14 * top_spec) * (rim_band * 0.9)
    g = g * (1.0 - rim_band * 0.9) + (0.20 + 0.14 * top_spec) * (rim_band * 0.9)
    b = b * (1.0 - rim_band * 0.9) + (0.25 + 0.16 * top_spec) * (rim_band * 0.9)

    rgba = np.zeros((ss, ss, 4), dtype=np.uint8)
    rgba[..., 0] = (clamp01(r) * 255.0).astype(np.uint8)
    rgba[..., 1] = (clamp01(g) * 255.0).astype(np.uint8)
    rgba[..., 2] = (clamp01(b) * 255.0).astype(np.uint8)
    rgba[..., 3] = (mask * 255.0).astype(np.uint8)
    base = Image.fromarray(rgba, mode="RGBA")

    dw, dh = dragon.size
    target = int(ss * 0.72)
    scale = min(target / dw, target / dh)
    nw = max(1, int(round(dw * scale)))
    nh = max(1, int(round(dh * scale)))
    resized = dragon.resize((nw, nh), resample=Image.Resampling.LANCZOS)
    ox = (ss - nw) // 2 + int(ss * 0.01)
    oy = (ss - nh) // 2

    # Soft grounded drop shadow using dragon alpha
    alpha = resized.getchannel("A")
    shadow = Image.new("RGBA", (ss, ss), (0, 0, 0, 0))
    black_sil = Image.new("RGBA", (nw, nh), (0, 0, 0, 155))
    shadow.paste(black_sil, (ox, oy + 20), mask=alpha)
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=22))
    base = Image.alpha_composite(base, shadow)

    # Composite dragon clipped inside squircle
    fg = Image.new("RGBA", (ss, ss), (0, 0, 0, 0))
    fg.alpha_composite(resized, (ox, oy))
    fg_arr = np.asarray(fg, dtype=np.uint8).copy()
    fg_arr[..., 3] = (fg_arr[..., 3].astype(np.float32) * mask).astype(np.uint8)
    base = Image.alpha_composite(base, Image.fromarray(fg_arr, mode="RGBA"))

    return base.resize((size, size), resample=Image.Resampling.LANCZOS)


def save_ico(dragon: Image.Image, sizes: list[int], out_path: Path) -> None:
    blobs: list[tuple[int, bytes]] = []
    for s in sizes:
        buf = BytesIO()
        render_app_icon(dragon, s).save(buf, format="PNG", optimize=True)
        blobs.append((s, buf.getvalue()))
    header = struct.pack("<HHH", 0, 1, len(blobs))
    entries = bytearray()
    payload = bytearray()
    offset = 6 + 16 * len(blobs)
    for sz, data in blobs:
        dim = 0 if sz >= 256 else sz
        entries.extend(struct.pack("<BBBBHHII", dim, dim, 0, 0, 1, 32, len(data), offset))
        payload.extend(data)
        offset += len(data)
    out_path.write_bytes(header + bytes(entries) + bytes(payload))


# ---------------------------------------------------------------------------
# 2. Authentic Minecraft Shader-Style Voxel Sky & World Scenes (1600x900)
# ---------------------------------------------------------------------------

def make_cloud_pattern(grid_w: int = 48, grid_h: int = 48, seed: int = 17, density: float = 0.56) -> np.ndarray:
    """Generate a blocky Minecraft-like cloud occupancy grid (1 = cloud, 0 = sky)."""
    rng = np.random.default_rng(seed)
    grid = np.zeros((grid_h, grid_w), dtype=np.bool_)
    # Stamp overlapping rectangular voxel slabs like classic Minecraft clouds.png
    n_blobs = int(grid_w * grid_h * density * 0.09)
    for _ in range(n_blobs):
        cx = int(rng.integers(0, grid_w))
        cy = int(rng.integers(0, grid_h))
        bw = int(rng.integers(2, 6))
        bh = int(rng.integers(2, 5))
        for dy in range(bh):
            for dx in range(bw):
                grid[(cy + dy) % grid_h, (cx + dx) % grid_w] = True
    return grid


def composite_perspective_mc_clouds(
    canvas: np.ndarray,
    horizon_y: float,
    cloud_top_rgb: tuple[float, float, float],
    cloud_bottom_rgb: tuple[float, float, float],
    cloud_side_rgb: tuple[float, float, float],
    sun_xy: tuple[float, float],
    sun_tint: tuple[float, float, float],
    seed: int,
    alpha_max: float = 0.88,
    focal: float = 1.65,
    offset_u: float = 0.0,
    offset_v: float = 0.0,
) -> None:
    """Project 3D extruded blocky Minecraft clouds onto the upper sky plane."""
    h, w, _ = canvas.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    xn = xx / (w - 1)
    yn = yy / (h - 1)

    grid = make_cloud_pattern(44, 44, seed=seed, density=0.58)
    gh, gw = grid.shape

    # Sky pixels strictly above horizon
    above = yn < (horizon_y - 0.015)
    ray_y = np.maximum(horizon_y - yn, 0.025)
    depth = focal / ray_y  # grows fast near horizon

    # Sample two vertically offset planes to fake 3D Minecraft cloud slab thickness
    u_bot = (xn - 0.5) * depth * 3.1 + offset_u
    v_bot = depth * 1.45 + offset_v

    u_side = (xn - 0.5) * (depth * 0.91) * 3.1 + offset_u
    v_side = (depth * 0.91) * 1.45 + offset_v

    ib_x = np.floor(u_bot).astype(np.int32) % gw
    ib_y = np.floor(v_bot).astype(np.int32) % gh
    is_x = np.floor(u_side).astype(np.int32) % gw
    is_y = np.floor(v_side).astype(np.int32) % gh

    occ_bot = grid[ib_y, ib_x]
    occ_side = grid[is_y, is_x]

    # Distance atmospheric fade near horizon (just like BSL/Complementary shaders)
    dist_fade = smoothstep(horizon_y - 0.015, horizon_y - 0.25, yn)
    top_fade = smoothstep(0.0, 0.08, yn)
    fade = dist_fade * (0.50 + 0.50 * top_fade) * alpha_max

    # Sun rim lighting on cloud underside facing the square sun
    sun_d = np.hypot((xn - sun_xy[0]) * (w / h), yn - sun_xy[1])
    sun_rim = np.exp(-(sun_d**2) / (2.0 * 0.28**2))

    # Draw bottom slab & side lip as cohesive seamless Minecraft cloud clusters (no internal grid lines)
    only_side = above & occ_side & (~occ_bot)
    in_bot = above & occ_bot

    if np.any(only_side):
        a = fade[only_side, None] * 0.88
        col = (
            np.array(cloud_side_rgb, dtype=np.float32)[None, :]
            + np.array(sun_tint, dtype=np.float32)[None, :] * sun_rim[only_side, None] * 0.40
        )
        canvas[only_side] = canvas[only_side] * (1.0 - a) + clamp01(col) * a

    if np.any(in_bot):
        a = fade[in_bot, None]
        grad_t = clamp01(0.28 + sun_rim[in_bot] * 0.55)[:, None]
        base_c = (
            np.array(cloud_bottom_rgb, dtype=np.float32)[None, :] * grad_t
            + np.array(cloud_top_rgb, dtype=np.float32)[None, :] * (1.0 - grad_t)
        )
        lit_c = base_c + np.array(sun_tint, dtype=np.float32)[None, :] * sun_rim[in_bot, None] * 0.42
        canvas[in_bot] = canvas[in_bot] * (1.0 - a) + clamp01(lit_c) * a


def draw_voxel_sun_or_moon(
    canvas: np.ndarray,
    cx_norm: float,
    cy_norm: float,
    half_px: int,
    core_rgb: tuple[float, float, float],
    inner_rgb: tuple[float, float, float],
    halo_rgb: tuple[float, float, float],
    is_moon: bool = False,
) -> None:
    """Render an unmistakable glowing square Minecraft sun or moon with shader bloom."""
    h, w, _ = canvas.shape
    cx = int(cx_norm * w)
    cy = int(cy_norm * h)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)

    # Wide atmospheric shader bloom
    d_euclid = np.hypot(xx - cx, yy - cy)
    bloom_wide = np.exp(-(d_euclid**2) / (2.0 * (half_px * 5.6) ** 2)) * (0.18 if is_moon else 0.42)
    bloom_mid = np.exp(-(d_euclid**2) / (2.0 * (half_px * 2.2) ** 2)) * (0.30 if is_moon else 0.55)
    for c in range(3):
        canvas[..., c] = clamp01(canvas[..., c] + halo_rgb[c] * bloom_wide + inner_rgb[c] * bloom_mid)

    # Crisp square outer frame + bright inner square (Minecraft texture aesthetic)
    x0, x1 = max(0, cx - half_px), min(w, cx + half_px)
    y0, y1 = max(0, cy - half_px), min(h, cy + half_px)
    canvas[y0:y1, x0:x1] = np.array(inner_rgb, dtype=np.float32)

    inset = max(4, int(half_px * 0.20))
    ix0, ix1 = max(0, cx - half_px + inset), min(w, cx + half_px - inset)
    iy0, iy1 = max(0, cy - half_px + inset), min(h, cy + half_px - inset)
    canvas[iy0:iy1, ix0:ix1] = np.array(core_rgb, dtype=np.float32)

    if is_moon:
        # Very subtle Minecraft moon texture variation
        crater_rgb = np.array([c * 0.90 for c in core_rgb], dtype=np.float32)
        s = max(4, half_px // 3)
        for ox, oy in ((-0.45, -0.35), (0.18, 0.12), (-0.18, 0.36)):
            px0 = max(ix0, int(cx + ox * half_px))
            py0 = max(iy0, int(cy + oy * half_px))
            canvas[py0 : min(iy1, py0 + s), px0 : min(ix1, px0 + s)] = crater_rgb


def add_god_rays(canvas: np.ndarray, sun_xy: tuple[float, float], tint: tuple[float, float, float], strength: float) -> None:
    """Subtle volumetric diagonal shader rays radiating cleanly from outside the square sun."""
    h, w, _ = canvas.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    dx = (xx / w) - sun_xy[0]
    dy = (yy / h) - sun_xy[1]
    dist = np.hypot(dx * (w / h), dy)
    ang = np.arctan2(dy, dx)
    rays = (np.sin(ang * 8.0 + 0.6) * 0.5 + 0.5) ** 2.4
    rays *= (np.sin(ang * 17.0 - 1.1) * 0.5 + 0.5)
    inner_fade = smoothstep(0.055, 0.12, dist)
    mask = np.exp(-(dist**2) / (2.0 * 0.44**2)) * inner_fade * (dy > -0.18)
    power = rays * mask * strength
    for c in range(3):
        canvas[..., c] = clamp01(canvas[..., c] + tint[c] * power)


def add_voxel_layer(
    canvas: np.ndarray,
    block_px: int,
    base_y_norm: float,
    env_points: list[tuple[float, float]],
    amp_norm: float,
    freq: float,
    seed: int,
    top_rgb: tuple[float, float, float],
    face_rgb: tuple[float, float, float],
    shade_rgb: tuple[float, float, float],
    fog_rgb: tuple[float, float, float],
    fog_strength: float,
    ledge_x_range: tuple[float, float] | None = None,
) -> dict[int, int]:
    """Render a stepped Minecraft voxel terrain ridge; returns column_px -> top_y_px map."""
    h, w, _ = canvas.shape
    n_cols = (w + block_px - 1) // block_px
    xs_col = (np.arange(n_cols) + 0.5) / n_cols
    env_x = [p[0] for p in env_points]
    env_y = [p[1] for p in env_points]
    raw_h = base_y_norm - np.interp(xs_col, env_x, env_y) - fbm_1d(xs_col * freq, seed=seed, octaves=4) * amp_norm

    # Quantize strictly onto block grid so silhouette is unmistakable Minecraft steps
    top_rows = np.round((raw_h * h) / block_px).astype(np.int32) * block_px
    if ledge_x_range is not None:
        c0 = int(ledge_x_range[0] * n_cols)
        c1 = int(ledge_x_range[1] * n_cols)
        ledge_y = int(np.median(top_rows[max(0, c0) : min(n_cols, c1)]))
        top_rows[max(0, c0) : min(n_cols, c1)] = ledge_y

    rng = np.random.default_rng(seed + 99)
    col_map: dict[int, int] = {}
    top_c = np.array(top_rgb, dtype=np.float32)
    face_c = np.array(face_rgb, dtype=np.float32)
    shade_c = np.array(shade_rgb, dtype=np.float32)
    fog_c = np.array(fog_rgb, dtype=np.float32)

    for ci in range(n_cols):
        x0 = ci * block_px
        x1 = min(w, x0 + block_px)
        y_top = max(0, min(h, int(top_rows[ci])))
        col_map[x0] = y_top
        if y_top >= h:
            continue

        # Vertical rock strata with very subtle restrained block variation (no noisy checkerboard)
        n_rows = (h - y_top + block_px - 1) // block_px
        jitter = rng.uniform(-0.014, 0.014, size=(n_rows, 1)).astype(np.float32)
        for ri in range(n_rows):
            ry0 = y_top + ri * block_px
            ry1 = min(h, ry0 + block_px)
            depth_t = min(1.0, ri / 7.5)
            if ri == 0:
                c = top_c
            elif ri == 1:
                c = face_c * 0.90 + top_c * 0.10
            else:
                c = face_c * (1.0 - depth_t) + shade_c * depth_t
            c = clamp01(c + jitter[ri])
            # Atmospheric depth fog toward bottom valleys
            fog_amt = fog_strength * (0.28 + 0.72 * min(1.0, (ry0 / h) ** 1.35))
            c = c * (1.0 - fog_amt) + fog_c * fog_amt
            canvas[ry0:ry1, x0:x1] = c

        # Subtle bright sunlit pixel edge on exposed left/right cliff step
        if ci > 0 and top_rows[ci] < top_rows[ci - 1]:
            y_end = min(h, int(top_rows[ci - 1]))
            canvas[y_top:y_end, x0 : min(w, x0 + max(2, block_px // 5))] = clamp01(
                canvas[y_top:y_end, x0 : min(w, x0 + max(2, block_px // 5))] + 0.035
            )
    return col_map


def draw_blocky_spruce(
    canvas: np.ndarray,
    cx: int,
    base_y: int,
    bs: int,
    trunk_rgb: tuple[float, float, float],
    leaf_dark: tuple[float, float, float],
    leaf_lit: tuple[float, float, float],
    height_blocks: int = 8,
) -> None:
    """Draw a classic stepped Minecraft spruce tree silhouette."""
    h, w, _ = canvas.shape

    def put_b(bx: int, by: int, rgb: tuple[float, float, float]) -> None:
        x0, x1 = cx + bx * bs, cx + (bx + 1) * bs
        y0, y1 = base_y - (by + 1) * bs, base_y - by * bs
        if x1 <= 0 or x0 >= w or y1 <= 0 or y0 >= h:
            return
        canvas[max(0, y0) : min(h, y1), max(0, x0) : min(w, x1)] = rgb

    put_b(0, 0, trunk_rgb)
    put_b(0, 1, trunk_rgb)
    for by in range(2, height_blocks):
        rel = height_blocks - 1 - by
        if rel == 0:
            half = 0
        elif rel % 2 == 1:
            half = 1
        else:
            half = min(2, 1 + rel // 3)
        for bx in range(-half, half + 1):
            col = leaf_lit if (bx == half and by >= height_blocks - 4) or bx == 0 and rel == 0 else leaf_dark
            put_b(bx, by, col)


def draw_blocky_cherry_tree(
    canvas: np.ndarray,
    cx: int,
    base_y: int,
    bs: int,
    trunk_rgb: tuple[float, float, float],
    blossom_dark: tuple[float, float, float],
    blossom_mid: tuple[float, float, float],
    blossom_lit: tuple[float, float, float],
    lean: int = 1,
) -> None:
    """Draw an unmistakable Minecraft Cherry Grove blossom tree."""
    h, w, _ = canvas.shape

    def put_b(bx: int, by: int, rgb: tuple[float, float, float]) -> None:
        x0, x1 = cx + bx * bs, cx + (bx + 1) * bs
        y0, y1 = base_y - (by + 1) * bs, base_y - by * bs
        if x1 <= 0 or x0 >= w or y1 <= 0 or y0 >= h:
            return
        canvas[max(0, y0) : min(h, y1), max(0, x0) : min(w, x1)] = rgb

    for by in range(4):
        put_b(0 if by < 2 else lean, by, trunk_rgb)
    # Lush stepped pink voxel canopy
    rows = {
        3: (-3, 2, blossom_dark),
        4: (-4, 3, blossom_mid),
        5: (-3, 3, blossom_mid),
        6: (-2, 2, blossom_lit),
    }
    for by, (lx, rx, base_col) in rows.items():
        for bx in range(lx + lean, rx + lean + 1):
            col = blossom_lit if by == 6 or (by == 5 and bx == rx + lean) else (blossom_dark if by == 3 else base_col)
            put_b(bx, by, col)
    # Hanging petal fringe pixels
    for bx in (-4 + lean, -1 + lean, 3 + lean):
        put_b(bx, 2, blossom_dark)


def draw_voxel_cabin(
    canvas: np.ndarray,
    x_left: int,
    base_y: int,
    bs: int,
    wall_rgb: tuple[float, float, float],
    roof_rgb: tuple[float, float, float],
    window_rgb: tuple[float, float, float],
    tall: bool = False,
) -> tuple[float, float]:
    """Draw a minimal Minecraft cliff cabin or watchtower with warm glowing lantern windows."""
    h, w, _ = canvas.shape

    def put_b(bx: int, by: int, rgb: tuple[float, float, float]) -> None:
        x0, x1 = x_left + bx * bs, x_left + (bx + 1) * bs
        y0, y1 = base_y - (by + 1) * bs, base_y - by * bs
        if x1 <= 0 or x0 >= w or y1 <= 0 or y0 >= h:
            return
        canvas[max(0, y0) : min(h, y1), max(0, x0) : min(w, x1)] = rgb

    cw = 4 if tall else 6
    ch = 9 if tall else 3
    for by in range(ch):
        for bx in range(cw):
            put_b(bx, by, wall_rgb)
    # Stepped voxel roof / battlement
    if tall:
        for bx in range(-1, cw + 1):
            put_b(bx, ch, roof_rgb)
        for bx in (-1, 1, 3, cw):
            put_b(bx, ch + 1, roof_rgb)
        win_xy = (1, ch - 2)
        put_b(win_xy[0], win_xy[1], window_rgb)
        put_b(win_xy[0] + 1, win_xy[1], window_rgb)
        lantern_px = (x_left + (win_xy[0] + 1.0) * bs, base_y - (win_xy[1] + 0.5) * bs)
    else:
        for bx in range(-1, cw + 1):
            put_b(bx, ch, roof_rgb)
        for bx in range(0, cw):
            put_b(bx, ch + 1, roof_rgb)
        for bx in range(1, cw - 1):
            put_b(bx, ch + 2, roof_rgb)
        put_b(2, 1, window_rgb)
        put_b(3, 1, window_rgb)
        lantern_px = (x_left + 3.0 * bs, base_y - 1.5 * bs)

    # Soft warm lantern point-light halo
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    dl = np.hypot(xx - lantern_px[0], yy - lantern_px[1])
    glow = np.exp(-(dl**2) / (2.0 * (bs * 3.8) ** 2)) * 0.42
    for c, col in enumerate(window_rgb):
        canvas[..., c] = clamp01(canvas[..., c] + col * glow)
    return lantern_px


def add_voxel_water(
    canvas: np.ndarray,
    water_y_norm: float,
    water_rgb: tuple[float, float, float],
    reflect_rgb: tuple[float, float, float],
    sun_x_norm: float,
    lantern_px: tuple[float, float] | None = None,
    lantern_rgb: tuple[float, float, float] = (1.0, 0.78, 0.36),
) -> None:
    h, w, _ = canvas.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    xn = xx / (w - 1)
    yn = yy / (h - 1)
    mask = yn >= water_y_norm
    if not np.any(mask):
        return

    # Organic shader water shimmer (broken softly with 2D fBM noise — no zebra stripes)
    ripple_noise = fbm_2d(h, w, 18.0, 26.0, seed=409, octaves=3)
    band = clamp01(0.35 + 0.65 * (np.sin(yy * 0.22 + ripple_noise * 6.5) * 0.5 + 0.5) * (0.55 + 0.45 * ripple_noise))
    depth_t = clamp01((yn - water_y_norm) / (1.0 - water_y_norm + 1e-6))
    sun_col = np.exp(-((xn - sun_x_norm) ** 2) / (2.0 * (0.045 + depth_t * 0.095) ** 2)) * (1.0 - depth_t * 0.52)
    shimmer = sun_col * band * 0.58

    base_w = np.array(water_rgb, dtype=np.float32) * (1.0 - depth_t[..., None] * 0.42)
    wcol = base_w + np.array(reflect_rgb, dtype=np.float32)[None, None, :] * shimmer[..., None]
    if lantern_px is not None:
        lx = lantern_px[0] / w
        lan_col = np.exp(-((xn - lx) ** 2) / (2.0 * (0.012 + depth_t * 0.026) ** 2)) * np.exp(-depth_t * 3.8)
        wcol += np.array(lantern_rgb, dtype=np.float32)[None, None, :] * (lan_col * band)[..., None] * 0.34

    canvas[mask] = clamp01(wcol[mask])


def apply_readability_scrim(canvas: np.ndarray) -> None:
    """Keep left typography & bottom toolbar effortlessly legible while sky shines right."""
    h, w, _ = canvas.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    xn = xx / (w - 1)
    yn = yy / (h - 1)
    left = smoothstep(0.62, 0.0, xn) * 0.44
    bottom = smoothstep(0.60, 0.99, yn) * 0.38
    scrim = clamp01(1.0 - (1.0 - left) * (1.0 - bottom))
    tint = np.array([0.036, 0.036, 0.048], dtype=np.float32)
    canvas[:] = canvas * (1.0 - scrim[..., None]) + tint * scrim[..., None]


def finalize_scene(canvas: np.ndarray, out_path: Path, seed: int) -> None:
    rng = np.random.default_rng(seed)
    grain = rng.normal(0.0, 0.0045, size=(canvas.shape[0], canvas.shape[1], 1)).astype(np.float32)
    out = clamp01(canvas + grain)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray((out * 255.0).astype(np.uint8), mode="RGB").save(out_path, optimize=True)


def render_scene_sunset(out_path: Path) -> None:
    """Golden-amber Minecraft shader sunset with blocky clouds, square sun & spruce cliffs."""
    w, h = 1600, 900
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    xn = xx / (w - 1)
    yn = yy / (h - 1)
    horizon_y = 0.64

    # Deep twilight indigo zenith -> warm plum-crimson -> golden amber horizon
    t = clamp01(yn / horizon_y)
    r = 0.08 + 0.32 * (t**1.3) + 0.48 * (t**3.4)
    g = 0.09 + 0.14 * (t**1.5) + 0.31 * (t**3.9)
    b = 0.22 + 0.09 * (t**1.1) - 0.14 * (t**3.2)
    canvas = np.stack([r, g, b], axis=-1).astype(np.float32)

    # Extra horizon glow toward square sun
    sun_x, sun_y = 0.63, 0.45
    glow = np.exp(-((xn - sun_x) ** 2 / 0.16 + (yn - horizon_y + 0.06) ** 2 / 0.06))
    canvas[..., 0] = clamp01(canvas[..., 0] + glow * 0.26)
    canvas[..., 1] = clamp01(canvas[..., 1] + glow * 0.14)
    canvas[..., 2] = clamp01(canvas[..., 2] + glow * 0.03)

    draw_voxel_sun_or_moon(
        canvas, sun_x, sun_y, half_px=42,
        core_rgb=(1.0, 0.96, 0.80),
        inner_rgb=(1.0, 0.72, 0.30),
        halo_rgb=(0.95, 0.44, 0.16),
    )

    # Authentic 3D blocky Minecraft clouds lit warm amber underneath
    composite_perspective_mc_clouds(
        canvas, horizon_y=horizon_y - 0.02,
        cloud_top_rgb=(0.30, 0.22, 0.34),
        cloud_bottom_rgb=(0.92, 0.58, 0.36),
        cloud_side_rgb=(0.48, 0.30, 0.36),
        sun_xy=(sun_x, sun_y),
        sun_tint=(0.42, 0.22, 0.05),
        seed=101,
        alpha_max=0.90,
        focal=1.55,
        offset_u=1.2,
        offset_v=0.4,
    )

    add_god_rays(canvas, (sun_x, sun_y), (1.0, 0.68, 0.30), strength=0.14)

    # Stepped voxel terrain ridges (back -> front)
    add_voxel_layer(
        canvas, 20, 0.67,
        [(0.0, 0.04), (0.28, 0.06), (0.48, 0.13), (0.68, 0.06), (0.86, 0.18), (1.0, 0.20)],
        0.09, 3.0, 12,
        top_rgb=(0.32, 0.24, 0.26), face_rgb=(0.20, 0.15, 0.22), shade_rgb=(0.13, 0.10, 0.16),
        fog_rgb=(0.46, 0.24, 0.22), fog_strength=0.35,
    )
    mid_cols = add_voxel_layer(
        canvas, 26, 0.72,
        [(0.0, 0.03), (0.18, 0.09), (0.39, 0.03), (0.72, 0.03), (0.82, 0.16), (0.94, 0.17), (1.0, 0.13)],
        0.07, 3.6, 27,
        top_rgb=(0.20, 0.22, 0.16), face_rgb=(0.13, 0.11, 0.14), shade_rgb=(0.08, 0.07, 0.10),
        fog_rgb=(0.28, 0.16, 0.18), fog_strength=0.20,
        ledge_x_range=(0.79, 0.90),
    )

    # Calm reflective voxel lake in front
    lantern_px = None
    cab_x = int(0.82 * w)
    cab_col = (cab_x // 26) * 26
    cab_y = mid_cols.get(cab_col, int(0.56 * h))
    draw_blocky_spruce(canvas, int(0.76 * w), cab_y + 26, 12, (0.14, 0.09, 0.07), (0.07, 0.11, 0.08), (0.20, 0.20, 0.12), height_blocks=7)
    draw_blocky_spruce(canvas, int(0.92 * w), cab_y + 12, 13, (0.13, 0.08, 0.06), (0.06, 0.10, 0.07), (0.22, 0.18, 0.11), height_blocks=8)
    lantern_px = draw_voxel_cabin(
        canvas, cab_x, cab_y, 12,
        wall_rgb=(0.16, 0.11, 0.09), roof_rgb=(0.09, 0.06, 0.07), window_rgb=(1.0, 0.78, 0.34),
        tall=False,
    )

    add_voxel_water(
        canvas, water_y_norm=0.73,
        water_rgb=(0.10, 0.11, 0.16), reflect_rgb=(0.98, 0.62, 0.28),
        sun_x_norm=sun_x, lantern_px=lantern_px,
    )

    # Foreground left blocky cliff accent
    add_voxel_layer(
        canvas, 34, 0.90,
        [(0.0, 0.12), (0.14, 0.06), (0.24, 0.0), (1.0, -0.08)],
        0.04, 2.8, 41,
        top_rgb=(0.12, 0.14, 0.10), face_rgb=(0.08, 0.07, 0.09), shade_rgb=(0.05, 0.05, 0.06),
        fog_rgb=(0.10, 0.08, 0.10), fog_strength=0.10,
    )

    apply_readability_scrim(canvas)
    finalize_scene(canvas, out_path, seed=1001)


def render_scene_night(out_path: Path) -> None:
    """Starry Minecraft night sky with square moon, blocky clouds & distant watchtower."""
    w, h = 1600, 900
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    xn = xx / (w - 1)
    yn = yy / (h - 1)
    horizon_y = 0.65

    t = clamp01(yn / horizon_y)
    r = 0.025 + 0.050 * (t**1.6)
    g = 0.036 + 0.082 * (t**1.5)
    b = 0.088 + 0.165 * (t**1.25)
    canvas = np.stack([r, g, b], axis=-1).astype(np.float32)

    # Crisp square pixel Minecraft stars
    rng = np.random.default_rng(777)
    for _ in range(120):
        sx = int(rng.integers(20, w - 20))
        sy = int(rng.integers(12, int(h * 0.52)))
        sz = 4 if rng.random() > 0.72 else 3
        br = float(rng.uniform(0.35, 0.92))
        col = np.array([br * 0.90, br * 0.95, br * 1.05], dtype=np.float32)
        canvas[sy : sy + sz, sx : sx + sz] = clamp01(canvas[sy : sy + sz, sx : sx + sz] + col)

    moon_x, moon_y = 0.66, 0.25
    draw_voxel_sun_or_moon(
        canvas, moon_x, moon_y, half_px=38,
        core_rgb=(0.94, 0.96, 1.0),
        inner_rgb=(0.76, 0.84, 0.96),
        halo_rgb=(0.30, 0.44, 0.76),
        is_moon=True,
    )

    composite_perspective_mc_clouds(
        canvas, horizon_y=horizon_y - 0.03,
        cloud_top_rgb=(0.14, 0.18, 0.28),
        cloud_bottom_rgb=(0.36, 0.46, 0.64),
        cloud_side_rgb=(0.20, 0.26, 0.40),
        sun_xy=(moon_x, moon_y),
        sun_tint=(0.22, 0.28, 0.42),
        seed=202,
        alpha_max=0.78,
        focal=1.60,
        offset_u=6.4,
        offset_v=2.1,
    )

    add_voxel_layer(
        canvas, 22, 0.68,
        [(0.0, 0.05), (0.26, 0.09), (0.50, 0.15), (0.72, 0.08), (0.88, 0.19), (1.0, 0.22)],
        0.09, 3.2, 55,
        top_rgb=(0.13, 0.17, 0.24), face_rgb=(0.08, 0.11, 0.17), shade_rgb=(0.05, 0.07, 0.11),
        fog_rgb=(0.12, 0.18, 0.30), fog_strength=0.35,
    )
    mid_cols = add_voxel_layer(
        canvas, 28, 0.73,
        [(0.0, 0.04), (0.20, 0.10), (0.44, 0.02), (0.74, 0.04), (0.82, 0.15), (0.93, 0.15), (1.0, 0.10)],
        0.06, 3.4, 63,
        top_rgb=(0.08, 0.12, 0.14), face_rgb=(0.05, 0.07, 0.10), shade_rgb=(0.03, 0.04, 0.07),
        fog_rgb=(0.08, 0.12, 0.20), fog_strength=0.22,
        ledge_x_range=(0.81, 0.90),
    )

    tw_x = int(0.84 * w)
    tw_col = (tw_x // 28) * 28
    tw_y = mid_cols.get(tw_col, int(0.58 * h))
    draw_blocky_spruce(canvas, int(0.77 * w), tw_y + 28, 12, (0.07, 0.06, 0.06), (0.04, 0.09, 0.09), (0.10, 0.18, 0.18), height_blocks=7)
    draw_blocky_spruce(canvas, int(0.92 * w), tw_y + 18, 13, (0.07, 0.06, 0.06), (0.04, 0.09, 0.09), (0.12, 0.20, 0.20), height_blocks=8)
    lantern_px = draw_voxel_cabin(
        canvas, tw_x, tw_y, 12,
        wall_rgb=(0.09, 0.10, 0.14), roof_rgb=(0.05, 0.06, 0.09), window_rgb=(1.0, 0.74, 0.30),
        tall=True,
    )

    add_voxel_water(
        canvas, water_y_norm=0.74,
        water_rgb=(0.04, 0.07, 0.13), reflect_rgb=(0.66, 0.78, 0.98),
        sun_x_norm=moon_x, lantern_px=lantern_px,
    )

    add_voxel_layer(
        canvas, 34, 0.91,
        [(0.0, 0.11), (0.16, 0.05), (0.28, -0.02), (1.0, -0.08)],
        0.04, 2.8, 72,
        top_rgb=(0.06, 0.09, 0.11), face_rgb=(0.04, 0.05, 0.08), shade_rgb=(0.03, 0.03, 0.05),
        fog_rgb=(0.05, 0.08, 0.14), fog_strength=0.10,
    )

    apply_readability_scrim(canvas)
    finalize_scene(canvas, out_path, seed=2002)


def render_scene_cherry(out_path: Path) -> None:
    """Minecraft Cherry Grove twilight scene with blocky pink clouds, blossom trees & petals."""
    w, h = 1600, 900
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    xn = xx / (w - 1)
    yn = yy / (h - 1)
    horizon_y = 0.65

    t = clamp01(yn / horizon_y)
    r = 0.10 + 0.28 * (t**1.3) + 0.36 * (t**2.9)
    g = 0.08 + 0.16 * (t**1.5) + 0.20 * (t**3.1)
    b = 0.20 + 0.22 * (t**1.2) + 0.12 * (t**2.6)
    canvas = np.stack([r, g, b], axis=-1).astype(np.float32)

    # A few subtle twilight stars high up
    rng = np.random.default_rng(314)
    for _ in range(38):
        sx = int(rng.integers(20, w - 20))
        sy = int(rng.integers(14, int(h * 0.28)))
        br = float(rng.uniform(0.28, 0.65))
        canvas[sy : sy + 3, sx : sx + 3] = clamp01(canvas[sy : sy + 3, sx : sx + 3] + br)

    sun_x, sun_y = 0.62, 0.43
    draw_voxel_sun_or_moon(
        canvas, sun_x, sun_y, half_px=38,
        core_rgb=(1.0, 0.94, 0.96),
        inner_rgb=(0.98, 0.74, 0.84),
        halo_rgb=(0.86, 0.46, 0.64),
    )

    composite_perspective_mc_clouds(
        canvas, horizon_y=horizon_y - 0.02,
        cloud_top_rgb=(0.30, 0.22, 0.36),
        cloud_bottom_rgb=(0.90, 0.62, 0.74),
        cloud_side_rgb=(0.50, 0.34, 0.48),
        sun_xy=(sun_x, sun_y),
        sun_tint=(0.32, 0.18, 0.22),
        seed=303,
        alpha_max=0.86,
        focal=1.55,
        offset_u=11.0,
        offset_v=3.3,
    )

    add_god_rays(canvas, (sun_x, sun_y), (1.0, 0.68, 0.82), strength=0.10)

    add_voxel_layer(
        canvas, 22, 0.68,
        [(0.0, 0.04), (0.28, 0.07), (0.48, 0.12), (0.68, 0.06), (0.86, 0.17), (1.0, 0.19)],
        0.08, 3.0, 81,
        top_rgb=(0.34, 0.23, 0.32), face_rgb=(0.20, 0.16, 0.24), shade_rgb=(0.12, 0.10, 0.17),
        fog_rgb=(0.48, 0.30, 0.40), fog_strength=0.35,
    )
    mid_cols = add_voxel_layer(
        canvas, 28, 0.74,
        [(0.0, 0.05), (0.22, 0.11), (0.44, 0.03), (0.70, 0.03), (0.82, 0.15), (0.95, 0.15), (1.0, 0.12)],
        0.05, 3.2, 92,
        top_rgb=(0.24, 0.28, 0.20), face_rgb=(0.15, 0.12, 0.16), shade_rgb=(0.09, 0.08, 0.12),
        fog_rgb=(0.32, 0.20, 0.28), fog_strength=0.22,
        ledge_x_range=(0.75, 0.96),
    )

    # Iconic Minecraft Cherry Grove trees on the right ridge
    c_col = (int(0.84 * w) // 28) * 28
    c_y = mid_cols.get(c_col, int(0.59 * h))
    draw_blocky_cherry_tree(
        canvas, int(0.79 * w), c_y, 13,
        (0.18, 0.10, 0.12), (0.58, 0.28, 0.42), (0.84, 0.48, 0.62), (0.96, 0.72, 0.82), lean=1,
    )
    draw_blocky_cherry_tree(
        canvas, int(0.91 * w), c_y, 15,
        (0.16, 0.09, 0.11), (0.54, 0.26, 0.40), (0.80, 0.45, 0.60), (0.95, 0.70, 0.80), lean=-1,
    )

    add_voxel_water(
        canvas, water_y_norm=0.74,
        water_rgb=(0.12, 0.10, 0.18), reflect_rgb=(0.94, 0.64, 0.78),
        sun_x_norm=sun_x,
    )

    # Floating square cherry blossom petals
    for _ in range(44):
        px = int(rng.integers(int(w * 0.25), w - 20))
        py = int(rng.integers(int(h * 0.18), int(h * 0.86)))
        ps = int(rng.integers(4, 7))
        col = (0.96, 0.66, 0.78) if rng.random() > 0.4 else (0.86, 0.48, 0.64)
        canvas[py : py + ps, px : px + ps] = col

    apply_readability_scrim(canvas)
    finalize_scene(canvas, out_path, seed=3003)


# ---------------------------------------------------------------------------
# 3. Default 64x64 Minecraft Skin
# ---------------------------------------------------------------------------

def fill_rect(px: np.ndarray, x: int, y: int, w: int, h: int, color: tuple[int, int, int, int]) -> None:
    px[y : y + h, x : x + w] = color


def render_default_skin(out_path: Path) -> None:
    px = np.zeros((64, 64, 4), dtype=np.uint8)

    skin = (232, 194, 164, 255)
    skin_shade = (214, 174, 144, 255)
    hair_dark = (22, 22, 28, 255)
    hair_mid = (34, 34, 44, 255)
    hair_hi = (50, 50, 64, 255)
    eye_white = (244, 244, 246, 255)
    eye_iris = (30, 30, 38, 255)

    tunic = (28, 28, 36, 255)
    tunic_mid = (38, 38, 49, 255)
    tunic_dark = (18, 18, 24, 255)
    crimson = (196, 36, 36, 255)
    crimson_dark = (140, 22, 26, 255)
    gold = (212, 169, 78, 255)
    gold_dark = (158, 120, 48, 255)
    pants = (20, 21, 28, 255)
    pants_hi = (30, 32, 42, 255)
    boot = (14, 14, 18, 255)

    # Head
    fill_rect(px, 8, 0, 8, 8, hair_dark)
    fill_rect(px, 10, 2, 4, 4, hair_mid)
    fill_rect(px, 16, 0, 8, 8, skin_shade)
    fill_rect(px, 0, 8, 8, 8, hair_dark)
    fill_rect(px, 16, 8, 8, 8, hair_dark)
    fill_rect(px, 24, 8, 8, 8, hair_dark)
    fill_rect(px, 26, 9, 4, 5, hair_mid)
    fill_rect(px, 8, 8, 8, 8, skin)
    fill_rect(px, 8, 8, 8, 2, hair_dark)
    fill_rect(px, 8, 10, 1, 2, hair_dark)
    fill_rect(px, 15, 10, 1, 2, hair_dark)
    fill_rect(px, 10, 9, 2, 1, hair_mid)
    fill_rect(px, 0, 12, 4, 4, skin_shade)
    fill_rect(px, 19, 12, 5, 4, skin_shade)
    px[12, 9] = eye_white
    px[12, 10] = eye_iris
    px[12, 13] = eye_iris
    px[12, 14] = eye_white
    px[13, 11] = skin_shade
    px[13, 12] = skin_shade
    fill_rect(px, 11, 14, 2, 1, (186, 136, 112, 255))
    fill_rect(px, 40, 8, 8, 2, hair_mid)
    fill_rect(px, 40, 9, 2, 2, hair_hi)
    px[9, 47] = gold
    px[9, 40] = gold
    fill_rect(px, 40, 0, 8, 2, hair_mid)

    # Torso
    fill_rect(px, 20, 16, 8, 4, tunic_dark)
    fill_rect(px, 28, 16, 8, 4, pants)
    fill_rect(px, 16, 20, 4, 12, tunic_dark)
    fill_rect(px, 28, 20, 4, 12, tunic_dark)
    fill_rect(px, 20, 20, 8, 12, tunic)
    fill_rect(px, 32, 20, 8, 12, tunic)
    fill_rect(px, 21, 21, 6, 9, tunic_mid)
    px[20, 23] = skin_shade
    px[20, 24] = skin_shade
    for i in range(8):
        px[20 + i, 20 + i] = crimson
        if 20 + i + 1 < 28:
            px[20 + i, 20 + i + 1] = crimson_dark
    for i in range(8):
        px[20 + i, 39 - i] = crimson
        if 39 - i - 1 >= 32:
            px[20 + i, 39 - i - 1] = crimson_dark
    px[24, 35] = gold
    px[24, 36] = gold
    px[23, 35] = gold_dark
    px[25, 36] = gold_dark
    fill_rect(px, 16, 28, 24, 2, tunic_dark)
    fill_rect(px, 23, 28, 2, 2, gold)
    fill_rect(px, 20, 30, 8, 2, crimson_dark)
    fill_rect(px, 20, 36, 2, 11, tunic_dark)
    fill_rect(px, 26, 36, 2, 11, tunic_dark)
    fill_rect(px, 20, 46, 2, 1, gold)
    fill_rect(px, 26, 46, 2, 1, gold)
    fill_rect(px, 32, 36, 8, 2, tunic_dark)

    # Arms
    fill_rect(px, 44, 16, 4, 4, tunic_dark)
    fill_rect(px, 48, 16, 4, 4, skin_shade)
    fill_rect(px, 40, 20, 16, 9, tunic)
    fill_rect(px, 44, 20, 4, 9, tunic_mid)
    fill_rect(px, 40, 27, 16, 1, gold)
    fill_rect(px, 40, 28, 16, 1, crimson)
    fill_rect(px, 40, 29, 16, 3, skin)

    fill_rect(px, 36, 48, 4, 4, tunic_dark)
    fill_rect(px, 40, 48, 4, 4, skin_shade)
    fill_rect(px, 32, 52, 16, 9, tunic)
    fill_rect(px, 36, 52, 4, 9, tunic_mid)
    fill_rect(px, 32, 59, 16, 1, gold)
    fill_rect(px, 32, 60, 16, 1, crimson)
    fill_rect(px, 32, 61, 16, 3, skin)
    fill_rect(px, 40, 42, 16, 2, tunic_dark)
    fill_rect(px, 48, 58, 16, 2, tunic_dark)

    # Legs
    fill_rect(px, 4, 16, 4, 4, pants)
    fill_rect(px, 8, 16, 4, 4, boot)
    fill_rect(px, 0, 20, 16, 8, pants)
    fill_rect(px, 4, 20, 4, 8, pants_hi)
    fill_rect(px, 0, 28, 16, 4, boot)
    fill_rect(px, 0, 28, 16, 1, gold_dark)

    fill_rect(px, 20, 48, 4, 4, pants)
    fill_rect(px, 24, 48, 4, 4, boot)
    fill_rect(px, 16, 52, 16, 8, pants)
    fill_rect(px, 20, 52, 4, 8, pants_hi)
    fill_rect(px, 16, 60, 16, 4, boot)
    fill_rect(px, 16, 60, 16, 1, gold_dark)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(px, mode="RGBA").save(out_path, optimize=True)


def main() -> int:
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    SRC_ASSETS_DIR.mkdir(parents=True, exist_ok=True)

    dragon = load_cropped_dragon()

    vie_logo = SRC_ASSETS_DIR / "vie-logo.png"
    build_square_dragon_logo(dragon, vie_logo, 512)

    icon_png = ASSETS_DIR / "icon.png"
    render_app_icon(dragon, 512).save(icon_png, optimize=True)

    icon_ico = ASSETS_DIR / "icon.ico"
    save_ico(dragon, [256, 64, 48, 32, 16], icon_ico)

    skin_png = SRC_ASSETS_DIR / "default-vie-skin.png"
    render_default_skin(skin_png)

    for p in (vie_logo, icon_png, icon_ico, skin_png):
        print(f"[OK] {p.relative_to(ROOT)} ({p.stat().st_size:,} bytes)")
    print("[INFO] Real in-game shader scenes (src/assets/mc-scene-*.jpg) are preserved.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
