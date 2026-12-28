"""랭크 엠블럼 시안을 그립니다. 24x24 도트, 주제 셋 x 등급 여섯.

  python3 draw.py    img/<주제>-<등급>.png 과 확인용 img/sheet.png 를 만듭니다
"""
import math
from pathlib import Path
from PIL import Image

N = 24
INK = '#1d1420'
OUT = Path(__file__).parent / 'img'
TIERS = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'master']
# 밝은 색부터 네 단계
RAMP = {
    'bronze': ['#f2b27a', '#c97a3c', '#96502a', '#643018'],
    'silver': ['#ffffff', '#cfd9e4', '#97a6b8', '#5f7086'],
    'gold': ['#fff5b0', '#ffd23f', '#e39a14', '#a3620c'],
    'platinum': ['#dcfff6', '#66dfcb', '#1fa193', '#116662'],
    'diamond': ['#f0fbff', '#8fd0ff', '#3c88ec', '#1f4db0'],
    'master': ['#ffd6ec', '#ff6db3', '#c92f80', '#7a1858'],
}
MEAT = ['#f7a56a', '#d0603a', '#a23f29', '#74291f']
BONE = ['#ffffff', '#fff1d2', '#e2c79a', '#b3925f']
ROCK = ['#a98c78', '#7d6252', '#5b463c', '#3f302b']
LAVA = ['#fff3a0', '#ffc02e', '#ff7a1c', '#d8391b']
LEAF = ['#b6ec6a', '#74c23c', '#428a2c', '#2a5f24']
DINO = {'a': '#4a3b1f', 'b': '#e5ab3d', 'c': '#fdc760', 'd': '#2379ea', 'e': '#ffffff'}
HEAD = [  # 게임에 나오는 노란 공룡(assets/tard.png)의 머리
    '..aaaaaaaaaaaa', '.aabbbbccccccca', 'adabbbbbccbbbca', 'adabeeebcacccaa', 'aaabeaebcccccca',
    '.adaeeebcccccca', '.adabbbbcccccca', '.aaabbbbbcaaaaa', '...aabbcccca...']


def rgb(value):
    return tuple(int(value[i:i + 2], 16) for i in (1, 3, 5)) + (255,)


class Layer(dict):
    """{(x, y): '#색'} 한 겹"""

    def shade(self, inside, box, ramp, cuts=(.3, .72, 1.25), light=(.55, 1)):
        """왼쪽 위에서 빛이 온다고 보고 도형 안을 네 단계로 칠합니다."""
        x0, y0, x1, y1 = box
        for y in range(N):
            for x in range(N):
                px, py = x + .5, y + .5
                if not inside(px, py):
                    continue
                v = (px - x0) / (x1 - x0) * light[0] + (py - y0) / (y1 - y0) * light[1]
                self[x, y] = ramp[sum(v >= c for c in cuts)]
        return self

    def ellipse(self, cx, cy, rx, ry, ramp, **kw):
        return self.shade(lambda x, y: ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1,
                          (cx - rx, cy - ry, cx + rx, cy + ry), ramp, **kw)

    def poly(self, points, ramp, **kw):
        def inside(x, y):
            hit = False
            for (ax, ay), (bx, by) in zip(points, points[1:] + points[:1]):
                if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
                    hit = not hit
            return hit
        xs, ys = [p[0] for p in points], [p[1] for p in points]
        return self.shade(inside, (min(xs), min(ys), max(xs), max(ys)), ramp, **kw)

    def rows(self, left, top, rows, colors):
        for y, row in enumerate(rows):
            for x, key in enumerate(row):
                if key != '.':
                    self[left + x, top + y] = colors[key]
        return self

    def dots(self, color, *points):
        for point in points:
            self[point] = color
        return self

    def only(self, keep):
        for point in [p for p in self if not keep(*p)]:
            del self[point]
        return self

    def outlined(self, ink=INK):
        edge = {(x + dx, y + dy) for x, y in self for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))} - set(self)
        return Layer({**{p: ink for p in edge}, **self})


def stack(*layers):
    image = Image.new('RGBA', (N, N))
    for layer in layers:
        for (x, y), color in layer.items():
            if 0 <= x < N and 0 <= y < N:
                image.putpixel((x, y), rgb(color))
    return image


def key(ramp, extra=None):
    return {**dict(zip('1234', ramp)), 'k': INK, **(extra or {})}


