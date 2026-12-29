/**
 * admin-cell-editor.js - Modal Edit Sel, Bulk Session Editor & Ekspor Excel Admin
 */
function getFrozenDate() {
  return cloudFrozenUntilDate || (window.PPNUConfig && window.PPNUConfig.FROZEN_UNTIL_DATE) || (window.PPNU_CONFIG && window.PPNU_CONFIG.FROZEN_UNTIL_DATE) || '2026-11-30';
}

function getDbRoot() {
  return (window.PPNUConfig && window.PPNUConfig.ROOT_PATH) || (window.PPNU_CONFIG && window.PPNU_CONFIG.ROOT_PATH) || 'absensi_ppnu';
}

function openModalEditCell(category, pin, dateISO, sessionKey) {
  // Periksa gembok masa lalu
  const frozenDate = getFrozenDate();
  if (dateISO <= frozenDate) {
    alert(`Tanggal ${dateISO} terkunci mutlak (<= ${frozenDate}). Tidak dapat diubah!`);
    return;
  }

  const santri = getSantriMasterList().find(s => s.pin === pin);
  const santriName = santri ? (santri.name || santri.nama || pin) : pin;
  const matrix = (category === 'asrama') ? asramaMatrixData : mdnuMatrixData;
  const scanTime = matrix[pin]?.[dateISO]?.[sessionKey + '_time'] || '';

  activeCellEdit = { category, pin, dateISO, sessionKey, santriName, scanTime };
  document.getElementById('cellModalSantriNama').textContent = santriName;
  const scanDetail = scanTime ? ` • Tap: ${scanTime}` : '';
  document.getElementById('cellModalDetail').textContent = `${category.toUpperCase()} • ${sessionKey.toUpperCase()} • ${dateISO}${scanDetail}`;
  
  const modal = document.getElementById('modalEditCell');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function closeModalEditCell() {
  const modal = document.getElementById('modalEditCell');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
  activeCellEdit = null;
}

async function applyCellStatus(newStatus) {
  if (!activeCellEdit) return;
  const { category, pin, dateISO, sessionKey } = activeCellEdit;

  try {
    if (window.PPNUShared && PPNUShared.assertCloudOnline) PPNUShared.assertCloudOnline('mengubah sel presensi');
    const frozenDate = getFrozenDate();
    if (dateISO <= frozenDate) {
      alert(`Tanggal ${dateISO} terkunci mutlak!`);
      return;
    }

    const root = getDbRoot();
    const matrixName = (category === 'asrama') ? 'asramaMatrix' : 'mdnuMatrix';
    const detailKey = `${pin}__${dateISO}__${sessionKey}__${category}`;

    const updates = {};
    updates[`${root}/meta/lastUpdated`] = new Date().toISOString();

    if (newStatus === '-') {
      // Kosongkan / Netral: hapus semua catatan manual, izin, takzir & jam tap agar kembali ke evaluasi otomatis
      updates[`${root}/${matrixName}/${pin}/${dateISO}/${sessionKey}`] = null;
      updates[`${root}/${matrixName}/${pin}/${dateISO}/${sessionKey}_time`] = null;
      updates[`${root}/manualCellOverrides/${detailKey}`] = null;
      updates[`${root}/permissionDetailsMap/${detailKey}`] = null;
      updates[`${root}/takzirDetailsMap/${detailKey}`] = null;

      if (category === 'asrama' && asramaMatrixData[pin]?.[dateISO]) {
        delete asramaMatrixData[pin][dateISO][sessionKey];
        delete asramaMatrixData[pin][dateISO][sessionKey + '_time'];
      } else if (category === 'mdnu' && mdnuMatrixData[pin]?.[dateISO]) {
        delete mdnuMatrixData[pin][dateISO][sessionKey];
        delete mdnuMatrixData[pin][dateISO][sessionKey + '_time'];
      }
      if (manualCellOverrides) delete manualCellOverrides[detailKey];
      if (permissionDetailsMap) delete permissionDetailsMap[detailKey];
      if (takzirDetailsMap) delete takzirDetailsMap[detailKey];
    } else {
      updates[`${root}/${matrixName}/${pin}/${dateISO}/${sessionKey}`] = newStatus;
      updates[`${root}/manualCellOverrides/${detailKey}`] = newStatus;
      if (manualCellOverrides) manualCellOverrides[detailKey] = newStatus;

      if (newStatus !== 'H' && newStatus !== 'T') {
        updates[`${root}/${matrixName}/${pin}/${dateISO}/${sessionKey}_time`] = null;
        if (category === 'asrama' && asramaMatrixData[pin]?.[dateISO]) {
          delete asramaMatrixData[pin][dateISO][sessionKey + '_time'];
        } else if (category === 'mdnu' && mdnuMatrixData[pin]?.[dateISO]) {
          delete mdnuMatrixData[pin][dateISO][sessionKey + '_time'];
        }
      }
    }

    const targetDb = db || (adminFirebaseApp ? adminFirebaseApp.database() : null);
    if (targetDb) {
      await (window.PPNUShared ? PPNUShared.safeCloudUpdate(targetDb, updates, { actionLabel: 'mengubah sel presensi' }) : targetDb.ref().update(updates));
    }

    // Sinkronkan data memori lokal langsung
    if (category === 'asrama') {
      if (newStatus !== '-') {
        if (!asramaMatrixData[pin]) asramaMatrixData[pin] = {};
        if (!asramaMatrixData[pin][dateISO]) asramaMatrixData[pin][dateISO] = {};
        asramaMatrixData[pin][dateISO][sessionKey] = newStatus;
      }
      try {
        localStorage.setItem('ppnu_cached_asramaMatrix', JSON.stringify(asramaMatrixData));
        localStorage.setItem('ppnu_cached_manualCellOverrides', JSON.stringify(manualCellOverrides));
      } catch (e) {}
      renderAsramaSpreadsheet();
    } else {
      if (newStatus !== '-') {
        if (!mdnuMatrixData[pin]) mdnuMatrixData[pin] = {};
        if (!mdnuMatrixData[pin][dateISO]) mdnuMatrixData[pin][dateISO] = {};
        mdnuMatrixData[pin][dateISO][sessionKey] = newStatus;
      }
      try {
        localStorage.setItem('ppnu_cached_mdnuMatrix', JSON.stringify(mdnuMatrixData));
        localStorage.setItem('ppnu_cached_manualCellOverrides', JSON.stringify(manualCellOverrides));
      } catch (e) {}
      renderMDNUSpreadsheet();
    }
  } catch (err) {
    alert("Gagal menyimpan ke Firebase: " + err.message);
  }

  closeModalEditCell();
}

let bulkSessionState = null;

function openModalBulkSession(category, dateISO, sessionKey) {
  const frozenDate = getFrozenDate();
  if (dateISO <= frozenDate) {
    alert(`Tanggal ${dateISO} terkunci mutlak (<= ${frozenDate}). Tidak dapat diubah!`);
    return;
  }

  const parts = dateISO.split('-');
  const dayOfWeek = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])).getDay();
  const filterKelas = (category === 'asrama')
    ? (document.getElementById('selectKelasAsrama')?.value || 'all')
    : (document.getElementById('selectKelasMDNU')?.value || 'all');

  let list = getSantriMasterList().filter(s => s.pin && s.pin !== '-');
  if (filterKelas !== 'all') {
    list = list.filter(s => matchSantriClass(s, filterKelas));
  }

  const students = [];
  list.sort(compareSantri).forEach(s => {
    const pin = String(s.pin).toUpperCase().trim();
    const stAsr = String((statusSantriAsrama && statusSantriAsrama[pin]) || s.status || 'mukim').toLowerCase().trim();
    const stMdn = String((statusSantriMDNU && statusSantriMDNU[pin]) || '').toLowerCase().trim();
    if (stAsr === 'boyong' || stMdn === 'boyong' || s.status === 'boyong') return;

    if (window.PPNURules && window.PPNURules.isSantriCutiOnDate &&
        window.PPNURules.isSantriCutiOnDate(pin, category, dateISO, statusSantriAsrama, statusSantriMDNU, cutiSantri)) {
      return;
    }
    if (window.PPNURules && window.PPNURules.getDispensasiOnDate &&
        window.PPNURules.getDispensasiOnDate(pin, dateISO, dispensasiSantri)) {
      return;
    }

    const cell = (category === 'asrama')
      ? window.PPNURules.getAsramaCell({
          pin, dateISO, dayOfWeek,
          asramaMatrix: asramaMatrixData, mdnuMatrix: mdnuMatrixData,
          manualCellOverrides, permissionDetailsMap, specialLiburAsrama,
          settingMalamSabtuPerTanggal, holidaysData, statusSantriAsrama,
          tglMulaiLajuSantri, tanggalMulaiSantri, cutiSantri, dispensasiSantri,
        })
      : window.PPNURules.getMDNUCell({
          pin, dateISO, dayOfWeek,
          mdnuMatrix: mdnuMatrixData, asramaMatrix: asramaMatrixData,
          manualCellOverrides, permissionDetailsMap, settingMalamSabtuPerTanggal,
          holidaysData, tanggalMulaiSantri, statusSantriMDNU, cutiSantri, dispensasiSantri,
        });

    const rawVal = cell[sessionKey] || '-';
    if (category === 'asrama' && (rawVal === 'LAJU' || cell.isLaju)) return;
    if (rawVal === 'LIBUR' || rawVal === 'BELUM' || rawVal === 'BELUM_MULAI' || rawVal === 'KKN') return;

    const normStatus = ['H', 'I', 'A', 'T', 'K'].includes(rawVal) ? rawVal : '-';
    const scanTime = cell[`${sessionKey}_time`] || '';
    const permObj = permissionDetailsMap[`${pin}__${dateISO}__${sessionKey}__${category}`];
    const izinNote = permObj ? (typeof permObj === 'object' ? (permObj.alasan || 'Izin Resmi') : String(permObj)) : '';

    students.push({
      pin,
      nama: s.name || s.nama || pin,
      status: normStatus,
      initialStatus: normStatus,
      scanTime,
      izinNote,
      dirty: false
    });
  });

  bulkSessionState = { category, dateISO, sessionKey, filterKelas, students };
  const kelasLabel = filterKelas === 'all' ? 'Semua Kelas' : `Kelas ${filterKelas}`;
  document.getElementById('bulkModalSubtitle').textContent = `${category.toUpperCase()} • ${sessionKey.toUpperCase()} • ${dateISO} • ${kelasLabel}`;
  const searchEl = document.getElementById('inputBulkSearch');
  if (searchEl) searchEl.value = '';

  renderBulkSessionRows();
  const modal = document.getElementById('modalBulkSession');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function closeModalBulkSession() {
  const modal = document.getElementById('modalBulkSession');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
  bulkSessionState = null;
}

