/**
 * pengurus-cuti.js - Pencatatan Izin Cuti Santri (Tanpa Ubah Status Induk, Tanpa Cetak/Approval)
 */
let cutiQuickFilter = 'all'; // 'all' | 'active' | 'upcoming' | 'ended'
let isSavingCuti = false;

const CUTI_LEGACY_ID = '__legacy__';
const CUTI_ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

function getCutiTodayISO() {
  return (window.PPNURules && window.PPNURules.getWIBTime)
    ? window.PPNURules.getWIBTime().dateISO
    : new Date().toISOString().slice(0, 10);
}

function getCutiFreezeDate() {
  return typeof getEffectiveFreezeDate === 'function' ? getEffectiveFreezeDate() : '2026-11-30';
}

function formatCutiDate(dateISO) {
  return (dateISO && typeof formatDateIndoShort === 'function') ? formatDateIndoShort(dateISO) : (dateISO || '-');
}

function getSantriLookupByPin(pin) {
  const cleanPin = String(pin || '').toUpperCase().trim();
  const active = (typeof getActiveNonBoyongSantri === 'function' ? getActiveNonBoyongSantri() : [])
    .find(s => s.pin === cleanPin);
  if (active) return { ...active, isBoyong: false };
  const raw = (rawSantriList || []).find(s => String(s?.pin || '').toUpperCase().trim() === cleanPin);
  const asrSt = String((statusAsramaMap && statusAsramaMap[cleanPin]) || raw?.status || 'mukim').toLowerCase().trim();
  const mdnSt = String((statusMDNUMap && statusMDNUMap[cleanPin]) || '').toLowerCase().trim();
  return {
    pin: cleanPin,
    nama: (raw && (raw.nama || raw.name)) || cleanPin,
    kelas: (raw && raw.kelas) || (window.PPNUSantriStore ? PPNUSantriStore.extractClassFromPin(cleanPin) : '-'),
    kamar: (raw && raw.kamar) || '-',
    isPutri: typeof isPutriSantriPin === 'function' ? isPutriSantriPin(cleanPin) : false,
    isExemptAsrama: typeof isSantriExemptAsrama === 'function' ? isSantriExemptAsrama(cleanPin, raw) : false,
    isBoyong: Boolean(raw && (asrSt === 'boyong' || mdnSt === 'boyong' || String(raw.status || '').toLowerCase().trim() === 'boyong')),
  };
}

function getCutiEntryState(mulai, selesai, todayISO) {
  const m = CUTI_ISO_RE.test(String(mulai || '')) ? String(mulai) : '';
  const s = CUTI_ISO_RE.test(String(selesai || '')) ? String(selesai) : '';
  if (m && todayISO < m) return 'upcoming';
  if (s && todayISO > s) return 'ended';
  return 'active';
}

function getAllCutiRecords() {
  const todayISO = getCutiTodayISO();
  const out = [];
  Object.entries(cutiSantriMap || {}).forEach(([rawPin, node]) => {
    if (!node || typeof node !== 'object') return;
    const pin = String(rawPin || '').toUpperCase().trim();
    if (!pin) return;
    const santri = getSantriLookupByPin(pin);

    const pushEntry = (id, entry, isLegacy) => {
      if (!entry || typeof entry !== 'object' || entry.deleted) return;
      const mulai = String(entry.mulai || '').trim();
      const selesai = String(entry.selesai || '').trim();
      if (!CUTI_ISO_RE.test(mulai) && !CUTI_ISO_RE.test(selesai) && !entry.alasan) return;
      const state = getCutiEntryState(mulai, selesai, todayISO);
      const durasi = (CUTI_ISO_RE.test(mulai) && CUTI_ISO_RE.test(selesai) && selesai >= mulai && typeof calcIzinDurationDays === 'function')
        ? calcIzinDurationDays(mulai, selesai) : 0;
      out.push({
        pin, id, isLegacy, santri, mulai, selesai, state, durasi,
        alasan: String(entry.alasan || '').trim(),
        scope: String(entry.scope || 'both').toLowerCase().trim(),
        createdBy: String(entry.createdBy || (isLegacy ? 'Admin' : 'Pos Keamanan Pondok')).trim(),
        createdAt: String(entry.createdAt || '').trim(),
        updatedAt: String(entry.updatedAt || '').trim(),
      });
    };

    if (typeof node.mulai === 'string' || typeof node.selesai === 'string') {
      pushEntry(CUTI_LEGACY_ID, node, true);
    }
    Object.entries(node).forEach(([k, v]) => {
      if (v && typeof v === 'object' && !Array.isArray(v)) pushEntry(k, v, false);
    });
  });

  const order = { active: 0, upcoming: 1, ended: 2 };
  out.sort((a, b) => (order[a.state] - order[b.state])
    || (b.mulai || '').localeCompare(a.mulai || '')
    || (a.santri.nama || a.pin).localeCompare(b.santri.nama || b.pin, 'id'));
  return out;
}

