"""穿搭試驗室圖層尺寸與殘邊修正（在 build-fitting-layers.py 之後執行）。

- bottoms-chino-beige、bottoms-pleated-cream：原圖褲子比其他褲款小一號、腰線偏低，
  等比例放大並把腰線對齊到其他褲款（y≈788），中心對齊畫布。
- inner-tee-navy、inner-rugby-wine：手旁與下擺下方殘留原照片的米色褲子，
  去掉腰線以下低彩度、偏亮、且不像皮膚的像素。
用法：python3 scripts/fix-fitting-fit.py（重跑 build 後要再跑一次；已處理過的圖不要重複跑）
"""
from pathlib import Path
import numpy as np
from PIL import Image

D = Path(__file__).resolve().parent.parent / 'lab/img/fitting/layers'
W, H, WAIST = 480, 1076, 788

def save(im, name):
    im.save(D / f'{name}.webp', 'WEBP', quality=88, method=6, exact=True)

def refit(name, scale):
    im = Image.open(D / f'{name}.webp').convert('RGBA')
    x0, y0, x1, y1 = im.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox()
    part = im.crop((x0, y0, x1, y1))
    part = part.resize((round(part.width * scale), round(part.height * scale)), Image.LANCZOS)
    out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    out.alpha_composite(part, (round(W / 2 - part.width / 2), WAIST)) if part.height + WAIST <= H else out.paste(part.crop((0, 0, part.width, H - WAIST)), (round(W / 2 - part.width / 2), WAIST))
    save(out, name)

def clean(name):
    im = np.array(Image.open(D / f'{name}.webp').convert('RGBA'))
    rgb = im[..., :3].astype(int); a = im[..., 3]
    mx, mn = rgb.max(-1), rgb.min(-1)
    sat = (mx - mn) * 255 // np.maximum(mx, 1)
    yy = np.arange(H)[:, None]
    r, g = rgb[..., 0], rgb[..., 1]
    skinish = (r - g) * 100 >= 16 * r  # 皮膚偏紅；米色褲子 r 與 g 接近
    beige = (yy > 790) & (a > 0) & (mx > 140) & (sat < 75) & ~skinish
    grow = beige.copy()
    for dy in range(-2, 3):
        for dx in range(-2, 3):
            grow |= np.roll(np.roll(beige, dy, 0), dx, 1)
    # 手上的亮部也是低彩度：左右（或上下）兩側 12px 內都有皮膚的像素算在手裡面，保留
    skin = skinish & (sat > 60) & (a > 0)
    def both_sides(m, axis, n=12):
        c = np.cumsum(m, axis=axis, dtype=np.int32)
        pad = [(0, 0), (0, 0)]; pad[axis] = (n + 1, n + 1)
        c = np.pad(c, pad, mode='edge'); c = np.moveaxis(c, axis, 0)
        L = m.shape[axis]; i = np.arange(L) + n + 1
        before_ = c[i - 1] - c[i - 1 - n]; after_ = c[i + n] - c[i]
        return np.moveaxis((before_ > 0) & (after_ > 0), 0, axis)
    inside = both_sides(skin, 1) | both_sides(skin, 0)
    cut = grow & (yy > 790) & (sat < 95) & ~skinish & ~inside
    im[cut, 3] = 0
    save(Image.fromarray(im), name)

if __name__ == '__main__':
    refit('bottoms-chino-beige', 1.25)
    refit('bottoms-pleated-cream', 1.15)
    clean('inner-tee-navy')
    clean('inner-rugby-wine')
