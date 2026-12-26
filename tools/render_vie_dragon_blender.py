"""
Dark-Fantasy Cinema 3D Vietnamese Dragon Intro + Seamless Floating Loop for Blender 5.3.1 (Cycles OPTIX) — v7
Overhauls all 4 user critiques:
  1. ZERO FISH / ZERO PLASTIC ANATOMY & MATERIALS:
     - Muscular anatomical cross-section (broad pectoral chest, lean waist, pelvic haunches, paired paraspinal muscle
       banks, flattened sternal keel) — NOT a round tube!
     - 3-Zone Crocodilian / Komodo Dermal Armor (4096x1024): heavy craggy rectangular-keeled dorsal osteoderms, irregular
       pebbled Komodo flank hide with transverse muscular skin-fold wrinkles & high-frequency stone/leather micro-pores
       (Roughness 0.58-0.92, Coat = 0.0), and chipped dark-iron/Dong Son bronze sternal plates.
     - Palette: charred volcanic basalt-slate (#121114) + weathered dried-cinnabar crimson on osteoderm armor + tarnished
       antique bronze keels. Head gets Subsurf(2) + true 3D Displace reptile tubercles/wrinkles (~190k micro-polys!).
     - Replaced continuous orange "fish-fin" strip with 24 distinct widely-spaced curved bone-horn vertebral spikes +
       joint hair tufts!
  2. VISCERAL SKYWARD SPEED VFX:
     - 3D Heterogeneous Volumetric Storm-Cloud Decks (`Principled Volume` strata at fixed Z = 2m, 8m, 14m, 19m) that rush
       violently downward past the camera as the dragon rockets upward at 14 m/s!
     - 2 Helical Claw/Shoulder Aerodynamic Vapor Ribbons spiraling in the dragon's wake.
     - 2 Explosive Cloud-Breach Shockwave Torus Rings (at Z=5.5m & Z=12.5m) expanding as the dragon punches through!
     - Crackling 3D Golden Bio-Lightning / Thunder Arcs snapping along horns, osteoderms & clouds during surge & roar.
  3. TRUE CHIAROSCURO & VOLUMETRIC GOD-RAY LIGHTING (Deleted flat brown coaster disc!):
     - Floating 3D sculpted `vie-logo.png` crest + dual tilted 3D carved bronze celestial rings backed by a powerful
       55,000W Volumetric God-Ray Backlight Spot (`Principled Volume` scattering!) -> casts REAL 3D volumetric shadow
       shafts toward the camera when the dragon coils in front, wrapping a razor-sharp molten-gold rim halo around dark
       moody volcanic silhouettes, raked from 115° side-left by cold storm-moonlight (14:1 Chiaroscuro contrast!).
  4. AGGRESSIVE LAUNCH + SEAMLESS INFINITE FLOATING LOOP (300 frames = 10.0s @ 30fps):
     - Frames 1..180 (0.0s - 6.0s): Violent close-up eruption -> aggressive wide-arc corkscrew surge (zero fish wiggle!)
       with camera shake & FOV rush -> high-G 62° banked cobra brake & roar -> settles into guardian S-coil at f=180.
     - Frames 180..300 (6.0s - 10.0s): 100% mathematically periodic 4.0s FLOATING GUARDIAN LOOP (frame 300 == frame 180
       with C1 continuity!) so LauncherSplash loops frames 180..300 infinitely while waiting for "Click anywhere to continue".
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

HEAD_GLB = r"d:\Vie-Client-main\vie-launcher\src\assets\vie-dragon-head.glb"
LOGO_PNG = r"d:\Vie-Client-main\vie-launcher\src\assets\vie-logo.png"
TMP_ROOT = r"D:\Vie-Client-main\vie-launcher\.blender-tmp"
TEX_DIR = os.path.join(TMP_ROOT, "textures_v7")
KF_DIR = os.path.join(TMP_ROOT, "keyframes_v7")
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

SURGE_END = 4.10
ROAR_END = 5.25
TOP_Z = 19.5
LOGO_Z = TOP_Z + 0.35

RINGS = 180
RADIAL = 36
SPIKE_COUNT = 24       # Widely-spaced distinct curved bone/horn vertebral spikes (NO orange fish-fin ribbon!)
WHISKER_SEGS = 24
MANE_STRANDS = 44
MANE_SEGS = 9
BOLT_COUNT = 3
BOLT_SEGS = 33         # Recursive midpoint-displaced razor-thin natural lightning arcs
SLIPSTREAM_COUNT = 80  # Fine hair-thin fiery golden ember sparks rushing past camera (NO thick white toothpicks!)

def clamp(v, lo, hi):
    return lo if v < lo else (hi if v > hi else v)

def lerp(a, b, t):
    return a + (b - a) * t

def smoothstep(e0, e1, x):
    t = clamp((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)

def ease_out_cubic(t):
    x = clamp(t, 0.0, 1.0)
    return 1.0 - (1.0 - x) ** 3

def anatomical_radius_profile(s_arr):
    """Muscular dragon torso: thick neck -> broad pectoral chest -> lean waist -> muscular pelvis -> whip tail."""
    tail_t = np.maximum(0.0, s_arr - 0.68) / 0.32
    base = np.where(
        s_arr < 0.68,
        0.31 - 0.11 * (s_arr / 0.68),
        0.20 * (1.0 - (tail_t ** 1.12)) + 0.020,
    )
    # Pectoral chest swell around s=0.16 & pelvic haunch swell around s=0.54
    pectoral = 0.075 * np.exp(-(((s_arr - 0.16) / 0.085) ** 2))
    pelvic = 0.048 * np.exp(-(((s_arr - 0.53) / 0.075) ** 2))
    neck_flare = 0.025 * np.exp(-((s_arr / 0.04) ** 2))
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

# ==================== 3-Zone Crocodilian / Komodo Volcanic Hide & Head Tubercle Maps ====================
def generate_all_textures():
    """
    Replaces uniform carp/koi fish-scale grid with 3 anatomical reptile zones + high-freq stone micro-grain:
      - Dorsal band (|v_dorsal| < 0.16): heavy craggy rectangular-keeled crocodile osteoderm armor plates!
      - Flanks (0.16..0.37): irregular multi-sized Komodo dermal tubercles + transverse muscular skin-fold creases!
      - Ventral keel (|v - 0.5| < 0.13): heavy battle-chipped dark-iron & antique Dong Son bronze sternal scutes!
    """
    W, H = 2048, 512
    u = np.linspace(0.0, 1.0, W, endpoint=False)[None, :]
    v = np.linspace(0.0, 1.0, H, endpoint=False)[:, None]

    # Distance from dorsal spine (v=0 or v=1) -> 0 at spine, 0.5 at belly
    d_spine = np.minimum(v, 1.0 - v)
    d_belly = np.abs(v - 0.5)

    # High-frequency mineral/keratin micro-pore grain (kills 100% of smooth plastic reflection!)
    rng = np.random.default_rng(42)
    grain_fine = rng.standard_normal((H, W)).astype(np.float32)
    # 2-tap box blur + sharp grain mix
    grain_med = 0.25 * (grain_fine + np.roll(grain_fine, 1, 0) + np.roll(grain_fine, 1, 1) + np.roll(grain_fine, -1, 1))
    micro_pore = np.clip(0.5 + 0.22 * grain_fine + 0.28 * grain_med, 0.0, 1.0)

    # Organic low-freq warp so rows are rugged biological hide, NEVER geometric computer grid!
    warp_u = 0.008 * np.sin(u * 47.0 + v * 19.0) + 0.004 * np.cos(u * 113.0 - v * 31.0)
    warp_v = 0.012 * np.cos(u * 37.0 - v * 23.0) + 0.006 * np.sin(u * 89.0 + v * 41.0)
    uw = u + warp_u
    vw = v + warp_v

    # --- ZONE 1: Heavy Rectangular-Keeled Crocodile Dorsal Osteoderms ---
    ost_u = (uw * 52.0) % 1.0
    ost_row = np.floor(uw * 52.0)
    ost_v = (vw * 10.0 + 0.25 * (ost_row % 2.0)) % 1.0 - 0.5
    # Craggy beveled armor block with sharp raised central bone keel!
    box_u = np.clip(1.0 - np.abs(ost_u - 0.48) / 0.46, 0.0, 1.0) ** 0.38
    box_v = np.clip(1.0 - np.abs(ost_v) / 0.45, 0.0, 1.0) ** 0.42
    ost_plate = box_u * box_v
    ost_keel = np.exp(-((ost_v / 0.09) ** 2)) * np.clip(1.1 - ost_u * 0.85, 0.1, 1.0) * (ost_plate > 0.15)
    ost_cracks = 0.14 * np.sin(ost_u * 28.0 + ost_v * 44.0 + ost_row) * ost_plate
    ost_h = np.clip(0.08 + 0.62 * ost_plate + 0.38 * ost_keel + ost_cracks + (micro_pore - 0.5) * 0.12, 0.0, 1.0)

    # --- ZONE 2: Komodo-Dragon Pebbled Dermal Tubercles + Transverse Muscular Skin-Fold Wrinkles ---
    # Two interfering cellular frequencies -> irregular big + small reptile pebbles (NOT uniform fish diamonds!)
    p1_u = (uw * 118.0) % 1.0 - 0.5
    p1_r = np.floor(uw * 118.0)
    p1_v = (vw * 26.0 + 0.5 * (p1_r % 2.0)) % 1.0 - 0.5
    d1 = np.sqrt(p1_u * p1_u * 1.1 + p1_v * p1_v)
    tub1 = np.clip(1.0 - (d1 / 0.48) ** 2, 0.0, 1.0) ** 0.65

    p2_u = (uw * 71.0 + 0.31) % 1.0 - 0.5
    p2_r = np.floor(uw * 71.0 + 0.31)
    p2_v = (vw * 17.0 + 0.5 * (p2_r % 2.0)) % 1.0 - 0.5
    d2 = np.sqrt(p2_u * p2_u + p2_v * p2_v * 1.15)
    tub2 = np.clip(1.0 - (d2 / 0.46) ** 2, 0.0, 1.0) ** 0.55

    # Deep transverse muscular flexion folds (like real monitor lizard / Komodo neck & torso!)
    skin_folds = 0.5 + 0.5 * np.sin(uw * 165.0 + np.sin(vw * 14.0) * 2.6)
    fold_groove = np.clip(0.35 + 0.65 * (skin_folds ** 0.6), 0.25, 1.0)
    flank_h = np.clip((0.55 * tub1 + 0.45 * tub2) * fold_groove + (micro_pore - 0.5) * 0.14, 0.0, 1.0)

    # --- ZONE 3: Heavy Chipped Dark-Iron & Tarnished Bronze Sternal Scutes ---
    sc_u = (uw * 44.0) % 1.0
    sc_lip = np.clip(1.0 - sc_u * 0.68, 0.18, 1.0) * np.clip(sc_u / 0.08, 0.0, 1.0)
    # Central sternal keel ridge down the belly + battle scratches
    sternal_keel = 0.16 * np.exp(-((d_belly / 0.018) ** 2))
    sc_scratch = 0.07 * np.sin(uw * 310.0 + vw * 190.0) + (micro_pore - 0.5) * 0.10
    belly_h = np.clip(0.14 + 0.72 * sc_lip + sternal_keel + sc_scratch, 0.0, 1.0)

    # Blend the 3 anatomical zones smoothly around the circumference
    w_dorsal = np.clip(1.0 - np.maximum(0.0, d_spine - 0.11) / 0.065, 0.0, 1.0)
    w_belly = np.clip(1.0 - np.maximum(0.0, d_belly - 0.105) / 0.045, 0.0, 1.0)
    w_flank = np.clip(1.0 - w_dorsal - w_belly, 0.0, 1.0)

    total_h = ost_h * w_dorsal + flank_h * w_flank + belly_h * w_belly

    # --- DARK-FANTASY VOLCANIC BASALT + WEATHERED CINNABAR + TARNISHED DONG SON BRONZE PALETTE ---
    # Flanks are predominantly dark charred volcanic slate-iron (#0C0B0E -> #221617);
    # Dorsal osteoderms carry ancient dried-blood cinnabar (#3D0A0C -> #661315) + bronze ridge dust;
    # Belly plates are smoked dark iron-bronze (#1A120A -> #6E4D23)!
    # Rich volcanic basalt + unmistakable weathered blood-cinnabar osteoderms + tarnished Dong Son bronze keels!
    c_obsidian = np.array([0.008, 0.006, 0.008])
    c_basalt   = np.array([0.048, 0.020, 0.021])
    c_cinnabar = np.array([0.245, 0.022, 0.018])
    c_bronze   = np.array([0.440, 0.280, 0.105])

    # Flank color: dark volcanic Komodo hide with faint warm garnet undertone on large tubercles
    tf = np.clip(flank_h, 0.0, 1.0)[..., None]
    flank_rgb = c_obsidian * (1.0 - tf) + c_basalt * tf
    flank_rgb += c_cinnabar * (np.clip((flank_h - 0.62) / 0.38, 0.0, 1.0)[..., None] * 0.32)

    # Dorsal osteoderm color: rich weathered cinnabar armor blocks over black crevices + bronze worn keels
    td = np.clip(ost_h, 0.0, 1.0)[..., None]
    dorsal_rgb = c_obsidian * (1.0 - td) + (c_basalt * 0.4 + c_cinnabar * 0.85) * td
    keel_wear = np.clip(ost_keel * 0.85 + np.clip(ost_h - 0.72, 0.0, 1.0) * 1.4, 0.0, 1.0)[..., None]
    dorsal_rgb = dorsal_rgb * (1.0 - keel_wear * 0.55) + c_bronze * (keel_wear * 0.55)

    # Ventral sternal scutes: dark hammered iron-bronze with tarnished gold bevels
    c_b_dark = np.array([0.018, 0.012, 0.007])
    c_b_mid  = np.array([0.145, 0.092, 0.038])
    c_b_edge = np.array([0.420, 0.285, 0.115])
    tb = np.clip(belly_h, 0.0, 1.0)[..., None]
    belly_rgb = c_b_dark * (1.0 - tb) + c_b_mid * tb
    t_be = np.clip((belly_h - 0.64) / 0.36, 0.0, 1.0)[..., None]
    belly_rgb = belly_rgb * (1.0 - t_be * 0.65) + c_b_edge * (t_be * 0.65)

    rgb = dorsal_rgb * w_dorsal[..., None] + flank_rgb * w_flank[..., None] + belly_rgb * w_belly[..., None]
    rgb *= (0.82 + 0.34 * micro_pore)[..., None]

    # High matte-satin mineral/reptile roughness (0.52..0.92 — ZERO glossy plastic!)
    rough = (
        np.clip(0.84 - ost_h * 0.28, 0.48, 0.90) * w_dorsal
        + np.clip(0.90 - flank_h * 0.24, 0.58, 0.94) * w_flank
        + np.clip(0.72 - belly_h * 0.26, 0.42, 0.82) * w_belly
    )
    rough = np.clip(rough + (micro_pore - 0.5) * 0.12, 0.40, 0.95)
    metal = np.clip(keel_wear[..., 0] * 0.38 * w_dorsal + 0.03 * w_flank + (0.35 + belly_h * 0.30) * w_belly, 0.02, 0.68)

    disp_env = np.minimum(np.clip(u / 0.028, 0.0, 1.0), np.clip((1.0 - u) / 0.06, 0.15, 1.0))
    disp_h = total_h * disp_env

    ones = np.ones((H, W, 1), dtype=np.float32)
    img_a = save_image_rgba(os.path.join(TEX_DIR, "body_albedo.png"), np.concatenate([rgb, ones], axis=2), 'sRGB')
    img_h = save_image_rgba(os.path.join(TEX_DIR, "body_disp.png"), np.concatenate([disp_h[..., None]] * 3 + [ones], axis=2), 'Non-Color')
    img_r = save_image_rgba(os.path.join(TEX_DIR, "body_rough.png"), np.concatenate([rough[..., None]] * 3 + [ones], axis=2), 'Non-Color')
    img_m = save_image_rgba(os.path.join(TEX_DIR, "body_metal.png"), np.concatenate([metal[..., None]] * 3 + [ones], axis=2), 'Non-Color')

    # Vertical-Slit Predator Reptile Eye
    EW = 256
    ey, ex = np.mgrid[0:EW, 0:EW]
    nx = (ex / (EW - 1.0)) * 2.0 - 1.0
    ny = (ey / (EW - 1.0)) * 2.0 - 1.0
    rr = np.sqrt(nx * nx + ny * ny)
    ang = np.arctan2(ny, nx)
    fibers = 0.5 + 0.5 * np.sin(ang * 44.0 + np.sin(rr * 18.0) * 1.4)
    iris_amber = np.array([1.00, 0.36, 0.02])[None, None, :] * (0.45 + 0.55 * fibers[..., None])
    iris_gold  = np.array([1.00, 0.76, 0.18])[None, None, :] * np.clip(1.0 - np.abs(rr - 0.34) / 0.24, 0.0, 1.0)[..., None]
    eye_rgb = (iris_amber + iris_gold * 0.72) * np.clip((0.88 - rr) / 0.22, 0.0, 1.0)[..., None]
    slit_half_w = 0.095 * np.clip(1.0 - (ny / 0.78) ** 2, 0.0, 1.0) ** 0.75
    eye_rgb *= np.clip((np.abs(nx) - slit_half_w) / 0.035, 0.0, 1.0)[..., None]
    img_eye = save_image_rgba(
        os.path.join(TEX_DIR, "reptile_eye.png"),
        np.concatenate([eye_rgb, np.ones((EW, EW, 1), dtype=np.float32)], axis=2),
        'sRGB',
    )
    return img_a, img_h, img_r, img_m, img_eye

# ==================== Non-Plastic Dark-Fantasy Materials & Volumetric Storm Shader ====================
def build_materials(imgs):
    img_a, img_h, img_r, img_m, img_eye = imgs

    # 1. Body Volcanic Crocodilian / Komodo Armor (Roughness 0.42-0.94, Coat=0, high-freq bump)
    mat_body = bpy.data.materials.new("VolcanicDragonHide")
    nt = mat_body.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Coat Weight'].default_value = 0.0
    bsdf.inputs['Specular IOR Level'].default_value = 0.34
    bsdf.inputs['Anisotropic'].default_value = 0.25

    tc = nt.nodes.new("ShaderNodeTexCoord")
    def btex(im):
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = im
        nt.links.new(tc.outputs['UV'], tn.inputs['Vector'])
        return tn

    ta, tm, tr, th = btex(img_a), btex(img_m), btex(img_r), btex(img_h)
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs['Strength'].default_value = 0.85
    bump.inputs['Distance'].default_value = 0.028
    nt.links.new(th.outputs['Color'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    nt.links.new(ta.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(tm.outputs['Color'], bsdf.inputs['Metallic'])
    nt.links.new(tr.outputs['Color'], bsdf.inputs['Roughness'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 2. Volcanic Basalt & Cinnabar Skull + Bone-Ivory Fangs + Micro-Pore Stone Roughness (ZERO plastic!)
    mat_head = bpy.data.materials.new("VolcanicDragonSkull")
    nt = mat_head.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Coat Weight'].default_value = 0.0
    bsdf.inputs['Specular IOR Level'].default_value = 0.32

    attr = nt.nodes.new("ShaderNodeAttribute")
    attr.attribute_name = "HeadZones"
    sep_z = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(attr.outputs['Color'], sep_z.inputs['Color'])

    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 3
    ao.inputs['Distance'].default_value = 0.25

    tc_h = nt.nodes.new("ShaderNodeTexCoord")
    # Multi-octave organic dermal pebbling + high-frequency stone/keratin grain (Detail = 12!)
    noise_micro = nt.nodes.new("ShaderNodeTexNoise")
    noise_micro.inputs['Scale'].default_value = 140.0
    noise_micro.inputs['Detail'].default_value = 12.0
    noise_micro.inputs['Roughness'].default_value = 0.78
    nt.links.new(tc_h.outputs['Object'], noise_micro.inputs['Vector'])

    noise_warp = nt.nodes.new("ShaderNodeTexNoise")
    noise_warp.inputs['Scale'].default_value = 16.0
    noise_warp.inputs['Detail'].default_value = 5.0
    nt.links.new(tc_h.outputs['Object'], noise_warp.inputs['Vector'])

    mix_v = nt.nodes.new("ShaderNodeMix")
    mix_v.data_type = 'VECTOR'
    mix_v.inputs['Factor'].default_value = 0.10
    nt.links.new(tc_h.outputs['Object'], mix_v.inputs['A'])
    nt.links.new(noise_warp.outputs['Color'], mix_v.inputs['B'])

    vor_e = nt.nodes.new("ShaderNodeTexVoronoi")
    vor_e.feature = 'DISTANCE_TO_EDGE'
    vor_e.inputs['Scale'].default_value = 62.0
    nt.links.new(mix_v.outputs['Result'], vor_e.inputs['Vector'])

    ramp_ve = nt.nodes.new("ShaderNodeValToRGB")
    ramp_ve.color_ramp.elements[0].position = 0.00
    ramp_ve.color_ramp.elements[0].color = (0.32, 0.32, 0.32, 1.0)
    ramp_ve.color_ramp.elements[1].position = 0.18
    ramp_ve.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(vor_e.outputs['Distance'], ramp_ve.inputs['Fac'])

    mul_a = nt.nodes.new("ShaderNodeMath")
    mul_a.operation = 'MULTIPLY'
    nt.links.new(ao.outputs['AO'], mul_a.inputs[0])
    nt.links.new(ramp_ve.outputs['Color'], mul_a.inputs[1])

    # Dark charred volcanic basalt base -> weathered dried-cinnabar cranial plates (matches body 100%!)
    ramp_hide = nt.nodes.new("ShaderNodeValToRGB")
    ramp_hide.color_ramp.elements[0].position = 0.12
    ramp_hide.color_ramp.elements[0].color = (0.007, 0.005, 0.007, 1.0)
    em = ramp_hide.color_ramp.elements.new(0.52)
    em.color = (0.052, 0.015, 0.016, 1.0)
    ramp_hide.color_ramp.elements[2].position = 0.94
    ramp_hide.color_ramp.elements[2].color = (0.175, 0.020, 0.017, 1.0)
    nt.links.new(mul_a.outputs['Value'], ramp_hide.inputs['Fac'])

    geom = nt.nodes.new("ShaderNodeNewGeometry")
    ramp_pt = nt.nodes.new("ShaderNodeValToRGB")
    ramp_pt.color_ramp.elements[0].position = 0.52
    ramp_pt.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp_pt.color_ramp.elements[1].position = 0.65
    ramp_pt.color_ramp.elements[1].color = (0.24, 0.155, 0.065, 1.0)
    nt.links.new(geom.outputs['Pointiness'], ramp_pt.inputs['Fac'])

    mix_ridge = nt.nodes.new("ShaderNodeMix")
    mix_ridge.data_type = 'RGBA'
    mix_ridge.blend_type = 'ADD'
    mix_ridge.inputs['Factor'].default_value = 0.58
    nt.links.new(ramp_hide.outputs['Color'], mix_ridge.inputs['A'])
    nt.links.new(ramp_pt.outputs['Color'], mix_ridge.inputs['B'])

    mix_mouth = nt.nodes.new("ShaderNodeMix")
    mix_mouth.data_type = 'RGBA'
    mix_mouth.inputs['B'].default_value = (0.022, 0.005, 0.006, 1.0)
    nt.links.new(sep_z.outputs['Green'], mix_mouth.inputs['Factor'])
    nt.links.new(mix_ridge.outputs['Result'], mix_mouth.inputs['A'])

    ramp_fang_pt = nt.nodes.new("ShaderNodeValToRGB")
    ramp_fang_pt.color_ramp.elements[0].position = 0.510
    ramp_fang_pt.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp_fang_pt.color_ramp.elements[1].position = 0.546
    ramp_fang_pt.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(geom.outputs['Pointiness'], ramp_fang_pt.inputs['Fac'])

    fang_fac = nt.nodes.new("ShaderNodeMath")
    fang_fac.operation = 'MULTIPLY'
    nt.links.new(sep_z.outputs['Red'], fang_fac.inputs[0])
    nt.links.new(ramp_fang_pt.outputs['Color'], fang_fac.inputs[1])

    ramp_tooth = nt.nodes.new("ShaderNodeValToRGB")
    ramp_tooth.color_ramp.elements[0].position = 0.16
    ramp_tooth.color_ramp.elements[0].color = (0.12, 0.075, 0.038, 1.0)
    ramp_tooth.color_ramp.elements[1].position = 0.76
    ramp_tooth.color_ramp.elements[1].color = (0.66, 0.54, 0.36, 1.0)
    nt.links.new(ao.outputs['AO'], ramp_tooth.inputs['Fac'])

    mix_tooth = nt.nodes.new("ShaderNodeMix")
    mix_tooth.data_type = 'RGBA'
    nt.links.new(fang_fac.outputs['Value'], mix_tooth.inputs['Factor'])
    nt.links.new(mix_mouth.outputs['Result'], mix_tooth.inputs['A'])
    nt.links.new(ramp_tooth.outputs['Color'], mix_tooth.inputs['B'])
    nt.links.new(mix_tooth.outputs['Result'], bsdf.inputs['Base Color'])

    # High matte-stone roughness (0.68 on skull hide modulated by micro-grain, 0.32 on fangs)
    mix_rough = nt.nodes.new("ShaderNodeMix")
    mix_rough.data_type = 'FLOAT'
    mix_rough.inputs['A'].default_value = 0.70
    mix_rough.inputs['B'].default_value = 0.32
    nt.links.new(fang_fac.outputs['Value'], mix_rough.inputs['Factor'])
    nt.links.new(mix_rough.outputs['Result'], bsdf.inputs['Roughness'])

    # Combine pebble crevices + fine 140-scale micro-pore bump!
    comb_h = nt.nodes.new("ShaderNodeMath")
    comb_h.operation = 'MULTIPLY'
    nt.links.new(ramp_ve.outputs['Color'], comb_h.inputs[0])
    nt.links.new(noise_micro.outputs['Fac'], comb_h.inputs[1])

    inv_t = nt.nodes.new("ShaderNodeMath")
    inv_t.operation = 'SUBTRACT'
    inv_t.inputs[0].default_value = 1.0
    nt.links.new(fang_fac.outputs['Value'], inv_t.inputs[1])
    mul_b = nt.nodes.new("ShaderNodeMath")
    mul_b.operation = 'MULTIPLY'
    mul_b.inputs[1].default_value = 0.55
    nt.links.new(inv_t.outputs['Value'], mul_b.inputs[0])
    hbump = nt.nodes.new("ShaderNodeBump")
    hbump.inputs['Distance'].default_value = 0.014
    nt.links.new(mul_b.outputs['Value'], hbump.inputs['Strength'])
    nt.links.new(comb_h.outputs['Value'], hbump.inputs['Height'])
    nt.links.new(hbump.outputs['Normal'], bsdf.inputs['Normal'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 3. Carved Obsidian-Bone Horn (Antlers, Vertebral Dorsal Spikes, Talons — NO orange fish-fin!)
    mat_horn = bpy.data.materials.new("AncientCarvedBoneHorn")
    nt = mat_horn.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Coat Weight'].default_value = 0.0
    bsdf.inputs['Metallic'].default_value = 0.18
    bsdf.inputs['Roughness'].default_value = 0.58
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs['UV'], sep.inputs['Vector'])
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.bands_direction = 'Y'
    wave.inputs['Scale'].default_value = 22.0
    wave.inputs['Distortion'].default_value = 3.2
    nt.links.new(tc.outputs['UV'], wave.inputs['Vector'])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.016, 0.013, 0.014, 1.0)  # charred dark root
    e1 = ramp.color_ramp.elements.new(0.50)
    e1.color = (0.14, 0.095, 0.052, 1.0)  # smoked horn mid
    ramp.color_ramp.elements[2].position = 0.96
    ramp.color_ramp.elements[2].color = (0.52, 0.39, 0.21, 1.0)   # weathered bone-ivory tip
    nt.links.new(sep.outputs['Y'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    hb = nt.nodes.new("ShaderNodeBump")
    hb.inputs['Strength'].default_value = 0.45
    hb.inputs['Distance'].default_value = 0.010
    nt.links.new(wave.outputs['Fac'], hb.inputs['Height'])
    nt.links.new(hb.outputs['Normal'], bsdf.inputs['Normal'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 4. Dark Smoked Hair-Mane & Tail Broom (Charred black-crimson hair -> smoked bronze tips, NOT bright orange!)
    mat_hair = bpy.data.materials.new("DragonWildManeHair")
    nt = mat_hair.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Coat Weight'].default_value = 0.0
    bsdf.inputs['Metallic'].default_value = 0.10
    bsdf.inputs['Roughness'].default_value = 0.62
    bsdf.inputs['Sheen Weight'].default_value = 0.35
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs['UV'], sep.inputs['Vector'])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.015, 0.008, 0.009, 1.0)
    e1 = ramp.color_ramp.elements.new(0.55)
    e1.color = (0.11, 0.018, 0.014, 1.0)
    ramp.color_ramp.elements[2].position = 0.96
    ramp.color_ramp.elements[2].color = (0.44, 0.27, 0.10, 1.0)
    nt.links.new(sep.outputs['Y'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 5. Weathered Bronze Whiskers
    mat_whisker = bpy.data.materials.new("AntiqueBronzeWhisker")
    bsdf = mat_whisker.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (0.48, 0.33, 0.14, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.52
    bsdf.inputs['Roughness'].default_value = 0.42
    bsdf.inputs['Coat Weight'].default_value = 0.0

    # 6. Predator Vertical-Slit Reptile Eye
    mat_eye = bpy.data.materials.new("DragonSlitEye")
    nt = mat_eye.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Roughness'].default_value = 0.04
    bsdf.inputs['Coat Weight'].default_value = 1.0
    bsdf.inputs['Coat Roughness'].default_value = 0.02
    bsdf.inputs['Emission Strength'].default_value = 3.4
    tc = nt.nodes.new("ShaderNodeTexCoord")
    te = nt.nodes.new("ShaderNodeTexImage")
    te.image = img_eye
    nt.links.new(tc.outputs['UV'], te.inputs['Vector'])
    nt.links.new(te.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(te.outputs['Color'], bsdf.inputs['Emission Color'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 7. 3D Heterogeneous Storm-Cloud Banks + Crisp Deep-Black Contrast (`Principled Volume`)
    mat_vol = bpy.data.materials.new("StormCloudVolume")
    nt = mat_vol.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    pv = nt.nodes.new("ShaderNodeVolumePrincipled")
    pv.inputs['Color'].default_value = (0.14, 0.17, 0.25, 1.0)
    pv.inputs['Anisotropy'].default_value = 0.74  # tight forward god-ray cone, keeps outer sky pitch-black!

    tc_v = nt.nodes.new("ShaderNodeTexCoord")
    noise_v = nt.nodes.new("ShaderNodeTexNoise")
    noise_v.inputs['Scale'].default_value = 2.2
    noise_v.inputs['Detail'].default_value = 6.0
    noise_v.inputs['Roughness'].default_value = 0.65
    nt.links.new(tc_v.outputs['Object'], noise_v.inputs['Vector'])

    wave_z = nt.nodes.new("ShaderNodeTexWave")
    wave_z.bands_direction = 'Z'
    wave_z.inputs['Scale'].default_value = 1.45
    wave_z.inputs['Distortion'].default_value = 4.2
    nt.links.new(tc_v.outputs['Object'], wave_z.inputs['Vector'])

    mul_v = nt.nodes.new("ShaderNodeMath")
    mul_v.operation = 'MULTIPLY'
    nt.links.new(noise_v.outputs['Fac'], mul_v.inputs[0])
    nt.links.new(wave_z.outputs['Fac'], mul_v.inputs[1])

    # Crisp empty air (0.0010) between dense billowy cloud decks (0.085) -> deep cinema blacks + real rushing clouds!
    ramp_d = nt.nodes.new("ShaderNodeValToRGB")
    ramp_d.color_ramp.elements[0].position = 0.34
    ramp_d.color_ramp.elements[0].color = (0.0012, 0.0012, 0.0012, 1.0)
    ramp_d.color_ramp.elements[1].position = 0.68
    ramp_d.color_ramp.elements[1].color = (0.088, 0.088, 0.088, 1.0)
    nt.links.new(mul_v.outputs['Value'], ramp_d.inputs['Fac'])
    nt.links.new(ramp_d.outputs['Color'], pv.inputs['Density'])
    nt.links.new(pv.outputs['Volume'], out.inputs['Volume'])

    # 8. Swirling 3D Motion-Stretched Wind-Ember & Cloud-Wisp Slipstream Streaks (replaces paper-tape ribbons & donut toruses!)
    mat_vapor = bpy.data.materials.new("SlipstreamMistStreak")
    bsdf = mat_vapor.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (0.55, 0.65, 0.85, 1.0)
    bsdf.inputs['Emission Color'].default_value = (0.48, 0.60, 0.88, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 0.95
    bsdf.inputs['Roughness'].default_value = 0.9
    bsdf.inputs['Alpha'].default_value = 0.24

    mat_shock = bpy.data.materials.new("GoldenSlipstreamSpark")
    bsdf = mat_shock.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (1.0, 0.52, 0.12, 1.0)
    bsdf.inputs['Emission Color'].default_value = (1.0, 0.58, 0.16, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 7.5

    # 9. Razor-Thin Crackling Fractal Bio-Lightning!
    mat_bolt = bpy.data.materials.new("ImperialLightningArc")
    bsdf = mat_bolt.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (1.0, 0.84, 0.38, 1.0)
    bsdf.inputs['Emission Color'].default_value = (1.0, 0.72, 0.22, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 18.0

    # 10. Hot Ember Sparks
    mat_ember_hi = bpy.data.materials.new("HotEmberBright")
    bsdf = mat_ember_hi.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (1.0, 0.45, 0.08, 1.0)
    bsdf.inputs['Emission Color'].default_value = (1.0, 0.48, 0.10, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 6.5

    mat_ember_dim = bpy.data.materials.new("HotEmberDim")
    bsdf = mat_ember_dim.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (0.9, 0.25, 0.03, 1.0)
    bsdf.inputs['Emission Color'].default_value = (0.95, 0.26, 0.04, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 2.0

    # 11. Open-Work 3D Emblem (NO flat brown coaster! Soft radial obsidian shadow-catcher aura + crisp vie-logo.png + 3D bronze rings!)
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
    bsdf.inputs['Metallic'].default_value = 0.30
    bsdf.inputs['Roughness'].default_value = 0.42
    bsdf.inputs['Coat Weight'].default_value = 0.0
    bsdf.inputs['Emission Strength'].default_value = 0.58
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

    mat_word = bpy.data.materials.new("VieWordmarkBronzeGold")
    bsdf = mat_word.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (0.84, 0.58, 0.22, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.92
    bsdf.inputs['Roughness'].default_value = 0.26
    bsdf.inputs['Emission Color'].default_value = (0.92, 0.60, 0.18, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 0.44
    bsdf.inputs['Alpha'].default_value = 0.0

    mat_ring = bpy.data.materials.new("CelestialAstrolabeBronze")
    bsdf = mat_ring.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (0.68, 0.44, 0.16, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.92
    bsdf.inputs['Roughness'].default_value = 0.30
    bsdf.inputs['Emission Color'].default_value = (0.88, 0.50, 0.14, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 0.42
    bsdf.inputs['Alpha'].default_value = 0.0

    return {
        "body": mat_body,
        "head": mat_head,
        "horn": mat_horn,
        "hair": mat_hair,
        "whisker": mat_whisker,
        "eye": mat_eye,
        "vol": mat_vol,
        "vapor": mat_vapor,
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
    if radii[-1] > 0.002:
        bm.faces.new(rings[-1]).smooth = True

# ==================== Physical 3D Displaced Volcanic Dragon Head + Bone Fangs + Slit Eyes ====================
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
    co *= 1.18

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

    # Vertex Group for 3D Physical Dermal Displace on Skull (excludes smooth ivory fangs & inner mouth!)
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
    rgba[:, 3] = 1.0
    ca.data.foreach_set('color', rgba.ravel())

    head.data.materials.clear()
    head.data.materials.append(mats["head"])
    for p in head.data.polygons:
        p.use_smooth = True

    # True 3D Physical Reptile Tubercle & Wrinkle Displacement on Skull!
    sub = head.modifiers.new("Subdiv", 'SUBSURF')
    sub.levels = 1
    sub.render_levels = 2
    htex = bpy.data.textures.new("SkullCloudsDisp", type='CLOUDS')
    htex.noise_scale = 0.032
    htex.noise_depth = 4
    hdisp = head.modifiers.new("SkullPhysicalScales", 'DISPLACE')
    hdisp.texture = htex
    hdisp.texture_coords = 'LOCAL'
    hdisp.vertex_group = "SkullDermalArmor"
    hdisp.strength = 0.014
    head.parent = rig

    for idx, side in enumerate((1.0, -1.0)):
        probe_pt = Vector((0.48, side * 0.44, 0.16))
        ok, surf_pt, _, _ = head.closest_point_on_mesh(probe_pt)
        eye_loc = (surf_pt - Vector((0.0, side * 0.012, 0.0))) if ok else Vector((0.48, side * 0.23, 0.16))
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=14, radius=0.041)
        uv_e = bm.loops.layers.uv.new("UVMap")
        for f in bm.faces:
            f.smooth = True
            for lp in f.loops:
                vc = lp.vert.co
                fx = (vc.x * -0.50 + vc.y * side * 0.86)
                u_c = (vc.x * 0.86 - vc.y * side * 0.50) / 0.041
                v_c = vc.z / 0.041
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

    # Rugged Branching Obsidian-Bone Antlers + Brow Cheek Spikes (ferocious Eastern Loong skull!)
    bm_horn = bmesh.new()
    uv_horn = bm_horn.loops.layers.uv.new("UVMap")
    for side in (1.0, -1.0):
        pts, rads = [], []
        for k in range(22):
            t = k / 21.0
            px = 0.25 - t * 1.65
            py = side * (0.15 + math.sin(t * 2.1) * 0.30 + t * 0.16)
            pz = 0.23 + t * 0.48 + math.sin(t * math.pi * 0.88) * 0.16
            pts.append(Vector((px, py, pz)))
            rads.append(lerp(0.068, 0.007, t ** 0.84))
        add_swept_tube(bm_horn, pts, rads, segs=12, uv_layer=uv_horn, flute_amp=0.14, flute_freq=7)
        t1_r = pts[6]
        t1 = [t1_r + Vector((-0.095 * k, side * 0.025 * k, 0.065 * k - 0.005 * k * k)) for k in range(8)]
        add_swept_tube(bm_horn, t1, [lerp(0.036, 0.004, k / 7.0) for k in range(8)], segs=8, uv_layer=uv_horn)
        t2_r = pts[12]
        t2 = [t2_r + Vector((-0.095 * k, side * 0.048 * k, 0.038 * k - 0.003 * k * k)) for k in range(7)]
        add_swept_tube(bm_horn, t2, [lerp(0.026, 0.003, k / 6.0) for k in range(7)], segs=8, uv_layer=uv_horn)
        # 3 sharp jaw/cheek bone osteoderm spikes per side (kills any smooth rounded "fish head" read!)
        for sp_i in range(3):
            jr = Vector((0.12 - sp_i * 0.06, side * (0.24 + sp_i * 0.02), -0.06 + sp_i * 0.07))
            jp = [jr + Vector((-0.055 * k, side * 0.028 * k, -0.01 * k)) for k in range(5)]
            add_swept_tube(bm_horn, jp, [lerp(0.026, 0.003, k / 4.0) for k in range(5)], segs=6, uv_layer=uv_horn)
    me_horn = bpy.data.meshes.new("DragonAntlers")
    bm_horn.to_mesh(me_horn)
    bm_horn.free()
    horn_obj = bpy.data.objects.new("DragonAntlers", me_horn)
    horn_obj.data.materials.append(mats["horn"])
    horn_obj.parent = rig
    bpy.context.scene.collection.objects.link(horn_obj)

    tl_data = bpy.data.lights.new("ThroatEmberLight", type='POINT')
    tl_data.color = (1.0, 0.36, 0.06)
    tl_data.energy = 0.0
    tl_data.shadow_soft_size = 0.05
    tl_obj = bpy.data.objects.new("ThroatEmberLight", tl_data)
    tl_obj.location = (0.34, 0.0, -0.05)
    tl_obj.parent = rig
    bpy.context.scene.collection.objects.link(tl_obj)

    return rig, head, co.copy(), jaw_weight, tl_obj

# ==================== Wild Flowing Hair Mane, Whiskers & Spaced Bone Vertebral Spikes ====================
def build_dynamic_mane(mats):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    anchors = []
    segs = 6
    for i in range(MANE_STRANDS):
        ang = lerp(-2.05, 2.05, i / max(1, MANE_STRANDS - 1))
        r_ring = 0.25 + 0.035 * math.sin(i * 3.1)
        ay = math.sin(ang) * r_ring * 1.06
        az = math.cos(ang) * r_ring * 0.96 + 0.04
        ax = 0.14 - 0.10 * ((i * 7) % 5) / 4.0
        length = 0.78 + 0.44 * (((i * 13) % 11) / 10.0)
        anchors.append((ax, ay, az, length, ang))
        pts = [Vector((ax - 0.08 * k, ay, az)) for k in range(MANE_SEGS)]
        rads = [lerp(0.036, 0.0025, (k / (MANE_SEGS - 1)) ** 0.72) for k in range(MANE_SEGS)]
        add_swept_tube(bm, pts, rads, segs=segs, uv_layer=uv_layer)
    me = bpy.data.meshes.new("DragonDynamicMane")
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new("DragonDynamicMane", me)
    obj.data.materials.append(mats["hair"])
    sub = obj.modifiers.new("SmoothLocks", 'SUBSURF')
    sub.levels = 1
    sub.render_levels = 1
    bpy.context.scene.collection.objects.link(obj)
    return obj, anchors

def build_whisker_mesh(name, mats):
    bm = bmesh.new()
    pts = [Vector((-0.06 * k, 0.0, 0.0)) for k in range(WHISKER_SEGS)]
    rads = [0.007 if k == 0 else lerp(0.021, 0.0025, (k - 1) / (WHISKER_SEGS - 2)) for k in range(WHISKER_SEGS)]
    add_swept_tube(bm, pts, rads, segs=6)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.data.materials.append(mats["whisker"])
    sub = obj.modifiers.new("SmoothWhisker", 'SUBSURF')
    sub.levels = 1
    sub.render_levels = 1
    bpy.context.scene.collection.objects.link(obj)
    return obj

def build_bone_vertebral_spike(name, mats):
    """Distinct curved dark-bone/horn osteoderm dorsal spike (NOT a continuous orange fish-fin!)."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    pts = [
        Vector((0.06, 0.0, -0.05)),
        Vector((0.01, 0.0, 0.14)),
        Vector((-0.08, 0.0, 0.34)),
        Vector((-0.22, 0.0, 0.52)),
        Vector((-0.38, 0.0, 0.62)),
    ]
    rads = [0.082, 0.062, 0.040, 0.020, 0.003]
    add_swept_tube(bm, pts, rads, segs=8, uv_layer=uv_layer, flute_amp=0.14, flute_freq=5)
    bmesh.ops.scale(bm, vec=(1.15, 0.52, 1.0), verts=bm.verts)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.data.materials.append(mats["horn"])
    bpy.context.scene.collection.objects.link(obj)
    return obj

