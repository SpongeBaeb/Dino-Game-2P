"""DinoJam 3D podium. Run: python podium.py OUT_DIR ASSETS_DIR [scale_percent] [samples] [night|ground]
or, without the bpy module: blender -b --factory-startup -P podium.py -- OUT_DIR ASSETS_DIR ...
night = lit by the volcano. ground = night, plus the grass and lava streams of ground.py in one wide picture
(assets/podium_ground.webp was made with: 150 192 ground)."""
import bpy, bmesh, math, sys, json
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
import os
if '--' in sys.argv: sys.argv = ['podium.py'] + sys.argv[sys.argv.index('--') + 1:]
OUT, ASSETS = sys.argv[1], sys.argv[2]
PCT = int(sys.argv[3]) if len(sys.argv) > 3 else 200
SAMPLES = int(sys.argv[4]) if len(sys.argv) > 4 else 96
GROUND = len(sys.argv) > 5 and sys.argv[5] == 'ground'
NIGHT = GROUND or len(sys.argv) > 5 and sys.argv[5] == 'night'   # lit by the volcano, with lava in the plinth
NAME = 'podium_ground' if GROUND else 'podium3d_night' if NIGHT else 'podium3d'
W, H = 600, 560            # css px covered by the picture, 100 px = 1 unit
TILT = math.radians(16)

bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene

