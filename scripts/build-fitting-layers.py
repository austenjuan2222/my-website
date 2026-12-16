#!/usr/bin/env python
"""Build the photo layers for fitting.html from the four model sprite sheets.

Run: python scripts/build-fitting-layers.py   (needs numpy, Pillow, opencv-python, scipy)
Output: lab/img/fitting/layers/*.webp + manifest.json (thumbnails are CSS crops of the layers).
Set FIT_DEBUG=<dir> to also dump aligned persons / layers as PNG for inspection.

Pipeline: split sheet -> align every person to one canvas (face box scale+shift, torso
stretch so the waist line matches) -> colour-based segmentation (skin, trousers, jacket
opening) -> one transparent layer per garment. Heads come from person m0 only.
"""
import json, os, cv2, numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'lab', 'img', 'fitting')
OUT = os.path.join(SRC, 'layers')
DBG = os.environ.get('FIT_DEBUG')
CW, CH = 480, 1060          # canvas rows 0..CH-1 (+PAD extra rows above row 0 for caps)
PAD = 16
BOT = 16                    # work rows below the canvas so morphology never sees the cut edge
CHX = CH + BOT
K = 0.8                     # canvas px per source px of the reference face (190 px wide)
FX, FY = 240, 56            # face centre x / face top y on the canvas
YN, YREF = 230, 810         # neck base / waist line on the canvas
CX = 240
SHEETS = {'m': 'model', 'e': 'model-extra', 'w': 'model-wardrobe', 'l': 'model-lookbook'}
# waist (trouser top / shirt hem) row of every person after uniform alignment, read off the images
YW = dict(m0=751, m1=732, m2=768, m3=728, m4=718, e0=858, e1=858, e2=845, w0=824, w1=830, w2=873, l0=880, l1=870, l2=805)
NAMES = list(YW)


def dbg(name, arr):
    if DBG:
        os.makedirs(DBG, exist_ok=True)
        Image.fromarray(arr).save(os.path.join(DBG, name + '.png'))


