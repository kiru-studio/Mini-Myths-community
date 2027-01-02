#!/usr/bin/env python3
"""
Mini Myths Community — Rework Art Direction & Asset Renderer (Blender 4.0 EEVEE)
Produces:
1. Three softly-blurred 3D environmental plates (Divine Archives, Creator's Agora, Olympian Arena)
2. Three transparent 3D dimensional section crests
3. Re-art-directed storytelling promotional banners & creator thumbnails (zero pedestal clones)
4. Card-free multi-tier Mystery Box animation states (Wooden, Stone, Royal, Crystal, Olympus, Gift)
5. Transparent 3D Bundle/Emblem reward objects + Freestyle Patch-Note stat icons

Reads Mini-Verse source scripts strictly read-only. Never writes inside Mini-Verse.
"""

import math
import os
import shutil
import sys
import tempfile

import bpy
import numpy as np
from mathutils import Euler, Vector

THIS_DIR = os.path.dirname(os.path.abspath(__file__))
if THIS_DIR not in sys.path:
    sys.path.insert(0, THIS_DIR)

import render_banners as rb  # reuses strict read-only MV patch & helpers

OUT_DIR = rb.OUT_DIR


def configure_scene_rgb_world(sc, bot_col, mid_col, top_col, exposure=-0.30):
    rb.set_sky_world(sc, bot_col, mid_col, top_col, strength=1.0)
    sc.view_settings.exposure = exposure


def box_blur_2d(a, r, axis):
    pad = [(0, 0)] * a.ndim
    pad[axis] = (r + 1, r)
    p = np.pad(a, pad, mode="edge")
    c = np.cumsum(p, axis=axis)
    n = a.shape[axis]
    hi = np.take(c, range(2 * r + 1, 2 * r + 1 + n), axis=axis)
    lo = np.take(c, range(0, n), axis=axis)
    return (hi - lo) / (2 * r + 1)


def blur_png_in_place(path, radius=14, passes=3):
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
    rgb = px[:, :, :3]
    for _ in range(passes):
        rgb = box_blur_2d(rgb, radius, 0)
        rgb = box_blur_2d(rgb, radius, 1)
    px[:, :, :3] = np.clip(rgb, 0.0, 1.0)
    px[:, :, 3] = 1.0
    out = bpy.data.images.new("blurred_tmp", w, h, alpha=False)
    out.pixels[:] = px.ravel()
    out.filepath_raw = path
    out.file_format = "PNG"
    out.save()
    bpy.data.images.remove(img)
    bpy.data.images.remove(out)


def make_mat(name, col, rough=0.35, metal=0.0, emit_col=None, emit_strength=0.0, coat=0.4):
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    p.inputs["Base Color"].default_value = (*col, 1.0)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    if "Coat Weight" in p.inputs:
        p.inputs["Coat Weight"].default_value = coat
    if emit_col is not None and emit_strength > 0:
        p.inputs["Emission Color"].default_value = (*emit_col, 1.0)
        p.inputs["Emission Strength"].default_value = emit_strength
    return m


def add_prim(kind, name, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), mat=None, bevel=0.03, **kw):
    if kind == "cube":
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    elif kind == "cyl":
        bpy.ops.mesh.primitive_cylinder_add(location=loc, rotation=rot, **kw)
    elif kind == "sphere":
        bpy.ops.mesh.primitive_uv_sphere_add(location=loc, rotation=rot, **kw)
    elif kind == "cone":
        bpy.ops.mesh.primitive_cone_add(location=loc, rotation=rot, **kw)
    elif kind == "torus":
        bpy.ops.mesh.primitive_torus_add(location=loc, rotation=rot, **kw)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    if bevel > 0 and kind in ("cube", "cyl"):
        b = o.modifiers.new("Bevel", "BEVEL")
        b.width = bevel
        b.segments = 2
    for poly in o.data.polygons:
        poly.use_smooth = True
    if mat:
        o.data.materials.append(mat)
    return o


def set_eevee_transparent_studio(sc, res=(512, 512), freestyle=False, samples=24, bloom=0.04):
    rb.configure_render(sc, res[0], res[1], samples=samples, transparent=True, bloom=bloom)
    sc.view_settings.exposure = -0.18
    vl = sc.view_layers[0]
    sc.render.use_freestyle = freestyle
    vl.use_freestyle = freestyle
    if freestyle:
        sc.render.line_thickness_mode = "ABSOLUTE"
        sc.render.line_thickness = 2.6
        fs = vl.freestyle_settings
        ls = fs.linesets[0] if len(fs.linesets) else fs.linesets.new("Outline")
        if ls.linestyle is None:
            ls.linestyle = bpy.data.linestyles.new("OutlineStyle")
        ls.select_by_visibility = True
        ls.select_by_edge_types = True
        ls.select_silhouette = True
        ls.select_border = True
        ls.select_crease = False
        ls.linestyle.color = (0.09, 0.06, 0.16)
        ls.linestyle.thickness = 2.6


# ---------------------------------------------------------------------------
# 1. Environmental Blurred Backdrops (Divine Archives, Creator's Agora, Olympian Arena)
# ---------------------------------------------------------------------------
def render_environment_backdrops(only):
    names = {"env_bg_archives", "env_bg_agora", "env_bg_arena"}
    if only and not (only & names):
        return

    if not only or ("env_bg_archives" in only or "env_bg_agora" in only):
        rb.build_duel_arena_world()
        sc = bpy.context.scene
        board_z = rb.raycast_z(sc, 0.0, 0.0)

        if not only or "env_bg_archives" in only:
            rb.remove_all_characters_and_fx()
            rb.clear_lights_and_cams(sc)
            rb.set_sky_world(sc, (0.36, 0.16, 0.56), (0.20, 0.09, 0.40), (0.08, 0.04, 0.22), strength=0.9)
            cam_p = (2.1, 2.2, board_z + 1.1)
            tgt = (-2.4, -3.2, board_z + 1.9)
            rb.add_cam(sc, cam_p, tgt, lens_mm=28.0)
            rb.add_sun(sc, "ArchSun", -40, 26, 1.85, (0.95, 0.72, 1.0), angle_deg=12)
            rb.add_area(sc, "TorchAmber", (-1.8, -2.0, board_z + 2.2), tgt, 120.0, (1.0, 0.72, 0.34), size=3.5)
            rb.ensure_auto_smooth()
            rb.configure_render(sc, 640, 480, samples=16, transparent=False, bloom=0.05)
            out_p = os.path.join(OUT_DIR, "env_bg_archives.png")
            sc.render.filepath = out_p
            bpy.ops.render.render(write_still=True)
            blur_png_in_place(out_p, radius=14, passes=3)

        if not only or "env_bg_agora" in only:
            rb.remove_all_characters_and_fx()
            rb.clear_lights_and_cams(sc)
            rb.set_sky_world(sc, (0.20, 0.62, 0.52), (0.09, 0.44, 0.40), (0.04, 0.22, 0.24), strength=0.95)
            cam_p = (-2.3, 4.8, board_z + 2.4)
            tgt = (1.6, -2.0, board_z + 0.9)
            rb.add_cam(sc, cam_p, tgt, lens_mm=26.0)
            rb.add_sun(sc, "AgoraSun", 130, 38, 2.15, (1.0, 0.90, 0.64), angle_deg=10)
            rb.add_area(sc, "LanternGold", (0.5, 1.0, board_z + 3.0), tgt, 110.0, (0.95, 0.85, 0.42), size=4.0)
            rb.ensure_auto_smooth()
            rb.configure_render(sc, 640, 480, samples=16, transparent=False, bloom=0.04)
            out_p = os.path.join(OUT_DIR, "env_bg_agora.png")
            sc.render.filepath = out_p
            bpy.ops.render.render(write_still=True)
            blur_png_in_place(out_p, radius=14, passes=3)

    if not only or "env_bg_arena" in only:
        rb.build_trophy_road_world()
        sc = bpy.context.scene
        rb.remove_all_characters_and_fx()
        rb.clear_lights_and_cams(sc)
        palace = bpy.data.objects.get("Palace")
        if palace:
            palace.location.y += 1.6
        rb.set_sky_world(sc, (0.45, 0.72, 1.0), (0.14, 0.40, 0.84), (0.05, 0.16, 0.46), strength=1.0)
        cam_p = (-1.1, 46.2, 46.1)
        tgt = (0.3, 52.8, 47.0)
        rb.add_cam(sc, cam_p, tgt, lens_mm=28.0)
        rb.add_sun(sc, "ArenaSun", 32, 36, 2.30, (1.0, 0.94, 0.82), angle_deg=9)
        rb.add_area(sc, "ArenaRim", (0.0, 53.0, 49.5), tgt, 120.0, (1.0, 0.82, 0.40), size=5.0)
        rb.ensure_auto_smooth()
        rb.configure_render(sc, 640, 480, samples=16, transparent=False, bloom=0.045)
        out_p = os.path.join(OUT_DIR, "env_bg_arena.png")
        sc.render.filepath = out_p
        bpy.ops.render.render(write_still=True)
        blur_png_in_place(out_p, radius=14, passes=3)