function formatCutiScopeBadge(scope, santri) {
  if (scope === 'asrama') return 'Asrama Saja';
  if (scope === 'mdnu') return 'MDNU Saja';
  return (santri && santri.isExemptAsrama) ? 'MDNU (Asrama sudah bebas)' : 'Asrama & MDNU';
}

function updateCutiBadgeCount() {
  const badge = document.getElementById('badgeCutiAktifCount');
  if (!badge) return;
  const count = getAllCutiRecords().filter(r => r.state === 'active' && !r.santri.isBoyong).length;
  badge.textContent = String(count);
  badge.classList.toggle('hidden', count === 0);
}

function setCutiQuickFilter(filterKey) {
  cutiQuickFilter = filterKey || 'all';
  const base = 'text-left p-3 rounded-2xl shadow-sm transition active:scale-[0.98]';
  const cfg = {
    all: ['btnCutiFilterAll', 'border-2 border-slate-900 bg-slate-900 text-white', 'border border-slate-200 bg-white text-slate-900 hover:bg-slate-50'],
    active: ['btnCutiFilterActive', 'border-2 border-emerald-800 bg-emerald-800 text-white', 'border border-emerald-200 bg-emerald-50 text-emerald-950 hover:bg-emerald-100/70'],
    upcoming: ['btnCutiFilterUpcoming', 'border-2 border-amber-700 bg-amber-700 text-white', 'border border-amber-200 bg-amber-50 text-amber-950 hover:bg-amber-100/70'],
    ended: ['btnCutiFilterEnded', 'border-2 border-slate-700 bg-slate-700 text-white', 'border border-slate-200 bg-slate-100 text-slate-800 hover:bg-slate-200/70'],
  };
  Object.entries(cfg).forEach(([key, [id, onCls, offCls]]) => {
    const el = document.getElementById(id);
    if (el) el.className = `${base} ${key === cutiQuickFilter ? onCls : offCls}`;
  });
  renderCutiList();
}

