import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  MAX_PIXELS,
  applyMask,
  cloneMask,
  createMask,
  extractAlphaMask,
  maskFromCutoutAlpha,
  paintCircleMask,
  paintSegmentMask,
  removeConnectedBackground,
} from '../lab/garment-cutout-core.js';

const WHITE = [255, 255, 255, 255];
const BLACK = [0, 0, 0, 255];
const RED = [200, 30, 30, 255];

function makeImage(width, height, pixelAt) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a] = pixelAt(x, y);
      const offset = (y * width + x) * 4;
      rgba[offset] = r;
      rgba[offset + 1] = g;
      rgba[offset + 2] = b;
      rgba[offset + 3] = a;
    }
  }
  return rgba;
}

const at = (mask, width, x, y) => mask[y * width + x];

test('transparent margins allow traversal to enclosed background without making pixels opaque', () => {
  const width=5,height=5;
  const rgba=makeImage(width,height,(x,y)=>x===0||x===4||y===0||y===4?[0,0,0,0]:x===2&&y===2?RED:WHITE);
  const mask=createMask(width,height);
  removeConnectedBackground({rgba,width,height,mask,target:{r:255,g:255,b:255},tolerance:0});
  assert.equal(at(mask,width,1,1),0);
  assert.equal(at(mask,width,2,2),255);
  assert.equal(applyMask({rgba,width,height,mask})[3],0);
});

test('connected background is removed from all four borders', () => {
  const width = 5;
  const height = 5;
  // White background, red 3x3 garment in the middle.
  const rgba = makeImage(width, height, (x, y) =>
    x >= 1 && x <= 3 && y >= 1 && y <= 3 ? RED : WHITE
  );
  const mask = createMask(width, height);
  const removed = removeConnectedBackground({
    rgba,
    width,
    height,
    mask,
    target: { r: 255, g: 255, b: 255 },
    tolerance: 0,
  });
  assert.equal(removed, 16); // 25 - 9 garment pixels
  assert.equal(at(mask, width, 0, 0), 0);
  assert.equal(at(mask, width, 4, 0), 0);
  assert.equal(at(mask, width, 0, 4), 0);
  assert.equal(at(mask, width, 4, 4), 0);
  assert.equal(at(mask, width, 2, 2), 255);
});

test('white garment interior sealed by an outline is preserved', () => {
  const width = 7;
  const height = 7;
  // Outer white background, black outline ring, white inside the ring.
  const rgba = makeImage(width, height, (x, y) => {
    const onRing = x >= 1 && x <= 5 && y >= 1 && y <= 5 && (x === 1 || x === 5 || y === 1 || y === 5);
    if (onRing) return BLACK;
    return WHITE; // both the outside background and the inside area
  });
  const mask = createMask(width, height);
  removeConnectedBackground({
    rgba,
    width,
    height,
    mask,
    target: { r: 255, g: 255, b: 255 },
    tolerance: 0,
  });
  assert.equal(at(mask, width, 0, 0), 0, 'outside background removed');
  assert.equal(at(mask, width, 3, 3), 255, 'sealed white interior kept');
  assert.equal(at(mask, width, 2, 2), 255, 'sealed white interior kept');
  assert.equal(at(mask, width, 1, 1), 255, 'black outline kept');
});

test('disconnected similar colour is preserved', () => {
  const width = 5;
  const height = 5;
  const lightGrey = [240, 240, 240, 255];
  const rgba = makeImage(width, height, (x, y) => {
    if (x === 2 && y === 2) return lightGrey; // enclosed inside red
    if (x >= 1 && x <= 3 && y >= 1 && y <= 3) return RED;
    return WHITE;
  });
  const mask = createMask(width, height);
  removeConnectedBackground({
    rgba,
    width,
    height,
    mask,
    target: { r: 255, g: 255, b: 255 },
    tolerance: 20,
  });
  assert.equal(at(mask, width, 0, 0), 0, 'connected background removed');
  assert.equal(at(mask, width, 2, 2), 255, 'disconnected near-white kept');
});

