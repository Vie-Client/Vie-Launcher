"""
Cinema-grade 3D Vietnamese Dragon startup intro generator for Blender 5.3.1 (Cycles OPTIX GPU).
v2 — Upgraded overlapping 1:1 diamond scales, low swept-back dorsal fins, majestic curved stag antlers,
     flowing imperial mane, recessed molten-amber eyes, deep crimson lacquer lighting, matte obsidian emblem.
Usage:
  blender.exe --background --python render_vie_dragon_blender.py -- --keyframes-only
  blender.exe --background --python render_vie_dragon_blender.py -- --full-render
"""
import math
import os
import sys
import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector, Quaternion

# ==================== Paths & CLI ====================
ARGV = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
KEYFRAMES_ONLY = "--keyframes-only" in ARGV

HEAD_GLB = r"d:\Vie-Client-main\vie-launcher\src\assets\vie-dragon-head.glb"
LOGO_PNG = r"d:\Vie-Client-main\vie-launcher\src\assets\vie-logo.png"
TMP_ROOT = r"D:\Vie-Client-main\vie-launcher\.blender-tmp"
TEX_DIR = os.path.join(TMP_ROOT, "textures")
KF_DIR = os.path.join(TMP_ROOT, "keyframes")
FRAME_DIR = os.path.join(TMP_ROOT, "frames")
for d in (TEX_DIR, KF_DIR, FRAME_DIR):
    os.makedirs(d, exist_ok=True)

# ==================== Timeline & World Constants ====================
FPS = 30
TOTAL_FRAMES = 264  # 8.8s @ 30fps
TOTAL_SEC = TOTAL_FRAMES / FPS
ASCEND_END = 4.80
STOP_END = 6.00
TOP_Z = 18.0
LOGO_Z = TOP_Z + 0.48

RINGS = 184
RADIAL = 36
SPINE_COUNT = 58
WHISKER_SEGS = 22

# ==================== Helpers ====================
def clamp(v, lo, hi):
    return lo if v < lo else (hi if v > hi else v)

def lerp(a, b, t):
    return a + (b - a) * t

def ease_out_cubic(t):
    x = clamp(t, 0.0, 1.0)
    return 1.0 - (1.0 - x) ** 3

def body_radius_at(s):
    """Powerful, muscular imperial serpentine taper (s=0 neck collar -> s=1 tail tip)."""
    if s < 0.06:
        return lerp(0.28, 0.34, s / 0.06)
    if s < 0.24:
        return lerp(0.34, 0.37, (s - 0.06) / 0.18)
    if s < 0.68:
        return lerp(0.37, 0.22, (s - 0.24) / 0.44)
    return lerp(0.22, 0.024, ((s - 0.68) / 0.32) ** 1.12)

def save_image_rgba(path, arr_rgba, colorspace='sRGB'):
    h, w, _ = arr_rgba.shape
    img = bpy.data.images.new(os.path.basename(path), width=w, height=h, alpha=False, float_buffer=False)
    img.colorspace_settings.name = colorspace
    img.pixels.foreach_set(np.clip(arr_rgba, 0.0, 1.0).ravel().astype(np.float32))
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    return img

