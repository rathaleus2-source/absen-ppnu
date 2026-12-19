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
  subuh: { short: 'Pagi', label: 'Asrama Subuh / Pagi (05:00 - 06:30 WIB)', category: 'asrama' },
  sore:  { short: 'Sore', label: 'Sore (15:00 - 18:00 WIB)', category: 'mdnu' },
  pel1:  { short: 'Pel 1', label: 'Pelajaran 1 (18:30 - 19:40 WIB)', category: 'mdnu' },
  pel2:  { short: 'Pel 2', label: 'Pelajaran 2 (19:40 - 21:00 WIB)', category: 'mdnu' },
  pel3:  { short: 'Pel 3', label: 'Pelajaran 3 (21:00 - 22:30 WIB)', category: 'mdnu' },
};

function getActiveSantriCategory() {
  return currentSessionKey === 'subuh' ? 'asrama' : 'mdnu';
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
  } catch (err) {
    console.error('Firebase init error:', err);
    tampilkanToast('Gagal terhubung ke database. Cek koneksi internet.');
  }
}

let auth = null;
let masterDataLoaded = false;
let currentUstadzProfile = null;

function updateUstadzIdentityUI() {
  const chip = document.getElementById('ustadzNameChip');
  const btnPin = document.getElementById('btnGantiPinUstadz');
  if (chip) {
    if (currentUstadzProfile && currentUstadzProfile.nama) {
      chip.textContent = '👤 ' + currentUstadzProfile.nama;
      chip.classList.remove('hidden');
    } else {
      chip.classList.add('hidden');
    }
  }
  if (btnPin) {
    const adminUid = (window.PPNUConfig && window.PPNUConfig.ADMIN_UID) || '';
    const showPinBtn = Boolean(auth && auth.currentUser && auth.currentUser.uid !== adminUid);
    btnPin.classList.toggle('hidden', !showPinBtn);
    btnPin.classList.toggle('inline-flex', showPinBtn);
  }
}

function checkAsatidzAuth() {
  if (!auth) {
    setAuthUI(false);
    return;
  }
  auth.onAuthStateChanged(async user => {
    if (!user) {
      currentUstadzProfile = null;
      isPiketModeUnlocked = false;
      updateUstadzIdentityUI();
      setAuthUI(false);
      return;
    }
    const adminUid = (window.PPNUConfig && window.PPNUConfig.ADMIN_UID) || '';
    if (user.uid === adminUid) {
      currentUstadzProfile = { uid: user.uid, nama: 'Admin / Piket', username: 'admin' };
      isPiketModeUnlocked = true;
      updateUstadzIdentityUI();
      if (!masterDataLoaded) {
        masterDataLoaded = true;
        loadAllMasterData();
      }
      setAuthUI(true);
      return;
    }

    try {
      const root = (window.PPNUConfig && window.PPNUConfig.ROOT_PATH) || 'absensi_ppnu';
      const snap = await db.ref(`${root}/ustadzAccounts/${user.uid}`).once('value');
      const info = snap.exists() ? snap.val() : null;
      if (!info || info.active !== true) {
        await auth.signOut();
        const err = document.getElementById('loginError');
        if (err) {
          err.innerText = 'Akun ini tidak aktif atau tidak terdaftar sebagai Asatidz.';
          err.classList.remove('hidden');
        }
        setAuthUI(false);
        return;
      }
      currentUstadzProfile = { uid: user.uid, nama: info.nama || info.username, username: info.username || '' };
      isPiketModeUnlocked = false;
      updateUstadzIdentityUI();
      if (!masterDataLoaded) {
        masterDataLoaded = true;
        loadAllMasterData();
      }
      setAuthUI(true);
    } catch (e) {
      await auth.signOut();
      setAuthUI(false);
    }
  });
}

