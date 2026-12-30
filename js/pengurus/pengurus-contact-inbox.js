/**
 * pengurus-contact-inbox.js - Antrean Verifikasi Kontak Sementara dari Bot WA
 */
const CONTACT_INBOX_CACHE_KEY = 'ppnu_cached_santriContactInbox';

let santriContactInboxMap = {};
let contactInboxView = 'inbox'; // 'inbox' | 'vcf'
let contactInboxFilter = 'pending'; // 'pending' | 'approved' | 'rejected' | 'all'
let contactInboxOverridePinMap = {};
let contactInboxEditingEntryId = '';
let contactInboxBusy = false;

function sanitizeInboxDomId(raw) {
  return String(raw || '').replace(/[^A-Za-z0-9_-]/g, '_');
}

function clearPengurusContactInboxCache() {
  try { sessionStorage.removeItem(CONTACT_INBOX_CACHE_KEY); } catch (_) {}
  try { localStorage.removeItem(CONTACT_INBOX_CACHE_KEY); } catch (_) {}
  santriContactInboxMap = {};
  contactInboxOverridePinMap = {};
  contactInboxEditingEntryId = '';
  updateContactInboxBadge();
}

function loadPengurusContactInboxSessionCache() {
  try {
    if (!Object.keys(santriContactInboxMap || {}).length) {
      const c = sessionStorage.getItem(CONTACT_INBOX_CACHE_KEY);
      if (c) santriContactInboxMap = JSON.parse(c);
    }
  } catch (_) {}
  updateContactInboxBadge();
}

function attachPengurusContactInboxListeners() {
  if (!db || typeof bindPengurusListener !== 'function') return;
  const root = PPNUConfig.ROOT_PATH;
  bindPengurusListener(db.ref(`${root}/santriContactInbox`), snap => {
    santriContactInboxMap = snap.val() || {};
    try { sessionStorage.setItem(CONTACT_INBOX_CACHE_KEY, JSON.stringify(santriContactInboxMap)); } catch (_) {}
    updateContactInboxBadge();
    if (typeof activeTab !== 'undefined' && activeTab === 'kontak') renderContactInboxModal();
  });
}

function updateContactInboxBadge() {
  const pendingCount = Object.values(santriContactInboxMap || {})
    .filter(item => item && (item.status || 'pending') === 'pending').length;

  const badge = document.getElementById('badgeContactInboxCount');
  if (badge) {
    badge.textContent = String(pendingCount);
    if (pendingCount > 0) {
      badge.classList.remove('hidden', 'bg-slate-200', 'text-slate-700');
      badge.classList.add('bg-amber-700', 'text-white');
    } else {
      badge.classList.add('hidden');
    }
  }
  const tabBadge = document.getElementById('badgeModalContactInboxPending');
  if (tabBadge) {
    tabBadge.textContent = String(pendingCount);
    tabBadge.classList.toggle('hidden', pendingCount === 0);
  }
}

function openModalContactInbox(initialView = 'inbox') {
  contactInboxView = initialView === 'vcf' ? 'vcf' : 'inbox';
  contactInboxEditingEntryId = '';
  if (typeof switchTab === 'function') switchTab('kontak');
  if (typeof setPengurusKontakSubTab === 'function') setPengurusKontakSubTab(contactInboxView);
  else renderContactInboxModal();
}

function closeModalContactInbox() {
  contactInboxEditingEntryId = '';
}

function setContactInboxFeedback(msg, isError = false) {
  const el = document.getElementById('contactInboxFeedback');
  if (!el) return;
  if (!msg) {
    el.classList.add('hidden');
    el.textContent = '';
    return;
  }
  el.textContent = msg;
  el.className = isError
    ? 'text-xs font-semibold px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-900'
    : 'text-xs font-semibold px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900';
  el.classList.remove('hidden');
}