# ---------------------------------------------------------------- 1. align
def persons():
    imgs = {k: np.array(Image.open(os.path.join(SRC, v + '.webp')).convert('RGBA')) for k, v in SHEETS.items()}
    # sheet m holds 5 people touching each other -> cut at the emptiest column near the nominal gap
    col = (imgs['m'][..., 3] > 128).sum(0)
    cuts = [0] + [c - 40 + int(np.argmin(col[c - 40:c + 40])) for c in (535, 1070, 1605, 2140)] + [2688]
    boxes = {f'm{i}': (cuts[i], cuts[i + 1]) for i in range(5)}
    for k in 'ewl':
        for i in range(3):
            boxes[f'{k}{i}'] = (360 * i, 360 * i + 360)
    fc = cv2.CascadeClassifier(cv2.data.haarcascades + 'haarcascade_frontalface_default.xml')
    yy, xx = np.mgrid[-PAD:CHX, 0:CW].astype(np.float32)
    out = {}
    for n in NAMES:
        a = imgs[n[0]].copy()
        lo, hi = boxes[n]
        a[:, :lo, 3] = 0
        a[:, hi:, 3] = 0
        lab, k = ndi.label(a[..., 3] > 128)
        if k > 1:
            a[lab != 1 + int(np.argmax(ndi.sum(lab > 0, lab, range(1, k + 1))))] = 0
        bgr = cv2.cvtColor(a[:, lo:hi, :3], cv2.COLOR_RGB2BGR)
        al = a[:, lo:hi, 3:] / 255.
        g = cv2.cvtColor((bgr * al + np.array([120, 160, 120]) * (1 - al)).astype(np.uint8), cv2.COLOR_BGR2GRAY)
        f = sorted(fc.detectMultiScale(g, 1.05, 6, minSize=(60, 60)), key=lambda r: -r[2])[0]
        fx, fy, fw, _ = [int(v) for v in f]
        s = 190 * K / fw
        sx = lo + fx + fw / 2
        yw = YW[n]
        ya = np.where(yy <= YN, yy, np.where(yy <= YREF, YN + (yy - YN) * (yw - YN) / (YREF - YN), yw + (yy - YREF)))
        mx = ((xx - FX) / s + sx).astype(np.float32)
        my = ((ya - FY) / s + fy).astype(np.float32)
        pm = a.astype(np.float32)
        pm[..., :3] *= pm[..., 3:] / 255.
        if s < 1:
            pm = cv2.GaussianBlur(pm, (0, 0), 0.5 / s)
        r = cv2.remap(pm, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
        al = np.clip(r[..., 3], 0, 255)
        rgb = np.where(al[..., None] > 0, r[..., :3] * 255. / np.maximum(al[..., None], 1), 0)
        out[n] = np.dstack([np.clip(rgb, 0, 255), al]).astype(np.uint8)
        dbg('wa_' + n, out[n])
    return out


# ---------------------------------------------------------------- 2. segmentation helpers
def skin_mask(rgb):
    ycc = cv2.cvtColor(rgb, cv2.COLOR_RGB2YCrCb)
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
    return (ycc[..., 1] > 137) & (ycc[..., 1] < 178) & (ycc[..., 2] > 75) & (ycc[..., 2] < 127) & (hsv[..., 1] > 40) & (hsv[..., 0] <= 17) & (ycc[..., 0] > 50)


def drop_small(m, n):
    lab, k = ndi.label(m)
    if not k:
        return m
    sz = ndi.sum(m, lab, range(1, k + 1))
    return np.isin(lab, 1 + np.where(sz >= n)[0])


def keep_seeded(m, seed):
    lab, k = ndi.label(m)
    ids = [i for i in np.unique(lab[seed & m]) if i]
    return np.isin(lab, ids)


def trousers(rgb, A, skin):
    """(pixels, hull): raw trouser pixels and their closed hull (hands lie in the hull but not in the pixels)"""
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    yy = np.mgrid[-PAD:CHX, 0:CW][0]
    seed = (yy >= 1030) & (yy < 1075) & (np.arange(CW)[None] >= 150) & (np.arange(CW)[None] < 330)
    seed &= A & ~skin
    col = np.median(lab[seed], 0)
    thr = 24 + min(14, 2 * float(np.mean(np.std(lab[seed], 0))))
    d = np.sqrt(((lab - col) ** 2 * np.array([.5, 1, 1])).sum(-1))
    m = (d < thr) & A & ~ndi.binary_dilation(skin, iterations=7)  # hand shadows look like dark cloth
    m[yy < 790] = False
    m = ndi.binary_opening(m, iterations=1)
    m = drop_small(m, 2500)
    m = ndi.binary_closing(m, structure=np.ones((5, 5)))
    hull = ndi.binary_closing(m, structure=np.ones((31, 31))) & A
    hull[yy < 780] = False
    return m, hull


def soft(m, r=0.8):
    return np.clip(cv2.GaussianBlur(m.astype(np.float32), (0, 0), r), 0, 1)


def put(rgb, alpha):
    a = np.clip(alpha, 0, 1)
    out = np.dstack([rgb, (a * 255).astype(np.uint8)])
    out[a == 0, :3] = 0
    return out


def defringe(rgb, A):
    """edge pixels carry the cut-out's dark rim; repaint the outer 4 px (and 3 px beyond) from the interior"""
    core = ndi.binary_erosion(A, iterations=4, border_value=1)
    unknown = ndi.binary_dilation(A, iterations=3) & ~core
    out = cv2.inpaint(np.where(core[..., None], rgb, 0).astype(np.uint8), unknown.astype(np.uint8) * 255, 4, cv2.INPAINT_TELEA)
    out[~A] = 0
    return out


def chin_row(lum, yy, dx, skin):
    """last row of the beard under the chin (canvas row); the neck skin of a layer starts just below it"""
    b = (lum < 105) & ~skin & (dx < 36) & (yy > 150) & (yy < 248)
    rows = np.where(b.sum(1) >= 6)[0]
    return int(yy[rows.max(), 0]) if len(rows) else 214


def seg(n, c):
    A = ndi.binary_erosion(c[..., 3] > 128, iterations=2, border_value=1)   # the cut-out edge carries a dark rim
    rgb = defringe(c[..., :3], A)
    sk = skin_mask(rgb)
    pants, hull = trousers(rgb, A, sk)
    yy, xx = np.mgrid[-PAD:CHX, 0:CW]
    dx = np.abs(xx - CX)
    lum = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    skd = ndi.binary_dilation(sk, iterations=2)
    yc = chin_row(lum, yy, dx, sk) + 4
    # head rule: above the neck cut only collars survive (hood sides for the hoodie)
    head_ok = (yy >= yc) | ((yy >= 200) & (dx <= 78) & ~skd & (lum > 140))
    if n == 'm3':
        head_ok |= (yy >= 192) & (dx > 78)
    body = (A & ~hull) | (A & hull & sk)  # inside the trouser hull only true skin (hands) stays; blended edge pixels are cloth-coloured rims
    body &= head_ok
    # dark shadow pixels hugging the hands (below the cuffs) are rims of the cut-out, not clothing
    body &= ~(ndi.binary_dilation(sk, iterations=9) & ~sk & (lum < 90) & (yy > (860 if n == 'l2' else 805)) & (dx < (200 if n == 'l2' else 140)))
    body = ndi.binary_opening(ndi.binary_erosion(body, border_value=1), iterations=2)  # shave the 1px dark rim and thin wall crumbs
    body = drop_small(body, 400)
    return dict(rgb=rgb, A=A, skin=sk, skind=skd, pants=pants, hull=hull, body=body, yy=yy, xx=xx, dx=dx, lum=lum, yc=yc)


# ---------------------------------------------------------------- 3. layers
def inner_layer(s):
    """whole upper body incl. arms and hands; neck skin below the cut fades in over the shared head layer"""
    ramp = np.clip((s['yy'] - s['yc']) / 14., 0, 1)
    alpha = soft(s['body'])
    neck = s['skind'] & (s['yy'] < s['yc'] + 30) & (s['dx'] < 80)
    alpha = np.where(neck, alpha * ramp, alpha)
    return put(s['rgb'], alpha)


def opening(n, s):
    """the part of a jacket front that shows the inner layer (tee / shirt / chest skin)"""
    rgb, yy, dx, lum = s['rgb'], s['yy'], s['dx'], s['lum']
    sat = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)[..., 1]
    band = (dx < {'e2': 48}.get(n, 80)) & (yy > s['yc'])
    if n == 'l2':
        inner = ((sat < 90) & (lum > 120) & band & ((rgb[..., 2].astype(int) - rgb[..., 0]) > 4)) | (s['skind'] & band & (yy < 520))
        inner |= (lum < 70) & (dx < 42) & (yy > 760) & (yy < 815)  # belt
    else:
        inner = ((lum > 180) & (sat < 60) & band) | (s['skind'] & band & (yy < s['yc'] + 70))
    inner = ndi.binary_opening(inner & s['A'], iterations=2)
    seed = np.zeros(inner.shape, bool)
    seed[380 + PAD:420 + PAD, CX - 25:CX + 25] = True
    inner = keep_seeded(inner, seed)
    return ndi.binary_closing(inner, iterations=3) & ~s['pants']


