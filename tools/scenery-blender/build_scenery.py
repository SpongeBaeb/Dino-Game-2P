"""DinoJam 배경의 화산과 언덕을 블렌더로 만들고 시간대별로 렌더합니다.

  blender -b --factory-startup -P build_scenery.py -- <출력 폴더> [volcano|hills|menu-volcano|menu-hills ...] [--draft]

투명 PNG를 출력하고, compose_scenery.py가 하늘과 합쳐 게임용 webp로 만듭니다.
1 블렌더 단위 = 그림 100px. 언덕은 가로로 주기 함수라 이음새 없이 반복됩니다.
"""
import bpy, sys, math, random, os
from mathutils import Vector, geometry, noise, bvhtree

args = sys.argv[sys.argv.index('--') + 1:]
DRAFT = '--draft' in args
ONLY = [a[7:] for a in args if a.startswith('--mood=')]
args = [a for a in args if not a.startswith('--')]
OUT, JOBS = os.path.abspath(args[0]), args[1:] or ['volcano', 'hills', 'menu-volcano', 'menu-hills']
MOODS = ONLY or ['day', 'dusk', 'eruption', 'night']

# 시간대: 해 색/세기, 하늘빛 색/세기, 언덕 안개색
MOOD = {
    'day':      dict(sun=(1, .95, .84), power=2.35, sky=(.66, .82, 1), fill=.72, haze=(.27, .62, .70), hot=0, veil=0),
    'dusk':     dict(sun=(1, .66, .40), power=2.3, sky=(.86, .60, .72), fill=.66, haze=(.72, .40, .34), hot=0, veil=.10),
    'eruption': dict(sun=(1, .30, .22), power=.85, sky=(.70, .30, .44), fill=.66, haze=(.19, .060, .090), hot=1, veil=.44),
    'night':    dict(sun=(.55, .68, 1), power=1.25, sky=(.25, .36, .80), fill=.62, haze=(.06, .11, .30), hot=0, veil=.10),
}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = 16 if DRAFT else 96
    s.cycles.use_denoising = True
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
        try: prefs.compute_device_type = kind
        except TypeError: continue
        prefs.refresh_devices()
        if any(d.type == kind for d in prefs.devices):
            for d in prefs.devices: d.use = d.type == kind
            s.cycles.device = 'GPU'
            print('GPU', kind)
            break
    s.render.film_transparent = True
    s.view_settings.view_transform = 'Standard'
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.world = bpy.data.worlds.new('sky')
    s.world.use_nodes = True
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    s.collection.objects.link(sun)
    sun.data.angle = .12
    sun.rotation_euler = Vector((-.62, .62, -.72)).to_track_quat('-Z', 'Y').to_euler()  # 달과 같은 오른쪽 위에서 비춥니다
    return s


def camera(s, w, h, cx, cv, pitch, scale=1.0):
    """화면 가운데가 (cx, 높이 cv)인 정사영 카메라. w, h는 픽셀"""
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    s.collection.objects.link(cam)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = max(w, h) / 100 / scale
    cam.data.clip_end = 300
    up, look = Vector((0, math.sin(pitch), math.cos(pitch))), Vector((0, math.cos(pitch), -math.sin(pitch)))
    cam.location = Vector((cx, 0, 0)) + up * cv - look * 100
    cam.rotation_euler = (math.pi / 2 - pitch, 0, 0)
    s.camera = cam
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.resolution_percentage = 50 if DRAFT else 100


def material(name, haze=0.0, rough=.9):
    """면마다 칠한 색(col)에 거리 안개를 섞은 재질"""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    out, mix = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeMixShader')
    bsdf, em, at = n.new('ShaderNodeBsdfPrincipled'), n.new('ShaderNodeEmission'), n.new('ShaderNodeAttribute')
    at.attribute_name = 'col'
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Specular IOR Level'].default_value = .15
    em.name = 'haze'
    mix.name, m['haze'] = 'veil', haze
    l.new(at.outputs['Color'], bsdf.inputs['Base Color'])
    l.new(bsdf.outputs[0], mix.inputs[1])
    l.new(em.outputs[0], mix.inputs[2])
    l.new(mix.outputs[0], out.inputs[0])
    return m


