/**
 * santri-core.js - State, Firebase Read-Only, Period Picker & Navigasi Mading Santri
 */
let db = null;
let currentSantriTab = 'asrama';
let currentClassKartu = 'all';
let currentFilterStatusKartu = 'all';
let currentModalPin = null;
let currentTimelineFilter = 'all';
let currentTimelineMonth = 'all';
let currentDateISO = '';

let holidaysData = {};
let statusSantriAsrama = {};
let statusSantriMDNU = {};
let tglMulaiLajuSantri = {};
let tanggalMulaiSantri = {};
let cutiSantri = {};
let dispensasiSantri = {};
let asramaMatrixData = {};
let mdnuMatrixData = {};
let rawSantriList = [];

// Kunci Cerdas Evaluasi Resmi Pesantren
let manualCellOverrides = {};
let permissionDetailsMap = {};
let specialLiburAsrama = {};
let settingMalamSabtuPerTanggal = {};
let semesterConfig = null;
let semesterArchives = {};
let cloudFrozenUntilDate = null;
let currentPeriodKartu = 'sem:sem1_2026';
let userSelectedAsramaMonth = false;
let userSelectedMDNUMonth = false;

let searchQuery = '';
let _hasOfflineMatrixCache = false;
let _initialCloudReady = false;
const _pendingCacheWrites = new Map();
let _cacheFlushScheduled = false;

function flushPendingCacheWrites() {
  _cacheFlushScheduled = false;
  if (_pendingCacheWrites.size === 0) return;
  const entries = Array.from(_pendingCacheWrites.entries());
  _pendingCacheWrites.clear();
  for (const [key, entry] of entries) {
    safeLocalCacheSet(key, entry.data, entry.maxChars);
  }
}

function queueLocalCacheSet(key, data, maxChars = 0) {
  _pendingCacheWrites.set(key, { data, maxChars });
  if (_cacheFlushScheduled) return;
  _cacheFlushScheduled = true;
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(flushPendingCacheWrites, { timeout: 800 });
  } else {
    setTimeout(flushPendingCacheWrites, 250);
  }
}

function getSantriFrozenDate() {
  if (cloudFrozenUntilDate && /^\d{4}-\d{2}-\d{2}$/.test(cloudFrozenUntilDate)) {
    return cloudFrozenUntilDate;
  }
  return (window.PPNUStorageAdapter && window.PPNUStorageAdapter.getFrozenUntilDate)
    ? window.PPNUStorageAdapter.getFrozenUntilDate()
    : '2026-11-30';
}

function isSantriBoyong(s) {
  const pin = String(s?.pin || '').toUpperCase().trim();
  const stAsr = (pin && statusSantriAsrama && statusSantriAsrama[pin]) || s?.status;
  const stMdn = (pin && statusSantriMDNU && statusSantriMDNU[pin]) || '';
  return stAsr === 'boyong' || stMdn === 'boyong' || s?.status === 'boyong';
}

function safeLocalCacheSet(key, data, maxChars = 0) {
  try {
    const raw = (typeof data === 'string') ? data : JSON.stringify(data);
    if (maxChars > 0 && raw.length > maxChars) {
      localStorage.removeItem(key);
      return false;
    }
    localStorage.setItem(key, raw);
    return true;
  } catch (e) {
    try {
      localStorage.removeItem('ppnu_cached_mdnuMatrix');
      localStorage.removeItem('ppnu_cached_asramaMatrix');
      if (key !== 'ppnu_cached_mdnuMatrix' && key !== 'ppnu_cached_asramaMatrix') {
        const raw = (typeof data === 'string') ? data : JSON.stringify(data);
        localStorage.setItem(key, raw);
        return true;
      }
    } catch (e2) {}
    return false;
  }
}

function getSantriTodayISO() {
  return currentDateISO || ((window.PPNURules && window.PPNURules.getWIBTime)
    ? window.PPNURules.getWIBTime().dateISO
    : new Date().toISOString().slice(0, 10));
}

