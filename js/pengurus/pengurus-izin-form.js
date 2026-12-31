/**
 * pengurus-izin-form.js - Form & Modal Input Surat Izin Santri
 */
const IZIN_SESSION_LABELS = {
  asrama_subuh: 'Asr Subuh',
  asrama_tahfidz: 'Asr Tahfidz',
  asrama_maghrib: 'Asr Maghrib',
  asrama_malam: 'Asr Malam',
  mdnu_sore: 'MDNU Sore',
  mdnu_pel1: 'Pel 1',
  mdnu_pel2: 'Pel 2',
  mdnu_pel3: 'Pel 3',
};

const IZIN_SESSION_ORDER = {
  asrama_subuh: 0,
  asrama_tahfidz: 1,
  mdnu_sore: 2,
  asrama_maghrib: 3,
  mdnu_pel1: 4,
  mdnu_pel2: 5,
  mdnu_pel3: 6,
  asrama_malam: 7,
};

const MAX_IZIN_DAYS = 60;

function calcIzinDurationDays(startISO, endISO) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(startISO || '')) || !/^\d{4}-\d{2}-\d{2}$/.test(String(endISO || ''))) return 0;
  const [y1, m1, d1] = startISO.split('-').map(Number);
  const [y2, m2, d2] = endISO.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000) + 1;
}

function addDaysISO(dateISO, deltaDays) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateISO || ''))) return '';
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function getEffectiveFreezeDate() {
  if (window.PPNUStorageAdapter && PPNUStorageAdapter.getFrozenUntilDate) {
    return PPNUStorageAdapter.getFrozenUntilDate();
  }
  return '2026-11-30';
}

function isPutriSantriPin(pin) {
  const cleanPin = String(pin || '').toUpperCase().trim();
  if (window.PPNUSantriStore && typeof window.PPNUSantriStore.isPutriClass === 'function') {
    return window.PPNUSantriStore.isPutriClass(cleanPin);
  }
  return /^(2UB|2WB|1WB)/.test(cleanPin);
}

function isSantriExemptAsrama(pin, sObj) {
  const cleanPin = String(pin || '').toUpperCase().trim();
  const asr = String((statusAsramaMap && statusAsramaMap[cleanPin]) || (sObj && sObj.status) || 'mukim').toLowerCase().trim();
  const mdn = String((statusMDNUMap && statusMDNUMap[cleanPin]) || '').toLowerCase().trim();
  return asr === 'laju' || asr === 'kantin' || mdn === 'kantin';
}

function getActiveNonBoyongSantri() {
  const seen = new Set();
  const out = [];
  (rawSantriList || []).forEach(s => {
    const pin = String(s.pin || '').toUpperCase().trim();
    if (!pin || pin === '-' || seen.has(pin)) return;
    const asrSt = String((statusAsramaMap && statusAsramaMap[pin]) || s.status || 'mukim').toLowerCase().trim();
    const mdnSt = String((statusMDNUMap && statusMDNUMap[pin]) || '').toLowerCase().trim();
    if (asrSt === 'boyong' || mdnSt === 'boyong' || String(s.status || '').toLowerCase().trim() === 'boyong') return;
    seen.add(pin);
    const kelas = s.kelas || (window.PPNUSantriStore ? PPNUSantriStore.extractClassFromPin(pin) : pin.substring(0, 3));
    out.push({
      pin,
      nama: s.nama || s.name || pin,
      kelas: kelas || '-',
      kamar: s.kamar || '-',
      isPutri: isPutriSantriPin(pin),
      isExemptAsrama: isSantriExemptAsrama(pin, s),
    });
  });
  out.sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  return out;
}

function populateIzinMonthOptions() {
  const sel = document.getElementById('selectIzinMonth');
  if (!sel) return;
  const todayMonth = PPNURules.getWIBTime().dateISO.slice(0, 7);
  const months = new Set([todayMonth]);
  Object.values(suratIzinMap || {}).forEach(item => {
    if (item && item.tglMulai && /^\d{4}-\d{2}-\d{2}$/.test(item.tglMulai)) months.add(item.tglMulai.slice(0, 7));
    if (item && item.tglSelesai && /^\d{4}-\d{2}-\d{2}$/.test(item.tglSelesai)) months.add(item.tglSelesai.slice(0, 7));
  });
  const cfg = getNormalizedSemesterConfig();
  const built = (window.PPNUSemesterArchiveHelper && window.PPNUSemesterArchiveHelper.buildSimplePeriodOptions)
    ? window.PPNUSemesterArchiveHelper.buildSimplePeriodOptions({ config: cfg, includeMonths: true, monthKeys: Array.from(months), allLabel: 'Semua Periode' })
    : { defaultVal: 'all', options: [{ value: 'all', label: 'Semua Periode' }] };
  const manualPicked = (typeof userSelectedIzinPeriode !== 'undefined' && userSelectedIzinPeriode);
  const targetVal = manualPicked ? (sel.value || built.defaultVal) : built.defaultVal;
  sel.innerHTML = built.options.map(o => `<option value="${escapeHtml(o.value)}">${escapeHtml(o.label)}</option>`).join('');
  sel.value = built.options.some(o => o.value === targetVal) ? targetVal : built.defaultVal;
}