def mesh(name, verts, faces, colors, mat, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    a = me.color_attributes.new('col', 'FLOAT_COLOR', 'CORNER')
    for p, c in zip(me.polygons, colors):
        p.use_smooth = smooth
        for i in p.loop_indices:
            a.data[i].color = (*c, 1)
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def lin(hexa):
    v = [int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in v)


def shade(c, k): return tuple(max(0, v * k) for v in c)
def blend(a, b, t): return tuple(x + (y - x) * t for x, y in zip(a, b))
def smooth(a, b, v): t = min(1, max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t)


def light(s, mood):
    m = MOOD[mood]
    sun = bpy.data.objects['sun'].data
    sun.color, sun.energy = m['sun'], m['power']
    bg = s.world.node_tree.nodes['Background']
    bg.inputs[0].default_value, bg.inputs[1].default_value = (*m['sky'], 1), m['fill']
    for mat in bpy.data.materials:
        if mat.node_tree and 'haze' in mat.node_tree.nodes:
            mat.node_tree.nodes['haze'].inputs[0].default_value = (*m['haze'], 1)
            veil = m['veil'] * (.35 if mat.name == 'rock' else 1)
            mat.node_tree.nodes['veil'].inputs[0].default_value = mat['haze'] + veil * (1 - mat['haze'])
    for o in bpy.data.objects:
        if o.name.startswith('crater-light'):
            o.data.energy = o['watt'] * m['hot']


def render(s, name):
    s.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)


# ---------------------------------------------------------------- 화산
RIM_R = 1.36
FOOT = 4.9
# 용암이 흐르는 골: (시작 각도, 끝 각도, 흘러가는 거리, 폭). 각도 0은 정면, +는 오른쪽
CHANNELS = [(-.10, -.20, 5.4, .15), (-.95, -.82, 3.3, .085), (.92, .80, 3.7, .09)]
BRANCH = (.32, 2.3, 5.3, .10)  # 가운데 줄기에서 갈라지는 가지: 끝 각도, 시작 거리, 끝 거리, 폭


def channel_angle(c, r):
    t = min(1, max(0, (r - RIM_R) / (c[2] - RIM_R)))
    return c[0] + (c[1] - c[0]) * t + .05 * math.sin(r * 3.1 + c[0] * 9)


def branch_angle(r):
    t = min(1, max(0, (r - BRANCH[1]) / (BRANCH[2] - BRANCH[1])))
    return channel_angle(CHANNELS[0], BRANCH[1]) + (BRANCH[0] - channel_angle(CHANNELS[0], BRANCH[1])) * (t ** .7) + .03 * math.sin(r * 4)


def groove(r, a):
    """용암 골의 깊이"""
    d = 0
    for c in CHANNELS:
        d = max(d, math.exp(-((a - channel_angle(c, r)) * max(r, 1) / .24) ** 2) * (1 if c is CHANNELS[0] else .7))
    if r > BRANCH[1]:
        d = max(d, .8 * math.exp(-((a - branch_angle(r)) * r / .22) ** 2))
    return d


