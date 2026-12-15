/**
 * ustadz-santri.js - Absen Santri Per Kelas & Sesi
 */
function isClassSubmittedForSession(cls) {
  if (!rawSantriList.length || !currentDateISO || !currentSessionKey) return false;
  const cat = getActiveSantriCategory();
  const students = PPNUSantriStore.filterSantriByClass(
    rawSantriList,
    cls,
    cat,
    statusAsramaMap,
    statusMDNUMap,
    currentDateISO,
    cutiSantriMap,
    dispensasiSantriMap
  );
  if (students.length === 0) return false;
  return students.some(s => {
    const key = `${s.pin}__${currentDateISO}__${currentSessionKey}__${cat}`;
    return manualCellOverrides && manualCellOverrides[key] !== undefined && manualCellOverrides[key] !== null;
  });
}

function renderClassPills() {
  const container = document.getElementById('classSelector');
  if (!container) return;
  const cat = getActiveSantriCategory();
  const classes = ['1UA', '2UA', '1WA', '2WA', '2AA'];
  let html = '';

  classes.forEach(cls => {
    const isActive = (cls === currentClass);
    const isSubmitted = isClassSubmittedForSession(cls);
    const count = PPNUSantriStore.filterSantriByClass(
      rawSantriList,
      cls,
      cat,
      statusAsramaMap,
      statusMDNUMap,
      currentDateISO,
      cutiSantriMap,
      dispensasiSantriMap
    ).length;

    const activeClass = isActive
      ? 'bg-slate-900 text-white font-extrabold shadow-sm ring-1 ring-slate-800'
      : 'bg-white border border-slate-200 text-slate-700 font-bold hover:bg-slate-50';
    const submittedBadge = isSubmitted
      ? `<span class="w-4 h-4 rounded-full bg-emerald-500 text-white inline-flex items-center justify-center text-[10px] font-black shrink-0" title="Kelas sudah disimpan pada sesi ini">✓</span>`
      : '';

    html += `
      <button type="button" onclick="gantiKelas('${cls}')" class="touch-target px-3.5 py-1.5 rounded-xl text-xs transition active:scale-95 shrink-0 flex items-center gap-1.5 ${activeClass}">
        ${submittedBadge}
        <span>Kelas ${cls}</span>
        <span class="text-[10px] font-mono ${isActive ? 'bg-slate-700 text-slate-200' : 'bg-slate-100 text-slate-500'} px-1.5 py-0.5 rounded-full">${count}</span>
      </button>
    `;
  });

  container.innerHTML = html;
}

function updateSaveButtonUI() {
  const btnText = document.getElementById('btnSimpanText');
  const btnSimpan = document.getElementById('btnSimpan');
  const btnSemua = document.getElementById('btnSemuaHadir');
  const locked = Boolean(isSessionLocked);

  if (btnSemua) {
    btnSemua.disabled = locked;
    btnSemua.classList.toggle('opacity-50', locked);
    btnSemua.classList.toggle('cursor-not-allowed', locked);
  }
  if (btnSimpan) {
    btnSimpan.disabled = locked;
    btnSimpan.className = locked
      ? 'touch-target flex-1 md:flex-none md:min-w-[260px] py-2.5 px-5 rounded-xl bg-slate-300 text-slate-600 font-extrabold text-sm transition flex items-center justify-center gap-2 cursor-not-allowed'
      : 'touch-target flex-1 md:flex-none md:min-w-[260px] py-2.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-extrabold text-sm shadow-md transition flex items-center justify-center gap-2 active:scale-[0.98]';
  }
  if (btnText) {
    if (locked) {
      btnText.innerText = PPNUStorageAdapter.isDateFrozen(currentDateISO)
        ? '🔒 Arsip Terkunci'
        : (currentSantriLockInfo.badgeText || '🔒 Di Luar Jam Sesi');
    } else {
      btnText.innerText = hasUnsavedChanges ? 'Simpan Presensi Kelas *' : 'Simpan Presensi Kelas';
    }
  }
}

function gantiKelas(newClass) {
  if (newClass === currentClass) return;
  if (hasUnsavedChanges && !confirm('Ada perubahan presensi yang belum disimpan di kelas ini. Yakin pindah kelas?')) {
    return;
  }
  currentClass = newClass;
  hasUnsavedChanges = false;
  localAttendanceState = {};
  updateSaveButtonUI();
  renderClassPills();
  renderClassStudents();
  tampilkanToast(`Beralih ke Kelas ${newClass}`);
}