def outer_layer(n, s):
    op = opening(n, s)
    jacket = s['body'] & ~ndi.binary_dilation(op, iterations=1)
    rgb, yy, dx = s['rgb'].copy(), s['yy'], s['dx']
    # beige chino remnants below the hem pass the skin test but are far less saturated than hands
    if n == 'l0':
        hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
        lum_ = s['lum']
        chino = s['skind'] & (yy > 650) & (hsv[..., 1] < 85) & (hsv[..., 0] >= 13)
        jacket &= ~((lum_ > 105) & (hsv[..., 1] < 80) & (yy > 800) & (dx > 95) & ~s['skind'])
        jacket &= ~(ndi.binary_dilation(chino, iterations=6) & (yy > 650) & (hsv[..., 1] < 120) & (hsv[..., 0] >= 11))
    if n != 'l2':  # the inner tee's hem peeks out under the jacket in the photo; it belongs to the inner layer
        hsv_ = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
        jacket &= ~((s['lum'] > 170) & (hsv_[..., 1] < 70) & (yy > 680) & (dx < 135))
    jacket = drop_small(jacket, 600)
    # straight hem: cloth bottom per torso column -> median; trim below it, stretch shorter columns down to it
    cloth = jacket & ~s['skind']
    cols = [c for c in range(CX - 100, CX + 101) if (cloth[:, c] & (yy[:, 0] > 600)).any()]
    bottoms = {c: int(np.where(cloth[:, c] & (yy[:, 0] > 600))[0].max()) for c in cols}
    hem = int(np.median(list(bottoms.values())))
    if n == 'l0':
        cut = hem - 9  # the real hem is frayed and carries chino-coloured pixels; cut it a few rows higher
        for c in range(CX - 122, CX + 123):
            b = bottoms.get(c)
            if b is None:
                continue
            jacket[cut + 1:, c] &= s['skind'][cut + 1:, c]
            if b < cut and b >= cut - 40:
                rgb[b + 1:cut + 1, c] = rgb[b - 2, c]
                jacket[b + 1:cut + 1, c] = True
        hem = cut
        slit = ndi.binary_closing(jacket, structure=np.ones((7, 7))) & ~jacket & s['A']
        near = ndi.distance_transform_edt(~jacket, return_distances=False, return_indices=True)
        rgb = np.where(slit[..., None], rgb[near[0], near[1]], rgb)
        jacket |= slit
    jacket = drop_small(jacket, 600)
    # silhouette (jacket + opening, hands cut off) clips the inner layer worn under it; ends at the hem
    nohand = jacket & ~(s['skind'] & (yy > 600))
    sil = ndi.binary_closing(nohand | op, structure=np.ones((3, 3))) & ~(s['skind'] & (yy > 600) & ~op)
    holes, nh = ndi.label(ndi.binary_fill_holes(sil) & ~sil)  # small pin-holes only; arm/torso slits must stay open
    for i in range(1, nh + 1):
        if (holes == i).sum() < 120:
            sil |= holes == i
    sil = ndi.binary_erosion(sil, iterations=6)
    ys = yy[:, 0]
    fin = jacket & ~s['skind']
    hems = [int(ys[np.where(fin[:, c] & (ys <= 840))[0].max()]) for c in range(CX - 90, CX + 91) if fin[(ys >= 740) & (ys <= 780), c].any()]
    sil[ys > int(np.percentile(hems, 15)) - 1] = False
    return put(rgb, soft(jacket)), sil