def volcano_height(x, y):
    r = math.hypot(x, y * 1.12)
    a = math.atan2(x, -y)
    rim = 6.36 + .13 * noise.noise((math.sin(a) * 2.2, math.cos(a) * 2.2, 3)) + .10 * math.sin(a * 5 + 1)
    rim -= .20 * math.exp(-((a + .10) / .30) ** 2)      # 정면이 낮아 용암이 넘쳐흐릅니다
    rim += .20 * smooth(1.6, 2.8, abs(a))               # 뒤쪽 벽은 조금 높습니다
    if r < RIM_R:
        return rim - 1.5 * smooth(0, .75, (RIM_R - r) / RIM_R)
    s = (r - RIM_R) / (FOOT - RIM_R)
    if s < 1:
        z = 2.95 + (rim - 2.95) * (1 - s) ** 1.22
    else:
        z = 2.95 - .55 * (s - 1) * 3.5
    # 봉우리에서 뻗어 내리는 능선과 골
    n = noise.noise((math.sin(a) * 3.3, math.cos(a) * 3.3, r * .16))
    n2 = noise.noise((math.sin(a) * 7.5, math.cos(a) * 7.5, r * .45 + 9))
    amp = smooth(0, .35, s) * (1 - .45 * smooth(.8, 1.3, s))
    z += amp * (.62 * (1 - 2 * abs(n)) - .30 + .30 * n2)
    z += .16 * amp * noise.noise((x * 1.7, y * 1.7, 5))
    return z - .24 * groove(r, a) * smooth(0, .12, s)


def build_volcano():
    rnd = random.Random(12)
    pts, cell = [], {}
    def add(x, y, gap):
        g = .2
        k = int(gap / g) + 1
        i, j = int(x // g), int(y // g)
        for u in range(i - k, i + k + 1):
            for v in range(j - k, j + k + 1):
                for (px, py) in cell.get((u, v), ()):
                    if (px - x) ** 2 + (py - y) ** 2 < gap * gap: return
        cell.setdefault((i, j), []).append((x, y))
        pts.append(Vector((x, y)))
    for k in range(34):  # 분화구 테두리는 또렷하게
        a = k / 34 * math.tau + rnd.uniform(-.04, .04)
        rr = RIM_R + rnd.uniform(-.03, .05)
        add(rr * math.sin(a), -rr * math.cos(a) / 1.12, .1)
        add(rr * .86 * math.sin(a), -rr * .86 * math.cos(a) / 1.12, .1)
    for _ in range(90000):
        r, a = 9.5 * math.sqrt(rnd.random()), rnd.uniform(0, math.tau)
        x, y = r * math.sin(a), -r * math.cos(a)
        if y > 3.2: continue
        add(x, y, .17 + .22 * smooth(1.2, 5, r))
    v2, _, tris, *_ = geometry.delaunay_2d_cdt(pts, [], [], 0, 1e-5)
    verts = [(p.x, p.y, volcano_height(p.x, p.y)) for p in v2]
    rock = [lin(h) for h in ('#7d5c49', '#8d6a50', '#6d5046', '#94694c', '#775a50')]
    ash, snow, snow2 = lin('#4d4149'), lin('#e6eef6'), lin('#cddaea')
    moss, moss2, inner = lin('#5f8f4e'), lin('#4c8052'), lin('#5a3230')
    faces, cols = [], []
    for t in tris:
        t = list(t)
        c = sum((Vector(verts[i]) for i in t), Vector()) / 3
        nrm = (Vector(verts[t[1]]) - Vector(verts[t[0]])).cross(Vector(verts[t[2]]) - Vector(verts[t[0]]))
        if nrm.z < 0: t.reverse(); nrm = -nrm
        nrm.normalize()
        r, a = math.hypot(c.x, c.y * 1.12), math.atan2(c.x, -c.y)
        col = shade(rnd.choice(rock), rnd.uniform(.86, 1.12))
        col = blend(col, ash, .55 * smooth(.25, .75, noise.noise((c.x * .8, c.y * .8, 21)) + .5 * groove(r, a)))
        line = 5.50 + .42 * noise.noise((math.sin(a) * 6, math.cos(a) * 6, 2)) + .30 * math.sin(a * 11) * .6
        if r < RIM_R * .88: col = shade(inner, rnd.uniform(.7, 1.2))
        elif c.z > line and groove(r, a) < .55 + rnd.uniform(-.1, .2): col = blend(snow, snow2, rnd.random())
        elif c.z < 3.75 + .7 * noise.noise((c.x * .6, c.y * .6, 30)) and nrm.z > .60:
            col = shade(blend(moss, moss2, rnd.random()), rnd.uniform(.85, 1.1))
        faces.append(t); cols.append(col)
    o = mesh('volcano', verts, faces, cols, material('rock', .06))
    # 기슭의 바위
    boulders = bpy.data.materials['rock']
    for _ in range(46):
        a, r = rnd.uniform(-1.5, 1.5), rnd.uniform(3.6, 5.6)
        x, y = r * math.sin(a), -r * math.cos(a) / 1.12
        rock_at((x, y, volcano_height(x, y) + .02), rnd.uniform(.08, .20), rnd, shade(rnd.choice(rock), rnd.uniform(.9, 1.2)), boulders)
    for i, (z, w, pos) in enumerate([(7.4, 420, -.6), (6.0, 160, 0)]):
        p = bpy.data.objects.new(f'crater-light{i}', bpy.data.lights.new(f'crater-light{i}', 'POINT'))
        p.data.color, p.data.shadow_soft_size = (1, .22, .10), .5
        p.location, p['watt'] = (0, pos, z), w
        bpy.context.scene.collection.objects.link(p)
    return o


def rock_at(loc, size, rnd, color, mat):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=size, location=loc)
    o = bpy.context.object
    for v in o.data.vertices: v.co *= rnd.uniform(.75, 1.2)
    o.scale = (rnd.uniform(.9, 1.4), 1, rnd.uniform(.65, .95))
    o.rotation_euler.z = rnd.uniform(0, 6)
    paint(o, lambda p: shade(color, rnd.uniform(.88, 1.1)), mat)
    return o


