/**
 * Browser-local AI garment extraction.
 *
 * extractGarment(image, category, { onProgress, signal })
 *   -> Promise<{ dataURL, width, height, pixels }>
 *
 * The photo is downscaled to at most 640px per edge on the main thread
 * and sent as an ArrayBuffer to a Web Worker that runs the pinned
 * @huggingface/transformers image-segmentation model locally (wasm,
 * quantized weights, browser-cached after the first download). No
 * photo is uploaded to any service.
 *
 * Nothing is applied automatically: the caller previews `dataURL`
 * and decides whether to use it. When no garment of the requested
 * category is found the promise rejects with an explicit error
 * (code NO_GARMENT_FOUND) rather than returning the original photo.
 * Aborting `signal` — or the 90 second timeout — terminates the
 * worker, so every call can simply be retried.
 */

import {
  MAX_EDGE,
  MODEL_ID,
  MODEL_REVISION,
  TRANSFORMERS_CDN_URL,
  TRANSFORMERS_VERSION,
  assertCategory,
  computeScaledSize,
} from './garment-ai-core.js?v=20261206b';

export { MODEL_ID, MODEL_REVISION, TRANSFORMERS_CDN_URL, TRANSFORMERS_VERSION };

const TIMEOUT_MS = 90_000;
const MAX_DATA_URL_LENGTH = 2_000_000;

function makeError(message, code) {
  const error = new Error(message);
  if (code) error.code = code;
  return error;
}

function abortError(signal) {
  const reason = signal ? signal.reason : undefined;
  if (reason !== undefined && reason !== null) {
    if (reason instanceof Error) return reason;
    // Browsers use a DOMException (not an Error) as the abort reason.
    const error = makeError(
      reason.message ? String(reason.message) : '已取消 AI 衣物分割',
      'ABORTED'
    );
    error.name = reason.name ? String(reason.name) : 'AbortError';
    return error;
  }
  const error = makeError('已取消 AI 衣物分割', 'ABORTED');
  error.name = 'AbortError';
  return error;
}

function timeoutError() {
  return makeError(
    'AI 衣物分割逾時（90 秒）。模型可能仍在下載或處理中，請檢查網路後再試一次；照片不會上傳到雲端。',
    'GARMENT_AI_TIMEOUT'
  );
}

function isAbortSignalLike(signal) {
  return (
    !!signal &&
    typeof signal === 'object' &&
    typeof signal.addEventListener === 'function' &&
    typeof signal.removeEventListener === 'function'
  );
}

function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    let done = false;
    try {
      canvas.toBlob((blob) => {
        if (done) return;
        done = true;
        if (blob) resolve(blob);
        else reject(makeError('無法將照片轉換為 PNG，請換一張照片再試。', 'IMAGE_ENCODE_FAILED'));
      }, 'image/png');
    } catch (error) {
      reject(error);
    }
  });
}

function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () =>
      reject(makeError('無法讀取分割結果，請再試一次。', 'GARMENT_AI_FAILED'));
    reader.readAsDataURL(blob);
  });
}

async function scaledCanvasToPngBuffer(image, srcWidth, srcHeight) {
  const { width, height } = computeScaledSize(srcWidth, srcHeight, MAX_EDGE);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) throw makeError('無法建立畫布處理照片。', 'IMAGE_ENCODE_FAILED');
  ctx.drawImage(image, 0, 0, width, height);
  let blob;
  try {
    blob = await canvasToBlob(canvas);
  } catch (error) {
    if (error && error.name === 'SecurityError') {
      throw makeError(
        '無法讀取這張照片（可能是跨域 CORS 限制）。請改用本機照片或允許跨域載入的圖片再試。',
        'IMAGE_NOT_READABLE'
      );
    }
    throw error;
  }
  return { buffer: await blob.arrayBuffer(), width, height };
}

/**
 * Encode the cropped RGBA result as a transparent PNG data URL,
 * shrinking (still within 640px) if needed to stay below 2M chars.
 */
async function rgbaToPngDataURL(rgbaBuffer, width, height, throwIfAborted) {
  let canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) throw makeError('無法建立畫布輸出分割結果。', 'GARMENT_AI_FAILED');
  ctx.putImageData(
    new ImageData(new Uint8ClampedArray(rgbaBuffer), width, height),
    0,
    0
  );

  for (let attempt = 0; attempt < 10; attempt += 1) {
    throwIfAborted();
    const blob = await canvasToBlob(canvas);
    const dataURL = await blobToDataURL(blob);
    if (dataURL.length < MAX_DATA_URL_LENGTH) {
      return { dataURL, width: canvas.width, height: canvas.height };
    }
    if (canvas.width <= 2 || canvas.height <= 2) break;
    const nextWidth = Math.max(1, Math.floor(canvas.width * 0.8));
    const nextHeight = Math.max(1, Math.floor(canvas.height * 0.8));
    const smaller = document.createElement('canvas');
    smaller.width = nextWidth;
    smaller.height = nextHeight;
    const smallerCtx = smaller.getContext('2d', { alpha: true });
    if (!smallerCtx) break;
    smallerCtx.drawImage(canvas, 0, 0, nextWidth, nextHeight);
    canvas = smaller;
  }
  throw makeError(
    '分割結果圖檔過大（超過 2 MB），請換一張較簡單的照片再試。',
    'GARMENT_AI_FAILED'
  );
}