function setAuthUI(isAuth) {
  isUstadzLoggedIn = Boolean(isAuth);
  const modal = document.getElementById('loginModal');
  const checkingCard = document.getElementById('ustadzAuthCheckingCard');
  const loginCard = document.getElementById('ustadzAuthLoginCard');
  const main = document.getElementById('mainUstadzContent');
  const err = document.getElementById('loginError');
  if (err) err.classList.add('hidden');
  if (checkingCard) checkingCard.classList.add('hidden');

  if (isUstadzLoggedIn) {
    if (modal) modal.classList.add('hidden');
    if (main) main.classList.remove('hidden');
    syncPiketModeUI();
    switchPortalTab(activePortalTab);
  } else {
    if (loginCard) loginCard.classList.remove('hidden');
    if (modal) modal.classList.remove('hidden');
    if (main) main.classList.add('hidden');
    const bottom = document.getElementById('bottomActionBar');
    if (bottom) bottom.classList.add('hidden');
    setTimeout(() => {
      const idInp = document.getElementById('inputIdUstadz');
      const pinInp = document.getElementById('inputPinUstadz');
      if (idInp && !idInp.value.trim()) idInp.focus();
      else if (pinInp) pinInp.focus();
    }, 100);
  }
}

async function verifikasiLoginAsatidz(e) {
  if (e) e.preventDefault();
  const idInput = document.getElementById('inputIdUstadz');
  const pinInput = document.getElementById('inputPinUstadz');
  const err = document.getElementById('loginError');
  if (err) err.classList.add('hidden');

  const cleanId = (idInput ? idInput.value : '').toLowerCase().trim().replace(/[^a-z0-9]/g, '');
  const enteredPin = (pinInput ? pinInput.value : '').trim();
  if (!auth || !cleanId || !enteredPin) return;

  const domain = (window.PPNUConfig && window.PPNUConfig.USTADZ_DOMAIN) || 'ustadz.ppnu.internal';
  const adminEmail = (window.PPNUConfig && window.PPNUConfig.ADMIN_EMAIL) || 'admin@ppnu.internal';
  const email = (cleanId === 'admin') ? adminEmail : `${cleanId}@${domain}`;
  const remember = Boolean(document.getElementById('chkRememberUstadz')?.checked);
  const persistence = (cleanId === 'admin' || !remember)
    ? firebase.auth.Auth.Persistence.SESSION
    : firebase.auth.Auth.Persistence.LOCAL;

  try {
    await auth.setPersistence(persistence);
    await auth.signInWithEmailAndPassword(email, enteredPin);
    if (pinInput) pinInput.value = '';
    tampilkanToast('✅ Selamat bertugas, Ustadz!');
  } catch (error) {
    if (err) {
      err.innerText = (error && error.code === 'auth/too-many-requests')
        ? 'Terlalu banyak percobaan gagal. Tunggu beberapa menit.'
        : 'ID atau PIN tidak sesuai. Silakan coba lagi.';
      err.classList.remove('hidden');
    }
    if (pinInput) {
      pinInput.value = '';
      pinInput.focus();
    }
  }
}

async function logoutAsatidz() {
  sessionStorage.removeItem('ppnu_ustadz_session_token');
  sessionStorage.removeItem('ppnu_ustadz_auth');
  sessionStorage.removeItem('ppnu_piket_mode_token');
  isPiketModeUnlocked = false;
  currentUstadzProfile = null;
  if (auth) {
    try { await auth.signOut(); } catch (e) {}
  }
  const input = document.getElementById('inputPinUstadz');
  if (input) input.value = '';
  setAuthUI(false);
  tampilkanToast('🔒 Sesi ustadz terkunci.');
}

function openModalGantiPinUstadz() {
  const m = document.getElementById('modalGantiPinUstadz');
  if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
}

function closeModalGantiPinUstadz() {
  const m = document.getElementById('modalGantiPinUstadz');
  if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
}