function setContactInboxView(view) {
  const next = view === 'vcf' ? 'vcf' : 'inbox';
  contactInboxView = next;
  if (typeof setPengurusKontakSubTab === 'function') {
    setPengurusKontakSubTab(next);
    return;
  }
  setContactInboxFeedback('');
  renderContactInboxModal();
}

function setContactInboxFilter(filter) {
  contactInboxFilter = ['pending', 'approved', 'rejected', 'all'].includes(filter) ? filter : 'pending';
  renderContactInboxList();
}

function toggleInboxPinEditor(entryId) {
  contactInboxEditingEntryId = contactInboxEditingEntryId === entryId ? '' : entryId;
  renderContactInboxList();
  if (contactInboxEditingEntryId) {
    const inp = document.getElementById(`ciPinSearch_${sanitizeInboxDomId(entryId)}`);
    if (inp) inp.focus();
  }
}

function renderInboxPinPickerOptions(entryId) {
  const safeId = sanitizeInboxDomId(entryId);
  const host = document.getElementById(`ciPinSuggest_${safeId}`);
  const inp = document.getElementById(`ciPinSearch_${safeId}`);
  if (!host || !inp) return;

  const q = String(inp.value || '').toLowerCase().trim();
  const list = typeof getActiveNonBoyongSantri === 'function' ? getActiveNonBoyongSantri() : [];
  const matches = q
    ? list.filter(s =>
      s.nama.toLowerCase().includes(q)
      || s.pin.toLowerCase().includes(q)
      || s.kelas.toLowerCase().includes(q)
      || s.kamar.toLowerCase().includes(q))
    : list;

  if (!matches.length) {
    host.innerHTML = '<div class="p-2 text-[11px] text-slate-500 text-center">Santri tidak ditemukan.</div>';
    return;
  }
  const safeEntryJs = escapeJs(entryId);
  host.innerHTML = matches.slice(0, 15).map(s => `
    <button type="button" onclick="changeInboxMatchedPin('${safeEntryJs}', '${escapeJs(s.pin)}')"
      class="w-full min-h-[40px] px-2.5 py-1.5 text-left hover:bg-emerald-50 flex items-center justify-between gap-2 transition">
      <span class="min-w-0 truncate text-xs font-bold text-slate-900">${escapeHtml(s.nama)}</span>
      <span class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-900 text-white shrink-0">${escapeHtml(s.pin)}</span>
    </button>
  `).join('');
}

function changeInboxMatchedPin(entryId, newPin) {
  const cleanPin = String(newPin || '').toUpperCase().trim();
  if (cleanPin) contactInboxOverridePinMap[entryId] = cleanPin;
  else delete contactInboxOverridePinMap[entryId];
  contactInboxEditingEntryId = '';
  renderContactInboxList();
}

function renderContactInboxModal() {
  if (typeof setPengurusKontakSubTab === 'function') {
    setPengurusKontakSubTab(typeof pengurusKontakSubTab === 'string' ? pengurusKontakSubTab : contactInboxView);
    return;
  }
  const btnInbox = document.getElementById('btnTabContactInbox');
  const btnVcf = document.getElementById('btnTabContactVcf');
  const panelInbox = document.getElementById('panelContactInboxTab');
  const panelVcf = document.getElementById('panelContactVcfTab');

  const isInbox = contactInboxView === 'inbox';
  if (btnInbox) {
    btnInbox.className = isInbox
      ? 'flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition'
      : 'flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition';
  }
  if (btnVcf) {
    btnVcf.className = !isInbox
      ? 'flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-emerald-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition'
      : 'flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition';
  }
  if (panelInbox) panelInbox.classList.toggle('hidden', !isInbox);
  if (panelVcf) panelVcf.classList.toggle('hidden', isInbox);

  updateContactInboxBadge();
  if (isInbox) renderContactInboxList();
  else if (typeof renderContactVcfTab === 'function') renderContactVcfTab();
}

