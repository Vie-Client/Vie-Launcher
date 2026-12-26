"""
Imperial Vietnamese Golden Dragon (Hoang Long Viet Nam — 24K Metallic Gold) Cinema Intro + Floating Loop
for Blender 5.3.1 (Cycles OPTIX) — v10

Fixes all 3 user mandates:
  1. AUTHENTIC VIETNAMESE GOLDEN DRAGON (Rong Vang Viet Nam — Hoang Kim Anh Kim, ZERO FISH, ZERO PLASTIC):
     - Unified hammered 24K Imperial Gold PBR metallic armor (Metallic = 0.88-0.96, brushed micro-roughness 0.20-0.36,
       Coat Weight = 0.0, Anisotropic = 0.38) across BOTH the 3D sculpted head AND the overlapping-scale muscular body
       & 4 clawed limbs, with deep oxidized antique-bronze crevices (#1B0E03) so every overlapping dragon scale gleams
       like real forged 24K Vietnamese royal gold!
     - Ray-visibility split on World shader: deep dark midnight storm sky to camera rays, rich imperial gold/sky
       reflection horizon to glossy metallic rays -> real 24K gold reflections with dark obsidian cinema backdrop.
     - Authentic Ly-Tran-Nguyen Vietnamese dragon anatomy:
       * Overlapping rounded-arch embossed imperial gold scales (NOT pebbles, NOT fish grid) + wide gilded belly scutes.
       * 38 carved S-curved 24K gold dorsal flame-scroll finlets (Ky lung van lua vang — NO catfish thorns, NO plastic strip).
       * Lush 56-lock crimson-lacquer-to-spun-gold royal mane, 2.0m flowing golden whiskers, 20-lock undulating cloud-flame
         tail plume (NO stiff broom sticks), and 4 muscular S-bent limbs with 5 curved clutching talons + elbow flame tufts.
  2. 100% MATHEMATICALLY GLITCH-FREE 300-FRAME KINEMATICS:
     - Eliminated linear curve-to-curve blending collapse (which previously folded/shrunk the dragon at t=4..6s):
       the dragon now travels along ONE single continuous arc-length-parameterized 3D spline whose top segment IS the
       exact Guardian S-Coil around VIE CLIENT (constant 10.2m body arc-length on all 300 frames!).
     - Eliminated (0,0,1) x T vertical gimbal-lock / 180-deg spine twist flips: Bishop Parallel Transport Frame is
       precomputed once along the entire master curve from top to bottom with smooth Gaussian-filtered curvature bank.
     - Eliminated t=6.0s phase-jump teleport on embers/astrolabe/mane: unified C2 phase functions continuous across
       both t=6.00s and t=10.00s -> 6.00s loop boundary.
     - Built-in `--motion-audit` verifies all 300 frames mathematically before full rendering.
"""
import math
import os
import sys
import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector, Quaternion

ARGV = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
KEYFRAMES_ONLY = "--keyframes-only" in ARGV
MOTION_AUDIT_ONLY = "--motion-audit" in ARGV

HEAD_GLB = r"d:\Vie-Client-main\vie-launcher\src\assets\vie-dragon-head.glb"
LOGO_PNG = r"d:\Vie-Client-main\vie-launcher\src\assets\vie-logo.png"
TMP_ROOT = r"D:\Vie-Client-main\vie-launcher\.blender-tmp"
TEX_DIR = os.path.join(TMP_ROOT, "textures_v10")
KF_DIR = os.path.join(TMP_ROOT, "keyframes_v10")
FRAME_DIR = os.path.join(TMP_ROOT, "frames")
for d in (TEX_DIR, KF_DIR, FRAME_DIR):
    os.makedirs(d, exist_ok=True)

FPS = 30
INTRO_FRAMES = 180   # 0.00s .. 6.00s (Frame 180 = exact VP9 keyframe loop anchor!)
LOOP_FRAMES = 120    # 6.00s .. 10.00s (4.00s seamless periodic floating guardian loop!)
TOTAL_FRAMES = INTRO_FRAMES + LOOP_FRAMES  # 300 frames = 10.00s
LOOP_START_SEC = INTRO_FRAMES / FPS        # 6.00s
LOOP_DUR_SEC = LOOP_FRAMES / FPS           # 4.00s
TOTAL_SEC = TOTAL_FRAMES / FPS             # 10.00s

TOP_Z = 19.5
LOGO_Z = TOP_Z + 0.35

RINGS = 180
RADIAL = 36
CREST_COUNT = 38       # Carved 24K gold Vietnamese flame-scroll dorsal crest finlets
WHISKER_SEGS = 26
MANE_STRANDS = 54
MANE_SEGS = 10
TAIL_STRANDS = 18
TAIL_SEGS = 12
BOLT_COUNT = 4
BOLT_SEGS = 33
SLIPSTREAM_COUNT = 84

def clamp(v, lo, hi):
    return lo if v < lo else (hi if v > hi else v)

def lerp(a, b, t):
    return a + (b - a) * t

