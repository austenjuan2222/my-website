/**
 * Pure pixel/mask operations for the local AI garment segmentation.
 *
 * No DOM, model, network or dependency. Semantic segmentation decides
 * which pixels belong to a garment category purely by label; colour is
 * never inspected, so a white garment on a white background is kept
 * exactly where the model labelled it as that garment.
 *
 * Only an allow-list of garment labels is ever merged. Background,
 * skin, hair, face, arms and legs can never enter a mask, and there is
 * deliberately no "whole person" fallback: if no allowed label is
 * present the caller gets an explicit NO_GARMENT_FOUND error instead
 * of the original photo.
 */

export const MODEL_ID = 'Xenova/segformer_b2_clothes';
export const MODEL_REVISION = 'cb6ac44e641faa309f29561c1afe08d87ef52631';
export const TRANSFORMERS_VERSION = '3.7.2';
export const TRANSFORMERS_CDN_URL =
  `https://cdn.jsdelivr.net/npm/@huggingface/transformers@${TRANSFORMERS_VERSION}` +
  '/dist/transformers.min.js';

export const MAX_EDGE = 640;
export const MAX_PIXELS = MAX_EDGE * MAX_EDGE;
export const DEFAULT_CROP_PADDING = 4;
export const NO_GARMENT_FOUND_CODE = 'NO_GARMENT_FOUND';

/** Category -> the only segmentation labels that may be merged for it. */
export const CATEGORY_LABELS = Object.freeze({
  tops: Object.freeze(['Upper-clothes', 'Dress']),
  bottoms: Object.freeze(['Pants', 'Skirt']),
  outerwear: Object.freeze(['Upper-clothes', 'Dress']),
  shoes: Object.freeze(['Left-shoe', 'Right-shoe']),
  accessories: Object.freeze(['Hat', 'Bag', 'Scarf', 'Belt', 'Sunglasses']),
});

export const GARMENT_CATEGORIES = Object.freeze(Object.keys(CATEGORY_LABELS));

export class GarmentAiError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'GarmentAiError';
    this.code = code;
  }
}

function assertPositiveInteger(value, name) {
  if (!Number.isInteger(value)) {
    throw new TypeError(`${name} must be an integer`);
  }
  if (value <= 0) {
    throw new RangeError(`${name} must be positive`);
  }
  return value;
}

function assertDimensions(width, height) {
  assertPositiveInteger(width, 'width');
  assertPositiveInteger(height, 'height');
  const pixels = width * height;
  if (pixels > MAX_PIXELS) {
    throw new RangeError(
      `image is too large: ${width}x${height} exceeds ${MAX_PIXELS} pixels ` +
        `(process at most ${MAX_EDGE}px per edge)`
    );
  }
  return pixels;
}

function assertByteData(data, name) {
  const isBytes =
    Array.isArray(data) ||
    (ArrayBuffer.isView(data) && !(data instanceof DataView) && data.BYTES_PER_ELEMENT === 1);
  if (!isBytes) {
    throw new TypeError(`${name} must be a Uint8Array, Uint8ClampedArray or number array`);
  }
  return data;
}

function assertRgba(rgba, width, height) {
  const pixels = assertDimensions(width, height);
  assertByteData(rgba, 'rgba');
  if (rgba.length !== pixels * 4) {
    throw new TypeError(`rgba must have length ${pixels * 4} for ${width}x${height}`);
  }
  return pixels;
}

/** Throw unless `category` is one of the supported garment categories. */
export function assertCategory(category) {
  if (
    typeof category !== 'string' ||
    !Object.hasOwn(CATEGORY_LABELS, category)
  ) {
    throw new TypeError(
      `unknown garment category ${JSON.stringify(category)}; ` +
        `expected one of: ${GARMENT_CATEGORIES.join(', ')}`
    );
  }
  return category;
}

/** Labels allowed for a category (a copy; mutating it is harmless). */
export function labelsForCategory(category) {
  assertCategory(category);
  return [...CATEGORY_LABELS[category]];
}

function noGarmentError(category) {
  return new GarmentAiError(
    `找不到符合「${category}」的衣物（no garment found）。` +
      'AI 只保留對應類別的衣物像素，不會回傳整張原圖；請換一張更清楚的照片或確認類別正確。',
    NO_GARMENT_FOUND_CODE
  );
}

/**
 * Shrink dimensions so the longest edge is at most `maxEdge` (default
 * 640). Never upscales.
 */
export function computeScaledSize(width, height, maxEdge = MAX_EDGE) {
  assertPositiveInteger(width, 'width');
  assertPositiveInteger(height, 'height');
  assertPositiveInteger(maxEdge, 'maxEdge');
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    scale,
  };
}

