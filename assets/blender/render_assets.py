import math
import os
import bpy
from mathutils import Euler, Vector

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "../raw"))
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 64
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.015
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 3
    scene.cycles.diffuse_bounces = 1
    scene.cycles.glossy_bounces = 2
    scene.cycles.sample_clamp_direct = 8.0
    scene.cycles.sample_clamp_indirect = 3.0
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Standard"
    scene.view_settings.look = "None"
    return scene


def make_mat(name, base_color, roughness=0.28, metallic=0.0, emission=None, emission_strength=0.0, coat=0.45):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if emission is not None and emission_strength > 0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_smooth_mesh(obj):
    for poly in obj.data.polygons:
        poly.use_smooth = True


def add_bevel(obj, width=0.04, segments=2):
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments


def add_sphere(name, loc, scale, mat, segs=24, rings=16):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.data.materials.append(mat)
    add_smooth_mesh(obj)
    return obj


def add_box(name, loc, scale, rot=(0, 0, 0), mat=None, bevel=0.05):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=2)
    if mat:
        obj.data.materials.append(mat)
    add_smooth_mesh(obj)
    return obj


def add_cyl(name, loc, radius, depth, rot=(0, 0, 0), mat=None, verts=24, bevel=0.02):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=2)
    if mat:
        obj.data.materials.append(mat)
    add_smooth_mesh(obj)
    return obj


def add_cone(name, loc, r1, r2, depth, rot=(0, 0, 0), mat=None, verts=16):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    add_smooth_mesh(obj)
    return obj


def add_torus(name, loc, major_r, minor_r, rot=(0, 0, 0), mat=None):
    bpy.ops.mesh.primitive_torus_add(
        major_segments=28,
        minor_segments=12,
        major_radius=major_r,
        minor_radius=minor_r,
        location=loc,
        rotation=rot,
    )
    obj = bpy.context.active_object
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    add_smooth_mesh(obj)
    return obj


def setup_studio_lighting(scene, transparent=True, bg_color=(0.08, 0.22, 0.44)):
    scene.render.film_transparent = transparent
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (*bg_color, 1.0)
    bg.inputs["Strength"].default_value = 0.7 if not transparent else 0.45

    def add_area(name, loc, target, energy, color, size):
        light_data = bpy.data.lights.new(name=name, type="AREA")
        light_data.energy = energy
        light_data.color = color
        light_data.size = size
        light_obj = bpy.data.objects.new(name=name, object_data=light_data)
        bpy.context.collection.objects.link(light_obj)
        light_obj.location = loc
        direction = Vector(target) - Vector(loc)
        light_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        return light_obj

    add_area("KeyLight", (3.2, -3.6, 4.2), (0, 0, 0.3), 260, (1.0, 0.96, 0.90), 3.0)
    add_area("FillLight", (-3.5, -2.5, 2.0), (0, 0, 0.3), 120, (0.62, 0.80, 1.0), 4.0)
    add_area("RimLight", (0.2, 3.6, 3.4), (0, 0, 0.4), 220, (1.0, 0.88, 0.62), 2.8)


