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
let currentPeriodKartu = 'sem:sem1_2026';
let userSelectedAsramaMonth = false;
let userSelectedMDNUMonth = false;

let searchQuery = '';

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

const _periodOptionsCache = { asrama: [], mdnu: [] };

function parsePeriodOptionMeta(opt) {
  const raw = String(opt?.label || opt?.value || '').trim();
  const cleaned = raw
    .replace(/[\u2B50\u{1F300}-\u{1FAFF}\uFE0F]/gu, '')
    .replace(/\s*\u2014\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  let badgeText = '';
  let badgeTone = 'slate';
  let body = cleaned;

  if (/\(Bulan Berjalan\)/i.test(body)) {
    badgeText = 'Berjalan';
    badgeTone = 'emerald';
    body = body.replace(/\(Bulan Berjalan\)/gi, '').trim();
  } else if (/\(Belum Mulai\)/i.test(body)) {
    badgeText = 'Belum Mulai';
    badgeTone = 'slate';
    body = body.replace(/\(Belum Mulai\)/gi, '').trim();
  } else if (/\(Terkunci\)/i.test(body)) {
    badgeText = 'Terkunci';
    badgeTone = 'locked';
    body = body.replace(/\(Terkunci\)/gi, '').trim();
  } else if (/\bAktif\b/i.test(body)) {
    badgeText = 'Aktif';
    badgeTone = 'emerald';
    body = body.replace(/\bAktif\b/gi, '').trim();
  }

  const rangeMatch = body.match(/\(([^)]+)\)\s*$/);
  const subtitle = rangeMatch ? rangeMatch[1].trim() : '';
  const shortTitle = rangeMatch ? body.replace(/\s*\([^)]+\)\s*$/, '').trim() : body;
  const section = (opt?.group === 'semester' || opt?.group === 'combined') ? 'semester' : 'month';

  return { value: opt?.value || '', shortTitle: shortTitle || body || opt?.value || '', subtitle, badgeText, badgeTone, section };
}

function renderCustomPeriodPicker(cat, options, selectedVal) {
  const isAsr = (cat === 'asrama');
  const menuEl = document.getElementById(isAsr ? 'periodMenuAsrama' : 'periodMenuMDNU');
  const labelEl = document.getElementById(isAsr ? 'periodBtnLabelAsrama' : 'periodBtnLabelMDNU');
  if (!menuEl) return;

  _periodOptionsCache[cat] = Array.isArray(options) ? options : [];
  const parsed = _periodOptionsCache[cat].map(parsePeriodOptionMeta);
  const activeItem = parsed.find(p => p.value === selectedVal) || parsed[0];
  if (labelEl && activeItem) labelEl.textContent = activeItem.shortTitle;

  const renderBadge = (item) => {
    if (!item.badgeText) return '';
    if (item.badgeTone === 'emerald') {
      return `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 shrink-0">${item.badgeText}</span>`;
    }
    return `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 shrink-0">${item.badgeText}</span>`;
  };

  const renderRow = (item) => {
    const isSelected = (item.value === selectedVal);
    const rowCls = isSelected ? 'bg-emerald-50 text-emerald-950' : 'hover:bg-slate-50 text-slate-800';
    const checkSvg = isSelected
      ? `<svg class="w-4 h-4 text-emerald-700 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"/></svg>`
      : `<span class="w-4 shrink-0"></span>`;
    const subHtml = item.subtitle ? `<span class="block text-[10.5px] font-medium text-slate-500 truncate">${item.subtitle}</span>` : '';
    return `
      <button type="button" role="option" aria-selected="${isSelected ? 'true' : 'false'}"
        onclick="selectPeriodOption('${cat}', '${item.value}')"
        class="w-full min-h-[40px] px-3 py-2 flex items-center justify-between gap-2 text-left transition ${rowCls}">
        <span class="flex items-center gap-2 min-w-0">
          ${checkSvg}
          <span class="min-w-0">
            <span class="block text-xs font-bold truncate">${item.shortTitle}</span>
            ${subHtml}
          </span>
        </span>
        ${renderBadge(item)}
      </button>`;
  };

  const semItems = parsed.filter(p => p.section === 'semester');
  const monthItems = parsed.filter(p => p.section === 'month');
  let html = '';
  if (semItems.length > 0) {
    html += `<div class="px-3 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Rekap Semester</div>` + semItems.map(renderRow).join('');
  }
  if (semItems.length > 0 && monthItems.length > 0) html += `<div class="border-t border-slate-100 my-1.5"></div>`;
  if (monthItems.length > 0) {
    html += `<div class="px-3 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Per Bulan</div>` + monthItems.map(renderRow).join('');
  }
  menuEl.innerHTML = html;
}

function togglePeriodPicker(cat, forceClose) {
  const other = (cat === 'asrama') ? 'mdnu' : 'asrama';
  if (!forceClose) togglePeriodPicker(other, true);

  const isAsr = (cat === 'asrama');
  const menuEl = document.getElementById(isAsr ? 'periodMenuAsrama' : 'periodMenuMDNU');
  const btnEl = document.getElementById(isAsr ? 'periodBtnAsrama' : 'periodBtnMDNU');
  const chevEl = document.getElementById(isAsr ? 'periodBtnChevronAsrama' : 'periodBtnChevronMDNU');
  if (!menuEl || !btnEl) return;

  const isHidden = menuEl.classList.contains('hidden');
  const shouldOpen = forceClose ? false : isHidden;
  menuEl.classList.toggle('hidden', !shouldOpen);
  btnEl.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
  if (chevEl) chevEl.classList.toggle('rotate-180', shouldOpen);
}

