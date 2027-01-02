/**
 * ustadz-core.js - State, Auth, Mode Piket, Jam WIB & Master Data Portal Ustadz
 */
let ustadzFirebaseApp = null;
let db = null;
let activePortalTab = 'santri'; // 'santri' | 'asatidz' | 'rekap'
let activeRekapSubTab = 'bulanan'; // 'bulanan' | 'jadwal'
let isUstadzLoggedIn = false;
let isPiketModeUnlocked = false;

// State Absen Santri (Tab 1)
let currentClass = '1UA';
let currentSessionKey = 'pel1';
let currentDateISO = '';
let liveDetectedSessionKey = '';
let userManualSession = false;
let userManualDate = false;
let hasUnsavedChanges = false;
let lastNotifiedNewSession = '';
let isSessionLocked = false;
let currentSantriLockInfo = { allowed: true, reason: '', badgeText: '', message: '', windowLabel: '' };
let _lastLockSignature = '';
let _lastEvalMinuteKey = '';
let rawSantriList = [];
let activeClassStudents = [];
let localAttendanceState = {};
let rawMatrixData = {};
let rawAsramaMatrixData = {};
let statusAsramaMap = {};
let statusMDNUMap = {};
let cutiSantriMap = {};
let dispensasiSantriMap = {};
let tglMulaiLajuMap = {};
let tanggalMulaiSantriMap = {};
let permissionsMap = {};
let manualCellOverrides = {};

// State Absen & Jadwal Asatidz (Tab 2 & Tab 3)
let asatidzDateISO = '';
let asatidzSesiFilter = 'all';
let asatidzMatrixData = {};
let cloudAsatidzSchedule = {};
let cloudAsatidzTeachers = {};

const SESSION_META = {
  subuh:   { short: 'Pagi', label: 'Asrama Subuh / Pagi (05:00 - 06:30 WIB)', category: 'asrama' },
  tahfidz: { short: 'Tahfidz', label: 'Tahfidz / Ngaji Pagi Putri (05:30 - 08:00 WIB)', category: 'asrama' },
  sore:    { short: 'Sore', label: 'Sore (15:00 - 18:00 WIB)', category: 'mdnu' },
  maghrib: { short: 'Maghrib', label: 'Jamaah Maghrib Putri (17:30 - 18:30 WIB)', category: 'asrama' },
  pel1:    { short: 'Pel 1', label: 'Pelajaran 1 (18:30 - 19:40 WIB)', category: 'mdnu' },
  pel2:    { short: 'Pel 2', label: 'Pelajaran 2 (19:40 - 21:00 WIB)', category: 'mdnu' },
  pel3:    { short: 'Pel 3', label: 'Pelajaran 3 (21:00 - 22:30 WIB)', category: 'mdnu' },
  malam:   { short: 'Malam', label: 'Asrama Malam (18:30 - 23:00 WIB)', category: 'asrama' },
};

function getSantriSessionMeta(sessionKey = currentSessionKey, dateISO = currentDateISO) {
  const pr = (typeof window !== 'undefined' && window.PPNUAsramaPutriRules) || null;
  if (pr) {
    const isPutriCtx = pr.isAsramaPutriAccount(currentUstadzProfile) || pr.isPutri(currentClass) || pr.isPutriOnlySessionKey(sessionKey);
    const dow = pr.getDayIndexFromISO(dateISO);
    const custom = pr.getSessionDisplayMeta(sessionKey, isPutriCtx, dow);
    if (custom) return custom;
  }
  return SESSION_META[sessionKey] || SESSION_META.pel1;
}

function getActiveSantriCategory() {
  return (currentSessionKey === 'subuh' || currentSessionKey === 'tahfidz' || currentSessionKey === 'maghrib' || currentSessionKey === 'malam')
    ? 'asrama'
    : 'mdnu';
}

// Inisialisasi Firebase & Data
window.addEventListener('DOMContentLoaded', () => {
  const initWib = PPNURules.getWIBTime();
  currentDateISO = initWib.dateISO;
  asatidzDateISO = initWib.dateISO;
  const elTgl = document.getElementById('inputTanggalUstadz');
  if (elTgl) elTgl.value = currentDateISO;
  const elTglAs = document.getElementById('inputTanggalAsatidzA');
  if (elTglAs) elTglAs.value = asatidzDateISO;
  const selDay = document.getElementById('selectJadwalDay');
  if (selDay && window.PPNUAsatidzSchedule) {
    selDay.value = PPNUAsatidzSchedule.getDayKeyFromISO(asatidzDateISO);
  }

  loadOfflineAsatidzCache();
  initFirebase();
  checkAsatidzAuth();
  startLiveClock();
});

