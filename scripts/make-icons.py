"""Leitet App-Icons, Header-Marke und Splash aus dem Original-Logo ab (Pillow)."""
from PIL import Image, ImageDraw, ImageFilter
import os
SRC = os.path.join(os.path.dirname(__file__), 'logo-source.png')
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'icons')
ASSETS = os.path.join(os.path.dirname(__file__), '..', 'src', 'assets')
os.makedirs(OUT, exist_ok=True); os.makedirs(ASSETS, exist_ok=True)
im = Image.open(SRC).convert('RGBA')
W, H = im.size

def cols_with_content(y0, y1, thr=150):
    g = im.convert('L').load()
    xs = [x for x in range(110, W - 110) if max(g[x, y] for y in range(y0, y1, 3)) > thr]
    return min(xs), max(xs)

# 1) Monogramm (HX + Spritze + Bogen)
mx0, mx1 = cols_with_content(225, 737)
pad = 18
mark = im.crop((mx0 - pad, 225 - pad, mx1 + pad, 737 + pad))
# weich in Schwarz auslaufen lassen
mask = Image.new('L', mark.size, 0)
d = ImageDraw.Draw(mask)
d.rectangle((pad, pad, mark.size[0] - pad, mark.size[1] - pad), fill=255)
mask = mask.filter(ImageFilter.GaussianBlur(pad / 2))
black = Image.new('RGBA', mark.size, (0, 0, 0, 255))
mark_on_black = Image.composite(mark, black, mask)

def icon(size, fill_ratio, name, bg=(0, 0, 0, 255)):
    canvas = Image.new('RGBA', (size, size), bg)
    target_w = int(size * fill_ratio)
    scale = target_w / mark_on_black.size[0]
    m = mark_on_black.resize((target_w, int(mark_on_black.size[1] * scale)), Image.LANCZOS)
    canvas.paste(m, ((size - m.size[0]) // 2, (size - m.size[1]) // 2 + int(size * 0.02)))
    canvas.convert('RGB').save(os.path.join(OUT, name), optimize=True)

icon(192, 0.86, 'icon-192.png')
icon(512, 0.86, 'icon-512.png')
icon(512, 0.66, 'maskable-512.png')   # Safe Zone 80 %
icon(180, 0.84, 'apple-touch-icon.png')
icon(64, 0.92, 'favicon-64.png')

# 2) Header-Marke (transparent, klein)
hm = mark.copy()
hm_mask = Image.composite(hm.getchannel('A'), Image.new('L', hm.size, 0), mask)
hm.putalpha(hm_mask)
h = 96
hm = hm.resize((int(hm.size[0] * h / hm.size[1]), h), Image.LANCZOS)
hm.save(os.path.join(ASSETS, 'mark.png'), optimize=True)

# 3) Splash: komplettes Logo ohne äußeren Glow-Rand, auf Schwarz
inner = im.crop((40, 40, W - 40, H - 40))
bg = Image.new('RGBA', inner.size, (0, 0, 0, 255))
bg.alpha_composite(inner)
bg = bg.resize((640, 640), Image.LANCZOS)
bg.convert('RGB').save(os.path.join(OUT, 'splash-logo.jpg'), quality=86, optimize=True)
print('ok', mx0, mx1)