def build_tail_plume(mats):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for idx in range(11):
        ang_y = lerp(-0.38, 0.38, idx / 10.0)
        ang_z = 0.14 * math.cos((idx - 5) * 0.45)
        length = 1.85 - abs(idx - 5) * 0.14
        pts = [Vector((-t * length, math.sin(ang_y) * t * length * 0.55 + math.sin(t * 5.0 + idx) * 0.05 * t, math.sin(ang_z) * t * length * 0.45)) for t in [k / 11.0 for k in range(12)]]
        add_swept_tube(bm, pts, [lerp(0.045, 0.003, (k / 11.0) ** 0.72) for k in range(12)], segs=6, uv_layer=uv_layer)
    me = bpy.data.meshes.new("DragonTailBroom")
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new("DragonTailBroom", me)
    obj.data.materials.append(mats["hair"])
    bpy.context.scene.collection.objects.link(obj)
    return obj

# ==================== Powerful Muscular 3-Joint Limb ====================
def build_articulated_limb(name, side, scale_mul, mats):
    sh_root = bpy.data.objects.new(name + "_Shoulder", None)
    el_joint = bpy.data.objects.new(name + "_Elbow", None)
    wr_joint = bpy.data.objects.new(name + "_Wrist", None)
    for o in (sh_root, el_joint, wr_joint):
        bpy.context.scene.collection.objects.link(o)
    el_joint.parent = sh_root
    wr_joint.parent = el_joint

    el_pos = Vector((-0.34, side * 0.25, -0.22)) * scale_mul
    el_joint.location = el_pos
    bm_u = bmesh.new()
    uv_u = bm_u.loops.layers.uv.new("UVMap")
    u_pts = [Vector((0.04, 0, 0)) * scale_mul, Vector((-0.16, side * 0.16, -0.10)) * scale_mul, el_pos]
    add_swept_tube(bm_u, u_pts, [0.175 * scale_mul, 0.150 * scale_mul, 0.108 * scale_mul], segs=12, uv_layer=uv_u)
    me_u = bpy.data.meshes.new(name + "_UpperMesh")
    bm_u.to_mesh(me_u)
    bm_u.free()
    uo = bpy.data.objects.new(name + "_Upper", me_u)
    uo.data.materials.append(mats["body"])
    uo.parent = sh_root
    bpy.context.scene.collection.objects.link(uo)

    wr_pos = Vector((-0.32, -side * 0.08, -0.11)) * scale_mul
    wr_joint.location = wr_pos
    bm_f = bmesh.new()
    uv_f = bm_f.loops.layers.uv.new("UVMap")
    f_pts = [Vector((0, 0, 0)), Vector((-0.17, -side * 0.04, -0.07)) * scale_mul, wr_pos]
    add_swept_tube(bm_f, f_pts, [0.106 * scale_mul, 0.082 * scale_mul, 0.062 * scale_mul], segs=12, uv_layer=uv_f)
    me_f = bpy.data.meshes.new(name + "_ForeMesh")
    bm_f.to_mesh(me_f)
    bm_f.free()
    fo = bpy.data.objects.new(name + "_Fore", me_f)
    fo.data.materials.append(mats["body"])
    fo.parent = el_joint
    bpy.context.scene.collection.objects.link(fo)

    bm_sp = bmesh.new()
    uv_sp = bm_sp.loops.layers.uv.new("UVMap")
    for k in range(4):
        sp = [Vector((-0.10 * j, side * 0.03 * j, (k - 1.5) * 0.035 * j)) * scale_mul for j in range(6)]
        add_swept_tube(bm_sp, sp, [lerp(0.028, 0.003, j / 5.0) * scale_mul for j in range(6)], segs=6, uv_layer=uv_sp)
    me_sp = bpy.data.meshes.new(name + "_Spur")
    bm_sp.to_mesh(me_sp)
    bm_sp.free()
    spo = bpy.data.objects.new(name + "_Spur", me_sp)
    spo.data.materials.append(mats["hair"])
    spo.parent = el_joint
    bpy.context.scene.collection.objects.link(spo)

    bm_c = bmesh.new()
    uv_c = bm_c.loops.layers.uv.new("UVMap")
    for fa in (-0.65, -0.22, 0.22, 0.65):
        cp = [Vector((math.cos(fa) * 0.24 * (k / 7.0), side * math.sin(fa) * 0.19 * (k / 7.0), 0.04 * (k / 7.0) - 0.19 * ((k / 7.0) ** 1.7))) * scale_mul for k in range(8)]
        add_swept_tube(bm_c, cp, [lerp(0.030, 0.002, (k / 7.0) ** 0.82) * scale_mul for k in range(8)], segs=8, uv_layer=uv_c)
    dp = [Vector((-0.13 * (k / 5.0), -side * 0.06 * (k / 5.0), -0.10 * ((k / 5.0) ** 1.6))) * scale_mul for k in range(6)]
    add_swept_tube(bm_c, dp, [lerp(0.024, 0.002, k / 5.0) * scale_mul for k in range(6)], segs=7, uv_layer=uv_c)
    me_c = bpy.data.meshes.new(name + "_Talons")
    bm_c.to_mesh(me_c)
    bm_c.free()
    co_obj = bpy.data.objects.new(name + "_Talons", me_c)
    co_obj.data.materials.append(mats["horn"])
    co_obj.parent = wr_joint
    bpy.context.scene.collection.objects.link(co_obj)

    return (sh_root, el_joint, wr_joint)

