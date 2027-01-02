/**
 * ustadz-santri.js - Absen Santri Per Kelas & Sesi (dengan Gembok Jadwal & Badal)
 */
const ALL_PUTRA_CLASSES = ['1UA', '2UA', '1WA', '2WA', '2AA'];
const ALL_PUTRI_CLASSES = ['2UB', '2WB', '1WB'];
const ALL_MDNU_CLASSES = ['1UA', '2UA', '1WA', '2WA', '2AA', '2UB', '2WB', '1WB'];
const ALL_SANTRI_SESSIONS = ['subuh', 'tahfidz', 'sore', 'maghrib', 'pel1', 'pel2', 'pel3', 'malam'];
const ASATIDZ_TO_SANTRI_SESSION = {
  pagi: 'subuh',
  sore: 'sore',
  jam1: 'pel1',
  jam2: 'pel2',
  jam3: 'pel3',
};

function normalizeTeacherKey(name) {
  if (typeof normalizeTeacherMatchKey === 'function') {
    return normalizeTeacherMatchKey(name);
  }
  return String(name || '')
    .replace(/^\s*(?:ustadzah|ustadz|ustz|ust)\.?\s+/i, '')
    .replace(/\s+/g, ' ')
    .replace(/[.,\s]+$/g, '')
    .trim()
    .toLowerCase();
}

function getUstadzAllowedSantriAccess(dateISO) {
  const targetDate = dateISO || (typeof currentDateISO !== 'undefined' ? currentDateISO : '') || PPNURules.getWIBTime().dateISO;
  const pr = (typeof window !== 'undefined' && window.PPNUAsramaPutriRules) || null;
  if (typeof isPiketModeUnlocked !== 'undefined' && isPiketModeUnlocked) {
    const putriAsrActive = pr ? pr.isActiveOnDate(targetDate) : (targetDate >= '2026-12-01');
    const classesBySession = {};
    ALL_SANTRI_SESSIONS.forEach(s => {
      if (s === 'pel1' || s === 'pel2') classesBySession[s] = ALL_MDNU_CLASSES.slice();
      else if (s === 'tahfidz' || s === 'maghrib') classesBySession[s] = putriAsrActive ? ALL_PUTRI_CLASSES.slice() : [];
      else if (s === 'subuh') classesBySession[s] = putriAsrActive ? ALL_MDNU_CLASSES.slice() : ALL_PUTRA_CLASSES.slice();
      else classesBySession[s] = ALL_PUTRA_CLASSES.slice();
    });
    const allowedSessions = ALL_SANTRI_SESSIONS.filter(s => (classesBySession[s] || []).length > 0);
    return {
      restricted: false,
      allowedSessions,
      classesBySession,
      slotMetaByKey: {},
      totalSlots: Object.values(classesBySession).reduce((acc, arr) => acc + arr.length, 0),
    };
  }

  if (pr && pr.isAsramaPutriAccount(typeof currentUstadzProfile !== 'undefined' ? currentUstadzProfile : null)) {
    return pr.getPengurusAccess(targetDate);
  }

  const myKey = normalizeTeacherKey(typeof currentUstadzProfile !== 'undefined' && currentUstadzProfile && currentUstadzProfile.nama);
  if (!myKey || !window.PPNUAsatidzSchedule) {
    return {
      restricted: true,
      allowedSessions: [],
      classesBySession: {},
      slotMetaByKey: {},
      totalSlots: 0,
    };
  }

  const mergedSchedule = (typeof getEffectiveSchedule === 'function')
    ? getEffectiveSchedule()
    : PPNUAsatidzSchedule.getMergedSchedule(typeof cloudAsatidzSchedule !== 'undefined' ? cloudAsatidzSchedule : {});
  const daySlots = PPNUAsatidzSchedule.getScheduleForDate(targetDate, mergedSchedule);

  const classesSetBySession = {};
  const slotMetaByKey = {};

  function addAccess(asatidzSesi, kelasCode, meta) {
    const sKey = ASATIDZ_TO_SANTRI_SESSION[String(asatidzSesi || '').toLowerCase().trim()];
    if (!sKey) return;
    const kCode = String(kelasCode || '').toUpperCase().trim();
    if (ALL_MDNU_CLASSES.includes(kCode)) {
      if (!classesSetBySession[sKey]) classesSetBySession[sKey] = new Set();
      classesSetBySession[sKey].add(kCode);
      const mk = `${sKey}__${kCode}`;
      if (!slotMetaByKey[mk] || !meta.isBadal) {
        slotMetaByKey[mk] = meta;
      }
    } else if (sKey === 'subuh' && (kCode === 'ASRAMA' || kCode === 'QURAN')) {
      if (!classesSetBySession[sKey]) classesSetBySession[sKey] = new Set();
      ALL_PUTRA_CLASSES.forEach(c => {
        classesSetBySession[sKey].add(c);
        const mk = `${sKey}__${c}`;
        if (!slotMetaByKey[mk] || !meta.isBadal) {
          slotMetaByKey[mk] = meta;
        }
      });
    }
  }

  // 1. Jadwal reguler ustadz pada hari tersebut
  daySlots.forEach(sl => {
    const isMine = (sl.teachers || []).some(t => normalizeTeacherKey(t) === myKey);
    if (!isMine) return;
    addAccess(sl.sesi, sl.kelasCode, {
      mapel: sl.mapel || '-',
      kelasLabel: sl.kelasLabel || sl.kelasCode,
      isBadal: false,
      badalFor: '',
    });
  });

  // 2. Penugasan Badal pada tanggal tersebut (dari asatidzMatrixData)
  const slotById = {};
  mergedSchedule.forEach(s => { slotById[s.id] = s; });
  const dayMatrix = (typeof asatidzMatrixData !== 'undefined' && asatidzMatrixData && asatidzMatrixData[targetDate]) || {};
  Object.values(dayMatrix).forEach(rec => {
    if (!rec || String(rec.status || '').toUpperCase().trim() !== 'B') return;
    if (normalizeTeacherKey(rec.badalName) !== myKey) return;
    const sl = slotById[rec.slotId] || null;
    const sesi = rec.sesi || (sl && sl.sesi) || '';
    const kelasCode = rec.kelasCode || (sl && sl.kelasCode) || '';
    addAccess(sesi, kelasCode, {
      mapel: (sl && sl.mapel) || 'Pengganti / Badal',
      kelasLabel: (sl && sl.kelasLabel) || kelasCode,
      isBadal: true,
      badalFor: rec.teacherName || '',
    });
  });

  const allowedSessions = ALL_SANTRI_SESSIONS.filter(s => classesSetBySession[s] && classesSetBySession[s].size > 0);
  const classesBySession = {};
  let totalSlots = 0;
  allowedSessions.forEach(s => {
    classesBySession[s] = ALL_MDNU_CLASSES.filter(c => classesSetBySession[s].has(c));
    totalSlots += classesBySession[s].length;
  });

  return {
    restricted: true,
    allowedSessions,
    classesBySession,
    slotMetaByKey,
    totalSlots,
  };
}