async function handleGantiPinUstadz(e) {
  e.preventDefault();
  const lama = document.getElementById('inputPinLamaUstadz').value.trim();
  const baru = document.getElementById('inputPinBaruUstadz').value.trim();
  const konfirm = document.getElementById('inputPinKonfirmUstadz').value.trim();
  if (baru.length < 6) { alert('PIN baru minimal 6 karakter!'); return; }
  if (baru !== konfirm) { alert('Konfirmasi PIN baru tidak cocok!'); return; }
  const user = auth && auth.currentUser;
  if (!user || !user.email) { alert('Sesi tidak valid.'); return; }
  try {
    const cred = firebase.auth.EmailAuthProvider.credential(user.email, lama);
    await user.reauthenticateWithCredential(cred);
    await user.updatePassword(baru);
    document.getElementById('inputPinLamaUstadz').value = '';
    document.getElementById('inputPinBaruUstadz').value = '';
    document.getElementById('inputPinKonfirmUstadz').value = '';
    closeModalGantiPinUstadz();
    tampilkanToast('✅ PIN pribadi berhasil diperbarui!');
  } catch (err) {
    alert('Gagal mengganti PIN: ' + (err.message || err));
  }
}

function handlePiketModeButton() {
  if (isPiketModeUnlocked) {
    if (confirm('Kunci Mode Piket? Sesi Admin akan keluar dan Anda perlu login ulang sebagai Ustadz.')) lockPiketMode();
  } else {
    openModalPiketAuth();
  }
}

function openModalPiketAuth() {
  const m = document.getElementById('modalPiketAuth');
  const err = document.getElementById('piketAuthError');
  const inp = document.getElementById('inputPinPiket');
  if (err) err.classList.add('hidden');
  if (inp) inp.value = '';
  if (m) m.classList.remove('hidden');
  setTimeout(() => { if (inp) inp.focus(); }, 60);
}

function closeModalPiketAuth() {
  const m = document.getElementById('modalPiketAuth');
  if (m) m.classList.add('hidden');
}

async function verifikasiPiketAuth(e) {
  if (e) e.preventDefault();
  const inp = document.getElementById('inputPinPiket');
  const err = document.getElementById('piketAuthError');
  if (err) err.classList.add('hidden');
  const entered = (inp ? inp.value : '').trim();
  if (!auth || !entered) return;

  const adminEmail = (window.PPNUConfig && window.PPNUConfig.ADMIN_EMAIL) || 'admin@ppnu.internal';
  try {
    await auth.setPersistence(firebase.auth.Auth.Persistence.SESSION);
    await auth.signInWithEmailAndPassword(adminEmail, entered);
    isPiketModeUnlocked = true;
    closeModalPiketAuth();
    syncPiketModeUI();
    if (activePortalTab === 'rekap') renderCurrentRekapView();
    else if (activePortalTab === 'asatidz') renderAsatidzList();
    tampilkanToast('🔓 Mode Piket / Pengelola dibuka!');
  } catch (error) {
    if (err) err.classList.remove('hidden');
    if (inp) inp.select();
  }
}

async function lockPiketMode() {
  sessionStorage.removeItem('ppnu_piket_mode_token');
  isPiketModeUnlocked = false;
  const adminUid = (window.PPNUConfig && window.PPNUConfig.ADMIN_UID) || '';
  if (auth && auth.currentUser && auth.currentUser.uid === adminUid) {
    try { await auth.signOut(); } catch (e) {}
    tampilkanToast('🔒 Mode Piket dikunci. Silakan login kembali.');
    return;
  }
  const wibToday = PPNURules.getWIBTime().dateISO;
  if (asatidzDateISO !== wibToday) {
    asatidzDateISO = wibToday;
    const elTglAs = document.getElementById('inputTanggalAsatidzA');
    if (elTglAs) elTglAs.value = asatidzDateISO;
  }
  syncPiketModeUI();
  if (activePortalTab === 'rekap') renderCurrentRekapView();
  else if (activePortalTab === 'asatidz') renderAsatidzList();
  tampilkanToast('🔒 Mode Piket dikunci kembali.');
}

