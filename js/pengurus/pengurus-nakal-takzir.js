/**
 * pengurus-nakal-takzir.js - Meja Santri Nakal & Buku Takzir
 */
let userSelectedNakalPeriode = false;
let userSelectedTakzirPeriode = false;

function _populatePengurusPeriodSelect(selectId, manualPicked) {
  const sel = document.getElementById(selectId);
  if (!sel) return;
  const cfg = getNormalizedSemesterConfig();
  const built = (window.PPNUSemesterArchiveHelper && window.PPNUSemesterArchiveHelper.buildSimplePeriodOptions)
    ? window.PPNUSemesterArchiveHelper.buildSimplePeriodOptions({ config: cfg, includeMonths: false, allLabel: 'Semua Periode' })
    : { defaultVal: 'all', options: [{ value: 'all', label: 'Semua Periode' }] };
  const targetVal = manualPicked ? (sel.value || built.defaultVal) : built.defaultVal;
  sel.innerHTML = built.options.map(o => `<option value="${escapeHtml(o.value)}">${escapeHtml(o.label)}</option>`).join('');
  sel.value = built.options.some(o => o.value === targetVal) ? targetVal : built.defaultVal;
}

function populateNakalTakzirPeriodeOptions() {
  _populatePengurusPeriodSelect('selectNakalPeriode', userSelectedNakalPeriode);
  _populatePengurusPeriodSelect('selectTakzirPeriode', userSelectedTakzirPeriode);
}

function handleNakalPeriodChange() {
  userSelectedNakalPeriode = true;
  updateNakalBadge();
  renderNakalList();
}

function setNakalPeriodeAll() {
  const sel = document.getElementById('selectNakalPeriode');
  if (sel) sel.value = 'all';
  userSelectedNakalPeriode = true;
  updateNakalBadge();
  renderNakalList();
}

function handleTakzirPeriodChange() {
  userSelectedTakzirPeriode = true;
  updateTakzirBadgeCount();
  renderTakzirList();
}

function setTakzirPeriodeAll() {
  const sel = document.getElementById('selectTakzirPeriode');
  if (sel) sel.value = 'all';
  userSelectedTakzirPeriode = true;
  updateTakzirBadgeCount();
  renderTakzirList();
}

function getScopedNakalKeys() {
  const allKeys = Object.keys(penangguhanData || {}).sort((a, b) => {
    const aItem = penangguhanData[a] || {};
    const bItem = penangguhanData[b] || {};
    return String(bItem.tanggal || '').localeCompare(String(aItem.tanggal || ''))
      || String(bItem.waktuDicatat || '').localeCompare(String(aItem.waktuDicatat || ''));
  });
  const periodVal = document.getElementById('selectNakalPeriode')?.value || 'all';
  if (periodVal === 'all') return { keys: allKeys, totalAll: allKeys.length, periodVal };
  const cfg = getNormalizedSemesterConfig();
  const helper = window.PPNUSemesterArchiveHelper;
  const keys = allKeys.filter(k => {
    const item = penangguhanData[k] || {};
    return (helper && helper.isDateRangeInPeriod)
      ? helper.isDateRangeInPeriod(item.tanggal, item.tanggal, periodVal, cfg, { capAtToday: false })
      : true;
  });
  return { keys, totalAll: allKeys.length, periodVal };
}

function updateNakalBadge() {
  const { keys } = getScopedNakalKeys();
  const badge = document.getElementById('badgeNakalCount');
  if (badge) badge.classList.toggle('hidden', keys.length === 0);
}

