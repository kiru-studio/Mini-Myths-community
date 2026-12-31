"""Mini Myths Community — Art-Directed Promotional Banners & Creator Thumbnails.

Builds authentic 3D characters, Mortal Realm Podium, Duel Arena, and Mystery Boxes
directly from the read-only Mini-Verse pure-Python Blender builders, poses heroes
using their rigged NLA animations with grounded feet, applies clean toy lighting,
and renders crisp EEVEE diorama art to assets/raw/.
"""
import builtins
import math
import os
import re
import sys
import bpy
from mathutils import Euler, Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(HERE, "../.."))
OUT_DIR = os.path.join(REPO_ROOT, "assets/raw")
MINI_VERSE = os.path.abspath(os.path.join(REPO_ROOT, "../Mini-Verse"))
TMP_DIR = "/tmp/mm_blender_logs"

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TMP_DIR, exist_ok=True)

_orig_open = builtins.open


def _patch_source(code: str) -> str:
    code = code.replace('r"D:/UnityProjects/Mini Verse"', repr(MINI_VERSE))
    code = code.replace('"D:/UnityProjects/Mini Verse"', repr(MINI_VERSE))
    code = code.replace("D:/UnityProjects/Mini Verse", MINI_VERSE)
    code = re.sub(
        r"\.set_sharp_from_angle\((?:[^()]|\([^()]*\))*\)",
        "",
        code,
    )
    code = code.replace('os.path.join(PROJECT, "tmp"', f'os.path.join({repr(TMP_DIR)}, "tmp"')
    code = code.replace('PROJECT + "/tmp"', repr(TMP_DIR))
    return code


def read_patched(path: str) -> str:
    with _orig_open(path, "r", encoding="utf-8") as f:
        return _patch_source(f.read())


class _PatchedFileProxy:
    def __init__(self, txt: str):
        self._txt = txt

    def read(self):
        return self._txt

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def patched_open(file, mode="r", *args, **kwargs):
    if isinstance(file, str):
        f_fixed = file.replace("D:/UnityProjects/Mini Verse", MINI_VERSE).replace(
            "D:\\UnityProjects\\Mini Verse", MINI_VERSE
        )
        if f_fixed.endswith(".py") and "r" in mode and f_fixed.startswith(MINI_VERSE):
            with _orig_open(f_fixed, mode, *args, **kwargs) as fh:
                return _PatchedFileProxy(_patch_source(fh.read()))
        if f_fixed.startswith(MINI_VERSE) and ("w" in mode or "a" in mode):
            f_fixed = os.path.join(TMP_DIR, os.path.basename(f_fixed))
        file = f_fixed
    return _orig_open(file, mode, *args, **kwargs)


builtins.open = patched_open
sys.path.insert(0, os.path.join(MINI_VERSE, "ArtSource/Blender/characters"))
bpy.ops.export_scene.fbx = lambda *a, **kw: {"FINISHED"}
bpy.ops.wm.save_as_mainfile = lambda *a, **kw: {"FINISHED"}


# ============================================================================== Builders
def build_podium_scene(name="Stage_Podium"):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.name = name
    p = os.path.join(MINI_VERSE, "ArtSource/Blender/build_mortal_realm_podium.py")
    prev_bake = os.environ.get("MM_NO_BAKE")
    prev_exp = os.environ.get("MM_NO_EXPORT")
    os.environ["MM_NO_BAKE"] = "1"
    os.environ["MM_NO_EXPORT"] = "1"
    try:
        exec(compile(read_patched(p), p, "exec"), {"__file__": p, "__name__": "__main__"})
    finally:
        if prev_bake is None:
            os.environ.pop("MM_NO_BAKE", None)
        else:
            os.environ["MM_NO_BAKE"] = prev_bake
        if prev_exp is None:
            os.environ.pop("MM_NO_EXPORT", None)
        else:
            os.environ["MM_NO_EXPORT"] = prev_exp
    return bpy.context.scene