def setup_camera(scene, loc=(0, -3.8, 0.7), target=(0, 0, 0.32), lens=42, res=(256, 256)):
    cam_data = bpy.data.cameras.new("MainCam")
    cam_data.lens = lens
    cam_obj = bpy.data.objects.new("MainCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = loc
    direction = Vector(target) - Vector(loc)
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj
    scene.render.resolution_x = res[0]
    scene.render.resolution_y = res[1]
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA" if scene.render.film_transparent else "RGB"


def render_to(scene, filename):
    scene.render.filepath = os.path.join(OUT_DIR, filename)
    bpy.ops.render.render(write_still=True)


# --- Toy Character Bust Builder ---
def build_character_portrait(char_id, cfg):
    scene = clear_scene()
    setup_studio_lighting(scene, transparent=True)
    setup_camera(scene, loc=(0.38, -3.35, 0.68), target=(0, 0, 0.28), lens=44, res=(320, 320))

    skin_mat = make_mat("Skin", cfg["skin"], roughness=0.38, coat=0.25)
    primary_mat = make_mat("Primary", cfg["primary"], roughness=0.28, metallic=cfg.get("p_metal", 0.05), coat=0.5)
    accent_mat = make_mat("Accent", cfg["accent"], roughness=0.22, metallic=cfg.get("a_metal", 0.65), coat=0.7)
    eye_mat = make_mat("Eye", cfg["eye"], roughness=0.1, emission=cfg["eye"], emission_strength=cfg.get("eye_glow", 1.8))
    dark_mat = make_mat("Dark", (0.07, 0.09, 0.14), roughness=0.45)

    # Pedestal ring collar
    add_cyl("CollarBase", (0, 0, -0.58), 0.72, 0.22, mat=accent_mat, bevel=0.05)
    # Chunky chibi torso + shoulders
    add_sphere("Torso", (0, 0, -0.24), (0.64, 0.50, 0.44), primary_mat)
    add_sphere("ShoulderL", (-0.56, 0.02, -0.14), (0.28, 0.26, 0.25), accent_mat)
    add_sphere("ShoulderR", (0.56, 0.02, -0.14), (0.28, 0.26, 0.25), accent_mat)

    # Oversized toy head
    add_sphere("Head", (0, 0, 0.40), (0.58, 0.54, 0.56), skin_mat)

    # Expressive visor / brow + glowing toy eyes
    add_box("EyeSocket", (0, -0.46, 0.41), (0.52, 0.18, 0.19), mat=dark_mat, bevel=0.05)
    add_sphere("EyeL", (-0.16, -0.53, 0.41), (0.085, 0.06, 0.095), eye_mat)
    add_sphere("EyeR", (0.16, -0.53, 0.41), (0.085, 0.06, 0.095), eye_mat)
    add_box("Brow", (0, -0.50, 0.54), (0.62, 0.20, 0.11), rot=(0.12, 0, 0), mat=accent_mat, bevel=0.04)

    style = cfg["style"]
    if style == "lion_hero":
        # Hercules golden lion mane + crest
        for idx in range(9):
            ang = math.radians(-125 + idx * 31.25)
            add_sphere(
                f"Mane_{idx}",
                (math.sin(ang) * 0.58, 0.08, 0.45 + math.cos(ang) * 0.56),
                (0.24, 0.24, 0.24),
                accent_mat,
            )
        add_box("Crest", (0, 0.02, 1.04), (0.16, 0.46, 0.22), mat=primary_mat, bevel=0.05)
    elif style == "flame_horns":
        # Agni / Surtr twin flame/lava horns + crown
        add_cone("HornL", (-0.36, -0.02, 0.96), 0.16, 0.02, 0.62, rot=(0.18, 0, 0.38), mat=accent_mat)
        add_cone("HornR", (0.36, -0.02, 0.96), 0.16, 0.02, 0.62, rot=(0.18, 0, -0.38), mat=accent_mat)
        add_sphere("FlameCore", (0, -0.05, 1.02), (0.20, 0.18, 0.32), eye_mat)
    elif style == "frost_hood":
        # Skadi / Artemis hood + moon/frost tiara
        add_sphere("Hood", (0, 0.08, 0.48), (0.68, 0.64, 0.66), primary_mat)
        add_torus("CrownRing", (0, -0.14, 0.85), 0.34, 0.06, rot=(0.25, 0, 0), mat=accent_mat)
        add_cone("Crystal", (0, -0.44, 0.96), 0.11, 0.01, 0.32, mat=eye_mat)
    elif style == "sun_falcon":
        # Ra solar disc + falcon crest + nemes wings
        add_box("NemesL", (-0.54, 0.02, 0.32), (0.22, 0.32, 0.56), rot=(0, 0.25, 0), mat=primary_mat, bevel=0.04)
        add_box("NemesR", (0.54, 0.02, 0.32), (0.22, 0.32, 0.56), rot=(0, -0.25, 0), mat=primary_mat, bevel=0.04)
        add_sphere("SunDisc", (0, -0.05, 1.06), (0.24, 0.10, 0.24), eye_mat)
        add_torus("SunRing", (0, -0.05, 1.06), 0.31, 0.04, rot=(math.pi / 2, 0, 0), mat=accent_mat)
    elif style == "spear_crest":
        # Murugan radiant peacock crest & ruby jewel
        add_sphere("Helmet", (0, 0.05, 0.58), (0.64, 0.60, 0.52), accent_mat)
        add_cone("Plume", (0, 0.12, 1.12), 0.26, 0.04, 0.52, rot=(-0.2, 0, 0), mat=primary_mat)
        add_sphere("TilakGem", (0, -0.52, 0.62), (0.09, 0.06, 0.11), eye_mat)
    elif style == "dual_horns":
        # Hel / Loki curved sweeping horns
        add_torus("HelmBand", (0, 0.02, 0.66), 0.54, 0.10, rot=(0.15, 0, 0), mat=primary_mat)
        add_cone("CurvedL", (-0.52, 0.02, 0.92), 0.15, 0.02, 0.72, rot=(0.3, 0, 0.55), mat=accent_mat)
        add_cone("CurvedR", (0.52, 0.02, 0.92), 0.15, 0.02, 0.72, rot=(0.3, 0, -0.55), mat=accent_mat)
    elif style == "thunder_king":
        # Zeus / Thor beard + crown/wings
        add_sphere("Beard", (0, -0.34, 0.08), (0.42, 0.32, 0.36), primary_mat)
        add_torus("Laurel", (0, 0.0, 0.78), 0.52, 0.08, rot=(0.12, 0, 0), mat=accent_mat)
        add_cone("WingL", (-0.58, 0.05, 0.78), 0.12, 0.02, 0.44, rot=(0, 0, 0.65), mat=eye_mat)
        add_cone("WingR", (0.58, 0.05, 0.78), 0.12, 0.02, 0.44, rot=(0, 0, -0.65), mat=eye_mat)
    elif style == "spartan_plume":
        # Athena high gold Spartan crest + cobalt plume
        add_sphere("Helm", (0, 0.04, 0.52), (0.63, 0.60, 0.56), accent_mat)
        add_box("PlumeFin", (0, 0.08, 1.02), (0.14, 0.68, 0.38), rot=(-0.15, 0, 0), mat=primary_mat, bevel=0.05)

    render_to(scene, f"char_{char_id}.png")


CHARACTERS = {
    "hercules": {"style": "lion_hero", "skin": (0.89, 0.62, 0.44), "primary": (0.16, 0.45, 0.85), "accent": (0.98, 0.76, 0.18), "eye": (0.35, 0.88, 1.0), "a_metal": 0.7},
    "agni": {"style": "flame_horns", "skin": (0.76, 0.22, 0.16), "primary": (0.86, 0.25, 0.12), "accent": (1.0, 0.65, 0.12), "eye": (1.0, 0.86, 0.22), "eye_glow": 2.4},
    "skadi": {"style": "frost_hood", "skin": (0.86, 0.90, 0.97), "primary": (0.20, 0.62, 0.92), "accent": (0.76, 0.94, 1.0), "eye": (0.32, 0.95, 1.0), "eye_glow": 2.2},
    "surtr": {"style": "flame_horns", "skin": (0.16, 0.13, 0.17), "primary": (0.22, 0.14, 0.14), "accent": (0.96, 0.34, 0.08), "eye": (1.0, 0.45, 0.10), "eye_glow": 2.8},
    "ra": {"style": "sun_falcon", "skin": (0.78, 0.56, 0.32), "primary": (0.12, 0.36, 0.78), "accent": (1.0, 0.78, 0.18), "eye": (1.0, 0.90, 0.30), "a_metal": 0.85, "eye_glow": 2.3},
    "murugan": {"style": "spear_crest", "skin": (0.85, 0.60, 0.42), "primary": (0.12, 0.68, 0.48), "accent": (0.98, 0.78, 0.22), "eye": (1.0, 0.30, 0.42), "a_metal": 0.75, "eye_glow": 2.0},
    "hel": {"style": "dual_horns", "skin": (0.68, 0.72, 0.85), "primary": (0.32, 0.20, 0.55), "accent": (0.18, 0.82, 0.76), "eye": (0.72, 0.42, 1.0), "eye_glow": 2.2},
    "artemis": {"style": "frost_hood", "skin": (0.92, 0.74, 0.62), "primary": (0.14, 0.55, 0.42), "accent": (0.82, 0.90, 0.98), "eye": (0.45, 1.0, 0.76), "eye_glow": 1.9},
    "loki": {"style": "dual_horns", "skin": (0.86, 0.72, 0.58), "primary": (0.12, 0.56, 0.32), "accent": (0.98, 0.78, 0.20), "eye": (0.38, 1.0, 0.48), "a_metal": 0.8, "eye_glow": 2.1},
    "zeus": {"style": "thunder_king", "skin": (0.90, 0.70, 0.55), "primary": (0.90, 0.94, 1.0), "accent": (1.0, 0.80, 0.22), "eye": (0.28, 0.88, 1.0), "a_metal": 0.8, "eye_glow": 2.4},
    "athena": {"style": "spartan_plume", "skin": (0.91, 0.72, 0.58), "primary": (0.16, 0.48, 0.92), "accent": (1.0, 0.78, 0.20), "eye": (0.45, 0.92, 1.0), "a_metal": 0.82},
    "thor": {"style": "thunder_king", "skin": (0.90, 0.67, 0.50), "primary": (0.78, 0.28, 0.14), "accent": (0.76, 0.84, 0.94), "eye": (0.35, 0.85, 1.0), "a_metal": 0.75, "eye_glow": 2.2},
}


def build_rewards_and_icons():
    gold = make_mat("Gold", (1.0, 0.78, 0.18), roughness=0.22, metallic=0.82, coat=0.7)
    wood = make_mat("Wood", (0.48, 0.26, 0.12), roughness=0.42, coat=0.25)
    blue = make_mat("RoyalBlue", (0.16, 0.48, 0.92), roughness=0.25, coat=0.6)
    gem = make_mat("MoondustGem", (0.42, 0.82, 1.0), roughness=0.12, emission=(0.45, 0.35, 1.0), emission_strength=1.4, coat=0.9)
    steel = make_mat("Steel", (0.82, 0.88, 0.95), roughness=0.22, metallic=0.85)
    crimson = make_mat("Crimson", (0.88, 0.22, 0.26), roughness=0.28, coat=0.5)
    flame = make_mat("Flame", (1.0, 0.55, 0.12), roughness=0.2, emission=(1.0, 0.42, 0.08), emission_strength=1.6)

    # 1. Gold coins stack
    s = clear_scene()
    setup_studio_lighting(s, True)
    setup_camera(s, (0.6, -3.2, 1.4), (0, 0, 0.2), 44, (256, 256))
    gold = make_mat("Gold", (1.0, 0.78, 0.18), roughness=0.22, metallic=0.82, coat=0.7)
    for idx, (x, y, z) in enumerate([(-0.32, 0.1, 0.0), (-0.30, 0.12, 0.18), (-0.33, 0.09, 0.36), (0.30, -0.08, 0.0), (0.31, -0.06, 0.18), (0.02, -0.25, 0.12)]):
        rot = (0.35, 0.2, 0) if idx == 5 else (0, 0, 0)
        add_cyl(f"Coin_{idx}", (x, y, z), 0.42, 0.13, rot=rot, mat=gold, bevel=0.03)
    render_to(s, "reward_gold.png")

    # 2. Moondust crystal cluster
    s = clear_scene()
    setup_studio_lighting(s, True)
    setup_camera(s, (0.4, -3.2, 1.0), (0, 0, 0.32), 44, (256, 256))
    gem = make_mat("MoondustGem", (0.45, 0.85, 1.0), roughness=0.1, emission=(0.50, 0.32, 1.0), emission_strength=1.5, coat=0.95)
    purple = make_mat("PurpleGem", (0.62, 0.36, 1.0), roughness=0.12, emission=(0.55, 0.22, 0.95), emission_strength=1.3, coat=0.95)
    add_cone("CrystalMain", (0, 0, 0.45), 0.38, 0.04, 1.25, rot=(0.05, -0.08, 0), mat=gem, verts=6)
    add_cone("CrystalL", (-0.42, -0.1, 0.25), 0.26, 0.03, 0.85, rot=(0.15, 0.42, 0), mat=purple, verts=6)
    add_cone("CrystalR", (0.44, 0.05, 0.22), 0.24, 0.03, 0.78, rot=(-0.12, -0.45, 0), mat=gem, verts=6)
    render_to(s, "reward_moondust.png")

    # 3. Myth Box chest
    s = clear_scene()
    setup_studio_lighting(s, True)
    setup_camera(s, (0.9, -3.3, 1.35), (0, 0, 0.15), 42, (256, 256))
    gold = make_mat("Gold", (1.0, 0.78, 0.18), roughness=0.22, metallic=0.82, coat=0.7)
    wood = make_mat("Wood", (0.48, 0.25, 0.12), roughness=0.40, coat=0.3)
    blue = make_mat("RoyalBlue", (0.14, 0.48, 0.95), roughness=0.24, coat=0.65)
    gem = make_mat("GlowGem", (0.35, 0.92, 1.0), roughness=0.1, emission=(0.25, 0.85, 1.0), emission_strength=2.2)
    add_box("ChestBody", (0, 0, -0.06), (1.18, 0.82, 0.62), mat=wood, bevel=0.05)
    add_cyl("ChestLid", (0, 0, 0.28), 0.41, 1.18, rot=(0, math.pi / 2, 0), mat=blue, bevel=0.03)
    add_box("TrimL", (-0.50, 0, 0.12), (0.14, 0.88, 0.98), mat=gold, bevel=0.03)
    add_box("TrimR", (0.50, 0, 0.12), (0.14, 0.88, 0.98), mat=gold, bevel=0.03)
    add_box("LockPlate", (0, -0.44, 0.16), (0.32, 0.12, 0.36), mat=gold, bevel=0.04)
    add_sphere("LockGem", (0, -0.51, 0.18), (0.10, 0.08, 0.12), gem)
    render_to(s, "reward_myth_box.png")

    # 4. Crown icon
    s = clear_scene()
    setup_studio_lighting(s, True)
    setup_camera(s, (0.35, -3.1, 1.15), (0, 0, 0.18), 44, (256, 256))
    gold = make_mat("Gold", (1.0, 0.78, 0.18), roughness=0.20, metallic=0.84, coat=0.75)
    crimson = make_mat("Crimson", (0.90, 0.18, 0.28), roughness=0.28)
    gem = make_mat("Sapphire", (0.25, 0.84, 1.0), roughness=0.1, emission=(0.25, 0.82, 1.0), emission_strength=1.8)
    add_cyl("CrownBand", (0, 0, 0.0), 0.62, 0.32, mat=gold, bevel=0.04)
    add_sphere("Velvet", (0, 0, 0.18), (0.52, 0.52, 0.38), crimson)
    for i in range(5):
        a = i * 2 * math.pi / 5
        add_cone(f"Spike_{i}", (math.cos(a) * 0.52, math.sin(a) * 0.52, 0.38), 0.16, 0.04, 0.42, mat=gold)
        add_sphere(f"Tip_{i}", (math.cos(a) * 0.52, math.sin(a) * 0.52, 0.62), (0.09, 0.09, 0.09), gem)
    render_to(s, "icon_crown.png")

    # 5. Trophy icon
    s = clear_scene()
    setup_studio_lighting(s, True)
    setup_camera(s, (0.4, -3.3, 0.9), (0, 0, 0.2), 44, (256, 256))
    gold = make_mat("Gold", (1.0, 0.78, 0.18), roughness=0.20, metallic=0.86, coat=0.75)
    wood = make_mat("BaseWood", (0.26, 0.18, 0.35), roughness=0.35)
    add_cyl("Plinth", (0, 0, -0.45), 0.46, 0.28, mat=wood, bevel=0.04)
    add_cyl("Stem", (0, 0, -0.14), 0.16, 0.42, mat=gold, bevel=0.02)
    add_cone("Cup", (0, 0, 0.34), 0.24, 0.56, 0.68, mat=gold, verts=24)
    add_torus("HandleL", (-0.52, 0, 0.38), 0.22, 0.06, rot=(math.pi / 2, 0, 0), mat=gold)
    add_torus("HandleR", (0.52, 0, 0.38), 0.22, 0.06, rot=(math.pi / 2, 0, 0), mat=gold)
    render_to(s, "icon_trophy.png")

    # 6. Crossed Swords icon
    s = clear_scene()
    setup_studio_lighting(s, True)
    setup_camera(s, (0, -3.4, 0.4), (0, 0, 0.15), 44, (256, 256))
    steel = make_mat("Steel", (0.85, 0.91, 0.98), roughness=0.18, metallic=0.88)
    gold = make_mat("Gold", (1.0, 0.78, 0.18), roughness=0.22, metallic=0.82)
    blue = make_mat("GripBlue", (0.16, 0.46, 0.88), roughness=0.32)
    for sign in (-1, 1):
        ang = sign * 0.62
        add_box(f"Blade_{sign}", (sign * 0.08, 0, 0.22), (0.16, 0.05, 1.15), rot=(0, ang, 0), mat=steel, bevel=0.02)
        add_box(f"Guard_{sign}", (sign * -0.26, 0, -0.22), (0.42, 0.09, 0.10), rot=(0, ang, 0), mat=gold, bevel=0.02)
        add_cyl(f"Grip_{sign}", (sign * -0.40, 0, -0.40), 0.06, 0.34, rot=(0, ang, 0), mat=blue, bevel=0.01)
    render_to(s, "icon_swords.png")

    # 7. Flame Crest icon
    s = clear_scene()
    setup_studio_lighting(s, True)
    setup_camera(s, (0.3, -3.1, 0.7), (0, 0, 0.25), 44, (256, 256))
    flame = make_mat("FlameOuter", (1.0, 0.42, 0.10), roughness=0.2, emission=(1.0, 0.35, 0.05), emission_strength=1.5)
    core = make_mat("FlameCore", (1.0, 0.86, 0.24), roughness=0.15, emission=(1.0, 0.82, 0.20), emission_strength=2.2)
    add_cone("FlameMid", (0, 0, 0.32), 0.48, 0.02, 1.25, mat=flame, verts=18)
    add_cone("FlameL", (-0.28, -0.05, 0.12), 0.28, 0.02, 0.82, rot=(0, 0.35, 0), mat=flame, verts=16)
    add_cone("FlameR", (0.28, -0.05, 0.12), 0.28, 0.02, 0.82, rot=(0, -0.35, 0), mat=flame, verts=16)
    add_sphere("Inner", (0, -0.14, 0.18), (0.28, 0.22, 0.42), core)
    render_to(s, "icon_flame.png")

    # 8. Hero Shield emblem
    s = clear_scene()
    setup_studio_lighting(s, True)
    setup_camera(s, (0.35, -3.2, 0.45), (0, 0, 0.15), 44, (256, 256))
    gold = make_mat("Gold", (1.0, 0.78, 0.18), roughness=0.2, metallic=0.84)
    blue = make_mat("RoyalBlue", (0.14, 0.48, 0.92), roughness=0.25, coat=0.6)
    add_cyl("ShieldRim", (0, 0, 0.15), 0.72, 0.16, rot=(math.pi / 2, 0, 0), mat=gold, verts=6, bevel=0.04)
    add_cyl("ShieldFace", (0, -0.04, 0.15), 0.58, 0.16, rot=(math.pi / 2, 0, 0), mat=blue, verts=6, bevel=0.03)
    add_box("StarA", (0, -0.13, 0.15), (0.36, 0.06, 0.36), rot=(0, math.pi / 4, 0), mat=gold, bevel=0.02)
    render_to(s, "icon_shield.png")


def build_banners():
    configs = [
        ("banner_age_of_myths.png", (0.10, 0.28, 0.58), (0.98, 0.76, 0.18), "shield_temple"),
        ("banner_balance_update.png", (0.09, 0.34, 0.46), (0.24, 0.85, 0.55), "balance_scales"),
        ("banner_season_one.png", (0.22, 0.16, 0.48), (1.0, 0.78, 0.22), "royal_crown"),
        ("banner_united_pantheons.png", (0.11, 0.30, 0.62), (0.35, 0.82, 1.0), "grand_chest"),
        ("creator_featured_guide.png", (0.24, 0.18, 0.52), (1.0, 0.82, 0.24), "lightning_arena"),
        ("creator_beginner_decks.png", (0.12, 0.34, 0.62), (0.45, 0.85, 1.0), "deck_table"),
        ("creator_top_league.png", (0.46, 0.18, 0.14), (1.0, 0.78, 0.22), "league_cup"),
        ("creator_comebacks.png", (0.30, 0.16, 0.54), (1.0, 0.52, 0.18), "crystal_clash"),
        ("creator_champions.png", (0.10, 0.34, 0.42), (0.42, 0.92, 0.68), "dual_pillars"),
    ]

    for fname, bg_col, accent_col, theme in configs:
        s = clear_scene()
        setup_studio_lighting(s, transparent=False, bg_color=bg_col)
        res = (960, 504) if fname.startswith("banner_") else (640, 360)
        setup_camera(s, loc=(0, -5.8, 1.85), target=(0, 0, 0.45), lens=36, res=res)

        marble = make_mat("Marble", (0.86, 0.89, 0.95), roughness=0.35, coat=0.3)
        gold = make_mat("Gold", (1.0, 0.78, 0.18), roughness=0.22, metallic=0.82, coat=0.7)
        accent = make_mat("Accent", accent_col, roughness=0.2, emission=accent_col, emission_strength=0.9, coat=0.8)
        cobalt = make_mat("Cobalt", (0.14, 0.38, 0.74), roughness=0.35)
        wood = make_mat("Wood", (0.45, 0.24, 0.11), roughness=0.4)

        # Arena floor + backdrop colonnade pillars
        add_cyl("ArenaFloor", (0, 0, -0.65), 4.6, 0.4, mat=cobalt, verts=32, bevel=0.05)
        add_cyl("Podium", (0, 0, -0.25), 1.35, 0.45, mat=marble, verts=24, bevel=0.06)
        add_torus("PodiumRim", (0, 0, -0.02), 1.34, 0.06, mat=gold)
        for px in (-2.7, -1.8, 1.8, 2.7):
            add_cyl(f"Pillar_{px}", (px, 1.6, 0.9), 0.28, 3.0, mat=marble, bevel=0.03)
            add_box(f"Cap_{px}", (px, 1.6, 2.45), (0.72, 0.72, 0.20), mat=gold, bevel=0.03)

        if theme in ("shield_temple", "deck_table"):
            add_cyl("CenterShield", (0, 0, 0.85), 0.88, 0.22, rot=(math.pi / 2, 0, 0), mat=gold, verts=6, bevel=0.05)
            add_cyl("CenterFace", (0, -0.06, 0.85), 0.70, 0.20, rot=(math.pi / 2, 0, 0), mat=cobalt, verts=6, bevel=0.03)
            add_sphere("CenterOrb", (0, -0.18, 0.85), (0.28, 0.18, 0.28), accent)
        elif theme == "balance_scales":
            add_cyl("Post", (0, 0, 0.75), 0.10, 1.6, mat=gold)
            add_box("Beam", (0, 0, 1.48), (2.3, 0.14, 0.14), rot=(0, 0.12, 0), mat=gold, bevel=0.03)
            add_sphere("BuffOrb", (-0.98, 0, 0.95), (0.36, 0.36, 0.36), make_mat("Buff", (0.24, 0.88, 0.48), emission=(0.2, 0.85, 0.4), emission_strength=1.2))
            add_sphere("NerfOrb", (0.98, 0, 0.72), (0.36, 0.36, 0.36), make_mat("Nerf", (0.94, 0.28, 0.34), emission=(0.94, 0.2, 0.28), emission_strength=1.2))
        elif theme in ("royal_crown", "league_cup"):
            add_cyl("CupBase", (0, 0, 0.45), 0.68, 0.45, mat=gold, bevel=0.04)
            add_cone("CupBody", (0, 0, 1.05), 0.38, 0.82, 0.85, mat=gold)
            add_sphere("CrownJewel", (0, -0.35, 1.15), (0.22, 0.22, 0.22), accent)
        elif theme in ("grand_chest", "crystal_clash"):
            add_box("Chest", (0, 0, 0.42), (1.45, 0.95, 0.76), mat=wood, bevel=0.06)
            add_cyl("ChestTop", (0, 0, 0.82), 0.47, 1.45, rot=(0, math.pi / 2, 0), mat=cobalt, bevel=0.04)
            add_box("ChestLock", (0, -0.50, 0.68), (0.36, 0.14, 0.42), mat=gold, bevel=0.04)
            add_sphere("ChestGem", (0, -0.58, 0.70), (0.14, 0.10, 0.16), accent)
            add_cone("SideGemL", (-1.15, -0.2, 0.4), 0.28, 0.03, 0.92, rot=(0, 0.35, 0), mat=accent, verts=6)
            add_cone("SideGemR", (1.15, -0.2, 0.4), 0.28, 0.03, 0.92, rot=(0, -0.35, 0), mat=accent, verts=6)
        else:
            # Lightning arena / dual pillars
            add_box("BoltTop", (-0.12, 0, 1.15), (0.42, 0.18, 0.78), rot=(0, 0.38, 0), mat=accent, bevel=0.04)
            add_box("BoltBot", (0.12, 0, 0.60), (0.38, 0.18, 0.72), rot=(0, 0.38, 0), mat=accent, bevel=0.04)
            add_sphere("Halo", (0, 0.2, 0.9), (0.85, 0.15, 0.85), gold)

        render_to(s, fname)


if __name__ == "__main__":
    for cid, cfg in CHARACTERS.items():
        build_character_portrait(cid, cfg)
    build_rewards_and_icons()
    build_banners()
    print("ALL BLENDER ASSETS RENDERED TO", OUT_DIR)
