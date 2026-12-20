/**
 * admin-security.js - Pengaturan Semester, Gembok Arsip, Akun Ustadz, Sandi & Hapus Data
 */
function updateFrozenControlUI() {
  const frozenDate = getFrozenDate();
  const badge = document.getElementById('badgeFrozenStatus');
  const inputEl = document.getElementById('inputFrozenUntilDate');
  if (inputEl) inputEl.value = frozenDate;
  if (badge) {
    if (frozenDate <= '2026-07-13') {
      badge.className = 'text-[11px] font-mono font-bold px-2.5 py-1 rounded-full bg-amber-700 text-white border border-amber-800 shrink-0';
      badge.textContent = 'Klarifikasi Terbuka (Mulai 14 Jul 2026)';
    } else {
      badge.className = 'text-[11px] font-mono font-bold px-2.5 py-1 rounded-full bg-white text-amber-900 border border-amber-300 shrink-0';
      badge.textContent = `Terkunci s.d. ${frozenDate}`;
    }
  }
}

async function saveFrozenUntilDateValue(targetDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(targetDate || ''))) {
    alert('Format tanggal gembok tidak valid.');
    return;
  }
  const isOpening = targetDate <= '2026-07-13';
  const msg = isOpening
    ? 'Buka gembok klarifikasi semester mulai awal semester (14 Jul 2026) untuk Admin & Surat Izin Pengurus?'
    : `Atur gembok arsip terkunci sampai dengan tanggal ${targetDate}?`;
  if (!confirm(msg)) return;

  try {
    const root = getDbRoot();
    const updates = {};
    updates[`${root}/frozenUntilDate`] = targetDate;
    updates[`${root}/meta/lastUpdated`] = new Date().toISOString();

    if (db) {
      await db.ref().update(updates);
    } else if (adminFirebaseApp) {
      await adminFirebaseApp.database().ref().update(updates);
    }

    cloudFrozenUntilDate = targetDate;
    try { localStorage.setItem('ppnu_cached_frozenUntilDate', targetDate); } catch (e) {}
    if (window.PPNUStorageAdapter && window.PPNUStorageAdapter.setFrozenUntilDate) {
      window.PPNUStorageAdapter.setFrozenUntilDate(targetDate);
    }

    updateFrozenControlUI();
    renderAsramaSpreadsheet();
    renderMDNUSpreadsheet();
    renderAdminPanelMalamSabtu();
    alert(isOpening
      ? '🔓 Gembok klarifikasi dibuka mulai 14 Jul 2026! Jangan lupa kunci kembali setelah klarifikasi selesai.'
      : `🧊 Gembok arsip berhasil dikunci sampai dengan ${targetDate}.`);
  } catch (err) {
    alert('Gagal memperbarui tanggal gembok: ' + err.message);
  }
}

function setQuickFrozenDate(targetDate) {
  return saveFrozenUntilDateValue(targetDate);
}

function handleSimpanFrozenDate(e) {
  e.preventDefault();
  const val = document.getElementById('inputFrozenUntilDate')?.value;
  return saveFrozenUntilDateValue(val);
}