function renderClassStudents() {
  const container = document.getElementById('santriListContainer');
  if (!container || !rawSantriList.length) return;

  const cat = getActiveSantriCategory();
  const matrixSource = (cat === 'asrama') ? rawAsramaMatrixData : rawMatrixData;

  activeClassStudents = PPNUSantriStore.filterSantriByClass(
    rawSantriList,
    currentClass,
    cat,
    statusAsramaMap,
    statusMDNUMap,
    currentDateISO,
    cutiSantriMap,
    dispensasiSantriMap
  );

  document.getElementById('totalClassCount').innerText = `${activeClassStudents.length} Santri`;

  if (activeClassStudents.length === 0) {
    localAttendanceState = {};
    updateStats();
    container.innerHTML = `
      <div class="col-span-full bg-white rounded-2xl p-6 text-center text-slate-500 border border-slate-200 text-xs">
        Tidak ada santri wajib pada kelas <b>${escapeHtml(currentClass)}</b> untuk sesi <b>${SESSION_META[currentSessionKey].short}</b>.
      </div>
    `;
    return;
  }

  let html = '';
  if (!localAttendanceState) localAttendanceState = {};

  activeClassStudents.forEach(s => {
    const pin = s.pin;
    const santriDateData = (matrixSource[pin] && matrixSource[pin][currentDateISO]) || {};

    let savedStatus = santriDateData[currentSessionKey] || '';
    const fpTime = santriDateData[`${currentSessionKey}_time`] || '';

    const permKey = `${pin}__${currentDateISO}__${currentSessionKey}__${cat}`;
    const izinSurat = permissionsMap[permKey] || '';

    const existing = localAttendanceState[pin];
    let currentStatus = (existing && existing.status !== undefined) ? existing.status : savedStatus;
    if (!currentStatus || currentStatus === '-') {
      if (fpTime) currentStatus = 'H';
      else if (izinSurat) currentStatus = 'I';
      else currentStatus = '-';
    }

    localAttendanceState[pin] = {
      pin,
      nama: s.nama,
      status: currentStatus,
      time: fpTime,
      byUstadz: existing ? existing.byUstadz : false,
    };

    const isH = (currentStatus === 'H');
    const isI = (currentStatus === 'I');
    const isA = (currentStatus === 'A');
    const isT = (currentStatus === 'T');

    const fpBadge = fpTime
      ? `<span class="inline-flex items-center gap-1 text-[10px] font-mono font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">Tap ${fpTime}</span>`
      : `<span class="text-[10px] font-mono text-slate-400 bg-slate-50 px-2 py-0.5 rounded-full border border-slate-200">Belum Tap</span>`;

    let izinText = '';
    if (izinSurat) {
      if (typeof izinSurat === 'object') {
        const alasan = izinSurat.alasan || izinSurat.keterangan || izinSurat.alasan_izin || 'Izin Resmi';
        const pemberi = izinSurat.pemberiIzin || izinSurat.acc || '';
        izinText = pemberi ? `${alasan} (Acc: ${pemberi})` : alasan;
      } else {
        izinText = String(izinSurat);
      }
    }

    const izinBadge = izinText
      ? `<div class="text-[10px] text-amber-700 font-medium flex items-center gap-1 mt-0.5"><span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span> Surat: ${escapeHtml(izinText)}</div>`
      : '';

    const cardBorder = isA
      ? 'border-rose-300 bg-rose-50/20'
      : (isT ? 'border-indigo-300 bg-indigo-50/20' : 'border-slate-200');

    html += `
      <div class="bg-white rounded-2xl p-3 border ${cardBorder} shadow-2xs space-y-2">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <span class="text-xs font-mono font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">${pin}</span>
              <h4 class="text-xs font-bold text-slate-900 truncate">${escapeHtml(s.nama)}</h4>
            </div>
            ${izinBadge}
          </div>
          <div class="shrink-0">
            ${fpBadge}
          </div>
        </div>

        <div class="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl">
          <button type="button" ${isSessionLocked ? 'disabled' : ''} onclick="ubahStatusSantri('${pin}', 'H')" class="touch-target py-2 rounded-lg text-xs font-bold transition flex items-center justify-center ${isH ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'} ${isSessionLocked ? 'opacity-60 cursor-not-allowed' : ''}">
            Hadir
          </button>
          <button type="button" ${isSessionLocked ? 'disabled' : ''} onclick="ubahStatusSantri('${pin}', 'I')" class="touch-target py-2 rounded-lg text-xs font-bold transition flex items-center justify-center ${isI ? 'bg-amber-500 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'} ${isSessionLocked ? 'opacity-60 cursor-not-allowed' : ''}">
            Izin
          </button>
          <button type="button" ${isSessionLocked ? 'disabled' : ''} onclick="ubahStatusSantri('${pin}', 'A')" class="touch-target py-2 rounded-lg text-xs font-bold transition flex items-center justify-center ${isA ? 'bg-rose-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'} ${isSessionLocked ? 'opacity-60 cursor-not-allowed' : ''}">
            Alpha
          </button>
          <button type="button" ${isSessionLocked ? 'disabled' : ''} onclick="ubahStatusSantri('${pin}', 'T')" class="touch-target py-2 rounded-lg text-xs font-bold transition flex items-center justify-center ${isT ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'} ${isSessionLocked ? 'opacity-60 cursor-not-allowed' : ''}">
            Takzir
          </button>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
  updateStats();
}

function ubahStatusSantri(pin, newStatus) {
  if (isSessionLocked) {
    tampilkanToast((currentSantriLockInfo && currentSantriLockInfo.message) || '🔒 Pengisian hanya dibuka pada jam sesinya.');
    return;
  }
  if (localAttendanceState[pin]) {
    localAttendanceState[pin].status = newStatus;
    localAttendanceState[pin].byUstadz = true;
    hasUnsavedChanges = true;
    updateSaveButtonUI();
    if (navigator.vibrate) navigator.vibrate(25);
    renderClassStudents();
  }
}

function setSemuaHadir() {
  if (isSessionLocked) {
    tampilkanToast((currentSantriLockInfo && currentSantriLockInfo.message) || '🔒 Pengisian hanya dibuka pada jam sesinya.');
    return;
  }
  let changedCount = 0;
  Object.keys(localAttendanceState).forEach(pin => {
    const st = localAttendanceState[pin].status;
    if (!st || st === '-') {
      localAttendanceState[pin].status = 'H';
      localAttendanceState[pin].byUstadz = true;
      changedCount++;
    }
  });
  if (changedCount > 0) {
    hasUnsavedChanges = true;
    updateSaveButtonUI();
    renderClassStudents();
    tampilkanToast(`✅ ${changedCount} santri kosong ditandai Hadir`);
  } else {
    tampilkanToast('ℹ️ Semua santri di kelas ini sudah memiliki status.');
  }
}

function updateStats() {
  const records = Object.values(localAttendanceState);
  document.getElementById('statH').innerText = records.filter(r => r.status === 'H').length;
  document.getElementById('statI').innerText = records.filter(r => r.status === 'I').length;
  document.getElementById('statA').innerText = records.filter(r => r.status === 'A').length;
  document.getElementById('statT').innerText = records.filter(r => r.status === 'T').length;
}

async function simpanPresensiKelas() {
  if (!db) {
    tampilkanToast('Database belum terhubung.');
    return;
  }
  if (PPNUStorageAdapter.isDateFrozen(currentDateISO)) {
    tampilkanToast(`⚠️ DITOLAK: Tanggal ${currentDateISO} terkunci permanen.`);
    return;
  }
  if (isSessionLocked) {
    tampilkanToast((currentSantriLockInfo && currentSantriLockInfo.message) || '🔒 Sesi sedang terkunci di luar jamnya.');
    return;
  }

  const cat = getActiveSantriCategory();
  const btn = document.getElementById('btnSimpan');
  const btnText = document.getElementById('btnSimpanText');
  btn.disabled = true;
  btnText.innerText = 'Menyimpan ke Cloud...';

  try {
    const records = Object.values(localAttendanceState);
    const payload = PPNUStorageAdapter.buildMultiPathClassUpdate(
      cat,
      currentDateISO,
      currentSessionKey,
      records
    );

    if (currentUstadzProfile && currentUstadzProfile.nama) {
      payload.updates[`/${PPNUConfig.ROOT_PATH}/meta/updatedBy`] =
        `Portal Ustadz: ${currentUstadzProfile.nama} (${currentUstadzProfile.username || 'ustadz'}) | ${currentClass} ${SESSION_META[currentSessionKey].short}`;
    }
    await db.ref().update(payload.updates);

    const ovrPrefix = `/${PPNUConfig.ROOT_PATH}/manualCellOverrides/`;
    Object.keys(payload.updates || {}).forEach(fullPath => {
      if (fullPath.startsWith(ovrPrefix)) {
        const k = fullPath.slice(ovrPrefix.length);
        if (payload.updates[fullPath] === null) delete manualCellOverrides[k];
        else manualCellOverrides[k] = payload.updates[fullPath];
      }
    });

    hasUnsavedChanges = false;
    Object.keys(localAttendanceState).forEach(pin => {
      localAttendanceState[pin].byUstadz = false;
    });
    renderClassPills();

    if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
    if (payload.santriNakal && payload.santriNakal.length > 0) {
      tampilkanToast(`✅ Tersimpan (${SESSION_META[currentSessionKey].short})! ${payload.santriNakal.length} santri diteruskan ke Pengurus.`);
    } else {
      tampilkanToast(`🎉 Presensi ${currentClass} (${SESSION_META[currentSessionKey].short}) tersimpan.`);
    }
  } catch (err) {
    console.error('Gagal simpan presensi:', err);
    tampilkanToast(`❌ Gagal menyimpan: ${err.message}`);
  } finally {
    btn.disabled = false;
    updateSaveButtonUI();
  }
}
