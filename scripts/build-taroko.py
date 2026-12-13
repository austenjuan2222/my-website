#!/usr/bin/env python3
"""飛越真實台灣（太魯閣示範）資料預處理。

產出 data/taroko/：
  height-inner.png / height-outer.png  高度（公分，16 位元拆成 R=高位、G=低位）
  ortho-inner-{r}{c}.jpg               國土測繪中心 PHOTO2 正射影像，重投影到經緯度格網（2x2 分塊）
  ortho-outer.jpg                       外圍低解析影像（遠山與海岸）
  meta.json                             範圍、尺寸、來源

來源：
  地形 Copernicus DEM GLO-30（© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018
       provided under COPERNICUS by the European Union and ESA）
  影像 內政部國土測繪中心 正射影像（政府資料開放授權條款第 1 版）
  外圍影像 Sentinel-2 cloudless 2016 by EOX IT Services GmbH（CC BY 4.0）

用法：python3 scripts/build-taroko.py --cache /tmp/taroko-cache --out data/taroko
需要：numpy、Pillow、tifffile、imagecodecs、curl。
"""
import argparse
import concurrent.futures as cf
import json
import math
import os
import subprocess

import numpy as np
import tifffile
from PIL import Image

COP_URL = ("https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N{lat:02d}_00_E{lon:03d}_00_DEM/"
           "Copernicus_DSM_COG_10_N{lat:02d}_00_E{lon:03d}_00_DEM.tif")
NLSC_URL = "https://wmts.nlsc.gov.tw/wmts/PHOTO2/default/GoogleMapsCompatible/{z}/{y}/{x}"
# 外圍用 EOX Sentinel-2 cloudless 2016（CC BY 4.0）：國土測繪中心小比例尺影像帶雲，立體化後很假
S2_URL = "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg"

# 內圈：太魯閣峽谷＋清水斷崖（細緻）；外圈：遠山與海（粗略、只畫在內圈以外）
INNER = dict(w=121.40, e=121.75, s=24.08, n=24.32, z=14, img=(4096, 2816), dem_step=1, url=NLSC_URL, tag="nlsc")
OUTER = dict(w=121.05, e=122.00, s=23.70, n=24.70, z=12, img=(2048, 2048), dem_step=4, url=S2_URL, tag="s2")