function renderCutiList() {
  const container = document.getElementById('cutiListContainer');
  if (!container) return;

  const all = getAllCutiRecords();
  const counts = { all: all.length, active: 0, upcoming: 0, ended: 0 };
  all.forEach(r => { if (counts[r.state] !== undefined) counts[r.state]++; });
  [['statCutiAll', counts.all], ['statCutiActive', counts.active], ['statCutiUpcoming', counts.upcoming], ['statCutiEnded', counts.ended]]
    .forEach(([id, v]) => { const el = document.getElementById(id); if (el) el.textContent = String(v); });

  const q = (document.getElementById('inputCutiSearch')?.value || '').toLowerCase().trim();
  const filtered = all.filter(r => {
    if (cutiQuickFilter !== 'all' && r.state !== cutiQuickFilter) return false;
    if (!q) return true;
    return `${r.pin} ${r.santri.nama} ${r.santri.kelas} ${r.santri.kamar} ${r.alasan} ${r.createdBy}`.toLowerCase().includes(q);
  });

  if (filtered.length === 0) {
    const msg = counts.all === 0
      ? 'Belum ada santri yang dicatat izin cuti. Klik "+ Input Izin Cuti" untuk menambahkan.'
      : 'Tidak ada data cuti yang cocok dengan filter atau pencarian saat ini.';
    container.innerHTML = `<div class="col-span-full p-6 text-center bg-white rounded-2xl border border-slate-200 text-xs text-slate-500">${escapeHtml(msg)}</div>`;
    return;
  }

  const frozenDate = getCutiFreezeDate();
  const todayISO = getCutiTodayISO();
  const stateUI = {
    active: ['border-emerald-200', '<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300">CUTI AKTIF</span>'],
    upcoming: ['border-amber-200', '<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">AKAN DATANG</span>'],
    ended: ['border-slate-200', '<span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-300">RIWAYAT SELESAI</span>'],
  };

  container.innerHTML = filtered.map(r => {
    const [cardBorder, stateBadge] = stateUI[r.state] || stateUI.active;
    const isFrozenEntry = Boolean(r.mulai && r.mulai <= frozenDate);
    const metaSantri = typeof formatSantriMetaCompact === 'function' ? formatSantriMetaCompact(r.santri) : r.santri.kelas;
    const mulaiFmt = r.mulai ? formatCutiDate(r.mulai) : 'Tanpa batas awal';
    const selesaiFmt = r.selesai ? formatCutiDate(r.selesai) : 'Sampai diakhiri manual';
    const durLabel = r.durasi > 0 ? ` (${r.durasi} hari)` : (r.selesai ? '' : ' • Terbuka');
    const aktifKembali = (r.selesai && typeof addDaysISO === 'function') ? formatCutiDate(addDaysISO(r.selesai, 1)) : '';
    const canEndToday = (r.state === 'active' && (!r.selesai || r.selesai > todayISO) && (!r.mulai || todayISO >= r.mulai));

    return `
      <article class="bg-white rounded-2xl border ${cardBorder} p-3.5 shadow-2xs flex flex-col justify-between gap-2.5">
        <div class="space-y-2">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-[10px] font-mono font-extrabold px-1.5 py-0.5 rounded bg-slate-900 text-white">${escapeHtml(r.pin)}</span>
                ${stateBadge}
                ${r.santri.isBoyong ? '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">Boyong</span>' : ''}
              </div>
              <h3 class="text-sm font-extrabold text-slate-900 mt-1 leading-snug truncate">${escapeHtml(r.santri.nama)}</h3>
              <div class="text-[11px] text-slate-600 font-medium">${escapeHtml(metaSantri)}</div>
            </div>
            <span class="text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 shrink-0">${escapeHtml(formatCutiScopeBadge(r.scope, r.santri))}</span>
          </div>

          <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1 text-[11px]">
            <div class="font-bold text-slate-900">${escapeHtml(mulaiFmt)} &rarr; ${escapeHtml(selesaiFmt)}<span class="font-mono text-slate-600">${escapeHtml(durLabel)}</span></div>
            ${r.selesai
              ? `<div class="text-[10.5px] text-slate-600">${r.state === 'ended' ? 'Sudah aktif kembali sejak' : 'Otomatis aktif kembali pada'} <span class="font-bold text-slate-800">${escapeHtml(aktifKembali)}</span></div>`
              : `<div class="text-[10.5px] text-amber-900 font-medium">${r.state === 'upcoming' ? 'Belum ada tanggal selesai &mdash; bisa diakhiri manual setelah masa cuti dimulai.' : 'Belum ada tanggal selesai &mdash; klik <b>Akhiri Cuti Hari Ini</b> saat santri kembali aktif.'}</div>`
            }
          </div>

          ${r.alasan ? `<p class="text-xs text-slate-700 leading-relaxed"><span class="font-bold text-slate-900">Alasan:</span> ${escapeHtml(r.alasan)}</p>` : ''}
          <div class="text-[10.5px] text-slate-500 flex items-center justify-between gap-2 flex-wrap">
            <span>Dicatat oleh: <b class="text-slate-700">${escapeHtml(r.createdBy)}</b></span>
            ${isFrozenEntry ? `<span class="font-mono text-amber-800">Arsip &le; ${escapeHtml(frozenDate)}</span>` : ''}
          </div>
        </div>

        <div class="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
          ${canEndToday ? `<button type="button" onclick="handleAkhiriCuti('${escapeJs(r.pin)}', '${escapeJs(r.id)}')" class="min-h-[40px] flex-1 px-3 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white text-xs font-bold transition active:scale-[0.98]">Akhiri Cuti Hari Ini</button>` : ''}
          <button type="button" onclick="openModalCuti('${escapeJs(r.pin)}', '${escapeJs(r.id)}')" class="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition">Edit</button>
          ${!isFrozenEntry ? `<button type="button" onclick="handleHapusCuti('${escapeJs(r.pin)}', '${escapeJs(r.id)}')" class="min-h-[40px] px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-xs font-bold transition">Hapus</button>` : ''}
        </div>
      </article>
    `;
  }).join('');
}