def leg_edges(pants, skind, yy, y0=800):
    """smooth outer left/right edge of the trousers; hands hide the real edge, so fit it on the rows where nothing covers it"""
    rows = np.where(pants.any(1) & (yy[:, 0] >= y0))[0]
    xl, xr, ok = [], [], []
    for r in rows:
        xs = np.where(pants[r])[0]
        l, rr = xs.min(), xs.max()
        free = not skind[r, max(0, l - 10):l + 1].any() and not skind[r, rr:rr + 11].any()
        xl.append(l); xr.append(rr); ok.append(free)
    ok = np.array(ok)
    t = yy[rows, 0].astype(float)
    xl, xr = np.array(xl), np.array(xr)

    def fit(sel):
        return np.polyfit(t[sel], xl[sel], 1), np.polyfit(t[sel], xr[sel], 1)
    cl, cr = fit(ok)
    # hands beside the legs make the edge fit wander; below the hands the legs are plain, so refit there with a near-vertical slope
    if ok.sum() < 40 or max(abs(cl[0]), abs(cr[0])) > 0.25:
        low = t >= 930
        cl, cr = fit(low)
        cl[0], cr[0] = np.clip(cl[0], -.12, .12), np.clip(cr[0], -.12, .12)
        cl[1] = xl[low].mean() - cl[0] * t[low].mean()
        cr[1] = xr[low].mean() - cr[0] * t[low].mean()
    Y = yy[:, 0].astype(float)
    return np.polyval(cl, Y)[:, None] - 1, np.polyval(cr, Y)[:, None] + 1


