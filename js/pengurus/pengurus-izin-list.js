/**
 * pengurus-izin-list.js - Daftar Surat Izin, Kepulangan & Salin WA
 */
function konfirmasiKembaliIzin(izinId) {
  const item = suratIzinMap && suratIzinMap[izinId];
  if (!item || !db) return;
  if (!confirm(`Konfirmasi bahwa ${item.nama || item.pin} sudah kembali ke pondok sekarang?`)) return;

  const wib = PPNURules.getWIBTime();
  const root = PPNUConfig.ROOT_PATH;
  const updates = {};
  updates[`${root}/suratIzinList/${izinId}/manualReturnedAt`] = wib.dateISO;
  updates[`${root}/suratIzinList/${izinId}/manualReturnedTime`] = wib.timeStr;
  updates[`${root}/suratIzinList/${izinId}/updatedAt`] = new Date().toISOString();

  db.ref().update(updates)
    .then(() => {
      suratIzinMap[izinId].manualReturnedAt = wib.dateISO;
      suratIzinMap[izinId].manualReturnedTime = wib.timeStr;
      try { localStorage.setItem('ppnu_cached_suratIzinList', JSON.stringify(suratIzinMap)); } catch (err) {}
      schedulePengurusRender();
      showToast(`${item.nama || item.pin} ditandai Sudah Kembali (${wib.timeStr})`, '✅');
    })
    .catch(err => {
      console.error('Gagal konfirmasi kembali:', err);
      showToast('Gagal menyimpan konfirmasi kembali', '❌');
    });
}

