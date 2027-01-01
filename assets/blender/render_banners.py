#!/usr/bin/env python3
"""
Art-directed promotional banner, creator thumbnail, and 3-tap Myth Box renderer
for Mini Myths Community using authentic Mini-Verse 3D scenes, characters,
projectiles, and animation rigs in Blender 4.0 EEVEE.

Output -> assets/raw/*.png (then run `node assets/optimize.mjs`).
Never modifies /home/antigravity/kiru-studio/Mini-Verse.
"""

import builtins
import io
import math
import os
import random
import shutil
import subprocess
import sys

import bpy
from mathutils import Euler, Matrix, Vector

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(REPO_ROOT, "assets", "raw")
MV_ROOT = "/home/antigravity/kiru-studio/Mini-Verse"
CHARS_DIR = os.path.join(MV_ROOT, "ArtSource", "Blender", "characters")
TMP_FONT = "/tmp/LilitaOne-Regular.ttf"
WOFF2_FONT = os.path.join(
    REPO_ROOT,
    "node_modules",
    ".pnpm",
    "@fontsource+lilita-one@6.0.0",
    "node_modules",
    "@fontsource",
    "lilita-one",
    "files",
    "lilita-one-latin-400-normal.woff2",
)

os.makedirs(OUT_DIR, exist_ok=True)
sys.path.insert(0, os.path.join(MV_ROOT, "ArtSource", "Blender"))
sys.path.insert(0, CHARS_DIR)

# ---------------------------------------------------------------------------
# Blender 4.0 compatibility & strictly read-only Mini-Verse path redirection
# ---------------------------------------------------------------------------
if not hasattr(bpy.types.Mesh, "set_sharp_from_angle"):
    def _set_sharp_from_angle(self, angle=0.523599):
        self.use_auto_smooth = True
        self.auto_smooth_angle = angle
    bpy.types.Mesh.set_sharp_from_angle = _set_sharp_from_angle

if not os.path.exists(TMP_FONT) and os.path.exists(WOFF2_FONT):
    tmp_woff2 = "/tmp/lilita-one-latin-400-normal.woff2"
    shutil.copy2(WOFF2_FONT, tmp_woff2)
    subprocess.run(["woff2_decompress", tmp_woff2], check=False)
    decoded = "/tmp/lilita-one-latin-400-normal.ttf"
    if os.path.exists(decoded):
        shutil.move(decoded, TMP_FONT)

_ORIG_OPEN = builtins.open


def _redirect_path(p, is_write=False):
    if not isinstance(p, str):
        return p
    if "LilitaOne-Regular.ttf" in p and os.path.exists(TMP_FONT):
        return TMP_FONT
    p2 = p.replace("D:/UnityProjects/Mini Verse", MV_ROOT).replace(
        "D:\\UnityProjects\\Mini Verse", MV_ROOT
    )
    if is_write and p2.startswith(MV_ROOT):
        return os.path.join("/tmp", "mm_miniverse_write_" + os.path.basename(p2))
    if p2.startswith(os.path.join(MV_ROOT, "tmp")):
        return os.path.join("/tmp", "mm_miniverse_" + os.path.basename(p2))
    return p2


def _safe_open(file, mode="r", *args, **kwargs):
    is_write = isinstance(mode, str) and any(ch in mode for ch in ("w", "a", "x", "+"))
    target = _redirect_path(file, is_write=is_write)
    if is_write:
        os.makedirs(os.path.dirname(target) or "/tmp", exist_ok=True)
    elif (
        isinstance(target, str)
        and target.startswith(MV_ROOT)
        and target.endswith(".py")
        and "b" not in str(mode)
    ):
        with _ORIG_OPEN(target, "r", encoding="utf-8") as fh:
            return io.StringIO(_patch_src(fh.read()))
    return _ORIG_OPEN(target, mode, *args, **kwargs)


builtins.open = _safe_open


def _patch_src(src):
    return (
        src.replace("D:/UnityProjects/Mini Verse", MV_ROOT)
        .replace("D:\\UnityProjects\\Mini Verse", MV_ROOT)
        .replace("LilitaOne-Regular.ttf", TMP_FONT)
        .replace('OUT = PROJECT + "/Assets/MiniMyths/Art/Rewards/Boxes"', 'OUT = "/tmp/mm_boxes"')
        .replace('ICONS = PROJECT + "/Assets/MiniMyths/Art/UI/Results"', 'ICONS = "/tmp/mm_boxes_icons"')
        .replace('BLEND = PROJECT + "/ArtSource/Blender/MiniMyths_RewardBoxes.blend"', 'BLEND = "/tmp/mm_boxes.blend"')
        .replace('TMP = PROJECT + "/tmp"', 'TMP = "/tmp/mm_boxes_tmp"')
        .replace('scn.cycles.device = "GPU"', 'scn.cycles.device = "CPU"; scn.cycles.use_denoising = False')
        .replace("scn.cycles.samples = 16", "scn.cycles.samples = 16; scn.cycles.use_denoising = False")
        .replace("island_margin=0.002", "island_margin=0.025")
        .replace("margin=0.008", "margin=0.028")
        .replace("margin = 4", "margin = 3")
        .replace("margin=4", "margin=3")
        .replace(
            "make_actions(*a, charge=charge, cheer=cheer, **k)",
            'make_actions(*a, charge=charge, cheer=cheer, **{kk: vv for kk, vv in k.items() if kk != "cheer"})',
        )
        .replace(
            'scn = bpy.data.scenes.get("MM_RewardBoxes")\n    if scn is None:\n        scn = bpy.data.scenes.new("MM_RewardBoxes")',
            "scn = bpy.context.scene",
        )
        .replace("DO_EXPORT = True", "DO_EXPORT = False")
        .replace("DO_BAKE = True", "DO_BAKE = False")
        .replace("EXPORT = True", "EXPORT = False")
        .replace("export=True", "export=False")
    )