function updateSemesterControlUI() {
  const cfg = getNormalizedSemesterConfig();
  const sem1 = cfg.semesters.find(s => s.id === 'sem1_2026') || cfg.semesters[0];
  const sem2 = cfg.semesters.find(s => s.id === 'sem2_2026') || cfg.semesters[1] || { id: 'sem2_2026', asramaStart: '2026-12-01', mdnuStart: '2026-12-01', endDate: '' };

  const badge = document.getElementById('badgeSemesterActiveStatus');
  if (badge) {
    const isSem2 = cfg.activeSemesterId === 'sem2_2026';
    badge.className = isSem2
      ? 'text-[11px] font-mono font-bold px-2.5 py-1 rounded-full bg-emerald-700 text-white border border-emerald-800 shrink-0'
      : 'text-[11px] font-mono font-bold px-2.5 py-1 rounded-full bg-white text-emerald-900 border border-emerald-300 shrink-0';
    badge.textContent = isSem2 ? '🟢 Semester 2 Aktif' : '📦 Semester 1 Aktif';
  }

  const infoEl = document.getElementById('infoSem1SnapshotStatus');
  const badgeSnap = document.getElementById('badgeSem1SnapshotCount');
  const arc = semesterArchives && semesterArchives[sem1.id];
  if (infoEl) {
    if (arc && arc.totalSantri) {
      const ts = arc.createdAt ? arc.createdAt.slice(0, 16).replace('T', ' ') : '-';
      infoEl.textContent = `✅ Tersimpan: ${arc.totalSantri} santri (${arc.asramaStart} s.d. ${arc.endDate}) • Update: ${ts}`;
    } else {
      infoEl.textContent = `⚠️ Snapshot Semester 1 belum dibuat (${sem1.asramaStart} s.d. ${sem1.endDate || '2026-11-30'}).`;
    }
  }
  if (badgeSnap) {
    if (arc && arc.totalSantri) {
      badgeSnap.className = 'text-[11px] font-mono font-bold px-2.5 py-1 rounded-full bg-white text-slate-800 border border-slate-300 shrink-0';
      badgeSnap.textContent = `${arc.totalSantri} Santri Tersimpan`;
    } else {
      badgeSnap.className = 'text-[11px] font-mono font-bold px-2.5 py-1 rounded-full bg-white text-amber-900 border border-amber-300 shrink-0';
      badgeSnap.textContent = 'Belum Dibuat';
    }
  }

  const inAsr = document.getElementById('inputSem2AsramaStart');
  const inMdn = document.getElementById('inputSem2MdnuStart');
  const inEnd = document.getElementById('inputSem2EndDate');
  const selAct = document.getElementById('selectActiveSemesterDefault');
  if (inAsr) inAsr.value = sem2.asramaStart || '2026-12-01';
  if (inMdn) inMdn.value = sem2.mdnuStart || '2026-12-01';
  if (inEnd) inEnd.value = sem2.endDate || '';
  if (selAct) selAct.value = cfg.activeSemesterId || 'sem1_2026';
}

async function handleRefreshSem1Snapshot() {
  const cfg = getNormalizedSemesterConfig();
  const sem1 = cfg.semesters.find(s => s.id === 'sem1_2026') || cfg.semesters[0];
  if (!confirm(`Hitung ulang & simpan Snapshot Arsip Final ${sem1.label} (${sem1.asramaStart} s.d. ${sem1.endDate || '2026-11-30'}) ke Cloud?`)) {
    return;
  }
  const btn = document.getElementById('btnRefreshSem1Snap');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Menghitung Snapshot...';
  }
  try {
    const snapshot = PPNUStorageAdapter.computeSemesterSnapshot({
      semester: sem1,
      santriList: getSantriMasterList(),
      asramaMatrix: asramaMatrixData,
      mdnuMatrix: mdnuMatrixData,
      manualCellOverrides,
      permissionDetailsMap,
      specialLiburAsrama,
      settingMalamSabtuPerTanggal,
      holidaysData,
      statusSantriAsrama,
      statusSantriMDNU,
      tglMulaiLajuSantri,
      tanggalMulaiSantri,
      cutiSantri,
      dispensasiSantri,
      rulesLib: window.PPNURules,
      todayISO: getAdminTodayISO(),
    });

    const root = getDbRoot();
    const updates = {};
    updates[`${root}/semesterArchives/${sem1.id}`] = snapshot;
    updates[`${root}/meta/lastUpdated`] = new Date().toISOString();
    updates[`${root}/meta/updatedBy`] = `Admin Perbarui Snapshot ${sem1.shortLabel || sem1.id}`;

    if (db) {
      await db.ref().update(updates);
    } else if (adminFirebaseApp) {
      await adminFirebaseApp.database().ref().update(updates);
    }

    if (!semesterArchives) semesterArchives = {};
    semesterArchives[sem1.id] = snapshot;
    try { localStorage.setItem('ppnu_cached_semesterArchives', JSON.stringify(semesterArchives)); } catch (e) {}
    updateSemesterControlUI();
    alert(`✅ Snapshot ${sem1.shortLabel || 'Semester 1'} berhasil disimpan (${snapshot.totalSantri} santri).`);
  } catch (err) {
    alert('Gagal memperbarui snapshot Semester 1: ' + err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = '📸 Perbarui Snapshot Semester 1';
    }
  }
}