document.addEventListener('DOMContentLoaded', () => {
  loadOfflineFirstData();
  populateMonthDropdowns();
  initFirebaseSantri();
  startLiveClock();

  // Cek parameter tab di URL (?tab=mdnu, ?tab=asrama, ?tab=kartu) & ?pin=...
  const urlParams = new URLSearchParams(window.location.search);
  const tabParam = urlParams.get('tab');
  const autoPin = urlParams.get('pin');
  const initialTab = (tabParam === 'mdnu' || tabParam === 'kartu') ? tabParam : 'asrama';

  // Jika cache matrix lokal tersedia, langsung render instan; jika kosong (baru buka tab), tampilkan placeholder ringan sambil menunggu paket Cloud pertama
  if (_hasOfflineMatrixCache) {
    switchSantriTab(initialTab);
  } else {
    switchSantriTab(initialTab, { skipRender: true });
    showInitialLoadingPlaceholder(initialTab);
    setTimeout(() => {
      if (!_initialCloudReady) {
        _initialCloudReady = true;
        scheduleSantriRender(0);
      }
    }, 2500);
  }

  if (autoPin) {
    setTimeout(() => {
      bukaModalDetail(autoPin.toUpperCase().trim());
    }, 250);
  }
});

function showInitialLoadingPlaceholder(tab) {
  const msg = 'Memuat data presensi dari server...';
  const tblId = (tab === 'asrama') ? 'tableAsrama' : (tab === 'mdnu' ? 'tableMDNU' : '');
  if (tblId) {
    const tbl = document.getElementById(tblId);
    if (tbl) tbl.innerHTML = `<tbody><tr><td class="p-8 text-center text-xs text-slate-500">${msg}</td></tr></tbody>`;
  } else if (tab === 'kartu') {
    const grid = document.getElementById('kartuSantriGrid');
    if (grid) grid.innerHTML = `<div class="col-span-full bg-white rounded-2xl p-8 text-center text-xs text-slate-500 border border-slate-200">${msg}</div>`;
  }
}