function batalkanSuratIzin(izinId) {
  const item = suratIzinMap && suratIzinMap[izinId];
  if (!item || !db) return;
  if (!confirm(`Batalkan & hapus surat izin milik ${item.nama || item.pin} (${item.tglMulai} s.d. ${item.tglSelesai})?\nSesi di zona aktif akan dikosongkan dari izin ini.`)) return;

  const root = PPNUConfig.ROOT_PATH;
  const updates = {};
  updates[`${root}/suratIzinList/${izinId}`] = null;

  (Array.isArray(item.keys) ? item.keys : []).forEach(key => {
    const parts = key.split('__');
    const [kPin, dISO, kSess, kCat] = parts;
    if (!dISO || PPNUStorageAdapter.isDateFrozen(dISO)) return;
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

  if (takzirIzinMap && takzirIzinMap[izinId] && !takzirIzinMap[izinId].selesai) {
    updates[`${root}/takzirIzinList/${izinId}`] = null;
  }

  db.ref().update(updates)
    .then(() => {
      delete suratIzinMap[izinId];
      try { localStorage.setItem('ppnu_cached_suratIzinList', JSON.stringify(suratIzinMap)); } catch (err) {}
      schedulePengurusRender();
      showToast(`Surat izin ${item.nama || item.pin} dibatalkan.`, '🗑️');
    })
    .catch(err => {
      console.error('Gagal batalkan surat izin:', err);
      showToast('Gagal membatalkan surat izin', '❌');
    });
}

function beriTakzirTelatIzin(izinId) {
  const item = suratIzinMap && suratIzinMap[izinId];
  if (!item || !db) return;
  const todayISO = PPNURules.getWIBTime().dateISO;
  const ret = PPNUStorageAdapter.evaluateIzinReturnStatus({
    izin: item,
    todayISO,
    asramaMatrix: asramaMatrixData,
    mdnuMatrix: mdnuMatrixData,
  });

  const defaultHukuman = `Terlambat kembali ${ret.daysLate || 1} hari (batas izin ${item.tglSelesai})`;
  const hukuman = prompt(`Catat hukuman takzir untuk ${item.nama || item.pin}:\n(${defaultHukuman})`, defaultHukuman);
  if (hukuman === null) return;

  const cleanHukuman = hukuman.trim() || defaultHukuman;
  const payload = {
    id: izinId,
    pin: item.pin,
    nama: item.nama || item.pin,
    kelas: item.kelas || '-',
    kamar: item.kamar || '-',
    noIzin: item.noIzin || '',
    tglMulai: item.tglMulai || '',
    tglSelesai: item.tglSelesai || '',
    daysLate: ret.daysLate || 1,
    alasanIzin: item.alasan || '',
    hukuman: cleanHukuman,
    selesai: false,
    dicatatPada: new Date().toISOString(),
    dicatatOleh: 'Pos Keamanan Pondok',
  };

  const root = PPNUConfig.ROOT_PATH;
  const updates = {};
  updates[`${root}/takzirIzinList/${izinId}`] = payload;

  db.ref().update(updates)
    .then(() => {
      takzirIzinMap[izinId] = payload;
      try { localStorage.setItem('ppnu_cached_takzirIzinList', JSON.stringify(takzirIzinMap)); } catch (err) {}
      schedulePengurusRender();
      showToast(`${item.nama || item.pin} masuk daftar Buku Takzir!`, '⚖️');
    })
    .catch(err => {
      console.error('Gagal catat takzir izin:', err);
      showToast('Gagal mencatat takzir ke Cloud', '❌');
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
      try { localStorage.setItem('ppnu_cached_takzirIzinList', JSON.stringify(takzirIzinMap)); } catch (err) {}
      schedulePengurusRender();
      showToast(`Takzir ${item.nama || item.pin} ditandai selesai.`, '✅');
    })
    .catch(err => {
      console.error('Gagal selesaikan takzir izin:', err);
      showToast('Gagal memperbarui status takzir', '❌');
    });
}

function setIzinQuickFilter(filter) {
  izinQuickFilter = filter || 'all';
  updateIzinFilterButtons();
  renderIzinList();
}

function updateIzinFilterButtons() {
  const map = {
    all: { id: 'btnIzinFilterAll', active: 'text-left p-3 rounded-2xl border-2 border-slate-900 bg-slate-900 text-white shadow-2xs transition active:scale-[0.98]', idle: 'text-left p-3 rounded-2xl border border-slate-200 bg-white text-slate-900 hover:bg-slate-50 shadow-2xs transition active:scale-[0.98]' },
    hari_ini: { id: 'btnIzinFilterHariIni', active: 'text-left p-3 rounded-2xl border-2 border-emerald-700 bg-emerald-700 text-white shadow-2xs transition active:scale-[0.98]', idle: 'text-left p-3 rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100/70 shadow-2xs transition active:scale-[0.98]' },
    diluar: { id: 'btnIzinFilterDiLuar', active: 'text-left p-3 rounded-2xl border-2 border-amber-600 bg-amber-600 text-white shadow-2xs transition active:scale-[0.98]', idle: 'text-left p-3 rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100/70 shadow-2xs transition active:scale-[0.98]' },
    telat: { id: 'btnIzinFilterTelat', active: 'text-left p-3 rounded-2xl border-2 border-rose-700 bg-rose-700 text-white shadow-2xs transition active:scale-[0.98]', idle: 'text-left p-3 rounded-2xl border border-rose-200 bg-rose-50 text-rose-900 hover:bg-rose-100/70 shadow-2xs transition active:scale-[0.98]' },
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
          hari_ini: 'text-[10px] font-bold uppercase tracking-wider text-emerald-700',
          diluar: 'text-[10px] font-bold uppercase tracking-wider text-amber-700',
          telat: 'text-[10px] font-bold uppercase tracking-wider text-rose-700',
        };
        lbl.className = idleLblMap[k];
      }
    }
  });
}

function updateIzinLateBadgeCount() {
  const todayISO = PPNURules.getWIBTime().dateISO;
  let lateCount = 0;
  Object.values(suratIzinMap || {}).forEach(item => {
    if (!item || !item.pin) return;
    const ret = PPNUStorageAdapter.evaluateIzinReturnStatus({
      izin: item,
      todayISO,
      asramaMatrix: asramaMatrixData,
      mdnuMatrix: mdnuMatrixData,
    });
    if (ret.code === 'belum_kembali_telat') lateCount++;
  });

  const badge = document.getElementById('badgeIzinLateCount');
  const mobBadge = document.getElementById('mobBadgeIzinLateCount');
  if (badge) {
    badge.innerText = lateCount;
    badge.classList.toggle('hidden', lateCount <= 0);
  }
  if (mobBadge) {
    mobBadge.innerText = lateCount;
    mobBadge.classList.toggle('hidden', lateCount <= 0);
  }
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
  const isExempt = isSantriExemptAsrama(item.pin);
  return isExempt ? 'Seharian (Khusus MDNU)' : 'Seharian Penuh';
}