async function handleSimpanSemesterConfig(e) {
  e.preventDefault();
  const asramaStart = document.getElementById('inputSem2AsramaStart')?.value || '';
  const mdnuStart = document.getElementById('inputSem2MdnuStart')?.value || '';
  const endDate = document.getElementById('inputSem2EndDate')?.value || '';
  const activeSemesterId = document.getElementById('selectActiveSemesterDefault')?.value || 'sem1_2026';

  if (!/^\d{4}-\d{2}-\d{2}$/.test(asramaStart) || !/^\d{4}-\d{2}-\d{2}$/.test(mdnuStart)) {
    alert('Tanggal mulai Semester 2 tidak valid.');
    return;
  }
  if (endDate && endDate < asramaStart) {
    alert('Tanggal akhir Semester 2 tidak boleh lebih awal dari tanggal mulai.');
    return;
  }

  const baseCfg = getNormalizedSemesterConfig();
  const nextSemesters = baseCfg.semesters.map(s => {
    if (s.id === 'sem2_2026') {
      return {
        ...s,
        asramaStart,
        mdnuStart,
        endDate,
        status: (activeSemesterId === 'sem2_2026') ? 'active' : (s.status === 'closed' ? 'closed' : 'upcoming'),
      };
    }
    return { ...s };
  });
  const nextConfig = {
    activeSemesterId,
    semesters: nextSemesters,
  };

  try {
    const root = getDbRoot();
    const updates = {};
    updates[`${root}/semesterConfig`] = nextConfig;
    updates[`${root}/meta/lastUpdated`] = new Date().toISOString();
    updates[`${root}/meta/updatedBy`] = `Admin Atur Semester (${activeSemesterId})`;

    if (db) {
      await db.ref().update(updates);
    } else if (adminFirebaseApp) {
      await adminFirebaseApp.database().ref().update(updates);
    }

    semesterConfig = nextConfig;
    try { localStorage.setItem('ppnu_cached_semesterConfig', JSON.stringify(semesterConfig)); } catch (e) {}
    populateMonthDropdowns();
    updateSemesterControlUI();
    renderAsramaSpreadsheet();
    renderMDNUSpreadsheet();
    alert(`✅ Pengaturan periode semester berhasil disimpan (Default: ${activeSemesterId === 'sem2_2026' ? 'Semester 2' : 'Semester 1'}).`);
  } catch (err) {
    alert('Gagal menyimpan pengaturan semester: ' + err.message);
  }
}

