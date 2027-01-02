/**
 * ustadz-auth.js - Auth Asatidz, Ganti PIN & Mode Piket Portal Ustadz
 */
function updateUstadzIdentityUI() {
  const chip = document.getElementById('ustadzNameChip');
  const sideName = document.getElementById('ustadzSidebarName');
  const btnPin = document.getElementById('btnGantiPinUstadz');
  const nama = (currentUstadzProfile && currentUstadzProfile.nama) ? currentUstadzProfile.nama : '';
  if (chip) {
    if (nama) {
      chip.textContent = '👤 ' + nama;
      chip.classList.remove('hidden');
    } else {
      chip.classList.add('hidden');
    }
  }
  if (sideName) {
    sideName.textContent = nama || (isPiketModeUnlocked ? 'Mode Piket Admin' : 'Akun Ustadz');
  }
  if (btnPin) {
    const adminUid = (window.PPNUConfig && window.PPNUConfig.ADMIN_UID) || '';
    const showPinBtn = Boolean(auth && auth.currentUser && auth.currentUser.uid !== adminUid);
    btnPin.classList.toggle('hidden', !showPinBtn);
    btnPin.classList.toggle('flex', showPinBtn);
  }
}

function resetUstadzSessionState() {
  if (window.PPNUUstadzDataLoader) PPNUUstadzDataLoader.resetSessionState();
  hasUnsavedChanges = false;
  localAttendanceState = {};
  activeClassStudents = [];
  userManualSession = false;
  userManualDate = false;
  lastNotifiedNewSession = '';
  _lastLockSignature = '';
  _lastEvalMinuteKey = '';
  if (typeof resetSessionPillsCache === 'function') resetSessionPillsCache();
  if (window.PPNURules) {
    const wibToday = PPNURules.getWIBTime().dateISO;
    currentDateISO = wibToday;
    asatidzDateISO = wibToday;
    const elTgl = document.getElementById('inputTanggalUstadz');
    if (elTgl) elTgl.value = wibToday;
    const elTglAs = document.getElementById('inputTanggalAsatidzA');
    if (elTglAs) elTglAs.value = wibToday;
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
      resetUstadzSessionState();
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
      currentUstadzProfile = { uid: user.uid, nama: info.nama || info.username, username: info.username || '', scope: info.scope || '' };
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

function applyUstadzScopeUI() {
  const isPutriScope = Boolean(window.PPNUAsramaPutriRules && PPNUAsramaPutriRules.isAsramaPutriAccount(currentUstadzProfile));
  const btnRekapMapel = document.getElementById('tabBtnRekapMapel');
  const btnAsatidz = document.getElementById('tabBtnAsatidz');
  const btnRekap = document.getElementById('tabBtnRekap');
  if (btnRekapMapel) btnRekapMapel.classList.toggle('hidden', isPutriScope);
  if (btnAsatidz) btnAsatidz.classList.toggle('hidden', isPutriScope);
  if (btnRekap) btnRekap.classList.toggle('hidden', isPutriScope);
  if (isPutriScope) {
    activePortalTab = 'santri';
    const titleEl = document.getElementById('topbarPageTitleUstadz');
    if (titleEl) titleEl.textContent = 'Absen Asrama Putri';
  }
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
    applyUstadzScopeUI();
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
  resetUstadzSessionState();
  if (auth) {
    try { await auth.signOut(); } catch (e) {}
  }
  const idInput = document.getElementById('inputIdUstadz');
  if (idInput) idInput.value = '';
  const input = document.getElementById('inputPinUstadz');
  if (input) input.value = '';
  setAuthUI(false);
  tampilkanToast('🔒 Sesi ustadz terkunci.');
}

function openModalGantiPinUstadz() {
  if (typeof toggleMobileSidebarUstadz === 'function') toggleMobileSidebarUstadz(false);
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
    const code = err && err.code;
    if (code === 'auth/wrong-password' || code === 'auth/invalid-credential' || code === 'auth/invalid-login-credentials') {
      alert('PIN lama salah!');
    } else if (code === 'auth/too-many-requests') {
      alert('Terlalu banyak percobaan gagal. Tunggu beberapa menit lalu coba lagi.');
    } else {
      alert('Gagal mengganti PIN: ' + (err && err.message ? err.message : err));
    }
  }
}

function handlePiketModeButton() {
  if (typeof toggleMobileSidebarUstadz === 'function') toggleMobileSidebarUstadz(false);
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
      ? 'sidebar-nav-btn w-full min-h-[44px] px-3 py-2.5 rounded-lg transition flex items-center gap-3 text-xs font-bold bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200'
      : 'sidebar-nav-btn w-full min-h-[44px] px-3 py-2.5 rounded-lg transition flex items-center gap-3 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white';
    btn.innerHTML = isPiketModeUnlocked
      ? '<svg class="w-[18px] h-[18px] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z"/></svg><span class="sidebar-text truncate">Kunci Mode Piket</span>'
      : '<svg class="w-[18px] h-[18px] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg><span class="sidebar-text truncate">Buka Mode Piket</span>';
  }
  const roleBadge = document.getElementById('ustadzSidebarRoleBadge');
  if (roleBadge) {
    roleBadge.textContent = isPiketModeUnlocked ? 'Mode Piket' : 'Pengajar';
    roleBadge.className = isPiketModeUnlocked
      ? 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 shrink-0'
      : 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shrink-0';
  }
  _lastEvalMinuteKey = '';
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
      if (activePortalTab === 'rekapMapel' && window.PPNUUstadzRekapMapel) PPNUUstadzRekapMapel.renderRekapMapelPanel();
    }
  }
}