function maskShape(segment) {
  const mask = segment ? segment.mask : undefined;
  let data;
  let width;
  let height;
  if (
    mask &&
    typeof mask === 'object' &&
    !ArrayBuffer.isView(mask) &&
    !Array.isArray(mask)
  ) {
    data = mask.data;
    width = mask.width ?? segment.width;
    height = mask.height ?? segment.height;
  } else {
    data = mask;
    width = segment.width;
    height = segment.height;
  }
  return { data, width, height };
}

function maskStride(data, width, height, label) {
  const pixels = width * height;
  if (data.length === pixels) return 1;
  if (pixels > 0 && data.length % pixels === 0) {
    const stride = data.length / pixels;
    if (stride >= 2 && stride <= 4) return stride;
  }
  throw new TypeError(
    `mask for "${label}" must have ${pixels} (or ${pixels * 2}..${pixels * 4}) values, ` +
      `got ${data.length}`
  );
}

function byteValue(value, label) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError(`mask values for "${label}" must be finite numbers`);
  }
  if (value <= 0) return 0;
  if (value >= 255) return 255;
  return Math.round(value);
}

/**
 * Merge the masks of every segment whose label is allowed for the
 * category, by per-pixel maximum (union). Masks of any other label
 * (Background, Face, Hair, arms, legs, ...) are ignored without even
 * being read. Mask sizes differing from the target are resampled with
 * nearest neighbour.
 *
 * `width`/`height` give the target size; they are required when no
 * allowed segment is present (so an empty result is an all-zero mask
 * of the image size rather than a guess).
 *
 * Returns { mask: Uint8Array(0..255 per pixel), width, height,
 *           keptPixels, labels, requestedLabels }.
 */
export function mergeSegmentationMasks(segments, category, { width, height } = {}) {
  const requestedLabels = labelsForCategory(category);
  if (!Array.isArray(segments)) {
    throw new TypeError('segments must be an array of { label, mask }');
  }
  const allowed = new Set(requestedLabels);
  const matching = [];
  for (const segment of segments) {
    if (!segment || typeof segment !== 'object' || typeof segment.label !== 'string') {
      throw new TypeError('each segment must be an object with a string label');
    }
    if (allowed.has(segment.label)) matching.push(segment);
  }

  let targetWidth = width;
  let targetHeight = height;
  if (width !== undefined || height !== undefined) {
    if (width === undefined || height === undefined) {
      throw new TypeError('width and height must be provided together');
    }
    assertDimensions(width, height);
  } else {
    if (matching.length === 0) {
      throw new TypeError(
        'width and height are required when no allowed segmentation mask is present'
      );
    }
    const shape = maskShape(matching[0]);
    targetWidth = shape.width;
    targetHeight = shape.height;
    assertDimensions(targetWidth, targetHeight);
  }

  const pixels = targetWidth * targetHeight;
  const mask = new Uint8Array(pixels);
  const present = new Set();

  for (const segment of matching) {
    const { data, width: srcWidth, height: srcHeight } = maskShape(segment);
    assertPositiveInteger(srcWidth, `mask width for "${segment.label}"`);
    assertPositiveInteger(srcHeight, `mask height for "${segment.label}"`);
    assertByteData(data, `mask data for "${segment.label}"`);
    const stride = maskStride(data, srcWidth, srcHeight, segment.label);
    present.add(segment.label);

    if (srcWidth === targetWidth && srcHeight === targetHeight) {
      if (stride === 1) {
        for (let i = 0; i < pixels; i += 1) {
          const value = byteValue(data[i], segment.label);
          if (value > mask[i]) mask[i] = value;
        }
      } else {
        for (let i = 0; i < pixels; i += 1) {
          const value = byteValue(data[i * stride], segment.label);
          if (value > mask[i]) mask[i] = value;
        }
      }
    } else {
      for (let y = 0; y < targetHeight; y += 1) {
        const srcY = Math.min(srcHeight - 1, Math.floor((y * srcHeight) / targetHeight));
        const srcRow = srcY * srcWidth;
        const dstRow = y * targetWidth;
        for (let x = 0; x < targetWidth; x += 1) {
          const srcX = Math.min(srcWidth - 1, Math.floor((x * srcWidth) / targetWidth));
          const value = byteValue(data[(srcRow + srcX) * stride], segment.label);
          const index = dstRow + x;
          if (value > mask[index]) mask[index] = value;
        }
      }
    }
  }

  let keptPixels = 0;
  for (let i = 0; i < pixels; i += 1) {
    if (mask[i] > 0) keptPixels += 1;
  }

  return {
    mask,
    width: targetWidth,
    height: targetHeight,
    keptPixels,
    labels: requestedLabels.filter((label) => present.has(label)),
    requestedLabels,
  };
}

function assertPadding(padding) {
  if (!Number.isInteger(padding)) {
    throw new TypeError('padding must be an integer');
  }
  if (padding < 0) {
    throw new RangeError('padding must not be negative');
  }
  return padding;
}

