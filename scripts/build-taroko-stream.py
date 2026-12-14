#!/usr/bin/env python3
"""Build the Taroko streaming pilot from the checked-in DTM and orthophotos.

Run `python scripts/build-taroko-stream.py` with NumPy and Pillow installed.
The build only reads local files and defaults to data/taiwan/pilot-v1.
"""

import argparse
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
COLS, ROWS = 10, 7
XCELLS, YCELLS = 178, 190
# The gorge, its mouth, and the northbound Qingshui coast and approach.
COVERAGE = {1: (7, 9), 2: (5, 9), 3: (2, 8), 4: (2, 7), 5: (2, 7)}
KX = 111320 * math.cos(math.radians(24.20))
KZ = 110574


def read_rgb(path):
    with Image.open(path) as image:
        return image.convert("RGB")


def load_inner_map(source):
    photos = [read_rgb(source / f"ortho-inner-{r}{c}.jpg")
              for r in range(2) for c in range(2)]
    w, h = photos[0].size
    if any(photo.size != (w, h) for photo in photos):
        raise ValueError("The four inner orthophotos must have matching dimensions")
    inner = Image.new("RGB", (2 * w, 2 * h))
    for i, photo in enumerate(photos):
        inner.paste(photo, (i % 2 * w, i // 2 * h))
    return inner


def geographic_bounds(bounds):
    return bounds["w"], bounds["n"], bounds["e"], bounds["s"]


def pixel_box(box, bounds, size):
    """Convert geographic bounds to pixel edges in a north-first raster."""
    w, n, e, s = box
    west, north, east, south = bounds
    sx, sy = size[0] / (east - west), size[1] / (north - south)
    return (w - west) * sx, (north - n) * sy, (e - west) * sx, (north - s) * sy


def tile_bounds(bounds, c, r):
    w, n, e, s = bounds
    return (w + (e - w) * c / COLS, n + (s - n) * r / ROWS,
            w + (e - w) * (c + 1) / COLS, n + (s - n) * (r + 1) / ROWS)


def overlaps(a, b):
    return a[0] < b[2] and a[2] > b[0] and a[1] > b[3] and a[3] < b[1]


def add_detail(base, tile, detail, bounds, feather):
    if not overlaps(tile, bounds):
        return

    x0, y0, x1, y1 = pixel_box(bounds, tile, base.size)
    left, top = max(0, math.floor(x0)), max(0, math.floor(y0))
    right, bottom = min(base.width, math.ceil(x1)), min(base.height, math.ceil(y1))
    px_per_lon = base.width / (tile[2] - tile[0])
    px_per_lat = base.height / (tile[1] - tile[3])

    # Both the JPEG sampler and the geographic feather use pixel centers.
    x = np.arange(left, right) + 0.5
    y = np.arange(top, bottom) + 0.5
    dx = np.minimum(x - x0, x1 - x) * (KX / px_per_lon)
    dy = np.minimum(y - y0, y1 - y) * (KZ / px_per_lat)
    t = np.clip(np.minimum(dy[:, None], dx[None, :]) / feather, 0, 1)
    mask = Image.fromarray(np.rint(255 * t * t * (3 - 2 * t)).astype(np.uint8))

    scale_x = detail.width / (x1 - x0)
    scale_y = detail.height / (y1 - y0)
    extent = ((left - x0) * scale_x, (top - y0) * scale_y,
              (right - x0) * scale_x, (bottom - y0) * scale_y)
    sample = detail.transform(mask.size, Image.Transform.EXTENT, extent,
                              resample=Image.Resampling.BICUBIC)
    base.paste(sample, (left, top), mask)


def render_map(inner, bounds, layers, tile, size):
    # The global PHOTO2 mosaic prevents clamping to the old four file seams.
    src = pixel_box(tile, bounds, inner.size)
    photo = inner.resize(size, Image.Resampling.LANCZOS, box=src)
    for detail, detail_bounds, feather, _ in layers:
        add_detail(photo, tile, detail, detail_bounds, feather)
    return photo


def save_map(photo, path, quality=84):
    photo.save(path, quality=quality, optimize=True, progressive=True)


def build(source, out):
    meta = json.loads((source / "meta.json").read_text(encoding="utf-8"))
    bounds = geographic_bounds(meta["inner"])
    height = np.asarray(read_rgb(source / "height-inner.png"))
    grid = (ROWS * YCELLS + 1, COLS * XCELLS + 1)
    if height.shape[:2] != grid or grid != (meta["inner"]["gridH"], meta["inner"]["gridW"]):
        raise ValueError("Expected the 1781 × 1331 north-first DTM with inclusive endpoints")
    inner = load_inner_map(source)
    layers = []
    # At tile scale, the published z15 and z16 rasters cover about
    # 810 × 880 and 1610 × 1670 source pixels, respectively.
    for name, side in (("corridor", 1024), ("core", 1536)):
        photo = meta["gorge"][name]
        layers.append((read_rgb(source / photo["file"]), geographic_bounds(photo), photo["feather"], side))

    out.mkdir(parents=True, exist_ok=True)
    index = {"parentHeight": "parent-height.png", "parentMap": "parent-map.jpg",
             "outerMap": "outer-map.jpg", "tiles": []}
    # Copy the original R/G encoded decimeters. Every second child sample
    # lies on a parent sample, including the four tile corners.
    Image.fromarray(height[::2, ::2]).save(out / index["parentHeight"], optimize=True)
    save_map(render_map(inner, bounds, layers, bounds, (2048, 1536)), out / index["parentMap"])
    outer = read_rgb(source / "ortho-outer.jpg")
    save_map(outer.resize((927, 1024), Image.Resampling.LANCZOS), out / index["outerMap"])

    for r, (first, last) in COVERAGE.items():
        for c in range(first, last + 1):
            id_ = f"r{r}c{c}"
            record = {"id": id_, "c": c, "r": r, "height": f"{id_}-height.png", "map": f"{id_}-map.jpg"}
            x, y = c * XCELLS, r * YCELLS
            samples = height[y:y + YCELLS + 1, x:x + XCELLS + 1]
            Image.fromarray(samples).save(out / record["height"], optimize=True)
            tile = tile_bounds(bounds, c, r)
            side = max((side for _, detail_bounds, _, side in layers if overlaps(tile, detail_bounds)),
                       default=512)
            photo = render_map(inner, bounds, layers, tile, (side, side))
            save_map(photo, out / record["map"], quality=88 if side > 512 else 84)
            if side > 1024:
                record["mobileMap"] = f"{id_}-mobile-map.jpg"
                save_map(photo.resize((1024, 1024), Image.Resampling.LANCZOS),
                         out / record["mobileMap"])
            index["tiles"].append(record)

    (out / "index.json").write_text(json.dumps(index, indent=2) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=ROOT / "data/taroko")
    parser.add_argument("--out", type=Path, default=ROOT / "data/taiwan/pilot-v1")
    args = parser.parse_args()
    build(args.source, args.out)
