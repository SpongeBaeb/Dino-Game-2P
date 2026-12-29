"""Checkered grass with lava streams around the podium. Run by podium.py in ground mode."""
import random
random.seed(7)
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'OPTIX'; prefs.refresh_devices()
for d in prefs.devices: d.use = d.type == 'OPTIX'
S.cycles.device = 'GPU'
# wide frame: css x -272..1528 (same as the scenery picture), y 101..720; podium centre is css x 942
FW, FH = 1800, 619
cam.data.ortho_scale = FW / 100
cam.location = bottom + up * (H / 200 - .06 - (FH - H) / 200) - fw * 20 + Vector((628 - 942, 0, 0)) / 100
S.render.resolution_x, S.render.resolution_y = FW, FH
FRONT = -.05 - (D + .5) / 2     # y of the podium's front edge
XL, XR = -12.2, 6.2

def colmat(name, rough=.85, bump=0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n = m.node_tree; b = next(q for q in n.nodes if q.type == 'BSDF_PRINCIPLED')
    a = n.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'col'
    n.links.new(a.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough
    b.inputs['Specular IOR Level'].default_value = .2
    return m
def lin(h): return tuple(((int(h[i:i+2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (1, 3, 5))
def mesh(name, verts, faces, cols, m, smooth=False, bevel=0):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces)
    a = me.color_attributes.new('col', 'FLOAT_COLOR', 'CORNER')
    for p, c in zip(me.polygons, cols):
        p.use_smooth = smooth
        for i in p.loop_indices: a.data[i].color = (*c, 1)
    me.materials.append(m); o = bpy.data.objects.new(name, me); S.collection.objects.link(o)
    if bevel:
        q = o.modifiers.new('b', 'BEVEL'); q.width = bevel; q.segments = 1; q.limit_method = 'ANGLE'
    return o
def rock(x, y, z, r, c, m, squash=.7):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r)
    for v in bm.verts: v.co *= random.uniform(.75, 1.2); v.co.z *= squash; v.co += Vector((x, y, z))
    vs = [tuple(v.co) for v in bm.verts]; bm.verts.index_update(); fs = [[v.index for v in f.verts] for f in bm.faces]; bm.free()
    return mesh('rock', vs, fs, [tuple(k * random.uniform(.8, 1.2) for k in c) for _ in fs], m)

M = colmat('grass', .9); B = colmat('blade', .8)
g1, g2 = lin('#34562f'), lin('#294a31')
raw = [([(-3.55, 1.6), (-3.6, .7), (-3.45, -.2), (-3.9, -1.1), (-3.3, -1.9), (-2.3, -2.4), (-2.0, -3.2), (-2.6, -5)], .13, .27),
       ([(3.9, 1.6), (3.6, .6), (3.75, -.4), (3.3, -1.2), (3.1, -1.75), (2.2, -2.3), (2.0, -3.0), (2.5, -5)], .12, .25),
       ([(-10.2, 1.6), (-10.6, .7), (-10.0, -.2), (-9.2, -1.0), (-9.6, -1.8), (-8.6, -2.5), (-8.9, -5)], .12, .26),
       ([(-3.9, -1.1), (-4.9, -1.5), (-5.5, -2.1), (-6.4, -2.3), (-6.7, -3.0), (-6.4, -5)], .10, .19)]
segs = []
for q, w0, w1 in raw:
    P = [Vector(q[0])] + [Vector(v) for v in q] + [Vector(q[-1])]; line = []
    for i in range(1, len(P) - 2):
        for t in (0, .2, .4, .6, .8):
            a, b, c, d = P[i-1:i+3]
            line.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    for i in range(len(line) - 1):
        w = w0 + (w1 - w0) * i / len(line); a, b = line[i], line[i+1]; e = b - a
        segs.append((a.x, a.y, e.x, e.y, e.length_squared or 1e-9, w))
def sd(x, y):
    m = 9
    for ax, ay, ex, ey, l2, w in segs:
        if abs(ay - y) > 1.2: continue
        t = max(0, min(1, ((x - ax) * ex + (y - ay) * ey) / l2)); m = min(m, math.hypot(x - ax - ex * t, y - ay - ey * t) - w)
    return m + (.035 * math.sin(x * 9 + y * 5) + .02 * math.sin(x * 21 - y * 17) if m < 1 else 0)
def hz(x, y):
    k = min(1, max(0, (max(abs(x) - 3.1, FRONT - .25 - y, 0)) / 1.6)); k = k * k * (3 - 2 * k)
    return k * (.13 * math.sin(x * .62 + 1) + .07 * math.sin(x * 1.3 + y) + .03) - .01
nx, ny = 690, 300; vs, fs, cs, qs = [], [], [], []; F = 3
for j in range(ny + 1):
    for i in range(nx + 1):
        x, y = XL + (XR - XL) * i / nx, -6 + 7.3 * j / ny
        q = sd(x, y); z = hz(x, y)
        qs.append(q); u = min(1, max(0, (q + .06) / .14)); u = u * u * (3 - 2 * u)
        vs.append((x, y, z - .12 * (1 - u) + .03 * u * (1 - min(1, max(0, q - .08) / .25)) if q < 1 else z))
for j in range(ny):
    for i in range(nx):
        a = j * (nx + 1) + i; fs.append((a, a + 1, a + nx + 2, a + nx + 1))
        c = g1 if (i // (10 * F) + j // (12 * F)) % 2 else g2
        q = sd(XL + (XR - XL) * (i + .5) / nx, -6 + 7.3 * (j + .5) / ny)
        if q < 0:
            c = lin('#33222b')
        elif q < .5:
            soil = tuple(k * random.uniform(.85, 1.15) for k in lin('#33222b')); t = min(1, max(0, (q - .1) / .3)); c = tuple(u + (v - u) * t for u, v in zip(soil, c))
        cs.append(c)
hill = mesh('hill', vs, fs, cs, M, True)
L = colmat('river', .5); n = L.node_tree; b = next(q for q in n.nodes if q.type == 'BSDF_PRINCIPLED'); a = next(q for q in n.nodes if q.type == 'ATTRIBUTE')
n.links.new(a.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1
for l in list(b.inputs['Base Color'].links): n.links.remove(l)
b.inputs['Base Color'].default_value = (0, 0, 0, 1)
keep = [f for f in fs if min(qs[k] for k in f) < .1]; ids = {k: n for n, k in enumerate(sorted({k for f in keep for k in f}))}
pool = mesh('lava', [(vs[k][0], vs[k][1], hz(vs[k][0], vs[k][1]) - .06) for k in ids], [tuple(ids[k] for k in f) for f in keep], [(0, 0, 0)] * len(keep), L, True)
back = list(ids); e, m = lin('#ff5208'), lin('#ffc53e'); at = pool.data.color_attributes['col']
for lp in pool.data.loops:
    t = min(1, max(0, (-qs[back[lp.vertex_index]] + .01) / .11)); at.data[lp.index].color = (*(p + (q - p) * t for p, q in zip(e, m)), 1)
for ax, ay, ex, ey, l2, w in segs[::4]:
    if ay < -4.5 or ay > 1.2: continue
    l = bpy.data.lights.new('g', 'POINT'); l.energy = 3.2; l.color = (1, .4, .1); l.shadow_soft_size = .25; l.specular_factor = 0
    o = bpy.data.objects.new('g', l); o.location = (ax, ay, .3); o.visible_glossy = False; S.collection.objects.link(o)
bv, bf, bc = [], [], []
def tuft(x, y, s, n=7):
    if sd(x, y) < .16: return
    z = hz(x, y) - .01
    for i in range(n):
        a = (i / (n - 1) - .5) * 1.5 + random.uniform(-.12, .12); h = s * (1 - .35 * abs(a)) * random.uniform(.85, 1.15); w = s * .13
        px, py = x + a * s * .28, y + random.uniform(-.05, .05); k = len(bv); lean = math.sin(a) * h * .75
        fwd = -random.uniform(.02, .12) * h
        bv.extend([(px - w, py, z), (px + w, py, z), (px + w * .7 + lean * .45, py + fwd * .4, z + h * .55), (px - w * .7 + lean * .45, py + fwd * .4, z + h * .55), (px + lean, py + fwd, z + h)])
        bf.extend([(k, k + 1, k + 2, k + 3), (k + 3, k + 2, k + 4)])
        c = tuple(q * random.uniform(.8, 1.35) for q in lin('#43702f')); bc.extend([c, tuple(q * 1.25 for q in c)])
x = -3.05
while x < 3.05:          # skirt of grass that hides the foot of the podium
    tuft(x, FRONT - .05 - random.uniform(0, .07) + (.3 if abs(x) > 2.7 else 0), random.uniform(.16, .3)); x += random.uniform(.13, .24)
for sx in (-1, 1):
    for q in range(7): tuft(sx * random.uniform(2.9, 3.1), FRONT + .3 + q * .22, random.uniform(.24, .4))
for _ in range(150):
    x, y = random.uniform(XL, XR), random.uniform(-4.3, 1.2)
    if abs(x) < 3.1 and y > FRONT - .2: continue
    tuft(x, y, random.uniform(.12, .24), 5)
mesh('blades', bv, bf, bc, B)
R = colmat('stone', .85)
for x, y, r in ((-3.3, FRONT + .12, .2), (3.25, FRONT + .1, .24), (3.62, FRONT + .3, .15), (-8.2, FRONT - .8, .2), (-5.2, FRONT - 1.5, .14), (1.7, FRONT - .9, .12)):
    if sd(x, y) > r: rock(x, y, hz(x, y) + r * .2, r, lin('#54496a'), R)
for ax, ay, ex, ey, l2, w in segs[1::3]:        # dark stones along the banks
    if not -4.2 < ay < 1.2: continue
    for sg in (-1, 1):
        if random.random() < .6:
            ln = math.sqrt(l2); z = w + random.uniform(.07, .16); x, y = ax - ey / ln * sg * z, ay + ex / ln * sg * z; r = random.uniform(.05, .12)
            if sd(x, y) > .02 and not (abs(x) < 3.05 and y > FRONT - .1): rock(x, y, hz(x, y) + r * .15, r, lin('#43303c'), R)
# warm light spilling from behind the volcano, cool moon elsewhere
area((-7, 6, 5), 5, 260, (1, .45, .2), (-6, -1, 0)); area((-8, -7, 7), 5, 420, (.55, .65, 1), (-7, -1, 0))