def exec_mv(rel_path, extra_globals=None, run_as_main=False):
    full = os.path.join(MV_ROOT, rel_path)
    src = _patch_src(_ORIG_OPEN(full, encoding="utf-8").read())
    g = {
        "__file__": full,
        "__name__": "__main__" if run_as_main else "mv_mod",
        "LOG_PATH": "/tmp/mm_mv.log",
        "SHOT_DIR": "/tmp/mm_shots",
        "MM_PREVIEW_ONLY": True,
    }
    if extra_globals:
        g.update(extra_globals)
    exec(compile(src, full, "exec"), g)
    return g


# ---------------------------------------------------------------------------
# EEVEE & Visual Polish Helpers
# ---------------------------------------------------------------------------
def configure_render(scene, width, height, samples=24, transparent=False, bloom=0.045):
    if bpy.context.window:
        bpy.context.window.scene = scene
    scene.render.engine = "BLENDER_EEVEE"
    if hasattr(scene, "cycles"):
        scene.cycles.use_denoising = False
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = transparent
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA" if transparent else "RGB"

    ee = scene.eevee
    ee.taa_render_samples = min(samples, 24)
    ee.use_gtao = True
    ee.gtao_distance = 0.85
    ee.gtao_factor = 0.90
    ee.use_soft_shadows = True
    ee.shadow_cube_size = "1024"
    ee.shadow_cascade_size = "2048"
    ee.use_bloom = bloom > 0.0
    if bloom > 0.0:
        ee.bloom_threshold = 1.95
        ee.bloom_intensity = min(bloom, 0.055)
        ee.bloom_radius = 4.2
        ee.bloom_knee = 0.45

    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = -0.22 if transparent else -0.35
    scene.view_settings.gamma = 1.0


def set_sky_world(scene, bot_col, mid_col, top_col, strength=1.0):
    w = scene.world or bpy.data.worlds.new("MM_PromoSky")
    scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = strength * 0.58
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position = 0.02
    cr.elements[0].color = (*bot_col, 1.0)
    cr.elements[1].position = 0.52
    cr.elements[1].color = (*top_col, 1.0)
    e_mid = cr.elements.new(0.20)
    e_mid.color = (*mid_col, 1.0)
    nt.links.new(tc.outputs["Generated"], sep.inputs[0])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def ensure_auto_smooth():
    for me in bpy.data.meshes:
        if hasattr(me, "use_auto_smooth"):
            me.use_auto_smooth = True


def clear_lights_and_cams(scene):
    for o in list(scene.objects):
        if o.type in ("LIGHT", "CAMERA"):
            bpy.data.objects.remove(o, do_unlink=True)


def add_cam(scene, pos, target, lens_mm=36.0, dof_dist=None, fstop=3.4):
    cd = bpy.data.cameras.new("PromoCam")
    cd.lens = lens_mm
    cd.sensor_width = 36.0
    cd.clip_start = 0.05
    cd.clip_end = 250.0
    if dof_dist is not None:
        cd.dof.use_dof = True
        cd.dof.focus_distance = dof_dist
        cd.dof.aperture_fstop = fstop
    cam = bpy.data.objects.new("PromoCam", cd)
    cam.location = Vector(pos)
    cam.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam


def add_sun(scene, name, azim_deg, elev_deg, energy, color=(1.0, 0.96, 0.88), angle_deg=7.0):
    ld = bpy.data.lights.new(name, "SUN")
    ld.energy = energy
    ld.color = color
    ld.angle = math.radians(angle_deg)
    az = math.radians(azim_deg)
    el = math.radians(elev_deg)
    d = Vector((math.cos(el) * math.sin(az), math.cos(el) * math.cos(az), -math.sin(el)))
    lo = bpy.data.objects.new(name, ld)
    lo.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(lo)
    return lo


def add_area(scene, name, pos, target, energy, color, size=3.5):
    ld = bpy.data.lights.new(name, "AREA")
    ld.energy = energy
    ld.color = color
    ld.size = size
    lo = bpy.data.objects.new(name, ld)
    lo.location = Vector(pos)
    lo.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(lo)
    return lo


def add_point(scene, name, pos, energy, color, radius=0.4):
    ld = bpy.data.lights.new(name, "POINT")
    ld.energy = energy
    ld.color = color
    ld.shadow_soft_size = radius
    lo = bpy.data.objects.new(name, ld)
    lo.location = Vector(pos)
    scene.collection.objects.link(lo)
    return lo


# ---------------------------------------------------------------------------
# Character & Prop Builders + Direct FCurve Posing
# ---------------------------------------------------------------------------
def build_character(char_id):
    p = os.path.join(CHARS_DIR, f"build_{char_id}.py")
    src = _patch_src(_ORIG_OPEN(p, encoding="utf-8").read())
    g = {"__file__": p, "__name__": "__main__"}
    exec(compile(src, p, "exec"), g)
    if "FINISH" in g and hasattr(g.get("m"), "finish"):
        rig = g["m"].finish(**g["FINISH"])
    else:
        rig, _ = g["lib"]["finish_character"](
            g["ch"],
            g["J"],
            g.get("STYLE", "mini"),
            g.get("FOLDER", char_id.capitalize()),
            base=g.get("BASE", {}),
            organic_budget=g.get("BUDGET", 10**9),
            export=False,
            attack=g["kit"]["attack_bow"](),
        )
    rig["mm_char"] = char_id
    return rig


def hide_rig(rig, hide=True):
    rig.hide_render = hide
    for c in rig.children_recursive:
        c.hide_render = hide


def remove_all_characters_and_fx():
    names = []
    for o in list(bpy.data.objects):
        if o.get("mm_proj_template"):
            continue
        if o.get("mm_char") or o.get("mm_fx_inst"):
            names.append(o.name)
            for c in o.children_recursive:
                names.append(c.name)
    for nm in dict.fromkeys(names):
        obj = bpy.data.objects.get(nm)
        if obj is not None:
            bpy.data.objects.remove(obj, do_unlink=True)