def bottoms_layer(s, y0=800):
    """clean trouser shape: fitted straight leg edges + crotch gap; hands/hem holes are repainted from the mirrored leg"""
    pants, yy, xx, rgb = s['pants'], s['yy'], s['xx'], s['rgb'].copy()
    H = pants.shape[0]
    xl, xr = leg_edges(pants, s['skind'], yy, y0)
    prow = np.where(pants.sum(1) > 60)[0]
    top, bot = int(prow.min()), int(prow.max())
    geo = (xx >= xl) & (xx <= xr)
    geo[:top] = False
    geo[bot + 1:] = False
    # crotch: the inner leg edges are clean near the hem, so extend them upward as straight lines until they meet
    rows = np.arange(bot - 80, bot - 4)
    gl = np.array([np.where(pants[r, :CX])[0].max() for r in rows], float)
    gr = np.array([CX + np.where(pants[r, CX:])[0].min() for r in rows], float)
    (bl, al), (br_, ar) = np.polyfit(rows, gl, 1), np.polyfit(rows, gr, 1)
    apex = int(np.ceil((ar - al) / (bl - br_))) if bl != br_ else bot
    gw = np.array([(CX + np.where(pants[r, CX:])[0].min() - np.where(pants[r, :CX])[0].max()) if pants[r, :CX].any() and pants[r, CX:].any() else 0 for r in range(H)])
    apex = next((r for r in range(top + 90, bot - 20) if (gw[r:r + 20] >= 6).all()), apex)
    apex = min(max(apex, top + 40), bot)
    gap = np.zeros_like(geo)
    for r in range(apex, bot + 1):
        gap[r, int(bl * r + al) + 1:int(br_ * r + ar)] = True
    geo &= ~gap
    pants = pants & ~gap
    m = geo.copy()
    hole = m & ~pants
    rr = np.arange(H)[:, None]
    xm = np.clip(2 * CX - xx, 0, CW - 1)
    near = ndi.distance_transform_edt(~pants, return_distances=False, return_indices=True)
    fill = np.where(pants[rr, xm][..., None], rgb[rr, xm], rgb[near[0], near[1]])
    fill = cv2.GaussianBlur(fill, (0, 0), 2)
    rgb = np.where(hole[..., None], fill, rgb)
    # extend the waist upward (mirrored rows) so a shorter shirt hem never exposes a gap
    for y in range(top - 1, top - 31, -1):  # short: a longer stub pokes out beside narrow jackets
        src = top + 8 + (top - y)
        lo, hi = int(xl[src, 0]) + 8, int(xr[src, 0]) + 1 - 8
        rgb[y, lo:hi] = rgb[src, lo:hi]
        m[y, lo:hi] = m[src, lo:hi]
    return put(rgb, soft(m)), m


def cap_layer(s):
    """cap + the hair around it; the face under the brim stays with the head layer"""
    yy, dx = s['yy'], s['dx']
    m = s['A'] & ~s['skind'] & (yy < 130) & ~((dx < 62) & (yy >= 56))
    m = drop_small(ndi.binary_opening(m, iterations=1), 800)
    m = ndi.binary_fill_holes(ndi.binary_closing(m, iterations=3))
    return put(s['rgb'], soft(m))


def bag_layer(s):
    m = s['A'] & (s['lum'] < 95) & (s['yy'] > 236) & (s['yy'] < 760)
    m = drop_small(ndi.binary_opening(m, iterations=1), 1500)
    m = ndi.binary_closing(m, structure=np.ones((9, 9)))
    return put(s['rgb'], soft(m))


def head_layer(s):
    """head + neck + a little chest skin; the inner layers cover the rest, so no visible seam is needed"""
    yy, dx = s['yy'], s['dx']
    neck = ndi.binary_dilation(s['skin'], iterations=3) & (yy < 300)
    m = ndi.binary_erosion(s['A'], iterations=1) & ((yy < 214) | neck)
    return put(s['rgb'], soft(m) * np.where(yy >= 214, np.clip((46 - dx) / 8., 0, 1), 1))


# ---------------------------------------------------------------- 4. catalogue
INNERS = [('inner-tee-white', 'm0', '白色基本 Tee', True), ('inner-sweat-white', 'm1', '寬版白色大學 Tee', True),
          ('inner-linen-white', 'm2', '亞麻白襯衫', True), ('inner-hoodie-gray', 'm3', '灰色連帽上衣', True),
          ('inner-ringer-tee', 'm4', '黑邊滾領 Tee', False), ('inner-tee-navy', 'w0', '海軍藍 Tee', False),
          ('inner-knit-green', 'e1', '森林綠針織上衣', False), ('inner-sweat-beige', 'w2', '米色大學 Tee', False),
          ('inner-rugby-wine', 'l1', '酒紅條紋橄欖球衫', False)]
OUTERS = [('outer-denim', 'e0', '靛藍牛仔外套'), ('outer-field-khaki', 'e2', '卡其工裝外套'),
          ('outer-overshirt-olive', 'l0', '橄欖綠襯衫外套'), ('outer-blazer-black', 'l2', '黑色西裝外套')]