function loadOfflineFirstData() {
  try {
    const cachedSantri = localStorage.getItem('ppnu_cached_santriList');
    const cachedAsrama = localStorage.getItem('ppnu_cached_statusAsrama');
    const cachedMDNU = localStorage.getItem('ppnu_cached_statusMDNU');
    const cachedTglMulai = localStorage.getItem('ppnu_cached_tanggalMulaiSantri');
    if (cachedTglMulai) tanggalMulaiSantri = JSON.parse(cachedTglMulai);
    const cachedCuti = localStorage.getItem('ppnu_cached_cutiSantri');
    if (cachedCuti) cutiSantri = JSON.parse(cachedCuti);
    const cachedDisp = localStorage.getItem('ppnu_cached_dispensasiSantri');
    if (cachedDisp) dispensasiSantri = JSON.parse(cachedDisp);
    const cachedHol = localStorage.getItem('ppnu_cached_holidays');
    if (cachedHol) holidaysData = JSON.parse(cachedHol);
    const cachedLaju = localStorage.getItem('ppnu_cached_tglMulaiLajuSantri');
    if (cachedLaju) tglMulaiLajuSantri = JSON.parse(cachedLaju);
    const cachedFrozen = localStorage.getItem('ppnu_cached_frozenUntilDate');
    if (cachedFrozen && /^\d{4}-\d{2}-\d{2}$/.test(cachedFrozen)) {
      cloudFrozenUntilDate = cachedFrozen;
      if (window.PPNUStorageAdapter && window.PPNUStorageAdapter.setFrozenUntilDate) {
        window.PPNUStorageAdapter.setFrozenUntilDate(cachedFrozen);
      }
    }

    if (cachedSantri) {
      rawSantriList = JSON.parse(cachedSantri);
      statusSantriAsrama = cachedAsrama ? JSON.parse(cachedAsrama) : {};
      statusSantriMDNU = cachedMDNU ? JSON.parse(cachedMDNU) : {};
    } else if (window.PPNU_INITIAL_SEED) {
      rawSantriList = (window.PPNU_INITIAL_SEED.santriList || []).map(s => {
        const pin = String(s.pin || '').toUpperCase().trim();
        const kelas = s.kelas || (window.PPNUSantriStore ? window.PPNUSantriStore.extractClassFromPin(pin) : pin.substring(0, 3));
        return {
          pin,
          nama: s.nama || pin,
          name: s.nama || pin,
          kelas,
          status: 'mukim'
        };
      });
      statusSantriAsrama = window.PPNU_INITIAL_SEED.statusAsrama || {};
      statusSantriMDNU = window.PPNU_INITIAL_SEED.statusMDNU || {};
    }

    const cachedAsrMat = localStorage.getItem('ppnu_cached_asramaMatrix');
    const cachedMdnMat = localStorage.getItem('ppnu_cached_mdnuMatrix');
    if (cachedAsrMat) asramaMatrixData = JSON.parse(cachedAsrMat);
    if (cachedMdnMat) mdnuMatrixData = JSON.parse(cachedMdnMat);
    _hasOfflineMatrixCache = Boolean(
      (asramaMatrixData && Object.keys(asramaMatrixData).length > 0) ||
      (mdnuMatrixData && Object.keys(mdnuMatrixData).length > 0)
    );

    const cachedOvr = localStorage.getItem('ppnu_cached_manualCellOverrides');
    const cachedPerm = localStorage.getItem('ppnu_cached_permissionDetailsMap');
    const cachedSabtu = localStorage.getItem('ppnu_cached_settingMalamSabtu');
    const cachedLiburAsr = localStorage.getItem('ppnu_cached_specialLiburAsrama');
    const cachedSemCfg = localStorage.getItem('ppnu_cached_semesterConfig');
    const cachedSemArc = localStorage.getItem('ppnu_cached_semesterArchives');
    if (cachedOvr) manualCellOverrides = JSON.parse(cachedOvr);
    if (cachedPerm) permissionDetailsMap = JSON.parse(cachedPerm);
    if (cachedSabtu) settingMalamSabtuPerTanggal = JSON.parse(cachedSabtu);
    if (cachedLiburAsr) specialLiburAsrama = JSON.parse(cachedLiburAsr);
    if (cachedSemCfg) semesterConfig = JSON.parse(cachedSemCfg);
    if (cachedSemArc) semesterArchives = JSON.parse(cachedSemArc);
    const cfg = getNormalizedSemesterConfig();
    currentPeriodKartu = `sem:${cfg.activeSemesterId}`;
  } catch (e) {
    console.warn('Gagal membaca cache santri:', e);
  }
}

function getSantriMasterList() {
  let src = [];
  if (rawSantriList && rawSantriList.length > 0) {
    src = rawSantriList;
  } else if (window.PPNU_INITIAL_SEED && window.PPNU_INITIAL_SEED.santriList) {
    src = window.PPNU_INITIAL_SEED.santriList.map(s => {
      const pin = String(s.pin || '').toUpperCase().trim();
      const kelas = s.kelas || (window.PPNUSantriStore ? window.PPNUSantriStore.extractClassFromPin(pin) : pin.substring(0, 3));
      return {
        pin,
        nama: s.nama || pin,
        name: s.nama || pin,
        kelas,
        status: 'mukim'
      };
    });
  }
  return [...src].sort(compareSantri);
}

function hasMatrixDataForMonth(matrix, ym) {
  if (!matrix || !ym) return false;
  const prefix = `${ym}-`;
  for (const pin in matrix) {
    const byDate = matrix[pin];
    if (!byDate || typeof byDate !== 'object') continue;
    for (const dt in byDate) {
      if (dt.startsWith(prefix)) return true;
    }
  }
  return false;
}

