/**
 * ustadz-data-loader.js - Pemuat data hemat bandwidth untuk Portal Ustadz (tarikan harian per kelas + lazy-load rekap).
 */
(function (rootScope) {
  const loadedDailyLeafKeys = new Set();
  const loadedAsatidzDates = new Set();
  let fullMatricesLoaded = false;
  let fullMatricesPromise = null;
  let fullAsatidzLoaded = false;
  let fullAsatidzPromise = null;
  let dailyLoadSeq = 0;

  function resetSessionState() {
    loadedDailyLeafKeys.clear();
    loadedAsatidzDates.clear();
    fullMatricesLoaded = false;
    fullMatricesPromise = null;
    fullAsatidzLoaded = false;
    fullAsatidzPromise = null;
    dailyLoadSeq++;
  }

  function getAuthTokenFn() {
    return async (forceRefresh = false) => {
      if (typeof firebase === 'undefined' || !firebase.auth) return null;
      const user = firebase.auth().currentUser;
      if (!user || typeof user.getIdToken !== 'function') return null;
      return user.getIdToken(Boolean(forceRefresh));
    };
  }

  function getCacheMod() {
    return (typeof window !== 'undefined' && window.PPNURtdbEtagCache) || (rootScope && rootScope.PPNURtdbEtagCache) || null;
  }

  function normalizeSantriFromInduk(indukVal) {
    const arr = Array.isArray(indukVal) ? indukVal : Object.values(indukVal || {});
    return arr.filter(s => s && (s.nama || s.pin)).map(s => {
      const pin = String(s.pin || '').toUpperCase().trim();
      const kelas = s.kelas || (typeof window !== 'undefined' && window.PPNUSantriStore
        ? window.PPNUSantriStore.extractClassFromPin(pin)
        : (pin && pin !== '-' ? pin.substring(0, 3) : '-'));
      return {
        pin,
        nama: s.nama || s.name || s.namaMesin || pin,
        name: s.nama || s.name || s.namaMesin || pin,
        kelas,
        kamar: s.kamar || '-',
        status: s.status || 'mukim',
      };
    });
  }

  async function fetchNodeSmart(db, fullPath, options = {}) {
    const cacheMod = getCacheMod();
    if (cacheMod && typeof fetch === 'function') {
      try {
        const res = await cacheMod.fetchNode(fullPath, options);
        return res ? res.value : null;
      } catch (_) {}
    }
    if (!db) return null;
    const snap = await db.ref(fullPath).once('value');
    return snap.val();
  }

  async function loadMasterAndSupportData({ db, root }) {
    const masterNames = [
      'dataSantriInduk',
      'statusSantriAsrama',
      'statusSantriMDNU',
      'cutiSantri',
      'dispensasiSantri',
      'tglMulaiLajuSantri',
      'tanggalMulaiSantri',
      'permissionDetailsMap',
      'manualCellOverrides',
    ];

    const settled = await Promise.allSettled(
      masterNames.map(name => fetchNodeSmart(db, `${root}/${name}`, { maxAgeMs: 15000 }))
    );
    const valAt = (idx) => (settled[idx] && settled[idx].status === 'fulfilled') ? settled[idx].value : undefined;

    let santriList = null;
    const indukVal = valAt(0);
    if (indukVal && Object.keys(indukVal).length > 0) {
      santriList = normalizeSantriFromInduk(indukVal);
    } else {
      const fallbackList = await fetchNodeSmart(db, `${root}/santriList`, { maxAgeMs: 15000 }).catch(() => null);
      if (fallbackList) {
        santriList = Array.isArray(fallbackList) ? fallbackList : Object.values(fallbackList);
      }
    }

    return {
      santriList,
      statusAsramaMap: valAt(1),
      statusMDNUMap: valAt(2),
      cutiSantriMap: valAt(3),
      dispensasiSantriMap: valAt(4),
      tglMulaiLajuMap: valAt(5),
      tanggalMulaiSantriMap: valAt(6),
      permissionsMap: valAt(7),
      manualCellOverrides: valAt(8),
    };
  }

  async function ensureAsatidzDateLoaded({ db, root, dateISO, targetMap, force = false, onUpdated }) {
    if (!db || !root || !dateISO) return false;
    if (fullAsatidzLoaded && !force) return false;
    if (loadedAsatidzDates.has(dateISO) && !force) return false;

    try {
      const snap = await db.ref(`${root}/asatidzMatrix/${dateISO}`).once('value');
      const val = snap.val();
      if (targetMap && typeof targetMap === 'object') {
        if (val && typeof val === 'object') targetMap[dateISO] = val;
        else if (!targetMap[dateISO]) targetMap[dateISO] = {};
      }
      loadedAsatidzDates.add(dateISO);
      if (typeof onUpdated === 'function') onUpdated();
      return true;
    } catch (err) {
      console.warn(`Gagal memuat asatidzMatrix/${dateISO}:`, err);
      return false;
    }
  }

  function collectCandidatePins({ santriList, classes, category, statusAsramaMap, statusMDNUMap, dateISO, cutiSantriMap, dispensasiSantriMap, tglMulaiLajuMap, tanggalMulaiSantriMap }) {
    const pinSet = new Set();
    const list = Array.isArray(santriList) ? santriList : [];
    const clsList = Array.isArray(classes) ? classes.filter(Boolean) : [];
    if (list.length === 0) return [];

    if (typeof window !== 'undefined' && window.PPNUSantriStore && clsList.length > 0) {
      clsList.forEach(cls => {
        const filtered = window.PPNUSantriStore.filterSantriByClass(
          list,
          cls,
          category,
          statusAsramaMap || {},
          statusMDNUMap || {},
          dateISO,
          cutiSantriMap || {},
          dispensasiSantriMap || {},
          { tglMulaiLajuSantri: tglMulaiLajuMap || {}, tanggalMulaiSantri: tanggalMulaiSantriMap || {} }
        );
        filtered.forEach(s => {
          const pin = String(s.pin || '').toUpperCase().trim();
          if (pin && pin !== '-') pinSet.add(pin);
        });
      });
    } else {
      list.forEach(s => {
        const pin = String(s.pin || '').toUpperCase().trim();
        if (pin && pin !== '-') pinSet.add(pin);
      });
    }
    return Array.from(pinSet);
  }

  async function ensureDailySantriMatrix({ db, root, category, dateISO, pins, targetMatrix, force = false, onUpdated }) {
    if (!db || !root || !dateISO || !targetMatrix) return 0;
    if (fullMatricesLoaded && !force) return 0;

    const matrixNode = category === 'asrama' ? 'asramaMatrix' : 'mdnuMatrix';
    const uniquePins = Array.from(new Set((Array.isArray(pins) ? pins : []).map(p => String(p || '').toUpperCase().trim()).filter(p => p && p !== '-')));
    const missingPins = uniquePins.filter(pin => force || !loadedDailyLeafKeys.has(`${category}|${dateISO}|${pin}`));
    if (missingPins.length === 0) return 0;

    const seq = ++dailyLoadSeq;
    const settled = await Promise.allSettled(
      missingPins.map(pin => db.ref(`${root}/${matrixNode}/${pin}/${dateISO}`).once('value').then(snap => ({ pin, val: snap.val() })))
    );

    let fetchedCount = 0;
    settled.forEach(item => {
      if (item.status !== 'fulfilled' || !item.value) return;
      const { pin, val } = item.value;
      if (val && typeof val === 'object') {
        if (!targetMatrix[pin] || typeof targetMatrix[pin] !== 'object') targetMatrix[pin] = {};
        targetMatrix[pin][dateISO] = val;
      }
      loadedDailyLeafKeys.add(`${category}|${dateISO}|${pin}`);
      fetchedCount++;
    });

    if (fetchedCount > 0 && typeof onUpdated === 'function' && seq <= dailyLoadSeq) {
      onUpdated();
    }
    return fetchedCount;
  }

  function applySavedMatrixUpdates({ updates, root, rawMatrixData, rawAsramaMatrixData }) {
    if (!updates || typeof updates !== 'object' || !root) return;
    const mdnuPrefix = `/${root}/mdnuMatrix/`;
    const asrPrefix = `/${root}/asramaMatrix/`;
    const touchedNodes = new Set();

    Object.keys(updates).forEach(fullPath => {
      let target = null;
      let rest = '';
      if (fullPath.startsWith(mdnuPrefix)) {
        target = rawMatrixData;
        rest = fullPath.slice(mdnuPrefix.length);
        touchedNodes.add(`${root}/mdnuMatrix`);
      } else if (fullPath.startsWith(asrPrefix)) {
        target = rawAsramaMatrixData;
        rest = fullPath.slice(asrPrefix.length);
        touchedNodes.add(`${root}/asramaMatrix`);
      } else if (fullPath.startsWith(`/${root}/manualCellOverrides/`)) {
        touchedNodes.add(`${root}/manualCellOverrides`);
      }
      if (!target || !rest) return;
      const parts = rest.split('/');
      if (parts.length < 3) return;
      const [pin, dateISO, field] = parts;
      if (!target[pin] || typeof target[pin] !== 'object') target[pin] = {};
      if (!target[pin][dateISO] || typeof target[pin][dateISO] !== 'object') target[pin][dateISO] = {};
      if (updates[fullPath] === null) delete target[pin][dateISO][field];
      else target[pin][dateISO][field] = updates[fullPath];
    });

    const cacheMod = getCacheMod();
    if (cacheMod && typeof cacheMod.invalidatePath === 'function') {
      touchedNodes.forEach(p => { cacheMod.invalidatePath(p).catch(() => {}); });
    }
  }

  async function ensureFullMatricesForRekap({ db, root, onLoaded, force = false }) {
    if (fullMatricesLoaded && !force) return true;
    if (fullMatricesPromise && !force) return fullMatricesPromise;

    fullMatricesPromise = (async () => {
      const [mdnuVal, asrVal, permVal, ovrVal] = await Promise.all([
        fetchNodeSmart(db, `${root}/mdnuMatrix`, { maxAgeMs: force ? 0 : 15000 }),
        fetchNodeSmart(db, `${root}/asramaMatrix`, { maxAgeMs: force ? 0 : 15000 }),
        fetchNodeSmart(db, `${root}/permissionDetailsMap`, { maxAgeMs: force ? 0 : 15000 }),
        fetchNodeSmart(db, `${root}/manualCellOverrides`, { maxAgeMs: force ? 0 : 15000 }),
      ]);
      fullMatricesLoaded = true;
      if (typeof onLoaded === 'function') {
        onLoaded({
          mdnuMatrix: mdnuVal || {},
          asramaMatrix: asrVal || {},
          permissionsMap: permVal || {},
          manualCellOverrides: ovrVal || {},
        });
      }
      return true;
    })().finally(() => {
      fullMatricesPromise = null;
    });

    return fullMatricesPromise;
  }

  async function ensureFullAsatidzMatrix({ db, root, onLoaded, force = false }) {
    if (fullAsatidzLoaded && !force) return true;
    if (fullAsatidzPromise && !force) return fullAsatidzPromise;

    fullAsatidzPromise = (async () => {
      const fullVal = await fetchNodeSmart(db, `${root}/asatidzMatrix`, {
        getAuthToken: getAuthTokenFn(),
        maxAgeMs: force ? 0 : 15000,
      });
      fullAsatidzLoaded = true;
      if (typeof onLoaded === 'function') onLoaded(fullVal || {});
      return true;
    })().finally(() => {
      fullAsatidzPromise = null;
    });

    return fullAsatidzPromise;
  }

  const api = {
    resetSessionState,
    normalizeSantriFromInduk,
    loadMasterAndSupportData,
    ensureAsatidzDateLoaded,
    collectCandidatePins,
    ensureDailySantriMatrix,
    applySavedMatrixUpdates,
    ensureFullMatricesForRekap,
    ensureFullAsatidzMatrix,
    isFullMatricesLoaded: () => fullMatricesLoaded,
    isFullAsatidzLoaded: () => fullAsatidzLoaded,
  };

  if (typeof window !== 'undefined') window.PPNUUstadzDataLoader = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
