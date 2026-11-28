/* Prosta warstwa IndexedDB: stacje, metadane plików, same pliki (Bloby). */
'use strict';
const DB = (() => {
  const NAME = 'gta-radio';
  const VERSION = 1;
  let dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(NAME, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('stations')) db.createObjectStore('stations', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('files')) {
          const f = db.createObjectStore('files', { keyPath: 'id' });
          f.createIndex('stationId', 'stationId');
        }
        if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
      };
      req.onsuccess = () => {
        const db = req.result;
        // iOS potrafi zamknąć połączenie w tle – wtedy otwieramy ponownie.
        db.onclose = () => { dbPromise = null; };
        db.onversionchange = () => { db.close(); dbPromise = null; };
        resolve(db);
      };
      req.onerror = () => { dbPromise = null; reject(req.error); };
      req.onblocked = () => console.warn('IndexedDB zablokowana przez inną kartę');
    });
    return dbPromise;
  }

  /** Uruchamia transakcję; `fn(stores)` wykonuje zapytania synchronicznie. */
  async function run(storeNames, mode, fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeNames, mode);
      const stores = {};
      for (const n of [].concat(storeNames)) stores[n] = tx.objectStore(n);
      let result;
      const r = fn(stores);
      if (r && 'onsuccess' in r) r.onsuccess = () => { result = r.result; };
      else result = r;
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Transakcja przerwana'));
    });
  }

  return {
    open,
    getStations: () => run('stations', 'readonly', s => s.stations.getAll()),
    putStation: st => run('stations', 'readwrite', s => { s.stations.put(st); }),
    putStations: list => run('stations', 'readwrite', s => { list.forEach(st => s.stations.put(st)); }),
    getFiles: () => run('files', 'readonly', s => s.files.getAll()),
    putFileMeta: meta => run('files', 'readwrite', s => { s.files.put(meta); }),
    addFile: (meta, blob) => run(['files', 'blobs'], 'readwrite', s => {
      s.blobs.put({ id: meta.id, blob });
      s.files.put(meta);
    }),
    getBlob: async id => {
      const rec = await run('blobs', 'readonly', s => s.blobs.get(id));
      return rec ? rec.blob : null;
    },
    deleteFiles: ids => run(['files', 'blobs'], 'readwrite', s => {
      ids.forEach(id => { s.files.delete(id); s.blobs.delete(id); });
    }),
    deleteStation: (stationId, fileIds) => run(['stations', 'files', 'blobs'], 'readwrite', s => {
      s.stations.delete(stationId);
      fileIds.forEach(id => { s.files.delete(id); s.blobs.delete(id); });
    }),
    getMeta: async key => {
      const rec = await run('meta', 'readonly', s => s.meta.get(key));
      return rec ? rec.value : undefined;
    },
    setMeta: (key, value) => run('meta', 'readwrite', s => { s.meta.put({ key, value }); })
  };
})();