def build_duel_arena_scene(name="Stage_Arena"):
    p = os.path.join(MINI_VERSE, "ArtSource/Blender/build_duel_arena.py")
    # build_duel_arena creates a clean factory scene inside build()
    exec(compile(read_patched(p), p, "exec"), {"__file__": p, "__name__": "__main__", "MM_PREVIEW_ONLY": True})
    sc = bpy.context.scene
    sc.name = name
    return sc


def _tint_box_materials(tier: str):
    fallback_palette = {
        "Olympus": {"Surface": (0.94, 0.92, 0.87), "Trim": (0.96, 0.72, 0.14), "Inner": (1.0, 0.86, 0.36), "Card": (0.28, 0.56, 0.96)},
        "Royal": {"Surface": (0.48, 0.25, 0.84), "Trim": (0.96, 0.74, 0.16), "Inner": (0.96, 0.78, 0.30), "Card": (0.28, 0.56, 0.96)},
        "Crystal": {"Surface": (0.66, 0.92, 0.99), "Trim": (0.94, 0.96, 1.0), "Inner": (0.66, 0.96, 1.0), "Card": (0.28, 0.56, 0.96)},
    }
    cols = fallback_palette.get(tier, fallback_palette["Royal"])
    for slot, col in cols.items():
        mat = bpy.data.materials.get(f"RB_{tier}_{slot}")
        if not mat or not mat.use_nodes:
            continue
        p = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if not p:
            continue
        p.inputs["Base Color"].default_value = (*col, 1.0)
        p.inputs["Roughness"].default_value = 0.35 if slot == "Trim" else 0.48
        p.inputs["Metallic"].default_value = 0.38 if slot == "Trim" else 0.0
        if "Emission Color" in p.inputs and "Emission Strength" in p.inputs:
            p.inputs["Emission Color"].default_value = (*col, 1.0)
            p.inputs["Emission Strength"].default_value = 0.45 if slot == "Inner" else 0.0


def build_reward_boxes_into(target_scene, tiers=("Olympus", "Royal")):
    p = os.path.join(MINI_VERSE, "ArtSource/Blender/build_reward_boxes.py")
    exec(
        compile(read_patched(p), p, "exec"),
        {
            "__file__": p,
            "__name__": "__main__",
            "BUILD_ONLY": list(tiers),
            "DO_BAKE": False,
            "DO_EXPORT": False,
            "DO_ICONS": False,
        },
    )
    out = {}
    for tier in tiers:
        _tint_box_materials(tier)
        rig = bpy.data.objects.get("RewardBox_" + tier)
        if rig:
            out[tier] = rig
            objs = [rig] + list(rig.children_recursive)
            for o in objs:
                if o.name not in target_scene.objects:
                    target_scene.collection.objects.link(o)
            if rig.animation_data:
                for tr in rig.animation_data.nla_tracks:
                    tr.mute = True
                rig.animation_data.action = None
            if rig.pose:
                for pb in rig.pose.bones:
                    pb.location = Vector((0, 0, 0))
                    pb.rotation_mode = "XYZ"
                    pb.rotation_euler = Euler((0, 0, 0), "XYZ")
    return out


