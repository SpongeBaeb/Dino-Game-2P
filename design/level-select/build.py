"""시안 페이지를 게임 코드와 한 폴더로 묶습니다.

사용: python3 build.py <화산 배경(js/scenery.js)이 있는 게임 폴더> <빈 폴더>
"""
import shutil
import sys
from pathlib import Path

here, game, out = Path(__file__).parent, Path(sys.argv[1]), Path(sys.argv[2])
files = [(game, f) for f in [
    *(f'js/{n}.js' for n in ('game-rules', 'fireball', 'walls', 'meats', 'skins', 'scenery', 'game-view')),
    'css/game-view.css', *(f'assets/guide/{n}' for n in ('Galmuri11-Bold.woff2', 'Galmuri14.woff2', 'keys.png', 'key-wide.png')),
    'assets/fonts/supply-center.regular.ttf',
    *(f'assets/{n}.png' for n in ('mort', 'doux', 'tard', 'vita', 'explosion')),
    *(f'assets/scenery/{n}.webp' for n in ('day', 'dusk', 'eruption', 'night', 'lava'))]]
files += [(here, f) for f in ('index.html', 'faces.js', 'levels.js', 'img/keys.png', 'img/meat.png', 'img/names.png',
                              'img/Galmuri11-Bold.woff2', 'img/Galmuri-LICENSE.txt')]
for base, f in files:
    (out / f).parent.mkdir(parents=True, exist_ok=True)
    shutil.copy(base / f, out / f)
