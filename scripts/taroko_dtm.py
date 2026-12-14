"""內政部地政司 2026 年版全臺灣 20 公尺網格數值地形模型 DTM。
https://data.gov.tw/dataset/178729，政府資料開放授權條款第 1 版。
"""
import subprocess
from pathlib import Path
from zipfile import ZipFile, is_zipfile

import numpy as np
from PIL import Image
from pyproj import Transformer
from scipy import ndimage

# 官方 CSV 中的「不分幅_台灣20MDEM(2026)」；世界檔提供格點間距與原點。
URL = ("https://www.tgos.tw/MDE/VirtualDir_TC/Product/915aa7e9-d952-4cec-8bf3-aca264254e9b/"
       "%E4%B8%8D%E5%88%86%E5%B9%85_%E5%85%A8%E5%8F%B020MDEM(2026).zip")
X0, Y0 = 254000, 2620000


def load_dem(cache):
    archive = Path(cache) / "all2026.zip"
    if not is_zipfile(archive):
        temp = archive.with_suffix(".part")
        for _ in range(4):
            subprocess.run(["curl", "-fsSL", "-C", "-", "-o", str(temp), URL])
            if is_zipfile(temp):
                temp.replace(archive)
                break
        else:
            raise RuntimeError(f"下載失敗 {URL}")
    with ZipFile(archive) as z:
        tif, = (name for name in z.namelist() if name.endswith(".tif"))
        dx, rx, ry, dy, west, north = map(float, z.read(tif[:-3] + "tfw").split())
        if (dx, rx, ry, dy) != (20, 0, 0, -20):
            raise ValueError("Unexpected DTM grid")
        # TWD97 / TM2 中央經線 121，世界檔原點為左上格點中心。
        x = round((X0 - west) / dx)
        y = round((Y0 - north) / dy)
        path = Path(cache) / Path(tif).name
        if not path.exists() or path.stat().st_size != z.getinfo(tif).file_size:
            z.extract(tif, cache)
    limit = Image.MAX_IMAGE_PIXELS
    try:
        Image.MAX_IMAGE_PIXELS = 200_000_000
        with Image.open(path) as im:
            dem = np.array(im.crop((x, y - 5700, x + 5001, y + 1)))[::-1]
    finally:
        Image.MAX_IMAGE_PIXELS = limit
    # 海面以下及海上空值統一設為 0。
    return np.maximum(dem, 0, out=dem)


def crop_dem(dem, box):
    # 2026 年版在新竹、苗栗交界有陸地空值，不能當作海面。
    if box['w'] < 121.14:
        raise ValueError('Outside verified DTM coverage')
    # 峽谷取樣約 20 m，外圈先低通濾波再以約 120 m 取樣，含兩端點。
    if box["dem_step"] == 1:
        w, h = 1781, 1331
    else:
        w, h = 855, 901
        dem = ndimage.gaussian_filter(dem, sigma=2.5, truncate=3)
    project = Transformer.from_crs(4326, 3826, always_xy=True)
    lon, lat = np.meshgrid(np.linspace(box["w"], box["e"], w),
                           np.linspace(box["n"], box["s"], h))
    x, y = project.transform(lon, lat)
    return ndimage.map_coordinates(dem, [(y - Y0) / 20, (x - X0) / 20], order=1)
