"""Shared offline studio. Radii and lengths are metres. Camera basis is Z-up."""

import bpy as b, math, random, json, sys
from math import sin, cos, pi, tau, sqrt
from pathlib import Path
from mathutils import Vector as V, Matrix as M

root = Path(".scratch/bake").resolve()
b.ops.wm.read_factory_settings(use_empty=True)
s = b.context.scene
s.render.engine = "CYCLES"
s.cycles.samples = 8
s.cycles.use_denoising = True
s.cycles.max_bounces = 3
s.cycles.transparent_max_bounces = 4
s.cycles.sample_clamp_indirect = 2
s.render.film_transparent = True
s.render.image_settings.file_format = "PNG"
s.render.image_settings.color_mode = "RGBA"
s.render.resolution_percentage = 100
s.world = b.data.worlds.new("Cool vault")
s.world.color = (0.19, 0.22, 0.32)
s.view_settings.view_transform = "AgX"
s.view_settings.look = "AgX - Medium High Contrast"


def obj(name, data, collection=None):
    o = b.data.objects.new(name, data)
    (collection or s.collection).objects.link(o)
    return o


def camera(center, az, w, h, ppm):
    cam = obj("Projection", b.data.cameras.new("Orthographic"))
    s.camera = cam
    cam.rotation_euler = (pi / 3, 0, az)
    cam.location = V(center) + cam.rotation_euler.to_matrix() @ V((0, 0, 35))
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = w / ppm
    s.render.resolution_x = w
    s.render.resolution_y = h
    return cam


def light(pos, color, power, size=0.5, kind="POINT", aim=(0, 0, 0)):
    data = b.data.lights.new("Votive", kind)
    data.color = color
    data.energy = power
    if kind == "POINT":
        data.shadow_soft_size = size
    elif kind == "AREA":
        data.shape = "DISK"
        data.size = size
    elif kind == "SUN":
        data.angle = size
    o = obj("Light", data)
    o.location = pos
    o.rotation_euler = (V(aim) - V(pos)).to_track_quat("-Z", "Y").to_euler()
    return o


mats = {}


def material(name, color=None, rough=0.5, metal=0, glow=0, scale=9, wear=0.5):
    m = b.data.materials.new(name)
    m.use_nodes = True
    mats[name] = m
    nodes = m.node_tree.nodes
    wire = m.node_tree.links.new

    def node(t):
        return nodes.new("ShaderNode" + t)

    shader = nodes.get("Principled BSDF")
    if glow:
        shader.inputs["Emission Color"].default_value = (*color, 1)
        shader.inputs["Emission Strength"].default_value = glow
    shader.inputs["Roughness"].default_value = rough
    shader.inputs["Metallic"].default_value = metal
    noise = node("TexNoise")
    noise.inputs["Scale"].default_value = scale
    noise.inputs["Detail"].default_value = 6
    noise.inputs["Roughness"].default_value = 0.73
    wire(node("TexCoord").outputs["Object"], noise.inputs["Vector"])
    bump = node("Bump")
    bump.inputs["Strength"].default_value = 0.32 * wear
    bump.inputs["Distance"].default_value = 0.034
    wire(noise.outputs["Fac"], bump.inputs["Height"])
    wire(bump.outputs[0], shader.inputs["Normal"])
    ramp = node("ValToRGB")
    a, z = ramp.color_ramp.elements
    a.position = 0.32
    z.position = 0.68
    a.color = (1 - 0.89 * wear,) * 3 + (1,)
    z.color = (1 + 0.75 * wear,) * 3 + (1,)
    wire(noise.outputs[0], ramp.inputs[0])
    mix = node("MixRGB")
    mix.blend_type = "MULTIPLY"
    mix.inputs[0].default_value = 1
    wire(ramp.outputs[0], mix.inputs[1])
    if color:
        mix.inputs[2].default_value = (*color, 1)
    else:
        d = root / name
        for channel, out in [
            ("baseColor", mix.inputs[2]),
            ("roughness", shader.inputs["Roughness"]),
            ("metallic", shader.inputs["Metallic"]),
        ]:
            f = d / "worn" / ("plane_Plane_" + channel + ".png")
            tex = node("TexImage")
            tex.image = b.data.images.load(
                str(f if f.exists() else d / (channel.lower() + ".png"))
            )
            if channel != "baseColor":
                tex.image.colorspace_settings.name = "Non-Color"
            wire(tex.outputs[0], out)
    wire(mix.outputs[0], shader.inputs["Base Color"])
    for j, n in enumerate(nodes):
        n.location = ((j % 4) * 330, (j // 4) * 460)
    return m


for name in (
    "limestone",
    "iron",
    "brass",
    "cloth",
    "leather",
    "bone",
    "teal",
    "hood",
    "slate",
):
    material(name, scale=24 if name in ["cloth", "teal", "hood"] else 7, wear=0.93)
material("void", (0.008, 0.004, 0.01))
material("silver", (0.63, 0.67, 0.78), 0.23, 0.68)
material("fire", (1, 0.31, 0.045), glow=7)
material("coal", (1, 0.07, 0.005), glow=3)
material("wick", (1, 0.68, 0.22), glow=12)


def render(f):
    s.render.filepath = str(f)
    b.ops.render.render(write_still=True)
