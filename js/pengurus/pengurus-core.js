/**
 * pengurus-core.js - State, Auth, Firebase Sync & Navigasi Portal Keamanan
 */
let db = null;
let isPengurusLoggedIn = false;

// State Data
let rawSantriList = [];
let statusAsramaMap = {};
let statusMDNUMap = {};
let tglMulaiLajuSantri = {};
let tanggalMulaiSantri = {};
let cutiSantriMap = {};
let dispensasiSantriMap = {};
let holidaysData = {};
let specialLiburAsrama = {};
let settingMalamSabtuPerTanggal = {};
let asramaMatrixData = {};
let mdnuMatrixData = {};
let penangguhanData = {};
let permissionsMap = {};
let takzirDetailsMap = {};
let manualCellOverrides = {};
let kontrolAlphaNotes = {};
let suratIzinMap = {};
let takzirIzinMap = {};
let semesterConfig = null;
let semesterArchives = {};
let userSelectedKontrolPeriode = false;

// State Portal Keamanan (Surat Izin, Kontrol >= 15%, Nakal, Takzir)
const PENGURUS_SENSITIVE_CACHE_KEYS = [
  'ppnu_cached_suratIzinList',
  'ppnu_cached_kontrolAlphaNotes',
  'ppnu_cached_takzirIzinList',
  'ppnu_cached_takzirDetailsMap',
];
let activeTab = 'izin'; // 'izin' | 'kontrol' | 'nakal' | 'takzir'
let izinQuickFilter = 'all'; // 'all' | 'hari_ini'
let kontrolTierFilter = 'all'; // 'all' | 'ringan' | 'sedang' | 'berat'
let kontrolLastItems = [];
let tlTarget = null;

window.addEventListener('DOMContentLoaded', () => {
  startLiveClock();
  populateKontrolPeriodeOptions();
  populateIzinMonthOptions();
  if (typeof populateNakalTakzirPeriodeOptions === 'function') populateNakalTakzirPeriodeOptions();
  initFirebase();
  checkAuthSession();
});

function startLiveClock() {
  function update() {
    const wib = PPNURules.getWIBTime();
    document.getElementById('liveClockWIB').innerText = `${wib.timeWithSec} WIB`;
  }
  update();
  setInterval(update, 1000);
}

let pengurusFirebaseApp = null;
let auth = null;
let pengurusListenersStarted = false;
let pengurusActiveListeners = [];

function bindPengurusListener(ref, handler) {
  ref.on('value', handler);
  pengurusActiveListeners.push({ ref, handler });
}

function stopPengurusDataListeners() {
  pengurusActiveListeners.forEach(({ ref, handler }) => {
    try { ref.off('value', handler); } catch (e) {}
  });
  pengurusActiveListeners = [];
  pengurusListenersStarted = false;
}

function setPengurusNavVisible(visible) {
  ['pengurusSidebar', 'btnOpenMobileSidebarPengurus', 'btnToggleSidebarPengurus'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = visible ? '' : 'none';
  });
}

function checkAuthSession() {
  if (!auth) {
    showAuthGate();
    return;
  }
  auth.onAuthStateChanged(user => {
    const pengurusUid = (window.PPNUConfig && window.PPNUConfig.PENGURUS_UID) || '';
    const adminUid = (window.PPNUConfig && window.PPNUConfig.ADMIN_UID) || '';
    if (user && (user.uid === pengurusUid || user.uid === adminUid)) {
      if (!pengurusListenersStarted) {
        pengurusListenersStarted = true;
        startPengurusDataListeners();
      }
      showWorkspace();
    } else {
      stopPengurusDataListeners();
      showAuthGate();
    }
  });
}