function populateMonthDropdowns() {
  const selAsr = document.getElementById('selectMonthAsrama');
  const selMdn = document.getElementById('selectMonthMDNU');
  if (!selAsr && !selMdn) return;

  const cfg = getNormalizedSemesterConfig();
  const todayISO = getSantriTodayISO();
  const activeMonthKey = todayISO.slice(0, 7);
  const activeSem = (window.PPNUStorageAdapter && window.PPNUStorageAdapter.getActiveSemester)
    ? window.PPNUStorageAdapter.getActiveSemester(cfg)
    : cfg.semesters[0];
  const defaultSemVal = `sem:${activeSem.id}`;

  const options = (window.PPNUStorageAdapter && window.PPNUStorageAdapter.buildPeriodDropdownOptions)
    ? window.PPNUStorageAdapter.buildPeriodDropdownOptions({
        config: cfg,
        todayISO,
        frozenUntilDate: getSantriFrozenDate(),
        includeMonths: true,
        includeCombined: true,
      })
    : [{ value: defaultSemVal, label: `⭐ ${activeSem.shortLabel || activeSem.label}` }];

  const html = options.map(o => `<option value="${escapeHtml(o.value)}">${escapeHtml(o.label)}</option>`).join('');

  [
    { sel: selAsr, cat: 'asrama', manual: userSelectedAsramaMonth, matrix: asramaMatrixData },
    { sel: selMdn, cat: 'mdnu', manual: userSelectedMDNUMonth, matrix: mdnuMatrixData },
  ].forEach(({ sel, cat, manual, matrix }) => {
    if (!sel) return;
    const prevVal = sel.value;
    sel.innerHTML = html;

    if (manual && prevVal && options.some(o => o.value === prevVal)) {
      sel.value = prevVal;
      renderCustomPeriodPicker(cat, options, sel.value);
      return;
    }
    const monthHasData = hasMatrixDataForMonth(matrix, activeMonthKey);
    if (activeSem.status === 'closed' || !monthHasData) {
      sel.value = defaultSemVal;
    } else if (options.some(o => o.value === activeMonthKey)) {
      sel.value = activeMonthKey;
    } else {
      sel.value = defaultSemVal;
    }
    renderCustomPeriodPicker(cat, options, sel.value);
  });
}

function startLiveClock() {
  const clockEl = document.getElementById('liveClockSantri');
  const update = () => {
    const wib = (window.PPNURules && window.PPNURules.getWIBTime)
      ? window.PPNURules.getWIBTime()
      : null;
    if (wib) {
      currentDateISO = wib.dateISO;
      if (clockEl) clockEl.textContent = `${wib.timeWithSec} WIB`;
    } else {
      const d = new Date();
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      currentDateISO = `${yyyy}-${mm}-${dd}`;
      const hh = String(d.getHours()).padStart(2, '0');
      const mi = String(d.getMinutes()).padStart(2, '0');
      const ss = String(d.getSeconds()).padStart(2, '0');
      if (clockEl) clockEl.textContent = `${hh}:${mi}:${ss} WIB`;
    }
  };
  update();
  setInterval(update, 1000);
}

let _santriRenderTimer = null;
function scheduleSantriRender(delayMs) {
  const wait = (typeof delayMs === 'number') ? delayMs : (_initialCloudReady ? 100 : 180);
  if (_santriRenderTimer) clearTimeout(_santriRenderTimer);
  _santriRenderTimer = setTimeout(() => {
    _santriRenderTimer = null;
    if (currentSantriTab === 'asrama') renderAsramaSpreadsheet();
    else if (currentSantriTab === 'mdnu') renderMDNUSpreadsheet();
    else if (currentSantriTab === 'kartu') {
      renderPeriodTabsKartu();
      renderClassTabsKartu();
      renderKartuSantri();
    }
    if (currentModalPin) renderModalTimeline();
  }, wait);
}

