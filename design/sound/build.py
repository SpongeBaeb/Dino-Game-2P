"""효과음 고르기 페이지와, 고른 소리로 바로 해 볼 수 있는 게임을 한 폴더로 묶습니다. 쓰는 법: python3 design/sound/build.py 만들_폴더"""
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(sys.argv[1])
FILES = ['css', 'js', 'assets/guide', 'assets/level', 'assets/menu', 'assets/scenery', 'assets/fonts/supply-center.regular.ttf',
         *(f'assets/{name}.png' for name in ['mort', 'doux', 'tard', 'vita', 'explosion', 'faces'])]

for name in FILES:
    source, target = ROOT / name, OUT / name
    target.parent.mkdir(parents=True, exist_ok=True)
    if source.is_dir():
        shutil.copytree(source, target, dirs_exist_ok=True)
    elif source.exists():
        shutil.copy(source, target)
shutil.copy(ROOT / 'design/sound/sets.js', OUT / 'sets.js')
page = (ROOT / 'design/sound/index.html').read_text()
(OUT / 'index.html').write_text(page.replace('../../', ''))
for name in ['local.html', 'single.html']:
    page = (ROOT / name).read_text().replace("label: '메인 메뉴'", "label: '소리 고르기'")
    tag = '    <script src="js/sound.js"></script>'
    assert tag in page
    (OUT / name).write_text(page.replace(tag, '    <script src="sets.js"></script>\n    <script>SoundSets.apply();</script>\n' + tag))