def mat(name, color, metal=0, rough=.3, coat=0, emit=0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    c = [((int(color[i:i+2], 16) / 255) + .055) / 1.055 for i in (1, 3, 5)]
    c = [max(0, v) ** 2.4 for v in c] + [1]
    b.inputs['Base Color'].default_value = c
    b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .08
    if emit:
        b.inputs['Emission Color'].default_value = c; b.inputs['Emission Strength'].default_value = emit
    return m
GOLD, GOLD_D = mat('gold', '#ffc93a', .72, .24), mat('gold_dark', '#f0a01c', .72, .3)
SILV, SILV_D = mat('silver', '#eef4fb', .7, .24), mat('silver_dark', '#b4c4d8', .7, .3)
BRNZ, BRNZ_D = mat('bronze', '#f59a5c', .7, .25), mat('bronze_dark', '#cf7038', .7, .32)
NAVY, TOP, STONE = mat('navy', '#1a2f57', 0, .35, .4), mat('top', '#24407a', 0, .85), mat('stone', '#2c4470', 0, .5, .2)
RUBY, SAPH, EMER = mat('ruby', '#ff2b45', 0, .08, 1, .35), mat('saph', '#2f8bff', 0, .08, 1, .35), mat('emer', '#17c98f', 0, .08, 1, .35)

if NIGHT:
    NAVY, TOP, STONE = mat('navy', '#1b1a38', 0, .3, .5), mat('top', '#2c2850', 0, .8), mat('stone', '#2a2440', 0, .55, .2)
LAVA = mat('lava', '#ff5410', 0, .5, 0, 1.5)

def finish(o, m, bevel=0, seg=3):
    o.data.materials.append(m)
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = .5
        b.harden_normals = True
        for p in o.data.polygons: p.use_smooth = True
    return o

def prism(x, y, z, w, d, h, ch, m, bevel=.03):
    """Box with cut vertical corners, standing on z."""
    a, b = w / 2, d / 2
    pts = [(-a+ch, -b), (a-ch, -b), (a, -b+ch), (a, b-ch), (a-ch, b), (-a+ch, b), (-a, b-ch), (-a, -b+ch)]
    bm = bmesh.new(); f = bm.faces.new([bm.verts.new((px, py, 0)) for px, py in pts])
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(0, 0, h), verts=[v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('prism'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('prism', me); o.location = (x, y, z); S.collection.objects.link(o)
    return finish(o, m, bevel)

def front_panel(x, y, z, w, h, t, m, bevel=.03):
    """Upright plate whose face looks at the camera (-y)."""
    o = prism(x, y, z, w, h, t, .1, m, bevel); o.rotation_euler = (math.pi / 2, 0, 0); return o

def gem(x, y, z, r, m):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=r, location=(x, y, z)); o = bpy.context.object
    o.scale = (1, .55, 1); return finish(o, m)

font = bpy.data.fonts.load(ASSETS + '/fonts/supply-center.regular.ttf')
def number(t, x, y, z, size, m):
    c = bpy.data.curves.new('n', 'FONT'); c.body = t; c.font = font; c.size = size; c.align_x = 'CENTER'; c.align_y = 'CENTER'
    c.extrude = .05; c.bevel_depth = .018; c.bevel_resolution = 2
    o = bpy.data.objects.new('n', c); o.location = (x, y, z); o.rotation_euler = (math.pi / 2, 0, 0); S.collection.objects.link(o)
    c.materials.append(m); return o

def leaf(x, y, z, ang, s, m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=1, location=(x, y, z)); o = bpy.context.object
    o.scale = (.042 * s, .03, .1 * s); o.rotation_euler = (0, ang, 0)
    for p in o.data.polygons: p.use_smooth = True
    return finish(o, m)

def pole(x, y, z, top, m, ball):
    bpy.ops.mesh.primitive_cylinder_add(radius=.034, depth=top - z, location=(x, y, (top + z) / 2)); o = bpy.context.object
    for p in o.data.polygons: p.use_smooth = True
    finish(o, m)
    for r, zz in ((.075, top + .04),):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=(x, y, zz)); o = bpy.context.object
        for p in o.data.polygons: p.use_smooth = True
        finish(o, ball)
    prism(x, y, z, .2, .2, .06, .05, m, .015)

anchors = {}
D = 1.4
def pillar(rank, x, h, m, md, jewel, fwd):
    y = -fwd
    prism(x, y, .16, 1.76, D + .08, .16, .2, md)                # foot
    prism(x, y, .3, 1.64, D - .06, h - .52, .17, m, .035)       # body
    fy = y - (D - .06) / 2
    ph = h - .52 - .12
    front_panel(x, fy + .02, .36 + ph / 2, 1.42, ph, .06, md, .02)   # frame
    front_panel(x, fy + .012, .36 + ph / 2, 1.33, ph - .09, .07, NAVY, .015)
    prism(x, y, h - .25, 1.74, D + .04, .07, .19, md, .02)      # neck
    prism(x, y, h - .19, 1.86, D + .16, .2, .22, m, .045)       # slab
    prism(x, y, h - .02, 1.62, D - .08, .04, .17, TOP, .012)   # standing surface
    for sx in (-.62, .62): gem(x + sx, y - (D + .16) / 2 - .01, h - .09, .05, md)
    gem(x, y - (D + .16) / 2 - .015, h - .09, .075, jewel)
    nz = h - .25 - {1: .53, 2: .42, 3: .35}[rank]
    ny = fy - .1
    number(str(rank), x, ny, nz, {1: 1.0, 2: .8, 3: .62}[rank], m)
    if rank == 1:
        for sd in (-1, 1):
            for i in range(7):
                a = math.radians(-76 + i * 21); rr = .47
                lx, lz = sd * math.cos(a) * rr, math.sin(a) * rr
                leaf(x + lx, ny + .02, nz + lz, sd * (.45 - a), 1, m)
    anchors[f'feet{rank}'] = (x, y + .05, h + .02)
    anchors[f'panel{rank}'] = (x, ny, nz - {1: .5, 2: .33, 3: .26}[rank])
    pz = {1: 5.0, 2: 4.1, 3: 3.86}[rank]
    pole(x - .72, y + .42, h + .02, pz, m, m); anchors[f'pole{rank}'] = (x - .72, y + .42, pz)

prism(0, -.05, 0, 5.72, D + .5, .18, .3, STONE, .03)            # shared plinth
prism(0, -.05, .08 if NIGHT else .1, 5.76, D + .54, .07 if NIGHT else .05, .3, LAVA if NIGHT else GOLD_D, .015)
pillar(2, -1.82, 2.14, SILV, SILV_D, SAPH, 0)
pillar(3, 1.82, 1.92, BRNZ, BRNZ_D, EMER, 0)
pillar(1, 0, 2.5, GOLD, GOLD_D, RUBY, .14)

# camera: straight on, looking slightly down
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); S.collection.objects.link(cam); S.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = W / 100
cam.rotation_euler = (math.pi / 2 - TILT, 0, 0)
up = Vector((0, math.sin(TILT), math.cos(TILT))); fw = Vector((0, math.cos(TILT), -math.sin(TILT)))
bottom = Vector((0, -.05 - (D + .5) / 2, 0))                     # front foot edge
cam.location = bottom + up * (H / 200 - .06) - fw * 20
# light
def area(loc, size, power, color, target=(0, 0, 1.4)):
    l = bpy.data.lights.new('a', 'AREA'); l.energy = power; l.size = size; l.color = color
    o = bpy.data.objects.new('a', l); o.location = loc; o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); S.collection.objects.link(o)