function renderNakalList() {
  const container = document.getElementById('nakalListContainer');
  if (!container) return;

  const { keys, totalAll, periodVal } = getScopedNakalKeys();
  const summaryEl = document.getElementById('nakalPeriodSummary');
  if (summaryEl) {
    if (periodVal === 'all') {
      summaryEl.textContent = `Total ${totalAll} kasus tercatat`;
    } else if (totalAll > keys.length) {
      summaryEl.textContent = `${keys.length} kasus di periode ini (${totalAll - keys.length} kasus di periode lain)`;
    } else {
      summaryEl.textContent = `${keys.length} kasus di periode ini`;
    }
  }

  if (keys.length === 0) {
    if (totalAll > 0 && periodVal !== 'all') {
      container.innerHTML = `
        <div class="col-span-full p-8 text-center bg-white rounded-3xl border border-amber-200 space-y-3 shadow-sm">
          <div class="text-3xl">📂</div>
          <div class="text-xs font-extrabold text-slate-800">Tidak Ada Kasus Baru di Periode Ini</div>
          <p class="text-[11px] text-slate-600 max-w-sm mx-auto">
            Masih terdapat <b>${totalAll} kasus lama</b> di semester/periode lain yang belum diselesaikan.
          </p>
          <button type="button" onclick="setNakalPeriodeAll()" class="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition shadow-sm">
            Lihat Semua Periode (${totalAll} kasus lama)
          </button>
        </div>
      `;
      return;
    }
    container.innerHTML = `
      <div class="col-span-full p-8 text-center bg-white rounded-3xl border border-slate-200 space-y-2 shadow-sm">
        <div class="text-3xl">🕊️</div>
        <div class="text-xs font-extrabold text-slate-800">Meja Bersih Tanpa Pelanggaran</div>
        <p class="text-[11px] text-slate-500 max-w-xs mx-auto">
          Tidak ada catatan santri titip absen atau bolos kelas yang dilaporkan ustadz. Situasi aman terkendali!
        </p>
      </div>
    `;
    return;
  }

  let html = '';
  keys.forEach(k => {
    const item = penangguhanData[k] || {};
    html += `
      <div class="p-3.5 rounded-2xl bg-white border border-rose-200 shadow-sm space-y-3">
        <div class="flex items-start justify-between gap-2">
          <div>
            <span class="text-[9px] font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
              <span class="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse"></span> Terdeteksi Bolos Kelas
            </span>
            <h4 class="text-xs font-bold text-slate-900 mt-1">${escapeHtml(item.nama || item.pin)}</h4>
            <div class="text-[10px] text-slate-500 mt-0.5 font-mono">
              PIN: <b>${escapeHtml(item.pin)}</b> &bull; Tanggal: <b>${escapeHtml(item.tanggal)}</b> &bull; Sesi: <b>${escapeHtml(item.sesi)}</b>
            </div>
          </div>
        </div>

        <!-- BUKTI ANOMALI -->
        <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[10.5px] space-y-1">
          <div class="flex items-center justify-between text-slate-600">
            <span>Scan Fingerprint Lorong:</span>
            <span class="font-mono font-bold text-emerald-700">${item.scanTime ? 'Pukul ' + escapeHtml(item.scanTime) + ' WIB' : 'Terekam Mesin'}</span>
          </div>
          <div class="flex items-center justify-between text-rose-700 font-bold">
            <span>Vonis Ustadz di Kelas:</span>
            <span>${item.statusVonis === 'T' ? '⚠️ Takzir Kelas' : '❌ Alpha (Bolos)'}</span>
          </div>
          <div class="text-[10px] text-slate-400 italic pt-0.5">
            "${escapeHtml(item.alasan || 'Tap sidik jari di mesin lorong tetapi tidak masuk kelas.')}"
          </div>
        </div>

        <!-- AKSI PENGURUS KEAMANAN -->
        <div class="grid grid-cols-2 gap-2 text-xs">
          <button type="button" onclick="beriTakzirSantriNakal('${escapeJs(k)}', '${escapeJs(item.pin)}', '${escapeJs(item.nama || item.pin)}')" class="touch-target py-2 rounded-xl bg-indigo-700 hover:bg-indigo-600 text-white font-bold transition flex items-center justify-center gap-1">
            <span>⚖️ Catat ke Buku Takzir</span>
          </button>
          <button type="button" onclick="selesaikanSantriNakal('${escapeJs(k)}')" class="touch-target py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold border border-slate-200 transition flex items-center justify-center gap-1">
            <span>✓ Selesaikan Kasus</span>
          </button>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
}

function selesaikanSantriNakal(alertKey) {
  if (!confirm('Tandai kasus ini sudah selesai dan hapus dari laporan meja nakal?')) return;
  if (!db) return;

  const root = PPNUConfig.ROOT_PATH;
  db.ref(`${root}/penangguhanSantri/${alertKey}`).remove()
    .then(() => {
      showToast('Laporan berhasil diselesaikan.', '✅');
    })
    .catch(err => {
      console.error('Gagal hapus alert:', err);
      showToast('Gagal memproses aksi', '❌');
    });
}

function beriTakzirSantriNakal(alertKey, pin, nama) {
  const item = penangguhanData[alertKey] || {};
  const cleanPin = PPNUStorageAdapter.sanitizePin(pin || item.pin);
  if (!cleanPin || !item.tanggal || !item.sesi) {
    showToast('Data laporan tidak lengkap (PIN/tanggal/sesi kosong).', '⚠️');
    return;
  }
  if (PPNUStorageAdapter.isDateFrozen(item.tanggal)) {
    alert(`Tanggal ${item.tanggal} terkunci mutlak.`);
    return;
  }
  const hukuman = prompt(`Masukkan bentuk takzir untuk ${nama || cleanPin} (${cleanPin}):\n(Contoh: Roan kamar mandi pondok / Setoran juz 30)`, 'Roan pembersihan pondok');
  if (!hukuman) return;

  if (!db) return;
  const root = PPNUConfig.ROOT_PATH;
  const kat = item.kategori || 'mdnu';
  const detailKey = `${cleanPin}__${item.tanggal}__${item.sesi}__${kat}`;
  const rootMat = (kat === 'asrama') ? 'asramaMatrix' : 'mdnuMatrix';
  const updates = {};

  updates[`${root}/${rootMat}/${cleanPin}/${item.tanggal}/${item.sesi}`] = 'T';
  updates[`${root}/manualCellOverrides/${detailKey}`] = 'T';
  updates[`${root}/takzirDetailsMap/${detailKey}`] = {
    hukuman,
    dicatatOleh: 'Meja Keamanan Pondok',
    waktu: new Date().toISOString()
  };
  updates[`${root}/permissionDetailsMap/${detailKey}`] = null;
  updates[`${root}/penangguhanSantri/${alertKey}`] = null;
  updates[`${root}/meta/lastUpdated`] = new Date().toISOString();

  db.ref().update(updates)
    .then(() => {
      showToast(`Takzir resmi dicatat untuk ${nama || cleanPin}`, '⚖️');
    })
    .catch(err => {
      console.error('Gagal simpan takzir:', err);
      showToast('Gagal memproses takzir', '❌');
    });
}

function getActiveTakzirList() {
  const listTakzir = [];
  const seen = new Set();

  // Pre-index manualCellOverrides sekali agar tidak meloop di dalam pins.forEach
  const ovrIndex = { mdnu: {}, asrama: {} };
  Object.entries(manualCellOverrides || {}).forEach(([ovrKey, val]) => {
    const parts = ovrKey.split('__');
    if (parts.length < 4) return;
    const [oPin, oTgl, , oKat] = parts;
    if (!oPin || !oTgl || (oKat !== 'mdnu' && oKat !== 'asrama')) return;
    if (val === 'T') {
      if (!ovrIndex[oKat][oPin]) ovrIndex[oKat][oPin] = new Set();
      ovrIndex[oKat][oPin].add(oTgl);
    }
  });

  ['mdnu', 'asrama'].forEach(kat => {
    const sourceMatrix = (kat === 'asrama') ? asramaMatrixData : mdnuMatrixData;
    const sessionKeys = (kat === 'asrama') ? ['subuh', 'tahfidz', 'maghrib', 'malam'] : ['sore', 'pel1', 'pel2', 'pel3'];
    const pins = new Set([...Object.keys(sourceMatrix || {}), ...Object.keys(ovrIndex[kat])]);

    pins.forEach(pin => {
      const pinData = sourceMatrix[pin] || {};
      const dateSet = new Set(Object.keys(pinData));
      if (ovrIndex[kat][pin]) ovrIndex[kat][pin].forEach(t => dateSet.add(t));

      dateSet.forEach(tgl => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) return;
        const isFrozen = Boolean(PPNUStorageAdapter.isDateFrozen(tgl));
        const daySessions = pinData[tgl] || {};

        sessionKeys.forEach(sesi => {
          const detailKey = `${pin}__${tgl}__${sesi}__${kat}`;
          const ovr = manualCellOverrides && manualCellOverrides[detailKey];
          const effectiveStatus = (ovr !== undefined) ? ovr : daySessions[sesi];
          if (effectiveStatus === 'T' && !seen.has(detailKey)) {
            const takzirObj = (takzirDetailsMap && takzirDetailsMap[detailKey]) || null;
            if (isFrozen && !takzirObj) return;
            seen.add(detailKey);
            const sObj = rawSantriList.find(s => String(s.pin).toUpperCase().trim() === pin);
            const legacyPerm = (permissionsMap && permissionsMap[detailKey]) || null;
            const hukuman = (takzirObj && (takzirObj.hukuman || takzirObj.alasan))
              || (legacyPerm && String(legacyPerm.alasan || '').startsWith('Takzir:') ? legacyPerm.alasan : '');
            listTakzir.push({
              pin,
              nama: sObj ? sObj.nama : pin,
              tanggal: tgl,
              sesi,
              kategori: kat,
              scanTime: daySessions[`${sesi}_time`] || '',
              hukuman,
              isFrozen,
            });
          }
        });
      });
    });
  });

  listTakzir.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  return listTakzir;
}

function getActiveTakzirIzinList() {
  return Object.values(takzirIzinMap || {})
    .filter(t => t && t.id && !t.selesai)
    .sort((a, b) => String(b.dicatatPada || '').localeCompare(String(a.dicatatPada || '')));
}

function getScopedTakzirData() {
  const allTakzir = getActiveTakzirList();
  const allTakzirIzin = getActiveTakzirIzinList();
  const totalAll = allTakzir.length + allTakzirIzin.length;
  const periodVal = document.getElementById('selectTakzirPeriode')?.value || 'all';
  if (periodVal === 'all') {
    return { listTakzir: allTakzir, listTakzirIzin: allTakzirIzin, totalScoped: totalAll, totalAll, periodVal };
  }
  const cfg = getNormalizedSemesterConfig();
  const helper = window.PPNUSemesterArchiveHelper;
  const inPeriod = (dateISO) => (helper && helper.isDateRangeInPeriod)
    ? helper.isDateRangeInPeriod(dateISO, dateISO, periodVal, cfg, { capAtToday: false })
    : true;
  const listTakzir = allTakzir.filter(item => inPeriod(item.tanggal));
  const listTakzirIzin = allTakzirIzin.filter(item => inPeriod(item.tglSelesai || String(item.dicatatPada || '').slice(0, 10)));
  return {
    listTakzir,
    listTakzirIzin,
    totalScoped: listTakzir.length + listTakzirIzin.length,
    totalAll,
    periodVal,
  };
}

function updateTakzirBadgeCount() {
  const { totalScoped } = getScopedTakzirData();
  const badgeCount = document.getElementById('badgeTakzirCount');
  if (badgeCount) badgeCount.innerText = totalScoped;
}

function renderTakzirList() {
  const container = document.getElementById('takzirListContainer');
  const badgeCount = document.getElementById('badgeTakzirCount');
  if (!container) return;

  const { listTakzir, listTakzirIzin, totalScoped, totalAll, periodVal } = getScopedTakzirData();
  if (badgeCount) badgeCount.innerText = totalScoped;

  const summaryEl = document.getElementById('takzirPeriodSummary');
  if (summaryEl) {
    if (periodVal === 'all') {
      summaryEl.textContent = `Total ${totalAll} tanggungan aktif`;
    } else if (totalAll > totalScoped) {
      summaryEl.textContent = `${totalScoped} tanggungan di periode ini (${totalAll - totalScoped} di periode lain)`;
    } else {
      summaryEl.textContent = `${totalScoped} tanggungan di periode ini`;
    }
  }

  if (totalScoped === 0) {
    if (totalAll > 0 && periodVal !== 'all') {
      container.innerHTML = `
        <div class="col-span-full p-8 text-center bg-white rounded-3xl border border-amber-200 space-y-3 shadow-sm">
          <div class="text-3xl">📂</div>
          <div class="text-xs font-extrabold text-slate-800">Tidak Ada Tanggungan di Periode Ini</div>
          <p class="text-[11px] text-slate-600 max-w-sm mx-auto">
            Masih terdapat <b>${totalAll} tanggungan takzir</b> pada semester/periode lain.
          </p>
          <button type="button" onclick="setTakzirPeriodeAll()" class="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition shadow-sm">
            Lihat Semua Periode (${totalAll} tanggungan)
          </button>
        </div>
      `;
      return;
    }
    container.innerHTML = `
      <div class="col-span-full p-8 text-center bg-white rounded-3xl border border-slate-200 space-y-2 shadow-sm">
        <div class="text-3xl">🎉</div>
        <div class="text-xs font-extrabold text-slate-800">Buku Takzir Bersih</div>
        <p class="text-[11px] text-slate-500">Tidak ada santri yang memiliki tanggungan hukuman takzir saat ini.</p>
      </div>
    `;
    return;
  }

  let html = '';

  listTakzirIzin.forEach(item => {
    const sId = escapeJs(String(item.id || ''));
    const noStr = item.noIzin ? ` &bull; Surat #${escapeHtml(item.noIzin)}` : '';
    html += `
      <div class="p-3.5 rounded-2xl bg-white border border-rose-200 shadow-sm space-y-2.5">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0 flex-1">
            <span class="text-[9px] font-bold text-rose-800 bg-rose-100 px-2 py-0.5 rounded-full">
              ⚖️ Takzir Kembali Terlambat (+${escapeHtml(item.daysLate || 1)} hr)
            </span>
            <h4 class="text-xs font-bold text-slate-900 mt-1">${escapeHtml(item.nama || item.pin)}</h4>
            <div class="text-[10px] text-slate-500 mt-0.5 font-mono">
              PIN: <b>${escapeHtml(item.pin)}</b> &bull; Kls ${escapeHtml(item.kelas || '-')} &bull; Batas: <b>${escapeHtml(item.tglSelesai || '-')}</b>${noStr}
            </div>
            <div class="text-[10.5px] text-rose-900 bg-rose-50/70 border border-rose-100 rounded-lg px-2 py-1 mt-1.5">
              <b>Hukuman / Catatan:</b> ${escapeHtml(item.hukuman || '-')}
            </div>
          </div>
        </div>

        <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] flex items-center justify-between gap-2">
          <span class="text-slate-500">Takzir Selesai?</span>
          <button type="button" onclick="selesaikanTakzirIzin('${sId}')" class="touch-target px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-xs transition shadow-sm flex items-center gap-1">
            <span>✓ Selesaikan Takzir</span>
          </button>
        </div>
      </div>
    `;
  });

  listTakzir.forEach(item => {
    const ketHtml = item.hukuman
      ? `<div class="text-[10.5px] text-indigo-800 bg-indigo-50/70 border border-indigo-100 rounded-lg px-2 py-1 mt-1.5"><b>Catatan:</b> ${escapeHtml(item.hukuman)}</div>`
      : '';
    const statusBadge = item.isFrozen
      ? `<span class="text-[9px] font-bold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-full">🔒 Arsip Terkunci (${escapeHtml(item.kategori.toUpperCase())})</span>`
      : `<span class="text-[9px] font-bold text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full">⚠️ Status Takzir Aktif (${escapeHtml(item.kategori.toUpperCase())})</span>`;
    const actionFooter = item.isFrozen
      ? `<div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[10.5px] text-slate-500">Tanggal terkunci &mdash; hubungi Admin untuk buka gembok jika akan dibebaskan.</div>`
      : `<div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] flex items-center justify-between">
          <span class="text-slate-500">Hukuman Takzir Selesai?</span>
          <button type="button" onclick="bebaskanTakzir('${escapeJs(item.pin)}', '${escapeJs(item.tanggal)}', '${escapeJs(item.sesi)}', '${escapeJs(item.kategori)}')" class="touch-target px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-xs transition shadow-sm flex items-center gap-1">
            <span>✓ Bebaskan (T &rarr; H)</span>
          </button>
        </div>`;
    html += `
      <div class="p-3.5 rounded-2xl bg-white border ${item.isFrozen ? 'border-slate-200' : 'border-indigo-200'} shadow-sm space-y-2.5">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0 flex-1">
            ${statusBadge}
            <h4 class="text-xs font-bold text-slate-900 mt-1">${escapeHtml(item.nama)}</h4>
            <div class="text-[10px] text-slate-500 mt-0.5 font-mono">
              PIN: <b>${escapeHtml(item.pin)}</b> &bull; ${escapeHtml(item.tanggal)} &bull; Sesi: <b>${escapeHtml(item.sesi.toUpperCase())}</b>
            </div>
            ${ketHtml}
          </div>
        </div>
        ${actionFooter}
      </div>
    `;
  });

  container.innerHTML = html;
}