function renderCutiSantriSuggestions(forceShow = false) {
  const box = document.getElementById('cutiSantriSuggestionList');
  const input = document.getElementById('cutiSantriSearch');
  if (!box || !input) return;

  const q = (input.value || '').toLowerCase().trim();
  const all = typeof getActiveNonBoyongSantri === 'function' ? getActiveNonBoyongSantri() : [];
  const matches = q
    ? all.filter(s => `${s.nama} ${s.pin} ${s.kelas} ${s.kamar}`.toLowerCase().includes(q))
    : all;

  if (!forceShow && box.classList.contains('hidden')) return;
  if (matches.length === 0) {
    box.innerHTML = `<div class="p-3 text-center text-[11px] text-slate-500">Santri tidak ditemukan untuk "${escapeHtml(q)}"</div>`;
    box.classList.remove('hidden');
    return;
  }

  let html = matches.slice(0, 25).map(s => {
    const meta = typeof formatSantriMetaCompact === 'function' ? formatSantriMetaCompact(s) : s.kelas;
    return `
      <button type="button" onclick="selectCutiSantri('${escapeJs(s.pin)}')" class="w-full text-left px-3 py-2.5 hover:bg-emerald-50 active:bg-emerald-100 transition flex items-center justify-between gap-2">
        <div class="min-w-0 flex-1">
          <div class="text-xs font-bold text-slate-900 truncate">${escapeHtml(s.nama)}</div>
          <div class="text-[10.5px] text-slate-500 truncate">${escapeHtml(meta)}</div>
        </div>
        <span class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 shrink-0">${escapeHtml(s.pin)}</span>
      </button>`;
  }).join('');
  if (matches.length > 25) {
    html += `<div class="px-3 py-1.5 text-[10px] text-slate-500 bg-slate-50 text-center">Menampilkan 25 dari ${matches.length} santri &mdash; ketik nama/PIN lebih spesifik</div>`;
  }
  box.innerHTML = html;
  box.classList.remove('hidden');
}

function selectCutiSantri(pin, fallbackItem = null) {
  const cleanPin = String(pin || '').toUpperCase().trim();
  if (!cleanPin) { clearCutiSantriSelection(false); return; }

  const info = fallbackItem || getSantriLookupByPin(cleanPin);
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setVal('cutiSantriPin', cleanPin);
  setTxt('cutiSelectedPinBadge', cleanPin);
  setTxt('cutiSelectedNama', info.nama || cleanPin);
  setTxt('cutiSelectedMeta', typeof formatSantriMetaCompact === 'function' ? formatSantriMetaCompact(info) : info.kelas);

  document.getElementById('cutiSantriSelectedBox')?.classList.remove('hidden');
  document.getElementById('cutiSantriPickerWrap')?.classList.add('hidden');
  document.getElementById('cutiSantriSuggestionList')?.classList.add('hidden');
  document.getElementById('cutiLajuHint')?.classList.toggle('hidden', !info.isExemptAsrama);

  updateCutiDatePreview();
  updateCutiSubmitState();
}