if NIGHT:
    area((-4, -7, 6), 3, 420, (.82, .86, 1)); area((-2, -10, 2.2), 2.5, 250, (1, .93, .88))
    area((3.5, 4, 5), 3, 900, (1, .38, .12)); area((-3.5, 4, 5), 3, 700, (1, .42, .16)); area((5.5, -3, 1), 2, 160, (1, .4, .2))
else:
    area((-5, -6, 7), 3, 620, (1, .95, .85)); area((6, -5, 3), 3, 220, (.75, .88, 1)); area((0, 5, 6), 4, 420, (1, .97, .9)); area((-2, -10, 2.2), 2.5, 260, (1, .98, .94))
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; nt = w.node_tree
bg = next(n for n in nt.nodes if n.type == 'BACKGROUND')
bg.inputs[1].default_value = .55 if NIGHT else 1
# plain studio sky: warm white above, pale blue at the horizon, sand below
tc, sep, ramp = nt.nodes.new('ShaderNodeTexCoord'), nt.nodes.new('ShaderNodeSeparateXYZ'), nt.nodes.new('ShaderNodeValToRGB')
half = nt.nodes.new('ShaderNodeMapRange'); half.inputs[1].default_value = -1
nt.links.new(tc.outputs['Generated'], sep.inputs[0]); nt.links.new(sep.outputs[2], half.inputs[0]); nt.links.new(half.outputs[0], ramp.inputs[0]); nt.links.new(ramp.outputs[0], bg.inputs[0])
e = ramp.color_ramp.elements; e[0].position, e[0].color = .3, (.30, .22, .16, 1); e[1].position, e[1].color = .8, (1, .98, .93, 1)
for p, c in ((.47, (.42, .36, .30, 1)), (.53, (.62, .80, 1, 1))): e.new(p).color = c
if NIGHT:
    for el, c in zip(e, ((.5, .16, .05, 1), (.8, .3, .14, 1), (.75, .4, .45, 1), (.5, .5, .85, 1))): el.color = c

S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = SAMPLES; S.cycles.use_denoising = True
S.render.film_transparent = True
S.view_settings.view_transform = 'Khronos PBR Neutral'
S.render.resolution_x, S.render.resolution_y, S.render.resolution_percentage = W, H, PCT
S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'
S.render.filepath = OUT + '/' + NAME + '.png'
if GROUND:
    exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ground.py'), encoding='utf8').read())
    bpy.context.view_layer.update()
    bpy.ops.render.render(write_still=True)
    sys.exit()

bpy.context.view_layer.update()
px = {}
for k, v in anchors.items():
    c = world_to_camera_view(S, cam, Vector(v)); px[k] = [round(c.x * W, 1), round((1 - c.y) * H, 1)]
json.dump(px, open(OUT + '/anchors.json', 'w'), indent=1); print(px)
bpy.ops.wm.save_as_mainfile(filepath=OUT + '/' + NAME + '.blend')
bpy.ops.render.render(write_still=True)
