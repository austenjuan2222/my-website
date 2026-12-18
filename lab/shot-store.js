// 截圖工作台：用 IndexedDB 記住上次的圖與標註（只存在這台裝置）
const DB = 'shot-studio', STORE = 'kv', KEY = 'session';

function open() {
  return new Promise((res, rej) => {
    if (!('indexedDB' in self)) { rej(new Error('no idb')); return; }
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((res, rej) => {
      const tx = db.transaction(STORE, mode), req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => res(req?.result);
      tx.onerror = tx.onabort = () => rej(tx.error);
    });
  } finally { db.close(); }
}
export const saveSession = (state) => run('readwrite', (s) => s.put(state, KEY));
export const loadSession = () => run('readonly', (s) => s.get(KEY));
export const clearSession = () => run('readwrite', (s) => s.delete(KEY));