function clearCutiSantriSelection(focusInput = false) {
  if ((document.getElementById('cutiEditId')?.value || '').trim()) return;
  const input = document.getElementById('cutiSantriSearch');
  const pinEl = document.getElementById('cutiSantriPin');
  if (pinEl) pinEl.value = '';
  if (input) input.value = '';
  document.getElementById('cutiSantriSelectedBox')?.classList.add('hidden');
  document.getElementById('cutiSantriPickerWrap')?.classList.remove('hidden');
  document.getElementById('cutiSantriSuggestionList')?.classList.add('hidden');
  document.getElementById('cutiLajuHint')?.classList.add('hidden');
  updateCutiDatePreview();
  updateCutiSubmitState();
  if (focusInput && input) {
    setTimeout(() => { input.focus(); renderCutiSantriSuggestions(true); }, 20);
  }
}

function setCutiDurationPreset(days) {
  const mulaiEl = document.getElementById('cutiTglMulai');
  const selesaiEl = document.getElementById('cutiTglSelesai');
  if (!mulaiEl || !selesaiEl) return;
  if (!days || days <= 0) {
    selesaiEl.value = '';
  } else {
    const start = CUTI_ISO_RE.test(mulaiEl.value) ? mulaiEl.value : getCutiTodayISO();
    if (!mulaiEl.value) mulaiEl.value = start;
    if (typeof addDaysISO === 'function') selesaiEl.value = addDaysISO(start, days - 1);
  }
  updateCutiDatePreview();
  updateCutiSubmitState();
}

function findOverlappingCutiRecord(pin, mulai, selesai, excludeId = '') {
  if (!pin || !CUTI_ISO_RE.test(mulai)) return null;
  const endA = CUTI_ISO_RE.test(selesai) ? selesai : '9999-12-31';
  return getAllCutiRecords().find(r => {
    if (r.pin !== pin || r.id === excludeId) return false;
    const startB = CUTI_ISO_RE.test(r.mulai) ? r.mulai : '0000-01-01';
    const endB = CUTI_ISO_RE.test(r.selesai) ? r.selesai : '9999-12-31';
    return mulai <= endB && startB <= endA;
  }) || null;
}

function readCutiFormState() {
  const mulaiEl = document.getElementById('cutiTglMulai');
  const editId = (document.getElementById('cutiEditId')?.value || '').trim();
  const isLegacy = (document.getElementById('cutiEditIsLegacy')?.value || '') === '1';
  const pin = String(document.getElementById('cutiSantriPin')?.value || '').toUpperCase().trim();
  const mulai = (mulaiEl?.value || '').trim();
  const selesai = (document.getElementById('cutiTglSelesai')?.value || '').trim();
  const scope = (document.getElementById('cutiScope')?.value || 'both').trim();
  const alasan = (document.getElementById('cutiAlasan')?.value || '').trim();
  const petugas = (document.getElementById('cutiPetugas')?.value || '').trim();
  const frozenDate = getCutiFreezeDate();
  const isLockedStart = Boolean(editId && mulaiEl?.disabled);

  let dateError = '';
  if (!CUTI_ISO_RE.test(mulai)) {
    dateError = 'Pilih tanggal mulai cuti untuk melihat ringkasan masa aktif.';
  } else if (!isLockedStart && mulai <= frozenDate) {
    dateError = `Tanggal mulai (${mulai}) menyentuh arsip terkunci <= ${frozenDate}. Pilih tanggal setelah ${frozenDate}.`;
  } else if (selesai) {
    if (!CUTI_ISO_RE.test(selesai) || selesai < mulai) {
      dateError = 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.';
    } else if (selesai <= frozenDate) {
      dateError = `Tanggal selesai tidak boleh berada di arsip terkunci <= ${frozenDate}.`;
    }
  }
  const valid = Boolean(pin && alasan && petugas && !dateError);
  return { editId, isLegacy, pin, mulai, selesai, scope, alasan, petugas, frozenDate, isLockedStart, dateError, valid };
}

