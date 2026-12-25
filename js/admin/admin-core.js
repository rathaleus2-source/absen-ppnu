/**
 * admin-core.js - State, Auth, Firebase Sync & Navigasi Portal Superadmin
 */
let adminFirebaseApp = null;
let db = null;
let currentAdminTab = 'asrama';
let filterSantriIndukActive = 'all';
let cloudFrozenUntilDate = null;
let dataSantriIndukKeyByPin = {};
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
let takzirDetailsMap = {};
let specialLiburAsrama = {};
let settingMalamSabtuPerTanggal = {};
let semesterConfig = null;
let semesterArchives = {};
let userSelectedAsramaMonth = false;
let userSelectedMDNUMonth = false;

let activeCellEdit = null; // { category, pin, dateISO, sessionKey, santriName }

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

function getAdminTodayISO() {
  if (window.PPNURules && window.PPNURules.getWIBTime) {
    return window.PPNURules.getWIBTime().dateISO;
  }
  return new Date().toISOString().slice(0, 10);
}

document.addEventListener('DOMContentLoaded', () => {
  loadOfflineFirstData();
  updateFrozenControlUI();
  populateMonthDropdowns();
  initFirebaseAdmin();
  startLiveClock();
  checkAuthSession();
});

function loadOfflineFirstData() {
  try {
    const cachedFrozen = localStorage.getItem('ppnu_cached_frozenUntilDate');
    if (cachedFrozen && /^\d{4}-\d{2}-\d{2}$/.test(cachedFrozen)) {
      cloudFrozenUntilDate = cachedFrozen;
    }
    if (window.PPNUStorageAdapter && window.PPNUStorageAdapter.setFrozenUntilDate) {
      window.PPNUStorageAdapter.setFrozenUntilDate(getFrozenDate());
    }
    const cachedSantri = localStorage.getItem('ppnu_cached_santriList');
    const cachedAsrama = localStorage.getItem('ppnu_cached_statusAsrama');
    const cachedMDNU = localStorage.getItem('ppnu_cached_statusMDNU');
    const cachedTglMulai = localStorage.getItem('ppnu_cached_tanggalMulaiSantri');
    if (cachedTglMulai) tanggalMulaiSantri = JSON.parse(cachedTglMulai);
    const cachedCuti = localStorage.getItem('ppnu_cached_cutiSantri');
    if (cachedCuti) cutiSantri = JSON.parse(cachedCuti);
    const cachedDisp = localStorage.getItem('ppnu_cached_dispensasiSantri');
    if (cachedDisp) dispensasiSantri = JSON.parse(cachedDisp);
    const cachedSemCfg = localStorage.getItem('ppnu_cached_semesterConfig');
    if (cachedSemCfg) semesterConfig = JSON.parse(cachedSemCfg);
    const cachedSemArc = localStorage.getItem('ppnu_cached_semesterArchives');
    if (cachedSemArc) semesterArchives = JSON.parse(cachedSemArc);

    if (cachedSantri) {
      rawSantriList = JSON.parse(cachedSantri);
      statusSantriAsrama = cachedAsrama ? JSON.parse(cachedAsrama) : {};
      statusSantriMDNU = cachedMDNU ? JSON.parse(cachedMDNU) : {};
    } else if (window.PPNU_INITIAL_SEED) {
      rawSantriList = (window.PPNU_INITIAL_SEED.santriList || []).map(s => {
        const pin = String(s.pin || '').toUpperCase().trim();
        const kelas = s.kelas || (window.PPNUSantriStore ? window.PPNUSantriStore.extractClassFromPin(pin) : (pin && pin !== '-' ? pin.substring(0, 3) : '-'));
        return {
          pin: pin || '-',
          nama: s.nama || pin,
          name: s.nama || pin,
          kelas,
          kamar: s.kamar || '-',
          status: s.status || 'mukim',
          tglBoyong: s.tglBoyong || '',
          tglMulaiLaju: s.tglMulaiLaju || ''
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
    if (cachedOvr) manualCellOverrides = JSON.parse(cachedOvr);
    if (cachedPerm) permissionDetailsMap = JSON.parse(cachedPerm);
    if (cachedSabtu) settingMalamSabtuPerTanggal = JSON.parse(cachedSabtu);
    if (cachedLiburAsr) specialLiburAsrama = JSON.parse(cachedLiburAsr);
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
      const kelas = s.kelas || (window.PPNUSantriStore ? window.PPNUSantriStore.extractClassFromPin(pin) : (pin && pin !== '-' ? pin.substring(0, 3) : '-'));
      return {
        pin: pin || '-',
        nama: s.nama || pin,
        name: s.nama || pin,
        kelas,
        kamar: s.kamar || '-',
        status: s.status || 'mukim',
        tglBoyong: s.tglBoyong || '',
        tglMulaiLaju: s.tglMulaiLaju || ''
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


function hasAdminMatrixDataForMonth(matrix, ym) {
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
  } else if (/\(Arsip\)/i.test(body)) {
    badgeText = 'Arsip';
    badgeTone = 'slate';
    body = body.replace(/\(Arsip\)/gi, '').trim();
  } else if (/\bAktif\b/i.test(body)) {
    badgeText = 'Aktif';
    badgeTone = 'emerald';
    body = body.replace(/\bAktif\b/gi, '').trim();
  }

  const rangeMatch = body.match(/\(([^)]+)\)\s*$/);
  const subtitle = rangeMatch ? rangeMatch[1].trim() : '';
  const shortTitle = rangeMatch ? body.replace(/\s*\([^)]+\)\s*$/, '').trim() : body;

  const section = (opt?.group === 'semester' || opt?.group === 'combined') ? 'semester' : 'month';
  return {
    value: opt?.value || '',
    shortTitle: shortTitle || body || opt?.value || '',
    subtitle,
    badgeText,
    badgeTone,
    section
  };
}

function renderCustomPeriodPicker(cat, options, selectedVal) {
  const isAsr = (cat === 'asrama');
  const menuEl = document.getElementById(isAsr ? 'periodMenuAsrama' : 'periodMenuMDNU');
  const labelEl = document.getElementById(isAsr ? 'periodBtnLabelAsrama' : 'periodBtnLabelMDNU');
  if (!menuEl) return;

  _periodOptionsCache[cat] = Array.isArray(options) ? options : [];
  const parsed = _periodOptionsCache[cat].map(parsePeriodOptionMeta);
  const activeItem = parsed.find(p => p.value === selectedVal) || parsed[0];
  if (labelEl && activeItem) {
    labelEl.textContent = activeItem.shortTitle;
  }

  const renderBadge = (item) => {
    if (!item.badgeText) return '';
    if (item.badgeTone === 'emerald') {
      return `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 shrink-0">${item.badgeText}</span>`;
    }
    if (item.badgeTone === 'locked') {
      return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 shrink-0"><svg class="w-2.5 h-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>${item.badgeText}</span>`;
    }
    return `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 shrink-0">${item.badgeText}</span>`;
  };

  const renderRow = (item) => {
    const isSelected = (item.value === selectedVal);
    const rowCls = isSelected
      ? 'bg-emerald-50 text-emerald-950'
      : 'hover:bg-slate-50 text-slate-800';
    const checkSvg = isSelected
      ? `<svg class="w-4 h-4 text-emerald-700 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"/></svg>`
      : `<span class="w-4 shrink-0"></span>`;
    const subHtml = item.subtitle
      ? `<span class="block text-[10.5px] font-medium text-slate-500 truncate">${item.subtitle}</span>`
      : '';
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
    html += `<div class="px-3 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Rekap Semester</div>`;
    html += semItems.map(renderRow).join('');
  }
  if (semItems.length > 0 && monthItems.length > 0) {
    html += `<div class="border-t border-slate-100 my-1.5"></div>`;
  }
  if (monthItems.length > 0) {
    html += `<div class="px-3 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Per Bulan</div>`;
    html += monthItems.map(renderRow).join('');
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
  if (typeof adminShowDailyDetail !== 'undefined') adminShowDailyDetail[isAsr ? 'asrama' : 'mdnu'] = false;
  const selEl = document.getElementById(isAsr ? 'selectMonthAsrama' : 'selectMonthMDNU');
  if (selEl) selEl.value = value;
  if (isAsr) {
    userSelectedAsramaMonth = true;
  } else {
    userSelectedMDNUMonth = true;
  }
  togglePeriodPicker(cat, true);
  renderCustomPeriodPicker(cat, _periodOptionsCache[cat], value);
  if (isAsr) {
    renderAsramaSpreadsheet();
  } else {
    renderMDNUSpreadsheet();
  }
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-period-picker="asrama"]')) togglePeriodPicker('asrama', true);
  if (!e.target.closest('[data-period-picker="mdnu"]')) togglePeriodPicker('mdnu', true);
});

function populateMonthDropdowns() {
  const selAsr = document.getElementById('selectMonthAsrama');
  const selMdn = document.getElementById('selectMonthMDNU');
  const selSabtu = document.getElementById('selectBulanMalamSabtu');
  if (!selAsr && !selMdn && !selSabtu) return;

  const cfg = getNormalizedSemesterConfig();
  const todayISO = getAdminTodayISO();
  const frozenDate = getFrozenDate();
  const activeMonthKey = todayISO.slice(0, 7);
  const activeSem = (window.PPNUStorageAdapter && window.PPNUStorageAdapter.getActiveSemester)
    ? window.PPNUStorageAdapter.getActiveSemester(cfg)
    : cfg.semesters[0];
  const defaultSemVal = `sem:${activeSem.id}`;

  const options = (window.PPNUStorageAdapter && window.PPNUStorageAdapter.buildPeriodDropdownOptions)
    ? window.PPNUStorageAdapter.buildPeriodDropdownOptions({
        config: cfg,
        todayISO,
        frozenUntilDate: frozenDate,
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
    const monthHasData = hasAdminMatrixDataForMonth(matrix, activeMonthKey);
    if (activeSem.status === 'closed' || !monthHasData) {
      sel.value = defaultSemVal;
    } else if (options.some(o => o.value === activeMonthKey)) {
      sel.value = activeMonthKey;
    } else {
      sel.value = defaultSemVal;
    }
    renderCustomPeriodPicker(cat, options, sel.value);
  });

  if (selSabtu) {
    const monthOnly = options.filter(o => o.group === 'active_month' || o.group === 'month');
    const prevVal = selSabtu.value;
    selSabtu.innerHTML = monthOnly.map(o => `<option value="${o.value}">${o.label}</option>`).join('');
    if (prevVal && monthOnly.some(m => m.value === prevVal)) {
      selSabtu.value = prevVal;
    } else if (monthOnly.length > 0) {
      selSabtu.value = monthOnly[0].value;
    }
  }
}

function startLiveClock() {
  const clockEl = document.getElementById('liveClockAdmin');
  const update = () => {
    const d = window.SessionRules ? window.SessionRules.getWIBDate() : new Date();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    if (clockEl) clockEl.textContent = `${hh}:${mm}:${ss} WIB`;
  };
  update();
  setInterval(update, 1000);
}


function toggleExtraFilterPanel(type) {
  const id = (type === 'asrama') ? 'extraFilterAsrama' : 'extraFilterMDNU';
  const el = document.getElementById(id);
  if (el) el.classList.toggle('hidden');
}

function toggleMobileSidebar(forceOpen) {
  const sidebar = document.getElementById('adminSidebar');
  const backdrop = document.getElementById('mobileSidebarBackdrop');
  const openBtn = document.getElementById('btnOpenMobileSidebar');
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

window.addEventListener('resize', () => {
  if (window.innerWidth >= 1024) {
    const backdrop = document.getElementById('mobileSidebarBackdrop');
    if (backdrop) backdrop.classList.add('hidden');
    document.body.style.overflow = '';
  }
});

function toggleAdminSidebar() {
  const sidebar = document.getElementById('adminSidebar');
  if (!sidebar) return;
  const isCollapsed = sidebar.classList.toggle('is-collapsed');
  try {
    localStorage.setItem('ppnu_admin_sidebar_collapsed', isCollapsed ? '1' : '0');
  } catch (e) {}
}

document.addEventListener('DOMContentLoaded', () => {
  try {
    if (localStorage.getItem('ppnu_admin_sidebar_collapsed') === '1') {
      const sidebar = document.getElementById('adminSidebar');
      if (sidebar) sidebar.classList.add('is-collapsed');
    }
  } catch (e) {}
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (typeof closeAiDrawer === 'function') closeAiDrawer();
  if (typeof closeModalEditSantri === 'function') closeModalEditSantri();
  if (typeof closeModalTambahSantri === 'function') closeModalTambahSantri();
  if (typeof closeModalEditCell === 'function') closeModalEditCell();
  if (typeof closeModalBulkSession === 'function') closeModalBulkSession();
  togglePeriodPicker('asrama', true);
  togglePeriodPicker('mdnu', true);
  toggleMobileSidebar(false);
});

function switchSecuritySubTab(sub) {
  const groups = {
    semester: { el: document.getElementById('secGroupSemester'), btn: document.getElementById('secSubTabSemester') },
    akun: { el: document.getElementById('secGroupAkun'), btn: document.getElementById('secSubTabAkun') },
    hapus: { el: document.getElementById('secGroupHapus'), btn: document.getElementById('secSubTabHapus') }
  };
  Object.keys(groups).forEach(k => {
    const g = groups[k];
    if (!g.el || !g.btn) return;
    const isActive = (k === sub);
    g.el.classList.toggle('hidden', !isActive);
    g.btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    if (k === 'hapus') {
      g.btn.className = isActive
        ? "min-h-[44px] px-2 sm:px-3 py-2 rounded-lg text-[11px] sm:text-xs font-bold bg-rose-700 text-white shadow-xs flex items-center justify-center gap-1.5 transition"
        : "min-h-[44px] px-2 sm:px-3 py-2 rounded-lg text-[11px] sm:text-xs font-semibold text-rose-700 hover:bg-rose-50 flex items-center justify-center gap-1.5 transition";
    } else {
      g.btn.className = isActive
        ? "min-h-[44px] px-2 sm:px-3 py-2 rounded-lg text-[11px] sm:text-xs font-bold bg-emerald-700 text-white shadow-xs flex items-center justify-center gap-1.5 transition"
        : "min-h-[44px] px-2 sm:px-3 py-2 rounded-lg text-[11px] sm:text-xs font-semibold text-slate-600 hover:bg-slate-100 flex items-center justify-center gap-1.5 transition";
    }
  });
  if (sub === 'semester') {
    if (typeof updateFrozenControlUI === 'function') updateFrozenControlUI();
    if (typeof updateSemesterControlUI === 'function') updateSemesterControlUI();
  } else if (sub === 'akun') {
    const adminUid = (window.PPNUConfig && window.PPNUConfig.ADMIN_UID) || '';
    if (ustadzAccountsLoaded) {
      renderUstadzAccountsList();
    } else if (!ustadzAccountsListenerAttached && auth && auth.currentUser && auth.currentUser.uid === adminUid) {
      attachAdminPrivateListeners(0);
    }
  }
}

function switchAdminTab(tab) {
  currentAdminTab = tab;
  toggleMobileSidebar(false);
  const tabConfig = {
    asrama: { btn: document.getElementById('tabNavAsrama'), panel: document.getElementById('panelAsrama'), title: 'Master Asrama' },
    mdnu: { btn: document.getElementById('tabNavMDNU'), panel: document.getElementById('panelMDNU'), title: 'Master MDNU' },
    santri: { btn: document.getElementById('tabNavSantri'), panel: document.getElementById('panelSantri'), title: 'Kelola Santri' },
    malamSabtu: { btn: document.getElementById('tabNavMalamSabtu'), panel: document.getElementById('panelMalamSabtu'), title: 'Alokasi Malam Sabtu' },
    libur: { btn: document.getElementById('tabNavLibur'), panel: document.getElementById('panelLibur'), title: 'Jadwal Hari Libur' },
    waBot: { btn: document.getElementById('tabNavWaBot'), panel: document.getElementById('panelWaBot'), title: 'Bot WA & Pengingat' },
    security: { btn: document.getElementById('tabNavSecurity'), panel: document.getElementById('panelSecurity'), title: 'Reset Data & Keamanan' }
  };

  if (!tabConfig[tab]) {
    tab = 'asrama';
    currentAdminTab = 'asrama';
  }

  const topbarTitle = document.getElementById('topbarPageTitle');
  if (topbarTitle && tabConfig[tab]) {
    topbarTitle.textContent = tabConfig[tab].title;
  }

  Object.keys(tabConfig).forEach(t => {
    const { btn, panel } = tabConfig[t];
    if (!btn || !panel) return;
    if (t === tab) {
      btn.className = "sidebar-nav-btn w-full min-h-[44px] px-3 py-2.5 rounded-lg transition flex items-center gap-3 text-xs font-semibold bg-emerald-700 text-white shadow-xs";
      panel.classList.remove('hidden');
    } else {
      btn.className = "sidebar-nav-btn w-full min-h-[44px] px-3 py-2.5 rounded-lg transition flex items-center gap-3 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white";
      panel.classList.add('hidden');
    }
  });

  if (tab === 'asrama') renderAsramaSpreadsheet();
  if (tab === 'mdnu') renderMDNUSpreadsheet();
  if (tab === 'santri') renderSantriIndukList();
  if (tab === 'malamSabtu') renderAdminPanelMalamSabtu();
  if (tab === 'libur') renderLiburTable();
  if (tab === 'waBot' && typeof renderAdminWaContactsPanel === 'function') renderAdminWaContactsPanel();
  if (tab === 'security') {
    updateFrozenControlUI();
    updateSemesterControlUI();
  }
}