function renderContactInboxList() {
  const host = document.getElementById('listContactInbox');
  if (!host) return;

  const allSantri = typeof getActiveNonBoyongSantri === 'function' ? getActiveNonBoyongSantri() : [];
  const santriByPin = new Map(allSantri.map(s => [s.pin, s]));
  const entries = Object.entries(santriContactInboxMap || {})
    .filter(([, item]) => Boolean(item))
    .map(([id, item]) => ({ id, ...item, status: item.status || 'pending' }))
    .sort((a, b) => Date.parse(b.submittedAt || b.updatedAt || 0) - Date.parse(a.submittedAt || a.updatedAt || 0));

  const counts = { all: entries.length, pending: 0, approved: 0, rejected: 0 };
  entries.forEach(e => { if (counts[e.status] !== undefined) counts[e.status]++; });

  const { safe: safeBatch } = selectSafeBatchEntries(santriContactInboxMap, santriContactsMap, contactInboxOverridePinMap);
  const btnSafeAll = document.getElementById('btnApproveAllSafeInbox');
  if (btnSafeAll) {
    btnSafeAll.disabled = safeBatch.length === 0 || contactInboxBusy;
    btnSafeAll.textContent = safeBatch.length > 0 ? `Setujui Semua Aman (${safeBatch.length})` : 'Setujui Semua Aman (0)';
  }
  const btnPurge = document.getElementById('btnPurgeProcessedInbox');
  const processedCount = counts.approved + counts.rejected;
  if (btnPurge) {
    btnPurge.disabled = processedCount === 0 || contactInboxBusy;
    btnPurge.textContent = processedCount > 0 ? `Bersihkan Riwayat (${processedCount})` : 'Bersihkan Riwayat';
  }

  ['pending', 'approved', 'rejected', 'all'].forEach(st => {
    const b = document.getElementById(`btnInboxFilter_${st}`);
    if (!b) return;
    const active = contactInboxFilter === st;
    b.className = active
      ? 'min-h-[44px] px-3 py-1.5 rounded-xl bg-slate-900 text-white text-[11px] font-bold transition'
      : 'min-h-[44px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition';
    const labelMap = { pending: 'Menunggu', approved: 'Disetujui', rejected: 'Ditolak', all: 'Semua' };
    b.textContent = `${labelMap[st]} (${counts[st]})`;
  });

  const q = String(document.getElementById('inputContactInboxSearch')?.value || '').toLowerCase().trim();
  const filtered = entries.filter(e => {
    if (contactInboxFilter !== 'all' && e.status !== contactInboxFilter) return false;
    if (!q) return true;
    const effPin = contactInboxOverridePinMap[e.id] || e.approvedPin || e.pin || '';
    const sObj = santriByPin.get(effPin);
    const hay = `${effPin} ${(sObj && sObj.nama) || e.nama || ''} ${e.wa || ''} ${e.platMotor || ''} ${e.rawInput || ''} ${e.pushName || ''}`.toLowerCase();
    return hay.includes(q);
  });

  if (!filtered.length) {
    const emptyMsg = contactInboxFilter === 'pending'
      ? 'Belum ada antrean kontak baru dari Bot WA.'
      : 'Tidak ada data antrean pada filter ini.';
    host.innerHTML = `<div class="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-2xl border border-slate-200">${escapeHtml(emptyMsg)}</div>`;
    return;
  }

  host.innerHTML = filtered.slice(0, 80).map(e => {
    const effPin = String(contactInboxOverridePinMap[e.id] || e.approvedPin || e.pin || '').toUpperCase().trim();
    const sObj = santriByPin.get(effPin) || null;
    const nama = (sObj && sObj.nama) || e.nama || effPin;
    const meta = sObj && typeof formatSantriMetaCompact === 'function'
      ? formatSantriMetaCompact(sObj)
      : [e.kelas || '-', e.kamar && e.kamar !== '-' ? `Km. ${e.kamar}` : ''].filter(Boolean).join(' • ');
    const conflict = detectInboxConflicts(e, santriContactsMap, effPin);
    const existingRec = (santriContactsMap && santriContactsMap[effPin]) || null;
    const initPlat = e.platMotor || (existingRec && existingRec.platMotor) || '';
    const safeId = sanitizeInboxDomId(e.id);
    const safeIdJs = escapeJs(e.id);
    const timeTxt = typeof formatIsoTimeWibShort === 'function' ? formatIsoTimeWibShort(e.submittedAt || e.updatedAt) : '-';
    const scorePct = Number.isFinite(Number(e.matchScore)) ? `${Math.round(Number(e.matchScore) * 100)}%` : '';

    const statusBadge = e.status === 'approved'
      ? '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-200">Disetujui</span>'
      : e.status === 'rejected'
        ? '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-900 border border-rose-200">Ditolak</span>'
        : '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-950 border border-amber-300">Menunggu</span>';

    const alerts = [];
    if (e.status === 'pending' && conflict.overwriteOldWa) {
      alerts.push(`<div class="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-950">Timpa WA Lama: +${escapeHtml(conflict.oldWa)} &rarr; +${escapeHtml(conflict.wa)}</div>`);
    }
    if (e.status === 'pending' && conflict.duplicateOwnerPin) {
      alerts.push(`<div class="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-300 text-rose-900">Nomor WA sudah dipakai ${escapeHtml(conflict.duplicateOwnerNama)} (${escapeHtml(conflict.duplicateOwnerPin)})</div>`);
    }
    if (e.status === 'pending' && conflict.alreadySameWa) {
      alerts.push('<div class="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-700">WA sudah sama dengan Buku Kontak (aman untuk pembaruan plat motor).</div>');
    }

    const isEditingPin = contactInboxEditingEntryId === e.id;
    const pinEditorHtml = (e.status === 'pending' && isEditingPin) ? `
      <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-300 space-y-1.5">
        <input type="text" id="ciPinSearch_${safeId}" oninput="renderInboxPinPickerOptions('${safeIdJs}')" placeholder="Cari nama atau PIN santri yang benar..." class="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs text-slate-900">
        <div id="ciPinSuggest_${safeId}" class="max-h-36 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100"></div>
      </div>
    ` : '';

    const actionsHtml = e.status === 'pending' ? `
      <div class="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
        <input type="text" id="ciPlat_${safeId}" value="${escapeHtml(initPlat)}" placeholder="Plat motor (opsional, mis. AB 1234 XY)" aria-label="Plat motor ${escapeHtml(nama)}"
          class="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono font-bold uppercase text-slate-900 placeholder:normal-case placeholder:font-sans placeholder:font-normal">
        <div class="flex items-center gap-1.5 w-full sm:w-auto shrink-0">
          <button type="button" onclick="toggleInboxPinEditor('${safeIdJs}')" class="flex-1 sm:flex-none min-h-[44px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition">
            ${isEditingPin ? 'Tutup' : 'Ganti PIN'}
          </button>
          <button type="button" onclick="rejectContactInboxEntry('${safeIdJs}')" class="flex-1 sm:flex-none min-h-[44px] px-3 py-2 rounded-xl bg-white hover:bg-rose-50 border border-rose-300 text-rose-800 text-xs font-bold transition">
            Tolak
          </button>
          <button type="button" onclick="approveSingleContactInbox('${safeIdJs}')" class="flex-1 sm:flex-none min-h-[44px] px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-sm">
            Setujui
          </button>
        </div>
      </div>
    ` : `
      <div class="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-600">
        <span>${initPlat ? `Plat: <b class="font-mono text-slate-900">${escapeHtml(initPlat)}</b>` : 'Tanpa plat motor'}</span>
        <button type="button" onclick="deleteContactInboxEntry('${safeIdJs}')" class="min-h-[44px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-800 text-xs font-bold transition">
          Hapus
        </button>
      </div>
    `;

    return `
      <div class="p-3.5 rounded-2xl bg-white border ${e.status === 'pending' && (conflict.duplicateOwnerPin || conflict.overwriteOldWa) ? 'border-amber-300' : 'border-slate-200'} space-y-2">
        <div class="flex items-start justify-between gap-2 flex-wrap">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-900 text-white">${escapeHtml(effPin)}</span>
              <span class="text-xs font-extrabold text-slate-900 break-words">${escapeHtml(nama)}</span>
              ${statusBadge}
              ${contactInboxOverridePinMap[e.id] ? '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-teal-100 text-teal-900">PIN Diubah</span>' : ''}
            </div>
            <div class="text-[11px] text-slate-600 mt-0.5">${escapeHtml(meta || 'Santri Aktif')} &bull; WA: <span class="font-mono font-bold text-slate-900">+${escapeHtml(conflict.wa || e.wa || '-')}</span></div>
          </div>
          <div class="text-[10px] font-mono text-slate-500 shrink-0">${escapeHtml(timeTxt)}${scorePct ? ` • ${escapeHtml(scorePct)}` : ''}</div>
        </div>
        <div class="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 break-words">
          Chat santri: <span class="font-medium text-slate-800">"${escapeHtml(e.rawInput || '-')}"</span>${e.pushName ? ` <span class="text-slate-500">(${escapeHtml(e.pushName)})</span>` : ''}
        </div>
        ${alerts.join('')}
        ${pinEditorHtml}
        ${actionsHtml}
      </div>
    `;
  }).join('');

  if (contactInboxEditingEntryId) renderInboxPinPickerOptions(contactInboxEditingEntryId);
}

