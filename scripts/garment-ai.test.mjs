import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  CATEGORY_LABELS,
  DEFAULT_CROP_PADDING,
  GARMENT_CATEGORIES,
  MAX_EDGE,
  NO_GARMENT_FOUND_CODE,
  applyMaskToRgba,
  computeMaskBbox,
  computeScaledSize,
  cropRgba,
  extractGarmentPixels,
  labelsForCategory,
  mergeSegmentationMasks,
} from '../lab/garment-ai-core.js';

const WHITE = [255, 255, 255, 255];
const SKIN = [235, 190, 160, 255];
const GREY = [210, 210, 210, 255];

function makeRgba(width, height, pixelAt) {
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

/** A pipeline-shaped segment: { label, mask: RawImage-like }. */
function segment(label, width, height, rects = []) {
  const data = new Uint8Array(width * height);
  for (const rect of rects) {
    for (let y = rect.y; y < rect.y + rect.h; y += 1) {
      for (let x = rect.x; x < rect.x + rect.w; x += 1) {
        data[y * width + x] = 255;
      }
    }
  }
  return { label, mask: { data, width, height, channels: 1 } };
}

const pixel = (rgba, width, x, y) => {
  const offset = (y * width + x) * 4;
  return [rgba[offset], rgba[offset + 1], rgba[offset + 2], rgba[offset + 3]];
};

test('category mapping merges only the specified garment labels', () => {
  assert.deepEqual(labelsForCategory('tops'), ['Upper-clothes', 'Dress']);
  assert.deepEqual(labelsForCategory('outerwear'), ['Upper-clothes', 'Dress']);
  assert.deepEqual(labelsForCategory('bottoms'), ['Pants', 'Skirt']);
  assert.deepEqual(labelsForCategory('shoes'), ['Left-shoe', 'Right-shoe']);
  assert.deepEqual(labelsForCategory('accessories'), ['Hat', 'Bag', 'Scarf', 'Belt', 'Sunglasses']);
  assert.deepEqual([...GARMENT_CATEGORIES].sort(), [
    'accessories',
    'bottoms',
    'outerwear',
    'shoes',
    'tops',
  ]);

  const forbidden = [
    'Background',
    'Hair',
    'Face',
    'Left-leg',
    'Right-leg',
    'Left-arm',
    'Right-arm',
  ];
  for (const labels of Object.values(CATEGORY_LABELS)) {
    for (const label of labels) {
      assert.ok(!forbidden.includes(label), `${label} must never be merged`);
    }
  }

  // Mutating the returned copy must not corrupt the shared mapping.
  labelsForCategory('tops').push('Background');
  assert.deepEqual(labelsForCategory('tops'), ['Upper-clothes', 'Dress']);
});

test('unknown categories are rejected everywhere', () => {
  for (const bad of ['all', 'allperson', 'TOPS', '', undefined, null, 42]) {
    assert.throws(() => labelsForCategory(bad), TypeError);
  }
  assert.throws(() => mergeSegmentationMasks([], 'everything', { width: 1, height: 1 }), TypeError);
  const rgba = makeRgba(1, 1, () => WHITE);
  assert.throws(
    () => extractGarmentPixels({ rgba, width: 1, height: 1, segments: [], category: 'person' }),
    TypeError
  );
});

test('white garment on white background is decided by label, not colour', () => {
  const width = 8;
  const height = 6;
  const rgba = makeRgba(width, height, () => WHITE); // garment and background both pure white
  const segments = [
    // Background everywhere (same white RGB), garment only in the middle.
    segment('Background', width, height, [{ x: 0, y: 0, w: width, h: height }]),
    segment('Upper-clothes', width, height, [{ x: 2, y: 2, w: 3, h: 3 }]),
  ];

  const result = extractGarmentPixels({
    rgba,
    width,
    height,
    segments,
    category: 'tops',
    padding: 1,
  });

  assert.deepEqual(result.bbox, { x: 1, y: 1, width: 5, height: 5 });
  assert.equal(result.width, 5);
  assert.equal(result.height, 5);
  // Centre of the crop is the white garment: RGB kept, alpha kept.
  assert.deepEqual(pixel(result.rgba, result.width, 2, 2), WHITE);
  // Crop corners are white too, but were Background: alpha removed.
  assert.deepEqual(pixel(result.rgba, result.width, 0, 0), [255, 255, 255, 0]);
  assert.deepEqual(pixel(result.rgba, result.width, 4, 4), [255, 255, 255, 0]);
  let visible = 0;
  for (let i = 3; i < result.rgba.length; i += 4) {
    if (result.rgba[i] > 0) visible += 1;
  }
  assert.equal(visible, 9, 'exactly the 3x3 labelled garment stays visible');
});

test('face, hair, skin arms and background never enter a tops mask', () => {
  const width = 8;
  const height = 8;
  const rgba = makeRgba(width, height, (x, y) => {
    if (x >= 3 && x <= 4 && y <= 1) return SKIN; // face
    if (y === 1 && x >= 2 && x <= 5) return [60, 40, 20, 255]; // hair
    if (x === 1 && y === 3) return SKIN; // bare arm
    return GREY;
  });
  const segments = [
    segment('Background', width, height, [{ x: 0, y: 0, w: width, h: height }]),
    segment('Face', width, height, [{ x: 3, y: 0, w: 2, h: 2 }]),
    segment('Hair', width, height, [{ x: 2, y: 1, w: 4, h: 1 }]),
    segment('Left-arm', width, height, [{ x: 1, y: 3, w: 1, h: 1 }]),
    segment('Upper-clothes', width, height, [{ x: 2, y: 2, w: 4, h: 4 }]),
  ];

  const merged = mergeSegmentationMasks(segments, 'tops', { width, height });
  assert.equal(merged.keptPixels, 16);
  assert.deepEqual(merged.labels, ['Upper-clothes']);
  assert.equal(merged.mask[0 * width + 3], 0, 'face excluded');
  assert.equal(merged.mask[1 * width + 3], 0, 'hair/face excluded');
  assert.equal(merged.mask[3 * width + 1], 0, 'bare arm excluded');
  assert.equal(merged.mask[3 * width + 2], 255, 'torso kept');
  assert.equal(merged.mask[0], 0, 'background excluded');

  const result = extractGarmentPixels({ rgba, width, height, segments, category: 'tops', padding: 0 });
  assert.deepEqual(result.bbox, { x: 2, y: 2, width: 4, height: 4 }, 'crop starts below hair/face');
  assert.deepEqual(pixel(result.rgba, result.width, 1, 1), GREY); // torso pixel, RGB untouched
});

test('both shoes merge into one mask spanning the pair', () => {
  const width = 10;
  const height = 6;
  const rgba = makeRgba(width, height, () => WHITE);
  const segments = [
    segment('Background', width, height, [{ x: 0, y: 0, w: width, h: height }]),
    segment('Left-leg', width, height, [
      { x: 1, y: 2, w: 2, h: 2 },
      { x: 7, y: 2, w: 2, h: 2 },
    ]),
    segment('Left-shoe', width, height, [{ x: 1, y: 4, w: 2, h: 2 }]),
    segment('Right-shoe', width, height, [{ x: 7, y: 4, w: 2, h: 2 }]),
  ];

  const merged = mergeSegmentationMasks(segments, 'shoes', { width, height });
  assert.equal(merged.keptPixels, 8);
  assert.deepEqual(merged.labels, ['Left-shoe', 'Right-shoe']);
  assert.equal(merged.mask[4 * width + 1], 255, 'left shoe kept');
  assert.equal(merged.mask[4 * width + 8], 255, 'right shoe kept');
  assert.equal(merged.mask[4 * width + 4], 0, 'gap between shoes excluded');
  assert.equal(merged.mask[2 * width + 1], 0, 'legs excluded');

  const result = extractGarmentPixels({ rgba, width, height, segments, category: 'shoes', padding: 0 });
  assert.deepEqual(result.bbox, { x: 1, y: 4, width: 8, height: 2 });
  assert.equal(result.width, 8);
  assert.equal(pixel(result.rgba, result.width, 0, 0)[3], 255);
  assert.equal(pixel(result.rgba, result.width, 4, 0)[3], 0, 'gap stays transparent');
  assert.equal(pixel(result.rgba, result.width, 7, 1)[3], 255);
});

test('duplicate labels merge by union (per-pixel maximum)', () => {
  const width = 4;
  const height = 1;
  const a = segment('Upper-clothes', width, height, [{ x: 0, y: 0, w: 1, h: 1 }]);
  const b = segment('Upper-clothes', width, height, [{ x: 3, y: 0, w: 1, h: 1 }]);
  const soft = {
    label: 'Dress',
    mask: { data: new Uint8Array([0, 128, 0, 0]), width, height, channels: 1 },
  };
  const merged = mergeSegmentationMasks([a, b, soft], 'tops', { width, height });
  assert.deepEqual([...merged.mask], [255, 128, 0, 255]);
  assert.equal(merged.keptPixels, 3);
  assert.deepEqual(merged.labels, ['Upper-clothes', 'Dress']);
});

test('empty segmentation yields an explicit NO_GARMENT_FOUND, never the original', () => {
  const width = 3;
  const height = 2;
  const rgba = makeRgba(width, height, () => WHITE);
  const segments = [
    segment('Background', width, height, [{ x: 0, y: 0, w: width, h: height }]),
    segment('Face', width, height, [{ x: 1, y: 0, w: 1, h: 1 }]),
  ];

  const merged = mergeSegmentationMasks(segments, 'shoes', { width, height });
  assert.equal(merged.keptPixels, 0);
  assert.deepEqual(merged.labels, []);
  assert.ok([...merged.mask].every((v) => v === 0));

  for (const segs of [segments, []]) {
    assert.throws(
      () => extractGarmentPixels({ rgba, width, height, segments: segs, category: 'bottoms' }),
      (error) => error.code === NO_GARMENT_FOUND_CODE && /no garment found/.test(error.message)
    );
  }

  // Without target dimensions an empty result cannot be sized: refuse.
  assert.throws(() => mergeSegmentationMasks(segments, 'shoes'), TypeError);
});

test('computeMaskBbox pads, clamps and reports empty masks as null', () => {
  const width = 5;
  const height = 4;
  const mask = new Uint8Array(width * height);
  mask[1 * width + 2] = 255;
  assert.deepEqual(computeMaskBbox(mask, width, height, { padding: 0 }), {
    x: 2,
    y: 1,
    width: 1,
    height: 1,
  });
  assert.deepEqual(computeMaskBbox(mask, width, height, { padding: 2 }), {
    x: 0,
    y: 0,
    width: 5,
    height: 4,
  });
  assert.equal(computeMaskBbox(new Uint8Array(width * height), width, height), null);

  const big = new Uint8Array(11 * 11);
  big[5 * 11 + 5] = 255;
  assert.deepEqual(computeMaskBbox(big, 11, 11), {
    x: 5 - DEFAULT_CROP_PADDING,
    y: 5 - DEFAULT_CROP_PADDING,
    width: 1 + DEFAULT_CROP_PADDING * 2,
    height: 1 + DEFAULT_CROP_PADDING * 2,
  });

  assert.throws(() => computeMaskBbox(mask, width, height, { padding: -1 }), RangeError);
  assert.throws(() => computeMaskBbox(new Uint8Array(3), width, height), TypeError);
});

test('alpha is preserved multiplicatively and RGB is never changed', () => {
  const width = 3;
  const height = 1;
  const rgba = new Uint8ClampedArray([
    10, 20, 30, 128,
    200, 100, 50, 0,
    1, 2, 3, 255,
  ]);
  const mask = new Uint8Array([128, 255, 0]);
  const out = applyMaskToRgba({ rgba, width, height, mask });
  assert.deepEqual([...out], [
    10, 20, 30, 64, // round(128 * 128 / 255)
    200, 100, 50, 0, // originally transparent stays transparent
    1, 2, 3, 0,
  ]);
  assert.deepEqual([...rgba], [10, 20, 30, 128, 200, 100, 50, 0, 1, 2, 3, 255], 'source untouched');

  // A semi-transparent garment pixel keeps its own alpha through extract.
  const semi = makeRgba(3, 1, (x) => (x === 1 ? [90, 80, 70, 100] : WHITE));
  const segments = [segment('Upper-clothes', 3, 1, [{ x: 1, y: 0, w: 1, h: 1 }])];
  const result = extractGarmentPixels({ rgba: semi, width: 3, height: 1, segments, category: 'tops', padding: 0 });
  assert.deepEqual([...result.rgba], [90, 80, 70, 100]);
});

test('cropRgba copies exactly the bbox region', () => {
  const width = 4;
  const height = 3;
  const rgba = makeRgba(width, height, (x, y) => [x * 40, y * 60, 7, 255]);
  const cropped = cropRgba({ rgba, width, height, bbox: { x: 1, y: 1, width: 2, height: 2 } });
  assert.equal(cropped.width, 2);
  assert.equal(cropped.height, 2);
  assert.deepEqual(pixel(cropped.data, 2, 0, 0), [40, 60, 7, 255]);
  assert.deepEqual(pixel(cropped.data, 2, 1, 1), [80, 120, 7, 255]);
  cropped.data[0] = 0;
  assert.equal(rgba[4], 40, 'crop is a copy, not a view');

  assert.throws(
    () => cropRgba({ rgba, width, height, bbox: { x: 3, y: 0, width: 2, height: 1 } }),
    RangeError
  );
});

test('mask size differences are resampled and multi-channel masks read channel 0', () => {
  const small = segment('Left-shoe', 2, 2, [{ x: 0, y: 0, w: 1, h: 1 }]);
  small.mask = { data: new Uint8Array([255, 0, 0, 255]), width: 2, height: 2, channels: 1 };
  const merged = mergeSegmentationMasks([small], 'shoes', { width: 4, height: 4 });
  const at = (x, y) => merged.mask[y * 4 + x];
  assert.equal(at(0, 0), 255);
  assert.equal(at(1, 1), 255);
  assert.equal(at(3, 0), 0);
  assert.equal(at(3, 3), 255);
  assert.equal(at(2, 2), 255);

  // RGBA-shaped mask data (stride 4): grey in every channel, take first.
  const rgbaMask = {
    label: 'Right-shoe',
    mask: {
      data: new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 0]),
      width: 2,
      height: 1,
      channels: 4,
    },
  };
  const merged2 = mergeSegmentationMasks([rgbaMask], 'shoes', { width: 2, height: 1 });
  assert.deepEqual([...merged2.mask], [255, 0]);
});

