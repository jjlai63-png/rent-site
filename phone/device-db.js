//foxconn+ jason 2026/11/30 data on the device: Android app (Capacitor) or iPhone PWA (IndexedDB)
// "Data on this device" version of the ledger's `window.claude.use('db' | 'downloads')`
// runtime. Same API surface as github-db.js; nothing goes over the network.
//
//   Android app (Capacitor): one JSON file per document in the app's private folder,
//     <Directory.Data>/db/<collection>/<encodeURIComponent(id)>.json
//     First launch fills it from seed-db.json (made by app/build.sh from db/).
//   Browser / iPhone PWA: one IndexedDB record per document ("<collection>/<id>").
//     There is no seed (the public site must not carry tenant data): the first
//     launch asks for a backup file to import.
//
// window.rentApp gives the page backup export / import.
(function () {
  if (window.claude && window.claude.use) return;

  const COLLECTIONS = ['rooms', 'months', 'config'];
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = isObj(b[k]) && isObj(o[k]) ? merge(o[k], b[k]) : b[k]; return o; };
  const clone = v => JSON.parse(JSON.stringify(v));
  const empty = () => { const o = {}; for (const c of COLLECTIONS) o[c] = {}; return o; };

  const CAP = (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform())
    ? (window.Capacitor.Plugins || {}) : null;

  /* ---------- storage: Capacitor files (Android app) ---------- */
  function capStore(FS) {
    const DATA = 'DATA', UTF8 = 'utf8', ROOT = 'db';
    const fileOf = (col, id) => `${ROOT}/${col}/${encodeURIComponent(id)}.json`;
    const readDir = async path => {
      try { return (await FS.readdir({ path, directory: DATA })).files.map(f => (typeof f === 'string' ? f : f.name)); }
      catch (e) { return []; }
    };
    const put = (col, id, doc) => FS.writeFile({ path: fileOf(col, id), directory: DATA, encoding: UTF8, recursive: true, data: JSON.stringify(doc, null, 2) + '\n' });
    return {
      async loadAll() {
        const out = empty();
        for (const col of COLLECTIONS) for (const n of await readDir(`${ROOT}/${col}`)) {
          if (!n.endsWith('.json')) continue;
          try { out[col][decodeURIComponent(n.slice(0, -5))] = JSON.parse((await FS.readFile({ path: `${ROOT}/${col}/${n}`, directory: DATA, encoding: UTF8 })).data); }
          catch (e) { console.warn('skip broken file', col, n); }
        }
        return out;
      },
      put,
      async del(col, id) { try { await FS.deleteFile({ path: fileOf(col, id), directory: DATA }); } catch (e) {} },
      async replaceAll(all, progress) {
        try { await FS.rmdir({ path: ROOT, directory: DATA, recursive: true }); } catch (e) {}
        const jobs = []; for (const col of COLLECTIONS) for (const id of Object.keys(all[col] || {})) jobs.push([col, id]);
        let done = 0;
        for (const [col, id] of jobs) { await put(col, id, all[col][id]); if (progress && ++done % 10 === 0) progress(done, jobs.length); }
      },
    };
  }

  /* ---------- storage: IndexedDB (browser / iPhone PWA) ---------- */
  function idbStore() {
    let openP = null;
    const open = () => openP || (openP = new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error('這個瀏覽器不支援 IndexedDB'));
      const r = indexedDB.open('rent-ledger-device', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('docs');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }));
    const tx = async (mode, fn) => {
      const db = await open();
      return new Promise((res, rej) => {
        const t = db.transaction('docs', mode), s = t.objectStore('docs');
        let out; Promise.resolve(fn(s, v => { out = v; }));
        t.oncomplete = () => res(out);
        t.onerror = t.onabort = () => rej(t.error || new Error('IndexedDB 寫入失敗'));
      });
    };
    const key = (col, id) => col + '/' + id;
    return {
      loadAll: () => tx('readonly', (s, done) => {
        const out = empty();
        const rk = s.getAllKeys(), rv = s.getAll();
        rv.onsuccess = () => {
          rk.result.forEach((k, i) => {
            const at = String(k).indexOf('/'), col = String(k).slice(0, at);
            if (COLLECTIONS.includes(col)) out[col][String(k).slice(at + 1)] = rv.result[i];
          });
          done(out);
        };
      }),
      put: (col, id, doc) => tx('readwrite', s => { s.put(doc, key(col, id)); }),
      del: (col, id) => tx('readwrite', s => { s.delete(key(col, id)); }),
      // One transaction: a failed restore leaves the old data untouched.
      replaceAll: all => tx('readwrite', s => {
        s.clear();
        for (const col of COLLECTIONS) for (const id of Object.keys(all[col] || {})) s.put(all[col][id], key(col, id));
      }),
    };
  }

  const store = CAP ? (CAP.Filesystem ? capStore(CAP.Filesystem) : null) : idbStore();
  const cache = empty();
  const colSubs = {}, docSubs = {};
  const chains = {};
  const sync = t => { const el = document.getElementById('sync'); if (el) el.textContent = t; };
  const count = () => COLLECTIONS.reduce((s, c) => s + Object.keys(cache[c]).length, 0);
  const reload = async () => { const all = await store.loadAll(); for (const c of COLLECTIONS) cache[c] = all[c] || {}; };

  const ready = (async () => {
    if (!store) throw new Error('這個環境沒有 Capacitor Filesystem');
    await reload();
    if (count() === 0 && CAP) {
      // Android app first launch: copy the bundled data in.
      const r = await fetch('seed-db.json', { cache: 'no-store' });
      if (!r.ok) throw new Error('找不到內建資料 seed-db.json');
      await store.replaceAll(await r.json(), (d, n) => sync(`初始化 ${d}/${n}`));
      await reload();
    }
    // Ask the browser not to evict the data (Safari otherwise may, for sites not on the home screen).
    if (!CAP && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  })();

  /* ---------- same API surface the page expects ---------- */
  const colSnap = col => ({ docs: Object.keys(cache[col] || {}).sort().map(id => ({ id, data: () => clone(cache[col][id]) })) });
  const docSnap = (col, id) => { const d = cache[col]?.[id]; return { id, exists: d !== undefined, data: () => (d === undefined ? undefined : clone(d)) }; };
  function emit(col, id) {
    (colSubs[col] || []).forEach(cb => cb(colSnap(col)));
    (docSubs[col + '/' + id] || []).forEach(cb => cb(docSnap(col, id)));
  }
  function emitAll() {
    for (const col of COLLECTIONS) (colSubs[col] || []).forEach(cb => cb(colSnap(col)));
    for (const k of Object.keys(docSubs)) { const at = k.indexOf('/'); (docSubs[k] || []).forEach(cb => cb(docSnap(k.slice(0, at), k.slice(at + 1)))); }
  }
  function subscribe(table, key, cb, fail, snap) {
    (table[key] ||= []).push(cb);
    ready.then(() => cb(snap()), err => fail && fail(err));
    return () => { table[key] = table[key].filter(x => x !== cb); };
  }

  // The document is stored first; the page only sees the change once it is saved.
  function write(col, id, make) {
    const key = col + '/' + id;
    const run = async () => {
      await ready;
      const cur = cache[col]?.[id];
      const next = make(cur === undefined ? undefined : clone(cur));
      if (next === null) await store.del(col, id); else await store.put(col, id, next);
      cache[col] ||= {};
      if (next === null) delete cache[col][id]; else cache[col][id] = next;
      emit(col, id);
    };
    const p = (chains[key] || Promise.resolve()).then(run, run);
    chains[key] = p.catch(() => {});
    return p;
  }

  const db = {
    collection: col => ({ onSnapshot: (cb, fail) => subscribe(colSubs, col, cb, fail, () => colSnap(col)) }),
    doc: path => {
      const at = path.indexOf('/'), col = path.slice(0, at), id = path.slice(at + 1);
      return {
        onSnapshot: (cb, fail) => subscribe(docSubs, path, cb, fail, () => docSnap(col, id)),
        set: data => write(col, id, () => clone(data)),
        update: patch => write(col, id, cur => {
          if (cur === undefined) throw new Error('document not found: ' + path);
          return merge(cur, clone(patch));
        }),
        delete: () => write(col, id, () => null),
      };
    },
  };

  /* ---------- files out ---------- */
  const cancelled = () => { const c = new Error('cancelled'); c.code = 'cancelled'; return c; };
  const MIME = { csv: 'text/csv;charset=utf-8', json: 'application/json', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
  function toBytes(data) {
    if (typeof data === 'string') return new TextEncoder().encode(data);
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    throw new Error('unsupported data');
  }
  function toB64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  async function saveFile(filename, data) {
    if (data instanceof Blob) data = await data.arrayBuffer();
    // CSV gets a BOM so Excel on the PC opens the Chinese text correctly.
    if (typeof data === 'string' && /\.csv$/i.test(filename) && data.charCodeAt(0) !== 0xFEFF) data = '﻿' + data;
    const name = String(filename).replace(/[\\/:*?"<>|]/g, '_');
    const bytes = toBytes(data);

    if (CAP) {   // Android app: cache folder + share sheet
      const w = await CAP.Filesystem.writeFile({ path: 'out/' + name, directory: 'CACHE', recursive: true, data: toB64(bytes) });
      if (!CAP.Share) throw new Error('沒有分享功能');
      try { await CAP.Share.share({ title: name, files: [w.uri], dialogTitle: '儲存或傳送 ' + name }); }
      catch (e) { if (/cancel/i.test(String(e && (e.message || e)))) throw cancelled(); throw e; }
      return;
    }
    const type = MIME[(name.split('.').pop() || '').toLowerCase()] || 'application/octet-stream';
    // iPhone: the share sheet (儲存到檔案 / LINE / AirDrop) is the useful way out of a home-screen app.
    if (navigator.canShare && typeof File === 'function') {
      const file = new File([bytes], name, { type });
      if (navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: name }); return; }
        catch (e) {
          if (e && e.name === 'AbortError') throw cancelled();
          // NotAllowedError (the tap is too long ago) and friends: fall back to a download.
        }
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes], { type })); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  const downloads = { save: ({ filename, data }) => saveFile(filename, data) };

  /* ---------- backup / restore (used by the page's 備份 dialog) ---------- */
  window.rentApp = {
    platform: CAP ? 'android' : 'web',
    stats: () => ({ rooms: Object.keys(cache.rooms).length, months: Object.keys(cache.months).length }),
    isEmpty: () => count() === 0,
    snapshot: async () => { await ready; return clone(cache); },
    async exportBackup() {
      await ready;
      const d = new Date(), p = n => String(n).padStart(2, '0');
      const name = `房租帳本備份-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`;
      await saveFile(name, JSON.stringify({ app: 'rent-ledger', version: 1, savedAt: d.toISOString(), db: clone(cache) }));
    },
    // Accepts this app's backup file, or a plain { rooms, months, config } object.
    async importBackup(text) {
      await ready;
      let j = JSON.parse(text);
      if (j && j.db) j = j.db;
      if (!isObj(j) || !isObj(j.rooms) || !isObj(j.months)) throw new Error('不是帳本備份檔');
      const all = empty(); for (const c of COLLECTIONS) if (isObj(j[c])) all[c] = j[c];
      await store.replaceAll(all, (d, n) => sync(`還原中 ${d}/${n}`));
      await reload();
      emitAll();
      sync('已還原');
    },
  };

  window.claude = {
    // 'sample' (meter-photo reading by Claude) only exists on claude.ai; meter-ocr.js covers it.
    use: async name => {
      if (name === 'downloads') return downloads;
      if (name !== 'db') return null;
      try { await ready; } catch (e) { window.rentApp.lastError = e.message || String(e); return null; }
      return db;
    },
  };
})();
//foxconn- jason 2026/11/30