function isCurrentSelectionAllowed(access) {
  const acc = access || getUstadzAllowedSantriAccess(currentDateISO);
  if (!acc.restricted) return true;
  if (!acc.allowedSessions.includes(currentSessionKey)) return false;
  const clsList = acc.classesBySession[currentSessionKey] || [];
  return clsList.includes(currentClass);
}

function syncUstadzScheduleSelection({ forceAuto = false } = {}) {
  const access = getUstadzAllowedSantriAccess(currentDateISO);
  if (!access.restricted) {
    if (access.allowedSessions.length > 0 && !access.allowedSessions.includes(currentSessionKey)) {
      currentSessionKey = access.allowedSessions[0];
    }
    const allowedCls = (access.classesBySession && access.classesBySession[currentSessionKey]) || [];
    if (allowedCls.length > 0 && !allowedCls.includes(currentClass)) {
      currentClass = allowedCls[0];
      localAttendanceState = {};
      hasUnsavedChanges = false;
    } else if (!currentClass) {
      currentClass = '1UA';
    }
    return access;
  }

  if (access.allowedSessions.length === 0) {
    currentClass = '';
    localAttendanceState = {};
    hasUnsavedChanges = false;
    return access;
  }

  if (forceAuto || !access.allowedSessions.includes(currentSessionKey)) {
    const preferred = (typeof liveDetectedSessionKey !== 'undefined' && access.allowedSessions.includes(liveDetectedSessionKey))
      ? liveDetectedSessionKey
      : access.allowedSessions[0];
    if (preferred && preferred !== currentSessionKey) {
      currentSessionKey = preferred;
      localAttendanceState = {};
      hasUnsavedChanges = false;
    }
  }

  const allowedCls = access.classesBySession[currentSessionKey] || [];
  if (forceAuto || !allowedCls.includes(currentClass)) {
    const nextCls = allowedCls[0] || '';
    if (nextCls !== currentClass) {
      currentClass = nextCls;
      localAttendanceState = {};
      hasUnsavedChanges = false;
    }
  }
  return access;
}