function loadOfflineAsatidzCache() {
  try {
    const cMat = localStorage.getItem('ppnu_cached_asatidzMatrix');
    if (cMat) asatidzMatrixData = JSON.parse(cMat);
    const cSched = localStorage.getItem('ppnu_cached_asatidzSchedule');
    if (cSched) cloudAsatidzSchedule = JSON.parse(cSched);
    const cTeachers = localStorage.getItem('ppnu_cached_asatidzTeachers');
    if (cTeachers) cloudAsatidzTeachers = JSON.parse(cTeachers);
    if (window.PPNUUstadzGuards) PPNUUstadzGuards.loadOfflineCalendarCache();
  } catch (e) {}
}

function initFirebase() {
  try {
    ustadzFirebaseApp = firebase.apps.find(a => a.name === 'ppnu-ustadz')
      || firebase.initializeApp(PPNUConfig.firebaseConfig, 'ppnu-ustadz');
    auth = ustadzFirebaseApp.auth();
    db = ustadzFirebaseApp.database();

    db.ref('.info/serverTimeOffset').on('value', snap => {
      if (window.SessionRules) window.SessionRules.setServerOffsetMs(snap.val() || 0);
    });
    if (window.PPNUShared && window.PPNUShared.initConnectionGuard) window.PPNUShared.initConnectionGuard(db);
  } catch (err) {
    console.error('Firebase init error:', err);
    tampilkanToast('Gagal terhubung ke database. Cek koneksi internet.');
  }
}

let auth = null;
let masterDataLoaded = false;
let currentUstadzProfile = null;

