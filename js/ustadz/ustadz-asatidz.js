/**
 * ustadz-asatidz.js - Absen Asatidz, Rekap Bulanan & Kelola Jadwal
 */
function getEffectiveSchedule() {
  return window.PPNUAsatidzSchedule
    ? PPNUAsatidzSchedule.getMergedSchedule(cloudAsatidzSchedule)
    : [];
}

function getEffectiveTeachers() {
  return window.PPNUAsatidzSchedule
    ? PPNUAsatidzSchedule.getMergedMasterTeachers(cloudAsatidzTeachers, getEffectiveSchedule())
    : [];
}

function refreshAsatidzViews() {
  updateAsatidzPendingBadge();
  if (!isUstadzLoggedIn) return;
  if (activePortalTab === 'santri' && !isPiketModeUnlocked && typeof syncUstadzScheduleSelection === 'function') {
    syncUstadzScheduleSelection();
    renderSessionPills();
    renderClassPills();
    renderClassStudents();
  }
  if (activePortalTab === 'asatidz') renderAsatidzList();
  if (activePortalTab === 'rekap' && isPiketModeUnlocked) renderCurrentRekapView();
}

function updateAsatidzPendingBadge() {
  if (!window.PPNUAsatidzSchedule) return;
  const todayISO = PPNURules.getWIBTime().dateISO;
  const slots = PPNUAsatidzSchedule.getScheduleForDate(todayISO, getEffectiveSchedule());
  const dayMatrix = (asatidzMatrixData && asatidzMatrixData[todayISO]) || {};
  let pending = 0;
  const skipSet = PPNUAsatidzSchedule.SKIP_MASTER_TEACHERS;
  slots.forEach(sl => {
    if (window.PPNUUstadzGuards && PPNUUstadzGuards.isAsatidzSlotHoliday(sl, todayISO)) return;
    PPNUAsatidzSchedule.expandSlotEntries(sl).forEach(entry => {
      if (skipSet && skipSet.has(entry.teacherName)) return;
      const rec = dayMatrix[entry.entryKey];
      if (!rec || !rec.status) pending++;
    });
  });
  const b1 = document.getElementById('badgeAsatidzPending');
  if (b1) {
    b1.innerText = pending;
    b1.classList.toggle('hidden', pending <= 0);
  }
}

function ubahTanggalAsatidz() {
  const el = document.getElementById('inputTanggalAsatidzA');
  if (!el || !el.value) return;
  const todayISO = PPNURules.getWIBTime().dateISO;
  if (!isPiketModeUnlocked && el.value !== todayISO) {
    el.value = asatidzDateISO;
    tampilkanToast('🔒 Ubah tanggal lampau khusus Mode Piket / Pengelola.');
    openModalPiketAuth();
    return;
  }
  asatidzDateISO = el.value;
  renderAsatidzList();
}

function setAsatidzSesiFilter(sesi) {
  asatidzSesiFilter = sesi || 'all';
  ['all', 'pagi', 'sore', 'jam1', 'jam2', 'jam3'].forEach(k => {
    const btn = document.getElementById(`btnAsSesi_${k}`);
    if (!btn) return;
    btn.className = (k === asatidzSesiFilter)
      ? 'min-h-[36px] px-3 py-1 rounded-xl text-xs font-bold bg-slate-900 text-white shrink-0'
      : 'min-h-[36px] px-3 py-1 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200 shrink-0';
  });
  renderAsatidzList();
}

function hasSantriClassSaved(slot, dateISO) {
  if (window.PPNUUstadzGuards) {
    return PPNUUstadzGuards.hasAsatidzSlotSantriSaved({ slot, dateISO, manualCellOverrides });
  }
  if (!window.PPNUAsatidzSchedule) return false;
  const mapped = PPNUAsatidzSchedule.mapAsatidzSessionToSantriCheck(slot.sesi, slot.kelasCode);
  if (!mapped) return false;
  const prefix = `${slot.kelasCode}`;
  const suffix = `__${dateISO}__${mapped.sess}__${mapped.cat}`;
  return Object.keys(manualCellOverrides || {}).some(k => k.startsWith(prefix) && k.endsWith(suffix) && manualCellOverrides[k] !== null);
}

