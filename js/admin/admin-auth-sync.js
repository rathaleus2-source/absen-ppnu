/**
 * admin-auth-sync.js - Autentikasi Admin, Listener Firebase & Sinkronisasi Cloud
 */
let auth = null;
let adminDataLoaded = false;
let adminListenersStarted = false;
let adminActiveListeners = [];
let ustadzAccountsMap = {};

function bindAdminListener(ref, handler) {
  ref.on('value', handler);
  adminActiveListeners.push({ ref, handler });
}

function setAdminNavVisible(visible) {
  ['adminSidebar', 'btnOpenMobileSidebar', 'btnToggleSidebar'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = visible ? '' : 'none';
  });
}

function setAdminWorkspaceVisible(visible) {
  const ws = document.getElementById('adminWorkspace');
  if (ws) ws.classList.toggle('hidden', !visible);
  setAdminNavVisible(visible);
  if (!visible && typeof toggleMobileSidebar === 'function') {
    toggleMobileSidebar(false);
  }
}

function stopAdminDataListeners() {
  if (_adminRenderTimer) {
    clearTimeout(_adminRenderTimer);
    _adminRenderTimer = null;
  }
  adminActiveListeners.forEach(({ ref, handler }) => {
    try { ref.off('value', handler); } catch (e) {}
  });
  adminActiveListeners = [];
  adminListenersStarted = false;
}

function clearSensitiveAdminState() {
  takzirDetailsMap = {};
  ustadzAccountsMap = {};
  if (typeof aiAdminConfig !== 'undefined') aiAdminConfig = {};
  asramaMatrixData = {};
  mdnuMatrixData = {};
  rawSantriList = [];
  ['asramaTableBody', 'mdnuTableBody', 'santriIndukList', 'listUstadzAccounts'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = '';
  });
}

function showAdminLoginCard() {
  setAdminWorkspaceVisible(false);
  const overlay = document.getElementById('authGateOverlay');
  const checking = document.getElementById('adminAuthCheckingCard');
  const loginCard = document.getElementById('adminAuthLoginCard');
  if (checking) checking.classList.add('hidden');
  if (loginCard) loginCard.classList.remove('hidden');
  if (overlay) overlay.classList.remove('hidden');
  setTimeout(() => {
    const inp = document.getElementById('inputAdminPassword');
    if (inp) inp.focus();
  }, 60);
}

function checkAuthSession() {
  const overlay = document.getElementById('authGateOverlay');
  if (!auth) {
    showAdminLoginCard();
    return;
  }
  auth.onAuthStateChanged(user => {
    const adminUid = (window.PPNUConfig && window.PPNUConfig.ADMIN_UID) || '';
    const fabAi = document.getElementById('btnOpenAiAdmin');
    if (user && user.uid === adminUid) {
      if (overlay) overlay.classList.add('hidden');
      setAdminWorkspaceVisible(true);
      if (fabAi) fabAi.classList.remove('hidden');
      if (!adminDataLoaded) {
        adminDataLoaded = true;
        if (typeof loadOfflineFirstData === 'function') loadOfflineFirstData();
        if (typeof updateFrozenControlUI === 'function') updateFrozenControlUI();
        if (typeof populateMonthDropdowns === 'function') populateMonthDropdowns();
        startAdminDataListeners();
        loadAllAdminData();
      }
      const urlParams = new URLSearchParams(window.location.search);
      const tabParam = urlParams.get('tab');
      if (tabParam) switchAdminTab(tabParam);
    } else {
      stopAdminDataListeners();
      detachAdminPrivateListeners();
      adminDataLoaded = false;
      ustadzAccountsLoaded = false;
      clearSensitiveAdminState();
      showAdminLoginCard();
      if (fabAi) fabAi.classList.add('hidden');
      if (typeof closeAiDrawer === 'function') closeAiDrawer();
    }
  });
}

async function handleAdminLogin(e) {
  e.preventDefault();
  const input = (document.getElementById('inputAdminPassword').value || '').trim();
  const err = document.getElementById('authErrorMsg');
  if (err) err.classList.add('hidden');
  if (!auth) {
    alert('Koneksi Firebase Auth belum siap.');
    return;
  }
  const adminEmail = (window.PPNUConfig && window.PPNUConfig.ADMIN_EMAIL) || 'admin@ppnu.internal';
  try {
    await auth.setPersistence(firebase.auth.Auth.Persistence.SESSION);
    await auth.signInWithEmailAndPassword(adminEmail, input);
    document.getElementById('inputAdminPassword').value = '';
  } catch (error) {
    if (err) {
      if (error.code === 'auth/too-many-requests') {
        err.textContent = 'Terlalu banyak percobaan gagal. Tunggu beberapa menit.';
      } else {
        err.textContent = 'Kata sandi Admin salah!';
      }
      err.classList.remove('hidden');
    }
  }
}

