"""배경 그림을 도트로 그린다. 사진이나 다른 그림을 오려 쓰지 않고 모양과 색을 모두 여기서 정한다.

    pip install numpy pillow
    python3 tools/draw-scenery.py          결과: assets/scenery/*.png, js/scenery.js에 넣을 윤곽 출력

그림 한 칸이 도트 하나다. 경기 배경은 330x165칸이고 공룡과 같은 크기의 도트(8/3px)로 그린다.
시간대마다 모양은 같고 색표(PALETTES)만 바뀌므로, 낮에서 밤으로 바뀔 때 가장자리가 어긋나지 않는다.
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent

# 재료마다 어두운 색에서 밝은 색 순서
PALETTES = {
    'day': dict(
        sky=['#3a93ee', '#4aa2f3', '#62b2f6', '#80c4f8', '#a2d6fa'],
        cloud=['#a9d2f4', '#cfe8fb', '#eef8ff', '#ffffff'],
        rock=['#3f3034', '#57433f', '#6f564a', '#8a6c57', '#a68668'], snow=['#93aede', '#c3d5f1', '#f6fbff'],
        far=['#4f9fa8', '#5fb0ac', '#74c2b1', '#93d6bd'], mid=['#3f9a80', '#4dab84', '#62bc88', '#86d398'],
        near=['#4f9a3c', '#5aa845', '#66b34b', '#a2dc64'], leaf=['#1f6b46', '#2f8f4c', '#5cbb55'], trunk=['#6e4a35', '#a06f45', '#cf9b5e']),
    'dusk': dict(
        sky=['#5a5fae', '#8a69b0', '#c07ba6', '#ec957f', '#ffc489'],
        cloud=['#b56c97', '#dd8b98', '#f9b79f', '#ffe0b8'],
        rock=['#40293a', '#5c3b45', '#7a4f4f', '#9c6959', '#c58a66'], snow=['#a08cc0', '#e0aab0', '#ffe3c4'],
        far=['#5b9a98', '#6dab9c', '#85bd9f', '#b5d3a2'], mid=['#4d9376', '#5ea37a', '#76b37c', '#a8cc84'],
        near=['#578f42', '#639c4a', '#70a850', '#b9d064'], leaf=['#2c5f44', '#45834a', '#86ad50'], trunk=['#633e36', '#a06447', '#dc9a5f']),
    'eruption': dict(
        sky=['#2a1038', '#4d163e', '#7f2440', '#b63a3e', '#e2603f'],
        cloud=['#6a2140', '#973347', '#c24d4a', '#e8785a'],
        rock=['#240f22', '#3b1a2c', '#562735', '#78383d', '#a44f47'], snow=['#6d3350', '#a4505a', '#e08a76'],
        far=['#6a4560', '#775066', '#865c6d', '#ab6f72'], mid=['#5c3f58', '#694a5f', '#785566', '#9c686c'],
        near=['#5f4552', '#6b4e59', '#765760', '#a8746a'], leaf=['#331a30', '#4c2a3e', '#74434c'], trunk=['#351a2a', '#6a3a3d', '#a45f4e']),
    'night': dict(
        sky=['#12173f', '#1b2355', '#28326d', '#384386', '#4e589e'],
        cloud=['#2b3470', '#3d4886', '#56629f', '#7c88bf'],
        rock=['#1c1b3a', '#2a2a4e', '#3a3b62', '#50527b', '#6e729c'], snow=['#4d5a98', '#7f8cc6', '#c3cdf2'],
        far=['#265f62', '#2e6d64', '#387b67', '#529a74'], mid=['#1f5e4a', '#276d4e', '#307c52', '#4d9d62'],
        near=['#24663e', '#2a7143', '#317c47', '#5bab56'], leaf=['#143a42', '#1f5548', '#357a52'], trunk=['#3a2f48', '#5c4a5a', '#8f7770']),
}
ORDER = ['sky', 'cloud', 'rock', 'snow', 'far', 'mid', 'near', 'leaf', 'trunk']
SLOT = {}
for material in ORDER:
    SLOT[material] = sum(len(PALETTES['day'][m]) for m in ORDER[:ORDER.index(material)])


def rgb(code):
    return tuple(int(code[i:i + 2], 16) for i in (1, 3, 5))


class Picture:
    """칸마다 색표 번호를 담는 그림. 비어 있는 칸은 255."""

    def __init__(self, w, h):
        self.w, self.h = w, h
        self.dots = np.full((h, w), 255, np.uint8)
        self.y, self.x = np.mgrid[0:h, 0:w]

    def fill(self, mask, material, level):
        """level은 색표에서 몇 번째로 밝은 색인지. 소수는 버린다."""
        top = len(PALETTES['day'][material]) - 1
        level = np.clip(np.floor(np.broadcast_to(level, mask.shape)), 0, top)
        self.dots[mask] = SLOT[material] + level[mask].astype(np.uint8)

    def image(self, scene):
        colours = [rgb(c) for m in ORDER for c in PALETTES[scene][m]]
        table = np.zeros((256, 4), np.uint8)
        table[:len(colours)] = [(*c, 255) for c in colours]
        return Image.fromarray(table[self.dots], 'RGBA')


def sky(p, horizon):
    """띠 다섯 줄. 띠가 만나는 두 줄만 엇갈리게 섞어 도트 느낌을 살린다."""
    level = np.clip(p.y / horizon, 0, 1) ** 1.15 * 4.99
    edge = np.floor(level) != np.floor(np.clip((p.y + 3) / horizon, 0, 1) ** 1.15 * 4.99)
    p.fill(np.ones((p.h, p.w), bool), 'sky', level + np.where(edge & ((p.x + 2 * (p.y % 2)) % 4 < 2), 1, 0))


def cloud(p, puffs, flat_y):
    """둥근 덩어리를 이어 붙이고, 왼쪽 위에서 빛을 받게 칠한다."""
    def union(dx, dy, shrink):
        out = np.zeros((p.h, p.w), bool)
        for cx, cy, r in puffs:
            out |= (p.x - cx - dx) ** 2 + ((p.y - cy - dy) * 1.06) ** 2 < max(0, r - shrink) ** 2
        return out
    body = union(0, 0, 0) & (p.y < flat_y)
    p.dots[body] = SLOT['cloud'] + 1
    p.dots[body & union(-1, -2, 2)] = SLOT['cloud'] + 2
    p.dots[body & union(-2, -4, 5)] = SLOT['cloud'] + 3
    # 덩어리마다 아래쪽에 그늘을 넣어 겹친 솜처럼 보이게 한다
    for cx, cy, r in puffs:
        d = np.hypot(p.x - cx, (p.y - cy) * 1.06)
        shade = body & (d < r) & (np.hypot(p.x - cx + r * .28, (p.y - cy) * 1.06 + r * .42) > r * 1.12)
        p.dots[shade] = np.maximum(SLOT['cloud'], p.dots[shade] - 1)


def volcano(p, cx, top, base, rim, spread, seed=3):
    """능선마다 왼쪽 면은 밝고 오른쪽 면은 어둡다. 아래로 갈수록 능선이 갈라진다."""
    rng = np.random.default_rng(seed)
    height = base - top
    v = (p.y - top) / height
    wobble = lambda n, amount: np.repeat(rng.integers(-amount, amount + 1, n), 4)[:p.h]
    steps = p.h // 4 + 1
    half = rim + spread * np.clip(v, 0, 2) ** 1.32
    left = cx - half[:, 0] - wobble(steps, 1)
    right = cx + half[:, 0] + wobble(steps, 1)
    u = np.clip((np.arange(p.w) - cx) / rim, -1, 1)
    lip = np.round(top + 3.2 * (1 - np.abs(u) ** 2.2) - np.where(np.abs(u) > .6, 1.4, 0) + .9 * np.sin(np.arange(p.w) * .55)).astype(int)
    body = (p.x >= left[:, None]) & (p.x <= right[:, None]) & (p.y >= lip[None, :])

    ridges = [(t + rng.uniform(-.05, .05), 0, rng.uniform(0, 9)) for t in np.linspace(-1.02, 1.02, 6)]
    ridges += [(t + rng.uniform(-.05, .05), rng.uniform(.3, .62), rng.uniform(0, 9)) for t in np.linspace(-.8, .8, 5)]
    t = (p.x - cx) / np.maximum(1, half)
    before, after = np.full(t.shape, -1.3), np.full(t.shape, 1.3)
    for at, start, phase in ridges:
        line = at + (.07 * np.sin(v * 8 + phase) + .035 * np.sign(np.sin(v * 19 + phase * 2)))
        grown = v >= start
        before = np.where(grown & (line <= t), np.maximum(before, line), before)
        after = np.where(grown & (line > t), np.minimum(after, line), after)
    across = (t - before) / (after - before)  # 골짜기 0, 능선에서 꺾여 다시 1
    lit = across > .56  # 다음 능선의 왼쪽 면
    crease = (across > .5) & (across <= .56)
    level = np.where(lit, 3, 1) + np.where(t > .3, -1, 0) + np.where((t < -.45) & lit, 1, 0)
    level = np.where(crease, np.minimum(level, 1) - (t > .3), level)
    p.dots[body] = (SLOT['rock'] + np.clip(level, 0, 4))[body].astype(np.uint8)
    # 바위 턱: 빛 받는 면에 짧은 가로 그늘
    for _ in range(int(height * 2.4)):
        yy, xx = int(rng.uniform(top + height * .3, base)), int(rng.uniform(cx - rim - spread, cx + rim + spread))
        long = int(rng.integers(3, 8))
        for i in range(long):
            a, b = yy + i // 3, xx + i
            if 0 <= a < p.h - 1 and 0 <= b < p.w and body[a, b] and lit[a, b]:
                p.dots[a, b] = max(SLOT['rock'], p.dots[a, b] - 1)
    # 눈: 빛 받는 능선을 따라 길게, 골짜기에서는 짧게
    drip = .16 + .2 * np.clip(1 - np.abs(across - .5) * 2.1, 0, 1) + .02 * np.sign(np.sin(p.x * .9))
    snow = body & (v < drip)
    p.dots[snow] = np.where(lit, SLOT['snow'] + 2, np.where(crease, SLOT['snow'] + 1, SLOT['snow'] + (t < .3)))[snow].astype(np.uint8)
    rim_line = body & (p.y <= lip[None, :] + 1)
    p.dots[rim_line] = SLOT['snow'] + 2
    return body


def hill(p, line, material, seed, tufts=0, checks=None):
    """line은 칸마다 윗선 높이. 윗선에 밝은 풀을 두르고 아래로 갈수록 한 단계 어두워진다."""
    rng = np.random.default_rng(seed)
    line = np.round(line).astype(int)
    depth = p.y - line[None, :]
    body = depth >= 0
    p.fill(body, material, np.where(depth < 14, 2, 1))
    if checks:  # 언덕을 따라 휘는 풀밭 무늬
        wide, lean = checks
        row = np.floor(np.sqrt(np.maximum(0, depth)) * .95 + .1)
        col = np.floor((p.x + lean * depth) / wide)
        dark = body & ((row + col) % 2 == 0) & (depth > 2)
        p.fill(dark, material, np.where(depth < 34, 1, 0))
        light = body & ~dark
        p.fill(light, material, np.where(depth < 34, 2, 1))
    p.dots[body & (depth < 2)] = SLOT[material] + 3
    p.dots[body & (depth == 2) & ((p.x * 7 + line[None, :] * 3) % 5 < 3)] = SLOT[material] + 3
    for _ in range(tufts):  # 드문드문 난 풀포기
        gx = int(rng.integers(2, p.w - 3))
        gy = int(line[gx] + 5 + rng.uniform(0, 1) ** 1.3 * 60)
        if gy >= p.h - 1:
            continue
        for a, b, tone in ((-1, -1, 3), (0, 0, 3), (-1, 1, 3), (1, 0, 0), (1, 1, 0), (1, -1, 0)):
            if p.dots[gy + a, gx + b] >= SLOT[material]:
                p.dots[gy + a, gx + b] = SLOT[material] + tone
    return line


def bushes(p, line, spots, material='leaf'):
    for bx, r in spots:
        by = int(line[int(bx)]) + 1
        for cx, rr in ((bx - r, r * .7), (bx + r, r * .75), (bx, r)):
            d = np.hypot(p.x - cx, p.y - by + rr * .35)
            body = (d < rr) & (p.y <= by)
            p.dots[body] = SLOT[material] + 0
            p.dots[body & (np.hypot(p.x - cx + .8, p.y - by + rr * .35 + 1.2) < rr * .85)] = SLOT[material] + 1
            p.dots[body & (np.hypot(p.x - cx + 1.4, p.y - by + rr * .35 + 1.8) < rr * .5)] = SLOT[material] + 2


def palm(p, x, foot, tall, lean, size, seed):
    rng = np.random.default_rng(seed)
    def dot(px, py, code):
        if 0 <= py < p.h and 0 <= px < p.w:
            p.dots[int(py), int(px)] = code
    for i in range(tall + 1):
        t = i / tall
        cx = round(x + lean * t ** 1.8)
        wide = 2 if t > .25 else 3
        for k in range(wide + 1):
            tone = 0 if k == wide else 2 if k == 0 else 1
            dot(cx + k - 1, foot - i, SLOT['trunk'] + (0 if i % 5 == 4 else tone))
        if i % 5 == 0 and i:
            dot(cx - 2, foot - i, SLOT['trunk'] + 1)
    hx, hy = round(x + lean) + .5, foot - tall - 1
    # 잎: 뒤쪽 어두운 잎부터. (끝 x, 끝 y, 휘는 높이, 단계)
    leaves = [(-.8, .62, .1, 0), (.8, .66, .1, 0), (-.35, .78, .05, 0), (.42, .74, .05, 0),
              (-1.05, .1, .42, 1), (1.05, .16, .42, 1), (-.62, -.36, .3, 1), (.68, -.34, .3, 1), (.05, -.5, .1, 1)]
    for ex, ey, arch, tone in leaves:
        n = int(size * 3)
        for i in range(n + 1):
            t = i / n
            lx = hx + ex * size * t
            ly = hy + ey * size * t - arch * size * 4 * t * (1 - t) * .55
            thick = max(1, round((size * .27) * np.sin(np.pi * min(1, t * .82 + .18))))
            for k in range(thick):
                notch = k == thick - 1 and int(lx) % 2 == 0 and thick > 1
                if notch:
                    continue
                dot(round(lx), round(ly) + k, SLOT['leaf'] + (min(2, tone + 1) if k == 0 else tone if k < thick - 1 else 0))
    for a, b in ((0, 1), (1, 1), (0, 2), (2, 1)):
        dot(hx + a - 1, hy + b, SLOT['trunk'] + (2 if a == 0 else 1))


def bump(x, at, height, width):
    return height * np.exp(-((x - at) / width) ** 2)


# ---------- 경기 배경 ----------
CRATER_X, CRATER_Y = 167, 44


def match_picture():
    p = Picture(330, 165)
    x = np.arange(p.w)
    sky(p, 112)
    cloud(p, [(18, 52, 15), (38, 40, 19), (60, 45, 15), (74, 62, 13), (8, 78, 20), (34, 70, 22), (60, 80, 20), (84, 86, 13), (20, 96, 24), (52, 98, 22), (78, 102, 16)], 130)
    cloud(p, [(318, 62, 16), (298, 54, 14), (282, 66, 12), (262, 82, 12), (278, 88, 17), (304, 80, 20), (326, 86, 18), (252, 98, 12), (272, 104, 18), (300, 102, 20), (324, 106, 20)], 130)
    rock = volcano(p, CRATER_X, CRATER_Y, 118, 25, 76)
    ground = np.where(rock.any(0), rock.argmax(0), p.h)
    a = hill(p, 105 + 3 * np.sin(x / 34 + 1.2) + 8 * np.exp(-((x - 165) / 60) ** 2), 'far', 1)
    b = hill(p, 121 - bump(x, 262, 13, 66) - bump(x, 60, 6, 50) + 2 * np.sin(x / 21), 'mid', 2, checks=(17, .5))
    left = 156 - bump(x, 24, 47, 88)
    right = 160 - bump(x, 338, 38, 72)
    palm(p, 33, 112, 27, 4, 14, 1)
    palm(p, 17, 111, 21, -3, 12, 2)
    palm(p, 313, 128, 27, -4, 14, 3)
    c = hill(p, np.minimum(left, right), 'near', 3, tufts=70, checks=(19, .9))
    p.skyline = np.minimum.reduce([ground, a, b, c])
    p.rock = rock & (p.y < np.minimum.reduce([a, b, c])[None, :])
    return p


def add_night_sky(im, p):
    """하늘이 보이는 칸에만 별을 찍고, 화산과 오른쪽 구름 사이에 달을 띄운다."""
    px = im.load()
    open_sky = p.dots < SLOT['cloud']
    mx, my, size = 232, 40, 8
    rng = np.random.default_rng(5)
    placed = []
    for _ in range(4000):
        sx, sy = int(rng.integers(2, p.w - 3)), int(rng.integers(7, 100))
        if not open_sky[max(0, sy - 3):sy + 4, sx - 2:sx + 3].all() or np.hypot(sx - mx, sy - my) < 18 or any(np.hypot(sx - a, sy - b) < 13 for a, b in placed):
            continue
        placed.append((sx, sy))
        px[sx, sy] = (*rgb('#e9edff'), 255)
        if len(placed) % 6 == 0:
            for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                px[sx + a, sy + b] = (*rgb('#7d88c8'), 255)
    d = np.hypot(p.x - mx, p.y - my)
    for yy, xx in zip(*np.nonzero((d < size + 5) & open_sky)):
        if d[yy, xx] < size + .3:
            lit = np.hypot(xx - mx + 2.5, yy - my + 1.5) < size - .6
            px[int(xx), int(yy)] = (*rgb('#fff6d8' if lit else '#d9cfb8'), 255)
        elif (xx + yy) % 2 == 0 or d[yy, xx] < size + 2.5:
            px[int(xx), int(yy)] = (*rgb('#3a4588'), 255)
    for a, b, w, h in ((-3, -2, 3, 2), (2, 2, 2, 2), (-1, 4, 2, 1), (3, -4, 2, 1)):
        for i in range(w):
            for j in range(h):
                px[mx + a + i, my + b + j] = (*rgb('#e6dabb'), 255)
    return im


# 분화구 가장자리에서 골짜기를 따라 내려오는 용암. (x, y, 너비)
STREAMS = [
    [(167, 43, 5), (167, 52, 4), (165, 62, 3), (166, 72, 4), (163, 82, 3), (161, 92, 4), (159, 102, 5), (156, 122, 8)],
    [(166, 68, 2), (171, 75, 2), (174, 84, 3), (178, 96, 3), (187, 110, 4), (192, 122, 5)],
    [(152, 44, 3), (150, 52, 2), (147, 61, 2), (143, 71, 2), (138, 80, 1)],
    [(183, 45, 3), (187, 53, 2), (190, 62, 2), (195, 72, 2), (200, 81, 1)],
]


def lava_picture(p):
    out = np.zeros((p.h, p.w, 4), np.uint8)
    masks = []
    for scale in (1, .45):
        mask = np.zeros((p.h, p.w), bool)
        for line in STREAMS:
            ys = np.arange(line[0][1], line[-1][1] + 1)
            xs = np.interp(ys, [q[1] for q in line], [q[0] for q in line])
            ws = np.interp(ys, [q[1] for q in line], [q[2] for q in line]) * scale
            for yy, xx, ww in zip(ys, xs, ws):
                ww = ww * (1 + .25 * np.sin(yy * .9))
                a = int(round(xx - ww / 2))
                mask[yy, a:a + max(1 if scale == 1 else 0, int(round(ww)))] = True
        masks.append(mask)
    outer, inner = masks
    near = np.zeros_like(outer)
    for dx, dy in ((1, 0), (-1, 0), (2, 0), (-2, 0), (0, 1), (0, -1)):
        near |= np.roll(outer, (dy, dx), (0, 1))
    out[near] = (*rgb('#e8263a'), 90)
    out[outer] = (*rgb('#f0443c'), 255)
    out[inner] = (*rgb('#ffb07a'), 255)
    out[~p.rock] = 0
    return Image.fromarray(out, 'RGBA')


# ---------- 메인 화면, 로그인, 온라인 로비 ----------
HILLS_TOP = 84  # 언덕 띠는 산 그림의 이 줄부터 놓인다


def menu_mountain():
    p = Picture(300, 150)
    sky(p, 118)
    cloud(p, [(48, 34, 13), (64, 40, 13), (36, 50, 15), (56, 58, 18), (76, 60, 14), (12, 72, 18), (36, 80, 20), (62, 84, 20), (86, 86, 15), (104, 98, 12), (20, 102, 22), (60, 106, 22), (88, 108, 16)], 135)
    cloud(p, [(296, 60, 13), (284, 74, 14), (268, 84, 11), (300, 86, 18), (276, 98, 16), (258, 104, 12), (296, 108, 18)], 135)
    volcano(p, 203, 35, 122, 27, 88, seed=8)
    return p


def menu_hills():
    """옆으로 끝없이 이어지는 띠. 폭 600칸마다 되풀이되므로 모든 곡선도 600칸에 맞춰 돈다."""
    p = Picture(600, 66)
    turn = np.arange(p.w) * 2 * np.pi / p.w
    hill(p, 24 - 3 * np.cos(turn * 2 + .6) - 1.5 * np.sin(turn * 5), 'far', 1)
    hill(p, 33 + 6 * np.cos(turn * 3 + .4) + 2 * np.sin(turn * 4), 'mid', 2, checks=(20, .5))
    near = 43 - 12 * np.cos(turn * 2 - .35) - 4 * np.cos(turn * 3 + 1)
    for x, tall, lean, size, seed in ((26, 25, 4, 13, 1), (44, 20, -3, 11, 2), (331, 25, -4, 13, 3)):
        palm(p, x, int(near[x]) + 1, tall, lean, size, seed)
    hill(p, near, 'near', 3, tufts=90, checks=(20, .9))
    return p


def save(im, path):
    path.parent.mkdir(exist_ok=True, parents=True)
    im.save(path)
    print(path.relative_to(ROOT), im.size, path.stat().st_size, 'bytes')


if __name__ == '__main__':
    p = match_picture()
    for scene in PALETTES:
        im = p.image(scene).convert('RGB')
        save(add_night_sky(im, p) if scene == 'night' else im, ROOT / f'assets/scenery/{scene}.png')
    save(lava_picture(p), ROOT / 'assets/scenery/lava.png')
    mountain, hills = menu_mountain().image('day'), menu_hills().image('day')
    save(mountain.convert('RGB'), ROOT / 'assets/menu/mountain.png')
    save(hills, ROOT / 'assets/menu/hills.png')
    mountain.alpha_composite(hills.crop((0, 0, 300, 66)), (0, HILLS_TOP))
    save(mountain.convert('RGB'), ROOT / 'assets/menu/meadow.png')
    to_x, to_y = lambda dx: round(dx * 8 / 3 - 40), lambda dy: round(dy * 8 / 3 - 14)
    print('SKYLINE =', [to_y(p.skyline[min(p.w - 1, round((gx + 40) * 3 / 8))]) for gx in range(0, 801, 20)])
    print('RIM =', [[to_x(c), to_y(p.rock[:, c].argmax())] for c in range(CRATER_X - 27, CRATER_X + 28, 3)])