function selectPeriodOption(cat, value) {
  const isAsr = (cat === 'asrama');
  const selEl = document.getElementById(isAsr ? 'selectMonthAsrama' : 'selectMonthMDNU');
  if (selEl) selEl.value = value;
  if (isAsr) userSelectedAsramaMonth = true;
  else userSelectedMDNUMonth = true;
  togglePeriodPicker(cat, true);
  renderCustomPeriodPicker(cat, _periodOptionsCache[cat], value);
  if (isAsr) renderAsramaSpreadsheet();
  else renderMDNUSpreadsheet();
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-period-picker="asrama"]')) togglePeriodPicker('asrama', true);
  if (!e.target.closest('[data-period-picker="mdnu"]')) togglePeriodPicker('mdnu', true);
});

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
        includeMonths: true,
        includeCombined: true,
      })
    : [{ value: defaultSemVal, label: `⭐ ${activeSem.shortLabel || activeSem.label}` }];

  const html = options.map(o => `<option value="${o.value}">${o.label}</option>`).join('');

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

    // Listen Holidays, Semester Config & Archives
    db.ref(`${root}/holidays`).on('value', snap => {
      holidaysData = snap.val() || {};
      scheduleSantriRender();
    });
    db.ref(`${root}/semesterConfig`).on('value', snap => {
      const rawVal = snap.val();
      if (rawVal && typeof rawVal === 'object') {
        semesterConfig = rawVal;
        try { localStorage.setItem('ppnu_cached_semesterConfig', JSON.stringify(semesterConfig)); } catch (e) {}
        const cfg = getNormalizedSemesterConfig();
        const validPeriod = currentPeriodKartu === 'all' || (currentPeriodKartu.startsWith('sem:') && cfg.semesters.some(s => `sem:${s.id}` === currentPeriodKartu));
        if (!validPeriod) currentPeriodKartu = `sem:${cfg.activeSemesterId}`;
      }
      populateMonthDropdowns();
      scheduleSantriRender();
    });
    db.ref(`${root}/semesterArchives`).on('value', snap => {
      semesterArchives = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_semesterArchives', JSON.stringify(semesterArchives)); } catch (e) {}
      scheduleSantriRender();
    });

    // Listen Status Santri
    db.ref(`${root}/statusSantriAsrama`).on('value', snap => {
      statusSantriAsrama = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_statusAsrama', JSON.stringify(statusSantriAsrama)); } catch (e) {}
      scheduleSantriRender();
    });
    db.ref(`${root}/statusSantriMDNU`).on('value', snap => {
      statusSantriMDNU = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_statusMDNU', JSON.stringify(statusSantriMDNU)); } catch (e) {}
      scheduleSantriRender();
    });
    db.ref(`${root}/tglMulaiLajuSantri`).on('value', snap => {
      tglMulaiLajuSantri = snap.val() || {};
      scheduleSantriRender();
    });
    db.ref(`${root}/tanggalMulaiSantri`).on('value', snap => {
      tanggalMulaiSantri = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_tanggalMulaiSantri', JSON.stringify(tanggalMulaiSantri)); } catch (e) {}
      scheduleSantriRender();
    });
    db.ref(`${root}/cutiSantri`).on('value', snap => {
      cutiSantri = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_cutiSantri', JSON.stringify(cutiSantri)); } catch (e) {}
      scheduleSantriRender();
    });
    db.ref(`${root}/dispensasiSantri`).on('value', snap => {
      dispensasiSantri = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_dispensasiSantri', JSON.stringify(dispensasiSantri)); } catch (e) {}
      scheduleSantriRender();
    });

    // Listen Matrix Asrama & MDNU
    db.ref(`${root}/asramaMatrix`).on('value', snap => {
      asramaMatrixData = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_asramaMatrix', JSON.stringify(asramaMatrixData)); } catch (e) {}
      populateMonthDropdowns();
      scheduleSantriRender();
    });
    db.ref(`${root}/mdnuMatrix`).on('value', snap => {
      mdnuMatrixData = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_mdnuMatrix', JSON.stringify(mdnuMatrixData)); } catch (e) {}
      populateMonthDropdowns();
      scheduleSantriRender();
    });

    // Listen Overrides & Permissions
    db.ref(`${root}/manualCellOverrides`).on('value', snap => {
      manualCellOverrides = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_manualCellOverrides', JSON.stringify(manualCellOverrides)); } catch (e) {}
      scheduleSantriRender();
    });
    db.ref(`${root}/permissionDetailsMap`).on('value', snap => {
      permissionDetailsMap = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_permissionDetailsMap', JSON.stringify(permissionDetailsMap)); } catch (e) {}
      scheduleSantriRender();
    });
    db.ref(`${root}/specialLiburAsrama`).on('value', snap => {
      specialLiburAsrama = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_specialLiburAsrama', JSON.stringify(specialLiburAsrama)); } catch (e) {}
      scheduleSantriRender();
    });
    db.ref(`${root}/settingMalamSabtuPerTanggal`).on('value', snap => {
      settingMalamSabtuPerTanggal = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_settingMalamSabtu', JSON.stringify(settingMalamSabtuPerTanggal)); } catch (e) {}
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
        try { localStorage.setItem('ppnu_cached_santriList', JSON.stringify(rawSantriList)); } catch (e) {}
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
          try { localStorage.setItem('ppnu_cached_santriList', JSON.stringify(rawSantriList)); } catch (e) {}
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