async function handleHapusPerTanggal(e) {
  e.preventDefault();
  const dateISO = document.getElementById('inputHapusTanggal').value;
  const target = document.getElementById('selectHapusTarget').value;

  // Pagar pengaman permanen: Hapus Data 1 Tanggal selalu memblokir <= 2026-11-30 meski mode klarifikasi dibuka
  const hardDeleteFloor = '2026-11-30';
  const frozenDate = getFrozenDate();
  const effectiveDeleteFloor = (frozenDate > hardDeleteFloor) ? frozenDate : hardDeleteFloor;
  if (dateISO <= effectiveDeleteFloor) {
    alert(`🚨 DITOLAK: Hapus Data 1 Tanggal dipagari permanen untuk tanggal ≤ ${effectiveDeleteFloor} demi menjaga arsip Semester 1 (Juli–November) tidak terhapus massal meski mode klarifikasi sedang dibuka.`);
    return;
  }

  const confirmText = prompt(`Ketik kata "HAPUS" untuk mengonfirmasi penghapusan data tanggal ${dateISO} (${target.toUpperCase()}):`);
  if (confirmText !== 'HAPUS') {
    alert("Penghapusan dibatalkan (kata konfirmasi tidak sesuai).");
    return;
  }

  try {
    const root = getDbRoot();
    const santriList = getSantriMasterList().filter(s => s.pin && s.pin !== '-');
    const updates = {};
    updates[`${root}/meta/lastUpdated`] = new Date().toISOString();

    santriList.forEach(s => {
      if (target === 'asrama' || target === 'both') {
        updates[`${root}/asramaMatrix/${s.pin}/${dateISO}`] = null;
        if (asramaMatrixData[s.pin]) delete asramaMatrixData[s.pin][dateISO];
      }
      if (target === 'mdnu' || target === 'both') {
        updates[`${root}/mdnuMatrix/${s.pin}/${dateISO}`] = null;
        if (mdnuMatrixData[s.pin]) delete mdnuMatrixData[s.pin][dateISO];
      }
    });

    // Bersihkan manualCellOverrides & takzirDetailsMap pada tanggal yang dihapus (surat izin resmi tetap utuh)
    if (manualCellOverrides) {
      Object.keys(manualCellOverrides).forEach(ovrKey => {
        if (!ovrKey.includes(`__${dateISO}__`)) return;
        const matchAsr = (target === 'asrama' || target === 'both') && ovrKey.endsWith('__asrama');
        const matchMdn = (target === 'mdnu' || target === 'both') && ovrKey.endsWith('__mdnu');
        if (matchAsr || matchMdn) {
          updates[`${root}/manualCellOverrides/${ovrKey}`] = null;
          delete manualCellOverrides[ovrKey];
        }
      });
    }
    if (takzirDetailsMap) {
      Object.keys(takzirDetailsMap).forEach(tkKey => {
        if (!tkKey.includes(`__${dateISO}__`)) return;
        const matchAsr = (target === 'asrama' || target === 'both') && tkKey.endsWith('__asrama');
        const matchMdn = (target === 'mdnu' || target === 'both') && tkKey.endsWith('__mdnu');
        if (matchAsr || matchMdn) {
          updates[`${root}/takzirDetailsMap/${tkKey}`] = null;
          delete takzirDetailsMap[tkKey];
        }
      });
    }

    if (db) {
      await db.ref().update(updates);
    } else if (adminFirebaseApp) {
      await adminFirebaseApp.database().ref().update(updates);
    }

    try {
      localStorage.setItem('ppnu_cached_asramaMatrix', JSON.stringify(asramaMatrixData));
      localStorage.setItem('ppnu_cached_mdnuMatrix', JSON.stringify(mdnuMatrixData));
      localStorage.setItem('ppnu_cached_manualCellOverrides', JSON.stringify(manualCellOverrides));
    } catch (e) {}

    alert(`Data absensi tanggal ${dateISO} berhasil dibersihkan!`);
    renderAsramaSpreadsheet();
    renderMDNUSpreadsheet();
  } catch (err) {
    alert("Gagal menghapus data: " + err.message);
  }
}

async function handleGantiPasswordAdmin(e) {
  e.preventDefault();
  const lama = document.getElementById('inputPassLama').value.trim();
  const baru = document.getElementById('inputPassBaru').value.trim();
  const konfirm = document.getElementById('inputPassBaruConfirm').value.trim();

  if (baru.length < 6) {
    alert("Kata sandi baru minimal 6 karakter!");
    return;
  }
  if (baru !== konfirm) {
    alert("Konfirmasi kata sandi baru tidak cocok!");
    return;
  }
  const user = auth && auth.currentUser;
  if (!user) {
    alert("Sesi Admin tidak ditemukan. Silakan login ulang.");
    return;
  }

  try {
    const adminEmail = (window.PPNUConfig && window.PPNUConfig.ADMIN_EMAIL) || 'admin@ppnu.internal';
    const cred = firebase.auth.EmailAuthProvider.credential(adminEmail, lama);
    await user.reauthenticateWithCredential(cred);
    await user.updatePassword(baru);
    alert("Kata sandi Admin berhasil diperbarui di Firebase Auth!");
    document.getElementById('inputPassLama').value = '';
    document.getElementById('inputPassBaru').value = '';
    document.getElementById('inputPassBaruConfirm').value = '';
  } catch (err) {
    const code = err && err.code;
    if (code === 'auth/wrong-password' || code === 'auth/invalid-credential' || code === 'auth/invalid-login-credentials') {
      alert("Kata sandi lama salah!");
    } else if (code === 'auth/too-many-requests') {
      alert("Terlalu banyak percobaan gagal. Tunggu beberapa menit lalu coba lagi.");
    } else {
      alert("Gagal memperbarui kata sandi: " + (err && err.message ? err.message : err));
    }
  }
}