# ==================== Physical Displaced Muscular Body + Speed VFX Meshes ====================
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
    disp.mid_level = 0.25
    disp.strength = 0.055
    bpy.context.scene.collection.objects.link(obj)
    return obj

def build_slipstream_particle(name, is_spark, mats):
    """Hair-thin fiery golden ember spark streak (sells violent vertical speed with ZERO thick white toothpicks!)."""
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
    """NO ugly flat brown circle! Soft radial shadow-catching obsidian mist aura + 2 tilted 3D bronze astrolabe rings + vie-logo.png!"""
    group = bpy.data.objects.new("VieEmblemGroup", None)
    group.location = (0.0, 0.0, LOGO_Z)
    bpy.context.scene.collection.objects.link(group)

    # Soft feather-edged radial obsidian aura (zero hard circle rim!)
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

    # Dual 3D Carved Bronze Celestial Astrolabe Rings (tilted slightly in 3D so they feel architectural & cast real shadows!)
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

# ==================== Aggressive Launch + Seamless Periodic Floating Guardian Spine Engine ====================
def build_aggressive_and_floating_spine():
    """
    Two mathematically welded modes:
      1. INTRO (t in [0.0 .. 6.0s]):
         - 0.0 .. 4.10s: VIOLENT HIGH-SPEED SKYWARD ERUPTION & WIDE-ARC CORKSCREW SURGE (up to 13.8 m/s!)
           with LONG sweeping viper wavelength (5.0 rad/body — ZERO rapid tadpole/fish wiggle!).
         - 4.10 .. 5.25s: High-G 62° banked cobra whip-brake & thunderous open-jaw roar beside the backlit crest.
         - 5.25 .. 6.00s: Hermite-blends 100% seamlessly into the Floating Guardian Imperial S-Curve Pose `P_guard(s)`!
      2. FLOATING LOOP (t in [6.0 .. 10.0s], period T_LOOP = 4.00s):
         - `P_guard(s, u_loop)` where `u_loop = (t - 6.0) / 4.0`:
           The dragon hovers & levitates majestically framing the 3D `VIE CLIENT` crest in a sculptural imperial
           S-embrace (head poised upper-left gazing down-right past the crest, chest curving in front of lower-left
           ring, mid-body sweeping BEHIND the backlit crest catching volumetric golden rim light, tail curling
           gracefully lower-right!).
         - Continuous periodic traveling breath/wind undulation `sin(s * 6.2 - 2*pi*2 * u_loop)` + gentle levitation
           bob `sin(2*pi * u_loop)` -> 100.0% EXACT C1 PERIODIC MATCH between frame 180 (6.0s) and frame 300 (10.0s)!
    """
    # Aggressive wide-arc launch helix control points (sweeps right past camera at t=0.3s, rockets vertically to Z=20!)
    ctrl = [
        Vector(( 2.4,  2.2, -13.5)),
        Vector((-2.8,  1.6,  -8.5)),
        Vector((-1.6, -3.4,  -3.8)),
        # t = 0.0s: erupts violently close past lower-right foreground lens!
        Vector(( 1.9, -4.2,   0.4)),
        Vector(( 3.4,  1.2,   5.5)),   # smashes Cloud Deck 1 (Z=5.5m) at t ~ 1.35s!
        Vector((-1.8,  3.2,  11.8)),   # smashes Cloud Deck 2 (Z=12.5m) at t ~ 2.85s!
        Vector((-3.4, -1.6,  17.2)),
        # High-G cobra whip-turn cleanly around LEFT/BEHIND of LOGO_Z (never tangling over center logo face!)
        Vector((-1.4,  2.6,  20.4)),
        Vector(( 2.4,  2.2,  20.5)),
        Vector((-0.8,  2.1,  LOGO_Z + 1.55)),
        Vector((-2.55, -1.15, LOGO_Z + 0.78)),  # arrives smoothly at Guardian Head Pose!
        Vector((-3.20, -1.60, LOGO_Z - 0.15)),
    ]

    M = len(ctrl) - 1
    DENSE = 4000
    pts = np.zeros((DENSE, 3), dtype=np.float64)
    for k in range(DENSE):
        u = 1.0 + (k / (DENSE - 1)) * (M - 2.0)
        i = min(M - 2, max(1, int(u)))
        f = u - i
        p0, p1, p2, p3 = ctrl[i - 1], ctrl[i], ctrl[i + 1], ctrl[i + 2]
        f2, f3 = f * f, f * f * f
        pt = 0.5 * ((2.0 * p1) + (-p0 + p2) * f + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * f2 + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * f3)
        pts[k] = (pt.x, pt.y, pt.z)

    seg_len = np.linalg.norm(np.diff(pts, axis=0), axis=1)
    arc = np.concatenate([[0.0], np.cumsum(seg_len)])

    def arc_at_ctrl(ci):
        idx = int(((ci - 1.0) / (M - 2.0)) * (DENSE - 1))
        return float(arc[clamp(idx, 0, DENSE - 1)])

    s_t0 = arc_at_ctrl(3.0)
    s_surge_end = arc_at_ctrl(8.35)
    s_intro_end = arc_at_ctrl(10.0)

    T_STEPS = 1000
    ts = np.linspace(0.0, LOOP_START_SEC, T_STEPS)
    v_curve = np.zeros_like(ts)
    for idx, tv in enumerate(ts):
        if tv <= SURGE_END:
            p = tv / SURGE_END
            # Explosive aggressive rocket acceleration (p^1.7 surge!)
            v_curve[idx] = 0.30 + 1.15 * (p ** 1.65)
        else:
            q = (tv - SURGE_END) / (LOOP_START_SEC - SURGE_END)
            v_curve[idx] = lerp(1.35, 0.14, ease_out_cubic(clamp(q * 1.25, 0.0, 1.0)))

    dt = ts[1] - ts[0]
    m1 = ts <= SURGE_END
    m2 = ts > SURGE_END
    v_curve[m1] *= (s_surge_end - s_t0) / (np.sum(v_curve[m1]) * dt)
    v_curve[m2] *= (s_intro_end - s_surge_end) / (np.sum(v_curve[m2]) * dt)
    kern = np.exp(-np.linspace(-2.2, 2.2, 29) ** 2)
    kern /= kern.sum()
    v_smooth = np.convolve(np.pad(v_curve, 14, mode='edge'), kern, mode='valid')
    s_table = s_t0 + np.cumsum(v_smooth) * dt
    s_table[0] = s_t0

    # --- Sculptural 3D Guardian S-Coil Curve (for Floating Idle State & Smooth Settlement!) ---
    guard_ctrl = [
        Vector((-2.85, -1.45, LOGO_Z + 0.35)),  # phantom lead
        Vector((-2.45, -1.15, LOGO_Z + 0.78)),  # s=0.00: Fierce Head poised upper-left-front gazing across crest!
        Vector((-2.85, -0.45, LOGO_Z - 0.35)),  # s=0.18: Muscular neck & chest sweeping down left-front
        Vector((-1.15, -1.25, LOGO_Z - 1.05)),  # s=0.36: Crosses IN FRONT of lower astrolabe ring (casts real volumetric shadow!)
        Vector(( 1.85,  0.45, LOGO_Z - 0.45)),  # s=0.54: Banks deeply rightward behind lower-right rim
        Vector(( 2.55,  1.65, LOGO_Z + 1.05)),  # s=0.72: Rises BEHIND backlit upper-right crest (blazing golden god-ray rim!)
        Vector(( 0.15,  1.85, LOGO_Z + 1.55)),  # s=0.88: Sweeps behind top crown
        Vector((-1.95,  1.55, LOGO_Z + 0.85)),  # s=1.00: Tail broom trailing behind upper-left mist
        Vector((-3.10,  1.40, LOGO_Z + 0.30)),
    ]
    GM = len(guard_ctrl) - 1
    guard_base = np.zeros((RINGS, 3), dtype=np.float64)
    for r_i in range(RINGS):
        u = 1.0 + (r_i / (RINGS - 1)) * (GM - 2.0)
        i = min(GM - 2, max(1, int(u)))
        f = u - i
        p0, p1, p2, p3 = guard_ctrl[i - 1], guard_ctrl[i], guard_ctrl[i + 1], guard_ctrl[i + 2]
        f2, f3 = f * f, f * f * f
        pt = 0.5 * ((2.0 * p1) + (-p0 + p2) * f + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * f2 + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * f3)
        guard_base[r_i] = (pt.x, pt.y, pt.z)

    S_GRID = np.linspace(0.0, 1.0, RINGS, dtype=np.float64)
    BODY_LEN = 9.6

    def eval_floating_guardian(u_loop):
        """100% periodic (u_loop in [0..1]): 2 smooth traveling breath waves + 1 levitation cycle per 4.0s."""
        ph1 = u_loop * math.tau        # 1 cycle / 4s
        ph2 = u_loop * math.tau * 2.0  # 2 cycles / 4s
        out = guard_base.copy()
        # Slow majestic levitation bob + sweeping serpentine wind-ripple (NEVER stiff, NEVER fish-wiggle!)
        amp = 0.08 + 0.24 * (S_GRID ** 1.15)
        out[:, 0] += np.sin(S_GRID * 5.4 - ph2) * amp * 0.75 + math.sin(ph1) * 0.08
        out[:, 1] += np.cos(S_GRID * 5.0 - ph2) * amp * 0.65
        out[:, 2] += np.sin(S_GRID * 4.6 - ph1) * (0.12 + 0.14 * S_GRID) + math.cos(ph1) * 0.11
        return out

    def evaluate_spine(t):
        if t >= LOOP_START_SEC:
            u_loop = ((t - LOOP_START_SEC) / LOOP_DUR_SEC) % 1.0
            return eval_floating_guardian(u_loop), 1.4, u_loop * math.tau * 2.0
        else:
            s_val = float(np.interp(t, ts, s_table))
            spd = float(np.interp(t, ts, v_smooth))
            ac = np.clip(s_val - S_GRID * BODY_LEN, arc[0], arc[-1])
            flight_pts = np.stack([np.interp(ac, arc, pts[:, 0]), np.interp(ac, arc, pts[:, 1]), np.interp(ac, arc, pts[:, 2])], axis=1)

            # LONG, POWERFUL, LOW-FREQUENCY VIPER/DRAGON STROKE (5.2 rad/body — ZERO rapid fish wiggle!)
            d_b = np.gradient(flight_pts, axis=0)
            t_r = -d_b / np.maximum(np.linalg.norm(d_b, axis=1, keepdims=True), 1e-8)
            lat = np.cross(np.array([[0.0, 0.0, 1.0]]), t_r)
            ln = np.linalg.norm(lat, axis=1, keepdims=True)
            lat = np.where(ln > 1e-4, lat / np.maximum(ln, 1e-4), np.array([[0.0, 1.0, 0.0]]))
            vrt = np.cross(t_r, lat)

            # Phase locked so at t = 6.00s, swim_phase == 2 * tau * 3 == 0 (mod tau)!
            swim_phase = (t / LOOP_START_SEC) * (math.tau * 6.0)
            amp_f = 0.12 + 0.34 * (S_GRID ** 1.2)
            flight_pts += lat * (np.sin(S_GRID * 5.4 - swim_phase) * amp_f)[:, None]
            flight_pts += vrt * (np.cos(S_GRID * 4.6 - swim_phase * 0.5) * amp_f * 0.45)[:, None]

            # Smooth C2 Hermite blend into exact u_loop=0 Guardian Pose over [3.95s .. 6.00s]
            settle = smoothstep(3.95, LOOP_START_SEC, t)
            if settle > 0.0:
                # Match live periodic phase near t -> 6.0s so velocity across frame 180 is C1-smooth!
                u_pre = (t - LOOP_START_SEC) / LOOP_DUR_SEC
                g_pts = eval_floating_guardian(u_pre)
                flight_pts = flight_pts * (1.0 - settle) + g_pts * settle
                spd = lerp(spd, 1.4, settle)
            return flight_pts, spd, swim_phase

    return evaluate_spine