function toggleMobileSidebarUstadz(forceOpen) {
  const sidebar = document.getElementById('ustadzSidebar');
  const backdrop = document.getElementById('mobileSidebarBackdropUstadz');
  const openBtn = document.getElementById('btnOpenMobileSidebarUstadz');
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

function toggleUstadzSidebar() {
  const sidebar = document.getElementById('ustadzSidebar');
  if (!sidebar) return;
  const isCollapsed = sidebar.classList.toggle('is-collapsed');
  document.documentElement.style.setProperty('--ustadz-sidebar-w', isCollapsed ? '72px' : '256px');
  try { localStorage.setItem('ppnu_ustadz_sidebar_collapsed', isCollapsed ? '1' : '0'); } catch (e) {}
}

document.addEventListener('DOMContentLoaded', () => {
  try {
    if (localStorage.getItem('ppnu_ustadz_sidebar_collapsed') === '1') {
      const sidebar = document.getElementById('ustadzSidebar');
      if (sidebar) sidebar.classList.add('is-collapsed');
      document.documentElement.style.setProperty('--ustadz-sidebar-w', '72px');
    }
  } catch (e) {}
});

window.addEventListener('resize', () => {
  if (window.innerWidth >= 1024) {
    const backdrop = document.getElementById('mobileSidebarBackdropUstadz');
    if (backdrop) backdrop.classList.add('hidden');
    document.body.style.overflow = '';
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  toggleMobileSidebarUstadz(false);
  if (typeof closeModalBadalAsatidz === 'function') closeModalBadalAsatidz();
  if (typeof closeModalPiketAuth === 'function') closeModalPiketAuth();
  if (typeof closeModalEditJadwal === 'function') closeModalEditJadwal();
  if (typeof closeModalGantiPinUstadz === 'function') closeModalGantiPinUstadz();
});

function switchPortalTab(tab) {
  activePortalTab = tab;
  toggleMobileSidebarUstadz(false);
  const desktopTabs = {
    santri: { btn: document.getElementById('tabBtnSantri'), panel: document.getElementById('panelAbsenSantri'), title: 'Absen Santri' },
    rekapMapel: { btn: document.getElementById('tabBtnRekapMapel'), panel: document.getElementById('panelRekapMapel'), title: 'Rekap Mapel Saya' },
    asatidz: { btn: document.getElementById('tabBtnAsatidz'), panel: document.getElementById('panelAbsenAsatidz'), title: 'Absen Asatidz' },
    rekap: { btn: document.getElementById('tabBtnRekap'), panel: document.getElementById('panelRekapAsatidz'), title: 'Rekap & Jadwal' },
  };

  const titleEl = document.getElementById('topbarPageTitleUstadz');
  if (titleEl && desktopTabs[tab]) titleEl.textContent = desktopTabs[tab].title;

  Object.keys(desktopTabs).forEach(k => {
    const item = desktopTabs[k];
    if (!item || !item.btn || !item.panel) return;
    if (k === tab) {
      item.btn.className = 'sidebar-nav-btn w-full min-h-[44px] px-3 py-2.5 rounded-lg transition flex items-center gap-3 text-xs font-semibold bg-emerald-700 text-white shadow-sm';
      item.panel.classList.remove('hidden');
    } else {
      item.btn.className = 'sidebar-nav-btn w-full min-h-[44px] px-3 py-2.5 rounded-lg transition flex items-center gap-3 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white';
      item.panel.classList.add('hidden');
    }
  });

  const bottomSaveBar = document.getElementById('bottomActionBar');
  if (bottomSaveBar) {
    bottomSaveBar.classList.toggle('hidden', !(isUstadzLoggedIn && tab === 'santri'));
  }

  if (tab === 'santri') {
    if (typeof syncUstadzScheduleSelection === 'function') syncUstadzScheduleSelection({ forceAuto: true });
    renderSessionPills();
    renderClassPills();
    renderClassStudents();
    syncActiveUstadzDailyData();
  } else if (tab === 'rekapMapel') {
    triggerLazyRekapMapelLoad();
  } else if (tab === 'asatidz') {
    renderAsatidzList();
    syncAsatidzDateFromCloud(asatidzDateISO);
  } else if (tab === 'rekap') {
    triggerLazyRekapAsatidzLoad();
  }
}

function startLiveClock() {
  function update() {
    const wib = PPNURules.getWIBTime();
    if (!userManualDate && !hasUnsavedChanges && wib.dateISO !== currentDateISO) {
      currentDateISO = wib.dateISO;
      const elTgl = document.getElementById('inputTanggalUstadz');
      if (elTgl) elTgl.value = currentDateISO;
      localAttendanceState = {};
      renderClassPills();
      renderClassStudents();
      syncActiveUstadzDailyData();
    }
    if (!isPiketModeUnlocked && wib.dateISO !== asatidzDateISO) {
      asatidzDateISO = wib.dateISO;
      const elTglAs = document.getElementById('inputTanggalAsatidzA');
      if (elTglAs) elTglAs.value = asatidzDateISO;
      if (activePortalTab === 'asatidz') renderAsatidzList();
      syncAsatidzDateFromCloud(asatidzDateISO);
    }
    document.getElementById('liveClockWIB').innerText = `${wib.timeWithSec} WIB`;
    const minuteKey = `${wib.dateISO}|${wib.timeStr}`;
    if (minuteKey !== _lastEvalMinuteKey) {
      _lastEvalMinuteKey = minuteKey;
      evaluateActiveSession(wib);
    }
  }
  update();
  setInterval(update, 1000);
}

  // renderSessionPills() dan pilihSesiManual() dipindah ke ustadz-santri.js

function ubahTanggalUstadz() {
  const el = document.getElementById('inputTanggalUstadz');
  if (!el || !el.value) return;
  const newDate = el.value;
  if (newDate === currentDateISO) return;
  if (hasUnsavedChanges && !confirm('Ada perubahan presensi yang belum disimpan. Yakin pindah tanggal?')) {
    el.value = currentDateISO;
    return;
  }
  if (PPNUStorageAdapter.isDateFrozen(newDate)) {
    tampilkanToast(`⚠️ Tanggal ${newDate} terkunci historis.`);
    el.value = currentDateISO;
    return;
  }
  const wibToday = PPNURules.getWIBTime().dateISO;
  userManualDate = (newDate !== wibToday);
  currentDateISO = newDate;
  hasUnsavedChanges = false;
  localAttendanceState = {};
  if (window.PPNUUstadzSantriProgress) PPNUUstadzSantriProgress.resetFilterMode();
  if (typeof syncUstadzScheduleSelection === 'function') syncUstadzScheduleSelection({ forceAuto: true });
  updateSaveButtonUI();
  evaluateActiveSession(PPNURules.getWIBTime());
  renderClassPills();
  renderClassStudents();
  syncActiveUstadzDailyData();
  tampilkanToast(`Menampilkan tanggal ${newDate}`);
}

function evaluateActiveSession(wib) {
  const schedAccess = (typeof getUstadzAllowedSantriAccess === 'function')
    ? getUstadzAllowedSantriAccess(currentDateISO)
    : { restricted: false, allowedSessions: ['subuh', 'tahfidz', 'sore', 'maghrib', 'pel1', 'pel2', 'pel3', 'malam'] };

  let liveKey = window.PPNUUstadzGuards
    ? PPNUUstadzGuards.detectLiveSantriSession({ wibTime: wib, classId: currentClass, allowedSessions: schedAccess.allowedSessions })
    : '';

  if (!liveKey && window.PPNUUstadzGuards && schedAccess.restricted && schedAccess.classesBySession) {
    for (const sKey of (schedAccess.allowedSessions || [])) {
      const clsList = schedAccess.classesBySession[sKey] || [];
      if (clsList.some(cls => PPNUUstadzGuards.detectLiveSantriSession({ wibTime: wib, classId: cls, allowedSessions: schedAccess.allowedSessions }) === sKey)) {
        liveKey = sKey;
        break;
      }
    }
  }

  liveDetectedSessionKey = liveKey;

  const canAutoSwitchToLive = Boolean(liveKey && (!schedAccess.restricted || schedAccess.allowedSessions.includes(liveKey)));

  if (!userManualSession && !hasUnsavedChanges && canAutoSwitchToLive && liveKey !== currentSessionKey) {
    currentSessionKey = liveKey;
    localAttendanceState = {};
    if (typeof syncUstadzScheduleSelection === 'function') syncUstadzScheduleSelection();
    renderClassPills();
    renderClassStudents();
  } else if (schedAccess.restricted && schedAccess.allowedSessions.length > 0 && !schedAccess.allowedSessions.includes(currentSessionKey)) {
    if (typeof syncUstadzScheduleSelection === 'function') syncUstadzScheduleSelection({ forceAuto: true });
    renderClassPills();
    renderClassStudents();
  } else if (hasUnsavedChanges && canAutoSwitchToLive && liveKey !== currentSessionKey && lastNotifiedNewSession !== liveKey) {
    lastNotifiedNewSession = liveKey;
    tampilkanToast(`⏰ Sesi ${getSantriSessionMeta(liveKey).short} dimulai — simpan sesi ini dulu sebelum pindah.`);
  }

  const isFrozen = PPNUStorageAdapter.isDateFrozen(currentDateISO);
  const santriLock = window.PPNUUstadzGuards
    ? PPNUUstadzGuards.evaluateSantriSessionGuard({
        sessionKey: currentSessionKey,
        targetDateISO: currentDateISO,
        classId: currentClass,
        wibTime: wib,
        isPiketMode: isPiketModeUnlocked,
      })
    : (window.PPNUAsatidzSchedule
        ? PPNUAsatidzSchedule.evaluateSessionTimeLock({
            sessionKey: currentSessionKey,
            targetDateISO: currentDateISO,
            wibTime: wib,
            isPiketMode: isPiketModeUnlocked,
          })
        : { allowed: true, reason: '', badgeText: '', message: '', windowLabel: '' });
  currentSantriLockInfo = santriLock;

  const currentClassOff = window.PPNUUstadzGuards
    ? PPNUUstadzGuards.isSessionOffByCalendar({ sessionKey: currentSessionKey, dateISO: currentDateISO, classId: currentClass }).isOff
    : false;
  const isLiveNow = (currentDateISO === wib.dateISO && currentSessionKey === liveKey && Boolean(liveKey) && !currentClassOff);
  isSessionLocked = isFrozen || !santriLock.allowed;

  const meta = getSantriSessionMeta(currentSessionKey, currentDateISO);
  document.getElementById('sessionBadgeTop').innerText = isLiveNow ? meta.label : `${meta.short} • ${currentDateISO}`;
  document.getElementById('sessionStatusText').innerText = isLiveNow
    ? `Sesi: ${meta.label}`
    : `Input: ${meta.label} (${currentDateISO})`;

  const pulse = document.getElementById('sessionPulse');
  const badge = document.getElementById('lockBadge');
  const banner = document.getElementById('sessionBanner');

  if (isFrozen) {
    pulse.className = 'w-2 h-2 rounded-full bg-rose-500';
    badge.className = 'text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300 shrink-0';
    badge.innerText = '🔒 Arsip Terkunci';
    banner.className = 'bg-rose-50 border-b border-rose-200 text-rose-900 px-3 sm:px-6 py-2 text-xs';
  } else if (!santriLock.allowed) {
    pulse.className = 'w-2 h-2 rounded-full bg-rose-500';
    badge.className = 'text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300 shrink-0';
    badge.innerText = santriLock.badgeText || '🔒 Di Luar Jam Sesi';
    banner.className = 'bg-amber-50 border-b border-amber-200 text-amber-950 px-3 sm:px-6 py-2 text-xs';
    if (santriLock.message && ['kbm_not_started', 'kbm_ended', 'admin_holiday'].includes(santriLock.reason)) {
      document.getElementById('sessionStatusText').innerText = santriLock.message;
    }
  } else if (isPiketModeUnlocked) {
    pulse.className = 'w-2 h-2 rounded-full bg-emerald-600';
    badge.className = 'text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-slate-900 text-white border border-slate-800 shrink-0';
    badge.innerText = '🔓 Mode Piket';
    banner.className = 'bg-slate-100 border-b border-slate-300 text-slate-900 px-3 sm:px-6 py-2 text-xs';
  } else {
    pulse.className = 'w-2 h-2 rounded-full bg-emerald-500 animate-pulse';
    badge.className = 'text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 shrink-0';
    badge.innerText = '🟢 Sesi Berjalan';
    banner.className = 'bg-emerald-50 border-b border-emerald-200 text-emerald-900 px-3 sm:px-6 py-2 text-xs';
  }

  updateSaveButtonUI();
  const lockSig = `${isSessionLocked}|${santriLock.badgeText}`;
  if (_lastLockSignature !== lockSig) {
    const prevLocked = _lastLockSignature;
    _lastLockSignature = lockSig;
    if (prevLocked !== '' && isUstadzLoggedIn) {
      renderClassStudents();
      if (activePortalTab === 'asatidz') renderAsatidzList();
    }
  }

  const pagiBanner = document.getElementById('pagiSessionInfoBanner');
  const pagiLiburNotice = document.getElementById('pagiLiburNotice');
  const prCtx = (typeof window !== 'undefined' && window.PPNUAsramaPutriRules) || null;
  const isPutriCtx = Boolean(prCtx && (prCtx.isAsramaPutriAccount(currentUstadzProfile) || prCtx.isPutri(currentClass)));
  if (pagiBanner) {
    pagiBanner.classList.toggle('hidden', currentSessionKey !== 'subuh' || isPutriCtx);
  }
  if (pagiLiburNotice && currentDateISO) {
    const [py, pm, pd] = currentDateISO.split('-').map(Number);
    const selDow = new Date(Date.UTC(py, pm - 1, pd)).getUTCDay();
    pagiLiburNotice.classList.toggle('hidden', isPutriCtx || !(selDow === 0 || selDow === 5));
  }

  renderSessionPills();
}

function loadAllMasterData() {
  try {
    const cachedSantri = localStorage.getItem('ppnu_cached_santriList');
    const cachedAsrama = localStorage.getItem('ppnu_cached_statusAsrama');
    const cachedMDNU = localStorage.getItem('ppnu_cached_statusMDNU');
    const cachedCuti = localStorage.getItem('ppnu_cached_cutiSantri');
    if (cachedCuti) cutiSantriMap = JSON.parse(cachedCuti);
    const cachedDisp = localStorage.getItem('ppnu_cached_dispensasiSantri');
    if (cachedDisp) dispensasiSantriMap = JSON.parse(cachedDisp);
    const cachedTglLaju = localStorage.getItem('ppnu_cached_tglMulaiLaju');
    if (cachedTglLaju) tglMulaiLajuMap = JSON.parse(cachedTglLaju);
    const cachedTglMulai = localStorage.getItem('ppnu_cached_tanggalMulaiSantri');
    if (cachedTglMulai) tanggalMulaiSantriMap = JSON.parse(cachedTglMulai);
    if (cachedSantri) {
      rawSantriList = JSON.parse(cachedSantri);
      statusAsramaMap = cachedAsrama ? JSON.parse(cachedAsrama) : {};
      statusMDNUMap = cachedMDNU ? JSON.parse(cachedMDNU) : {};
    } else if (window.PPNU_INITIAL_SEED) {
      rawSantriList = window.PPNU_INITIAL_SEED.santriList || [];
      statusAsramaMap = window.PPNU_INITIAL_SEED.statusAsrama || {};
      statusMDNUMap = window.PPNU_INITIAL_SEED.statusMDNU || {};
    }
    if (rawSantriList.length > 0) {
      renderClassPills();
      renderClassStudents();
    }
  } catch (e) {
    console.warn('Cache lokal kosong / error parse:', e);
  }

  const root = PPNUConfig.ROOT_PATH;
  const loader = window.PPNUUstadzDataLoader;
  if (!currentDateISO) currentDateISO = PPNURules.getWIBTime().dateISO;
  if (!asatidzDateISO) asatidzDateISO = currentDateISO;

  if (loader) {
    loader.loadMasterAndSupportData({ db, root }).then(res => {
      if (Array.isArray(res.santriList) && res.santriList.length > 0) rawSantriList = res.santriList;
      if (res.statusAsramaMap !== undefined) statusAsramaMap = res.statusAsramaMap || {};
      if (res.statusMDNUMap !== undefined) statusMDNUMap = res.statusMDNUMap || {};
      if (res.cutiSantriMap !== undefined) cutiSantriMap = res.cutiSantriMap || {};
      if (res.dispensasiSantriMap !== undefined) dispensasiSantriMap = res.dispensasiSantriMap || {};
      if (res.tglMulaiLajuMap !== undefined) tglMulaiLajuMap = res.tglMulaiLajuMap || {};
      if (res.tanggalMulaiSantriMap !== undefined) tanggalMulaiSantriMap = res.tanggalMulaiSantriMap || {};
      if (res.permissionsMap !== undefined) permissionsMap = res.permissionsMap || {};
      if (res.manualCellOverrides !== undefined) manualCellOverrides = res.manualCellOverrides || {};
      try {
        [
          ['ppnu_cached_santriList', rawSantriList],
          ['ppnu_cached_statusAsrama', statusAsramaMap],
          ['ppnu_cached_statusMDNU', statusMDNUMap],
          ['ppnu_cached_cutiSantri', cutiSantriMap],
          ['ppnu_cached_dispensasiSantri', dispensasiSantriMap],
          ['ppnu_cached_tglMulaiLaju', tglMulaiLajuMap],
          ['ppnu_cached_tanggalMulaiSantri', tanggalMulaiSantriMap],
        ].forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v)));
      } catch (e) {}
      if (rawSantriList.length > 0) { renderClassPills(); renderClassStudents(); }
      listenToTodayAttendance();
    }).catch(err => {
      console.warn('Gagal memuat master data dari cloud:', err);
      listenToTodayAttendance();
    });
  } else {
    listenToTodayAttendance();
  }

  db.ref(`${root}/asatidzSchedule`).on('value', snap => {
    cloudAsatidzSchedule = snap.val() || {};
    try { localStorage.setItem('ppnu_cached_asatidzSchedule', JSON.stringify(cloudAsatidzSchedule)); } catch (e) {}
    refreshAsatidzViews();
    if (activePortalTab === 'rekapMapel' && window.PPNUUstadzRekapMapel) PPNUUstadzRekapMapel.renderRekapMapelPanel();
  });

  db.ref(`${root}/asatidzMasterTeachers`).on('value', snap => {
    cloudAsatidzTeachers = snap.val() || {};
    try { localStorage.setItem('ppnu_cached_asatidzTeachers', JSON.stringify(cloudAsatidzTeachers)); } catch (e) {}
    refreshAsatidzViews();
  });

  if (window.PPNUUstadzGuards) {
    PPNUUstadzGuards.initCalendarSync(db, root, () => {
      evaluateActiveSession(PPNURules.getWIBTime());
      renderClassPills(); renderClassStudents(); updateAsatidzPendingBadge();
      if (activePortalTab === 'asatidz') renderAsatidzList();
      if (activePortalTab === 'rekapMapel' && window.PPNUUstadzRekapMapel) PPNUUstadzRekapMapel.renderRekapMapelPanel();
    });
  }
}

