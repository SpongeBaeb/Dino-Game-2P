"""시안 페이지를 실제 경기 코드와 함께 한 폴더로 묶습니다. 사용: python3 build.py <빈 폴더>

js/game-view.js는 그대로 두고, 복사본에만 시안을 끼울 자리를 만듭니다.
"""
import shutil
import sys
from pathlib import Path

here, root, out = Path(__file__).parent, Path(__file__).parents[2], Path(sys.argv[1])
view = (root / 'js/game-view.js').read_text()
for old, new in [
    ("const r = match.runner;\n            const catching", "const pose = match.phase === 'countdown' && info.guide && info.guide.pose ? info.guide.pose(match) : {};\n            const r = { ...match.runner, ...pose.runner };\n            const catching"),
    ("const a = match.attacker;\n            const facingRunner", "const a = { ...match.attacker, ...pose.attacker };\n            const facingRunner"),
    ("            drawDinos(match, info);\n", "            if (match.phase === 'countdown' && info.guide && info.guide.back) info.guide.back(ctx, match, info);\n            drawDinos(match, info);\n"),
    ("if (match.phase === 'countdown') drawCountdown(match, info);", "if (match.phase === 'countdown') { if (info.guide) info.guide.front(ctx, match, info); else drawCountdown(match, info); }"),
]:
    assert view.count(old) == 1, old
    view = view.replace(old, new)
for d in ('js', 'css', 'assets/fonts', 'assets/scenery', 'img'):
    (out / d).mkdir(parents=True, exist_ok=True)
(out / 'js/game-view.js').write_text(view)
for f in ['js/game-rules.js', 'js/fireball.js', 'js/scenery.js', 'css/game-view.css', 'assets/fonts/supply-center.regular.ttf',
          *(f'assets/{n}.png' for n in ('mort', 'doux', 'tard', 'vita', 'explosion', 'wall', 'meat')),
          *(f'assets/scenery/{n}.webp' for n in ('day', 'dusk', 'eruption', 'night', 'lava'))]:
    shutil.copy(root / f, out / f)
for f in ('index.html', 'guides.js', 'img/keys.png', 'img/sign.png', 'img/Galmuri11-Bold.woff2', 'img/Galmuri-LICENSE.txt'):
    shutil.copy(here / f, out / f)