def paint(o, fn, mat):
    a = o.data.color_attributes.new('col', 'FLOAT_COLOR', 'CORNER')
    for p in o.data.polygons:
        c = fn(p)
        for i in p.loop_indices: a.data[i].color = (*c, 1)
    o.data.materials.append(mat)


def build_lava(volcano):
    """골을 따라 흐르는 용암. 지형 위에 붙인 두 겹의 띠(바깥 빨강, 안쪽 주황)입니다"""
    dg = bpy.context.evaluated_depsgraph_get()
    tree = bvhtree.BVHTree.FromObject(volcano, dg)
    rnd = random.Random(4)
    made = []
    def ground(x, y): return tree.ray_cast(Vector((x, y, 50)), Vector((0, 0, -1)))[0].z
    def ribbon(name, angle, r0, r1, width, color, lift, taper, wide):
        verts, faces, n = [], [], int((r1 - r0) / .035)
        for i in range(n + 1):
            t = i / n
            r = r0 + (r1 - r0) * t
            wob = 1 + .28 * noise.noise((r * 5.5, width * 40, 1)) + .16 * noise.noise((r * 13, width * 40, 7))
            w = width * wide * wob * ((1 - t) ** .6 if taper else 1 + .5 * t)
            a = angle(r)
            for j in range(7):
                q = a + (j / 6 - .5) * 2 * w / r
                x, y = r * math.sin(q), -r * math.cos(q) / 1.12
                verts.append((x, y - lift * .8, ground(x, y) + lift))
            if i:
                b = i * 7
                faces += [(b + j, b + j + 1, b + j - 6, b + j - 7) for j in range(6)]
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        nt.nodes.clear()
        e, o = nt.nodes.new('ShaderNodeEmission'), nt.nodes.new('ShaderNodeOutputMaterial')
        e.inputs[0].default_value = (*lin(color), 1)
        nt.links.new(e.outputs[0], o.inputs[0])
        made.append(mesh(name, verts, faces, [(1, 1, 1)] * len(faces), m))
    paths = [(lambda r, c=c: channel_angle(c, r), RIM_R - .10, c[2], c[3], i > 0) for i, c in enumerate(CHANNELS)]
    paths.append((branch_angle, BRANCH[1], BRANCH[2], BRANCH[3], False))
    for i, (ang, r0, r1, w, taper) in enumerate(paths):
        ribbon(f'lava{i}', ang, r0, r1, w, '#ff4436', .045, taper, 1)
        ribbon(f'lava{i}hot', ang, r0, r1, w, '#ffa468', .075, taper, .52)
    return made