function formatSantriMetaCompact(s) {
  if (!s) return 'Santri Aktif';
  const kls = (s.kelas && s.kelas !== '-') ? String(s.kelas).trim() : '';
  const kmRaw = String(s.kamar || '').trim();
  const kmIsTag = ['-', 'laju', 'kantin', 'laju/kantin', 'putri'].includes(kmRaw.toLowerCase());
  const kmPart = (!kmIsTag && kmRaw) ? `Km. ${kmRaw}` : '';
  const route = typeof resolveSantriIzinRoute === 'function' ? resolveSantriIzinRoute({ pin: s.pin, santriObj: s }) : null;
  const statusPart = route
    ? route.metaLabel
    : (Boolean(s.isPutri || isPutriSantriPin(s.pin)) ? 'Putri (MDNU)' : (s.isExemptAsrama ? 'Laju/Kantin' : ''));
  return [kls, kmPart, statusPart].filter(Boolean).join(' • ') || 'Santri Aktif';
}

function formatDateIndoShort(dateISO) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateISO || ''))) return dateISO || '-';
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const days = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const months = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${days[dt.getUTCDay()]}, ${d} ${months[m] || m} ${y}`;
}

function renderIzinSantriSuggestions(forceShow = false) {
  const box = document.getElementById('izinSantriSuggestionList');
  const input = document.getElementById('izinSantriSearch');
  if (!box || !input) return;

  const q = (input.value || '').toLowerCase().trim();
  const all = getActiveNonBoyongSantri();
  const matches = q
    ? all.filter(s =>
        s.nama.toLowerCase().includes(q)
        || s.pin.toLowerCase().includes(q)
        || s.kelas.toLowerCase().includes(q)
        || s.kamar.toLowerCase().includes(q))
    : all;

  if (!forceShow && box.classList.contains('hidden')) return;

  if (matches.length === 0) {
    box.innerHTML = `<div class="p-3 text-center text-[11px] text-slate-400">Santri tidak ditemukan untuk "${escapeHtml(q)}"</div>`;
    box.classList.remove('hidden');
    return;
  }

  const slice = matches.slice(0, 25);
  let html = '';
  slice.forEach(s => {
    const meta = formatSantriMetaCompact(s);
    html += `
      <button type="button" onclick="selectIzinSantri('${escapeJs(s.pin)}')" class="w-full text-left px-3 py-2.5 hover:bg-emerald-50 active:bg-emerald-100 transition flex items-center justify-between gap-2">
        <div class="min-w-0 flex-1">
          <div class="text-xs font-bold text-slate-900 truncate">${escapeHtml(s.nama)}</div>
          <div class="text-[10.5px] text-slate-500 truncate">${escapeHtml(meta)}</div>
        </div>
        <span class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 shrink-0">${escapeHtml(s.pin)}</span>
      </button>
    `;
  });
  if (matches.length > 25) {
    html += `<div class="px-3 py-1.5 text-[10px] text-slate-400 bg-slate-50 text-center">Menampilkan 25 dari ${matches.length} santri &mdash; ketik nama/PIN lebih spesifik</div>`;
  }
  box.innerHTML = html;
  box.classList.remove('hidden');
}

function selectIzinSantri(pin, fallbackItem = null) {
  const cleanPin = String(pin || '').toUpperCase().trim();
  const hidden = document.getElementById('izinSantriPin');
  const selectedBox = document.getElementById('izinSantriSelectedBox');
  const pickerWrap = document.getElementById('izinSantriPickerWrap');
  const sugBox = document.getElementById('izinSantriSuggestionList');

  if (!cleanPin) {
    clearIzinSantriSelection(false);
    return;
  }

  const found = getActiveNonBoyongSantri().find(s => s.pin === cleanPin);
  const displayObj = found || {
    pin: cleanPin,
    nama: (fallbackItem && fallbackItem.nama) || cleanPin,
    kelas: (fallbackItem && fallbackItem.kelas) || '-',
    kamar: (fallbackItem && fallbackItem.kamar) || '-',
    isExemptAsrama: isSantriExemptAsrama(cleanPin),
  };

  if (hidden) hidden.value = cleanPin;
  if (document.getElementById('izinSelectedPinBadge')) {
    document.getElementById('izinSelectedPinBadge').innerText = cleanPin;
  }
  if (document.getElementById('izinSelectedNama')) {
    document.getElementById('izinSelectedNama').innerText = displayObj.nama || cleanPin;
  }
  if (document.getElementById('izinSelectedMeta')) {
    document.getElementById('izinSelectedMeta').innerText = formatSantriMetaCompact(displayObj);
  }

  if (selectedBox) selectedBox.classList.remove('hidden');
  if (pickerWrap) pickerWrap.classList.add('hidden');
  if (sugBox) sugBox.classList.add('hidden');
  const waInput = document.getElementById('izinSantriWa');
  if (waInput && typeof santriContactsMap !== 'undefined') {
    const savedContact = santriContactsMap && santriContactsMap[cleanPin];
    waInput.value = (savedContact && savedContact.wa) ? savedContact.wa : '';
  }
  const editIdVal = String(document.getElementById('izinEditId')?.value || '').trim();
  const pemberiInput = document.getElementById('izinPemberi');
  if (!editIdVal && pemberiInput && typeof resolveSantriIzinRoute === 'function') {
    const canAutoSwitch = typeof isAutoSwitchPemberiIzin === 'function'
      ? isAutoSwitchPemberiIzin(pemberiInput.value)
      : (!String(pemberiInput.value || '').trim() || pemberiInput.value === 'Pos Keamanan Pondok' || pemberiInput.value === 'Kesiswaan MDNU' || pemberiInput.value === 'Pengurus Putri');
    if (canAutoSwitch) {
      populatePemberiIzinDatalist(resolveSantriIzinRoute({ pin: cleanPin, santriObj: displayObj }).defaultPemberiIzin);
    }
  }
  updateIzinSantriStatusHint();
  updateIzinSubmitState();
}

function clearIzinSantriSelection(focusInput = false) {
  const hidden = document.getElementById('izinSantriPin');
  const selectedBox = document.getElementById('izinSantriSelectedBox');
  const pickerWrap = document.getElementById('izinSantriPickerWrap');
  const input = document.getElementById('izinSantriSearch');
  const sugBox = document.getElementById('izinSantriSuggestionList');

  if (hidden) hidden.value = '';
  if (selectedBox) selectedBox.classList.add('hidden');
  if (pickerWrap) pickerWrap.classList.remove('hidden');
  if (input) input.value = '';
  if (sugBox) sugBox.classList.add('hidden');
  updateIzinSantriStatusHint();
  updateIzinSubmitState();

  if (focusInput && input) {
    setTimeout(() => {
      input.focus();
      renderIzinSantriSuggestions(true);
    }, 20);
  }
}

function populateIzinSantriDropdown() {
  const pin = String(document.getElementById('izinSantriPin')?.value || '').toUpperCase().trim();
  if (pin) {
    selectIzinSantri(pin);
  } else {
    renderIzinSantriSuggestions(false);
  }
}

function getAllowedIzinSessionIds(pin) {
  const cleanPin = String(pin || '').toUpperCase().trim();
  if (!cleanPin) return ['asrama_subuh', 'asrama_tahfidz', 'mdnu_sore', 'asrama_maghrib', 'mdnu_pel1', 'mdnu_pel2', 'mdnu_pel3', 'asrama_malam'];
  if (isPutriSantriPin(cleanPin)) {
    return isSantriExemptAsrama(cleanPin) ? ['mdnu_pel1', 'mdnu_pel2'] : ['asrama_subuh', 'asrama_tahfidz', 'asrama_maghrib', 'mdnu_pel1', 'mdnu_pel2'];
  }
  if (isSantriExemptAsrama(cleanPin)) return ['mdnu_sore', 'mdnu_pel1', 'mdnu_pel2', 'mdnu_pel3'];
  return ['asrama_subuh', 'mdnu_sore', 'mdnu_pel1', 'mdnu_pel2', 'mdnu_pel3', 'asrama_malam'];
}

function previewIzinBuiltKeys() {
  const pin = String(document.getElementById('izinSantriPin')?.value || '').toUpperCase().trim();
  const startDateISO = document.getElementById('izinTglMulai')?.value || '';
  const endDateISO = document.getElementById('izinTglSelesai')?.value || '';
  const modeSesi = document.querySelector('input[name="izinModeSesi"]:checked')?.value || 'all';
  const startSesi = document.getElementById('izinSesiMulai')?.value || 'asrama_subuh';
  const endSesi = document.getElementById('izinSesiSampai')?.value || 'asrama_malam';
  const sessions = Array.from(document.querySelectorAll('input[name="izinSessCheck"]:checked')).map(c => c.value);
  if (!pin || !/^\d{4}-\d{2}-\d{2}$/.test(startDateISO) || !/^\d{4}-\d{2}-\d{2}$/.test(endDateISO)) return null;
  if (endDateISO < startDateISO || !window.PPNUStorageAdapter || !PPNUStorageAdapter.buildIzinSessionKeys) return null;
  return PPNUStorageAdapter.buildIzinSessionKeys({
    pin,
    startDateISO,
    endDateISO,
    modeSesi,
    startSesi,
    endSesi,
    sessions,
    isExemptAsrama: isSantriExemptAsrama(pin),
    isPutri: isPutriSantriPin(pin),
    frozenUntilDate: getEffectiveFreezeDate(),
  });
}

function updateIzinSantriStatusHint() {
  const sel = document.getElementById('izinSantriPin');
  const badge = document.getElementById('izinSantriStatusHint');
  const note = document.getElementById('izinLajuExemptNote');
  if (!sel || !badge || !note) return;
  const pin = String(sel.value || '').toUpperCase().trim();
  const allowedSet = new Set(getAllowedIzinSessionIds(pin));
  document.querySelectorAll('input[name="izinSessCheck"]').forEach(cb => {
    const allowed = allowedSet.has(cb.value);
    cb.disabled = !allowed;
    if (!allowed) cb.checked = false;
    const lbl = cb.closest('label');
    if (lbl) {
      lbl.classList.toggle('opacity-45', !allowed);
      lbl.classList.toggle('cursor-not-allowed', !allowed);
    }
  });
  if (!pin) {
    badge.classList.add('hidden');
    note.classList.add('hidden');
    updateIzinDatePreview();
    return;
  }
  const route = typeof resolveSantriIzinRoute === 'function' ? resolveSantriIzinRoute({ pin }) : null;
  badge.classList.remove('hidden');
  if (route) {
    badge.innerText = route.statusBadgeText;
    badge.className = route.statusBadgeCls;
    if (route.hintHtml) {
      note.innerHTML = route.hintHtml;
      note.classList.remove('hidden');
    } else {
      note.classList.add('hidden');
    }
  }
  updateIzinDatePreview();
}

function getNextSuggestedNoIzin() {
  let maxNo = 0;
  Object.values(suratIzinMap || {}).forEach(item => {
    const n = parseInt(String((item && item.noIzin) || '').replace(/[^\d]/g, ''), 10);
    if (!isNaN(n) && n > maxNo && n < 100000) maxNo = n;
  });
  Object.values(permissionsMap || {}).forEach(item => {
    const n = parseInt(String((item && item.noIzin) || '').replace(/[^\d]/g, ''), 10);
    if (!isNaN(n) && n > maxNo && n < 100000) maxNo = n;
  });
  return String(maxNo + 1);
}

function populatePemberiIzinDatalist(preferredValue = '') {
  const el = document.getElementById('izinPemberi');
  if (el && typeof populatePemberiIzinSelectOptions === 'function') {
    populatePemberiIzinSelectOptions(el, preferredValue);
  }
}

function isIzinFormValid() {
  const pin = String(document.getElementById('izinSantriPin')?.value || '').trim();
  const kategori = String(document.getElementById('izinKategori')?.value || '').trim();
  const tglMulai = String(document.getElementById('izinTglMulai')?.value || '').trim();
  const tglSelesai = String(document.getElementById('izinTglSelesai')?.value || '').trim();
  const startSesi = document.getElementById('izinSesiMulai')?.value || 'asrama_subuh';
  const endSesi = document.getElementById('izinSesiSampai')?.value || 'asrama_malam';
  const modeSesi = document.querySelector('input[name="izinModeSesi"]:checked')?.value || 'all';
  const checkedSess = document.querySelectorAll('input[name="izinSessCheck"]:checked').length;
  const pemberiIzin = String(document.getElementById('izinPemberi')?.value || '').trim();
  const alasan = String(document.getElementById('izinAlasan')?.value || '').trim();

  if (!pin || !kategori || !pemberiIzin || !alasan) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tglMulai) || !/^\d{4}-\d{2}-\d{2}$/.test(tglSelesai)) return false;
  const days = calcIzinDurationDays(tglMulai, tglSelesai);
  if (days < 1 || days > MAX_IZIN_DAYS) return false;
  if (modeSesi !== 'custom' && tglMulai === tglSelesai && (IZIN_SESSION_ORDER[startSesi] || 0) > (IZIN_SESSION_ORDER[endSesi] || 0)) {
    return false;
  }
  if (modeSesi === 'custom' && checkedSess === 0) return false;
  const built = previewIzinBuiltKeys();
  if (built && (built.activeDays === 0 || !built.keys || built.keys.length === 0)) return false;
  return true;
}

function updateIzinSubmitState() {
  const btn = document.getElementById('btnSimpanIzin');
  const hint = document.getElementById('izinFormHint');
  const valid = isIzinFormValid();
  if (btn) {
    btn.disabled = !valid;
    btn.className = valid
      ? 'min-h-[44px] flex-1 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white font-bold text-xs transition shadow-sm'
      : 'min-h-[44px] flex-1 py-2.5 rounded-xl bg-slate-300 text-slate-500 cursor-not-allowed font-bold text-xs transition';
  }
  if (hint) hint.classList.toggle('hidden', valid);
}

function updateIzinDatePreview() {
  const startISO = document.getElementById('izinTglMulai')?.value || '';
  const endISO = document.getElementById('izinTglSelesai')?.value || '';
  const box = document.getElementById('izinDatePreviewBox');
  const mode = document.querySelector('input[name="izinModeSesi"]:checked')?.value || 'all';
  const multiNote = document.getElementById('izinCustomMultiDayNote');
  const startSesi = document.getElementById('izinSesiMulai')?.value || 'asrama_subuh';
  const endSesi = document.getElementById('izinSesiSampai')?.value || 'asrama_malam';

  const days = calcIzinDurationDays(startISO, endISO);

  const isInvalidSameDaySess = (mode !== 'custom' && days === 1 && (IZIN_SESSION_ORDER[startSesi] || 0) > (IZIN_SESSION_ORDER[endSesi] || 0));
  const isCustomRangeSess = (mode !== 'custom' && !(startSesi === 'asrama_subuh' && endSesi === 'asrama_malam'));
  const startSesiLbl = IZIN_SESSION_LABELS[startSesi] || startSesi;
  const endSesiLbl = IZIN_SESSION_LABELS[endSesi] || endSesi;

  if (box) {
    if (!startISO || !endISO) {
      box.className = 'text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 flex-wrap';
      box.innerHTML = '<span>Pilih tanggal mulai &amp; selesai izin</span>';
    } else if (days < 1) {
      box.className = 'text-[11px] font-bold text-rose-800 bg-rose-50 border border-rose-200 px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 flex-wrap';
      box.innerHTML = '<span>⚠️ Tanggal selesai lebih awal dari tanggal mulai!</span>';
    } else if (days > MAX_IZIN_DAYS) {
      box.className = 'text-[11px] font-bold text-rose-800 bg-rose-50 border border-rose-200 px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 flex-wrap';
      box.innerHTML = `<span>⚠️ Maksimal ${MAX_IZIN_DAYS} hari per surat izin!</span>`;
    } else if (isInvalidSameDaySess) {
      box.className = 'text-[11px] font-bold text-rose-800 bg-rose-50 border border-rose-200 px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 flex-wrap';
      box.innerHTML = '<span>⚠️ Sesi selesai lebih awal dari sesi mulai!</span>';
    } else {
      const built = previewIzinBuiltKeys();
      const freezeDate = getEffectiveFreezeDate();
      if (built && built.activeDays === 0) {
        box.className = 'text-[11px] font-bold text-amber-900 bg-amber-50 border border-amber-300 px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 flex-wrap';
        box.innerHTML = `<span>🔒 Semua tanggal berada pada arsip terkunci (&le; ${escapeHtml(freezeDate)})!</span>`;
      } else if (built && (!built.keys || built.keys.length === 0)) {
        box.className = 'text-[11px] font-bold text-rose-800 bg-rose-50 border border-rose-200 px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 flex-wrap';
        box.innerHTML = '<span>⚠️ Tidak ada sesi yang berlaku untuk santri ini pada pilihan sesi tersebut!</span>';
      } else if (days === 1) {
        box.className = 'text-[11px] font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 flex-wrap';
        const sessTxt = isCustomRangeSess ? ` (${startSesiLbl} s.d. ${endSesiLbl})` : '';
        box.innerHTML = `<span>📅 ${escapeHtml(formatDateIndoShort(startISO))}${escapeHtml(sessTxt)}</span><span class="px-2 py-0.5 rounded-full bg-emerald-800 text-white text-[10px] font-bold">1 Hari</span>`;
      } else {
        box.className = 'text-[11px] font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 flex-wrap';
        const startTxt = isCustomRangeSess ? `${formatDateIndoShort(startISO)} (${startSesiLbl})` : formatDateIndoShort(startISO);
        const endTxt = isCustomRangeSess ? `${formatDateIndoShort(endISO)} (${endSesiLbl})` : formatDateIndoShort(endISO);
        box.innerHTML = `<span>📅 ${escapeHtml(startTxt)} s.d. ${escapeHtml(endTxt)}</span><span class="px-2 py-0.5 rounded-full bg-emerald-800 text-white text-[10px] font-bold">${days} Hari</span>`;
      }
    }
  }

  const activeBtnCls = 'px-2.5 py-1 rounded-lg bg-emerald-800 text-white border border-emerald-800 text-[11px] font-bold shadow-sm transition';
  const idleBtnCls = 'px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 border border-slate-200 text-[11px] font-bold text-slate-700 transition';
  [1, 2, 3].forEach(n => {
    const btn = document.getElementById(`btnIzinDur${n}`);
    if (btn) btn.className = (days === n) ? activeBtnCls : idleBtnCls;
  });

  if (multiNote) {
    multiNote.classList.toggle('hidden', !(mode === 'custom' && days > 1));
  }
  const selectedPin = String(document.getElementById('izinSantriPin')?.value || '').toUpperCase().trim();
  const selectedRoute = (selectedPin && typeof resolveSantriIzinRoute === 'function')
    ? resolveSantriIzinRoute({ pin: selectedPin })
    : null;
  if (typeof updateIzinApprovalTierHint === 'function') {
    updateIzinApprovalTierHint(days, selectedPin);
  }
  const editIdVal = String(document.getElementById('izinEditId')?.value || '').trim();
  const submitBtn = document.getElementById('btnSimpanIzin');
  if (submitBtn && !editIdVal) {
    const isSingleGate = Boolean(selectedRoute && (selectedRoute.izinScope === 'mdnu' || selectedRoute.izinScope === 'putri'));
    const needsPimpinan = days >= 2 && !isSingleGate;
    submitBtn.innerText = needsPimpinan ? 'Simpan (Ajukan ACC Pimpinan)' : 'Simpan (Menunggu Bayar)';
  }
  updateIzinSubmitState();
}

function toggleIzinModeSesi() {
  const mode = document.querySelector('input[name="izinModeSesi"]:checked')?.value || 'all';
  const boxCustom = document.getElementById('boxIzinCustomSesi');
  const boxRange = document.getElementById('boxIzinRangeSesi');
  if (boxCustom) boxCustom.classList.toggle('hidden', mode !== 'custom');
  if (boxRange) boxRange.classList.toggle('hidden', mode === 'custom');
  updateIzinDatePreview();
}

function setIzinDurationDays(days) {
  const elMulai = document.getElementById('izinTglMulai');
  const elSelesai = document.getElementById('izinTglSelesai');
  if (!elMulai || !elSelesai) return;
  const startISO = elMulai.value || PPNURules.getWIBTime().dateISO;
  if (!elMulai.value) elMulai.value = startISO;
  elSelesai.value = addDaysISO(startISO, Math.max(0, Number(days) - 1));
  updateIzinDatePreview();
}

function openModalIzin(editId = null, prefillPin = null) {
  const modal = document.getElementById('modalSuratIzin');
  if (!modal) return;

  const todayISO = PPNURules.getWIBTime().dateISO;
  const existing = editId && suratIzinMap ? suratIzinMap[editId] : null;

  document.getElementById('izinEditId').value = existing ? editId : '';
  populatePemberiIzinDatalist();

  const badge = document.getElementById('modalIzinBadge');
  const title = document.getElementById('modalIzinTitle');
  const btnSubmit = document.getElementById('btnSimpanIzin');

  if (existing) {
    badge.innerText = 'EDIT / PERPANJANG IZIN';
    title.innerText = `Edit Surat Izin • ${existing.nama || existing.pin}`;
    btnSubmit.innerText = 'Simpan Perubahan';
    selectIzinSantri(existing.pin || '', existing);
    document.getElementById('izinKategori').value = existing.kategori || 'Sakit';
    document.getElementById('izinTglMulai').value = existing.tglMulai || todayISO;
    document.getElementById('izinTglSelesai').value = existing.tglSelesai || existing.tglMulai || todayISO;
    if (document.getElementById('izinSesiMulai')) {
      document.getElementById('izinSesiMulai').value = existing.startSesi || 'asrama_subuh';
    }
    if (document.getElementById('izinSesiSampai')) {
      document.getElementById('izinSesiSampai').value = existing.endSesi || 'asrama_malam';
    }
    const mode = existing.modeSesi === 'custom' ? 'custom' : 'all';
    const radio = document.querySelector(`input[name="izinModeSesi"][value="${mode}"]`);
    if (radio) radio.checked = true;
    const sessSet = new Set(Array.isArray(existing.sessions) ? existing.sessions : []);
    document.querySelectorAll('input[name="izinSessCheck"]').forEach(cb => {
      cb.checked = sessSet.has(cb.value);
    });
    document.getElementById('izinNoSurat').value = existing.noIzin || '';
    populatePemberiIzinDatalist(existing.pemberiIzin || 'Pos Keamanan Pondok');
    document.getElementById('izinAlasan').value = existing.alasan || '';
    const nomInput = document.getElementById('izinNominalTagihan');
    if (nomInput) {
      const defNom = typeof getDefaultIzinNominal === 'function' ? getDefaultIzinNominal() : 1000;
      nomInput.value = existing.nominalTagihan !== undefined && existing.nominalTagihan !== null ? String(existing.nominalTagihan) : String(defNom);
    }
  } else {
    badge.innerText = 'SURAT IZIN BARU';
    title.innerText = 'Input Surat Izin Santri';
    btnSubmit.innerText = 'Simpan (Menunggu Bayar)';
    populatePemberiIzinDatalist('Pos Keamanan Pondok');
    if (prefillPin) {
      selectIzinSantri(prefillPin);
    } else {
      clearIzinSantriSelection(false);
    }
    document.getElementById('izinKategori').value = 'Sakit';
    document.getElementById('izinTglMulai').value = todayISO;
    document.getElementById('izinTglSelesai').value = todayISO;
    if (document.getElementById('izinSesiMulai')) {
      document.getElementById('izinSesiMulai').value = 'asrama_subuh';
    }
    if (document.getElementById('izinSesiSampai')) {
      document.getElementById('izinSesiSampai').value = 'asrama_malam';
    }
    const radioAll = document.querySelector('input[name="izinModeSesi"][value="all"]');
    if (radioAll) radioAll.checked = true;
    document.querySelectorAll('input[name="izinSessCheck"]').forEach(cb => { cb.checked = false; });
    document.getElementById('izinNoSurat').value = getNextSuggestedNoIzin();
    document.getElementById('izinAlasan').value = '';
    const nomInput = document.getElementById('izinNominalTagihan');
    if (nomInput) {
      nomInput.value = String(typeof getDefaultIzinNominal === 'function' ? getDefaultIzinNominal() : 1000);
    }
    const waInput = document.getElementById('izinSantriWa');
    if (waInput && !prefillPin) waInput.value = '';
  }

  toggleIzinModeSesi();
  updateIzinSantriStatusHint();
  updateIzinSubmitState();
  modal.classList.remove('hidden');
}

function closeModalIzin() {
  const modal = document.getElementById('modalSuratIzin');
  if (modal) modal.classList.add('hidden');
}

function handleSimpanSuratIzin(e) {
  if (e) e.preventDefault();
  if (!db) {
    showToast('Koneksi database belum siap', '⚠️');
    return;
  }

  const editId = (document.getElementById('izinEditId').value || '').trim();
  const pin = String(document.getElementById('izinSantriPin').value || '').toUpperCase().trim();
  const kategori = document.getElementById('izinKategori').value || 'Lainnya';
  const tglMulai = document.getElementById('izinTglMulai').value;
  const tglSelesai = document.getElementById('izinTglSelesai').value;
  const startSesi = document.getElementById('izinSesiMulai')?.value || 'asrama_subuh';
  const endSesi = document.getElementById('izinSesiSampai')?.value || 'asrama_malam';
  const modeSesi = document.querySelector('input[name="izinModeSesi"]:checked')?.value || 'all';
  const sessions = Array.from(document.querySelectorAll('input[name="izinSessCheck"]:checked')).map(c => c.value);
  const noIzin = (document.getElementById('izinNoSurat').value || '').trim();
  const pemberiIzin = (document.getElementById('izinPemberi').value || '').trim();
  const alasan = (document.getElementById('izinAlasan').value || '').trim();
  const rawNom = Number(document.getElementById('izinNominalTagihan')?.value);
  const defNom = typeof getDefaultIzinNominal === 'function' ? getDefaultIzinNominal() : 1000;
  const nominalTagihan = Number.isFinite(rawNom) && rawNom >= 0 ? Math.round(rawNom) : defNom;
  const rawSantriWa = (document.getElementById('izinSantriWa')?.value || '').trim();
  const normSantriWa = rawSantriWa ? normalizeWaNumber(rawSantriWa) : '';

  if (rawSantriWa && !normSantriWa) {
    showToast('Format nomor WA santri tidak valid (gunakan 08xx atau kode negara seperti +62 / +1).', '⚠️');
    return;
  }

  if (!pin) {
    showToast('Silakan pilih santri terlebih dahulu.', '⚠️');
    const input = document.getElementById('izinSantriSearch');
    if (input) {
      input.focus();
      renderIzinSantriSuggestions(true);
    }
    return;
  }
  if (!tglMulai || !tglSelesai || tglSelesai < tglMulai) {
    showToast('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.', '⚠️');
    return;
  }
  const izinDays = calcIzinDurationDays(tglMulai, tglSelesai);
  if (izinDays > MAX_IZIN_DAYS) {
    showToast(`Maksimal ${MAX_IZIN_DAYS} hari per surat izin.`, '⚠️');
    return;
  }
  if (modeSesi !== 'custom' && tglMulai === tglSelesai && (IZIN_SESSION_ORDER[startSesi] || 0) > (IZIN_SESSION_ORDER[endSesi] || 0)) {
    showToast('Sesi selesai tidak boleh lebih awal dari sesi mulai pada hari yang sama.', '⚠️');
    return;
  }
  if (modeSesi === 'custom' && sessions.length === 0) {
    showToast('Pilih minimal 1 sesi absensi atau gunakan Rentang Sesi / Penuh.', '⚠️');
    return;
  }
  if (!pemberiIzin) {
    showToast('Masukkan nama pemberi izin (ACC).', '⚠️');
    return;
  }
  if (!alasan) {
    showToast('Masukkan keterangan / alasan izin.', '⚠️');
    return;
  }

  const santriObj = getActiveNonBoyongSantri().find(s => s.pin === pin) || {};
  const isExemptAsrama = santriObj.isExemptAsrama !== undefined ? santriObj.isExemptAsrama : isSantriExemptAsrama(pin);
  const freezeDate = getEffectiveFreezeDate();
  const built = PPNUStorageAdapter.buildIzinSessionKeys({
    pin,
    startDateISO: tglMulai,
    endDateISO: tglSelesai,
    modeSesi,
    startSesi,
    endSesi,
    sessions,
    isExemptAsrama,
    isPutri: isPutriSantriPin(pin),
    frozenUntilDate: freezeDate,
  });

  if (!built.keys || built.keys.length === 0) {
    alert(`Ditolak: Semua tanggal yang dipilih berada pada arsip terkunci (<= ${freezeDate}) atau tidak ada sesi aktif.`);
    return;
  }

  const izinId = editId || `izin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const existing = editId && suratIzinMap ? suratIzinMap[editId] : null;
  const existingFrozenKeys = (existing && Array.isArray(existing.keys))
    ? existing.keys.filter(k => {
        const dISO = String(k || '').split('__')[1];
        return Boolean(dISO && PPNUStorageAdapter.isDateFrozen(dISO));
      })
    : [];
  if (existing && existingFrozenKeys.length > 0 && pin !== String(existing.pin || '').toUpperCase().trim()) {
    alert('Ditolak: Santri pada surat izin yang sebagian tanggalnya berada di arsip terkunci tidak dapat diganti. Buat surat baru atau ubah tanggal aktifnya saja.');
    return;
  }
  const root = PPNUConfig.ROOT_PATH;
  const nowIso = new Date().toISOString();
  const effectiveTglMulai = (existingFrozenKeys.length > 0 && existing && existing.tglMulai && existing.tglMulai < tglMulai)
    ? existing.tglMulai
    : tglMulai;
  const mergedKeys = Array.from(new Set([...existingFrozenKeys, ...built.keys]));
  const effectiveTotalDays = calcIzinDurationDays(effectiveTglMulai, tglSelesai) || built.totalDays;
  const existingStatus = existing
    ? (typeof getEffectiveIzinPaymentStatus === 'function' ? getEffectiveIzinPaymentStatus(existing) : 'paid_valid')
    : 'pending_payment';
  const isValidRecord = existingStatus === 'paid_valid';
  const route = typeof resolveSantriIzinRoute === 'function' ? resolveSantriIzinRoute({ pin, santriObj }) : { izinScope: 'asrama' };
  const effectiveIzinScope = (isValidRecord && existing && existing.izinScope) ? existing.izinScope : route.izinScope;
  const approvalMeta = typeof buildInitialIzinApprovalMeta === 'function'
    ? buildInitialIzinApprovalMeta({ totalDays: effectiveTotalDays, pin, izinScope: effectiveIzinScope, existing, isValidRecord })
    : { paymentStatus: existingStatus };

  const record = {
    ...(existing && typeof existing === 'object' ? existing : {}),
    id: izinId,
    pin,
    nama: santriObj.nama || (existing && existing.nama) || pin,
    kelas: santriObj.kelas || (existing && existing.kelas) || '-',
    kamar: santriObj.kamar || (existing && existing.kamar) || '-',
    izinScope: effectiveIzinScope,
    kategori,
    tglMulai: effectiveTglMulai,
    tglSelesai,
    totalDays: effectiveTotalDays,
    modeSesi,
    startSesi: modeSesi === 'custom' ? '' : startSesi,
    endSesi: modeSesi === 'custom' ? '' : endSesi,
    sessions: modeSesi === 'custom' ? sessions : [],
    noIzin,
    pemberiIzin,
    alasan,
    nominalTagihan,
    ...approvalMeta,
    keys: mergedKeys,
    createdAt: (existing && existing.createdAt) || nowIso,
    updatedAt: nowIso,
  };

  let updates = {};
  // Hanya tulis ke permissionDetailsMap / matrix jika izin sudah SAH (edit izin valid).
  // Izin baru (pending_payment) wajib menunggu ACC Lunas terlebih dahulu.
  if (isValidRecord && typeof buildIzinPermissionSyncUpdates === 'function') {
    const syncRes = buildIzinPermissionSyncUpdates({
      izinId,
      record,
      keys: built.keys,
      existingKeys: existing && existing.keys,
      existingWasValid: true,
    });
    if (syncRes.cancelled) return;
    updates = { ...syncRes.updates };
  }

  if (normSantriWa) {
    const existingContact = (typeof santriContactsMap !== 'undefined' && santriContactsMap && santriContactsMap[pin]) || {};
    updates[`${root}/santriContacts/${pin}`] = {
      pin,
      nama: record.nama,
      wa: normSantriWa,
      waWali: existingContact.waWali || '',
      updatedAt: nowIso,
    };
  }

  updates[`${root}/suratIzinList/${izinId}`] = record;
  updates[`${root}/meta/lastUpdated`] = nowIso;

  const btn = document.getElementById('btnSimpanIzin');
  if (btn) {
    btn.disabled = true;
    btn.innerText = 'Menyimpan...';
  }

  (window.PPNUShared ? PPNUShared.safeCloudUpdate(db, updates, { actionLabel: 'menyimpan surat izin' }) : db.ref().update(updates))
    .then(() => {
      suratIzinMap[izinId] = record;
      try { sessionStorage.setItem('ppnu_cached_suratIzinList', JSON.stringify(suratIzinMap)); } catch (err) {}
      if (normSantriWa && typeof santriContactsMap !== 'undefined') {
        santriContactsMap[pin] = updates[`${root}/santriContacts/${pin}`];
        try { sessionStorage.setItem('ppnu_cached_santriContacts', JSON.stringify(santriContactsMap)); } catch (err) {}
        if (typeof updateSantriContactsBadge === 'function') updateSantriContactsBadge();
      }
      closeModalIzin();
      populateIzinMonthOptions();
      populatePemberiIzinDatalist();
      schedulePengurusRender();
      const skipInfo = built.skippedFrozenDates.length > 0 ? ` (${built.skippedFrozenDates.length} tgl freeze dilewati)` : '';
      if (!existing && record.paymentStatus === 'awaiting_approval') {
        showToast(`Izin ${record.nama} (${record.totalDays} hr) tercatat — Menunggu ACC Lurah${skipInfo}`, '🏛️');
      } else if (!existing && record.izinScope === 'putri') {
        showToast(`Izin Putri ${record.nama} tercatat (Menunggu ACC di Portal, tanpa Bot WA)${skipInfo}`, '⏳');
      } else if (!existing && record.izinScope === 'mdnu') {
        showToast(`Izin MDNU ${record.nama} tercatat (Menunggu Pembayaran)${skipInfo}`, '⏳');
      } else if (!existing) {
        showToast(`Izin ${record.nama} tercatat (Menunggu Pembayaran)${skipInfo}`, '⏳');
      } else {
        showToast(`Perubahan izin ${record.nama} tersimpan${skipInfo}`, '✅');
      }
    })
    .catch(err => {
      console.error('Gagal simpan surat izin:', err);
      showToast((err && err.message) ? err.message : 'Gagal menyimpan surat izin ke Cloud', '❌');
    })
    .finally(() => {
      if (btn) {
        btn.innerText = editId ? 'Simpan Perubahan' : 'Simpan (Menunggu Bayar)';
      }
      updateIzinSubmitState();
    });
}