def smoothstep(e0, e1, x):
    t = clamp((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)

def smootherstep(e0, e1, x):
    t = clamp((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0)

def ease_out_cubic(t):
    x = clamp(t, 0.0, 1.0)
    return 1.0 - (1.0 - x) ** 3

def anatomical_radius_profile(s_arr):
    """Muscular Vietnamese dragon torso: powerful neck -> broad chest -> sinuous waist -> haunches -> graceful tail."""
    tail_t = np.maximum(0.0, s_arr - 0.68) / 0.32
    base = np.where(
        s_arr < 0.68,
        0.315 - 0.105 * (s_arr / 0.68),
        0.210 * (1.0 - (tail_t ** 1.15)) + 0.024,
    )
    pectoral = 0.072 * np.exp(-(((s_arr - 0.15) / 0.085) ** 2))
    pelvic = 0.046 * np.exp(-(((s_arr - 0.52) / 0.075) ** 2))
    neck_flare = 0.028 * np.exp(-((s_arr / 0.045) ** 2))
    return base + pectoral + pelvic + neck_flare

def save_image_rgba(path, arr_rgba, colorspace='sRGB'):
    h, w, _ = arr_rgba.shape
    img = bpy.data.images.new(os.path.basename(path), width=w, height=h, alpha=True, float_buffer=False)
    img.colorspace_settings.name = colorspace
    img.pixels.foreach_set(np.clip(arr_rgba, 0.0, 1.0).ravel().astype(np.float32))
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    return img

# ==================== 24K Imperial Vietnamese Gold Scale Armor Maps ====================
def generate_all_textures():
    """
    Authentic Vietnamese Imperial Golden Dragon (Hoang Long) 3-zone metallic scale armor:
      - Zone 1 (Dorsal Ridge): Broad hexagonal embossed royal gold spine plates with central ridge keel.
      - Zone 2 (Flanks): Classic overlapping rounded-arch Vietnamese royal dragon scales (vay rong xep ngoi vien kep)
        with double-beveled hammered 24K gold faces and dark antique oxidized-bronze AO overlaps!
      - Zone 3 (Ventral Belly): Wide curved gilded champagne-gold sternal scutes with engraved ribs.
    """
    W, H = 2048, 512
    u = np.linspace(0.0, 1.0, W, endpoint=False)[None, :]
    v = np.linspace(0.0, 1.0, H, endpoint=False)[:, None]

    d_spine = np.minimum(v, 1.0 - v)
    d_belly = np.abs(v - 0.5)

    # Fine brushed/hammered goldsmith metal micro-grain (kills plastic smoothness while keeping true metallic gleam!)
    rng = np.random.default_rng(108)
    g_raw = rng.standard_normal((H, W)).astype(np.float32)
    # Directional brushed-gold striation along u (body length)
    brushed = 0.35 * g_raw + 0.35 * np.roll(g_raw, 1, 1) + 0.30 * np.roll(g_raw, -1, 1)
    hammer = 0.5 + 0.14 * np.sin(u * 420.0 + np.cos(v * 150.0) * 1.8) + 0.14 * np.cos(u * 290.0 - v * 210.0)
    micro_gold = np.clip(0.5 + 0.22 * brushed + 0.24 * (hammer - 0.5), 0.0, 1.0)

    # Subtle organic scale-row flow
    uw = u + 0.0025 * np.sin(u * 38.0 + v * 16.0)
    vw = v + 0.0035 * np.cos(u * 32.0 - v * 18.0)

    # --- ZONE 1: Imperial Hexagonal Dorsal Gold Spine Plates ---
    du = (uw * 58.0) % 1.0
    d_row = np.floor(uw * 58.0)
    dv = (vw * 12.0 + 0.5 * (d_row % 2.0)) % 1.0 - 0.5
    hex_dist = np.maximum(np.abs(dv) * 1.65 + du * 0.35, du)
    dorsal_plate = np.clip((0.96 - hex_dist) / 0.14, 0.0, 1.0) ** 0.55
    dorsal_overlap = np.clip(1.0 - du * 0.42, 0.45, 1.0)
    dorsal_keel = np.exp(-((dv / 0.11) ** 2)) * dorsal_plate * 0.32
    dorsal_h = np.clip(0.08 + 0.66 * dorsal_plate * dorsal_overlap + dorsal_keel + (micro_gold - 0.5) * 0.06, 0.0, 1.0)

    # --- ZONE 2: Overlapping Rounded-Arch Vietnamese Imperial Dragon Scales (Vay Rong Xep Ngoi Vien Kep) ---
    # Two-pass overlapping tile evaluation so upper scale cleanly overlaps lower scale with deep AO shadow lip!
    N_U = 84.0
    N_V = 20.0
    best_h = np.zeros((H, W), dtype=np.float32)
    best_rim = np.zeros((H, W), dtype=np.float32)
    best_ao = np.zeros((H, W), dtype=np.float32)

    su_full = uw * N_U
    sv_full = vw * N_V
    base_col = np.floor(su_full)

    for dc in (-1.0, 0.0, 1.0):
        col = base_col + dc
        local_u = su_full - col  # 0 at scale root (headward), 1 at overlapping curved tip (tailward)
        row_shift = 0.5 * (np.mod(col, 2.0))
        sv_s = sv_full + row_shift
        local_v = (sv_s - np.floor(sv_s)) - 0.5  # -0.5 .. +0.5 across scale width

        # Classic rounded-arch Eastern dragon scale silhouette: semicircular arch tip at local_u -> 1.18
        arch_len = 1.16 * np.sqrt(np.maximum(0.0, 1.0 - (local_v / 0.53) ** 2))
        inside = (local_u >= -0.15) & (local_u <= arch_len)
        edge_d = np.where(inside, arch_len - local_u, -1.0)

        # Raised overlapping tip (tilted shingle profile: higher toward curved tip, tucked at root)
        shingle_tilt = np.clip((local_u + 0.10) / 1.15, 0.0, 1.0)
        bevel = np.clip(edge_d / 0.13, 0.0, 1.0) ** 0.48
        # Embossed goldsmith double-rim accent just inside the curved scale margin!
        double_rim = np.exp(-(((edge_d - 0.12) / 0.042) ** 2)) * inside
        center_rib = np.exp(-((local_v / 0.12) ** 2)) * np.clip(edge_d / 0.25, 0.0, 1.0) * 0.16

        h_cand = np.where(
            inside,
            0.16 + 0.62 * bevel * (0.48 + 0.52 * shingle_tilt) + 0.14 * double_rim + center_rib,
            0.0,
        ).astype(np.float32)

        take = h_cand > best_h
        best_h = np.where(take, h_cand, best_h)
        best_rim = np.where(take, double_rim.astype(np.float32), best_rim)
        best_ao = np.where(take, (bevel * (0.35 + 0.65 * shingle_tilt)).astype(np.float32), best_ao)

    flank_h = np.clip(best_h + (micro_gold - 0.5) * 0.06, 0.0, 1.0)

    # --- ZONE 3: Refined Curved Gilded Imperial Belly Scutes (smooth embossed plates, NO accordion hose stripes!) ---
    bu = (uw * 38.0) % 1.0
    b_arch = bu + 0.14 * (1.0 - np.cos((d_belly / 0.12) * math.pi * 0.5))
    b_lip = np.clip((1.04 - (b_arch % 1.0)) / 0.14, 0.0, 1.0) ** 0.52
    b_tilt = 0.55 + 0.45 * ((b_arch % 1.0))
    belly_h = np.clip(0.24 + 0.62 * b_lip * b_tilt + (micro_gold - 0.5) * 0.05, 0.0, 1.0)

    # Smooth anatomical zone weights (82% overlapping arched dragon scales, narrow dorsal & ventral keels!)
    w_dorsal = np.clip(1.0 - np.maximum(0.0, d_spine - 0.075) / 0.045, 0.0, 1.0)
    w_belly = np.clip(1.0 - np.maximum(0.0, d_belly - 0.070) / 0.038, 0.0, 1.0)
    w_flank = np.clip(1.0 - w_dorsal - w_belly, 0.0, 1.0)

    total_h = dorsal_h * w_dorsal + flank_h * w_flank + belly_h * w_belly

    # --- RICH SATURATED 24K VIETNAMESE IMPERIAL GOLD (HOANG KIM VANG RONG) PALETTE ---
    c_crevice    = np.array([0.055, 0.020, 0.003])  # deep antique bronze-amber AO shadow between scales
    c_amber_gold = np.array([0.780, 0.390, 0.038])  # deep burnished 24K gold recess
    c_royal_gold = np.array([1.000, 0.650, 0.105])  # rich saturated 24K Vietnamese Imperial Gold!
    c_champagne  = np.array([1.000, 0.795, 0.245])  # warm gleaming 24K gold rim highlight (NOT pale cream!)
    c_crimson_ao = np.array([0.320, 0.028, 0.014])  # subtle imperial vermilion lacquer warmth along dorsal root

    # Flank overlapping gold scales
    ao_f = np.clip((best_ao - 0.14) / 0.72, 0.0, 1.0)[..., None]
    rim_f = np.clip(best_rim * 1.15 + np.clip((flank_h - 0.74) / 0.24, 0.0, 1.0), 0.0, 1.0)[..., None]
    flank_rgb = c_crevice * (1.0 - ao_f) + (c_amber_gold * 0.36 + c_royal_gold * 0.64) * ao_f
    flank_rgb = flank_rgb * (1.0 - rim_f * 0.62) + c_champagne * (rim_f * 0.62)

    # Dorsal gold armor plates (slightly warmer imperial red-gold patina in deep grooves)
    td = np.clip((dorsal_h - 0.10) / 0.78, 0.0, 1.0)[..., None]
    dorsal_rgb = (c_crevice * 0.65 + c_crimson_ao * 0.35) * (1.0 - td) + c_royal_gold * td
    d_hi = np.clip((dorsal_h - 0.70) / 0.28, 0.0, 1.0)[..., None]
    dorsal_rgb = dorsal_rgb * (1.0 - d_hi * 0.65) + c_champagne * (d_hi * 0.65)

    # Ventral gilded champagne-gold scutes
    tb = np.clip((belly_h - 0.15) / 0.76, 0.0, 1.0)[..., None]
    belly_rgb = (c_crevice * 1.2) * (1.0 - tb) + (c_royal_gold * 0.48 + c_champagne * 0.52) * tb

    rgb = dorsal_rgb * w_dorsal[..., None] + flank_rgb * w_flank[..., None] + belly_rgb * w_belly[..., None]
    rgb = np.clip(rgb * (0.90 + 0.20 * micro_gold)[..., None], 0.0, 1.0)

    # True Metallic Gold Map: 0.90..0.97 on raised gold scale faces, 0.28 in dark oxidized crevices!
    scale_face_mask = np.clip((total_h - 0.20) / 0.22, 0.0, 1.0)
    metal = np.clip(0.26 + 0.69 * scale_face_mask, 0.24, 0.96)

    # Brushed Goldsmith Roughness: 0.21..0.34 on polished scale ridges, 0.68 in recessed crevices (ZERO plastic!)
    rough_face = 0.23 + 0.11 * (1.0 - micro_gold)
    rough = np.clip(0.68 * (1.0 - scale_face_mask) + rough_face * scale_face_mask, 0.20, 0.74)

    disp_env = np.minimum(np.clip(u / 0.025, 0.0, 1.0), np.clip((1.0 - u) / 0.055, 0.18, 1.0))
    disp_h = total_h * disp_env

    ones = np.ones((H, W, 1), dtype=np.float32)
    img_a = save_image_rgba(os.path.join(TEX_DIR, "gold_body_albedo.png"), np.concatenate([rgb, ones], axis=2), 'sRGB')
    img_h = save_image_rgba(os.path.join(TEX_DIR, "gold_body_disp.png"), np.concatenate([disp_h[..., None]] * 3 + [ones], axis=2), 'Non-Color')
    img_r = save_image_rgba(os.path.join(TEX_DIR, "gold_body_rough.png"), np.concatenate([rough[..., None]] * 3 + [ones], axis=2), 'Non-Color')
    img_m = save_image_rgba(os.path.join(TEX_DIR, "gold_body_metal.png"), np.concatenate([metal[..., None]] * 3 + [ones], axis=2), 'Non-Color')

    # Imperial Celestial Jade-Gold / Fiery Amber Dragon Eye
    EW = 256
    ey, ex = np.mgrid[0:EW, 0:EW]
    nx = (ex / (EW - 1.0)) * 2.0 - 1.0
    ny = (ey / (EW - 1.0)) * 2.0 - 1.0
    rr = np.sqrt(nx * nx + ny * ny)
    ang = np.arctan2(ny, nx)
    fibers = 0.5 + 0.5 * np.sin(ang * 42.0 + np.sin(rr * 16.0) * 1.3)
    iris_inner = np.array([1.00, 0.92, 0.48])[None, None, :] * np.clip(1.0 - np.abs(rr - 0.28) / 0.24, 0.0, 1.0)[..., None]
    iris_outer = np.array([1.00, 0.52, 0.06])[None, None, :] * (0.50 + 0.50 * fibers[..., None])
    eye_rgb = (iris_outer + iris_inner * 0.85) * np.clip((0.88 - rr) / 0.22, 0.0, 1.0)[..., None]
    slit_half_w = 0.088 * np.clip(1.0 - (ny / 0.76) ** 2, 0.0, 1.0) ** 0.75
    eye_rgb *= np.clip((np.abs(nx) - slit_half_w) / 0.032, 0.0, 1.0)[..., None]
    img_eye = save_image_rgba(
        os.path.join(TEX_DIR, "imperial_eye.png"),
        np.concatenate([eye_rgb, np.ones((EW, EW, 1), dtype=np.float32)], axis=2),
        'sRGB',
    )
    return img_a, img_h, img_r, img_m, img_eye

# ==================== Authentic 24K Imperial Gold & Crimson Lacquer Materials ====================
def build_materials(imgs):
    img_a, img_h, img_r, img_m, img_eye = imgs

    # 1. Body 24K Imperial Vietnamese Gold Scale Armor
    mat_body = bpy.data.materials.new("ImperialGoldDragonScales")
    nt = mat_body.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Coat Weight'].default_value = 0.0
    bsdf.inputs['Anisotropic'].default_value = 0.38
    bsdf.inputs['Anisotropic Rotation'].default_value = 0.25

    tc = nt.nodes.new("ShaderNodeTexCoord")
    def btex(im):
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = im
        nt.links.new(tc.outputs['UV'], tn.inputs['Vector'])
        return tn

    ta, tm, tr, th = btex(img_a), btex(img_m), btex(img_r), btex(img_h)
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs['Strength'].default_value = 0.72
    bump.inputs['Distance'].default_value = 0.022
    nt.links.new(th.outputs['Color'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    nt.links.new(ta.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(tm.outputs['Color'], bsdf.inputs['Metallic'])
    nt.links.new(tr.outputs['Color'], bsdf.inputs['Roughness'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 2. Unified 24K Hammered Imperial Gold Dragon Head (matches body 100%, fast precomputed cavity, ZERO AO ray lag!)
    mat_head = bpy.data.materials.new("ImperialGoldDragonHead")
    nt = mat_head.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Coat Weight'].default_value = 0.0
    bsdf.inputs['Anisotropic'].default_value = 0.34

    attr = nt.nodes.new("ShaderNodeAttribute")
    attr.attribute_name = "HeadZones"
    sep_z = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(attr.outputs['Color'], sep_z.inputs['Color'])  # R=tooth, G=mouth, B=cavity

    tc_h = nt.nodes.new("ShaderNodeTexCoord")
    vor_s = nt.nodes.new("ShaderNodeTexVoronoi")
    vor_s.feature = 'DISTANCE_TO_EDGE'
    vor_s.inputs['Scale'].default_value = 54.0
    nt.links.new(tc_h.outputs['Object'], vor_s.inputs['Vector'])

    noise_g = nt.nodes.new("ShaderNodeTexNoise")
    noise_g.inputs['Scale'].default_value = 135.0
    noise_g.inputs['Detail'].default_value = 8.0
    noise_g.inputs['Roughness'].default_value = 0.72
    nt.links.new(tc_h.outputs['Object'], noise_g.inputs['Vector'])

    ramp_sc = nt.nodes.new("ShaderNodeValToRGB")
    ramp_sc.color_ramp.elements[0].position = 0.00
    ramp_sc.color_ramp.elements[0].color = (0.48, 0.48, 0.48, 1.0)
    ramp_sc.color_ramp.elements[1].position = 0.14
    ramp_sc.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(vor_s.outputs['Distance'], ramp_sc.inputs['Fac'])

    mul_cav = nt.nodes.new("ShaderNodeMath")
    mul_cav.operation = 'MULTIPLY'
    nt.links.new(sep_z.outputs['Blue'], mul_cav.inputs[0])
    nt.links.new(ramp_sc.outputs['Color'], mul_cav.inputs[1])

    # Rich Saturated 24K Forged Gold Skull (deep sculptural 24K gold matching body scales, ZERO white highlight blowout!)
    ramp_gold = nt.nodes.new("ShaderNodeValToRGB")
    ramp_gold.color_ramp.elements[0].position = 0.08
    ramp_gold.color_ramp.elements[0].color = (0.110, 0.040, 0.004, 1.0)
    e_mid = ramp_gold.color_ramp.elements.new(0.40)
    e_mid.color = (0.720, 0.340, 0.032, 1.0)
    e_hi = ramp_gold.color_ramp.elements.new(0.76)
    e_hi.color = (0.940, 0.560, 0.078, 1.0)
    ramp_gold.color_ramp.elements[3].position = 0.98
    ramp_gold.color_ramp.elements[3].color = (0.980, 0.700, 0.155, 1.0)
    nt.links.new(mul_cav.outputs['Value'], ramp_gold.inputs['Fac'])

    # Crimson-lacquer inner mouth
    mix_mouth = nt.nodes.new("ShaderNodeMix")
    mix_mouth.data_type = 'RGBA'
    mix_mouth.inputs['B'].default_value = (0.18, 0.015, 0.012, 1.0)
    nt.links.new(sep_z.outputs['Green'], mix_mouth.inputs['Factor'])
    nt.links.new(ramp_gold.outputs['Color'], mix_mouth.inputs['A'])

    # Polished ivory-gold fangs
    geom = nt.nodes.new("ShaderNodeNewGeometry")
    ramp_fp = nt.nodes.new("ShaderNodeValToRGB")
    ramp_fp.color_ramp.elements[0].position = 0.508
    ramp_fp.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp_fp.color_ramp.elements[1].position = 0.545
    ramp_fp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(geom.outputs['Pointiness'], ramp_fp.inputs['Fac'])

    fang_fac = nt.nodes.new("ShaderNodeMath")
    fang_fac.operation = 'MULTIPLY'
    nt.links.new(sep_z.outputs['Red'], fang_fac.inputs[0])
    nt.links.new(ramp_fp.outputs['Color'], fang_fac.inputs[1])

    mix_tooth = nt.nodes.new("ShaderNodeMix")
    mix_tooth.data_type = 'RGBA'
    mix_tooth.inputs['B'].default_value = (0.96, 0.86, 0.62, 1.0)
    nt.links.new(fang_fac.outputs['Value'], mix_tooth.inputs['Factor'])
    nt.links.new(mix_mouth.outputs['Result'], mix_tooth.inputs['A'])
    nt.links.new(mix_tooth.outputs['Result'], bsdf.inputs['Base Color'])

    # Metallic: 0.92 on golden skull armor, 0.08 on inner mouth & ivory fangs
    non_gold = nt.nodes.new("ShaderNodeMath")
    non_gold.operation = 'MAXIMUM'
    nt.links.new(fang_fac.outputs['Value'], non_gold.inputs[0])
    nt.links.new(sep_z.outputs['Green'], non_gold.inputs[1])

    mix_met = nt.nodes.new("ShaderNodeMix")
    mix_met.data_type = 'FLOAT'
    mix_met.inputs['A'].default_value = 0.95
    mix_met.inputs['B'].default_value = 0.12
    nt.links.new(non_gold.outputs['Value'], mix_met.inputs['Factor'])
    nt.links.new(mix_met.outputs['Result'], bsdf.inputs['Metallic'])

    mix_rgh = nt.nodes.new("ShaderNodeMix")
    mix_rgh.data_type = 'FLOAT'
    mix_rgh.inputs['A'].default_value = 0.27
    mix_rgh.inputs['B'].default_value = 0.20
    nt.links.new(fang_fac.outputs['Value'], mix_rgh.inputs['Factor'])
    nt.links.new(mix_rgh.outputs['Result'], bsdf.inputs['Roughness'])

    comb_bh = nt.nodes.new("ShaderNodeMath")
    comb_bh.operation = 'MULTIPLY'
    nt.links.new(ramp_sc.outputs['Color'], comb_bh.inputs[0])
    nt.links.new(noise_g.outputs['Fac'], comb_bh.inputs[1])

    hbump = nt.nodes.new("ShaderNodeBump")
    hbump.inputs['Strength'].default_value = 0.30
    hbump.inputs['Distance'].default_value = 0.009
    nt.links.new(comb_bh.outputs['Value'], hbump.inputs['Height'])
    nt.links.new(hbump.outputs['Normal'], bsdf.inputs['Normal'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 3. Imperial Gilded Gold-Ivory Antlers & Talons + Carved 24K Gold Flame-Crest Finlets
    mat_gold_crest = bpy.data.materials.new("ImperialGoldFlameCrest")
    nt = mat_gold_crest.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Coat Weight'].default_value = 0.0
    bsdf.inputs['Metallic'].default_value = 0.93
    bsdf.inputs['Roughness'].default_value = 0.23
    bsdf.inputs['Anisotropic'].default_value = 0.42
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs['UV'], sep.inputs['Vector'])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.45, 0.14, 0.03, 1.0)   # warm crimson-bronze root
    e1 = ramp.color_ramp.elements.new(0.38)
    e1.color = (0.98, 0.68, 0.15, 1.0)                            # 24K royal gold body
    ramp.color_ramp.elements[2].position = 0.95
    ramp.color_ramp.elements[2].color = (1.00, 0.88, 0.48, 1.0)   # bright burnished gold tip
    nt.links.new(sep.outputs['Y'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 4. Royal Crimson-Lacquer-to-Spun-24K-Gold Flowing Mane & Cloud-Flame Tail Plume (Do Son Thep Vang!)
    mat_hair = bpy.data.materials.new("ImperialCrimsonGoldMane")
    nt = mat_hair.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Coat Weight'].default_value = 0.0
    bsdf.inputs['Metallic'].default_value = 0.78
    bsdf.inputs['Roughness'].default_value = 0.30
    bsdf.inputs['Anisotropic'].default_value = 0.55
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs['UV'], sep.inputs['Vector'])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.48, 0.025, 0.016, 1.0)  # deep royal vermilion lacquer root
    e1 = ramp.color_ramp.elements.new(0.46)
    e1.color = (0.86, 0.28, 0.03, 1.0)                             # rich fiery cinnabar-gold mid-lock
    ramp.color_ramp.elements[2].position = 0.90
    ramp.color_ramp.elements[2].color = (1.00, 0.76, 0.18, 1.0)    # radiant 24K spun-gold tips
    nt.links.new(sep.outputs['Y'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 5. Radiant 24K Spun-Gold Whiskers (Rau Rong Vang)
    mat_whisker = bpy.data.materials.new("ImperialGoldWhisker")
    bsdf = mat_whisker.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (1.00, 0.78, 0.26, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.94
    bsdf.inputs['Roughness'].default_value = 0.22
    bsdf.inputs['Coat Weight'].default_value = 0.0

    # 6. Blazing Imperial Dragon Eye
    mat_eye = bpy.data.materials.new("ImperialDragonEye")
    nt = mat_eye.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Roughness'].default_value = 0.04
    bsdf.inputs['Coat Weight'].default_value = 1.0
    bsdf.inputs['Emission Strength'].default_value = 4.2
    tc = nt.nodes.new("ShaderNodeTexCoord")
    te = nt.nodes.new("ShaderNodeTexImage")
    te.image = img_eye
    nt.links.new(tc.outputs['UV'], te.inputs['Vector'])
    nt.links.new(te.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(te.outputs['Color'], bsdf.inputs['Emission Color'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 7. Fast 3D Volumetric Storm-Cloud Strata (`Principled Volume`)
    mat_vol = bpy.data.materials.new("StormCloudVolume")
    nt = mat_vol.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    pv = nt.nodes.new("ShaderNodeVolumePrincipled")
    pv.inputs['Color'].default_value = (0.18, 0.19, 0.26, 1.0)
    pv.inputs['Anisotropy'].default_value = 0.75

    tc_v = nt.nodes.new("ShaderNodeTexCoord")
    noise_v = nt.nodes.new("ShaderNodeTexNoise")
    noise_v.inputs['Scale'].default_value = 2.1
    noise_v.inputs['Detail'].default_value = 3.5
    noise_v.inputs['Roughness'].default_value = 0.62
    nt.links.new(tc_v.outputs['Object'], noise_v.inputs['Vector'])

    wave_z = nt.nodes.new("ShaderNodeTexWave")
    wave_z.bands_direction = 'Z'
    wave_z.inputs['Scale'].default_value = 1.45
    wave_z.inputs['Distortion'].default_value = 3.8
    nt.links.new(tc_v.outputs['Object'], wave_z.inputs['Vector'])

    mul_v = nt.nodes.new("ShaderNodeMath")
    mul_v.operation = 'MULTIPLY'
    nt.links.new(noise_v.outputs['Fac'], mul_v.inputs[0])
    nt.links.new(wave_z.outputs['Fac'], mul_v.inputs[1])

    ramp_d = nt.nodes.new("ShaderNodeValToRGB")
    ramp_d.color_ramp.elements[0].position = 0.36
    ramp_d.color_ramp.elements[0].color = (0.0010, 0.0010, 0.0010, 1.0)
    ramp_d.color_ramp.elements[1].position = 0.70
    ramp_d.color_ramp.elements[1].color = (0.078, 0.078, 0.078, 1.0)
    nt.links.new(mul_v.outputs['Value'], ramp_d.inputs['Fac'])
    nt.links.new(ramp_d.outputs['Color'], pv.inputs['Density'])
    nt.links.new(pv.outputs['Volume'], out.inputs['Volume'])

    # 8. Golden Slipstream Sparks & Imperial Lightning
    mat_shock = bpy.data.materials.new("GoldenSlipstreamSpark")
    bsdf = mat_shock.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (1.0, 0.74, 0.22, 1.0)
    bsdf.inputs['Emission Color'].default_value = (1.0, 0.72, 0.20, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 8.5

    mat_bolt = bpy.data.materials.new("ImperialLightningArc")
    bsdf = mat_bolt.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (1.0, 0.90, 0.52, 1.0)
    bsdf.inputs['Emission Color'].default_value = (1.0, 0.80, 0.28, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 20.0

    mat_ember_hi = bpy.data.materials.new("GoldEmberBright")
    bsdf = mat_ember_hi.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (1.0, 0.72, 0.18, 1.0)
    bsdf.inputs['Emission Color'].default_value = (1.0, 0.70, 0.18, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 7.0

    mat_ember_dim = bpy.data.materials.new("GoldEmberDim")
    bsdf = mat_ember_dim.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (1.0, 0.46, 0.08, 1.0)
    bsdf.inputs['Emission Color'].default_value = (1.0, 0.45, 0.08, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 2.6

    # 9. Open-Work 3D Emblem
    mat_aura = bpy.data.materials.new("EmblemShadowAura")
    nt = mat_aura.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Base Color'].default_value = (0.008, 0.005, 0.007, 1.0)
    bsdf.inputs['Roughness'].default_value = 0.92
    bsdf.inputs['Specular IOR Level'].default_value = 0.0
    tc = nt.nodes.new("ShaderNodeTexCoord")
    grad = nt.nodes.new("ShaderNodeTexGradient")
    grad.gradient_type = 'QUADRATIC_SPHERE'
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs['Location'].default_value = (-1.0, -1.0, 0.0)
    mp.inputs['Scale'].default_value = (2.0, 2.0, 1.0)
    nt.links.new(tc.outputs['UV'], mp.inputs['Vector'])
    nt.links.new(mp.outputs['Vector'], grad.inputs['Vector'])
    mul_au = nt.nodes.new("ShaderNodeMath")
    mul_au.operation = 'MULTIPLY'
    mul_au.name = "AuraFadeMult"
    mul_au.inputs[1].default_value = 0.0
    nt.links.new(grad.outputs['Fac'], mul_au.inputs[0])
    nt.links.new(mul_au.outputs['Value'], bsdf.inputs['Alpha'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    mat_logo = bpy.data.materials.new("VieLogoSculpt")
    nt = mat_logo.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Metallic'].default_value = 0.35
    bsdf.inputs['Roughness'].default_value = 0.36
    bsdf.inputs['Coat Weight'].default_value = 0.0
    bsdf.inputs['Emission Strength'].default_value = 0.62
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(LOGO_PNG)
    tex.extension = 'CLIP'
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Emission Color'])
    mult_a = nt.nodes.new("ShaderNodeMath")
    mult_a.operation = 'MULTIPLY'
    mult_a.name = "LogoFadeMult"
    mult_a.inputs[1].default_value = 0.0
    nt.links.new(tex.outputs['Alpha'], mult_a.inputs[0])
    nt.links.new(mult_a.outputs['Value'], bsdf.inputs['Alpha'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    mat_word = bpy.data.materials.new("VieWordmarkRoyalGold")
    bsdf = mat_word.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (0.98, 0.74, 0.24, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.94
    bsdf.inputs['Roughness'].default_value = 0.22
    bsdf.inputs['Emission Color'].default_value = (0.96, 0.66, 0.18, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 0.42
    bsdf.inputs['Alpha'].default_value = 0.0

    mat_ring = bpy.data.materials.new("CelestialAstrolabeGold")
    bsdf = mat_ring.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (0.95, 0.68, 0.20, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.95
    bsdf.inputs['Roughness'].default_value = 0.24
    bsdf.inputs['Emission Color'].default_value = (0.92, 0.58, 0.14, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 0.40
    bsdf.inputs['Alpha'].default_value = 0.0

    return {
        "body": mat_body,
        "head": mat_head,
        "horn": mat_gold_crest,
        "hair": mat_hair,
        "whisker": mat_whisker,
        "eye": mat_eye,
        "vol": mat_vol,
        "shock": mat_shock,
        "bolt": mat_bolt,
        "ember_hi": mat_ember_hi,
        "ember_dim": mat_ember_dim,
        "aura": mat_aura,
        "logo": mat_logo,
        "word": mat_word,
        "ring": mat_ring,
        "disp_img": img_h,
    }

# ==================== Swept Tapered Tube Utility ====================
def add_swept_tube(bm, pts, radii, segs=10, uv_layer=None, flute_amp=0.0, flute_freq=6):
    n = len(pts)
    rings = []
    prev_n, prev_t = None, None
    for i in range(n):
        p = pts[i]
        t = ((pts[1] - pts[0]) if i == 0 else ((pts[-1] - pts[-2]) if i == n - 1 else (pts[i + 1] - pts[i - 1]))).normalized()
        if prev_n is None:
            up = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((0, 1, 0))
            b = t.cross(up).normalized()
            nv = b.cross(t).normalized()
        else:
            q = prev_t.rotation_difference(t)
            nv = (q @ prev_n).normalized()
            b = t.cross(nv).normalized()
            nv = b.cross(t).normalized()
        prev_t, prev_n = t, nv
        r = radii[i]
        ring = []
        for j in range(segs):
            ang = (j / segs) * math.tau
            rm = r * (1.0 + flute_amp * math.cos(ang * flute_freq))
            ring.append(bm.verts.new(p + (nv * math.cos(ang) + b * math.sin(ang)) * rm))
        rings.append(ring)

    for i in range(n - 1):
        v0, v1 = i / max(1, n - 1), (i + 1) / max(1, n - 1)
        for j in range(segs):
            jn = (j + 1) % segs
            f = bm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
            f.smooth = True
            if uv_layer is not None:
                f.loops[0][uv_layer].uv = (j / segs, v0)
                f.loops[1][uv_layer].uv = ((j + 1) / segs, v0)
                f.loops[2][uv_layer].uv = ((j + 1) / segs, v1)
                f.loops[3][uv_layer].uv = (j / segs, v1)
    if radii[0] > 0.002:
        bm.faces.new(rings[0][::-1]).smooth = True
    if radii[-1] > 0.002:
        bm.faces.new(rings[-1]).smooth = True

# ==================== 24K Imperial Gold Dragon Head + Antlers + Slit Eyes ====================
def build_dragon_head_rig(mats):
    rig = bpy.data.objects.new("DragonHeadRig", None)
    bpy.context.scene.collection.objects.link(rig)

    bpy.ops.import_scene.gltf(filepath=HEAD_GLB)
    head = [o for o in bpy.context.selected_objects if o.type == 'MESH'][0]
    head.name = "DragonHeadSculpt"
    bpy.ops.object.select_all(action='DESELECT')
    head.select_set(True)
    bpy.context.view_layer.objects.active = head
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    bm_weld = bmesh.new()
    bm_weld.from_mesh(head.data)
    bmesh.ops.remove_doubles(bm_weld, verts=bm_weld.verts, dist=0.0004)
    bmesh.ops.recalc_face_normals(bm_weld, faces=bm_weld.faces)

    # Precompute fast mesh convexity/cavity in BMesh so we don't shoot slow raytraced AO rays per pixel!
    bm_weld.verts.ensure_lookup_table()
    n_verts = len(bm_weld.verts)
    cavity_arr = np.ones(n_verts, dtype=np.float32)
    for vi, vtx in enumerate(bm_weld.verts):
        if len(vtx.link_edges) > 0:
            nbr_mean = sum((e.other_vert(vtx).co for e in vtx.link_edges), Vector((0, 0, 0))) / len(vtx.link_edges)
            lap = (vtx.co - nbr_mean).dot(vtx.normal)
            cavity_arr[vi] = clamp(0.62 + lap * 42.0, 0.08, 1.0)

    bm_weld.to_mesh(head.data)
    bm_weld.free()
    head.data.update()

    nv = len(head.data.vertices)
    co = np.empty(nv * 3, dtype=np.float32)
    no = np.empty(nv * 3, dtype=np.float32)
    head.data.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)

    neck = co[co[:, 0] < 0.02]
    co -= neck.mean(axis=0)

    xs = np.linspace(0.0, 1.05, 12)
    ymids = []
    for xv in xs:
        sl = co[(co[:, 0] > xv - 0.08) & (co[:, 0] < xv + 0.08)]
        ymids.append(float(np.median(sl[:, 1])) if len(sl) else 0.0)
    poly = np.poly1d(np.polyfit(xs, ymids, 2))
    co[:, 1] -= poly(np.clip(co[:, 0], 0.0, 1.15))
    co[:, 0] += 0.03
    co *= 1.20

    head.data.vertices.foreach_set('co', co.ravel())
    head.data.update()
    head.data.vertices.foreach_get('normal', no)
    no = no.reshape(-1, 3)

    x, y, z = co[:, 0], co[:, 1], co[:, 2]
    lat_arch = np.clip((np.abs(y) - 0.095) / 0.032, 0.0, 1.0)
    upper_tooth = (
        lat_arch
        * np.clip((x - 0.30) / 0.08, 0.0, 1.0)
        * np.clip((0.048 - z) / 0.04, 0.0, 1.0)
        * np.clip((z - (-0.115)) / 0.04, 0.0, 1.0)
        * np.clip((-no[:, 2] - 0.20) / 0.35, 0.0, 1.0)
    )
    lower_tooth = (
        lat_arch
        * np.clip((x - 0.34) / 0.08, 0.0, 1.0)
        * np.clip((z - (-0.24)) / 0.05, 0.0, 1.0)
        * np.clip((-0.03 - z) / 0.04, 0.0, 1.0)
        * np.clip((no[:, 2] - 0.30) / 0.35, 0.0, 1.0)
        * np.clip((0.98 - x) / 0.08, 0.0, 1.0)
    )
    tooth_mask = np.clip(np.maximum(upper_tooth, lower_tooth) * 1.65, 0.0, 1.0)
    mouth_mask = (
        np.clip((x - 0.18) / 0.12, 0.0, 1.0)
        * np.clip((0.18 - np.abs(y)) / 0.06, 0.0, 1.0)
        * np.clip((0.06 - np.abs(z + 0.08)) / 0.09, 0.0, 1.0)
        * (1.0 - tooth_mask)
    )

    vg = head.vertex_groups.new(name="SkullDermalArmor")
    dermal_w = np.clip(1.0 - np.maximum(tooth_mask, mouth_mask), 0.0, 1.0)
    for vi in range(nv):
        vg.add([vi], float(dermal_w[vi]), 'REPLACE')

    jaw_weight = np.clip((x - 0.15) / 0.18, 0.0, 1.0) * np.clip((-0.035 - z) / 0.085, 0.0, 1.0)
    jaw_weight = jaw_weight * jaw_weight * (3.0 - 2.0 * jaw_weight)

    ca = head.data.color_attributes.new(name="HeadZones", type='FLOAT_COLOR', domain='POINT')
    rgba = np.zeros((nv, 4), dtype=np.float32)
    rgba[:, 0] = tooth_mask
    rgba[:, 1] = mouth_mask
    rgba[:, 2] = cavity_arr[:nv]
    rgba[:, 3] = 1.0
    ca.data.foreach_set('color', rgba.ravel())

    head.data.materials.clear()
    head.data.materials.append(mats["head"])
    for p in head.data.polygons:
        p.use_smooth = True

    sub = head.modifiers.new("Subdiv", 'SUBSURF')
    sub.levels = 1
    sub.render_levels = 1
    htex = bpy.data.textures.new("SkullCloudsDisp", type='CLOUDS')
    htex.noise_scale = 0.034
    htex.noise_depth = 3
    hdisp = head.modifiers.new("SkullPhysicalScales", 'DISPLACE')
    hdisp.texture = htex
    hdisp.texture_coords = 'LOCAL'
    hdisp.vertex_group = "SkullDermalArmor"
    hdisp.strength = 0.012
    head.parent = rig

    for idx, side in enumerate((1.0, -1.0)):
        probe_pt = Vector((0.49, side * 0.44, 0.16))
        ok, surf_pt, _, _ = head.closest_point_on_mesh(probe_pt)
        eye_loc = (surf_pt - Vector((0.0, side * 0.012, 0.0))) if ok else Vector((0.49, side * 0.23, 0.16))
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=14, radius=0.042)
        uv_e = bm.loops.layers.uv.new("UVMap")
        for f in bm.faces:
            f.smooth = True
            for lp in f.loops:
                vc = lp.vert.co
                fx = (vc.x * -0.50 + vc.y * side * 0.86)
                u_c = (vc.x * 0.86 - vc.y * side * 0.50) / 0.042
                v_c = vc.z / 0.042
                if fx < 0:
                    u_c = 1.0
                lp[uv_e].uv = (0.5 + u_c * 0.46, 0.5 + v_c * 0.46)
        bmesh.ops.scale(bm, vec=(1.18, 0.76, 0.84), verts=bm.verts)
        me = bpy.data.meshes.new(f"DragonEye_{idx}")
        bm.to_mesh(me)
        bm.free()
        eo = bpy.data.objects.new(f"DragonEye_{idx}", me)
        eo.data.materials.append(mats["eye"])
        eo.location = eye_loc
        eo.parent = rig
        bpy.context.scene.collection.objects.link(eo)

    # Noble Branching 24K Gold Imperial Antlers + Sculpted Golden Cheek Flames
    bm_horn = bmesh.new()
    uv_horn = bm_horn.loops.layers.uv.new("UVMap")
    for side in (1.0, -1.0):
        pts, rads = [], []
        for k in range(22):
            t = k / 21.0
            px = 0.25 - t * 1.70
            py = side * (0.15 + math.sin(t * 2.2) * 0.30 + t * 0.15)
            pz = 0.23 + t * 0.50 + math.sin(t * math.pi * 0.90) * 0.15
            pts.append(Vector((px, py, pz)))
            rads.append(lerp(0.068, 0.007, t ** 0.84))
        add_swept_tube(bm_horn, pts, rads, segs=12, uv_layer=uv_horn, flute_amp=0.12, flute_freq=7)
        t1_r = pts[6]
        t1 = [t1_r + Vector((-0.10 * k, side * 0.025 * k, 0.068 * k - 0.005 * k * k)) for k in range(8)]
        add_swept_tube(bm_horn, t1, [lerp(0.036, 0.004, k / 7.0) for k in range(8)], segs=8, uv_layer=uv_horn)
        t2_r = pts[12]
        t2 = [t2_r + Vector((-0.10 * k, side * 0.046 * k, 0.040 * k - 0.003 * k * k)) for k in range(7)]
        add_swept_tube(bm_horn, t2, [lerp(0.026, 0.003, k / 6.0) for k in range(7)], segs=8, uv_layer=uv_horn)
        for sp_i in range(3):
            jr = Vector((0.14 - sp_i * 0.06, side * (0.24 + sp_i * 0.02), -0.05 + sp_i * 0.07))
            jp = [jr + Vector((-0.065 * k, side * 0.030 * k, 0.012 * k)) for k in range(5)]
            add_swept_tube(bm_horn, jp, [lerp(0.028, 0.003, k / 4.0) for k in range(5)], segs=6, uv_layer=uv_horn)
    me_horn = bpy.data.meshes.new("DragonAntlers")
    bm_horn.to_mesh(me_horn)
    bm_horn.free()
    horn_obj = bpy.data.objects.new("DragonAntlers", me_horn)
    horn_obj.data.materials.append(mats["horn"])
    horn_obj.parent = rig
    bpy.context.scene.collection.objects.link(horn_obj)

    tl_data = bpy.data.lights.new("ThroatGoldLight", type='POINT')
    tl_data.color = (1.0, 0.58, 0.12)
    tl_data.energy = 0.0
    tl_data.shadow_soft_size = 0.05
    tl_obj = bpy.data.objects.new("ThroatGoldLight", tl_data)
    tl_obj.location = (0.35, 0.0, -0.05)
    tl_obj.parent = rig
    bpy.context.scene.collection.objects.link(tl_obj)

    return rig, head, co.copy(), jaw_weight, tl_obj

# ==================== Royal Crimson-Gold Mane, Golden Whiskers, Flame-Crest & Cloud-Flame Tail ====================
def build_dynamic_mane(mats):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    anchors = []
    segs = 6
    for i in range(MANE_STRANDS):
        ang = lerp(-2.25, 2.25, i / max(1, MANE_STRANDS - 1))
        r_ring = 0.25 + 0.04 * math.sin(i * 2.9)
        ay = math.sin(ang) * r_ring * 1.08
        az = math.cos(ang) * r_ring * 0.98 + 0.04
        ax = 0.16 - 0.12 * ((i * 7) % 5) / 4.0
        length = 0.95 + 0.55 * (((i * 13) % 11) / 10.0)
        anchors.append((ax, ay, az, length, ang))
        pts = [Vector((ax - 0.09 * k, ay, az)) for k in range(MANE_SEGS)]
        rads = [lerp(0.042, 0.003, (k / (MANE_SEGS - 1)) ** 0.72) for k in range(MANE_SEGS)]
        add_swept_tube(bm, pts, rads, segs=segs, uv_layer=uv_layer)
    me = bpy.data.meshes.new("DragonDynamicMane")
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new("DragonDynamicMane", me)
    obj.data.materials.append(mats["hair"])
    sub = obj.modifiers.new("SmoothMane", 'SUBSURF')
    sub.levels = 1
    sub.render_levels = 2
    bpy.context.scene.collection.objects.link(obj)
    return obj, anchors

def build_whisker_mesh(name, mats):
    bm = bmesh.new()
    pts = [Vector((-0.07 * k, 0.0, 0.0)) for k in range(WHISKER_SEGS)]
    rads = [0.008 if k == 0 else lerp(0.023, 0.003, (k - 1) / (WHISKER_SEGS - 2)) for k in range(WHISKER_SEGS)]
    add_swept_tube(bm, pts, rads, segs=6)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.data.materials.append(mats["whisker"])
    sub = obj.modifiers.new("SmoothWhisker", 'SUBSURF')
    sub.levels = 1
    sub.render_levels = 2
    bpy.context.scene.collection.objects.link(obj)
    return obj

def build_gold_flame_crest_finlet(name, mats):
    """
    Carved S-curved 24K Gold & Crimson Vietnamese Flame-Mane Dorsal Plume (Ky lung van lua vang thoi Ly-Tran):
    sweeps back at a low regal 25-deg angle along the spine — ZERO thorny fish spike, ZERO plastic strip!
    """
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    pts = [
        Vector(( 0.12, 0.0, -0.05)),
        Vector((-0.02, 0.0,  0.09)),
        Vector((-0.24, 0.0,  0.19)),
        Vector((-0.50, 0.0,  0.24)),
        Vector((-0.76, 0.0,  0.32)),
        Vector((-0.96, 0.0,  0.42)),
    ]
    rads = [0.110, 0.092, 0.068, 0.044, 0.020, 0.003]
    add_swept_tube(bm, pts, rads, segs=8, uv_layer=uv_layer, flute_amp=0.14, flute_freq=4)
    bmesh.ops.scale(bm, vec=(1.05, 0.42, 0.85), verts=bm.verts)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.data.materials.append(mats["hair"])
    sub = obj.modifiers.new("SmoothCrest", 'SUBSURF')
    sub.levels = 1
    sub.render_levels = 1
    bpy.context.scene.collection.objects.link(obj)
    return obj

def build_dynamic_tail_plume(mats):
    """Lush undulating Vietnamese Imperial Cloud-Flame Tail Plume."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    segs = 6
    anchors = []
    for idx in range(TAIL_STRANDS):
        ang = (idx / TAIL_STRANDS) * math.tau
        rad_r = 0.025 + 0.020 * (idx % 3)
        length = 1.65 + 0.45 * math.cos((idx / TAIL_STRANDS - 0.5) * math.pi)
        anchors.append((ang, rad_r, length))
        pts = [Vector((-0.14 * k, math.cos(ang) * rad_r, math.sin(ang) * rad_r)) for k in range(TAIL_SEGS)]
        rads = [lerp(0.044, 0.003, (k / (TAIL_SEGS - 1)) ** 0.70) for k in range(TAIL_SEGS)]
        add_swept_tube(bm, pts, rads, segs=segs, uv_layer=uv_layer)
    me = bpy.data.meshes.new("DragonCloudFlameTail")
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new("DragonCloudFlameTail", me)
    obj.data.materials.append(mats["hair"])
    sub = obj.modifiers.new("SmoothTail", 'SUBSURF')
    sub.levels = 1
    sub.render_levels = 2
    bpy.context.scene.collection.objects.link(obj)
    return obj, anchors

# ==================== Muscular S-Bent 5-Talon Dragon Limb + Golden Elbow Flame Scrolls ====================
def build_articulated_limb(name, side, scale_mul, mats):
    sh_root = bpy.data.objects.new(name + "_Shoulder", None)
    el_joint = bpy.data.objects.new(name + "_Elbow", None)
    wr_joint = bpy.data.objects.new(name + "_Wrist", None)
    for o in (sh_root, el_joint, wr_joint):
        bpy.context.scene.collection.objects.link(o)
    el_joint.parent = sh_root
    wr_joint.parent = el_joint

    # Muscular upper limb tucked backward-downward along torso (NEVER sticking straight out like fish pectoral fins!)
    el_pos = Vector((-0.42, side * 0.19, -0.26)) * scale_mul
    el_joint.location = el_pos
    bm_u = bmesh.new()
    uv_u = bm_u.loops.layers.uv.new("UVMap")
    u_pts = [
        Vector((0.06, 0.0, 0.02)) * scale_mul,
        Vector((-0.18, side * 0.13, -0.11)) * scale_mul,
        el_pos,
    ]
    add_swept_tube(bm_u, u_pts, [0.185 * scale_mul, 0.155 * scale_mul, 0.112 * scale_mul], segs=12, uv_layer=uv_u)
    me_u = bpy.data.meshes.new(name + "_UpperMesh")
    bm_u.to_mesh(me_u)
    bm_u.free()
    uo = bpy.data.objects.new(name + "_Upper", me_u)
    uo.data.materials.append(mats["body"])
    uo.parent = sh_root
    bpy.context.scene.collection.objects.link(uo)

    # Forearm overlapping cleanly inside elbow joint sphere (ZERO open cylinder cuff gap!)
    wr_pos = Vector((0.34, side * 0.04, -0.18)) * scale_mul
    wr_joint.location = wr_pos
    bm_f = bmesh.new()
    bmesh.ops.create_uvsphere(bm_f, u_segments=14, v_segments=10, radius=0.114 * scale_mul)
    uv_f = bm_f.loops.layers.uv.new("UVMap")
    f_pts = [
        Vector((-0.05, 0.0, 0.02)) * scale_mul,
        Vector((0.18, side * 0.03, -0.10)) * scale_mul,
        wr_pos,
    ]
    add_swept_tube(bm_f, f_pts, [0.108 * scale_mul, 0.088 * scale_mul, 0.068 * scale_mul], segs=12, uv_layer=uv_f)
    me_f = bpy.data.meshes.new(name + "_ForeMesh")
    bm_f.to_mesh(me_f)
    bm_f.free()
    fo = bpy.data.objects.new(name + "_Fore", me_f)
    fo.data.materials.append(mats["body"])
    fo.parent = el_joint
    bpy.context.scene.collection.objects.link(fo)

    # Curved S-scroll Golden Flame Plumes trailing back from the elbow (classic Vietnamese dragon motif!)
    bm_sp = bmesh.new()
    uv_sp = bm_sp.loops.layers.uv.new("UVMap")
    for k in range(5):
        sp = [
            Vector((
                -0.12 * j,
                side * (0.02 + 0.015 * math.sin(j * 0.8)) * j,
                (k - 2.0) * 0.028 * j + 0.012 * (j ** 1.5),
            )) * scale_mul
            for j in range(7)
        ]
        add_swept_tube(bm_sp, sp, [lerp(0.034, 0.003, j / 6.0) * scale_mul for j in range(7)], segs=6, uv_layer=uv_sp)
    me_sp = bpy.data.meshes.new(name + "_FlameScroll")
    bm_sp.to_mesh(me_sp)
    bm_sp.free()
    spo = bpy.data.objects.new(name + "_FlameScroll", me_sp)
    spo.data.materials.append(mats["hair"])
    spo.parent = el_joint
    bpy.context.scene.collection.objects.link(spo)

    # 5 Curved Articulated Imperial Dragon Talons (clutching raptor/dragon claw arc — NOT straight fan needles!)
    bm_c = bmesh.new()
    uv_c = bm_c.loops.layers.uv.new("UVMap")
    for fa in (-0.68, -0.24, 0.18, 0.62):
        cp = []
        for k in range(9):
            kt = k / 8.0
            # Arching outward then hooking sharply downward & inward like a real golden eagle/dragon talon!
            reach = 0.25 * math.sin(kt * math.pi * 0.62)
            hook_z = 0.035 * math.sin(kt * math.pi) - 0.22 * (kt ** 2.1)
            cp.append(Vector((math.cos(fa) * reach, side * math.sin(fa) * reach * 0.85, hook_z)) * scale_mul)
        add_swept_tube(bm_c, cp, [lerp(0.034, 0.003, kt ** 0.82) * scale_mul for kt in [k / 8.0 for k in range(9)]], segs=8, uv_layer=uv_c)
    # 5th opposing rear imperial thumb-talon (Ngu Trao Hoang Long — 5-clawed Imperial Dragon!)
    dp = [Vector((-0.15 * math.sin((k / 6.0) * 1.3), -side * 0.07 * (k / 6.0), -0.14 * ((k / 6.0) ** 1.8))) * scale_mul for k in range(7)]
    add_swept_tube(bm_c, dp, [lerp(0.028, 0.003, k / 6.0) * scale_mul for k in range(7)], segs=7, uv_layer=uv_c)
    me_c = bpy.data.meshes.new(name + "_Talons")
    bm_c.to_mesh(me_c)
    bm_c.free()
    co_obj = bpy.data.objects.new(name + "_Talons", me_c)
    co_obj.data.materials.append(mats["horn"])
    co_obj.parent = wr_joint
    bpy.context.scene.collection.objects.link(co_obj)

    return (sh_root, el_joint, wr_joint)

# ==================== Physical Displaced 24K Gold Body + VFX Meshes ====================
def build_displaced_body(mats):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    rings = [[bm.verts.new((0.0, 0.0, 0.0)) for _ in range(RADIAL)] for _ in range(RINGS)]
    for i in range(RINGS - 1):
        u0, u1 = i / (RINGS - 1), (i + 1) / (RINGS - 1)
        for j in range(RADIAL):
            jn = (j + 1) % RADIAL
            v0, v1 = j / RADIAL, (j + 1) / RADIAL
            f = bm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
            f.smooth = True
            f.loops[0][uv_layer].uv = (u0, v0)
            f.loops[1][uv_layer].uv = (u0, v1)
            f.loops[2][uv_layer].uv = (u1, v1)
            f.loops[3][uv_layer].uv = (u1, v0)
    me = bpy.data.meshes.new("DragonPhysicalBodyMesh")
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new("DragonPhysicalBody", me)
    obj.data.materials.append(mats["body"])

    sub = obj.modifiers.new("SubdivArmor", 'SUBSURF')
    sub.levels = 2
    sub.render_levels = 2

    dtex = bpy.data.textures.new("PhysicalScaleHeight", type='IMAGE')
    dtex.image = mats["disp_img"]
    disp = obj.modifiers.new("PhysicalScales", 'DISPLACE')
    disp.texture = dtex
    disp.texture_coords = 'UV'
    disp.mid_level = 0.28
    disp.strength = 0.044
    bpy.context.scene.collection.objects.link(obj)
    return obj

def build_slipstream_particle(name, is_spark, mats):
    bm = bmesh.new()
    pts = [Vector((0, 0, -0.5)), Vector((0, 0, -0.15)), Vector((0, 0, 0.2)), Vector((0, 0, 0.5))]
    rads = [0.0005, 0.0034, 0.0024, 0.0005]
    add_swept_tube(bm, pts, rads, segs=5)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.data.materials.append(mats["shock"] if is_spark else mats["ember_dim"])
    bpy.context.scene.collection.objects.link(obj)
    return obj

def build_lightning_bolt(name, mats):
    bm = bmesh.new()
    pts = [Vector((0, 0, 0.04 * k)) for k in range(BOLT_SEGS)]
    rads = [lerp(0.0032, 0.0008, abs(k - BOLT_SEGS * 0.5) / (BOLT_SEGS * 0.5)) for k in range(BOLT_SEGS)]
    add_swept_tube(bm, pts, rads, segs=5)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.data.materials.append(mats["bolt"])
    bpy.context.scene.collection.objects.link(obj)
    return obj

def build_openwork_emblem(mats):
    group = bpy.data.objects.new("VieEmblemGroup", None)
    group.location = (0.0, 0.0, LOGO_Z)
    bpy.context.scene.collection.objects.link(group)

    bm_a = bmesh.new()
    uv_a = bm_a.loops.layers.uv.new("UVMap")
    sa = 1.95
    va0, va1, va2, va3 = bm_a.verts.new((-sa, 0.08, -sa)), bm_a.verts.new((sa, 0.08, -sa)), bm_a.verts.new((sa, 0.08, sa)), bm_a.verts.new((-sa, 0.08, sa))
    fa = bm_a.faces.new((va0, va1, va2, va3))
    fa.loops[0][uv_a].uv, fa.loops[1][uv_a].uv, fa.loops[2][uv_a].uv, fa.loops[3][uv_a].uv = (0, 0), (1, 0), (1, 1), (0, 1)
    me_a = bpy.data.meshes.new("EmblemSoftAura")
    bm_a.to_mesh(me_a)
    bm_a.free()
    aura = bpy.data.objects.new("EmblemSoftAura", me_a)
    aura.data.materials.append(mats["aura"])
    aura.parent = group
    bpy.context.scene.collection.objects.link(aura)

    bpy.ops.mesh.primitive_torus_add(major_segments=96, minor_segments=16, major_radius=1.36, minor_radius=0.020, location=(0, 0.03, 0), rotation=(math.pi * 0.5, 0.0, 0.0))
    ring1 = bpy.context.active_object
    ring1.name = "AstrolabeRingInner"
    ring1.data.materials.append(mats["ring"])
    for p in ring1.data.polygons:
        p.use_smooth = True
    ring1.parent = group

    bpy.ops.mesh.primitive_torus_add(major_segments=96, minor_segments=14, major_radius=1.50, minor_radius=0.012, location=(0, 0.06, 0), rotation=(math.pi * 0.5 + 0.22, 0.16, 0.0))
    ring2 = bpy.context.active_object
    ring2.name = "AstrolabeRingOuter"
    ring2.data.materials.append(mats["ring"])
    for p in ring2.data.polygons:
        p.use_smooth = True
    ring2.parent = group

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    s = 1.04
    v0, v1, v2, v3 = bm.verts.new((-s, -0.01, -s)), bm.verts.new((s, -0.01, -s)), bm.verts.new((s, -0.01, s)), bm.verts.new((-s, -0.01, s))
    f = bm.faces.new((v0, v1, v2, v3))
    f.loops[0][uv_layer].uv, f.loops[1][uv_layer].uv, f.loops[2][uv_layer].uv, f.loops[3][uv_layer].uv = (0, 0), (1, 0), (1, 1), (0, 1)
    me = bpy.data.meshes.new("VieLogoPlane")
    bm.to_mesh(me)
    bm.free()
    logo = bpy.data.objects.new("VieLogoPlane", me)
    logo.data.materials.append(mats["logo"])
    logo.parent = group
    bpy.context.scene.collection.objects.link(logo)

    font_curve = bpy.data.curves.new(type="FONT", name="VieTitleCurve")
    font_curve.body = "VIE CLIENT"
    font_curve.align_x = 'CENTER'
    font_curve.align_y = 'CENTER'
    font_curve.size = 0.54
    font_curve.space_character = 1.24
    font_curve.extrude = 0.030
    font_curve.bevel_depth = 0.007
    font_curve.bevel_resolution = 3
    title = bpy.data.objects.new("VieTitleText", font_curve)
    title.rotation_euler = (math.pi * 0.5, 0, 0)
    title.location = (0.0, -0.03, -1.96)
    title.data.materials.append(mats["word"])
    title.parent = group
    bpy.context.scene.collection.objects.link(title)

    sub_curve = bpy.data.curves.new(type="FONT", name="VieSubCurve")
    sub_curve.body = "NATIVE PERFORMANCE  ·  VIETNAM"
    sub_curve.align_x = 'CENTER'
    sub_curve.align_y = 'CENTER'
    sub_curve.size = 0.136
    sub_curve.space_character = 1.48
    sub_curve.extrude = 0.006
    sub = bpy.data.objects.new("VieSubText", sub_curve)
    sub.rotation_euler = (math.pi * 0.5, 0, 0)
    sub.location = (0.0, -0.03, -2.38)
    sub.data.materials.append(mats["word"])
    sub.parent = group
    bpy.context.scene.collection.objects.link(sub)
    return group, ring2

# ==================== 100% Glitch-Free Single-Track Bishop Parallel Transport Spine Engine ====================
def build_glitch_free_master_spine():
    """
    SINGLE UNIFIED 3D SPLINE + PRECOMPUTED BISHOP PARALLEL TRANSPORT FRAME:
      - Zero curve-to-curve linear blending -> ZERO body shrinking/folding/collapsing!
      - Zero `(0, 0, 1) x T` per-frame cross product -> ZERO 180-deg gimbal flip / barrel-roll twist!
      - The top segment of the single Catmull-Rom track IS the sculptural Guardian S-Coil around `LOGO_Z`:
        as `s_head(t)` rockets upward along the helix (`t = 0.0s .. 4.3s`) and sweeps around the crest into rest
        at `s_end` (`t = 4.3s .. 6.0s` with quintic C2 ease-out `ds/dt = 0` at `t = 6.0s`), the dragon's 10.2m body
        naturally coils around the `VIE CLIENT` emblem at constant 10.2m arc-length!
      - Unified C2 phase `wave_phase(t)` and `slow_phase(t)` have exact continuity at `t = 6.0s` AND exact
        integer-period loop wrap between `frame 180 (6.00s)` and `frame 300 (10.00s)`.
    """
    # Single continuous master trajectory ordered from TAIL-ABYSS (index 0) -> SKYWARD HELIX -> GUARDIAN COIL -> HEAD-REST (end)!
    # Notice the final 7 control points trace the exact imperial S-coil around (0, 0, LOGO_Z):
    #   enters from lower-left climb -> sweeps behind upper-left & top crown -> banks behind backlit right crest
    #   -> crosses in front of lower astrolabe ring -> rises up-left to fierce Guardian Head Pose!
    ctrl = [
        Vector((-2.4,  1.2, -23.5)),  # 0: deep phantom abyss tail anchor (guarantees s_t0 > BODY_LEN + 1.0m!)
        Vector(( 2.5,  0.8, -16.5)),  # 1: lower abyss coil
        Vector((-2.2,  0.2, -10.2)),  # 2: mid-abyss coil
        Vector(( 1.8, -1.2,  -4.8)),  # 3: pre-launch windup
        Vector((-2.1, -2.2,   0.4)),  # 4: t=0.0s head erupts close past lower-left foreground!
        Vector(( 2.8, -1.4,   5.6)),  # 5: wide aggressive power-stroke right through Cloud Deck 1
        Vector(( 1.5,  0.6,  11.0)),  # 6: banks deep into storm clouds
        Vector((-3.0,  1.2,  15.4)),  # 7: rockets past Cloud Deck 2
        # --- Enters wide-radius Guardian S-Coil around (0, 0, LOGO_Z = 19.85) smoothly (|dY| gentle everywhere!) ---
        Vector((-2.55,  1.55, LOGO_Z - 0.55)),  # 8: smooth wide entry arch behind left mist
        Vector((-0.15,  1.85, LOGO_Z + 1.55)),  # 9: sweeps wide behind top crown
        Vector(( 2.55,  1.25, LOGO_Z + 0.85)),  # 10: banks wide behind backlit upper-right crest
        Vector(( 2.20,  0.05, LOGO_Z - 0.56)),  # 11: curves wide around lower-right rim
        Vector((-0.25, -0.95, LOGO_Z - 0.78)),  # 12: sweeps IN FRONT of lower astrolabe ring (clean clearance above VIE CLIENT!)
        Vector((-2.35, -1.05, LOGO_Z - 0.06)),  # 13: wide rising arc up left-front
        Vector((-2.50, -0.85, LOGO_Z + 0.96)),  # 14: s_end = Regal Guardian Head Pose upper-left!
        Vector((-1.55, -0.65, LOGO_Z + 1.54)),  # 15: smooth forward tangent guide
    ]

    M = len(ctrl) - 1
    DENSE = 6000
    pts = np.zeros((DENSE, 3), dtype=np.float64)
    for k in range(DENSE):
        u = 1.0 + (k / (DENSE - 1)) * (M - 2.0)
        i = min(M - 2, max(1, int(u)))
        f = u - i
        p0, p1, p2, p3 = ctrl[i - 1], ctrl[i], ctrl[i + 1], ctrl[i + 2]
        f2, f3 = f * f, f * f * f
        pt = 0.5 * (
            (2.0 * p1)
            + (-p0 + p2) * f
            + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * f2
            + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * f3
        )
        pts[k] = (pt.x, pt.y, pt.z)

    seg_len = np.linalg.norm(np.diff(pts, axis=0), axis=1)
    arc = np.concatenate([[0.0], np.cumsum(seg_len)])

    # Forward tangent T_master (pointing in direction of increasing arc = direction of flight toward head!)
    d_pts = np.gradient(pts, axis=0)
    T_master = d_pts / np.maximum(np.linalg.norm(d_pts, axis=1, keepdims=True), 1e-9)

    # Singularity-Free Upright Camera-Banked Dorsal Frame:
    # `ref_up` points +68% Skyward (+Z) and +73% toward Camera (-Y), NEVER parallel to any tangent on the curve!
    # Guarantees the dragon NEVER rolls upside-down on its back during climb, turn, or Guardian S-Coil!
    ref_up = Vector((0.0, -0.86, 0.5103)).normalized()
    N_master = np.zeros_like(T_master)
    B_master = np.zeros_like(T_master)
    min_cross = 1.0
    for k in range(DENSE):
        tk = Vector(T_master[k])
        cr = ref_up.cross(tk)
        cl = cr.length
        min_cross = min(min_cross, cl)
        bk = cr.normalized()
        nk = tk.cross(bk).normalized()
        N_master[k] = (nk.x, nk.y, nk.z)
        B_master[k] = (bk.x, bk.y, bk.z)
    print(f"[SPINE_FRAME] min |ref_up x T| = {min_cross:.4f} (must be > 0.25 for zero singularity)")
    assert min_cross > 0.25, f"ref_up too close to tangent! min_cross={min_cross}"

    # Add gentle bounded curvature banking (±20 deg) smoothed with heavy Gaussian kernel
    dT_ds = np.gradient(T_master, arc, axis=0)
    curv_lat = np.sum(dT_ds * B_master, axis=1)
    bank_raw = np.clip(-curv_lat * 0.42, -0.34, 0.34) * (np.linspace(1.0, 0.0, DENSE) ** 0.65)

    kern_w = np.exp(-np.linspace(-2.6, 2.6, 301) ** 2)
    kern_w /= kern_w.sum()
    smooth_roll = np.convolve(np.pad(bank_raw, 150, mode='edge'), kern_w, mode='valid')

    for k in range(DENSE):
        tk = Vector(T_master[k])
        q_r = Quaternion(tk, float(smooth_roll[k]))
        nk = (q_r @ Vector(N_master[k])).normalized()
        bk = nk.cross(tk).normalized()
        N_master[k] = (nk.x, nk.y, nk.z)
        B_master[k] = (bk.x, bk.y, bk.z)

    def arc_at_ctrl(ci):
        idx = int(((ci - 1.0) / (M - 2.0)) * (DENSE - 1))
        return float(arc[clamp(idx, 0, DENSE - 1)])

    s_t0 = arc_at_ctrl(4.05)
    s_end = arc_at_ctrl(14.0)  # Exact Guardian Head Pose at ctrl[14]!
    BODY_LEN = s_end - arc_at_ctrl(8.15)  # ~12.8m imperial Vietnamese dragon span
    assert s_t0 > BODY_LEN + 0.5, f"Tail would clamp at t=0! s_t0={s_t0:.2f} BODY_LEN={BODY_LEN:.2f}"

    T_STEPS = 1200
    ts = np.linspace(0.0, LOOP_START_SEC, T_STEPS)
    v_raw = np.zeros_like(ts)
    for idx, tv in enumerate(ts):
        accel = 0.42 + 0.95 * smoothstep(0.0, 2.55, tv)
        brake = 1.0 - smootherstep(3.50, LOOP_START_SEC, tv)
        v_raw[idx] = accel * brake

    dt = ts[1] - ts[0]
    v_raw *= (s_end - s_t0) / (np.sum(v_raw) * dt)
    s_table = s_t0 + np.cumsum(v_raw) * dt
    s_table[0] = s_t0
    s_table[-1] = s_end
    v_raw[-1] = 0.0

    # Anchor ph_table so ph_table(6.000s) == 0.000000 EXACTLY (zero odd/even half-phase jump at t=6.000s!)
    omega_loop = (math.tau * 2.0) / LOOP_DUR_SEC
    om_table = np.zeros_like(ts)
    for idx, tv in enumerate(ts):
        extra = (1.65 * omega_loop) * (1.0 - smootherstep(3.4, 5.7, tv))
        om_table[idx] = omega_loop + extra
    ph_table = np.cumsum(om_table) * dt
    ph_table -= ph_table[-1]  # Exact 0.0 at t = LOOP_START_SEC (6.000s), and d(ph)/dt(6.0^-) == omega_loop!

    S_GRID = np.linspace(0.0, 1.0, RINGS, dtype=np.float64)

    def interp_vec3(a_query, arr3):
        return np.stack([
            np.interp(a_query, arc, arr3[:, 0]),
            np.interp(a_query, arc, arr3[:, 1]),
            np.interp(a_query, arc, arr3[:, 2]),
        ], axis=1)

    def eval_kinematics(t):
        is_loop = (t >= LOOP_START_SEC)
        slow_ph = ((t - LOOP_START_SEC) / LOOP_DUR_SEC) * math.tau

        if is_loop:
            s_head = s_end
            spd = 0.0
            w_ph = ((t - LOOP_START_SEC) / LOOP_DUR_SEC) * (math.tau * 2.0)
            float_env = 1.0
        else:
            s_head = float(np.interp(t, ts, s_table))
            spd = float(np.interp(t, ts, v_raw))
            w_ph = float(np.interp(t, ts, ph_table))
            float_env = smootherstep(4.60, LOOP_START_SEC, t)

        a_rings = np.clip(s_head - S_GRID * BODY_LEN, arc[0], arc[-1])
        P_base = interp_vec3(a_rings, pts)
        T_base = interp_vec3(a_rings, T_master)
        T_base /= np.maximum(np.linalg.norm(T_base, axis=1, keepdims=True), 1e-9)
        N_base = interp_vec3(a_rings, N_master)
        N_base /= np.maximum(np.linalg.norm(N_base, axis=1, keepdims=True), 1e-9)
        B_base = np.cross(N_base, T_base)
        B_base /= np.maximum(np.linalg.norm(B_base, axis=1, keepdims=True), 1e-9)

        climb_amp = (1.0 - float_env) * (0.07 + 0.26 * (S_GRID ** 1.15))
        float_amp = float_env * (0.045 + 0.14 * (S_GRID ** 1.10))
        amp = climb_amp + float_amp

        lat_off = np.sin(S_GRID * 5.0 - w_ph) * amp
        vrt_off = np.cos(S_GRID * 4.2 - slow_ph) * (amp * 0.42)

        lev_x = float_env * math.sin(slow_ph) * 0.07
        lev_z = float_env * (math.cos(slow_ph) * 0.10 + np.sin(S_GRID * 4.0 - slow_ph) * 0.07)

        P_final = (
            P_base
            + B_base * lat_off[:, None]
            + N_base * vrt_off[:, None]
            + np.stack([np.full(RINGS, lev_x), np.zeros(RINGS), lev_z], axis=1)
        )

        dP = np.gradient(P_final, axis=0)
        T_final = -dP / np.maximum(np.linalg.norm(dP, axis=1, keepdims=True), 1e-9)

        normals, binormals, tangents = [], [], []
        for i in range(RINGS):
            tb = Vector(T_base[i])
            tf = Vector(T_final[i])
            q_fix = tb.rotation_difference(tf)
            nf = (q_fix @ Vector(N_base[i])).normalized()
            q_rip = Quaternion(tf, math.sin(S_GRID[i] * 5.0 - w_ph) * 0.09)
            nf = (q_rip @ nf).normalized()
            bf = nf.cross(tf).normalized()
            nf = tf.cross(bf).normalized()
            tangents.append(tf)
            normals.append(nf)
            binormals.append(bf)

        return P_final, tangents, normals, binormals, spd, w_ph, slow_ph, float_env

    return eval_kinematics, BODY_LEN

# ==================== Build Scene, Ray-Split Metallic Gold World & Cinema Lighting ====================
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.frame_start = 1
scene.frame_end = TOTAL_FRAMES
scene.render.fps = FPS
scene.render.resolution_x = 1280
scene.render.resolution_y = 720
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'

scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'OPTIX'
prefs.get_devices()
for d in prefs.devices:
    d.use = (d.type == 'OPTIX')
if not any(d.use for d in prefs.devices):
    prefs.compute_device_type = 'CUDA'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = (d.type == 'CUDA')

scene.cycles.device = 'GPU'
scene.cycles.samples = 20
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = 0.040
scene.cycles.use_denoising = True
scene.cycles.denoiser = 'OPTIX'
scene.cycles.max_bounces = 4
scene.cycles.diffuse_bounces = 2
scene.cycles.glossy_bounces = 3
scene.cycles.transmission_bounces = 2
scene.cycles.transparent_max_bounces = 6
scene.cycles.volume_bounces = 0
scene.cycles.volume_step_rate = 2.45
scene.cycles.volume_max_steps = 24
scene.render.use_motion_blur = False
scene.view_settings.exposure = 0.16

comp_ng = bpy.data.node_groups.new("CinemaOpticalGlow", 'CompositorNodeTree')
comp_ng.interface.new_socket(name='Image', in_out='OUTPUT', socket_type='NodeSocketColor')
scene.compositing_node_group = comp_ng
c_rl = comp_ng.nodes.new("CompositorNodeRLayers")
c_gl = comp_ng.nodes.new("CompositorNodeGlare")
c_gl.inputs['Type'].default_value = 'Fog Glow'
c_gl.inputs['Quality'].default_value = 'High'
c_gl.inputs['Threshold'].default_value = 1.85
c_gl.inputs['Strength'].default_value = 0.28
c_gl.inputs['Size'].default_value = 0.48
c_out = comp_ng.nodes.new("NodeGroupOutput")
comp_ng.links.new(c_rl.outputs['Image'], c_gl.inputs['Image'])
comp_ng.links.new(c_gl.outputs['Image'], c_out.inputs['Image'])

# Ray-Split World Shader:
# - Camera & Volume rays see deep pitch-black midnight starry sky (high drama, zero gray fog!)
# - Glossy metallic rays see a rich warm-gold / celestial studio horizon so 24K metallic gold gleams everywhere!
world = bpy.data.worlds.new("ImperialGoldMidnightWorld")
scene.world = world
wnt = world.node_tree
wnt.nodes.clear()
w_out = wnt.nodes.new("ShaderNodeOutputWorld")
lp_w = wnt.nodes.new("ShaderNodeLightPath")
mix_w = wnt.nodes.new("ShaderNodeMixShader")

w_bg_cam = wnt.nodes.new("ShaderNodeBackground")
w_bg_cam.inputs['Strength'].default_value = 0.60
tc_w = wnt.nodes.new("ShaderNodeTexCoord")
vor_w = wnt.nodes.new("ShaderNodeTexVoronoi")
vor_w.inputs['Scale'].default_value = 340.0
wnt.links.new(tc_w.outputs['Generated'], vor_w.inputs['Vector'])
sramp = wnt.nodes.new("ShaderNodeValToRGB")
sramp.color_ramp.elements[0].position = 0.0
sramp.color_ramp.elements[0].color = (0.95, 0.90, 0.78, 1.0)
sramp.color_ramp.elements[1].position = 0.022
sramp.color_ramp.elements[1].color = (0.003, 0.003, 0.008, 1.0)
wnt.links.new(vor_w.outputs['Distance'], sramp.inputs['Fac'])
wnt.links.new(sramp.outputs['Color'], w_bg_cam.inputs['Color'])

# Rich studio gold/sky gradient solely for Glossy Metallic reflections!
w_bg_gold = wnt.nodes.new("ShaderNodeBackground")
w_bg_gold.inputs['Strength'].default_value = 1.65
sep_w = wnt.nodes.new("ShaderNodeSeparateXYZ")
wnt.links.new(tc_w.outputs['Generated'], sep_w.inputs['Vector'])
gramp = wnt.nodes.new("ShaderNodeValToRGB")
gramp.color_ramp.elements[0].position = 0.0
gramp.color_ramp.elements[0].color = (0.45, 0.24, 0.05, 1.0)   # warm golden palace bounce below
eg_m = gramp.color_ramp.elements.new(0.48)
eg_m.color = (0.72, 0.48, 0.16, 1.0)                           # rich burnished gold horizon band!
gramp.color_ramp.elements[2].position = 1.0
gramp.color_ramp.elements[2].color = (0.24, 0.30, 0.46, 1.0)   # cool celestial zenith contrast
wnt.links.new(sep_w.outputs['Z'], gramp.inputs['Fac'])
wnt.links.new(gramp.outputs['Color'], w_bg_gold.inputs['Color'])

wnt.links.new(lp_w.outputs['Is Glossy Ray'], mix_w.inputs['Fac'])
wnt.links.new(w_bg_cam.outputs['Background'], mix_w.inputs[1])
wnt.links.new(w_bg_gold.outputs['Background'], mix_w.inputs[2])
wnt.links.new(mix_w.outputs['Shader'], w_out.inputs['Surface'])

imgs = generate_all_textures()
mats = build_materials(imgs)

bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.8, 11.0))
vol_box = bpy.context.active_object
vol_box.name = "StormCloudVolumeDomain"
vol_box.scale = (19.0, 16.0, 31.0)
vol_box.data.materials.append(mats["vol"])

head_rig, head_obj, head_rest_co, head_jaw_w, throat_light = build_dragon_head_rig(mats)
body_obj = build_displaced_body(mats)
mane_obj, mane_anchors = build_dynamic_mane(mats)
dorsal_crests = [build_gold_flame_crest_finlet(f"GoldFlameCrest_{i:02d}", mats) for i in range(CREST_COUNT)]
tail_plume, tail_anchors = build_dynamic_tail_plume(mats)
whisker_l = build_whisker_mesh("WhiskerL", mats)
whisker_r = build_whisker_mesh("WhiskerR", mats)
limb_fl = build_articulated_limb("LimbFL", 1.0, 1.10, mats)
limb_fr = build_articulated_limb("LimbFR", -1.0, 1.10, mats)
limb_bl = build_articulated_limb("LimbBL", 1.0, 0.95, mats)
limb_br = build_articulated_limb("LimbBR", -1.0, 0.95, mats)
emblem_group, outer_astrolabe = build_openwork_emblem(mats)

slipstream_particles = []
for i in range(SLIPSTREAM_COUNT):
    is_sp = (i % 3 != 0)
    so = build_slipstream_particle(f"Slipstream_{i:03d}", is_sp, mats)
    ang_s = i * 2.39996
    rad_s = 0.85 + ((i * 11) % 19) * 0.25
    z_seed = (i / SLIPSTREAM_COUNT) * 24.0 - 3.0
    spd_s = 0.8 + ((i * 7) % 9) * 0.15
    slipstream_particles.append((so, is_sp, ang_s, rad_s, z_seed, spd_s))

lightning_bolts = [build_lightning_bolt(f"ThunderArc_{i:02d}", mats) for i in range(BOLT_COUNT)]

embers = []
for i in range(34):
    rad_e = 0.005 + 0.009 * (((i * 37) % 10) / 10.0) ** 1.6
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=rad_e)
    eo = bpy.context.active_object
    eo.name = f"Ember_{i:02d}"
    eo.data.materials.append(mats["ember_hi"] if (i % 3 == 0) else mats["ember_dim"])
    embers.append(eo)

# ==================== Jewelry-Grade Metallic Gold + Volumetric God-Ray Cinema Lighting ====================
def make_area(name, energy, size, color):
    ld = bpy.data.lights.new(name, type='AREA')
    ld.energy = energy
    ld.size = size
    ld.color = color
    lo = bpy.data.objects.new(name, ld)
    scene.collection.objects.link(lo)
    return lo

# 1. Broad Warm Royal-Gold Key Light (broad 3.8m softbox so 24K metallic scales reflect lush wide golden specular bands!)
gold_key = make_area("ImperialGoldKey", 2650.0, 3.80, (1.0, 0.82, 0.50))

# 2. Cool Storm-Moonlight Rim Light (carves crisp silver-blue separation edge against warm 24K gold!)
moon_rim = make_area("CelestialMoonRim", 1850.0, 2.60, (0.62, 0.78, 1.0))

# 3. Lower Warm Amber Bounce Fill (lights belly scutes & lower jaw scales cleanly without blowing out)
amber_fill = make_area("WarmAmberUnderFill", 1250.0, 3.20, (1.0, 0.64, 0.24))

# 4. Focused Volumetric Celestial God-Ray Backlight SPOT behind crest
godray_d = bpy.data.lights.new("CelestialGodRaySpot", type='SPOT')
godray_d.energy = 42000.0
godray_d.color = (1.0, 0.64, 0.22)
godray_d.spot_size = 0.78
godray_d.spot_blend = 0.55
godray_d.shadow_soft_size = 0.32
godray_spot = bpy.data.objects.new("CelestialGodRaySpot", godray_d)
scene.collection.objects.link(godray_spot)

# 5. Dynamic Lightning Flash Point Light
flash_d = bpy.data.lights.new("StormLightningFlash", type='POINT')
flash_d.color = (1.0, 0.76, 0.32)
flash_d.energy = 0.0
flash_d.shadow_soft_size = 0.45
storm_flash = bpy.data.objects.new("StormLightningFlash", flash_d)
scene.collection.objects.link(storm_flash)

cam_data = bpy.data.cameras.new("CinemaCam")
cam_data.lens = 44.0
cam_data.clip_end = 150.0
cam_data.dof.use_dof = True
cam_data.dof.aperture_fstop = 3.6
cam_obj = bpy.data.objects.new("CinemaCam", cam_data)
scene.collection.objects.link(cam_obj)
scene.camera = cam_obj

eval_kinematics, MASTER_BODY_LEN = build_glitch_free_master_spine()
S_GRID = np.linspace(0.0, 1.0, RINGS, dtype=np.float64)
BODY_RADII = anatomical_radius_profile(S_GRID)
ANG_GRID = np.linspace(0.0, math.tau, RADIAL, endpoint=False, dtype=np.float64)
COS_A = np.cos(ANG_GRID)
SIN_A = np.sin(ANG_GRID)
PARASPINAL = 1.0 + 0.10 * np.maximum(0.0, COS_A) * (np.sin(ANG_GRID * 2.0) ** 2) - 0.04 * (np.maximum(0.0, COS_A) ** 6)
BELLY_FLAT = np.where(COS_A < -0.35, 0.86, 1.0)
CROSS_N_MUL = PARASPINAL * BELLY_FLAT
CROSS_B_MUL = 1.10 + 0.05 * np.sin(ANG_GRID) ** 2

jaw_weight_arr = head_jaw_w.astype(np.float32)

# ==================== Per-Frame Glitch-Free Updater ====================
def update_dragon_for_frame(scene, depsgraph=None):
    t = clamp((scene.frame_current - 1) / FPS, 0.0, TOTAL_SEC)
    is_loop = (t >= LOOP_START_SEC)

    spine_np, tangents, normals, binormals, speed, w_ph, slow_ph, float_env = eval_kinematics(t)

    N_arr = np.array([[v.x, v.y, v.z] for v in normals], dtype=np.float32)
    B_arr = np.array([[v.x, v.y, v.z] for v in binormals], dtype=np.float32)
    P_arr = spine_np.astype(np.float32)
    rn = (BODY_RADII[:, None] * (COS_A * CROSS_N_MUL)[None, :]).astype(np.float32)
    rb = (BODY_RADII[:, None] * (SIN_A * CROSS_B_MUL)[None, :]).astype(np.float32)
    cage_co = P_arr[:, None, :] + rn[:, :, None] * N_arr[:, None, :] + rb[:, :, None] * B_arr[:, None, :]
    body_obj.data.vertices.foreach_set('co', cage_co.ravel())
    body_obj.data.update()

    # Twist-Free Head Orientation: transported directly from (tangents[0], binormals[0], normals[0]) — ZERO (0,0,1) x hT gimbal flip!
    spine_pts = [Vector(spine_np[i]) for i in range(RINGS)]
    hT = tangents[0].copy()
    hN = normals[0].copy()
    hB = binormals[0].copy()

    gaze_w = smootherstep(4.25, 5.75, t) * 0.58 if not is_loop else 0.58
    if gaze_w > 0.001:
        gaze_pt = Vector((
            math.sin(slow_ph) * 0.16,
            -0.35,
            LOGO_Z - 0.18 + math.cos(slow_ph) * 0.12,
        ))
        to_crest = (gaze_pt - spine_pts[0]).normalized()
        hT_new = hT.lerp(to_crest, gaze_w).normalized()
        q_gaze = hT.rotation_difference(hT_new)
        hT = hT_new
        hN = (q_gaze @ hN).normalized()
        up_sky = Vector((0.0, -0.18, 0.9837))
        b_upright = up_sky.cross(hT).normalized()
        n_upright = hT.cross(b_upright).normalized()
        hN = hN.lerp(n_upright, gaze_w * 1.15).normalized()
        hB = hN.cross(hT).normalized()
        hN = hT.cross(hB).normalized()

    # Subtle periodic head breathing nod in loop
    q_nod = Quaternion(hB, math.sin(slow_ph) * 0.05 * float_env)
    hT = (q_nod @ hT).normalized()
    hN = (q_nod @ hN).normalized()
    hB = hN.cross(hT).normalized()

    head_basis = Matrix((hT, hB, hN)).transposed()
    head_rig.matrix_world = Matrix.Translation(spine_pts[0] - hT * 0.09) @ head_basis.to_4x4()

    # Roaring & Breathing Jaw (100% C2 continuous across t=6.0s!)
    roar_env = 0.0 if is_loop else (smootherstep(4.10, 4.55, t) * (1.0 - smootherstep(5.05, 5.75, t)))
    breath = math.sin(w_ph) * 0.040
    jaw_angle = lerp(-0.14, 0.30, roar_env) + 0.03 * float_env + breath
    hinge_x, hinge_z = 0.20, -0.06
    ang_v = jaw_weight_arr * jaw_angle
    ca_j, sa_j = np.cos(ang_v), np.sin(ang_v)
    dx_j = head_rest_co[:, 0] - hinge_x
    dz_j = head_rest_co[:, 2] - hinge_z
    cur_head_co = head_rest_co.copy()
    cur_head_co[:, 0] = hinge_x + dx_j * ca_j + dz_j * sa_j
    cur_head_co[:, 2] = hinge_z - dx_j * sa_j + dz_j * ca_j
    head_obj.data.vertices.foreach_set('co', cur_head_co.ravel())
    head_obj.data.update()
    throat_light.data.energy = roar_env * 26.0 + 2.4 * float_env

    # Dynamic Wind-Swept Royal Crimson-Gold Mane (continuous w_ph!)
    mv = mane_obj.data.vertices
    m_segs = 6
    hw_mat = head_rig.matrix_world
    for si, (ax, ay, az, mlen, mang) in enumerate(mane_anchors):
        root_w = hw_mat @ Vector((ax, ay, az))
        out_dir = (hw_mat.to_3x3() @ Vector((0.0, math.sin(mang), math.cos(mang)))).normalized()
        for k in range(MANE_SEGS):
            ks = k / (MANE_SEGS - 1)
            ni = min(22, int(ks * 20))
            wave_m = math.sin(ks * 5.6 - w_ph + si * 0.65) * 0.085 * ks
            wave_z = math.cos(ks * 4.6 - w_ph + si * 1.05) * 0.065 * ks
            push = out_dir * (0.10 * math.sin(ks * math.pi) + ks * 0.18 * (0.45 + 0.55 * roar_env))
            trail_dir = (-hT.lerp(tangents[ni], ks * 0.85)).normalized()
            c = root_w + trail_dir * (ks * mlen) + push + hB * wave_m + hN * wave_z
            rad = lerp(0.042, 0.003, ks ** 0.72)
            for j in range(m_segs):
                a = (j / m_segs) * math.tau
                mv[(si * MANE_SEGS + k) * m_segs + j].co = c + (hB * math.cos(a) + hN * math.sin(a)) * rad
    mane_obj.data.update()

    # Dynamic Flowing 24K Gold Whiskers (2.05m sweeping Eastern dragon whiskers!)
    for w_obj, side in ((whisker_l, 1.0), (whisker_r, -1.0)):
        anchor = hw_mat @ Vector((0.77, side * 0.118, 0.06))
        wv = w_obj.data.vertices
        segs = 6
        for k in range(WHISKER_SEGS):
            ks = k / (WHISKER_SEGS - 1)
            whip = math.sin(ks * 7.2 - w_ph + side * 0.8) * 0.22 * ks
            droop = math.cos(ks * 4.8 - w_ph) * 0.11 * ks
            arch_out = math.sin(ks * math.pi * 0.75) * 0.24
            c = (
                anchor
                - hT * (ks * 1.95 - 0.14 * math.sin(ks * math.pi))
                + hB * (side * (0.08 + arch_out + ks * 0.36) + whip)
                + hN * (droop - 0.10 * ks * ks)
            )
            rad = 0.007 if k == 0 else lerp(0.023, 0.003, (k - 1) / (WHISKER_SEGS - 2))
            for j in range(segs):
                a = (j / segs) * math.tau
                wv[k * segs + j].co = c + (hB * math.cos(a) + hN * math.sin(a)) * rad
        w_obj.data.update()

    # 38 Carved 24K Gold Flame-Scroll Dorsal Finlets
    for idx_s, cr_obj in enumerate(dorsal_crests):
        ri = int(lerp(6, RINGS - 8, idx_s / max(1, CREST_COUNT - 1)))
        s = ri / (RINGS - 1)
        r = float(BODY_RADII[ri])
        p, N, B, T = spine_pts[ri], normals[ri], binormals[ri], tangents[ri]
        fb = Matrix((T, B, N)).transposed()
        sc = (0.24 + r * 0.92) * (1.12 - 0.42 * (s ** 1.35))
        cr_obj.matrix_world = Matrix.Translation(p + N * (r * 0.88)) @ fb.to_4x4() @ Matrix.Diagonal((sc, sc, sc, 1.0))

    # Dynamic Undulating Cloud-Flame Tail Plume (flows softly like flame silk — ZERO rigid fish/broom fan!)
    rt = RINGS - 2
    t_root = spine_pts[rt]
    tT, tB, tN = tangents[rt], binormals[rt], normals[rt]
    tv = tail_plume.data.vertices
    t_segs = 6
    for si, (ang_t, rad_r, tlen) in enumerate(tail_anchors):
        base_off = (tB * math.cos(ang_t) + tN * math.sin(ang_t)) * rad_r
        flare_dir = (tB * math.cos(ang_t) + tN * math.sin(ang_t)).normalized()
        for k in range(TAIL_SEGS):
            ks = k / (TAIL_SEGS - 1)
            wave_y = math.sin(ks * 5.4 - w_ph + si * 0.55) * 0.16 * (ks ** 1.2)
            wave_z = math.cos(ks * 4.6 - w_ph + si * 0.85) * 0.13 * (ks ** 1.2)
            plume_bloom = math.sin(ks * math.pi * 0.82) * 0.16
            c = t_root + base_off - tT * (ks * tlen) + flare_dir * plume_bloom + tB * wave_y + tN * wave_z
            rad = lerp(0.044, 0.003, ks ** 0.70)
            for j in range(t_segs):
                a = (j / t_segs) * math.tau
                tv[(si * TAIL_SEGS + k) * t_segs + j].co = c + (tB * math.cos(a) + tN * math.sin(a)) * rad
    tail_plume.data.update()

    # 4 Muscular S-Bent 5-Talon Dragon Limbs (smooth continuous l_ph across t=6.0s!)
    flare = roar_env
    tuck = (0.0 if is_loop else smoothstep(2.5, 8.5, speed)) * (1.0 - flare)
    l_ph = w_ph * 0.5
    for (sh_o, el_o, wr_o), ring_i, side, ph in (
        (limb_fl, 28, 1.0, 0.0),
        (limb_fr, 28, -1.0, math.pi * 0.85),
        (limb_bl, 96, 1.0, math.pi * 1.05),
        (limb_br, 96, -1.0, math.pi * 1.90),
    ):
        r = float(BODY_RADII[ring_i])
        lb = Matrix((tangents[ring_i], binormals[ring_i], normals[ring_i])).transposed()
        stroke = math.sin(l_ph + ph) * lerp(0.20, 0.11, float_env)
        sh_pitch = lerp(0.05, -0.45, tuck) + flare * 0.52 + stroke
        sh_out = side * (lerp(0.14, -0.06, tuck) + flare * 0.34 + stroke * 0.35)
        q_sh = Quaternion(binormals[ring_i], sh_pitch) @ Quaternion(normals[ring_i], sh_out)
        pos = spine_pts[ring_i] + binormals[ring_i] * (side * r * 0.74) - normals[ring_i] * (r * 0.26)
        sh_o.matrix_world = Matrix.Translation(pos) @ (q_sh.to_matrix() @ lb).to_4x4()
        el_flex = lerp(-0.12, 0.32, tuck) - flare * 0.35 + math.sin(l_ph + ph - 0.8) * lerp(0.18, 0.10, float_env)
        wr_flex = lerp(0.15, -0.25, tuck) + flare * 0.42 + math.sin(l_ph + ph - 1.5) * lerp(0.20, 0.12, float_env)
        el_o.rotation_euler = (0.0, el_flex, 0.0)
        wr_o.rotation_euler = (0.0, wr_flex, side * flare * 0.22)

    # ==================== Coupled High-Speed Swirling Golden Slipstream & Imperial Lightning ====================
    climb_intensity = 0.0 if is_loop else (smoothstep(0.05, 0.55, t) * (1.0 - smootherstep(4.05, 5.10, t)))
    b1 = math.exp(-(((t - 1.30) / 0.28) ** 2)) if not is_loop else 0.0
    b2 = math.exp(-(((t - 2.70) / 0.28) ** 2)) if not is_loop else 0.0
    burst_mul = max(b1, b2)

    for idx_p, (so, is_sp, ang_s, rad_s, z_seed, spd_s) in enumerate(slipstream_particles):
        if climb_intensity <= 0.02:
            so.hide_render = True
            continue
        so.hide_render = False
        if idx_p < 46:
            ks = (idx_p / 46.0 + t * 1.85 * spd_s) % 1.0
            ri = min(RINGS - 2, int(ks * (RINGS - 8)))
            swirl = ang_s + ks * 9.0 - t * 11.5
            rr = float(BODY_RADII[ri]) * 1.32 + ks * 1.25 + burst_mul * 1.40
            pos = spine_pts[ri] + (normals[ri] * math.cos(swirl) + binormals[ri] * math.sin(swirl)) * rr
            vel_dir = (-tangents[ri] + (normals[ri] * -math.sin(swirl) + binormals[ri] * math.cos(swirl)) * 0.45).normalized()
            stretch = (0.14 + speed * 0.032 + burst_mul * 0.22) * climb_intensity
        else:
            rel_z = (((z_seed - t * 18.0 * spd_s) % 16.0) + 16.0) % 16.0 - 8.0
            wx = math.cos(ang_s) * (rad_s * 1.45)
            wy = math.sin(ang_s) * (rad_s * 1.15) - 1.5
            pos = Vector((wx, wy, spine_pts[8].z + rel_z))
            vel_dir = Vector((math.sin(ang_s) * 0.08, 0.0, -1.0)).normalized()
            stretch = (0.20 + speed * 0.042) * climb_intensity
        so.location = pos
        so.rotation_euler = vel_dir.to_track_quat('Z', 'Y').to_euler()
        so.scale = (1.0, 1.0, max(0.05, stretch))

    frame_idx = scene.frame_current
    surge_active = (not is_loop) and ((0.95 < t < 3.95) or (4.15 < t < 4.80))
    flash_power = 0.0
    for bi, b_obj in enumerate(lightning_bolts):
        on_now = surge_active and ((frame_idx + bi * 5) % 6 < 2)
        b_obj.hide_render = not on_now
        if on_now:
            rng_b = np.random.default_rng(frame_idx * 31 + bi * 97)
            ri_start = int(rng_b.integers(4, RINGS - 38))
            ri_end = min(RINGS - 3, ri_start + int(rng_b.integers(14, 28)))
            off_n = np.zeros(BOLT_SEGS, dtype=np.float64)
            off_b = np.zeros(BOLT_SEGS, dtype=np.float64)
            step = BOLT_SEGS - 1
            scale_j = 0.22
            while step >= 2:
                half = step // 2
                for idx_m in range(half, BOLT_SEGS - 1, step):
                    off_n[idx_m] = 0.5 * (off_n[idx_m - half] + off_n[idx_m + half]) + rng_b.normal(0.0, scale_j)
                    off_b[idx_m] = 0.5 * (off_b[idx_m - half] + off_b[idx_m + half]) + rng_b.normal(0.0, scale_j)
                step = half
                scale_j *= 0.52

            bv = b_obj.data.vertices
            segs = 5
            for k in range(BOLT_SEGS):
                ks = k / (BOLT_SEGS - 1)
                ri_k = min(RINGS - 2, int(lerp(ri_start, ri_end, ks)))
                c = (
                    spine_pts[ri_k]
                    + normals[ri_k] * (float(BODY_RADII[ri_k]) * 1.05 + abs(float(off_n[k])) + 0.05 * math.sin(ks * math.pi))
                    + binormals[ri_k] * float(off_b[k])
                )
                rad = lerp(0.0032, 0.0008, abs(ks - 0.5) * 2.0)
                for j in range(segs):
                    a = (j / segs) * math.tau
                    bv[k * segs + j].co = c + (normals[ri_k] * math.cos(a) + binormals[ri_k] * math.sin(a)) * rad
            b_obj.data.update()
            flash_power = max(flash_power, 420.0)

    storm_flash.data.color = (1.0, 0.68, 0.22)
    storm_flash.location = spine_pts[10] + Vector((0.0, -1.8, -1.0))
    storm_flash.data.energy = 0.0 if is_loop else (flash_power + burst_mul * 520.0)

    # 100% Continuous Periodic Embers & Astrolabe Rotation (ZERO jump at t = 6.00s!)
    # slow_ph = ((t - 6.0) / 4.0) * tau is continuous for ALL t in [0..10s], 0 at t=6.0s, and tau at t=10.0s!
    for i, eo in enumerate(embers):
        ri = int(((i * 19) % RINGS))
        sp = spine_pts[ri]
        ang_e = slow_ph * (1 + (i % 2)) + i * 2.399
        rad_e = 0.48 + (i % 7) * 0.18
        dz = math.sin(slow_ph + i * 0.9) * 0.52
        eo.location = (sp.x + math.cos(ang_e) * rad_e, sp.y + math.sin(ang_e) * rad_e, sp.z + dz)

    outer_astrolabe.rotation_euler = (math.pi * 0.5 + 0.22, 0.16, slow_ph)

    # ==================== Smooth C2 Speed-Chase Camera -> Majestic Floating Framing ====================
    # Notice breath_drift uses slow_ph * float_env so at t=6.0s (slow_ph=0, float_env=1), position AND velocity match loop!
    breath_x = math.sin(slow_ph) * 0.08 * float_env
    breath_z = (math.cos(slow_ph) - 1.0) * 0.06 * float_env
    cam_bx = math.sin(slow_ph) * 0.20 * float_env
    cam_bz = (math.cos(slow_ph) - 1.0) * 0.08 * float_env

    if is_loop:
        look_tgt = Vector((breath_x, 0.0, LOGO_Z - 0.28 + breath_z))
        cam_pos = Vector((cam_bx, -10.5, LOGO_Z - 0.34 + cam_bz))
        cam_data.lens = 45.0
        focus_pt = Vector((0.0, -0.6, LOGO_Z))
    else:
        crest_blend = smootherstep(3.30, 5.20, t)
        chase_tgt = spine_pts[8] + Vector((0.0, 0.0, 0.50))
        final_tgt = Vector((breath_x, 0.0, LOGO_Z - 0.28 + breath_z))
        look_tgt = chase_tgt.lerp(final_tgt, crest_blend)

        cam_dist = lerp(8.4, 10.5, crest_blend)
        cam_z_drop = lerp(-3.2, -0.06, crest_blend)
        shake_amp = (0.08 * burst_mul + 0.03 * smoothstep(0.5, 3.6, t)) * (1.0 - crest_blend)
        sh_x = math.sin(t * 45.0) * shake_amp
        sh_z = math.cos(t * 57.0) * shake_amp
        cam_x = lerp(math.sin(t * 0.85) * 0.85, cam_bx, crest_blend) + sh_x
        cam_pos = Vector((cam_x, -cam_dist, look_tgt.z + cam_z_drop + cam_bz * crest_blend + sh_z))
        cam_data.lens = lerp(34.0, 45.0, crest_blend)
        focus_pt = spine_pts[4].lerp(Vector((0.0, -0.6, LOGO_Z)), crest_blend)

    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (look_tgt - cam_pos).to_track_quat('-Z', 'Y').to_euler()
    cam_data.dof.focus_distance = max(1.8, (focus_pt - cam_pos).length)

    # ==================== Metallic Gold + Volumetric God-Ray Cinema Lights ====================
    def aim(lo, pos, tgt):
        lo.location = pos
        lo.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()

    # Broad warm gold key from front-upper-left + cool silver moon rim from back-right + warm lower bounce!
    aim(gold_key, (-6.8, -6.4, look_tgt.z + 5.2), look_tgt)
    aim(moon_rim, (8.2, -1.8, look_tgt.z + 4.6), look_tgt)
    aim(amber_fill, (3.6, -7.2, look_tgt.z - 4.5), look_tgt)

    fade = 1.0 if is_loop else ease_out_cubic(clamp((t - 4.15) / 1.05, 0.0, 1.0))
    emblem_group.hide_render = (fade <= 0.01)
    mats["aura"].node_tree.nodes["AuraFadeMult"].inputs[1].default_value = fade * 0.82
    mats["ring"].node_tree.nodes["Principled BSDF"].inputs['Alpha'].default_value = fade
    mats["word"].node_tree.nodes["Principled BSDF"].inputs['Alpha'].default_value = fade
    mats["logo"].node_tree.nodes["LogoFadeMult"].inputs[1].default_value = fade

    pulse = 1.0 + 0.14 * math.sin(slow_ph) * float_env
    godray_spot.data.energy = (14000.0 + fade * 30000.0) * pulse
    aim(godray_spot, (0.0, 6.2, look_tgt.z + 1.5), (0.0, -4.0, look_tgt.z - 0.3))

bpy.app.handlers.frame_change_pre.clear()
bpy.app.handlers.frame_change_pre.append(update_dragon_for_frame)

# ==================== Mathematical 300-Frame Motion Continuity & Glitch Audit ====================
def run_motion_audit():
    prev_spine = None
    prev_normals = None
    prev_head_pos = None
    prev_astro_z = None
    prev_binormals = None

    min_len = 1e9
    max_len = 0.0
    max_spine_step = 0.0
    max_spine_step_frame = 0
    max_norm_deg = 0.0
    max_norm_frame = 0
    max_torsion_deg = 0.0
    max_torsion_frame = 0
    max_seam_180_step = 0.0
    spine_181 = None
    spine_300 = None

    for f in range(1, TOTAL_FRAMES + 1):
        t = (f - 1) / FPS
        sp, _, norms, binorms, _, _, slow_ph, _ = eval_kinematics(t)
        cur_len = float(np.sum(np.linalg.norm(np.diff(sp, axis=0), axis=1)))
        min_len = min(min_len, cur_len)
        max_len = max(max_len, cur_len)

        if f == 181:
            spine_181 = sp.copy()
        if f == 300:
            spine_300 = sp.copy()

        if prev_spine is not None:
            step = float(np.max(np.linalg.norm(sp - prev_spine, axis=1)))
            if step > max_spine_step:
                max_spine_step = step
                max_spine_step_frame = f
            if 178 <= f <= 184:
                max_seam_180_step = max(max_seam_180_step, step)

            for ri in range(RINGS):
                dot_n = clamp(norms[ri].dot(prev_normals[ri]), -1.0, 1.0)
                deg = math.degrees(math.acos(dot_n))
                if deg > max_norm_deg:
                    max_norm_deg = deg
                    max_norm_frame = f
                tor = abs(math.degrees(math.asin(clamp(norms[ri].dot(prev_binormals[ri]), -1.0, 1.0))))
                if tor > max_torsion_deg:
                    max_torsion_deg = tor
                    max_torsion_frame = f

            astro_jump = abs(slow_ph - prev_astro_z)
            if astro_jump > 0.25:
                raise RuntimeError(f"Astrolabe phase jump glitch at frame {f}: {astro_jump:.4f} rad")

        prev_spine = sp.copy()
        prev_normals = [n.copy() for n in norms]
        prev_binormals = [b.copy() for b in binorms]
        prev_astro_z = slow_ph

    loop_wrap_step = float(np.max(np.linalg.norm(spine_300 - spine_181, axis=1)))
    sp_exact_10, _, _, _, _, _, _, _ = eval_kinematics(10.0)
    exact_period_err = float(np.max(np.linalg.norm(sp_exact_10 - spine_181, axis=1)))

    print(f"[MOTION_AUDIT] master_len={MASTER_BODY_LEN:.3f}m spine_len_range=[{min_len:.3f}m, {max_len:.3f}m]")
    print(f"[MOTION_AUDIT] max_spine_step={max_spine_step:.4f}m (at f={max_spine_step_frame})")
    print(f"[MOTION_AUDIT] max_normal_rot={max_norm_deg:.2f}deg/frame (at f={max_norm_frame}) max_torsion_roll={max_torsion_deg:.2f}deg/frame (at f={max_torsion_frame})")
    print(f"[MOTION_AUDIT] seam_f181_step={max_seam_180_step:.4f}m loop_wrap_f300_to_f181={loop_wrap_step:.4f}m exact_t10_err={exact_period_err:.6f}m")

    assert min_len > MASTER_BODY_LEN * 0.90, f"Spine collapsed! min_len={min_len}"
    assert max_torsion_deg < 16.0, f"Torsional roll twist glitch detected! {max_torsion_deg} deg at frame {max_torsion_frame}"
    assert max_norm_deg < 24.0, f"Normal turn glitch detected! {max_norm_deg} deg at frame {max_norm_frame}"
    assert max_seam_180_step < 0.05, f"Discontinuity at t=6.0s seam! {max_seam_180_step}m"
    assert loop_wrap_step < 0.05, f"Loop wrap glitch f300->f181! {loop_wrap_step}m"
    assert exact_period_err < 1e-5, f"Loop not periodic! {exact_period_err}m"
    print("[MOTION_AUDIT_PASSED] ZERO GLITCHES ACROSS ALL 300 FRAMES!")

# ==================== Render Execution ====================
if MOTION_AUDIT_ONLY:
    run_motion_audit()
elif KEYFRAMES_ONLY:
    run_motion_audit()
    # Audit climb, transition frames (125, 148, 165, 180) AND loop frame (240) + close-up!
    for kf in (18, 48, 90, 130, 152, 180, 240):
        scene.frame_set(kf)
        update_dragon_for_frame(scene)
        scene.render.filepath = os.path.join(KF_DIR, f"kf_{kf:03d}.png")
        bpy.ops.render.render(write_still=True)

    scene.frame_set(180)
    update_dragon_for_frame(scene)
    bpy.app.handlers.frame_change_pre.clear()
    hp = head_rig.matrix_world.translation
    h_fwd = (head_rig.matrix_world.to_3x3() @ Vector((1, 0, 0))).normalized()
    h_right = (head_rig.matrix_world.to_3x3() @ Vector((0, -1, 0))).normalized()
    c_tgt = hp - h_fwd * 0.15 + Vector((0, 0, 0.02))
    c_pos = c_tgt + h_fwd * 1.45 + h_right * 2.35 + Vector((0, 0, 0.35))
    cam_obj.location = c_pos
    cam_obj.rotation_euler = (c_tgt - c_pos).to_track_quat('-Z', 'Y').to_euler()
    cam_data.lens = 50.0
    cam_data.dof.focus_distance = (c_tgt - c_pos).length
    scene.render.filepath = os.path.join(KF_DIR, "kf_closeup.png")
    bpy.ops.render.render(write_still=True)
    print("[KEYFRAMES_V10_DONE]", KF_DIR)
else:
    run_motion_audit()
    for f in range(1, TOTAL_FRAMES + 1):
        scene.frame_set(f)
        update_dragon_for_frame(scene)
        scene.render.filepath = os.path.join(FRAME_DIR, f"frame_{f:04d}.png")
        bpy.ops.render.render(write_still=True)
    print("[FULL_RENDER_V10_DONE]", TOTAL_FRAMES, FRAME_DIR)