function clearSensitivePengurusCache() {
  PENGURUS_SENSITIVE_CACHE_KEYS.forEach(k => {
    try { localStorage.removeItem(k); } catch (e) {}
    try { sessionStorage.removeItem(k); } catch (e) {}
  });
  suratIzinMap = {};
  kontrolAlphaNotes = {};
  takzirIzinMap = {};
  penangguhanData = {};
  takzirDetailsMap = {};

  const izinEl = document.getElementById('izinListContainer');
  if (izinEl) {
    izinEl.innerHTML = '<div class="col-span-full p-6 text-center bg-white rounded-2xl border border-slate-200 text-xs text-slate-400">Memuat daftar surat izin santri...</div>';
  }
  ['kontrolListContainer', 'nakalListContainer', 'takzirListContainer', 'cutiListContainer'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = '';
  });
  ['statIzinAll', 'statIzinApproval', 'statIzinPending', 'statIzinHariIni', 'statCutiAll', 'statCutiActive', 'statCutiUpcoming', 'statCutiEnded', 'statKontrolAll', 'statKontrolRingan', 'statKontrolSedang', 'statKontrolBerat', 'badgeTakzirCount', 'badgeSantriContactsCount'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = '0';
  });
  if (typeof clearPengurusPaymentCache === 'function') clearPengurusPaymentCache();
  if (typeof clearPengurusApprovalCache === 'function') clearPengurusApprovalCache();
  if (typeof clearPengurusContactInboxCache === 'function') clearPengurusContactInboxCache();
  if (typeof clearPengurusPrintAssetsCache === 'function') clearPengurusPrintAssetsCache();
  ['badgeKontrolCount', 'badgeNakalCount', 'badgeCutiAktifCount'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  });
}

function loadSensitivePengurusSessionCache() {
  try {
    if (!Object.keys(takzirDetailsMap || {}).length) {
      const c = sessionStorage.getItem('ppnu_cached_takzirDetailsMap');
      if (c) takzirDetailsMap = JSON.parse(c);
    }
    if (!Object.keys(kontrolAlphaNotes || {}).length) {
      const c = sessionStorage.getItem('ppnu_cached_kontrolAlphaNotes');
      if (c) kontrolAlphaNotes = JSON.parse(c);
    }
    if (!Object.keys(suratIzinMap || {}).length) {
      const c = sessionStorage.getItem('ppnu_cached_suratIzinList');
      if (c) suratIzinMap = JSON.parse(c);
    }
    if (!Object.keys(takzirIzinMap || {}).length) {
      const c = sessionStorage.getItem('ppnu_cached_takzirIzinList');
      if (c) takzirIzinMap = JSON.parse(c);
    }
    if (typeof loadPengurusPaymentSessionCache === 'function') loadPengurusPaymentSessionCache();
    if (typeof loadPengurusContactInboxSessionCache === 'function') loadPengurusContactInboxSessionCache();
    if (typeof loadPengurusPrintAssetsSessionCache === 'function') loadPengurusPrintAssetsSessionCache();
    populateIzinMonthOptions();
    populatePemberiIzinDatalist();
  } catch (e) {}
}

function showAuthGate() {
  isPengurusLoggedIn = false;
  clearSensitivePengurusCache();
  if (typeof toggleMobileSidebarPengurus === 'function') toggleMobileSidebarPengurus(false);
  if (typeof closeModalIzin === 'function') closeModalIzin();
  if (typeof closeModalCuti === 'function') closeModalCuti();
  if (typeof closeModalTindakLanjut === 'function') closeModalTindakLanjut();
  if (typeof closeModalSantriContacts === 'function') closeModalSantriContacts();
  if (typeof closeModalContactInbox === 'function') closeModalContactInbox();
  if (typeof closeModalIzinPaymentConfig === 'function') closeModalIzinPaymentConfig();
  if (typeof closeModalIzinApprovalConfig === 'function') closeModalIzinApprovalConfig();
  if (typeof closeModalPrintSuratIzin === 'function') closeModalPrintSuratIzin();
  const overlay = document.getElementById('authGateOverlay');
  if (overlay) overlay.classList.remove('hidden');
  const chk = document.getElementById('pengurusAuthCheckingSection');
  if (chk) chk.classList.add('hidden');
  const gate = document.getElementById('authGateSection');
  if (gate) gate.classList.remove('hidden');
  const main = document.getElementById('mainWorkspaceSection');
  if (main) main.classList.add('hidden');
  setPengurusNavVisible(false);
  setTimeout(() => {
    const inp = document.getElementById('inputPasswordPengurus');
    if (inp) inp.focus();
  }, 60);
}

function showWorkspace() {
  isPengurusLoggedIn = true;
  loadOfflineFirstData();
  loadSensitivePengurusSessionCache();
  const overlay = document.getElementById('authGateOverlay');
  if (overlay) overlay.classList.add('hidden');
  const chk = document.getElementById('pengurusAuthCheckingSection');
  if (chk) chk.classList.add('hidden');
  const gate = document.getElementById('authGateSection');
  if (gate) gate.classList.add('hidden');
  const main = document.getElementById('mainWorkspaceSection');
  if (main) main.classList.remove('hidden');
  setPengurusNavVisible(true);
  updateNakalBadge();
  updateTakzirBadgeCount();
  updateKontrolBadgeCount();
  if (typeof updateCutiBadgeCount === 'function') updateCutiBadgeCount();
  renderCurrentTab();
}