async function approveSingleContactInbox(entryId) {
  if (!db || contactInboxBusy) return;
  const entry = santriContactInboxMap && santriContactInboxMap[entryId];
  if (!entry) return;

  const targetPin = String(contactInboxOverridePinMap[entryId] || entry.pin || '').toUpperCase().trim();
  const conflict = detectInboxConflicts(entry, santriContactsMap, targetPin);
  if (!conflict.isValid) {
    setContactInboxFeedback('PIN atau nomor WA tidak valid. Pilih PIN santri terlebih dahulu.', true);
    return;
  }

  const platInput = document.getElementById(`ciPlat_${sanitizeInboxDomId(entryId)}`);
  const rawPlat = platInput ? String(platInput.value || '').trim() : String(entry.platMotor || '').trim();
  const cleanPlat = rawPlat ? normalizePlatMotorClient(rawPlat) : '';
  if (rawPlat && !cleanPlat) {
    setContactInboxFeedback(`Format plat motor "${rawPlat}" tidak dikenali (contoh: AB 1234 XY).`, true);
    return;
  }

  const allSantri = typeof getActiveNonBoyongSantri === 'function' ? getActiveNonBoyongSantri() : [];
  const sObj = allSantri.find(s => s.pin === conflict.pin) || null;
  const nama = (sObj && sObj.nama) || entry.nama || conflict.pin;

  if (conflict.overwriteOldWa || conflict.duplicateOwnerPin) {
    const warns = [];
    if (conflict.overwriteOldWa) warns.push(`- Menimpa WA lama +${conflict.oldWa} dengan +${conflict.wa}`);
    if (conflict.duplicateOwnerPin) warns.push(`- Nomor +${conflict.wa} saat ini juga tercatat pada ${conflict.duplicateOwnerNama} (${conflict.duplicateOwnerPin})`);
    if (!confirm(`Perhatian konflik data untuk ${nama} (${conflict.pin}):\n${warns.join('\n')}\n\nTetap setujui dan simpan ke Buku Kontak?`)) return;
  }

  contactInboxBusy = true;
  const root = PPNUConfig.ROOT_PATH;
  const nowIso = new Date().toISOString();
  const existing = (santriContactsMap && santriContactsMap[conflict.pin]) || {};
  const contactPayload = {
    pin: conflict.pin,
    nama,
    wa: conflict.wa,
    waWali: existing.waWali || '',
    platMotor: cleanPlat,
    updatedAt: nowIso,
  };

  const updates = {};
  updates[`${root}/santriContacts/${conflict.pin}`] = contactPayload;
  updates[`${root}/santriContactInbox/${entryId}/status`] = 'approved';
  updates[`${root}/santriContactInbox/${entryId}/approvedPin`] = conflict.pin;
  updates[`${root}/santriContactInbox/${entryId}/platMotor`] = cleanPlat;
  updates[`${root}/santriContactInbox/${entryId}/reviewedAt`] = nowIso;
  updates[`${root}/santriContactInbox/${entryId}/updatedAt`] = nowIso;

  try {
    await db.ref().update(updates);
    santriContactsMap[conflict.pin] = contactPayload;
    if (santriContactInboxMap[entryId]) {
      santriContactInboxMap[entryId] = {
        ...santriContactInboxMap[entryId],
        status: 'approved',
        approvedPin: conflict.pin,
        platMotor: cleanPlat,
        reviewedAt: nowIso,
        updatedAt: nowIso,
      };
    }
    delete contactInboxOverridePinMap[entryId];
    if (typeof updateSantriContactsBadge === 'function') updateSantriContactsBadge();
    setContactInboxFeedback(`Kontak ${nama} (${conflict.pin}) disetujui & masuk Buku Kontak.`);
    showToast(`Kontak ${nama} tersimpan`, '✅');
  } catch (err) {
    setContactInboxFeedback(`Gagal menyetujui kontak: ${err.message}`, true);
  } finally {
    contactInboxBusy = false;
    renderContactInboxModal();
  }
}

