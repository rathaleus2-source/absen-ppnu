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

function getNormalizedSemesterConfig() {
  return (window.PPNUStorageAdapter && window.PPNUStorageAdapter.normalizeSemesterConfig)
    ? window.PPNUStorageAdapter.normalizeSemesterConfig(semesterConfig)
    : {
        activeSemesterId: 'sem1_2026',
        semesters: [
          { id: 'sem1_2026', label: 'Semester 1 (2026/2027)', shortLabel: 'Semester 1', asramaStart: '2026-07-14', mdnuStart: '2026-07-18', endDate: '2026-11-30', status: 'closed' },
          { id: 'sem2_2026', label: 'Semester 2 (2026/2027)', shortLabel: 'Semester 2', asramaStart: '2026-12-01', mdnuStart: '2026-12-01', endDate: '', status: 'upcoming' },
        ],
      };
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

  if (tabParam === 'mdnu') {
    switchSantriTab('mdnu');
  } else if (tabParam === 'kartu') {
    switchSantriTab('kartu');
  } else {
    switchSantriTab('asrama');
  }

  if (autoPin) {
    setTimeout(() => {
      bukaModalDetail(autoPin.toUpperCase().trim());
    }, 250);
  }
});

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

// Urutan Hierarki Kelas Resmi Pesantren: 2UA > 1UA > 2WA > 1WA > 2AA > 2UB > 2WB > 1WB
const classOrder = ['2UA', '1UA', '2WA', '1WA', '2AA', '2UB', '2WB', '1WB'];
function getClassPriority(pin) {
  const p = String(pin || '').toUpperCase().trim();
  for (let i = 0; i < classOrder.length; i++) {
    if (p.startsWith(classOrder[i])) return i;
  }
  return 999;
}

/**
 * Standar Pembanding Urutan Santri PPNU:
 * 1. Hierarki jenjang kelas: 2UA > 1UA > 2WA > 1WA > 2AA
 * 2. Di dalam kelas yang sama, urut nomor PIN ascending (2UA01, 2UA02, ...)
 */