let isLoggingInPengurus = false;

async function handleLoginSubmit(e) {
  e.preventDefault();
  if (isLoggingInPengurus) return;
  const input = document.getElementById('inputPasswordPengurus');
  const val = (input.value || '').trim();
  const err = document.getElementById('authErrorMsg');
  if (err) err.classList.add('hidden');
  if (!auth || !val) return;

  const submitBtn = e && e.target ? e.target.querySelector('button[type="submit"]') : null;
  const origBtnHtml = submitBtn ? submitBtn.innerHTML : '';
  isLoggingInPengurus = true;
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Memeriksa sandi...';
  }

  const pengurusEmail = (window.PPNUConfig && window.PPNUConfig.PENGURUS_EMAIL) || 'pengurus@ppnu.internal';
  const adminEmail = (window.PPNUConfig && window.PPNUConfig.ADMIN_EMAIL) || 'admin@ppnu.internal';

  try {
    await auth.setPersistence(firebase.auth.Auth.Persistence.SESSION);
    await auth.signInWithEmailAndPassword(pengurusEmail, val);
    input.value = '';
    if (!pengurusListenersStarted) {
      pengurusListenersStarted = true;
      startPengurusDataListeners();
    }
    showWorkspace();
    showToast('🔓 Pos Keamanan dibuka! Selamat bertugas.', '🛡️');
  } catch (e1) {
    if (e1 && e1.code === 'auth/too-many-requests') {
      err.innerText = 'Terlalu banyak percobaan gagal. Tunggu beberapa menit.';
      err.classList.remove('hidden');
      input.select();
    } else {
      try {
        await auth.signInWithEmailAndPassword(adminEmail, val);
        input.value = '';
        if (!pengurusListenersStarted) {
          pengurusListenersStarted = true;
          startPengurusDataListeners();
        }
        showWorkspace();
        showToast('🔓 Pos Keamanan dibuka (Mode Admin)!', '🛡️');
      } catch (e2) {
        err.innerText = (e2 && e2.code === 'auth/too-many-requests')
          ? 'Terlalu banyak percobaan gagal. Tunggu beberapa menit.'
          : 'Kata sandi tidak sesuai! Silakan periksa kembali.';
        err.classList.remove('hidden');
        input.select();
      }
    }
  } finally {
    isLoggingInPengurus = false;
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = origBtnHtml;
    }
  }
}

function togglePasswordVisibility() {
  const inPass = document.getElementById('inputPasswordPengurus');
  inPass.type = inPass.type === 'password' ? 'text' : 'password';
}

async function logoutPengurus() {
  if (confirm('Kunci pos jaga dan keluar dari mode pengurus?')) {
    stopPengurusDataListeners();
    sessionStorage.removeItem('ppnu_pengurus_session_token');
    sessionStorage.removeItem('ppnu_pengurus_logged');
    clearSensitivePengurusCache();
    if (auth) {
      try { await auth.signOut(); } catch (e) {}
    }
    showAuthGate();
    showToast('🔒 Pos Keamanan dikunci.', '🛡️');
  }
}