/**
 * Bounding box of the mask pixels > 0, expanded by `padding` and
 * clamped to the image. Returns { x, y, width, height } or null when
 * the mask is empty.
 */
export function computeMaskBbox(mask, width, height, { padding = DEFAULT_CROP_PADDING } = {}) {
  const pixels = assertDimensions(width, height);
  assertByteData(mask, 'mask');
  if (mask.length !== pixels) {
    throw new TypeError(`mask must have length ${pixels} for ${width}x${height}`);
  }
  assertPadding(padding);

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      if (mask[row + x] > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;

  const x = Math.max(0, minX - padding);
  const y = Math.max(0, minY - padding);
  const right = Math.min(width, maxX + 1 + padding);
  const bottom = Math.min(height, maxY + 1 + padding);
  return { x, y, width: right - x, height: bottom - y };
}

function assertBbox(bbox, width, height) {
  if (!bbox || typeof bbox !== 'object') {
    throw new TypeError('bbox {x,y,width,height} is required');
  }
  for (const key of ['x', 'y', 'width', 'height']) {
    if (!Number.isInteger(bbox[key])) {
      throw new TypeError(`bbox.${key} must be an integer`);
    }
  }
  if (bbox.x < 0 || bbox.y < 0 || bbox.width <= 0 || bbox.height <= 0) {
    throw new RangeError('bbox must start inside the image and have positive size');
  }
  if (bbox.x + bbox.width > width || bbox.y + bbox.height > height) {
    throw new RangeError('bbox must fit inside the image');
  }
  return bbox;
}

/**
 * New RGBA: RGB copied unchanged from the source, alpha =
 * round(originalAlpha * mask / 255). Originally transparent pixels
 * therefore stay transparent whatever the mask says.
 */
export function applyMaskToRgba({ rgba, width, height, mask } = {}) {
  const pixels = assertRgba(rgba, width, height);
  assertByteData(mask, 'mask');
  if (!mask || mask.length !== pixels) {
    throw new TypeError(`mask must have length ${pixels} for ${width}x${height}`);
  }
  const out = new Uint8ClampedArray(pixels * 4);
  for (let i = 0; i < pixels; i += 1) {
    const offset = i * 4;
    out[offset] = rgba[offset];
    out[offset + 1] = rgba[offset + 1];
    out[offset + 2] = rgba[offset + 2];
    out[offset + 3] = Math.round((rgba[offset + 3] * byteValue(mask[i], 'mask')) / 255);
  }
  return out;
}

/** Copy the bbox region of an RGBA buffer into a new buffer. */
export function cropRgba({ rgba, width, height, bbox } = {}) {
  assertRgba(rgba, width, height);
  assertBbox(bbox, width, height);
  const out = new Uint8ClampedArray(bbox.width * bbox.height * 4);
  const rowBytes = bbox.width * 4;
  for (let row = 0; row < bbox.height; row += 1) {
    const srcStart = ((bbox.y + row) * width + bbox.x) * 4;
    out.set(rgba.slice(srcStart, srcStart + rowBytes), row * rowBytes);
  }
  return { data: out, width: bbox.width, height: bbox.height };
}

function visibleAlphaBbox(rgba, width, height, padding) {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      if (rgba[(row + x) * 4 + 3] > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  const x = Math.max(0, minX - padding);
  const y = Math.max(0, minY - padding);
  const right = Math.min(width, maxX + 1 + padding);
  const bottom = Math.min(height, maxY + 1 + padding);
  return { x, y, width: right - x, height: bottom - y };
}

/**
 * Full pure pipeline: merge allowed labels -> apply mask (RGB kept,
 * original alpha preserved) -> crop to the visible bounding box with
 * a small padding.
 *
 * Throws GarmentAiError with code NO_GARMENT_FOUND when the model
 * found no allowed garment (or it is fully transparent in the source);
 * the original image is never returned as a fallback.
 *
 * Returns { rgba, width, height, bbox, labels, keptPixels, mask }
 * where rgba/width/height describe the cropped result and mask is the
 * full-size merged mask.
 */
export function extractGarmentPixels({
  rgba,
  width,
  height,
  segments,
  category,
  padding = DEFAULT_CROP_PADDING,
} = {}) {
  assertCategory(category);
  assertRgba(rgba, width, height);
  assertPadding(padding);

  const merged = mergeSegmentationMasks(segments, category, { width, height });
  if (merged.keptPixels === 0) {
    throw noGarmentError(category);
  }

  const masked = applyMaskToRgba({ rgba, width, height, mask: merged.mask });
  const bbox = visibleAlphaBbox(masked, width, height, padding);
  if (!bbox) {
    throw noGarmentError(category);
  }

  const cropped = cropRgba({ rgba: masked, width, height, bbox });
  return {
    rgba: cropped.data,
    width: cropped.width,
    height: cropped.height,
    bbox,
    labels: merged.labels,
    keptPixels: merged.keptPixels,
    mask: merged.mask,
  };
}
