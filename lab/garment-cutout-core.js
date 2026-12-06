/**
 * Pure pixel operations for garment background removal.
 *
 * No DOM, model, network or dependency. A mask is a Uint8Array of
 * alpha multipliers (0..255), one per pixel. Applying a mask never
 * changes RGB; output alpha is originalAlpha * mask / 255 (rounded).
 * Restoring a pixel sets its multiplier to 255, so an originally
 * transparent pixel still stays transparent after applyMask().
 */

export const MAX_PIXELS = 800 * 800;

function assertDimensions(width, height) {
  if (!Number.isInteger(width) || !Number.isInteger(height)) {
    throw new TypeError('width and height must be integers');
  }
  if (width <= 0 || height <= 0) {
    throw new RangeError('width and height must be positive');
  }
  const pixels = width * height;
  if (pixels > MAX_PIXELS) {
    throw new RangeError(
      `image is too large: ${width}x${height} exceeds ${MAX_PIXELS} pixels`
    );
  }
  return pixels;
}

function assertByteArray(data, expectedLength, name) {
  if (
    !ArrayBuffer.isView(data) ||
    data instanceof DataView ||
    data.BYTES_PER_ELEMENT !== 1 ||
    data.length !== expectedLength
  ) {
    throw new TypeError(
      `${name} must be a byte typed array of length ${expectedLength}`
    );
  }
}

function assertMask(mask, width, height) {
  const pixels = assertDimensions(width, height);
  assertByteArray(mask, pixels, 'mask');
  return pixels;
}

function assertRgba(rgba, width, height, name = 'rgba') {
  const pixels = assertDimensions(width, height);
  assertByteArray(rgba, pixels * 4, name);
  return pixels;
}

function assertTolerance(tolerance) {
  if (typeof tolerance !== 'number' || !Number.isFinite(tolerance)) {
    throw new TypeError('tolerance must be a finite number');
  }
  if (tolerance < 0 || tolerance > 255) {
    throw new RangeError('tolerance must be between 0 and 255');
  }
  return tolerance;
}

function assertTarget(target) {
  if (!target || typeof target !== 'object') {
    throw new TypeError('target color {r,g,b} is required');
  }
  for (const key of ['r', 'g', 'b']) {
    const value = target[key];
    if (!Number.isInteger(value)) {
      throw new TypeError(`target.${key} must be an integer`);
    }
    if (value < 0 || value > 255) {
      throw new RangeError(`target.${key} must be between 0 and 255`);
    }
  }
  return target;
}

function assertPoint(x, y, xName = 'x', yName = 'y') {
  if (
    typeof x !== 'number' ||
    typeof y !== 'number' ||
    !Number.isFinite(x) ||
    !Number.isFinite(y)
  ) {
    throw new TypeError(`${xName} and ${yName} must be finite numbers`);
  }
}

function assertRadius(radius) {
  if (typeof radius !== 'number' || !Number.isFinite(radius)) {
    throw new TypeError('radius must be a finite number');
  }
  if (radius < 0) {
    throw new RangeError('radius must not be negative');
  }
}

function assertMaskValue(value) {
  if (!Number.isInteger(value)) {
    throw new TypeError('value must be an integer between 0 and 255');
  }
  if (value < 0 || value > 255) {
    throw new RangeError('value must be between 0 and 255');
  }
}

/** Create a mask filled with `fill` (255 = fully keep original alpha). */
export function createMask(width, height, fill = 255) {
  const pixels = assertDimensions(width, height);
  assertMaskValue(fill);
  return new Uint8Array(pixels).fill(fill);
}

/** Copy a mask (used for the single-step undo slot in the UI). */
export function cloneMask(mask, width, height) {
  assertMask(mask, width, height);
  return new Uint8Array(mask);
}

/** Extract the alpha channel of an RGBA buffer as a plain mask. */
export function extractAlphaMask(rgba, width, height) {
  const pixels = assertRgba(rgba, width, height);
  const mask = new Uint8Array(pixels);
  for (let i = 0; i < pixels; i += 1) {
    mask[i] = rgba[i * 4 + 3];
  }
  return mask;
}

/**
 * Derive a multiplier mask from an already-cut-out image so that
 * applyMask(original, mask) reproduces the cut-out alpha, while a
 * later restore (value 255) returns the pixel to its original alpha.
 * Originally transparent pixels always get multiplier 0 in the sense
 * that applyMask-out is 0 regardless; we store 0 for them.
 */
export function maskFromCutoutAlpha({
  originalRgba,
  cutoutRgba,
  width,
  height,
} = {}) {
  const pixels = assertRgba(originalRgba, width, height, 'originalRgba');
  assertRgba(cutoutRgba, width, height, 'cutoutRgba');
  const mask = new Uint8Array(pixels);
  for (let i = 0; i < pixels; i += 1) {
    const originalAlpha = originalRgba[i * 4 + 3];
    if (originalAlpha === 0) {
      mask[i] = 0;
      continue;
    }
    const cutoutAlpha = cutoutRgba[i * 4 + 3];
    if (cutoutAlpha >= originalAlpha) {
      mask[i] = 255;
    } else {
      mask[i] = Math.round((cutoutAlpha * 255) / originalAlpha);
    }
  }
  return mask;
}