function loadOfflineFirstData() {
  try {
    const cachedFrozen = localStorage.getItem('ppnu_cached_frozenUntilDate');
    if (cachedFrozen && /^\d{4}-\d{2}-\d{2}$/.test(cachedFrozen) && window.PPNUStorageAdapter && window.PPNUStorageAdapter.setFrozenUntilDate) {
      window.PPNUStorageAdapter.setFrozenUntilDate(cachedFrozen);
    }
    const cachedSantri = localStorage.getItem('ppnu_cached_santriList');
    const cachedAsrama = localStorage.getItem('ppnu_cached_statusAsrama');
    const cachedMDNU = localStorage.getItem('ppnu_cached_statusMDNU');
    const cachedTglMulai = localStorage.getItem('ppnu_cached_tanggalMulaiSantri');
    if (cachedTglMulai) tanggalMulaiSantri = JSON.parse(cachedTglMulai);
    const cachedCuti = localStorage.getItem('ppnu_cached_cutiSantri');
    if (cachedCuti) cutiSantriMap = JSON.parse(cachedCuti);
    const cachedDisp = localStorage.getItem('ppnu_cached_dispensasiSantri');
    if (cachedDisp) dispensasiSantriMap = JSON.parse(cachedDisp);
    const cachedLiburAsr = localStorage.getItem('ppnu_cached_specialLiburAsrama');
    if (cachedLiburAsr) specialLiburAsrama = JSON.parse(cachedLiburAsr);
    const cachedSabtu = localStorage.getItem('ppnu_cached_settingMalamSabtu');
    if (cachedSabtu) settingMalamSabtuPerTanggal = JSON.parse(cachedSabtu);
    // Bersihkan sisa cache sensitif legacy dari localStorage (sekarang hanya di sessionStorage setelah login)
    PENGURUS_SENSITIVE_CACHE_KEYS.forEach(k => {
      try { localStorage.removeItem(k); } catch (e) {}
    });
    const cachedSemCfg = localStorage.getItem('ppnu_cached_semesterConfig');
    if (cachedSemCfg) semesterConfig = JSON.parse(cachedSemCfg);
    const cachedSemArc = localStorage.getItem('ppnu_cached_semesterArchives');
    if (cachedSemArc) semesterArchives = JSON.parse(cachedSemArc);
    if (cachedSantri) {
      rawSantriList = JSON.parse(cachedSantri);
      statusAsramaMap = cachedAsrama ? JSON.parse(cachedAsrama) : {};
      statusMDNUMap = cachedMDNU ? JSON.parse(cachedMDNU) : {};
    } else if (window.PPNU_INITIAL_SEED) {
      rawSantriList = window.PPNU_INITIAL_SEED.santriList || [];
      statusAsramaMap = window.PPNU_INITIAL_SEED.statusAsrama || {};
      statusMDNUMap = window.PPNU_INITIAL_SEED.statusMDNU || {};
    }
    populateIzinSantriDropdown();
    if (typeof loadPengurusPaymentSessionCache === 'function') loadPengurusPaymentSessionCache();
    if (typeof loadPengurusContactInboxSessionCache === 'function') loadPengurusContactInboxSessionCache();
    if (typeof loadPengurusPrintAssetsSessionCache === 'function') loadPengurusPrintAssetsSessionCache();
    populateIzinMonthOptions();
    if (typeof populateNakalTakzirPeriodeOptions === 'function') populateNakalTakzirPeriodeOptions();
    populatePemberiIzinDatalist();
  } catch (e) {
    console.warn('Gagal membaca cache santri:', e);
  }
}

let _pengurusRenderTimer = null;
let _lastKontrolBadgeAt = 0;
function schedulePengurusRender() {
  if (_pengurusRenderTimer) clearTimeout(_pengurusRenderTimer);
  _pengurusRenderTimer = setTimeout(() => {
    _pengurusRenderTimer = null;
    updateNakalBadge();
    updateTakzirBadgeCount();
    if (typeof updateCutiBadgeCount === 'function') updateCutiBadgeCount();
    if (activeTab !== 'kontrol' && isPengurusLoggedIn && (Date.now() - _lastKontrolBadgeAt > 1200)) {
      _lastKontrolBadgeAt = Date.now();
      updateKontrolBadgeCount();
    }
    renderCurrentTab();
  }, 60);
}

function initFirebase() {
  try {
    pengurusFirebaseApp = firebase.apps.find(a => a.name === 'ppnu-pengurus')
      || firebase.initializeApp(PPNUConfig.firebaseConfig, 'ppnu-pengurus');
    auth = pengurusFirebaseApp.auth();
    auth.setPersistence(firebase.auth.Auth.Persistence.SESSION).catch(() => {});
    db = pengurusFirebaseApp.database();
    const root = PPNUConfig.ROOT_PATH;

    // Sinkronisasi Server Time Offset (Anti-Manipulasi Jam HP)
    db.ref('.info/serverTimeOffset').on('value', snap => {
      if (window.SessionRules) window.SessionRules.setServerOffsetMs(snap.val() || 0);
    });
    if (window.PPNUShared && window.PPNUShared.initConnectionGuard) window.PPNUShared.initConnectionGuard(db);
  } catch (e) {}
}

