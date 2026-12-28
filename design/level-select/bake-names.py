"""난이도 이름 그림(names.png)을 만듭니다. 사용: python3 bake-names.py <Galmuri14.ttf> <저장할 파일>

작은 Galmuri11 굵은 글꼴에서는 '보통'이 '보동'처럼 보여서, 획이 또렷한 Galmuri14를 한 도트 굵게 씁니다.
한 줄에 한 이름, 줄 높이 16도트.
"""
import sys
from PIL import Image, ImageDraw, ImageFont

font = ImageFont.truetype(sys.argv[1], 15)
sheet = Image.new('RGBA', (48, 48))
draw = ImageDraw.Draw(sheet)
draw.fontmode = '1'
for i, name in enumerate(['쉬움', '보통', '어려움']):
    left, top, right, bottom = draw.textbbox((0, 0), name, font=font)
    x = (48 - (right - left) - 1) // 2 - left
    y = i * 16 + (16 - (bottom - top)) // 2 - top
    for dx in (0, 1):
        draw.text((x + dx, y), name, font=font, fill=(20, 40, 63, 255))
sheet.save(sys.argv[2])
