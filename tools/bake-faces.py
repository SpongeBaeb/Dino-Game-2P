"""공룡 표정 그림 assets/faces.png를 만듭니다. 저장소 맨 위에서 실행합니다: python3 tools/bake-faces.py

가로는 공룡 넷(mort, doux, tard, vita) x 서 있는 동작 4칸, 세로는 표정 넷(음흉, 깜짝, 화남, 배고픔)입니다.
앞의 셋은 design/match-windows/img/faces.png, 배고픔은 make-hungry.py가 만든 hungry.png의 첫 줄(침 꼴깍)에서 옵니다.
다른 배고픈 표정을 쓰려면 HUNGRY를 1(울먹울먹)이나 2(풀 죽음)로 바꿉니다."""
from PIL import Image

HUNGRY = 0
SOURCE = 'design/match-windows/img/'
sheet = Image.new('RGBA', (384, 96))
sheet.paste(Image.open(SOURCE + 'faces.png').convert('RGBA').crop((0, 24, 384, 96)), (0, 0))
sheet.paste(Image.open(SOURCE + 'hungry.png').convert('RGBA').crop((0, HUNGRY * 24, 384, HUNGRY * 24 + 24)), (0, 72))
sheet.save('assets/faces.png')