function syncPiketModeUI() {
  const btn = document.getElementById('btnTogglePiketMode');
  const iconLock = document.getElementById('iconLockRekap');
  const gate = document.getElementById('piketLockGate');
  const unlockedBox = document.getElementById('piketUnlockedContent');
  const dateChip = document.getElementById('asatidzDateLockChip');
  const piketBanner = document.getElementById('asatidzPiketOnlyBanner');
  if (piketBanner) piketBanner.classList.toggle('hidden', isPiketModeUnlocked);

  if (btn) {
    btn.className = isPiketModeUnlocked
      ? 'min-h-[34px] px-2.5 py-1 rounded-xl bg-emerald-700 hover:bg-emerald-600 border border-emerald-500 text-[11px] font-bold text-white transition flex items-center gap-1'
      : 'min-h-[34px] px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-slate-200 transition flex items-center gap-1';
    btn.innerHTML = isPiketModeUnlocked
      ? '<span>🔓</span><span class="hidden sm:inline">Mode Piket</span>'
      : '<span>🔒</span><span class="hidden sm:inline">Piket</span>';
  }
  if (iconLock) iconLock.innerText = isPiketModeUnlocked ? '🔓' : '🔒';
  if (gate) gate.classList.toggle('hidden', isPiketModeUnlocked);
  if (unlockedBox) unlockedBox.classList.toggle('hidden', !isPiketModeUnlocked);

  if (dateChip) {
    if (isPiketModeUnlocked) {
      dateChip.innerText = '🔓 Mode Piket Aktif';
      dateChip.className = 'text-[10px] font-mono font-bold px-2.5 py-1 rounded-full bg-slate-900 text-white border border-slate-800';
    } else {
      dateChip.innerText = '🔒 Lihat Saja (Khusus Piket)';
      dateChip.className = 'text-[10px] font-mono font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-900 border border-amber-200';
    }
  }

  if (window.PPNURules) {
    if (typeof syncUstadzScheduleSelection === 'function') syncUstadzScheduleSelection({ forceAuto: true });
    evaluateActiveSession(PPNURules.getWIBTime());
    if (isUstadzLoggedIn) {
      renderClassPills();
      renderClassStudents();
      if (activePortalTab === 'asatidz') renderAsatidzList();
    }
  }
}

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
});