# ==================== Procedural High-Res 1:1 Eastern Dragon Scale Textures ====================
def generate_dragon_textures():
    """
    UV convention on body mesh:
      u (length 0..1, physical length ~14m) mapped with Scale X = 7.0 in shader
      v (circumference 0..1, physical circ ~2.1m) mapped with Scale Y = 1.0
    In texture tile (1024x1024):
      su = 10 scale rows per tile -> ~70 rows lengthwise
      sv = 14 scales around circ  -> exact crisp ~1:1 rounded fan/shield eastern scales!
      Belly strip: |v - 0.5| < 0.145 (24K antique gold ribbed scutes!)
    """
    albedo_path = os.path.join(TEX_DIR, "scale_albedo_v2.png")
    height_path = os.path.join(TEX_DIR, "scale_height_v2.png")
    rough_path = os.path.join(TEX_DIR, "scale_rough_v2.png")
    metal_path = os.path.join(TEX_DIR, "scale_metal_v2.png")

    W, H = 1024, 1024
    u = np.linspace(0.0, 1.0, W, endpoint=False)[None, :]
    v = np.linspace(0.0, 1.0, H, endpoint=False)[:, None]

    COLS = 10.0  # lengthwise rows per tile
    ROWS = 14.0  # circumference scales

    def eval_layer(u_off, row_shift):
        su = u * COLS + u_off
        ri = np.floor(su)
        fu = su - ri  # 0 (trailing sharp rounded tip toward tail) .. 1 (tucked under front scale)
        sv = v * ROWS + 0.5 * ((ri + row_shift) % 2.0)
        si = np.floor(sv)
        fv = (sv - si) - 0.5  # -0.5 .. +0.5
        # Classic overlapping scalloped fan dragon scale: wide rounded rear arch, smooth taper under next row
        # Distance from scale center biased slightly forward
        dx = (fu - 0.42) * 1.15
        dy = fv * 1.02
        r = np.sqrt(dx * dx + dy * dy)
        # Pointed subtle tip on trailing edge (fu -> 0)
        tip_pull = 0.09 * np.exp(-((fv / 0.24) ** 2)) * np.clip(1.0 - fu * 1.8, 0.0, 1.0)
        r_eff = np.maximum(0.0, r - tip_pull)
        mask = np.clip((0.54 - r_eff) / 0.06, 0.0, 1.0)
        # Dome profile: raised glossy scale lip at trailing edge, gently recessed root under upper scale
        dome = np.clip(1.0 - (r_eff / 0.54) ** 2, 0.0, 1.0) ** 0.58
        slope = 0.55 + 0.45 * np.clip(1.0 - fu * 0.85, 0.0, 1.0)
        ridge = np.exp(-((fv / 0.085) ** 2)) * dome * 0.26
        rim = np.clip(1.0 - np.abs(r_eff - 0.46) / 0.055, 0.0, 1.0) * (1.0 - fu * 0.5)
        h = (0.14 + 0.72 * dome * slope + ridge) * mask
        seed = np.sin(ri * 12.9898 + si * 78.233) * 43758.5453
        var = seed - np.floor(seed)
        return h, mask, rim, ridge, var

    # Composite two staggered overlapping rows seamlessly (front layer overlaps rear layer!)
    h1, m1, rim1, rg1, var1 = eval_layer(0.0, 0.0)
    h2, m2, rim2, rg2, var2 = eval_layer(0.5, 1.0)
    use2 = (m2 > m1 * 0.85) & (h2 > h1 * 0.88)
    scale_h = np.where(use2, h2, h1)
    scale_rim = np.where(use2, rim2, rim1)
    scale_ridge = np.where(use2, rg2, rg1)
    scale_var = np.where(use2, var2, var1)
    scale_mask = np.maximum(m1, m2)
    # Darken crevices deeply between scales for crisp relief!
    crevice = np.clip(1.0 - scale_mask, 0.0, 1.0)
    scale_h = np.clip(scale_h * (1.0 - crevice * 0.85), 0.0, 1.0)

    # Rich deep imperial crimson lacquer (saturated linear values tuned for AgX!)
    c_crevice = np.array([0.018, 0.001, 0.002])
    c_base    = np.array([0.14, 0.005, 0.007])
    c_bright  = np.array([0.42, 0.018, 0.016])
    c_gold    = np.array([0.85, 0.54, 0.14])

    t_mid = np.clip(scale_h * 1.25, 0.0, 1.0)[..., None]
    t_hi  = np.clip((scale_h - 0.52) / 0.48, 0.0, 1.0)[..., None]
    dorsal_rgb = c_crevice * (1.0 - t_mid) + c_base * t_mid
    dorsal_rgb = dorsal_rgb * (1.0 - t_hi * 0.82) + c_bright * (t_hi * 0.82)
    dorsal_rgb *= (0.85 + 0.28 * scale_var)[..., None]
    # Delicate antique gold rim along outer lip of every scale
    gold_lip = np.clip(scale_rim * 0.62 + scale_ridge * 0.35, 0.0, 1.0)[..., None]
    dorsal_rgb = dorsal_rgb * (1.0 - gold_lip * 0.52) + c_gold * (gold_lip * 0.52)

    dorsal_rough = np.clip(0.58 - scale_h * 0.34 + (scale_var - 0.5) * 0.04, 0.20, 0.68)
    dorsal_metal = np.clip(0.10 + gold_lip[..., 0] * 0.68 + scale_h * 0.10, 0.06, 0.88)

    # --- Ventral 24K Antique-Gold Ribbed Belly Scutes ---
    belly_dist = np.abs(v - 0.5)
    belly_mask = np.clip(1.0 - np.maximum(0.0, belly_dist - 0.115) / 0.042, 0.0, 1.0)
    belly_mask = np.clip(belly_mask + (scale_h - 0.45) * 0.20 * (belly_mask > 0.02) * (belly_mask < 0.98), 0.0, 1.0)
    # One wide curved plate per scale row lengthwise
    rib_u = (u * 5.0) % 1.0
    rib_shape = np.sin(np.clip(rib_u / 0.86, 0.0, 1.0) * math.pi) ** 0.55
    rib_groove = np.clip((rib_u - 0.84) / 0.16, 0.0, 1.0)
    belly_h = np.clip(0.14 + 0.80 * rib_shape * (1.0 - rib_groove * 0.90), 0.0, 1.0)
    side_ao = 1.0 - (belly_dist / 0.16) ** 2 * 0.48
    c_gold_dark = np.array([0.24, 0.12, 0.022])
    c_gold_mid  = np.array([0.66, 0.41, 0.095])
    c_gold_hi   = np.array([0.96, 0.72, 0.25])
    tb = np.clip(belly_h, 0.0, 1.0)[..., None]
    belly_rgb = (c_gold_dark * (1.0 - tb) + c_gold_mid * tb) * np.clip(side_ao, 0.35, 1.0)[..., None]
    belly_rgb = belly_rgb * (1.0 - np.clip((belly_h - 0.62) / 0.38, 0.0, 1.0)[..., None] * 0.60) + c_gold_hi * (np.clip((belly_h - 0.62) / 0.38, 0.0, 1.0)[..., None] * 0.60)
    belly_rough = np.clip(0.46 - belly_h * 0.20, 0.22, 0.54)
    belly_metal = np.clip(0.78 + belly_h * 0.18, 0.70, 0.96)

    bm = belly_mask[..., None]
    rgb = dorsal_rgb * (1.0 - bm) + belly_rgb * bm
    height = scale_h * (1.0 - belly_mask) + belly_h * belly_mask
    rough = dorsal_rough * (1.0 - belly_mask) + belly_rough * belly_mask
    metal = dorsal_metal * (1.0 - belly_mask) + belly_metal * belly_mask

    ones = np.ones((H, W, 1), dtype=np.float32)
    img_a = save_image_rgba(albedo_path, np.concatenate([rgb, ones], axis=2), 'sRGB')
    img_h = save_image_rgba(height_path, np.concatenate([height[..., None]] * 3 + [ones], axis=2), 'Non-Color')
    img_r = save_image_rgba(rough_path, np.concatenate([rough[..., None]] * 3 + [ones], axis=2), 'Non-Color')
    img_m = save_image_rgba(metal_path, np.concatenate([metal[..., None]] * 3 + [ones], axis=2), 'Non-Color')
    return img_a, img_h, img_r, img_m