def apply_clip_pose(rig, clip_name, frame):
    ad = rig.animation_data
    if not ad:
        return
    for pb in rig.pose.bones:
        pb.location = (0.0, 0.0, 0.0)
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)
    tr = next((t for t in ad.nla_tracks if t.name == clip_name), None)
    if tr is None and ad.nla_tracks:
        tr = ad.nla_tracks[0]
    if tr and tr.strips:
        act = tr.strips[0].action
        for fc in act.fcurves:
            dp = fc.data_path
            if not dp.startswith('pose.bones["'):
                continue
            bname = dp.split('["', 1)[1].split('"]', 1)[0]
            prop = dp.rsplit(".", 1)[-1]
            pb = rig.pose.bones.get(bname)
            if pb is None:
                continue
            val = fc.evaluate(frame)
            if prop == "rotation_quaternion":
                pb.rotation_quaternion[fc.array_index] = val
            elif prop == "rotation_euler":
                pb.rotation_euler[fc.array_index] = val
            elif prop == "location":
                pb.location[fc.array_index] = val
            elif prop == "scale":
                pb.scale[fc.array_index] = val
    ad.action = None
    for t in ad.nla_tracks:
        t.mute = True


def tweak_head(rig, yaw_deg=0.0, pitch_deg=0.0, roll_deg=0.0):
    pb = rig.pose.bones.get("Head")
    if pb is None:
        return
    q = Euler((math.radians(pitch_deg), math.radians(roll_deg), math.radians(yaw_deg)), "XYZ").to_quaternion()
    pb.rotation_quaternion = pb.rotation_quaternion @ q


def raycast_z(scene, x, y, start_z=120.0):
    deps = bpy.context.evaluated_depsgraph_get()
    ok, loc, _, _, obj, _ = scene.ray_cast(deps, Vector((x, y, start_z)), Vector((0.0, 0.0, -1.0)))
    if ok and obj and not obj.get("mm_char"):
        return loc.z
    return 0.0


def ground_rig_to_z(rig, floor_z):
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    skip = ("Spear", "Vel", "Bow", "Staff", "Sword", "Trident", "Shield", "Boulder", "Caduceus", "Axe", "Lance")
    feet_z = []
    all_z = []
    for c in rig.children_recursive:
        if c.type != "MESH" or not c.data.vertices:
            continue
        c_eval = c.evaluated_get(deps)
        zs = [(c_eval.matrix_world @ v.co).z for v in c_eval.data.vertices]
        if not zs:
            continue
        mz = min(zs)
        all_z.append(mz)
        if not any(s in c.name for s in skip):
            feet_z.append(mz)
    low = min(feet_z) if feet_z else (min(all_z) if all_z else floor_z)
    rig.location.z += floor_z - low


def place_hero(
    scene,
    char_id,
    x,
    y,
    face_xy,
    scale=0.33,
    clip="Idle",
    frame=1,
    z_override=None,
    z_offset=0.0,
    yaw_offset=0.0,
    head_yaw=0.0,
    head_pitch=0.0,
    ground=True,
):
    rig = build_character(char_id)
    for obj in [rig] + list(rig.children_recursive):
        if obj.name not in scene.collection.objects:
            scene.collection.objects.link(obj)
        obj.hide_render = False
        obj.hide_viewport = False
    floor_z = z_override if z_override is not None else raycast_z(scene, x, y)
    rig.location = Vector((x, y, floor_z))
    rig.scale = Vector((scale, scale, scale))
    yaw = math.atan2(face_xy[1] - y, face_xy[0] - x) + math.pi / 2.0 + math.radians(yaw_offset)
    rig.rotation_euler = (0.0, 0.0, yaw)
    apply_clip_pose(rig, clip, frame)
    if head_yaw or head_pitch:
        tweak_head(rig, yaw_deg=head_yaw, pitch_deg=head_pitch)
    if ground:
        ground_rig_to_z(rig, floor_z)
    rig.location.z += z_offset
    return rig