function applySantriListSnapshot(val, fallbackOnly) {
  if (fallbackOnly && rawSantriList && rawSantriList.length > 0) return;
  if (!val) return;
  const arr = Array.isArray(val) ? val : Object.values(val);
  const mapped = arr.filter(s => s && s.pin && s.pin !== '-').map(s => {
    const pin = String(s.pin || '').toUpperCase().trim();
    const kelas = s.kelas || (window.PPNUSantriStore ? window.PPNUSantriStore.extractClassFromPin(pin) : pin.substring(0, 3));
    return {
      pin,
      nama: s.nama || s.name || s.namaMesin || pin,
      name: s.nama || s.name || s.namaMesin || pin,
      kelas,
      kamar: s.kamar || '-',
      status: s.status || 'mukim'
    };
  });
  if (mapped.length > 0) {
    rawSantriList = mapped;
    queueLocalCacheSet('ppnu_cached_santriList', rawSantriList);
  }
}

function initFirebaseSantri() {
  try {
    if (!firebase.apps.length && window.PPNUConfig && window.PPNUConfig.firebaseConfig) {
      firebase.initializeApp(window.PPNUConfig.firebaseConfig);
    }
    if (!firebase.apps.length) return;

    db = firebase.database();
    const root = (window.PPNUConfig && window.PPNUConfig.ROOT_PATH) || 'absensi_ppnu';

    // Sinkronisasi Server Time Offset (Anti-Manipulasi Jam HP)
    firebase.database().ref('.info/serverTimeOffset').on('value', snap => {
      if (window.SessionRules) window.SessionRules.setServerOffsetMs(snap.val() || 0);
    });
    if (window.PPNUShared && window.PPNUShared.initConnectionGuard) window.PPNUShared.initConnectionGuard(db);

    // 1. Ambil sekali serentak untuk 14 node referensi/konfigurasi jarang berubah (anti render-ulang 4-6x saat buka)
    const staticNodes = [
      'frozenUntilDate', 'holidays', 'semesterConfig', 'semesterArchives',
      'statusSantriAsrama', 'statusSantriMDNU', 'tglMulaiLajuSantri', 'tanggalMulaiSantri',
      'cutiSantri', 'dispensasiSantri', 'specialLiburAsrama', 'settingMalamSabtuPerTanggal',
      'dataSantriInduk', 'santriList'
    ];

    const staticBatchPromise = Promise.allSettled(
      staticNodes.map(name => db.ref(`${root}/${name}`).once('value'))
    ).then(results => {
      const valAt = idx => (results[idx] && results[idx].status === 'fulfilled') ? results[idx].value.val() : undefined;

      const frozenVal = valAt(0);
      if (frozenVal !== undefined) {
        if (typeof frozenVal === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(frozenVal)) {
          cloudFrozenUntilDate = frozenVal;
          queueLocalCacheSet('ppnu_cached_frozenUntilDate', frozenVal);
        } else {
          cloudFrozenUntilDate = null;
          try { localStorage.removeItem('ppnu_cached_frozenUntilDate'); } catch (e) {}
        }
        if (window.PPNUStorageAdapter && window.PPNUStorageAdapter.setFrozenUntilDate) {
          window.PPNUStorageAdapter.setFrozenUntilDate(getSantriFrozenDate());
        }
      }

      const applyObj = (idx, cacheKey, setter) => {
        const v = valAt(idx);
        if (v === undefined) return;
        const obj = v || {};
        setter(obj);
        queueLocalCacheSet(cacheKey, obj);
      };

      applyObj(1, 'ppnu_cached_holidays', v => { holidaysData = v; });

      const semCfgVal = valAt(2);
      if (semCfgVal && typeof semCfgVal === 'object') {
        semesterConfig = semCfgVal;
        if (window.PPNUAsramaPutriRules) PPNUAsramaPutriRules.setStartDateFromSemesterConfig(semesterConfig);
        queueLocalCacheSet('ppnu_cached_semesterConfig', semesterConfig);
        const cfg = getNormalizedSemesterConfig();
        const validPeriod = currentPeriodKartu === 'all' || (currentPeriodKartu.startsWith('sem:') && cfg.semesters.some(s => `sem:${s.id}` === currentPeriodKartu));
        if (!validPeriod) currentPeriodKartu = `sem:${cfg.activeSemesterId}`;
      }

      applyObj(3, 'ppnu_cached_semesterArchives', v => { semesterArchives = v; });
      applyObj(4, 'ppnu_cached_statusAsrama', v => { statusSantriAsrama = v; });
      applyObj(5, 'ppnu_cached_statusMDNU', v => { statusSantriMDNU = v; });
      applyObj(6, 'ppnu_cached_tglMulaiLajuSantri', v => { tglMulaiLajuSantri = v; });
      applyObj(7, 'ppnu_cached_tanggalMulaiSantri', v => { tanggalMulaiSantri = v; });
      applyObj(8, 'ppnu_cached_cutiSantri', v => { cutiSantri = v; });
      applyObj(9, 'ppnu_cached_dispensasiSantri', v => { dispensasiSantri = v; });
      applyObj(10, 'ppnu_cached_specialLiburAsrama', v => { specialLiburAsrama = v; });
      applyObj(11, 'ppnu_cached_settingMalamSabtu', v => { settingMalamSabtuPerTanggal = v; });

      applySantriListSnapshot(valAt(12), false);
      applySantriListSnapshot(valAt(13), true);

      _initialCloudReady = true;
      populateMonthDropdowns();
      scheduleSantriRender(60);
    });

    // 2. Tetap live real-time untuk 4 node presensi harian (scan fingerprint, koreksi ustadz, izin)
    let _liveMatrixHits = 0;
    const triggerAfterLive = (updateDropdown) => {
      if (updateDropdown && _initialCloudReady) populateMonthDropdowns();
      if (_initialCloudReady || _hasOfflineMatrixCache || _liveMatrixHits >= 2) {
        scheduleSantriRender();
      }
    };

    db.ref(`${root}/asramaMatrix`).on('value', snap => {
      asramaMatrixData = snap.val() || {};
      _liveMatrixHits += 1;
      queueLocalCacheSet('ppnu_cached_asramaMatrix', asramaMatrixData, 1200000);
      triggerAfterLive(true);
    });
    db.ref(`${root}/mdnuMatrix`).on('value', snap => {
      mdnuMatrixData = snap.val() || {};
      _liveMatrixHits += 1;
      queueLocalCacheSet('ppnu_cached_mdnuMatrix', mdnuMatrixData, 1200000);
      triggerAfterLive(true);
    });
    db.ref(`${root}/manualCellOverrides`).on('value', snap => {
      manualCellOverrides = snap.val() || {};
      queueLocalCacheSet('ppnu_cached_manualCellOverrides', manualCellOverrides);
      triggerAfterLive(false);
    });
    db.ref(`${root}/permissionDetailsMap`).on('value', snap => {
      permissionDetailsMap = snap.val() || {};
      queueLocalCacheSet('ppnu_cached_permissionDetailsMap', permissionDetailsMap);
      triggerAfterLive(false);
    });

    // Pastikan jika static batch selesai belakangan, UI tetap langsung diperbarui
    staticBatchPromise.catch(err => console.warn('Static batch santri warning:', err));
  } catch (err) {
    console.warn('Firebase init santri:', err);
  }
}