# ---------------------------------------------------------------------------
# 2. Compact 3D Environmental Crests, Reward Objects & Stat Icons
# ---------------------------------------------------------------------------
def render_3d_props_and_icons(only):
    targets = {
        "crest_archives",
        "crest_agora",
        "crest_arena",
        "reward_bundle",
        "reward_emblem",
        "stat_damage",
        "stat_health",
        "stat_speed",
        "stat_range",
    }
    if only and not (only & targets):
        return

    def new_studio(res=(256, 256), freestyle=False, bg=(0.55, 0.72, 1.0)):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        sc = bpy.context.scene
        rb.set_sky_world(sc, bg, bg, (0.9, 0.94, 1.0), strength=0.85)
        rb.add_cam(sc, (0.25, -4.4, 1.35), (0, 0, 0.12), lens_mm=42.0)
        rb.add_sun(sc, "SunP", 35, 42, 2.4, (1.0, 0.96, 0.88), angle_deg=9)
        rb.add_area(sc, "FillP", (-2.6, -2.5, 2.0), (0, 0, 0.1), 58.0, (0.78, 0.90, 1.0), size=3.2)
        rb.add_area(sc, "RimP", (0.2, 3.0, 2.8), (0, 0, 0.1), 95.0, (1.0, 0.84, 0.45), size=3.0)
        set_eevee_transparent_studio(sc, res=res, freestyle=freestyle, samples=24, bloom=0.045)
        return sc

    # A. crest_archives.png — Arcane Parchment Scroll & Purple Crystal Seal
    if not only or "crest_archives" in only:
        sc = new_studio((320, 220), freestyle=True)
        rb.add_cam(sc, (0.12, -4.4, 1.10), (0, 0, 0.04), lens_mm=44.0)
        parch = make_mat("Parch", (0.97, 0.91, 0.77), rough=0.42, coat=0.2)
        gold = make_mat("Gold", (1.0, 0.76, 0.16), rough=0.20, metal=0.72)
        violet = make_mat("VioletRune", (0.62, 0.32, 1.0), rough=0.14, emit_col=(0.56, 0.28, 1.0), emit_strength=0.9)
        wax = make_mat("Wax", (0.86, 0.18, 0.38), rough=0.26)
        add_prim("cube", "Sheet", (0, 0.04, 0.06), (0.18, 0, 0), (1.58, 0.09, 0.96), parch, bevel=0.03)
        add_prim("cyl", "RollTop", (0, -0.04, 0.56), (0.18, math.pi / 2, 0), (1, 1, 1), gold, radius=0.15, depth=1.82, vertices=24, bevel=0.02)
        add_prim("cyl", "RollBot", (0, 0.06, -0.44), (0.18, math.pi / 2, 0), (1, 1, 1), gold, radius=0.15, depth=1.82, vertices=24, bevel=0.02)
        add_prim("cyl", "SealDisc", (0.42, -0.10, -0.16), (math.pi / 2 + 0.18, 0, 0), (1, 1, 1), wax, radius=0.24, depth=0.10, vertices=24, bevel=0.02)
        add_prim("cone", "GemL", (-1.10, 0.08, 0.20), (0.12, -0.22, 0), (0.20, 0.20, 0.56), violet, radius1=1.0, radius2=0.12, depth=1.0, vertices=6)
        add_prim("cone", "GemR", (1.10, 0.08, 0.14), (0.12, 0.22, 0), (0.17, 0.17, 0.46), violet, radius1=1.0, radius2=0.12, depth=1.0, vertices=6)
        sc.render.filepath = os.path.join(OUT_DIR, "crest_archives.png")
        bpy.ops.render.render(write_still=True)

    # B. crest_agora.png — Emerald Laurel Arch & Golden Play Prism (pointing Screen Right -> +X)
    if not only or "crest_agora" in only:
        sc = new_studio((320, 220), freestyle=True)
        rb.add_cam(sc, (0.0, -4.4, 1.05), (0, 0, 0.06), lens_mm=44.0)
        em = make_mat("Emerald", (0.14, 0.74, 0.48), rough=0.32, coat=0.5)
        gold = make_mat("Gold", (1.0, 0.76, 0.16), rough=0.20, metal=0.72)
        ruby = make_mat("PlayGlow", (1.0, 0.84, 0.22), rough=0.15, emit_col=(1.0, 0.74, 0.16), emit_strength=0.95)
        teal_stone = make_mat("TealWood", (0.08, 0.42, 0.36), rough=0.45)
        add_prim("cube", "Frame", (0, 0.06, 0.06), (0.10, 0, 0), (1.76, 0.16, 1.12), gold, bevel=0.05)
        add_prim("cube", "Board", (0, -0.02, 0.06), (0.10, 0, 0), (1.52, 0.12, 0.90), teal_stone, bevel=0.04)
        # 3-vertex cylinder extruded along Y and rotated +pi/2 around Y so vertex 0 points +X (Screen Right ▶)
        add_prim("cyl", "PlayTri", (-0.04, -0.14, 0.06), (math.pi / 2, math.pi / 2, 0.0), (0.42, 0.42, 0.16), ruby, radius=1.0, depth=1.0, vertices=3, bevel=0.03)
        for sign in (-1, 1):
            for k in range(3):
                add_prim("sphere", f"Leaf_{sign}_{k}", (sign * (1.04 - k * 0.04), -0.04, -0.22 + k * 0.26), (0, sign * 0.45, 0), (0.19, 0.08, 0.11), em, segments=16, ring_count=8)
        sc.render.filepath = os.path.join(OUT_DIR, "crest_agora.png")
        bpy.ops.render.render(write_still=True)

    # C. crest_arena.png — Olympian Trophy Chalice & Twin Ivory Columns
    if not only or "crest_arena" in only:
        sc = new_studio((320, 220), freestyle=True)
        rb.add_cam(sc, (0.0, -4.5, 1.08), (0, 0, 0.10), lens_mm=44.0)
        gold = make_mat("Gold", (1.0, 0.78, 0.16), rough=0.18, metal=0.78, emit_col=(1.0, 0.70, 0.12), emit_strength=0.15)
        marble = make_mat("Marble", (0.95, 0.92, 0.86), rough=0.35)
        cobalt = make_mat("Cobalt", (0.14, 0.44, 0.94), rough=0.25)
        add_prim("cyl", "CupBase", (0, 0, -0.45), (0, 0, 0), (1, 1, 1), marble, radius=0.56, depth=0.24, vertices=24, bevel=0.03)
        add_prim("cyl", "CupStem", (0, 0, -0.18), (0, 0, 0), (1, 1, 1), gold, radius=0.20, depth=0.36, vertices=20, bevel=0.02)
        add_prim("cone", "CupBowl", (0, 0, 0.26), (math.pi, 0, 0), (1, 1, 1), gold, radius1=0.64, radius2=0.26, depth=0.66, vertices=24)
        add_prim("sphere", "CupGem", (0, -0.48, 0.28), (0, 0, 0), (0.17, 0.10, 0.20), cobalt, segments=16, ring_count=10)
        for sign in (-1, 1):
            add_prim("cyl", f"Col_{sign}", (sign * 0.98, 0.18, -0.05), (0, 0, 0), (1, 1, 1), marble, radius=0.16, depth=0.90, vertices=16, bevel=0.02)
            add_prim("cube", f"ColCap_{sign}", (sign * 0.98, 0.18, 0.43), (0, 0, 0), (0.42, 0.42, 0.12), gold, bevel=0.02)
        sc.render.filepath = os.path.join(OUT_DIR, "crest_arena.png")
        bpy.ops.render.render(write_still=True)

    # D. reward_bundle.png — Pure Transparent 3D Olympian Treasure Hoard (Coins + Crystals + Sun Crown)
    if not only or "reward_bundle" in only:
        sc = new_studio((512, 512), freestyle=False)
        rb.add_cam(sc, (0.35, -4.75, 1.48), (0, 0, 0.18), lens_mm=44.0)
        gold = make_mat("Gold", (1.0, 0.78, 0.16), rough=0.18, metal=0.82)
        royal = make_mat("RoyalVelvet", (0.34, 0.16, 0.68), rough=0.38, coat=0.35)
        cyan_gem = make_mat("CyanGem", (0.28, 0.92, 1.0), rough=0.10, emit_col=(0.25, 0.85, 1.0), emit_strength=1.15)
        sun_gem = make_mat("SunGem", (1.0, 0.56, 0.16), rough=0.12, emit_col=(1.0, 0.55, 0.14), emit_strength=0.95)
        # Velvet cushion pedestal tray & gold rim (card-free 3D object silhouette)
        add_prim("cyl", "BundleBase", (0, 0, -0.34), (0, 0, 0), (1, 1, 1), royal, radius=0.92, depth=0.38, vertices=28, bevel=0.05)
        add_prim("torus", "BundleTrim", (0, 0, -0.22), (0, 0, 0), (1, 1, 1), gold, major_radius=0.92, minor_radius=0.09)
        # Tall faceted cyan + sun crystal cluster emerging from hoard
        add_prim("cone", "GemMain", (0.04, 0.08, 0.36), (0.08, -0.05, 0), (0.42, 0.42, 1.05), cyan_gem, radius1=1.0, radius2=0.04, depth=1.0, vertices=6)
        add_prim("cone", "GemLeft", (-0.42, -0.04, 0.22), (0.14, 0.34, 0), (0.26, 0.26, 0.72), sun_gem, radius1=1.0, radius2=0.05, depth=1.0, vertices=6)
        add_prim("cone", "GemRight", (0.44, -0.08, 0.18), (0.12, -0.36, 0), (0.24, 0.24, 0.66), cyan_gem, radius1=1.0, radius2=0.05, depth=1.0, vertices=6)
        # Foreground stacks & leaning gold coins
        for cx, cy, h in [(-0.52, -0.38, 4), (0.0, -0.52, 5), (0.50, -0.34, 3)]:
            for k in range(h):
                add_prim("cyl", f"Stack_{cx}_{k}", (cx + (k % 2) * 0.02, cy, -0.14 + k * 0.09), (0, 0, 0), (1, 1, 1), gold, radius=0.22, depth=0.075, vertices=22, bevel=0.015)
        add_prim("cyl", "HeroCoin", (0.18, -0.45, 0.36), (math.pi / 2 - 0.18, -0.28, 0), (1, 1, 1), gold, radius=0.26, depth=0.09, vertices=24, bevel=0.02)
        sc.render.filepath = os.path.join(OUT_DIR, "reward_bundle.png")
        bpy.ops.render.render(write_still=True)

    # E. reward_emblem.png — Golden Olympian Crown Medallion (no rectangular frame!)
    if not only or "reward_emblem" in only:
        sc = new_studio((512, 512), freestyle=False)
        rb.add_cam(sc, (0.22, -4.3, 1.15), (0, 0, 0.05), lens_mm=44.0)
        gold = make_mat("Gold", (1.0, 0.80, 0.16), rough=0.18, metal=0.82)
        royal = make_mat("RoyalBlue", (0.14, 0.42, 0.94), rough=0.24, coat=0.6)
        ruby = make_mat("Ruby", (0.96, 0.20, 0.36), rough=0.14, emit_col=(0.9, 0.18, 0.32), emit_strength=0.65)
        add_prim("cyl", "MedallionRim", (0, 0, 0.05), (math.pi / 2, 0, 0), (1, 1, 1), gold, radius=0.95, depth=0.24, vertices=32, bevel=0.04)
        add_prim("cyl", "MedallionCore", (0, -0.05, 0.05), (math.pi / 2, 0, 0), (1, 1, 1), royal, radius=0.76, depth=0.24, vertices=32, bevel=0.03)
        for dx, dz, h in ((-0.32, 0.12, 0.44), (0.0, 0.18, 0.56), (0.32, 0.12, 0.44)):
            add_prim("cone", f"Spike_{dx}", (dx, -0.18, dz), (0, 0, 0), (0.18, 0.08, h), gold, radius1=1.0, radius2=0.1, depth=1.0, vertices=4)
        add_prim("cube", "CrownBand", (0, -0.18, -0.08), (0, 0, 0), (0.78, 0.16, 0.26), gold, bevel=0.04)
        add_prim("sphere", "CrownGem", (0, -0.27, -0.08), (0, 0, 0), (0.12, 0.08, 0.14), ruby, segments=16, ring_count=10)
        sc.render.filepath = os.path.join(OUT_DIR, "reward_emblem.png")
        bpy.ops.render.render(write_still=True)

    # F. Patch-Notes Stylized Stat Icons (Freestyle dark crisp outlines)
    stat_specs = [
        ("stat_damage", (0.94, 0.24, 0.28), "sword"),
        ("stat_health", (0.18, 0.80, 0.36), "shield"),
        ("stat_speed", (0.20, 0.82, 0.98), "bolt"),
        ("stat_range", (0.26, 0.52, 0.96), "arrow"),
    ]
    for s_name, s_col, kind in stat_specs:
        if only and s_name not in only:
            continue
        sc = new_studio((256, 256), freestyle=True)
        rb.add_cam(sc, (0.0, -4.4, 0.85), (0, 0, 0.0), lens_mm=45.0)
        main_m = make_mat("Main", s_col, rough=0.25, coat=0.6)
        gold = make_mat("Gold", (1.0, 0.78, 0.16), rough=0.20, metal=0.72)
        white = make_mat("Ivory", (0.96, 0.96, 0.98), rough=0.35)
        if kind == "sword":
            piv = bpy.data.objects.new("SwordPivot", None)
            sc.collection.objects.link(piv)
            blade = add_prim("cube", "Blade", (0, 0, 0.34), (0, 0, 0), (0.26, 0.10, 1.24), main_m, bevel=0.03)
            tip = add_prim("cone", "BladeTip", (0, 0, 1.04), (0, 0, math.pi / 4), (0.19, 0.075, 0.24), main_m, radius1=1.0, radius2=0.03, depth=1.0, vertices=4)
            guard = add_prim("cube", "Guard", (0, 0, -0.26), (0, 0, 0), (0.68, 0.16, 0.15), gold, bevel=0.03)
            grip = add_prim("cyl", "Grip", (0, 0, -0.48), (0, 0, 0), (1, 1, 1), gold, radius=0.08, depth=0.34, vertices=16, bevel=0.02)
            for part in (blade, tip, guard, grip):
                part.parent = piv
            piv.rotation_euler = Euler((0.0, math.radians(-40), 0.0))
            piv.location = (0.05, 0.0, -0.15)
        elif kind == "shield":
            add_prim("cyl", "ShieldRim", (0, 0, 0.0), (math.pi / 2, 0, 0), (1, 1, 1), gold, radius=0.92, depth=0.22, vertices=6, bevel=0.04)
            add_prim("cyl", "ShieldBody", (0, -0.05, 0.0), (math.pi / 2, 0, 0), (1, 1, 1), main_m, radius=0.72, depth=0.20, vertices=6, bevel=0.03)
            add_prim("cube", "CrossH", (0, -0.17, 0.0), (0, 0, 0), (0.68, 0.10, 0.24), white, bevel=0.03)
            add_prim("cube", "CrossV", (0, -0.17, 0.0), (0, 0, 0), (0.24, 0.10, 0.68), white, bevel=0.03)
        elif kind == "bolt":
            # Crisp diagonal zigzag lightning bolt facing -Y camera
            top = add_prim("cone", "BoltTop", (-0.10, 0, 0.42), (0, math.radians(-22), math.pi / 4), (0.34, 0.14, 0.92), main_m, radius1=1.0, radius2=0.14, depth=1.0, vertices=4)
            mid = add_prim("cube", "BoltMid", (0.0, 0, 0.0), (0, math.radians(15), 0), (0.72, 0.14, 0.22), gold, bevel=0.03)
            bot = add_prim("cone", "BoltBot", (0.14, 0, -0.44), (math.pi, math.radians(22), math.pi / 4), (0.32, 0.14, 0.92), gold, radius1=1.0, radius2=0.04, depth=1.0, vertices=4)
        else:
            add_prim("cyl", "RingOut", (0, 0, 0), (math.pi / 2, 0, 0), (1, 1, 1), main_m, radius=0.88, depth=0.18, vertices=24, bevel=0.03)
            add_prim("cyl", "RingIn", (0, -0.05, 0), (math.pi / 2, 0, 0), (1, 1, 1), white, radius=0.52, depth=0.18, vertices=24, bevel=0.03)
            add_prim("cone", "ArrowHead", (0.30, -0.22, 0.30), (0, math.radians(-45), 0), (0.22, 0.22, 0.56), gold, radius1=1.0, radius2=0.05, depth=1.0, vertices=4)
        sc.render.filepath = os.path.join(OUT_DIR, f"{s_name}.png")
        bpy.ops.render.render(write_still=True)