def spawn_projectiles():
    """Build Mini-Verse's native projectiles cleanly and keep reusable templates."""
    created_helpers = []
    if "Cyclops_Boulder" not in bpy.data.objects:
        created_helpers.append(build_character("cyclops"))
    if "Shango_Axe" not in bpy.data.objects:
        created_helpers.append(build_character("shango"))
    for r in created_helpers:
        hide_rig(r, True)
    p = os.path.join(CHARS_DIR, "build_mini_projectiles.py")
    src = _patch_src(_ORIG_OPEN(p, encoding="utf-8").read())
    g = {"__file__": p, "__name__": "__main__"}
    exec(compile(src, p, "exec"), g)
    groups = g.get("groups", {})
    for name, obj in groups.items():
        obj["mm_proj_template"] = True
        obj.hide_render = True
        for s in obj.material_slots:
            if s.material and s.material.use_nodes:
                mat_copy = s.material.copy()
                mat_copy.name = f"ProjMat_{name}_{s.material.name}"
                s.material = mat_copy
                bsdf = next((n for n in mat_copy.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
                if bsdf:
                    bc = tuple(bsdf.inputs["Base Color"].default_value)
                    if "Emission Color" in bsdf.inputs:
                        bsdf.inputs["Emission Color"].default_value = bc
                        bsdf.inputs["Emission Strength"].default_value = 2.4 if "Bolt" in name or "Fire" in name or "Sun" in name or "Flame" in name else 1.6
    proj_root = bpy.data.objects.get("Projectiles")
    if proj_root:
        proj_root["mm_proj_template"] = True
        proj_root.hide_render = True
    for r in created_helpers:
        r.hide_render = True
        for c in list(r.children_recursive):
            c.hide_render = True
            c["mm_proj_template"] = True
        r["mm_proj_template"] = True
    return groups


def put_fx(templates, name, loc, target_xy=None, scale=0.42, tilt_deg=0.0):
    src = templates.get(name)
    if src is None:
        return None
    dup = src.copy()
    dup.data = src.data.copy()
    dup.parent = None
    dup["mm_proj_template"] = False
    dup["mm_fx_inst"] = True
    dup.hide_render = False
    dup.location = Vector(loc)
    dup.scale = Vector((scale, scale, scale))
    yaw = 0.0
    if target_xy is not None:
        yaw = math.atan2(target_xy[1] - loc[1], target_xy[0] - loc[0]) + math.pi / 2.0
    dup.rotation_euler = (math.radians(tilt_deg), 0.0, yaw)
    bpy.context.scene.collection.objects.link(dup)
    return dup


def build_box_asset(tier, clip_name="Idle", frame=1.0, loc=(0, 0, 0), rot_deg=(0, 0, 0), scale=0.45, tex=512):
    target_scene = bpy.context.scene
    g = exec_mv(
        "ArtSource/Blender/build_reward_boxes.py",
        {
            "BUILD_ONLY": [tier],
            "DO_BAKE": True,
            "DO_EXPORT": False,
            "DO_ICONS": False,
            "TEX": tex,
        },
    )
    rigs = g.get("rigs", {})
    for t_name, r_obj in list(rigs.items()):
        if t_name != tier and r_obj is not None:
            for c in list(r_obj.children_recursive):
                bpy.data.objects.remove(c, do_unlink=True)
            bpy.data.objects.remove(r_obj, do_unlink=True)
    rig = rigs.get(tier) or g["build"](tier)
    for obj in [rig] + list(rig.children_recursive):
        if obj.name not in target_scene.collection.objects:
            target_scene.collection.objects.link(obj)
    if bpy.context.window:
        bpy.context.window.scene = target_scene
    pose_box_rig(rig, clip_name, frame, loc, rot_deg, scale)
    return rig


def pose_box_rig(rig, clip_name="Idle", frame=1.0, loc=(0, 0, 0), rot_deg=(0, 0, 0), scale=0.45):
    rig["mm_fx_inst"] = True
    rig.location = Vector(loc)
    rig.scale = Vector((scale, scale, scale))
    rig.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    apply_clip_pose(rig, clip_name, frame)
    glow = 3.2 if "Open" in clip_name else (1.35 if "Tap2" in clip_name else (0.65 if "Tap1" in clip_name else 0.15))
    for child in rig.children_recursive:
        for slot in child.material_slots:
            m = slot.material
            if m and m.use_nodes and ("Inner" in m.name or "Rim" in m.name):
                bsdf = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
                if bsdf and "Emission Color" in bsdf.inputs:
                    bsdf.inputs["Emission Color"].default_value = (1.0, 0.80, 0.25, 1.0)
                    bsdf.inputs["Emission Strength"].default_value = glow


# ---------------------------------------------------------------------------
# World Loader 1: Trophy Road Worlds (Bronze, Silver/Duat, Gold/Kailasam, Diamond/Asgard, Platinum/Olympus)
# ---------------------------------------------------------------------------
def build_trophy_road_world():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    os.environ["MM_NO_EXPORT"] = "1"
    os.environ["MM_SHOTS"] = ""
    scn_g = exec_mv("ArtSource/Blender/build_trophy_road_scenery.py", run_as_main=True)
    # Build summit palace, steps, plateau and Olympus clouds too
    scn_g["preview"](bpy.context.scene, [])
    bpy.context.view_layer.update()
    return scn_g


def render_trophy_road_shots(only):
    tr_shots = {
        "banner_age_of_myths",
        "banner_united_pantheons",
        "banner_season_one",
        "banner_victory",
        "creator_beginner_decks",
        "creator_top_league",
        "creator_champions",
        "creator_comebacks",
    }
    if only and not (only & tr_shots):
        return

    scn_g = build_trophy_road_world()
    sc = bpy.context.scene
    ROAD = scn_g["ROAD"]
    fx_templates = spawn_projectiles()

    # Open a spacious marble plaza right in front of Summit Palace on Plateau (y = 50.83..57.67)
    palace = bpy.data.objects.get("Palace")
    plateau = bpy.data.objects.get("Plateau")
    if palace is not None:
        palace.location.y += 2.35
    pz = 45.02

    # 1. banner_age_of_myths.png — Olympus Summit Colonnade Arrival!
    if not only or "banner_age_of_myths" in only:
        remove_all_characters_and_fx()
        clear_lights_and_cams(sc)
        set_sky_world(sc, (0.98, 0.72, 0.45), (0.34, 0.60, 0.96), (0.08, 0.25, 0.68), strength=1.0)
        cam_p = (0.0, 46.95, pz + 1.24)
        tgt = (0.0, 52.30, pz + 1.22)
        place_hero(sc, "athena", 0.0, 51.90, cam_p[:2], scale=0.36, clip="Victory", frame=8, z_override=pz, yaw_offset=8, head_pitch=-4)
        place_hero(sc, "thor", -1.28, 51.55, (cam_p[0] + 0.3, cam_p[1]), scale=0.34, clip="Victory", frame=12, z_override=pz, yaw_offset=-20, head_yaw=12)
        place_hero(sc, "agni", 1.28, 51.55, (cam_p[0] - 0.3, cam_p[1]), scale=0.34, clip="Attack", frame=11, z_override=pz, yaw_offset=20, head_yaw=-12)
        put_fx(fx_templates, "Proj_Lightning", (-0.82, 51.05, pz + 1.30), target_xy=cam_p[:2], scale=0.34, tilt_deg=12)
        add_cam(sc, cam_p, tgt, lens_mm=31.0, dof_dist=5.0, fstop=3.4)
        add_sun(sc, "KeySun", 36, 34, 2.35, (1.0, 0.90, 0.72), angle_deg=9)
        add_area(sc, "RimHero", (0.0, 53.2, pz + 4.4), (0.0, 51.6, pz + 1.2), 110.0, (1.0, 0.78, 0.42), size=4.5)
        ensure_auto_smooth()
        configure_render(sc, 960, 510, samples=24, bloom=0.05)
        sc.render.filepath = os.path.join(OUT_DIR, "banner_age_of_myths.png")
        bpy.ops.render.render(write_still=True)

    # 2. banner_united_pantheons.png — Four Pantheons Rally on Olympus Approach Steps!
    if not only or "banner_united_pantheons" in only:
        remove_all_characters_and_fx()
        s94, s95, s96, s97 = ROAD[94], ROAD[95], ROAD[96], ROAD[97]
        build_box_asset("Olympus", "Idle", 1, loc=(float(s94[0]) - 0.28, float(s94[2]) - 0.22, float(s94[1]) - 0.02), rot_deg=(0, 0, -18), scale=0.32)
        build_box_asset("Gift", "Idle", 1, loc=(float(s95[0]) + 0.16, float(s95[2]) - 0.26, float(s95[1]) - 0.02), rot_deg=(0, 0, 16), scale=0.28)
        clear_lights_and_cams(sc)
        set_sky_world(sc, (1.0, 0.62, 0.38), (0.38, 0.56, 0.96), (0.14, 0.22, 0.64), strength=1.02)
        cam_p = (0.28, 41.80, 44.32)
        tgt = (0.28, 48.00, 44.45)
        place_hero(sc, "athena", float(s96[0]), float(s96[2]), cam_p[:2], scale=0.35, clip="Victory", frame=8, z_override=float(s96[1]), head_pitch=-4)
        place_hero(sc, "murugan", float(s97[0]) + 0.08, float(s97[2]), cam_p[:2], scale=0.34, clip="Victory", frame=8, z_override=float(s97[1]))
        place_hero(sc, "thor", float(s95[0]) + 0.12, float(s95[2]) + 0.12, cam_p[:2], scale=0.34, clip="Idle", frame=6, z_override=float(s95[1]), yaw_offset=-12)
        place_hero(sc, "ra", float(s94[0]) - 0.16, float(s94[2]) + 0.10, cam_p[:2], scale=0.34, clip="Attack", frame=11, z_override=float(s94[1]))
        put_fx(fx_templates, "Proj_SunFire", (float(s94[0]) - 0.38, float(s94[2]) - 0.35, float(s94[1]) + 1.05), target_xy=cam_p[:2], scale=0.34)
        put_fx(fx_templates, "Proj_Lightning", (float(s95[0]) - 0.18, float(s95[2]) - 0.35, float(s95[1]) + 1.08), target_xy=cam_p[:2], scale=0.34)
        add_cam(sc, cam_p, tgt, lens_mm=28.0, dof_dist=5.5, fstop=3.8)
        add_sun(sc, "KeySun", -34, 30, 2.35, (1.0, 0.88, 0.70), angle_deg=8)
        add_area(sc, "WarmRim", (0.35, 50.8, 47.6), tgt, 115.0, (1.0, 0.70, 0.35), size=4.8)
        ensure_auto_smooth()
        configure_render(sc, 960, 510, samples=24, bloom=0.05)
        sc.render.filepath = os.path.join(OUT_DIR, "banner_united_pantheons.png")
        bpy.ops.render.render(write_still=True)

    # 3. banner_season_one.png — Kailasam Snow Sanctuary: Creator Spotlight & Strategy
    if not only or "banner_season_one" in only:
        remove_all_characters_and_fx()
        clear_lights_and_cams(sc)
        set_sky_world(sc, (0.95, 0.82, 0.76), (0.48, 0.78, 0.98), (0.14, 0.42, 0.84), strength=1.0)
        s49, s50, s51 = ROAD[49], ROAD[50], ROAD[51]
        cam_p = (-0.25, 19.95, 23.16)
        tgt = (0.0, 25.00, 23.45)
        place_hero(sc, "murugan", float(s50[0]), float(s50[2]), cam_p[:2], scale=0.35, clip="Victory", frame=8, z_override=float(s50[1]), head_pitch=-4)
        place_hero(sc, "arjuna", float(s49[0]) - 0.14, float(s49[2]), cam_p[:2], scale=0.34, clip="Attack", frame=12, z_override=float(s49[1]))
        place_hero(sc, "skadi", float(s51[0]) + 0.14, float(s51[2]), cam_p[:2], scale=0.34, clip="Attack", frame=12, z_override=float(s51[1]))
        put_fx(fx_templates, "Proj_LightArrow", (float(s49[0]) - 0.45, float(s49[2]) - 0.50, float(s49[1]) + 0.95), target_xy=cam_p[:2], scale=0.38)
        put_fx(fx_templates, "Proj_IceArrow", (float(s51[0]) + 0.45, float(s51[2]) - 0.50, float(s51[1]) + 1.00), target_xy=cam_p[:2], scale=0.38)
        add_cam(sc, cam_p, tgt, lens_mm=29.5, dof_dist=4.9, fstop=3.4)
        add_sun(sc, "SunK", 42, 34, 2.25, (1.0, 0.92, 0.84), angle_deg=7)
        add_area(sc, "RimK", (0.5, 27.5, 26.5), tgt, 100.0, (0.95, 0.82, 1.0), size=4.0)
        ensure_auto_smooth()
        configure_render(sc, 960, 510, samples=24, bloom=0.05)
        sc.render.filepath = os.path.join(OUT_DIR, "banner_season_one.png")
        bpy.ops.render.render(write_still=True)

    # 4. banner_asgard_victory.png — Diamond Asgard Aurora Victory
    if not only or "banner_asgard_victory" in only:
        remove_all_characters_and_fx()
        clear_lights_and_cams(sc)
        set_sky_world(sc, (0.28, 0.86, 0.72), (0.14, 0.40, 0.72), (0.06, 0.12, 0.34), strength=1.0)
        s69, s70, s71 = ROAD[69], ROAD[70], ROAD[71]
        cam_p = (0.20, 29.85, 32.32)
        tgt = (0.0, 35.00, 32.48)
        place_hero(sc, "valkyrie", float(s70[0]), float(s70[2]), cam_p[:2], scale=0.35, clip="Victory", frame=8, z_override=float(s70[1]), head_pitch=-5)
        place_hero(sc, "thor", float(s69[0]) + 0.10, float(s69[2]), cam_p[:2], scale=0.34, clip="Victory", frame=10, z_override=float(s69[1]), yaw_offset=-14)
        place_hero(sc, "odin", float(s71[0]) - 0.12, float(s71[2]), cam_p[:2], scale=0.34, clip="Idle", frame=4, z_override=float(s71[1]), yaw_offset=20)
        put_fx(fx_templates, "Proj_Lightning", (float(s69[0]) + 0.38, float(s69[2]) - 0.45, float(s69[1]) + 1.15), target_xy=cam_p[:2], scale=0.38, tilt_deg=14)
        add_cam(sc, cam_p, tgt, lens_mm=29.0, dof_dist=5.0, fstop=3.4)
        add_sun(sc, "SunA", -40, 32, 2.20, (0.88, 0.96, 1.0), angle_deg=10)
        add_area(sc, "AuroraRim", (0.0, 37.5, 35.6), tgt, 115.0, (0.35, 0.95, 0.85), size=4.2)
        ensure_auto_smooth()
        configure_render(sc, 960, 510, samples=24, bloom=0.05)
        sc.render.filepath = os.path.join(OUT_DIR, "banner_asgard_victory.png")
        bpy.ops.render.render(write_still=True)

    # 5. creator_beginner_decks.png (16:9 tight squad — Bronze Mortal Realm morning!)
    if not only or "creator_beginner_decks" in only:
        remove_all_characters_and_fx()
        clear_lights_and_cams(sc)
        set_sky_world(sc, (0.76, 0.92, 0.98), (0.38, 0.72, 0.96), (0.14, 0.44, 0.88), strength=1.0)
        s9, s10, s11 = ROAD[9], ROAD[10], ROAD[11]
        cam_p = (-0.15, 0.05, 5.20)
        tgt = (0.0, 5.00, 5.45)
        place_hero(sc, "cyclops", float(s10[0]), float(s10[2]), cam_p[:2], scale=0.35, clip="Idle", frame=1, z_override=float(s10[1]))
        place_hero(sc, "asclepius", float(s9[0]) - 0.16, float(s9[2]), cam_p[:2], scale=0.35, clip="Victory", frame=10, z_override=float(s9[1]), yaw_offset=10)
        place_hero(sc, "atalanta", float(s11[0]) + 0.18, float(s11[2]), cam_p[:2], scale=0.35, clip="Attack", frame=12, z_override=float(s11[1]), yaw_offset=-18)
        put_fx(fx_templates, "Proj_HealLight", (float(s9[0]) - 0.42, float(s9[2]) - 0.45, float(s9[1]) + 0.95), scale=0.36)
        add_cam(sc, cam_p, tgt, lens_mm=30.0, dof_dist=4.8, fstop=3.4)
        add_sun(sc, "SunB", 38, 44, 2.35, (1.0, 0.95, 0.84), angle_deg=6)
        add_area(sc, "RimB", (0.0, 7.2, 8.0), tgt, 85.0, (0.78, 0.96, 1.0), size=3.8)
        ensure_auto_smooth()
        configure_render(sc, 960, 540, samples=24, bloom=0.04)
        sc.render.filepath = os.path.join(OUT_DIR, "creator_beginner_decks.png")
        bpy.ops.render.render(write_still=True)

    # 6. creator_top_league.png (Climbing Trophy Road Steps -> Golden Olympus Summit!)
    if not only or "creator_top_league" in only:
        remove_all_characters_and_fx()
        clear_lights_and_cams(sc)
        set_sky_world(sc, (0.98, 0.78, 0.52), (0.36, 0.64, 0.96), (0.10, 0.30, 0.74), strength=1.02)
        s89, s90, s91 = ROAD[89], ROAD[90], ROAD[91]
        cam_p = (0.45, 40.35, 41.95)
        tgt = (0.10, 45.80, 42.60)
        place_hero(sc, "valkyrie", float(s89[0]) - 0.14, float(s89[2]), cam_p[:2], scale=0.35, clip="Victory", frame=8, z_override=float(s89[1]), yaw_offset=-10)
        place_hero(sc, "lancelot", float(s90[0]), float(s90[2]), cam_p[:2], scale=0.34, clip="Run", frame=5, z_override=float(s90[1]), yaw_offset=-12)
        place_hero(sc, "shango", float(s91[0]) + 0.16, float(s91[2]), cam_p[:2], scale=0.34, clip="Attack", frame=11, z_override=float(s91[1]))
        add_cam(sc, cam_p, tgt, lens_mm=28.5, dof_dist=5.0, fstop=3.8)
        add_sun(sc, "SunT", -35, 36, 2.35, (1.0, 0.92, 0.78), angle_deg=7)
        add_area(sc, "RimT", (0.0, 49.0, 45.2), tgt, 110.0, (1.0, 0.80, 0.38), size=4.2)
        ensure_auto_smooth()
        configure_render(sc, 960, 540, samples=24, bloom=0.05)
        sc.render.filepath = os.path.join(OUT_DIR, "creator_top_league.png")
        bpy.ops.render.render(write_still=True)

    # 7. creator_comebacks.png (Dramatic Duat Sunset Desert Showdown!)
    if not only or "creator_comebacks" in only:
        remove_all_characters_and_fx()
        clear_lights_and_cams(sc)
        set_sky_world(sc, (1.0, 0.50, 0.24), (0.64, 0.26, 0.52), (0.12, 0.12, 0.36), strength=1.0)
        s29, s30, s31 = ROAD[29], ROAD[30], ROAD[31]
        cam_p = (0.0, 10.10, 14.14)
        tgt = (0.0, 15.00, 14.42)
        place_hero(sc, "ra", float(s29[0]) + 0.14, float(s29[2]), cam_p[:2], scale=0.35, clip="Attack", frame=11, z_override=float(s29[1]), yaw_offset=-26, head_yaw=-10)
        place_hero(sc, "hades", float(s31[0]) - 0.14, float(s31[2]), cam_p[:2], scale=0.35, clip="Attack", frame=11, z_override=float(s31[1]), yaw_offset=26, head_yaw=10)
        place_hero(sc, "sekhmet", float(s30[0]), float(s30[2]), cam_p[:2], scale=0.34, clip="Attack", frame=11, z_override=float(s30[1]))
        put_fx(fx_templates, "Proj_SunFire", (-0.55, 14.35, 14.30), target_xy=(0.8, 14.8), scale=0.36)
        put_fx(fx_templates, "Proj_GhostFlame", (0.55, 14.75, 14.60), target_xy=(-0.8, 14.6), scale=0.36)
        add_cam(sc, cam_p, tgt, lens_mm=29.5, dof_dist=4.8, fstop=3.2)
        add_sun(sc, "SunD", -48, 22, 2.25, (1.0, 0.74, 0.42), angle_deg=9)
        add_point(sc, "ClashFire", (-0.45, 14.30, 14.30), 22.0, (1.0, 0.52, 0.15), 0.3)
        add_point(sc, "ClashGhost", (0.45, 14.70, 14.60), 22.0, (0.28, 0.82, 1.0), 0.3)
        ensure_auto_smooth()
        configure_render(sc, 960, 540, samples=24, bloom=0.055)
        sc.render.filepath = os.path.join(OUT_DIR, "creator_comebacks.png")
        bpy.ops.render.render(write_still=True)

    # 8. creator_champions.png (Close-up Royal Champions Quartet in Open Olympus Courtyard!)
    if not only or "creator_champions" in only:
        remove_all_characters_and_fx()
        clear_lights_and_cams(sc)
        set_sky_world(sc, (0.98, 0.82, 0.58), (0.34, 0.62, 0.96), (0.12, 0.26, 0.68), strength=1.02)
        cam_p = (0.0, 46.70, pz + 1.26)
        tgt = (0.0, 51.80, pz + 1.25)
        place_hero(sc, "athena", -0.56, 51.45, cam_p[:2], scale=0.35, clip="Victory", frame=8, z_override=pz, yaw_offset=-12)
        place_hero(sc, "lancelot", 0.58, 51.55, cam_p[:2], scale=0.33, clip="Victory", frame=6, z_override=pz, yaw_offset=16)
        place_hero(sc, "thor", -1.62, 51.90, cam_p[:2], scale=0.34, clip="Victory", frame=10, z_override=pz, yaw_offset=-12)
        place_hero(sc, "murugan", 1.65, 51.95, cam_p[:2], scale=0.34, clip="Victory", frame=8, z_override=pz)
        add_cam(sc, cam_p, tgt, lens_mm=30.5, dof_dist=5.0, fstop=3.4)
        add_sun(sc, "SunC", 32, 34, 2.35, (1.0, 0.92, 0.78), angle_deg=7)
        add_area(sc, "RimC", (0.0, 53.3, pz + 3.8), tgt, 110.0, (1.0, 0.78, 0.34), size=4.0)
        ensure_auto_smooth()
        configure_render(sc, 960, 540, samples=24, bloom=0.05)
        sc.render.filepath = os.path.join(OUT_DIR, "creator_champions.png")
        bpy.ops.render.render(write_still=True)


# ---------------------------------------------------------------------------
# World Loader 2: Duel Arena (Balance Clash & Featured Guide Close-up)
# ---------------------------------------------------------------------------
def build_duel_arena_world():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    arena_g = exec_mv("ArtSource/Blender/build_duel_arena.py", {"MM_PREVIEW_ONLY": True}, run_as_main=True)
    bpy.context.view_layer.update()
    return arena_g


def render_duel_arena_shots(only):
    arena_shots = {"banner_balance_update", "creator_featured_guide"}
    if only and not (only & arena_shots):
        return

    build_duel_arena_world()
    sc = bpy.context.scene
    board_z = raycast_z(sc, 0.0, 0.0)
    fx_templates = spawn_projectiles()

    # 9. banner_balance_update.png — Intense Arena Charge Clash (Surtr vs Lancelot + Hercules!)
    if not only or "banner_balance_update" in only:
        remove_all_characters_and_fx()
        clear_lights_and_cams(sc)
        set_sky_world(sc, (0.96, 0.74, 0.56), (0.34, 0.66, 0.96), (0.12, 0.34, 0.78), strength=1.0)
        cam_p = (-0.75, 5.45, board_z + 1.48)
        tgt = (0.05, -0.25, board_z + 1.24)
        place_hero(sc, "surtr", 1.32, 0.25, cam_p[:2], scale=0.35, clip="Attack", frame=11, z_override=raycast_z(sc, 1.32, 0.25), yaw_offset=32, head_yaw=-14)
        place_hero(sc, "lancelot", -1.30, 0.26, cam_p[:2], scale=0.35, clip="Victory", frame=6, z_override=raycast_z(sc, -1.30, 0.26), yaw_offset=-28, head_yaw=14)
        place_hero(sc, "hercules", 0.12, -1.05, cam_p[:2], scale=0.34, clip="Victory", frame=10, z_override=raycast_z(sc, 0.12, -1.05))
        put_fx(fx_templates, "Proj_FireBall", (0.28, 0.55, board_z + 1.22), target_xy=(-1.1, 0.30), scale=0.36)
        put_fx(fx_templates, "Proj_Lightning", (-0.25, 0.60, board_z + 1.24), target_xy=(1.1, 0.28), scale=0.36)
        add_cam(sc, cam_p, tgt, lens_mm=31.0, dof_dist=5.4, fstop=3.4)
        add_sun(sc, "SunBA", 145, 36, 2.35, (1.0, 0.92, 0.80), angle_deg=7)
        add_area(sc, "RimBA", (0.0, -3.2, board_z + 3.4), tgt, 115.0, (1.0, 0.78, 0.42), size=4.2)
        add_point(sc, "Spark", (0.0, 0.55, board_z + 1.20), 22.0, (1.0, 0.65, 0.25), 0.35)
        ensure_auto_smooth()
        configure_render(sc, 960, 510, samples=24, bloom=0.05)
        sc.render.filepath = os.path.join(OUT_DIR, "banner_balance_update.png")
        bpy.ops.render.render(write_still=True)

    # 10. creator_featured_guide.png — Crisp Tight Hero Trio in Bright Sunlit Arena!
    if not only or "creator_featured_guide" in only:
        remove_all_characters_and_fx()
        clear_lights_and_cams(sc)
        set_sky_world(sc, (0.72, 0.92, 1.0), (0.34, 0.72, 0.98), (0.12, 0.44, 0.88), strength=1.0)
        cam_p = (-0.10, 5.45, board_z + 1.48)
        tgt = (0.0, 0.15, board_z + 1.36)
        place_hero(sc, "athena", 0.0, 0.42, cam_p[:2], scale=0.36, clip="Idle", frame=8, z_override=raycast_z(sc, 0.0, 0.42), yaw_offset=8, head_yaw=-4, head_pitch=-4)
        place_hero(sc, "hercules", 1.42, 0.12, cam_p[:2], scale=0.35, clip="Victory", frame=10, z_override=raycast_z(sc, 1.42, 0.12), yaw_offset=12)
        place_hero(sc, "atalanta", -1.44, 0.12, cam_p[:2], scale=0.35, clip="Attack", frame=12, z_override=raycast_z(sc, -1.44, 0.12), yaw_offset=-14)
        add_cam(sc, cam_p, tgt, lens_mm=30.5, dof_dist=5.0, fstop=3.4)
        add_sun(sc, "SunFG", 150, 42, 2.35, (1.0, 0.96, 0.88), angle_deg=6)
        add_area(sc, "RimFG", (0.2, -2.5, board_z + 3.2), tgt, 105.0, (0.72, 0.94, 1.0), size=4.0)
        ensure_auto_smooth()
        configure_render(sc, 960, 540, samples=24, bloom=0.04)
        sc.render.filepath = os.path.join(OUT_DIR, "creator_featured_guide.png")
        bpy.ops.render.render(write_still=True)


# ---------------------------------------------------------------------------
# Olympus Myth Box: Tight Framing + 3-Tap Interactive State Renders
# ---------------------------------------------------------------------------
def render_box_states(only):
    box_shots = {
        "box_olympus",
        "box_olympus_tap1",
        "box_olympus_tap2",
        "box_olympus_open",
        "reward_myth_box",
    }
    if only and not (only & box_shots):
        return

    specs = [
        ("box_olympus.png", "Idle", 1.0, (0.0, 0.0, 1.05), (0, 0, -26), -4.45),
        ("box_olympus_tap1.png", "Tap1", 5.5, (0.0, 0.0, 1.02), (0, -8, -18), -4.55),
        ("box_olympus_tap2.png", "Tap2", 6.5, (0.0, 0.0, 1.02), (0, 9, -30), -4.60),
        ("box_olympus_open.png", "OpenIdle", 12.0, (0.0, 0.0, 1.12), (0, 0, -22), -5.15),
    ]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    rig = build_box_asset("Olympus", "Idle", 1.0, loc=(0, 0, 0), rot_deg=(0, 0, -26), scale=1.0, tex=1024)
    for fname, clip, frame, target, rot, cam_y in specs:
        stem = fname[:-4]
        if only and stem not in only and not (fname == "box_olympus.png" and "reward_myth_box" in only):
            continue
        pose_box_rig(rig, clip, frame, loc=(0, 0, 0), rot_deg=rot, scale=1.0)
        clear_lights_and_cams(sc)
        set_sky_world(sc, (0.65, 0.82, 1.0), (0.65, 0.82, 1.0), (0.85, 0.92, 1.0), strength=0.80)
        add_cam(sc, (0.0, cam_y, 2.38), target, lens_mm=46.0)
        add_sun(sc, "KeyBox", 28, 42, 2.25, (1.0, 0.95, 0.86), angle_deg=10)
        add_area(sc, "FillBox", (-2.6, -2.5, 2.8), target, 65.0, (0.72, 0.90, 1.0), size=3.0)
        add_area(sc, "RimBox", (0.5, 2.8, 3.6), target, 95.0, (1.0, 0.82, 0.36), size=3.2)
        if "Open" in clip or "Tap2" in clip:
            add_point(sc, "InnerGlow", (0.0, -0.1, 1.25), 36.0 if "Open" in clip else 12.0, (1.0, 0.78, 0.24), 0.25)
        ensure_auto_smooth()
        configure_render(sc, 512, 512, samples=24, transparent=True, bloom=0.055)
        out_path = os.path.join(OUT_DIR, fname)
        sc.render.filepath = out_path
        bpy.ops.render.render(write_still=True)
        if fname == "box_olympus.png":
            shutil.copy2(out_path, os.path.join(OUT_DIR, "reward_myth_box.png"))


def main():
    argv = sys.argv
    only = set()
    if "--" in argv:
        args = argv[argv.index("--") + 1 :]
        only = {a.removesuffix(".png") for a in args if a}
    if os.environ.get("MM_ONLY"):
        only |= {a.strip().removesuffix(".png") for a in os.environ["MM_ONLY"].split(",") if a.strip()}

    render_trophy_road_shots(only)
    render_duel_arena_shots(only)
    render_box_states(only)
    print("render_banners.py complete!")


if __name__ == "__main__":
    main()