function syncAsatidzDateFromCloud(dateISO, force = false) {
  const loader = window.PPNUUstadzDataLoader;
  if (!loader || !db || !dateISO) return Promise.resolve(false);
  return loader.ensureAsatidzDateLoaded({
    db, root: PPNUConfig.ROOT_PATH, dateISO, targetMap: asatidzMatrixData, force,
    onUpdated: () => {
      try { localStorage.setItem('ppnu_cached_asatidzMatrix', JSON.stringify(asatidzMatrixData)); } catch (e) {}
      refreshAsatidzViews();
    },
  });
}

function syncActiveUstadzDailyData(force = false) {
  const loader = window.PPNUUstadzDataLoader;
  if (!loader || !db) return;
  const targetDate = currentDateISO || PPNURules.getWIBTime().dateISO;
  syncAsatidzDateFromCloud(targetDate, force).finally(() => {
    if (!rawSantriList.length) return;
    const cat = typeof getActiveSantriCategory === 'function' ? getActiveSantriCategory() : 'mdnu';
    const access = typeof getUstadzAllowedSantriAccess === 'function' ? getUstadzAllowedSantriAccess(targetDate) : null;
    const sessionClasses = (access && access.classesBySession && access.classesBySession[currentSessionKey]) || [];
    const classes = sessionClasses.length > 0 ? sessionClasses : (currentClass ? [currentClass] : []);
    const pins = loader.collectCandidatePins({
      santriList: rawSantriList, classes, category: cat, statusAsramaMap, statusMDNUMap,
      dateISO: targetDate, cutiSantriMap, dispensasiSantriMap, tglMulaiLajuMap, tanggalMulaiSantriMap,
    });
    loader.ensureDailySantriMatrix({
      db, root: PPNUConfig.ROOT_PATH, category: cat, dateISO: targetDate, pins,
      targetMatrix: (cat === 'asrama') ? rawAsramaMatrixData : rawMatrixData, force,
      onUpdated: () => { renderClassPills(); renderClassStudents(); },
    });
  });
}