function setBulkStudentStatus(pin, newStatus) {
  if (!bulkSessionState) return;
  const item = bulkSessionState.students.find(s => s.pin === pin);
  if (!item) return;
  item.status = newStatus;
  item.dirty = (item.status !== item.initialStatus);
  renderBulkSessionRows();
}

function bulkFillEmpty(targetStatus) {
  if (!bulkSessionState) return;
  const q = (document.getElementById('inputBulkSearch')?.value || '').toLowerCase().trim();
  const targetList = q
    ? bulkSessionState.students.filter(s => s.nama.toLowerCase().includes(q) || s.pin.toLowerCase().includes(q))
    : bulkSessionState.students;
  let changed = 0;
  targetList.forEach(item => {
    if (!item.status || item.status === '-') {
      item.status = targetStatus;
      item.dirty = true;
      changed++;
    }
  });
  if (changed === 0) {
    alert(q
      ? 'Tidak ada santri berstatus kosong (-) yang cocok dengan pencarian.'
      : 'Tidak ada santri berstatus kosong (-) di daftar ini.');
    return;
  }
  renderBulkSessionRows();
}

function renderBulkSessionRows() {
  if (!bulkSessionState) return;
  const container = document.getElementById('bulkSessionListContainer');
  const summaryEl = document.getElementById('bulkModalSummary');
  const q = (document.getElementById('inputBulkSearch')?.value || '').toLowerCase().trim();

  const allStudents = bulkSessionState.students;
  const counts = { H: 0, I: 0, A: 0, T: 0, K: 0, '-': 0, dirty: 0 };
  allStudents.forEach(s => {
    counts[s.status] = (counts[s.status] || 0) + 1;
    if (s.dirty) counts.dirty++;
  });

  if (summaryEl) {
    summaryEl.innerHTML = `
      <div class="flex items-center gap-2 flex-wrap">
        <span class="text-emerald-700 font-bold">H:${counts.H}</span>
        <span class="text-amber-700 font-bold">I:${counts.I}</span>
        <span class="text-rose-700 font-bold">A:${counts.A}</span>
        <span class="text-indigo-700 font-bold">T:${counts.T}</span>
        <span class="text-teal-700 font-bold">K:${counts.K}</span>
        <span class="text-slate-500">Kosong:${counts['-']}</span>
      </div>
      <span class="font-bold ${counts.dirty > 0 ? 'text-sky-700' : 'text-slate-400'}">Diubah: ${counts.dirty}</span>
    `;
  }

  const filtered = q
    ? allStudents.filter(s => s.nama.toLowerCase().includes(q) || s.pin.toLowerCase().includes(q))
    : allStudents;

  if (!container) return;
  if (filtered.length === 0) {
    container.innerHTML = `<div class="py-8 text-center text-xs text-slate-400">Tidak ada santri yang cocok.</div>`;
    return;
  }

  const statuses = [
    { val: 'H', label: 'H', activeCls: 'bg-emerald-600 text-white border-emerald-600' },
    { val: 'I', label: 'I', activeCls: 'bg-amber-500 text-white border-amber-500' },
    { val: 'A', label: 'A', activeCls: 'bg-rose-600 text-white border-rose-600' },
    { val: 'T', label: 'T', activeCls: 'bg-indigo-600 text-white border-indigo-600' },
    { val: 'K', label: 'K', activeCls: 'bg-teal-600 text-white border-teal-600' },
    { val: '-', label: '-', activeCls: 'bg-slate-700 text-white border-slate-700' },
  ];

  container.innerHTML = filtered.map(s => {
    const metaLine = [
      s.scanTime ? `<span class="text-emerald-700 font-mono">Tap ${escapeHtml(s.scanTime)}</span>` : '',
      s.izinNote ? `<span class="text-amber-700 truncate">Izin: ${escapeHtml(s.izinNote)}</span>` : '',
      s.dirty ? `<span class="text-sky-700 font-bold">• Diubah</span>` : ''
    ].filter(Boolean).join(' &bull; ');

    return `
      <div class="p-2.5 rounded-2xl border ${s.dirty ? 'border-sky-300 bg-sky-50/30' : 'border-slate-200 bg-white'} flex items-center justify-between gap-2">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5">
            <span class="text-[10.5px] font-mono font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 shrink-0">${s.pin}</span>
            <span class="text-xs font-bold text-slate-900 truncate">${escapeHtml(s.nama)}</span>
          </div>
          ${metaLine ? `<div class="text-[10px] mt-0.5 flex items-center gap-1 flex-wrap">${metaLine}</div>` : ''}
        </div>
        <div class="flex items-center gap-1 shrink-0">
          ${statuses.map(st => {
            const isAct = (s.status === st.val);
            return `<button type="button" onclick="setBulkStudentStatus('${s.pin}', '${st.val}')" class="w-8 h-8 rounded-lg text-[11px] font-mono font-bold border transition ${isAct ? st.activeCls : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'}">${st.label}</button>`;
          }).join('')}
        </div>
      </div>
    `;
  }).join('');
}