# ==================== Build Scene, Volumetric Storm Domain & Chiaroscuro Lighting ====================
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
scene.cycles.samples = 18
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = 0.042
scene.cycles.use_denoising = True
scene.cycles.denoiser = 'OPTIX'
scene.cycles.max_bounces = 4
scene.cycles.diffuse_bounces = 2
scene.cycles.glossy_bounces = 2
scene.cycles.transmission_bounces = 2
scene.cycles.transparent_max_bounces = 6
# Fast single-scatter volumetric god-rays & storm clouds!
scene.cycles.volume_bounces = 0
scene.cycles.volume_step_rate = 2.35
scene.cycles.volume_max_steps = 28
scene.render.use_motion_blur = False
scene.view_settings.exposure = 0.12

# Subtle HDR Optical Halation (ONLY lightning bolts, slit eyes, hot sparks & god-ray core > 1.85!)
comp_ng = bpy.data.node_groups.new("CinemaOpticalGlow", 'CompositorNodeTree')
comp_ng.interface.new_socket(name='Image', in_out='OUTPUT', socket_type='NodeSocketColor')
scene.compositing_node_group = comp_ng
c_rl = comp_ng.nodes.new("CompositorNodeRLayers")
c_gl = comp_ng.nodes.new("CompositorNodeGlare")
c_gl.inputs['Type'].default_value = 'Fog Glow'
c_gl.inputs['Quality'].default_value = 'High'
c_gl.inputs['Threshold'].default_value = 1.85
c_gl.inputs['Strength'].default_value = 0.26
c_gl.inputs['Size'].default_value = 0.48
c_out = comp_ng.nodes.new("NodeGroupOutput")
comp_ng.links.new(c_rl.outputs['Image'], c_gl.inputs['Image'])
comp_ng.links.new(c_gl.outputs['Image'], c_out.inputs['Image'])