/**
 * Extract one garment category from a loaded image, locally with AI
 * semantic segmentation. See module docstring for the contract.
 *
 * @param {HTMLImageElement} image already-loaded image (must be
 *   drawable without tainting a canvas, i.e. same-origin or CORS-ok)
 * @param {'tops'|'bottoms'|'outerwear'|'shoes'|'accessories'} category
 * @param {{ onProgress?: (message: string) => void, signal?: AbortSignal }} [options]
 * @returns {Promise<{ dataURL: string, width: number, height: number, pixels: number }>}
 */
export async function extractGarment(image, category, { onProgress, signal, photoType } = {}) {
  assertCategory(category);
  if(photoType!==undefined&&!['product','person'].includes(photoType))throw new TypeError('請選擇單品照或真人照');
  const productPhoto=photoType==='product';
  if (signal && signal.aborted) throw abortError(signal);

  const srcWidth =
    (image && (image.naturalWidth || image.videoWidth || image.width)) || 0;
  const srcHeight =
    (image && (image.naturalHeight || image.videoHeight || image.height)) || 0;
  if (!image || !(srcWidth > 0) || !(srcHeight > 0)) {
    throw new TypeError('圖片尚未載入完成或尺寸無效，無法進行 AI 分割');
  }
  if (image.complete === false) {
    throw new TypeError('圖片尚未載入完成，無法進行 AI 分割');
  }

  const notify = (message) => {
    if (typeof onProgress !== 'function') return;
    try {
      onProgress(String(message));
    } catch {
      // A broken progress UI must not fail the extraction itself.
    }
  };
  const throwIfAborted = () => {
    if (signal && signal.aborted) throw abortError(signal);
  };

  return await new Promise((resolve, reject) => {
    let worker = null;
    let settled = false;
    let timer = null;

    const cleanup = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      if (isAbortSignalLike(signal)) {
        signal.removeEventListener('abort', onAbort);
      }
    };
    const terminateWorker = () => {
      if (worker) {
        try {
          worker.terminate();
        } catch {
          // Already gone.
        }
        worker = null;
      }
    };
    const fail = (error) => {
      if (settled) return;
      settled = true;
      cleanup();
      terminateWorker();
      reject(error);
    };
    const succeed = (value) => {
      if (settled) return;
      settled = true;
      cleanup();
      terminateWorker();
      resolve(value);
    };
    const onAbort = () => fail(abortError(signal));

    if (isAbortSignalLike(signal)) {
      signal.addEventListener('abort', onAbort);
    }
    timer = setTimeout(() => fail(timeoutError()), TIMEOUT_MS);

    (async () => {
      try {
        notify('正在準備照片（只在本機縮小處理，照片不會上傳）…');
        const { buffer } = await scaledCanvasToPngBuffer(image, srcWidth, srcHeight);
        throwIfAborted();

        notify(productPhoto?'正在下載／載入單品去背模型（約 44 MB），照片留在瀏覽器內處理…':'正在下載／載入衣物分割模型（約 29 MB），照片留在瀏覽器內處理…');

        worker = new Worker(new URL('./garment-ai.worker.js?v=20261206b', import.meta.url), {
          type: 'module',
        });
        const requestId = 1;

        worker.onmessage = async (event) => {
          if (settled) return;
          const data = event && event.data ? event.data : {};
          if (data.id !== requestId) return;
          try {
            if (data.type === 'progress') {
              if (typeof data.message === 'string' && data.message) notify(data.message);
              return;
            }
            if (data.type === 'error') {
              const code = data.code || 'GARMENT_AI_FAILED';
              const message =
                code === 'NO_GARMENT_FOUND'
                  ? String(data.message || '找不到符合類別的衣物。')
                  : `AI 衣物分割失敗（${String(data.message || '未知錯誤')}）。請檢查網路後再試一次。`;
              const error = makeError(message, code);
              fail(error);
              return;
            }
            if (data.type !== 'result') return;
            throwIfAborted();
            if (!(data.rgba instanceof ArrayBuffer) || !(data.width > 0) || !(data.height > 0)) {
              throw makeError('AI 分割結果不完整，請再試一次。', 'GARMENT_AI_FAILED');
            }
            notify('AI 分割完成，正在產生透明衣物圖…');
            const { dataURL, width, height } = await rgbaToPngDataURL(
              data.rgba,
              data.width,
              data.height,
              throwIfAborted
            );
            notify('AI 分割完成，請先預覽確認，再決定是否套用。');
            succeed({ dataURL, width, height, pixels: Number.isFinite(data.keptPixels)?data.keptPixels:width*height });
          } catch (error) {
            fail(error);
          }
        };
        worker.onerror = (event) => {
          const detail =
            event && event.message ? `（${event.message}）` : '';
          fail(
            makeError(
              `AI 分割無法啟動或已中斷${detail}，請檢查網路後再試一次。`,
              'GARMENT_AI_FAILED'
            )
          );
        };

        worker.postMessage(
          { type: 'extract', id: requestId, category, productPhoto, buffer, mimeType: 'image/png' },
          [buffer]
        );
      } catch (error) {
        fail(error);
      }
    })();
  });
}