async function approveAllSafeContactInbox() {
  if (!db || contactInboxBusy) return;
  const { safe, skipped } = selectSafeBatchEntries(santriContactInboxMap, santriContactsMap, contactInboxOverridePinMap);
  if (!safe.length) {
    setContactInboxFeedback('Tidak ada antrean bebas konflik untuk disetujui massal.', true);
    return;
  }
  const msg = `Setujui ${safe.length} kontak aman ke Buku Kontak WA?`
    + (skipped.length ? `\n(${skipped.length} antrean berkonflik/dobel tetap menunggu review manual.)` : '');
  if (!confirm(msg)) return;

  contactInboxBusy = true;
  const root = PPNUConfig.ROOT_PATH;
  const nowIso = new Date().toISOString();
  const allSantri = typeof getActiveNonBoyongSantri === 'function' ? getActiveNonBoyongSantri() : [];
  const santriByPin = new Map(allSantri.map(s => [s.pin, s]));
  const updates = {};

  safe.forEach(({ id, item, conflict }) => {
    const sObj = santriByPin.get(conflict.pin) || null;
    const nama = (sObj && sObj.nama) || item.nama || conflict.pin;
    const existing = (santriContactsMap && santriContactsMap[conflict.pin]) || {};
    const platInput = document.getElementById(`ciPlat_${sanitizeInboxDomId(id)}`);
    const rawPlat = platInput ? String(platInput.value || '').trim() : String(item.platMotor || existing.platMotor || '').trim();
    const cleanPlat = normalizePlatMotorClient(rawPlat) || existing.platMotor || '';

    const payload = {
      pin: conflict.pin,
      nama,
      wa: conflict.wa,
      waWali: existing.waWali || '',
      platMotor: cleanPlat,
      updatedAt: nowIso,
    };
    updates[`${root}/santriContacts/${conflict.pin}`] = payload;
    updates[`${root}/santriContactInbox/${id}/status`] = 'approved';
    updates[`${root}/santriContactInbox/${id}/approvedPin`] = conflict.pin;
    updates[`${root}/santriContactInbox/${id}/platMotor`] = cleanPlat;
    updates[`${root}/santriContactInbox/${id}/reviewedAt`] = nowIso;
    updates[`${root}/santriContactInbox/${id}/updatedAt`] = nowIso;
  });

  try {
    await db.ref().update(updates);
    safe.forEach(({ id, conflict }) => {
      const savedContact = updates[`${root}/santriContacts/${conflict.pin}`];
      santriContactsMap[conflict.pin] = savedContact;
      if (santriContactInboxMap[id]) {
        santriContactInboxMap[id] = {
          ...santriContactInboxMap[id],
          status: 'approved',
          approvedPin: conflict.pin,
          platMotor: savedContact.platMotor || '',
          reviewedAt: nowIso,
          updatedAt: nowIso,
        };
      }
      delete contactInboxOverridePinMap[id];
    });
    if (typeof updateSantriContactsBadge === 'function') updateSantriContactsBadge();
    setContactInboxFeedback(`${safe.length} kontak aman berhasil disetujui.${skipped.length ? ` ${skipped.length} entri konflik menunggu review.` : ''}`);
    showToast(`${safe.length} kontak disetujui`, '✅');
  } catch (err) {
    setContactInboxFeedback(`Gagal setujui massal: ${err.message}`, true);
  } finally {
    contactInboxBusy = false;
    renderContactInboxModal();
  }
}