async function lockAdminSession() {
  sessionStorage.removeItem('ppnu_admin_session_token');
  sessionStorage.removeItem('ppnu_admin_auth');
  if (auth) {
    try { await auth.signOut(); } catch (e) {}
  }
  window.location.reload();
}

let _adminRenderTimer = null;
function scheduleAdminRender() {
  if (!adminDataLoaded) return;
  if (_adminRenderTimer) clearTimeout(_adminRenderTimer);
  _adminRenderTimer = setTimeout(() => {
    _adminRenderTimer = null;
    if (!adminDataLoaded) return;
    renderLiburTable();
    renderSantriIndukList();
    if (currentAdminTab === 'asrama') renderAsramaSpreadsheet();
    else if (currentAdminTab === 'mdnu') renderMDNUSpreadsheet();
    else if (currentAdminTab === 'malamSabtu') renderAdminPanelMalamSabtu();
  }, 60);
}

function initFirebaseAdmin() {
  try {
    const cfg = window.PPNUConfig && window.PPNUConfig.firebaseConfig;
    if (!cfg) return;
    adminFirebaseApp = firebase.apps.find(a => a.name === 'ppnu-admin')
      || firebase.initializeApp(cfg, 'ppnu-admin');

    auth = adminFirebaseApp.auth();
    auth.setPersistence(firebase.auth.Auth.Persistence.SESSION).catch(() => {});
    db = adminFirebaseApp.database();

    // Sinkronisasi Server Time Offset (Anti-Manipulasi Jam HP)
    db.ref('.info/serverTimeOffset').on('value', snap => {
      if (window.SessionRules) window.SessionRules.setServerOffsetMs(snap.val() || 0);
    });
    if (window.PPNUShared && window.PPNUShared.initConnectionGuard) window.PPNUShared.initConnectionGuard(db);
  } catch (e) {
    console.warn("Mode offline admin aktif:", e);
  }
}