def do_volcano(menu):
    s = reset()
    v = build_volcano()
    pitch = math.radians(7)
    # 분화구 정면 테두리가 게임의 CRATER(그림 px 890, 244) 바로 위에 오도록 맞춥니다
    if menu: camera(s, 1920, 960, (960 - 1310) / 112, (985 - 480) / 112 - .1, pitch, 1.12)
    else: camera(s, 1760, 880, -.10, 4.4, pitch)
    if not menu:  # 게임 좌표로 본 정면 테두리: scenery.js의 RIM
        rim = []
        for k in range(-9, 10):
            a = k / 9 * 1.62
            x, y = RIM_R * math.sin(a), -RIM_R * math.cos(a) / 1.12
            up = volcano_height(x, y) * math.cos(pitch) + y * math.sin(pitch)
            rim.append([round((880 + (x + .10) * 100) / 2 - 40), round((440 - (up - 4.4) * 100) / 2 - 14)])
        print('RIM', rim)
    lava = build_lava(v)
    for o in lava: o.hide_render = True
    if menu:
        light(s, 'day'); render(s, 'menu-volcano-day'); return
    for m in MOODS:
        light(s, m); render(s, f'volcano-{m}')
    # 용암만 따로: 화산은 가리개로만 씁니다
    for o in bpy.data.objects:
        if o.type == 'MESH': o.is_holdout = o not in lava
    for o in lava: o.hide_render = False
    light(s, 'eruption'); render(s, 'lava')
    for o in bpy.data.objects:
        if o.type == 'MESH': o.is_holdout = False
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'volcano.blend'))


# ---------------------------------------------------------------- 언덕
PITCH = math.radians(24)
SP, CP = math.sin(PITCH), math.cos(PITCH)
# 능선: 깊이, 화면 높이, 물결(진폭, 가로 반복 수, 위상), 칸 크기, 밝은 칸/어두운 칸, 안개
LAYERS = [
    dict(name='far', y=16, v=3.13, waves=[(.13, 2, .4), (.10, 3, 2.1), (.05, 7, 1)], tile=.46, a='#5fbf93', b='#4fae88', haze=.30, bend=.35, skew=.25),
    dict(name='mid', y=8, v=2.45, waves=[(.30, 2, 3.5), (.20, 3, .3), (.06, 5, 2)], tile=.62, a='#6cc765', b='#54b05c', haze=.12, bend=.6, skew=-.35),
    dict(name='front', y=0, v=1.62, waves=[(.42, 1, 1.0), (.36, 2, 5.2), (.12, 5, .6)], tile=.80, a='#8bcb48', b='#6eb53e', haze=0, bend=.9, skew=.45),
]


def ridge(l, x, L):
    return l['v'] + sum(a * math.sin(math.tau * k * x / L + p) for a, k, p in l['waves'])


def hill_point(l, x, t, L):
    """능선에서 카메라 쪽으로 t만큼 내려온 곳. 앞으로 갈수록 가팔라지는 둥근 언덕입니다"""
    yc = l['y'] + l['bend'] * math.sin(math.tau * 2 * x / L + l['v'] * 5)
    R = 3.2
    q = t - PITCH * R  # t=0이 화면에서 보이는 능선이 되게 접선을 카메라 각도에 맞춥니다
    ang = min(max(q / R, -1.1), .85)
    fwd, drop = R * math.sin(ang), R * (1 - math.cos(ang))
    if q / R > .85: fwd += (q - .85 * R) * math.cos(.85); drop += (q - .85 * R) * math.sin(.85)
    fwd0, drop0 = -R * SP, R * (1 - CP)
    y = yc - fwd + fwd0
    z0 = (ridge(l, x, L) - yc * SP) / CP
    swell = .10 * smooth(0, 1.5, t) * math.sin(math.tau * 4 * x / L + t * 1.3 + l['v'])
    return Vector((x, y, z0 - drop + drop0 + swell))


