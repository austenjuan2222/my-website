/**
 * Garment cutout dialog: local pixel editing only.
 *
 * No AI, model, network upload or automatic person/garment segmentation.
 * The tool removes only colours connected to the image border (plus
 * manual erase/restore brushes), so similarly coloured garment areas
 * enclosed by other colours are kept.
 *
 * API:
 *   openGarmentCutout({ image, cutout, onApply })
 *   - image:  loaded, CORS-drawable HTMLImageElement (the original)
 *   - cutout: existing transparent PNG/WebP data URL, or null
 *   - onApply(dataUrl | null): called only after the user presses
 *     "套用" and export succeeds; null means "back to the original"
 *     (used after 重設原圖). The returned promise resolves once the
 *     dialog is open.
 */

import {
  MAX_PIXELS,
  applyMask,
  cloneMask,
  createMask,
  maskFromCutoutAlpha,
  paintSegmentMask,
  removeConnectedBackground,
} from './garment-cutout-core.js?v=20261206a';

const MAX_EDGE = 800;
const MAX_DATA_URL_LENGTH = 2_000_000;
const DEFAULT_TOLERANCE = 16;
const DEFAULT_BRUSH_SIZE = 24;

let dialogCounter = 0;
let garmentDialogOpen = false;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function toHex(r, g, b) {
  const part = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`.toUpperCase();
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('圖片載入失敗'));
    img.src = src;
  });
}

function ensureStylesheet() {
  try {
    if (document.querySelector('link[data-garment-cutout-css]')) return;
    if (document.querySelector('link[href*="/garment-cutout.css"]')) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.dataset.garmentCutoutCss = '';
    link.href = new URL('./garment-cutout.css', import.meta.url).href;
    (document.head || document.body).appendChild(link);
  } catch {
    // The host page (fitting.html) normally supplies the CSS itself.
  }
}

export async function openGarmentCutout({ image, cutout = null, onApply } = {}) {
  if (typeof document === 'undefined') {
    throw new TypeError('openGarmentCutout must run in a browser');
  }
  if (!image || typeof image !== 'object') {
    throw new TypeError('image must be a loaded HTMLImageElement');
  }
  if (typeof onApply !== 'function') {
    throw new TypeError('onApply must be a function');
  }
  if (cutout !== null && cutout !== undefined && typeof cutout !== 'string') {
    throw new TypeError('cutout must be a data URL string or null');
  }
  if (garmentDialogOpen) {
    throw new Error('衣服去背對話框已開啟');
  }

  let cleanupDialog = null;
  garmentDialogOpen = true;

  try {
    const uid = (dialogCounter += 1);
    const titleId = `gc-title-${uid}`;
    const subtitleId = `gc-subtitle-${uid}`;
    const hintId = `gc-hint-${uid}`;
    const brushId = `gc-brush-${uid}`;
    const toleranceId = `gc-tolerance-${uid}`;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const naturalWidth = Math.trunc(Number(image.naturalWidth || image.width || 0));
    const naturalHeight = Math.trunc(Number(image.naturalHeight || image.height || 0));
    let fatalError = '';
    let width = 1;
    let height = 1;
    if (!(naturalWidth > 0) || !(naturalHeight > 0)) {
      fatalError = '圖片無法讀取（尺寸為 0），無法套用。';
    } else {
      const scale = Math.min(1, MAX_EDGE / Math.max(naturalWidth, naturalHeight));
      width = Math.max(1, Math.round(naturalWidth * scale));
      height = Math.max(1, Math.round(naturalHeight * scale));
      if (width * height > MAX_PIXELS) {
        fatalError = '圖片尺寸超過處理上限，無法套用。';
      }
    }

    const el = (tag, className, text) => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const makeButton = (text, className = 'gc-btn') => {
      const button = el('button', className, text);
      button.type = 'button';
      return button;
    };

    // ---- Dialog DOM -------------------------------------------------
    const dialog = el('dialog', 'gc-dialog');
    dialog.setAttribute('aria-labelledby', titleId);
    dialog.setAttribute('aria-describedby', subtitleId);

    const inner = el('div', 'gc-inner');

    const header = el('header', 'gc-header');
    const headerText = el('div');
    const title = el('h2', 'gc-title', '衣服去背／修邊');
    title.id = titleId;
    const subtitle = el(
      'p',
      'gc-subtitle',
      '只移除與圖片四邊連通的接近背景色，衣服內部的相近色會保留；再用擦除／還原筆刷修邊。本工具以本機像素處理，不會自動辨識人物或衣服。'
    );
    subtitle.id = subtitleId;
    headerText.append(title, subtitle);
    const closeButton = makeButton('×', 'gc-close');
    closeButton.setAttribute('aria-label', '關閉（不套用）');
    header.append(headerText, closeButton);

    const preview = el('div', 'gc-preview');
    const canvas = el('canvas', 'gc-canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.style.setProperty('--gc-aspect', String(width / height));
    canvas.tabIndex = 0;
    canvas.style.touchAction = 'none';
    canvas.setAttribute(
      'aria-label',
      '衣服預覽畫布。滑鼠或觸控拖曳可擦除或還原修邊；鍵盤可用方向鍵移動筆刷，Shift 加方向鍵繪製，E、R、I 切換擦除、還原、取色工具。'
    );
    canvas.setAttribute('aria-describedby', hintId);
    preview.append(canvas);

    const hint = el(
      'p',
      'gc-hint',
      '「取背景色」模式：點畫布取原圖顏色。方向鍵移動筆刷，Shift+方向鍵繪製，E／R／I 切換擦除／還原／取色。'
    );
    hint.id = hintId;

    const toolRow = el('div', 'gc-toolbar');
    const pickButton = makeButton('取背景色');
    const eraseButton = makeButton('擦除');
    const restoreButton = makeButton('還原');
    for (const button of [pickButton, eraseButton, restoreButton]) {
      button.setAttribute('aria-pressed', 'false');
    }
    const brushControl = el('div', 'gc-control');
    const brushLabel = el('label', undefined, '筆刷大小');
    brushLabel.htmlFor = brushId;
    const brushInput = el('input');
    brushInput.id = brushId;
    brushInput.type = 'range';
    brushInput.min = '1';
    brushInput.max = '80';
    brushInput.step = '1';
    brushInput.value = String(DEFAULT_BRUSH_SIZE);
    const brushOutput = el('output', undefined, brushInput.value);
    brushOutput.htmlFor = brushId;
    brushControl.append(brushLabel, brushInput, brushOutput);
    toolRow.append(pickButton, eraseButton, restoreButton, brushControl);

    const pickedRow = el('div', 'gc-picked');
    const pickedLabel = el('span', undefined, '背景色');
    const swatch = el('span', 'gc-swatch');
    swatch.setAttribute('aria-hidden', 'true');
    const pickedText = el('span', undefined, '尚未取色');
    pickedRow.append(pickedLabel, swatch, pickedText);

    const toleranceControl = el('div', 'gc-control');
    const toleranceLabel = el('label', undefined, '容差');
    toleranceLabel.htmlFor = toleranceId;
    const toleranceInput = el('input');
    toleranceInput.id = toleranceId;
    toleranceInput.type = 'range';
    toleranceInput.min = '0';
    toleranceInput.max = '255';
    toleranceInput.step = '1';
    toleranceInput.value = String(DEFAULT_TOLERANCE);
    const toleranceOutput = el('output', undefined, toleranceInput.value);
    toleranceOutput.htmlFor = toleranceId;
    toleranceControl.append(toleranceLabel, toleranceInput, toleranceOutput);

    const actionRow = el('div', 'gc-toolbar');
    const removeButton = makeButton('移除背景色');
    const undoButton = makeButton('復原一步');
    const resetButton = makeButton('重設原圖');
    undoButton.disabled = true;
    actionRow.append(toleranceControl, removeButton, undoButton, resetButton);

    const status = el('p', 'gc-status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('aria-atomic', 'true');

    const footer = el('footer', 'gc-toolbar gc-footer');
    const cancelButton = makeButton('取消');
    const applyButton = makeButton('套用', 'gc-btn gc-btn-primary');
    footer.append(cancelButton, applyButton);

    inner.append(header, preview, hint, toolRow, pickedRow, actionRow, status, footer);
    dialog.append(inner);
    document.body.append(dialog);

    // ---- State -------------------------------------------------------
    const previewContext = canvas.getContext('2d', { willReadFrequently: true });
    let originalRgba = null;
    let mask = null;
    let targetColor = null;
    let mode = 'erase';
    let resetToOriginal = false;
    let undoMask = null;
    let drawing = false;
    let activePointerId = null;
    let lastPoint = null;
    let keyboardPoint = {
      x: Math.floor((width - 1) / 2),
      y: Math.floor((height - 1) / 2),
    };
    let keyboardVisible = false;
    let keyboardStrokeActive = false;
    let redrawQueued = false;
    let fatal = Boolean(fatalError);
    let modalFallback = false;
    let cleaned = false;

    function setStatus(message, isError = false) {
      status.textContent = message;
      if (isError) status.dataset.error = 'true';
      else delete status.dataset.error;
    }

    function setMode(nextMode) {
      mode = nextMode;
      pickButton.setAttribute('aria-pressed', String(mode === 'pick'));
      eraseButton.setAttribute('aria-pressed', String(mode === 'erase'));
      restoreButton.setAttribute('aria-pressed', String(mode === 'restore'));
      canvas.style.cursor = mode === 'pick' ? 'copy' : 'crosshair';
    }

    function setTargetColor(r, g, b) {
      targetColor = { r, g, b };
      const hex = toHex(r, g, b);
      swatch.style.background = hex;
      pickedText.textContent = hex;
    }

    function redraw() {
      if (fatal || !previewContext || !originalRgba || !mask) return;
      try {
        const rendered = applyMask({ rgba: originalRgba, width, height, mask });
        previewContext.putImageData(new ImageData(rendered, width, height), 0, 0);
        if (keyboardVisible) {
          const radius = Number(brushInput.value) / 2;
          previewContext.save();
          previewContext.beginPath();
          previewContext.arc(keyboardPoint.x, keyboardPoint.y, radius, 0, Math.PI * 2);
          previewContext.strokeStyle = '#ffffff';
          previewContext.lineWidth = 3;
          previewContext.stroke();
          previewContext.strokeStyle = '#0f172a';
          previewContext.lineWidth = 1.5;
          previewContext.stroke();
          previewContext.restore();
        }
      } catch (error) {
        setStatus(`預覽更新失敗：${error?.message || error}`, true);
      }
    }

    function scheduleRedraw() {
      if (redrawQueued) return;
      redrawQueued = true;
      const run = () => {
        redrawQueued = false;
        redraw();
      };
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run);
      else run();
    }

    function rememberUndo() {
      if (fatal || !mask) return;
      undoMask = cloneMask(mask, width, height);
      undoButton.disabled = false;
    }

    function brushRadius() {
      return Number(brushInput.value) / 2;
    }

    function getCanvasPoint(event) {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return { x: 0, y: 0 };
      return {
        x: ((event.clientX - rect.left) * canvas.width) / rect.width,
        y: ((event.clientY - rect.top) * canvas.height) / rect.height,
      };
    }

    function clampPaintPoint(point) {
      const radius = brushRadius();
      return {
        x: clamp(point.x, -radius, width - 1 + radius),
        y: clamp(point.y, -radius, height - 1 + radius),
      };
    }

    function pickAt(point) {
      if (fatal || !originalRgba) return;
      const x = clamp(Math.floor(point.x), 0, width - 1);
      const y = clamp(Math.floor(point.y), 0, height - 1);
      const offset = (y * width + x) * 4;
      setTargetColor(originalRgba[offset], originalRgba[offset + 1], originalRgba[offset + 2]);
      keyboardPoint = { x, y };
      setStatus(`已取背景色 ${toHex(targetColor.r, targetColor.g, targetColor.b)}。`);
    }

    function paintSegment(from, to) {
      if (fatal || !mask || mode === 'pick') return;
      const start = clampPaintPoint(from);
      const end = clampPaintPoint(to);
      const changed = paintSegmentMask({
        mask,
        width,
        height,
        x0: start.x,
        y0: start.y,
        x1: end.x,
        y1: end.y,
        radius: brushRadius(),
        value: mode === 'erase' ? 0 : 255,
      });
      if (changed > 0) resetToOriginal = false;
      scheduleRedraw();
    }

    function onPointerDown(event) {
      if (fatal || !mask) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // Pointer may already be gone; painting still works without capture.
      }
      const point = getCanvasPoint(event);
      keyboardVisible = false;
      if (mode === 'pick') {
        pickAt(point);
        return;
      }
      rememberUndo();
      drawing = true;
      activePointerId = event.pointerId;
      lastPoint = point;
      paintSegment(point, point);
      event.preventDefault();
    }

    function onPointerMove(event) {
      if (!drawing || event.pointerId !== activePointerId) return;
      const point = getCanvasPoint(event);
      paintSegment(lastPoint, point);
      lastPoint = point;
    }

    function endStroke(event) {
      if (event.pointerId !== activePointerId) return;
      drawing = false;
      activePointerId = null;
      lastPoint = null;
      try {
        if (canvas.hasPointerCapture(event.pointerId)) {
          canvas.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Nothing to release.
      }
      redraw();
    }

    function onCanvasKeyDown(event) {
      if (fatal) return;
      const key = event.key.toLowerCase();
      if (key === 'e') {
        setMode('erase');
        return;
      }
      if (key === 'r') {
        setMode('restore');
        return;
      }
      if (key === 'i') {
        setMode('pick');
        return;
      }
      const steps = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      }[event.key];
      if (!steps) return;
      event.preventDefault();
      const stepSize = event.altKey ? 1 : 4;
      const previous = { ...keyboardPoint };
      keyboardPoint = {
        x: clamp(keyboardPoint.x + steps[0] * stepSize, 0, width - 1),
        y: clamp(keyboardPoint.y + steps[1] * stepSize, 0, height - 1),
      };
      keyboardVisible = true;
      if (event.shiftKey) {
        if (mode === 'pick') {
          pickAt(keyboardPoint);
        } else {
          if (!keyboardStrokeActive) {
            rememberUndo();
            keyboardStrokeActive = true;
          }
          paintSegment(previous, keyboardPoint);
        }
      } else {
        keyboardStrokeActive = false;
      }
      scheduleRedraw();
    }

    function onCanvasKeyUp(event) {
      if (event.key === 'Shift') keyboardStrokeActive = false;
    }

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', endStroke);
    canvas.addEventListener('pointercancel', endStroke);
    canvas.addEventListener('keydown', onCanvasKeyDown);
    canvas.addEventListener('keyup', onCanvasKeyUp);

    pickButton.addEventListener('click', () => setMode('pick'));
    eraseButton.addEventListener('click', () => setMode('erase'));
    restoreButton.addEventListener('click', () => setMode('restore'));
    brushInput.addEventListener('input', () => {
      brushOutput.textContent = brushInput.value;
      scheduleRedraw();
    });
    toleranceInput.addEventListener('input', () => {
      toleranceOutput.textContent = toleranceInput.value;
    });

    removeButton.addEventListener('click', () => {
      if (fatal || !mask || !originalRgba) return;
      if (!targetColor) {
        setStatus('尚未取背景色，請先點「取背景色」再點畫布。', true);
        return;
      }
      rememberUndo();
      let removed = 0;
      try {
        removed = removeConnectedBackground({
          rgba: originalRgba,
          width,
          height,
          mask,
          target: targetColor,
          tolerance: Number(toleranceInput.value),
        });
      } catch (error) {
        setStatus(`移除背景色失敗：${error?.message || error}`, true);
        return;
      }
      if (removed > 0) {
        resetToOriginal = false;
        setStatus(`已移除 ${removed} 個與邊緣連通的背景像素。`);
      } else {
        setStatus('沒有移除任何像素：可換個背景色或提高容差後再試。');
      }
      redraw();
    });

    undoButton.addEventListener('click', () => {
      if (fatal || !undoMask) return;
      mask = undoMask;
      undoMask = null;
      undoButton.disabled = true;
      resetToOriginal = false;
      setStatus('已復原一步。');
      redraw();
    });

    resetButton.addEventListener('click', () => {
      if (fatal || !mask) return;
      rememberUndo();
      mask.fill(255);
      resetToOriginal = true;
      applyButton.disabled = false;
      setStatus('已重設為原圖。按「套用」將回到原圖（不再使用去背結果）。');
      redraw();
    });

    function cleanup() {
      if (cleaned) return;
      cleaned = true;
      garmentDialogOpen = false;
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', endStroke);
      canvas.removeEventListener('pointercancel', endStroke);
      canvas.removeEventListener('keydown', onCanvasKeyDown);
      canvas.removeEventListener('keyup', onCanvasKeyUp);
      dialog.remove();
      if (previouslyFocused && document.contains(previouslyFocused)) {
        try {
          previouslyFocused.focus({ preventScroll: true });
        } catch {
          try {
            previouslyFocused.focus();
          } catch {
            // The element may have become unfocusable meanwhile.
          }
        }
      }
    }
    cleanupDialog = cleanup;

    function closeDialog() {
      if (cleaned) return;
      try {
        if (typeof dialog.close === 'function' && dialog.open) {
          dialog.close();
          cleanup();
          return;
        }
      } catch {
        // Fall through to the manual cleanup below.
      }
      dialog.removeAttribute('open');
      cleanup();
    }

    dialog.addEventListener('close', cleanup);
    dialog.addEventListener('cancel', event => {event.preventDefault();closeDialog();});
    dialog.addEventListener('keydown', (event) => {
      if (modalFallback && event.key === 'Escape') {
        event.preventDefault();
        closeDialog();
      }
    });
    cancelButton.addEventListener('click', closeDialog);
    closeButton.addEventListener('click', closeDialog);

    applyButton.addEventListener('click', () => {
      if (fatal || cleaned) return;
      if (resetToOriginal) {
        try {
          onApply(null);
        } catch (error) {
          setStatus(`套用失敗：${error?.message || error}`, true);
          return;
        }
        closeDialog();
        return;
      }
      if (!originalRgba || !mask) {
        setStatus('原圖讀取失敗，無法套用。', true);
        return;
      }
      let dataUrl;
      try {
        const exportCanvas = document.createElement('canvas');
        exportCanvas.width = width;
        exportCanvas.height = height;
        const exportContext = exportCanvas.getContext('2d');
        if (!exportContext) throw new Error('無法建立導出畫布');
        const rendered = applyMask({ rgba: originalRgba, width, height, mask });
        exportContext.putImageData(new ImageData(rendered, width, height), 0, 0);
        dataUrl = exportCanvas.toDataURL('image/png');
        if (!dataUrl.startsWith('data:image/png')) {
          throw new Error('瀏覽器無法導出 PNG');
        }
        if (dataUrl.length >= MAX_DATA_URL_LENGTH) {
          const webpUrl = exportCanvas.toDataURL('image/webp', 0.95);
          if (
            webpUrl.startsWith('data:image/webp') &&
            webpUrl.length < MAX_DATA_URL_LENGTH
          ) {
            dataUrl = webpUrl;
          } else {
            setStatus(
              '導出圖檔過大：即使改用 WebP 仍超過約 2 MB，已拒絕套用，沒有遺失任何資料。請先裁切或縮小圖片後再試。',
              true
            );
            return;
          }
        }
      } catch (error) {
        setStatus(`導出失敗：${error?.message || error}。未套用任何變更。`, true);
        return;
      }
      try {
        onApply(dataUrl);
      } catch (error) {
        setStatus(`套用失敗：${error?.message || error}`, true);
        return;
      }
      closeDialog();
    });

    setMode('erase');

    // ---- Load original (and existing cut-out mask) ------------------
    let statusAfterLoad = '';
    if (!fatal) {
      try {
        const sourceCanvas = document.createElement('canvas');
        sourceCanvas.width = width;
        sourceCanvas.height = height;
        const sourceContext = sourceCanvas.getContext('2d', {
          willReadFrequently: true,
        });
        if (!sourceContext) throw new Error('無法建立畫布');
        sourceContext.drawImage(image, 0, 0, width, height);
        originalRgba = new Uint8ClampedArray(
          sourceContext.getImageData(0, 0, width, height).data
        );
      } catch (error) {
        fatal = true;
        fatalError = `原圖讀取失敗：${error?.message || error}。已停止，未套用任何變更。`;
      }
    }

    if (fatal) {
      for (const control of [
        pickButton,
        eraseButton,
        restoreButton,
        brushInput,
        toleranceInput,
        removeButton,
        undoButton,
        resetButton,
        applyButton,
      ]) {
        control.disabled = true;
      }
      canvas.tabIndex = -1;
      setStatus(fatalError, true);
    } else {
      mask = createMask(width, height, 255);

      // Default background colour: first mostly opaque border pixel.
      const borderStart = (x, y) => y * width + x;
      let defaultIndex = 0;
      outer: for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const onBorder = x === 0 || y === 0 || x === width - 1 || y === height - 1;
          if (onBorder && originalRgba[borderStart(x, y) * 4 + 3] >= 16) {
            defaultIndex = borderStart(x, y);
            break outer;
          }
        }
      }
      const corners=[0,width-1,(height-1)*width,width*height-1]
        .filter(index=>originalRgba[index*4+3]>=16);
      const samples=corners.length?corners:[defaultIndex];
      const median=channel=>samples.map(index=>originalRgba[index*4+channel])
        .sort((a,b)=>a-b)[Math.floor(samples.length/2)];
      setTargetColor(median(0),median(1),median(2));

      if (cutout) {
        try {
          const cutoutImage = await loadImage(cutout);
          const cutoutCanvas = document.createElement('canvas');
          cutoutCanvas.width = width;
          cutoutCanvas.height = height;
          const cutoutContext = cutoutCanvas.getContext('2d', {
            willReadFrequently: true,
          });
          if (!cutoutContext) throw new Error('無法建立畫布');
          cutoutContext.drawImage(cutoutImage, 0, 0, width, height);
          const cutoutRgba = cutoutContext.getImageData(0, 0, width, height).data;
          mask = maskFromCutoutAlpha({
            originalRgba,
            cutoutRgba,
            width,
            height,
          });
          statusAfterLoad = '已載入現有去背結果，可繼續擦除或還原修邊。';
        } catch (error) {
          mask = createMask(width, height, 255);
          applyButton.disabled = true;
          statusAfterLoad = `已去背圖讀取失敗（${error?.message || error}）。請取消保留原搭配，或先按「重設原圖」再編輯；目前無法套用。`;
        }
      } else {
        statusAfterLoad =
          '按「移除背景色」可先移除與四邊連通的背景，再用筆刷修邊；或直接用擦除筆刷。';
      }
      setStatus(statusAfterLoad);
      redraw();
    }

    // ---- Show ---------------------------------------------------------
    ensureStylesheet();
    try {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
        modalFallback = true;
      }
    } catch {
      dialog.setAttribute('open', '');
      modalFallback = true;
    }

    const focusTarget = fatal ? cancelButton : eraseButton;
    try {
      focusTarget.focus({ preventScroll: true });
    } catch {
      focusTarget.focus();
    }
    redraw();
    return;
  } catch (error) {
    if (cleanupDialog) cleanupDialog();
    else garmentDialogOpen = false;
    throw error;
  }
}
