/**
 * pengurus-izin-list.js - Daftar Surat Izin & Salin WA
 */
function batalkanSuratIzin(izinId) {
  const item = suratIzinMap && suratIzinMap[izinId];
  if (!item || !db) return;

  const isPaidValid = typeof isIzinPaidValid === 'function' ? isIzinPaidValid(item) : true;
  if (!isPaidValid) {
    if (!confirm(`Hapus pengajuan surat izin milik ${item.nama || item.pin} yang belum disahkan?`)) return;
    const root = PPNUConfig.ROOT_PATH;
    const updates = {};
    updates[`${root}/suratIzinList/${izinId}`] = null;
    updates[`${root}/meta/lastUpdated`] = new Date().toISOString();
    db.ref().update(updates)
      .then(() => {
        delete suratIzinMap[izinId];
        try { sessionStorage.setItem('ppnu_cached_suratIzinList', JSON.stringify(suratIzinMap)); } catch (_) {}
        schedulePengurusRender();
        showToast(`Pengajuan izin ${item.nama || item.pin} dibatalkan.`, '🗑️');
      })
      .catch(err => {
        console.error('Gagal batalkan pengajuan izin:', err);
        showToast('Gagal membatalkan surat izin', '❌');
      });
    return;
  }

  const freezeDate = (typeof getEffectiveFreezeDate === 'function')
    ? getEffectiveFreezeDate()
    : (window.PPNUStorageAdapter && PPNUStorageAdapter.getFrozenUntilDate ? PPNUStorageAdapter.getFrozenUntilDate() : '2026-11-30');
  const allKeys = Array.isArray(item.keys) ? item.keys : [];
  const frozenKeys = [];
  const activeKeys = [];
  allKeys.forEach(key => {
    const dISO = key.split('__')[1];
    if (dISO && PPNUStorageAdapter.isDateFrozen(dISO)) frozenKeys.push(key);
    else activeKeys.push(key);
  });

  if (activeKeys.length === 0 && (frozenKeys.length > 0 || (item.tglSelesai && PPNUStorageAdapter.isDateFrozen(item.tglSelesai)))) {
    alert(`Ditolak: Surat izin ini berada dalam arsip terkunci (<= ${freezeDate}) sehingga tidak dapat dibatalkan. Hubungi Admin jika perlu klarifikasi.`);
    return;
  }

  const isPartialFrozen = frozenKeys.length > 0 && activeKeys.length > 0;
  const confirmMsg = isPartialFrozen
    ? `Sebagian tanggal surat izin ${item.nama || item.pin} berada pada arsip terkunci (<= ${freezeDate}).\nHanya sesi aktif setelah tanggal kunci yang akan dibatalkan, sedangkan bagian arsip tetap dipertahankan. Lanjutkan?`
    : `Batalkan & hapus surat izin milik ${item.nama || item.pin} (${item.tglMulai} s.d. ${item.tglSelesai})?\nSesi di zona aktif akan dikosongkan dari izin ini.`;
  if (!confirm(confirmMsg)) return;

  const root = PPNUConfig.ROOT_PATH;
  const updates = {};
  let trimmedRecord = null;

  if (isPartialFrozen) {
    const lastFrozenDate = frozenKeys.map(k => k.split('__')[1]).filter(Boolean).sort().pop() || freezeDate;
    trimmedRecord = {
      ...item,
      tglSelesai: lastFrozenDate,
      totalDays: (typeof calcIzinDurationDays === 'function' ? calcIzinDurationDays(item.tglMulai, lastFrozenDate) : 1) || 1,
      keys: frozenKeys,
      updatedAt: new Date().toISOString(),
    };
    updates[`${root}/suratIzinList/${izinId}`] = trimmedRecord;
  } else {
    updates[`${root}/suratIzinList/${izinId}`] = null;
    if (takzirIzinMap && takzirIzinMap[izinId] && !takzirIzinMap[izinId].selesai) {
      updates[`${root}/takzirIzinList/${izinId}`] = null;
    }
  }

  activeKeys.forEach(key => {
    const [kPin, dISO, kSess, kCat] = key.split('__');
    if (!dISO || PPNUStorageAdapter.isDateFrozen(dISO)) return;
    const curPerm = permissionsMap && permissionsMap[key];
    if (curPerm && curPerm.suratIzinId && curPerm.suratIzinId !== izinId) return;
    updates[`${root}/permissionDetailsMap/${key}`] = null;
    if (manualCellOverrides && manualCellOverrides[key] === 'I') {
      updates[`${root}/manualCellOverrides/${key}`] = null;
    }
    const matData = kCat === 'asrama' ? asramaMatrixData : mdnuMatrixData;
    const curMatVal = matData && matData[kPin] && matData[kPin][dISO] && matData[kPin][dISO][kSess];
    const scanTime = matData && matData[kPin] && matData[kPin][dISO] && matData[kPin][dISO][`${kSess}_time`];
    if (!scanTime && curMatVal === 'I') {
      const matRoot = kCat === 'asrama' ? 'asramaMatrix' : 'mdnuMatrix';
      updates[`${root}/${matRoot}/${kPin}/${dISO}/${kSess}`] = null;
    }
  });

  updates[`${root}/meta/lastUpdated`] = new Date().toISOString();

  db.ref().update(updates)
    .then(() => {
      if (isPartialFrozen && trimmedRecord) {
        suratIzinMap[izinId] = trimmedRecord;
        showToast(`Sesi aktif surat izin ${item.nama || item.pin} dibatalkan (bagian arsip tetap utuh).`, '🗑️');
      } else {
        delete suratIzinMap[izinId];
        showToast(`Surat izin ${item.nama || item.pin} dibatalkan.`, '🗑️');
      }
      try { sessionStorage.setItem('ppnu_cached_suratIzinList', JSON.stringify(suratIzinMap)); } catch (err) {}
      schedulePengurusRender();
    })
    .catch(err => {
      console.error('Gagal batalkan surat izin:', err);
      showToast('Gagal membatalkan surat izin', '❌');
    });
}