async function saveBulkSession() {
  if (!bulkSessionState) return;
  const { category, dateISO, sessionKey, students } = bulkSessionState;
  const frozenDate = getFrozenDate();
  if (dateISO <= frozenDate) {
    alert(`Tanggal ${dateISO} terkunci mutlak!`);
    return;
  }

  const dirtyItems = students.filter(s => s.dirty);
  if (dirtyItems.length === 0) {
    closeModalBulkSession();
    alert('Tidak ada perubahan untuk disimpan.');
    return;
  }

  const btn = document.getElementById('btnSaveBulkSession');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Menyimpan...';
  }

  try {
    const root = getDbRoot();
    const matrixName = (category === 'asrama') ? 'asramaMatrix' : 'mdnuMatrix';
    const targetMatrix = (category === 'asrama') ? asramaMatrixData : mdnuMatrixData;
    const updates = {};
    updates[`${root}/meta/lastUpdated`] = new Date().toISOString();

    dirtyItems.forEach(item => {
      const pin = item.pin;
      const detailKey = `${pin}__${dateISO}__${sessionKey}__${category}`;

      if (item.status === '-') {
        updates[`${root}/${matrixName}/${pin}/${dateISO}/${sessionKey}`] = null;
        updates[`${root}/${matrixName}/${pin}/${dateISO}/${sessionKey}_time`] = null;
        updates[`${root}/manualCellOverrides/${detailKey}`] = null;
        updates[`${root}/permissionDetailsMap/${detailKey}`] = null;
        updates[`${root}/takzirDetailsMap/${detailKey}`] = null;

        if (targetMatrix[pin]?.[dateISO]) {
          delete targetMatrix[pin][dateISO][sessionKey];
          delete targetMatrix[pin][dateISO][sessionKey + '_time'];
        }
        if (manualCellOverrides) delete manualCellOverrides[detailKey];
        if (permissionDetailsMap) delete permissionDetailsMap[detailKey];
        if (takzirDetailsMap) delete takzirDetailsMap[detailKey];
      } else {
        updates[`${root}/${matrixName}/${pin}/${dateISO}/${sessionKey}`] = item.status;
        updates[`${root}/manualCellOverrides/${detailKey}`] = item.status;

        if (!targetMatrix[pin]) targetMatrix[pin] = {};
        if (!targetMatrix[pin][dateISO]) targetMatrix[pin][dateISO] = {};
        targetMatrix[pin][dateISO][sessionKey] = item.status;
        manualCellOverrides[detailKey] = item.status;

        if (item.status !== 'H' && item.status !== 'T') {
          updates[`${root}/${matrixName}/${pin}/${dateISO}/${sessionKey}_time`] = null;
          delete targetMatrix[pin][dateISO][sessionKey + '_time'];
        }
      }
    });

    if (window.PPNUShared && PPNUShared.assertCloudOnline) PPNUShared.assertCloudOnline('menyimpan perubahan sesi');
    const targetDb = db || (adminFirebaseApp ? adminFirebaseApp.database() : null);
    if (targetDb) {
      await (window.PPNUShared ? PPNUShared.safeCloudUpdate(targetDb, updates, { actionLabel: 'menyimpan perubahan sesi' }) : targetDb.ref().update(updates));
    }

    try {
      localStorage.setItem(category === 'asrama' ? 'ppnu_cached_asramaMatrix' : 'ppnu_cached_mdnuMatrix', JSON.stringify(targetMatrix));
      localStorage.setItem('ppnu_cached_manualCellOverrides', JSON.stringify(manualCellOverrides));
    } catch (e) {}

    closeModalBulkSession();
    if (category === 'asrama') renderAsramaSpreadsheet();
    else renderMDNUSpreadsheet();

    alert(`Berhasil menyimpan ${dirtyItems.length} perubahan sesi!`);
  } catch (err) {
    alert('Gagal menyimpan perubahan sesi: ' + err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Simpan Perubahan Sesi';
    }
  }
}