function renderUstadzScheduleBanner(access) {
  const banner = document.getElementById('ustadzScheduleInfoBanner');
  if (!banner) return;
  const acc = access || getUstadzAllowedSantriAccess(currentDateISO);
  if (!acc.restricted || !acc.allowedSessions.length || !currentClass) {
    banner.classList.add('hidden');
    return;
  }

  const meta = acc.slotMetaByKey[`${currentSessionKey}__${currentClass}`];
  const dayKey = window.PPNUAsatidzSchedule ? PPNUAsatidzSchedule.getDayKeyFromISO(currentDateISO) : '';
  const dayLbl = (window.PPNUAsatidzSchedule && PPNUAsatidzSchedule.DAY_LABELS[dayKey]) || dayKey;
  const sessLbl = (typeof getSantriSessionMeta === 'function' ? getSantriSessionMeta(currentSessionKey, currentDateISO).short : ((SESSION_META[currentSessionKey] && SESSION_META[currentSessionKey].short) || currentSessionKey));

  if (meta && meta.isBadal) {
    banner.className = 'bg-amber-50 border border-amber-200 text-amber-950 rounded-2xl px-3.5 py-2.5 text-[11px] leading-relaxed';
    banner.innerHTML = `<b>Tugas Badal (${escapeHtml(dayLbl)} &bull; ${escapeHtml(sessLbl)}):</b> Menggantikan <b>${escapeHtml(meta.badalFor || 'Ustadz')}</b> &mdash; Kelas <b>${escapeHtml(currentClass)}</b> (${escapeHtml(meta.mapel)}).`;
  } else {
    banner.className = 'bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl px-3.5 py-2.5 text-[11px] leading-relaxed';
    const mapelPart = (meta && meta.mapel) ? ` &mdash; ${escapeHtml(meta.mapel)}` : '';
    banner.innerHTML = `<b>Jadwal Anda (${escapeHtml(dayLbl)} &bull; ${escapeHtml(sessLbl)}):</b> Kelas <b>${escapeHtml(currentClass)}</b>${mapelPart}. Hanya sesi &amp; kelas sesuai jadwal yang dibuka.`;
  }
  banner.classList.remove('hidden');
}

let _lastSessionPillsSig = '';

function resetSessionPillsCache() {
  _lastSessionPillsSig = '';
}

function renderSessionPills(force = false) {
  const container = document.getElementById('sessionSelector');
  if (!container) return;
  const access = getUstadzAllowedSantriAccess(currentDateISO);
  const keys = access.allowedSessions || ALL_SANTRI_SESSIONS;
  const sig = `${access.restricted}|${Boolean(access.isAsramaPutriScope)}|${currentDateISO}|${keys.join(',')}|${currentSessionKey}|${liveDetectedSessionKey}`;
  if (!force && sig === _lastSessionPillsSig && container.childElementCount > 0) {
    return;
  }

  if (access.restricted) {
    container.className = 'flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 md:flex-wrap md:justify-end';
    if (keys.length === 0) {
      container.innerHTML = `<div class="text-[11px] font-semibold text-slate-500 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-center">Tidak ada jadwal mengajar hari ini</div>`;
      _lastSessionPillsSig = sig;
      return;
    }
  } else {
    container.className = 'flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 md:flex-wrap md:justify-end';
  }

  container.innerHTML = keys.map(k => {
    const isActive = (k === currentSessionKey);
    const isLive = (k === liveDetectedSessionKey);
    const activeCls = isActive
      ? 'bg-emerald-700 text-white font-extrabold shadow-sm border border-emerald-700'
      : 'bg-slate-50 text-slate-700 font-bold border border-slate-200 hover:bg-slate-100';
    const liveDot = isLive
      ? `<span class="w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-200' : 'bg-emerald-500'} animate-pulse shrink-0"></span>`
      : '';
    const shortLbl = (typeof getSantriSessionMeta === 'function' ? getSantriSessionMeta(k, currentDateISO).short : SESSION_META[k].short);
    return `
      <button type="button" onclick="pilihSesiManual('${k}')" class="touch-target min-w-[72px] shrink-0 whitespace-nowrap py-2 px-3 rounded-xl text-[11px] sm:text-xs transition active:scale-95 flex items-center justify-center gap-1.5 ${activeCls}">
        ${liveDot}
        <span>${shortLbl}</span>
      </button>
    `;
  }).join('');
  _lastSessionPillsSig = sig;
}

