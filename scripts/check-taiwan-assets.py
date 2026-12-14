#!/usr/bin/env python3
"""Check published pilot files and exact shared DTM samples, without downloads."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image


def check(root):
    data = root / 'data/taiwan/pilot-v1'
    index = json.loads((data / 'index.json').read_text(encoding='utf-8'))
    with Image.open(root / 'data/taroko/height-inner.png') as image:
        original = np.array(image.convert('RGB'))
    with Image.open(data / index['parentHeight']) as image:
        parent = np.array(image.convert('RGB'))
    if not np.array_equal(original[::2, ::2], parent):
        raise ValueError('Parent DTM differs from source samples')
    files = {}
    def inspect(path):
        if not path.is_file():
            raise ValueError(f'Missing file: {path}')
        with Image.open(path) as image:
            image.verify()
        content = path.read_bytes()
        files[str(path.relative_to(root)).replace('\\', '/')] = {
            'bytes': len(content), 'sha256': hashlib.sha256(content).hexdigest()}
    for key in ('parentHeight', 'parentMap', 'outerMap'):
        inspect(data / index[key])
    seen = set()
    for tile in index['tiles']:
        coordinate = tile['c'], tile['r']
        if coordinate in seen:
            raise ValueError(f'Duplicate coordinate: {coordinate}')
        seen.add(coordinate)
        x, y = tile['c'] * 178, tile['r'] * 190
        with Image.open(data / tile['height']) as image:
            samples = np.array(image.convert('RGB'))
        # Inclusive bounds mean adjacent tiles share exactly one row/column.
        if not np.array_equal(samples, original[y:y + 191, x:x + 179]):
            raise ValueError(f"Tile source/edge samples differ: {tile['id']}")
        for key in ('height', 'map', 'mobileMap'):
            if key in tile:
                inspect(data / tile[key])
    if len(seen) != 27:
        raise ValueError(f'Expected 27 pilot tiles, found {len(seen)}')
    inspect(root / 'data/taroko/height-outer.png')
    return {'status': 'pass', 'tiles': len(seen), 'imageFiles': len(files),
            'bytes': sum(f['bytes'] for f in files.values()),
            'checks': ['all images decode', 'source DTM matches every tile',
                       'parent matches child lattice', 'shared edges have identical samples'],
            'files': files}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument('--report', type=Path)
    args = parser.parse_args()
    report = check(args.root)
    if args.report:
        args.report.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({k: v for k, v in report.items() if k != 'files'}, ensure_ascii=False))
