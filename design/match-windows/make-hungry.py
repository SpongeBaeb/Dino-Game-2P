"""배고픈 표정 후보를 원래 공룡 그림(assets/<이름>.png)에 눈과 입 도트만 바꿔 만듭니다. 저장소 맨 위에서 실행합니다.
img/hungry.png: 가로는 공룡 넷(mort, doux, tard, vita) x 서 있는 동작 4칸, 세로는 후보 셋(침 꼴깍, 울먹울먹, 풀 죽음)"""
from PIL import Image

INK = {'mort': (56, 33, 33), 'doux': (33, 48, 56), 'tard': (74, 59, 31), 'vita': (50, 56, 33)}
FLESH = {'mort': (160, 67, 69), 'doux': (67, 125, 160), 'tard': (229, 171, 61), 'vita': (136, 160, 67)}
EYE = {'mort': (10, 7), 'doux': (8, 6), 'tard': (8, 7), 'vita': (8, 7)}   # 눈 세 칸의 왼쪽 위
WHITE, WATER, BLUSH = (255, 255, 255), (143, 211, 255), (240, 140, 122)
sheet = Image.new('RGBA', (96 * 4, 24 * 3))

for column, name in enumerate(INK):
    source = Image.open(f'assets/{name}.png').convert('RGBA')
    ex, ey = EYE[name]
    snout = 19 if name == 'mort' else 18
    for row in range(3):
        for frame in range(4):
            cell = source.crop((frame * 24, 0, frame * 24 + 24, 24))
            drop = 1 if frame == 2 else 0
            def dots(color, *places):
                for x, y in places:
                    cell.putpixel((x, y + drop), color + (255,))
            if row > 0:
                dots(FLESH[name], *[(ex + x, ey + y) for x in range(3) for y in range(3)])
                if name == 'doux':             # 원래 눈 위에 붙어 있던 점
                    dots(FLESH[name], (10, 5))
            if row == 0:                       # 원래 눈 그대로, 볼이 붉고 침 한 방울
                dots(BLUSH, (ex, ey + 3), (ex + 1, ey + 3))
                dots(WATER, (snout - 2, 12), (snout - 2, 13))
            if row == 1:                       # 반짝이는 큰 눈으로 올려다보며 눈물이 그렁그렁
                dots(INK[name], *[(ex + x, ey + y) for x in range(3) for y in range(3)])
                dots(WHITE, (ex + 1, ey), (ex + 2, ey), (ex, ey + 2))
                dots(WATER, (ex, ey + 3), (ex + 1, ey + 3))
                dots(BLUSH, (ex + 2, ey + 3))
            if row == 2:                       # 눈꼬리가 처진 감은 눈과 눈물
                dots(INK[name], (ex + 2, ey), (ex + 1, ey + 1), (ex, ey + 1))
                dots(WATER, (ex, ey + 2), (ex, ey + 3))
            sheet.paste(cell, (column * 96 + frame * 24, row * 24))
sheet.save('design/match-windows/img/hungry.png')
