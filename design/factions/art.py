"""진영 시안에 쓰는 도트 그림을 만듭니다: python3 design/factions/art.py"""
import math, os
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'img')
INK = '#1d1420'


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) + (255,)


class Dots:
    def __init__(self, w, h):
        self.im = Image.new('RGBA', (w, h))
        self.w, self.h = w, h

    def dot(self, x, y, c):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.im.putpixel((int(x), int(y)), rgb(c))

    def box(self, x, y, w, h, c):
        for j in range(h):
            for i in range(w):
                self.dot(x + i, y + j, c)

    def blob(self, cx, cy, rx, ry, paint):
        for y in range(self.h):
            for x in range(self.w):
                u, v = (x + .5 - cx) / rx, (y + .5 - cy) / ry
                if u * u + v * v <= 1:
                    self.dot(x, y, paint(x, y, u, v))

    def outline(self):
        src = self.im.copy()
        for y in range(self.h):
            for x in range(self.w):
                if src.getpixel((x, y))[3]:
                    continue
                if any(0 <= x + a < self.w and 0 <= y + b < self.h and src.getpixel((x + a, y + b))[3] for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    self.dot(x, y, INK)


W, H = 52, 44


def fire(frame):
    d = Dots(W, H)
    # 받침 막대와 꼬챙이
    for x in (5, 44):
        d.box(x, 13, 3, 30, '#7a4a2c')
        d.box(x, 13, 1, 30, '#a56a3f')
        d.box(x - 2, 10, 2, 4, '#7a4a2c')
        d.box(x + 3, 10, 2, 4, '#7a4a2c')
    d.box(2, 12, 48, 2, '#d9d4c5')

    def meat(x, y, u, v):
        if (x + y) % 8 < 2 and abs(u) < .85:
            return '#5a2318'  # 석쇠 자국
        light = -u * .4 - v
        return '#f09a55' if light > .62 else '#c65a2e' if light > -.35 else '#8f3820'
    d.blob(26, 13, 15, 9.5, meat)
    for x in (8, 41):  # 뼈
        d.box(x, 11, 3, 4, '#fff4dc')
        d.box(x if x < 20 else x + 1, 9, 2, 8, '#fff4dc')
    # 장작
    for i, c in enumerate(('#6b3d24', '#8a5232')):
        d.box(12 + i * 3, 39 + i * 2, 28 - i * 6, 2, c)
    d.outline()
    # 불: 고기 밑에서 멈춥니다
    for x in range(12, 40):
        u = (x + .5 - 26) / 14
        reach = (1 - u * u) * 12 + 2.6 * math.sin(x * 1.25 + frame * math.pi / 2) + 1.4 * math.sin(x * .6 - frame * math.pi / 2)
        reach = max(1, min(14, reach))
        for k in range(int(reach)):
            t = k / reach
            c = '#fff0a0' if t < .3 - abs(u) * .3 else '#ffc02e' if t < .62 - abs(u) * .3 else '#ff7a1a' if t < .88 else '#e23b1c'
            d.dot(x, 38 - k, c)
    return d.im


def raw():
    d = Dots(W, H)
    # 얼음 접시
    for y in range(30, 43):
        inset = max(0, y - 38)
        for x in range(4 + inset, 48 - inset):
            d.dot(x, y, '#ffffff' if y == 30 else '#dff5ff' if y < 33 else '#a9dcf2' if (x + y) % 13 > 2 else '#d3f1fd')
    for x in range(6, 46):
        if y and x % 9 < 4:
            d.dot(x, 41, '#7fbfdd')

    # 채 썬 생고기 더미
    def strands(x, y, u, v):
        if v > .97:
            return '#8f1f38'
        s = (x * 2 + int(3 * math.sin(y * .9)) + y * 3) % 9
        light = -u * .5 - v
        if s < 2:
            return '#ffb3b8' if light > .1 else '#e8697a'
        if s < 6:
            return '#e8475c' if light > -.1 else '#c22d48'
        return '#b3243f'
    d.blob(26, 30, 18.5, 17, lambda x, y, u, v: strands(x, y, u, v) if y < 31 else ('#dff5ff' if y < 33 else '#a9dcf2'))
    # 노른자
    d.blob(26, 14.5, 7.5, 5.5, lambda x, y, u, v: '#fff3b0' if -u - v > .75 and u * u + v * v < .7 else '#ffc21f' if v < .45 else '#e8940f')
    # 쪽파
    for x, y in ((14, 22), (17, 26), (36, 22), (33, 27), (40, 27), (24, 25), (11, 27)):
        d.box(x, y, 2, 1, '#8fdc4b')
        d.dot(x, y + 1, '#4b8f2c')
    d.outline()
    return d.im


def banner(kind):
    """천장에 매단 천 현수막 (78x52). 직화는 밑단이 그을렸고, 육회는 고드름이 맺혔습니다."""
    dark, base, light, trim = {'fire': ('#a83a0e', '#cf4a14', '#e2622a', '#ffc24a'), 'raw': ('#0d6072', '#12798f', '#2391a6', '#ffc0c6')}[kind]
    d = Dots(78, 52)
    hem = {}
    for x in range(5, 73):
        fold = math.sin(x * .33 + (0 if kind == 'fire' else 1.4))
        cloth = light if fold > .72 else dark if fold < -.78 else base
        if kind == 'fire':
            hem[x] = 42 + round(1.6 * math.sin(x * .9) + 1.6 * math.sin(x * .37 + 1))
        else:
            hem[x] = 41
        for y in range(5, hem[x]):
            c = cloth
            if y in (8, 9) and 7 <= x <= 70:
                c = trim
            if kind == 'fire' and y >= hem[x] - 4:
                c = ['#ff9a2e', '#7a2408', '#3a1510', '#241012'][y - hem[x] + 4]
            if kind == 'raw' and y >= 39:
                c = '#dff5ff'
            d.dot(x, y, c)
    if kind == 'raw':  # 고드름
        for x, n in ((7, 4), (13, 7), (19, 3), (26, 5), (33, 8), (40, 4), (46, 6), (53, 3), (59, 7), (66, 5)):
            for k in range(n):
                half = max(0, round((1 - k / n) * 1.6))
                for i in range(-half, half + 1):
                    d.dot(x + i, 41 + k, '#ffffff' if i == -half else '#a9dcf2')
    # 나무 봉과 끈을 묶은 자리
    d.box(1, 2, 76, 4, '#8a5232')
    d.box(1, 2, 76, 1, '#b97a4a')
    for x in (12, 63):
        d.box(x, 0, 3, 7, '#f0cf94')
        d.box(x + 2, 0, 1, 7, '#b98847')
    d.outline()
    return d.im


ICONS = {
    'fire': ({'o': INK, 'r': '#ff6a1a', 'y': '#ffc93a', 'w': '#fff4b8'}, [
        '....oo.....', '...oroo....', '...orrroo..', '..orrrrro..', '.oorryrrroo', '.orryyyrrro', '.orrywyyrro', '.oorywwyroo', '..ooooooo..']),
    'raw': ({'o': INK, 'r': '#ff5a72', 'd': '#c22d48', 'p': '#ffc0c6', 'y': '#ffc93a', 'w': '#fff4b8', 'i': '#d3f1fd'}, [
        '....ooo....', '...owyyo...', '..ooyyyoo..', '.orpoooprdo'[:11], '.orrprrprdo', 'orprrdrprdo', 'orrprrdrrdo', 'oiiiiiiiiio', '.ooooooooo.']),
}

os.makedirs(OUT, exist_ok=True)
sheet = Image.new('RGBA', (W * 4, H))
for f in range(4):
    sheet.paste(fire(f), (W * f, 0))
sheet.save(f'{OUT}/fire.png')
for kind in ('fire', 'raw'):
    banner(kind).save(f'{OUT}/banner_{kind}.png')
raw().save(f'{OUT}/raw.png')
for name, (colors, rows) in ICONS.items():
    d = Dots(11, 9)
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != '.':
                d.dot(x, y, colors[ch])
    d.im.save(f'{OUT}/icon_{name}.png')