# ==================== Materials ====================
def build_materials(imgs):
    img_a, img_h, img_r, img_m = imgs

    # 1. Body — Deep Crimson Imperial Lacquer Scales (true 1:1 scale aspect!) + Gold Belly
    mat_body = bpy.data.materials.new("DragonBodyImperial")
    nt = mat_body.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Coat Weight'].default_value = 0.78
    bsdf.inputs['Coat Roughness'].default_value = 0.14
    bsdf.inputs['Specular IOR Level'].default_value = 0.55

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs['Scale'].default_value = (7.2, 1.0, 1.0)
    nt.links.new(tex_coord.outputs['UV'], mapping.inputs['Vector'])

    def tex_node(im, loc_y):
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = im
        tn.location = (-500, loc_y)
        nt.links.new(mapping.outputs['Vector'], tn.inputs['Vector'])
        return tn

    t_a = tex_node(img_a, 300)
    t_m = tex_node(img_m, 0)
    t_r = tex_node(img_r, -300)
    t_h = tex_node(img_h, -600)

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs['Strength'].default_value = 1.0
    bump.inputs['Distance'].default_value = 0.055
    nt.links.new(t_h.outputs['Color'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])

    nt.links.new(t_a.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(t_m.outputs['Color'], bsdf.inputs['Metallic'])
    nt.links.new(t_r.outputs['Color'], bsdf.inputs['Roughness'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 2. Sculpted Head — Rich Deep Oxblood-Crimson Lacquer + Antique Bronze Ridge Patina + Micro-Scales
    mat_head = bpy.data.materials.new("DragonHeadLacquer")
    nt = mat_head.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Metallic'].default_value = 0.24
    bsdf.inputs['Roughness'].default_value = 0.28
    bsdf.inputs['Coat Weight'].default_value = 0.80
    bsdf.inputs['Coat Roughness'].default_value = 0.12
    bsdf.inputs['Specular IOR Level'].default_value = 0.58

    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 2
    ao.inputs['Distance'].default_value = 0.26

    mix_ao = nt.nodes.new("ShaderNodeMix")
    mix_ao.data_type = 'RGBA'
    mix_ao.blend_type = 'MULTIPLY'
    mix_ao.inputs['Factor'].default_value = 0.90
    mix_ao.inputs['A'].default_value = (0.30, 0.012, 0.012, 1.0)
    nt.links.new(ao.outputs['AO'], mix_ao.inputs['B'])

    geom = nt.nodes.new("ShaderNodeNewGeometry")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.50
    ramp.color_ramp.elements[0].color = (0, 0, 0, 1)
    ramp.color_ramp.elements[1].position = 0.64
    ramp.color_ramp.elements[1].color = (0.58, 0.34, 0.08, 1)
    nt.links.new(geom.outputs['Pointiness'], ramp.inputs['Fac'])

    mix_edge = nt.nodes.new("ShaderNodeMix")
    mix_edge.data_type = 'RGBA'
    mix_edge.blend_type = 'SCREEN'
    mix_edge.inputs['Factor'].default_value = 0.50
    nt.links.new(mix_ao.outputs['Result'], mix_edge.inputs['A'])
    nt.links.new(ramp.outputs['Color'], mix_edge.inputs['B'])
    nt.links.new(mix_edge.outputs['Result'], bsdf.inputs['Base Color'])

    tc = nt.nodes.new("ShaderNodeTexCoord")
    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.feature = 'F1'
    vor.inputs['Scale'].default_value = 52.0
    vor.inputs['Randomness'].default_value = 0.58
    nt.links.new(tc.outputs['Object'], vor.inputs['Vector'])
    hbump = nt.nodes.new("ShaderNodeBump")
    hbump.inputs['Strength'].default_value = 0.28
    hbump.inputs['Distance'].default_value = 0.009
    nt.links.new(vor.outputs['Distance'], hbump.inputs['Height'])
    nt.links.new(hbump.outputs['Normal'], bsdf.inputs['Normal'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 3. Antique 24K Burnished Gold (Antlers, Claws, Whiskers)
    mat_gold = bpy.data.materials.new("ImperialGold")
    nt = mat_gold.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (0.86, 0.56, 0.16, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.94
    bsdf.inputs['Roughness'].default_value = 0.24
    bsdf.inputs['Coat Weight'].default_value = 0.30
    bsdf.inputs['Coat Roughness'].default_value = 0.14

    # 4. Flame Crest / Mane / Dorsal Fins (Deep Oxblood -> Fiery Crimson -> Antique Gold Tips)
    mat_flame = bpy.data.materials.new("DragonFlamePlume")
    nt = mat_flame.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Metallic'].default_value = 0.58
    bsdf.inputs['Roughness'].default_value = 0.30
    bsdf.inputs['Coat Weight'].default_value = 0.50
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs['UV'], sep.inputs['Vector'])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.14, 0.006, 0.008, 1.0)
    e1 = ramp.color_ramp.elements.new(0.52)
    e1.color = (0.48, 0.045, 0.015, 1.0)
    ramp.color_ramp.elements[2].position = 0.92
    ramp.color_ramp.elements[2].color = (0.94, 0.58, 0.14, 1.0)
    nt.links.new(sep.outputs['Y'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    ramp_e = nt.nodes.new("ShaderNodeValToRGB")
    ramp_e.color_ramp.elements[0].position = 0.65
    ramp_e.color_ramp.elements[0].color = (0, 0, 0, 1)
    ramp_e.color_ramp.elements[1].position = 1.0
    ramp_e.color_ramp.elements[1].color = (0.95, 0.50, 0.10, 1)
    nt.links.new(sep.outputs['Y'], ramp_e.inputs['Fac'])
    nt.links.new(ramp_e.outputs['Color'], bsdf.inputs['Emission Color'])
    bsdf.inputs['Emission Strength'].default_value = 0.42
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 5. Molten-Amber Glowing Eyes
    mat_eye = bpy.data.materials.new("DragonAmberEye")
    nt = mat_eye.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (1.0, 0.48, 0.06, 1.0)
    bsdf.inputs['Emission Color'].default_value = (1.0, 0.46, 0.05, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 4.8
    bsdf.inputs['Roughness'].default_value = 0.10

    # 6. Pinpoint Golden Ember Sparks
    mat_ember = bpy.data.materials.new("GoldenEmber")
    nt = mat_ember.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (1.0, 0.62, 0.16, 1.0)
    bsdf.inputs['Emission Color'].default_value = (1.0, 0.58, 0.14, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 4.5

    # 7. Subtle Translucent Speed Wind Streaks (Act 1 only!)
    mat_streak = bpy.data.materials.new("SpeedStreak")
    nt = mat_streak.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (1.0, 0.72, 0.30, 1.0)
    bsdf.inputs['Emission Color'].default_value = (1.0, 0.68, 0.24, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 1.35
    bsdf.inputs['Alpha'].default_value = 0.18

    # 8. Matte Obsidian Velvet Disc (ZERO ugly brown specular glare!)
    mat_disc = bpy.data.materials.new("EmblemObsidian")
    nt = mat_disc.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (0.005, 0.003, 0.005, 1.0)
    bsdf.inputs['Roughness'].default_value = 0.96
    bsdf.inputs['Metallic'].default_value = 0.0
    bsdf.inputs['Specular IOR Level'].default_value = 0.0
    bsdf.inputs['Alpha'].default_value = 0.0

    # 9. Official vie-logo.png Plane — Crisp rich crimson/gold emission (NO pink washout!)
    mat_logo = bpy.data.materials.new("VieLogoMat")
    nt = mat_logo.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs['Base Color'].default_value = (0.0, 0.0, 0.0, 1.0)
    bsdf.inputs['Roughness'].default_value = 1.0
    bsdf.inputs['Metallic'].default_value = 0.0
    bsdf.inputs['Specular IOR Level'].default_value = 0.0
    bsdf.inputs['Emission Strength'].default_value = 0.88
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(LOGO_PNG)
    tex.extension = 'CLIP'
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Emission Color'])
    mult_a = nt.nodes.new("ShaderNodeMath")
    mult_a.operation = 'MULTIPLY'
    mult_a.name = "LogoFadeMult"
    mult_a.inputs[1].default_value = 0.0
    nt.links.new(tex.outputs['Alpha'], mult_a.inputs[0])
    nt.links.new(mult_a.outputs['Value'], bsdf.inputs['Alpha'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # 10. Extruded Brushed Antique Gold Wordmark
    mat_word = bpy.data.materials.new("VieWordmarkGold")
    nt = mat_word.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (0.94, 0.66, 0.22, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.90
    bsdf.inputs['Roughness'].default_value = 0.24
    bsdf.inputs['Emission Color'].default_value = (0.96, 0.66, 0.20, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 0.72
    bsdf.inputs['Alpha'].default_value = 0.0

    # 11. Subtle Halo Ring
    mat_ring = bpy.data.materials.new("VieHaloRing")
    nt = mat_ring.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs['Base Color'].default_value = (0.92, 0.62, 0.18, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.92
    bsdf.inputs['Roughness'].default_value = 0.22
    bsdf.inputs['Emission Color'].default_value = (0.95, 0.62, 0.18, 1.0)
    bsdf.inputs['Emission Strength'].default_value = 0.95
    bsdf.inputs['Alpha'].default_value = 0.0

    return {
        "body": mat_body,
        "head": mat_head,
        "gold": mat_gold,
        "flame": mat_flame,
        "eye": mat_eye,
        "ember": mat_ember,
        "streak": mat_streak,
        "disc": mat_disc,
        "logo": mat_logo,
        "word": mat_word,
        "ring": mat_ring,
    }

# ==================== Swept Tapered Tube Utility ====================
def add_swept_tube(bm, pts, radii, segs=10, uv_layer=None, flute_amp=0.0, flute_freq=6):
    n = len(pts)
    rings = []
    prev_n = None
    prev_t = None
    for i in range(n):
        p = pts[i]
        if i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == n - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[i + 1] - pts[i - 1]).normalized()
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
            co = p + (nv * math.cos(ang) + b * math.sin(ang)) * rm
            ring.append(bm.verts.new(co))
        rings.append(ring)

    for i in range(n - 1):
        v0 = i / max(1, n - 1)
        v1 = (i + 1) / max(1, n - 1)
        for j in range(segs):
            jn = (j + 1) % segs
            f = bm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
            f.smooth = True
            if uv_layer is not None:
                u0 = j / segs
                u1 = (j + 1) / segs
                f.loops[0][uv_layer].uv = (u0, v0)
                f.loops[1][uv_layer].uv = (u1, v0)
                f.loops[2][uv_layer].uv = (u1, v1)
                f.loops[3][uv_layer].uv = (u0, v1)
    if radii[-1] > 0.002:
        bm.faces.new(rings[-1]).smooth = True

# ==================== Sculpted Head + Flowing Curved Stag Antlers + Hugged Mane ====================
def build_dragon_head_rig(mats):
    rig = bpy.data.objects.new("DragonHeadRig", None)
    bpy.context.scene.collection.objects.link(rig)

    bpy.ops.import_scene.gltf(filepath=HEAD_GLB)
    head = [o for o in bpy.context.selected_objects if o.type == 'MESH'][0]
    head.name = "DragonHeadSculpt"

    verts = [head.matrix_world @ v.co for v in head.data.vertices]
    neck = [v for v in verts if v.x < 0.02]
    nc = sum(neck, Vector((0, 0, 0))) / len(neck)
    head.location = Vector((-nc.x + 0.02, -nc.y, -nc.z))
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    head.select_set(True)
    bpy.context.view_layer.objects.active = head
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    HEAD_SCALE = 1.15
    head.scale = (HEAD_SCALE, HEAD_SCALE, HEAD_SCALE)
    bpy.ops.object.transform_apply(scale=True)

    head.data.materials.clear()
    head.data.materials.append(mats["head"])
    for p in head.data.polygons:
        p.use_smooth = True
    sub = head.modifiers.new("Subdiv", 'SUBSURF')
    sub.levels = 1
    sub.render_levels = 1
    head.parent = rig

    # Recessed fierce molten-amber eyes tucked cleanly inside the sculpted orbital brow hollows!
    h_verts = [v.co for v in head.data.vertices]
    eye_positions = []
    for side in (1.0, -1.0):
        cand = [v for v in h_verts if 0.30 < v.x < 0.56 and 0.04 < v.z < 0.30 and (v.y * side) > 0.12]
        if cand:
            avg_x = sum(v.x for v in cand) / len(cand)
            avg_z = sum(v.z for v in cand) / len(cand)
            max_side = max(v.y * side for v in cand)
            eye_positions.append(Vector((avg_x + 0.01, side * (max_side * 0.72), avg_z + 0.035)))
        else:
            eye_positions.append(Vector((0.40, side * 0.22, 0.15)))

    for idx, ep in enumerate(eye_positions):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=0.035)
        bmesh.ops.scale(bm, vec=(1.25, 0.55, 0.68), verts=bm.verts)
        me = bpy.data.meshes.new(f"DragonEye_{idx}")
        bm.to_mesh(me)
        bm.free()
        eo = bpy.data.objects.new(f"DragonEye_{idx}", me)
        eo.data.materials.append(mats["eye"])
        for p in me.polygons:
            p.use_smooth = True
        eo.location = ep
        eo.parent = rig
        bpy.context.scene.collection.objects.link(eo)

    # --- 2 Majestic Swept-Back Curved Imperial Stag Antlers (tucked organically into skull brow!) ---
    bm_horn = bmesh.new()
    for side in (1.0, -1.0):
        pts = []
        rads = []
        for k in range(20):
            t = k / 19.0
            px = 0.20 - t * 1.62
            py = side * (0.16 + math.sin(t * 2.1) * 0.34 + t * 0.14)
            pz = 0.24 + t * 0.44 + math.sin(t * math.pi * 0.85) * 0.18
            pts.append(Vector((px, py, pz)))
            rads.append(lerp(0.068, 0.008, t ** 0.88))
        add_swept_tube(bm_horn, pts, rads, segs=12, flute_amp=0.12, flute_freq=6)
        # Graceful backward-curved upper tine 1
        t1_root = pts[6]
        t1 = [t1_root + Vector((-0.09 * k + 0.03 * math.sin(k * 0.5), side * 0.025 * k, 0.062 * k - 0.008 * k * k)) for k in range(8)]
        add_swept_tube(bm_horn, t1, [lerp(0.036, 0.005, k / 7.0) for k in range(8)], segs=9, flute_amp=0.08, flute_freq=5)
        # Graceful sweeping side tine 2
        t2_root = pts[11]
        t2 = [t2_root + Vector((-0.095 * k, side * 0.045 * k, 0.036 * k - 0.004 * k * k)) for k in range(7)]
        add_swept_tube(bm_horn, t2, [lerp(0.026, 0.004, k / 6.0) for k in range(7)], segs=8, flute_amp=0.06, flute_freq=5)
    me_horn = bpy.data.meshes.new("DragonAntlers")
    bm_horn.to_mesh(me_horn)
    bm_horn.free()
    horn_obj = bpy.data.objects.new("DragonAntlers", me_horn)
    horn_obj.data.materials.append(mats["gold"])
    horn_obj.parent = rig
    bpy.context.scene.collection.objects.link(horn_obj)

    # --- 24 Sleek Swept-Back Wavy Mane Locks hugging the neck seam organically ---
    bm_mane = bmesh.new()
    uv_mane = bm_mane.loops.layers.uv.new("UVMap")
    for i in range(24):
        ang = (i / 24.0) * math.tau
        if abs(math.cos(ang + math.pi)) > 0.85:
            continue
        r_ring = 0.27 + 0.03 * math.sin(i * 2.1)
        sy0 = math.sin(ang) * r_ring * 1.12
        sz0 = math.cos(ang) * r_ring * 1.00 + 0.02
        lock_len = 0.62 + 0.28 * (0.5 + 0.5 * math.sin(i * 3.3))
        pts = []
        rads = []
        for k in range(10):
            t = k / 9.0
            # Hug tightly along neck (-X) with graceful silky S-curl instead of spiky radial burst!
            flare = 1.0 + t * 0.22
            curl_y = math.sin(t * 4.5 + i * 1.1) * 0.065 * t
            curl_z = math.cos(t * 3.8 + i * 1.5) * 0.055 * t
            pts.append(Vector((0.02 - t * lock_len, sy0 * flare + curl_y, sz0 * flare + curl_z)))
            rads.append(lerp(0.068, 0.006, t ** 0.78))
        add_swept_tube(bm_mane, pts, rads, segs=8, uv_layer=uv_mane, flute_amp=0.14, flute_freq=4)
    me_mane = bpy.data.meshes.new("DragonMane")
    bm_mane.to_mesh(me_mane)
    bm_mane.free()
    mane_obj = bpy.data.objects.new("DragonMane", me_mane)
    mane_obj.data.materials.append(mats["flame"])
    mane_obj.parent = rig
    bpy.context.scene.collection.objects.link(mane_obj)

    return rig

# ==================== Sculpted Clawed Limb Factory ====================
def build_clawed_limb(name, side, scale_mul, mats):
    root = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(root)

    bm_arm = bmesh.new()
    uv_arm = bm_arm.loops.layers.uv.new("UVMap")
    pts = [
        Vector((0.02, 0.0, 0.0)),
        Vector((-0.12, side * 0.16, -0.09)),
        Vector((-0.27, side * 0.24, -0.20)),
        Vector((-0.40, side * 0.21, -0.26)),
        Vector((-0.50, side * 0.14, -0.29)),
        Vector((-0.58, side * 0.08, -0.26)),
        Vector((-0.62, side * 0.06, -0.22)),
    ]
    rads = [0.15, 0.138, 0.105, 0.080, 0.068, 0.060, 0.052]
    add_swept_tube(bm_arm, [p * scale_mul for p in pts], [r * scale_mul for r in rads], segs=12, uv_layer=uv_arm)
    me_arm = bpy.data.meshes.new(name + "_Arm")
    bm_arm.to_mesh(me_arm)
    bm_arm.free()
    arm_obj = bpy.data.objects.new(name + "_Arm", me_arm)
    arm_obj.data.materials.append(mats["body"])
    arm_obj.parent = root
    bpy.context.scene.collection.objects.link(arm_obj)

    # Subtle swept elbow flame tuft
    bm_tuft = bmesh.new()
    uv_tuft = bm_tuft.loops.layers.uv.new("UVMap")
    elbow = pts[2] * scale_mul
    for k in range(3):
        off_z = (k - 1) * 0.05
        tp = [elbow + Vector((-0.09 * j * scale_mul, side * 0.03 * j * scale_mul, off_z * j * scale_mul)) for j in range(6)]
        add_swept_tube(bm_tuft, tp, [lerp(0.034, 0.004, j / 5.0) * scale_mul for j in range(6)], segs=6, uv_layer=uv_tuft)
    me_tuft = bpy.data.meshes.new(name + "_Tuft")
    bm_tuft.to_mesh(me_tuft)
    bm_tuft.free()
    tuft_obj = bpy.data.objects.new(name + "_Tuft", me_tuft)
    tuft_obj.data.materials.append(mats["flame"])
    tuft_obj.parent = root
    bpy.context.scene.collection.objects.link(tuft_obj)

    # 5 sharp curved antique-gold imperial talons
    bm_claw = bmesh.new()
    wrist = pts[-1] * scale_mul
    for fa in (-0.60, -0.20, 0.20, 0.58):
        cp = [wrist + Vector((math.cos(fa) * 0.17 * (k / 6.0), side * (math.sin(fa) * 0.15 * (k / 6.0) + 0.02 * (k / 6.0)), 0.03 * (k / 6.0) - 0.14 * ((k / 6.0) ** 1.65))) * scale_mul for k in range(7)]
        add_swept_tube(bm_claw, cp, [lerp(0.024, 0.002, (k / 6.0) ** 0.85) * scale_mul for k in range(7)], segs=7)
    dp = [wrist + Vector((-0.10 * (k / 5.0), side * -0.04 * (k / 5.0), -0.08 * ((k / 5.0) ** 1.5))) * scale_mul for k in range(6)]
    add_swept_tube(bm_claw, dp, [lerp(0.020, 0.002, k / 5.0) * scale_mul for k in range(6)], segs=6)
    me_claw = bpy.data.meshes.new(name + "_Claws")
    bm_claw.to_mesh(me_claw)
    bm_claw.free()
    claw_obj = bpy.data.objects.new(name + "_Claws", me_claw)
    claw_obj.data.materials.append(mats["gold"])
    claw_obj.parent = root
    bpy.context.scene.collection.objects.link(claw_obj)
    return root

# ==================== Dynamic Body + Low Swept-Back Dorsal Fin Crest + Tail Plume ====================
def build_body_mesh(mats):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    rings = [[bm.verts.new((0.0, 0.0, 0.0)) for _ in range(RADIAL)] for _ in range(RINGS)]
    for i in range(RINGS - 1):
        u0 = i / (RINGS - 1)
        u1 = (i + 1) / (RINGS - 1)
        for j in range(RADIAL):
            jn = (j + 1) % RADIAL
            v0 = j / RADIAL
            v1 = (j + 1) / RADIAL
            f = bm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
            f.smooth = True
            f.loops[0][uv_layer].uv = (u0, v0)
            f.loops[1][uv_layer].uv = (u0, v1)
            f.loops[2][uv_layer].uv = (u1, v1)
            f.loops[3][uv_layer].uv = (u1, v0)
    me = bpy.data.meshes.new("DragonBodyMesh")
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new("DragonBody", me)
    obj.data.materials.append(mats["body"])
    sub = obj.modifiers.new("Subdiv", 'SUBSURF')
    sub.levels = 1
    sub.render_levels = 1
    bpy.context.scene.collection.objects.link(obj)
    return obj

def build_dorsal_blade_mesh(name, mats):
    """LOW, SLEEK, SWEPT-BACK overlapping dorsal ridge fin blade (hugs the spine gracefully — NOT a comb!)."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    pts = [
        Vector((0.12, 0.0, -0.04)),
        Vector((-0.06, 0.0, 0.14)),
        Vector((-0.30, 0.0, 0.28)),
        Vector((-0.58, 0.0, 0.36)),
        Vector((-0.82, 0.0, 0.34)),
    ]
    rads = [0.125, 0.105, 0.072, 0.036, 0.005]
    add_swept_tube(bm, pts, rads, segs=7, uv_layer=uv_layer)
    bmesh.ops.scale(bm, vec=(1.25, 0.34, 1.0), verts=bm.verts)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.data.materials.append(mats["flame"])
    bpy.context.scene.collection.objects.link(obj)
    return obj

def build_tail_plume(mats):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for idx, (ang_y, ang_z, length) in enumerate([
        (0.0, 0.04, 1.65),
        (0.24, 0.14, 1.32),
        (-0.24, 0.14, 1.32),
        (0.42, -0.06, 0.98),
        (-0.42, -0.06, 0.98),
    ]):
        pts = [Vector((-t * length, math.sin(ang_y) * t * length * 0.65 + math.sin(t * 4.8 + idx) * 0.05 * t, math.sin(ang_z) * t * length * 0.55 + math.sin(t * math.pi) * 0.10)) for t in [k / 11.0 for k in range(12)]]
        add_swept_tube(bm, pts, [lerp(0.085, 0.006, (k / 11.0) ** 0.78) for k in range(12)], segs=8, uv_layer=uv_layer)
    bmesh.ops.scale(bm, vec=(1.0, 0.46, 1.0), verts=bm.verts)
    me = bpy.data.meshes.new("DragonTailPlume")
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new("DragonTailPlume", me)
    obj.data.materials.append(mats["flame"])
    bpy.context.scene.collection.objects.link(obj)
    return obj

def build_whisker_mesh(name, mats):
    bm = bmesh.new()
    pts = [Vector((-0.06 * k, 0.0, 0.0)) for k in range(WHISKER_SEGS)]
    rads = [lerp(0.028, 0.004, k / (WHISKER_SEGS - 1)) for k in range(WHISKER_SEGS)]
    add_swept_tube(bm, pts, rads, segs=7)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.data.materials.append(mats["gold"])
    bpy.context.scene.collection.objects.link(obj)
    return obj

def build_emblem_and_wordmark(mats):
    group = bpy.data.objects.new("VieEmblemGroup", None)
    group.location = (0.0, 0.0, LOGO_Z)
    bpy.context.scene.collection.objects.link(group)

    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=1.38, depth=0.04, location=(0, 0.06, 0), rotation=(math.pi * 0.5, 0, 0))
    disc = bpy.context.active_object
    disc.name = "EmblemDisc"
    disc.data.materials.append(mats["disc"])
    for p in disc.data.polygons:
        p.use_smooth = True
    disc.parent = group

    bpy.ops.mesh.primitive_torus_add(
        major_segments=96, minor_segments=16,
        major_radius=1.42, minor_radius=0.019,
        location=(0, 0.02, 0), rotation=(math.pi * 0.5, 0, 0),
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
    v0 = bm.verts.new((-s, -0.02, -s))
    v1 = bm.verts.new(( s, -0.02, -s))
    v2 = bm.verts.new(( s, -0.02,  s))
    v3 = bm.verts.new((-s, -0.02,  s))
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
    font_curve.extrude = 0.028
    font_curve.bevel_depth = 0.007
    font_curve.bevel_resolution = 3
    title = bpy.data.objects.new("VieTitleText", font_curve)
    title.rotation_euler = (math.pi * 0.5, 0, 0)
    title.location = (0.0, -0.04, -1.96)
    title.data.materials.append(mats["word"])
    title.parent = group
    bpy.context.scene.collection.objects.link(title)

    sub_curve = bpy.data.curves.new(type="FONT", name="VieSubCurve")
    sub_curve.body = "NATIVE PERFORMANCE  ·  VIETNAM"
    sub_curve.align_x = 'CENTER'
    sub_curve.align_y = 'CENTER'
    sub_curve.size = 0.14
    sub_curve.space_character = 1.48
    sub_curve.extrude = 0.006
    sub = bpy.data.objects.new("VieSubText", sub_curve)
    sub.rotation_euler = (math.pi * 0.5, 0, 0)
    sub.location = (0.0, -0.04, -2.38)
    sub.data.materials.append(mats["word"])
    sub.parent = group
    bpy.context.scene.collection.objects.link(sub)
    return group

# ==================== Smooth Master Flight Path ====================
def build_flight_samples():
    stop_head = Vector((-2.75, -0.85, LOGO_Z + 0.36))
    orbit_start = math.atan2(stop_head.y / 2.40, stop_head.x / 3.12)
    raw = []
    N = 180
    u_min, u_max = -2.4, TOTAL_SEC
    for i in range(N + 1):
        u = lerp(u_min, u_max, i / N)
        if u <= ASCEND_END:
            p = u / ASCEND_END
            theta = 0.30 + 2.5 * p + 7.4 * p * abs(p)
            radius = lerp(2.90, 2.30, clamp(p, 0.0, 1.0))
            z = TOP_Z * (0.36 * p + 0.64 * p * abs(p))
            pt = Vector((math.cos(theta) * radius, -math.sin(theta) * radius * 0.72, z))
        elif u <= STOP_END:
            s = (u - ASCEND_END) / (STOP_END - ASCEND_END)
            e = ease_out_cubic(clamp(s / 0.65, 0.0, 1.0))
            th_end = 0.30 + 2.5 + 7.4
            end_a = Vector((math.cos(th_end) * 2.30, -math.sin(th_end) * 2.30 * 0.72, TOP_Z))
            pt = end_a.lerp(stop_head, e)
            pt.x -= math.sin(s * math.pi) * 0.25
        else:
            o = (u - STOP_END) / (TOTAL_SEC - STOP_END)
            theta = orbit_start + o * math.tau * 1.18
            rx = 3.12
            ry = 2.40
            # Graceful diagonal imperial S-coil around the crest!
            tilt_z = math.sin(theta) * 1.05 + math.sin(theta * 2.0) * 0.16
            pt = Vector((math.cos(theta) * rx, math.sin(theta) * ry, LOGO_Z + tilt_z))
        raw.append(pt)

    def sample(u):
        norm = clamp((u - u_min) / (u_max - u_min), 0.0, 1.0) * N
        i1 = int(norm)
        t = norm - i1
        p0 = raw[max(0, i1 - 1)]
        p1 = raw[min(N, i1)]
        p2 = raw[min(N, i1 + 1)]
        p3 = raw[min(N, i1 + 2)]
        t2 = t * t
        t3 = t2 * t
        return 0.5 * (
            (2.0 * p1)
            + (-p0 + p2) * t
            + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
            + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
        )
    return sample

# ==================== Build Scene ====================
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

# Cycles RTX 3060 OPTIX setup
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
scene.cycles.adaptive_threshold = 0.04
scene.cycles.use_denoising = True
scene.cycles.denoiser = 'OPTIX'
scene.cycles.max_bounces = 5
scene.cycles.diffuse_bounces = 2
scene.cycles.glossy_bounces = 3
scene.cycles.transmission_bounces = 1
scene.cycles.transparent_max_bounces = 6
scene.render.use_motion_blur = False
scene.view_settings.exposure = -0.02

# Deep midnight obsidian starry world
world = bpy.data.worlds.new("MidnightObsidian")
scene.world = world
wnt = world.node_tree
wnt.nodes.clear()
w_out = wnt.nodes.new("ShaderNodeOutputWorld")
w_bg = wnt.nodes.new("ShaderNodeBackground")
w_bg.inputs['Strength'].default_value = 1.0
tc = wnt.nodes.new("ShaderNodeTexCoord")
vor = wnt.nodes.new("ShaderNodeTexVoronoi")
vor.inputs['Scale'].default_value = 280.0
wnt.links.new(tc.outputs['Generated'], vor.inputs['Vector'])
sramp = wnt.nodes.new("ShaderNodeValToRGB")
sramp.color_ramp.elements[0].position = 0.0
sramp.color_ramp.elements[0].color = (1.0, 0.88, 0.65, 1.0)
sramp.color_ramp.elements[1].position = 0.038
sramp.color_ramp.elements[1].color = (0.0025, 0.0028, 0.0065, 1.0)
wnt.links.new(vor.outputs['Distance'], sramp.inputs['Fac'])
wnt.links.new(sramp.outputs['Color'], w_bg.inputs['Color'])
wnt.links.new(w_bg.outputs['Background'], w_out.inputs['Surface'])

imgs = generate_dragon_textures()
mats = build_materials(imgs)

head_rig = build_dragon_head_rig(mats)
body_obj = build_body_mesh(mats)
spine_blades = [build_dorsal_blade_mesh(f"Spine_{i:02d}", mats) for i in range(SPINE_COUNT)]
tail_plume = build_tail_plume(mats)
whisker_l = build_whisker_mesh("WhiskerL", mats)
whisker_r = build_whisker_mesh("WhiskerR", mats)
leg_fl = build_clawed_limb("LegFL", 1.0, 1.08, mats)
leg_fr = build_clawed_limb("LegFR", -1.0, 1.08, mats)
leg_bl = build_clawed_limb("LegBL", 1.0, 0.94, mats)
leg_br = build_clawed_limb("LegBR", -1.0, 0.94, mats)
emblem_group = build_emblem_and_wordmark(mats)

# Pinpoint smooth golden ember sparks (subdivisions=2 so tiny round glowing motes, NOT hexagons!)
embers = []
for i in range(44):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.014 + 0.012 * ((i * 37) % 10) / 10.0)
    eo = bpy.context.active_object
    eo.name = f"Ember_{i:02d}"
    eo.data.materials.append(mats["ember"])
    embers.append(eo)

# Fine outer-rim wind streaks (Act 1 climb ONLY — completely hidden before logo appears!)
streaks = []
streak_seeds = []
for i in range(28):
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.0032, depth=1.0)
    so = bpy.context.active_object
    so.name = f"Streak_{i:02d}"
    so.data.materials.append(mats["streak"])
    streaks.append(so)
    a = (i * 2.39996)
    rr = 4.2 + ((i * 7) % 11) * 0.45
    streak_seeds.append((math.cos(a) * rr, math.sin(a) * rr * 0.6 + 1.8, ((i * 1.73) % 1.0) * 14.0 - 7.0, 0.78 + ((i * 3) % 7) * 0.14))

def make_area(name, energy, size, color):
    ld = bpy.data.lights.new(name, type='AREA')
    ld.energy = energy
    ld.size = size
    ld.color = color
    lo = bpy.data.objects.new(name, ld)
    scene.collection.objects.link(lo)
    return lo

# Dramatic museum-grade 3-point cinema lighting (rich blood-crimson + crisp antique-gold rim, ZERO washed-out pink!)
key_light = make_area("KeyLight", 1320.0, 4.2, (1.0, 0.84, 0.56))
rim_light = make_area("RimLight", 1450.0, 3.6, (1.0, 0.50, 0.20))
fill_light = make_area("FillLight", 420.0, 6.2, (0.68, 0.54, 0.44))

cam_data = bpy.data.cameras.new("MainCam")
cam_data.lens = 42.0
cam_data.clip_end = 120.0
cam_obj = bpy.data.objects.new("MainCam", cam_data)
scene.collection.objects.link(cam_obj)
scene.camera = cam_obj

sample_trail = build_flight_samples()

def update_dragon_for_frame(scene, depsgraph=None):
    t = clamp((scene.frame_current - 1) / FPS, 0.0, TOTAL_SEC)
    is_ascend = t <= ASCEND_END
    is_stop = ASCEND_END < t <= STOP_END

    body_arc = 1.65 if is_ascend else (lerp(1.65, 2.28, (t - ASCEND_END) / (STOP_END - ASCEND_END)) if is_stop else 2.20)
    swim_freq = lerp(4.2, 8.6, t / ASCEND_END) if is_ascend else (4.6 if is_stop else 6.4)
    swim_amp = lerp(0.20, 0.30, t / ASCEND_END) if is_ascend else (0.22 if is_stop else 0.17)

    spine_pts = []
    for i in range(RINGS):
        s = i / (RINGS - 1)
        u_ring = t - s * body_arc
        p = sample_trail(u_ring)
        env = math.sin(clamp(s * 1.15, 0.0, 1.0) * math.pi * 0.5) * (0.42 + 0.58 * s)
        wave_side = math.sin(s * 13.5 - t * swim_freq) * swim_amp * env
        wave_up = math.cos(s * 10.5 - t * swim_freq * 0.85) * swim_amp * 0.50 * env
        p.x += wave_side * 0.65
        p.y += wave_side * 0.85
        p.z += wave_up
        spine_pts.append(p)

    tangents = []
    for i in range(RINGS):
        tv = (spine_pts[0] - spine_pts[1]) if i == 0 else ((spine_pts[i - 1] - spine_pts[i]) if i == RINGS - 1 else (spine_pts[i - 1] - spine_pts[i + 1]))
        if tv.length_squared < 1e-8:
            tv = Vector((1, 0, 0))
        tangents.append(tv.normalized())

    world_up = Vector((0, 0, 1))
    b0 = world_up.cross(tangents[0])
    if b0.length_squared < 1e-5:
        b0 = Vector((0, 1, 0))
    b0.normalize()
    n0 = tangents[0].cross(b0).normalized()
    normals = [n0]
    binormals = [b0]
    for i in range(1, RINGS):
        q = tangents[i - 1].rotation_difference(tangents[i])
        nv = (q @ normals[i - 1]).normalized()
        bv = nv.cross(tangents[i]).normalized()
        nv = tangents[i].cross(bv).normalized()
        normals.append(nv)
        binormals.append(bv)

    # Silky-smooth anatomical elliptical body (ZERO blocky vertex sine bands!)
    verts = body_obj.data.vertices
    idx = 0
    for i in range(RINGS):
        s = i / (RINGS - 1)
        r = body_radius_at(s)
        p = spine_pts[i]
        N = normals[i]
        B = binormals[i]
        for j in range(RADIAL):
            ang = (j / RADIAL) * math.tau
            cos_a = math.cos(ang)
            sin_a = math.sin(ang)
            oval_n = r * (1.07 if cos_a > 0 else 0.88)
            oval_b = r * 1.05
            verts[idx].co = p + N * (cos_a * oval_n) + B * (sin_a * oval_b)
            idx += 1
    body_obj.data.update()

    hT = tangents[0].copy()
    if is_stop:
        s_blend = math.sin(clamp((t - ASCEND_END) / (STOP_END - ASCEND_END), 0.0, 1.0) * math.pi)
        to_logo = (Vector((0, 0, LOGO_Z)) - spine_pts[0]).normalized()
        hT = hT.lerp(to_logo, s_blend * 0.52).normalized()
    hB = world_up.cross(hT)
    if hB.length_squared < 1e-5:
        hB = Vector((0, 1, 0))
    hB.normalize()
    hN = hT.cross(hB).normalized()
    basis = Matrix((hT, hB, hN)).transposed()
    head_rig.matrix_world = Matrix.Translation(spine_pts[0] - hT * 0.08) @ basis.to_4x4()

    for w_obj, side in ((whisker_l, 1.0), (whisker_r, -1.0)):
        anchor = head_rig.matrix_world @ Vector((0.88, side * 0.11, 0.13))
        wv = w_obj.data.vertices
        segs = 7
        for k in range(WHISKER_SEGS):
            ks = k / (WHISKER_SEGS - 1)
            whip = math.sin(ks * 8.0 - t * swim_freq * 1.4 + side) * 0.16 * ks
            droop = math.cos(ks * 4.8 - t * 4.0) * 0.09 * ks
            c = anchor - hT * (ks * 1.25) + hB * (side * ks * 0.42 + whip) + hN * (droop - 0.14 * ks * ks)
            rad = lerp(0.026, 0.004, ks)
            for j in range(segs):
                a = (j / segs) * math.tau
                wv[k * segs + j].co = c + hB * (math.cos(a) * rad) + hN * (math.sin(a) * rad)
        w_obj.data.update()

    # Low sleek overlapping swept-back dorsal fin crest!
    for idx_s, sp_obj in enumerate(spine_blades):
        ri = int(lerp(8, RINGS - 8, idx_s / max(1, SPINE_COUNT - 1)))
        s = ri / (RINGS - 1)
        r = body_radius_at(s)
        p = spine_pts[ri]
        N = normals[ri]
        B = binormals[ri]
        T = tangents[ri]
        flutter = math.sin(s * 18.0 - t * swim_freq * 1.3) * 0.12
        fb = Matrix((T, B, N)).transposed()
        q_flut = Quaternion(T, flutter)
        sc = (0.34 + r * 0.95) * (1.22 if s > 0.80 else 1.0)
        sp_obj.matrix_world = (
            Matrix.Translation(p + N * (r * 0.84))
            @ (q_flut.to_matrix() @ fb).to_4x4()
            @ Matrix.Diagonal((sc * 0.95, sc * 0.90, sc * 0.95, 1.0))
        )

    rt = RINGS - 2
    tb = Matrix((tangents[rt], binormals[rt], normals[rt])).transposed()
    tail_plume.matrix_world = Matrix.Translation(spine_pts[rt]) @ tb.to_4x4()

    for leg_obj, ring_i, side, ph in (
        (leg_fl, 42, 1.0, 0.0),
        (leg_fr, 42, -1.0, math.pi * 0.65),
        (leg_bl, 110, 1.0, math.pi),
        (leg_br, 110, -1.0, math.pi * 1.65),
    ):
        r = body_radius_at(ring_i / (RINGS - 1))
        lb = Matrix((tangents[ring_i], binormals[ring_i], normals[ring_i])).transposed()
        row = math.sin(t * swim_freq * 0.72 + ph)
        q_row = Quaternion(binormals[ring_i], -0.18 + row * 0.24) @ Quaternion(normals[ring_i], side * (0.08 + row * 0.12))
        pos = spine_pts[ring_i] + binormals[ring_i] * (side * r * 0.72) - normals[ring_i] * (r * 0.26)
        leg_obj.matrix_world = Matrix.Translation(pos) @ (q_row.to_matrix() @ lb).to_4x4()

    for i, eo in enumerate(embers):
        ri = int((i / len(embers)) * (RINGS - 1))
        sp = spine_pts[ri]
        w = 0.22 + (i / len(embers)) * 0.80
        eo.location = (
            sp.x + math.sin(t * 2.5 + i * 7.1) * 0.42 * w,
            sp.y + math.cos(t * 2.1 + i * 5.3) * 0.36 * w,
            sp.z + math.sin(t * 1.8 + i * 9.7) * 0.42 * w,
        )

    cam_tz = spine_pts[14].z + 0.30 if is_ascend else LOGO_Z - 0.30
    cam_dist = lerp(9.4, 8.8, t / ASCEND_END) if is_ascend else lerp(8.8, 11.2, ease_out_cubic(clamp((t - ASCEND_END) / 1.1, 0.0, 1.0)))
    cam_x = math.sin(t * 0.48) * 0.55 if is_ascend else lerp(math.sin(ASCEND_END * 0.48) * 0.55, 0.0, ease_out_cubic(clamp((t - ASCEND_END) / 0.9, 0.0, 1.0)))
    cam_pos = Vector((cam_x, -cam_dist, cam_tz - (0.55 if is_ascend else 0.0)))
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (Vector((0.0, 0.0, cam_tz)) - cam_pos).to_track_quat('-Z', 'Y').to_euler()

    def aim(lo, pos, tgt):
        lo.location = pos
        lo.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()

    aim(key_light, (6.2, -7.2, cam_tz + 6.8), (0.0, 0.0, cam_tz))
    aim(rim_light, (-8.0, 5.2, cam_tz + 4.0), (0.0, 0.0, cam_tz))
    aim(fill_light, (3.2, -5.0, cam_tz - 4.2), (0.0, 0.0, cam_tz))

    # Hide streaks completely BEFORE emblem reveals in Act 2!
    show_s = t < 4.55
    spd_i = (t / ASCEND_END) if is_ascend else 0.0
    fall = t * (3.2 + spd_i * 14.0)
    for i, so in enumerate(streaks):
        so.hide_render = not show_s
        if show_s:
            sx, sy, sz0, sp = streak_seeds[i]
            rz = (((sz0 - fall * sp) % 15.0) + 15.0) % 15.0 - 7.5
            so.location = (sx, sy, cam_tz + rz)
            so.scale = (1.0, 1.0, 0.55 + spd_i * 1.9)

    fade = ease_out_cubic(clamp((t - 4.55) / 1.05, 0.0, 1.0))
    emblem_group.hide_render = (fade <= 0.01)
    mats["disc"].node_tree.nodes["Principled BSDF"].inputs['Alpha'].default_value = fade * 0.94
    mats["ring"].node_tree.nodes["Principled BSDF"].inputs['Alpha'].default_value = fade
    mats["word"].node_tree.nodes["Principled BSDF"].inputs['Alpha'].default_value = fade
    mats["logo"].node_tree.nodes["LogoFadeMult"].inputs[1].default_value = fade

bpy.app.handlers.frame_change_pre.clear()
bpy.app.handlers.frame_change_pre.append(update_dragon_for_frame)

# ==================== Render Execution ====================
if KEYFRAMES_ONLY:
    for kf in (45, 125, 165, 215, 248):
        scene.frame_set(kf)
        update_dragon_for_frame(scene)
        scene.render.filepath = os.path.join(KF_DIR, f"kf_{kf:03d}.png")
        bpy.ops.render.render(write_still=True)

    # True anatomical close-up (clear frame_change_pre so Blender doesn't reset camera!)
    scene.frame_set(165)
    update_dragon_for_frame(scene)
    bpy.app.handlers.frame_change_pre.clear()
    hp = head_rig.matrix_world.translation
    h_fwd = (head_rig.matrix_world.to_3x3() @ Vector((1, 0, 0))).normalized()
    h_side = (head_rig.matrix_world.to_3x3() @ Vector((0, -1, 0))).normalized()
    c_tgt = hp - h_fwd * 0.20 + Vector((0, 0, 0.04))
    c_pos = c_tgt + h_fwd * 1.55 + h_side * 2.55 + Vector((0, 0, 0.48))
    cam_obj.location = c_pos
    cam_obj.rotation_euler = (c_tgt - c_pos).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = os.path.join(KF_DIR, "kf_closeup.png")
    bpy.ops.render.render(write_still=True)
    print("[KEYFRAMES_V2_DONE]", KF_DIR)
else:
    for f in range(1, TOTAL_FRAMES + 1):
        scene.frame_set(f)
        update_dragon_for_frame(scene)
        scene.render.filepath = os.path.join(FRAME_DIR, f"frame_{f:04d}.png")
        bpy.ops.render.render(write_still=True)
    print("[FULL_RENDER_DONE]", TOTAL_FRAMES, FRAME_DIR)