CROWN = ['1..2..3', '12.2.23', '1222233', '1r2b2r3', '2222333']


def crown(left, top, ramp=RAMP['gold'], gem='#e8342b'):
    return Layer().rows(left, top, CROWN, key(ramp, {'r': gem, 'b': '#3aa0ff'})).outlined()


def head(left, top):
    return Layer().rows(left, top, HEAD, DINO)


def flames(ramp, tops, base):
    """tops: 칸마다 불꽃이 올라가는 높이"""
    layer = Layer()
    for x, top in tops.items():
        for y in range(top, base):
            v = (y - top) / max(1, base - top)
            layer[x, y] = ramp[3 - min(3, int(v * 4))]
    return layer


# ---------- 고기: 등급 색 접시 위에서 고기가 커집니다 ----------

def plate(ramp, cx=12, cy=12, r=9.6):
    rim = Layer().ellipse(cx, cy, r, r, ramp, cuts=(.45, .95, 1.3)).outlined()
    well = Layer().ellipse(cx, cy, r - 2.6, r - 2.6, [ramp[3], ramp[3], ramp[2], ramp[2]], cuts=(.5, 1.05, 1.3))
    return rim, well


def meat(tier):
    r = RAMP[tier]
    if tier == 'bronze':
        bone = Layer().rows(4, 4, [
            '..........11....', '.........1112...', '.........1111112', '.........1111112', '........1111122.', '.......11122....',
            '......11122.....', '.....11122......', '....11122.......', '...11122........', '.111122.........', '1111122.........',
            '1111122.........', '.221122.........', '...222..........', '................'],
            key(BONE)).outlined()
        return stack(*plate(r, r=9.4), bone)
    if tier == 'silver':
        bone = Layer().rows(3, 14, ['...112', '..1123', '11123.', '1223..', '.133..', '..3...'], key(BONE)).outlined()
        leg = Layer().ellipse(13.6, 9.8, 5.6, 5.2, MEAT).poly([(7, 13), (11, 9), (15, 14), (9.5, 16.5)], MEAT).outlined()
        leg.dots(MEAT[0], (11, 7), (12, 6), (10, 8)).dots(BONE[0], (11, 6))
        return stack(*plate(r, r=9.9), bone, leg)
    if tier == 'gold':
        bones = Layer().rows(1, 8, ['22..', '112.', '1111', '.111', '1111', '122.', '23..'], key(BONE))
        bones.rows(19, 8, ['..22', '.112', '1112', '112.', '1123', '.123', '..33'], key(BONE))
        body = Layer().ellipse(12, 11.5, 7.6, 6, MEAT).outlined()
        body.dots(MEAT[3], *[(x + i, 14 - i) for x in (7, 11) for i in range(6)])
        body.dots(BONE[0], (8, 8), (9, 7))
        return stack(*plate(r, r=10.4), bones.outlined(), body)
    if tier == 'platinum':
        # 뼈가 길게 나온 토마호크
        bone = Layer().rows(13, 0, ['....11...', '...1112..', '...1122..', '..1122...', '..112....', '.1122....', '.112.....', '1122.....'],
                            key(BONE)).outlined()
        fat = Layer().ellipse(10.5, 14, 8.6, 7, ['#fff6e2', '#ffe3bd', '#eebf8c', '#c98d5c']).outlined()
        lean = Layer().ellipse(10.2, 14.2, 6.6, 5, MEAT, cuts=(.35, .85, 1.3))
        lean.dots(MEAT[3], *[(x + i, 17 - i) for x in (5, 9) for i in range(6)])
        herb = Layer().rows(17, 15, ['..12.', '.122.', '12233', '.2233', '..33.'], key(LEAF)).outlined()
        return stack(*plate(r, r=10.8), bone, fat, lean, herb)
    if tier == 'diamond':
        # 보석 받침 위의 통갈비
        gem = Layer().poly([(6, 1), (18, 1), (23.4, 8), (12, 23.4), (.6, 8)], r, cuts=(.35, .75, 1.15)).outlined()
        gem.dots(r[0], *[(x, 1) for x in range(7, 17)], *[(5 - i, 3 + i) for i in range(4)], *[(8 + i, 20 + i) for i in range(2)])
        ribs = Layer()
        for x, top in ((6, 5), (10, 3), (14, 4)):
            ribs.rows(x, top, ['11', '112', '.12', '.12', '.12', '.12', '.12'], key(BONE))
        body = Layer().poly([(3, 11), (6, 9), (18, 9), (21, 11), (20.4, 15), (16.5, 17.4), (7.5, 17.4), (3.6, 15)], MEAT,
                            cuts=(.35, .8, 1.25)).outlined()
        body.dots(MEAT[3], *[(x, y) for x in (7, 11, 15) for y in range(11, 16)])
        body.dots(BONE[0], (4, 12), (5, 11), (9, 11), (12, 11))
        spark = Layer().dots('#ffffff', (19, 3), (19, 4), (19, 5), (18, 4), (20, 4))
        return stack(gem, ribs.outlined(), body, spark)
    # 마스터: 용암 불길 위의 왕고기
    fire = flames(LAVA, dict(zip(range(1, 23), [7, 3, 5, 1, 4, 6, 3, 7, 9, 8, 9, 9, 8, 9, 7, 3, 6, 4, 1, 5, 3, 7])), 21).outlined(r[3])
    bowl = Layer().poly([(1, 18.5), (23, 18.5), (19.5, 23), (4.5, 23)], r, cuts=(.3, .75, 1.1)).outlined()
    bones = Layer().rows(0, 10, ['.22.', '1122', '1111', '.111', '1111', '1223', '.33.'], key(BONE))
    bones.rows(20, 10, ['.22.', '1122', '1112', '112.', '1123', '1233', '.33.'], key(BONE))
    body = Layer().ellipse(12, 12.8, 7.8, 5.6, MEAT).outlined()
    body.dots(LAVA[1], *[(x + i, 15 - i) for x in (6, 10, 14) for i in range(5)])
    body.dots(BONE[0], (7, 9), (8, 8))
    return stack(fire, bones.outlined(), body, bowl, crown(9, 1, gem=r[2]))


