/**
 * admin-auth-sync.js - Autentikasi Admin, Listener Firebase & Sinkronisasi Cloud
 */
const PPNU_SALT = 'PPNU_SECURE_SALT_2026_';

async function hashPassword(plainText) {
  if (!plainText) return '';
  const msgUint8 = new TextEncoder().encode(PPNU_SALT + plainText.trim());
  if (window.crypto && window.crypto.subtle) {
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', msgUint8);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }
  return plainText.trim();
}

async function verifyPassword(inputPassword, storedHashOrPlain) {
  if (!inputPassword || !storedHashOrPlain) return false;
  const cleanInput = inputPassword.trim();
  const cleanStored = storedHashOrPlain.trim();
  if (cleanStored.length === 64) {
    const computedHash = await hashPassword(cleanInput);
    return computedHash === cleanStored;
  }
  return cleanInput === cleanStored;
}

let auth = null;
let adminDataLoaded = false;
let ustadzAccountsMap = {};

function showAdminLoginCard() {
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
      if (fabAi) fabAi.classList.remove('hidden');
      if (!adminDataLoaded) {
        adminDataLoaded = true;
        loadAllAdminData();
      }
      const urlParams = new URLSearchParams(window.location.search);
      const tabParam = urlParams.get('tab');
      if (tabParam) switchAdminTab(tabParam);
    } else {
      detachAdminPrivateListeners();
      adminDataLoaded = false;
      ustadzAccountsLoaded = false;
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
  if (_adminRenderTimer) clearTimeout(_adminRenderTimer);
  _adminRenderTimer = setTimeout(() => {
    _adminRenderTimer = null;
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
    const root = (window.PPNUConfig && window.PPNUConfig.ROOT_PATH) || 'absensi_ppnu';

    // Sinkronisasi Server Time Offset (Anti-Manipulasi Jam HP)
    db.ref('.info/serverTimeOffset').on('value', snap => {
      if (window.SessionRules) window.SessionRules.setServerOffsetMs(snap.val() || 0);
    });

    // 1. Listen Frozen Until Date (sandi dikelola via Firebase Auth)
    db.ref(`${root}/frozenUntilDate`).on('value', snap => {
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
    db.ref(`${root}/semesterConfig`).on('value', snap => {
      const val = snap.val();
      if (val && typeof val === 'object') {
        semesterConfig = val;
        try { localStorage.setItem('ppnu_cached_semesterConfig', JSON.stringify(semesterConfig)); } catch (e) {}
        populateMonthDropdowns();
        updateSemesterControlUI();
        scheduleAdminRender();
      }
    });
    db.ref(`${root}/semesterArchives`).on('value', snap => {
      semesterArchives = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_semesterArchives', JSON.stringify(semesterArchives)); } catch (e) {}
      updateSemesterControlUI();
    });

    // 2. Listen Holidays
    db.ref(`${root}/holidays`).on('value', snap => {
      holidaysData = snap.val() || {};
      scheduleAdminRender();
    });

    // 3. Listen Status Santri
    db.ref(`${root}/statusSantriAsrama`).on('value', snap => {
      statusSantriAsrama = snap.val() || {};
      scheduleAdminRender();
    });
    db.ref(`${root}/statusSantriMDNU`).on('value', snap => {
      statusSantriMDNU = snap.val() || {};
      scheduleAdminRender();
    });
    db.ref(`${root}/tglMulaiLajuSantri`).on('value', snap => {
      tglMulaiLajuSantri = snap.val() || {};
      scheduleAdminRender();
    });
    db.ref(`${root}/tanggalMulaiSantri`).on('value', snap => {
      tanggalMulaiSantri = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_tanggalMulaiSantri', JSON.stringify(tanggalMulaiSantri)); } catch (e) {}
      scheduleAdminRender();
    });
    db.ref(`${root}/cutiSantri`).on('value', snap => {
      cutiSantri = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_cutiSantri', JSON.stringify(cutiSantri)); } catch (e) {}
      scheduleAdminRender();
    });
    db.ref(`${root}/dispensasiSantri`).on('value', snap => {
      dispensasiSantri = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_dispensasiSantri', JSON.stringify(dispensasiSantri)); } catch (e) {}
      scheduleAdminRender();
    });

    // 4. Listen Matrix Asrama & MDNU
    db.ref(`${root}/asramaMatrix`).on('value', snap => {
      asramaMatrixData = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_asramaMatrix', JSON.stringify(asramaMatrixData)); } catch (e) {}
      populateMonthDropdowns();
      scheduleAdminRender();
    });
    db.ref(`${root}/mdnuMatrix`).on('value', snap => {
      mdnuMatrixData = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_mdnuMatrix', JSON.stringify(mdnuMatrixData)); } catch (e) {}
      populateMonthDropdowns();
      scheduleAdminRender();
    });

    // 5. Listen Santri Master (dataSantriInduk & santriList)
    db.ref(`${root}/dataSantriInduk`).on('value', snap => {
      const val = snap.val();
      if (val) {
        const arr = Array.isArray(val) ? val : Object.values(val);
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

    db.ref(`${root}/santriList`).on('value', snap => {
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
    db.ref(`${root}/manualCellOverrides`).on('value', snap => {
      manualCellOverrides = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_manualCellOverrides', JSON.stringify(manualCellOverrides)); } catch (e) {}
      scheduleAdminRender();
    });

    // 7. Listen permissionDetailsMap & takzirDetailsMap
    db.ref(`${root}/permissionDetailsMap`).on('value', snap => {
      permissionDetailsMap = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_permissionDetailsMap', JSON.stringify(permissionDetailsMap)); } catch (e) {}
      scheduleAdminRender();
    });
    db.ref(`${root}/takzirDetailsMap`).on('value', snap => {
      takzirDetailsMap = snap.val() || {};
      scheduleAdminRender();
    });

    // 8. Listen specialLiburAsrama
    db.ref(`${root}/specialLiburAsrama`).on('value', snap => {
      specialLiburAsrama = snap.val() || {};
      try { localStorage.setItem('ppnu_cached_specialLiburAsrama', JSON.stringify(specialLiburAsrama)); } catch (e) {}
      scheduleAdminRender();
    });

    // 9. Listen settingMalamSabtuPerTanggal
    db.ref(`${root}/settingMalamSabtuPerTanggal`).on('value', snap => {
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