def spawn_character(
    target_scene,
    char_id: str,
    location=(0, 0, 0),
    rot_z_deg=0.0,
    scale=0.33,
    action_name="Idle",
    action_frame=6.0,
    keep_hips_z=False,
    pose_tweaks=None,
):
    """Build character via official Mini-Verse build_<char_id>.py, ground feet solidly, and link into target_scene."""
    script_path = os.path.join(MINI_VERSE, "ArtSource/Blender/characters", f"build_{char_id}.py")
    g = {"__file__": script_path}
    exec(compile(read_patched(script_path), script_path, "exec"), g)
    if "FINISH" in g and hasattr(g.get("m"), "finish"):
        m_obj = g["m"]
        ch_obj = m_obj.ch
        res = m_obj.finish(**g["FINISH"], export=False)
    else:
        ch_obj = g["ch"]
        res = g["lib"]["finish_character"](
            ch_obj,
            g["J"],
            g.get("STYLE", "mini"),
            g.get("FOLDER", char_id.capitalize()),
            base=g.get("BASE"),
            organic_budget=g.get("BUDGET", 260),
            attack=g["kit"]["attack_bow"](),
            export=False,
        )
    rig = res[0] if isinstance(res, tuple) else res
    for o in ch_obj.root.children_recursive:
        if o.type == "MESH" and hasattr(o.data, "use_auto_smooth"):
            o.data.use_auto_smooth = True

    if rig.animation_data:
        for tr in rig.animation_data.nla_tracks:
            tr.mute = True
        act = next((tr.strips[0].action for tr in rig.animation_data.nla_tracks if tr.name == action_name and tr.strips), None)
        if act:
            rig.animation_data.action = act

    scn_ch = ch_obj.scene
    if bpy.context.window:
        bpy.context.window.scene = scn_ch
    scn_ch.frame_set(int(round(action_frame)))

    pose_rot = {}
    pose_loc = {}
    if rig.pose:
        for pb in rig.pose.bones:
            pose_rot[pb.name] = pb.matrix_basis.to_quaternion()
            pose_loc[pb.name] = pb.location.copy() if keep_hips_z or pb.name not in ("Hips", "Root") else Vector((0, 0, 0))
    if rig.animation_data:
        rig.animation_data.action = None
    if rig.pose:
        for pb in rig.pose.bones:
            pb.rotation_mode = "QUATERNION"
            pb.rotation_quaternion = pose_rot[pb.name]
            pb.location = pose_loc[pb.name]

    if pose_tweaks and rig.pose:
        for bname, deg_xyz in pose_tweaks.items():
            pb = rig.pose.bones.get(bname)
            if pb:
                pb.rotation_mode = "XYZ"
                pb.rotation_euler = Euler(tuple(math.radians(a) for a in deg_xyz), "XYZ")

    root = ch_obj.root
    for o in [root] + list(root.children_recursive):
        if o.name not in target_scene.objects:
            target_scene.collection.objects.link(o)

    root.location = Vector(location)
    root.rotation_euler = (0.0, 0.0, math.radians(rot_z_deg))
    root.scale = (scale, scale, scale)
    return root, rig