test('tolerance decides whether a near colour counts as background', () => {
  const width = 3;
  const height = 3;
  const nearWhite = [250, 248, 246, 255]; // max channel distance 9 from white
  const rgba = makeImage(width, height, () => nearWhite);

  const strictMask = createMask(width, height);
  const strictRemoved = removeConnectedBackground({
    rgba,
    width,
    height,
    mask: strictMask,
    target: { r: 255, g: 255, b: 255 },
    tolerance: 0,
  });
  assert.equal(strictRemoved, 0);

  const looseMask = createMask(width, height);
  const looseRemoved = removeConnectedBackground({
    rgba,
    width,
    height,
    mask: looseMask,
    target: { r: 255, g: 255, b: 255 },
    tolerance: 16,
  });
  assert.equal(looseRemoved, 9);
  assert.ok([...looseMask].every((v) => v === 0));
});

test('flood fill is iterative on a large uniform image', () => {
  const width = 200;
  const height = 200;
  const rgba = makeImage(width, height, () => WHITE);
  const mask = createMask(width, height);
  const removed = removeConnectedBackground({
    rgba,
    width,
    height,
    mask,
    target: { r: 255, g: 255, b: 255 },
    tolerance: 0,
  });
  assert.equal(removed, width * height);
});

test('originally transparent pixels stay transparent after erase and restore', () => {
  const width = 3;
  const height = 1;
  const rgba = new Uint8ClampedArray([
    255, 0, 0, 0, // fully transparent
    0, 255, 0, 128, // half transparent
    0, 0, 255, 255, // opaque
  ]);
  const mask = createMask(width, height, 0);
  // Restore everything, then erase everything: alpha comes from the source.
  paintCircleMask({ mask, width, height, x: 0, y: 0, radius: 2, value: 255 });
  let out = applyMask({ rgba, width, height, mask });
  assert.deepEqual([...out], [255, 0, 0, 0, 0, 255, 0, 128, 0, 0, 255, 255]);

  paintSegmentMask({ mask, width, height, x0: 0, y0: 0, x1: 2, y1: 0, radius: 0, value: 0 });
  out = applyMask({ rgba, width, height, mask });
  assert.deepEqual(
    [...out],
    [255, 0, 0, 0, 0, 255, 0, 0, 0, 0, 255, 0],
    'RGB unchanged, alpha multiplied'
  );
});

test('applyMask multiplies partial alpha and never changes RGB', () => {
  const width = 1;
  const height = 1;
  const rgba = new Uint8ClampedArray([10, 20, 30, 128]);
  const mask = new Uint8Array([128]);
  const out = applyMask({ rgba, width, height, mask });
  assert.deepEqual([...out], [10, 20, 30, 64]);
  assert.equal(rgba[3], 128, 'source buffer untouched');
});

test('maskFromCutoutAlpha reproduces cut-out alpha and honours transparency', () => {
  const width = 3;
  const height = 1;
  const original = new Uint8ClampedArray([
    9, 9, 9, 0, // transparent in the original
    9, 9, 9, 200, // kept fully in the cut-out
    9, 9, 9, 200, // erased in the cut-out
  ]);
  const cutout = new Uint8ClampedArray([
    9, 9, 9, 200, // cannot resurrect: original was transparent
    9, 9, 9, 200,
    9, 9, 9, 0,
  ]);
  const mask = maskFromCutoutAlpha({
    originalRgba: original,
    cutoutRgba: cutout,
    width,
    height,
  });
  const out = applyMask({ rgba: original, width, height, mask });
  assert.deepEqual([out[3], out[7], out[11]], [0, 200, 0]);
  assert.deepEqual([...extractAlphaMask(cutout, width, height)], [200, 200, 0]);
});

test('erase then restore with a continuous segment brush leaves no gaps', () => {
  const width = 5;
  const height = 5;
  const mask = createMask(width, height);

  // Fast horizontal stroke across the whole row in one segment.
  paintSegmentMask({ mask, width, height, x0: 0, y0: 2, x1: 4, y1: 2, radius: 1, value: 0 });
  for (let x = 0; x < width; x += 1) {
    assert.equal(at(mask, width, x, 2), 0, `row pixel ${x} erased`);
  }
  assert.equal(at(mask, width, 2, 0), 255, 'far row untouched');

  // Restore the left half of the stroke.
  paintSegmentMask({ mask, width, height, x0: 0, y0: 2, x1: 1, y1: 2, radius: 1, value: 255 });
  assert.equal(at(mask, width, 0, 2), 255);
  assert.equal(at(mask, width, 1, 2), 255);
  assert.equal(at(mask, width, 4, 2), 0, 'rest of the stroke stays erased');
});