function selesaikanTakzirIzin(izinId) {
  const item = takzirIzinMap && takzirIzinMap[izinId];
  if (!item || !db) return;
  if (!confirm(`Tandai hukuman takzir terlambat kembali untuk ${item.nama || item.pin} sudah selesai?`)) return;

  const root = PPNUConfig.ROOT_PATH;
  const updates = {};
  updates[`${root}/takzirIzinList/${izinId}/selesai`] = true;
  updates[`${root}/takzirIzinList/${izinId}/diselesaikanPada`] = new Date().toISOString();

  db.ref().update(updates)
    .then(() => {
      takzirIzinMap[izinId].selesai = true;
      try { sessionStorage.setItem('ppnu_cached_takzirIzinList', JSON.stringify(takzirIzinMap)); } catch (err) {}
      schedulePengurusRender();
      showToast(`Takzir ${item.nama || item.pin} ditandai selesai.`, '✅');
    })
    .catch(err => {
      console.error('Gagal selesaikan takzir izin:', err);
      showToast('Gagal memperbarui status takzir', '❌');
    });
}

let userSelectedIzinPeriode = false;

function handleIzinPeriodChange() {
  userSelectedIzinPeriode = true;
  renderIzinList();
}

function resetIzinPeriodAll() {
  const sel = document.getElementById('selectIzinMonth');
  if (sel) sel.value = 'all';
  userSelectedIzinPeriode = true;
  renderIzinList();
}

function setIzinQuickFilter(filter) {
  izinQuickFilter = (filter === 'hari_ini' || filter === 'pending' || filter === 'approval') ? filter : 'all';
  updateIzinFilterButtons();
  renderIzinList();
}

