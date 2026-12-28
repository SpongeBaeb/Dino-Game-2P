"""대결 화면(js/versus.js)에 쓰는 캐릭터 선택에 쓰는 도트 키캡을 만듭니다.

assets/guide/keys.png는 한 글자 키, key-wide.png는 글자를 따로 얹는 긴 키입니다. 윗줄이 평소, 아랫줄이 눌린 모습입니다.

공룡 그림과 같은 도트 크기로 씁니다(24칸을 64px로 그림).
사용: python3 tools/bake-guide.py
"""
from pathlib import Path
from PIL import Image, ImageDraw

INK = (20, 40, 63, 255)
GLYPHS = {
    'W': ['XX...XX', 'XX...XX', 'XX.X.XX', 'XX.X.XX', 'XXXXXXX', 'XXX.XXX', 'XX...XX'],
    'S': ['.XXXXX.', 'XX...XX', 'XX.....', '.XXXXX.', '.....XX', 'XX...XX', '.XXXXX.'],
    '↑': ['...X...', '..XXX..', '.XXXXX.', 'XXXXXXX', '..XXX..', '..XXX..', '..XXX..'],
    '↓': ['..XXX..', '..XXX..', '..XXX..', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'],
    'A': ['..XXX..', '.XX.XX.', 'XX...XX', 'XX...XX', 'XXXXXXX', 'XX...XX', 'XX...XX'],
    'D': ['XXXXX..', 'XX..XX.', 'XX...XX', 'XX...XX', 'XX...XX', 'XX..XX.', 'XXXXX..'],
    '←': ['...X...', '..XX...', '.XXXXXX', 'XXXXXXX', '.XXXXXX', '..XX...', '...X...'],
    '→': ['...X...', '...XX..', 'XXXXXX.', 'XXXXXXX', 'XXXXXX.', '...XX..', '...X...'],
    '': [],
}


def key(glyph, down, w=15):
    """w x 16칸. 눌린 키는 옆면이 사라지고 3칸 내려갑니다."""
    im = Image.new('RGBA', (w, 16))
    d = ImageDraw.Draw(im)
    top = 3 if down else 0
    d.rectangle((1, top, w - 2, 15), fill=INK)
    d.rectangle((0, top + 1, w - 1, 14), fill=INK)
    if not down:
        d.rectangle((1, 11, w - 2, 14), fill=(201, 150, 84, 255))
        d.rectangle((1, 14, w - 2, 14), fill=(160, 108, 58, 255))
    face = (255, 210, 63, 255) if down else (255, 246, 220, 255)
    d.rectangle((1, top + 1, w - 2, top + 11), fill=face)
    d.line((2, top + 1, w - 3, top + 1), fill=(255, 236, 150, 255) if down else (255, 255, 255, 255))
    d.line((1, top + 11, w - 2, top + 11), fill=(222, 160, 38, 255) if down else (228, 208, 164, 255))
    for y, row in enumerate(GLYPHS[glyph]):
        for x, c in enumerate(row):
            if c == 'X':
                im.putpixel((4 + x, top + 3 + y), INK)
    return im


out = Path(__file__).parents[1] / 'assets/guide'
sheet = Image.new('RGBA', (15 * len(GLYPHS), 32))
for i, g in enumerate(GLYPHS):
    sheet.paste(key(g, False), (i * 15, 0))
    sheet.paste(key(g, True), (i * 15, 16))
sheet.save(out / 'keys.png')
wide = Image.new('RGBA', (36, 32))
wide.paste(key('', False, 36), (0, 0))
wide.paste(key('', True, 36), (0, 16))
wide.save(out / 'key-wide.png')