function pilihSesiManual(sessKey) {
  const access = getUstadzAllowedSantriAccess(currentDateISO);
  if (access.restricted && !access.allowedSessions.includes(sessKey)) {
    tampilkanToast('🔒 Di luar jadwal mengajar Anda.');
    return;
  }
  if (sessKey === currentSessionKey) return;
  if (hasUnsavedChanges && !confirm('Ada perubahan presensi yang belum disimpan. Yakin pindah sesi?')) {
    return;
  }
  userManualSession = true;
  currentSessionKey = sessKey;
  hasUnsavedChanges = false;
  localAttendanceState = {};
  if (window.PPNUUstadzSantriProgress) PPNUUstadzSantriProgress.resetFilterMode();
  syncUstadzScheduleSelection();
  updateSaveButtonUI();
  evaluateActiveSession(PPNURules.getWIBTime());
  renderClassPills();
  renderClassStudents();
  if (typeof syncActiveUstadzDailyData === 'function') syncActiveUstadzDailyData();
  tampilkanToast(`Pindah ke sesi ${(typeof getSantriSessionMeta === 'function' ? getSantriSessionMeta(sessKey, currentDateISO).short : SESSION_META[sessKey].short)}`);
}

function isClassSubmittedForSession(cls) {
  if (!currentDateISO || !currentSessionKey) return false;
  const cat = getActiveSantriCategory();
  const students = rawSantriList.length
    ? PPNUSantriStore.filterSantriByClass(
        rawSantriList,
        cls,
        cat,
        statusAsramaMap,
        statusMDNUMap,
        currentDateISO,
        cutiSantriMap,
        dispensasiSantriMap,
        {
          tglMulaiLajuSantri: typeof tglMulaiLajuMap !== 'undefined' ? tglMulaiLajuMap : {},
          tanggalMulaiSantri: typeof tanggalMulaiSantriMap !== 'undefined' ? tanggalMulaiSantriMap : {},
        }
      )
    : [];
  if (window.PPNUUstadzGuards) {
    return PPNUUstadzGuards.hasClassSubmission({
      cls,
      dateISO: currentDateISO,
      sessionKey: currentSessionKey,
      cat,
      manualCellOverrides,
      students,
    });
  }
  if (students.length === 0) return false;
  return students.some(s => {
    const key = `${s.pin}__${currentDateISO}__${currentSessionKey}__${cat}`;
    return manualCellOverrides && manualCellOverrides[key] !== undefined && manualCellOverrides[key] !== null;
  });
}

