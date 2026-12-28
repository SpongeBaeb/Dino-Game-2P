"""assets/background.png 한 장을 낮, 노을, 폭발, 밤 배경과 용암 그림으로 굽는다.

    pip install numpy scipy pillow
    python3 tools/bake-scenery.py          결과: assets/scenery/*.webp, js/scenery.js에 넣을 분화구 윤곽 출력

화산, 언덕, 하늘을 색으로 떼어 낸 뒤, 화산을 화면 가운데로 옮기고 시간대마다 따로 칠한다.
아래 좌표는 원본을 1100x550으로 줄인 기준이다.
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets/scenery'
W, H, S = 1760, 880, 1.6
SHIFT = (-185, 35)  # 분화구가 점수판 사이, 화면 한가운데에 오도록

source = np.asarray(Image.open(ROOT / 'assets/background.png').convert('RGB').resize((W, H), Image.LANCZOS)).astype(np.float32)
r, g, b = source[..., 0], source[..., 1], source[..., 2]
Y, X = np.mgrid[0:H, 0:W]
x, y = X / S, Y / S


def big_parts(mask, smallest):
    label, n = nd.label(mask)
    size = nd.sum(mask, label, range(n + 1))
    return size[label] >= smallest


def feather(mask):
    return np.clip(nd.gaussian_filter(nd.binary_erosion(mask, border_value=1).astype(np.float32), .8), 0, 1)[..., None]


def polygon(points):
    im = Image.new('L', (W, H))
    ImageDraw.Draw(im).polygon([(px * S, py * S) for px, py in points], fill=255)
    return np.asarray(im) > 0


def cut_layers():
    green = (g - r > 12) & (g - b > 8) & (y > 285)
    trunks = polygon([(51, 316), (57, 316), (60, 374), (49, 374)]) | polygon([(102, 312), (108, 312), (110, 372), (99, 372)])
    trunks |= polygon([(1029, 346), (1041, 346), (1045, 440), (1029, 440)])
    trunks &= nd.binary_closing(((r > g) & (r - b > 6)) | ((r + g + b < 590) & ~green & (y < 352)), iterations=2)
    dark_fronds = (y > 285) & (y < 330) & (x > 10) & (x < 155) & (r + g + b < 330) & (b < 130)
    hills = big_parts(nd.binary_closing(green | trunks | dark_fronds, iterations=2) , 400)
    hills = nd.binary_fill_holes(hills | (y > 445))
    hills &= ~((y < 378) & (x > 560) & ((g - r <= 6) | ((r + g + b < 235) & (x < 975))) & ~trunks)  # 언덕선에 묻은 바위 조각
    hills &= ~((y < 352) & (x < 170) & ~nd.binary_closing(green | dark_fronds, iterations=1) & ~trunks)  # 야자수 사이 하늘
    hills |= nd.binary_closing(hills, iterations=6) & (x > 1030) & (x < 1044) & (y > 356)  # 야자수 목의 빈틈
    hills = big_parts(hills, 400)
    hills[:, :3] |= (y[:, :3] > 354); hills[:, -3:] |= (y[:, -3:] > 372)

    snow = (x > 615) & (x < 875) & (y > 98) & (y < 200) & (b - r < 95)
    brown = (r - b > 8) & (y > 150) & (x > 325) & ~green
    grey = (x > 520) & (x < 900) & (y > 200) & (b - r < 40) & ~green
    volcano = nd.binary_closing(big_parts(snow | brown | grey, 20000), iterations=3) & ~hills
    volcano = nd.binary_opening(nd.binary_fill_holes(volcano), iterations=3)
    volcano |= polygon([(490, 289), (513, 271), (520, 300), (492, 300)])  # 구름과 섞여 빠진 어깨
    # 야자수에 가려졌던 오른쪽 기슭은 옆 바위 색으로 메운다
    known = volcano & ~((x > 975) & (y > 318))
    foot = polygon([(960, 300), (1000, 309), (1099, 372), (1099, 420), (960, 420)])
    nearest = nd.distance_transform_edt(~nd.binary_erosion(known, iterations=3), return_distances=False, return_indices=True)
    rock = source[nearest[0], nearest[1]]
    return hills, known | foot, rock, trunks


def move(layer):
    dx, dy = int(SHIFT[0] * S), int(SHIFT[1] * S)
    out = np.zeros_like(layer)
    out[max(0, dy):, :W + dx] = layer[:H - max(0, dy), -dx:]
    return out


def cloud_cover():
    white = np.clip((r - 66) / 180, 0, 1)
    left = white * np.clip((432 - x) / 14, 0, 1) * (y < 385)
    palms = nd.binary_dilation(hills & (y < 352) & (x < 170), iterations=7)  # 야자수 자리는 둘레 구름으로 메운다
    seen = nd.distance_transform_edt(palms, return_distances=False, return_indices=True)
    left = np.where(palms, nd.gaussian_filter(left[seen[0], seen[1]], 7), left)
    im = Image.fromarray((left[:, :int(440 * S)] * 255).astype(np.uint8)).transpose(Image.FLIP_LEFT_RIGHT)
    k = .82
    im = im.resize((int(im.width * k), int(im.height * k)), Image.LANCZOS)
    right = np.zeros((H, W), np.float32)
    part = np.asarray(im).astype(np.float32) / 255
    top = int(92 * S)
    rows = min(part.shape[0], H - top)
    right[top:top + rows, W - part.shape[1]:] = part[:rows]
    return np.maximum(left, right)


hills, volcano, rock, trunks = cut_layers()
rock = move(rock)
volcano = move(volcano)
clouds = cloud_cover()[..., None]
hill_a, volcano_a = feather(hills), feather(volcano)
trunk_a = nd.gaussian_filter(trunks.astype(np.float32), .8)[..., None]
crater = ((742 + SHIFT[0]) * S, (118 + SHIFT[1]) * S)


def rgb(code):
    return np.array([int(code[i:i + 2], 16) for i in (1, 3, 5)], np.float32)


def gradient(stops):
    at = [s[0] for s in stops]
    cols = np.array([rgb(s[1]) for s in stops])
    line = np.stack([np.interp(np.arange(H) / S, at, cols[:, i]) for i in range(3)], 1)
    return np.repeat(line[:, None], W, 1)


def tone(layer, shade, light, keep):
    """밝기는 그대로 두고 색을 shade에서 light 사이로 옮긴다. keep은 원래 색을 남기는 비율."""
    lum = (layer @ np.array([.3, .59, .11], np.float32))[..., None] / 255
    mapped = rgb(shade) + (rgb(light) - rgb(shade)) * np.clip((lum - .1) / .8, 0, 1)
    return mapped * (1 - keep) + layer * keep


def glow_at(cx, cy, rx, ry):
    return np.exp(-(((X - cx) / (rx * S)) ** 2 + ((Y - cy) / (ry * S)) ** 2))[..., None]


SCENES = {
    'day': dict(sky=[(0, '#3e9ff5'), (300, '#48a6f3'), (400, '#8ccbf8')], cloud=('#8fc8f6', '#ffffff')),
    'dusk': dict(sky=[(0, '#5a62b4'), (130, '#a873b4'), (250, '#f2937f'), (370, '#ffcf8a')], cloud=('#d77f94', '#ffe3bd'),
                 rock=('#3a1c33', '#ffc79c', .4), hill=('#3c3a3e', '#d7cfa0', .85), trunk=('#4a2c26', '#ffcf94', .4)),
    'eruption': dict(sky=[(0, '#2c1238'), (140, '#6d1c3f'), (270, '#c23c3a'), (380, '#ee7a4a')], cloud=('#7a2440', '#e06a55'),
                     rock=('#1e0d1f', '#c8686a', .12), hill=('#2c1838', '#a8687a', .14), trunk=('#2c1420', '#c87a62', .15)),
    'night': dict(sky=[(0, '#141a48'), (180, '#262f72'), (380, '#5358a2')], cloud=('#343c80', '#7f88c6'),
                  rock=('#1b1b3f', '#9aa0d6', .1), hill=('#1a2350', '#46c050', .1), trunk=('#2a2038', '#c39a80', .2)),
}


def add_night_sky(out):
    """구름과 화산이 없는 곳에만 별을 찍고, 화산과 오른쪽 구름 사이에 달을 띄운다."""
    mx, my, size = 782 * S, 138 * S, 25 * S
    d = np.hypot(X - mx, Y - my)
    out = out + (rgb('#c9d2ff') - out) * (np.exp(-(d / (size * 2.1)) ** 2) * .4)[..., None]
    disc = np.clip(size - d, 0, 1)[..., None]
    face = np.where((np.hypot(X - mx + 14, Y - my - 8) < size * .86)[..., None], rgb('#fff6d8'), rgb('#e4dcc6'))
    out = out * (1 - disc) + face * disc
    free = ~nd.binary_dilation((clouds[..., 0] > .02) | volcano | hills, iterations=9) & (d > size * 2.2)
    rng = np.random.default_rng(5)
    placed = []
    while len(placed) < 60:
        sx, sy = int(rng.integers(8, W - 8)), int(rng.integers(30, 460))
        if not free[sy, sx] or any(np.hypot(sx - a, sy - b) < 62 for a, b in placed):
            if rng.random() < .0005:
                break
            continue
        placed.append((sx, sy))
        k = int(rng.choice([3, 3, 4, 6]))
        out[sy:sy + k, sx:sx + k] = rgb('#e9edff') * .8 + out[sy, sx] * .2
    return out


def paint(name):
    s = SCENES[name]
    sky = gradient(s['sky'])
    body = rgb(s['cloud'][0]) + (rgb(s['cloud'][1]) - rgb(s['cloud'][0])) * clouds ** 1.5
    alpha = np.clip(clouds * 1.8, 0, 1)
    if name == 'night':
        sky = add_night_sky(sky)
    out = sky * (1 - alpha) + body * alpha
    stone = tone(rock, *s['rock']) if 'rock' in s else rock
    land = tone(source, *s['hill']) if 'hill' in s else source
    if 'trunk' in s:  # 줄기는 풀빛에 물들지 않게 따로 칠한다
        land = land * (1 - trunk_a) + tone(source, *s['trunk']) * trunk_a
    if name == 'eruption':
        light = glow_at(*crater, 150, 120)
        out = out + (rgb('#ff6a45') - out) * light * .55
        stone = stone + (rgb('#ff5a3c') - stone) * light * .4
    out = out * (1 - volcano_a) + stone * volcano_a
    out = out * (1 - hill_a) + land * hill_a
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


# 분화구 가장자리에서 골짜기를 따라 내려오는 용암. (x, y, 너비)
STREAMS = [
    [(557, 143, 15), (557, 160, 14), (551, 182, 11), (550, 206, 13), (545, 232, 11), (538, 262, 14), (533, 296, 13), (528, 335, 17), (516, 375, 22), (508, 410, 30)],
    [(549, 214, 9), (566, 234, 8), (578, 262, 8), (581, 298, 9), (594, 336, 11), (620, 372, 14), (634, 405, 18)],
    [(508, 145, 8), (501, 170, 8), (490, 196, 7), (480, 224, 7), (465, 252, 6), (454, 276, 4), (447, 292, 1)],
    [(612, 146, 8), (621, 172, 8), (634, 200, 7), (645, 228, 7), (660, 256, 6), (672, 282, 4), (680, 298, 1)],
]


def paint_lava():
    k = 2
    def stroke(scale):
        im = Image.new('L', (W * k, H * k))
        d = ImageDraw.Draw(im)
        for line in STREAMS:
            left, right = [], []
            t = np.arange(len(line))
            fine = np.linspace(0, len(line) - 1, 60)
            smooth = [nd.gaussian_filter1d(np.interp(fine, t, [p[i] for p in line]), 2, mode='nearest') for i in range(3)]
            for n, (px, py, w) in enumerate(zip(*smooth)):
                w *= scale * (1 + .22 * np.sin(n * .9) + .14 * np.sin(n * 2.3 + 1))
                left.append(((px - w / 2) * S * k, py * S * k))
                right.append(((px + w / 2) * S * k, py * S * k))
            d.polygon(left + right[::-1], fill=255)
        return np.asarray(im.resize((W, H), Image.LANCZOS)).astype(np.float32)[..., None] / 255
    outer, inner = stroke(1), stroke(.45)
    glow = nd.gaussian_filter(outer[..., 0], 16)[..., None] * 1.1
    colour = rgb('#e8263a') * (1 - outer) + (rgb('#ff3f35') * (1 - inner) + rgb('#ffa26b') * inner) * outer
    alpha = np.clip(np.maximum(outer, glow * .75), 0, 1) * volcano_a * (1 - hill_a)
    return Image.fromarray(np.dstack([colour, alpha * 255]).clip(0, 255).astype(np.uint8), 'RGBA')


OUT.mkdir(exist_ok=True)
for name in SCENES:
    paint(name).save(OUT / f'{name}.webp', quality=84, method=6)
paint_lava().save(OUT / 'lava.webp', quality=84, method=6)

far = nd.binary_opening(volcano | hills, iterations=22)  # 야자수처럼 가는 것은 빼고 센 땅의 윗선
print('SKYLINE =', [round(float(np.argmax(far[:, min(W - 1, int((gx + 40) * 2))])) * .5 - 14) for gx in range(0, 801, 20)])
columns = np.arange(int(462 * S), int(652 * S), int(9 * S))
print('RIM =', [[round(c * .5 - 40), round(float(np.argmax(volcano[:, c])) * .5 - 14)] for c in columns])