# ============================================================================== Lighting & Camera
def setup_world_and_lights(
    sc,
    sky_top=(0.06, 0.36, 0.80),
    sky_horizon=(0.24, 0.72, 0.98),
    sun_energy=2.3,
    sun_color=(1.0, 0.95, 0.86),
    sun_rot_deg=(48, 16, 28),
    fill_loc=(-4.0, -9.5, 5.2),
    fill_energy=95.0,
    rim_loc=(4.5, 7.5, 6.2),
    rim_energy=80.0,
    rim_color=(0.72, 0.90, 1.0),
):
    for o in list(sc.objects):
        if o.type == "LIGHT" or o.name in ("BoxCam", "ArenaPreviewCam"):
            sc.collection.objects.unlink(o)

    r = sc.render
    r.engine = "BLENDER_EEVEE"
    r.use_freestyle = False
    r.film_transparent = False
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGB"
    sc.eevee.use_gtao = True
    sc.eevee.gtao_distance = 0.7
    sc.eevee.gtao_factor = 0.65
    sc.eevee.use_bloom = False
    sc.eevee.taa_render_samples = 48
    try:
        sc.view_settings.view_transform = "Standard"
        sc.view_settings.look = "Medium Contrast"
    except Exception:
        sc.view_settings.view_transform = "Standard"

    if sc.world is None:
        sc.world = bpy.data.worlds.new("StageSky")
    w = sc.world
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    tex = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    bg = nt.nodes.new("ShaderNodeBackground")
    out = nt.nodes.new("ShaderNodeOutputWorld")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (*sky_horizon, 1.0)
    ramp.color_ramp.elements[1].position = 0.42
    ramp.color_ramp.elements[1].color = (*sky_top, 1.0)
    bg.inputs[1].default_value = 0.72
    nt.links.new(tex.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    sun_d = bpy.data.lights.new("StageSun", "SUN")
    sun_d.energy = sun_energy
    sun_d.color = sun_color
    sun_d.angle = math.radians(10)
    sun = bpy.data.objects.new("StageSun", sun_d)
    sun.rotation_euler = tuple(math.radians(a) for a in sun_rot_deg)
    sc.collection.objects.link(sun)

    fill_d = bpy.data.lights.new("StageFill", "AREA")
    fill_d.energy = fill_energy
    fill_d.color = (0.85, 0.94, 1.0)
    fill_d.size = 12.0
    fill = bpy.data.objects.new("StageFill", fill_d)
    fill.location = Vector(fill_loc)
    fill.rotation_euler = (Vector((0, 0, 2.0)) - fill.location).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(fill)

    rim_d = bpy.data.lights.new("StageRim", "AREA")
    rim_d.energy = rim_energy
    rim_d.color = rim_color
    rim_d.size = 8.0
    rim = bpy.data.objects.new("StageRim", rim_d)
    rim.location = Vector(rim_loc)
    rim.rotation_euler = (Vector((0, 0, 2.0)) - rim.location).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(rim)


def set_camera(sc, loc, target, lens=38, width=960, height=510):
    cd = bpy.data.cameras.new("ShotCam")
    cd.lens = lens
    cd.clip_start = 0.2
    cd.clip_end = 250.0
    cam = bpy.data.objects.new("ShotCam", cd)
    sc.collection.objects.link(cam)
    cam.location = Vector(loc)
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.camera = cam
    sc.render.resolution_x = width
    sc.render.resolution_y = height
    sc.render.resolution_percentage = 100


def render_shot(sc, filename):
    sc.render.filepath = os.path.join(OUT_DIR, filename)
    if bpy.context.window:
        bpy.context.window.scene = sc
    bpy.ops.render.render(write_still=True, scene=sc.name)
    print(f"[banner] Rendered {filename}")


# ============================================================================== Stage 1: Podium Shots
# Note: Podium faces -Y! Camera sits at -Y looking +Y -> Sun at rot_z +25/+45 shines from front-left!
def render_podium_group(only_shots=None):
    shots = {
        "banner_age_of_myths.png",
        "banner_united_pantheons.png",
        "creator_beginner_decks.png",
        "creator_champions.png",
    }
    if only_shots and not (shots & only_shots):
        return

    sc = build_podium_scene("Stage_Podium")
    anchors = {o.name: o.matrix_world.translation.copy() for o in sc.objects if o.name.startswith("Anchor_")}
    p_hero = anchors.get("Anchor_Hero", Vector((0.0, 1.62, 5.66)))
    p_m0 = anchors.get("Anchor_Mini0", Vector((-2.03, 0.72, 4.07)))
    p_m1 = anchors.get("Anchor_Mini1", Vector((2.03, 0.72, 4.07)))
    p_m2 = anchors.get("Anchor_Mini2", Vector((-2.05, -1.0, 1.91)))
    p_m3 = anchors.get("Anchor_Mini3", Vector((0.0, -1.0, 1.91)))
    p_m4 = anchors.get("Anchor_Mini4", Vector((2.05, -1.0, 1.91)))

    if not only_shots or "banner_age_of_myths.png" in only_shots:
        sc1 = sc.copy()
        setup_world_and_lights(sc1, sun_rot_deg=(48, 12, 32), fill_loc=(4.5, -10.0, 5.0), rim_loc=(-3.5, 7.5, 6.2))
        boxes = build_reward_boxes_into(sc1, ("Olympus",))
        spawn_character(sc1, "athena", p_hero, rot_z_deg=-4, scale=0.33, action_name="Idle", action_frame=6)
        spawn_character(sc1, "murugan", p_m0, rot_z_deg=14, scale=0.31, action_name="Idle", action_frame=10)
        spawn_character(sc1, "hercules", p_m1, rot_z_deg=-14, scale=0.31, action_name="Idle", action_frame=6, pose_tweaks={"Arm.L": (0, 20, -32), "Arm.R": (0, -20, 32)})
        spawn_character(sc1, "atalanta", p_m2, rot_z_deg=16, scale=0.31, action_name="Idle", action_frame=6)
        spawn_character(sc1, "agni", p_m4, rot_z_deg=-16, scale=0.31, action_name="Attack", action_frame=10)
        if "Olympus" in boxes:
            bx = boxes["Olympus"]
            bx.location = p_m3 + Vector((0.0, -0.05, 0.02))
            bx.rotation_euler = (0, 0, math.radians(-22))
            bx.scale = (0.76, 0.76, 0.76)
        set_camera(sc1, loc=(-0.75, -13.2, 5.45), target=(0.0, 0.45, 4.48), lens=33, width=960, height=510)
        render_shot(sc1, "banner_age_of_myths.png")

    if not only_shots or "banner_united_pantheons.png" in only_shots:
        sc2 = sc.copy()
        setup_world_and_lights(sc2, sky_top=(0.08, 0.40, 0.88), sky_horizon=(0.28, 0.78, 1.0), sun_rot_deg=(46, 10, -28), fill_loc=(-4.5, -10.5, 5.2), rim_loc=(3.5, 7.5, 6.5))
        boxes = build_reward_boxes_into(sc2, ("Olympus", "Royal"))
        spawn_character(sc2, "athena", p_hero, rot_z_deg=4, scale=0.33, action_name="Idle", action_frame=8)
        spawn_character(sc2, "ra", p_m0, rot_z_deg=14, scale=0.31, action_name="Attack", action_frame=9)
        spawn_character(sc2, "thor", p_m1, rot_z_deg=-14, scale=0.31, action_name="Attack", action_frame=10)
        spawn_character(sc2, "hercules", p_m3, rot_z_deg=0, scale=0.32, action_name="Idle", action_frame=6, pose_tweaks={"Arm.L": (0, 18, -34), "Arm.R": (0, -18, 34)})
        if "Olympus" in boxes:
            boxes["Olympus"].location = p_m2 + Vector((0.0, -0.05, 0.02))
            boxes["Olympus"].rotation_euler = (0, 0, math.radians(22))
            boxes["Olympus"].scale = (0.80, 0.80, 0.80)
        if "Royal" in boxes:
            boxes["Royal"].location = p_m4 + Vector((0.0, -0.05, 0.02))
            boxes["Royal"].rotation_euler = (0, 0, math.radians(-24))
            boxes["Royal"].scale = (0.78, 0.78, 0.78)
        set_camera(sc2, loc=(0.8, -13.3, 5.5), target=(0.0, 0.45, 4.48), lens=33, width=960, height=510)
        render_shot(sc2, "banner_united_pantheons.png")

    if not only_shots or "creator_beginner_decks.png" in only_shots:
        sc3 = sc.copy()
        setup_world_and_lights(sc3, sun_rot_deg=(48, 12, 26), fill_loc=(4.0, -10.5, 5.0))
        spawn_character(sc3, "artemis", p_hero, rot_z_deg=0, scale=0.33, action_name="Idle", action_frame=6)
        spawn_character(sc3, "heimdall", p_m0, rot_z_deg=12, scale=0.31, action_name="Idle", action_frame=6)
        spawn_character(sc3, "odin", p_m1, rot_z_deg=-12, scale=0.31, action_name="Idle", action_frame=8)
        spawn_character(sc3, "atalanta", p_m2, rot_z_deg=16, scale=0.31, action_name="Attack", action_frame=10)
        spawn_character(sc3, "achilles", p_m3, rot_z_deg=-4, scale=0.32, action_name="Idle", action_frame=6)
        spawn_character(sc3, "loki", p_m4, rot_z_deg=-16, scale=0.31, action_name="Attack", action_frame=11)
        set_camera(sc3, loc=(-0.5, -13.2, 5.45), target=(0.0, 0.45, 4.42), lens=32, width=640, height=360)
        render_shot(sc3, "creator_beginner_decks.png")

    if not only_shots or "creator_champions.png" in only_shots:
        sc4 = sc.copy()
        setup_world_and_lights(
            sc4,
            sky_top=(0.18, 0.12, 0.50),
            sky_horizon=(0.48, 0.32, 0.84),
            sun_energy=2.1,
            sun_color=(1.0, 0.92, 0.78),
            sun_rot_deg=(48, 14, -30),
            fill_loc=(-4.5, -10.5, 5.2),
            fill_energy=110.0,
            rim_color=(1.0, 0.82, 0.38),
            rim_energy=110.0,
        )
        spawn_character(sc4, "athena", p_hero, rot_z_deg=0, scale=0.34, action_name="Idle", action_frame=8)
        spawn_character(sc4, "ares", p_m0, rot_z_deg=14, scale=0.32, action_name="Attack", action_frame=11)
        spawn_character(sc4, "murugan", p_m1, rot_z_deg=-14, scale=0.32, action_name="Idle", action_frame=10)
        spawn_character(sc4, "artemis", p_m2, rot_z_deg=16, scale=0.32, action_name="Attack", action_frame=11)
        spawn_character(sc4, "yama", p_m3, rot_z_deg=0, scale=0.32, action_name="Attack", action_frame=10)
        spawn_character(sc4, "empusa", p_m4, rot_z_deg=-16, scale=0.32, action_name="Idle", action_frame=10)
        set_camera(sc4, loc=(0.55, -13.3, 5.5), target=(0.0, 0.45, 4.46), lens=32, width=640, height=360)
        render_shot(sc4, "creator_champions.png")


# ============================================================================== Stage 2: Duel Arena Shots
# Note: DuelArena camera looks from +Y toward -Y (temple/waterfall). Heroes facing camera use rot_z ~ 180 deg,
# and front key sun comes from +Y (sun_rot_deg ~ (48, -14, 152)) with front fill at +Y!
def render_arena_group(only_shots=None):
    shots = {
        "banner_balance_update.png",
        "banner_season_one.png",
        "creator_featured_guide.png",
        "creator_top_league.png",
        "creator_comebacks.png",
    }
    if only_shots and not (shots & only_shots):
        return

    sc = build_duel_arena_scene("Stage_Arena")

    if not only_shots or "banner_balance_update.png" in only_shots:
        sc1 = sc.copy()
        setup_world_and_lights(sc1, sun_rot_deg=(48, -14, 152), fill_loc=(3.5, 7.5, 5.2), fill_energy=115.0, rim_loc=(-4.0, -7.0, 6.0))
        spawn_character(sc1, "ares", (-1.15, -0.8, 0.0), rot_z_deg=148, scale=0.34, action_name="Attack", action_frame=11)
        spawn_character(sc1, "hercules", (1.15, -0.65, 0.0), rot_z_deg=-148, scale=0.34, action_name="Victory", action_frame=10)
        spawn_character(sc1, "loki", (0.0, 0.75, 0.0), rot_z_deg=178, scale=0.32, action_name="Attack", action_frame=11)
        set_camera(sc1, loc=(-0.95, 6.7, 2.95), target=(0.0, -0.9, 1.15), lens=38, width=960, height=510)
        render_shot(sc1, "banner_balance_update.png")

    if not only_shots or "banner_season_one.png" in only_shots:
        sc2 = sc.copy()
        setup_world_and_lights(sc2, sun_rot_deg=(46, -12, 205), fill_loc=(-3.5, 7.5, 5.2), fill_energy=115.0, rim_loc=(4.0, -7.0, 6.0))
        spawn_character(sc2, "skadi", (-1.5, -1.2, 0.0), rot_z_deg=155, scale=0.34, action_name="Attack", action_frame=12)
        spawn_character(sc2, "agni", (0.0, -0.4, 0.0), rot_z_deg=176, scale=0.34, action_name="Attack", action_frame=10)
        spawn_character(sc2, "artemis", (1.55, -1.1, 0.0), rot_z_deg=-155, scale=0.34, action_name="Attack", action_frame=11)
        set_camera(sc2, loc=(1.15, 6.9, 3.0), target=(-0.05, -1.0, 1.15), lens=38, width=960, height=510)
        render_shot(sc2, "banner_season_one.png")

    if not only_shots or "creator_featured_guide.png" in only_shots:
        sc3 = sc.copy()
        setup_world_and_lights(sc3, sun_rot_deg=(46, -14, 155), fill_loc=(3.8, 7.5, 5.2), fill_energy=115.0, rim_loc=(-4.0, -7.0, 6.0))
        spawn_character(sc3, "athena", (-0.35, -1.0, 0.0), rot_z_deg=170, scale=0.35, action_name="Idle", action_frame=6)
        spawn_character(sc3, "hercules", (1.35, -0.1, 0.0), rot_z_deg=-148, scale=0.34, action_name="Victory", action_frame=10)
        spawn_character(sc3, "artemis", (-1.65, 0.15, 0.0), rot_z_deg=148, scale=0.33, action_name="Attack", action_frame=11)
        set_camera(sc3, loc=(2.2, 7.1, 3.3), target=(-0.15, -0.9, 1.15), lens=36, width=640, height=360)
        render_shot(sc3, "creator_featured_guide.png")

    if not only_shots or "creator_top_league.png" in only_shots:
        sc4 = sc.copy()
        setup_world_and_lights(sc4, sun_rot_deg=(46, -12, 165), fill_loc=(3.0, 8.0, 5.2), fill_energy=115.0, rim_loc=(-3.5, -7.0, 6.0))
        spawn_character(sc4, "thor", (-1.05, 0.15, 0.0), rot_z_deg=142, scale=0.35, action_name="Attack", action_frame=11)
        spawn_character(sc4, "murugan", (-2.0, -1.35, 0.0), rot_z_deg=164, scale=0.33, action_name="Idle", action_frame=10)
        spawn_character(sc4, "ra", (1.1, 0.15, 0.0), rot_z_deg=-140, scale=0.35, action_name="Attack", action_frame=11)
        spawn_character(sc4, "sekhmet", (2.05, -1.3, 0.0), rot_z_deg=-162, scale=0.33, action_name="Attack", action_frame=11)
        set_camera(sc4, loc=(0.2, 7.4, 3.2), target=(0.0, -0.9, 1.15), lens=36, width=640, height=360)
        render_shot(sc4, "creator_top_league.png")

    if not only_shots or "creator_comebacks.png" in only_shots:
        sc5 = sc.copy()
        setup_world_and_lights(sc5, sky_top=(0.12, 0.28, 0.68), sky_horizon=(0.32, 0.68, 0.94), sun_rot_deg=(48, -14, 200), fill_loc=(-3.5, 7.5, 5.2), fill_energy=120.0, rim_loc=(4.0, -7.0, 6.0))
        boxes = build_reward_boxes_into(sc5, ("Crystal",))
        spawn_character(sc5, "surtr", (0.65, -0.9, 0.0), rot_z_deg=-152, scale=0.36, action_name="Victory", action_frame=10)
        spawn_character(sc5, "skadi", (-1.15, -0.2, 0.0), rot_z_deg=145, scale=0.33, action_name="Attack", action_frame=11)
        spawn_character(sc5, "hades", (-0.15, -2.0, 0.0), rot_z_deg=178, scale=0.33, action_name="Attack", action_frame=11)
        if "Crystal" in boxes:
            bx = boxes["Crystal"]
            bx.location = (1.85, -0.2, 0.0)
            bx.rotation_euler = (0, 0, math.radians(150))
            bx.scale = (0.76, 0.76, 0.76)
        set_camera(sc5, loc=(-2.1, 6.6, 2.85), target=(0.15, -1.05, 1.15), lens=38, width=640, height=360)
        render_shot(sc5, "creator_comebacks.png")


def main():
    only = set(os.environ.get("MM_BANNER_ONLY", "").split(",")) - {""}
    render_podium_group(only or None)
    render_arena_group(only or None)


if __name__ == "__main__":
    main()
