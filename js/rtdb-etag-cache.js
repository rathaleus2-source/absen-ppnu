/**
 * rtdb-etag-cache.js - Helper lintas portal untuk simpanan IndexedDB + penarikan RTDB ber-cap versi (ETag 304 = 0 byte).
 */
(function (rootScope) {
  const DB_NAME = 'ppnu_rtdb_etag_v1';
  const STORE_NAME = 'nodes';
  const DB_VERSION = 1;
  const DEFAULT_TIMEOUT_MS = 15000;

  const memoryCache = new Map();
  const inFlightMap = new Map();
  const stats = {
    hitsMemory: 0,
    hits304: 0,
    fetches200: 0,
    offlineFallbacks: 0,
    coalesced: 0,
  };
  let idbPromise = null;
  let lastServerOffsetMs = null;

  function cleanPath(path) {
    return String(path || '').replace(/^\/+|\/+$/g, '');
  }

  function getDatabaseBaseUrl() {
    const cfg = (typeof window !== 'undefined' && window.PPNUConfig) || (rootScope && rootScope.PPNUConfig) || null;
    const fbCfg = cfg && (cfg.firebaseConfig || cfg.FIREBASE_CONFIG);
    const url = fbCfg && fbCfg.databaseURL;
    return String(url || 'https://absen-4aefe-default-rtdb.asia-southeast1.firebasedatabase.app').replace(/\/+$/, '');
  }

  function openIdb() {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    if (idbPromise) return idbPromise;
    idbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const idb = req.result;
          if (!idb.objectStoreNames.contains(STORE_NAME)) {
            idb.createObjectStore(STORE_NAME, { keyPath: 'key' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
    return idbPromise;
  }

  async function idbGet(key) {
    const idb = await openIdb();
    if (!idb) return null;
    return new Promise((resolve) => {
      try {
        const tx = idb.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  async function idbPut(record) {
    const idb = await openIdb();
    if (!idb) return false;
    return new Promise((resolve) => {
      try {
        const tx = idb.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_) {
        resolve(false);
      }
    });
  }

  async function idbDelete(key) {
    const idb = await openIdb();
    if (!idb) return false;
    return new Promise((resolve) => {
      try {
        const tx = idb.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_) {
        resolve(false);
      }
    });
  }

  async function getCachedEntry(path) {
    const key = cleanPath(path);
    if (!key) return null;
    if (memoryCache.has(key)) return memoryCache.get(key);
    const rec = await idbGet(key);
    if (rec && Object.prototype.hasOwnProperty.call(rec, 'value')) {
      memoryCache.set(key, rec);
      return rec;
    }
    return null;
  }

  async function setCachedEntry(path, value, etag = null) {
    const key = cleanPath(path);
    if (!key) return null;
    const rec = { key, value, etag: etag || null, updatedAt: Date.now() };
    memoryCache.set(key, rec);
    idbPut(rec).catch(() => {});
    return rec;
  }

  async function invalidatePath(path) {
    const key = cleanPath(path);
    if (!key) return;
    memoryCache.delete(key);
    await idbDelete(key);
  }

  function fetchWithTimeout(url, options, timeoutMs) {
    const fn = typeof fetch === 'function' ? fetch : null;
    if (!fn) return Promise.reject(new Error('fetch API tidak tersedia'));
    if (typeof AbortController === 'undefined') return fn(url, options);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs || DEFAULT_TIMEOUT_MS);
    return fn(url, { ...options, signal: ctrl.signal }).finally(() => clearTimeout(timer));
  }

  function captureServerOffset(res) {
    try {
      const dateHdr = res && res.headers && typeof res.headers.get === 'function' ? res.headers.get('Date') : null;
      if (!dateHdr) return;
      const srvMs = Date.parse(dateHdr);
      if (Number.isFinite(srvMs)) {
        lastServerOffsetMs = srvMs - Date.now();
      }
    } catch (_) {}
  }

  async function fetchNode(path, options = {}) {
    const key = cleanPath(path);
    if (!key) throw new Error('Path RTDB kosong.');
    const bypassCache = Boolean(options.bypassCache);
    const maxAgeMs = typeof options.maxAgeMs === 'number' ? Math.max(0, options.maxAgeMs) : 0;
    const baseUrl = String(options.baseUrl || getDatabaseBaseUrl()).replace(/\/+$/, '');
    const getAuthToken = typeof options.getAuthToken === 'function' ? options.getAuthToken : null;

    const cached = !bypassCache ? await getCachedEntry(key) : null;
    if (cached && maxAgeMs > 0 && (Date.now() - (cached.updatedAt || 0)) < maxAgeMs) {
      stats.hitsMemory++;
      return { value: cached.value, fromCache: true, status: 200, etag: cached.etag, memoryHit: true };
    }

    if (!bypassCache && inFlightMap.has(key)) {
      stats.coalesced++;
      return inFlightMap.get(key);
    }

    const work = (async () => {
      let token = options.authToken || null;
      if (!token && getAuthToken) {
        try { token = await getAuthToken(false); } catch (_) { token = null; }
      }

      const headers = { 'X-Firebase-ETag': 'true' };
      if (cached && cached.etag && !bypassCache) {
        headers['If-None-Match'] = cached.etag;
      }

      const doReq = (tok) => {
        const suffix = tok ? `?auth=${encodeURIComponent(tok)}` : '';
        return fetchWithTimeout(`${baseUrl}/${key}.json${suffix}`, { method: 'GET', headers }, options.timeoutMs);
      };

      try {
        let res = await doReq(token);
        if (res.status === 401 && getAuthToken) {
          const fresh = await getAuthToken(true).catch(() => null);
          if (fresh) res = await doReq(fresh);
        }

        captureServerOffset(res);

        if (res.status === 304 && cached) {
          stats.hits304++;
          const refreshed = { ...cached, updatedAt: Date.now() };
          memoryCache.set(key, refreshed);
          idbPut(refreshed).catch(() => {});
          return { value: cached.value, fromCache: true, status: 304, etag: cached.etag };
        }

        if (!res.ok) {
          if (cached) {
            stats.offlineFallbacks++;
            return { value: cached.value, fromCache: true, offlineFallback: true, status: res.status, etag: cached.etag };
          }
          throw new Error(`HTTP ${res.status} pada ${key}`);
        }

        const value = await res.json();
        const etag = res.headers && typeof res.headers.get === 'function'
          ? (res.headers.get('ETag') || res.headers.get('etag') || null)
          : null;
        stats.fetches200++;
        await setCachedEntry(key, value, etag);
        return { value, fromCache: false, status: 200, etag };
      } catch (err) {
        if (cached) {
          stats.offlineFallbacks++;
          return { value: cached.value, fromCache: true, offlineFallback: true, status: 0, etag: cached.etag, error: err };
        }
        throw err;
      }
    })().finally(() => {
      if (inFlightMap.get(key) === work) inFlightMap.delete(key);
    });

    if (!bypassCache) inFlightMap.set(key, work);
    return work;
  }

  async function fetchNodes(paths, options = {}) {
    const list = Array.isArray(paths) ? paths : [];
    const settled = await Promise.allSettled(list.map((p) => fetchNode(p, options)));
    const out = {};
    list.forEach((p, idx) => {
      if (settled[idx] && settled[idx].status === 'fulfilled') {
        out[p] = settled[idx].value;
      } else {
        out[p] = { error: settled[idx] && settled[idx].reason };
      }
    });
    return out;
  }

  function clearMemoryForTest() {
    memoryCache.clear();
    inFlightMap.clear();
    stats.hitsMemory = 0;
    stats.hits304 = 0;
    stats.fetches200 = 0;
    stats.offlineFallbacks = 0;
    stats.coalesced = 0;
    lastServerOffsetMs = null;
  }

  const api = {
    fetchNode,
    fetchNodes,
    getCachedEntry,
    setCachedEntry,
    invalidatePath,
    getLastServerOffsetMs: () => lastServerOffsetMs,
    getStats: () => ({ ...stats, memoryEntries: memoryCache.size }),
    clearMemoryForTest,
  };

  if (typeof window !== 'undefined') window.PPNURtdbEtagCache = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