/**
 * Remove only the background-colour pixels that are 4-connected to
 * the image border. Interior pixels of a similar colour (e.g. a
 * white garment area enclosed by a darker outline) are not reached
 * and therefore stay. Iterative stack: no recursion, bounded memory.
 *
 * Colour closeness is Chebyshev distance: max(|dr|,|dg|,|db|) <= tolerance.
 * Mutates `mask` (reached pixels become 0).
 * Returns the number of pixels whose mask changed to 0.
 */
export function removeConnectedBackground({
  rgba,
  width,
  height,
  mask,
  target,
  tolerance = 32,
} = {}) {
  const pixels = assertRgba(rgba, width, height);
  assertMask(mask, width, height);
  assertTarget(target);
  assertTolerance(tolerance);

  const visited = new Uint8Array(pixels);
  const stack = new Int32Array(pixels);
  let top = 0;
  let removed = 0;

  const matches = (index) => {
    const offset = index * 4;
    if (rgba[offset + 3] === 0) return true;
    return (
      Math.max(
        Math.abs(rgba[offset] - target.r),
        Math.abs(rgba[offset + 1] - target.g),
        Math.abs(rgba[offset + 2] - target.b)
      ) <= tolerance
    );
  };

  const push = (index) => {
    if (!visited[index] && matches(index)) {
      visited[index] = 1;
      stack[top] = index;
      top += 1;
    }
  };

  for (let x = 0; x < width; x += 1) {
    push(x); // top row
    push((height - 1) * width + x); // bottom row
  }
  for (let y = 0; y < height; y += 1) {
    push(y * width); // left column
    push(y * width + (width - 1)); // right column
  }

  while (top > 0) {
    top -= 1;
    const index = stack[top];
    if (mask[index] !== 0) {
      mask[index] = 0;
      removed += 1;
    }
    const x = index % width;
    const y = Math.floor(index / width);
    if (x > 0) push(index - 1);
    if (x < width - 1) push(index + 1);
    if (y > 0) push(index - width);
    if (y < height - 1) push(index + width);
  }

  return removed;
}

function paintCircleUnchecked(mask, width, height, x, y, radius, value) {
  let changed = 0;
  const radiusSquared = radius * radius;
  const x0 = Math.max(0, Math.floor(x - radius));
  const x1 = Math.min(width - 1, Math.ceil(x + radius));
  const y0 = Math.max(0, Math.floor(y - radius));
  const y1 = Math.min(height - 1, Math.ceil(y + radius));
  for (let cy = y0; cy <= y1; cy += 1) {
    for (let cx = x0; cx <= x1; cx += 1) {
      const dx = cx - x;
      const dy = cy - y;
      if (dx * dx + dy * dy <= radiusSquared + 1e-9) {
        const index = cy * width + cx;
        if (mask[index] !== value) {
          mask[index] = value;
          changed += 1;
        }
      }
    }
  }
  return changed;
}

/**
 * Paint a filled circle into the mask. value 0 erases, 255 restores
 * to the original alpha. Coordinates may be fractional and may lie
 * outside the image (the circle is simply clipped).
 * Returns the number of pixels whose mask value changed.
 */
export function paintCircleMask({
  mask,
  width,
  height,
  x,
  y,
  radius,
  value,
} = {}) {
  assertMask(mask, width, height);
  assertPoint(x, y);
  assertRadius(radius);
  assertMaskValue(value);
  return paintCircleUnchecked(mask, width, height, x, y, radius, value);
}

/**
 * Paint a continuous brush stroke: circles interpolated along the
 * segment (x0,y0)->(x1,y1) so fast pointer moves leave no gaps.
 * Returns the number of pixels whose mask value changed.
 */
export function paintSegmentMask({
  mask,
  width,
  height,
  x0,
  y0,
  x1,
  y1,
  radius,
  value,
} = {}) {
  assertMask(mask, width, height);
  assertPoint(x0, y0, 'x0', 'y0');
  assertPoint(x1, y1, 'x1', 'y1');
  assertRadius(radius);
  assertMaskValue(value);

  const distance = Math.hypot(x1 - x0, y1 - y0);
  if (!Number.isFinite(distance)) throw new RangeError('brush segment is too long');
  if (distance === 0) {
    return paintCircleUnchecked(mask, width, height, x0, y0, radius, value);
  }
  const step = radius > 0 ? Math.max(0.5, radius * 0.5) : 1;
  const steps = Math.max(1, Math.ceil(distance / step));
  let changed = 0;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    changed += paintCircleUnchecked(
      mask,
      width,
      height,
      x0 + (x1 - x0) * t,
      y0 + (y1 - y0) * t,
      radius,
      value
    );
  }
  return changed;
}

/**
 * Return a NEW RGBA buffer: RGB copied unchanged from the source,
 * alpha = round(originalAlpha * mask / 255). Originally transparent
 * pixels therefore stay transparent whatever the mask says.
 */
export function applyMask({ rgba, width, height, mask } = {}) {
  const pixels = assertRgba(rgba, width, height);
  assertMask(mask, width, height);
  const out = new Uint8ClampedArray(pixels * 4);
  for (let i = 0; i < pixels; i += 1) {
    const offset = i * 4;
    out[offset] = rgba[offset];
    out[offset + 1] = rgba[offset + 1];
    out[offset + 2] = rgba[offset + 2];
    out[offset + 3] = Math.round((rgba[offset + 3] * mask[i]) / 255);
  }
  return out;
}
