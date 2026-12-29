"""랭크 엠블럼을 블렌더로 만듭니다. 등급이 오르면 뿔, 날개, 보석이 붙습니다.
주제: trex(티라노 얼굴 방패), trike(트리케라톱스), claw(보석을 쥔 발톱), hatch(깨지는 알)

  python emblems.py <저장할 폴더> <주제> [등급,등급 | all] [크기 px] [샘플 수] [blend]
      <등급>.png 를 투명 배경으로 저장합니다. 끝에 blend를 붙이면 .blend 파일도 남깁니다
  pip install bpy pillow (Python 3.13)

정면(+z)을 보는 직교 카메라입니다. x는 오른쪽, y는 위, 1이 얼굴 반 높이쯤입니다.
"""
import math
import sys
from pathlib import Path
import bpy
from mathutils import Vector

OUT = Path(sys.argv[1])
IDS = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'master']
THEME = sys.argv[2]
WHICH = IDS if len(sys.argv) < 4 or sys.argv[3] == 'all' else sys.argv[3].split(',')
SIZE = int(sys.argv[4]) if len(sys.argv) > 4 else 512
SAMPLES = int(sys.argv[5]) if len(sys.argv) > 5 else 96
VIEW = {'bronze': 3.5, 'silver': 3.8, 'gold': 4.3}  # 화면에 담기는 폭. 나머지 등급은 4.5