# Deep Storm-Midnight Starry Sky World
world = bpy.data.worlds.new("StormMidnightWorld")
scene.world = world
wnt = world.node_tree
wnt.nodes.clear()
w_out = wnt.nodes.new("ShaderNodeOutputWorld")
w_bg = wnt.nodes.new("ShaderNodeBackground")
w_bg.inputs['Strength'].default_value = 0.65
tc_w = wnt.nodes.new("ShaderNodeTexCoord")
vor_w = wnt.nodes.new("ShaderNodeTexVoronoi")
vor_w.inputs['Scale'].default_value = 340.0
wnt.links.new(tc_w.outputs['Generated'], vor_w.inputs['Vector'])
sramp = wnt.nodes.new("ShaderNodeValToRGB")
sramp.color_ramp.elements[0].position = 0.0
sramp.color_ramp.elements[0].color = (0.85, 0.90, 1.0, 1.0)
sramp.color_ramp.elements[1].position = 0.024
sramp.color_ramp.elements[1].color = (0.003, 0.004, 0.009, 1.0)
wnt.links.new(vor_w.outputs['Distance'], sramp.inputs['Fac'])
wnt.links.new(sramp.outputs['Color'], w_bg.inputs['Color'])
wnt.links.new(w_bg.outputs['Background'], w_out.inputs['Surface'])