BOTTOMS = [('bottoms-trousers-gray', 'm0', '灰色西褲', True), ('bottoms-cargo-cream', 'w0', '米白工裝褲', False),
           ('bottoms-jeans-light', 'w1', '淺藍寬牛仔褲', False), ('bottoms-pleated-charcoal', 'w2', '炭灰打褶褲', False),
           ('bottoms-chino-beige', 'l0', '米色直筒褲', False), ('bottoms-pleated-cream', 'l1', '奶油色打褶褲', False)]


def lref(arr):
    """luminance of the unsaturated fabric (the front end divides by it when recolouring)"""
    rgb = arr[..., :3]
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
    f = (arr[..., 3] > 200) & (hsv[..., 1] < 40)
    f[:300 + PAD] = False
    lum = (0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]) / 255.
    return round(float(np.percentile(lum[f], 70)), 3)


def match_hands(S):
    """the generated sheets give every person slightly different hands; shift their skin towards person m0"""
    def stat(s):
        m = s['skin'] & (s['yy'] >= 830) & (s['dx'] > 60)
        return cv2.cvtColor(s['rgb'], cv2.COLOR_RGB2LAB)[m].mean(0) if m.sum() > 200 else None
    ref = stat(S['m0'])
    for n, s in S.items():
        cur = stat(s)
        if n == 'm0' or cur is None:
            continue
        d = (ref - cur) * np.array([.5, 1, 1])
        w = soft(s['skind'] & (s['yy'] >= 214), 1.0)[..., None]
        lab = cv2.cvtColor(s['rgb'], cv2.COLOR_RGB2LAB).astype(np.float32) + d * w
        s['rgb'] = cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB)


def main():
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        os.remove(os.path.join(OUT, f))
    P = persons()
    S = {n: seg(n, P[n]) for n in NAMES}
    match_hands(S)
    items = []

    def save(id_, arr, slot, name, tint=False, sil=None):
        arr = arr[:PAD + CH]
        Image.fromarray(arr).save(os.path.join(OUT, id_ + '.webp'), quality=80, method=6, alpha_quality=90)
        e = dict(id=id_, slot=slot, name=name, file=id_ + '.webp', tint=bool(tint))
        if tint:
            e['lref'] = lref(arr)
        size = os.path.getsize(os.path.join(OUT, id_ + '.webp'))
        if sil is not None:
            m = soft(sil, 2.0)[:PAD + CH]
            a = (m * 255).astype(np.uint8)
            Image.fromarray(np.dstack([np.full_like(a, 255)] * 3 + [a])).save(os.path.join(OUT, id_ + '-sil.webp'), quality=70, method=6)
            e['mask'] = id_ + '-sil.webp'
            size += os.path.getsize(os.path.join(OUT, e['mask']))
        e['bytes'] = size
        items.append(e)
        dbg(id_, arr)

    save('base', head_layer(S['m0']), 'base', '頭與頸')
    for id_, p, name, tint in INNERS:
        save(id_, inner_layer(S[p]), 'inner', name, tint)
    for id_, p, name in OUTERS:
        a, sil = outer_layer(p, S[p])
        save(id_, a, 'outer', name, sil=sil)
    for id_, p, name, tint in BOTTOMS:
        save(id_, bottoms_layer(S[p])[0], 'bottoms', name, tint)
    save('acc-cap', cap_layer(S['w2']), 'cap', '橄欖綠棒球帽')
    save('acc-bag', bag_layer(S['w1']), 'bag', '黑色斜背包')
    man = dict(canvas=dict(w=CW, h=CH + PAD), order=['bottoms', 'base', 'inner', 'outer', 'bag', 'cap'], items=items)
    json.dump(man, open(os.path.join(OUT, 'manifest.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    layers = {i['id']: {k: v for k, v in i.items() if k in ('file', 'mask', 'lref')} for i in items}
    js = ['// generated by scripts/build-fitting-layers.py - do not edit',
          'export const CANVAS = ' + json.dumps(man['canvas']) + ';',
          'export const LAYERS = ' + json.dumps(layers, indent=1) + ';', '']
    with open(os.path.join(ROOT, 'lab', 'fitting-layers.js'), 'w', encoding='utf-8', newline=chr(10)) as f:
        f.write(chr(10).join(js))
    print('layers', len(items), 'total KB', sum(i['bytes'] for i in items) // 1024)


if __name__ == '__main__':
    main()