# ---------- 공룡 알: 알이 깨지고 공룡이 나와 왕이 됩니다 ----------

def shell(ramp, cx, cy, rx, ry, cut=None, zig=1):
    """cut을 주면 그 높이에서 톱니 모양으로 깨진 아래쪽만 남깁니다."""
    egg = Layer().shade(lambda x, y: ((x - cx) / (rx * (1 - .16 * max(0, (cy - y) / ry)))) ** 2 + ((y - cy) / ry) ** 2 <= 1,
                        (cx - rx, cy - ry, cx + rx, cy + ry), ramp, cuts=(.42, .95, 1.28))
    if cut is not None:
        egg.only(lambda x, y: y >= cut + (0, 1, 2, 1)[x % 4] * zig)
    return egg


def nest():
    hay = {'1': '#f0cc7a', '2': '#c8964a', '3': '#8f6230'}
    return Layer().rows(3, 17, ['.1..........1..1.2', '1212.1..1..21.2121', '212312121121232123', '.3221232232123122.', '..33223323322333..'], hay).outlined()


def egg(tier):
    r = RAMP[tier]
    if tier == 'bronze':
        body = shell(r, 12, 12, 5.8, 7.4)
        body.dots(r[2], (9, 9), (10, 9), (9, 10), (14, 12), (15, 12), (15, 13), (14, 7), (10, 14), (11, 14))
        return stack(body.outlined(), nest())
    if tier == 'silver':
        body = shell(r, 12, 11.4, 7.2, 9.4)
        body.dots(r[3], (12, 2), (11, 3), (12, 4), (13, 5), (12, 6), (11, 7), (12, 8), (13, 6), (14, 7), (10, 8))
        body.dots(r[2], (7, 11), (8, 11), (7, 12), (8, 12), (15, 13), (16, 13), (15, 14), (16, 14), (10, 16), (11, 16))
        return stack(body.outlined(), nest())
    if tier == 'gold':
        # 틈으로 눈이 보입니다
        body = shell(r, 12, 12, 8.4, 10.2).outlined()
        gap = Layer()
        for x in range(5, 19):
            up, down = (0, 1, 2, 1)[x % 4], (1, 0, 1, 2)[x % 4]
            for y in range(7 + up, 14 - down + 1):
                gap[x, y] = INK
        eyes = Layer().rows(7, 9, ['eee...eee', 'eke...eke', 'eee...eee'], {'e': '#ffffff', 'k': INK})
        shine = Layer().dots('#ffffff', (8, 4), (9, 3), (7, 5))
        return stack(body, gap, eyes, shine)
    if tier == 'platinum':
        low = shell(r, 12, 13.5, 9.4, 9, cut=13).outlined()
        low.dots(r[0], (5, 17), (5, 18), (6, 19))
        cap = Layer().poly([(5, 5.4), (7, 2), (11, .9), (15, 2), (17, 5.4)], r, cuts=(.3, .8, 1.2))
        cap.only(lambda x, y: y < 5 or x % 4 in (1, 2)).outlined()
        return stack(head(4, 5), cap.outlined(), low)
    if tier == 'diamond':
        spikes = Layer()
        for points in ([(1, 18), (.8, 8), (3, 4), (6, 9), (6, 18)], [(18, 18), (18, 9), (21, 4), (23.2, 8), (23, 18)]):
            spikes.poly(points, r, cuts=(.3, .75, 1.1), light=(1, .4))
        low = Layer().poly([(2, 13), (22, 13), (22.4, 17), (17, 23), (7, 23), (1.6, 17)], r, cuts=(.35, .8, 1.2)).outlined()
        low.only(lambda x, y: y >= 13 + (0, 1, 2, 1)[x % 4] or y < 0)
        low = Layer({p: c for p, c in low.items() if c != INK}).outlined()
        low.dots(r[0], *[(9 + i, 16 + i) for i in range(4)], *[(14 - i, 16 + i) for i in range(2)], (5, 17), (6, 18), (7, 19))
        spark = Layer().dots('#ffffff', (3, 7), (3, 8), (20, 7), (20, 8))
        return stack(spikes.outlined(), spark, head(5, 4), low)
    # 마스터: 불타는 알껍데기 왕좌에 앉은 공룡 왕
    tops = [12, 8, 10, 5, 7, 9, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 9, 10, 7, 4, 9, 7]
    fire = flames(LAVA, dict(zip(range(1, 23), tops)), 19).outlined(r[3])
    low = shell(r, 12, 14, 10.4, 8.8, cut=14).outlined()
    low.dots(LAVA[1], (12, 17), (11, 18), (12, 19), (13, 18), (12, 18), (7, 18), (17, 18))
    low.dots(r[0], (4, 18), (4, 17), (5, 19))
    return stack(fire, head(5, 6), crown(8, 1, gem=r[2]), low)