function renderClassPills() {
  const container = document.getElementById('classSelector');
  if (!container) return;
  const access = getUstadzAllowedSantriAccess(currentDateISO);
  const cat = getActiveSantriCategory();
  const classes = (access.classesBySession && access.classesBySession[currentSessionKey]) || [];

  if (classes.length === 0) {
    container.innerHTML = `<span class="text-[11px] font-semibold text-slate-400 px-2 py-1">Tidak ada kelas pada jadwal ini</span>`;
    return;
  }

  let html = '';
  const matrixSource = (cat === 'asrama') ? rawAsramaMatrixData : rawMatrixData;
  const progMod = window.PPNUUstadzSantriProgress || null;

  classes.forEach(cls => {
    const isActive = (cls === currentClass);
    const isSubmitted = isClassSubmittedForSession(cls);
    const slotMeta = access.slotMetaByKey && access.slotMetaByKey[`${currentSessionKey}__${cls}`];
    const studentsInCls = PPNUSantriStore.filterSantriByClass(
      rawSantriList,
      cls,
      cat,
      statusAsramaMap,
      statusMDNUMap,
      currentDateISO,
      cutiSantriMap,
      dispensasiSantriMap,
      {
        tglMulaiLajuSantri: typeof tglMulaiLajuMap !== 'undefined' ? tglMulaiLajuMap : {},
        tanggalMulaiSantri: typeof tanggalMulaiSantriMap !== 'undefined' ? tanggalMulaiSantriMap : {},
      }
    );
    const count = studentsInCls.length;
    const progress = progMod
      ? progMod.computeClassProgress({
          students: studentsInCls,
          dateISO: currentDateISO,
          sessionKey: currentSessionKey,
          cat,
          matrixSource,
          manualCellOverrides,
          permissionsMap,
          localState: null,
        })
      : null;

    const activeClass = isActive
      ? 'bg-slate-900 text-white font-extrabold shadow-sm ring-1 ring-slate-800'
      : 'bg-white border border-slate-200 text-slate-700 font-bold hover:bg-slate-50';
    const submittedBadge = progMod
      ? progMod.renderClassBadge({ cls, cat, progress, isSubmitted })
      : (isSubmitted
        ? `<span class="w-4 h-4 rounded-full bg-emerald-500 text-white inline-flex items-center justify-center text-[10px] font-black shrink-0" title="Kelas sudah disimpan pada sesi ini">✓</span>`
        : '');
    const badalTag = (slotMeta && slotMeta.isBadal)
      ? `<span class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200">Badal</span>`
      : '';
    const putriTag = ALL_PUTRI_CLASSES.includes(cls)
      ? `<span class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200">Putri</span>`
      : '';

    html += `
      <button type="button" onclick="gantiKelas('${cls}')" class="touch-target px-3.5 py-1.5 rounded-xl text-xs transition active:scale-95 shrink-0 flex items-center gap-1.5 ${activeClass}">
        ${submittedBadge}
        <span>Kelas ${cls}</span>
        ${putriTag}
        ${badalTag}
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
  const access = getUstadzAllowedSantriAccess(currentDateISO);
  const noSchedule = access.restricted && !isCurrentSelectionAllowed(access);
  const locked = Boolean(isSessionLocked || noSchedule);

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
    if (noSchedule) {
      btnText.innerText = '🔒 Di Luar Jadwal Anda';
    } else if (locked) {
      btnText.innerText = PPNUStorageAdapter.isDateFrozen(currentDateISO)
        ? '🔒 Arsip Terkunci'
        : (currentSantriLockInfo.badgeText || '🔒 Di Luar Jam Sesi');
    } else {
      btnText.innerText = hasUnsavedChanges ? 'Simpan Presensi Kelas *' : 'Simpan Presensi Kelas';
    }
  }
}

function gantiKelas(newClass) {
  const access = getUstadzAllowedSantriAccess(currentDateISO);
  const allowedCls = (access.classesBySession && access.classesBySession[currentSessionKey]) || [];
  if (access.restricted && !allowedCls.includes(newClass)) {
    tampilkanToast('🔒 Kelas tersebut di luar jadwal mengajar Anda.');
    return;
  }
  if (newClass === currentClass) return;
  if (hasUnsavedChanges && !confirm('Ada perubahan presensi yang belum disimpan di kelas ini. Yakin pindah kelas?')) {
    return;
  }
  currentClass = newClass;
  hasUnsavedChanges = false;
  localAttendanceState = {};
  if (window.PPNUUstadzSantriProgress) PPNUUstadzSantriProgress.resetFilterMode();
  evaluateActiveSession(PPNURules.getWIBTime());
  updateSaveButtonUI();
  renderClassPills();
  renderClassStudents();
  if (typeof syncActiveUstadzDailyData === 'function') syncActiveUstadzDailyData();
  tampilkanToast(`Beralih ke Kelas ${newClass}`);
}

function renderClassStudents() {
  const container = document.getElementById('santriListContainer');
  if (!container) return;

  const access = syncUstadzScheduleSelection();
  renderUstadzScheduleBanner(access);

  if (access.restricted && (!currentClass || !isCurrentSelectionAllowed(access))) {
    localAttendanceState = {};
    updateStats();
    updateSaveButtonUI();
    const totalEl = document.getElementById('totalClassCount');
    if (totalEl) totalEl.innerText = '0 Santri';
    const dayKey = window.PPNUAsatidzSchedule ? PPNUAsatidzSchedule.getDayKeyFromISO(currentDateISO) : '';
    const dayLbl = (window.PPNUAsatidzSchedule && PPNUAsatidzSchedule.DAY_LABELS[dayKey]) || dayKey;
    container.innerHTML = `
      <div class="col-span-full bg-white rounded-3xl p-6 sm:p-8 text-center text-slate-600 border border-slate-200 space-y-2.5 shadow-sm">
        <div class="text-3xl">🗓️</div>
        <div class="text-xs sm:text-sm font-extrabold text-slate-900">Tidak Ada Jadwal Mengajar (${escapeHtml(dayLbl)}, ${escapeHtml(currentDateISO)})</div>
        <p class="text-[11px] text-slate-500 max-w-md mx-auto leading-relaxed">
          Portal Ustadz hanya membuka kelas &amp; sesi sesuai jadwal Anda hari ini. Jika Anda membadali kelas lain, minta Piket mencatat status <b>Badal</b> di Tab Absen Asatidz agar kelas terbuka otomatis.
        </p>
      </div>
    `;
    return;
  }

  if (!rawSantriList.length) return;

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
    dispensasiSantriMap,
    {
      tglMulaiLajuSantri: typeof tglMulaiLajuMap !== 'undefined' ? tglMulaiLajuMap : {},
      tanggalMulaiSantri: typeof tanggalMulaiSantriMap !== 'undefined' ? tanggalMulaiSantriMap : {},
    }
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
  let visibleCount = 0;
  const progMod = window.PPNUUstadzSantriProgress || null;
  if (!localAttendanceState) localAttendanceState = {};
  const nextState = {};

  activeClassStudents.forEach(s => {
    const pin = s.pin;
    const santriDateData = (matrixSource[pin] && matrixSource[pin][currentDateISO]) || {};

    let savedStatus = santriDateData[currentSessionKey] || '';
    const fpTime = santriDateData[`${currentSessionKey}_time`] || '';

    const permKey = `${pin}__${currentDateISO}__${currentSessionKey}__${cat}`;
    const izinSurat = permissionsMap[permKey] || '';

    const existing = localAttendanceState[pin];
    const ovrKey = `${pin}__${currentDateISO}__${currentSessionKey}__${cat}`;
    const ovrVal = (manualCellOverrides && manualCellOverrides[ovrKey]) || '';
    const cloudStatus = (ovrVal && ovrVal !== '-') ? ovrVal : savedStatus;

    let currentStatus;
    if (existing && existing.byUstadz) {
      currentStatus = existing.status;
    } else {
      currentStatus = cloudStatus;
      if (!currentStatus || currentStatus === '-') {
        if (fpTime) currentStatus = 'H';
        else if (izinSurat) currentStatus = 'I';
        else currentStatus = '-';
      }
    }

    nextState[pin] = {
      pin,
      nama: s.nama,
      status: currentStatus,
      time: fpTime,
      byUstadz: Boolean(existing && existing.byUstadz),
    };

    if (progMod && !progMod.shouldShowStudentCard(currentStatus, Boolean(existing && existing.byUstadz))) {
      return;
    }
    visibleCount++;

    const isH = (currentStatus === 'H');
    const isI = (currentStatus === 'I');
    const isA = (currentStatus === 'A');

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
      : 'border-slate-200';

    html += `
      <div class="bg-white rounded-2xl p-3 border ${cardBorder} shadow-sm space-y-2">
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

        <div class="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl">
          <button type="button" aria-pressed="${isH}" ${isSessionLocked ? 'disabled' : ''} onclick="ubahStatusSantri('${pin}', 'H')" class="touch-target py-2 rounded-lg text-xs font-bold transition flex items-center justify-center ${isH ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'} ${isSessionLocked ? 'opacity-60 cursor-not-allowed' : ''}">
            Hadir
          </button>
          <button type="button" aria-pressed="${isI}" ${isSessionLocked ? 'disabled' : ''} onclick="ubahStatusSantri('${pin}', 'I')" class="touch-target py-2 rounded-lg text-xs font-bold transition flex items-center justify-center ${isI ? 'bg-amber-500 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'} ${isSessionLocked ? 'opacity-60 cursor-not-allowed' : ''}">
            Izin
          </button>
          <button type="button" aria-pressed="${isA}" ${isSessionLocked ? 'disabled' : ''} onclick="ubahStatusSantri('${pin}', 'A')" class="touch-target py-2 rounded-lg text-xs font-bold transition flex items-center justify-center ${isA ? 'bg-rose-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'} ${isSessionLocked ? 'opacity-60 cursor-not-allowed' : ''}">
            Alpha
          </button>
        </div>
      </div>
    `;
  });

  localAttendanceState = nextState;
  if (visibleCount === 0 && progMod && progMod.getFilterMode() === 'unfilled') {
    html = `
      <div class="col-span-full bg-emerald-50 rounded-2xl p-5 text-center text-emerald-900 border border-emerald-200 space-y-2">
        <div class="text-xs font-extrabold">Semua santri di kelas ini sudah terisi.</div>
        <button type="button" onclick="setSantriFilterMode('all')" class="min-h-[40px] px-4 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition">
          Tampilkan Semua Santri
        </button>
      </div>
    `;
  }
  container.innerHTML = html;
  updateStats();
}

function setSantriFilterMode(mode) {
  if (!window.PPNUUstadzSantriProgress) return;
  PPNUUstadzSantriProgress.setFilterMode(mode);
  renderClassStudents();
}

function ubahStatusSantri(pin, newStatus) {
  if (!['H', 'I', 'A', '-'].includes(newStatus)) return;
  if (!isCurrentSelectionAllowed()) {
    tampilkanToast('🔒 Di luar jadwal mengajar Anda.');
    return;
  }
  if (isSessionLocked) {
    tampilkanToast((currentSantriLockInfo && currentSantriLockInfo.message) || '🔒 Pengisian hanya dibuka pada jam sesinya.');
    return;
  }
  if (localAttendanceState[pin]) {
    const nextStatus = (localAttendanceState[pin].status === newStatus) ? '-' : newStatus;
    localAttendanceState[pin].status = nextStatus;
    localAttendanceState[pin].byUstadz = true;
    hasUnsavedChanges = true;
    updateSaveButtonUI();
    if (navigator.vibrate) navigator.vibrate(25);
    renderClassStudents();
  }
}

function setSemuaHadir() {
  if (!isCurrentSelectionAllowed()) {
    tampilkanToast('🔒 Di luar jadwal mengajar Anda.');
    return;
  }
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
  const elH = document.getElementById('statH');
  const elI = document.getElementById('statI');
  const elA = document.getElementById('statA');
  const elB = document.getElementById('statBelum');
  const filterWrap = document.getElementById('santriFilterBar');
  const progMod = window.PPNUUstadzSantriProgress || null;
  if (elH) elH.innerText = records.filter(r => r.status === 'H').length;
  if (elI) elI.innerText = records.filter(r => r.status === 'I').length;
  if (elA) elA.innerText = records.filter(r => r.status === 'A').length;
  if (elB) {
    elB.innerText = records.filter(r => progMod ? !progMod.isFilledStatus(r.status) : (!r.status || r.status === '-')).length;
  }
  if (filterWrap && progMod) {
    const barHtml = progMod.buildFilterBarHtml(records);
    filterWrap.innerHTML = barHtml;
    filterWrap.classList.toggle('hidden', !barHtml);
  }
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
  if (!isCurrentSelectionAllowed()) {
    tampilkanToast('🔒 Di luar jadwal mengajar Anda.');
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

    const subKey = `${currentDateISO}__${currentClass}__${currentSessionKey}__${cat}`;
    const progMod = window.PPNUUstadzSantriProgress || null;
    const filledCount = records.filter(r => progMod ? progMod.isFilledStatus(r.status) : (r.status && r.status !== '-')).length;
    const subVal = {
      by: (currentUstadzProfile && currentUstadzProfile.nama) || (isPiketModeUnlocked ? 'Piket Pengelola' : 'Ustadz'),
      at: new Date().toISOString(),
      filled: filledCount,
      total: records.length,
      complete: records.length > 0 && filledCount >= records.length,
    };
    payload.updates[`/${PPNUConfig.ROOT_PATH}/meta/classSubmissions/${subKey}`] = subVal;

    if (currentUstadzProfile && currentUstadzProfile.nama) {
      const sessShort = (typeof getSantriSessionMeta === 'function' ? getSantriSessionMeta(currentSessionKey, currentDateISO).short : SESSION_META[currentSessionKey].short);
      payload.updates[`/${PPNUConfig.ROOT_PATH}/meta/updatedBy`] =
        `Portal Ustadz: ${currentUstadzProfile.nama} (${currentUstadzProfile.username || 'ustadz'}) | ${currentClass} ${sessShort}`;
    }
    await (window.PPNUShared ? PPNUShared.safeCloudUpdate(db, payload.updates, { actionLabel: 'menyimpan presensi' }) : db.ref().update(payload.updates));
    if (window.PPNUUstadzDataLoader) {
      PPNUUstadzDataLoader.applySavedMatrixUpdates({ updates: payload.updates, root: PPNUConfig.ROOT_PATH, rawMatrixData, rawAsramaMatrixData });
    }
    if (window.PPNUUstadzGuards) PPNUUstadzGuards.recordLocalClassSubmission(subKey, subVal);

    let autoMarkedCount = 0;
    const isPutriScope = Boolean(window.PPNUAsramaPutriRules && PPNUAsramaPutriRules.isAsramaPutriAccount(currentUstadzProfile));
    if (window.PPNUUstadzGuards && !isPiketModeUnlocked && !isPutriScope) {
      try {
        const autoRes = PPNUUstadzGuards.buildAutoHadirAsatidzUpdates({
          root: PPNUConfig.ROOT_PATH,
          dateISO: currentDateISO,
          sessionKey: currentSessionKey,
          kelasCode: currentClass,
          profile: currentUstadzProfile,
          isPiketMode: isPiketModeUnlocked,
          mergedSchedule: typeof getEffectiveSchedule === 'function' ? getEffectiveSchedule() : [],
          asatidzMatrixData,
          wibTime: PPNURules.getWIBTime(),
        });
        if (autoRes.entries.length > 0) {
          await (window.PPNUShared ? PPNUShared.safeCloudUpdate(db, autoRes.updates, { actionLabel: 'mencatat hadir asatidz' }) : db.ref().update(autoRes.updates));
          if (!asatidzMatrixData[currentDateISO]) asatidzMatrixData[currentDateISO] = {};
          autoRes.entries.forEach(item => { asatidzMatrixData[currentDateISO][item.entryKey] = item.payload; });
          try { localStorage.setItem('ppnu_cached_asatidzMatrix', JSON.stringify(asatidzMatrixData)); } catch (e) {}
          if (typeof updateAsatidzPendingBadge === 'function') updateAsatidzPendingBadge();
          autoMarkedCount = autoRes.entries.length;
        }
      } catch (autoErr) {
        console.warn('Auto-hadir asatidz dilewati:', autoErr);
      }
    }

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
    if (progMod && subVal.complete) progMod.resetFilterMode();
    renderClassPills();
    renderClassStudents();

    if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
    const autoNote = autoMarkedCount > 0 ? ' + Hadir Asatidz otomatis' : '';
    const savedShort = (typeof getSantriSessionMeta === 'function' ? getSantriSessionMeta(currentSessionKey, currentDateISO).short : SESSION_META[currentSessionKey].short);
    const toastText = progMod
      ? progMod.buildSaveToast({
          cls: currentClass,
          cat,
          sessShort: savedShort,
          records,
          autoNote,
          nakalCount: (payload.santriNakal && payload.santriNakal.length) || 0,
        })
      : (payload.santriNakal && payload.santriNakal.length > 0
        ? `✅ Tersimpan (${savedShort})${autoNote}! ${payload.santriNakal.length} santri diteruskan ke Pengurus.`
        : `🎉 Presensi ${currentClass} (${savedShort}) tersimpan${autoNote}.`);
    tampilkanToast(toastText);
  } catch (err) {
    console.error('Gagal simpan presensi:', err);
    tampilkanToast(`❌ Gagal menyimpan: ${err.message}`);
  } finally {
    btn.disabled = false;
    updateSaveButtonUI();
  }
}