function startPengurusDataListeners() {
  if (!db) return;
  const root = PPNUConfig.ROOT_PATH;
  try {

    // Sinkronisasi Batas Gembok Klarifikasi Semester & Periode Semester
    bindPengurusListener(db.ref(`${root}/semesterConfig`), snap => {
      const val = snap.val();
      if (val && typeof val === 'object') {
        semesterConfig = val;
        if (window.PPNUAsramaPutriRules) PPNUAsramaPutriRules.setStartDateFromSemesterConfig(semesterConfig);
        try { localStorage.setItem('ppnu_cached_semesterConfig', JSON.stringify(semesterConfig)); } catch (e) {}
        populateKontrolPeriodeOptions();
        populateIzinMonthOptions();
        if (typeof populateNakalTakzirPeriodeOptions === 'function') populateNakalTakzirPeriodeOptions();
        schedulePengurusRender();
      }
    });
    bindPengurusListener(db.ref(`${root}/semesterArchives`), snap => {
      semesterArchives = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_semesterArchives', JSON.stringify(semesterArchives)); } catch (e) {}
      schedulePengurusRender();
    });
    bindPengurusListener(db.ref(`${root}/frozenUntilDate`), snap => {
      const val = snap.exists() ? String(snap.val() || '').trim() : '';
      if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
        try { localStorage.setItem('ppnu_cached_frozenUntilDate', val); } catch (e) {}
        if (window.PPNUStorageAdapter && window.PPNUStorageAdapter.setFrozenUntilDate) {
          window.PPNUStorageAdapter.setFrozenUntilDate(val);
        }
      } else {
        try { localStorage.removeItem('ppnu_cached_frozenUntilDate'); } catch (e) {}
        if (window.PPNUStorageAdapter && window.PPNUStorageAdapter.setFrozenUntilDate) {
          window.PPNUStorageAdapter.setFrozenUntilDate(null);
        }
      }
      schedulePengurusRender();
    });

    // Sandi dikelola penuh via Firebase Auth

    // Santri Master (dataSantriInduk & santriList)
    bindPengurusListener(db.ref(`${root}/dataSantriInduk`), snap => {
      const val = snap.val();
      if (val) {
        const arr = Array.isArray(val) ? val : Object.values(val);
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
        try { localStorage.setItem('ppnu_cached_santriList', JSON.stringify(rawSantriList)); } catch (e) {}
        populateIzinSantriDropdown();
        schedulePengurusRender();
      }
    });

    bindPengurusListener(db.ref(`${root}/santriList`), snap => {
      if (!rawSantriList || rawSantriList.length === 0) {
        const val = snap.val();
        if (val) {
          rawSantriList = Array.isArray(val) ? val : Object.values(val);
          populateIzinSantriDropdown();
          schedulePengurusRender();
        }
      }
    });

    // Status Santri & Jadwal Pondok
    bindPengurusListener(db.ref(`${root}/statusSantriAsrama`), snap => {
      statusAsramaMap = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_statusAsrama', JSON.stringify(statusAsramaMap)); } catch (e) {}
      populateIzinSantriDropdown();
      schedulePengurusRender();
    });
    bindPengurusListener(db.ref(`${root}/statusSantriMDNU`), snap => {
      statusMDNUMap = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_statusMDNU', JSON.stringify(statusMDNUMap)); } catch (e) {}
      populateIzinSantriDropdown();
      schedulePengurusRender();
    });
    bindPengurusListener(db.ref(`${root}/holidays`), snap => {
      holidaysData = snap.val() || {};
      schedulePengurusRender();
    });
    bindPengurusListener(db.ref(`${root}/tglMulaiLajuSantri`), snap => {
      tglMulaiLajuSantri = snap.val() || {};
      schedulePengurusRender();
    });
    bindPengurusListener(db.ref(`${root}/tanggalMulaiSantri`), snap => {
      tanggalMulaiSantri = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_tanggalMulaiSantri', JSON.stringify(tanggalMulaiSantri)); } catch (e) {}
      schedulePengurusRender();
    });
    bindPengurusListener(db.ref(`${root}/specialLiburAsrama`), snap => {
      specialLiburAsrama = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_specialLiburAsrama', JSON.stringify(specialLiburAsrama)); } catch (e) {}
      schedulePengurusRender();
    });
    bindPengurusListener(db.ref(`${root}/settingMalamSabtuPerTanggal`), snap => {
      settingMalamSabtuPerTanggal = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_settingMalamSabtu', JSON.stringify(settingMalamSabtuPerTanggal)); } catch (e) {}
      schedulePengurusRender();
    });

    // Asrama Matrix
    bindPengurusListener(db.ref(`${root}/asramaMatrix`), snap => {
      asramaMatrixData = snap.val() || {};
      schedulePengurusRender();
    });

    // MDNU Matrix
    bindPengurusListener(db.ref(`${root}/mdnuMatrix`), snap => {
      mdnuMatrixData = snap.val() || {};
      schedulePengurusRender();
    });

    // Meja Santri Nakal (penangguhanSantri)
    bindPengurusListener(db.ref(`${root}/penangguhanSantri`), snap => {
      penangguhanData = snap.val() || {};
      updateNakalBadge();
      if (activeTab === 'nakal') renderNakalList();
    });

    // Surat Izin & Catatan Takzir
    bindPengurusListener(db.ref(`${root}/permissionDetailsMap`), snap => {
      permissionsMap = snap.val() || {};
      schedulePengurusRender();
    });
    bindPengurusListener(db.ref(`${root}/takzirDetailsMap`), snap => {
      takzirDetailsMap = snap.val() || {};
      try { sessionStorage.setItem('ppnu_cached_takzirDetailsMap', JSON.stringify(takzirDetailsMap)); } catch (e) {}
      schedulePengurusRender();
    });

    // Override Manual Admin & Ustadz
    bindPengurusListener(db.ref(`${root}/manualCellOverrides`), snap => {
      manualCellOverrides = snap.val() || {};
      schedulePengurusRender();
    });

    // Cuti Santri
    bindPengurusListener(db.ref(`${root}/cutiSantri`), snap => {
      cutiSantriMap = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_cutiSantri', JSON.stringify(cutiSantriMap)); } catch (e) {}
      schedulePengurusRender();
    });

    // Dispensasi Santri (KKN / Tugas Pondok)
    bindPengurusListener(db.ref(`${root}/dispensasiSantri`), snap => {
      dispensasiSantriMap = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_dispensasiSantri', JSON.stringify(dispensasiSantriMap)); } catch (e) {}
      schedulePengurusRender();
    });

    // Catatan Tindak Lanjut Kontrol >= 15% Alpha
    bindPengurusListener(db.ref(`${root}/kontrolAlphaNotes`), snap => {
      kontrolAlphaNotes = snap.val() || {};
      try { sessionStorage.setItem('ppnu_cached_kontrolAlphaNotes', JSON.stringify(kontrolAlphaNotes)); } catch (e) {}
      schedulePengurusRender();
    });

    // Daftar Surat Izin Santri Resmi (Pengganti Google Form)
    bindPengurusListener(db.ref(`${root}/suratIzinList`), snap => {
      suratIzinMap = snap.val() || {};
      try { sessionStorage.setItem('ppnu_cached_suratIzinList', JSON.stringify(suratIzinMap)); } catch (e) {}
      populateIzinMonthOptions();
      populatePemberiIzinDatalist();
      schedulePengurusRender();
    });

    // Takzir Kembali Terlambat dari Surat Izin
    bindPengurusListener(db.ref(`${root}/takzirIzinList`), snap => {
      takzirIzinMap = snap.val() || {};
      try { sessionStorage.setItem('ppnu_cached_takzirIzinList', JSON.stringify(takzirIzinMap)); } catch (e) {}
      schedulePengurusRender();
    });

    if (typeof attachPengurusPaymentListeners === 'function') attachPengurusPaymentListeners();
    if (typeof attachPengurusApprovalListeners === 'function') attachPengurusApprovalListeners();
    if (typeof attachPengurusContactInboxListeners === 'function') attachPengurusContactInboxListeners();
    if (typeof attachPengurusPrintAssetsListeners === 'function') attachPengurusPrintAssetsListeners();

  } catch (err) {
    console.error('Firebase error pengurus:', err);
  }
}