function compareSantri(a, b) {
  const pinA = String(a?.pin || a || '').toUpperCase().trim();
  const pinB = String(b?.pin || b || '').toUpperCase().trim();
  const prioA = getClassPriority(pinA);
  const prioB = getClassPriority(pinB);
  if (prioA !== prioB) {
    return prioA - prioB;
  }
  return pinA.localeCompare(pinB, undefined, { numeric: true, sensitivity: 'base' });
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

function matchSantriClass(s, filterKelas) {
  if (!filterKelas || filterKelas === 'all') return true;
  const cleanTarget = String(filterKelas).toUpperCase().trim();
  const pin = String(s?.pin || '').toUpperCase().trim();
  if (pin && pin !== '-' && pin.substring(0, cleanTarget.length) === cleanTarget) {
    return true;
  }
  if (window.PPNUSantriStore && window.PPNUSantriStore.matchClass) {
    return window.PPNUSantriStore.matchClass(s, filterKelas);
  }
  if (s?.kelas) {
    const k = String(s.kelas).toUpperCase();
    const isPutriText = /\bB\b|PUTRI/.test(k);
    if (cleanTarget === '1UA' && !isPutriText && k.includes('1') && k.includes('ULYA')) return true;
    if (cleanTarget === '2UA' && !isPutriText && k.includes('2') && k.includes('ULYA')) return true;
    if (cleanTarget === '1WA' && !isPutriText && k.includes('1') && k.includes('WUSTHO')) return true;
    if (cleanTarget === '2WA' && !isPutriText && k.includes('2') && k.includes('WUSTHO')) return true;
    if (cleanTarget === '2AA' && !isPutriText && k.includes('2') && k.includes('AWALIYAH')) return true;
    if (cleanTarget === '2UB' && isPutriText && k.includes('2') && k.includes('ULYA')) return true;
    if (cleanTarget === '2WB' && isPutriText && k.includes('2') && k.includes('WUSTHO')) return true;
    if (cleanTarget === '1WB' && isPutriText && k.includes('1') && k.includes('WUSTHO')) return true;
    if (k === cleanTarget) return true;
  }
  return false;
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
function scheduleSantriRender() {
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
  }, 60);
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

    // Listen Frozen Date, Holidays, Semester Config & Archives
    db.ref(`${root}/frozenUntilDate`).on('value', snap => {
      const val = snap.val();
      if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val)) {
        cloudFrozenUntilDate = val;
        safeLocalCacheSet('ppnu_cached_frozenUntilDate', val);
      } else {
        cloudFrozenUntilDate = null;
        try { localStorage.removeItem('ppnu_cached_frozenUntilDate'); } catch (e) {}
      }
      if (window.PPNUStorageAdapter && window.PPNUStorageAdapter.setFrozenUntilDate) {
        window.PPNUStorageAdapter.setFrozenUntilDate(getSantriFrozenDate());
      }
      populateMonthDropdowns();
      scheduleSantriRender();
    });
    db.ref(`${root}/holidays`).on('value', snap => {
      holidaysData = snap.val() || {};
      safeLocalCacheSet('ppnu_cached_holidays', holidaysData);
      scheduleSantriRender();
    });
    db.ref(`${root}/semesterConfig`).on('value', snap => {
      const rawVal = snap.val();
      if (rawVal && typeof rawVal === 'object') {
        semesterConfig = rawVal;
        if (window.PPNUAsramaPutriRules) PPNUAsramaPutriRules.setStartDateFromSemesterConfig(semesterConfig);
        safeLocalCacheSet('ppnu_cached_semesterConfig', semesterConfig);
        const cfg = getNormalizedSemesterConfig();
        const validPeriod = currentPeriodKartu === 'all' || (currentPeriodKartu.startsWith('sem:') && cfg.semesters.some(s => `sem:${s.id}` === currentPeriodKartu));
        if (!validPeriod) currentPeriodKartu = `sem:${cfg.activeSemesterId}`;
      }
      populateMonthDropdowns();
      scheduleSantriRender();
    });
    db.ref(`${root}/semesterArchives`).on('value', snap => {
      semesterArchives = snap.val() || {};
      safeLocalCacheSet('ppnu_cached_semesterArchives', semesterArchives);
      scheduleSantriRender();
    });

    // Listen Status Santri
    db.ref(`${root}/statusSantriAsrama`).on('value', snap => {
      statusSantriAsrama = snap.val() || {};
      safeLocalCacheSet('ppnu_cached_statusAsrama', statusSantriAsrama);
      scheduleSantriRender();
    });
    db.ref(`${root}/statusSantriMDNU`).on('value', snap => {
      statusSantriMDNU = snap.val() || {};
      safeLocalCacheSet('ppnu_cached_statusMDNU', statusSantriMDNU);
      scheduleSantriRender();
    });
    db.ref(`${root}/tglMulaiLajuSantri`).on('value', snap => {
      tglMulaiLajuSantri = snap.val() || {};
      safeLocalCacheSet('ppnu_cached_tglMulaiLajuSantri', tglMulaiLajuSantri);
      scheduleSantriRender();
    });
    db.ref(`${root}/tanggalMulaiSantri`).on('value', snap => {
      tanggalMulaiSantri = snap.val() || {};
      safeLocalCacheSet('ppnu_cached_tanggalMulaiSantri', tanggalMulaiSantri);
      scheduleSantriRender();
    });
    db.ref(`${root}/cutiSantri`).on('value', snap => {
      cutiSantri = snap.val() || {};
      safeLocalCacheSet('ppnu_cached_cutiSantri', cutiSantri);
      scheduleSantriRender();
    });
    db.ref(`${root}/dispensasiSantri`).on('value', snap => {
      dispensasiSantri = snap.val() || {};
      safeLocalCacheSet('ppnu_cached_dispensasiSantri', dispensasiSantri);
      scheduleSantriRender();
    });

    // Listen Matrix Asrama & MDNU (batas 1.2M karakter agar tidak menabrak kuota 5 MB HP)
    db.ref(`${root}/asramaMatrix`).on('value', snap => {
      asramaMatrixData = snap.val() || {};
      safeLocalCacheSet('ppnu_cached_asramaMatrix', asramaMatrixData, 1200000);
      populateMonthDropdowns();
      scheduleSantriRender();
    });
    db.ref(`${root}/mdnuMatrix`).on('value', snap => {
      mdnuMatrixData = snap.val() || {};
      safeLocalCacheSet('ppnu_cached_mdnuMatrix', mdnuMatrixData, 1200000);
      populateMonthDropdowns();
      scheduleSantriRender();
    });

    // Listen Overrides & Permissions
    db.ref(`${root}/manualCellOverrides`).on('value', snap => {
      manualCellOverrides = snap.val() || {};
      safeLocalCacheSet('ppnu_cached_manualCellOverrides', manualCellOverrides);
      scheduleSantriRender();
    });
    db.ref(`${root}/permissionDetailsMap`).on('value', snap => {
      permissionDetailsMap = snap.val() || {};
      safeLocalCacheSet('ppnu_cached_permissionDetailsMap', permissionDetailsMap);
      scheduleSantriRender();
    });
    db.ref(`${root}/specialLiburAsrama`).on('value', snap => {
      specialLiburAsrama = snap.val() || {};
      safeLocalCacheSet('ppnu_cached_specialLiburAsrama', specialLiburAsrama);
      scheduleSantriRender();
    });
    db.ref(`${root}/settingMalamSabtuPerTanggal`).on('value', snap => {
      settingMalamSabtuPerTanggal = snap.val() || {};
      safeLocalCacheSet('ppnu_cached_settingMalamSabtu', settingMalamSabtuPerTanggal);
      scheduleSantriRender();
    });

    // Listen Master Santri (dataSantriInduk / santriList)
    db.ref(`${root}/dataSantriInduk`).on('value', snap => {
      const val = snap.val();
      if (val) {
        const arr = Array.isArray(val) ? val : Object.values(val);
        rawSantriList = arr.filter(s => s.pin && s.pin !== '-').map(s => {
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
        safeLocalCacheSet('ppnu_cached_santriList', rawSantriList);
        scheduleSantriRender();
      }
    });

    db.ref(`${root}/santriList`).on('value', snap => {
      if (!rawSantriList || rawSantriList.length === 0) {
        if (snap.exists() && Array.isArray(snap.val())) {
          rawSantriList = snap.val().map(s => {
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
          safeLocalCacheSet('ppnu_cached_santriList', rawSantriList);
          scheduleSantriRender();
        }
      }
    });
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

function switchSantriTab(tab) {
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

  if (tab === 'asrama') {
    if (panelAsr) panelAsr.classList.remove('hidden');
    if (panelMdn) panelMdn.classList.add('hidden');
    if (panelKrt) panelKrt.classList.add('hidden');
    renderAsramaSpreadsheet();
  } else if (tab === 'mdnu') {
    if (panelMdn) panelMdn.classList.remove('hidden');
    if (panelAsr) panelAsr.classList.add('hidden');
    if (panelKrt) panelKrt.classList.add('hidden');
    renderMDNUSpreadsheet();
  } else if (tab === 'kartu') {
    if (panelKrt) panelKrt.classList.remove('hidden');
    if (panelAsr) panelAsr.classList.add('hidden');
    if (panelMdn) panelMdn.classList.add('hidden');
    renderPeriodTabsKartu();
    renderClassTabsKartu();
    renderKartuSantri();
  }
}

function handleSearchFilter() {
  searchQuery = (document.getElementById('inputSearchSantri')?.value || '').toLowerCase().trim();
  if (currentSantriTab === 'asrama') renderAsramaSpreadsheet();
  else if (currentSantriTab === 'mdnu') renderMDNUSpreadsheet();
  else if (currentSantriTab === 'kartu') renderKartuSantri();
}