function startAdminDataListeners() {
  if (!db || adminListenersStarted) return;
  adminListenersStarted = true;
  const root = (window.PPNUConfig && window.PPNUConfig.ROOT_PATH) || 'absensi_ppnu';
  try {
    // 1. Listen Frozen Until Date (sandi dikelola via Firebase Auth)
    bindAdminListener(db.ref(`${root}/frozenUntilDate`), snap => {
      const val = snap.exists() ? String(snap.val() || '').trim() : '';
      if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
        cloudFrozenUntilDate = val;
        try { localStorage.setItem('ppnu_cached_frozenUntilDate', val); } catch (e) {}
      } else {
        cloudFrozenUntilDate = null;
        try { localStorage.removeItem('ppnu_cached_frozenUntilDate'); } catch (e) {}
      }
      if (window.PPNUStorageAdapter && window.PPNUStorageAdapter.setFrozenUntilDate) {
        window.PPNUStorageAdapter.setFrozenUntilDate(getFrozenDate());
      }
      populateMonthDropdowns();
      updateFrozenControlUI();
      scheduleAdminRender();
    });
    bindAdminListener(db.ref(`${root}/semesterConfig`), snap => {
      const val = snap.val();
      if (val && typeof val === 'object') {
        semesterConfig = val;
        if (window.PPNUAsramaPutriRules) PPNUAsramaPutriRules.setStartDateFromSemesterConfig(semesterConfig);
        try { localStorage.setItem('ppnu_cached_semesterConfig', JSON.stringify(semesterConfig)); } catch (e) {}
        populateMonthDropdowns();
        updateSemesterControlUI();
        scheduleAdminRender();
      }
    });
    bindAdminListener(db.ref(`${root}/semesterArchives`), snap => {
      semesterArchives = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_semesterArchives', JSON.stringify(semesterArchives)); } catch (e) {}
      updateSemesterControlUI();
    });

    // 2. Listen Holidays
    bindAdminListener(db.ref(`${root}/holidays`), snap => {
      holidaysData = snap.val() || {};
      scheduleAdminRender();
    });

    // 3. Listen Status Santri
    bindAdminListener(db.ref(`${root}/statusSantriAsrama`), snap => {
      statusSantriAsrama = snap.val() || {};
      scheduleAdminRender();
    });
    bindAdminListener(db.ref(`${root}/statusSantriMDNU`), snap => {
      statusSantriMDNU = snap.val() || {};
      scheduleAdminRender();
    });
    bindAdminListener(db.ref(`${root}/tglMulaiLajuSantri`), snap => {
      tglMulaiLajuSantri = snap.val() || {};
      scheduleAdminRender();
    });
    bindAdminListener(db.ref(`${root}/tanggalMulaiSantri`), snap => {
      tanggalMulaiSantri = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_tanggalMulaiSantri', JSON.stringify(tanggalMulaiSantri)); } catch (e) {}
      scheduleAdminRender();
    });
    bindAdminListener(db.ref(`${root}/cutiSantri`), snap => {
      cutiSantri = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_cutiSantri', JSON.stringify(cutiSantri)); } catch (e) {}
      scheduleAdminRender();
    });
    bindAdminListener(db.ref(`${root}/dispensasiSantri`), snap => {
      dispensasiSantri = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_dispensasiSantri', JSON.stringify(dispensasiSantri)); } catch (e) {}
      scheduleAdminRender();
    });

    // 4. Listen Matrix Asrama & MDNU
    bindAdminListener(db.ref(`${root}/asramaMatrix`), snap => {
      asramaMatrixData = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_asramaMatrix', JSON.stringify(asramaMatrixData)); } catch (e) {}
      populateMonthDropdowns();
      scheduleAdminRender();
    });
    bindAdminListener(db.ref(`${root}/mdnuMatrix`), snap => {
      mdnuMatrixData = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_mdnuMatrix', JSON.stringify(mdnuMatrixData)); } catch (e) {}
      populateMonthDropdowns();
      scheduleAdminRender();
    });

    // 5. Listen Santri Master (dataSantriInduk & santriList)
    bindAdminListener(db.ref(`${root}/dataSantriInduk`), snap => {
      const val = snap.val();
      if (val) {
        dataSantriIndukKeyByPin = {};
        const entries = Array.isArray(val) ? val.map((v, i) => [String(i), v]) : Object.entries(val);
        entries.forEach(([key, s]) => {
          if (!s || !s.pin) return;
          const pin = String(s.pin).toUpperCase().trim();
          if (!pin || pin === '-') return;
          if (!dataSantriIndukKeyByPin[pin] || key === pin) {
            dataSantriIndukKeyByPin[pin] = String(key);
          }
        });
        const arr = entries.map(([, v]) => v);
        rawSantriList = arr.filter(s => s && (s.nama || s.pin)).map(s => {
          const pin = String(s.pin || '').toUpperCase().trim();
          const kelas = s.kelas || (window.PPNUSantriStore ? window.PPNUSantriStore.extractClassFromPin(pin) : (pin && pin !== '-' ? pin.substring(0, 3) : '-'));
          return {
            pin: pin || '-',
            nama: s.nama || s.name || s.namaMesin || pin,
            name: s.nama || s.name || s.namaMesin || pin,
            kelas,
            kamar: s.kamar || '-',
            status: s.status || 'mukim',
            tglBoyong: s.tglBoyong || '',
            tglMulaiLaju: s.tglMulaiLaju || ''
          };
        });
        try { localStorage.setItem('ppnu_cached_santriList', JSON.stringify(rawSantriList)); } catch (e) {}
        scheduleAdminRender();
      }
    });

    bindAdminListener(db.ref(`${root}/santriList`), snap => {
      if (!rawSantriList || rawSantriList.length === 0) {
        const val = snap.val();
        if (val) {
          const arr = Array.isArray(val) ? val : Object.values(val);
          rawSantriList = arr.map(s => {
            const pin = String(s.pin || '').toUpperCase().trim();
            return {
              pin: pin || '-',
              nama: s.nama || s.name || pin,
              name: s.nama || s.name || pin,
              kelas: s.kelas || (window.PPNUSantriStore ? window.PPNUSantriStore.extractClassFromPin(pin) : (pin && pin !== '-' ? pin.substring(0, 3) : '-')),
              kamar: s.kamar || '-',
              status: s.status || 'mukim',
              tglBoyong: s.tglBoyong || '',
              tglMulaiLaju: s.tglMulaiLaju || ''
            };
          });
          scheduleAdminRender();
        }
      }
    });

    // 6. Listen manualCellOverrides
    bindAdminListener(db.ref(`${root}/manualCellOverrides`), snap => {
      manualCellOverrides = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_manualCellOverrides', JSON.stringify(manualCellOverrides)); } catch (e) {}
      scheduleAdminRender();
    });

    // 7. Listen permissionDetailsMap & takzirDetailsMap
    bindAdminListener(db.ref(`${root}/permissionDetailsMap`), snap => {
      permissionDetailsMap = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_permissionDetailsMap', JSON.stringify(permissionDetailsMap)); } catch (e) {}
      scheduleAdminRender();
    });
    bindAdminListener(db.ref(`${root}/takzirDetailsMap`), snap => {
      takzirDetailsMap = snap.val() || {};
      scheduleAdminRender();
    });

    // 8. Listen specialLiburAsrama
    bindAdminListener(db.ref(`${root}/specialLiburAsrama`), snap => {
      specialLiburAsrama = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_specialLiburAsrama', JSON.stringify(specialLiburAsrama)); } catch (e) {}
      scheduleAdminRender();
    });

    // 9. Listen settingMalamSabtuPerTanggal
    bindAdminListener(db.ref(`${root}/settingMalamSabtuPerTanggal`), snap => {
      settingMalamSabtuPerTanggal = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_settingMalamSabtu', JSON.stringify(settingMalamSabtuPerTanggal)); } catch (e) {}
      scheduleAdminRender();
    });

  } catch (e) {
    console.warn("Mode offline admin aktif:", e);
  }
}