def curl(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return path
    tmp = path + ".part"
    for _ in range(4):  # 偶發連線中斷時重試
        r = subprocess.run(["curl", "-sf", "-m", "300", "-o", tmp, url])
        if r.returncode == 0:
            break
    if r.returncode != 0:
        raise RuntimeError(f"下載失敗 {url}")
    os.replace(tmp, path)
    return path


def load_dem(cache):
    """合併 N23、N24 兩張 1°×1° 圖磚 → 緯度 23–25、經度 121–122，1 角秒。"""
    rows = []
    for lat in (24, 23):  # 北到南
        p = curl(COP_URL.format(lat=lat, lon=121), os.path.join(cache, f"cop_N{lat}_E121.tif"))
        rows.append(tifffile.imread(p).astype(np.float32))
    dem = np.vstack(rows)  # 7200 × 3600，左上角 (121.0, 25.0)
    dem[dem < 0] = 0
    return dem


def crop_dem(dem, box):
    res = 1 / 3600
    c0 = round((box["w"] - 121.0) / res)
    c1 = round((box["e"] - 121.0) / res)
    r0 = round((25.0 - box["n"]) / res)
    r1 = round((25.0 - box["s"]) / res)
    sub = dem[r0:r1 + 1, c0:c1 + 1]
    st = box["dem_step"]
    if st > 1:  # 區塊平均再取樣，避免鋸齒
        h = (sub.shape[0] // st) * st
        w = (sub.shape[1] // st) * st
        sub = sub[:h, :w].reshape(h // st, st, w // st, st).mean(axis=(1, 3))
    return sub


def save_height(arr, path):
    cm = np.clip(np.round(arr * 10), 0, 65535).astype(np.uint16)  # 單位 0.1 m
    rgb = np.zeros(cm.shape + (3,), np.uint8)
    rgb[..., 0] = cm >> 8
    rgb[..., 1] = cm & 255
    Image.fromarray(rgb, "RGB").save(path, optimize=True)


def lon2x(lon, z):
    return (lon + 180) / 360 * 2 ** z


def lat2y(lat, z):
    return (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2 ** z


def ortho(box, cache):
    z = box["z"]
    x0, x1 = int(lon2x(box["w"], z)), int(lon2x(box["e"], z))
    y0, y1 = int(lat2y(box["n"], z)), int(lat2y(box["s"], z))
    jobs = [(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]
    d = os.path.join(cache, f"{box['tag']}{z}")
    os.makedirs(d, exist_ok=True)

    def get(xy):
        x, y = xy
        return curl(box["url"].format(z=z, x=x, y=y), os.path.join(d, f"{y}_{x}.jpg"))

    with cf.ThreadPoolExecutor(6) as ex:
        list(ex.map(get, jobs))
    mosaic = Image.new("RGB", ((x1 - x0 + 1) * 256, (y1 - y0 + 1) * 256))
    for x, y in jobs:
        mosaic.paste(Image.open(os.path.join(d, f"{y}_{x}.jpg")).convert("RGB"),
                     ((x - x0) * 256, (y - y0) * 256))
    src = np.asarray(mosaic).astype(np.float32)

    # 重投影：輸出格網為等經緯度，逐列由麥卡托取樣（雙線性）
    W, H = box["img"]
    lons = box["w"] + (np.arange(W) + 0.5) / W * (box["e"] - box["w"])
    lats = box["n"] - (np.arange(H) + 0.5) / H * (box["n"] - box["s"])
    px = (np.array([lon2x(v, z) for v in lons]) - x0) * 256 - 0.5
    py = (np.array([lat2y(v, z) for v in lats]) - y0) * 256 - 0.5
    gx, gy = np.meshgrid(px, py)
    ix = np.clip(np.floor(gx).astype(int), 0, src.shape[1] - 2)
    iy = np.clip(np.floor(gy).astype(int), 0, src.shape[0] - 2)
    fx = (gx - ix)[..., None]
    fy = (gy - iy)[..., None]
    out = (src[iy, ix] * (1 - fx) * (1 - fy) + src[iy, ix + 1] * fx * (1 - fy)
           + src[iy + 1, ix] * (1 - fx) * fy + src[iy + 1, ix + 1] * fx * fy)
    return np.clip(out, 0, 255).astype(np.uint8)


def match_color(img, box, ref):
    """把外圍影像的色調對齊內圈（兩者重疊區、逐通道平均與標準差），避免交界處色差。"""
    H, W = img.shape[:2]
    c0 = int((INNER["w"] - box["w"]) / (box["e"] - box["w"]) * W)
    c1 = int((INNER["e"] - box["w"]) / (box["e"] - box["w"]) * W)
    r0 = int((box["n"] - INNER["n"]) / (box["n"] - box["s"]) * H)
    r1 = int((box["n"] - INNER["s"]) / (box["n"] - box["s"]) * H)
    ov = img[r0:r1, c0:c1].reshape(-1, 3).astype(np.float32)
    rf = ref[::4, ::4].reshape(-1, 3).astype(np.float32)
    land_o = ov[ov.sum(1) > 60]
    land_r = rf[rf.sum(1) > 60]
    out = img.astype(np.float32)
    for ch in range(3):
        mo, so = land_o[:, ch].mean(), land_o[:, ch].std()
        mr, sr = land_r[:, ch].mean(), land_r[:, ch].std()
        out[..., ch] = (out[..., ch] - mo) / max(so, 1) * sr + mr
    return np.clip(out, 0, 255).astype(np.uint8)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    os.makedirs(a.cache, exist_ok=True)
    os.makedirs(a.out, exist_ok=True)

    dem = load_dem(a.cache)
    meta = {"sources": {
        "terrain": "Copernicus DEM GLO-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA",
        "imagery": "內政部國土測繪中心 正射影像（政府資料開放授權條款第1版）",
        "imageryOuter": "Sentinel-2 cloudless 2016 by EOX IT Services GmbH (CC BY 4.0), contains modified Copernicus Sentinel data 2016"}}
    ref = None
    for name, box in (("inner", INNER), ("outer", OUTER)):
        h = crop_dem(dem, box)
        save_height(h, os.path.join(a.out, f"height-{name}.png"))
        img = ortho(box, a.cache)
        if name == "outer":
            img = match_color(img, box, ref)
        if name == "inner":
            ref = img
            Hh, Ww = img.shape[0] // 2, img.shape[1] // 2
            for r in range(2):
                for c in range(2):
                    Image.fromarray(img[r * Hh:(r + 1) * Hh, c * Ww:(c + 1) * Ww]).save(
                        os.path.join(a.out, f"ortho-inner-{r}{c}.jpg"), quality=84, optimize=True, progressive=True)
        else:
            Image.fromarray(img).save(os.path.join(a.out, "ortho-outer.jpg"), quality=82, optimize=True, progressive=True)
        meta[name] = {k: box[k] for k in ("w", "e", "s", "n")}
        meta[name].update(gridW=int(h.shape[1]), gridH=int(h.shape[0]), maxH=float(h.max()))
        print(name, h.shape, "最高", h.max())
    with open(os.path.join(a.out, "meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