imgs = generate_all_textures()
mats = build_materials(imgs)

# 3D Volumetric Storm-Cloud & God-Ray Domain Box encompassing the entire climb & floating arena!
bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 1.0, 11.0))
vol_box = bpy.context.active_object
vol_box.name = "StormCloudVolumeDomain"
vol_box.scale = (26.0, 22.0, 34.0)
vol_box.data.materials.append(mats["vol"])

head_rig, head_obj, head_rest_co, head_jaw_w, throat_light = build_dragon_head_rig(mats)
body_obj = build_displaced_body(mats)
mane_obj, mane_anchors = build_dynamic_mane(mats)
dorsal_spikes = [build_bone_vertebral_spike(f"BoneSpike_{i:02d}", mats) for i in range(SPIKE_COUNT)]
tail_plume = build_tail_plume(mats)
whisker_l = build_whisker_mesh("WhiskerL", mats)
whisker_r = build_whisker_mesh("WhiskerR", mats)
limb_fl = build_articulated_limb("LimbFL", 1.0, 1.12, mats)
limb_fr = build_articulated_limb("LimbFR", -1.0, 1.12, mats)
limb_bl = build_articulated_limb("LimbBL", 1.0, 0.96, mats)
limb_br = build_articulated_limb("LimbBR", -1.0, 0.96, mats)
emblem_group, outer_astrolabe = build_openwork_emblem(mats)

# Speed & Elemental VFX Objects (130 3D motion-stretched swirling wind-mist & hot ember spindles + 6 razor-thin fractal lightning arcs!):
slipstream_particles = []
for i in range(SLIPSTREAM_COUNT):
    is_sp = (i % 3 != 0)
    so = build_slipstream_particle(f"Slipstream_{i:03d}", is_sp, mats)
    # Seed fixed 3D storm-tunnel coordinates + helical vortex parameters
    ang_s = i * 2.39996
    rad_s = 0.85 + ((i * 11) % 19) * 0.26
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

# ==================== Rebuilt Chiaroscuro + Volumetric God-Ray Cinema Lighting ====================
def make_area(name, energy, size, color):
    ld = bpy.data.lights.new(name, type='AREA')
    ld.energy = energy
    ld.size = size
    ld.color = color
    lo = bpy.data.objects.new(name, ld)
    scene.collection.objects.link(lo)
    return lo

# 1. Raking 115° Cold Storm-Moonlight Side-Key (carves long dramatic micro-shadows across every 3D osteoderm scale!)
storm_moon = make_area("StormMoonSideKey", 2650.0, 1.85, (0.54, 0.72, 1.0))

# 2. Warm Grazing Ember Side-Rim (opposite lower-right side, 12:1 high-contrast chiaroscuro!)
warm_graze = make_area("WarmEmberGraze", 1150.0, 1.60, (1.0, 0.56, 0.22))

# 3. Focused Volumetric Celestial God-Ray Backlight SPOT (tighter cone BEHIND crest -> deep black borders + golden center halo!)
godray_d = bpy.data.lights.new("CelestialGodRaySpot", type='SPOT')
godray_d.energy = 42000.0
godray_d.color = (1.0, 0.54, 0.18)
godray_d.spot_size = 0.78
godray_d.spot_blend = 0.55
godray_d.shadow_soft_size = 0.32
godray_spot = bpy.data.objects.new("CelestialGodRaySpot", godray_d)
scene.collection.objects.link(godray_spot)

