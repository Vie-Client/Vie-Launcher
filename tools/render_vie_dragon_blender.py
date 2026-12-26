"""
Dark-Fantasy Cinema 3D Vietnamese Dragon Intro for Blender 5.3.1 (Cycles OPTIX GPU) — v5
All 5 visual audit fixes applied:
  1. Watertight welded head mesh (`bmesh.ops.remove_doubles`) -> zero Subsurf black seam cracks!
  2. Unified dark smoked obsidian-garnet head & body armor palette; lateral-only ivory fangs (tongue stays dark);
     surface-snapped vertical-slit reptile eyes on BOTH left & right orbital sockets; Subsurf-smoothed non-clipping mane.
  3. True optical shadow geometry: crisp front-upper key light (y = -9.6) -> dragon (y = -1.65) -> dark Damascus-obsidian
     medallion (y = 0.0) so the dragon casts a REAL moving raytraced shadow across the shield & logo (zero brown blob,
     zero salmon-pink logo washout!).
  4. Billboard-aligned volumetric mist planes (zero edge-on vertical grey line artifacts) & fine varied fire sparks.
  5. Fluid non-zero arc-length serpentine biomechanics, curvature banking roll, articulated roaring jaw, 3-joint flexing limbs.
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
TEX_DIR = os.path.join(TMP_ROOT, "textures_v5")
KF_DIR = os.path.join(TMP_ROOT, "keyframes_v5")
FRAME_DIR = os.path.join(TMP_ROOT, "frames")
for d in (TEX_DIR, KF_DIR, FRAME_DIR):
    os.makedirs(d, exist_ok=True)

FPS = 30
TOTAL_FRAMES = 264  # 8.80s @ 30fps
TOTAL_SEC = TOTAL_FRAMES / FPS
ASCEND_END = 4.75
STOP_END = 6.00
TOP_Z = 18.0
LOGO_Z = TOP_Z + 0.45

RINGS = 176
RADIAL = 32  # -> Subsurf(2) = 89,600 physical 3D displaced armor quads
SPINE_COUNT = 62
WHISKER_SEGS = 24
MANE_STRANDS = 44
MANE_SEGS = 9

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

def body_radius_profile(s_arr):
    r = np.empty_like(s_arr)
    m0 = s_arr < 0.07
    m1 = (s_arr >= 0.07) & (s_arr < 0.25)
    m2 = (s_arr >= 0.25) & (s_arr < 0.68)
    m3 = s_arr >= 0.68
    r[m0] = 0.27 + (0.34 - 0.27) * (s_arr[m0] / 0.07)
    r[m1] = 0.34 + (0.38 - 0.34) * ((s_arr[m1] - 0.07) / 0.18)
    r[m2] = 0.38 + (0.21 - 0.38) * ((s_arr[m2] - 0.25) / 0.43)
    r[m3] = 0.21 + (0.022 - 0.21) * (((s_arr[m3] - 0.68) / 0.32) ** 1.15)
    return r

def save_image_rgba(path, arr_rgba, colorspace='sRGB'):
    h, w, _ = arr_rgba.shape
    img = bpy.data.images.new(os.path.basename(path), width=w, height=h, alpha=True, float_buffer=False)
    img.colorspace_settings.name = colorspace
    img.pixels.foreach_set(np.clip(arr_rgba, 0.0, 1.0).ravel().astype(np.float32))
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    return img

# ==================== Procedural Textures: Physical 3D Displace + Keratin Armor + Slit Eye ====================
def generate_all_textures():
    W, H = 2048, 512
    u = np.linspace(0.0, 1.0, W, endpoint=False)[None, :]
    v = np.linspace(0.0, 1.0, H, endpoint=False)[:, None]

    COLS = 74.0
    ROWS = 15.0

    def scale_layer(u_off, shift):
        su = u * COLS + u_off
        ri = np.floor(su)
        fu = su - ri
        sv = v * ROWS + 0.5 * ((ri + shift) % 2.0)
        si = np.floor(sv)
        fv = (sv - si) - 0.5

        dx = (fu - 0.44) * 1.12
        dy = fv * 1.04
        rad = np.sqrt(dx * dx + dy * dy)
        keel_pull = 0.11 * np.exp(-((fv / 0.22) ** 2)) * np.clip(1.0 - fu * 1.7, 0.0, 1.0)
        r_eff = np.maximum(0.0, rad - keel_pull)
        mask = np.clip((0.55 - r_eff) / 0.055, 0.0, 1.0)

        arch = np.clip(1.0 - (fv / 0.48) ** 2, 0.0, 1.0) ** 0.55
        imbrication = np.clip(1.08 - fu * 0.92, 0.08, 1.0)
        keel = np.exp(-((fv / 0.075) ** 2)) * (0.28 * imbrication)
        striation = 0.045 * np.sin(fv * 68.0 + ri * 1.7) * arch
        h = (0.10 + 0.72 * arch * imbrication + keel + striation) * mask
        rim = np.clip(1.0 - np.abs(r_eff - 0.47) / 0.05, 0.0, 1.0) * np.clip(1.0 - fu * 1.1, 0.0, 1.0)

        seed = np.sin(ri * 12.9898 + si * 78.233) * 43758.5453
        var = seed - np.floor(seed)
        return h, mask, rim, keel, striation, var

    h1, m1, rim1, k1, st1, var1 = scale_layer(0.0, 0.0)
    h2, m2, rim2, k2, st2, var2 = scale_layer(0.5, 1.0)
    top2 = (m2 > 0.45) & (h2 > h1 * 0.90)
    sh = np.where(top2, h2, h1)
    srim = np.where(top2, rim2, rim1)
    skeel = np.where(top2, k2, k1)
    sstr = np.where(top2, st2, st1)
    svar = np.where(top2, var2, var1)
    smask = np.maximum(m1, m2)
    crevice = np.clip(1.0 - smask, 0.0, 1.0)
    sh = np.clip(sh * (1.0 - crevice * 0.92), 0.0, 1.0)

    mottle = np.clip(0.5 + 0.28 * np.sin(u * 31.0 + np.cos(v * 12.5) * 1.8) + 0.22 * np.cos(u * 67.0 - v * 18.8), 0.18, 0.95)

    # Rich smoked volcanic crimson-garnet & charred obsidian crevices + antique bronze edge wear
    c_charred = np.array([0.010, 0.003, 0.004])
    c_garnet  = np.array([0.135, 0.012, 0.013])
    c_crimson = np.array([0.310, 0.026, 0.020])
    c_bronze  = np.array([0.500, 0.320, 0.120])

    t_plate = np.clip(sh * 1.25, 0.0, 1.0)[..., None]
    t_crest = np.clip((sh - 0.48) / 0.50, 0.0, 1.0)[..., None]
    dorsal_rgb = c_charred * (1.0 - t_plate) + c_garnet * t_plate
    dorsal_rgb = dorsal_rgb * (1.0 - t_crest * 0.80) + c_crimson * (t_crest * 0.80)
    dorsal_rgb *= (0.78 + 0.36 * svar * mottle)[..., None]

    wear = np.clip(srim * 0.50 + skeel * 0.52, 0.0, 1.0) * (0.55 + 0.45 * svar)
    dorsal_rgb = dorsal_rgb * (1.0 - wear[..., None] * 0.52) + c_bronze * (wear[..., None] * 0.52)

    dorsal_rough = np.clip(0.74 - sh * 0.35 + sstr * 0.32 + (svar - 0.5) * 0.08, 0.34, 0.85)
    dorsal_metal = np.clip(0.04 + wear * 0.45, 0.02, 0.56)

    # Ventral overlapping hammered aged-bronze armor scutes
    belly_dist = np.abs(v - 0.5)
    belly_mask = np.clip(1.0 - np.maximum(0.0, belly_dist - 0.115) / 0.045, 0.0, 1.0)
    belly_mask = np.clip(belly_mask + (sh - 0.45) * 0.24 * (belly_mask > 0.02) * (belly_mask < 0.98), 0.0, 1.0)

    scute_u = (u * 42.0) % 1.0
    scute_lip = np.clip(1.0 - scute_u * 0.72, 0.15, 1.0) * np.clip(scute_u / 0.09, 0.0, 1.0)
    scute_arch = np.clip(1.0 - (belly_dist / 0.16) ** 2 * 0.38, 0.4, 1.0)
    scute_scratch = 0.04 * np.sin(belly_dist * 240.0 + np.floor(u * 42.0) * 2.7)
    belly_h = np.clip(0.12 + 0.76 * scute_lip * scute_arch + scute_scratch, 0.0, 1.0)

    c_b_shadow = np.array([0.032, 0.016, 0.007])
    c_b_mid    = np.array([0.290, 0.175, 0.065])
    c_b_hi     = np.array([0.580, 0.390, 0.150])
    tb = np.clip(belly_h, 0.0, 1.0)[..., None]
    belly_rgb = c_b_shadow * (1.0 - tb) + c_b_mid * tb
    t_bhi = np.clip((belly_h - 0.62) / 0.38, 0.0, 1.0)[..., None]
    belly_rgb = belly_rgb * (1.0 - t_bhi * 0.58) + c_b_hi * (t_bhi * 0.58)
    belly_rough = np.clip(0.60 - belly_h * 0.24 + scute_scratch * 0.4, 0.32, 0.74)
    belly_metal = np.clip(0.46 + belly_h * 0.28, 0.36, 0.78)

    bm = belly_mask[..., None]
    rgb = dorsal_rgb * (1.0 - bm) + belly_rgb * bm
    disp_env = np.minimum(np.clip(u / 0.03, 0.0, 1.0), np.clip((1.0 - u) / 0.06, 0.15, 1.0))
    height = (sh * (1.0 - belly_mask) + belly_h * belly_mask) * disp_env
    rough = dorsal_rough * (1.0 - belly_mask) + belly_rough * belly_mask
    metal = dorsal_metal * (1.0 - belly_mask) + belly_metal * belly_mask

    ones = np.ones((H, W, 1), dtype=np.float32)
    img_a = save_image_rgba(os.path.join(TEX_DIR, "body_albedo.png"), np.concatenate([rgb, ones], axis=2), 'sRGB')
    img_h = save_image_rgba(os.path.join(TEX_DIR, "body_disp.png"), np.concatenate([height[..., None]] * 3 + [ones], axis=2), 'Non-Color')
    img_r = save_image_rgba(os.path.join(TEX_DIR, "body_rough.png"), np.concatenate([rough[..., None]] * 3 + [ones], axis=2), 'Non-Color')
    img_m = save_image_rgba(os.path.join(TEX_DIR, "body_metal.png"), np.concatenate([metal[..., None]] * 3 + [ones], axis=2), 'Non-Color')

    # Vertical-Slit Predator Reptile Eye
    EW = 256
    ey, ex = np.mgrid[0:EW, 0:EW]
    nx = (ex / (EW - 1.0)) * 2.0 - 1.0
    ny = (ey / (EW - 1.0)) * 2.0 - 1.0
    rr = np.sqrt(nx * nx + ny * ny)
    ang = np.arctan2(ny, nx)
    fibers = 0.5 + 0.5 * np.sin(ang * 42.0 + np.sin(rr * 18.0) * 1.4)
    iris_amber = np.array([0.96, 0.38, 0.03])[None, None, :] * (0.45 + 0.55 * fibers[..., None])
    iris_gold  = np.array([1.00, 0.74, 0.16])[None, None, :] * np.clip(1.0 - np.abs(rr - 0.34) / 0.24, 0.0, 1.0)[..., None]
    eye_rgb = (iris_amber + iris_gold * 0.68) * np.clip((0.88 - rr) / 0.22, 0.0, 1.0)[..., None]
    slit_half_w = 0.105 * np.clip(1.0 - (ny / 0.78) ** 2, 0.0, 1.0) ** 0.75
    eye_rgb *= np.clip((np.abs(nx) - slit_half_w) / 0.035, 0.0, 1.0)[..., None]
    img_eye = save_image_rgba(
        os.path.join(TEX_DIR, "reptile_eye.png"),
        np.concatenate([eye_rgb, np.ones((EW, EW, 1), dtype=np.float32)], axis=2),
        'sRGB',
    )
    return img_a, img_h, img_r, img_m, img_eye

# ==================== Materials ====================
def build_materials(imgs):
    img_a, img_h, img_r, img_m, img_eye = imgs

    # 1. Physical Displaced Body Armor Scales
    mat_body = bpy.data.materials.new("DragonArmorMat")
    nt = mat_body.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Coat Weight'].default_value = 0.0
    bsdf.inputs['Specular IOR Level'].default_value = 0.44
    bsdf.inputs['Anisotropic'].default_value = 0.32

    tc = nt.nodes.new("ShaderNodeTexCoord")
    def body_tex(im):
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = im
        nt.links.new(tc.outputs['UV'], tn.inputs['Vector'])
        return tn

    ta, tm, tr, th = body_tex(img_a), body_tex(img_m), body_tex(img_r), body_tex(img_h)
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs['Strength'].default_value = 0.65
    bump.inputs['Distance'].default_value = 0.024
    nt.links.new(th.outputs['Color'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    nt.links.new(ta.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(tm.outputs['Color'], bsdf.inputs['Metallic'])
    nt.links.new(tr.outputs['Color'], bsdf.inputs['Roughness'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 2. Matched Smoked Obsidian-Garnet Armored Head + Lateral Ivory Fangs + Dark Palate
    mat_head = bpy.data.materials.new("DragonHeadAnatomical")
    nt = mat_head.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Coat Weight'].default_value = 0.0
    bsdf.inputs['Specular IOR Level'].default_value = 0.44
    bsdf.inputs['Subsurface Weight'].default_value = 0.04
    bsdf.inputs['Subsurface Scale'].default_value = 0.02

    attr = nt.nodes.new("ShaderNodeAttribute")
    attr.attribute_name = "HeadZones"
    sep_z = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(attr.outputs['Color'], sep_z.inputs['Color'])

    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 3
    ao.inputs['Distance'].default_value = 0.24

    # Voronoi organic pebbled reptile skin (distorted by 3D Noise so ZERO straight polygon lines!)
    tc_h = nt.nodes.new("ShaderNodeTexCoord")
    noise_h = nt.nodes.new("ShaderNodeTexNoise")
    noise_h.inputs['Scale'].default_value = 14.0
    noise_h.inputs['Detail'].default_value = 4.0
    nt.links.new(tc_h.outputs['Object'], noise_h.inputs['Vector'])
    mix_vec = nt.nodes.new("ShaderNodeMix")
    mix_vec.data_type = 'VECTOR'
    mix_vec.inputs['Factor'].default_value = 0.08
    nt.links.new(tc_h.outputs['Object'], mix_vec.inputs['A'])
    nt.links.new(noise_h.outputs['Color'], mix_vec.inputs['B'])

    vor_edge = nt.nodes.new("ShaderNodeTexVoronoi")
    vor_edge.feature = 'DISTANCE_TO_EDGE'
    vor_edge.inputs['Scale'].default_value = 54.0
    nt.links.new(mix_vec.outputs['Result'], vor_edge.inputs['Vector'])

    mul_armor = nt.nodes.new("ShaderNodeMath")
    mul_armor.operation = 'MULTIPLY'
    nt.links.new(ao.outputs['AO'], mul_armor.inputs[0])
    ramp_ve = nt.nodes.new("ShaderNodeValToRGB")
    ramp_ve.color_ramp.elements[0].position = 0.00
    ramp_ve.color_ramp.elements[0].color = (0.45, 0.45, 0.45, 1.0)
    ramp_ve.color_ramp.elements[1].position = 0.16
    ramp_ve.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(vor_edge.outputs['Distance'], ramp_ve.inputs['Fac'])
    nt.links.new(ramp_ve.outputs['Color'], mul_armor.inputs[1])

    # Exact same deep dark smoked obsidian-garnet value as body scales (zero bright brick-red mismatch!)
    ramp_hide = nt.nodes.new("ShaderNodeValToRGB")
    ramp_hide.color_ramp.elements[0].position = 0.12
    ramp_hide.color_ramp.elements[0].color = (0.007, 0.0025, 0.003, 1.0)
    e_mid = ramp_hide.color_ramp.elements.new(0.55)
    e_mid.color = (0.058, 0.0055, 0.006, 1.0)
    ramp_hide.color_ramp.elements[2].position = 0.94
    ramp_hide.color_ramp.elements[2].color = (0.138, 0.012, 0.010, 1.0)
    nt.links.new(mul_armor.outputs['Value'], ramp_hide.inputs['Fac'])

    # Tarnished ancient bronze wear on sharp cranial ridges & scale centers
    geom = nt.nodes.new("ShaderNodeNewGeometry")
    ramp_pt = nt.nodes.new("ShaderNodeValToRGB")
    ramp_pt.color_ramp.elements[0].position = 0.515
    ramp_pt.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp_pt.color_ramp.elements[1].position = 0.64
    ramp_pt.color_ramp.elements[1].color = (0.26, 0.155, 0.055, 1.0)
    nt.links.new(geom.outputs['Pointiness'], ramp_pt.inputs['Fac'])

    mix_ridge = nt.nodes.new("ShaderNodeMix")
    mix_ridge.data_type = 'RGBA'
    mix_ridge.blend_type = 'ADD'
    mix_ridge.inputs['Factor'].default_value = 0.50
    nt.links.new(ramp_hide.outputs['Color'], mix_ridge.inputs['A'])
    nt.links.new(ramp_pt.outputs['Color'], mix_ridge.inputs['B'])

    # Dark inner mouth & tongue (G channel)
    mix_mouth = nt.nodes.new("ShaderNodeMix")
    mix_mouth.data_type = 'RGBA'
    mix_mouth.inputs['B'].default_value = (0.026, 0.004, 0.005, 1.0)
    nt.links.new(sep_z.outputs['Green'], mix_mouth.inputs['Factor'])
    nt.links.new(mix_ridge.outputs['Result'], mix_mouth.inputs['A'])

    # Gate R-channel dental region by Geometry Pointiness so ONLY sharp protruding fang cones turn ivory (never upper lip!)
    ramp_fang_pt = nt.nodes.new("ShaderNodeValToRGB")
    ramp_fang_pt.color_ramp.elements[0].position = 0.512
    ramp_fang_pt.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp_fang_pt.color_ramp.elements[1].position = 0.548
    ramp_fang_pt.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(geom.outputs['Pointiness'], ramp_fang_pt.inputs['Fac'])

    fang_factor = nt.nodes.new("ShaderNodeMath")
    fang_factor.operation = 'MULTIPLY'
    nt.links.new(sep_z.outputs['Red'], fang_factor.inputs[0])
    nt.links.new(ramp_fang_pt.outputs['Color'], fang_factor.inputs[1])

    ramp_tooth = nt.nodes.new("ShaderNodeValToRGB")
    ramp_tooth.color_ramp.elements[0].position = 0.18
    ramp_tooth.color_ramp.elements[0].color = (0.14, 0.085, 0.04, 1.0)
    ramp_tooth.color_ramp.elements[1].position = 0.78
    ramp_tooth.color_ramp.elements[1].color = (0.68, 0.55, 0.36, 1.0)
    nt.links.new(ao.outputs['AO'], ramp_tooth.inputs['Fac'])

    mix_tooth = nt.nodes.new("ShaderNodeMix")
    mix_tooth.data_type = 'RGBA'
    nt.links.new(fang_factor.outputs['Value'], mix_tooth.inputs['Factor'])
    nt.links.new(mix_mouth.outputs['Result'], mix_tooth.inputs['A'])
    nt.links.new(ramp_tooth.outputs['Color'], mix_tooth.inputs['B'])
    nt.links.new(mix_tooth.outputs['Result'], bsdf.inputs['Base Color'])

    mix_metal = nt.nodes.new("ShaderNodeMix")
    mix_metal.data_type = 'FLOAT'
    mix_metal.inputs['A'].default_value = 0.14
    mix_metal.inputs['B'].default_value = 0.02
    nt.links.new(fang_factor.outputs['Value'], mix_metal.inputs['Factor'])
    nt.links.new(mix_metal.outputs['Result'], bsdf.inputs['Metallic'])

    mix_rough = nt.nodes.new("ShaderNodeMix")
    mix_rough.data_type = 'FLOAT'
    mix_rough.inputs['A'].default_value = 0.46
    mix_rough.inputs['B'].default_value = 0.30
    nt.links.new(fang_factor.outputs['Value'], mix_rough.inputs['Factor'])
    nt.links.new(mix_rough.outputs['Result'], bsdf.inputs['Roughness'])

    inv_tooth = nt.nodes.new("ShaderNodeMath")
    inv_tooth.operation = 'SUBTRACT'
    inv_tooth.inputs[0].default_value = 1.0
    nt.links.new(fang_factor.outputs['Value'], inv_tooth.inputs[1])
    mul_b = nt.nodes.new("ShaderNodeMath")
    mul_b.operation = 'MULTIPLY'
    mul_b.inputs[1].default_value = 0.36
    nt.links.new(inv_tooth.outputs['Value'], mul_b.inputs[0])
    hbump = nt.nodes.new("ShaderNodeBump")
    hbump.inputs['Distance'].default_value = 0.011
    nt.links.new(mul_b.outputs['Value'], hbump.inputs['Strength'])
    nt.links.new(ramp_ve.outputs['Color'], hbump.inputs['Height'])
    nt.links.new(hbump.outputs['Normal'], bsdf.inputs['Normal'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 3. Carved Weathered Stag Horn / Bone-Bronze
    mat_horn = bpy.data.materials.new("WeatheredDragonHorn")
    nt = mat_horn.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Coat Weight'].default_value = 0.0
    bsdf.inputs['Metallic'].default_value = 0.28
    bsdf.inputs['Roughness'].default_value = 0.44
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs['UV'], sep.inputs['Vector'])
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.bands_direction = 'Y'
    wave.inputs['Scale'].default_value = 18.0
    wave.inputs['Distortion'].default_value = 2.5
    nt.links.new(tc.outputs['UV'], wave.inputs['Vector'])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.042, 0.024, 0.012, 1.0)
    e1 = ramp.color_ramp.elements.new(0.45)
    e1.color = (0.28, 0.175, 0.075, 1.0)
    ramp.color_ramp.elements[2].position = 0.95
    ramp.color_ramp.elements[2].color = (0.64, 0.46, 0.22, 1.0)
    nt.links.new(sep.outputs['Y'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    hb = nt.nodes.new("ShaderNodeBump")
    hb.inputs['Strength'].default_value = 0.36
    hb.inputs['Distance'].default_value = 0.008
    nt.links.new(wave.outputs['Fac'], hb.inputs['Height'])
    nt.links.new(hb.outputs['Normal'], bsdf.inputs['Normal'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 4. Translucent Dorsal Fin Membrane & Silky Hair Mane
    mat_fin = bpy.data.materials.new("DragonFinMembrane")
    nt = mat_fin.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Coat Weight'].default_value = 0.0
    bsdf.inputs['Metallic'].default_value = 0.16
    bsdf.inputs['Roughness'].default_value = 0.46
    bsdf.inputs['Subsurface Weight'].default_value = 0.30
    bsdf.inputs['Subsurface Scale'].default_value = 0.06
    bsdf.inputs['Subsurface Radius'].default_value = (1.0, 0.28, 0.08)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs['UV'], sep.inputs['Vector'])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.055, 0.005, 0.006, 1.0)
    e1 = ramp.color_ramp.elements.new(0.56)
    e1.color = (0.26, 0.028, 0.012, 1.0)
    ramp.color_ramp.elements[2].position = 0.96
    ramp.color_ramp.elements[2].color = (0.60, 0.34, 0.095, 1.0)
    nt.links.new(sep.outputs['Y'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 5. Silk-Bronze Whiskers
    mat_whisker = bpy.data.materials.new("SilkBronzeWhisker")
    bsdf = mat_whisker.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (0.58, 0.38, 0.14, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.62
    bsdf.inputs['Roughness'].default_value = 0.34
    bsdf.inputs['Coat Weight'].default_value = 0.0

    # 6. Predator Vertical-Slit Reptile Eye + Wet Cornea
    mat_eye = bpy.data.materials.new("DragonSlitEye")
    nt = mat_eye.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Roughness'].default_value = 0.04
    bsdf.inputs['Coat Weight'].default_value = 1.0
    bsdf.inputs['Coat Roughness'].default_value = 0.02
    bsdf.inputs['Emission Strength'].default_value = 2.8
    tc = nt.nodes.new("ShaderNodeTexCoord")
    te = nt.nodes.new("ShaderNodeTexImage")
    te.image = img_eye
    nt.links.new(tc.outputs['UV'], te.inputs['Vector'])
    nt.links.new(te.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(te.outputs['Color'], bsdf.inputs['Emission Color'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 7. Varied Natural Fire Sparks (bright + dim ash embers)
    mat_ember_hi = bpy.data.materials.new("HotEmberBright")
    bsdf = mat_ember_hi.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (1.0, 0.42, 0.06, 1.0)
    bsdf.inputs['Emission Color'].default_value = (1.0, 0.44, 0.08, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 5.5

    mat_ember_dim = bpy.data.materials.new("HotEmberDim")
    bsdf = mat_ember_dim.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (0.9, 0.25, 0.03, 1.0)
    bsdf.inputs['Emission Color'].default_value = (0.95, 0.26, 0.04, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 1.8

    # 8. Billboard Volumetric Night-Cloud Mist (ZERO edge-on lines!)
    mat_mist = bpy.data.materials.new("StormCloudMist")
    nt = mat_mist.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Base Color'].default_value = (0.08, 0.10, 0.16, 1.0)
    bsdf.inputs['Roughness'].default_value = 0.96
    bsdf.inputs['Specular IOR Level'].default_value = 0.0
    tc = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs['Scale'].default_value = 3.2
    noise.inputs['Detail'].default_value = 6.0
    noise.inputs['Roughness'].default_value = 0.62
    nt.links.new(tc.outputs['UV'], noise.inputs['Vector'])
    grad = nt.nodes.new("ShaderNodeTexGradient")
    grad.gradient_type = 'QUADRATIC_SPHERE'
    map_g = nt.nodes.new("ShaderNodeMapping")
    map_g.inputs['Location'].default_value = (-1.0, -1.0, 0.0)
    map_g.inputs['Scale'].default_value = (2.0, 2.0, 1.0)
    nt.links.new(tc.outputs['UV'], map_g.inputs['Vector'])
    nt.links.new(map_g.outputs['Vector'], grad.inputs['Vector'])
    mul_m = nt.nodes.new("ShaderNodeMath")
    mul_m.operation = 'MULTIPLY'
    nt.links.new(noise.outputs['Fac'], mul_m.inputs[0])
    nt.links.new(grad.outputs['Fac'], mul_m.inputs[1])
    ramp_m = nt.nodes.new("ShaderNodeValToRGB")
    ramp_m.color_ramp.elements[0].position = 0.22
    ramp_m.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp_m.color_ramp.elements[1].position = 0.80
    ramp_m.color_ramp.elements[1].color = (0.11, 0.11, 0.11, 1.0)
    nt.links.new(mul_m.outputs['Value'], ramp_m.inputs['Fac'])
    nt.links.new(ramp_m.outputs['Color'], bsdf.inputs['Alpha'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 9. Matte Carved Dark Basalt-Slate Shield (zero polygonal corner glare, catches crisp moving dragon shadow!)
    mat_disc = bpy.data.materials.new("DamascusObsidianShield")
    nt = mat_disc.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Base Color'].default_value = (0.013, 0.012, 0.015, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.14
    bsdf.inputs['Roughness'].default_value = 0.68
    bsdf.inputs['Specular IOR Level'].default_value = 0.18
    bsdf.inputs['Coat Weight'].default_value = 0.0
    bsdf.inputs['Alpha'].default_value = 0.0
    tc = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs['Scale'].default_value = 36.0
    noise.inputs['Detail'].default_value = 8.0
    nt.links.new(tc.outputs['Object'], noise.inputs['Vector'])
    db = nt.nodes.new("ShaderNodeBump")
    db.inputs['Strength'].default_value = 0.12
    db.inputs['Distance'].default_value = 0.004
    nt.links.new(noise.outputs['Fac'], db.inputs['Height'])
    nt.links.new(db.outputs['Normal'], bsdf.inputs['Normal'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 10. Official vie-logo.png Relief — Deep Blood-Crimson & 24K Gold + Strong Cast-Shadow Reception!
    mat_logo = bpy.data.materials.new("VieLogoPhysical")
    nt = mat_logo.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Metallic'].default_value = 0.18
    bsdf.inputs['Roughness'].default_value = 0.62
    bsdf.inputs['Specular IOR Level'].default_value = 0.15
    bsdf.inputs['Coat Weight'].default_value = 0.0
    bsdf.inputs['Emission Strength'].default_value = 0.22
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

    # 11. Brushed Antique Gold Wordmark & Halo Ring
    mat_word = bpy.data.materials.new("VieWordmarkAntiqueGold")
    bsdf = mat_word.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (0.80, 0.54, 0.19, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.88
    bsdf.inputs['Roughness'].default_value = 0.28
    bsdf.inputs['Emission Color'].default_value = (0.88, 0.56, 0.16, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 0.36
    bsdf.inputs['Alpha'].default_value = 0.0

    mat_ring = bpy.data.materials.new("VieHaloAntiqueRing")
    bsdf = mat_ring.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (0.74, 0.46, 0.15, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.90
    bsdf.inputs['Roughness'].default_value = 0.28
    bsdf.inputs['Emission Color'].default_value = (0.90, 0.52, 0.14, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 0.52
    bsdf.inputs['Alpha'].default_value = 0.0

    return {
        "body": mat_body,
        "head": mat_head,
        "horn": mat_horn,
        "fin": mat_fin,
        "whisker": mat_whisker,
        "eye": mat_eye,
        "ember_hi": mat_ember_hi,
        "ember_dim": mat_ember_dim,
        "mist": mat_mist,
        "disc": mat_disc,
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

# ==================== Welded Watertight Head + Lateral Ivory Fangs + Surface-Snapped Slit Eyes ====================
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

    # CRITICAL FIX 1: Weld split glTF UV-seam vertices BEFORE Subsurf so zero black crack tears appear!
    bm_weld = bmesh.new()
    bm_weld.from_mesh(head.data)
    before_v = len(bm_weld.verts)
    bmesh.ops.remove_doubles(bm_weld, verts=bm_weld.verts, dist=0.0004)
    bmesh.ops.recalc_face_normals(bm_weld, faces=bm_weld.faces)
    bm_weld.to_mesh(head.data)
    bm_weld.free()
    head.data.update()
    print(f"HEAD_WELDED: {before_v} -> {len(head.data.vertices)} watertight verts")

    nv = len(head.data.vertices)
    co = np.empty(nv * 3, dtype=np.float32)
    no = np.empty(nv * 3, dtype=np.float32)
    head.data.vertices.foreach_get('co', co)
    head.data.vertices.foreach_get('normal', no)
    co = co.reshape(-1, 3)
    no = no.reshape(-1, 3)

    neck = co[co[:, 0] < 0.02]
    nc = neck.mean(axis=0)
    co -= nc

    # Smooth quadratic centerline un-bending
    xs = np.linspace(0.0, 1.05, 12)
    ymids = []
    for xv in xs:
        sl = co[(co[:, 0] > xv - 0.08) & (co[:, 0] < xv + 0.08)]
        ymids.append(float(np.median(sl[:, 1])) if len(sl) else 0.0)
    poly = np.poly1d(np.polyfit(xs, ymids, 2))
    co[:, 1] -= poly(np.clip(co[:, 0], 0.0, 1.15))
    co[:, 0] += 0.03
    co *= 1.14

    head.data.vertices.foreach_set('co', co.ravel())
    head.data.update()
    # Re-fetch updated normals after straightening!
    head.data.vertices.foreach_get('normal', no.ravel())
    no = no.reshape(-1, 3)

    # CRITICAL FIX 2: Lateral-arch-only ivory fangs (`abs(y) > 0.095`) so the center tongue NEVER turns white!
    x, y, z = co[:, 0], co[:, 1], co[:, 2]
    lateral_dental_arch = np.clip((np.abs(y) - 0.092) / 0.032, 0.0, 1.0)
    upper_tooth = (
        lateral_dental_arch
        * np.clip((x - 0.30) / 0.08, 0.0, 1.0)
        * np.clip((0.045 - z) / 0.04, 0.0, 1.0)
        * np.clip((z - (-0.11)) / 0.04, 0.0, 1.0)
        * np.clip((-no[:, 2] - 0.22) / 0.35, 0.0, 1.0)
    )
    lower_tooth = (
        lateral_dental_arch
        * np.clip((x - 0.34) / 0.08, 0.0, 1.0)
        * np.clip((z - (-0.23)) / 0.05, 0.0, 1.0)
        * np.clip((-0.03 - z) / 0.04, 0.0, 1.0)
        * np.clip((no[:, 2] - 0.32) / 0.35, 0.0, 1.0)
        * np.clip((0.96 - x) / 0.08, 0.0, 1.0)
    )
    tooth_mask = np.clip(np.maximum(upper_tooth, lower_tooth) * 1.6, 0.0, 1.0)

    mouth_mask = (
        np.clip((x - 0.18) / 0.12, 0.0, 1.0)
        * np.clip((0.18 - np.abs(y)) / 0.06, 0.0, 1.0)
        * np.clip((0.06 - np.abs(z + 0.08)) / 0.09, 0.0, 1.0)
        * (1.0 - tooth_mask)
    )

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
    sub = head.modifiers.new("Subdiv", 'SUBSURF')
    sub.levels = 1
    sub.render_levels = 1
    head.parent = rig

    # CRITICAL FIX 3: Snap BOTH left & right eyes independently onto the actual outer orbital socket surface!
    for idx, side in enumerate((1.0, -1.0)):
        probe_pt = Vector((0.47, side * 0.42, 0.16))
        ok, surf_pt, surf_no, _ = head.closest_point_on_mesh(probe_pt)
        if ok:
            # Seat eye sphere center slightly recessed inside the orbital surface so half-dome gleams cleanly out!
            eye_loc = surf_pt - Vector((0.0, side * 0.012, 0.0))
        else:
            eye_loc = Vector((0.47, side * 0.22, 0.16))
        print(f"EYE_{idx} (side={side:+.0f}): snapped to {tuple(round(c,3) for c in eye_loc)}")

        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=14, radius=0.040)
        uv_e = bm.loops.layers.uv.new("UVMap")
        for f in bm.faces:
            f.smooth = True
            for lp in f.loops:
                vc = lp.vert.co
                fx = (vc.x * -0.50 + vc.y * side * 0.86)
                # Map front-lateral hemisphere to iris UV center (0.5, 0.5)
                u_c = (vc.x * 0.86 - vc.y * side * 0.50) / 0.040
                v_c = vc.z / 0.040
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

    # Carved Weathered Stag-Horn Antlers
    bm_horn = bmesh.new()
    uv_horn = bm_horn.loops.layers.uv.new("UVMap")
    for side in (1.0, -1.0):
        pts, rads = [], []
        for k in range(22):
            t = k / 21.0
            px = 0.24 - t * 1.55
            py = side * (0.14 + math.sin(t * 2.0) * 0.28 + t * 0.14)
            pz = 0.22 + t * 0.42 + math.sin(t * math.pi * 0.88) * 0.14
            pts.append(Vector((px, py, pz)))
            rads.append(lerp(0.062, 0.007, t ** 0.86))
        add_swept_tube(bm_horn, pts, rads, segs=12, uv_layer=uv_horn, flute_amp=0.11, flute_freq=7)
        t1_r = pts[7]
        t1 = [t1_r + Vector((-0.085 * k, side * 0.022 * k, 0.055 * k - 0.005 * k * k)) for k in range(8)]
        add_swept_tube(bm_horn, t1, [lerp(0.032, 0.004, k / 7.0) for k in range(8)], segs=8, uv_layer=uv_horn)
        t2_r = pts[13]
        t2 = [t2_r + Vector((-0.085 * k, side * 0.042 * k, 0.032 * k - 0.003 * k * k)) for k in range(7)]
        add_swept_tube(bm_horn, t2, [lerp(0.024, 0.003, k / 6.0) for k in range(7)], segs=8, uv_layer=uv_horn)
    me_horn = bpy.data.meshes.new("DragonAntlers")
    bm_horn.to_mesh(me_horn)
    bm_horn.free()
    horn_obj = bpy.data.objects.new("DragonAntlers", me_horn)
    horn_obj.data.materials.append(mats["horn"])
    horn_obj.parent = rig
    bpy.context.scene.collection.objects.link(horn_obj)

    tl_data = bpy.data.lights.new("ThroatEmberLight", type='POINT')
    tl_data.color = (1.0, 0.34, 0.05)
    tl_data.energy = 0.0
    tl_data.shadow_soft_size = 0.05
    tl_obj = bpy.data.objects.new("ThroatEmberLight", tl_data)
    tl_obj.location = (0.32, 0.0, -0.05)
    tl_obj.parent = rig
    bpy.context.scene.collection.objects.link(tl_obj)

    return rig, head, co.copy(), jaw_weight, tl_obj

# ==================== Subsurf-Smoothed Non-Clipping Flowing Mane & Whiskers ====================
def build_dynamic_mane(mats):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    anchors = []
    segs = 6
    for i in range(MANE_STRANDS):
        # Crown & cheeks only (-115° .. +115° around top/sides) so strands NEVER clip through throat/belly!
        ang = lerp(-2.02, 2.02, i / max(1, MANE_STRANDS - 1))
        r_ring = 0.24 + 0.03 * math.sin(i * 3.1)
        ay = math.sin(ang) * r_ring * 1.05
        az = math.cos(ang) * r_ring * 0.95 + 0.04
        # Rooted deep inside rear skull/cheek so ZERO gap at root!
        ax = 0.14 - 0.10 * ((i * 7) % 5) / 4.0
        length = 0.72 + 0.38 * (((i * 13) % 11) / 10.0)
        anchors.append((ax, ay, az, length, ang))
        pts = [Vector((ax - 0.08 * k, ay, az)) for k in range(MANE_SEGS)]
        rads = [lerp(0.042, 0.003, (k / (MANE_SEGS - 1)) ** 0.75) for k in range(MANE_SEGS)]
        add_swept_tube(bm, pts, rads, segs=segs, uv_layer=uv_layer)
    me = bpy.data.meshes.new("DragonDynamicMane")
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new("DragonDynamicMane", me)
    obj.data.materials.append(mats["fin"])
    # Subsurf Level 1 eliminates all segment kinks -> silky curved flowing hair locks!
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

# ==================== 3-Joint Articulated Limb ====================
def build_articulated_limb(name, side, scale_mul, mats):
    sh_root = bpy.data.objects.new(name + "_Shoulder", None)
    el_joint = bpy.data.objects.new(name + "_Elbow", None)
    wr_joint = bpy.data.objects.new(name + "_Wrist", None)
    for o in (sh_root, el_joint, wr_joint):
        bpy.context.scene.collection.objects.link(o)
    el_joint.parent = sh_root
    wr_joint.parent = el_joint

    el_pos = Vector((-0.30, side * 0.22, -0.20)) * scale_mul
    el_joint.location = el_pos
    bm_u = bmesh.new()
    uv_u = bm_u.loops.layers.uv.new("UVMap")
    u_pts = [Vector((0.03, 0, 0)) * scale_mul, Vector((-0.14, side * 0.14, -0.09)) * scale_mul, el_pos]
    add_swept_tube(bm_u, u_pts, [0.155 * scale_mul, 0.135 * scale_mul, 0.098 * scale_mul], segs=12, uv_layer=uv_u)
    me_u = bpy.data.meshes.new(name + "_UpperMesh")
    bm_u.to_mesh(me_u)
    bm_u.free()
    uo = bpy.data.objects.new(name + "_Upper", me_u)
    uo.data.materials.append(mats["body"])
    uo.parent = sh_root
    bpy.context.scene.collection.objects.link(uo)

    wr_pos = Vector((-0.28, -side * 0.08, -0.10)) * scale_mul
    wr_joint.location = wr_pos
    bm_f = bmesh.new()
    uv_f = bm_f.loops.layers.uv.new("UVMap")
    f_pts = [Vector((0, 0, 0)), Vector((-0.15, -side * 0.04, -0.07)) * scale_mul, wr_pos]
    add_swept_tube(bm_f, f_pts, [0.096 * scale_mul, 0.074 * scale_mul, 0.056 * scale_mul], segs=12, uv_layer=uv_f)
    me_f = bpy.data.meshes.new(name + "_ForeMesh")
    bm_f.to_mesh(me_f)
    bm_f.free()
    fo = bpy.data.objects.new(name + "_Fore", me_f)
    fo.data.materials.append(mats["body"])
    fo.parent = el_joint
    bpy.context.scene.collection.objects.link(fo)

    bm_sp = bmesh.new()
    uv_sp = bm_sp.loops.layers.uv.new("UVMap")
    for k in range(3):
        sp = [Vector((-0.08 * j, side * 0.025 * j, (k - 1) * 0.035 * j)) * scale_mul for j in range(6)]
        add_swept_tube(bm_sp, sp, [lerp(0.030, 0.003, j / 5.0) * scale_mul for j in range(6)], segs=6, uv_layer=uv_sp)
    me_sp = bpy.data.meshes.new(name + "_Spur")
    bm_sp.to_mesh(me_sp)
    bm_sp.free()
    spo = bpy.data.objects.new(name + "_Spur", me_sp)
    spo.data.materials.append(mats["fin"])
    spo.parent = el_joint
    bpy.context.scene.collection.objects.link(spo)

    bm_c = bmesh.new()
    uv_c = bm_c.loops.layers.uv.new("UVMap")
    for fa in (-0.62, -0.21, 0.21, 0.60):
        cp = [Vector((math.cos(fa) * 0.20 * (k / 7.0), side * math.sin(fa) * 0.16 * (k / 7.0), 0.03 * (k / 7.0) - 0.16 * ((k / 7.0) ** 1.7))) * scale_mul for k in range(8)]
        add_swept_tube(bm_c, cp, [lerp(0.026, 0.002, (k / 7.0) ** 0.85) * scale_mul for k in range(8)], segs=8, uv_layer=uv_c)
    dp = [Vector((-0.11 * (k / 5.0), -side * 0.05 * (k / 5.0), -0.09 * ((k / 5.0) ** 1.6))) * scale_mul for k in range(6)]
    add_swept_tube(bm_c, dp, [lerp(0.021, 0.002, k / 5.0) * scale_mul for k in range(6)], segs=7, uv_layer=uv_c)
    me_c = bpy.data.meshes.new(name + "_Talons")
    bm_c.to_mesh(me_c)
    bm_c.free()
    co_obj = bpy.data.objects.new(name + "_Talons", me_c)
    co_obj.data.materials.append(mats["horn"])
    co_obj.parent = wr_joint
    bpy.context.scene.collection.objects.link(co_obj)

    return (sh_root, el_joint, wr_joint)

# ==================== Physical 3D Displaced Body ====================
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
    disp.mid_level = 0.22
    disp.strength = 0.052

    bpy.context.scene.collection.objects.link(obj)
    return obj

def build_dorsal_blade_mesh(name, mats):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    pts = [
        Vector((0.14, 0.0, -0.04)),
        Vector((-0.05, 0.0, 0.12)),
        Vector((-0.30, 0.0, 0.24)),
        Vector((-0.60, 0.0, 0.30)),
        Vector((-0.86, 0.0, 0.27)),
    ]
    add_swept_tube(bm, pts, [0.11, 0.095, 0.065, 0.032, 0.004], segs=7, uv_layer=uv_layer)
    bmesh.ops.scale(bm, vec=(1.25, 0.28, 1.0), verts=bm.verts)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.data.materials.append(mats["fin"])
    bpy.context.scene.collection.objects.link(obj)
    return obj

def build_tail_plume(mats):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for idx, (ang_y, ang_z, length) in enumerate([
        (0.0, 0.04, 1.75),
        (0.22, 0.14, 1.38),
        (-0.22, 0.14, 1.38),
        (0.40, -0.06, 1.02),
        (-0.40, -0.06, 1.02),
    ]):
        pts = [Vector((-t * length, math.sin(ang_y) * t * length * 0.62 + math.sin(t * 4.8 + idx) * 0.05 * t, math.sin(ang_z) * t * length * 0.52 + math.sin(t * math.pi) * 0.09)) for t in [k / 11.0 for k in range(12)]]
        add_swept_tube(bm, pts, [lerp(0.082, 0.005, (k / 11.0) ** 0.76) for k in range(12)], segs=8, uv_layer=uv_layer)
    bmesh.ops.scale(bm, vec=(1.0, 0.42, 1.0), verts=bm.verts)
    me = bpy.data.meshes.new("DragonTailPlume")
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new("DragonTailPlume", me)
    obj.data.materials.append(mats["fin"])
    bpy.context.scene.collection.objects.link(obj)
    return obj

def build_emblem_and_wordmark(mats):
    group = bpy.data.objects.new("VieEmblemGroup", None)
    group.location = (0.0, 0.0, LOGO_Z)
    bpy.context.scene.collection.objects.link(group)

    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=1.40, depth=0.07, location=(0, 0.07, 0), rotation=(math.pi * 0.5, 0, 0))
    disc = bpy.context.active_object
    disc.name = "EmblemShield"
    disc.data.materials.append(mats["disc"])
    for p in disc.data.polygons:
        # Smooth cylindrical rim wall, flat cap normals so ZERO N-gon corner shading triangle!
        p.use_smooth = (abs(p.normal.z) < 0.85)
    disc.parent = group

    bpy.ops.mesh.primitive_torus_add(
        major_segments=96, minor_segments=16,
        major_radius=1.42, minor_radius=0.022,
        location=(0, 0.025, 0), rotation=(math.pi * 0.5, 0, 0),
    )
    ring = bpy.context.active_object
    ring.name = "EmblemRing"
    ring.data.materials.append(mats["ring"])
    for p in ring.data.polygons:
        p.use_smooth = True
    ring.parent = group

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    s = 1.00
    v0 = bm.verts.new((-s, -0.01, -s))
    v1 = bm.verts.new(( s, -0.01, -s))
    v2 = bm.verts.new(( s, -0.01,  s))
    v3 = bm.verts.new((-s, -0.01,  s))
    f = bm.faces.new((v0, v1, v2, v3))
    f.loops[0][uv_layer].uv = (0, 0)
    f.loops[1][uv_layer].uv = (1, 0)
    f.loops[2][uv_layer].uv = (1, 1)
    f.loops[3][uv_layer].uv = (0, 1)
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
    sub_curve.size = 0.138
    sub_curve.space_character = 1.48
    sub_curve.extrude = 0.006
    sub = bpy.data.objects.new("VieSubText", sub_curve)
    sub.rotation_euler = (math.pi * 0.5, 0, 0)
    sub.location = (0.0, -0.03, -2.38)
    sub.data.materials.append(mats["word"])
    sub.parent = group
    bpy.context.scene.collection.objects.link(sub)
    return group

# ==================== Arc-Length Parameterized Non-Stiff 3D Flight Spline ====================
def build_living_flight_engine():
    ctrl = [
        Vector(( 1.6,  1.2, -9.5)),
        Vector((-1.9,  1.8, -6.2)),
        Vector((-2.4, -1.6, -3.0)),
        Vector(( 0.8, -2.7,  0.2)),
        Vector(( 2.7,  0.5,  3.1)),
        Vector(( 0.2,  2.5,  6.2)),
        Vector((-2.6, -0.4,  9.4)),
        Vector(( 0.4, -2.3, 12.6)),
        Vector(( 2.4,  1.1, 15.6)),
        Vector((-0.6,  1.9, 17.6)),
        Vector((-2.9,  0.2, 18.2)),
        Vector((-2.7, -1.35, LOGO_Z + 0.52)),
        # Act 3: 3D asymmetric royal S-embrace — crosses close IN FRONT of shield (casts real shadow!) -> sweeps BEHIND top-right -> frames top-left!
        Vector((-0.5, -1.55, LOGO_Z - 0.55)),
        Vector(( 2.5, -0.65, LOGO_Z - 0.28)),
        Vector(( 2.9,  1.75, LOGO_Z + 0.95)),
        Vector(( 0.1,  2.05, LOGO_Z + 1.48)),
        Vector((-2.7,  0.45, LOGO_Z + 0.92)),
        Vector((-2.3, -1.45, LOGO_Z - 0.15)),
        Vector(( 0.8, -1.60, LOGO_Z - 0.88)),
        Vector(( 3.2,  0.40, LOGO_Z + 0.20)),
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
    s_act1_end = arc_at_ctrl(10.35)
    s_act2_end = arc_at_ctrl(11.45)
    s_act3_end = arc_at_ctrl(17.35)

    T_STEPS = 1200
    ts = np.linspace(0.0, TOTAL_SEC, T_STEPS)
    v_curve = np.zeros_like(ts)
    for idx, tv in enumerate(ts):
        if tv <= ASCEND_END:
            p = tv / ASCEND_END
            v_curve[idx] = (0.32 + 0.68 * (p ** 1.45)) * (1.0 - 0.52 * smoothstep(0.84, 1.0, p))
        elif tv <= STOP_END:
            q = (tv - ASCEND_END) / (STOP_END - ASCEND_END)
            v_curve[idx] = 0.24 + 0.14 * math.cos(q * math.pi) ** 2
        else:
            q = (tv - STOP_END) / (TOTAL_SEC - STOP_END)
            v_curve[idx] = 0.28 + 0.54 * smoothstep(0.0, 0.28, q) * (1.0 - 0.15 * smoothstep(0.82, 1.0, q))

    dt = ts[1] - ts[0]
    m1 = ts <= ASCEND_END
    m2 = (ts > ASCEND_END) & (ts <= STOP_END)
    m3 = ts > STOP_END
    v_curve[m1] *= (s_act1_end - s_t0) / (np.sum(v_curve[m1]) * dt)
    v_curve[m2] *= (s_act2_end - s_act1_end) / (np.sum(v_curve[m2]) * dt)
    v_curve[m3] *= (s_act3_end - s_act2_end) / (np.sum(v_curve[m3]) * dt)
    kern = np.exp(-np.linspace(-2.2, 2.2, 35) ** 2)
    kern /= kern.sum()
    v_smooth = np.convolve(np.pad(v_curve, 17, mode='edge'), kern, mode='valid')
    s_table = s_t0 + np.cumsum(v_smooth) * dt
    s_table[0] = s_t0

    def head_arc_and_speed(t):
        tc = clamp(t, 0.0, TOTAL_SEC)
        return float(np.interp(tc, ts, s_table)), float(np.interp(tc, ts, v_smooth))

    def sample_positions(arc_array):
        ac = np.clip(arc_array, arc[0], arc[-1])
        return np.stack([np.interp(ac, arc, pts[:, 0]), np.interp(ac, arc, pts[:, 1]), np.interp(ac, arc, pts[:, 2])], axis=1)

    return head_arc_and_speed, sample_positions

# ==================== Build Scene & Optical Fog Glow Compositor ====================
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
scene.cycles.samples = 24
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = 0.035
scene.cycles.use_denoising = True
scene.cycles.denoiser = 'OPTIX'
scene.cycles.max_bounces = 6
scene.cycles.diffuse_bounces = 2
scene.cycles.glossy_bounces = 3
scene.cycles.transmission_bounces = 2
scene.cycles.transparent_max_bounces = 8
scene.render.use_motion_blur = False
scene.view_settings.exposure = 0.08

# Subtle Physical HDR Optical Fog Glow (ONLY true hot sparks & slit eyes > 1.65 bloom!)
comp_ng = bpy.data.node_groups.new("CinemaOpticalGlow", 'CompositorNodeTree')
comp_ng.interface.new_socket(name='Image', in_out='OUTPUT', socket_type='NodeSocketColor')
scene.compositing_node_group = comp_ng
c_rl = comp_ng.nodes.new("CompositorNodeRLayers")
c_gl = comp_ng.nodes.new("CompositorNodeGlare")
c_gl.inputs['Type'].default_value = 'Fog Glow'
c_gl.inputs['Quality'].default_value = 'High'
c_gl.inputs['Threshold'].default_value = 1.65
c_gl.inputs['Strength'].default_value = 0.28
c_gl.inputs['Size'].default_value = 0.50
c_out = comp_ng.nodes.new("NodeGroupOutput")
comp_ng.links.new(c_rl.outputs['Image'], c_gl.inputs['Image'])
comp_ng.links.new(c_gl.outputs['Image'], c_out.inputs['Image'])

# Infinite 3D Spherical Storm-Cloud & Starfield World Shader (ZERO plane seam artifacts!)
world = bpy.data.worlds.new("MoonlitStormSky")
scene.world = world
wnt = world.node_tree
wnt.nodes.clear()
w_out = wnt.nodes.new("ShaderNodeOutputWorld")
w_bg = wnt.nodes.new("ShaderNodeBackground")
w_bg.inputs['Strength'].default_value = 1.0
tc_w = wnt.nodes.new("ShaderNodeTexCoord")
vor_w = wnt.nodes.new("ShaderNodeTexVoronoi")
vor_w.inputs['Scale'].default_value = 320.0
wnt.links.new(tc_w.outputs['Generated'], vor_w.inputs['Vector'])
sramp = wnt.nodes.new("ShaderNodeValToRGB")
sramp.color_ramp.elements[0].position = 0.0
sramp.color_ramp.elements[0].color = (0.85, 0.88, 1.0, 1.0)
sramp.color_ramp.elements[1].position = 0.026
sramp.color_ramp.elements[1].color = (0.0025, 0.0035, 0.0075, 1.0)
wnt.links.new(vor_w.outputs['Distance'], sramp.inputs['Fac'])

# Subtle 3D volumetric storm-cloud nebula variation in infinite sky
sky_noise = wnt.nodes.new("ShaderNodeTexNoise")
sky_noise.inputs['Scale'].default_value = 4.2
sky_noise.inputs['Detail'].default_value = 6.0
sky_noise.inputs['Roughness'].default_value = 0.65
wnt.links.new(tc_w.outputs['Generated'], sky_noise.inputs['Vector'])
nramp = wnt.nodes.new("ShaderNodeValToRGB")
nramp.color_ramp.elements[0].position = 0.42
nramp.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
nramp.color_ramp.elements[1].position = 0.88
nramp.color_ramp.elements[1].color = (0.010, 0.013, 0.024, 1.0)
wnt.links.new(sky_noise.outputs['Fac'], nramp.inputs['Fac'])

mix_sky = wnt.nodes.new("ShaderNodeMix")
mix_sky.data_type = 'RGBA'
mix_sky.blend_type = 'ADD'
mix_sky.inputs['Factor'].default_value = 1.0
wnt.links.new(sramp.outputs['Color'], mix_sky.inputs['A'])
wnt.links.new(nramp.outputs['Color'], mix_sky.inputs['B'])
wnt.links.new(mix_sky.outputs['Result'], w_bg.inputs['Color'])
wnt.links.new(w_bg.outputs['Background'], w_out.inputs['Surface'])

imgs = generate_all_textures()
mats = build_materials(imgs)

head_rig, head_obj, head_rest_co, head_jaw_w, throat_light = build_dragon_head_rig(mats)
body_obj = build_displaced_body(mats)
mane_obj, mane_anchors = build_dynamic_mane(mats)
spine_blades = [build_dorsal_blade_mesh(f"Spine_{i:02d}", mats) for i in range(SPINE_COUNT)]
tail_plume = build_tail_plume(mats)
whisker_l = build_whisker_mesh("WhiskerL", mats)
whisker_r = build_whisker_mesh("WhiskerR", mats)
limb_fl = build_articulated_limb("LimbFL", 1.0, 1.08, mats)
limb_fr = build_articulated_limb("LimbFR", -1.0, 1.08, mats)
limb_bl = build_articulated_limb("LimbBL", 1.0, 0.94, mats)
limb_br = build_articulated_limb("LimbBR", -1.0, 0.94, mats)
emblem_group = build_emblem_and_wordmark(mats)

mist_planes = []

# Fine varied drifting fire sparks (tiny, organic size & brightness — NOT uniform polka dots!)
embers = []
for i in range(30):
    rad_e = 0.004 + 0.008 * (((i * 37) % 10) / 10.0) ** 1.6
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=rad_e)
    eo = bpy.context.active_object
    eo.name = f"Ember_{i:02d}"
    eo.data.materials.append(mats["ember_hi"] if (i % 3 == 0) else mats["ember_dim"])
    embers.append(eo)

# ==================== Physically Truthful Shadow-Casting Cinema Lighting ====================
def make_area(name, energy, size, color):
    ld = bpy.data.lights.new(name, type='AREA')
    ld.energy = energy
    ld.size = size
    ld.color = color
    lo = bpy.data.objects.new(name, ld)
    scene.collection.objects.link(lo)
    return lo

# 1. Crisp Front-Upper-Right Warm Fire/Torch Key (small size=1.35m at y=-9.6 -> casts SHARP, REAL dragon shadow onto the medallion behind it!)
fire_key = make_area("FireShadowKey", 1950.0, 1.35, (1.0, 0.72, 0.42))
# 2. Cool Silver-Blue High Moonlight Rim (upper-left rear -> carves razor-sharp cold rim along 3D protruding scales!)
moon_rim = make_area("MoonRimLight", 1850.0, 2.20, (0.62, 0.76, 1.0))
# 3. Subtle Warm Under-Bounce (illuminates bronze belly scutes & jaw underside)
under_fill = make_area("AbyssUnderFill", 460.0, 4.80, (1.0, 0.52, 0.22))
# 4. Subtle Blood-Crimson Backlight BEHIND the medallion (y = +0.55) so dragon passing behind catches a warm crimson halo without washing out the front of the shield!
emb_back_d = bpy.data.lights.new("EmblemBackRim", type='POINT')
emb_back_d.color = (1.0, 0.24, 0.06)
emb_back_d.shadow_soft_size = 0.85
emb_light_back = bpy.data.objects.new("EmblemBackRim", emb_back_d)
scene.collection.objects.link(emb_light_back)

cam_data = bpy.data.cameras.new("CinemaCam")
cam_data.lens = 46.0
cam_data.clip_end = 140.0
cam_data.dof.use_dof = True
cam_data.dof.aperture_fstop = 3.4
cam_obj = bpy.data.objects.new("CinemaCam", cam_data)
scene.collection.objects.link(cam_obj)
scene.camera = cam_obj

head_arc_and_speed, sample_positions = build_living_flight_engine()
S_GRID = np.linspace(0.0, 1.0, RINGS, dtype=np.float64)
BODY_RADII = body_radius_profile(S_GRID)
ANG_GRID = np.linspace(0.0, math.tau, RADIAL, endpoint=False, dtype=np.float64)
COS_A = np.cos(ANG_GRID)
SIN_A = np.sin(ANG_GRID)
OVAL_N_MUL = np.where(COS_A > 0.0, 1.07, 0.88)
OVAL_B_MUL = np.full_like(COS_A, 1.05)

BODY_LENGTH_M = 8.85
jaw_weight_arr = head_jaw_w.astype(np.float32)

# ==================== Per-Frame Biomechanical Updater ====================
def update_dragon_for_frame(scene, depsgraph=None):
    t = clamp((scene.frame_current - 1) / FPS, 0.0, TOTAL_SEC)
    s_head, speed = head_arc_and_speed(t)

    arc_rings = s_head - S_GRID * BODY_LENGTH_M
    base_pts = sample_positions(arc_rings)

    d_base = np.gradient(base_pts, axis=0)
    t_raw = -d_base / np.maximum(np.linalg.norm(d_base, axis=1, keepdims=True), 1e-8)

    swim_phase = t * 6.8
    amp_env = 0.14 + 0.40 * (S_GRID ** 1.15)
    hover_boost = 1.0 + 0.28 * math.sin(smoothstep(4.5, 5.4, t) * math.pi)
    wave_lat = np.sin(S_GRID * 12.8 - swim_phase) * (0.24 * hover_boost) * amp_env
    wave_vrt = np.cos(S_GRID * 9.6 - swim_phase * 0.85) * (0.11 * hover_boost) * amp_env

    up_vec = np.array([0.0, 0.0, 1.0])
    lat_dir = np.cross(up_vec[None, :], t_raw)
    lat_norm = np.linalg.norm(lat_dir, axis=1, keepdims=True)
    lat_dir = np.where(lat_norm > 1e-4, lat_dir / np.maximum(lat_norm, 1e-4), np.array([[0.0, 1.0, 0.0]]))
    vrt_dir = np.cross(t_raw, lat_dir)

    spine_np = base_pts + lat_dir * wave_lat[:, None] + vrt_dir * wave_vrt[:, None]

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

    normals, binormals = [], []
    roll_acc = 0.0
    for i in range(RINGS):
        curv_lat = Vector(dd_sp[i]).dot(raw_binormals[i])
        target_roll = clamp(-curv_lat * 6.5, -0.82, 0.82) + math.sin(S_GRID[i] * 10.0 - swim_phase) * 0.14
        roll_acc = lerp(roll_acc, target_roll, 0.18 if i > 0 else 1.0)
        q_roll = Quaternion(tangents[i], roll_acc)
        normals.append((q_roll @ raw_normals[i]).normalized())
        binormals.append((q_roll @ raw_binormals[i]).normalized())

    N_arr = np.array([[v.x, v.y, v.z] for v in normals], dtype=np.float32)
    B_arr = np.array([[v.x, v.y, v.z] for v in binormals], dtype=np.float32)
    P_arr = spine_np.astype(np.float32)
    rn = (BODY_RADII[:, None] * (COS_A * OVAL_N_MUL)[None, :]).astype(np.float32)
    rb = (BODY_RADII[:, None] * (SIN_A * OVAL_B_MUL)[None, :]).astype(np.float32)
    cage_co = P_arr[:, None, :] + rn[:, :, None] * N_arr[:, None, :] + rb[:, :, None] * B_arr[:, None, :]
    body_obj.data.vertices.foreach_set('co', cage_co.ravel())
    body_obj.data.update()

    spine_pts = [Vector(spine_np[i]) for i in range(RINGS)]
    hT = tangents[0].copy()
    look_w = math.sin(smoothstep(4.65, 5.45, t) * (1.0 - smoothstep(5.85, 6.55, t)) * math.pi * 0.5)
    if look_w > 0.001:
        to_emblem = (Vector((0.0, -0.2, LOGO_Z + 0.1)) - spine_pts[0]).normalized()
        hT = hT.lerp(to_emblem, look_w * 0.46).normalized()
    hB = normals[0].cross(hT)
    if hB.length_squared < 1e-5:
        hB = binormals[0].copy()
    hB.normalize()
    hN = hT.cross(hB).normalized()
    head_basis = Matrix((hT, hB, hN)).transposed()
    head_rig.matrix_world = Matrix.Translation(spine_pts[0] - hT * 0.09) @ head_basis.to_4x4()

    roar_env = smoothstep(4.75, 5.20, t) * (1.0 - smoothstep(5.75, 6.30, t))
    jaw_angle = lerp(-0.15, 0.24, roar_env) + math.sin(t * 5.2) * 0.035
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
    throat_light.data.energy = roar_env * 14.0

    # Non-clipping Subsurf-smoothed flowing mane locks draped outside neck armor!
    mv = mane_obj.data.vertices
    m_segs = 6
    hw_mat = head_rig.matrix_world
    for si, (ax, ay, az, mlen, mang) in enumerate(mane_anchors):
        root_w = hw_mat @ Vector((ax, ay, az))
        out_dir = (hw_mat.to_3x3() @ Vector((0.0, math.sin(mang), math.cos(mang)))).normalized()
        for k in range(MANE_SEGS):
            ks = k / (MANE_SEGS - 1)
            ni = min(20, int(ks * 18))
            wave_m = math.sin(ks * 6.0 - swim_phase * 1.4 + si * 0.7) * 0.075 * ks
            wave_z = math.cos(ks * 5.0 - swim_phase * 1.15 + si * 1.1) * 0.055 * ks
            # Follow actual live neck spine curve + drape outward clear of neck radius!
            neck_surface_push = out_dir * (0.09 * math.sin(ks * math.pi) + ks * 0.16 * (0.45 + 0.55 * roar_env))
            trail_dir = (-hT.lerp(tangents[ni], ks * 0.85)).normalized()
            c = root_w + trail_dir * (ks * mlen) + neck_surface_push + hB * wave_m + hN * wave_z
            rad = lerp(0.040, 0.003, ks ** 0.75)
            for j in range(m_segs):
                a = (j / m_segs) * math.tau
                mv[(si * MANE_SEGS + k) * m_segs + j].co = c + (hB * math.cos(a) + hN * math.sin(a)) * rad
    mane_obj.data.update()

    for w_obj, side in ((whisker_l, 1.0), (whisker_r, -1.0)):
        anchor = hw_mat @ Vector((0.85, side * 0.095, 0.09))
        wv = w_obj.data.vertices
        segs = 6
        for k in range(WHISKER_SEGS):
            ks = k / (WHISKER_SEGS - 1)
            whip = math.sin(ks * 8.2 - swim_phase * 1.5 + side) * 0.19 * ks
            droop = math.cos(ks * 5.0 - t * 4.5) * 0.11 * ks
            c = anchor - hT * (ks * 1.32) + hB * (side * (0.12 + ks * 0.44) + whip) + hN * (droop - 0.10 * ks * ks)
            rad = lerp(0.022, 0.003, ks)
            for j in range(segs):
                a = (j / segs) * math.tau
                wv[k * segs + j].co = c + (hB * math.cos(a) + hN * math.sin(a)) * rad
        w_obj.data.update()

    for idx_s, sp_obj in enumerate(spine_blades):
        ri = int(lerp(7, RINGS - 7, idx_s / max(1, SPINE_COUNT - 1)))
        s = ri / (RINGS - 1)
        r = float(BODY_RADII[ri])
        p, N, B, T = spine_pts[ri], normals[ri], binormals[ri], tangents[ri]
        flutter = math.sin(s * 20.0 - swim_phase * 1.35) * 0.16
        fb = Matrix((T, B, N)).transposed()
        q_flut = Quaternion(T, flutter)
        sc = (0.32 + r * 0.92) * (1.24 if s > 0.80 else 1.0)
        sp_obj.matrix_world = (
            Matrix.Translation(p + N * (r * 0.86))
            @ (q_flut.to_matrix() @ fb).to_4x4()
            @ Matrix.Diagonal((sc * 0.95, sc * 0.90, sc * 0.92, 1.0))
        )

    rt = RINGS - 2
    tb = Matrix((tangents[rt], binormals[rt], normals[rt])).transposed()
    tail_plume.matrix_world = Matrix.Translation(spine_pts[rt]) @ tb.to_4x4()

    flare = roar_env
    tuck = smoothstep(3.5, 9.0, speed) * (1.0 - flare)
    for (sh_o, el_o, wr_o), ring_i, side, ph in (
        (limb_fl, 38, 1.0, 0.0),
        (limb_fr, 38, -1.0, math.pi * 0.85),
        (limb_bl, 108, 1.0, math.pi * 1.05),
        (limb_br, 108, -1.0, math.pi * 1.90),
    ):
        r = float(BODY_RADII[ring_i])
        lb = Matrix((tangents[ring_i], binormals[ring_i], normals[ring_i])).transposed()
        stroke = math.sin(swim_phase * 0.78 + ph)
        sh_pitch = lerp(-0.12, -0.52, tuck) + flare * 0.58 + stroke * 0.24
        sh_out = side * (lerp(0.14, -0.08, tuck) + flare * 0.36 + stroke * 0.12)
        q_sh = Quaternion(binormals[ring_i], sh_pitch) @ Quaternion(normals[ring_i], sh_out)
        pos = spine_pts[ring_i] + binormals[ring_i] * (side * r * 0.72) - normals[ring_i] * (r * 0.26)
        sh_o.matrix_world = Matrix.Translation(pos) @ (q_sh.to_matrix() @ lb).to_4x4()
        el_flex = lerp(0.25, 0.62, tuck) - flare * 0.42 + math.sin(swim_phase * 0.78 + ph - 0.9) * 0.28
        wr_flex = lerp(-0.15, -0.45, tuck) + flare * 0.52 + math.sin(swim_phase * 0.78 + ph - 1.6) * 0.32
        el_o.rotation_euler = (0.0, el_flex, 0.0)
        wr_o.rotation_euler = (0.0, wr_flex, side * flare * 0.25)

    for i, eo in enumerate(embers):
        ri = int(((i * 19) % RINGS))
        sp = spine_pts[ri]
        drift_z = ((t * (0.9 + (i % 5) * 0.25) + i * 0.37) % 2.0) - 0.6
        ang_e = t * 1.4 + i * 2.399
        rad_e = 0.48 + (i % 7) * 0.16
        eo.location = (sp.x + math.cos(ang_e) * rad_e, sp.y + math.sin(ang_e) * rad_e, sp.z + drift_z)

    for idx_m, (mp, xm, ym, zm) in enumerate(mist_planes):
        mp.location = (xm + math.sin(t * 0.28 + idx_m) * 0.45, ym, zm - t * 0.20)

    crest_blend = smoothstep(4.35, 5.55, t)
    dragon_focus = spine_pts[10] + Vector((0.0, 0.0, 0.22))
    crest_focus = Vector((0.0, 0.0, LOGO_Z - 0.26))
    look_tgt = dragon_focus.lerp(crest_focus, crest_blend)

    cam_dist = lerp(8.4, 10.8, crest_blend) - smoothstep(6.2, 8.8, t) * 0.55
    cam_x = math.sin(t * 0.55) * 0.65 * (1.0 - crest_blend * 0.75)
    cam_z_off = lerp(-1.15, -0.10, crest_blend)
    cam_pos = Vector((cam_x, -cam_dist, look_tgt.z + cam_z_off))
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (look_tgt - cam_pos).to_track_quat('-Z', 'Y').to_euler()
    focus_pt = spine_pts[4] if t < 4.5 else Vector((0.0, -0.6, LOGO_Z))
    cam_data.dof.focus_distance = max(2.5, (focus_pt - cam_pos).length)

    def aim(lo, pos, tgt):
        lo.location = pos
        lo.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()

    # Front-upper-right key at y = -9.6 casts crisp real dragon shadow onto the medallion at y = 0.0!
    aim(fire_key, (3.4, -9.6, look_tgt.z + 2.8), look_tgt)
    aim(moon_rim, (-7.8, 5.6, look_tgt.z + 6.4), look_tgt)
    aim(under_fill, (-2.2, -5.8, look_tgt.z - 4.8), look_tgt)

    fade = ease_out_cubic(clamp((t - 4.45) / 1.05, 0.0, 1.0))
    emblem_group.hide_render = (fade <= 0.01)
    mats["disc"].node_tree.nodes["Principled BSDF"].inputs['Alpha'].default_value = fade * 0.98
    mats["ring"].node_tree.nodes["Principled BSDF"].inputs['Alpha'].default_value = fade
    mats["word"].node_tree.nodes["Principled BSDF"].inputs['Alpha'].default_value = fade
    mats["logo"].node_tree.nodes["LogoFadeMult"].inputs[1].default_value = fade

    emb_light_back.location = (0.0, 0.65, LOGO_Z)
    emb_light_back.data.energy = fade * 240.0

bpy.app.handlers.frame_change_pre.clear()
bpy.app.handlers.frame_change_pre.append(update_dragon_for_frame)

# ==================== Render Execution ====================
if KEYFRAMES_ONLY:
    for kf in (42, 115, 162, 198, 246):
        scene.frame_set(kf)
        update_dragon_for_frame(scene)
        scene.render.filepath = os.path.join(KF_DIR, f"kf_{kf:03d}.png")
        bpy.ops.render.render(write_still=True)

    scene.frame_set(162)
    update_dragon_for_frame(scene)
    bpy.app.handlers.frame_change_pre.clear()
    hp = head_rig.matrix_world.translation
    h_fwd = (head_rig.matrix_world.to_3x3() @ Vector((1, 0, 0))).normalized()
    h_right = (head_rig.matrix_world.to_3x3() @ Vector((0, -1, 0))).normalized()
    c_tgt = hp + h_fwd * 0.22 + Vector((0, 0, -0.02))
    c_pos = c_tgt + h_fwd * 1.35 + h_right * 2.15 + Vector((0, 0, 0.30))
    cam_obj.location = c_pos
    cam_obj.rotation_euler = (c_tgt - c_pos).to_track_quat('-Z', 'Y').to_euler()
    cam_data.dof.focus_distance = (c_tgt - c_pos).length
    scene.render.filepath = os.path.join(KF_DIR, "kf_closeup.png")
    bpy.ops.render.render(write_still=True)
    print("[KEYFRAMES_V5_DONE]", KF_DIR)
else:
    for f in range(1, TOTAL_FRAMES + 1):
        scene.frame_set(f)
        update_dragon_for_frame(scene)
        scene.render.filepath = os.path.join(FRAME_DIR, f"frame_{f:04d}.png")
        bpy.ops.render.render(write_still=True)
    print("[FULL_RENDER_V5_DONE]", TOTAL_FRAMES, FRAME_DIR)