# ---------------------------------------------------------------------------
# 3. Card-Free Multi-Tier Mystery Box Renders (All 6 Tiers x Interactive States)
# ---------------------------------------------------------------------------
def hide_treasure_cards(rig):
    pb = rig.pose.bones.get("Treasure")
    if pb is not None:
        pb.scale = (0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, -5.0)
    for c in rig.children_recursive:
        if "Treasure" in c.name or "Card" in c.name:
            c.hide_render = True
        for s in getattr(c, "material_slots", []):
            if s.material and "_Card" in s.material.name:
                m = s.material
                if m.use_nodes:
                    bsdf = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
                    if bsdf and "Alpha" in bsdf.inputs:
                        bsdf.inputs["Alpha"].default_value = 0.0
                        m.blend_method = "BLEND"


def tint_box_inner_glow(rig, glow_rgb, strength):
    for c in rig.children_recursive:
        for slot in getattr(c, "material_slots", []):
            m = slot.material
            if m and m.use_nodes and ("Inner" in m.name or "Halo" in m.name or "Rim" in m.name):
                bsdf = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
                if bsdf and "Emission Color" in bsdf.inputs:
                    bsdf.inputs["Emission Color"].default_value = (*glow_rgb, 1.0)
                    bsdf.inputs["Emission Strength"].default_value = strength