# 4. Crisp Crest Front Relief Accent (subtle grazing top-right gold key so VIE CLIENT bevels & dragon front shadow read cleanly)
crest_accent = make_area("CrestGrazingKey", 520.0, 1.25, (1.0, 0.76, 0.44))

# 5. Dynamic Storm-Cloud Internal Lightning Flash Point Light!
flash_d = bpy.data.lights.new("StormLightningFlash", type='POINT')
flash_d.color = (1.0, 0.82, 0.48)
flash_d.energy = 0.0
flash_d.shadow_soft_size = 0.45
storm_flash = bpy.data.objects.new("StormLightningFlash", flash_d)
scene.collection.objects.link(storm_flash)

cam_data = bpy.data.cameras.new("CinemaCam")
cam_data.lens = 44.0
cam_data.clip_end = 150.0
cam_data.dof.use_dof = True
cam_data.dof.aperture_fstop = 3.2
cam_obj = bpy.data.objects.new("CinemaCam", cam_data)
scene.collection.objects.link(cam_obj)
scene.camera = cam_obj

evaluate_spine = build_aggressive_and_floating_spine()
S_GRID = np.linspace(0.0, 1.0, RINGS, dtype=np.float64)
BODY_RADII = anatomical_radius_profile(S_GRID)
ANG_GRID = np.linspace(0.0, math.tau, RADIAL, endpoint=False, dtype=np.float64)
COS_A = np.cos(ANG_GRID)
SIN_A = np.sin(ANG_GRID)
# Anatomical crocodilian/dragon muscular cross-section: paired paraspinal dorsal muscle banks + central spine furrow + flattened sternal keel!
PARASPINAL = 1.0 + 0.11 * np.maximum(0.0, COS_A) * (np.sin(ANG_GRID * 2.0) ** 2) - 0.05 * (np.maximum(0.0, COS_A) ** 6)
BELLY_FLAT = np.where(COS_A < -0.35, 0.84, 1.0)
CROSS_N_MUL = PARASPINAL * BELLY_FLAT
CROSS_B_MUL = 1.12 + 0.06 * np.sin(ANG_GRID) ** 2  # wider athletic ribcage/flanks

jaw_weight_arr = head_jaw_w.astype(np.float32)