test('computeScaledSize caps the longest edge at 640 and never upscales', () => {
  assert.deepEqual(computeScaledSize(1280, 720), { width: 640, height: 360, scale: 0.5 });
  assert.deepEqual(computeScaledSize(320, 200), { width: 320, height: 200, scale: 1 });
  assert.deepEqual(computeScaledSize(200, 1000), { width: 128, height: 640, scale: 0.64 });
  assert.equal(MAX_EDGE, 640);
  assert.throws(() => computeScaledSize(0, 10), RangeError);
  assert.throws(() => computeScaledSize(10.5, 10), TypeError);
});

test('malformed inputs are rejected instead of silently producing a mask', () => {
  assert.throws(() => mergeSegmentationMasks('nope', 'tops'), TypeError);
  assert.throws(() => mergeSegmentationMasks([{ mask: {} }], 'tops', { width: 1, height: 1 }), TypeError);
  assert.throws(
    () =>
      mergeSegmentationMasks(
        [{ label: 'Upper-clothes', mask: { data: new Uint8Array(3), width: 2, height: 2 } }],
        'tops',
        { width: 2, height: 2 }
      ),
    TypeError
  );
  const rgba = makeRgba(2, 2, () => WHITE);
  assert.throws(
    () =>
      extractGarmentPixels({
        rgba: new Uint8ClampedArray(3),
        width: 2,
        height: 2,
        segments: [],
        category: 'tops',
      }),
    TypeError
  );
  assert.ok(rgba.length === 16);
});