function renderUstadzAccountsList() {
  const box = document.getElementById('listUstadzAccounts');
  const countEl = document.getElementById('countUstadzAccounts');
  if (!box) return;
  const q = (document.getElementById('searchUstadzAccount')?.value || '').toLowerCase().trim();
  const totalAccounts = Object.keys(ustadzAccountsMap || {}).length;
  const entries = Object.entries(ustadzAccountsMap || {})
    .map(([uid, info]) => ({ uid, ...(info || {}) }))
    .filter(item => !q || (item.nama || '').toLowerCase().includes(q) || (item.username || '').toLowerCase().includes(q))
    .sort((a, b) => (a.nama || '').localeCompare(b.nama || '', 'id'));

  if (countEl) countEl.textContent = String(totalAccounts);
  if (!entries.length) {
    const emptyMsg = (!totalAccounts && !q)
      ? 'Belum ada akun ustadz terdaftar.'
      : 'Tidak ada akun ustadz yang cocok.';
    box.innerHTML = `<div class="p-3 text-slate-400 text-center">${emptyMsg}</div>`;
    return;
  }

  box.innerHTML = entries.map(item => {
    const isActive = item.active !== false;
    const badge = isActive
      ? '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">Aktif</span>'
      : '<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold text-[10px]">Nonaktif</span>';
    const btnCls = isActive
      ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200';
    const btnLabel = isActive ? 'Nonaktifkan' : 'Aktifkan';
    return `<div class="flex items-center justify-between gap-2 px-3 py-2">
      <div class="min-w-0">
        <div class="font-bold text-slate-800 truncate">${escapeHtml(item.nama || '-')}</div>
        <div class="text-[11px] font-mono text-slate-500">ID: <b>${escapeHtml(item.username || '-')}</b></div>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        ${badge}
        <button type="button" onclick="toggleUstadzAccountActive('${escapeHtml(item.uid)}', ${!isActive})" class="px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${btnCls}">${btnLabel}</button>
      </div>
    </div>`;
  }).join('');
}

async function toggleUstadzAccountActive(uid, nextActive) {
  if (!db || !uid) return;
  const root = getDbRoot();
  try {
    await db.ref(`${root}/ustadzAccounts/${uid}/active`).set(Boolean(nextActive));
  } catch (err) {
    alert('Gagal mengubah status akun: ' + err.message);
  }
}

async function handleTambahAkunUstadz(e) {
  e.preventDefault();
  const nama = (document.getElementById('newUstNama').value || '').trim();
  const rawId = (document.getElementById('newUstId').value || '').toLowerCase().trim().replace(/[^a-z0-9]/g, '');
  const pin = (document.getElementById('newUstPin').value || '').trim();
  const btn = document.getElementById('btnTambahAkunUst');

  if (!nama || rawId.length < 3 || pin.length < 6) {
    alert('Nama wajib diisi, ID minimal 3 huruf/angka, dan PIN minimal 6 karakter.');
    return;
  }
  if (['admin', 'pengurus', 'santri', 'sync'].includes(rawId)) {
    alert('ID tersebut dicadangkan sistem. Gunakan ID lain.');
    return;
  }

  const domain = (window.PPNUConfig && window.PPNUConfig.USTADZ_DOMAIN) || 'ustadz.ppnu.internal';
  const email = `${rawId}@${domain}`;
  if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }

  let secondaryApp = null;
  try {
    secondaryApp = firebase.initializeApp(window.PPNUConfig.firebaseConfig, 'ustadzCreator_' + Date.now());
    const cred = await secondaryApp.auth().createUserWithEmailAndPassword(email, pin);
    const newUid = cred.user.uid;
    await secondaryApp.auth().signOut();

    const root = getDbRoot();
    try {
      await db.ref(`${root}/ustadzAccounts/${newUid}`).set({
        nama,
        username: rawId,
        email,
        active: true,
        createdAt: new Date().toISOString()
      });
    } catch (rtdbErr) {
      try { await cred.user.delete(); } catch (_) {}
      throw rtdbErr;
    }

    document.getElementById('newUstNama').value = '';
    document.getElementById('newUstId').value = '';
    document.getElementById('newUstPin').value = '';
    alert(`Akun ${nama} (ID: ${rawId}) berhasil dibuat!`);
  } catch (err) {
    alert('Gagal membuat akun ustadz: ' + (err.message || err));
  } finally {
    if (secondaryApp) {
      try { await secondaryApp.delete(); } catch (_) {}
    }
    if (btn) { btn.disabled = false; btn.textContent = '+ Tambah Akun'; }
  }
}