function updateIzinFilterButtons() {
  if (izinQuickFilter !== 'all' && izinQuickFilter !== 'hari_ini' && izinQuickFilter !== 'pending' && izinQuickFilter !== 'approval') {
    izinQuickFilter = 'all';
  }
  const map = {
    all: { id: 'btnIzinFilterAll', active: 'text-left p-3 rounded-2xl border-2 border-slate-900 bg-slate-900 text-white shadow-sm transition active:scale-[0.98]', idle: 'text-left p-3 rounded-2xl border border-slate-200 bg-white text-slate-900 hover:bg-slate-50 shadow-sm transition active:scale-[0.98]' },
    approval: { id: 'btnIzinFilterApproval', active: 'text-left p-3 rounded-2xl border-2 border-teal-700 bg-teal-700 text-white shadow-sm transition active:scale-[0.98]', idle: 'text-left p-3 rounded-2xl border border-teal-200 bg-teal-50 text-teal-950 hover:bg-teal-100/70 shadow-sm transition active:scale-[0.98]' },
    pending: { id: 'btnIzinFilterPending', active: 'text-left p-3 rounded-2xl border-2 border-amber-700 bg-amber-700 text-white shadow-sm transition active:scale-[0.98]', idle: 'text-left p-3 rounded-2xl border border-amber-200 bg-amber-50 text-amber-950 hover:bg-amber-100/70 shadow-sm transition active:scale-[0.98]' },
    hari_ini: { id: 'btnIzinFilterHariIni', active: 'text-left p-3 rounded-2xl border-2 border-emerald-700 bg-emerald-700 text-white shadow-sm transition active:scale-[0.98]', idle: 'text-left p-3 rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100/70 shadow-sm transition active:scale-[0.98]' },
  };
  Object.keys(map).forEach(k => {
    const cfg = map[k];
    const el = document.getElementById(cfg.id);
    if (!el) return;
    const isAct = (izinQuickFilter === k);
    el.className = isAct ? cfg.active : cfg.idle;
    const lbl = el.querySelector('div:first-child');
    if (lbl) {
      if (isAct) {
        lbl.className = 'text-[10px] font-bold uppercase tracking-wider opacity-85';
      } else {
        const idleLblMap = {
          all: 'text-[10px] font-bold uppercase tracking-wider text-slate-500',
          approval: 'text-[10px] font-bold uppercase tracking-wider text-teal-800',
          pending: 'text-[10px] font-bold uppercase tracking-wider text-amber-800',
          hari_ini: 'text-[10px] font-bold uppercase tracking-wider text-emerald-700',
        };
        lbl.className = idleLblMap[k];
      }
    }
  });
}

function formatIzinSessionScope(item) {
  if (!item) return 'Seharian Penuh';
  if (item.modeSesi === 'custom' && Array.isArray(item.sessions) && item.sessions.length > 0) {
    return item.sessions.map(s => IZIN_SESSION_LABELS[s] || s).join(', ');
  }
  const startSesi = item.startSesi || 'asrama_subuh';
  const endSesi = item.endSesi || 'asrama_malam';
  if (!(startSesi === 'asrama_subuh' && endSesi === 'asrama_malam')) {
    const sLbl = IZIN_SESSION_LABELS[startSesi] || startSesi;
    const eLbl = IZIN_SESSION_LABELS[endSesi] || endSesi;
    if (item.tglMulai && item.tglSelesai && item.tglMulai === item.tglSelesai) {
      return `${sLbl} s.d. ${eLbl}`;
    }
    return `Mulai ${sLbl} s.d. ${eLbl}`;
  }
  if (typeof isPutriSantriPin === 'function' && isPutriSantriPin(item.pin)) {
    const hasAsrKey = Array.isArray(item.keys) && item.keys.some(k => String(k).endsWith('__asrama'));
    return hasAsrKey ? 'Asrama & MDNU Putri' : 'MDNU Putri (Jam 1–2)';
  }
  const isExempt = isSantriExemptAsrama(item.pin);
  return isExempt ? 'Seharian (Khusus MDNU)' : 'Seharian Penuh';
}

