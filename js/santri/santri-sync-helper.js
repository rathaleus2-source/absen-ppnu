/**
 * santri-sync-helper.js - Sinkronisasi Mading Santri hemat bandwidth (IndexedDB + ETag 304, 0 koneksi WebSocket).
 */
(function (rootScope) {
  const SANTRI_CORE_NODES = [
    'frozenUntilDate',
    'holidays',
    'semesterConfig',
    'semesterArchives',
    'statusSantriAsrama',
    'statusSantriMDNU',
    'tglMulaiLajuSantri',
    'tanggalMulaiSantri',
    'cutiSantri',
    'dispensasiSantri',
    'specialLiburAsrama',
    'settingMalamSabtuPerTanggal',
    'dataSantriInduk',
    'asramaMatrix',
    'mdnuMatrix',
    'manualCellOverrides',
    'permissionDetailsMap',
  ];

  let lastSyncAt = 0;
  let activeSyncPromise = null;
  let autoRefreshBound = false;

  function getCacheMod() {
    return (typeof window !== 'undefined' && window.PPNURtdbEtagCache) || (rootScope && rootScope.PPNURtdbEtagCache) || null;
  }

  async function hydrateFromCache(root) {
    const cacheMod = getCacheMod();
    if (!cacheMod || typeof cacheMod.getCachedEntry !== 'function') return { data: {}, hasMatrix: false };

    const entries = await Promise.all(
      SANTRI_CORE_NODES.map(async (name) => {
        const rec = await cacheMod.getCachedEntry(`${root}/${name}`).catch(() => null);
        return [name, rec ? rec.value : undefined];
      })
    );

    const data = {};
    for (const [name, val] of entries) {
      if (val !== undefined) data[name] = val;
    }

    const hasMatrix = Boolean(
      (data.asramaMatrix && typeof data.asramaMatrix === 'object' && Object.keys(data.asramaMatrix).length > 0) ||
      (data.mdnuMatrix && typeof data.mdnuMatrix === 'object' && Object.keys(data.mdnuMatrix).length > 0)
    );
    return { data, hasMatrix };
  }

  async function syncFromCloud({ root, force = false, onStatusChange } = {}) {
    const cacheMod = getCacheMod();
    if (!cacheMod || typeof cacheMod.fetchNode !== 'function') {
      return { ok: false, data: {}, changedCount: 0, hits304: 0 };
    }
    if (activeSyncPromise && !force) return activeSyncPromise;

    if (typeof onStatusChange === 'function') onStatusChange('syncing');

    activeSyncPromise = (async () => {
      const fetchOpts = { maxAgeMs: force ? 0 : 15000 };
      const settled = await Promise.allSettled(
        SANTRI_CORE_NODES.map(name => cacheMod.fetchNode(`${root}/${name}`, fetchOpts))
      );

      const data = {};
      let changedCount = 0;
      let hits304 = 0;
      let okCount = 0;
      let offlineCount = 0;

      SANTRI_CORE_NODES.forEach((name, idx) => {
        const item = settled[idx];
        if (!item || item.status !== 'fulfilled' || !item.value) return;
        const res = item.value;
        data[name] = res.value;
        okCount++;
        if (res.status === 304) hits304++;
        else if (res.status === 200 && !res.fromCache) changedCount++;
        if (res.offlineFallback) offlineCount++;
      });

      const indukVal = data.dataSantriInduk;
      const hasInduk = Boolean(indukVal && typeof indukVal === 'object' && Object.keys(indukVal).length > 0);
      if (!hasInduk) {
        try {
          const fallbackRes = await cacheMod.fetchNode(`${root}/santriList`, fetchOpts);
          if (fallbackRes && fallbackRes.value) {
            data.santriList = fallbackRes.value;
            okCount++;
          }
        } catch (_) {}
      }

      const srvOffset = cacheMod.getLastServerOffsetMs ? cacheMod.getLastServerOffsetMs() : null;
      if (typeof srvOffset === 'number' && Number.isFinite(srvOffset) && typeof window !== 'undefined' && window.SessionRules && window.SessionRules.setServerOffsetMs) {
        window.SessionRules.setServerOffsetMs(srvOffset);
      }

      lastSyncAt = Date.now();
      const status = okCount === 0 ? 'offline' : (offlineCount === okCount ? 'offline' : 'synced');
      if (typeof onStatusChange === 'function') {
        onStatusChange(status, { changedCount, hits304, lastSyncAt });
      }
      return { ok: okCount > 0, status, data, changedCount, hits304, lastSyncAt };
    })().finally(() => {
      activeSyncPromise = null;
    });

    return activeSyncPromise;
  }

  function attachAutoRefresh({ root, minCooldownMs = 60000, onSyncResult, onStatusChange } = {}) {
    if (autoRefreshBound || typeof document === 'undefined') return;
    autoRefreshBound = true;

    const handleReturn = () => {
      if (document.visibilityState && document.visibilityState !== 'visible') return;
      if (Date.now() - lastSyncAt < minCooldownMs) return;
      syncFromCloud({ root, force: false, onStatusChange }).then((res) => {
        if (res && res.ok && typeof onSyncResult === 'function') onSyncResult(res);
      }).catch(() => {});
    };

    document.addEventListener('visibilitychange', handleReturn);
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        syncFromCloud({ root, force: true, onStatusChange }).then((res) => {
          if (res && res.ok && typeof onSyncResult === 'function') onSyncResult(res);
        }).catch(() => {});
      });
    }
  }

  const api = {
    SANTRI_CORE_NODES,
    hydrateFromCache,
    syncFromCloud,
    attachAutoRefresh,
    getLastSyncAt: () => lastSyncAt,
  };

  if (typeof window !== 'undefined') window.PPNUSantriSyncHelper = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