# ---------- 화산: 돌무더기가 자라서 터집니다 ----------

def mountain(ramp, left, right, base, top, crater, cuts=(.42, .8, 1.15), bend=1.7):
    """crater: 분화구 반너비. 아래로 갈수록 넓게 퍼집니다."""
    cx = (left + right) / 2
    layer = Layer()
    for y in range(top, base):
        v = (y + .5 - top) / (base - top)
        half = crater + ((right - left) / 2 - crater) * v ** (1 / 1.05 if bend == 1 else bend / 1.5)
        for x in range(N):
            d = (x + .5 - cx) / half
            if abs(d) <= 1:
                k = (d + 1) / 2 + ((x * 7 + y * 3) % 5 - 2) * .035
                layer[x, y] = ramp[0 if k < .22 else 1 if k < .5 else 2 if k < .8 else 3]
    return layer


def ground(ramp, left=1, right=23):
    layer = Layer()
    for x in range(left, right):
        layer[x, 21], layer[x, 22] = ramp[1], ramp[3]
    return layer.outlined()


def volcano(tier):
    r = RAMP[tier]
    if tier == 'bronze':
        body = mountain(r, 4, 20, 21, 13, 2.4).outlined()
        smoke = Layer().dots('#e9e2dc', (12, 10), (13, 9), (12, 9), (13, 8)).outlined()
        return stack(smoke, body)
    if tier == 'silver':
        body = mountain(r, 2, 22, 22, 9, 2.6).outlined()
        hole = Layer().dots(r[3], *[(x, 9) for x in range(10, 14)])
        smoke = Layer().rows(10, 1, ['..12.', '.1122', '.122.', '112..', '.12..'], {'1': '#ffffff', '2': '#cfc8d0'}).outlined()
        return stack(smoke, body, hole)
    if tier == 'gold':
        body = mountain(r, 1, 23, 22, 7, 3.4).outlined()
        glow = Layer().dots(LAVA[2], *[(x, 7) for x in range(9, 15)]).dots(LAVA[3], *[(x, 8) for x in range(9, 15)])
        pop = Layer().rows(8, 1, ['..1..1..', '.12..2..', '.22.12.1', '..3122.2', '..3222..'], key(LAVA)).outlined(LAVA[3])
        return stack(pop, body, glow)
    if tier == 'platinum':
        body = mountain(r, 0, 24, 22, 6, 3.8).outlined()
        lava = Layer().rows(8, 5, ['12222221', '32222223', '.323.223', '.32..32.', '.23...22', '..32...2', '..22...3', '..3....2', '...2....', '...3....'],
                            key(LAVA))
        pop = Layer().rows(7, 0, ['...1..1...', '1..2.12..1', '2.122222.2', '..222222..', '..322223..'], key(LAVA)).outlined(LAVA[3])
        return stack(pop, body, lava)
    if tier == 'diamond':
        # 수정으로 된 화산
        def crystal(left, right, tip, shoulder):
            shape = Layer()
            for y in range(tip, 22):
                cut = max(0, shoulder - y) * (right - left) / 2 / (shoulder - tip + .01)
                for x in range(math.ceil(left + cut), math.floor(right - cut) + 1):
                    v = (x - left) / (right - left)
                    shape[x, y] = r[0 if v < .2 else 1 if v < .5 else 2 if v < .82 else 3]
            return shape.outlined()

        body = mountain(r, 3, 21, 22, 6, 3.6)
        for (x, y) in body:  # 결이 곧은 면
            body[x, y] = r[0 if x < 7 - (y - 14) * .2 else 1 if x < 11 else 2 if x < 16 + (y - 14) * .2 else 3]
        layers = [crystal(0, 4, 8, 12), crystal(19, 23, 6, 10), body.outlined(), crystal(2, 6, 14, 17), crystal(16, 20, 13, 16)]
        shine = Layer().dots('#ffffff', (9, 9), (9, 10), (1, 13), (1, 14), (3, 18), (3, 19), (20, 11), (17, 17), (17, 18))
        lava = Layer().rows(9, 6, ['122221', '322223', '.3223.', '..22..', '..32..', '..23..', '...2..', '...3..', '..2...', '..3...'], key(LAVA))
        pop = Layer().rows(6, 0, ['.1...1...1..', '.2..122..2..', '...12221....', '..1222221..1', '..3222223..2'], key(LAVA)).outlined(LAVA[3])
        return stack(pop, *layers, shine, lava)
    # 마스터: 대폭발
    body = mountain(r, 0, 24, 22, 10, 4.6).outlined()
    lava = Layer().rows(7, 10, ['1222222221', '3222222223', '.322332223', '.32..32.32', '.22...2..2', '32....3..3', '2....22...', '3....2....', '.....3....'],
                        key(LAVA))
    plume = Layer().ellipse(12, 4.8, 7.4, 4, LAVA, cuts=(.25, .75, 1.2)).ellipse(6.4, 6, 3.6, 2.8, LAVA).ellipse(17.6, 6, 3.6, 2.8, LAVA)
    plume.poly([(8.6, 6), (15.4, 6), (16, 11), (8, 11)], [LAVA[0], LAVA[0], LAVA[1], LAVA[2]], light=(.8, .2)).outlined()
    rocks = Layer()
    for x, y in ((0, 3), (21, 1), (1, 11), (21, 11)):
        rocks.dots(LAVA[0], (x, y)).dots(LAVA[2], (x + 1, y), (x, y + 1)).dots(LAVA[3], (x + 1, y + 1))
    return stack(rocks.outlined(r[3]), plume.outlined(r[3]), body, lava)


THEMES = {'meat': meat, 'egg': egg, 'volcano': volcano}

if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    sheet = Image.new('RGB', (6 * 216 + 24, 3 * 300 + 24), '#1a2142')
    for row, (name, draw) in enumerate(THEMES.items()):
        for col, tier in enumerate(TIERS):
            art = draw(tier)
            art.save(OUT / f'{name}-{tier}.png')
            big = art.resize((192, 192), 0)
            sheet.paste(big, (24 + col * 216, 24 + row * 300), big)
            for at, size in ((0, 48), (60, 24)):
                small = art.resize((size, size), 0)
                sheet.paste(small, (24 + col * 216 + at, 228 + row * 300), small)
    sheet.save(OUT / 'sheet.png')
