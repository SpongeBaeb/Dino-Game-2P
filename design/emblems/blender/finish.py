"""렌더한 그림에 짙은 테두리를 두르고 대비를 올립니다: python finish.py <렌더 폴더> <저장할 폴더> [크기]"""
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageEnhance, ImageFilter
src, out = Path(sys.argv[1]), Path(sys.argv[2])
size = int(sys.argv[3]) if len(sys.argv) > 3 else 384
out.mkdir(parents=True, exist_ok=True)
for path in sorted(src.glob('*.png')):
    art = Image.open(path).convert('RGBA')
    alpha = art.getchannel('A')
    color = ImageEnhance.Color(ImageEnhance.Contrast(art.convert('RGB')).enhance(1.14)).enhance(1.18)
    # 눈과 용암처럼 아주 밝은 곳의 빛 번짐
    r, g, b = color.split()
    bright, low = ImageChops.lighter(r, ImageChops.lighter(g, b)), ImageChops.darker(r, ImageChops.darker(g, b))
    vivid = ImageChops.subtract(bright, low).point(lambda v: min(255, max(0, v - 90) * 6))  # 흰 금속 반사는 번지지 않게
    hot = ImageChops.multiply(ImageChops.multiply(bright.point(lambda v: max(0, v - 235) * 12), vivid), alpha)
    bloom = Image.composite(color, Image.new('RGB', art.size), hot).filter(ImageFilter.GaussianBlur(art.width / 70))
    color = ImageChops.screen(color, bloom.point(lambda v: int(v * .55)))
    width = max(3, round(art.width * .011)) | 1
    edge = alpha.filter(ImageFilter.MaxFilter(width)).filter(ImageFilter.GaussianBlur(art.width / 500))
    done = Image.new('RGBA', art.size, '#160f1e')
    done.putalpha(edge)
    color.putalpha(alpha)
    done.alpha_composite(color)
    done.resize((size, size), Image.LANCZOS).save(out / path.name)
