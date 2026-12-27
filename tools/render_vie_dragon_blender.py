"""
Authentic Vietnamese Golden Dragon (Rong Vang Viet Nam — Truyen Thong Uon Khuc Van May Lua)
+ Overhauled 3D Volumetric Cloud, Forked Golden Lightning & Dragon-Qi Vortex VFX
for Blender 5.3.1 (Cycles OPTIX) — v11

Modeled directly after traditional Vietnamese Dragon sculpture & the user's 2 3D references:
  1. AUTHENTIC VIETNAMESE DRAGON HEAD (Dau Rong Viet Nam):
     - Forward-sweeping double-S undulating 24K golden whiskers (Rau rong vuon dai ve phia truoc & sang hai ben)!
     - Sculpted upturned nasal flame-crest (Mao lua dau mui), flaring 3-tier flame eyebrow ridges (May lua),
       4 curved ivory-gold canine tusks, jaw-articulated 9-blade sculpted chin beard (Rau cam),
       28 thick sculpted radiating flame-scroll mane blades (Bom lua ban day xoe quat — NO wire bristles!),
       and noble swept-back golden horns.
  2. LITHE MULTI-BEND SINUOUS VIETNAMESE S-COIL BODY (Than Rong Thon Uon Luon Nhieu Khuc Chu S):
     - Slender athletic dragon proportions (radius 0.21m -> 0.032m, 16.0m length) undulating in bold multi-arch
       sinusoidal S-bends during both the vertical skyward ascent AND the Floating Guardian S-Coil!
     - Dense, finely-crafted overlapping rounded-arch 24K gold scales (148x28) + distinct curved ribbed gilded
       ventral belly plates (Vay bung phan dot ro net) delineating every S-arch.
     - Continuous 72-blade serrated golden flame-tooth dorsal ridge (Ky lung rang cua lua chay suot song lung).
     - Broad 9-lobed sculpted Flame/Bodhi-Leaf Tail Fin (Duoi rong xoe canh quat van may lua 9 thuy).
     - 4 proud outreaching S-bent dragon legs emerging from the S-bends with curved shoulder/elbow flame-wings
       and large splayed 5-talon eagle-dragon claws!
  3. OVERHAULED 4-LAYER CELESTIAL & STORM VFX:
     - 16 localized 3D billowing volumetric cumulus cloud-banks (`Principled Volume` ellipsoids with 3D Noise +
       spherical edge falloff) rushing past camera & lighting up internally as the dragon punches through them,
       keeping outer midnight sky crisp deep obsidian (faster render + 5x higher contrast!).
     - Focused central 3D volumetric golden god-ray halo behind the VIE CLIENT emblem + golden dragon-breath mist.
     - 5 true forked/branching 3D fractal golden lightning trees (main trunk + 2 forked sub-branches each).
     - 160 swirling double-helix Dragon-Qi golden/crimson ember & wind-spark particles active in BOTH climb
       (violent vortex slipstream) AND floating guardian loop (living rising sacred fireflies & aura!).
  4. 100% MATHEMATICALLY GLITCH-FREE 300-FRAME KINEMATICS (`run_motion_audit()`).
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
TEX_DIR = os.path.join(TMP_ROOT, "textures_v13")
KF_DIR = os.path.join(TMP_ROOT, "keyframes_v13")
FRAME_DIR = os.path.join(TMP_ROOT, "frames")
for d in (TEX_DIR, KF_DIR, FRAME_DIR):
    os.makedirs(d, exist_ok=True)

FPS = 30
INTRO_FRAMES = 180   # 0.00s .. 6.00s
LOOP_FRAMES = 120    # 6.00s .. 10.00s (4.00s seamless periodic floating guardian loop!)
TOTAL_FRAMES = INTRO_FRAMES + LOOP_FRAMES
LOOP_START_SEC = INTRO_FRAMES / FPS        # 6.00s
LOOP_DUR_SEC = LOOP_FRAMES / FPS           # 4.00s
TOTAL_SEC = TOTAL_FRAMES / FPS             # 10.00s

TOP_Z = 19.5
LOGO_Z = TOP_Z + 0.35

RINGS = 210
RADIAL = 36
CREST_COUNT = 72       # Continuous rhythmic serrated flame-tooth dorsal spine ridge!
WHISKER_SEGS = 28
MANE_BLADES = 28       # Thick sculpted radiating flame-scroll mane blades (NO wire bristles!)
MANE_SEGS = 9
BEARD_BLADES = 9       # Jaw-articulated sculpted Vietnamese chin beard
BEARD_SEGS = 7
TAIL_LOBES = 9         # Broad flared 9-lobed flame/leaf tail fin!
TAIL_SEGS = 10
BOLT_COUNT = 5         # Forked branching golden lightning trees (trunk + 2 branches = 3 tubes each)
BOLT_SEGS = 25
QI_PARTICLE_COUNT = 150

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
    """
    Lithe, athletic Vietnamese Dragon proportions (like VIET NAM DRAGON & temple balustrade sculptures):
    slender sinuous S-bending torso (radius ~0.21m at chest -> 0.155m mid-body -> 0.032m at tail base)
    so multi-bend S-coils read clearly with zero fat sausage look!
    """
    tail_t = np.maximum(0.0, s_arr - 0.70) / 0.30
    base = np.where(
        s_arr < 0.70,
        0.205 - 0.055 * (s_arr / 0.70),
        0.150 * (1.0 - (tail_t ** 1.15)) + 0.030,
    )
    pectoral = 0.034 * np.exp(-(((s_arr - 0.16) / 0.08) ** 2))
    pelvic = 0.024 * np.exp(-(((s_arr - 0.56) / 0.07) ** 2))
    neck_flare = 0.032 * np.exp(-((s_arr / 0.04) ** 2))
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

# ==================== Vie Imperial Crimson Scales + Antique 24K Gold Ventral Belly Plates ====================
def generate_all_textures():
    """
    Authentic Vietnamese Red-and-Gold Dragon Armor matching `vie-logo.png`:
      - Dorsal & Flank Scales (146 x 26): Deep Imperial Cinnabar / Crimson carved dragon scales with dark oxblood
        crevices, longitudinal keratin micro-grain, satin non-plastic roughness (0.36..0.56), and ultra-fine
        weathered antique-gold outer rim highlights.
      - Ventral Belly Scutes (`vay bung phan dot`): Forged Antique 24K Imperial Gold segmented belly plates running
        cleanly along the throat, chest, and underbelly (matching `vie-logo.png` 1:1).
    """
    W, H = 2048, 512
    u = np.linspace(0.0, 1.0, W, endpoint=False)[None, :]
    v = np.linspace(0.0, 1.0, H, endpoint=False)[:, None]

    d_spine = np.minimum(v, 1.0 - v)
    d_belly = np.abs(v - 0.5)

    rng = np.random.default_rng(2026)
    g_raw = rng.standard_normal((H, W)).astype(np.float32)
    # Directional longitudinal scale keratin/artisan striation grain (breaks up specular so zero plastic sheen!)
    brushed = (
        0.28 * g_raw
        + 0.24 * np.roll(g_raw, 1, 1)
        + 0.24 * np.roll(g_raw, -1, 1)
        + 0.12 * np.roll(g_raw, 2, 1)
        + 0.12 * np.roll(g_raw, -2, 1)
    )
    striation = 0.5 + 0.5 * np.sin(v * 680.0 + brushed * 1.8)
    micro_grain = np.clip(0.5 + 0.24 * brushed + 0.10 * (striation - 0.5), 0.0, 1.0)

    uw = u + 0.0018 * np.sin(u * 44.0 + v * 16.0)
    vw = v + 0.0024 * np.cos(u * 36.0 - v * 18.0)

    # --- ZONE 1: Sculpted Imperial Crimson Dorsal Ridge Armor ---
    du = (uw * 86.0) % 1.0
    d_row = np.floor(uw * 86.0)
    dv = (vw * 16.0 + 0.5 * (d_row % 2.0)) % 1.0 - 0.5
    hex_dist = np.maximum(np.abs(dv) * 1.6 + du * 0.34, du)
    dorsal_plate = np.clip((0.96 - hex_dist) / 0.14, 0.0, 1.0) ** 0.52
    dorsal_keel = np.exp(-((dv / 0.11) ** 2)) * dorsal_plate * 0.30
    dorsal_h = np.clip(0.10 + 0.66 * dorsal_plate + dorsal_keel + (micro_grain - 0.5) * 0.06, 0.0, 1.0)

    # --- ZONE 2: Fine Dense Overlapping Semi-Circular Vietnamese Crimson Dragon Scales (146 x 26) ---
    N_U = 146.0
    N_V = 26.0
    best_h = np.zeros((H, W), dtype=np.float32)
    best_rim = np.zeros((H, W), dtype=np.float32)
    best_ao = np.zeros((H, W), dtype=np.float32)

    su_full = uw * N_U
    sv_full = vw * N_V
    base_col = np.floor(su_full)

    for dc in (-1.0, 0.0, 1.0):
        col = base_col + dc
        local_u = su_full - col
        row_shift = 0.5 * np.mod(col, 2.0)
        sv_s = sv_full + row_shift
        local_v = (sv_s - np.floor(sv_s)) - 0.5

        arch_len = 1.15 * np.sqrt(np.maximum(0.0, 1.0 - (local_v / 0.53) ** 2))
        inside = (local_u >= -0.14) & (local_u <= arch_len)
        edge_d = np.where(inside, arch_len - local_u, -1.0)

        shingle_tilt = np.clip((local_u + 0.10) / 1.15, 0.0, 1.0)
        bevel = np.clip(edge_d / 0.15, 0.0, 1.0) ** 0.50
        double_rim = np.exp(-(((edge_d - 0.10) / 0.036) ** 2)) * inside
        center_rib = np.exp(-((local_v / 0.13) ** 2)) * np.clip(edge_d / 0.25, 0.0, 1.0) * 0.15

        h_cand = np.where(
            inside,
            0.14 + 0.64 * bevel * (0.45 + 0.55 * shingle_tilt) + 0.14 * double_rim + center_rib,
            0.0,
        ).astype(np.float32)

        take = h_cand > best_h
        best_h = np.where(take, h_cand, best_h)
        best_rim = np.where(take, double_rim.astype(np.float32), best_rim)
        best_ao = np.where(take, (bevel * (0.32 + 0.68 * shingle_tilt)).astype(np.float32), best_ao)

    flank_h = np.clip(best_h + (micro_grain - 0.5) * 0.06, 0.0, 1.0)

    # --- ZONE 3: Distinct Curved Golden Vietnamese Ventral Belly Plates (`Vay Bung Vang Phan Dot`) ---
    bu = (uw * 74.0) % 1.0
    b_arch = (bu + 0.22 * (1.0 - np.cos(np.clip(d_belly / 0.195, 0.0, 1.0) * math.pi * 0.5))) % 1.0
    b_plate = np.clip((0.92 - b_arch) / 0.14, 0.0, 1.0) ** 0.46 * np.clip(b_arch / 0.085, 0.0, 1.0)
    seam_ridge = 0.26 * np.exp(-(((d_belly - 0.184) / 0.014) ** 2))
    belly_h = np.clip(0.16 + 0.72 * b_plate + seam_ridge + (micro_grain - 0.5) * 0.05, 0.0, 1.0)

    w_dorsal = np.clip(1.0 - np.maximum(0.0, d_spine - 0.065) / 0.040, 0.0, 1.0)
    w_belly = np.clip(1.0 - np.maximum(0.0, d_belly - 0.178) / 0.028, 0.0, 1.0)
    w_flank = np.clip(1.0 - w_dorsal - w_belly, 0.0, 1.0)

    total_h = dorsal_h * w_dorsal + flank_h * w_flank + belly_h * w_belly

    # Authentic Vie Crimson Dragon Scales + Antique 24K Gold Belly Scutes
    c_oxblood_ao   = np.array([0.016, 0.002, 0.003])   # deep obsidian-crimson scale shadow crevice
    c_dark_crimson = np.array([0.235, 0.011, 0.015])   # rich ruby-lacquer base of scale
    c_vie_crimson  = np.array([0.595, 0.030, 0.032])   # deep Vietnamese imperial cinnabar red
    c_carmine_tip  = np.array([0.785, 0.068, 0.048])   # warm lit scale crown
    c_gilt_edge    = np.array([0.840, 0.495, 0.105])   # subtle antique-gold rim filigree on dorsal/flank crests

    c_bronze_ao    = np.array([0.052, 0.020, 0.004])   # deep antique bronze belly seam
    c_antique_gold = np.array([0.740, 0.425, 0.062])   # forged 24K antique gold base
    c_imperial_gld = np.array([0.965, 0.695, 0.175])   # burnished royal gold belly highlight

    ao_f = np.clip((best_ao - 0.12) / 0.74, 0.0, 1.0)[..., None]
    crown_f = np.clip((flank_h - 0.56) / 0.34, 0.0, 1.0)[..., None]
    gilt_rim_f = np.clip(best_rim * 0.32 * np.clip((flank_h - 0.68) / 0.24, 0.0, 1.0), 0.0, 0.26)[..., None]

    scale_red = c_dark_crimson * (1.0 - ao_f * 0.75) + c_vie_crimson * (ao_f * 0.75)
    scale_red = scale_red * (1.0 - crown_f * 0.55) + c_carmine_tip * (crown_f * 0.55)
    flank_rgb = c_oxblood_ao * (1.0 - ao_f) + scale_red * ao_f
    flank_rgb = flank_rgb * (1.0 - gilt_rim_f) + c_gilt_edge * gilt_rim_f

    td = np.clip((dorsal_h - 0.10) / 0.78, 0.0, 1.0)[..., None]
    td_gold = np.clip((dorsal_h - 0.74) / 0.22, 0.0, 1.0)[..., None] * 0.38
    dorsal_rgb = c_oxblood_ao * (1.0 - td) + (c_dark_crimson * 0.35 + c_vie_crimson * 0.65) * td
    dorsal_rgb = dorsal_rgb * (1.0 - td_gold) + c_gilt_edge * td_gold

    tb = np.clip((belly_h - 0.15) / 0.74, 0.0, 1.0)[..., None]
    belly_rgb = c_bronze_ao * (1.0 - tb) + (c_antique_gold * 0.42 + c_imperial_gld * 0.58) * tb

    rgb = dorsal_rgb * w_dorsal[..., None] + flank_rgb * w_flank[..., None] + belly_rgb * w_belly[..., None]
    rgb = np.clip(rgb * (0.86 + 0.26 * micro_grain)[..., None], 0.0, 1.0)

    # CRITICAL ANTI-PLASTIC PBR MAPS:
    # Red scales are non-metallic carved horn/lacquer (metal ~0.03, satin rough 0.36..0.54) so red stays deep crimson!
    # Belly scutes & ultra-fine gilded scale rims are real brushed antique gold (metal ~0.88, rough 0.28..0.40)!
    belly_plate_mask = np.clip((belly_h - 0.24) / 0.18, 0.0, 1.0) * w_belly
    red_scale_mask = np.clip((total_h - 0.22) / 0.18, 0.0, 1.0) * (1.0 - w_belly)
    gilt_metal = (gilt_rim_f[..., 0] * w_flank + td_gold[..., 0] * w_dorsal) * 1.45

    metal = np.clip(0.03 * red_scale_mask + 0.88 * belly_plate_mask + gilt_metal, 0.0, 0.92)

    rough_red_face = 0.37 + 0.16 * (1.0 - micro_grain)
    rough_gold_face = 0.28 + 0.11 * (1.0 - micro_grain)
    rough = (
        0.74 * (1.0 - np.clip(red_scale_mask + belly_plate_mask, 0.0, 1.0))
        + rough_red_face * red_scale_mask
        + rough_gold_face * belly_plate_mask
    )
    rough = np.clip(rough, 0.27, 0.78)

    disp_env = np.minimum(np.clip(u / 0.022, 0.0, 1.0), np.clip((1.0 - u) / 0.050, 0.20, 1.0))
    disp_h = total_h * disp_env

    ones = np.ones((H, W, 1), dtype=np.float32)
    img_a = save_image_rgba(os.path.join(TEX_DIR, "vn_crimson_gold_albedo.png"), np.concatenate([rgb, ones], axis=2), 'sRGB')
    img_h = save_image_rgba(os.path.join(TEX_DIR, "vn_crimson_gold_disp.png"), np.concatenate([disp_h[..., None]] * 3 + [ones], axis=2), 'Non-Color')
    img_r = save_image_rgba(os.path.join(TEX_DIR, "vn_crimson_gold_rough.png"), np.concatenate([rough[..., None]] * 3 + [ones], axis=2), 'Non-Color')
    img_m = save_image_rgba(os.path.join(TEX_DIR, "vn_crimson_gold_metal.png"), np.concatenate([metal[..., None]] * 3 + [ones], axis=2), 'Non-Color')

    EW = 256
    ey, ex = np.mgrid[0:EW, 0:EW]
    nx = (ex / (EW - 1.0)) * 2.0 - 1.0
    ny = (ey / (EW - 1.0)) * 2.0 - 1.0
    rr = np.sqrt(nx * nx + ny * ny)
    ang = np.arctan2(ny, nx)
    fibers = 0.5 + 0.5 * np.sin(ang * 40.0 + np.sin(rr * 16.0) * 1.3)
    iris_inner = np.array([1.00, 0.88, 0.36])[None, None, :] * np.clip(1.0 - np.abs(rr - 0.28) / 0.24, 0.0, 1.0)[..., None]
    iris_outer = np.array([0.96, 0.42, 0.04])[None, None, :] * (0.52 + 0.48 * fibers[..., None])
    eye_rgb = (iris_outer + iris_inner * 0.85) * np.clip((0.88 - rr) / 0.22, 0.0, 1.0)[..., None]
    slit_half_w = 0.085 * np.clip(1.0 - (ny / 0.76) ** 2, 0.0, 1.0) ** 0.75
    eye_rgb *= np.clip((np.abs(nx) - slit_half_w) / 0.032, 0.0, 1.0)[..., None]
    img_eye = save_image_rgba(
        os.path.join(TEX_DIR, "vn_imperial_eye.png"),
        np.concatenate([eye_rgb, np.ones((EW, EW, 1), dtype=np.float32)], axis=2),
        'sRGB',
    )
    return img_a, img_h, img_r, img_m, img_eye

# ==================== Vie Imperial Crimson & Forged Antique 24K Gold PBR Shaders ====================
def build_materials(imgs):
    img_a, img_h, img_r, img_m, img_eye = imgs

    # 1. Crimson Dragon Scale Armor + Antique 24K Gold Ventral Belly
    mat_body = bpy.data.materials.new("VnCrimsonGoldScales")
    nt = mat_body.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Coat Weight'].default_value = 0.0
    bsdf.inputs['Specular IOR Level'].default_value = 0.42
    bsdf.inputs['Specular Tint'].default_value = (1.0, 0.62, 0.44, 1.0)
    bsdf.inputs['Subsurface Weight'].default_value = 0.035
    bsdf.inputs['Subsurface Radius'].default_value = (0.24, 0.025, 0.018)
    bsdf.inputs['Anisotropic'].default_value = 0.34
    bsdf.inputs['Anisotropic Rotation'].default_value = 0.25

    tc = nt.nodes.new("ShaderNodeTexCoord")
    def btex(im):
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = im
        nt.links.new(tc.outputs['UV'], tn.inputs['Vector'])
        return tn

    ta, tm, tr, th = btex(img_a), btex(img_m), btex(img_r), btex(img_h)
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs['Strength'].default_value = 0.74
    bump.inputs['Distance'].default_value = 0.020
    nt.links.new(th.outputs['Color'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    nt.links.new(ta.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(tm.outputs['Color'], bsdf.inputs['Metallic'])
    nt.links.new(tr.outputs['Color'], bsdf.inputs['Roughness'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 2. Carved Imperial Crimson Dragon Skull with Subtle Gilded Bony Crests (ZERO peach plastic!)
    mat_head = bpy.data.materials.new("VnImperialCrimsonHead")
    nt = mat_head.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Coat Weight'].default_value = 0.0
    bsdf.inputs['Specular IOR Level'].default_value = 0.40
    bsdf.inputs['Specular Tint'].default_value = (1.0, 0.60, 0.42, 1.0)
    bsdf.inputs['Subsurface Weight'].default_value = 0.03
    bsdf.inputs['Subsurface Radius'].default_value = (0.22, 0.025, 0.018)
    bsdf.inputs['Anisotropic'].default_value = 0.28

    attr = nt.nodes.new("ShaderNodeAttribute")
    attr.attribute_name = "HeadZones"
    sep_z = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(attr.outputs['Color'], sep_z.inputs['Color'])

    tc_h = nt.nodes.new("ShaderNodeTexCoord")
    vor_s = nt.nodes.new("ShaderNodeTexVoronoi")
    vor_s.feature = 'DISTANCE_TO_EDGE'
    vor_s.inputs['Scale'].default_value = 64.0
    nt.links.new(tc_h.outputs['Object'], vor_s.inputs['Vector'])

    noise_g = nt.nodes.new("ShaderNodeTexNoise")
    noise_g.inputs['Scale'].default_value = 155.0
    noise_g.inputs['Detail'].default_value = 8.0
    noise_g.inputs['Roughness'].default_value = 0.72
    nt.links.new(tc_h.outputs['Object'], noise_g.inputs['Vector'])

    ramp_sc = nt.nodes.new("ShaderNodeValToRGB")
    ramp_sc.color_ramp.elements[0].position = 0.00
    ramp_sc.color_ramp.elements[0].color = (0.36, 0.36, 0.36, 1.0)
    ramp_sc.color_ramp.elements[1].position = 0.16
    ramp_sc.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(vor_s.outputs['Distance'], ramp_sc.inputs['Fac'])

    mul_cav = nt.nodes.new("ShaderNodeMath")
    mul_cav.operation = 'MULTIPLY'
    nt.links.new(sep_z.outputs['Blue'], mul_cav.inputs[0])
    nt.links.new(ramp_sc.outputs['Color'], mul_cav.inputs[1])

    ramp_red = nt.nodes.new("ShaderNodeValToRGB")
    ramp_red.color_ramp.elements[0].position = 0.10
    ramp_red.color_ramp.elements[0].color = (0.022, 0.002, 0.003, 1.0)
    e_mid = ramp_red.color_ramp.elements.new(0.42)
    e_mid.color = (0.280, 0.014, 0.018, 1.0)
    e_hi = ramp_red.color_ramp.elements.new(0.76)
    e_hi.color = (0.610, 0.032, 0.034, 1.0)
    ramp_red.color_ramp.elements[3].position = 0.98
    ramp_red.color_ramp.elements[3].color = (0.780, 0.064, 0.048, 1.0)
    nt.links.new(mul_cav.outputs['Value'], ramp_red.inputs['Fac'])

    geom = nt.nodes.new("ShaderNodeNewGeometry")
    # Subtle weathered antique-gold gilding strictly on sharp cranial ridges & snout crests
    ramp_gilt = nt.nodes.new("ShaderNodeValToRGB")
    ramp_gilt.color_ramp.elements[0].position = 0.545
    ramp_gilt.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp_gilt.color_ramp.elements[1].position = 0.615
    ramp_gilt.color_ramp.elements[1].color = (0.34, 0.34, 0.34, 1.0)
    nt.links.new(geom.outputs['Pointiness'], ramp_gilt.inputs['Fac'])

    mix_gilt = nt.nodes.new("ShaderNodeMix")
    mix_gilt.data_type = 'RGBA'
    mix_gilt.inputs['B'].default_value = (0.86, 0.54, 0.12, 1.0)
    nt.links.new(ramp_gilt.outputs['Color'], mix_gilt.inputs['Factor'])
    nt.links.new(ramp_red.outputs['Color'], mix_gilt.inputs['A'])

    mix_mouth = nt.nodes.new("ShaderNodeMix")
    mix_mouth.data_type = 'RGBA'
    mix_mouth.inputs['B'].default_value = (0.14, 0.008, 0.010, 1.0)
    nt.links.new(sep_z.outputs['Green'], mix_mouth.inputs['Factor'])
    nt.links.new(mix_gilt.outputs['Result'], mix_mouth.inputs['A'])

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
    mix_tooth.inputs['B'].default_value = (0.90, 0.80, 0.58, 1.0)
    nt.links.new(fang_fac.outputs['Value'], mix_tooth.inputs['Factor'])
    nt.links.new(mix_mouth.outputs['Result'], mix_tooth.inputs['A'])
    nt.links.new(mix_tooth.outputs['Result'], bsdf.inputs['Base Color'])

    # Metallic only on subtle gilded cranial crests; skull hide & teeth stay non-metallic organic!
    non_skull = nt.nodes.new("ShaderNodeMath")
    non_skull.operation = 'MAXIMUM'
    nt.links.new(fang_fac.outputs['Value'], non_skull.inputs[0])
    nt.links.new(sep_z.outputs['Green'], non_skull.inputs[1])

    mix_met_g = nt.nodes.new("ShaderNodeMix")
    mix_met_g.data_type = 'FLOAT'
    mix_met_g.inputs['A'].default_value = 0.04
    mix_met_g.inputs['B'].default_value = 0.82
    nt.links.new(ramp_gilt.outputs['Color'], mix_met_g.inputs['Factor'])

    mix_met = nt.nodes.new("ShaderNodeMix")
    mix_met.data_type = 'FLOAT'
    mix_met.inputs['B'].default_value = 0.04
    nt.links.new(non_skull.outputs['Value'], mix_met.inputs['Factor'])
    nt.links.new(mix_met_g.outputs['Result'], mix_met.inputs['A'])
    nt.links.new(mix_met.outputs['Result'], bsdf.inputs['Metallic'])

    # Satin micro-roughness from dermal crevices + noise grain (0.38..0.64 -> ZERO plastic gloss!)
    ramp_hrgh = nt.nodes.new("ShaderNodeValToRGB")
    ramp_hrgh.color_ramp.elements[0].position = 0.0
    ramp_hrgh.color_ramp.elements[0].color = (0.66, 0.66, 0.66, 1.0)
    ramp_hrgh.color_ramp.elements[1].position = 1.0
    ramp_hrgh.color_ramp.elements[1].color = (0.39, 0.39, 0.39, 1.0)
    nt.links.new(mul_cav.outputs['Value'], ramp_hrgh.inputs['Fac'])

    mix_rgh = nt.nodes.new("ShaderNodeMix")
    mix_rgh.data_type = 'FLOAT'
    mix_rgh.inputs['B'].default_value = 0.26
    nt.links.new(fang_fac.outputs['Value'], mix_rgh.inputs['Factor'])
    nt.links.new(ramp_hrgh.outputs['Color'], mix_rgh.inputs['A'])
    nt.links.new(mix_rgh.outputs['Result'], bsdf.inputs['Roughness'])

    comb_bh = nt.nodes.new("ShaderNodeMath")
    comb_bh.operation = 'MULTIPLY'
    nt.links.new(ramp_sc.outputs['Color'], comb_bh.inputs[0])
    nt.links.new(noise_g.outputs['Fac'], comb_bh.inputs[1])

    hbump = nt.nodes.new("ShaderNodeBump")
    hbump.inputs['Strength'].default_value = 0.42
    hbump.inputs['Distance'].default_value = 0.012
    nt.links.new(comb_bh.outputs['Value'], hbump.inputs['Height'])
    nt.links.new(hbump.outputs['Normal'], bsdf.inputs['Normal'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 3. Forged Antique 24K Gold Armor (Swept Horns & 5-Talon Dragon Claws — matching `vie-logo.png` golden horns!)
    mat_gold_ornament = bpy.data.materials.new("VnForgedAntiqueGold")
    nt = mat_gold_ornament.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Coat Weight'].default_value = 0.0
    bsdf.inputs['Metallic'].default_value = 0.91
    bsdf.inputs['Anisotropic'].default_value = 0.44
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs['UV'], sep.inputs['Vector'])
    n_orn = nt.nodes.new("ShaderNodeTexNoise")
    n_orn.inputs['Scale'].default_value = 95.0
    n_orn.inputs['Detail'].default_value = 6.0
    nt.links.new(tc.outputs['Object'], n_orn.inputs['Vector'])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.28, 0.045, 0.015, 1.0)   # dark crimson-bronze socket root
    e1 = ramp.color_ramp.elements.new(0.24)
    e1.color = (0.72, 0.41, 0.06, 1.0)                              # hammered antique 24K gold shaft
    ramp.color_ramp.elements[2].position = 0.92
    ramp.color_ramp.elements[2].color = (0.95, 0.68, 0.18, 1.0)     # gleaming royal gold tip
    nt.links.new(sep.outputs['Y'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    r_orn = nt.nodes.new("ShaderNodeMapRange")
    r_orn.inputs['To Min'].default_value = 0.25
    r_orn.inputs['To Max'].default_value = 0.37
    nt.links.new(n_orn.outputs['Fac'], r_orn.inputs['Value'])
    nt.links.new(r_orn.outputs['Result'], bsdf.inputs['Roughness'])
    b_orn = nt.nodes.new("ShaderNodeBump")
    b_orn.inputs['Strength'].default_value = 0.18
    b_orn.inputs['Distance'].default_value = 0.006
    nt.links.new(n_orn.outputs['Fac'], b_orn.inputs['Height'])
    nt.links.new(b_orn.outputs['Normal'], bsdf.inputs['Normal'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 4. Signature Vie Logo Two-Tone Imperial Crimson -> Burnished 24K Gold Flame Blades
    #    (Used on Mane, Chin Beard, Flame Brows, Snout Crest, 72 Dorsal Spines, Elbow Wings & 9-Lobed Tail Fin!)
    mat_flame_blade = bpy.data.materials.new("VnCrimsonToGoldFlameBlade")
    nt = mat_flame_blade.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Coat Weight'].default_value = 0.0
    bsdf.inputs['Specular IOR Level'].default_value = 0.44
    bsdf.inputs['Specular Tint'].default_value = (1.0, 0.68, 0.42, 1.0)
    bsdf.inputs['Anisotropic'].default_value = 0.42
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs['UV'], sep.inputs['Vector'])

    n_fl = nt.nodes.new("ShaderNodeTexNoise")
    n_fl.inputs['Scale'].default_value = 95.0
    n_fl.inputs['Detail'].default_value = 6.0
    nt.links.new(tc.outputs['Object'], n_fl.inputs['Vector'])

    # Fine carved longitudinal flame-fiber striations along each blade (eliminates smooth CG tube look up close!)
    fib_w = nt.nodes.new("ShaderNodeTexWave")
    fib_w.wave_type = 'BANDS'
    fib_w.bands_direction = 'X'
    fib_w.inputs['Scale'].default_value = 22.0
    fib_w.inputs['Distortion'].default_value = 1.6
    fib_w.inputs['Detail'].default_value = 3.0
    nt.links.new(tc.outputs['UV'], fib_w.inputs['Vector'])

    comb_fl_b = nt.nodes.new("ShaderNodeMath")
    comb_fl_b.operation = 'ADD'
    nt.links.new(n_fl.outputs['Fac'], comb_fl_b.inputs[0])
    nt.links.new(fib_w.outputs['Fac'], comb_fl_b.inputs[1])

    # Combine lengthwise V (root -> tip) with slight ridge edge factor so outer flame margins & tips turn gold like `vie-logo.png`!
    rim_u = nt.nodes.new("ShaderNodeMath")
    rim_u.operation = 'PINGPONG'
    rim_u.inputs[1].default_value = 0.5
    nt.links.new(sep.outputs['X'], rim_u.inputs[0])

    edge_mul = nt.nodes.new("ShaderNodeMath")
    edge_mul.operation = 'MULTIPLY'
    edge_mul.inputs[1].default_value = 0.32
    nt.links.new(rim_u.outputs['Value'], edge_mul.inputs[0])

    gold_zone = nt.nodes.new("ShaderNodeMath")
    gold_zone.operation = 'ADD'
    nt.links.new(sep.outputs['Y'], gold_zone.inputs[0])
    nt.links.new(edge_mul.outputs['Value'], gold_zone.inputs[1])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.00
    ramp.color_ramp.elements[0].color = (0.24, 0.010, 0.014, 1.0)   # deep crimson root anchored into red body
    e_r1 = ramp.color_ramp.elements.new(0.42)
    e_r1.color = (0.64, 0.032, 0.032, 1.0)                          # rich Vietnamese imperial red mid-blade
    e_g1 = ramp.color_ramp.elements.new(0.64)
    e_g1.color = (0.82, 0.420, 0.055, 1.0)                          # warm fiery amber-gold transition
    ramp.color_ramp.elements[3].position = 0.88
    ramp.color_ramp.elements[3].color = (0.95, 0.680, 0.165, 1.0)   # burnished 24K antique gold flame tip!
    nt.links.new(gold_zone.outputs['Value'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])

    # Satin non-metallic red on root/core -> real forged metallic gold on tips!
    ramp_fm = nt.nodes.new("ShaderNodeValToRGB")
    ramp_fm.color_ramp.elements[0].position = 0.46
    ramp_fm.color_ramp.elements[0].color = (0.05, 0.05, 0.05, 1.0)
    ramp_fm.color_ramp.elements[1].position = 0.72
    ramp_fm.color_ramp.elements[1].color = (0.90, 0.90, 0.90, 1.0)
    nt.links.new(gold_zone.outputs['Value'], ramp_fm.inputs['Fac'])
    nt.links.new(ramp_fm.outputs['Color'], bsdf.inputs['Metallic'])

    ramp_fr = nt.nodes.new("ShaderNodeValToRGB")
    ramp_fr.color_ramp.elements[0].position = 0.46
    ramp_fr.color_ramp.elements[0].color = (0.42, 0.42, 0.42, 1.0)
    ramp_fr.color_ramp.elements[1].position = 0.75
    ramp_fr.color_ramp.elements[1].color = (0.28, 0.28, 0.28, 1.0)
    nt.links.new(gold_zone.outputs['Value'], ramp_fr.inputs['Fac'])
    nt.links.new(ramp_fr.outputs['Color'], bsdf.inputs['Roughness'])

    b_fl = nt.nodes.new("ShaderNodeBump")
    b_fl.inputs['Strength'].default_value = 0.34
    b_fl.inputs['Distance'].default_value = 0.009
    nt.links.new(comb_fl_b.outputs['Value'], b_fl.inputs['Height'])
    nt.links.new(b_fl.outputs['Normal'], bsdf.inputs['Normal'])

    bsdf.inputs['Emission Strength'].default_value = 0.0
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 5. Aged Natural Ivory Tusks (matte-satin bone/ivory, zero plastic gloss)
    mat_tusk = bpy.data.materials.new("VnDragonIvoryTusk")
    bsdf = mat_tusk.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (0.90, 0.80, 0.58, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.06
    bsdf.inputs['Roughness'].default_value = 0.29
    bsdf.inputs['Coat Weight'].default_value = 0.0

    # 6. Forward-Sweeping Antique 24K Gold Whiskers (crimson-amber root -> gleaming gold shaft, no neon blowout!)
    mat_whisker = bpy.data.materials.new("VnGoldWhisker")
    nt = mat_whisker.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Coat Weight'].default_value = 0.0
    bsdf.inputs['Metallic'].default_value = 0.90
    bsdf.inputs['Roughness'].default_value = 0.26
    tc_wh = nt.nodes.new("ShaderNodeTexCoord")
    sep_wh = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc_wh.outputs['UV'], sep_wh.inputs['Vector'])
    ramp_wh = nt.nodes.new("ShaderNodeValToRGB")
    ramp_wh.color_ramp.elements[0].position = 0.0
    ramp_wh.color_ramp.elements[0].color = (0.62, 0.12, 0.03, 1.0)
    ramp_wh.color_ramp.elements[1].position = 0.28
    ramp_wh.color_ramp.elements[1].color = (0.95, 0.68, 0.18, 1.0)
    nt.links.new(sep_wh.outputs['Y'], ramp_wh.inputs['Fac'])
    nt.links.new(ramp_wh.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Emission Color'].default_value = (0.95, 0.60, 0.14, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 0.06
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 7. Piercing Golden Dragon Eye (focused slit glow without blooming out the red snout!)
    mat_eye = bpy.data.materials.new("VnImperialDragonEye")
    nt = mat_eye.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Roughness'].default_value = 0.06
    bsdf.inputs['Coat Weight'].default_value = 0.8
    bsdf.inputs['Emission Strength'].default_value = 2.6
    tc = nt.nodes.new("ShaderNodeTexCoord")
    te = nt.nodes.new("ShaderNodeTexImage")
    te.image = img_eye
    nt.links.new(tc.outputs['UV'], te.inputs['Vector'])
    nt.links.new(te.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(te.outputs['Color'], bsdf.inputs['Emission Color'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 8. Ragged Domain-Warped 3D Billowing Storm/Heaven Cloud Shader (moody dark slate contrast for crimson dragon!)
    mat_cloud_puff = bpy.data.materials.new("Billowing3DCloudPuff")
    nt = mat_cloud_puff.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    pv = nt.nodes.new("ShaderNodeVolumePrincipled")
    pv.inputs['Color'].default_value = (0.36, 0.33, 0.40, 1.0)
    pv.inputs['Anisotropy'].default_value = 0.64

    tc_c = nt.nodes.new("ShaderNodeTexCoord")
    geom_c = nt.nodes.new("ShaderNodeNewGeometry")

    warp_n = nt.nodes.new("ShaderNodeTexNoise")
    warp_n.inputs['Scale'].default_value = 1.65
    warp_n.inputs['Detail'].default_value = 5.0
    warp_n.inputs['Roughness'].default_value = 0.68
    nt.links.new(tc_c.outputs['Object'], warp_n.inputs['Vector'])

    sub_half = nt.nodes.new("ShaderNodeVectorMath")
    sub_half.operation = 'ADD'
    sub_half.inputs[1].default_value = (-0.5, -0.5, -0.5)
    nt.links.new(warp_n.outputs['Color'], sub_half.inputs[0])

    sc_warp = nt.nodes.new("ShaderNodeVectorMath")
    sc_warp.operation = 'SCALE'
    sc_warp.inputs['Scale'].default_value = 0.72
    nt.links.new(sub_half.outputs['Vector'], sc_warp.inputs[0])

    warped_obj = nt.nodes.new("ShaderNodeVectorMath")
    warped_obj.operation = 'ADD'
    nt.links.new(tc_c.outputs['Object'], warped_obj.inputs[0])
    nt.links.new(sc_warp.outputs['Vector'], warped_obj.inputs[1])

    grad_c = nt.nodes.new("ShaderNodeTexGradient")
    grad_c.gradient_type = 'QUADRATIC_SPHERE'
    nt.links.new(warped_obj.outputs['Vector'], grad_c.inputs['Vector'])

    noise_c = nt.nodes.new("ShaderNodeTexNoise")
    noise_c.inputs['Scale'].default_value = 0.95
    noise_c.inputs['Detail'].default_value = 5.5
    noise_c.inputs['Roughness'].default_value = 0.66
    nt.links.new(geom_c.outputs['Position'], noise_c.inputs['Vector'])

    mul_c = nt.nodes.new("ShaderNodeMath")
    mul_c.operation = 'MULTIPLY'
    nt.links.new(grad_c.outputs['Fac'], mul_c.inputs[0])
    nt.links.new(noise_c.outputs['Fac'], mul_c.inputs[1])

    ramp_cd = nt.nodes.new("ShaderNodeValToRGB")
    ramp_cd.color_ramp.elements[0].position = 0.20
    ramp_cd.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp_cd.color_ramp.elements[1].position = 0.62
    ramp_cd.color_ramp.elements[1].color = (0.115, 0.115, 0.115, 1.0)
    nt.links.new(mul_c.outputs['Value'], ramp_cd.inputs['Fac'])
    nt.links.new(ramp_cd.outputs['Color'], pv.inputs['Density'])
    nt.links.new(pv.outputs['Volume'], out.inputs['Volume'])

    # 9. Subtle Backlit Mist Halo BEHIND Emblem (zero fog in front of `vie-logo.png`, zero whiteout!)
    mat_godray_vol = bpy.data.materials.new("CelestialGodRayMist")
    nt = mat_godray_vol.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    pv = nt.nodes.new("ShaderNodeVolumePrincipled")
    pv.inputs['Color'].default_value = (0.36, 0.16, 0.08, 1.0)
    pv.inputs['Anisotropy'].default_value = 0.72
    tc_g = nt.nodes.new("ShaderNodeTexCoord")
    grad_g = nt.nodes.new("ShaderNodeTexGradient")
    grad_g.gradient_type = 'QUADRATIC_SPHERE'
    nt.links.new(tc_g.outputs['Object'], grad_g.inputs['Vector'])
    mul_g = nt.nodes.new("ShaderNodeMath")
    mul_g.operation = 'MULTIPLY'
    mul_g.inputs[1].default_value = 0.014
    nt.links.new(grad_g.outputs['Fac'], mul_g.inputs[0])
    nt.links.new(mul_g.outputs['Value'], pv.inputs['Density'])
    nt.links.new(pv.outputs['Volume'], out.inputs['Volume'])

    # 9b. Curved 3D Helical Crimson-Gold Dragon-Qi Ribbon (rich vermilion-gold silk aura, NEVER bright white wire!)
    mat_qi_ribbon = bpy.data.materials.new("CurvedDragonQiRibbon")
    nt = mat_qi_ribbon.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Roughness'].default_value = 0.45
    tc_qr = nt.nodes.new("ShaderNodeTexCoord")
    sep_qr = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc_qr.outputs['UV'], sep_qr.inputs['Vector'])
    ramp_qc = nt.nodes.new("ShaderNodeValToRGB")
    ramp_qc.color_ramp.elements[0].position = 0.0
    ramp_qc.color_ramp.elements[0].color = (0.72, 0.06, 0.04, 1.0)
    e_qcm = ramp_qc.color_ramp.elements.new(0.5)
    e_qcm.color = (0.96, 0.42, 0.08, 1.0)
    ramp_qc.color_ramp.elements[2].position = 1.0
    ramp_qc.color_ramp.elements[2].color = (0.98, 0.72, 0.20, 1.0)
    nt.links.new(sep_qr.outputs['Y'], ramp_qc.inputs['Fac'])
    nt.links.new(ramp_qc.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(ramp_qc.outputs['Color'], bsdf.inputs['Emission Color'])
    bsdf.inputs['Emission Strength'].default_value = 2.8
    ramp_qr = nt.nodes.new("ShaderNodeValToRGB")
    ramp_qr.color_ramp.elements[0].position = 0.0
    ramp_qr.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    e_qm = ramp_qr.color_ramp.elements.new(0.35)
    e_qm.color = (0.48, 0.48, 0.48, 1.0)
    ramp_qr.color_ramp.elements[2].position = 1.0
    ramp_qr.color_ramp.elements[2].color = (0.0, 0.0, 0.0, 1.0)
    nt.links.new(sep_qr.outputs['Y'], ramp_qr.inputs['Fac'])
    mul_qa = nt.nodes.new("ShaderNodeMath")
    mul_qa.operation = 'MULTIPLY'
    mul_qa.name = "QiRibbonAlpha"
    mul_qa.inputs[1].default_value = 1.0
    nt.links.new(ramp_qr.outputs['Color'], mul_qa.inputs[0])
    nt.links.new(mul_qa.outputs['Value'], bsdf.inputs['Alpha'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 10. 3-Tier Controlled Crimson & Gold Dragon-Qi Embers & Forked Golden-Amber Lightning (zero white glare!)
    mat_qi_hot = bpy.data.materials.new("DragonQiWarmGold")
    bsdf = mat_qi_hot.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (1.0, 0.78, 0.30, 1.0)
    bsdf.inputs['Emission Color'].default_value = (1.0, 0.72, 0.24, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 5.8

    mat_qi_gold = bpy.data.materials.new("DragonQiAmberFlame")
    bsdf = mat_qi_gold.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (0.98, 0.44, 0.08, 1.0)
    bsdf.inputs['Emission Color'].default_value = (0.98, 0.40, 0.06, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 4.2

    mat_qi_crimson = bpy.data.materials.new("DragonQiCrimsonEmber")
    bsdf = mat_qi_crimson.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (0.92, 0.12, 0.04, 1.0)
    bsdf.inputs['Emission Color'].default_value = (0.92, 0.10, 0.03, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 3.2

    mat_bolt = bpy.data.materials.new("ForkedImperialLightning")
    bsdf = mat_bolt.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (1.0, 0.82, 0.38, 1.0)
    bsdf.inputs['Emission Color'].default_value = (1.0, 0.68, 0.20, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 13.5

    # 11. Open-Work 3D Emblem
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
    bsdf.inputs['Emission Strength'].default_value = 0.65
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
    bsdf.inputs['Base Color'].default_value = (0.94, 0.68, 0.19, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.92
    bsdf.inputs['Roughness'].default_value = 0.26
    bsdf.inputs['Emission Color'].default_value = (0.92, 0.60, 0.14, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 0.18
    bsdf.inputs['Alpha'].default_value = 0.0

    mat_ring = bpy.data.materials.new("CelestialAstrolabeGold")
    bsdf = mat_ring.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (0.92, 0.64, 0.16, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.93
    bsdf.inputs['Roughness'].default_value = 0.26
    bsdf.inputs['Emission Color'].default_value = (0.90, 0.54, 0.10, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 0.16
    bsdf.inputs['Alpha'].default_value = 0.0

    return {
        "body": mat_body,
        "head": mat_head,
        "ornament": mat_gold_ornament,
        "flame": mat_flame_blade,
        "tusk": mat_tusk,
        "whisker": mat_whisker,
        "eye": mat_eye,
        "cloud_puff": mat_cloud_puff,
        "godray_vol": mat_godray_vol,
        "qi_hot": mat_qi_hot,
        "qi_gold": mat_qi_gold,
        "qi_crimson": mat_qi_crimson,
        "qi_ribbon": mat_qi_ribbon,
        "bolt": mat_bolt,
        "aura": mat_aura,
        "logo": mat_logo,
        "word": mat_word,
        "ring": mat_ring,
        "disp_img": img_h,
    }

# ==================== Swept Tapered Tube & Flattened Flame-Blade Builder ====================
def add_swept_tube(bm, pts, radii, segs=10, uv_layer=None, flute_amp=0.0, flute_freq=6, flat_ratio=1.0, uv_mode="blade"):
    """
    Supports `flat_ratio < 1.0` for sculpted flattened flame blades and `uv_mode="limb_scales"` so dragon thighs &
    forearms map directly onto the crimson flank-scale region of `vn_crimson_gold_albedo/disp` with proper scale density!
    """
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
            off = nv * (math.cos(ang) * rm) + b * (math.sin(ang) * rm * flat_ratio)
            ring.append(bm.verts.new(p + off))
        rings.append(ring)

    for i in range(n - 1):
        v0, v1 = i / max(1, n - 1), (i + 1) / max(1, n - 1)
        for j in range(segs):
            jn = (j + 1) % segs
            f = bm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
            f.smooth = True
            if uv_layer is not None:
                if uv_mode == "limb_scales":
                    # Map lengthwise into 14 scale rows (u in [0.10..0.20]) and circumferentially inside crimson flank zone (v in [0.12..0.34])!
                    u_a0, u_a1 = 0.10 + v0 * 0.095, 0.10 + v1 * 0.095
                    c0 = 0.12 + 0.22 * (0.5 - 0.5 * math.cos((j / segs) * math.tau))
                    c1 = 0.12 + 0.22 * (0.5 - 0.5 * math.cos(((j + 1) / segs) * math.tau))
                    f.loops[0][uv_layer].uv = (u_a0, c0)
                    f.loops[1][uv_layer].uv = (u_a0, c1)
                    f.loops[2][uv_layer].uv = (u_a1, c1)
                    f.loops[3][uv_layer].uv = (u_a1, c0)
                else:
                    f.loops[0][uv_layer].uv = (j / segs, v0)
                    f.loops[1][uv_layer].uv = ((j + 1) / segs, v0)
                    f.loops[2][uv_layer].uv = ((j + 1) / segs, v1)
                    f.loops[3][uv_layer].uv = (j / segs, v1)
    if radii[0] > 0.002:
        bm.faces.new(rings[0][::-1]).smooth = True
    if radii[-1] > 0.002:
        bm.faces.new(rings[-1]).smooth = True

# ==================== Authentic Vietnamese Dragon Head (Snout Flame-Crest, Brows, Tusks, Beard, Fan Mane) ====================
def build_dragon_head_rig(mats):
    rig = bpy.data.objects.new("DragonHeadRig", None)
    bpy.context.scene.collection.objects.link(rig)

    # Jaw sub-rig so lower tusks & sculpted 9-blade chin beard articulate cleanly with the roaring/breathing jaw!
    jaw_rig = bpy.data.objects.new("DragonJawSubRig", None)
    jaw_rig.location = (0.20, 0.0, -0.06)
    jaw_rig.parent = rig
    bpy.context.scene.collection.objects.link(jaw_rig)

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
    # Sculpt slightly broader Vietnamese lion-dragon snout flare & arched brow crown!
    snout_flare = 1.0 + 0.24 * np.exp(-(((co[:, 0] - 0.82) / 0.16) ** 2)) * np.clip((co[:, 2] + 0.05) / 0.20, 0.0, 1.0)
    co[:, 1] *= snout_flare
    co *= 1.08

    head.data.vertices.foreach_set('co', co.ravel())
    head.data.update()
    head.data.vertices.foreach_get('normal', no)
    no = no.reshape(-1, 3)

    x, y, z = co[:, 0], co[:, 1], co[:, 2]
    lat_arch = np.clip((np.abs(y) - 0.085) / 0.030, 0.0, 1.0)
    upper_tooth = (
        lat_arch
        * np.clip((x - 0.28) / 0.08, 0.0, 1.0)
        * np.clip((0.048 - z) / 0.04, 0.0, 1.0)
        * np.clip((z - (-0.115)) / 0.04, 0.0, 1.0)
        * np.clip((-no[:, 2] - 0.20) / 0.35, 0.0, 1.0)
    )
    lower_tooth = (
        lat_arch
        * np.clip((x - 0.32) / 0.08, 0.0, 1.0)
        * np.clip((z - (-0.24)) / 0.05, 0.0, 1.0)
        * np.clip((-0.03 - z) / 0.04, 0.0, 1.0)
        * np.clip((no[:, 2] - 0.30) / 0.35, 0.0, 1.0)
        * np.clip((0.96 - x) / 0.08, 0.0, 1.0)
    )
    tooth_mask = np.clip(np.maximum(upper_tooth, lower_tooth) * 1.65, 0.0, 1.0)
    mouth_mask = (
        np.clip((x - 0.16) / 0.12, 0.0, 1.0)
        * np.clip((0.17 - np.abs(y)) / 0.06, 0.0, 1.0)
        * np.clip((0.06 - np.abs(z + 0.08)) / 0.09, 0.0, 1.0)
        * (1.0 - tooth_mask)
    )

    vg = head.vertex_groups.new(name="SkullDermalArmor")
    dermal_w = np.clip(1.0 - np.maximum(tooth_mask, mouth_mask), 0.0, 1.0)
    for vi in range(nv):
        vg.add([vi], float(dermal_w[vi]), 'REPLACE')

    jaw_weight = np.clip((x - 0.15) / 0.17, 0.0, 1.0) * np.clip((-0.032 - z) / 0.080, 0.0, 1.0)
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
    htex.noise_scale = 0.032
    htex.noise_depth = 3
    hdisp = head.modifiers.new("SkullPhysicalScales", 'DISPLACE')
    hdisp.texture = htex
    hdisp.texture_coords = 'LOCAL'
    hdisp.vertex_group = "SkullDermalArmor"
    hdisp.strength = 0.010
    head.parent = rig

    # Prominent Blazing Golden Eyes (larger & fiercer Eastern dragon eyes!)
    for idx, side in enumerate((1.0, -1.0)):
        probe_pt = Vector((0.45, side * 0.40, 0.145))
        ok, surf_pt, _, _ = head.closest_point_on_mesh(probe_pt)
        eye_loc = (surf_pt + Vector((0.0, side * 0.004, 0.0))) if ok else Vector((0.45, side * 0.21, 0.145))
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=14, radius=0.048)
        uv_e = bm.loops.layers.uv.new("UVMap")
        for f in bm.faces:
            f.smooth = True
            for lp in f.loops:
                vc = lp.vert.co
                fx = (vc.x * -0.50 + vc.y * side * 0.86)
                u_c = (vc.x * 0.86 - vc.y * side * 0.50) / 0.048
                v_c = vc.z / 0.048
                if fx < 0:
                    u_c = 1.0
                lp[uv_e].uv = (0.5 + u_c * 0.46, 0.5 + v_c * 0.46)
        bmesh.ops.scale(bm, vec=(1.15, 0.82, 0.90), verts=bm.verts)
        me = bpy.data.meshes.new(f"DragonEye_{idx}")
        bm.to_mesh(me)
        bm.free()
        eo = bpy.data.objects.new(f"DragonEye_{idx}", me)
        eo.data.materials.append(mats["eye"])
        eo.location = eye_loc
        eo.parent = rig
        bpy.context.scene.collection.objects.link(eo)

    # --- AUTHENTIC VIETNAMESE DRAGON CRANIAL SCULPTURES ---
    # Split into:
    #   (A) `bm_flame_orn` -> Two-Tone Crimson-to-Gold (`mats["flame"]`) for Snout Flame-Crest, 3-Tier Flame Eyebrows & Cheek Scrolls!
    #   (B) `bm_gold_horn` -> Forged Antique 24K Gold (`mats["ornament"]`) for Noble Swept-Back Dragon Horns (matching `vie-logo.png`!)
    bm_flame_orn = bmesh.new()
    uv_forn = bm_flame_orn.loops.layers.uv.new("UVMap")

    # 1. Iconic Vietnamese Upturned Snout Flame-Crest (Mao Lua Dau Mui — crimson base flaring into gold tip!)
    for tier, (x0, h_sc, w_sc) in enumerate(((0.84, 1.0, 1.0), (0.72, 0.72, 0.82), (0.58, 0.55, 0.75))):
        c_pts = [
            Vector((x0, 0.0, 0.07)),
            Vector((x0 + 0.06, 0.0, 0.16 * h_sc + 0.05)),
            Vector((x0 + 0.02, 0.0, 0.28 * h_sc + 0.05)),
            Vector((x0 - 0.10, 0.0, 0.38 * h_sc + 0.05)),
            Vector((x0 - 0.18, 0.0, 0.46 * h_sc + 0.05)),
        ]
        c_rads = [0.052 * w_sc, 0.062 * w_sc, 0.048 * w_sc, 0.024 * w_sc, 0.004]
        add_swept_tube(bm_flame_orn, c_pts, c_rads, segs=10, uv_layer=uv_forn, flute_amp=0.18, flute_freq=4, flat_ratio=0.38)

    bm_gold_horn = bmesh.new()
    uv_ghorn = bm_gold_horn.loops.layers.uv.new("UVMap")

    for side in (1.0, -1.0):
        # 2. Flaring 3-Tier Vietnamese Flame Eyebrow Ridges (crimson root -> golden flame tips above eyes!)
        for bi in range(3):
            bx = 0.50 - bi * 0.065
            by = side * (0.16 + bi * 0.025)
            bz = 0.18 + bi * 0.015
            b_pts = [
                Vector((bx, by * 0.85, bz)),
                Vector((bx - 0.06, by * 1.18, bz + 0.09)),
                Vector((bx - 0.18, by * 1.42, bz + 0.17)),
                Vector((bx - 0.32, by * 1.52, bz + 0.26)),
            ]
            b_rads = [0.044, 0.038, 0.022, 0.004]
            add_swept_tube(bm_flame_orn, b_pts, b_rads, segs=8, uv_layer=uv_forn, flat_ratio=0.42)

        # 3. Noble Swept-Back Vietnamese Golden Dragon Horns (forged 24K antique gold with crimson-bronze socket!)
        pts, rads = [], []
        for k in range(20):
            t = k / 19.0
            px = 0.24 - t * 1.35
            py = side * (0.14 + math.sin(t * 2.1) * 0.22 + t * 0.12)
            pz = 0.22 + t * 0.44 + math.sin(t * math.pi * 0.88) * 0.14
            pts.append(Vector((px, py, pz)))
            rads.append(lerp(0.056, 0.006, t ** 0.82))
        add_swept_tube(bm_gold_horn, pts, rads, segs=12, uv_layer=uv_ghorn, flute_amp=0.10, flute_freq=6)
        t1_r = pts[6]
        t1 = [t1_r + Vector((-0.08 * k, side * 0.022 * k, 0.058 * k - 0.004 * k * k)) for k in range(7)]
        add_swept_tube(bm_gold_horn, t1, [lerp(0.030, 0.004, k / 6.0) for k in range(7)], segs=8, uv_layer=uv_ghorn)

        # 4. Flaring Cheek Cloud-Scrolls (crimson-to-gold flame fins)
        for ci in range(3):
            cr = Vector((0.28 - ci * 0.08, side * (0.21 + ci * 0.02), -0.02 + ci * 0.05))
            cp = [cr + Vector((-0.08 * k, side * (0.045 * k + 0.01 * k * k), 0.018 * k)) for k in range(6)]
            add_swept_tube(bm_flame_orn, cp, [lerp(0.036, 0.004, k / 5.0) for k in range(6)], segs=8, uv_layer=uv_forn, flat_ratio=0.40)

    me_forn = bpy.data.meshes.new("VnDragonCranialFlames")
    bm_flame_orn.to_mesh(me_forn)
    bm_flame_orn.free()
    forn_obj = bpy.data.objects.new("VnDragonCranialFlames", me_forn)
    forn_obj.data.materials.append(mats["flame"])
    sub_fo = forn_obj.modifiers.new("SmoothFlameOrn", 'SUBSURF')
    sub_fo.levels = 1
    sub_fo.render_levels = 1
    forn_obj.parent = rig
    bpy.context.scene.collection.objects.link(forn_obj)

    me_ghorn = bpy.data.meshes.new("VnDragonGoldenHorns")
    bm_gold_horn.to_mesh(me_ghorn)
    bm_gold_horn.free()
    ghorn_obj = bpy.data.objects.new("VnDragonGoldenHorns", me_ghorn)
    ghorn_obj.data.materials.append(mats["ornament"])
    sub_gh = ghorn_obj.modifiers.new("SmoothHorns", 'SUBSURF')
    sub_gh.levels = 1
    sub_gh.render_levels = 1
    ghorn_obj.parent = rig
    bpy.context.scene.collection.objects.link(ghorn_obj)

    # --- 4 Prominent Curved Canine Tusks (2 Upper on `rig`, 2 Lower on `jaw_rig`!) ---
    bm_ut = bmesh.new()
    for side in (1.0, -1.0):
        up_t = [
            Vector((0.68, side * 0.135, -0.01)),
            Vector((0.70, side * 0.145, -0.09)),
            Vector((0.69, side * 0.140, -0.17)),
            Vector((0.66, side * 0.130, -0.22)),
        ]
        add_swept_tube(bm_ut, up_t, [0.024, 0.018, 0.010, 0.002], segs=8)
    me_ut = bpy.data.meshes.new("VnUpperTusks")
    bm_ut.to_mesh(me_ut)
    bm_ut.free()
    ut_obj = bpy.data.objects.new("VnUpperTusks", me_ut)
    ut_obj.data.materials.append(mats["tusk"])
    ut_obj.parent = rig
    bpy.context.scene.collection.objects.link(ut_obj)

    bm_lt = bmesh.new()
    for side in (1.0, -1.0):
        # Coordinates relative to jaw_rig at (0.20, 0.0, -0.06)
        lo_t = [
            Vector((0.44, side * 0.122, -0.07)),
            Vector((0.46, side * 0.130,  0.00)),
            Vector((0.45, side * 0.126,  0.07)),
            Vector((0.43, side * 0.118,  0.12)),
        ]
        add_swept_tube(bm_lt, lo_t, [0.021, 0.016, 0.009, 0.002], segs=8)
    me_lt = bpy.data.meshes.new("VnLowerTusks")
    bm_lt.to_mesh(me_lt)
    bm_lt.free()
    lt_obj = bpy.data.objects.new("VnLowerTusks", me_lt)
    lt_obj.data.materials.append(mats["tusk"])
    lt_obj.parent = jaw_rig
    bpy.context.scene.collection.objects.link(lt_obj)

    # --- Sculpted 9-Blade Vietnamese Chin Beard (Rau Cam Xoan Lua — parented to jaw_rig!) ---
    bm_bd = bmesh.new()
    uv_bd = bm_bd.loops.layers.uv.new("UVMap")
    for bi in range(BEARD_BLADES):
        u_b = (bi / max(1, BEARD_BLADES - 1)) * 2.0 - 1.0  # -1 .. +1 across chin arch
        bx0 = 0.48 - abs(u_b) * 0.16
        by0 = u_b * 0.13
        bz0 = -0.10
        blen = 0.48 - abs(u_b) * 0.12
        b_pts = []
        for k in range(BEARD_SEGS):
            kt = k / (BEARD_SEGS - 1)
            # Sweeps forward-downward then curls gracefully backward like traditional Vietnamese temple dragon beard!
            px = bx0 + math.sin(kt * 2.1) * 0.12 - (kt ** 1.6) * blen * 0.65
            py = by0 * (1.0 + kt * 0.85)
            pz = bz0 - kt * blen * 0.72 + (kt ** 2.2) * 0.14
            b_pts.append(Vector((px, py, pz)))
        b_rads = [lerp(0.036, 0.004, (k / (BEARD_SEGS - 1)) ** 0.75) for k in range(BEARD_SEGS)]
        add_swept_tube(bm_bd, b_pts, b_rads, segs=8, uv_layer=uv_bd, flute_amp=0.14, flute_freq=4, flat_ratio=0.42)
    me_bd = bpy.data.meshes.new("VnChinBeard")
    bm_bd.to_mesh(me_bd)
    bm_bd.free()
    bd_obj = bpy.data.objects.new("VnChinBeard", me_bd)
    bd_obj.data.materials.append(mats["flame"])
    sub_b = bd_obj.modifiers.new("SmoothBeard", 'SUBSURF')
    sub_b.levels = 1
    sub_b.render_levels = 1
    bd_obj.parent = jaw_rig
    bpy.context.scene.collection.objects.link(bd_obj)

    tl_data = bpy.data.lights.new("ThroatGoldLight", type='POINT')
    tl_data.color = (1.0, 0.62, 0.14)
    tl_data.energy = 0.0
    tl_data.shadow_soft_size = 0.05
    tl_obj = bpy.data.objects.new("ThroatGoldLight", tl_data)
    tl_obj.location = (0.36, 0.0, -0.05)
    tl_obj.parent = rig
    bpy.context.scene.collection.objects.link(tl_obj)

    return rig, jaw_rig, head, co.copy(), jaw_weight, tl_obj

# ==================== Sculpted Fan-Radiating Flame Mane, Forward Whiskers & 9-Lobed Tail Fin ====================
def build_sculpted_flame_mane(mats):
    """28 thick flattened S-curved flame-scroll blades fanning regally around crown & cheeks (NO thin wire bristles!)."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    anchors = []
    segs = 8
    for i in range(MANE_BLADES):
        # Two lush tiers: inner crown fan (14 blades) + outer cheek/jowl fan (14 blades)
        tier = i // (MANE_BLADES // 2)
        idx_t = i % (MANE_BLADES // 2)
        ang = lerp(-2.05, 2.05, idx_t / max(1, (MANE_BLADES // 2) - 1))
        r_ring = (0.21 if tier == 0 else 0.25)
        ay = math.sin(ang) * r_ring * 1.06
        az = math.cos(ang) * r_ring * 0.96 + 0.04
        ax = (0.18 if tier == 0 else 0.06) - 0.04 * (idx_t % 3)
        length = (0.76 if tier == 0 else 0.96) + 0.22 * math.cos(ang * 0.8)
        anchors.append((ax, ay, az, length, ang, tier))
        pts = [Vector((ax - 0.09 * k, ay, az)) for k in range(MANE_SEGS)]
        rads = [lerp(0.068, 0.005, (k / (MANE_SEGS - 1)) ** 0.75) for k in range(MANE_SEGS)]
        add_swept_tube(bm, pts, rads, segs=segs, uv_layer=uv_layer, flute_amp=0.16, flute_freq=4, flat_ratio=0.34)
    me = bpy.data.meshes.new("VnSculptedFlameMane")
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new("VnSculptedFlameMane", me)
    obj.data.materials.append(mats["flame"])
    sub = obj.modifiers.new("SmoothMane", 'SUBSURF')
    sub.levels = 1
    sub.render_levels = 2
    bpy.context.scene.collection.objects.link(obj)
    return obj, anchors

def build_whisker_mesh(name, mats):
    bm = bmesh.new()
    uv_w = bm.loops.layers.uv.new("UVMap")
    pts = [Vector((0.08 * k, 0.0, 0.0)) for k in range(WHISKER_SEGS)]
    rads = [0.010 if k == 0 else lerp(0.025, 0.003, (k - 1) / (WHISKER_SEGS - 2)) for k in range(WHISKER_SEGS)]
    add_swept_tube(bm, pts, rads, segs=6, uv_layer=uv_w)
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

def build_serrated_flame_dorsal_tooth(name, mats):
    """Two-tone Crimson-to-24K-Gold Vietnamese flame-sawtooth dorsal crest blade (matching `vie-logo.png` back spines!)."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    pts = [
        Vector(( 0.14, 0.0, -0.04)),
        Vector(( 0.02, 0.0,  0.11)),
        Vector((-0.14, 0.0,  0.24)),
        Vector((-0.34, 0.0,  0.34)),
        Vector((-0.52, 0.0,  0.42)),
    ]
    rads = [0.115, 0.095, 0.068, 0.036, 0.004]
    add_swept_tube(bm, pts, rads, segs=8, uv_layer=uv_layer, flute_amp=0.14, flute_freq=4, flat_ratio=0.32)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.data.materials.append(mats["flame"])
    bpy.context.scene.collection.objects.link(obj)
    return obj

def build_flared_9lobe_tail_fin(mats):
    """
    Broad, sculpted 9-lobed Vietnamese Flame/Bodhi-Leaf Tail Fin (Duoi Rong Xoe Canh Quat 9 Thuy) —
    modeled directly after VIET NAM DRAGON (step_16) and temple balustrade Rồng Việt Nam (step_6)!
    """
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    segs = 8
    anchors = []
    for idx in range(TAIL_LOBES):
        # Fan spread from -1.05 rad (-60 deg) to +1.05 rad (+60 deg) in a broad leaf/flame crown!
        u_fan = (idx / max(1, TAIL_LOBES - 1)) * 2.0 - 1.0  # -1.0 .. +1.0
        fan_ang = u_fan * 1.02
        # Central flame lobe is longest (1.55m), outer side lobes step down gracefully (0.82m) like a Bodhi-leaf fan!
        length = 1.52 - (abs(u_fan) ** 1.35) * 0.68
        width_r = 0.095 - abs(u_fan) * 0.030
        anchors.append((u_fan, fan_ang, length, width_r))
        pts = [Vector((-0.14 * k, u_fan * 0.03 * k, 0.0)) for k in range(TAIL_SEGS)]
        rads = [
            width_r * (0.45 + 0.75 * math.sin((k / (TAIL_SEGS - 1)) * math.pi * 0.78)) * (1.0 - 0.88 * ((k / (TAIL_SEGS - 1)) ** 2.2))
            for k in range(TAIL_SEGS)
        ]
        rads[-1] = 0.004
        add_swept_tube(bm, pts, rads, segs=segs, uv_layer=uv_layer, flute_amp=0.15, flute_freq=4, flat_ratio=0.28)
    me = bpy.data.meshes.new("VnFlaredFlameTailFin")
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new("VnFlaredFlameTailFin", me)
    obj.data.materials.append(mats["flame"])
    sub = obj.modifiers.new("SmoothTailFin", 'SUBSURF')
    sub.levels = 1
    sub.render_levels = 2
    bpy.context.scene.collection.objects.link(obj)
    return obj, anchors

# ==================== Proud Outreaching Vietnamese Dragon Limb + Splayed Eagle Claws & Shoulder Flame Wing ====================
def build_articulated_limb(name, side, scale_mul, mats):
    sh_root = bpy.data.objects.new(name + "_Shoulder", None)
    el_joint = bpy.data.objects.new(name + "_Elbow", None)
    wr_joint = bpy.data.objects.new(name + "_Wrist", None)
    for o in (sh_root, el_joint, wr_joint):
        bpy.context.scene.collection.objects.link(o)
    el_joint.parent = sh_root
    wr_joint.parent = el_joint

    # Proud athletic upper thigh/arm with real 3D displaced crimson dragon scales (ZERO smooth plastic tubing!)
    limb_dtex = bpy.data.textures.get("LimbScaleHeight")
    if limb_dtex is None:
        limb_dtex = bpy.data.textures.new("LimbScaleHeight", type='IMAGE')
        limb_dtex.image = mats["disp_img"]

    el_pos = Vector((-0.38, side * 0.34, -0.30)) * scale_mul
    el_joint.location = el_pos
    bm_u = bmesh.new()
    uv_u = bm_u.loops.layers.uv.new("UVMap")
    u_pts = [
        Vector((0.08, -side * 0.04, 0.04)) * scale_mul,
        Vector((0.01, 0.0, 0.0)) * scale_mul,
        Vector((-0.09, side * 0.10, -0.07)) * scale_mul,
        Vector((-0.18, side * 0.20, -0.14)) * scale_mul,
        Vector((-0.28, side * 0.27, -0.22)) * scale_mul,
        el_pos,
        el_pos + Vector((-0.05, side * 0.03, -0.04)) * scale_mul,
    ]
    add_swept_tube(
        bm_u,
        u_pts,
        [r * scale_mul for r in (0.05, 0.148, 0.140, 0.128, 0.112, 0.098, 0.045)],
        segs=16,
        uv_layer=uv_u,
        uv_mode="limb_scales",
    )
    me_u = bpy.data.meshes.new(name + "_UpperMesh")
    bm_u.to_mesh(me_u)
    bm_u.free()
    uo = bpy.data.objects.new(name + "_Upper", me_u)
    uo.data.materials.append(mats["body"])
    sub_u = uo.modifiers.new("LimbSubdiv", 'SUBSURF')
    sub_u.levels = 2
    sub_u.render_levels = 2
    disp_u = uo.modifiers.new("LimbScales", 'DISPLACE')
    disp_u.texture = limb_dtex
    disp_u.texture_coords = 'UV'
    disp_u.mid_level = 0.28
    disp_u.strength = 0.016
    uo.parent = sh_root
    bpy.context.scene.collection.objects.link(uo)

    # Forearm sweeping boldly forward & outward with real 3D displaced crimson dragon scales!
    wr_pos = Vector((0.40, side * 0.12, -0.22)) * scale_mul
    wr_joint.location = wr_pos
    bm_f = bmesh.new()
    uv_f = bm_f.loops.layers.uv.new("UVMap")
    f_pts = [
        Vector((-0.08, -side * 0.02, 0.03)) * scale_mul,
        Vector((0.01, 0.0, 0.0)) * scale_mul,
        Vector((0.10, side * 0.035, -0.06)) * scale_mul,
        Vector((0.20, side * 0.07, -0.12)) * scale_mul,
        Vector((0.30, side * 0.095, -0.17)) * scale_mul,
        wr_pos,
        wr_pos + Vector((0.05, side * 0.01, -0.03)) * scale_mul,
    ]
    add_swept_tube(
        bm_f,
        f_pts,
        [r * scale_mul for r in (0.048, 0.096, 0.088, 0.078, 0.070, 0.064, 0.035)],
        segs=16,
        uv_layer=uv_f,
        uv_mode="limb_scales",
    )
    me_f = bpy.data.meshes.new(name + "_ForeMesh")
    bm_f.to_mesh(me_f)
    bm_f.free()
    fo = bpy.data.objects.new(name + "_Fore", me_f)
    fo.data.materials.append(mats["body"])
    sub_f = fo.modifiers.new("ForeSubdiv", 'SUBSURF')
    sub_f.levels = 2
    sub_f.render_levels = 2
    disp_f = fo.modifiers.new("ForeScales", 'DISPLACE')
    disp_f.texture = limb_dtex
    disp_f.texture_coords = 'UV'
    disp_f.mid_level = 0.28
    disp_f.strength = 0.013
    fo.parent = el_joint
    bpy.context.scene.collection.objects.link(fo)

    # Sculpted Curved Flame-Wing Tuft at Elbow (3 broad S-curled flame blades, NOT straight broom needles!)
    bm_sp = bmesh.new()
    uv_sp = bm_sp.loops.layers.uv.new("UVMap")
    for k in range(3):
        sp = [
            Vector((
                -0.11 * j,
                side * (0.025 * j + 0.008 * j * j),
                (k - 1.0) * 0.042 * j + 0.024 * (j ** 1.65),
            )) * scale_mul
            for j in range(6)
        ]
        add_swept_tube(bm_sp, sp, [lerp(0.052, 0.004, j / 5.0) * scale_mul for j in range(6)], segs=8, uv_layer=uv_sp, flute_amp=0.14, flute_freq=4, flat_ratio=0.34)
    me_sp = bpy.data.meshes.new(name + "_FlameWing")
    bm_sp.to_mesh(me_sp)
    bm_sp.free()
    spo = bpy.data.objects.new(name + "_FlameWing", me_sp)
    spo.data.materials.append(mats["flame"])
    sub_s = spo.modifiers.new("SmoothWing", 'SUBSURF')
    sub_s.levels = 1
    sub_s.render_levels = 1
    spo.parent = el_joint
    bpy.context.scene.collection.objects.link(spo)

    # Large Splayed Eagle-Dragon Foot with 5 Bold Hooked Golden Talons (just like VIET NAM DRAGON step_16!)
    bm_c = bmesh.new()
    bmesh.ops.create_uvsphere(bm_c, u_segments=12, v_segments=8, radius=0.068 * scale_mul)
    uv_c = bm_c.loops.layers.uv.new("UVMap")
    for fa in (-0.82, -0.28, 0.24, 0.78):
        cp = []
        for k in range(9):
            kt = k / 8.0
            reach = 0.34 * math.sin(kt * math.pi * 0.60)
            hook_z = 0.055 * math.sin(kt * math.pi) - 0.26 * (kt ** 2.15)
            cp.append(Vector((math.cos(fa) * reach, side * math.sin(fa) * reach * 0.92, hook_z)) * scale_mul)
        add_swept_tube(bm_c, cp, [lerp(0.040, 0.004, kt ** 0.80) * scale_mul for kt in [k / 8.0 for k in range(9)]], segs=8, uv_layer=uv_c)
    dp = [Vector((-0.20 * math.sin((k / 6.0) * 1.3), -side * 0.09 * (k / 6.0), -0.18 * ((k / 6.0) ** 1.8))) * scale_mul for k in range(7)]
    add_swept_tube(bm_c, dp, [lerp(0.034, 0.004, k / 6.0) * scale_mul for k in range(7)], segs=7, uv_layer=uv_c)
    me_c = bpy.data.meshes.new(name + "_Talons")
    bm_c.to_mesh(me_c)
    bm_c.free()
    co_obj = bpy.data.objects.new(name + "_Talons", me_c)
    co_obj.data.materials.append(mats["ornament"])
    co_obj.parent = wr_joint
    bpy.context.scene.collection.objects.link(co_obj)

    return (sh_root, el_joint, wr_joint)

# ==================== Physical Displaced Body + Overhauled 3D Cloud/Lightning/Qi VFX Builders ====================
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
    disp.strength = 0.028
    bpy.context.scene.collection.objects.link(obj)
    return obj

def build_qi_particle(name, tier_idx, mats):
    bm = bmesh.new()
    pts = [Vector((0, 0, -0.5)), Vector((0, 0, -0.15)), Vector((0, 0, 0.2)), Vector((0, 0, 0.5))]
    rads = [0.0005, 0.0032, 0.0022, 0.0005]
    add_swept_tube(bm, pts, rads, segs=5)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    mat_choice = mats["qi_hot"] if tier_idx == 0 else (mats["qi_gold"] if tier_idx == 1 else mats["qi_crimson"])
    obj.data.materials.append(mat_choice)
    bpy.context.scene.collection.objects.link(obj)
    return obj

QI_RIBBON_SEGS = 52
def build_curved_qi_ribbon(name, mats):
    """Smooth 3D curved helical golden Dragon-Qi energy stream (curves along the 3D helix — ZERO straight matchsticks!)."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    pts = [Vector((0, 0, -0.1 * k)) for k in range(QI_RIBBON_SEGS)]
    rads = [0.002 + 0.028 * math.sin((k / (QI_RIBBON_SEGS - 1)) * math.pi) for k in range(QI_RIBBON_SEGS)]
    add_swept_tube(bm, pts, rads, segs=6, uv_layer=uv_layer, flat_ratio=0.35)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.data.materials.append(mats["qi_ribbon"])
    sub = obj.modifiers.new("SmoothQi", 'SUBSURF')
    sub.levels = 1
    sub.render_levels = 1
    bpy.context.scene.collection.objects.link(obj)
    return obj

def build_forked_lightning_tree(name, mats):
    """True branching 3D lightning tree: 1 main trunk (BOLT_SEGS) + 2 forked sub-branches (BOLT_SEGS//2 each)!"""
    bm = bmesh.new()
    # Trunk: BOLT_SEGS rings of 5 verts
    pts_t = [Vector((0, 0, 0.04 * k)) for k in range(BOLT_SEGS)]
    rads_t = [lerp(0.0045, 0.0010, abs(k - BOLT_SEGS * 0.4) / (BOLT_SEGS * 0.6)) for k in range(BOLT_SEGS)]
    add_swept_tube(bm, pts_t, rads_t, segs=5)
    # 2 Forked sub-branches: B_SUB = 11 rings of 5 verts each
    B_SUB = 11
    for _ in range(2):
        pts_b = [Vector((0.02 * k, 0, 0.03 * k)) for k in range(B_SUB)]
        rads_b = [lerp(0.0028, 0.0005, k / (B_SUB - 1)) for k in range(B_SUB)]
        add_swept_tube(bm, pts_b, rads_b, segs=5)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.data.materials.append(mats["bolt"])
    bpy.context.scene.collection.objects.link(obj)
    return obj

def build_3d_cloud_banks(mats):
    """
    16 localized 3D billowing volumetric cloud-bank ellipsoids along the skyward climb + emblem horizon,
    PLUS 1 central god-ray scattering sphere behind VIE CLIENT!
    """
    cloud_specs = [
        # Lower eruption cloud deck (Z = 1.5 .. 4.5m)
        (-2.8, -1.2,  2.2, (3.6, 2.6, 1.5)),
        ( 2.9, -0.8,  3.4, (3.8, 2.5, 1.6)),
        ( 0.2,  1.8,  4.8, (4.2, 2.8, 1.7)),
        # Mid-sky thunderhead cloud deck (Z = 7.0 .. 11.5m)
        ( 3.1, -1.4,  7.4, (3.9, 2.6, 1.7)),
        (-2.9, -0.6,  8.8, (3.7, 2.6, 1.6)),
        ( 0.4,  1.9, 10.4, (4.5, 3.0, 1.8)),
        # Upper storm-break cloud deck (Z = 13.0 .. 16.8m)
        (-3.2, -1.0, 13.2, (3.8, 2.7, 1.6)),
        ( 3.0, -0.5, 14.8, (3.9, 2.6, 1.6)),
        (-0.3,  2.2, 16.4, (4.6, 3.0, 1.7)),
        # Celestial horizon cloud-sea framing the Floating Guardian Arena (Z = 17.6 .. 22.0m, behind/around crest!)
        (-4.2,  2.6, LOGO_Z - 1.6, (3.8, 2.4, 1.3)),
        ( 4.2,  2.6, LOGO_Z - 1.5, (3.8, 2.4, 1.3)),
        (-3.8,  3.2, LOGO_Z + 1.8, (3.6, 2.4, 1.4)),
        ( 3.8,  3.2, LOGO_Z + 1.7, (3.6, 2.4, 1.4)),
        ( 0.0,  3.6, LOGO_Z + 2.5, (4.8, 2.5, 1.4)),
    ]
    clouds = []
    for idx, (cx, cy, cz, csc) in enumerate(cloud_specs):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1.0, location=(cx, cy, cz))
        co = bpy.context.active_object
        co.name = f"VolumetricCloudBank_{idx:02d}"
        co.scale = (csc[0] * 1.48, csc[1] * 1.35, csc[2] * 0.90)
        co.data.materials.append(mats["cloud_puff"])
        clouds.append((co, Vector((cx, cy, cz))))

    # Backlit Mist Halo Sphere placed strictly BEHIND `VieLogoPlane` (Y = +2.4, Y_min = +1.1 > 0 -> zero haze over red logo!)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1.0, location=(0.0, 2.4, LOGO_Z + 0.1))
    gr_vol = bpy.context.active_object
    gr_vol.name = "EmblemGodRayMistSphere"
    gr_vol.scale = (4.2, 1.3, 3.4)
    gr_vol.data.materials.append(mats["godray_vol"])
    return clouds, gr_vol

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

    bpy.ops.mesh.primitive_torus_add(major_segments=96, minor_segments=16, major_radius=1.32, minor_radius=0.020, location=(0, 0.03, 0.16), rotation=(math.pi * 0.5, 0.0, 0.0))
    ring1 = bpy.context.active_object
    ring1.name = "AstrolabeRingInner"
    ring1.data.materials.append(mats["ring"])
    for p in ring1.data.polygons:
        p.use_smooth = True
    ring1.parent = group

    bpy.ops.mesh.primitive_torus_add(major_segments=96, minor_segments=14, major_radius=1.46, minor_radius=0.012, location=(0, 0.06, 0.16), rotation=(math.pi * 0.5 + 0.22, 0.16, 0.0))
    ring2 = bpy.context.active_object
    ring2.name = "AstrolabeRingOuter"
    ring2.data.materials.append(mats["ring"])
    for p in ring2.data.polygons:
        p.use_smooth = True
    ring2.parent = group

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    s = 1.00
    v0, v1, v2, v3 = bm.verts.new((-s, -0.01, -s + 0.16)), bm.verts.new((s, -0.01, -s + 0.16)), bm.verts.new((s, -0.01, s + 0.16)), bm.verts.new((-s, -0.01, s + 0.16))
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

# ==================== Multi-Bend Sinuous Vietnamese S-Wave Spine Engine (100% Glitch-Free) ====================
def build_glitch_free_master_spine():
    """
    MULTI-BEND VIETNAMESE S-COIL TRAJECTORY (`Rong Viet Uon Luon Nhieu Khuc`):
      - Ascent (`ctrl[0..7]`): Bold double-S vertical climb (just like VIET NAM DRAGON step_16!).
      - Guardian Coil (`ctrl[8..17]`): Multi-arch Vietnamese S-wave framing `VIE CLIENT` — NOT a plain round O-hoop!
        * Tail Fin flares regally at upper-left-back -> rises in an arch over top-left -> dips slightly top-center
          -> rises over upper-right backlit god-ray -> curves wide out right (`X = +3.05`) -> dips and undulates in a
          double-S wave across the lower front (`Z = LOGO_Z - 0.85 -> -0.52 -> -0.82`) cleanly above `VIE CLIENT`
          -> sweeps out left (`X = -3.05`) and arches into an S-curved Vietnamese Cobra-Dragon Neck (`ctrl[15..16]`)
          with the Head (`ctrl[16]`) poised proudly upper-left facing right across the emblem!
    """
    ctrl = [
        Vector((-2.3,  0.9, -27.5)),  # 0: deep abyss anchor (guarantees s_t0 > BODY_LEN + 1.0m!)
        Vector(( 2.4,  0.5, -21.0)),  # 1: S-bend R
        Vector((-2.3,  0.0, -14.5)),  # 2: S-bend L
        Vector(( 2.2, -0.6,  -8.4)),  # 3: S-bend R
        Vector((-2.1, -1.3,  -2.6)),  # 4: pre-launch S-bend L
        Vector(( 2.3, -1.5,   2.5)),  # 5: t=0.0s head surges past lower-right cloud bank!
        Vector((-2.6, -0.9,   7.6)),  # 6: wide Vietnamese S-wave left through mid thunderheads
        Vector(( 2.5, -0.1,  12.4)),  # 7: wide Vietnamese S-wave right
        Vector((-2.7,  0.9,  16.6)),  # 8: wide Vietnamese S-wave left flowing smoothly up-right into Guardian Coil!
        # --- Enters Multi-Bend Vietnamese S-Wave Guardian Coil around (0, 0, LOGO_Z = 19.85)! ---
        Vector((-1.55,  1.65, LOGO_Z + 1.30)),  # 9: tail entry
        Vector(( 0.45,  1.85, LOGO_Z + 1.90)),  # 10: upper crown arch
        Vector(( 2.45,  1.35, LOGO_Z + 1.30)),  # 11: upper-right backlit god-ray crest (9-lobed tail fin fans out here!)
        Vector(( 3.10,  0.55, LOGO_Z + 0.18)),  # 12: outer-right wide S-loop! (hind legs clear well above 'T'!)
        Vector(( 1.65, -0.45, LOGO_Z - 0.54)),  # 13: lower-right S-trough
        Vector(( 0.00, -0.95, LOGO_Z - 0.22)),  # 14: center S-crest rising IN FRONT of lower astrolabe ring!
        Vector((-1.75, -1.05, LOGO_Z - 0.56)),  # 15: lower-left S-trough (cleanly above VIE CLIENT!)
        Vector((-3.02, -0.85, LOGO_Z + 0.22)),  # 16: outer-left muscular chest S-arch!
        Vector((-2.40, -0.75, LOGO_Z + 1.26)),  # 17: s_end = Regal S-necked Vietnamese Dragon Head upper-left!
        Vector((-1.40, -0.58, LOGO_Z + 1.56)),  # 18: forward tangent aimed heroically right-upward!
    ]

    M = len(ctrl) - 1
    DENSE = 7000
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

    d_pts = np.gradient(pts, axis=0)
    T_master = d_pts / np.maximum(np.linalg.norm(d_pts, axis=1, keepdims=True), 1e-9)

    ref_up = Vector((0.0, -0.88, 0.4750)).normalized()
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
    print(f"[SPINE_FRAME] min |ref_up x T| = {min_cross:.4f} (must be > 0.25)")
    assert min_cross > 0.25, f"ref_up too close to tangent! min_cross={min_cross}"

    dT_ds = np.gradient(T_master, arc, axis=0)
    curv_lat = np.sum(dT_ds * B_master, axis=1)
    bank_raw = np.clip(-curv_lat * 0.36, -0.30, 0.30) * (np.linspace(1.0, 0.0, DENSE) ** 0.65)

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

    s_t0 = arc_at_ctrl(5.05)
    s_end = arc_at_ctrl(17.0)  # Exact Guardian Head Pose at ctrl[17]!
    # Position tail end at ctrl[10.75] (UPPER-RIGHT above the astrolabe ring!) so the 9-lobed Flared Flame Tail Fin
    # fans out in full view on the upper-right, balancing the Dragon Head on the upper-left!
    BODY_LEN = s_end - arc_at_ctrl(10.75)
    assert s_t0 > BODY_LEN + 0.5, f"Tail would clamp at t=0! s_t0={s_t0:.2f} BODY_LEN={BODY_LEN:.2f}"

    T_STEPS = 1200
    ts = np.linspace(0.0, LOOP_START_SEC, T_STEPS)
    v_raw = np.zeros_like(ts)
    for idx, tv in enumerate(ts):
        accel = 0.42 + 0.95 * smoothstep(0.0, 2.50, tv)
        brake = 1.0 - smootherstep(3.45, LOOP_START_SEC, tv)
        v_raw[idx] = accel * brake

    dt = ts[1] - ts[0]
    v_raw *= (s_end - s_t0) / (np.sum(v_raw) * dt)
    s_table = s_t0 + np.cumsum(v_raw) * dt
    s_table[0] = s_t0
    s_table[-1] = s_end
    v_raw[-1] = 0.0

    omega_loop = (math.tau * 2.0) / LOOP_DUR_SEC
    om_table = np.zeros_like(ts)
    for idx, tv in enumerate(ts):
        extra = (1.55 * omega_loop) * (1.0 - smootherstep(3.4, 5.7, tv))
        om_table[idx] = omega_loop + extra
    ph_table = np.cumsum(om_table) * dt
    ph_table -= ph_table[-1]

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

        # Flowing Vietnamese S-ripple (accentuates the multi-bend S-arches cleanly without high-freq fish wiggle!)
        climb_amp = (1.0 - float_env) * (0.06 + 0.24 * (S_GRID ** 1.12))
        float_amp = float_env * (0.04 + 0.16 * (S_GRID ** 1.08))
        amp = climb_amp + float_amp

        lat_off = np.sin(S_GRID * 6.4 - w_ph) * amp
        vrt_off = np.cos(S_GRID * 5.2 - slow_ph) * (amp * 0.44)

        lev_x = float_env * math.sin(slow_ph) * 0.08
        lev_z = float_env * (math.cos(slow_ph) * 0.11 + np.sin(S_GRID * 4.8 - slow_ph) * 0.08)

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
            q_rip = Quaternion(tf, math.sin(S_GRID[i] * 5.6 - w_ph) * 0.08)
            nf = (q_rip @ nf).normalized()
            bf = nf.cross(tf).normalized()
            nf = tf.cross(bf).normalized()
            tangents.append(tf)
            normals.append(nf)
            binormals.append(bf)

        return P_final, tangents, normals, binormals, spd, w_ph, slow_ph, float_env

    return eval_kinematics, BODY_LEN

# ==================== Build Scene, Ray-Split Metallic Gold World & Overhauled VFX ====================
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
scene.cycles.volume_step_rate = 2.20
scene.cycles.volume_max_steps = 22
scene.render.use_motion_blur = False
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.view_settings.exposure = -0.32

comp_ng = bpy.data.node_groups.new("CinemaOpticalGlow", 'CompositorNodeTree')
comp_ng.interface.new_socket(name='Image', in_out='OUTPUT', socket_type='NodeSocketColor')
scene.compositing_node_group = comp_ng
c_rl = comp_ng.nodes.new("CompositorNodeRLayers")
c_gl = comp_ng.nodes.new("CompositorNodeGlare")
c_gl.inputs['Type'].default_value = 'Fog Glow'
c_gl.inputs['Quality'].default_value = 'High'
c_gl.inputs['Threshold'].default_value = 3.60
c_gl.inputs['Strength'].default_value = 0.14
c_gl.inputs['Size'].default_value = 0.38
c_out = comp_ng.nodes.new("NodeGroupOutput")
comp_ng.links.new(c_rl.outputs['Image'], c_gl.inputs['Image'])
comp_ng.links.new(c_gl.outputs['Image'], c_out.inputs['Image'])

world = bpy.data.worlds.new("ImperialCrimsonGoldWorld")
scene.world = world
wnt = world.node_tree
wnt.nodes.clear()
w_out = wnt.nodes.new("ShaderNodeOutputWorld")
lp_w = wnt.nodes.new("ShaderNodeLightPath")
mix_w = wnt.nodes.new("ShaderNodeMixShader")

w_bg_cam = wnt.nodes.new("ShaderNodeBackground")
w_bg_cam.inputs['Strength'].default_value = 0.48
tc_w = wnt.nodes.new("ShaderNodeTexCoord")
vor_w = wnt.nodes.new("ShaderNodeTexVoronoi")
vor_w.inputs['Scale'].default_value = 340.0
wnt.links.new(tc_w.outputs['Generated'], vor_w.inputs['Vector'])
sramp = wnt.nodes.new("ShaderNodeValToRGB")
sramp.color_ramp.elements[0].position = 0.0
sramp.color_ramp.elements[0].color = (0.94, 0.86, 0.72, 1.0)
sramp.color_ramp.elements[1].position = 0.018
sramp.color_ramp.elements[1].color = (0.002, 0.002, 0.006, 1.0)
wnt.links.new(vor_w.outputs['Distance'], sramp.inputs['Fac'])
wnt.links.new(sramp.outputs['Color'], w_bg_cam.inputs['Color'])

# High-Contrast Studio Softbox Glossy Reflection Dome (dark obsidian gaps + crisp warm/cool studio light strips
# so 24K antique gold & crimson scales have authentic sculptural dark-vs-light reflections, NEVER uniform beige plastic!)
w_bg_gold = wnt.nodes.new("ShaderNodeBackground")
w_bg_gold.inputs['Strength'].default_value = 0.78
wave_w = wnt.nodes.new("ShaderNodeTexWave")
wave_w.wave_type = 'BANDS'
wave_w.bands_direction = 'DIAGONAL'
wave_w.inputs['Scale'].default_value = 1.35
wave_w.inputs['Distortion'].default_value = 1.2
wnt.links.new(tc_w.outputs['Generated'], wave_w.inputs['Vector'])
gramp = wnt.nodes.new("ShaderNodeValToRGB")
gramp.color_ramp.elements[0].position = 0.00
gramp.color_ramp.elements[0].color = (0.012, 0.006, 0.008, 1.0)   # deep dark studio shadow gap
eg_1 = gramp.color_ramp.elements.new(0.42)
eg_1.color = (0.035, 0.015, 0.018, 1.0)                           # rich dark crimson-umber reflection
eg_2 = gramp.color_ramp.elements.new(0.76)
eg_2.color = (0.620, 0.340, 0.095, 1.0)                           # warm studio softbox gold band
gramp.color_ramp.elements[3].position = 0.96
gramp.color_ramp.elements[3].color = (0.950, 0.720, 0.320, 1.0)   # crisp specular studio strip
wnt.links.new(wave_w.outputs['Fac'], gramp.inputs['Fac'])
wnt.links.new(gramp.outputs['Color'], w_bg_gold.inputs['Color'])

wnt.links.new(lp_w.outputs['Is Glossy Ray'], mix_w.inputs['Fac'])
wnt.links.new(w_bg_cam.outputs['Background'], mix_w.inputs[1])
wnt.links.new(w_bg_gold.outputs['Background'], mix_w.inputs[2])
wnt.links.new(mix_w.outputs['Shader'], w_out.inputs['Surface'])

imgs = generate_all_textures()
mats = build_materials(imgs)

cloud_banks, godray_vol_sphere = build_3d_cloud_banks(mats)
head_rig, jaw_rig, head_obj, head_rest_co, head_jaw_w, throat_light = build_dragon_head_rig(mats)
body_obj = build_displaced_body(mats)
mane_obj, mane_anchors = build_sculpted_flame_mane(mats)
dorsal_crests = [build_serrated_flame_dorsal_tooth(f"GoldFlameSpine_{i:02d}", mats) for i in range(CREST_COUNT)]
tail_fin, tail_anchors = build_flared_9lobe_tail_fin(mats)
whisker_l = build_whisker_mesh("WhiskerL", mats)
whisker_r = build_whisker_mesh("WhiskerR", mats)
limb_fl = build_articulated_limb("LimbFL", 1.0, 1.24, mats)
limb_fr = build_articulated_limb("LimbFR", -1.0, 1.24, mats)
limb_bl = build_articulated_limb("LimbBL", 1.0, 1.12, mats)
limb_br = build_articulated_limb("LimbBR", -1.0, 1.12, mats)
emblem_group, outer_astrolabe = build_openwork_emblem(mats)

qi_particles = []
for i in range(QI_PARTICLE_COUNT):
    tier_i = 0 if (i % 5 == 0) else (1 if (i % 2 == 0) else 2)
    qo = build_qi_particle(f"DragonQi_{i:03d}", tier_i, mats)
    ang_s = i * 2.39996
    rad_s = 0.70 + ((i * 11) % 19) * 0.22
    z_seed = (i / QI_PARTICLE_COUNT) * 22.0 - 2.0
    spd_s = 0.8 + ((i * 7) % 9) * 0.14
    qi_particles.append((qo, tier_i, ang_s, rad_s, z_seed, spd_s))

lightning_trees = [build_forked_lightning_tree(f"ForkedThunder_{i:02d}", mats) for i in range(BOLT_COUNT)]
qi_ribbons = [build_curved_qi_ribbon(f"DragonQiRibbon_{i}", mats) for i in range(2)]

# ==================== Jewelry-Grade Gold + Cloud-Internal Dragon Aura Lighting ====================
def make_area(name, energy, size, color):
    ld = bpy.data.lights.new(name, type='AREA')
    ld.energy = energy
    ld.size = size
    ld.color = color
    lo = bpy.data.objects.new(name, ld)
    scene.collection.objects.link(lo)
    return lo

gold_key = make_area("ImperialWarmKey", 1040.0, 5.00, (1.0, 0.88, 0.72))
moon_rim = make_area("CelestialMoonRim", 1520.0, 3.40, (0.76, 0.86, 1.0))
amber_fill = make_area("WarmCrimsonGoldFill", 560.0, 4.40, (1.0, 0.56, 0.22))

godray_d = bpy.data.lights.new("CelestialGodRaySpot", type='SPOT')
godray_d.energy = 7400.0
godray_d.color = (1.0, 0.48, 0.16)
godray_d.spot_size = 0.78
godray_d.spot_blend = 0.62
godray_d.shadow_soft_size = 0.35
godray_spot = bpy.data.objects.new("CelestialGodRaySpot", godray_d)
scene.collection.objects.link(godray_spot)

# Traveling Cloud-Internal Backlight (placed deep BEHIND the dragon at Y = +2.8 inside clouds so 0 front glare!)
aura_d = bpy.data.lights.new("DragonCloudAuraLight", type='POINT')
aura_d.color = (1.0, 0.38, 0.12)
aura_d.energy = 950.0
aura_d.shadow_soft_size = 1.80
dragon_aura_light = bpy.data.objects.new("DragonCloudAuraLight", aura_d)
scene.collection.objects.link(dragon_aura_light)

# Distant Celestial Cloud Sea Backlights (Y = +6.4, large soft radius -> velvet-smooth denoised cloud silhouettes!)
cloud_rim_l_d = bpy.data.lights.new("CloudHorizonBackL", type='POINT')
cloud_rim_l_d.color = (0.95, 0.34, 0.12)
cloud_rim_l_d.energy = 1400.0
cloud_rim_l_d.shadow_soft_size = 3.4
cloud_rim_l = bpy.data.objects.new("CloudHorizonBackL", cloud_rim_l_d)
cloud_rim_l.location = (-4.8, 6.4, LOGO_Z + 1.2)
scene.collection.objects.link(cloud_rim_l)

cloud_rim_r_d = bpy.data.lights.new("CloudHorizonBackR", type='POINT')
cloud_rim_r_d.color = (0.52, 0.68, 1.0)
cloud_rim_r_d.energy = 1350.0
cloud_rim_r_d.shadow_soft_size = 3.4
cloud_rim_r = bpy.data.objects.new("CloudHorizonBackR", cloud_rim_r_d)
cloud_rim_r.location = (4.8, 6.4, LOGO_Z + 1.2)
scene.collection.objects.link(cloud_rim_r)

flash_d = bpy.data.lights.new("StormLightningFlash", type='POINT')
flash_d.color = (1.0, 0.78, 0.36)
flash_d.energy = 0.0
flash_d.shadow_soft_size = 0.45
storm_flash = bpy.data.objects.new("StormLightningFlash", flash_d)
scene.collection.objects.link(storm_flash)

cam_data = bpy.data.cameras.new("CinemaCam")
cam_data.lens = 43.0
cam_data.clip_end = 150.0
cam_data.dof.use_dof = True
cam_data.dof.aperture_fstop = 3.8
cam_obj = bpy.data.objects.new("CinemaCam", cam_data)
scene.collection.objects.link(cam_obj)
scene.camera = cam_obj

eval_kinematics, MASTER_BODY_LEN = build_glitch_free_master_spine()
S_GRID = np.linspace(0.0, 1.0, RINGS, dtype=np.float64)
BODY_RADII = anatomical_radius_profile(S_GRID)
ANG_GRID = np.linspace(0.0, math.tau, RADIAL, endpoint=False, dtype=np.float64)
COS_A = np.cos(ANG_GRID)
SIN_A = np.sin(ANG_GRID)
PARASPINAL = 1.0 + 0.09 * np.maximum(0.0, COS_A) * (np.sin(ANG_GRID * 2.0) ** 2) - 0.04 * (np.maximum(0.0, COS_A) ** 6)
BELLY_FLAT = np.where(COS_A < -0.35, 0.88, 1.0)
CROSS_N_MUL = PARASPINAL * BELLY_FLAT
CROSS_B_MUL = 1.08 + 0.04 * np.sin(ANG_GRID) ** 2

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

    spine_pts = [Vector(spine_np[i]) for i in range(RINGS)]
    hT = tangents[0].copy()
    hN = normals[0].copy()
    hB = binormals[0].copy()

    gaze_w = smootherstep(4.20, 5.70, t) * 0.62 if not is_loop else 0.62
    if gaze_w > 0.001:
        gaze_pt = Vector((
            math.sin(slow_ph) * 0.18,
            -0.35,
            LOGO_Z + 0.05 + math.cos(slow_ph) * 0.12,
        ))
        to_crest = (gaze_pt - spine_pts[0]).normalized()
        hT_new = hT.lerp(to_crest, gaze_w).normalized()
        q_gaze = hT.rotation_difference(hT_new)
        hT = hT_new
        hN = (q_gaze @ hN).normalized()
        up_sky = Vector((0.0, -0.18, 0.9837))
        b_upright = up_sky.cross(hT).normalized()
        n_upright = hT.cross(b_upright).normalized()
        hN = hN.lerp(n_upright, min(1.0, gaze_w * 1.25)).normalized()
        hB = hN.cross(hT).normalized()
        hN = hT.cross(hB).normalized()

    q_nod = Quaternion(hB, math.sin(slow_ph) * 0.05 * float_env)
    hT = (q_nod @ hT).normalized()
    hN = (q_nod @ hN).normalized()
    hB = hN.cross(hT).normalized()

    head_basis = Matrix((hT, hB, hN)).transposed()
    head_rig.matrix_world = Matrix.Translation(spine_pts[0] - hT * 0.07) @ head_basis.to_4x4()

    # Heroic Roaring & Breathing Jaw (wider open poise like VIET NAM DRAGON step_16, jaw_rig moves tusks & chin beard!)
    roar_env = 0.0 if is_loop else (smootherstep(4.05, 4.50, t) * (1.0 - smootherstep(5.05, 5.75, t)))
    breath = math.sin(w_ph) * 0.042
    jaw_angle = lerp(0.06, 0.36, roar_env) + 0.12 * float_env + breath
    jaw_rig.rotation_euler = (0.0, jaw_angle, 0.0)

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
    throat_light.data.color = (1.0, 0.42, 0.10)
    throat_light.data.energy = 3.5 + roar_env * 14.0 + 4.5 * float_env

    # Sculpted Radiating Flame-Blade Mane (flares out in a regal fan crown like temple Rồng Việt Nam step_6!)
    mv = mane_obj.data.vertices
    m_segs = 8
    hw_mat = head_rig.matrix_world
    for si, (ax, ay, az, mlen, mang, tier) in enumerate(mane_anchors):
        root_w = hw_mat @ Vector((ax, ay, az))
        out_dir = (hw_mat.to_3x3() @ Vector((0.0, math.sin(mang), math.cos(mang)))).normalized()
        lat_dir = (hw_mat.to_3x3() @ Vector((0.0, math.cos(mang), -math.sin(mang)))).normalized()
        # Aerodynamic swept-back mane during vertical rocket climb -> regal fan crown in roar & floating guardian pose!
        fan_spread = lerp(0.15, 0.34, float_env) + 0.08 * tier + 0.16 * roar_env
        for k in range(MANE_SEGS):
            ks = k / (MANE_SEGS - 1)
            ni = min(22, int(ks * 18))
            s_scroll = math.sin(ks * math.pi * 1.08) * fan_spread * mlen
            tip_curl = (ks ** 2.2) * (0.06 + 0.12 * float_env)
            wave_m = math.sin(ks * 4.6 - w_ph + si * 0.55) * 0.055 * ks
            trail_dir = (-hT.lerp(tangents[ni], ks * 0.72)).normalized()
            c = root_w + trail_dir * (ks * mlen * 0.90) + out_dir * (s_scroll + tip_curl) + lat_dir * wave_m
            rad = lerp(0.068, 0.005, ks ** 0.75)
            for j in range(m_segs):
                a = (j / m_segs) * math.tau
                rm = rad * (1.0 + 0.16 * math.cos(a * 4.0))
                off = out_dir * (math.cos(a) * rm * 0.34) + lat_dir * (math.sin(a) * rm)
                mv[(si * MANE_SEGS + k) * m_segs + j].co = c + off
    mane_obj.data.update()

    # ICONIC FORWARD-SWEEPING VIETNAMESE DRAGON WHISKERS (Rau Rong Vuon Dai Ra Phia Truoc — just like VIET NAM DRAGON step_16!)
    # Sweeps boldly FORWARD (+hT), OUTWARD (±hB), and UPWARD (+hN) in a majestic double-S wave!
    # Bends slightly back under extreme climb G-force (1 - wind_tuck), unfurling proudly forward during roar & floating loop!
    wind_back = (1.0 - float_env) * clamp(speed / 12.0, 0.0, 0.55)
    for w_obj, side in ((whisker_l, 1.0), (whisker_r, -1.0)):
        anchor = hw_mat @ Vector((0.82, side * 0.115, 0.055))
        wv = w_obj.data.vertices
        segs = 6
        for k in range(WHISKER_SEGS):
            ks = k / (WHISKER_SEGS - 1)
            fwd_reach = lerp(1.35, 0.45, wind_back) * ks + 0.16 * math.sin(ks * math.pi * 1.5)
            side_reach = side * (0.10 + ks * 0.92 + 0.22 * math.sin(ks * math.pi * 2.1 - w_ph * 0.5))
            up_wave = 0.28 * math.sin(ks * math.pi * 1.85 - w_ph * 0.5) + ks * 0.26 * (1.0 - wind_back)
            whip = math.sin(ks * 6.8 - w_ph + side * 0.7) * 0.10 * ks
            c = anchor + hT * fwd_reach + hB * (side_reach + whip) + hN * up_wave
            rad = 0.009 if k == 0 else lerp(0.024, 0.003, (k - 1) / (WHISKER_SEGS - 2))
            for j in range(segs):
                a = (j / segs) * math.tau
                wv[k * segs + j].co = c + (hB * math.cos(a) + hN * math.sin(a)) * rad
        w_obj.data.update()

    # 72 Continuous Serrated Golden Flame-Tooth Dorsal Spine Blades
    for idx_s, cr_obj in enumerate(dorsal_crests):
        ri = int(lerp(5, RINGS - 8, idx_s / max(1, CREST_COUNT - 1)))
        s = ri / (RINGS - 1)
        r = float(BODY_RADII[ri])
        p, N, B, T = spine_pts[ri], normals[ri], binormals[ri], tangents[ri]
        fb = Matrix((T, B, N)).transposed()
        # Subtle rhythmic size modulation along S-waves
        sc = (0.18 + r * 1.05) * (1.10 - 0.36 * (s ** 1.3))
        cr_obj.matrix_world = Matrix.Translation(p + N * (r * 0.86)) @ fb.to_4x4() @ Matrix.Diagonal((sc, sc, sc, 1.0))

    # Broad Flared 9-Lobed Vietnamese Flame/Leaf Tail Fin (fans out wide in (tN, tB) plane like step_16 & step_6!)
    rt = RINGS - 2
    t_root = spine_pts[rt]
    tT, tB, tN = tangents[rt], binormals[rt], normals[rt]
    tv = tail_fin.data.vertices
    t_segs = 8
    for si, (u_fan, fan_ang, tlen, width_r) in enumerate(tail_anchors):
        # Fan out symmetrically in the dorsal-lateral sculptural plane!
        lobe_dir = (-tT * math.cos(fan_ang * 0.82) + tN * math.sin(fan_ang * 0.92) + tB * (u_fan * 0.28)).normalized()
        perp_flat = tB.cross(lobe_dir).normalized()
        perp_wide = lobe_dir.cross(perp_flat).normalized()
        for k in range(TAIL_SEGS):
            ks = k / (TAIL_SEGS - 1)
            s_curl = math.sin(ks * math.pi * 1.25 - w_ph * 0.6 + abs(u_fan) * 0.9) * 0.14 * (ks ** 1.2)
            c = t_root + lobe_dir * (ks * tlen) + perp_wide * (u_fan * 0.12 * (ks ** 1.5)) + perp_flat * s_curl
            rad = width_r * (0.45 + 0.75 * math.sin(ks * math.pi * 0.78)) * (1.0 - 0.88 * (ks ** 2.2))
            if k == TAIL_SEGS - 1:
                rad = 0.004
            for j in range(t_segs):
                a = (j / t_segs) * math.tau
                rm_t = rad * (1.0 + 0.15 * math.cos(a * 4.0))
                tv[(si * TAIL_SEGS + k) * t_segs + j].co = c + perp_wide * (math.cos(a) * rm_t) + perp_flat * (math.sin(a) * rm_t * 0.28)
    tail_fin.data.update()

    # 4 Proud Outreaching S-Bent Vietnamese Dragon Limbs (positioned at outer S-arches ring 28 & ring 124!)
    flare = roar_env + 0.45 * float_env
    tuck = (0.0 if is_loop else smoothstep(3.5, 10.5, speed)) * 0.55 * (1.0 - roar_env)
    l_ph = w_ph * 0.5
    for (sh_o, el_o, wr_o), ring_i, side, ph in (
        (limb_fl, 28, 1.0, 0.0),
        (limb_fr, 28, -1.0, math.pi * 0.85),
        (limb_bl, 124, 1.0, math.pi * 1.05),
        (limb_br, 124, -1.0, math.pi * 1.90),
    ):
        r = float(BODY_RADII[ring_i])
        lb = Matrix((tangents[ring_i], binormals[ring_i], normals[ring_i])).transposed()
        stroke = math.sin(l_ph + ph) * lerp(0.18, 0.09, float_env)
        sh_pitch = lerp(0.12, -0.28, tuck) + flare * 0.28 + stroke
        sh_out = side * (lerp(0.28, 0.06, tuck) + flare * 0.22 + stroke * 0.30)
        q_sh = Quaternion(binormals[ring_i], sh_pitch) @ Quaternion(normals[ring_i], sh_out)
        pos = spine_pts[ring_i] + binormals[ring_i] * (side * r * 0.82) - normals[ring_i] * (r * 0.22)
        sh_o.matrix_world = Matrix.Translation(pos) @ (q_sh.to_matrix() @ lb).to_4x4()
        el_flex = lerp(-0.18, 0.20, tuck) - flare * 0.22 + math.sin(l_ph + ph - 0.8) * lerp(0.16, 0.08, float_env)
        wr_flex = lerp(0.18, -0.15, tuck) + flare * 0.28 + math.sin(l_ph + ph - 1.5) * lerp(0.18, 0.10, float_env)
        el_o.rotation_euler = (0.0, el_flex, 0.0)
        wr_o.rotation_euler = (0.0, wr_flex, side * 0.24)

    # ==================== OVERHAULED 4-LAYER CELESTIAL & STORM VFX ====================
    # 1. Subtle billowing drift on 3D Cloud Banks (periodic in loop!)
    for idx_c, (co, base_pos) in enumerate(cloud_banks):
        drift_x = math.sin(slow_ph + idx_c * 1.3) * 0.28
        drift_z = math.cos(slow_ph + idx_c * 0.9) * 0.14
        co.location = (base_pos.x + drift_x, base_pos.y, base_pos.z + drift_z)

    # Traveling Cloud-Internal Backlight tracks BEHIND the dragon (`Y + 2.6`) inside clouds — ZERO front glare!
    dragon_aura_light.location = spine_pts[18] + Vector((0.0, 2.6, 0.2))
    dragon_aura_light.data.energy = lerp(1150.0, 420.0, float_env) + roar_env * 650.0

    # 2. Living Double-Helix Dragon-Qi Vortex & Rising Sacred Embers (ACTIVE IN BOTH CLIMB AND FLOATING LOOP!)
    b1 = math.exp(-(((t - 1.25) / 0.28) ** 2)) if not is_loop else 0.0
    b2 = math.exp(-(((t - 2.65) / 0.28) ** 2)) if not is_loop else 0.0
    b_roar = math.exp(-(((t - 4.45) / 0.34) ** 2)) if not is_loop else 0.0
    burst_mul = max(b1, b2, b_roar * 1.25)

    # 2a. Smooth 3D Curved Helical Crimson-Gold Dragon-Qi Energy Ribbons (subtle translucent aura in loop!)
    ribbon_alpha = lerp(0.58, 0.15, float_env) + roar_env * 0.22
    mats["qi_ribbon"].node_tree.nodes["QiRibbonAlpha"].inputs[1].default_value = clamp(ribbon_alpha, 0.0, 1.0)
    for r_idx, qr_obj in enumerate(qi_ribbons):
        qv = qr_obj.data.vertices
        q_segs = 6
        arm_off = r_idx * math.pi
        for k in range(QI_RIBBON_SEGS):
            ks = k / (QI_RIBBON_SEGS - 1)
            ri_k = min(RINGS - 2, int(lerp(6, RINGS - 6, ks)))
            sw = arm_off + ks * 9.5 - slow_ph * 2.0
            rad_h = float(BODY_RADII[ri_k]) * 1.55 + 0.34 * math.sin(ks * math.pi) + burst_mul * 0.45 * ks
            c = spine_pts[ri_k] + (normals[ri_k] * math.cos(sw) + binormals[ri_k] * math.sin(sw)) * rad_h
            r_tube = (0.002 + 0.024 * math.sin(ks * math.pi)) * lerp(1.15, 0.65, float_env)
            for j in range(q_segs):
                a = (j / q_segs) * math.tau
                off = normals[ri_k] * (math.cos(a) * r_tube) + binormals[ri_k] * (math.sin(a) * r_tube * 0.35)
                qv[k * q_segs + j].co = c + off
        qr_obj.data.update()

    # 2b. Crisp Glowing Golden Embers & Cinders (short natural sparks <= 0.11m, ZERO long straight matchsticks!)
    for idx_p, (qo, tier_i, ang_s, rad_s, z_seed, spd_s) in enumerate(qi_particles):
        qo.hide_render = False
        if idx_p < 90:
            cyc_speed = 1 + (idx_p % 2)
            ks = ((idx_p / 90.0) + (slow_ph / math.tau) * cyc_speed) % 1.0
            ri = min(RINGS - 2, int(ks * (RINGS - 4)))
            helix_arm = (idx_p % 2) * math.pi
            swirl = ang_s * 0.25 + helix_arm + ks * 10.5 - slow_ph * 2.0
            rr_climb = float(BODY_RADII[ri]) * 1.45 + ks * 0.80 + burst_mul * 1.15
            rr_float = float(BODY_RADII[ri]) * 1.55 + 0.36 * math.sin(ks * math.pi) + 0.14 * math.cos(slow_ph + idx_p)
            rr = lerp(rr_climb, rr_float, float_env)
            pos = spine_pts[ri] + (normals[ri] * math.cos(swirl) + binormals[ri] * math.sin(swirl)) * rr
            vel_dir = (-tangents[ri] + (normals[ri] * -math.sin(swirl) + binormals[ri] * math.cos(swirl)) * 0.55).normalized()
            stretch_climb = 0.045 + min(0.065, speed * 0.008) + burst_mul * 0.05
            stretch_float = 0.018 + 0.014 * (tier_i == 0)
            stretch = lerp(stretch_climb, stretch_float, float_env)
            thick = lerp(1.25, 1.55, float_env)
        else:
            if float_env < 0.98:
                rel_z = (((z_seed - t * 17.5 * spd_s) % 16.0) + 16.0) % 16.0 - 8.0
                wx = math.cos(ang_s + t * 0.4) * (rad_s * 1.35)
                wy = math.sin(ang_s + t * 0.4) * (rad_s * 1.05) - 1.2
                p_climb = Vector((wx, wy, spine_pts[10].z + rel_z))
            else:
                p_climb = Vector((0, 0, LOGO_Z))
            orb_a = slow_ph * (1 + (idx_p % 2)) + ang_s
            orb_r = 1.45 + (idx_p % 9) * 0.24
            orb_z = LOGO_Z - 1.2 + (((idx_p * 0.37) + (slow_ph / math.tau) * 2.0) % 1.0) * 3.2
            p_float = Vector((math.cos(orb_a) * orb_r * 1.25, math.sin(orb_a) * orb_r * 0.65, orb_z))

            pos = p_climb.lerp(p_float, float_env)
            vel_dir = Vector((math.sin(ang_s) * 0.12, 0.0, -1.0)).lerp(Vector((0.0, 0.0, 1.0)), float_env).normalized()
            stretch = lerp(0.065 + min(0.075, speed * 0.009), 0.018, float_env)
            thick = lerp(1.15, 1.55, float_env)

        qo.location = pos
        qo.rotation_euler = vel_dir.to_track_quat('Z', 'Y').to_euler()
        qo.scale = (thick, thick, max(0.016, stretch))

    # 3. Forked Branching 3D Golden Dragon-Lightning Trees (active in climb surge, roar climax, AND subtle celestial spark in loop!)
    frame_idx = scene.frame_current
    B_SUB = 11
    flash_power = 0.0
    for bi, b_obj in enumerate(lightning_trees):
        if not is_loop:
            surge_window = (0.75 < t < 4.95)
            on_now = surge_window and ((frame_idx + bi * 4) % 5 < 2)
        else:
            # Subtle regal golden lightning crackle on 1 bolt periodically during floating guardian loop
            loop_f = (frame_idx - 181) % LOOP_FRAMES
            on_now = (bi == 0 and (18 <= loop_f <= 21 or 78 <= loop_f <= 81))
        b_obj.hide_render = not on_now
        if on_now:
            seed_id = ((frame_idx - 181) % LOOP_FRAMES if is_loop else frame_idx) * 37 + bi * 101
            rng_b = np.random.default_rng(seed_id)
            ri_start = int(rng_b.integers(6, RINGS - 48))
            ri_end = min(RINGS - 4, ri_start + int(rng_b.integers(18, 36)))

            def midpoint_walk(n_pts, jitter):
                arr = np.zeros(n_pts, dtype=np.float64)
                st = n_pts - 1
                sc_j = jitter
                while st >= 2:
                    half = st // 2
                    for im in range(half, n_pts - 1, st):
                        arr[im] = 0.5 * (arr[im - half] + arr[im + half]) + rng_b.normal(0.0, sc_j)
                    st = half
                    sc_j *= 0.54
                return arr

            # Natural sky-arc lightning leaping outward from dragon aura into storm clouds (NO tangled wire zig-zag on body!)
            off_n = midpoint_walk(BOLT_SEGS, 0.085)
            off_b = midpoint_walk(BOLT_SEGS, 0.095)
            bv = b_obj.data.vertices
            segs = 5
            trunk_centers = []
            arc_side = 1.0 if (bi % 2 == 0) else -1.0
            p_start = spine_pts[ri_start] + normals[ri_start] * (float(BODY_RADII[ri_start]) * 1.15)
            p_end = (
                spine_pts[ri_end]
                + binormals[ri_end] * (arc_side * 1.35)
                + normals[ri_end] * (float(BODY_RADII[ri_end]) * 1.85 + 0.65)
            )
            bow_vec = (normals[ri_start] * 0.55 + binormals[ri_start] * (arc_side * 0.65)).normalized()
            for k in range(BOLT_SEGS):
                ks = k / (BOLT_SEGS - 1)
                ri_k = min(RINGS - 2, int(lerp(ri_start, ri_end, ks)))
                c = (
                    p_start.lerp(p_end, ks)
                    + bow_vec * (math.sin(ks * math.pi) * 0.52)
                    + normals[ri_k] * float(off_n[k])
                    + binormals[ri_k] * float(off_b[k])
                )
                trunk_centers.append((c, normals[ri_k], binormals[ri_k]))
                rad = lerp(0.0034, 0.0007, ks ** 0.85)
                for j in range(segs):
                    a = (j / segs) * math.tau
                    bv[k * segs + j].co = c + (normals[ri_k] * math.cos(a) + binormals[ri_k] * math.sin(a)) * rad

            # 2 Forked Sub-Branches arcing cleanly outward into the surrounding storm clouds!
            for sub_i, fork_k in enumerate((7, 15)):
                base_c, fN, fB = trunk_centers[fork_k]
                fork_dir = (fN * (0.55 + 0.35 * sub_i) + fB * (arc_side * (0.85 if sub_i == 0 else 0.45))).normalized()
                fn_w = midpoint_walk(B_SUB, 0.055)
                fb_w = midpoint_walk(B_SUB, 0.055)
                v_offset = (BOLT_SEGS + sub_i * B_SUB) * segs
                for k in range(B_SUB):
                    ks = k / (B_SUB - 1)
                    c_sub = base_c + fork_dir * (ks * 0.95) + fN * float(fn_w[k]) * ks + fB * float(fb_w[k]) * ks
                    rad_s2 = lerp(0.0020, 0.0004, ks)
                    for j in range(segs):
                        a = (j / segs) * math.tau
                        bv[v_offset + k * segs + j].co = c_sub + (fN * math.cos(a) + fB * math.sin(a)) * rad_s2

            b_obj.data.update()
            flash_power = max(flash_power, 95.0 if is_loop else 220.0)

    storm_flash.data.color = (1.0, 0.56, 0.18)
    storm_flash.location = spine_pts[14] + Vector((0.0, 1.8, -0.4))
    storm_flash.data.energy = flash_power + burst_mul * 240.0

    outer_astrolabe.rotation_euler = (math.pi * 0.5 + 0.22, 0.16, slow_ph)

    # ==================== Dynamic Chase Camera -> Wide Regal Multi-Bend Vietnamese Dragon Framing ====================
    breath_x = math.sin(slow_ph) * 0.08 * float_env
    breath_z = (math.cos(slow_ph) - 1.0) * 0.06 * float_env
    cam_bx = math.sin(slow_ph) * 0.20 * float_env
    cam_bz = (math.cos(slow_ph) - 1.0) * 0.08 * float_env

    if is_loop:
        look_tgt = Vector((breath_x, 0.0, LOGO_Z - 0.22 + breath_z))
        cam_pos = Vector((cam_bx, -11.2, LOGO_Z - 0.28 + cam_bz))
        cam_data.lens = 43.0
        focus_pt = Vector((0.0, -0.7, LOGO_Z))
    else:
        crest_blend = smootherstep(3.25, 5.20, t)
        # Look slightly lower down the dragon during climb so 2-3 full sinusoidal S-bends + legs + clouds stay in frame!
        chase_tgt = spine_pts[22] + Vector((0.0, 0.0, 0.75))
        final_tgt = Vector((breath_x, 0.0, LOGO_Z - 0.22 + breath_z))
        look_tgt = chase_tgt.lerp(final_tgt, crest_blend)

        cam_dist = lerp(9.4, 11.2, crest_blend)
        cam_z_drop = lerp(-3.0, -0.06, crest_blend)
        shake_amp = (0.09 * burst_mul + 0.032 * smoothstep(0.5, 3.6, t)) * (1.0 - crest_blend)
        sh_x = math.sin(t * 45.0) * shake_amp
        sh_z = math.cos(t * 57.0) * shake_amp
        cam_x = lerp(math.sin(t * 0.85) * 0.75, cam_bx, crest_blend) + sh_x
        cam_pos = Vector((cam_x, -cam_dist, look_tgt.z + cam_z_drop + cam_bz * crest_blend + sh_z))
        cam_data.lens = lerp(33.5, 43.0, crest_blend)
        focus_pt = spine_pts[10].lerp(Vector((0.0, -0.7, LOGO_Z)), crest_blend)

    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (look_tgt - cam_pos).to_track_quat('-Z', 'Y').to_euler()
    cam_data.dof.focus_distance = max(1.8, (focus_pt - cam_pos).length)

    def aim(lo, pos, tgt):
        lo.location = pos
        lo.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()

    aim(gold_key, (-7.4, -5.6, look_tgt.z + 5.6), look_tgt)
    aim(moon_rim, (8.0, 1.8, look_tgt.z + 3.8), look_tgt)
    aim(amber_fill, (2.2, -6.6, look_tgt.z - 4.6), look_tgt)

    fade = 1.0 if is_loop else ease_out_cubic(clamp((t - 4.10) / 1.05, 0.0, 1.0))
    emblem_group.hide_render = (fade <= 0.01)
    mats["aura"].node_tree.nodes["AuraFadeMult"].inputs[1].default_value = fade * 0.90
    mats["ring"].node_tree.nodes["Principled BSDF"].inputs['Alpha'].default_value = fade
    mats["word"].node_tree.nodes["Principled BSDF"].inputs['Alpha'].default_value = fade
    mats["logo"].node_tree.nodes["LogoFadeMult"].inputs[1].default_value = fade

    pulse = 1.0 + 0.12 * math.sin(slow_ph) * float_env
    godray_spot.data.energy = (3000.0 + fade * 4200.0) * pulse
    aim(godray_spot, (0.0, 6.8, look_tgt.z + 1.5), (0.0, -4.0, look_tgt.z - 0.3))

bpy.app.handlers.frame_change_pre.clear()
bpy.app.handlers.frame_change_pre.append(update_dragon_for_frame)

# ==================== Mathematical 300-Frame Motion Continuity & Glitch Audit ====================
def run_motion_audit():
    prev_spine = None
    prev_normals = None
    prev_binormals = None
    prev_astro_z = None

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

    assert min_len > MASTER_BODY_LEN * 0.88, f"Spine collapsed! min_len={min_len}"
    assert max_torsion_deg < 22.0, f"Torsional roll twist glitch detected! {max_torsion_deg} deg at frame {max_torsion_frame}"
    assert max_norm_deg < 28.0, f"Normal turn glitch detected! {max_norm_deg} deg at frame {max_norm_frame}"
    assert max_seam_180_step < 0.05, f"Discontinuity at t=6.0s seam! {max_seam_180_step}m"
    assert loop_wrap_step < 0.05, f"Loop wrap glitch f300->f181! {loop_wrap_step}m"
    assert exact_period_err < 1e-5, f"Loop not periodic! {exact_period_err}m"
    print("[MOTION_AUDIT_PASSED] ZERO GLITCHES ACROSS ALL 300 FRAMES!")

# ==================== Render Execution ====================
if MOTION_AUDIT_ONLY:
    run_motion_audit()
elif KEYFRAMES_ONLY:
    run_motion_audit()
    for kf in (20, 52, 92, 132, 154, 181, 240):
        scene.frame_set(kf)
        update_dragon_for_frame(scene)
        scene.render.filepath = os.path.join(KF_DIR, f"kf_{kf:03d}.png")
        bpy.ops.render.render(write_still=True)

    scene.frame_set(181)
    update_dragon_for_frame(scene)
    bpy.app.handlers.frame_change_pre.clear()
    hp = head_rig.matrix_world.translation
    h_fwd = (head_rig.matrix_world.to_3x3() @ Vector((1, 0, 0))).normalized()
    h_right = (head_rig.matrix_world.to_3x3() @ Vector((0, -1, 0))).normalized()
    c_tgt = hp + h_fwd * 0.12 + Vector((0, 0, 0.02))
    c_pos = c_tgt + h_fwd * 1.65 + h_right * 2.55 + Vector((0, 0, 0.32))
    cam_obj.location = c_pos
    cam_obj.rotation_euler = (c_tgt - c_pos).to_track_quat('-Z', 'Y').to_euler()
    cam_data.lens = 46.0
    cam_data.dof.focus_distance = (c_tgt - c_pos).length
    scene.render.filepath = os.path.join(KF_DIR, "kf_closeup.png")
    bpy.ops.render.render(write_still=True)
    print("[KEYFRAMES_V11_DONE]", KF_DIR)
else:
    run_motion_audit()
    for f in range(1, TOTAL_FRAMES + 1):
        scene.frame_set(f)
        update_dragon_for_frame(scene)
        scene.render.filepath = os.path.join(FRAME_DIR, f"frame_{f:04d}.png")
        bpy.ops.render.render(write_still=True)
    print("[FULL_RENDER_V11_DONE]", TOTAL_FRAMES, FRAME_DIR)