function updateCutiDatePreview() {
  const box = document.getElementById('cutiDatePreviewBox');
  const overlapBox = document.getElementById('cutiOverlapHint');
  if (!box) return;

  const st = readCutiFormState();
  if (st.dateError) {
    const isEmpty = !CUTI_ISO_RE.test(st.mulai);
    box.className = isEmpty
      ? 'text-[11px] font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-2.5 py-2 rounded-xl'
      : 'text-[11px] font-bold text-rose-800 bg-rose-50 border border-rose-200 px-2.5 py-2 rounded-xl';
    box.textContent = st.dateError;
    if (overlapBox) overlapBox.classList.add('hidden');
    return;
  }

  if (st.selesai) {
    const days = typeof calcIzinDurationDays === 'function' ? calcIzinDurationDays(st.mulai, st.selesai) : 1;
    const nextFmt = typeof addDaysISO === 'function' ? formatCutiDate(addDaysISO(st.selesai, 1)) : '';
    box.className = 'text-[11px] font-semibold text-emerald-950 bg-emerald-50 border border-emerald-200 px-2.5 py-2 rounded-xl';
    box.innerHTML = `Cuti selama <b>${days} hari</b> (${escapeHtml(formatCutiDate(st.mulai))} s.d. ${escapeHtml(formatCutiDate(st.selesai))}). Otomatis aktif wajib absen kembali pada <b>${escapeHtml(nextFmt)}</b>.`;
  } else {
    box.className = 'text-[11px] font-semibold text-amber-950 bg-amber-50 border border-amber-200 px-2.5 py-2 rounded-xl';
    box.innerHTML = `Cuti berlaku mulai <b>${escapeHtml(formatCutiDate(st.mulai))}</b> tanpa batas akhir. Absensi berstatus <b>LIBUR</b> sampai pengurus klik <b>Akhiri Cuti</b>.`;
  }

  if (overlapBox) {
    const conflict = findOverlappingCutiRecord(st.pin, st.mulai, st.selesai, st.editId);
    if (conflict) {
      overlapBox.textContent = `Perhatian: santri ini sudah memiliki catatan cuti lain pada ${conflict.mulai || '-'} s.d. ${conflict.selesai || 'terbuka'}. Periksa agar tidak dobel.`;
      overlapBox.classList.remove('hidden');
    } else {
      overlapBox.classList.add('hidden');
    }
  }
}

function updateCutiSubmitState() {
  const btn = document.getElementById('btnSimpanCuti');
  if (!btn) return;
  const ok = readCutiFormState().valid && !isSavingCuti;
  btn.disabled = !ok;
  btn.className = ok
    ? 'min-h-[44px] flex-1 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition active:scale-[0.99]'
    : 'min-h-[44px] flex-1 py-2.5 rounded-xl bg-slate-300 text-slate-500 cursor-not-allowed font-bold text-xs transition';
}