async function rejectContactInboxEntry(entryId) {
  if (!db || contactInboxBusy || !santriContactInboxMap[entryId]) return;
  contactInboxBusy = true;
  const root = PPNUConfig.ROOT_PATH;
  const nowIso = new Date().toISOString();
  const updates = {};
  updates[`${root}/santriContactInbox/${entryId}/status`] = 'rejected';
  updates[`${root}/santriContactInbox/${entryId}/reviewedAt`] = nowIso;
  updates[`${root}/santriContactInbox/${entryId}/updatedAt`] = nowIso;
  try {
    await db.ref().update(updates);
    if (santriContactInboxMap[entryId]) {
      santriContactInboxMap[entryId] = { ...santriContactInboxMap[entryId], status: 'rejected', reviewedAt: nowIso, updatedAt: nowIso };
    }
    setContactInboxFeedback('Entri antrean ditandai ditolak.');
  } catch (err) {
    setContactInboxFeedback(`Gagal menolak entri: ${err.message}`, true);
  } finally {
    contactInboxBusy = false;
    renderContactInboxModal();
  }
}

async function deleteContactInboxEntry(entryId) {
  if (!db || contactInboxBusy || !santriContactInboxMap[entryId]) return;
  if (!confirm('Hapus riwayat antrean ini? (Tidak menghapus data yang sudah masuk Buku Kontak.)')) return;
  contactInboxBusy = true;
  try {
    await db.ref(`${PPNUConfig.ROOT_PATH}/santriContactInbox/${entryId}`).remove();
    delete santriContactInboxMap[entryId];
    setContactInboxFeedback('Riwayat antrean dihapus.');
  } catch (err) {
    setContactInboxFeedback(`Gagal menghapus antrean: ${err.message}`, true);
  } finally {
    contactInboxBusy = false;
    renderContactInboxModal();
  }
}

async function purgeProcessedContactInbox() {
  if (!db || contactInboxBusy) return;
  const processedIds = Object.entries(santriContactInboxMap || {})
    .filter(([, item]) => item && (item.status === 'approved' || item.status === 'rejected'))
    .map(([id]) => id);
  if (!processedIds.length) return;
  if (!confirm(`Hapus ${processedIds.length} riwayat antrean yang sudah Disetujui/Ditolak?\n(Kontak yang sudah masuk Buku Kontak tetap aman.)`)) return;

  contactInboxBusy = true;
  const root = PPNUConfig.ROOT_PATH;
  const updates = {};
  processedIds.forEach(id => { updates[`${root}/santriContactInbox/${id}`] = null; });
  try {
    await db.ref().update(updates);
    processedIds.forEach(id => { delete santriContactInboxMap[id]; });
    setContactInboxFeedback(`${processedIds.length} riwayat antrean dibersihkan.`);
  } catch (err) {
    setContactInboxFeedback(`Gagal membersihkan riwayat: ${err.message}`, true);
  } finally {
    contactInboxBusy = false;
    renderContactInboxModal();
  }
}