function toggleMobileSidebarSantri(forceOpen) {
  const sidebar = document.getElementById('santriSidebar');
  const backdrop = document.getElementById('mobileSidebarBackdropSantri');
  const openBtn = document.getElementById('btnOpenMobileSidebarSantri');
  if (!sidebar || !backdrop) return;
  const isCurrentlyOpen = !sidebar.classList.contains('-translate-x-full');
  const shouldOpen = (typeof forceOpen === 'boolean') ? forceOpen : !isCurrentlyOpen;
  if (shouldOpen) {
    sidebar.classList.remove('-translate-x-full');
    sidebar.classList.add('translate-x-0');
    backdrop.classList.remove('hidden');
    if (openBtn) openBtn.setAttribute('aria-expanded', 'true');
    if (window.innerWidth < 1024) document.body.style.overflow = 'hidden';
  } else {
    sidebar.classList.add('-translate-x-full');
    sidebar.classList.remove('translate-x-0');
    backdrop.classList.add('hidden');
    if (openBtn) openBtn.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  }
}

function toggleSantriSidebar() {
  const sidebar = document.getElementById('santriSidebar');
  if (!sidebar) return;
  const isCollapsed = sidebar.classList.toggle('is-collapsed');
  try { localStorage.setItem('ppnu_santri_sidebar_collapsed', isCollapsed ? '1' : '0'); } catch (e) {}
}