function openModalCuti(pin = '', cutiId = '') {
  const modal = document.getElementById('modalCutiSantri');
  if (!modal) return;
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };

  const todayISO = getCutiTodayISO();
  const frozenDate = getCutiFreezeDate();
  const cleanPin = String(pin || '').toUpperCase().trim();
  const existing = (cleanPin && cutiId)
    ? getAllCutiRecords().find(r => r.pin === cleanPin && r.id === cutiId)
    : null;
  const mulaiEl = document.getElementById('cutiTglMulai');

  if (existing) {
    setVal('cutiEditId', existing.id);
    setVal('cutiEditIsLegacy', existing.isLegacy ? '1' : '');
    setTxt('modalCutiBadge', 'EDIT IZIN CUTI');
    setTxt('modalCutiTitle', 'Perbarui Masa Cuti Santri');
    document.getElementById('btnCutiGantiSantri')?.classList.add('hidden');
    selectCutiSantri(existing.pin, existing.santri);
    if (mulaiEl) {
      mulaiEl.value = existing.mulai || todayISO;
      mulaiEl.disabled = Boolean(existing.mulai && existing.mulai <= frozenDate);
    }
    setVal('cutiTglSelesai', existing.selesai || '');
    setVal('cutiScope', ['both', 'asrama', 'mdnu'].includes(existing.scope) ? existing.scope : 'both');
    setVal('cutiAlasan', existing.alasan || '');
    setVal('cutiPetugas', existing.createdBy || 'Pos Keamanan Pondok');
  } else {
    setVal('cutiEditId', '');
    setVal('cutiEditIsLegacy', '');
    setTxt('modalCutiBadge', 'IZIN CUTI BARU');
    setTxt('modalCutiTitle', 'Input Izin Cuti Santri');
    document.getElementById('btnCutiGantiSantri')?.classList.remove('hidden');
    clearCutiSantriSelection(false);
    if (cleanPin) selectCutiSantri(cleanPin);
    if (mulaiEl) {
      mulaiEl.disabled = false;
      mulaiEl.value = todayISO > frozenDate ? todayISO : (typeof addDaysISO === 'function' ? addDaysISO(frozenDate, 1) : todayISO);
    }
    setVal('cutiTglSelesai', '');
    setVal('cutiScope', 'both');
    setVal('cutiAlasan', '');
    setVal('cutiPetugas', 'Pos Keamanan Pondok');
  }

  updateCutiDatePreview();
  updateCutiSubmitState();
  modal.classList.remove('hidden');
  if (!existing && !cleanPin) {
    setTimeout(() => document.getElementById('cutiSantriSearch')?.focus(), 60);
  }
}

function closeModalCuti() {
  document.getElementById('modalCutiSantri')?.classList.add('hidden');
}

async function handleSimpanCuti(e) {
  if (e) e.preventDefault();
  if (isSavingCuti) return;
  if (!db) { showToast('Koneksi database belum siap.', '⚠️'); return; }

  const st = readCutiFormState();
  if (!st.valid) {
    showToast(st.dateError || 'Lengkapi santri, tanggal mulai, petugas, dan alasan cuti.', '⚠️');
    return;
  }

  const nowIso = new Date().toISOString();
  const root = PPNUConfig.ROOT_PATH;
  const targetId = (st.editId && !st.isLegacy)
    ? st.editId
    : `cuti_${st.mulai.replace(/-/g, '')}_${Date.now().toString(36).slice(-4)}`;
  const existingRec = st.editId ? getAllCutiRecords().find(r => r.pin === st.pin && r.id === st.editId) : null;

  const updates = {};
  updates[`${root}/cutiSantri/${st.pin}/${targetId}`] = {
    mulai: st.mulai,
    selesai: st.selesai || '',
    alasan: st.alasan,
    scope: ['both', 'asrama', 'mdnu'].includes(st.scope) ? st.scope : 'both',
    createdBy: st.petugas,
    createdAt: (existingRec && existingRec.createdAt) || nowIso,
    updatedAt: nowIso,
  };
  if (st.isLegacy) {
    ['mulai', 'selesai', 'alasan', 'scope'].forEach(f => { updates[`${root}/cutiSantri/${st.pin}/${f}`] = null; });
  }

  isSavingCuti = true;
  updateCutiSubmitState();
  try {
    await (window.PPNUShared ? PPNUShared.safeCloudUpdate(db, updates, { actionLabel: 'menyimpan data cuti' }) : db.ref().update(updates));
    closeModalCuti();
    showToast(st.editId ? 'Masa cuti santri diperbarui.' : 'Izin cuti santri tersimpan (status induk tetap utuh).', '✅');
  } catch (err) {
    console.error('Gagal menyimpan cuti:', err);
    showToast('Gagal menyimpan cuti: ' + (err && err.message ? err.message : 'kesalahan koneksi'), '❌');
  } finally {
    isSavingCuti = false;
    updateCutiSubmitState();
  }
}

