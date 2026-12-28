"""확인용: python sheet.py <폴더> <저장할 png>. 큰 그림과 72, 48, 24px"""
import sys
from PIL import Image
IDS = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'master']
sheet = Image.new('RGB', (6 * 300, 420), '#1a2142')
for i, t in enumerate(IDS):
    im = Image.open(f'{sys.argv[1]}/{t}.png').convert('RGBA')
    big = im.resize((300, 300), 3)
    sheet.paste(big, (i * 300, 0), big)
    x = i * 300 + 50
    for s in (72, 48, 24):
        a = im.resize((s, s), 1)
        sheet.paste(a, (x, 320 + (72 - s) // 2), a)
        x += s + 20
sheet.save(sys.argv[2])