function bebaskanTakzir(pin, dateISO, sessionKey, category) {
  const cleanPin = PPNUStorageAdapter.sanitizePin(pin);
  if (!cleanPin || !dateISO || !sessionKey) return;
  if (PPNUStorageAdapter.isDateFrozen(dateISO)) {
    alert(`Tanggal ${dateISO} berada pada arsip terkunci.`);
    return;
  }
  if (!confirm(`Bebaskan hukuman takzir untuk santri PIN ${cleanPin}? Status sesi akan diubah menjadi Hadir (H).`)) return;
  if (!db) return;

  const root = PPNUConfig.ROOT_PATH;
  const rootMat = (category === 'asrama') ? 'asramaMatrix' : 'mdnuMatrix';
  const detailKey = `${cleanPin}__${dateISO}__${sessionKey}__${category}`;
  const updates = {};
  updates[`${root}/${rootMat}/${cleanPin}/${dateISO}/${sessionKey}`] = 'H';
  updates[`${root}/manualCellOverrides/${detailKey}`] = 'H';
  updates[`${root}/takzirDetailsMap/${detailKey}`] = null;
  updates[`${root}/penangguhanSantri/${dateISO}__${cleanPin}__${sessionKey}`] = null;
  updates[`${root}/meta/lastUpdated`] = new Date().toISOString();

  // Bersihkan sisa entri takzir versi lama yang sempat masuk ke permissionDetailsMap
  const legacyPerm = permissionsMap && permissionsMap[detailKey];
  if (legacyPerm && String(legacyPerm.alasan || '').startsWith('Takzir:')) {
    updates[`${root}/permissionDetailsMap/${detailKey}`] = null;
  }

  db.ref().update(updates)
    .then(() => {
      showToast(`Takzir santri ${cleanPin} berhasil diputihkan ke Hadir`, '✅');
    })
    .catch(err => {
      console.error('Gagal bebaskan takzir:', err);
      showToast('Gagal memproses pembebasan takzir', '❌');
    });
}