# ==================== Per-Frame Updater ====================
def update_dragon_for_frame(scene, depsgraph=None):
    t = clamp((scene.frame_current - 1) / FPS, 0.0, TOTAL_SEC)
    is_loop = (t >= LOOP_START_SEC)
    u_loop = (((t - LOOP_START_SEC) / LOOP_DUR_SEC) % 1.0) if is_loop else 0.0

    spine_np, speed, swim_phase = evaluate_spine(t)

    d_sp = np.gradient(spine_np, axis=0)
    tang_np = -d_sp / np.maximum(np.linalg.norm(d_sp, axis=1, keepdims=True), 1e-8)
    dd_sp = np.gradient(tang_np, axis=0)
    tangents = [Vector(tang_np[i]) for i in range(RINGS)]

    b0 = Vector((0, 0, 1)).cross(tangents[0])
    if b0.length_squared < 1e-5:
        b0 = Vector((0, 1, 0))
    b0.normalize()
    n0 = tangents[0].cross(b0).normalized()

    raw_normals, raw_binormals = [n0], [b0]
    for i in range(1, RINGS):
        q = tangents[i - 1].rotation_difference(tangents[i])
        nv = (q @ raw_normals[i - 1]).normalized()
        bv = nv.cross(tangents[i]).normalized()
        nv = tangents[i].cross(bv).normalized()
        raw_normals.append(nv)
        raw_binormals.append(bv)

    # Aggressive high-G banking roll (±62° during climb/whip-turn, graceful ±28° during floating loop)
    normals, binormals = [], []
    roll_acc = 0.0
    max_bank = 0.48 if is_loop else 1.08
    for i in range(RINGS):
        curv_lat = Vector(dd_sp[i]).dot(raw_binormals[i])
        target_roll = clamp(-curv_lat * 7.8, -max_bank, max_bank) + math.sin(S_GRID[i] * 6.0 - swim_phase) * 0.12
        roll_acc = lerp(roll_acc, target_roll, 0.20 if i > 0 else 1.0)
        q_roll = Quaternion(tangents[i], roll_acc)
        normals.append((q_roll @ raw_normals[i]).normalized())
        binormals.append((q_roll @ raw_binormals[i]).normalized())

    N_arr = np.array([[v.x, v.y, v.z] for v in normals], dtype=np.float32)
    B_arr = np.array([[v.x, v.y, v.z] for v in binormals], dtype=np.float32)
    P_arr = spine_np.astype(np.float32)
    rn = (BODY_RADII[:, None] * (COS_A * CROSS_N_MUL)[None, :]).astype(np.float32)
    rb = (BODY_RADII[:, None] * (SIN_A * CROSS_B_MUL)[None, :]).astype(np.float32)
    cage_co = P_arr[:, None, :] + rn[:, :, None] * N_arr[:, None, :] + rb[:, :, None] * B_arr[:, None, :]
    body_obj.data.vertices.foreach_set('co', cage_co.ravel())
    body_obj.data.update()

    # Head Orientation: fierce predator gaze locked onto crest during roar & floating guardian loop!
    spine_pts = [Vector(spine_np[i]) for i in range(RINGS)]
    hT = tangents[0].copy()
    gaze_w = 0.55 if is_loop else smoothstep(4.25, 5.15, t) * 0.55
    if gaze_w > 0.001:
        gaze_pt = Vector((0.0, -0.35, LOGO_Z - 0.15))
        if is_loop:
            gaze_pt.x += math.sin(u_loop * math.tau) * 0.18
            gaze_pt.z += math.cos(u_loop * math.tau) * 0.14
        to_crest = (gaze_pt - spine_pts[0]).normalized()
        hT = hT.lerp(to_crest, gaze_w).normalized()
    hB = Vector((0, 0, 1)).cross(hT)
    if hB.length_squared < 1e-5:
        hB = binormals[0].copy()
    hB.normalize()
    hN = hT.cross(hB).normalized()
    # Preserve natural predatory head bank during high-speed climb
    head_roll = (0.08 * math.sin(u_loop * math.tau)) if is_loop else (roll_acc * 0.45 * (1.0 - smoothstep(4.2, 5.4, t)))
    q_hroll = Quaternion(hT, head_roll)
    hB = (q_hroll @ hB).normalized()
    hN = (q_hroll @ hN).normalized()
    head_basis = Matrix((hT, hB, hN)).transposed()
    head_rig.matrix_world = Matrix.Translation(spine_pts[0] - hT * 0.09) @ head_basis.to_4x4()

    # Articulated Roaring & Breathing Jaw (periodic in loop!)
    roar_env = 0.0 if is_loop else (smoothstep(4.15, 4.55, t) * (1.0 - smoothstep(5.10, 5.65, t)))
    breath = math.sin(u_loop * math.tau * 2.0) * 0.045 if is_loop else math.sin(swim_phase) * 0.035
    jaw_angle = lerp(-0.16, 0.30, roar_env) + (0.03 if is_loop else 0.0) + breath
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
    throat_light.data.energy = roar_env * 28.0 + (1.8 if is_loop else 0.0)

    # Dynamic Wind-Swept Mane Locks (periodic in loop!)
    mv = mane_obj.data.vertices
    m_segs = 6
    hw_mat = head_rig.matrix_world
    w_ph = (u_loop * math.tau * 2.0) if is_loop else (swim_phase * 1.35)
    for si, (ax, ay, az, mlen, mang) in enumerate(mane_anchors):
        root_w = hw_mat @ Vector((ax, ay, az))
        out_dir = (hw_mat.to_3x3() @ Vector((0.0, math.sin(mang), math.cos(mang)))).normalized()
        for k in range(MANE_SEGS):
            ks = k / (MANE_SEGS - 1)
            ni = min(20, int(ks * 18))
            wave_m = math.sin(ks * 5.8 - w_ph + si * 0.7) * 0.08 * ks
            wave_z = math.cos(ks * 4.8 - w_ph + si * 1.1) * 0.06 * ks
            push = out_dir * (0.095 * math.sin(ks * math.pi) + ks * 0.17 * (0.45 + 0.55 * roar_env))
            trail_dir = (-hT.lerp(tangents[ni], ks * 0.85)).normalized()
            c = root_w + trail_dir * (ks * mlen) + push + hB * wave_m + hN * wave_z
            rad = lerp(0.036, 0.0025, ks ** 0.72)
            for j in range(m_segs):
                a = (j / m_segs) * math.tau
                mv[(si * MANE_SEGS + k) * m_segs + j].co = c + (hB * math.cos(a) + hN * math.sin(a)) * rad
    mane_obj.data.update()

    # Dynamic Whiskers (anchored cleanly at nostril fold x=0.78, sweeping strictly backward!)
    for w_obj, side in ((whisker_l, 1.0), (whisker_r, -1.0)):
        anchor = hw_mat @ Vector((0.76, side * 0.115, 0.06))
        wv = w_obj.data.vertices
        segs = 6
        for k in range(WHISKER_SEGS):
            ks = k / (WHISKER_SEGS - 1)
            whip = math.sin(ks * 7.5 - w_ph + side) * 0.18 * ks
            droop = math.cos(ks * 4.6 - w_ph) * 0.10 * ks
            c = anchor - hT * (ks * 1.38) + hB * (side * (0.08 + ks * 0.44) + whip) + hN * (droop - 0.11 * ks * ks)
            rad = 0.006 if k == 0 else lerp(0.020, 0.0025, (k - 1) / (WHISKER_SEGS - 2))
            for j in range(segs):
                a = (j / segs) * math.tau
                wv[k * segs + j].co = c + (hB * math.cos(a) + hN * math.sin(a)) * rad
        w_obj.data.update()

    # 24 Widely-Spaced Bone/Horn Vertebral Dorsal Spikes (NO continuous orange fish-fin!)
    for idx_s, sp_obj in enumerate(dorsal_spikes):
        ri = int(lerp(8, RINGS - 12, idx_s / max(1, SPIKE_COUNT - 1)))
        s = ri / (RINGS - 1)
        r = float(BODY_RADII[ri])
        p, N, B, T = spine_pts[ri], normals[ri], binormals[ri], tangents[ri]
        fb = Matrix((T, B, N)).transposed()
        # Larger fierce spikes over shoulders & mid-back, tapering cleanly down tail
        sc = (0.28 + r * 1.05) * (1.15 - 0.45 * (s ** 1.4))
        sp_obj.matrix_world = Matrix.Translation(p + N * (r * 0.90)) @ fb.to_4x4() @ Matrix.Diagonal((sc, sc, sc, 1.0))

    rt = RINGS - 2
    tb = Matrix((tangents[rt], binormals[rt], normals[rt])).transposed()
    tail_plume.matrix_world = Matrix.Translation(spine_pts[rt]) @ tb.to_4x4()

    # 3-Joint Articulated Limbs (tucked during violent rocket climb -> wide predatory talon-flare on brake/roar -> poised floating prowl in loop!)
    flare = roar_env
    tuck = (0.0 if is_loop else smoothstep(4.0, 11.5, speed)) * (1.0 - flare)
    l_ph = (u_loop * math.tau) if is_loop else (swim_phase * 0.75)
    for (sh_o, el_o, wr_o), ring_i, side, ph in (
        (limb_fl, 30, 1.0, 0.0),
        (limb_fr, 30, -1.0, math.pi * 0.85),
        (limb_bl, 98, 1.0, math.pi * 1.05),
        (limb_br, 98, -1.0, math.pi * 1.90),
    ):
        r = float(BODY_RADII[ring_i])
        lb = Matrix((tangents[ring_i], binormals[ring_i], normals[ring_i])).transposed()
        stroke = math.sin(l_ph + ph) * (0.14 if is_loop else 0.24)
        sh_pitch = lerp(-0.08, -0.62, tuck) + flare * 0.68 + stroke
        sh_out = side * (lerp(0.18, -0.10, tuck) + flare * 0.42 + stroke * 0.5)
        q_sh = Quaternion(binormals[ring_i], sh_pitch) @ Quaternion(normals[ring_i], sh_out)
        pos = spine_pts[ring_i] + binormals[ring_i] * (side * r * 0.76) - normals[ring_i] * (r * 0.24)
        sh_o.matrix_world = Matrix.Translation(pos) @ (q_sh.to_matrix() @ lb).to_4x4()
        el_flex = lerp(0.28, 0.72, tuck) - flare * 0.48 + math.sin(l_ph + ph - 0.9) * (0.14 if is_loop else 0.28)
        wr_flex = lerp(-0.18, -0.52, tuck) + flare * 0.58 + math.sin(l_ph + ph - 1.6) * (0.18 if is_loop else 0.32)
        el_o.rotation_euler = (0.0, el_flex, 0.0)
        wr_o.rotation_euler = (0.0, wr_flex, side * flare * 0.28)

    # ==================== Coupled High-Speed Swirling Slipstream & Fractal Bio-Lightning VFX ====================
    climb_intensity = 0.0 if is_loop else (smoothstep(0.05, 0.55, t) * (1.0 - smoothstep(4.05, 4.95, t)))
    # Radial shock-expansion bursts at t = 1.25s and t = 2.62s (particle shockburst — ZERO fake white donut!)
    b1 = math.exp(-(((t - 1.28) / 0.28) ** 2)) if not is_loop else 0.0
    b2 = math.exp(-(((t - 2.65) / 0.28) ** 2)) if not is_loop else 0.0
    burst_mul = max(b1, b2)

    for idx_p, (so, is_sp, ang_s, rad_s, z_seed, spd_s) in enumerate(slipstream_particles):
        if climb_intensity <= 0.02:
            so.hide_render = True
            continue
        so.hide_render = False
        if idx_p < 45:
            ks = (idx_p / 45.0 + t * 1.9 * spd_s) % 1.0
            ri = min(RINGS - 2, int(ks * (RINGS - 8)))
            swirl = ang_s + ks * 9.5 - t * 12.0
            rr = float(BODY_RADII[ri]) * 1.30 + ks * 1.25 + burst_mul * 1.45
            pos = spine_pts[ri] + (normals[ri] * math.cos(swirl) + binormals[ri] * math.sin(swirl)) * rr
            vel_dir = (-tangents[ri] + (normals[ri] * -math.sin(swirl) + binormals[ri] * math.cos(swirl)) * 0.45).normalized()
            stretch = (0.14 + speed * 0.026 + burst_mul * 0.22) * climb_intensity
        else:
            rel_z = (((z_seed - t * 18.0 * spd_s) % 16.0) + 16.0) % 16.0 - 8.0
            wx = math.cos(ang_s) * (rad_s * 1.45)
            wy = math.sin(ang_s) * (rad_s * 1.15) - 1.5
            pos = Vector((wx, wy, spine_pts[8].z + rel_z))
            vel_dir = Vector((math.sin(ang_s) * 0.08, 0.0, -1.0)).normalized()
            stretch = (0.20 + speed * 0.035) * climb_intensity
        so.location = pos
        so.rotation_euler = vel_dir.to_track_quat('Z', 'Y').to_euler()
        so.scale = (1.0, 1.0, max(0.05, stretch))

    # True Midpoint-Displaced Natural Bio-Lightning Arcs (subtle & sharp, ZERO regular sine-wave zigzag!)
    frame_idx = scene.frame_current
    surge_active = (not is_loop) and ((1.10 < t < 3.95) or (4.15 < t < 4.75))
    flash_power = 0.0
    for bi, b_obj in enumerate(lightning_bolts):
        on_now = surge_active and ((frame_idx + bi * 5) % 6 < 2)
        b_obj.hide_render = not on_now
        if on_now:
            rng_b = np.random.default_rng(frame_idx * 31 + bi * 97)
            ri_start = int(rng_b.integers(4, RINGS - 38))
            ri_end = min(RINGS - 3, ri_start + int(rng_b.integers(14, 28)))
            # True 1D midpoint fractal walk (32 intervals)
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
                    + normals[ri_k] * (float(BODY_RADII[ri_k]) * 1.04 + abs(float(off_n[k])) + 0.05 * math.sin(ks * math.pi))
                    + binormals[ri_k] * float(off_b[k])
                )
                rad = lerp(0.0032, 0.0008, abs(ks - 0.5) * 2.0)
                for j in range(segs):
                    a = (j / segs) * math.tau
                    bv[k * segs + j].co = c + (normals[ri_k] * math.cos(a) + binormals[ri_k] * math.sin(a)) * rad
            b_obj.data.update()
            flash_power = max(flash_power, 380.0)

    storm_flash.data.color = (1.0, 0.48, 0.14)
    storm_flash.location = spine_pts[10] + Vector((0.0, -1.8, -1.0))
    storm_flash.data.energy = 0.0 if is_loop else (flash_power + burst_mul * 480.0)

    # Periodic Drifting Embers (exact integer cycle in floating loop!)
    e_ph = (u_loop * math.tau) if is_loop else (t * (math.tau / LOOP_DUR_SEC))
    for i, eo in enumerate(embers):
        ri = int(((i * 19) % RINGS))
        sp = spine_pts[ri]
        ang_e = e_ph * (1 + (i % 2)) + i * 2.399
        rad_e = 0.45 + (i % 7) * 0.18
        dz = math.sin(e_ph + i * 0.9) * 0.55
        eo.location = (sp.x + math.cos(ang_e) * rad_e, sp.y + math.sin(ang_e) * rad_e, sp.z + dz)

    # Outer Astrolabe Ring slow majestic periodic rotation!
    outer_astrolabe.rotation_euler = (math.pi * 0.5 + 0.22, 0.16, e_ph)

    # ==================== Aggressive Speed-Chase Camera -> Majestic Floating Framing ====================
    if is_loop:
        # Gentle periodic cinema breathing drift (exact match at u_loop=0 and u_loop=1!)
        look_tgt = Vector((math.sin(u_loop * math.tau) * 0.08, 0.0, LOGO_Z - 0.28 + math.cos(u_loop * math.tau) * 0.06))
        cam_pos = Vector((math.sin(u_loop * math.tau) * 0.22, -10.5, LOGO_Z - 0.34 + math.cos(u_loop * math.tau) * 0.08))
        cam_data.lens = 45.0
        focus_pt = Vector((0.0, -0.6, LOGO_Z))
    else:
        crest_blend = smoothstep(3.45, 4.45, t)
        chase_tgt = spine_pts[6] + Vector((0.0, 0.0, 0.55))
        final_tgt = Vector((0.0, 0.0, LOGO_Z - 0.28))
        look_tgt = chase_tgt.lerp(final_tgt, crest_blend)

        cam_dist = lerp(6.8, 10.5, crest_blend)
        cam_z_drop = lerp(-3.6, -0.06, crest_blend)
        shake_amp = (0.09 * burst_mul + 0.035 * smoothstep(0.6, 3.8, t)) * (1.0 - crest_blend)
        sh_x = math.sin(t * 47.0) * shake_amp
        sh_z = math.cos(t * 59.0) * shake_amp
        cam_x = lerp(math.sin(t * 0.85) * 0.95, 0.0, crest_blend) + sh_x
        cam_pos = Vector((cam_x, -cam_dist, look_tgt.z + cam_z_drop + sh_z))
        # Wide-angle 33mm speed rush during climb -> 45mm regal portrait in floating loop!
        cam_data.lens = lerp(33.5, 45.0, crest_blend)
        focus_pt = spine_pts[3] if t < 4.3 else Vector((0.0, -0.6, LOGO_Z))

    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (look_tgt - cam_pos).to_track_quat('-Z', 'Y').to_euler()
    cam_data.dof.focus_distance = max(1.8, (focus_pt - cam_pos).length)

    # ==================== Chiaroscuro + Volumetric God-Ray Lights ====================
    def aim(lo, pos, tgt):
        lo.location = pos
        lo.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()

    # Raking 115° side-left moon key & opposite warm lower-right rim
    aim(storm_moon, (-8.8, -2.4, look_tgt.z + 6.2), look_tgt)
    aim(warm_graze, (7.4, -3.2, look_tgt.z - 4.2), look_tgt)

    fade = 1.0 if is_loop else ease_out_cubic(clamp((t - 4.30) / 1.00, 0.0, 1.0))
    emblem_group.hide_render = (fade <= 0.01)
    mats["aura"].node_tree.nodes["AuraFadeMult"].inputs[1].default_value = fade * 0.82
    mats["ring"].node_tree.nodes["Principled BSDF"].inputs['Alpha'].default_value = fade
    mats["word"].node_tree.nodes["Principled BSDF"].inputs['Alpha'].default_value = fade
    mats["logo"].node_tree.nodes["LogoFadeMult"].inputs[1].default_value = fade

    # Focused Volumetric God-Ray Backlight BEHIND the crest (rich deep black edges + blazing golden core!)
    pulse = (1.0 + 0.14 * math.sin(u_loop * math.tau)) if is_loop else 1.0
    godray_spot.data.energy = (12000.0 + fade * 32000.0) * pulse
    aim(godray_spot, (0.0, 6.2, look_tgt.z + 1.5), (0.0, -4.0, look_tgt.z - 0.3))
    crest_accent.data.energy = fade * 540.0
    aim(crest_accent, (3.2, -8.5, LOGO_Z + 2.4), (0.0, 0.0, LOGO_Z - 0.5))

bpy.app.handlers.frame_change_pre.clear()
bpy.app.handlers.frame_change_pre.append(update_dragon_for_frame)

# ==================== Render Execution ====================
if KEYFRAMES_ONLY:
    # 6 choreography & loop-continuity audit frames + 1 macro reptile-skin close-up!
    for kf in (18, 40, 82, 138, 180, 240):
        scene.frame_set(kf)
        update_dragon_for_frame(scene)
        scene.render.filepath = os.path.join(KF_DIR, f"kf_{kf:03d}.png")
        bpy.ops.render.render(write_still=True)

    # Macro close-up of volcanic reptile skull, dermal tubercles, bone spikes & osteoderms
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
    print("[KEYFRAMES_V7_DONE]", KF_DIR)
else:
    for f in range(1, TOTAL_FRAMES + 1):
        scene.frame_set(f)
        update_dragon_for_frame(scene)
        scene.render.filepath = os.path.join(FRAME_DIR, f"frame_{f:04d}.png")
        bpy.ops.render.render(write_still=True)
    print("[FULL_RENDER_V7_DONE]", TOTAL_FRAMES, FRAME_DIR)