def render_multi_tier_boxes(only):
    tiers = [
        ("Wooden", (1.0, 0.80, 0.35), (0.65, 0.85, 1.0)),
        ("Stone", (0.55, 0.86, 1.0), (0.45, 0.65, 0.96)),
        ("Royal", (1.0, 0.84, 0.30), (0.65, 0.45, 1.0)),
        ("Crystal", (0.52, 0.98, 1.0), (0.55, 0.88, 1.0)),
        ("Olympus", (1.0, 0.86, 0.34), (0.75, 0.88, 1.0)),
        ("Gift", (1.0, 0.88, 0.36), (0.45, 0.92, 0.88)),
    ]

    for tier, glow_col, sky_col in tiers:
        tlow = tier.lower()
        states = [
            (f"box_{tlow}", "Idle", 1.0, (0.0, 0.0, 0.92 if tier == "Olympus" else 0.72), (0, 0, -26), -4.95 if tier == "Olympus" else -4.25, 0.25),
            (f"box_{tlow}_tap1", "Tap1", 5.5, (0.0, 0.0, 0.92 if tier == "Olympus" else 0.75), (0, -7, -20), -4.95 if tier == "Olympus" else -4.35, 1.05),
            (f"box_{tlow}_tap2", "Tap2", 6.5, (0.0, 0.0, 0.96 if tier == "Olympus" else 0.78), (0, 8, -30), -5.00 if tier == "Olympus" else -4.40, 2.00),
            (f"box_{tlow}_open", "OpenIdle", 12.0, (0.0, 0.0, 1.24 if tier == "Olympus" else 1.04), (0, 0, -22), -6.25 if tier == "Olympus" else -5.55, 3.60),
        ]
        if only and not any(s[0] in only for s in states):
            continue

        bpy.ops.wm.read_factory_settings(use_empty=True)
        sc = bpy.context.scene
        rig = rb.build_box_asset(tier, "Idle", 1.0, loc=(0, 0, 0), rot_deg=(0, 0, -26), scale=1.0, tex=1024)
        for stem, clip, frame, target, rot, cam_y, glow_str in states:
            if only and stem not in only:
                continue
            rb.pose_box_rig(rig, clip, frame, loc=(0, 0, 0), rot_deg=rot, scale=1.0)
            hide_treasure_cards(rig)
            tint_box_inner_glow(rig, glow_col, glow_str)
            rb.clear_lights_and_cams(sc)
            rb.set_sky_world(sc, sky_col, sky_col, (0.90, 0.95, 1.0), strength=0.82)
            rb.add_cam(sc, (0.0, cam_y, 2.28), target, lens_mm=46.0)
            rb.add_sun(sc, "KeyBox", 28, 42, 2.30, (1.0, 0.95, 0.86), angle_deg=10)
            rb.add_area(sc, "FillBox", (-2.6, -2.5, 2.8), target, 65.0, (0.72, 0.90, 1.0), size=3.0)
            rb.add_area(sc, "RimBox", (0.5, 2.8, 3.6), target, 95.0, glow_col, size=3.2)
            if "Open" in clip or "Tap2" in clip:
                rb.add_point(sc, "InnerGlow", (0.0, -0.1, 1.25), 42.0 if "Open" in clip else 14.0, glow_col, 0.25)
            rb.ensure_auto_smooth()
            rb.configure_render(sc, 512, 512, samples=24, transparent=True, bloom=0.055)
            out_path = os.path.join(OUT_DIR, f"{stem}.png")
            sc.render.filepath = out_path
            bpy.ops.render.render(write_still=True)
            if stem == "box_olympus":
                shutil.copy2(out_path, os.path.join(OUT_DIR, "reward_myth_box.png"))


