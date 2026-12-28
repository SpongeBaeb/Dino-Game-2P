"""블렌더 렌더를 하늘과 합쳐 게임용 webp를 만들고, scenery.js에 넣을 RIM/SKYLINE 값을 출력합니다.
   python compose_scenery.py <렌더 폴더> <출력 폴더>
하늘은 옛 그림(old-art/)에서 옛 화산을 지워 씁니다."""
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
SRC, OUT = sys.argv[1:3]
HERE = os.path.dirname(os.path.abspath(__file__))
OLD = os.path.join(HERE, 'old-art')
MOODS = ['day', 'dusk', 'eruption', 'night']
os.makedirs(OUT + '/scenery', exist_ok=True); os.makedirs(OUT + '/menu', exist_ok=True)
OLD_SKYLINE = [267, 268, 268, 268, 269, 270, 271, 272, 258, 250, 244, 232, 220, 198, 183, 174, 134, 106, 102, 102, 104,
    104, 102, 101, 116, 144, 168, 191, 212, 221, 240, 261, 279, 279, 280, 280, 280, 280, 281, 250, 248]


def inpaint(img, mask):
    """마스크 안을 둘레 색에서 부드럽게 이어 채웁니다 (거친 해상도부터 푸는 라플라스 보간)"""
    def solve(a, m):
        h, w = m.shape
        if min(h, w) > 12:
            H, W = (h + 1) // 2, (w + 1) // 2
            pa = np.pad(a * (~m)[..., None], ((0, H * 2 - h), (0, W * 2 - w), (0, 0)))
            pk = np.pad((~m).astype(float), ((0, H * 2 - h), (0, W * 2 - w)))
            k = pk.reshape(H, 2, W, 2).sum((1, 3))
            small = pa.reshape(H, 2, W, 2, 3).sum((1, 3)) / np.maximum(k, 1)[..., None]
            small = solve(small, k == 0)
            up = np.asarray(np.stack([np.array(Image.fromarray(small[..., c].astype(np.float32)).resize((w, h), Image.BILINEAR)) for c in range(3)], -1), float)
            a = np.where(m[..., None], up, a)
        for _ in range(60):
            p = np.pad(a, ((1, 1), (1, 1), (0, 0)), 'edge')
            avg = (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 4
            a = np.where(m[..., None], avg, a)
        return a
    return Image.fromarray(np.clip(solve(np.asarray(img.convert('RGB'), float), mask) + .5, 0, 255).astype('uint8'))


def clean_sky(name, src, mask):
    """화산을 지운 하늘. 한 번 만들면 old-art에 두고 다시 씁니다"""
    path = f'{OLD}/clean-{name}.png'
    if not os.path.exists(path): inpaint(Image.open(src).convert('RGB'), mask).save(path)
    return Image.open(path).convert('RGB')


def load(name, size):
    im = Image.open(f'{SRC}/{name}.png').convert('RGBA')
    return im if im.size == size else im.resize(size, Image.LANCZOS)


def poly_mask(size, pts):
    m = Image.new('L', size); ImageDraw.Draw(m).polygon(pts, fill=255)
    return np.asarray(m.filter(ImageFilter.MaxFilter(29))) > 0


def save(im, path, q): im.save(path, 'WEBP', quality=q, method=6, alpha_quality=95)


sil = [(376, 900), (376, 570)] + [((x * 20 + 40) * 2, (y + 14) * 2) for x, y in enumerate(OLD_SKYLINE) if 8 <= x <= 31] + [(1362, 590), (1362, 900)]
mask = poly_mask((1760, 880), sil)
for m in MOODS:
    if not os.path.exists(f'{SRC}/volcano-{m}.png'): continue
    sky = clean_sky(f'sky-{m}', f'{OLD}/sky-{m}.webp', mask)
    # 옛 야자수를 지운 자리의 줄무늬를 풀어 줍니다
    soft = Image.new('L', sky.size); ImageDraw.Draw(soft).rectangle((-50, 478, 235, 640), fill=255)
    sky.paste(sky.filter(ImageFilter.GaussianBlur(16)), (0, 0), soft.filter(ImageFilter.GaussianBlur(14)))
    out = sky.convert('RGBA'); out.alpha_composite(load(f'volcano-{m}', (1760, 880)))
    save(out.convert('RGB'), f'{OUT}/scenery/sky-{m}.webp', 90)
    save(load(f'hills-{m}', (3240, 423)), f'{OUT}/scenery/hills-{m}.webp', 88)

# 용암: 둘레에 붉은 빛 번짐을 더하고, 하늘로 새지 않게 화산 모양으로 자릅니다
lava = load('lava', (1760, 880)); a = np.asarray(lava.split()[3], float) / 255
va = np.asarray(load('volcano-day', (1760, 880)).split()[3], float) / 255
g = np.asarray(lava.split()[3].filter(ImageFilter.GaussianBlur(16)), float) / 255 * .75 * va
al = a + g * (1 - a)
rgb = (np.asarray(lava.convert('RGB'), float) * a[..., None] + np.array([236, 52, 62.]) * (g * (1 - a))[..., None]) / np.maximum(al, 1e-4)[..., None]
save(Image.fromarray(np.dstack([rgb, al * 255]).round().clip(0, 255).astype('uint8'), 'RGBA'), f'{OUT}/scenery/lava.webp', 90)

# 게임 좌표 윗선
ha = np.asarray(load('hills-day', (3240, 423)).split()[3]) > 128
top = lambda col: int(np.argmax(col)) if col.any() else 9999
line = []
for i in range(41):
    px = min(1759, (i * 20 + 40) * 2)
    y = min(top(va[:, px] > .5), 457 + top(ha[:, px]))
    line.append(round(y / 2 - 14))
print('SKYLINE', line)

if os.path.exists(f'{SRC}/menu-volcano-day.png'):
    pts = [(400, 1000), (400, 740), (560, 660), (600, 640), (720, 590), (765, 550), (860, 525), (960, 480), (1030, 390), (1110, 290), (1140, 225), (1210, 215),
           (1440, 215), (1510, 310), (1590, 400), (1640, 475), (1700, 480), (1760, 560), (1870, 620), (1930, 670), (1930, 1000)]
    sky = clean_sky('mountain', f'{OLD}/mountain.jpg', poly_mask((1920, 960), pts)).convert('RGBA')
    sky.alpha_composite(load('menu-volcano-day', (1920, 960)))
    sky.convert('RGB').save(f'{OUT}/menu/mountain.jpg', quality=93)
    save(load('menu-hills-day', (3840, 424)), f'{OUT}/menu/hills.webp', 88)