function toggleMobileSidebarPengurus(forceOpen) {
  const sidebar = document.getElementById('pengurusSidebar');
  const backdrop = document.getElementById('mobileSidebarBackdropPengurus');
  const openBtn = document.getElementById('btnOpenMobileSidebarPengurus');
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

function togglePengurusSidebar() {
  const sidebar = document.getElementById('pengurusSidebar');
  if (!sidebar) return;
  const isCollapsed = sidebar.classList.toggle('is-collapsed');
  try { localStorage.setItem('ppnu_pengurus_sidebar_collapsed', isCollapsed ? '1' : '0'); } catch (e) {}
}

document.addEventListener('DOMContentLoaded', () => {
  try {
    if (localStorage.getItem('ppnu_pengurus_sidebar_collapsed') === '1') {
      const sidebar = document.getElementById('pengurusSidebar');
      if (sidebar) sidebar.classList.add('is-collapsed');
    }
  } catch (e) {}
});

window.addEventListener('resize', () => {
  if (window.innerWidth >= 1024) {
    const backdrop = document.getElementById('mobileSidebarBackdropPengurus');
    if (backdrop) backdrop.classList.add('hidden');
    document.body.style.overflow = '';
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (typeof toggleKontrolPeriodPicker === 'function') toggleKontrolPeriodPicker(true);
  if (typeof closeModalIzin === 'function') closeModalIzin();
  if (typeof closeModalCuti === 'function') closeModalCuti();
  if (typeof closeModalTindakLanjut === 'function') closeModalTindakLanjut();
  if (typeof closeModalSantriContacts === 'function') closeModalSantriContacts();
  if (typeof closeModalContactInbox === 'function') closeModalContactInbox();
  if (typeof closeModalIzinPaymentConfig === 'function') closeModalIzinPaymentConfig();
  if (typeof closeModalIzinApprovalConfig === 'function') closeModalIzinApprovalConfig();
  if (typeof closeModalPrintSuratIzin === 'function') closeModalPrintSuratIzin();
  toggleMobileSidebarPengurus(false);
});

function switchTab(tab) {
  if (!isPengurusLoggedIn) return;
  activeTab = tab;
  toggleMobileSidebarPengurus(false);
  const tabs = Object.assign({
    izin: { btn: document.getElementById('tabBtnIzin'), panel: document.getElementById('panelIzin'), title: 'Surat Izin' },
    cuti: { btn: document.getElementById('tabBtnCuti'), panel: document.getElementById('panelCuti'), title: 'Izin Cuti' },
    kontrol: { btn: document.getElementById('tabBtnKontrol'), panel: document.getElementById('panelKontrol'), title: 'Kontrol >= 15%' },
    nakal: { btn: document.getElementById('tabBtnNakal'), panel: document.getElementById('panelNakal'), title: 'Meja Nakal' },
    takzir: { btn: document.getElementById('tabBtnTakzir'), panel: document.getElementById('panelTakzir'), title: 'Buku Takzir' },
  }, typeof getPengurusExtraTabs === 'function' ? getPengurusExtraTabs() : {});

  const titleEl = document.getElementById('topbarPageTitlePengurus');
  if (titleEl && tabs[tab]) titleEl.textContent = tabs[tab].title;

  Object.keys(tabs).forEach(t => {
    const item = tabs[t];
    if (!item || !item.btn || !item.panel) return;
    if (t === tab) {
      item.btn.className = 'sidebar-nav-btn w-full min-h-[44px] px-3 py-2.5 rounded-lg transition flex items-center gap-3 text-xs font-semibold bg-emerald-700 text-white shadow-sm';
      item.panel.classList.remove('hidden');
    } else {
      item.btn.className = 'sidebar-nav-btn w-full min-h-[44px] px-3 py-2.5 rounded-lg transition flex items-center gap-3 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white';
      item.panel.classList.add('hidden');
    }
  });

  renderCurrentTab();
}

function renderCurrentTab() {
  if (!isPengurusLoggedIn) return;
  if (activeTab === 'izin') renderIzinList();
  else if (activeTab === 'cuti' && typeof renderCutiList === 'function') renderCutiList();
  else if (activeTab === 'kontrol') renderKontrolList();
  else if (activeTab === 'nakal') renderNakalList();
  else if (activeTab === 'takzir') renderTakzirList();
  else if (typeof renderPengurusExtraTab === 'function') renderPengurusExtraTab(activeTab);
}

let _pengurusToastTimer = null;

function showToast(msg, icon = '✅') {
  const toast = document.getElementById('toastNotification');
  document.getElementById('toastMessage').innerText = msg;
  document.getElementById('toastIcon').innerText = icon;

  toast.classList.remove('opacity-0', 'pointer-events-none', 'translate-y-3');
  if (_pengurusToastTimer) clearTimeout(_pengurusToastTimer);
  _pengurusToastTimer = setTimeout(() => {
    toast.classList.add('opacity-0', 'pointer-events-none', 'translate-y-3');
    _pengurusToastTimer = null;
  }, 2500);
}