function exportToExcel(category) {
  if (typeof XLSX === 'undefined') {
    alert("Pustaka SheetJS belum selesai dimuat. Harap periksa koneksi internet.");
    return;
  }

  const monthVal = (category === 'asrama')
    ? document.getElementById('selectMonthAsrama').value
    : document.getElementById('selectMonthMDNU').value;

  const cfg = getNormalizedSemesterConfig();
  const todayISO = getAdminTodayISO();
  const isSingleMonth = /^\d{4}-\d{2}$/.test(String(monthVal || ''));
  const resolvedExp = (window.PPNUStorageAdapter && window.PPNUStorageAdapter.resolvePeriodDateRange)
    ? window.PPNUStorageAdapter.resolvePeriodDateRange(monthVal, category, cfg, todayISO, !isSingleMonth)
    : { mode: 'month' };
  const rawExportDates = (window.PPNUStorageAdapter && window.PPNUStorageAdapter.buildDateMetaForPeriod)
    ? window.PPNUStorageAdapter.buildDateMetaForPeriod(monthVal, category, cfg, todayISO, !isSingleMonth)
    : [];
  const exportDates = rawExportDates.map(d => ({
    dateISO: d.dateISO,
    label: (resolvedExp.mode === 'month') ? String(d.day).padStart(2, '0') : `${String(d.day).padStart(2, '0')}/${String(d.month).padStart(2, '0')}`,
    dayOfWeek: d.dayOfWeek,
  }));

  const exportStartISO = resolvedExp.minStartISO || '';
  const isPutriAsrActive = (category === 'asrama' && window.PPNUAsramaPutriRules)
    ? PPNUAsramaPutriRules.isActiveForPeriod(monthVal, cfg)
    : false;
  const filterStatusAsr = document.getElementById('selectStatusAsrama')?.value || 'mukim';
  const builtExp = (window.PPNUSemesterArchiveHelper && window.PPNUSemesterArchiveHelper.buildSpreadsheetSantriList)
    ? window.PPNUSemesterArchiveHelper.buildSpreadsheetSantriList({
        periodVal: monthVal,
        category,
        semesterConfig: cfg,
        semesterArchives,
        liveMasterList: getSantriMasterList(),
        statusSantriAsrama,
        statusSantriMDNU,
        tglMulaiLajuSantri,
        filterStatus: category === 'asrama' ? filterStatusAsr : 'all',
        periodStartISO: exportStartISO,
        isPutriAsrActive,
      })
    : { list: getSantriMasterList().filter(s => s.pin && s.pin !== '-' && !isSantriBoyong(s)), effectiveStatusAsrama: statusSantriAsrama, effectiveStatusMDNU: statusSantriMDNU };

  let santriList = builtExp.list;
  const effAsr = builtExp.effectiveStatusAsrama;
  const effMdn = builtExp.effectiveStatusMDNU;

  if (category === 'asrama') {
    const filterKelas = document.getElementById('selectKelasAsrama')?.value || 'all';
    if (filterKelas === 'putra') {
      santriList = santriList.filter(s => !(window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass && window.PPNUSantriStore.isPutriClass(s.pin)));
    } else if (filterKelas === 'putri') {
      santriList = santriList.filter(s => Boolean(window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass && window.PPNUSantriStore.isPutriClass(s.pin)));
    } else if (filterKelas !== 'all') {
      santriList = santriList.filter(s => matchSantriClass(s, filterKelas));
    }
  } else {
    const filterKelas = document.getElementById('selectKelasMDNU')?.value || 'all';
    if (filterKelas !== 'all') {
      santriList = santriList.filter(s => matchSantriClass(s, filterKelas));
    }
  }
  santriList.sort(compareSantri);

  const exportFilterKelasAsr = (category === 'asrama') ? (document.getElementById('selectKelasAsrama')?.value || 'all') : 'all';
  const asrExportKeys = (category === 'asrama' && window.PPNUAsramaPutriRules && PPNUAsramaPutriRules.getSessionKeysForFilter)
    ? PPNUAsramaPutriRules.getSessionKeysForFilter(exportFilterKelasAsr, isPutriAsrActive)
    : ['subuh', 'malam'];
  const asrShortColMap = { subuh: 'Sb', tahfidz: 'Th', maghrib: 'Mg', malam: 'Ml' };

  // Bangun Matrix Data Excel
  const headers = ['No', 'PIN', 'Nama Santri', 'Kelas'];
  exportDates.forEach(ed => {
    if (category === 'asrama') {
      asrExportKeys.forEach(k => headers.push(`${ed.label}/${asrShortColMap[k] || k}`));
    } else {
      headers.push(`${ed.label}/Sr`, `${ed.label}/P1`, `${ed.label}/P2`, `${ed.label}/P3`);
    }
  });
  headers.push('Total H', 'Total A', 'Total I', 'Total T', 'Total JP', '% Alpha');

  const rows = [headers];

  santriList.forEach((s, idx) => {
    let countH = 0, countI = 0, countA = 0, countT = 0;
    const row = [idx + 1, s.pin, s.name || s.nama || s.pin, s.kelas || '-'];

    exportDates.forEach(ed => {
      const dateISO = ed.dateISO;
      const dayOfWeek = ed.dayOfWeek;

      if (category === 'asrama') {
        const cell = (window.PPNURules && window.PPNURules.getAsramaCell)
          ? window.PPNURules.getAsramaCell({
              pin: s.pin,
              dateISO,
              dayOfWeek,
              asramaMatrix: asramaMatrixData,
              mdnuMatrix: mdnuMatrixData,
              manualCellOverrides,
              permissionDetailsMap,
              specialLiburAsrama,
              settingMalamSabtuPerTanggal,
              holidaysData,
              statusSantriAsrama: effAsr,
              tglMulaiLajuSantri,
              tanggalMulaiSantri,
              cutiSantri,
              dispensasiSantri,
            })
          : { subuh: '-', tahfidz: '-', maghrib: '-', malam: '-' };
        asrExportKeys.forEach(k => {
          const v = cell[k] || '-';
          if (v === 'H') countH++; else if (v === 'I') countI++; else if (v === 'A') countA++; else if (v === 'T') countT++;
          row.push(v);
        });
      } else {
        const cell = (window.PPNURules && window.PPNURules.getMDNUCell)
          ? window.PPNURules.getMDNUCell({
              pin: s.pin,
              dateISO,
              dayOfWeek,
              mdnuMatrix: mdnuMatrixData,
              asramaMatrix: asramaMatrixData,
              manualCellOverrides,
              permissionDetailsMap,
              settingMalamSabtuPerTanggal,
              holidaysData,
              tanggalMulaiSantri,
              statusSantriMDNU: effMdn,
              cutiSantri,
              dispensasiSantri,
            })
          : { sore: '-', pel1: '-', pel2: '-', pel3: '-' };
        const sr = cell.sore || '-';
        const p1 = cell.pel1 || '-';
        const p2 = cell.pel2 || '-';
        const p3 = cell.pel3 || '-';
        [sr, p1, p2, p3].forEach(v => {
          if (v === 'H') countH++; else if (v === 'I') countI++; else if (v === 'A') countA++; else if (v === 'T') countT++;
        });
        row.push(sr, p1, p2, p3);
      }
    });

    const totalJP = countH + countA + countI + countT;
    const totalAlphaWithTakzir = countA + countT;
    const alphaFmt = (window.PPNUStorageAdapter && window.PPNUStorageAdapter.formatAlphaPercent)
      ? window.PPNUStorageAdapter.formatAlphaPercent(totalAlphaWithTakzir, totalJP)
      : { label: `${totalJP > 0 ? Math.round((totalAlphaWithTakzir / totalJP) * 100) : 0}%` };

    row.push(countH, countA, countI, countT, totalJP, alphaFmt.label);
    rows.push(row);
  });

  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `Rekap_${category.toUpperCase()}`);

  let fileTag = monthVal;
  if (monthVal === 'all') fileTag = 'GABUNGAN_1TAHUN';
  else if (String(monthVal || '').startsWith('sem:')) fileTag = String(monthVal).slice(4).toUpperCase();
  const fileName = `Rekap_Presensi_${category.toUpperCase()}_${fileTag}.xlsx`;
  XLSX.writeFile(wb, fileName);
}