let ustadzAccountsListenerAttached = false;
let ustadzAccountsLoaded = false;
let ustadzAccountsRef = null;
let ustadzAccountsCallback = null;
let aiConfigRef = null;
let aiConfigCallback = null;
let privateListenerRetryTimer = null;

function detachAdminPrivateListeners() {
  if (privateListenerRetryTimer) {
    clearTimeout(privateListenerRetryTimer);
    privateListenerRetryTimer = null;
  }
  if (ustadzAccountsRef && ustadzAccountsCallback) {
    try { ustadzAccountsRef.off('value', ustadzAccountsCallback); } catch (e) {}
  }
  if (aiConfigRef && aiConfigCallback) {
    try { aiConfigRef.off('value', aiConfigCallback); } catch (e) {}
  }
  ustadzAccountsRef = null;
  ustadzAccountsCallback = null;
  aiConfigRef = null;
  aiConfigCallback = null;
  ustadzAccountsListenerAttached = false;
  if (typeof detachAdminWaListeners === 'function') detachAdminWaListeners();
}

async function attachAdminPrivateListeners(retryAttempt = 0) {
  const adminUid = (window.PPNUConfig && window.PPNUConfig.ADMIN_UID) || '';
  if (!db || !auth || !auth.currentUser || auth.currentUser.uid !== adminUid) return;
  if (ustadzAccountsListenerAttached) return;
  ustadzAccountsListenerAttached = true;

  try {
    await auth.currentUser.getIdToken(retryAttempt > 0);
  } catch (e) {}

  if (!db || !auth || !auth.currentUser || auth.currentUser.uid !== adminUid) {
    ustadzAccountsListenerAttached = false;
    return;
  }

  const root = getDbRoot();
  ustadzAccountsRef = db.ref(`${root}/ustadzAccounts`);
  ustadzAccountsCallback = snap => {
    ustadzAccountsLoaded = true;
    ustadzAccountsMap = snap.exists() ? (snap.val() || {}) : {};
    renderUstadzAccountsList();
  };
  ustadzAccountsRef.on('value', ustadzAccountsCallback, err => {
    console.warn('Gagal memuat ustadzAccounts:', err && err.code ? err.code : err);
    detachAdminPrivateListeners();
    if (retryAttempt < 3) {
      const delays = [600, 1500, 3000];
      privateListenerRetryTimer = setTimeout(() => {
        privateListenerRetryTimer = null;
        attachAdminPrivateListeners(retryAttempt + 1);
      }, delays[retryAttempt] || 1500);
    } else {
      const box = document.getElementById('listUstadzAccounts');
      if (box) {
        box.innerHTML = `<div class="p-4 text-center space-y-2">
          <div class="text-rose-600 font-semibold">Gagal memuat daftar akun ustadz (${escapeHtml((err && err.code) || 'koneksi terputus')}).</div>
          <button type="button" onclick="retryLoadUstadzAccounts()" class="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] transition">Muat Ulang Daftar</button>
        </div>`;
      }
    }
  });

  aiConfigRef = db.ref(`${root}/aiConfig`);
  aiConfigCallback = snap => {
    aiAdminConfig = snap.exists() ? (snap.val() || {}) : {};
    updateAiConfigUI();
  };
  aiConfigRef.on('value', aiConfigCallback, err => {
    console.warn('Gagal memuat aiConfig:', err && err.code ? err.code : err);
  });

  if (typeof attachAdminWaListeners === 'function') attachAdminWaListeners();
}

function retryLoadUstadzAccounts() {
  const box = document.getElementById('listUstadzAccounts');
  if (box) {
    box.innerHTML = '<div class="p-3 text-slate-500 text-center">Memuat ulang daftar akun ustadz...</div>';
  }
  detachAdminPrivateListeners();
  attachAdminPrivateListeners(1);
}

function loadAllAdminData() {
  attachAdminPrivateListeners(0);
  renderAsramaSpreadsheet();
  renderSantriIndukList();
  renderLiburTable();
}