function switchPortalTab(tab) {
  activePortalTab = tab;
  toggleMobileSidebarUstadz(false);
  const desktopTabs = {
    santri: { btn: document.getElementById('tabBtnSantri'), panel: document.getElementById('panelAbsenSantri'), title: 'Absen Santri' },
    asatidz: { btn: document.getElementById('tabBtnAsatidz'), panel: document.getElementById('panelAbsenAsatidz'), title: 'Absen Asatidz' },
    rekap: { btn: document.getElementById('tabBtnRekap'), panel: document.getElementById('panelRekapAsatidz'), title: 'Rekap & Jadwal' },
  };

  const titleEl = document.getElementById('topbarPageTitleUstadz');
  if (titleEl && desktopTabs[tab]) titleEl.textContent = desktopTabs[tab].title;

  Object.keys(desktopTabs).forEach(k => {
    const item = desktopTabs[k];
    if (!item || !item.btn || !item.panel) return;
    if (k === tab) {
      item.btn.className = 'sidebar-nav-btn w-full min-h-[44px] px-3 py-2.5 rounded-lg transition flex items-center gap-3 text-xs font-semibold bg-emerald-700 text-white shadow-xs';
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
  } else if (tab === 'asatidz') {
    renderAsatidzList();
  } else if (tab === 'rekap') {
    renderCurrentRekapView();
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
    }
    if (!isPiketModeUnlocked && wib.dateISO !== asatidzDateISO) {
      asatidzDateISO = wib.dateISO;
      const elTglAs = document.getElementById('inputTanggalAsatidzA');
      if (elTglAs) elTglAs.value = asatidzDateISO;
      if (activePortalTab === 'asatidz') renderAsatidzList();
    }
    document.getElementById('liveClockWIB').innerText = `${wib.timeWithSec} WIB`;
    evaluateActiveSession(wib);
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
  if (typeof syncUstadzScheduleSelection === 'function') syncUstadzScheduleSelection({ forceAuto: true });
  updateSaveButtonUI();
  evaluateActiveSession(PPNURules.getWIBTime());
  renderClassPills();
  renderClassStudents();
  tampilkanToast(`Menampilkan tanggal ${newDate}`);
}

function evaluateActiveSession(wib) {
  const liveKey = window.PPNUUstadzGuards
    ? PPNUUstadzGuards.detectLiveSantriSession({ wibTime: wib })
    : '';

  liveDetectedSessionKey = liveKey;

  const schedAccess = (typeof getUstadzAllowedSantriAccess === 'function')
    ? getUstadzAllowedSantriAccess(currentDateISO)
    : { restricted: false, allowedSessions: ['subuh', 'sore', 'pel1', 'pel2', 'pel3'] };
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
    tampilkanToast(`⏰ Sesi ${SESSION_META[liveKey].short} dimulai — simpan sesi ini dulu sebelum pindah.`);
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

  const meta = SESSION_META[currentSessionKey] || SESSION_META.pel1;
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
    banner.className = 'bg-rose-50 border-b border-rose-200 text-rose-900 px-4 py-2 text-xs';
  } else if (isPiketModeUnlocked) {
    pulse.className = 'w-2 h-2 rounded-full bg-emerald-600';
    badge.className = 'text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-slate-900 text-white border border-slate-800 shrink-0';
    badge.innerText = '🔓 Mode Piket';
    banner.className = 'bg-slate-100 border-b border-slate-300 text-slate-900 px-4 py-2 text-xs';
  } else if (santriLock.allowed) {
    pulse.className = 'w-2 h-2 rounded-full bg-emerald-500 animate-pulse';
    badge.className = 'text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 shrink-0';
    badge.innerText = '🟢 Sesi Berjalan';
    banner.className = 'bg-emerald-50 border-b border-emerald-200 text-emerald-900 px-4 py-2 text-xs';
  } else {
    pulse.className = 'w-2 h-2 rounded-full bg-rose-500';
    badge.className = 'text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300 shrink-0';
    badge.innerText = santriLock.badgeText || '🔒 Di Luar Jam Sesi';
    banner.className = 'bg-amber-50 border-b border-amber-200 text-amber-950 px-4 py-2 text-xs';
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
  if (pagiBanner) {
    pagiBanner.classList.toggle('hidden', currentSessionKey !== 'subuh');
  }
  if (pagiLiburNotice && currentDateISO) {
    const [py, pm, pd] = currentDateISO.split('-').map(Number);
    const selDow = new Date(Date.UTC(py, pm - 1, pd)).getUTCDay();
    pagiLiburNotice.classList.toggle('hidden', !(selDow === 0 || selDow === 5));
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

  Promise.all([
    db.ref(`${root}/dataSantriInduk`).once('value'),
    db.ref(`${root}/santriList`).once('value'),
    db.ref(`${root}/statusSantriAsrama`).once('value'),
    db.ref(`${root}/statusSantriMDNU`).once('value'),
    db.ref(`${root}/cutiSantri`).once('value'),
    db.ref(`${root}/dispensasiSantri`).once('value'),
    db.ref(`${root}/tglMulaiLajuSantri`).once('value'),
    db.ref(`${root}/tanggalMulaiSantri`).once('value'),
  ]).then(([sInduk, sList, sAsr, sMdnu, sCuti, sDisp, sLaju, sMulai]) => {
    const indukVal = sInduk.val();
    const listVal = sList.val();
    if (indukVal) {
      const arr = Array.isArray(indukVal) ? indukVal : Object.values(indukVal);
      rawSantriList = arr.filter(s => s && (s.nama || s.pin)).map(s => {
        const pin = String(s.pin || '').toUpperCase().trim();
        const kelas = s.kelas || (window.PPNUSantriStore ? window.PPNUSantriStore.extractClassFromPin(pin) : (pin && pin !== '-' ? pin.substring(0, 3) : '-'));
        return {
          pin,
          nama: s.nama || s.name || s.namaMesin || pin,
          name: s.nama || s.name || s.namaMesin || pin,
          kelas,
          kamar: s.kamar || '-',
          status: s.status || 'mukim'
        };
      });
    } else if (listVal) {
      rawSantriList = Array.isArray(listVal) ? listVal : Object.values(listVal);
    }
    statusAsramaMap = sAsr.val() || {};
    statusMDNUMap = sMdnu.val() || {};
    cutiSantriMap = sCuti.val() || {};
    dispensasiSantriMap = sDisp.val() || {};
    tglMulaiLajuMap = sLaju.val() || {};
    tanggalMulaiSantriMap = sMulai.val() || {};
    try {
      localStorage.setItem('ppnu_cached_santriList', JSON.stringify(rawSantriList));
      localStorage.setItem('ppnu_cached_statusAsrama', JSON.stringify(statusAsramaMap));
      localStorage.setItem('ppnu_cached_statusMDNU', JSON.stringify(statusMDNUMap));
      localStorage.setItem('ppnu_cached_cutiSantri', JSON.stringify(cutiSantriMap));
      localStorage.setItem('ppnu_cached_dispensasiSantri', JSON.stringify(dispensasiSantriMap));
      localStorage.setItem('ppnu_cached_tglMulaiLaju', JSON.stringify(tglMulaiLajuMap));
      localStorage.setItem('ppnu_cached_tanggalMulaiSantri', JSON.stringify(tanggalMulaiSantriMap));
    } catch (e) {}
    if (rawSantriList.length > 0) {
      renderClassPills();
      renderClassStudents();
    }
    listenToTodayAttendance();
  }).catch(err => {
    console.warn('Gagal memuat master data dari cloud:', err);
    listenToTodayAttendance();
  });

  // Sandi dikelola penuh via Firebase Auth

  // Listener khusus modul Absen & Jadwal Asatidz
  db.ref(`${root}/asatidzSchedule`).on('value', snap => {
    cloudAsatidzSchedule = snap.val() || {};
    try { localStorage.setItem('ppnu_cached_asatidzSchedule', JSON.stringify(cloudAsatidzSchedule)); } catch (e) {}
    refreshAsatidzViews();
  });

  db.ref(`${root}/asatidzMasterTeachers`).on('value', snap => {
    cloudAsatidzTeachers = snap.val() || {};
    try { localStorage.setItem('ppnu_cached_asatidzTeachers', JSON.stringify(cloudAsatidzTeachers)); } catch (e) {}
    refreshAsatidzViews();
  });

  db.ref(`${root}/asatidzMatrix`).on('value', snap => {
    asatidzMatrixData = snap.val() || {};
    try { localStorage.setItem('ppnu_cached_asatidzMatrix', JSON.stringify(asatidzMatrixData)); } catch (e) {}
    refreshAsatidzViews();
  });

  if (window.PPNUUstadzGuards) {
    PPNUUstadzGuards.initCalendarSync(db, root, () => {
      evaluateActiveSession(PPNURules.getWIBTime());
      renderClassPills();
      renderClassStudents();
      updateAsatidzPendingBadge();
      if (activePortalTab === 'asatidz') renderAsatidzList();
    });
  }
}

function listenToTodayAttendance() {
  const root = PPNUConfig.ROOT_PATH;
  if (!currentDateISO) {
    const wib = PPNURules.getWIBTime();
    currentDateISO = wib.dateISO;
  }

  db.ref(`${root}/mdnuMatrix`).on('value', snap => {
    rawMatrixData = snap.val() || {};
    renderClassPills();
    renderClassStudents();
  });

  db.ref(`${root}/asramaMatrix`).on('value', snap => {
    rawAsramaMatrixData = snap.val() || {};
    if (getActiveSantriCategory() === 'asrama') {
      renderClassPills();
      renderClassStudents();
    }
  });

  db.ref(`${root}/permissionDetailsMap`).on('value', snap => {
    permissionsMap = snap.val() || {};
    renderClassStudents();
  });

  db.ref(`${root}/manualCellOverrides`).on('value', snap => {
    manualCellOverrides = snap.val() || {};
    renderClassPills();
    renderClassStudents();
    if (activePortalTab === 'asatidz') renderAsatidzList();
  });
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
