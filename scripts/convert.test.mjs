import assert from 'node:assert/strict';
import { outputName, pickMime, formatBytes } from '../lab/convert-core.js';

// 輸出檔名：換成新格式的副檔名，沒有副檔名就補上
assert.equal(outputName('a.png', 'image/webp'), 'a.webp');
assert.equal(outputName('photo', 'image/png'), 'photo.png');
assert.equal(outputName('shot.final.jpeg', 'image/jpeg'), 'shot.final.jpg');
assert.equal(outputName('my.photo.png', 'image/webp'), 'my.photo.webp');
assert.equal(outputName('路徑/圖.PNG', 'image/jpeg'), '路徑/圖.jpg');
assert.equal(outputName('.hidden', 'image/png'), '.hidden.png');
assert.equal(outputName('', 'image/png'), 'image.png');

// 瀏覽器實際產出的 mime 與要求一致 → 不 fallback
assert.deepEqual(
  pickMime('image/webp', 'data:image/webp;base64,AAAA'),
  { mime: 'image/webp', fallback: false }
);
// 舊版 Safari 不支援 WebP 輸出，會退回 PNG → 要提示 fallback
assert.deepEqual(
  pickMime('image/webp', 'data:image/png;base64,AAAA'),
  { mime: 'image/png', fallback: true }
);
// 壞掉或空的 dataURL 也要視為 fallback，不能拿來下載空檔
assert.equal(pickMime('image/png', 'junk').fallback, true);
assert.equal(pickMime('image/png', '').fallback, true);
assert.equal(pickMime('image/png', null).fallback, true);
assert.equal(pickMime('image/png', 'data:;base64,AAAA').fallback, true);

// 檔案大小顯示
assert.equal(formatBytes(0), '0 B');
assert.equal(formatBytes(512), '512 B');
assert.equal(formatBytes(1536), '1.5 KB');
assert.equal(formatBytes(2 * 1024 * 1024), '2.0 MB');

console.log('convert: all pass');