function triggerLazyRekapMapelLoad() {
  if (!window.PPNUUstadzRekapMapel) return;
  const loader = window.PPNUUstadzDataLoader;
  if (!loader || !db || loader.isFullMatricesLoaded()) { PPNUUstadzRekapMapel.renderRekapMapelPanel(); return; }
  const listWrap = document.getElementById('rekapMapelStudentList');
  if (listWrap) listWrap.innerHTML = '<div class="bg-white rounded-2xl p-6 text-center border border-slate-200 text-xs text-slate-500">Memuat data rekap semester...</div>';
  loader.ensureFullMatricesForRekap({
    db, root: PPNUConfig.ROOT_PATH,
    onLoaded: (res) => {
      rawMatrixData = res.mdnuMatrix || {};
      rawAsramaMatrixData = res.asramaMatrix || {};
      permissionsMap = res.permissionsMap || {};
      manualCellOverrides = res.manualCellOverrides || {};
      if (activePortalTab === 'rekapMapel' && window.PPNUUstadzRekapMapel) PPNUUstadzRekapMapel.renderRekapMapelPanel();
    },
  }).catch(() => {
    if (activePortalTab === 'rekapMapel' && window.PPNUUstadzRekapMapel) PPNUUstadzRekapMapel.renderRekapMapelPanel();
  });
}