# ---------------------------------------------------------------------------
# 4. Story-Driven Banners & Mobile-Readable Creator Thumbnails (Zero Pedestals!)
# Note on Duel Arena Camera (+Y = Camera, -Y = Back, +X = Screen Left, -X = Screen Right):
# Always aim faces slightly toward +Y for clear 3/4 expressive mobile silhouettes!
# ---------------------------------------------------------------------------
def relax_tpose_arms(_rig, drop_deg=0.0, fwd_deg=0.0):
    return None


def render_storytelling_banners(only):
    arena_banners = {
        "banner_age_of_myths",
        "banner_balance_update",
        "banner_asgard_victory",
        "creator_featured_guide",
        "creator_deck_strategy",
        "creator_champions",
        "creator_beginner_decks",
        "creator_top_league",
        "creator_comebacks",
    }
    if not only or (only & arena_banners):
        rb.build_duel_arena_world()
        sc = bpy.context.scene
        bz = rb.raycast_z(sc, 0.0, 0.0)
        fx = rb.spawn_projectiles()

        # 1. banner_age_of_myths — Diagonal Charge Across Marble Courtyard (+X=Left, -X=Right)
        if not only or "banner_age_of_myths" in only:
            rb.remove_all_characters_and_fx()
            rb.clear_lights_and_cams(sc)
            rb.set_sky_world(sc, (0.98, 0.68, 0.42), (0.30, 0.56, 0.95), (0.08, 0.20, 0.58), strength=1.02)
            cam_p = (0.72, 5.25, bz + 1.28)
            tgt = (-0.18, -0.35, bz + 1.28)
            # Athena striding forward heroically (Run frame 4 keeps shield & spear compact and full crest in frame)
            rb.place_hero(sc, "athena", 1.12, 1.05, (-0.1, 3.8), scale=0.35, clip="Run", frame=4, z_override=bz, yaw_offset=-20, head_yaw=6, head_pitch=-4)
            rb.place_hero(sc, "thor", -0.58, -0.05, (0.2, 3.8), scale=0.35, clip="Attack", frame=10, z_override=bz + 0.08, yaw_offset=18, head_yaw=-6)
            rb.place_hero(sc, "agni", -1.92, -0.85, cam_p[:2], scale=0.34, clip="Attack", frame=11, z_override=bz, yaw_offset=20)
            rb.put_fx(fx, "Proj_Lightning", (0.24, 0.85, bz + 1.56), target_xy=(0.8, 4.4), scale=0.36, tilt_deg=16)
            rb.put_fx(fx, "Proj_SunFire", (-1.30, 0.05, bz + 1.46), target_xy=(0.8, 4.4), scale=0.33, tilt_deg=-8)
            rb.add_cam(sc, cam_p, tgt, lens_mm=30.0, dof_dist=4.5, fstop=3.2)
            rb.add_sun(sc, "SunAOM", 132, 34, 2.35, (1.0, 0.88, 0.72), angle_deg=8)
            rb.add_area(sc, "RimAOM", (-0.5, -3.5, bz + 3.6), tgt, 125.0, (1.0, 0.76, 0.36), size=4.5)
            rb.add_point(sc, "LightningGlow", (0.24, 0.85, bz + 1.60), 26.0, (0.35, 0.82, 1.0), 0.35)
            rb.ensure_auto_smooth()
            rb.configure_render(sc, 960, 510, samples=24, bloom=0.05)
            sc.render.filepath = os.path.join(OUT_DIR, "banner_age_of_myths.png")
            bpy.ops.render.render(write_still=True)

        # 2. banner_balance_update — Buff vs Nerf 1v1 Confrontation
        if not only or "banner_balance_update" in only:
            rb.remove_all_characters_and_fx()
            rb.clear_lights_and_cams(sc)
            rb.set_sky_world(sc, (0.94, 0.74, 0.56), (0.28, 0.54, 0.90), (0.10, 0.24, 0.60), strength=0.98)
            cam_p = (0.0, 5.15, bz + 1.24)
            tgt = (0.0, 0.25, bz + 1.18)
            rb.place_hero(sc, "hercules", 1.22, 0.65, (-0.15, 3.15), scale=0.38, clip="Victory", frame=12, z_override=bz, yaw_offset=-14, head_yaw=-10, head_pitch=-4)
            rb.place_hero(sc, "loki", -1.22, 0.65, (0.15, 3.15), scale=0.37, clip="Attack", frame=10, z_override=bz, yaw_offset=14, head_yaw=10)
            rb.put_fx(fx, "Proj_Lightning", (0.28, 0.90, bz + 1.38), target_xy=(0.0, 4.8), scale=0.32, tilt_deg=12)
            rb.put_fx(fx, "Proj_FireBall", (-0.28, 0.90, bz + 1.38), target_xy=(0.0, 4.8), scale=0.32, tilt_deg=-12)
            rb.add_point(sc, "BuffLight", (1.65, 1.35, bz + 1.20), 60.0, (0.24, 1.0, 0.42), 0.55)
            rb.add_point(sc, "NerfLight", (-1.65, 1.35, bz + 1.20), 60.0, (1.0, 0.20, 0.22), 0.55)
            rb.add_cam(sc, cam_p, tgt, lens_mm=33.0, dof_dist=4.6, fstop=3.2)
            rb.add_sun(sc, "SunBal", 150, 38, 2.05, (1.0, 0.94, 0.84), angle_deg=7)
            rb.add_area(sc, "RimBal", (0.0, -3.0, bz + 3.2), tgt, 105.0, (0.98, 0.82, 0.45), size=4.0)
            rb.ensure_auto_smooth()
            rb.configure_render(sc, 960, 510, samples=24, bloom=0.05)
            sc.render.filepath = os.path.join(OUT_DIR, "banner_balance_update.png")
            bpy.ops.render.render(write_still=True)

        # 3. banner_asgard_victory — Aurora Charge (Valkyrie striding Left + Odin spear thrust Right!)
        if not only or "banner_asgard_victory" in only:
            rb.remove_all_characters_and_fx()
            rb.clear_lights_and_cams(sc)
            rb.set_sky_world(sc, (0.24, 0.84, 0.72), (0.12, 0.38, 0.72), (0.06, 0.14, 0.36), strength=1.0)
            cam_p = (-0.85, 5.10, bz + 1.22)
            tgt = (0.05, -0.15, bz + 1.20)
            rb.place_hero(sc, "valkyrie", 0.85, 0.85, (0.1, 4.0), scale=0.37, clip="Run", frame=4, z_override=bz, yaw_offset=-20, head_pitch=-4)
            rb.place_hero(sc, "odin", -1.10, 0.05, cam_p[:2], scale=0.35, clip="Attack", frame=11, z_override=bz, yaw_offset=18)
            rb.put_fx(fx, "Proj_Lightning", (-0.12, 0.75, bz + 1.48), target_xy=cam_p[:2], scale=0.35, tilt_deg=10)
            rb.add_cam(sc, cam_p, tgt, lens_mm=31.0, dof_dist=4.4, fstop=3.2)
            rb.add_sun(sc, "SunAsg", 135, 34, 2.25, (0.88, 0.98, 1.0), angle_deg=8)
            rb.add_area(sc, "AuroraRim", (1.5, -2.5, bz + 3.4), tgt, 120.0, (0.30, 0.95, 0.76), size=4.2)
            rb.ensure_auto_smooth()
            rb.configure_render(sc, 960, 510, samples=24, bloom=0.05)
            sc.render.filepath = os.path.join(OUT_DIR, "banner_asgard_victory.png")
            bpy.ops.render.render(write_still=True)

        # 4. creator_featured_guide — Athena Run Stride + Hercules Victory Side-by-Side
        if not only or "creator_featured_guide" in only:
            rb.remove_all_characters_and_fx()
            rb.clear_lights_and_cams(sc)
            rb.set_sky_world(sc, (0.98, 0.78, 0.44), (0.34, 0.66, 0.98), (0.10, 0.32, 0.78), strength=1.02)
            cam_p = (0.05, 4.95, bz + 1.28)
            tgt = (0.0, 0.25, bz + 1.26)
            rb.place_hero(sc, "athena", 0.92, 0.95, (-0.2, 4.0), scale=0.35, clip="Run", frame=4, z_override=bz, yaw_offset=-24, head_yaw=14, head_pitch=-4)
            rb.place_hero(sc, "hercules", -0.88, 0.35, (0.2, 4.0), scale=0.36, clip="Victory", frame=12, z_override=bz, yaw_offset=20, head_yaw=-10)
            rb.put_fx(fx, "Proj_LightArrow", (0.0, 1.05, bz + 1.54), target_xy=cam_p[:2], scale=0.30, tilt_deg=14)
            rb.add_cam(sc, cam_p, tgt, lens_mm=32.0, dof_dist=4.1, fstop=3.0)
            rb.add_sun(sc, "SunFG", 145, 42, 2.35, (1.0, 0.95, 0.86), angle_deg=6)
            rb.add_area(sc, "RimFG", (-0.4, -2.2, bz + 3.0), tgt, 120.0, (1.0, 0.82, 0.38), size=3.8)
            rb.ensure_auto_smooth()
            rb.configure_render(sc, 960, 540, samples=24, bloom=0.045)
            sc.render.filepath = os.path.join(OUT_DIR, "creator_featured_guide.png")
            bpy.ops.render.render(write_still=True)

        # 5. creator_deck_strategy — Featured #2 Bridge Ambush
        if not only or "creator_deck_strategy" in only:
            rb.remove_all_characters_and_fx()
            rb.clear_lights_and_cams(sc)
            rb.set_sky_world(sc, (0.36, 0.86, 0.72), (0.16, 0.56, 0.82), (0.08, 0.24, 0.58), strength=1.0)
            cam_p = (-1.35, 4.55, bz + 1.22)
            tgt = (0.20, 0.10, bz + 1.18)
            rb.place_hero(sc, "cupid", -0.82, 1.05, (0.1, 3.8), scale=0.36, clip="Victory", frame=10, z_override=bz, yaw_offset=28, head_yaw=-16)
            rb.place_hero(sc, "achilles", 0.72, 0.25, (-0.3, 3.8), scale=0.36, clip="Run", frame=4, z_override=bz, yaw_offset=-14)
            rb.place_hero(sc, "skadi", 1.60, -0.75, cam_p[:2], scale=0.34, clip="Attack", frame=10, z_override=bz)
            rb.put_fx(fx, "Proj_HeartArrow", (-0.05, 0.95, bz + 1.48), target_xy=(0.8, 0.1), scale=0.34)
            rb.add_cam(sc, cam_p, tgt, lens_mm=31.0, dof_dist=3.9, fstop=3.0)
            rb.add_sun(sc, "SunDS", -130, 40, 2.25, (1.0, 0.94, 0.82), angle_deg=7)
            rb.add_area(sc, "RimDS", (2.0, -2.5, bz + 3.0), tgt, 105.0, (0.40, 0.92, 0.84), size=4.0)
            rb.ensure_auto_smooth()
            rb.configure_render(sc, 960, 540, samples=24, bloom=0.05)
            sc.render.filepath = os.path.join(OUT_DIR, "creator_deck_strategy.png")
            bpy.ops.render.render(write_still=True)

        # 6. creator_champions — Dynamic V-Wedge (Run stride keeps weapons dynamic & un-clipped!)
        if not only or "creator_champions" in only:
            rb.remove_all_characters_and_fx()
            rb.clear_lights_and_cams(sc)
            rb.set_sky_world(sc, (0.98, 0.72, 0.44), (0.34, 0.62, 0.96), (0.10, 0.24, 0.64), strength=1.02)
            cam_p = (0.0, 5.20, bz + 1.24)
            tgt = (0.0, 0.25, bz + 1.26)
            rb.place_hero(sc, "ares", 0.0, 1.05, cam_p[:2], scale=0.36, clip="Victory", frame=10, z_override=bz, yaw_offset=-14, head_pitch=-4)
            rb.place_hero(sc, "artemis", 1.50, 0.05, (-0.1, 4.0), scale=0.35, clip="Attack", frame=12, z_override=bz, yaw_offset=-18)
            rb.place_hero(sc, "murugan", -1.50, 0.05, (0.1, 4.0), scale=0.35, clip="Victory", frame=8, z_override=bz, yaw_offset=18)
            rb.add_cam(sc, cam_p, tgt, lens_mm=31.0, dof_dist=4.0, fstop=3.0)
            rb.add_sun(sc, "SunC", 140, 36, 2.35, (1.0, 0.90, 0.76), angle_deg=7)
            rb.add_area(sc, "RimC", (0.0, -2.5, bz + 3.4), tgt, 115.0, (1.0, 0.78, 0.36), size=4.0)
            rb.ensure_auto_smooth()
            rb.configure_render(sc, 960, 540, samples=24, bloom=0.045)
            sc.render.filepath = os.path.join(OUT_DIR, "creator_champions.png")
            bpy.ops.render.render(write_still=True)

        # 7. creator_beginner_decks — Tabletop Arena Formation Angle (zero T-pose arms via Run/Attack!)
        if not only or "creator_beginner_decks" in only:
            rb.remove_all_characters_and_fx()
            rb.clear_lights_and_cams(sc)
            rb.set_sky_world(sc, (0.76, 0.92, 0.98), (0.38, 0.72, 0.96), (0.14, 0.44, 0.88), strength=1.0)
            cam_p = (0.85, 5.20, bz + 2.75)
            tgt = (-0.05, 0.05, bz + 1.05)
            rb.place_hero(sc, "hercules", 0.50, 0.95, (-0.1, 3.8), scale=0.36, clip="Victory", frame=12, z_override=bz, yaw_offset=-14)
            rb.place_hero(sc, "asclepius", -0.95, 0.15, (0.2, 3.8), scale=0.35, clip="Attack", frame=10, z_override=bz, yaw_offset=16)
            rb.place_hero(sc, "atalanta", 1.55, -0.75, (-0.2, 3.8), scale=0.35, clip="Attack", frame=12, z_override=bz, yaw_offset=-18)
            rb.put_fx(fx, "Proj_HealLight", (-0.22, 0.72, bz + 1.48), scale=0.36)
            rb.add_cam(sc, cam_p, tgt, lens_mm=31.0, dof_dist=4.9, fstop=3.4)
            rb.add_sun(sc, "SunBD", 148, 46, 2.35, (1.0, 0.95, 0.84), angle_deg=6)
            rb.add_area(sc, "RimBD", (-0.5, -3.5, bz + 3.8), tgt, 95.0, (0.78, 0.96, 1.0), size=4.2)
            rb.ensure_auto_smooth()
            rb.configure_render(sc, 960, 540, samples=24, bloom=0.045)
            sc.render.filepath = os.path.join(OUT_DIR, "creator_beginner_decks.png")
            bpy.ops.render.render(write_still=True)

        # 8. creator_top_league — Head-on Mounted Lancelot flanked clearly by Shango & Valkyrie
        if not only or "creator_top_league" in only:
            rb.remove_all_characters_and_fx()
            rb.clear_lights_and_cams(sc)
            rb.set_sky_world(sc, (0.98, 0.72, 0.42), (0.34, 0.60, 0.94), (0.10, 0.24, 0.66), strength=1.02)
            cam_p = (0.0, 5.45, bz + 1.32)
            tgt = (0.0, 0.05, bz + 1.36)
            rb.place_hero(sc, "lancelot", 0.05, 0.75, cam_p[:2], scale=0.37, clip="Run", frame=4, z_override=bz, yaw_offset=-20)
            rb.place_hero(sc, "valkyrie", -1.45, 0.25, (0.2, 4.2), scale=0.35, clip="Run", frame=4, z_override=bz, yaw_offset=18)
            rb.place_hero(sc, "shango", 1.55, 0.35, (-0.2, 4.2), scale=0.35, clip="Attack", frame=11, z_override=bz, yaw_offset=-16)
            rb.put_fx(fx, "Proj_Lightning", (0.85, 0.75, bz + 1.52), target_xy=cam_p[:2], scale=0.34, tilt_deg=12)
            rb.add_cam(sc, cam_p, tgt, lens_mm=30.0, dof_dist=4.5, fstop=3.2)
            rb.add_sun(sc, "SunTL", 132, 34, 2.35, (1.0, 0.90, 0.74), angle_deg=7)
            rb.add_area(sc, "RimTL", (0.0, -3.0, bz + 3.4), tgt, 120.0, (1.0, 0.78, 0.34), size=4.2)
            rb.ensure_auto_smooth()
            rb.configure_render(sc, 960, 540, samples=24, bloom=0.05)
            sc.render.filepath = os.path.join(OUT_DIR, "creator_top_league.png")
            bpy.ops.render.render(write_still=True)

        # 9. creator_comebacks — Tight 1v1 Sunset Spell Clash (Full Ra sun crown margin!)
        if not only or "creator_comebacks" in only:
            rb.remove_all_characters_and_fx()
            rb.clear_lights_and_cams(sc)
            rb.set_sky_world(sc, (1.0, 0.48, 0.22), (0.58, 0.24, 0.56), (0.12, 0.12, 0.36), strength=1.02)
            cam_p = (0.0, 5.15, bz + 1.28)
            tgt = (0.0, 0.35, bz + 1.28)
            rb.place_hero(sc, "ra", 1.20, 0.70, (-0.15, 3.20), scale=0.36, clip="Attack", frame=11, z_override=bz, yaw_offset=-14, head_yaw=-10)
            rb.place_hero(sc, "hades", -1.20, 0.70, (0.15, 3.20), scale=0.37, clip="Attack", frame=11, z_override=bz, yaw_offset=14, head_yaw=10)
            rb.put_fx(fx, "Proj_SunFire", (0.28, 0.85, bz + 1.38), target_xy=(0.0, 4.8), scale=0.34)
            rb.put_fx(fx, "Proj_GhostFlame", (-0.28, 0.85, bz + 1.38), target_xy=(0.0, 4.8), scale=0.34)
            rb.add_point(sc, "ClashOrange", (0.35, 1.05, bz + 1.32), 36.0, (1.0, 0.52, 0.16), 0.35)
            rb.add_point(sc, "ClashTeal", (-0.35, 1.05, bz + 1.32), 36.0, (0.28, 0.90, 1.0), 0.35)
            rb.add_cam(sc, cam_p, tgt, lens_mm=33.0, dof_dist=4.5, fstop=3.2)
            rb.add_sun(sc, "SunCB", -135, 22, 2.05, (1.0, 0.76, 0.44), angle_deg=9)
            rb.add_area(sc, "RimCB", (0.0, -2.5, bz + 3.0), tgt, 100.0, (0.98, 0.62, 0.32), size=4.0)
            rb.ensure_auto_smooth()
            rb.configure_render(sc, 960, 540, samples=24, bloom=0.055)
            sc.render.filepath = os.path.join(OUT_DIR, "creator_comebacks.png")
            bpy.ops.render.render(write_still=True)

    # B. Trophy Road World (-Y = Camera, +Y = Palace, -X = Screen Left, +X = Screen Right)
    tr_banners = {"banner_united_pantheons", "banner_season_one"}
    if not only or (only & tr_banners):
        scn_g = rb.build_trophy_road_world()
        sc = bpy.context.scene
        fx = rb.spawn_projectiles()
        if bpy.context.window:
            bpy.context.window.scene = sc
        palace = bpy.data.objects.get("Palace")
        if palace:
            palace.location.y += 2.4
        pz = 45.02

        # 10. banner_united_pantheons — Open Glowing Olympus Box Rally in Marble Courtyard!
        if not only or "banner_united_pantheons" in only:
            rb.remove_all_characters_and_fx()
            rig_box = rb.build_box_asset("Olympus", "OpenIdle", 12.0, loc=(0.0, 50.85, pz + 0.02), rot_deg=(0, 0, -14), scale=0.46, tex=512)
            for _obj in [rig_box] + list(rig_box.children_recursive):
                if _obj.name not in sc.collection.objects:
                    sc.collection.objects.link(_obj)
            hide_treasure_cards(rig_box)
            tint_box_inner_glow(rig_box, (1.0, 0.86, 0.30), 3.4)
            gold_m = make_mat("CoinGold", (1.0, 0.78, 0.16), rough=0.20, metal=0.80)
            moon_m = make_mat("CoinMoon", (0.76, 0.86, 1.0), rough=0.22, metal=0.50, emit_col=(0.55, 0.72, 1.0), emit_strength=0.25)
            for cx, cy, cz, m in [
                (-0.46, 50.65, pz + 0.06, gold_m),
                (-0.56, 50.52, pz + 0.04, gold_m),
                (0.48, 50.62, pz + 0.06, moon_m),
                (0.56, 50.50, pz + 0.04, moon_m),
            ]:
                c = add_prim("cyl", "LootCoin", (cx, cy, cz), (0.15, 0.10, 0), (1, 1, 1), m, radius=0.12, depth=0.05, vertices=18, bevel=0.01)
                c["mm_fx_inst"] = True
                if c.name not in sc.collection.objects:
                    sc.collection.objects.link(c)

            rb.clear_lights_and_cams(sc)
            rb.set_sky_world(sc, (1.0, 0.68, 0.42), (0.36, 0.58, 0.96), (0.12, 0.24, 0.66), strength=1.02)
            cam_p = (0.0, 47.00, pz + 1.48)
            tgt = (0.0, 51.30, pz + 1.06)
            rb.place_hero(sc, "hercules", -1.20, 51.35, (0.2, 48.2), scale=0.37, clip="Victory", frame=12, z_override=pz, yaw_offset=-14)
            rb.place_hero(sc, "murugan", 1.20, 51.35, (-0.2, 48.2), scale=0.36, clip="Victory", frame=8, z_override=pz, yaw_offset=14)
            rb.place_hero(sc, "athena", -0.62, 52.35, cam_p[:2], scale=0.34, clip="Run", frame=4, z_override=pz, yaw_offset=-6)
            rb.place_hero(sc, "ra", 0.68, 52.35, cam_p[:2], scale=0.34, clip="Attack", frame=11, z_override=pz, yaw_offset=10)
            rb.add_point(sc, "ChestCoreGlow", (0.0, 50.85, pz + 0.55), 32.0, (1.0, 0.80, 0.28), 0.35)
            rb.add_cam(sc, cam_p, tgt, lens_mm=31.0, dof_dist=4.1, fstop=3.4)
            rb.add_sun(sc, "SunUP", -34, 34, 2.35, (1.0, 0.90, 0.74), angle_deg=8)
            rb.add_area(sc, "RimUP", (0.0, 54.0, pz + 4.0), tgt, 120.0, (1.0, 0.76, 0.36), size=4.6)
            rb.ensure_auto_smooth()
            rb.configure_render(sc, 960, 510, samples=24, bloom=0.05)
            sc.render.filepath = os.path.join(OUT_DIR, "banner_united_pantheons.png")
            bpy.ops.render.render(write_still=True)

        # 11. banner_season_one — Skadi vs Surtr on Snowy Ridge (both anchored at ridge height!)
        if not only or "banner_season_one" in only:
            rb.remove_all_characters_and_fx()
            rb.clear_lights_and_cams(sc)
            rb.set_sky_world(sc, (0.94, 0.80, 0.76), (0.44, 0.74, 0.98), (0.14, 0.40, 0.84), strength=1.0)
            for obj in list(bpy.data.objects):
                if any(obj.name.startswith(p) for p in ("Step_", "Pillar_", "TR_", "Plat_", "Num_", "Sign", "Flag", "Banner")):
                    obj.hide_render = True
            ridge_z = rb.raycast_z(sc, -0.70, 26.20, 40.0) + 0.55
            snow_mat = make_mat("SnowLedge", (0.90, 0.95, 1.0), rough=0.45, coat=0.15)
            ledge = add_prim("cyl", "SnowRidgeGround", (-1.15, 25.60, ridge_z - 0.16), (0, 0, 0), (1.0, 0.72, 1.0), snow_mat, radius=3.0, depth=0.34, vertices=28, bevel=0.04)
            ledge["mm_fx_inst"] = True
            cam_p = (-1.15, 21.10, ridge_z + 1.32)
            tgt = (-1.15, 25.60, ridge_z + 1.06)
            rb.place_hero(sc, "skadi", -2.05, 25.45, (-0.5, 22.8), scale=0.36, clip="Attack", frame=10, z_override=ridge_z, yaw_offset=-14, head_yaw=-10)
            rb.place_hero(sc, "surtr", -0.25, 25.55, (-1.9, 22.8), scale=0.35, clip="Attack", frame=11, z_override=ridge_z, yaw_offset=16, head_yaw=10)
            rb.put_fx(fx, "Proj_IceArrow", (-1.38, 25.25, ridge_z + 1.25), target_xy=cam_p[:2], scale=0.34)
            rb.put_fx(fx, "Proj_FireBall", (-0.86, 25.25, ridge_z + 1.22), target_xy=cam_p[:2], scale=0.32)
            rb.add_cam(sc, cam_p, tgt, lens_mm=31.0, dof_dist=4.8, fstop=3.2)
            rb.add_sun(sc, "SunS1", 40, 34, 2.25, (1.0, 0.92, 0.84), angle_deg=7)
            rb.add_area(sc, "RimS1", (0.5, 29.0, ridge_z + 3.5), tgt, 105.0, (0.72, 0.92, 1.0), size=4.2)
            rb.ensure_auto_smooth()
            rb.configure_render(sc, 960, 510, samples=24, bloom=0.05)
            sc.render.filepath = os.path.join(OUT_DIR, "banner_season_one.png")
            bpy.ops.render.render(write_still=True)


def main():
    argv = sys.argv
    only = set()
    if "--" in argv:
        args = argv[argv.index("--") + 1 :]
        only = {a.removesuffix(".png") for a in args if a}
    if os.environ.get("MM_ONLY"):
        only |= {a.strip().removesuffix(".png") for a in os.environ["MM_ONLY"].split(",") if a.strip()}

    render_environment_backdrops(only)
    render_3d_props_and_icons(only)
    render_multi_tier_boxes(only)
    render_storytelling_banners(only)
    print("render_rework.py complete!")


if __name__ == "__main__":
    main()