def build_hills(L, lift=0):
    LAYERS[0]['v'] += lift
    rnd = random.Random(31)
    mats = {}
    for l in LAYERS:
        n = round(L / l['tile'] / 2) * 2
        size, sub = L / n, 5
        ext = math.ceil(8 / size)
        i0, i1, j0, j1 = -ext, n + ext, -3, math.ceil(6.5 / size)
        ca, cb = lin(l['a']), lin(l['b'])
        nx, nt = (i1 - i0) * sub + 1, (j1 - j0) * sub + 1
        verts = [hill_point(l, (i0 + i / sub) * size + l['skew'] * (j0 + j / sub) * size, (j0 + j / sub) * size, L) for j in range(nt) for i in range(nx)]
        tone = {}
        faces, cols = [], []
        for j in range(nt - 1):
            for i in range(nx - 1):
                key = ((i // sub + i0) % n, j // sub)
                if key not in tone: tone[key] = shade(ca if (sum(key) % 2) else cb, rnd.uniform(.94, 1.05))
                b = j * nx + i
                faces.append((b, b + nx, b + nx + 1, b + 1)); cols.append(tone[key])
        mats[l['name']] = material(l['name'], l['haze'])
        o = mesh(l['name'], verts, faces, cols, mats[l['name']], True)
        o.data.update()
        if o.data.polygons[0].normal.z < 0: o.data.flip_normals()

    far, mid, front = LAYERS
    def put(fn, l, u, t, *a, **k):
        x = u * L
        copies = [x] + ([x + L] if x < 3 else []) + ([x - L] if x > L - 3 else [])
        seed = rnd.random()
        for c in copies: fn(hill_point(l, c, t, L), mats[l['name']], random.Random(seed), *a, **k)
    # 야자수: 비대칭으로 드문드문. 뒤쪽 능선에는 작게
    for u, t, h, lean in [(.055, .10, 1.12, .16), (.083, .22, .92, -.20), (.475, .12, 1.05, -.15), (.70, .10, .86, .2)]:
        put(palm, mid, u, t, h, lean)
    for u, h, lean in [(.30, .60, .12), (.325, .72, -.1), (.60, .66, .15), (.875, .74, -.12), (.90, .58, .15), (.922, .66, .05)]:
        put(palm, far, u, .06, h, lean)
    for l, u, t, r in [(mid, .10, .12, .22), (mid, .455, .1, .2), (mid, .72, .1, .24), (far, .285, .05, .16), (far, .62, .05, .17), (far, .94, .05, .17),
                       (far, .13, .04, .15), (mid, .93, .12, .22), (front, .39, .1, .27), (front, .86, .12, .25), (far, .47, .05, .14)]:
        put(bush, l, u, t, r)
    for u, t, h in [(.215, .12, .42), (.565, .1, .46), (.965, .14, .40)]:
        put(cycad, front, u, t, h)
    for l, u, t, r in [(front, .235, .3, .14), (front, .41, .25, .16), (mid, .25, .2, .14), (front, .80, .5, .17), (mid, .79, .25, .13), (far, .77, .1, .1)]:
        put(lambda p, m, q, size: rock_at(p + Vector((0, 0, size * .3)), size, q, lin('#a3a49b'), m), l, u, t, r)


def palm(p, mat, rnd, h, lean):
    ring, segs = 7, 7
    verts, faces, cols = [], [], []
    trunk = [lin('#c79a63'), lin('#ad7f50')]
    def mid(t): return p + Vector((lean * h * t * t * 1.3, 0, h * t - .06))
    for i in range(segs):  # 마디마다 위가 벌어진 줄기
        a, b, r = mid(i / segs), mid((i + 1) / segs), .062 * h ** .7 * (1 - .4 * i / segs)
        k = len(verts)
        for c, w in ((a, r * .82), (b, r * 1.12)):
            verts += [c + Vector((w * math.cos(q / ring * math.tau), w * math.sin(q / ring * math.tau), 0)) for q in range(ring)]
        faces += [(k + q, k + (q + 1) % ring, k + ring + (q + 1) % ring, k + ring + q) for q in range(ring)]
        faces.append(tuple(range(k + ring, k + ring * 2)))
        cols += [trunk[i % 2]] * (ring + 1)
    top = mid(1)
    mesh('trunk', verts, faces, cols, mat)
    fronds(top, mat, rnd, h * .52, 9, .1)
    for q in range(3):
        rock_at(top + Vector((math.cos(q * 2.1 + 4) * .05 * h, -.05 * h, -.05 * h)), .042 * h, rnd, lin('#7a5230'), mat)


def fronds(top, mat, rnd, length, count, rise):
    greens = [lin('#3fa65a'), lin('#2f8f52'), lin('#56b85c')]
    verts, faces, cols = [], [], []
    for f in range(count):
        a = f / count * math.tau + rnd.uniform(-.2, .2)
        d, side = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
        long, green, n = length * rnd.uniform(.85, 1.12), rnd.choice(greens), 7
        def spine(t): return top + d * long * (t - .12 * t * t) + Vector((0, 0, long * (rise * 4 * t + .45 * t - 1.35 * t * t)))
        for i in range(n):  # 톱니처럼 갈라진 잎
            t0, t1 = i / n, (i + 1) / n
            w = long * .23 * math.sin(math.pi * min(1, .16 + t1 * .84)) ** .7 + .01
            for s in (-1, 1):
                k = len(verts)
                tip = spine(min(1, t1 + .10)) + side * s * w + Vector((0, 0, -w * .55))
                verts += [spine(t0), spine(t1), tip, spine(t0) + side * s * w * .45 + Vector((0, 0, -w * .22))]
                faces.append((k, k + 1, k + 2, k + 3)); cols.append(shade(green, 1.12 if s > 0 else .86))
    mesh('fronds', verts, faces, cols, mat)


def cycad(p, mat, rnd, h):
    fronds(p + Vector((0, 0, h * .12)), mat, rnd, h * .85, 10, .22)
    rock_at(p + Vector((0, -.02, h * .08)), h * .17, rnd, lin('#9a6b42'), mat)


def bush(p, mat, rnd, r):
    green = lin('#3f9e58')
    for dx, k in ((-.95, .72), (0, 1), (.9, .8)):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r * k, location=p + Vector((dx * r, rnd.uniform(-.05, .05), r * k * .35)))
        o = bpy.context.object
        o.scale.z = .85
        for v in o.data.vertices: v.co *= rnd.uniform(.94, 1.06)
        paint(o, lambda q: shade(green, rnd.uniform(.92, 1.12)), mat)


def do_hills(menu):
    s = reset()
    L, hpx = (38.4, 424) if menu else (32.4, 423)
    build_hills(L, .2 if menu else 0)
    camera(s, round(L * 100), hpx, L / 2, hpx / 200, PITCH)
    for m in ['day'] if menu else MOODS:
        light(s, m); render(s, ('menu-hills-' if menu else 'hills-') + m)
    if not menu:
        light(s, 'day')
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hills.blend'))


for job in JOBS:
    (do_hills if 'hills' in job else do_volcano)(job.startswith('menu'))
print('BUILD OK')