document.addEventListener('DOMContentLoaded', () => {
  try {
    if (localStorage.getItem('ppnu_santri_sidebar_collapsed') === '1') {
      const sidebar = document.getElementById('santriSidebar');
      if (sidebar) sidebar.classList.add('is-collapsed');
    }
  } catch (e) {}
});

window.addEventListener('resize', () => {
  if (window.innerWidth >= 1024) {
    const backdrop = document.getElementById('mobileSidebarBackdropSantri');
    if (backdrop) backdrop.classList.add('hidden');
    document.body.style.overflow = '';
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  togglePeriodPicker('asrama', true);
  togglePeriodPicker('mdnu', true);
  toggleMobileSidebarSantri(false);
  if (typeof tutupModalDetail === 'function') tutupModalDetail();
});

function switchSantriTab(tab, opts) {
  currentSantriTab = tab;
  toggleMobileSidebarSantri(false);
  const btnAsr = document.getElementById('tabBtnAsrama');
  const btnMdn = document.getElementById('tabBtnMDNU');
  const btnKrt = document.getElementById('tabBtnKartu');
  const panelAsr = document.getElementById('panelAsrama');
  const panelMdn = document.getElementById('panelMDNU');
  const panelKrt = document.getElementById('panelKartu');
  const titleEl = document.getElementById('topbarPageTitleSantri');

  const titles = { asrama: 'Master Asrama', mdnu: 'Master MDNU', kartu: 'Kartu Santri' };
  if (titleEl && titles[tab]) titleEl.textContent = titles[tab];

  const activeClass = "sidebar-nav-btn w-full min-h-[44px] px-3 py-2.5 rounded-lg transition flex items-center gap-3 text-xs font-semibold bg-emerald-700 text-white shadow-xs";
  const inactiveClass = "sidebar-nav-btn w-full min-h-[44px] px-3 py-2.5 rounded-lg transition flex items-center gap-3 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white";

  if (btnAsr) btnAsr.className = (tab === 'asrama') ? activeClass : inactiveClass;
  if (btnMdn) btnMdn.className = (tab === 'mdnu') ? activeClass : inactiveClass;
  if (btnKrt) btnKrt.className = (tab === 'kartu') ? activeClass : inactiveClass;

  const skipRender = Boolean(opts && opts.skipRender);
  if (tab === 'asrama') {
    if (panelAsr) panelAsr.classList.remove('hidden');
    if (panelMdn) panelMdn.classList.add('hidden');
    if (panelKrt) panelKrt.classList.add('hidden');
    if (!skipRender) renderAsramaSpreadsheet();
  } else if (tab === 'mdnu') {
    if (panelMdn) panelMdn.classList.remove('hidden');
    if (panelAsr) panelAsr.classList.add('hidden');
    if (panelKrt) panelKrt.classList.add('hidden');
    if (!skipRender) renderMDNUSpreadsheet();
  } else if (tab === 'kartu') {
    if (panelKrt) panelKrt.classList.remove('hidden');
    if (panelAsr) panelAsr.classList.add('hidden');
    if (panelMdn) panelMdn.classList.add('hidden');
    if (!skipRender) {
      renderPeriodTabsKartu();
      renderClassTabsKartu();
      renderKartuSantri();
    }
  }
}

function handleSearchFilter() {
  searchQuery = (document.getElementById('inputSearchSantri')?.value || '').toLowerCase().trim();
  if (currentSantriTab === 'asrama') renderAsramaSpreadsheet();
  else if (currentSantriTab === 'mdnu') renderMDNUSpreadsheet();
  else if (currentSantriTab === 'kartu') renderKartuSantri();
}