function triggerLazyRekapAsatidzLoad() {
  renderCurrentRekapView();
  const loader = window.PPNUUstadzDataLoader;
  if (!isPiketModeUnlocked || !loader || !db || loader.isFullAsatidzLoaded()) return;
  loader.ensureFullAsatidzMatrix({
    db, root: PPNUConfig.ROOT_PATH,
    onLoaded: (fullVal) => {
      asatidzMatrixData = fullVal || {};
      try { localStorage.setItem('ppnu_cached_asatidzMatrix', JSON.stringify(asatidzMatrixData)); } catch (e) {}
      if (activePortalTab === 'rekap') renderCurrentRekapView();
    },
  }).catch(() => {});
}

function listenToTodayAttendance() {
  if (!currentDateISO) currentDateISO = PPNURules.getWIBTime().dateISO;
  syncActiveUstadzDailyData();
  if (activePortalTab === 'rekapMapel') triggerLazyRekapMapelLoad();
  if (activePortalTab === 'rekap' && isPiketModeUnlocked) triggerLazyRekapAsatidzLoad();
}

function tampilkanToast(pesan) {
  const box = document.getElementById('toastBox');
  const msg = document.getElementById('toastMessage');
  if (!box || !msg) return;
  msg.innerText = pesan;
  box.classList.remove('-translate-y-8', 'opacity-0');
  box.classList.add('translate-y-0', 'opacity-100');
  setTimeout(() => {
    box.classList.add('-translate-y-8', 'opacity-0');
    box.classList.remove('translate-y-0', 'opacity-100');
  }, 2500);
}
