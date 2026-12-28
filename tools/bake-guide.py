"""경기 시작 설명에 쓰는 도트 그림을 만듭니다: 키캡(keys.png)과 나무 표지판(sign.png).

공룡 그림과 같은 도트 크기로 씁니다(24칸을 64px로 그림).
사용: python3 tools/bake-guide.py <저장할 폴더>
"""
import random
import sys
from pathlib import Path
from PIL import Image, ImageDraw

INK = (20, 40, 63, 255)
GLYPHS = {
    'W': ['XX...XX', 'XX...XX', 'XX.X.XX', 'XX.X.XX', 'XXXXXXX', 'XXX.XXX', 'XX...XX'],
    'S': ['.XXXXX.', 'XX...XX', 'XX.....', '.XXXXX.', '.....XX', 'XX...XX', '.XXXXX.'],
    '↑': ['...X...', '..XXX..', '.XXXXX.', 'XXXXXXX', '..XXX..', '..XXX..', '..XXX..'],
    '↓': ['..XXX..', '..XXX..', '..XXX..', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'],
    '': [],
}


def key(glyph, down):
    """15x16칸. 눌린 키는 옆면이 사라지고 3칸 내려갑니다."""
    im = Image.new('RGBA', (15, 16))
    d = ImageDraw.Draw(im)
    top = 3 if down else 0
    d.rectangle((1, top, 13, 15), fill=INK)
    d.rectangle((0, top + 1, 14, 14), fill=INK)
    if not down:
        d.rectangle((1, 11, 13, 14), fill=(201, 150, 84, 255))
        d.rectangle((1, 14, 13, 14), fill=(160, 108, 58, 255))
    face = (255, 210, 63, 255) if down else (255, 246, 220, 255)
    d.rectangle((1, top + 1, 13, top + 11), fill=face)
    d.line((2, top + 1, 12, top + 1), fill=(255, 236, 150, 255) if down else (255, 255, 255, 255))
    d.line((1, top + 11, 13, top + 11), fill=(222, 160, 38, 255) if down else (228, 208, 164, 255))
    for y, row in enumerate(GLYPHS[glyph]):
        for x, c in enumerate(row):
            if c == 'X':
                im.putpixel((4 + x, top + 3 + y), INK)
    return im


def sign():
    """80x56칸 판자 세 장과 28칸 기둥."""
    random.seed(4)
    w, h, post = 80, 57, 26
    im = Image.new('RGBA', (w, h + post))
    d = ImageDraw.Draw(im)
    for x in (16, 58):
        d.rectangle((x, h - 2, x + 5, h + post - 1), fill=(58, 33, 22, 255))
        d.rectangle((x + 1, h - 2, x + 4, h + post - 1), fill=(122, 76, 42, 255))
        d.rectangle((x + 1, h - 2, x + 1, h + post - 1), fill=(158, 104, 58, 255))
    for n, inset in enumerate((2, 0, 1)):
        y0, y1 = n * 19, n * 19 + 18
        x0, x1 = inset, w - 1 - (2 - inset)
        d.rectangle((x0 + 1, y0, x1 - 1, y1), fill=(58, 33, 22, 255))
        d.rectangle((x0, y0 + 1, x1, y1 - 1), fill=(58, 33, 22, 255))
        d.rectangle((x0 + 1, y0 + 1, x1 - 1, y1 - 1), fill=(203, 145, 84, 255))
        d.line((x0 + 1, y0 + 1, x1 - 1, y0 + 1), fill=(233, 182, 116, 255))
        d.rectangle((x0 + 1, y1 - 2, x1 - 1, y1 - 1), fill=(166, 109, 58, 255))
        for _ in range(5):
            gx, gy, gl = random.randint(x0 + 4, x1 - 16), random.randint(y0 + 4, y1 - 4), random.randint(4, 10)
            d.line((gx, gy, gx + gl, gy), fill=(189, 130, 72, 255))
        for nx in (x0 + 3, x1 - 3):
            im.putpixel((nx, y0 + 9), (58, 33, 22, 255))
    return im


out = Path(sys.argv[1])
sheet = Image.new('RGBA', (15 * len(GLYPHS), 32))
for i, g in enumerate(GLYPHS):
    sheet.paste(key(g, False), (i * 15, 0))
    sheet.paste(key(g, True), (i * 15, 16))
sheet.save(out / 'keys.png')
sign().save(out / 'sign.png')
