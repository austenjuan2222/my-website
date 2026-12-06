/**
 * Local AI garment segmentation worker.
 *
 * Runs entirely in the browser: the (already downscaled) photo arrives
 * as an ArrayBuffer, the pinned quantized Segformer clothing model is
 * downloaded once from Hugging Face and cached by the browser, and
 * inference happens on wasm in this worker. The photo itself is never
 * uploaded anywhere.
 *
 * Protocol (the worker is created per request by garment-ai.js, so a
 * single `extract` message is expected):
 *   in:  { type: 'extract', id, category, buffer: ArrayBuffer, mimeType }
 *   out: { type: 'progress', id, message }
 *        { type: 'result', id, rgba: ArrayBuffer, width, height, bbox,
 *          labels, keptPixels }   (rgba transferred)
 *        { type: 'error', id, message, code }
 */

import {
  MODEL_ID,
  MODEL_REVISION,
  TRANSFORMERS_CDN_URL,
  extractGarmentPixels,
  computeMaskBbox,
  cropRgba,
} from './garment-ai-core.js?v=20261206b';
import {cleanFootwearMatte} from './garment-mask-cleanup.js?v=20261206b';

let segmenterPromise = null;
let RawImageCtor = null;
let lastDownloadPct = -1;

function postProgress(id, message) {
  self.postMessage({ type: 'progress', id, message });
}

function downloadProgress(info) {
  if (!info || info.status !== 'progress') return;
  if(typeof info.file==='string'&&!/\.onnx($|\?)/.test(info.file))return;
  if (typeof info.progress !== 'number') return;
  const pct = Math.floor(info.progress);
  if (pct === lastDownloadPct) return;
  lastDownloadPct = pct;
  return pct;
}

async function loadSegmenter(id) {
  if (!segmenterPromise) {
    segmenterPromise = (async () => {
      postProgress(
        id,
        '首次使用需下載 AI 模型（約 29 MB），之後會使用瀏覽器快取；照片不會上傳到雲端…'
      );
      const transformers = await import(TRANSFORMERS_CDN_URL);
      const { pipeline, env, RawImage } = transformers;
      RawImageCtor = RawImage;
      env.allowLocalModels = false;
      try {
        env.backends.onnx.wasm.numThreads = 1;
      } catch {
        // Single-threaded wasm is a preference, not a hard requirement.
      }
      const segmenter = await pipeline('image-segmentation', MODEL_ID, {
        dtype: 'q8',
        device: 'wasm',
        revision: MODEL_REVISION,
        progress_callback: (info) => {
          const pct = downloadProgress(info);
          if (pct !== undefined) {
            postProgress(id, `正在下載 AI 模型… ${pct}%（約 29 MB，只需第一次）`);
          }
        },
      });
      lastDownloadPct = -1;
      postProgress(id, 'AI 模型載入完成，正在本機分割衣物…');
      return segmenter;
    })();
    segmenterPromise.catch(() => {
      segmenterPromise = null;
      RawImageCtor = null;
      lastDownloadPct = -1;
    });
  }
  return segmenterPromise;
}

async function decodeRgba(blob) {
  const bitmap = await createImageBitmap(blob);
  try {
    const width = bitmap.width;
    const height = bitmap.height;
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('無法建立畫布解碼照片');
    ctx.drawImage(bitmap, 0, 0);
    const imageData = ctx.getImageData(0, 0, width, height);
    return { rgba: new Uint8ClampedArray(imageData.data), width, height };
  } finally {
    if (typeof bitmap.close === 'function') bitmap.close();
  }
}

self.onmessage = async (event) => {
  const data = event && event.data ? event.data : {};
  const { id, category, buffer, mimeType } = data;
  try {
    if (data.type !== 'extract') {
      throw new TypeError(`不支援的 worker 訊息：${String(data.type)}`);
    }
    if (!(buffer instanceof ArrayBuffer)) {
      throw new TypeError('缺少照片資料（ArrayBuffer）');
    }

    postProgress(id, '照片只會在本機處理，正在準備 AI 分割…');
    if(data.productPhoto){
      postProgress(id,'正在載入單品前景去背模型（約 44 MB），首次下載後會快取…');
      const {pipeline,env,RawImage}=await import(TRANSFORMERS_CDN_URL);
      env.allowLocalModels=false;env.backends.onnx.wasm.numThreads=1;
      const foreground=await pipeline('background-removal','onnx-community/ISNet-ONNX',{dtype:'q8',device:'wasm',revision:'3fe6e3db3e32c69aadde61fe388ddb1a0574440c',progress_callback:info=>{const pct=downloadProgress(info);if(pct!==undefined)postProgress(id,`正在下載單品模型… ${pct}%`);}});
      postProgress(id,'正在本機擷取單品輪廓…');
      const blob=new Blob([buffer],{type:mimeType||'image/png'}),raw=await RawImage.fromBlob(blob);
      const output=await foreground(raw),result=Array.isArray(output)?output[0]:output;
      const {rgba,width,height}=await decodeRgba(blob);let mask=new Uint8Array(width*height);
      if(result.width!==width||result.height!==height||result.channels!==4)throw Error('去背模型輸出尺寸不符');
      let keptPixels=0;
      for(let i=0;i<mask.length;i++)mask[i]=result.data[i*4+3];
      if(category==='shoes')mask=cleanFootwearMatte(mask,width,height);
      for(let i=0;i<mask.length;i++){if(mask[i]<32)mask[i]=0;rgba[i*4+3]=Math.round(rgba[i*4+3]*mask[i]/255);if(mask[i])keptPixels++;}
      if(keptPixels<16)throw Error('沒有找到清楚的單品輪廓，請換一張商品照');
      const bbox=computeMaskBbox(mask,width,height),cropped=cropRgba({rgba,width,height,bbox});
      self.postMessage({type:'result',id,rgba:cropped.data.buffer,width:cropped.width,height:cropped.height,bbox,keptPixels},[cropped.data.buffer]);return;
    }
    const segmenter = await loadSegmenter(id);
    if (!RawImageCtor || typeof RawImageCtor.fromBlob !== 'function') {
      throw new Error('AI 函式庫缺少 RawImage.fromBlob，無法讀取照片');
    }

    const blob = new Blob([buffer], { type: mimeType || 'image/png' });
    const rawImage = await RawImageCtor.fromBlob(blob);
    const segments = await segmenter(rawImage);

    const { rgba, width, height } = await decodeRgba(blob);
    const result = extractGarmentPixels({ rgba, width, height, segments, category });

    const outBuffer = result.rgba.buffer;
    self.postMessage(
      {
        type: 'result',
        id,
        rgba: outBuffer,
        width: result.width,
        height: result.height,
        bbox: result.bbox,
        labels: result.labels,
        keptPixels: result.keptPixels,
      },
      [outBuffer]
    );
  } catch (error) {
    self.postMessage({
      type: 'error',
      id,
      message:
        error && error.message ? String(error.message) : 'AI 衣物分割失敗，請再試一次。',
      code: error && error.code ? String(error.code) : 'GARMENT_AI_FAILED',
    });
  }
};