function renderAsatidzList() {
  const container = document.getElementById('asatidzListContainer');
  if (!container || !window.PPNUAsatidzSchedule) return;

  const dateISO = asatidzDateISO || PPNURules.getWIBTime().dateISO;
  const kbmBanner = document.getElementById('asatidzKbmNoticeBanner');
  if (kbmBanner && window.PPNUUstadzGuards && typeof PPNUUstadzGuards.evaluateKbmPeriodGuard === 'function') {
    const kbmDay = PPNUUstadzGuards.evaluateKbmPeriodGuard({ dateISO });
    if (kbmDay.isInactive) {
      kbmBanner.innerHTML = `<b>KBM Belum Berjalan:</b> ${escapeHtml(kbmDay.message)}`;
      kbmBanner.classList.remove('hidden');
    } else {
      kbmBanner.classList.add('hidden');
    }
  }
  const dayKey = PPNUAsatidzSchedule.getDayKeyFromISO(dateISO);
  const dayLabel = PPNUAsatidzSchedule.DAY_LABELS[dayKey] || dayKey;
  const subEl = document.getElementById('asatidzDaySubtitle');
  if (subEl) subEl.innerText = `Jadwal mengajar hari ${dayLabel} (${dateISO}) — Pagi, Sore, Jam 1–3.`;

  const kelompokFilter = document.getElementById('selectAsatidzKelompok')?.value || 'all';
  const q = (document.getElementById('inputSearchAsatidz')?.value || '').toLowerCase().trim();

  const allDaySlots = PPNUAsatidzSchedule.getScheduleForDate(dateISO, getEffectiveSchedule(), {
    kelompok: kelompokFilter,
    sesi: asatidzSesiFilter,
  });

  const dayMatrix = (asatidzMatrixData && asatidzMatrixData[dateISO]) || {};
  const skipSet = PPNUAsatidzSchedule.SKIP_MASTER_TEACHERS;

  let totalEntries = 0;
  let countH = 0;
  let countBI = 0;
  let countK = 0;

  const filteredSlots = [];
  allDaySlots.forEach(sl => {
    const entries = PPNUAsatidzSchedule.expandSlotEntries(sl);
    entries.forEach(en => {
      if (skipSet && skipSet.has(en.teacherName)) return;
      totalEntries++;
      const st = (dayMatrix[en.entryKey] && dayMatrix[en.entryKey].status) || '';
      if (st === 'H') countH++;
      else if (st === 'B' || st === 'I') countBI++;
      else if (st === 'K') countK++;
    });

    if (q) {
      const hay = `${sl.kelasCode} ${sl.kelasLabel} ${sl.mapel} ${sl.teachers.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return;
    }
    filteredSlots.push({ slot: sl, entries });
  });

  document.getElementById('statAsTotal').innerText = totalEntries;
  document.getElementById('statAsHadir').innerText = countH;
  document.getElementById('statAsBadal').innerText = countBI;
  document.getElementById('statAsIk').innerText = countK;

  if (filteredSlots.length === 0) {
    container.innerHTML = `
      <div class="col-span-full bg-white rounded-3xl p-8 text-center border border-slate-200 space-y-1.5">
        <div class="text-3xl">🗓️</div>
        <div class="text-xs font-extrabold text-slate-800">Tidak Ada Jadwal Asatidz di Filter Ini</div>
        <p class="text-[11px] text-slate-500">Hari ${escapeHtml(dayLabel)} tidak memiliki slot jadwal mengajar untuk filter yang dipilih.</p>
      </div>
    `;
    return;
  }

  const slotEntryRegistry = {};
  window._asatidzEntryMap = slotEntryRegistry;
  const wibNow = PPNURules.getWIBTime();

  let html = '';
  filteredSlots.forEach(({ slot, entries }) => {
    const sessMeta = PPNUAsatidzSchedule.ASATIDZ_SESSIONS[slot.sesi] || { short: slot.sesi };
    const slotLock = window.PPNUUstadzGuards
      ? PPNUUstadzGuards.evaluateAsatidzEntryGuard({
          sesi: slot.sesi,
          targetDateISO: dateISO,
          classId: slot.kelasCode,
          isPiketMode: isPiketModeUnlocked,
        })
      : PPNUAsatidzSchedule.evaluateSessionTimeLock({
          sessionKey: slot.sesi,
          targetDateISO: dateISO,
          wibTime: wibNow,
          isPiketMode: isPiketModeUnlocked,
        });
    const isLockedSlot = !slotLock.allowed;
    const holidayPill = (slotLock.holidayInfo && slotLock.holidayInfo.isOff && slotLock.badgeText !== slotLock.holidayInfo.badgeText)
      ? `<span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200">${escapeHtml(slotLock.holidayInfo.badgeText)}</span>`
      : '';
    const lockPill = isLockedSlot
      ? `<span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">${escapeHtml(slotLock.badgeText)}</span>`
      : '';
    const isPutri = slot.kelompok === 'Putri';
    const kelBadge = isPutri
      ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">Putri</span>`
      : `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-200">Putra</span>`;
    const tipePill = slot.tipe !== 'regular'
      ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 uppercase">${escapeHtml(slot.tipe)}</span>`
      : '';
    const santriSavedBadge = hasSantriClassSaved(slot, dateISO)
      ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">✓ Absen Santri Terisi</span>`
      : '';

    let entriesHtml = '';
    entries.forEach(en => {
      if (skipSet && skipSet.has(en.teacherName)) {
        entriesHtml += `
          <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2">
            <div class="text-xs font-extrabold text-slate-800 leading-snug">${escapeHtml(en.teacherName)}</div>
            <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700 shrink-0">Tanpa Absen Asatidz</span>
          </div>
        `;
        return;
      }
      slotEntryRegistry[en.entryKey] = en;
      const rec = dayMatrix[en.entryKey] || null;
      const st = rec ? rec.status : '';
      const ekJs = escapeJs(en.entryKey);

      let subInfo = '';
      if (st === 'B' && rec.badalName) {
        subInfo = `<div class="text-[10.5px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 mt-1">Badal: <b>${escapeHtml(rec.badalName)}</b>${rec.catatan ? ' &bull; ' + escapeHtml(rec.catatan) : ''}</div>`;
      } else if (st === 'I') {
        subInfo = `<div class="text-[10.5px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 mt-1">Izin (tanpa badal)${rec && rec.catatan ? ' &bull; ' + escapeHtml(rec.catatan) : ''}</div>`;
      } else if (st === 'K') {
        subInfo = `<div class="text-[10.5px] text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1 mt-1">Kosong${rec && rec.catatan ? ' &bull; ' + escapeHtml(rec.catatan) : ''}</div>`;
      } else if (st === 'H' && rec && rec.waktu) {
        const hLabel = rec.autoFromSantri ? 'Tercatat Hadir (Auto Absen Santri)' : 'Tercatat Hadir';
        subInfo = `<div class="text-[10px] font-mono text-emerald-700 mt-0.5">${hLabel} &bull; ${escapeHtml(rec.waktu)}</div>`;
      }

      const canReset = Boolean(st && (!isLockedSlot || (isPiketModeUnlocked && slotLock.reason !== 'frozen')));
      entriesHtml += `
        <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="text-xs font-extrabold text-slate-900 leading-snug">${escapeHtml(en.teacherName)}</div>
              ${subInfo}
            </div>
            ${canReset ? `<button type="button" onclick="clearAsatidzStatus('${ekJs}')" class="text-[10px] text-slate-400 hover:text-rose-600 font-bold shrink-0" title="Reset status">Reset</button>` : ''}
          </div>
          <div class="grid grid-cols-3 gap-1.5 text-[11px]">
            <button type="button" ${isLockedSlot ? 'disabled' : ''} onclick="markAsatidzStatus('${ekJs}', 'H')" class="min-h-[38px] rounded-lg font-bold transition ${st === 'H' ? 'bg-emerald-700 text-white shadow-sm' : 'bg-white hover:bg-emerald-50 text-emerald-800 border border-slate-200'} ${isLockedSlot ? 'opacity-55 cursor-not-allowed' : ''}">Hadir</button>
            <button type="button" ${isLockedSlot ? 'disabled' : ''} onclick="openModalBadalAsatidz('${ekJs}', 'BI')" class="min-h-[38px] rounded-lg font-bold transition ${(st === 'B' || st === 'I') ? 'bg-amber-600 text-white shadow-sm' : 'bg-white hover:bg-amber-50 text-amber-900 border border-slate-200'} ${isLockedSlot ? 'opacity-55 cursor-not-allowed' : ''}">Badal / Izin</button>
            <button type="button" ${isLockedSlot ? 'disabled' : ''} onclick="openModalBadalAsatidz('${ekJs}', 'K')" class="min-h-[38px] rounded-lg font-bold transition ${st === 'K' ? 'bg-rose-700 text-white shadow-sm' : 'bg-white hover:bg-rose-50 text-rose-800 border border-slate-200'} ${isLockedSlot ? 'opacity-55 cursor-not-allowed' : ''}">Kosong</button>
          </div>
        </div>
      `;
    });

    html += `
      <div class="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm space-y-2.5">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="text-[10px] font-mono font-extrabold px-2 py-0.5 rounded-md bg-slate-900 text-white">${escapeHtml(sessMeta.short)}</span>
            ${kelBadge}
            ${tipePill}
          </div>
          <div class="flex items-center gap-1 flex-wrap">
            ${holidayPill}
            ${lockPill}
            ${santriSavedBadge}
          </div>
        </div>
        <div>
          <h3 class="text-sm font-extrabold text-slate-900 leading-snug">${escapeHtml(slot.kelasLabel)}</h3>
          <div class="text-xs font-semibold text-emerald-800">${escapeHtml(slot.mapel)}</div>
        </div>
        <div class="space-y-2">
          ${entriesHtml}
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
}

function getAsatidzEntryLock(entryKey, dateISO) {
  const entry = window._asatidzEntryMap && window._asatidzEntryMap[entryKey];
  const sesi = (entry && entry.slot && entry.slot.sesi) || 'jam1';
  const classId = (entry && entry.slot && entry.slot.kelasCode) || '';
  if (window.PPNUUstadzGuards) {
    return PPNUUstadzGuards.evaluateAsatidzEntryGuard({
      sesi,
      targetDateISO: dateISO,
      classId,
      isPiketMode: isPiketModeUnlocked,
    });
  }
  if (!window.PPNUAsatidzSchedule) return { allowed: true, reason: '', message: '' };
  return PPNUAsatidzSchedule.evaluateSessionTimeLock({
    sessionKey: sesi,
    targetDateISO: dateISO,
    wibTime: PPNURules.getWIBTime(),
    isPiketMode: isPiketModeUnlocked,
  });
}

function saveAsatidzEntryToFirebase(entryKey, status, extra = {}) {
  if (!db) {
    tampilkanToast('Database belum terhubung.');
    return;
  }
  const dateISO = asatidzDateISO || PPNURules.getWIBTime().dateISO;
  const lock = getAsatidzEntryLock(entryKey, dateISO);
  const isAllowedReset = (!status && isPiketModeUnlocked && lock.reason !== 'frozen');
  if (!lock.allowed && !isAllowedReset) {
    tampilkanToast(lock.message || '🔒 Khusus Mode Piket.');
    if (lock.reason === 'piket_only' || lock.reason === 'wrong_date') openModalPiketAuth();
    return;
  }

  const entry = window._asatidzEntryMap && window._asatidzEntryMap[entryKey];
  const root = PPNUConfig.ROOT_PATH;
  const updates = {};

  if (!status) {
    updates[`${root}/asatidzMatrix/${dateISO}/${entryKey}`] = null;
  } else {
    const wib = PPNURules.getWIBTime();
    const payload = {
      status,
      slotId: entry ? entry.slot.id : entryKey.replace(/__t\d+$/, ''),
      sesi: entry ? entry.slot.sesi : 'jam1',
      kelompok: entry ? entry.slot.kelompok : 'Putra',
      kelasCode: entry ? entry.slot.kelasCode : '',
      tipe: entry ? entry.slot.tipe : 'regular',
      teacherName: entry ? entry.teacherName : '',
      badalName: extra.badalName || '',
      catatan: extra.catatan || '',
      waktu: wib.timeStr,
      dicatatOleh: window.PPNUUstadzGuards
        ? PPNUUstadzGuards.getAsatidzActorLabel(currentUstadzProfile, isPiketModeUnlocked)
        : (isPiketModeUnlocked ? 'Piket Pengelola' : 'Ustadz'),
      updatedAt: new Date().toISOString(),
    };
    updates[`${root}/asatidzMatrix/${dateISO}/${entryKey}`] = payload;
  }

  db.ref().update(updates)
    .then(() => {
      if (!asatidzMatrixData[dateISO]) asatidzMatrixData[dateISO] = {};
      if (!status) delete asatidzMatrixData[dateISO][entryKey];
      else asatidzMatrixData[dateISO][entryKey] = updates[`${root}/asatidzMatrix/${dateISO}/${entryKey}`];
      try { localStorage.setItem('ppnu_cached_asatidzMatrix', JSON.stringify(asatidzMatrixData)); } catch (e) {}
      updateAsatidzPendingBadge();
      renderAsatidzList();
      tampilkanToast(status ? `Status tersimpan (${status})` : 'Status di-reset');
    })
    .catch(err => {
      console.error('Gagal simpan asatidz:', err);
      tampilkanToast('❌ Gagal menyimpan status asatidz');
    });
}

function markAsatidzStatus(entryKey, status) {
  saveAsatidzEntryToFirebase(entryKey, status, {});
}

function clearAsatidzStatus(entryKey) {
  saveAsatidzEntryToFirebase(entryKey, null);
}

function openModalBadalAsatidz(entryKey, targetStatus = 'BI') {
  const entry = window._asatidzEntryMap && window._asatidzEntryMap[entryKey];
  if (!entry) return;
  const dateISO = asatidzDateISO || PPNURules.getWIBTime().dateISO;
  const lock = getAsatidzEntryLock(entryKey, dateISO);
  if (!lock.allowed) {
    tampilkanToast(lock.message || '🔒 Khusus Mode Piket.');
    if (lock.reason === 'piket_only') openModalPiketAuth();
    return;
  }
  const existing = (asatidzMatrixData[dateISO] && asatidzMatrixData[dateISO][entryKey]) || {};
  const normalizedTarget = (targetStatus === 'B' || targetStatus === 'I') ? 'BI' : targetStatus;

  document.getElementById('bmEntryKey').value = entryKey;
  document.getElementById('bmTargetStatus').value = normalizedTarget;
  document.getElementById('bmTeacherName').innerText = entry.teacherName;
  document.getElementById('bmSlotMeta').innerText = `${entry.slot.kelasLabel} • ${entry.slot.mapel}`;

  const badge = document.getElementById('bmStatusBadge');
  const badalWrap = document.getElementById('bmBadalWrap');
  const btnSubmit = document.getElementById('bmBtnSubmit');
  const defBtn = document.getElementById('bmDefaultBadalBtn');

  if (normalizedTarget === 'BI') {
    badge.innerText = 'BADAL / IZIN';
    badalWrap.classList.remove('hidden');
    btnSubmit.className = 'min-h-[44px] flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition shadow-sm';
    btnSubmit.innerText = 'Simpan Badal / Izin';
  } else {
    badge.innerText = 'KOSONG / TANPA KETERANGAN';
    badalWrap.classList.add('hidden');
    btnSubmit.className = 'min-h-[44px] flex-1 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-bold text-xs transition shadow-sm';
    btnSubmit.innerText = 'Simpan Kosong (K)';
  }

  const sel = document.getElementById('bmBadalSelect');
  const customInp = document.getElementById('bmBadalCustom');
  const teachers = getEffectiveTeachers().filter(t => t !== entry.teacherName);
  let optHtml = '<option value="">-- Tanpa Badal (Catat sebagai Izin) --</option>';
  teachers.forEach(t => {
    optHtml += `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`;
  });
  optHtml += '<option value="__CUSTOM__">+ Ketik Nama Badal Lainnya...</option>';
  sel.innerHTML = optHtml;

  const prefillBadal = existing.badalName || '';
  if (prefillBadal && teachers.includes(prefillBadal)) {
    sel.value = prefillBadal;
    customInp.classList.add('hidden');
    customInp.value = '';
  } else if (prefillBadal) {
    sel.value = '__CUSTOM__';
    customInp.classList.remove('hidden');
    customInp.value = prefillBadal;
  } else {
    sel.value = '';
    customInp.classList.add('hidden');
    customInp.value = '';
  }

  if (defBtn) {
    const defBadal = entry.slot && entry.slot.defaultBadal ? entry.slot.defaultBadal : '';
    if (normalizedTarget === 'BI' && defBadal && defBadal !== prefillBadal) {
      defBtn.dataset.badal = defBadal;
      defBtn.innerText = `Gunakan Badal Rutin: ${defBadal}`;
      defBtn.classList.remove('hidden');
    } else {
      defBtn.dataset.badal = '';
      defBtn.classList.add('hidden');
    }
  }

  document.getElementById('bmCatatan').value = existing.catatan || '';
  document.getElementById('modalBadalAsatidz').classList.remove('hidden');
}

function applyDefaultBadalChoice() {
  const defBtn = document.getElementById('bmDefaultBadalBtn');
  const sel = document.getElementById('bmBadalSelect');
  const customInp = document.getElementById('bmBadalCustom');
  if (!defBtn || !sel || !customInp) return;
  const name = (defBtn.dataset.badal || '').trim();
  if (!name) return;
  const hasOpt = Array.from(sel.options).some(o => o.value === name);
  if (hasOpt) {
    sel.value = name;
    customInp.classList.add('hidden');
    customInp.value = '';
  } else {
    sel.value = '__CUSTOM__';
    customInp.classList.remove('hidden');
    customInp.value = name;
  }
  defBtn.classList.add('hidden');
}

function handleBadalSelectChange() {
  const sel = document.getElementById('bmBadalSelect');
  const customInp = document.getElementById('bmBadalCustom');
  if (!sel || !customInp) return;
  const isCustom = sel.value === '__CUSTOM__';
  customInp.classList.toggle('hidden', !isCustom);
  if (isCustom) customInp.focus();
}

function closeModalBadalAsatidz() {
  const m = document.getElementById('modalBadalAsatidz');
  if (m) m.classList.add('hidden');
}

function simpanStatusModalAsatidz(e) {
  if (e) e.preventDefault();
  const entryKey = document.getElementById('bmEntryKey').value;
  const targetStatus = document.getElementById('bmTargetStatus').value || 'BI';
  const selVal = document.getElementById('bmBadalSelect').value;
  const customVal = (document.getElementById('bmBadalCustom').value || '').trim();
  const catatan = (document.getElementById('bmCatatan').value || '').trim();

  let badalName = '';
  let finalStatus = targetStatus;
  if (targetStatus === 'BI' || targetStatus === 'B' || targetStatus === 'I') {
    if (selVal === '__CUSTOM__' && !customVal) {
      tampilkanToast('⚠️ Ketik nama badal atau pilih "Tanpa Badal (Izin)".');
      return;
    }
    badalName = (selVal === '__CUSTOM__') ? customVal : selVal;
    finalStatus = badalName ? 'B' : 'I';
  }

  closeModalBadalAsatidz();
  saveAsatidzEntryToFirebase(entryKey, finalStatus, { badalName, catatan });
}

function copyTextWithFallback(text, okMsg) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => tampilkanToast(okMsg)).catch(() => fallbackCopy(text, okMsg));
  } else {
    fallbackCopy(text, okMsg);
  }
}

function fallbackCopy(text, okMsg) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); tampilkanToast(okMsg); } catch (e) {}
  document.body.removeChild(ta);
}

function copyAsatidzDailyWa() {
  if (!window.PPNUAsatidzSchedule) return;
  const dateISO = asatidzDateISO || PPNURules.getWIBTime().dateISO;
  const kbmBanner = document.getElementById('asatidzKbmNoticeBanner');
  if (kbmBanner && window.PPNUUstadzGuards && typeof PPNUUstadzGuards.evaluateKbmPeriodGuard === 'function') {
    const kbmDay = PPNUUstadzGuards.evaluateKbmPeriodGuard({ dateISO });
    if (kbmDay.isInactive) {
      kbmBanner.innerHTML = `<b>KBM Belum Berjalan:</b> ${escapeHtml(kbmDay.message)}`;
      kbmBanner.classList.remove('hidden');
    } else {
      kbmBanner.classList.add('hidden');
    }
  }
  const dayKey = PPNUAsatidzSchedule.getDayKeyFromISO(dateISO);
  const dayLabel = PPNUAsatidzSchedule.DAY_LABELS[dayKey] || dayKey;
  const slots = PPNUAsatidzSchedule.getScheduleForDate(dateISO, getEffectiveSchedule(), {
    kelompok: document.getElementById('selectAsatidzKelompok')?.value || 'all',
    sesi: asatidzSesiFilter,
  });
  const dayMatrix = (asatidzMatrixData && asatidzMatrixData[dateISO]) || {};

  if (slots.length === 0) {
    tampilkanToast('Tidak ada jadwal untuk disalin.');
    return;
  }

  const skipSet = PPNUAsatidzSchedule.SKIP_MASTER_TEACHERS;
  const lines = [`*REKAP KEHADIRAN ASATIDZ (${dayLabel}, ${dateISO})*`, ''];
  let reportedCount = 0;
  slots.forEach(sl => {
    if (window.PPNUUstadzGuards && PPNUUstadzGuards.isAsatidzSlotHoliday(sl, dateISO)) return;
    const validEntries = PPNUAsatidzSchedule.expandSlotEntries(sl)
      .filter(en => !(skipSet && skipSet.has(en.teacherName)));
    if (validEntries.length === 0) return;

    const sLbl = (PPNUAsatidzSchedule.ASATIDZ_SESSIONS[sl.sesi] || {}).short || sl.sesi;
    lines.push(`*[${sLbl}] ${sl.kelasLabel} — ${sl.mapel}*`);
    validEntries.forEach(en => {
      const rec = dayMatrix[en.entryKey];
      const st = rec ? rec.status : '-';
      const statusLabelMap = { H: 'Hadir', B: 'Badal', I: 'Izin', K: 'Kosong' };
      const stLabel = statusLabelMap[st] || st;
      const info = (st === 'B' && rec.badalName)
        ? `Badal: ${rec.badalName}${rec.catatan ? ` • ${rec.catatan}` : ''}`
        : (rec && rec.catatan ? rec.catatan : '');
      lines.push(`• ${en.teacherName}: *${stLabel}*${info ? ` (${info})` : ''}`);
      reportedCount++;
    });
    lines.push('');
  });
  if (reportedCount === 0) {
    tampilkanToast('Tidak ada jadwal asatidz yang perlu dilaporkan pada filter ini.');
    return;
  }
  copyTextWithFallback(lines.join('\n'), '📋 Laporan harian asatidz disalin!');
}