function renderIzinList() {
  const container = document.getElementById('izinListContainer');
  if (!container) return;

  updateIzinFilterButtons();
  updateIzinLateBadgeCount();

  const todayISO = PPNURules.getWIBTime().dateISO;
  const monthFilter = document.getElementById('selectIzinMonth')?.value || 'all';
  const katFilter = document.getElementById('selectIzinKategori')?.value || 'all';
  const query = (document.getElementById('inputIzinSearch')?.value || '').toLowerCase().trim();

  const baseItems = Object.values(suratIzinMap || {}).filter(item => item && item.pin).map(item => {
    const ret = PPNUStorageAdapter.evaluateIzinReturnStatus({
      izin: item,
      todayISO,
      asramaMatrix: asramaMatrixData,
      mdnuMatrix: mdnuMatrixData,
    });
    const isActiveToday = Boolean(item.tglMulai && item.tglSelesai && item.tglMulai <= todayISO && todayISO <= item.tglSelesai);
    return { item, ret, isActiveToday };
  });

  // Terapkan filter Bulan & Kategori sebelum hitung 4 KPI kartu
  const scoped = baseItems.filter(({ item }) => {
    if (monthFilter !== 'all') {
      const mStart = (item.tglMulai || '').slice(0, 7);
      const mEnd = (item.tglSelesai || '').slice(0, 7);
      if (mStart !== monthFilter && mEnd !== monthFilter) return false;
    }
    if (katFilter !== 'all' && item.kategori !== katFilter) return false;
    return true;
  });

  let statAll = scoped.length;
  let statHariIni = 0;
  let statDiLuar = 0;
  let statTelat = 0;
  scoped.forEach(({ ret, isActiveToday }) => {
    if (isActiveToday) statHariIni++;
    if (ret.code === 'sedang_diluar') statDiLuar++;
    if (ret.code === 'belum_kembali_telat') statTelat++;
  });

  const elAll = document.getElementById('statIzinAll');
  const elHari = document.getElementById('statIzinHariIni');
  const elLuar = document.getElementById('statIzinDiLuar');
  const elTelat = document.getElementById('statIzinTelat');
  if (elAll) elAll.innerText = statAll;
  if (elHari) elHari.innerText = statHariIni;
  if (elLuar) elLuar.innerText = statDiLuar;
  if (elTelat) elTelat.innerText = statTelat;

  let filtered = scoped.filter(({ ret, isActiveToday }) => {
    if (izinQuickFilter === 'hari_ini') return isActiveToday;
    if (izinQuickFilter === 'diluar') return ret.code === 'sedang_diluar';
    if (izinQuickFilter === 'telat') return ret.code === 'belum_kembali_telat';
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

  // Prioritaskan Melewati Batas & Sedang Di Luar di atas, lalu tanggal terbaru
  const priorityRank = { belum_kembali_telat: 0, sedang_diluar: 1, kembali_terlambat: 2, di_pondok: 3, kembali_tepat: 4, kembali_manual: 4 };
  filtered.sort((a, b) => {
    const pa = priorityRank[a.ret.code] !== undefined ? priorityRank[a.ret.code] : 5;
    const pb = priorityRank[b.ret.code] !== undefined ? priorityRank[b.ret.code] : 5;
    if (pa !== pb) return pa - pb;
    return String(b.item.updatedAt || b.item.tglMulai || '').localeCompare(String(a.item.updatedAt || a.item.tglMulai || ''));
  });

  if (filtered.length === 0) {
    const isEmptyStore = Object.keys(suratIzinMap || {}).length === 0;
    container.innerHTML = isEmptyStore
      ? `
        <div class="col-span-full p-8 text-center bg-white rounded-3xl border border-slate-200 space-y-2 shadow-2xs">
          <div class="text-3xl">📄</div>
          <div class="text-xs font-extrabold text-slate-800">Belum Ada Surat Izin Tercatat</div>
          <p class="text-[11px] text-slate-500">Surat izin yang diinput lewat Portal Keamanan tampil di sini dan langsung aktif ke absensi Asrama &amp; MDNU.</p>
        </div>
      `
      : `
        <div class="col-span-full p-8 text-center bg-white rounded-3xl border border-slate-200 space-y-2 shadow-2xs">
          <div class="text-3xl">📄</div>
          <div class="text-xs font-extrabold text-slate-800">Belum Ada Surat Izin di Filter Ini</div>
          <p class="text-[11px] text-slate-500">Klik <b>+ Input Surat Izin Baru</b> untuk mencatat izin santri dan langsung mensinkronkannya ke absen.</p>
        </div>
      `;
    return;
  }

  let html = '';
  filtered.forEach(({ item, ret }) => {
    const sId = escapeJs(String(item.id || ''));
    let borderCls = 'border-slate-200 bg-white';
    let statusBadge = `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">🏫 ${escapeHtml(ret.label)}</span>`;

    if (ret.code === 'sedang_diluar') {
      borderCls = 'border-amber-300 bg-amber-50/25';
      statusBadge = `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">🚌 Sedang Di Luar</span>`;
    } else if (ret.code === 'belum_kembali_telat') {
      borderCls = 'border-rose-300 bg-rose-50/40';
      statusBadge = `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 animate-pulse">🚨 Melewati Batas (+${ret.daysLate} hr)</span>`;
    } else if (ret.code === 'kembali_terlambat') {
      borderCls = 'border-orange-300 bg-orange-50/30';
      statusBadge = `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-100 text-orange-900 border border-orange-200">⚠️ Kembali Telat (+${ret.daysLate} hr)</span>`;
    } else if (ret.code === 'kembali_tepat' || ret.code === 'kembali_manual') {
      borderCls = 'border-emerald-200 bg-white';
      statusBadge = `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">✅ ${escapeHtml(ret.label)}</span>`;
    }

    const scanNote = ret.scanInfo
      ? `<div class="text-[10px] font-mono text-emerald-800 bg-emerald-50 border border-emerald-100 px-2.5 py-1 rounded-lg">Bukti Kembali: <b>${escapeHtml(ret.scanInfo.dateISO)}</b>${ret.scanInfo.time ? ' &bull; ' + escapeHtml(ret.scanInfo.time) : ''} (${escapeHtml(ret.scanInfo.source)})</div>`
      : '';

    const existingTakzir = takzirIzinMap && takzirIzinMap[item.id];
    const takzirBtnHtml = ret.isLate
      ? (existingTakzir
          ? (existingTakzir.selesai
              ? `<span class="px-2.5 py-1.5 rounded-xl bg-slate-100 text-slate-600 text-[10px] font-bold flex items-center justify-center">✓ Takzir Selesai</span>`
              : `<button type="button" onclick="switchTab('takzir')" class="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-indigo-100 hover:bg-indigo-200 text-indigo-900 text-[11px] font-bold transition">⚖️ Cek Takzir</button>`)
          : `<button type="button" onclick="beriTakzirTelatIzin('${sId}')" class="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-600 text-white text-[11px] font-bold transition shadow-2xs">⚖️ Beri Takzir</button>`)
      : '';

    const confirmReturnHtml = (item.keluarPondok && !item.manualReturnedAt && (ret.code === 'sedang_diluar' || ret.code === 'belum_kembali_telat'))
      ? `<button type="button" onclick="konfirmasiKembaliIzin('${sId}')" class="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-bold transition shadow-2xs">✓ Kembali</button>`
      : '';

    const dateLabel = item.tglMulai === item.tglSelesai ? item.tglMulai : `${item.tglMulai} s.d. ${item.tglSelesai} (${item.totalDays || 1} hr)`;
    const noSuratHtml = item.noIzin ? `<span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">No. ${escapeHtml(item.noIzin)}</span>` : '';

    html += `
      <div class="p-3.5 rounded-2xl border ${borderCls} shadow-2xs space-y-2.5 flex flex-col justify-between">
        <div class="space-y-2">
          <div class="flex items-start justify-between gap-2 flex-wrap">
            <div class="flex items-center gap-1.5 flex-wrap">
              ${noSuratHtml}
              <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-900 text-white">${escapeHtml(item.kategori || 'Izin')}</span>
            </div>
            ${statusBadge}
          </div>

          <div>
            <h4 class="text-sm font-extrabold text-slate-900 leading-snug">${escapeHtml(item.nama || item.pin)}</h4>
            <div class="text-[11px] font-mono text-slate-500 mt-0.5">
              PIN: <b>${escapeHtml(item.pin)}</b> &bull; Kls ${escapeHtml(item.kelas || '-')} &bull; Km. ${escapeHtml(item.kamar || '-')}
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
          </div>

          <div class="text-xs text-slate-700 bg-white border border-slate-200 rounded-xl px-2.5 py-2 leading-relaxed">
            <span class="text-[10px] font-bold text-slate-400 uppercase block">Alasan Izin</span>
            ${escapeHtml(item.alasan || '-')}
          </div>

          ${scanNote}
        </div>

        <div class="pt-1.5 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
          ${confirmReturnHtml}
          ${takzirBtnHtml}
          <button type="button" onclick="openModalIzin('${sId}')" class="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold transition">✏️ Edit</button>
          <button type="button" onclick="copySingleIzinWa('${sId}')" class="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold transition">📋 WA</button>
          <button type="button" onclick="batalkanSuratIzin('${sId}')" class="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold transition ml-auto">🗑️ Batal</button>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
}

function copyTextWithFallback(text, successMsg) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text)
      .then(() => showToast(successMsg, '📋'))
      .catch(() => fallbackCopyTextarea(text, successMsg));
  } else {
    fallbackCopyTextarea(text, successMsg);
  }
}

function fallbackCopyTextarea(text, successMsg) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast(successMsg, '📋');
  } catch (e) {
    showToast('Gagal menyalin ke clipboard', '❌');
  }
  document.body.removeChild(ta);
}

function copySingleIzinWa(izinId) {
  const item = suratIzinMap && suratIzinMap[izinId];
  if (!item) return;
  const todayISO = PPNURules.getWIBTime().dateISO;
  const ret = PPNUStorageAdapter.evaluateIzinReturnStatus({
    izin: item,
    todayISO,
    asramaMatrix: asramaMatrixData,
    mdnuMatrix: mdnuMatrixData,
  });
  const dateStr = item.tglMulai === item.tglSelesai ? item.tglMulai : `${item.tglMulai} s.d. ${item.tglSelesai}`;
  const lines = [
    `*SURAT IZIN SANTRI PPNU*`,
    item.noIzin ? `No. Surat: ${item.noIzin}` : null,
    `Nama: *${item.nama || item.pin}* (${item.pin})`,
    `Kelas / Kamar: ${item.kelas || '-'} / ${item.kamar || '-'}`,
    `Kategori: ${item.kategori || '-'}`,
    `Tanggal: ${dateStr}`,
    `Cakupan: ${formatIzinSessionScope(item)}`,
    `Status Kembali: ${ret.label}${ret.daysLate ? ` (+${ret.daysLate} hari)` : ''}`,
    `Alasan: ${item.alasan || '-'}`,
    `Pemberi Izin: ${item.pemberiIzin || 'Pos Keamanan Pondok'}`,
  ].filter(Boolean);
  copyTextWithFallback(lines.join('\n'), `Surat izin ${item.nama || item.pin} disalin!`);
}

function copyIzinHariIniWa() {
  const todayISO = PPNURules.getWIBTime().dateISO;
  const items = Object.values(suratIzinMap || {}).filter(item => {
    if (!item || !item.pin) return false;
    const ret = PPNUStorageAdapter.evaluateIzinReturnStatus({
      izin: item,
      todayISO,
      asramaMatrix: asramaMatrixData,
      mdnuMatrix: mdnuMatrixData,
    });
    const activeToday = Boolean(item.tglMulai && item.tglSelesai && item.tglMulai <= todayISO && todayISO <= item.tglSelesai);
    return activeToday || ret.code === 'sedang_diluar' || ret.code === 'belum_kembali_telat';
  });

  if (items.length === 0) {
    showToast('Tidak ada surat izin aktif atau terlambat hari ini.', 'ℹ️');
    return;
  }

  const lines = [`*REKAP IZIN KEAMANAN (${todayISO})*`, `Total: ${items.length} santri`, ''];
  items.forEach((item, idx) => {
    const ret = PPNUStorageAdapter.evaluateIzinReturnStatus({
      izin: item,
      todayISO,
      asramaMatrix: asramaMatrixData,
      mdnuMatrix: mdnuMatrixData,
    });
    const lateTxt = ret.code === 'belum_kembali_telat' ? ` [MELEWATI BATAS +${ret.daysLate} hr]` : (item.keluarPondok ? ` [${ret.label}]` : '');
    lines.push(`${idx + 1}. ${item.nama} (${item.kelas}/${item.kamar}) — ${item.kategori}${lateTxt}: ${item.alasan}`);
  });
  copyTextWithFallback(lines.join('\n'), 'Rekap izin hari ini disalin ke clipboard!');
}