def linear(color):
    return [((int(color[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (1, 3, 5)] + [1]


def material(name, color, metal=0., rough=.3, coat=0., glow=0., glow_color=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = linear(color)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = .06
    if glow:
        b.inputs['Emission Color'].default_value = linear(glow_color or color)
        b.inputs['Emission Strength'].default_value = glow
    return m


def add(verts, faces, mat, bevel=.012, back=0.):
    """verts, faces로 물체를 만듭니다. back을 주면 바깥 테두리를 뒤로 늘려 두께를 냅니다."""
    verts, faces = list(verts), list(faces)
    if back:
        seen = {}
        for f in faces:
            for a, b in zip(f, f[1:] + f[:1]):
                seen[a, b] = seen.get((a, b), 0) + 1
        rim = [(a, b) for a, b in seen if (b, a) not in seen]
        base = {}
        for a, b in rim:
            for v in (a, b):
                if v not in base:
                    base[v] = len(verts)
                    verts.append((verts[v][0] * .97, verts[v][1] * .97, verts[v][2] - back))
        faces += [(b, a, base[a], base[b]) for a, b in rim]
    me = bpy.data.meshes.new('part')
    me.from_pydata(verts, [], faces)
    me.validate()
    o = bpy.data.objects.new('part', me)
    bpy.context.scene.collection.objects.link(o)
    me.materials.append(mat)
    if bevel:
        mod = o.modifiers.new('bevel', 'BEVEL')
        mod.width, mod.segments, mod.limit_method, mod.angle_limit = bevel, 2, 'ANGLE', .3
    return o


def both(make, *args, **kw):
    """오른쪽과, x를 뒤집은 왼쪽을 함께 만듭니다."""
    for side in (1, -1):
        make(side, *args, **kw)


def blade(side, base, tip, width, mat, bend=0., z=0., rise=.12, tip_z=None, steps=10, belly=.35, bevel=.01):
    """휜 칼날. 가운데 등이 솟아 있어 양쪽 면이 다르게 빛납니다. 뿔, 발톱, 깃, 이빨에 씁니다.
    bend: 휘는 정도(길이에 대한 비율), belly: 가장 넓은 곳의 위치(0이면 뿌리)"""
    a, b = Vector(base), Vector(tip)
    along = b - a
    normal = Vector((-along.y, along.x))
    mid = (a + b) / 2 + normal * bend
    tip_z = z if tip_z is None else tip_z
    verts, faces = [], []
    for i in range(steps + 1):
        t = i / steps
        p = a * (1 - t) ** 2 + mid * 2 * t * (1 - t) + b * t * t
        d = ((mid - a) * (1 - t) + (b - mid) * t).normalized()
        n = Vector((-d.y, d.x))
        w = width * ((.62 + .38 * t / belly) if t < belly else max(.02, (1 - ((t - belly) / (1 - belly)) ** 1.6)))
        h = z + (tip_z - z) * t
        for q, zz in ((p + n * w, h), (p + n * w * .12, h + rise * (w / width)), (p - n * w, h), (p, h - rise * .6)):
            verts.append((q.x * side, q.y, zz))
    for i in range(steps):
        for k in range(4):
            f = (i * 4 + k, i * 4 + (k + 1) % 4, (i + 1) * 4 + (k + 1) % 4, (i + 1) * 4 + k)
            faces.append(f if side < 0 else f[::-1])
    faces += [(0, 1, 2, 3) if side > 0 else (3, 2, 1, 0)]
    return add(verts, faces, mat, bevel)


def plate(points, z, mat, height=.1, inset=.1, back=.2, top=None, bevel=.014):
    """바깥에서 안으로 비스듬히 솟는 판. points는 오른쪽 절반(위에서 아래로)이고 왼쪽은 뒤집어 붙입니다.
    top을 주면 안쪽 면만 다른 재질로 만듭니다."""
    ring = [Vector(p) for p in points] + [Vector((-x, y)) for x, y in reversed(points) if x > 1e-6]
    ring = ring[::-1]  # 정면에서 반시계 방향
    n = len(ring)
    inner = []
    for i, p in enumerate(ring):
        d1, d2 = (p - ring[i - 1]).normalized(), (ring[(i + 1) % n] - p).normalized()
        n1, n2 = Vector((-d1.y, d1.x)), Vector((-d2.y, d2.x))
        m = (n1 + n2)
        inner.append(p + m * (inset / max(.35, 1 + n1.dot(n2))))
    verts = [(p.x, p.y, z) for p in ring] + [(p.x, p.y, z + height) for p in inner]
    faces = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    add(verts, faces + ([] if top else [tuple(range(n, 2 * n))]), mat, bevel, back)
    if top:
        add([(p.x, p.y, z + height * .45) for p in inner], [tuple(range(n))], top, 0)
    return inner


def gem(x, y, z, rx, ry, mat, depth=.16, sides=8):
    """위가 평평하게 깎인 보석"""
    ring = [(math.cos(math.tau * (i + .5) / sides), math.sin(math.tau * (i + .5) / sides)) for i in range(sides)]
    verts = [(x + c * rx, y + s * ry, z) for c, s in ring] + [(x + c * rx * .58, y + s * ry * .58, z + depth) for c, s in ring]
    faces = [(i, (i + 1) % sides, sides + (i + 1) % sides, sides + i) for i in range(sides)] + [tuple(range(sides, 2 * sides))]
    return add(verts, faces, mat, .006, .05)


# ---------- 티라노 얼굴 (정면) ----------

HALF = {  # 오른쪽 절반
    'top': (0, .70, .30), 'fore': (0, .32, .60), 'bridge': (0, -.02, .74), 'snout': (0, -.34, 1.06), 'tip': (0, -.60, 1.06), 'lip': (0, -.80, .80),
    'crest': (.38, .84, .16), 'hornroot': (.72, .72, .08), 'temple': (.90, .34, -.05), 'browin': (.16, .16, .76), 'browmid': (.44, .38, .64),
    'browout': (.82, .54, .28), 'eyein': (.21, .02, .52), 'eyebot': (.47, .06, .42), 'eyeout': (.74, .30, .18), 'cheek': (.88, -.06, .0),
    'side': (.30, -.28, .88), 'nose': (.42, -.54, .80), 'jaw': (.72, -.42, .08), 'mouth': (.50, -.74, .46)}
FACES = [('top', 'fore', 'browmid', 'crest'), ('crest', 'browmid', 'browout', 'hornroot'), ('fore', 'bridge', 'browin', 'browmid'), ('hornroot', 'browout', 'temple'),
         ('temple', 'browout', 'eyeout'), ('bridge', 'eyein', 'browin'), ('temple', 'eyeout', 'cheek'), ('eyeout', 'eyebot', 'cheek'),
         ('eyebot', 'jaw', 'cheek'), ('eyebot', 'eyein', 'side', 'nose'), ('eyebot', 'nose', 'mouth', 'jaw'), ('bridge', 'snout', 'side', 'eyein'),
         ('snout', 'tip', 'nose', 'side'), ('tip', 'lip', 'mouth', 'nose')]


def face(metal, dark, eye, tooth, y=0., s=1., z=.25, scale_mat=None, spikes=0):
    """spikes: 뺨에서 뒤로 뻗는 가시의 수 (한쪽)"""
    names = list(HALF)
    verts, index = [], {}
    for side in (1, -1):
        for n in names:
            x, yy, zz = HALF[n]
            if side < 0 and x == 0:
                index[n, -1] = index[n, 1]
                continue
            index[n, side] = len(verts)
            verts.append((x * side * s, yy * s + y, zz * s * .8 + z))
    faces = []
    for f in FACES:
        for side in (1, -1):
            ids = [index[n, side] for n in f]
            a, b, c = (Vector(verts[i]) for i in ids[:3])
            faces.append(tuple(ids if (b - a).cross(c - a).z > 0 else ids[::-1]))
    add(verts, faces, metal, .018 * s, .3)

    scale_mat = scale_mat or metal
    for i, (yy, zz, w) in enumerate(((.50, .47, .10), (.31, .62, .09), (.14, .69, .08), (-.02, .75, .07))):  # 이마에서 콧등까지 돋은 비늘
        add([(0, (yy + w * 1.5) * s + y, zz * s * .8 + z), (w * s, yy * s + y, (zz - .03) * s * .8 + z), (0, (yy - w * 1.1) * s + y, zz * s * .8 + z + .02),
             (-w * s, yy * s + y, (zz - .03) * s * .8 + z), (0, yy * s + y, zz * s * .8 + z + .13)],
            [(4, 1, 0), (4, 2, 1), (4, 3, 2), (4, 0, 3)], scale_mat, .006)
    for i in range(spikes):
        yy = .18 - i * .27
        both(blade, ((.80 - i * .05) * s, yy * s + y), ((1.16 - i * .09) * s, (yy + .10 - i * .12) * s + y), .12 * s, scale_mat, -.12, z - .02, .1, belly=.05)
    for side in (1, -1):  # 눈 위로 튀어나온 뼈
        blade(side, (.20 * s, .22 * s + y), (.98 * s, .66 * s + y), .10 * s, scale_mat, .10, .60 * s * .8 + z + .06, .1, tip_z=.18 * s + z, belly=.45, steps=6)

    at = lambda n, side, dz=0.: (HALF[n][0] * side * s, HALF[n][1] * s + y, HALF[n][2] * s * .8 + z + dz)
    for side in (1, -1):
        socket = [at(n, side, dz) for n, dz in (('browin', -.13), ('browmid', -.13), ('browout', -.05), ('eyeout', -.02), ('eyebot', -.02), ('eyein', -.02))]
        add(socket, [tuple(range(6)) if side < 0 else tuple(range(6))[::-1]], dark, 0)
        glow = [(.24, .07), (.45, .28), (.69, .40), (.67, .28), (.47, .10)]
        add([(gx * side * s, gy * s + y, .47 * s + z + .02) for gx, gy in glow], [tuple(range(5)) if side < 0 else tuple(range(5))[::-1]], eye, 0)
        # 콧구멍
        add([(gx * side * s, gy * s + y, gz * s * .8 + z + .02) for gx, gy, gz in ((.11, -.44, 1.05), (.27, -.40, .96), (.29, -.50, .92), (.13, -.54, 1.03))],
            [(0, 1, 2, 3) if side < 0 else (3, 2, 1, 0)], dark, 0)
        # 아래턱
        jaw = [(0, -1.36, .46), (.30, -1.29, .42), (.56, -.98, .24), (.74, -.46, .02), (.60, -.50, .0), (.43, -.96, .12), (.22, -1.13, .26), (0, -1.17, .30)]
        ids = [(0, 1, 6, 7), (1, 2, 5, 6), (2, 3, 4, 5)]
        add([(jx * side * s, jy * s + y, jz * s + z) for jx, jy, jz in jaw], [f if side > 0 else f[::-1] for f in ids], metal, .014, .2)
        # 이빨: 위는 아래로, 아래는 위로
        for tx, ty, tz, h, w in ((.10, -.78, .66, .20, .06), (.27, -.77, .56, .32, .08), (.44, -.72, .42, .23, .065), (.57, -.60, .25, .16, .05)):
            blade(side, (tx * s, ty * s + y), ((tx - .01) * s, (ty - h) * s + y), w * s, tooth, .06, tz * s + z, .05, belly=.05, bevel=.004)
        for tx, ty, tz, h, w in ((.16, -1.16, .36, .18, .055), (.36, -1.03, .26, .21, .06), (.51, -.86, .16, .16, .05)):
            blade(side, (tx * s, ty * s + y), (tx * s, (ty + h) * s + y), w * s, tooth, 0, tz * s + z, .05, belly=.05, bevel=.004)
    mouth = [(0, -.66), (.5, -.62), (.68, -.48), (.50, -.98), (.26, -1.18), (0, -1.22)]
    pts = [(x * s, yy * s + y, z - .06) for x, yy in mouth] + [(-x * s, yy * s + y, z - .06) for x, yy in mouth[::-1] if x]
    add(pts, [tuple(range(len(pts)))[::-1]], dark, 0)


SHIELD = [(0, 1.18), (.62, 1.30), (1.12, 1.02), (1.16, .10), (.90, -.70), (.44, -1.26), (0, -1.62)]
scaled = lambda pts, sx, sy=None, dy=0.: [(x * sx, y * (sy or sx) + dy) for x, y in pts]

# (주 금속, 짙은 금속, 속판, 빛나는 색)
LOOK = {
    'bronze': ('#c8713a', '#7a3d1e', '#2a1712', '#ff9a3d'),
    'silver': ('#b9c6d6', '#66778e', '#1f2a3b', '#9fe0ff'),
    'gold': ('#ffc02e', '#c9780f', '#3a1c0c', '#ff5a2a'),
    'platinum': ('#7fe3d0', '#128374', '#08302f', '#4dffd8'),
    'diamond': ('#b4cdf5', '#2f63d6', '#0d1c4d', '#5fc4ff'),
    'master': ('#ffc233', '#d42a80', '#2b0820', '#ffd23f'),
}


JEWEL = {'bronze': '#ff9a3d', 'silver': '#4aa8ff', 'gold': '#e8202c', 'platinum': '#ff8a2a', 'diamond': '#1f6bff', 'master': '#ff2f8f'}


def wing(count, reach, mats, low=-8, high=66, width=.24, z=-.62, bend=-.15, steps=12, belly=.12, root=(.92, -.72, .80, .62), scale=1.):
    """위로 갈수록 길어지는 깃을 부채처럼 펼칩니다. reach: (맨 아래, 맨 위) 길이, root: 뿌리가 놓이는 (x, y, x, y)"""
    for i in range(count):
        t = i / max(1, count - 1)
        angle = math.radians(low + (high - low) * t)
        length = (reach[0] + (reach[1] - reach[0]) * t ** .8) * scale
        base = (root[0] + (root[2] - root[0]) * t, root[1] + (root[3] - root[1]) * t)
        tip = (base[0] + math.cos(angle) * length, base[1] + math.sin(angle) * length)
        both(blade, base, tip, width * (.85 + .3 * t) * scale ** 2, mats[i % len(mats)], bend, z + .09 * (count - 1 - i), .2, belly=belly, steps=steps)


class Kit:
    """한 등급에 쓰는 재질 묶음"""

    def __init__(self, tier):
        main, deep, inside, light = LOOK[tier]
        self.level = IDS.index(tier)
        self.metal = material('metal', main, .85, .33 if self.level else .44, .25)
        self.second = material('second', deep, .8, .33, .3)
        self.dark = material('dark', inside, .3, .45, .3)
        self.black = material('black', '#0c070c', 0, .7)
        self.eye = material('eye', light, 0, .4, 0, 5)
        self.tooth = material('tooth', '#fff3da', 0, .35, .4)
        self.bone = material('bone', '#f3dfb8', 0, .4, .4)
        self.jewel = material('jewel', JEWEL[tier], .15, .06, 1, .12)
        self.crystal = material('crystal', light, .3, .08, 1, .22, deep)
        self.lava = material('lava', '#ff7a1c', 0, .5, 0, 3.2)
        self.gold = material('gold', '#ffc02e', .85, .26, .3)


def crown_on(k, y, s=1., z=.42):
    """이마에 얹는 왕관. y는 띠의 가운데"""
    plate([(0, (.13 * s) + y), (.5 * s, .27 * s + y), (.56 * s, .07 * s + y), (0, -.13 * s + y)], z, k.gold, .08, .03, .2)
    for x, a, b, w in ((0, 0, 1.33, .19), (.27, .36, .95, .14), (.48, .70, .73, .12)):
        for side in ((1, -1) if x else (1,)):
            blade(side, (x * s, (.13 + x * .2) * s + y), (a * s, b * s + y), w * s, k.gold, 0, z - .02, .12, belly=.05)
    gem(0, .11 * s + y, z + .14, .17 * s, .22 * s, k.jewel, .16)
    both(gem_side, .33 * s, .15 * s + y, z + .08, .07 * s, .08 * s, k.jewel)


def trex(tier, k):
    metal, second, dark, black, eye, tooth, bone = k.metal, k.second, k.dark, k.black, k.eye, k.tooth, k.bone
    jewel, crystal, lava, gold = k.jewel, k.crystal, k.lava, k.gold
    if tier == 'bronze':  # 얼굴만 있는 작은 방패
        plate(scaled(SHIELD, .98, .96), -.25, second, .12, .12, .2, dark)
        face(metal, black, eye, tooth, .04, .96, scale_mat=second)
    elif tier == 'silver':  # 쇠 테와 짧은 뿔
        plate(scaled(SHIELD, 1.10, 1.06), -.3, metal, .12, .12, .2, dark)
        face(metal, black, eye, tooth, .02, 1.0, scale_mat=second, spikes=1)
        both(blade, (.62, .64), (1.30, 1.36), .2, bone, -.24, .15, .16, belly=.05)
    elif tier == 'gold':  # 크게 굽은 뿔과 발톱 두 쌍
        wing(2, (.95, 1.15), [second, metal], -2, 34, .30, root=(.8, -.6, .85, -.05))
        plate(scaled(SHIELD, 1.04, 1.04), -.3, second, .12, .1, .2, dark)
        face(metal, black, eye, tooth, 0, 1.0, scale_mat=second, spikes=2)
        both(blade, (.60, .62), (1.12, 1.92), .25, bone, -.40, .15, .2, belly=.05)
        both(blade, (.20, .70), (.36, 1.30), .13, metal, -.1, .3, .1, belly=.05)
        gem(0, .66, .62, .16, .21, jewel)
    elif tier == 'platinum':  # 쇠 날개
        wing(4, (.8, 1.55), [second, metal], -14, 60, .30)
        plate(scaled(SHIELD, 1.0, 1.02), -.3, metal, .13, .11, .2, dark)
        face(metal, black, eye, tooth, -.02, .98, scale_mat=second, spikes=3)
        both(blade, (.60, .60), (1.0, 1.72), .22, bone, -.36, .15, .2, belly=.05)
        blade(1, (0, .72), (0, 1.62), .17, second, 0, .2, .14, belly=.25)
        gem(0, .66, .62, .18, .24, jewel)
        both(blade, (.30, -1.28), (.74, -1.86), .16, second, -.16, -.2, .12, belly=.2)
    elif tier == 'diamond':  # 수정 날개와 수정 왕관
        wing(5, (.8, 1.62), [crystal], -22, 60, .24, bend=-.05, steps=6, belly=.62)
        wing(4, (.55, 1.0), [metal], -14, 56, .17, z=-.42)
        for x, a, b, w in ((0, 0, 2.08, .22), (.32, .46, 1.74, .18)):
            for side in ((1, -1) if x else (1,)):
                blade(side, (x, .7), (a, b), w, crystal, 0, -.1, .22, belly=.66, steps=6)
        plate(scaled(SHIELD, 1.0, 1.02), -.3, second, .13, .11, .2, dark)
        face(metal, black, eye, tooth, -.02, .98, scale_mat=second, spikes=3)
        both(blade, (.62, .58), (1.02, 1.62), .2, metal, -.36, .15, .2, belly=.05)
        gem(0, .64, .62, .22, .29, jewel, .22)
        both(blade, (.26, -1.3), (.58, -1.98), .16, crystal, -.05, -.2, .14, belly=.5, steps=6)
    else:  # 마스터: 용암 왕
        wing(6, (.85, 1.62), [lava], -30, 62, .275, z=-.9, scale=1.03)
        wing(6, (.85, 1.62), [second, gold], -30, 62, .26)
        plate(scaled(SHIELD, 1.035, 1.05), -.36, lava, .02, .02, .1)
        plate(scaled(SHIELD, 1.0, 1.02), -.3, gold, .14, .11, .2, dark)
        both(blade, (.26, -1.3), (.62, -2.02), .17, gold, -.14, -.2, .14, belly=.3)
        blade(1, (0, -1.4), (0, -2.12), .17, second, 0, -.12, .16, belly=.3)
        face(second, black, eye, tooth, -.04, .98, scale_mat=gold, spikes=3)
        both(blade, (.62, .54), (1.10, 1.70), .23, gold, -.40, .15, .22, belly=.05)
        both(blade, (.76, .30), (1.34, .74), .15, gold, -.28, .05, .16, belly=.05)
        crown_on(k, .75)


# ---------- 트리케라톱스: 목둘레 프릴이 등급마다 넓어집니다 ----------

TRIKE = {
    'top': (0, .56, .30), 'fore': (0, .26, .52), 'bridge': (0, -.08, .74), 'snout': (0, -.30, .92), 'beak': (0, -.52, 1.04), 'tip': (0, -1.16, .74),
    'crest': (.40, .62, .15), 'browin': (.18, .16, .68), 'browmid': (.42, .32, .58), 'browout': (.70, .36, .25), 'temple': (.84, .10, -.02),
    'eyein': (.24, -.02, .48), 'eyebot': (.47, -.04, .40), 'eyeout': (.68, .14, .18), 'cheek': (.90, -.30, .0), 'side': (.27, -.40, .78),
    'beakside': (.28, -.72, .70), 'jaw': (.58, -.62, .12), 'chin': (.24, -1.06, .38)}
TRIKE_FACES = [('top', 'fore', 'browmid', 'crest'), ('crest', 'browmid', 'browout'), ('crest', 'browout', 'temple'), ('fore', 'bridge', 'browin', 'browmid'),
               ('temple', 'browout', 'eyeout'), ('bridge', 'eyein', 'browin'), ('temple', 'eyeout', 'cheek'), ('eyeout', 'eyebot', 'cheek'), ('eyebot', 'jaw', 'cheek'),
               ('eyebot', 'eyein', 'side'), ('eyebot', 'side', 'beakside', 'jaw'), ('bridge', 'snout', 'side', 'eyein'), ('snout', 'beak', 'side'),
               ('beakside', 'chin', 'jaw')]
BEAK_FACES = [('beak', 'tip', 'beakside', 'side'), ('tip', 'chin', 'beakside')]


def mask(half, faces, mat, y, s, z, back=.3):
    """오른쪽 절반의 점과 면을 뒤집어 붙여 얼굴을 만듭니다."""
    names = sorted({n for f in faces for n in f})
    verts, index = [], {}
    for side in (1, -1):
        for n in names:
            x, yy, zz = half[n]
            if side < 0 and x == 0:
                index[n, -1] = index[n, 1]
                continue
            index[n, side] = len(verts)
            verts.append((x * side * s, yy * s + y, zz * s * .8 + z))
    out = []
    for f in faces:
        for side in (1, -1):
            ids = [index[n, side] for n in f]
            a, b, c = (Vector(verts[i]) for i in ids[:3])
            out.append(tuple(ids if (b - a).cross(c - a).z > 0 else ids[::-1]))
    add(verts, out, mat, .018 * s, back)


def trike_face(k, metal, horn, y, s, z, length, nose=.45):
    mask(TRIKE, TRIKE_FACES, metal, y, s, z)
    mask(TRIKE, BEAK_FACES, k.second if metal is not k.second else k.gold, y, s, z, .2)
    for side in (1, -1):
        quad = [(.25, .03, .56), (.45, .22, .56), (.64, .28, .42), (.63, .17, .34), (.46, .03, .46)]
        order = tuple(range(5)) if side < 0 else tuple(range(5))[::-1]
        add([(x * side * s, yy * s + y, zz * s * .8 + z + .03) for x, yy, zz in quad], [order], k.eye, 0)
        blade(side, (.17 * s, .13 * s + y), (.86 * s, .42 * s + y), .11 * s, k.second if metal is not k.second else k.gold, .10, .56 * s + z, .1, tip_z=.16 * s + z, belly=.45, steps=6)
        blade(side, (.80 * s, -.26 * s + y), (1.22 * s, -.62 * s + y), .15 * s, horn, .12, z + .02, .12, belly=.05)  # 볼의 뿔
        blade(side, (.44 * s, .40 * s + y), ((.44 + length * .36) * s, (.40 + length) * s + y), .25 * s, horn, -.24, .55 * s + z, .24, tip_z=.75 * s + z, belly=.05)
    blade(1, (0, -.30 * s + y), (0, (-.30 + nose) * s + y), .13 * s, horn, 0, .88 * s + z, .16, belly=.05)


def frill(k, radius, rim, inner, studs, spike, mat_spike, start=-28, z=-.35, y=.12, wide=1.):
    """studs: 가장자리 가시의 수(한쪽), spike: 가시 길이"""
    points, n = [(0, radius * 1.02 + y)], 7
    for i in range(1, n + 1):
        a = math.radians(90 - (90 - start) * i / n)
        points.append((math.cos(a) * radius * wide, math.sin(a) * radius + y))
    points += [(.55, -.75 + y), (0, -.95 + y)]
    for i in range(studs):
        a = math.radians(90 - (90 - start) * (i + .5) / studs)
        c, d = math.cos(a), math.sin(a)
        both(blade, (c * radius * .86 * wide, d * radius * .86 + y), (c * (radius + spike) * wide, d * (radius + spike) + y), .17 + radius * .05, mat_spike, 0, z - .1, .16, belly=.4)
    plate(points, z, rim, .13, .13, .2, inner)
    for i in range(3):  # 프릴의 뼈대
        a = math.radians(72 - i * 34)
        both(blade, (math.cos(a) * .5, math.sin(a) * .5 + y), (math.cos(a) * radius * .86 * wide, math.sin(a) * radius * .86 + y), .09, rim, 0, z + .1, .07, belly=.1)


def trike(tier, k):
    if tier == 'bronze':
        frill(k, 1.10, k.metal, k.second, 0, 0, k.metal)
        trike_face(k, k.metal, k.second, 0, .92, .25, .42, .28)
    elif tier == 'silver':
        frill(k, 1.18, k.metal, k.second, 3, .20, k.second)
        trike_face(k, k.metal, k.bone, -.04, .96, .25, .75, .36)
    elif tier == 'gold':
        frill(k, 1.32, k.metal, k.second, 4, .30, k.second)
        trike_face(k, k.metal, k.bone, -.10, 1.0, .25, 1.05, .45)
        both(gem_side, .98, .62, -.16, .13, .13, k.jewel)
        gem(0, .50, .60, .13, .17, k.jewel)
    elif tier == 'platinum':
        frill(k, 1.40, k.metal, k.second, 5, .42, k.second)
        frill(k, 1.04, k.second, k.metal, 0, 0, k.metal, z=-.12)
        trike_face(k, k.metal, k.bone, -.12, .98, .3, 1.18, .5)
        for a in (68, 34, 2):
            both(gem_side, math.cos(math.radians(a)) * 1.2, math.sin(math.radians(a)) * 1.2 + .12, -.16, .10, .10, k.jewel)
        gem(0, .40, .66, .15, .20, k.jewel)
    elif tier == 'diamond':
        wing(5, (.7, 1.25), [k.crystal], -26, 74, .24, z=-.8, bend=0, steps=6, belly=.6, root=(1.0, -.4, .62, 1.0))
        blade(1, (0, 1.0), (0, 2.12), .24, k.crystal, 0, -.5, .24, belly=.65, steps=6)
        frill(k, 1.30, k.metal, k.second, 5, .2, k.metal)
        trike_face(k, k.metal, k.crystal, -.12, .98, .3, 1.2, .5)
        for a in (68, 34, 2):
            both(gem_side, math.cos(math.radians(a)) * 1.08, math.sin(math.radians(a)) * 1.08 + .12, -.16, .13, .13, k.jewel)
        gem(0, .40, .66, .18, .24, k.jewel, .2)
    else:
        wing(6, (.75, 1.25), [k.lava], -34, 72, .25, z=-1.0, root=(.95, -.5, .62, 1.0), scale=1.04)
        wing(6, (.75, 1.22), [k.second, k.gold], -34, 72, .24, z=-.8, root=(.95, -.5, .62, 1.0))
        frill(k, 1.30, k.gold, k.second, 5, .2, k.gold)
        frill(k, 1.02, k.lava, k.dark, 0, 0, k.gold, z=-.2)
        trike_face(k, k.second, k.gold, -.16, .96, .3, 1.12, .48)
        for a in (40, 6):
            both(gem_side, math.cos(math.radians(a)) * 1.10, math.sin(math.radians(a)) * 1.10 + .12, -.16, .12, .12, k.jewel)
        crown_on(k, .56, .82, .55)


# ---------- 보석을 쥔 발톱: 보석이 커지고 발톱과 고리가 늘어납니다 ----------

def big_gem(k, y, rx, ry, mat, z=0., sides=8, turn=.5):
    """세 단으로 깎은 큰 보석"""
    tiers = [(1.0, 0.), (.80, .26), (.46, .42)]
    verts, faces = [], []
    for scale, h in tiers:
        for i in range(sides):
            a = math.tau * (i + turn) / sides
            verts.append((math.cos(a) * rx * scale, math.sin(a) * ry * scale + y, z + h))
    for t in range(2):
        for i in range(sides):
            j = (i + 1) % sides
            faces.append((t * sides + i, t * sides + j, (t + 1) * sides + j, (t + 1) * sides + i))
    faces.append(tuple(range(2 * sides, 3 * sides)))
    add(verts, faces, mat, .012, .25)


def talon(side, knuckle, tip, width, k, scale_mat, nail, z=.35, bend=.22):
    """마디 하나와 앞으로 굽은 발톱"""
    kx, ky = knuckle
    tx, ty = tip
    mx, my = kx + (tx - kx) * .42, ky + (ty - ky) * .42
    blade(side, (kx, ky), (kx + (tx - kx) * .36, ky + (ty - ky) * .36), width * 1.2, scale_mat, bend * .3, z - .1, .24, belly=.45, steps=8)
    blade(side, (kx + (tx - kx) * .2, ky + (ty - ky) * .2), (kx + (tx - kx) * .62, ky + (ty - ky) * .62), width * 1.05, scale_mat, bend * .4, z + .04, .24, belly=.45, steps=8)
    blade(side, (mx, my), (tx, ty), width * .8, nail, bend, z + .24, .2, tip_z=z + .32, belly=.08)


def ring(radius, thick, mat, z, y=0., teeth=0, tooth_mat=None, tooth_len=.2):
    n = 24
    verts, faces = [], []
    for i in range(n):
        a = math.tau * i / n
        for rr, h in ((radius + thick, 0), (radius, .16), (radius - thick, 0)):
            verts.append((math.cos(a) * rr, math.sin(a) * rr + y, z + h))
    for i in range(n):
        j = (i + 1) % n
        for t in range(2):
            faces.append((i * 3 + t, j * 3 + t, j * 3 + t + 1, i * 3 + t + 1))
    add(verts, faces, mat, .01, .12)
    for i in range(teeth):
        a = math.tau * (i + .5) / teeth + math.pi / 2
        blade(1, (math.cos(a) * radius, math.sin(a) * radius + y), (math.cos(a) * (radius + thick + tooth_len), math.sin(a) * (radius + thick + tooth_len) + y), .15,
              tooth_mat or mat, 0, z - .08, .14, belly=.2)


def claw(tier, k):
    stone = material('stone', '#b5552a', .1, .5, .3)
    disc = lambda radius, z=-.3: add([(math.cos(math.tau * i / 24) * radius, math.sin(math.tau * i / 24) * radius, z) for i in range(24)], [tuple(range(24))], k.dark, 0)
    grab = [((.0, 1.30), (.0, -.10)), ((.62, 1.12), (.42, -.22)), ((1.12, .62), (.74, -.42))]

    def hand(scale_mat, nail, fingers=3, width=.25, thumb=True):
        for (kx, ky), (tx, ty) in grab[:fingers][::-1]:
            for side in ((1, -1) if kx else (1,)):
                talon(side, (kx, ky), (tx, ty), width, k, scale_mat, nail, .38, .16 if kx else 0)
        if thumb:
            both(talon, (.72, -1.22), (.24, -.50), width * .9, k, scale_mat, nail, .34, -.18)

    if tier == 'bronze':
        disc(1.04)
        ring(1.04, .12, k.second, -.3)
        big_gem(k, 0, .74, .82, stone, sides=6)
        for side in (1, -1):
            talon(side, (.62, 1.12), (.30, -.1), .25, k, k.metal, k.bone)
        return
    if tier == 'silver':
        disc(1.12)
        ring(1.12, .13, k.metal, -.3, teeth=0)
        big_gem(k, -.04, .78, .92, k.jewel)
        hand(k.metal, k.bone, 2, thumb=False)
        both(blade, (.9, -.82), (1.36, -1.18), .18, k.second, .1, -.4, .14, belly=.2)
        return
    if tier == 'gold':
        disc(1.18)
        ring(1.18, .14, k.metal, -.3, teeth=8, tooth_mat=k.second, tooth_len=.26)
        big_gem(k, -.05, .84, .98, k.jewel)
        hand(k.metal, k.bone, 3, .24)
        return
    if tier == 'platinum':
        wing(4, (.8, 1.35), [k.second, k.metal], -34, 50, .30, root=(.85, -.8, .95, .45))
        disc(1.14)
        ring(1.14, .14, k.metal, -.3)
        big_gem(k, -.05, .82, .98, k.jewel)
        hand(k.metal, k.bone, 3, .24)
        blade(1, (0, 1.2), (0, 1.86), .2, k.second, 0, .1, .16, belly=.2)
        return
    if tier == 'diamond':
        wing(6, (.75, 1.3), [k.crystal], -58, 66, .23, bend=0, steps=6, belly=.62, root=(.7, -.9, .7, .85))
        for x, y in ((0, 2.1), (0, -2.0)):
            blade(1, (0, .9 if y > 0 else -.9), (0, y), .24, k.crystal, 0, -.4, .24, belly=.65, steps=6)
        disc(1.14)
        ring(1.14, .14, k.second, -.3, teeth=12, tooth_mat=k.metal, tooth_len=.16)
        big_gem(k, -.05, .84, 1.0, k.jewel)
        hand(k.metal, k.crystal, 3, .24)
        return
    wing(6, (.85, 1.45), [k.lava], -48, 60, .27, z=-.95, root=(.75, -.85, .85, .55), scale=1.03)
    wing(6, (.85, 1.42), [k.second, k.gold], -48, 60, .26, z=-.75, root=(.75, -.85, .85, .55))
    both(blade, (.2, -1.1), (.5, -2.05), .2, k.gold, -.1, -.4, .14, belly=.2)
    disc(1.14)
    ring(1.17, .16, k.lava, -.36)
    ring(1.14, .13, k.gold, -.28)
    big_gem(k, -.12, .86, 1.0, k.jewel)
    hand(k.second, k.gold, 3, .24)
    crown_on(k, 1.12, .80, .75)


# ---------- 깨지는 알: 틈이 벌어지고 안의 눈이 드러납니다 ----------

def egg_shell(mat, y, rx, ry, low, high, zig=0., z=0., n=14, lift=0., scale=1.):
    """low~high(-1 아래, 1 위) 사이의 껍데기. zig: 깨진 쪽 톱니 크기"""
    verts, faces, rows = [], [], 9
    for i in range(rows + 1):
        t = low + (high - low) * i / rows
        for j in range(n + 1):
            a = math.pi * j / n  # 앞쪽 절반만
            edge = 1 if (i == 0 and low > -1) else -1 if (i == rows and high < 1) else 0
            tt = max(-1, min(1, t + (zig * (1 if j % 2 else -1) if edge else 0)))
            rad = math.sqrt(max(0, 1 - tt * tt)) * (1 - .14 * tt)
            verts.append((math.cos(a) * rad * rx * scale, tt * ry * scale + y + lift, math.sin(a) * rad * rx * .62 * scale + z))
    for i in range(rows):
        for j in range(n):
            q = (i * (n + 1) + j, (i + 1) * (n + 1) + j, (i + 1) * (n + 1) + j + 1, i * (n + 1) + j + 1)
            faces.append(q)
    return add(verts, faces, mat, .012)


def hatch(tier, k):
    def base(y, s, nail, scale_mat):
        both(blade, (.98 * s, -1.30 * s + y), (.74 * s, -.02 * s + y), .20 * s, nail, -.22, .30, .2, tip_z=.42, belly=.1)
        both(blade, (.44 * s, -1.42 * s + y), (.30 * s, -.44 * s + y), .19 * s, nail, -.14, .52, .2, tip_z=.62, belly=.1)
        plate([(0, -1.10 * s + y), (.50 * s, -1.02 * s + y), (1.22 * s, -.72 * s + y), (1.08 * s, -1.24 * s + y), (.62 * s, -1.50 * s + y), (0, -1.78 * s + y)],
              .62, scale_mat, .14, .09, .5)
        gem(0, -1.42 * s + y, .74, .13 * s, .17 * s, k.jewel, .12)

    def glare(y, s, z=.44):
        for side in (1, -1):
            pts = [(.10, -.06), (.34, .13), (.56, .18), (.50, .0), (.30, -.10)]
            order = tuple(range(5)) if side < 0 else tuple(range(5))[::-1]
            add([(x * side * s, yy * s + y, z - abs(x) * .12) for x, yy in pts], [order], k.eye, 0)

    def scales(rows, y, rx, ry, mat):
        """껍데기에 박힌 비늘"""
        for t, xs in rows:
            for x in xs:
                rad = math.sqrt(1 - t * t) * (1 - .14 * t)
                zz = math.sqrt(max(0, 1 - (x / rad) ** 2)) * rad * rx * .62
                for side in ((1, -1) if x else (1,)):
                    gem(x * rx * side, t * ry + y, zz - .02, .15, .19, mat, .10, 6)

    if tier == 'bronze':
        egg_shell(k.metal, .1, .92, 1.2, -1, 1)
        scales(((.58, (0,)), (.24, (.34,)), (-.12, (0, .58))), .1, .92, 1.2, k.second)
        base(0, 1.0, k.bone, k.second)
        return
    if tier == 'silver':
        egg_shell(k.lava, .1, .92, 1.2, -1, 1, scale=.95)
        egg_shell(k.metal, .1, .96, 1.24, -1, .22, .10)
        egg_shell(k.metal, .1, .96, 1.24, .30, 1, .10, lift=.03)
        scales(((.62, (0,)), (-.16, (0, .54))), .1, .96, 1.24, k.second)
        base(0, 1.02, k.bone, k.second)
        return

    def hatching(shell, gap, y=.05, glow=None):
        egg_shell(glow or k.black, y, .92, 1.2, -1, 1, scale=.95)
        egg_shell(shell, y, .96, 1.24, -1, .06, .11)
        egg_shell(shell, y, .96, 1.24, .20, 1, .11, lift=gap)
        glare(y + .22 + gap * .45, 1.05, .56)

    if tier == 'gold':
        hatching(k.metal, .22)
        both(blade, (.46, .98), (.98, 1.72), .2, k.bone, -.3, .2, .16, belly=.05)
        gem(0, .98, .44, .15, .2, k.jewel)
        base(-.05, 1.04, k.bone, k.second)
        return
    if tier == 'platinum':
        wing(4, (.75, 1.4), [k.second, k.metal], -10, 58, .30, root=(.7, -.7, .7, .35))
        hatching(k.metal, .24)
        both(blade, (.46, .98), (.86, 1.76), .2, k.bone, -.3, .2, .16, belly=.05)
        blade(1, (0, 1.1), (0, 1.9), .16, k.second, 0, .2, .14, belly=.2)
        gem(0, 1.0, .44, .16, .22, k.jewel)
        base(-.05, 1.04, k.bone, k.second)
        return
    if tier == 'diamond':
        wing(6, (.75, 1.45), [k.crystal], -34, 66, .24, bend=0, steps=6, belly=.62, root=(.65, -.85, .6, .6))
        for x, a, b in ((0, 0, 2.12), (.3, .44, 1.86)):
            for side in ((1, -1) if x else (1,)):
                blade(side, (x, .8), (a, b), .2, k.crystal, 0, -.05, .22, belly=.66, steps=6)
        hatching(k.metal, .22)
        gem(0, .98, .46, .22, .28, k.jewel, .2)
        scales(((-.25, (0, .52)), (-.55, (.3,))), .05, .96, 1.24, k.jewel)
        base(-.05, 1.04, k.crystal, k.second)
        return
    wing(6, (.85, 1.5), [k.lava], -32, 62, .27, z=-.95, root=(.7, -.85, .7, .45), scale=1.03)
    wing(6, (.85, 1.47), [k.second, k.gold], -32, 62, .26, z=-.75, root=(.7, -.85, .7, .45))
    hatching(k.second, .24, 0)
    both(blade, (.60, .70), (1.16, 1.42), .2, k.gold, -.34, .1, .16, belly=.05)
    scales(((-.25, (0, .52)),), 0, .96, 1.24, k.jewel)
    crown_on(k, .98, .80, .52)
    base(-.08, 1.04, k.gold, k.gold)


def gem_side(side, x, y, z, rx, ry, mat):
    gem(x * side, y, z, rx, ry, mat, .1, 6)


def stage(tier):
    s = bpy.context.scene
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    s.collection.objects.link(cam)
    s.camera = cam
    cam.data.type, cam.data.ortho_scale = 'ORTHO', VIEW.get(tier, 4.5) * (.94 if THEME == 'trike' else 1)
    cam.location = (0, {'trike': .22, 'hatch': -.08}.get(THEME, 0), 12)

    def area(loc, size, power, color):
        lamp = bpy.data.lights.new('area', 'AREA')
        lamp.energy, lamp.size, lamp.color = power, size, color
        o = bpy.data.objects.new('area', lamp)
        o.location = loc
        o.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        s.collection.objects.link(o)
    area((-4, 5, 5), 1.8, 400, (1, .97, .92))    # 왼쪽 위 주광
    area((5, 1.5, 3), 2, 170, (.72, .84, 1))     # 오른쪽 차가운 빛
    area((0, -5, 3.5), 2.5, 120, (1, .72, .55))  # 아래 반사광
    area((0, 6, -3), 4, 500, (1, 1, 1))          # 뒤쪽 윤곽광
    w = bpy.data.worlds.new('w')
    s.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = next(n for n in nt.nodes if n.type == 'BACKGROUND')
    # 금속에 비치는 하늘: 위는 밝고 가운데는 어둡습니다
    coord, split, ramp = nt.nodes.new('ShaderNodeTexCoord'), nt.nodes.new('ShaderNodeSeparateXYZ'), nt.nodes.new('ShaderNodeValToRGB')
    mapr = nt.nodes.new('ShaderNodeMapRange')
    mapr.inputs['From Min'].default_value = -1
    nt.links.new(coord.outputs['Generated'], split.inputs[0])
    nt.links.new(split.outputs['Y'], mapr.inputs['Value'])
    nt.links.new(mapr.outputs['Result'], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], bg.inputs['Color'])
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = .15, (.09, .05, .08, 1)
    e[1].position, e[1].color = .85, (1.0, 1.0, 1.0, 1)
    m = ramp.color_ramp.elements.new(.52)
    m.color = (.13, .14, .22, 1)
    bg.inputs['Strength'].default_value = .7

    s.render.engine = 'CYCLES'
    s.cycles.samples, s.cycles.use_denoising, s.cycles.max_bounces = SAMPLES, True, 5
    s.render.film_transparent = True
    s.render.resolution_x = s.render.resolution_y = SIZE
    s.view_settings.view_transform = 'Standard'
    s.render.image_settings.file_format, s.render.image_settings.color_mode = 'PNG', 'RGBA'


OUT.mkdir(parents=True, exist_ok=True)
for tier in WHICH:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    stage(tier)
    {'trex': trex, 'trike': trike, 'claw': claw, 'hatch': hatch}[THEME](tier, Kit(tier))
    bpy.context.scene.render.filepath = str((OUT / f'{tier}.png').resolve())
    if 'blend' in sys.argv:
        bpy.ops.wm.save_as_mainfile(filepath=str((OUT / f'{tier}.blend').resolve()))
    bpy.ops.render.render(write_still=True)