test('brushes clip at the boundaries', () => {
  const width = 4;
  const height = 4;
  const mask = createMask(width, height);
  // Entirely outside: no throw, no change.
  const changed = paintCircleMask({ mask, width, height, x: -10, y: -10, radius: 2, value: 0 });
  assert.equal(changed, 0);
  assert.ok([...mask].every((v) => v === 255));
  // Centred on the corner: only in-bounds pixels change.
  paintCircleMask({ mask, width, height, x: 0, y: 0, radius: 1, value: 0 });
  assert.equal(at(mask, width, 0, 0), 0);
  assert.equal(at(mask, width, 3, 3), 255);
});

test('cloneMask copies without sharing storage', () => {
  const mask = createMask(2, 2, 7);
  const copy = cloneMask(mask, 2, 2);
  copy[0] = 0;
  assert.equal(mask[0], 7);
});

test('invalid dimensions and shapes are rejected', () => {
  assert.throws(() => createMask(0, 10), RangeError);
  assert.throws(() => createMask(10, -1), RangeError);
  assert.throws(() => createMask(2.5, 10), TypeError);
  assert.throws(() => createMask('10', 10), TypeError);
  assert.throws(() => createMask(801, 800), RangeError); // > 800*800 pixels
  assert.equal(MAX_PIXELS, 640000);

  const width = 2;
  const height = 2;
  const rgba = makeImage(width, height, () => WHITE);
  assert.throws(
    () =>
      removeConnectedBackground({
        rgba,
        width,
        height,
        mask: new Uint8Array(3), // wrong length
        target: { r: 255, g: 255, b: 255 },
        tolerance: 0,
      }),
    TypeError
  );
  assert.throws(
    () =>
      removeConnectedBackground({
        rgba: new Uint8ClampedArray(8), // wrong length
        width,
        height,
        mask: createMask(width, height),
        target: { r: 255, g: 255, b: 255 },
        tolerance: 0,
      }),
    TypeError
  );
  assert.throws(
    () => applyMask({ rgba, width: 0, height, mask: createMask(1, 1) }),
    RangeError
  );
  assert.throws(
    () => paintCircleMask({ mask: createMask(width, height), width, height, x: 0, y: 0, radius: -1, value: 0 }),
    RangeError
  );
  assert.throws(
    () => paintCircleMask({ mask: createMask(width, height), width, height, x: Number.NaN, y: 0, radius: 1, value: 0 }),
    TypeError
  );
  assert.throws(
    () => paintSegmentMask({ mask: createMask(width, height), width, height, x0: 0, y0: 0, x1: 1, y1: 1, radius: 1, value: 300 }),
    RangeError
  );
});

test('invalid tolerance and target colour are rejected', () => {
  const width = 2;
  const height = 2;
  const rgba = makeImage(width, height, () => WHITE);
  const base = { rgba, width, height, mask: createMask(width, height) };
  assert.throws(
    () => removeConnectedBackground({ ...base, target: { r: 255, g: 255, b: 255 }, tolerance: -1 }),
    RangeError
  );
  assert.throws(
    () => removeConnectedBackground({ ...base, target: { r: 255, g: 255, b: 255 }, tolerance: 256 }),
    RangeError
  );
  assert.throws(
    () => removeConnectedBackground({ ...base, target: { r: 255, g: 255, b: 255 }, tolerance: 'x' }),
    TypeError
  );
  assert.throws(
    () => removeConnectedBackground({ ...base, tolerance: 0 }),
    TypeError
  );
  assert.throws(
    () => removeConnectedBackground({ ...base, target: { r: 300, g: 0, b: 0 }, tolerance: 0 }),
    RangeError
  );
});