function renderIzinList() {
  const container = document.getElementById('izinListContainer');
  if (!container) return;

  updateIzinFilterButtons();

  const todayISO = PPNURules.getWIBTime().dateISO;
  const periodFilter = document.getElementById('selectIzinMonth')?.value || 'all';
  const semCfg = getNormalizedSemesterConfig();
  const katFilter = document.getElementById('selectIzinKategori')?.value || 'all';
  const query = (document.getElementById('inputIzinSearch')?.value || '').toLowerCase().trim();

  const baseItems = Object.values(suratIzinMap || {}).filter(item => item && item.pin).map(item => {
    const payStatus = typeof getEffectiveIzinPaymentStatus === 'function' ? getEffectiveIzinPaymentStatus(item) : 'paid_valid';
    const appStatus = typeof getEffectiveIzinApprovalStatus === 'function' ? getEffectiveIzinApprovalStatus(item) : 'not_required';
    const isPaid = payStatus === 'paid_valid';
    const isApprovalQueue = payStatus === 'awaiting_approval' || payStatus === 'approval_rejected';
    const isPending = !isPaid && !isApprovalQueue;
    const isActiveToday = Boolean(item.tglMulai && item.tglSelesai && item.tglMulai <= todayISO && todayISO <= item.tglSelesai);
    const isUpcoming = Boolean(item.tglMulai && item.tglMulai > todayISO);
    return { item, payStatus, appStatus, isPaid, isApprovalQueue, isPending, isActiveToday, isUpcoming };
  });

  const scoped = baseItems.filter(({ item }) => {
    if (periodFilter !== 'all') {
      const inPeriod = (window.PPNUSemesterArchiveHelper && window.PPNUSemesterArchiveHelper.isDateRangeInPeriod)
        ? window.PPNUSemesterArchiveHelper.isDateRangeInPeriod(item.tglMulai, item.tglSelesai, periodFilter, semCfg, { capAtToday: false })
        : (() => {
            const mStart = (item.tglMulai || '').slice(0, 7);
            const mEnd = (item.tglSelesai || item.tglMulai || '').slice(0, 7);
            return Boolean(mStart && mEnd && periodFilter >= mStart && periodFilter <= mEnd);
          })();
      if (!inPeriod) return false;
    }
    if (katFilter !== 'all' && item.kategori !== katFilter) return false;
    return true;
  });

  const statAll = scoped.length;
  let statApproval = 0;
  let statPending = 0;
  let statHariIni = 0;
  scoped.forEach(({ isPaid, isApprovalQueue, isPending, isActiveToday }) => {
    if (isApprovalQueue) statApproval++;
    if (isPending) statPending++;
    if (isPaid && isActiveToday) statHariIni++;
  });

  const elAll = document.getElementById('statIzinAll');
  const elApproval = document.getElementById('statIzinApproval');
  const elPending = document.getElementById('statIzinPending');
  const elHari = document.getElementById('statIzinHariIni');
  if (elAll) elAll.innerText = statAll;
  if (elApproval) elApproval.innerText = statApproval;
  if (elPending) elPending.innerText = statPending;
  if (elHari) elHari.innerText = statHariIni;

  let filtered = scoped.filter(({ isPaid, isApprovalQueue, isPending, isActiveToday }) => {
    if (izinQuickFilter === 'approval') return isApprovalQueue;
    if (izinQuickFilter === 'pending') return isPending;
    if (izinQuickFilter === 'hari_ini') return isPaid && isActiveToday;
    return true;
  });

  if (query) {
    filtered = filtered.filter(({ item }) => {
      return String(item.nama || '').toLowerCase().includes(query)
        || String(item.pin || '').toLowerCase().includes(query)
        || String(item.noIzin || '').toLowerCase().includes(query)
        || String(item.alasan || '').toLowerCase().includes(query)
        || String(item.kamar || '').toLowerCase().includes(query);
    });
  }

  const payPriority = { proof_received: 1, awaiting_approval: 2, pending_payment: 3, rejected: 4, approval_rejected: 5, paid_valid: 6 };
  filtered.sort((a, b) => {
    const pA = payPriority[a.payStatus] || 6;
    const pB = payPriority[b.payStatus] || 6;
    if (pA !== pB) return pA - pB;
    if (a.isActiveToday !== b.isActiveToday) return a.isActiveToday ? -1 : 1;
    return String(b.item.updatedAt || b.item.tglMulai || '').localeCompare(String(a.item.updatedAt || a.item.tglMulai || ''));
  });

  if (filtered.length === 0) {
    const isEmptyStore = Object.keys(suratIzinMap || {}).length === 0;
    const hasOtherPeriods = !isEmptyStore && periodFilter !== 'all' && scoped.length === 0 && baseItems.length > 0;
    container.innerHTML = isEmptyStore
      ? `
        <div class="col-span-full p-8 text-center bg-white rounded-3xl border border-slate-200 space-y-2 shadow-sm">
          <div class="text-3xl">📄</div>
          <div class="text-xs font-extrabold text-slate-800">Belum Ada Surat Izin Tercatat</div>
          <p class="text-[11px] text-slate-500">Surat izin baru masuk sebagai Menunggu Pembayaran, lalu otomatis aktif ke absensi setelah di-ACC Lunas.</p>
        </div>
      `
      : hasOtherPeriods
        ? `
          <div class="col-span-full p-8 text-center bg-white rounded-3xl border border-slate-200 space-y-3 shadow-sm">
            <div class="text-3xl">📄</div>
            <div class="text-xs font-extrabold text-slate-800">Belum Ada Surat Izin di Periode Ini</div>
            <p class="text-[11px] text-slate-500 max-w-sm mx-auto">Tersedia <b>${baseItems.length} surat izin</b> pada semester/periode lain. Klik tombol di bawah untuk membuka seluruh arsip.</p>
            <button type="button" onclick="resetIzinPeriodAll()" class="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition shadow-sm">
              Lihat Semua Periode (${baseItems.length} surat)
            </button>
          </div>
        `
        : `
          <div class="col-span-full p-8 text-center bg-white rounded-3xl border border-slate-200 space-y-2 shadow-sm">
            <div class="text-3xl">📄</div>
            <div class="text-xs font-extrabold text-slate-800">Belum Ada Surat Izin di Filter Ini</div>
            <p class="text-[11px] text-slate-500">Ubah filter di atas atau klik <b>+ Input Surat Izin Baru</b> untuk mencatat izin santri.</p>
          </div>
        `;
    return;
  }

  let html = '';
  filtered.forEach(({ item, payStatus, appStatus, isPaid, isActiveToday, isUpcoming }) => {
    const sId = escapeJs(String(item.id || ''));
    let borderCls = 'border-slate-200 bg-white';
    let statusBadge = `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">Selesai</span>`;

    if (payStatus === 'proof_received') {
      borderCls = 'border-sky-300 bg-sky-50/35';
    } else if (appStatus === 'awaiting_kepesantrenan') {
      borderCls = 'border-teal-300 bg-teal-50/30';
    } else if (payStatus === 'awaiting_approval' || payStatus === 'pending_payment') {
      borderCls = 'border-amber-300 bg-amber-50/25';
    } else if (payStatus === 'rejected' || payStatus === 'approval_rejected') {
      borderCls = 'border-rose-300 bg-rose-50/25';
    } else if (isActiveToday) {
      borderCls = 'border-emerald-200 bg-emerald-50/20';
    } else if (isUpcoming) {
      borderCls = 'border-emerald-200 bg-white';
    }

    if (isPaid) {
      if (isActiveToday) {
        statusBadge = `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">Aktif Hari Ini</span>`;
      } else if (isUpcoming) {
        statusBadge = `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 border border-slate-200">Terjadwal</span>`;
      }
    } else {
      statusBadge = '';
    }

    const appBadgeHtml = typeof renderIzinApprovalBadge === 'function' ? renderIzinApprovalBadge(item) : '';
    const scopeBadgeHtml = typeof renderIzinScopeBadge === 'function' ? renderIzinScopeBadge(item) : '';
    const appDetailsHtml = typeof renderIzinApprovalDetailsBlock === 'function' ? renderIzinApprovalDetailsBlock(item) : '';
    const appActionsHtml = typeof renderIzinApprovalActionButtons === 'function' ? renderIzinApprovalActionButtons(item, sId) : '';
    const payBadgeHtml = typeof renderIzinPaymentBadge === 'function' ? renderIzinPaymentBadge(item) : '';
    const payDetailsHtml = typeof renderIzinPaymentDetailsBlock === 'function' ? renderIzinPaymentDetailsBlock(item) : '';
    const payActionsHtml = typeof renderIzinPaymentActionButtons === 'function' ? renderIzinPaymentActionButtons(item, sId) : '';

    const dateLabel = item.tglMulai === item.tglSelesai ? item.tglMulai : `${item.tglMulai} s.d. ${item.tglSelesai} (${item.totalDays || 1} hr)`;
    const noSuratHtml = item.noIzin ? `<span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">No. ${escapeHtml(item.noIzin)}</span>` : '';

    const isFullyFrozen = Boolean(isPaid && item.tglSelesai && PPNUStorageAdapter.isDateFrozen(item.tglSelesai));
    const cancelBtnCls = isFullyFrozen
      ? 'min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 text-[11px] font-bold transition ml-auto'
      : 'min-h-[38px] px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold transition ml-auto';
    const cancelBtnLabel = isFullyFrozen ? '🔒 Arsip' : '🗑️ Batal';

    const santriMetaLine = (typeof formatSantriMetaCompact === 'function')
      ? formatSantriMetaCompact({ pin: item.pin, kelas: item.kelas, kamar: item.kamar })
      : `Kls ${item.kelas || '-'} • Km. ${item.kamar || '-'}`;

    html += `
      <div class="p-3.5 rounded-2xl border ${borderCls} shadow-sm space-y-2.5 flex flex-col justify-between">
        <div class="space-y-2">
          <div class="flex items-start justify-between gap-2 flex-wrap">
            <div class="flex items-center gap-1.5 flex-wrap">
              ${noSuratHtml}
              <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-900 text-white">${escapeHtml(item.kategori || 'Izin')}</span>
              ${scopeBadgeHtml}
            </div>
            <div class="flex items-center gap-1 flex-wrap justify-end">
              ${appBadgeHtml}
              ${payBadgeHtml}
              ${statusBadge}
            </div>
          </div>

          <div>
            <h4 class="text-sm font-extrabold text-slate-900 leading-snug">${escapeHtml(item.nama || item.pin)}</h4>
            <div class="text-[11px] font-mono text-slate-500 mt-0.5">
              PIN: <b>${escapeHtml(item.pin)}</b> &bull; ${escapeHtml(santriMetaLine)}
            </div>
          </div>

          <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] space-y-1">
            <div class="flex items-center justify-between gap-2">
              <span class="text-slate-500">Tanggal:</span>
              <span class="font-mono font-bold text-slate-800">${escapeHtml(dateLabel)}</span>
            </div>
            <div class="flex items-center justify-between gap-2">
              <span class="text-slate-500">Cakupan:</span>
              <span class="font-bold text-slate-800 text-right">${escapeHtml(formatIzinSessionScope(item))}</span>
            </div>
            <div class="flex items-center justify-between gap-2">
              <span class="text-slate-500">Pemberi Izin:</span>
              <span class="font-semibold text-slate-700 text-right">${escapeHtml(item.pemberiIzin || 'Pos Keamanan Pondok')}</span>
            </div>
            ${appDetailsHtml}
            ${payDetailsHtml}
          </div>

          <div class="text-xs text-slate-700 bg-white border border-slate-200 rounded-xl px-2.5 py-2 leading-relaxed">
            <span class="text-[10px] font-bold text-slate-400 uppercase block">Alasan Izin</span>
            ${escapeHtml(item.alasan || '-')}
          </div>
        </div>

        <div class="pt-1.5 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
          ${appActionsHtml}
          ${payActionsHtml}
          <button type="button" onclick="openPrintSuratIzin('${sId}')" class="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-[11px] font-bold transition">🖨️ Cetak</button>
          <button type="button" onclick="openModalIzin('${sId}')" class="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold transition">✏️ Edit</button>
          <button type="button" onclick="copySingleIzinWa('${sId}')" class="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold transition">📋 WA</button>
          <button type="button" onclick="batalkanSuratIzin('${sId}')" class="${cancelBtnCls}">${cancelBtnLabel}</button>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
}

function copySingleIzinWa(izinId) {
  const item = suratIzinMap && suratIzinMap[izinId];
  if (!item) return;
  const dateStr = item.tglMulai === item.tglSelesai ? item.tglMulai : `${item.tglMulai} s.d. ${item.tglSelesai}`;
  const st = typeof getEffectiveIzinPaymentStatus === 'function' ? getEffectiveIzinPaymentStatus(item) : 'paid_valid';
  const appSt = typeof getEffectiveIzinApprovalStatus === 'function' ? getEffectiveIzinApprovalStatus(item) : 'not_required';
  const statusLabelMap = {
    awaiting_approval: appSt === 'awaiting_kepesantrenan'
      ? 'Menunggu ACC Bidang Kepesantrenan (Belum Bayar/Aktif)'
      : 'Menunggu ACC Lurah / Ketua Pondok (Belum Bayar/Aktif)',
    approval_rejected: `Ditolak Pimpinan (${item.rejectedReason || '-'})`,
    pending_payment: 'Menunggu Pembayaran (Belum Aktif ke Absen)',
    proof_received: 'Bukti Diterima (Sedang Dicek Pengurus)',
    paid_valid: 'SAH / LUNAS',
    rejected: `Bukti Ditolak (${item.rejectedReason || 'Perlu kirim ulang'})`,
  };
  const nomLine = item.nominalTagihan !== undefined && item.nominalTagihan !== null && typeof formatRupiahIzin === 'function'
    ? `Biaya Izin: ${formatRupiahIzin(item.nominalTagihan)}`
    : null;
  const isMdnu = typeof isMdnuIzinRecord === 'function' && isMdnuIzinRecord(item);
  const isPutriScope = typeof isPutriIzinRecord === 'function' && isPutriIzinRecord(item);
  const lines = [
    `*SURAT IZIN SANTRI PPNU*`,
    item.noIzin ? `No. Surat: ${item.noIzin}` : null,
    isMdnu ? `Jalur: MDNU (Santri Laju)` : (isPutriScope ? `Jalur: Putri (Tanpa Bot WA)` : null),
    `Nama: *${item.nama || item.pin}* (${item.pin})`,
    `Kelas / Kamar: ${item.kelas || '-'} / ${item.kamar || '-'}`,
    `Kategori: ${item.kategori || '-'}`,
    `Tanggal: ${dateStr}`,
    `Cakupan: ${formatIzinSessionScope(item)}`,
    `Alasan: ${item.alasan || '-'}`,
    nomLine,
    `Status: *${statusLabelMap[st] || 'SAH'}*`,
    `Pemberi Izin: ${item.pemberiIzin || 'Pos Keamanan Pondok'}`,
  ].filter(Boolean);
  copyTextWithFallback(lines.join('\n'), `Surat izin ${item.nama || item.pin} disalin!`);
}

function copyIzinHariIniWa() {
  const todayISO = PPNURules.getWIBTime().dateISO;
  const items = Object.values(suratIzinMap || {}).filter(item => {
    if (!item || !item.pin) return false;
    const isPaid = typeof isIzinPaidValid === 'function' ? isIzinPaidValid(item) : true;
    if (!isPaid) return false;
    return Boolean(item.tglMulai && item.tglSelesai && item.tglMulai <= todayISO && todayISO <= item.tglSelesai);
  });

  if (items.length === 0) {
    showToast('Tidak ada surat izin sah yang aktif hari ini.', 'ℹ️');
    return;
  }

  const lines = [`*REKAP IZIN RESMI KEAMANAN (${todayISO})*`, `Total Sah: ${items.length} santri`, ''];
  items.forEach((item, idx) => {
    lines.push(`${idx + 1}. ${item.nama} (${item.kelas}/${item.kamar}) — ${item.kategori}: ${item.alasan}`);
  });
  copyTextWithFallback(lines.join('\n'), 'Rekap izin sah hari ini disalin ke clipboard!');
}