async function handleAkhiriCuti(pin, cutiId) {
  if (!db) { showToast('Koneksi database belum siap.', '⚠️'); return; }
  const cleanPin = String(pin || '').toUpperCase().trim();
  const rec = getAllCutiRecords().find(r => r.pin === cleanPin && r.id === cutiId);
  if (!rec) return;

  const todayISO = getCutiTodayISO();
  const frozenDate = getCutiFreezeDate();
  if (todayISO <= frozenDate) { showToast(`Tanggal hari ini masih dalam arsip terkunci (${frozenDate}).`, '🔒'); return; }
  if (rec.mulai && todayISO < rec.mulai) { showToast('Cuti ini belum dimulai. Gunakan Edit atau Hapus.', 'ℹ️'); return; }

  const besokISO = typeof addDaysISO === 'function' ? addDaysISO(todayISO, 1) : '';
  const ok = confirm(
    `Akhiri cuti ${rec.santri.nama} (${cleanPin}) per hari ini (${todayISO})?\n\n` +
    `Mulai besok (${besokISO || 'hari berikutnya'}) santri otomatis wajib absen kembali. ` +
    `Riwayat cuti sebelumnya tetap aman sebagai LIBUR (tidak menjadi Alpha).`
  );
  if (!ok) return;

  const root = PPNUConfig.ROOT_PATH;
  const updates = {};
  if (rec.isLegacy) {
    updates[`${root}/cutiSantri/${cleanPin}/selesai`] = todayISO;
  } else {
    updates[`${root}/cutiSantri/${cleanPin}/${cutiId}/selesai`] = todayISO;
    updates[`${root}/cutiSantri/${cleanPin}/${cutiId}/updatedAt`] = new Date().toISOString();
  }

  try {
    await (window.PPNUShared ? PPNUShared.safeCloudUpdate(db, updates, { actionLabel: 'menyimpan data cuti' }) : db.ref().update(updates));
    showToast(`Cuti ${rec.santri.nama} diakhiri per ${todayISO}.`, '✅');
  } catch (err) {
    console.error('Gagal mengakhiri cuti:', err);
    showToast('Gagal mengakhiri cuti: ' + (err && err.message ? err.message : 'kesalahan koneksi'), '❌');
  }
}

async function handleHapusCuti(pin, cutiId) {
  if (!db) { showToast('Koneksi database belum siap.', '⚠️'); return; }
  const cleanPin = String(pin || '').toUpperCase().trim();
  const rec = getAllCutiRecords().find(r => r.pin === cleanPin && r.id === cutiId);
  if (!rec) return;

  const frozenDate = getCutiFreezeDate();
  if (rec.mulai && rec.mulai <= frozenDate) {
    showToast(`Catatan cuti menyentuh arsip terkunci <= ${frozenDate} dan tidak boleh dihapus.`, '🔒');
    return;
  }

  const ok = confirm(
    `Hapus catatan cuti ${rec.santri.nama} (${cleanPin}) [${rec.mulai || '-'} s.d. ${rec.selesai || 'terbuka'}]?\n\n` +
    `Gunakan Hapus hanya bila salah input/batal. Tanggal pada rentang tersebut akan dievaluasi ulang seperti hari aktif biasa.\n` +
    `(Jika cuti sudah dijalani dan santri sudah kembali, gunakan "Akhiri Cuti Hari Ini" agar riwayat tidak berubah jadi Alpha.)`
  );
  if (!ok) return;

  const root = PPNUConfig.ROOT_PATH;
  const updates = {};
  if (rec.isLegacy) {
    ['mulai', 'selesai', 'alasan', 'scope'].forEach(f => { updates[`${root}/cutiSantri/${cleanPin}/${f}`] = null; });
  } else {
    updates[`${root}/cutiSantri/${cleanPin}/${cutiId}`] = null;
  }

  try {
    await (window.PPNUShared ? PPNUShared.safeCloudUpdate(db, updates, { actionLabel: 'menyimpan data cuti' }) : db.ref().update(updates));
    showToast(`Catatan cuti ${rec.santri.nama} dihapus.`, '🗑️');
  } catch (err) {
    console.error('Gagal menghapus cuti:', err);
    showToast('Gagal menghapus cuti: ' + (err && err.message ? err.message : 'kesalahan koneksi'), '❌');
  }
}
