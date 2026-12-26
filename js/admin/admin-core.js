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
