/**
 * admin-spreadsheet.js - Renderer Spreadsheet Asrama/MDNU, Edit Sel, Input Massal & Export Excel
 */
function buildAdminSpreadsheetDateList(periodVal, category, activePins, hideEmptyLibur) {
  const cfg = getNormalizedSemesterConfig();
  const todayISO = getAdminTodayISO();
  const isSingleMonth = /^\d{4}-\d{2}$/.test(String(periodVal || ''));
  const resolved = (window.PPNUStorageAdapter && window.PPNUStorageAdapter.resolvePeriodDateRange)
    ? window.PPNUStorageAdapter.resolvePeriodDateRange(periodVal, category, cfg, todayISO, !isSingleMonth)
    : { mode: 'month', label: periodVal };
  const rawDates = (window.PPNUStorageAdapter && window.PPNUStorageAdapter.buildDateMetaForPeriod)
    ? window.PPNUStorageAdapter.buildDateMetaForPeriod(periodVal, category, cfg, todayISO, !isSingleMonth)
    : [];

  const dateList = [];
  const dayNames = ['MIN', 'SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB'];
  rawDates.forEach(d => {
    const isHoliday = holidaysData && holidaysData[d.dateISO];
    let sessions = (category === 'asrama') ? ['subuh', 'malam'] : ['sore', 'pel1', 'pel2', 'pel3'];
    if (hideEmptyLibur) {
      sessions = sessions.filter(sessKey => {
        return activePins.some(pin => {
          let cell;
          if (category === 'asrama') {
            cell = (window.PPNURules && window.PPNURules.getAsramaCell)
              ? window.PPNURules.getAsramaCell({
                  pin,
                  dateISO: d.dateISO,
                  dayOfWeek: d.dayOfWeek,
                  asramaMatrix: asramaMatrixData,
                  mdnuMatrix: mdnuMatrixData,
                  manualCellOverrides,
                  permissionDetailsMap,
                  specialLiburAsrama,
                  settingMalamSabtuPerTanggal,
                  holidaysData,
                  statusSantriAsrama,
                  tglMulaiLajuSantri,
                  tanggalMulaiSantri,
                  cutiSantri,
                  dispensasiSantri,
                })
              : { subuh: '-', malam: '-' };
          } else {
            cell = (window.PPNURules && window.PPNURules.getMDNUCell)
              ? window.PPNURules.getMDNUCell({
                  pin,
                  dateISO: d.dateISO,
                  dayOfWeek: d.dayOfWeek,
                  mdnuMatrix: mdnuMatrixData,
                  asramaMatrix: asramaMatrixData,
                  manualCellOverrides,
                  permissionDetailsMap,
                  settingMalamSabtuPerTanggal,
                  holidaysData,
                  tanggalMulaiSantri,
                  statusSantriMDNU,
                  cutiSantri,
                  dispensasiSantri,
                })
              : { sore: '-', pel1: '-', pel2: '-', pel3: '-' };
          }
          const v = cell[sessKey];
          return v !== 'LIBUR' && v !== 'LAJU' && v !== 'BELUM';
        });
      });
    }

    if (sessions.length > 0) {
      dateList.push({
        day: d.day,
        month: d.month,
        dateISO: d.dateISO,
        dayOfWeek: d.dayOfWeek,
        dayName: dayNames[d.dayOfWeek],
        isJumat: (d.dayOfWeek === 5),
        isMinggu: (d.dayOfWeek === 0),
        isHoliday: !!isHoliday,
        holidayDesc: ((window.PPNURules && window.PPNURules.getHolidayDescription)
          ? window.PPNURules.getHolidayDescription(holidaysData, d.dateISO) + (window.PPNURules.getHolidaySessionLabels(holidaysData, d.dateISO) ? ' (' + window.PPNURules.getHolidaySessionLabels(holidaysData, d.dateISO) + ')' : '')
          : (typeof isHoliday === 'string' ? isHoliday : (isHoliday && isHoliday.desc ? isHoliday.desc : ''))),
        sessions,
        displayLabel: (resolved.mode === 'month') ? `${d.day}` : d.displayLabel,
      });
    }
  });

  return { label: resolved.label, mode: resolved.mode, dateList };
}

function renderAsramaSpreadsheet() {
  const table = document.getElementById('tableAsrama');
  if (!table) return;

  const monthVal = document.getElementById('selectMonthAsrama').value; // '2026-10'
  const filterKelas = document.getElementById('selectKelasAsrama')?.value || 'all';
  const filterStatus = document.getElementById('selectStatusAsrama').value;
  const hideEmptyLibur = document.getElementById('chkHideEmptyAsrama').checked;

  // Filter santri
  let list = getSantriMasterList().filter(s => s.pin && s.pin !== '-');
  if (filterStatus === 'mukim') {
    list = list.filter(s => {
      const st = (statusSantriAsrama && statusSantriAsrama[s.pin]) || s.status;
      return st !== 'laju' && st !== 'kantin' && st !== 'boyong';
    });
  } else {
    list = list.filter(s => {
      const st = (statusSantriAsrama && statusSantriAsrama[s.pin]) || s.status;
      return st !== 'boyong';
    });
  }

  if (filterKelas !== 'all') {
    list = list.filter(s => matchSantriClass(s, filterKelas));
  }
  list.sort(compareSantri);

  // Hitung activePins SEBELUM filter pencarian agar kolom aktif tidak ikut tersembunyi
  const activePinsAsr = list.map(s => s.pin);
  const searchAsr = (document.getElementById('inputSearchAsrama')?.value || '').toLowerCase().trim();
  if (searchAsr) {
    list = list.filter(s => (s.name || s.nama || '').toLowerCase().includes(searchAsr) || (s.pin || '').toLowerCase().includes(searchAsr));
  }

  const { label: namaBulanLabel, dateList } = buildAdminSpreadsheetDateList(monthVal, 'asrama', activePinsAsr, hideEmptyLibur);

  const isSummaryOnlyAsr = (typeof isAdminSummaryPeriod === 'function')
    && isAdminSummaryPeriod(monthVal)
    && !(typeof adminShowDailyDetail !== 'undefined' && adminShowDailyDetail.asrama);
  if (typeof updateAdminBannerDetailToggle === 'function') {
    updateAdminBannerDetailToggle('asrama', monthVal, isSummaryOnlyAsr);
  }
  if (isSummaryOnlyAsr && typeof renderAdminSummaryTable === 'function') {
    renderAdminSummaryTable('asrama', table, list, monthVal, namaBulanLabel, dateList, filterKelas);
    return;
  }

  // Update Banner Asrama
  const bTitle = document.getElementById('bannerAsramaTitle');
  const bSub = document.getElementById('bannerAsramaSub');
  const labelKelasAsr = (filterKelas && filterKelas !== 'all') ? ` [KELAS ${filterKelas}]` : '';
  if (bTitle) bTitle.textContent = `REKAPITULASI ASRAMA PUTRA${labelKelasAsr} - ${namaBulanLabel.toUpperCase()}`;
  if (bSub) {
    bSub.textContent = dateList.length > 0
      ? `${dateList.length} Tanggal Aktif (${dateList[0].dateISO} s.d ${dateList[dateList.length - 1].dateISO})`
      : 'Belum ada data sesi pada periode ini';
  }

  // BUILD TABLE HEADER PERSIS WEB UTAMA
  let html = `<thead class="sticky-header">
    <tr>
      <th rowspan="2" class="col-pin sticky-col-pin font-black bg-emerald-100 text-emerald-950">PIN</th>
      <th rowspan="2" class="col-nama sticky-col-nama font-black border-r-thick bg-emerald-100 text-emerald-950">NAMA SANTRI</th>
      <th colspan="5" class="border-r-thick bg-emerald-200 text-emerald-950 font-black tracking-wider uppercase text-xs py-1.5">
        TOTAL REKAPITULASI
      </th>`;

  // Header Tanggal Asrama (Dynamic Colspan)
  dateList.forEach(d => {
    const bgHead = d.isHoliday ? 'bg-amber-200 text-amber-950' : (d.isJumat ? 'bg-amber-100 text-amber-950' : 'bg-emerald-100 text-emerald-950');
    const displayLabel = d.displayLabel || d.day;
    let malamSabtuSelector = '';
    if (d.isJumat) {
      const curVal = (settingMalamSabtuPerTanggal && settingMalamSabtuPerTanggal[d.dateISO]) || 'pel1';
      const isFrozen = (d.dateISO <= getFrozenDate());
      if (isFrozen) {
        const slotLabel = curVal === 'pel1' ? 'Jam 1' : (curVal === 'pel2' ? 'Jam 2' : 'Jam 3');
        malamSabtuSelector = `<div class="mt-0.5"><span class="text-[9px] font-bold text-amber-900 bg-amber-200/90 px-1 py-0.2 rounded-md leading-tight" title="Data Historis Terkunci">Mlm: ${slotLabel} 🧊</span></div>`;
      } else {
        malamSabtuSelector = `
          <div class="mt-0.5 flex flex-col items-center">
            <select onchange="ubahSettingMalamSabtuTanggal('${d.dateISO}', this.value)" title="Alokasi Jam Asrama Malam Sabtu" class="text-[9.5px] font-bold bg-white text-amber-950 border border-amber-400 rounded px-1 py-0.5 shadow-2xs cursor-pointer focus:ring-1 focus:ring-amber-500">
              <option value="pel1" ${curVal === 'pel1' ? 'selected' : ''}>Jam 1 (18:30)</option>
              <option value="pel2" ${curVal === 'pel2' ? 'selected' : ''}>Jam 2 (19:40)</option>
              <option value="pel3" ${curVal === 'pel3' ? 'selected' : ''}>Jam 3 (21:00)</option>
            </select>
          </div>`;
      }
    }
    html += `<th colspan="${d.sessions.length}" data-date="${d.dateISO}" class="${bgHead} border-r-thick py-1 px-1" title="${d.holidayDesc}">
      <span class="block text-xs font-black uppercase">${d.dayName}</span>
      <span class="block text-[10.5px] font-mono font-semibold">${displayLabel}</span>
      ${malamSabtuSelector}
    </th>`;
  });

  html += `</tr>
    <tr class="bg-emerald-50 text-[10.5px]">
      <th class="col-stat bg-[#cfe2f3] text-slate-800 font-bold" title="Hadir (H)">H</th>
      <th class="col-stat bg-[#cfe2f3] text-slate-800 font-bold" title="Alpha (A)">A</th>
      <th class="col-stat bg-[#cfe2f3] text-slate-800 font-bold" title="Izin (I)">I</th>
      <th class="col-stat bg-slate-100 text-slate-800 font-bold" title="Total Jam Pelajaran / Pertemuan">JP</th>
      <th class="col-pct border-r-thick bg-red-100 text-red-900 font-black" title="Persentase Alpha">%</th>`;

  dateList.forEach(d => {
    const isFrozenDate = (d.dateISO <= getFrozenDate());
    d.sessions.forEach((sess, sIdx) => {
      const isLast = (sIdx === d.sessions.length - 1);
      const borderThick = isLast ? 'border-r-thick' : '';
      let label = (sess === 'subuh') ? 'Subuh' : 'Malam';
      if (sess === 'malam' && d.isJumat) {
        const curVal = (settingMalamSabtuPerTanggal && settingMalamSabtuPerTanggal[d.dateISO]) || 'pel1';
        const slotName = curVal === 'pel1' ? 'J1' : (curVal === 'pel2' ? 'J2' : 'J3');
        label = `Malam (${slotName})`;
      }
      if (isFrozenDate) {
        html += `<th class="col-sesi bg-emerald-50 text-emerald-950 ${borderThick}">${label}</th>`;
      } else {
        html += `<th onclick="openModalBulkSession('asrama', '${d.dateISO}', '${sess}')" class="col-sesi bg-emerald-50 hover:bg-emerald-200/80 text-emerald-950 cursor-pointer transition select-none ${borderThick}" title="Klik untuk Input Massal 1 Sesi (${d.dateISO} • ${sess.toUpperCase()})"><span class="underline decoration-emerald-400/70 decoration-dotted underline-offset-2">${label}</span></th>`;
      }
    });
  });

  html += `</tr>
  </thead>
  <tbody>`;

  // BUILD TABLE BODY ROWS
  list.forEach((santri, idx) => {
    let countH = 0, countI = 0, countA = 0, totalJP = 0;
    const rowBg = idx % 2 === 0 ? 'bg-white' : 'bg-slate-50';

    const isLaju = (statusSantriAsrama[santri.pin] === 'laju' || statusSantriAsrama[santri.pin] === 'kantin');

    let sessionCells = '';
    dateList.forEach(d => {
      const cell = (window.PPNURules && window.PPNURules.getAsramaCell)
        ? window.PPNURules.getAsramaCell({
            pin: santri.pin,
            dateISO: d.dateISO,
            dayOfWeek: d.dayOfWeek,
            asramaMatrix: asramaMatrixData,
            mdnuMatrix: mdnuMatrixData,
            manualCellOverrides,
            permissionDetailsMap,
            specialLiburAsrama,
            settingMalamSabtuPerTanggal,
            holidaysData,
            statusSantriAsrama,
            tglMulaiLajuSantri,
            tanggalMulaiSantri,
            cutiSantri,
            dispensasiSantri,
          })
        : { subuh: '-', malam: '-', subuh_time: '', malam_time: '', isLaju: false };

      d.sessions.forEach((sess, sIdx) => {
        const isLast = (sIdx === d.sessions.length - 1);
        const borderThick = isLast ? 'border-r-thick' : '';
        const val = cell[sess];
        const scanTime = cell[sess + '_time'];

        if (val !== '-' && val !== 'LIBUR' && val !== 'LAJU' && val !== 'BELUM' && val !== 'BELUM_MULAI' && val !== 'K' && val !== 'KKN') {
          totalJP++;
          if (val === 'H') countH++;
          else if (val === 'I') countI++;
          else if (val === 'A') countA++;
        }

        const isManual = Boolean(cell[sess + '_manual']);
        const manualTitleSuffix = isManual ? ' (Saat ini: Input/Ubah Manual)' : '';
        if (cell.isLaju) {
          sessionCells += `<td class="col-sesi ${borderThick} select-none">${renderBadge(val, 'asrama', true, scanTime, isManual)}</td>`;
        } else {
          sessionCells += `<td class="col-sesi ${borderThick} cursor-pointer hover:bg-emerald-100/60 transition select-none" onclick="openModalEditCell('asrama', '${santri.pin}', '${d.dateISO}', '${sess}')" title="Klik untuk ubah presensi ${sess.toUpperCase()}${manualTitleSuffix}">${renderBadge(val, 'asrama', false, scanTime, isManual)}</td>`;
        }
      });
    });

    // Persentase Alpha 1 desimal & batas merah ketat >= 15%
    const alphaFmt = (window.PPNUStorageAdapter && window.PPNUStorageAdapter.formatAlphaPercent)
      ? window.PPNUStorageAdapter.formatAlphaPercent(countA, totalJP)
      : { label: `${totalJP > 0 ? Math.round((countA / totalJP) * 100) : 0}%`, isOverLimit: (totalJP > 0 && countA * 100 >= totalJP * 15) };
    const cellPercentClass = alphaFmt.isOverLimit ? 'bg-red-600 text-white font-black' : 'bg-white text-slate-800 font-semibold';

    const isCutiAsrNow = (statusSantriAsrama && statusSantriAsrama[santri.pin] === 'cuti');

    html += `<tr class="${rowBg} hover:bg-emerald-50/40 transition">
      <td class="col-pin sticky-col-pin font-mono font-bold text-slate-700">${santri.pin}</td>
      <td class="col-nama sticky-col-nama font-semibold text-slate-900 border-r-thick" title="${santri.name}">
        <div class="flex flex-col justify-center min-w-0">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="truncate">${santri.name}</span>
            ${isLaju ? '<span class="text-[9px] px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 font-extrabold border border-amber-300 shrink-0">LAJU</span>' : ''}
            ${isCutiAsrNow ? '<span class="text-[9px] px-1.5 py-0.2 rounded bg-sky-100 text-sky-800 font-extrabold border border-sky-300 shrink-0">CUTI</span>' : ''}
          </div>
          <span class="block sm:hidden text-[9px] font-mono font-bold text-slate-500 leading-tight">${santri.pin}</span>
        </div>
      </td>
      <td class="col-stat font-mono font-bold text-emerald-900 bg-emerald-50/40">${countH}</td>
      <td class="col-stat font-mono font-bold text-rose-900 bg-rose-50/40">${countA}</td>
      <td class="col-stat font-mono font-bold text-amber-900 bg-amber-50/40">${countI}</td>
      <td class="col-stat font-mono font-bold text-slate-800 bg-slate-100">${totalJP}</td>
      <td class="col-pct font-mono border-r-thick ${cellPercentClass}">${alphaFmt.label}</td>
      ${sessionCells}
    </tr>`;
  });

  if (list.length === 0) {
    const totalColsAsr = 7 + dateList.reduce((acc, d) => acc + d.sessions.length, 0);
    html += `<tr><td colspan="${totalColsAsr}" class="py-6 text-center text-slate-400 text-xs">Tidak ada santri yang cocok dengan pencarian/filter.</td></tr>`;
  }

  html += `</tbody>`;
  table.innerHTML = html;
}

function renderMDNUSpreadsheet() {
  const table = document.getElementById('tableMDNU');
  if (!table) return;

  const monthVal = document.getElementById('selectMonthMDNU').value; // '2026-10'
  const filterKelas = document.getElementById('selectKelasMDNU').value;
  const hideEmptyLibur = document.getElementById('chkHideEmptyMDNU').checked;

  // Filter santri
  let list = getSantriMasterList().filter(s => s.pin && s.pin !== '-');
  list = list.filter(s => ((statusSantriMDNU[s.pin] !== 'boyong') && s.status !== 'boyong'));
  if (filterKelas !== 'all') {
    list = list.filter(s => matchSantriClass(s, filterKelas));
  }
  list.sort(compareSantri);

  // Hitung activePins SEBELUM filter pencarian agar kolom aktif tidak ikut tersembunyi
  const activePinsMDN = list.map(s => s.pin);
  const searchMdn = (document.getElementById('inputSearchMDNU')?.value || '').toLowerCase().trim();
  if (searchMdn) {
    list = list.filter(s => (s.name || s.nama || '').toLowerCase().includes(searchMdn) || (s.pin || '').toLowerCase().includes(searchMdn));
  }

  const { label: namaBulanLabel, dateList } = buildAdminSpreadsheetDateList(monthVal, 'mdnu', activePinsMDN, hideEmptyLibur);

  const isSummaryOnlyMdn = (typeof isAdminSummaryPeriod === 'function')
    && isAdminSummaryPeriod(monthVal)
    && !(typeof adminShowDailyDetail !== 'undefined' && adminShowDailyDetail.mdnu);
  if (typeof updateAdminBannerDetailToggle === 'function') {
    updateAdminBannerDetailToggle('mdnu', monthVal, isSummaryOnlyMdn);
  }
  if (isSummaryOnlyMdn && typeof renderAdminSummaryTable === 'function') {
    renderAdminSummaryTable('mdnu', table, list, monthVal, namaBulanLabel, dateList, filterKelas);
    return;
  }

  // Update Banner MDNU
  const bTitle = document.getElementById('bannerMDNUTitle');
  const bSub = document.getElementById('bannerMDNUSub');
  const kelasLabel = (filterKelas === 'all') ? 'SEMUA KELAS' : `KELAS ${filterKelas}`;
  if (bTitle) bTitle.textContent = `TABEL REKAPITULASI MDNU PUTRA - ${kelasLabel} (${namaBulanLabel.toUpperCase()})`;
  if (bSub) {
    bSub.textContent = dateList.length > 0
      ? `${dateList.length} Tanggal Aktif (${dateList[0].dateISO} s.d ${dateList[dateList.length - 1].dateISO})`
      : 'Belum ada data sesi pada periode ini';
  }

  // BUILD TABLE HEADER MDNU PERSIS WEB UTAMA
  let html = `<thead class="sticky-header">
    <tr>
      <th rowspan="2" class="col-pin sticky-col-pin font-black bg-indigo-100 text-indigo-950">PIN</th>
      <th rowspan="2" class="col-nama sticky-col-nama font-black border-r-thick bg-indigo-100 text-indigo-950">NAMA SANTRI</th>
      <th colspan="5" class="border-r-thick bg-indigo-200 text-indigo-950 font-black tracking-wider uppercase text-xs py-1.5">
        TOTAL REKAPITULASI
      </th>`;

  // Header Tanggal MDNU (Dynamic Colspan)
  dateList.forEach(d => {
    const bgHead = d.isHoliday ? 'bg-amber-200 text-amber-950' : (d.isJumat ? 'bg-amber-100 text-amber-950' : 'bg-indigo-100 text-indigo-950');
    const displayLabel = d.displayLabel || d.day;
    let malamSabtuSelector = '';
    if (d.dayOfWeek === 5) {
      const curVal = (settingMalamSabtuPerTanggal && settingMalamSabtuPerTanggal[d.dateISO]) || 'pel1';
      const isFrozen = (d.dateISO <= getFrozenDate());
      if (isFrozen) {
        const slotLabel = curVal === 'pel1' ? 'Jam 1 Asr' : (curVal === 'pel2' ? 'Jam 2 Asr' : 'Jam 3 Asr');
        malamSabtuSelector = `<div class="mt-0.5"><span class="text-[9px] font-bold text-amber-900 bg-amber-200/90 px-1 py-0.2 rounded-md leading-tight" title="Data Historis Terkunci">Mlm: ${slotLabel} 🧊</span></div>`;
      } else {
        malamSabtuSelector = `
          <div class="mt-0.5 flex flex-col items-center">
            <select onchange="ubahSettingMalamSabtuTanggal('${d.dateISO}', this.value)" title="Alokasi Sesi Asrama Malam Sabtu" class="text-[9.5px] font-bold bg-white text-amber-950 border border-amber-400 rounded px-1 py-0.5 shadow-2xs cursor-pointer focus:ring-1 focus:ring-amber-500">
              <option value="pel1" ${curVal === 'pel1' ? 'selected' : ''}>Jam 1 (ke Asr)</option>
              <option value="pel2" ${curVal === 'pel2' ? 'selected' : ''}>Jam 2 (ke Asr)</option>
              <option value="pel3" ${curVal === 'pel3' ? 'selected' : ''}>Jam 3 (ke Asr)</option>
            </select>
          </div>`;
      }
    }
    html += `<th colspan="${d.sessions.length}" data-date="${d.dateISO}" class="${bgHead} border-r-thick py-1 px-1" title="${d.holidayDesc}">
      <span class="block text-xs font-black uppercase">${d.dayName}</span>
      <span class="block text-[10.5px] font-mono font-semibold">${displayLabel}</span>
      ${malamSabtuSelector}
    </th>`;
  });

  html += `</tr>
    <tr class="bg-indigo-50 text-[10.5px]">
      <th class="col-stat bg-[#cfe2f3] text-slate-800 font-bold" title="Hadir (H)">H</th>
      <th class="col-stat bg-[#cfe2f3] text-slate-800 font-bold" title="Alpha (A)">A</th>
      <th class="col-stat bg-[#cfe2f3] text-slate-800 font-bold" title="Izin (I)">I</th>
      <th class="col-stat bg-slate-100 text-slate-800 font-bold" title="Total Jam Pelajaran / Pertemuan">JP</th>
      <th class="col-pct border-r-thick bg-red-100 text-red-900 font-black" title="Persentase Alpha">%</th>`;

  dateList.forEach(d => {
    const isFrozenDate = (d.dateISO <= getFrozenDate());
    d.sessions.forEach((sess, sIdx) => {
      const isLast = (sIdx === d.sessions.length - 1);
      const borderThick = isLast ? 'border-r-thick' : '';
      let label = 'Sr';
      if (sess === 'pel1') label = 'P1';
      else if (sess === 'pel2') label = 'P2';
      else if (sess === 'pel3') label = 'P3';

      if (d.dayOfWeek === 5) {
        const curVal = (settingMalamSabtuPerTanggal && settingMalamSabtuPerTanggal[d.dateISO]) || 'pel1';
        if (sess === curVal) {
          label = `<span class="text-rose-700 font-bold" title="Slot ini dipinjam Asrama (Libur di MDNU)">${label} (Asr)</span>`;
        }
      }
      if (isFrozenDate) {
        html += `<th class="col-sesi bg-indigo-50 text-indigo-950 ${borderThick}">${label}</th>`;
      } else {
        html += `<th onclick="openModalBulkSession('mdnu', '${d.dateISO}', '${sess}')" class="col-sesi bg-indigo-50 hover:bg-indigo-200/80 text-indigo-950 cursor-pointer transition select-none ${borderThick}" title="Klik untuk Input Massal 1 Sesi (${d.dateISO} • ${sess.toUpperCase()})"><span class="underline decoration-indigo-400/70 decoration-dotted underline-offset-2">${label}</span></th>`;
      }
    });
  });

  html += `</tr>
  </thead>
  <tbody>`;

  // BUILD TABLE BODY ROWS
  list.forEach((santri, idx) => {
    let countH = 0, countI = 0, countA = 0, totalJP = 0;
    const rowBg = idx % 2 === 0 ? 'bg-white' : 'bg-slate-50';

    let sessionCells = '';
    dateList.forEach(d => {
      const cell = (window.PPNURules && window.PPNURules.getMDNUCell)
        ? window.PPNURules.getMDNUCell({
            pin: santri.pin,
            dateISO: d.dateISO,
            dayOfWeek: d.dayOfWeek,
            mdnuMatrix: mdnuMatrixData,
            asramaMatrix: asramaMatrixData,
            manualCellOverrides,
            permissionDetailsMap,
            settingMalamSabtuPerTanggal,
            holidaysData,
            tanggalMulaiSantri,
            statusSantriMDNU,
            cutiSantri,
            dispensasiSantri,
          })
        : { sore: '-', pel1: '-', pel2: '-', pel3: '-', sore_time: '', pel1_time: '', pel2_time: '', pel3_time: '' };

      d.sessions.forEach((sess, sIdx) => {
        const isLast = (sIdx === d.sessions.length - 1);
        const borderThick = isLast ? 'border-r-thick' : '';
        const val = cell[sess] || '-';
        const scanTime = cell[sess + '_time'] || '';

        if (val !== '-' && val !== 'LIBUR' && val !== 'BELUM' && val !== 'BELUM_MULAI' && val !== 'K' && val !== 'KKN') {
          totalJP++;
          if (val === 'H') countH++;
          else if (val === 'I') countI++;
          else if (val === 'A') countA++;
        }

        const isManual = Boolean(cell[sess + '_manual']);
        const manualTitleSuffix = isManual ? ' (Saat ini: Input/Ubah Manual)' : '';
        sessionCells += `<td class="col-sesi ${borderThick} cursor-pointer hover:bg-indigo-100/60 transition select-none" onclick="openModalEditCell('mdnu', '${santri.pin}', '${d.dateISO}', '${sess}')" title="Klik untuk ubah presensi ${sess.toUpperCase()}${manualTitleSuffix}">${renderBadge(val, 'mdnu', false, scanTime, isManual)}</td>`;
      });
    });

    const alphaFmt = (window.PPNUStorageAdapter && window.PPNUStorageAdapter.formatAlphaPercent)
      ? window.PPNUStorageAdapter.formatAlphaPercent(countA, totalJP)
      : { label: `${totalJP > 0 ? Math.round((countA / totalJP) * 100) : 0}%`, isOverLimit: (totalJP > 0 && countA * 100 >= totalJP * 15) };
    const cellPercentClass = alphaFmt.isOverLimit ? 'bg-red-600 text-white font-black' : 'bg-white text-slate-800 font-semibold';

    const isCutiMdnNow = (statusSantriMDNU && statusSantriMDNU[santri.pin] === 'cuti');

    html += `<tr class="${rowBg} hover:bg-indigo-50/40 transition">
      <td class="col-pin sticky-col-pin font-mono font-bold text-slate-700">${santri.pin}</td>
      <td class="col-nama sticky-col-nama font-semibold text-slate-900 border-r-thick" title="${santri.name}">
        <div class="flex flex-col justify-center min-w-0">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="truncate">${santri.name}</span>
            ${isCutiMdnNow ? '<span class="text-[9px] px-1.5 py-0.2 rounded bg-sky-100 text-sky-800 font-extrabold border border-sky-300 shrink-0">CUTI</span>' : ''}
          </div>
          <span class="block sm:hidden text-[9px] font-mono font-bold text-slate-500 leading-tight">${santri.pin}</span>
        </div>
      </td>
      <td class="col-stat font-mono font-bold text-indigo-900 bg-indigo-50/40">${countH}</td>
      <td class="col-stat font-mono font-bold text-rose-900 bg-rose-50/40">${countA}</td>
      <td class="col-stat font-mono font-bold text-amber-900 bg-amber-50/40">${countI}</td>
      <td class="col-stat font-mono font-bold text-slate-800 bg-slate-100">${totalJP}</td>
      <td class="col-pct font-mono border-r-thick ${cellPercentClass}">${alphaFmt.label}</td>
      ${sessionCells}
    </tr>`;
  });

  if (list.length === 0) {
    const totalColsMdn = 7 + dateList.reduce((acc, d) => acc + d.sessions.length, 0);
    html += `<tr><td colspan="${totalColsMdn}" class="py-6 text-center text-slate-400 text-xs">Tidak ada santri yang cocok dengan pencarian/filter.</td></tr>`;
  }

  html += `</tbody>`;
  table.innerHTML = html;
}

function renderBadge(val, category, isLajuBebas, time, isManual = false) {
  if (isLajuBebas && category === 'asrama') {
    return `<span class="badge-cell badge-libur" title="Santri Laju / Bebas Asrama">L</span>`;
  }

  if (val === 'BELUM' || val === 'BELUM_MULAI' || val === '-') {
    return `<span class="badge-cell text-slate-400 bg-slate-100 border border-slate-200 select-none cursor-default font-mono text-[11px]" title="Belum Mondok / Belum Wajib Absen">-</span>`;
  }

  const manualTag = isManual ? ' (Input/Ubah Manual)' : '';
  const manualClass = isManual ? ' badge-manual-mark' : '';

  if (val === 'H') {
    // Tampilkan jam scan riil jika ada (seperti 05:38 atau 18:50), atau H jika tidak ada jam scan
    const displayHadir = (time && time.length >= 4) ? time.substring(0, 5) : 'H';
    const scanInfo = time ? `Scan: ${time} | ` : '';
    const monoClass = (time && time.length >= 4) ? 'font-mono' : '';
    const badgeCls = isManual ? 'badge-hadir-manual' : 'badge-hadir';
    return `<span class="badge-cell ${badgeCls} ${monoClass}" title="${scanInfo}Status: HADIR${manualTag}">${displayHadir}</span>`;
  } else if (val === 'A') {
    return `<span class="badge-cell badge-absen${manualClass}" title="Status: ALPHA${manualTag}">A</span>`;
  } else if (val === 'I') {
    return `<span class="badge-cell badge-izin${manualClass}" title="Status: IZIN${manualTag}">I</span>`;
  } else if (val === 'T') {
    const scanInfo = time ? `Scan: ${time} | ` : '';
    return `<span class="badge-cell badge-takzir${manualClass} font-mono" title="${scanInfo}Status: DITANGGUHKAN${manualTag}">T</span>`;
  } else if (val === 'K' || val === 'KKN') {
    return `<span class="badge-cell badge-dispensasi${manualClass}" title="Status: DISPENSASI (KKN / Tugas Pondok)${manualTag}">K</span>`;
  } else if (val === 'LIBUR') {
    return `<span class="badge-cell badge-libur" title="Libur">L</span>`;
  }

  return `<span class="text-slate-300 font-mono text-[11px]">-</span>`;
}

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

      if (newStatus !== 'H' && newStatus !== 'T') {
        updates[`${root}/${matrixName}/${pin}/${dateISO}/${sessionKey}_time`] = null;
        if (category === 'asrama' && asramaMatrixData[pin]?.[dateISO]) {
          delete asramaMatrixData[pin][dateISO][sessionKey + '_time'];
        } else if (category === 'mdnu' && mdnuMatrixData[pin]?.[dateISO]) {
          delete mdnuMatrixData[pin][dateISO][sessionKey + '_time'];
        }
      }
    }

    if (db) {
      await db.ref().update(updates);
    } else if (adminFirebaseApp) {
      await adminFirebaseApp.database().ref().update(updates);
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

function escapeAdminHtml(str) {
  return escapeHtml(str);
}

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
    if (rawVal === 'BELUM' || rawVal === 'BELUM_MULAI' || rawVal === 'K' || rawVal === 'KKN') return;

    const normStatus = ['H', 'I', 'A', 'T'].includes(rawVal) ? rawVal : '-';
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
  let changed = 0;
  bulkSessionState.students.forEach(item => {
    if (!item.status || item.status === '-') {
      item.status = targetStatus;
      item.dirty = true;
      changed++;
    }
  });
  if (changed === 0) {
    alert('Tidak ada santri berstatus kosong (-) di daftar ini.');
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
  const counts = { H: 0, I: 0, A: 0, T: 0, '-': 0, dirty: 0 };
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
    { val: '-', label: '-', activeCls: 'bg-slate-700 text-white border-slate-700' },
  ];

  container.innerHTML = filtered.map(s => {
    const metaLine = [
      s.scanTime ? `<span class="text-emerald-700 font-mono">Tap ${escapeAdminHtml(s.scanTime)}</span>` : '',
      s.izinNote ? `<span class="text-amber-700 truncate">Izin: ${escapeAdminHtml(s.izinNote)}</span>` : '',
      s.dirty ? `<span class="text-sky-700 font-bold">• Diubah</span>` : ''
    ].filter(Boolean).join(' &bull; ');

    return `
      <div class="p-2.5 rounded-2xl border ${s.dirty ? 'border-sky-300 bg-sky-50/30' : 'border-slate-200 bg-white'} flex items-center justify-between gap-2">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5">
            <span class="text-[10.5px] font-mono font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 shrink-0">${s.pin}</span>
            <span class="text-xs font-bold text-slate-900 truncate">${escapeAdminHtml(s.nama)}</span>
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

    if (db) {
      await db.ref().update(updates);
    } else if (adminFirebaseApp) {
      await adminFirebaseApp.database().ref().update(updates);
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

function scrollTableTo(containerId, pos) {
  const el = document.getElementById(containerId);
  if (!el) return;
  if (pos === 'start') {
    el.scrollTo({ left: 0, behavior: 'smooth' });
  } else if (pos === 'end') {
    el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' });
  } else if (pos === 'today') {
    const todayISO = (window.PPNURules && window.PPNURules.getWIBTime)
      ? window.PPNURules.getWIBTime().dateISO
      : new Date().toISOString().slice(0, 10);
    let targetTh = el.querySelector(`th[data-date="${todayISO}"]`);
    if (!targetTh) {
      const allDateHeaders = Array.from(el.querySelectorAll('th[data-date]'));
      for (let i = allDateHeaders.length - 1; i >= 0; i--) {
        if ((allDateHeaders[i].getAttribute('data-date') || '') <= todayISO) {
          targetTh = allDateHeaders[i];
          break;
        }
      }
    }
    if (targetTh) {
      const pinCol = el.querySelector('.sticky-col-pin');
      const namaCol = el.querySelector('.sticky-col-nama');
      const stickyWidth = (pinCol ? pinCol.offsetWidth : 0) + (namaCol ? namaCol.offsetWidth : 0);
      el.scrollTo({ left: Math.max(0, targetTh.offsetLeft - stickyWidth), behavior: 'smooth' });
    } else {
      el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' });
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

  let santriList = getSantriMasterList().filter(s => s.pin && s.pin !== '-');
  if (category === 'asrama') {
    const filterStatus = document.getElementById('selectStatusAsrama')?.value || 'mukim';
    if (filterStatus === 'mukim') {
      santriList = santriList.filter(s => {
        const st = (statusSantriAsrama && statusSantriAsrama[s.pin]) || s.status;
        return st !== 'laju' && st !== 'kantin' && st !== 'boyong';
      });
    } else {
      santriList = santriList.filter(s => (statusSantriAsrama[s.pin] !== 'boyong'));
    }
    const filterKelas = document.getElementById('selectKelasAsrama')?.value || 'all';
    if (filterKelas !== 'all') {
      santriList = santriList.filter(s => matchSantriClass(s, filterKelas));
    }
  } else {
    santriList = santriList.filter(s => (statusSantriMDNU[s.pin] !== 'boyong'));
    const filterKelas = document.getElementById('selectKelasMDNU')?.value || 'all';
    if (filterKelas !== 'all') {
      santriList = santriList.filter(s => matchSantriClass(s, filterKelas));
    }
  }

  // Bangun Matrix Data Excel
  const headers = ['No', 'PIN', 'Nama Santri', 'Kelas'];
  exportDates.forEach(ed => {
    if (category === 'asrama') {
      headers.push(`${ed.label}/Sb`, `${ed.label}/Ml`);
    } else {
      headers.push(`${ed.label}/Sr`, `${ed.label}/P1`, `${ed.label}/P2`, `${ed.label}/P3`);
    }
  });
  headers.push('Total H', 'Total A', 'Total I', 'Total T', 'Total JP', '% Alpha');

  const rows = [headers];

  santriList.forEach((s, idx) => {
    let countH = 0, countI = 0, countA = 0, countT = 0;
    const row = [idx + 1, s.pin, s.name, s.kelas];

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
              statusSantriAsrama,
              tglMulaiLajuSantri,
              tanggalMulaiSantri,
              cutiSantri,
              dispensasiSantri,
            })
          : { subuh: '-', malam: '-' };
        const sb = cell.subuh || '-';
        const ml = cell.malam || '-';
        if (sb === 'H') countH++; else if (sb === 'I') countI++; else if (sb === 'A') countA++; else if (sb === 'T') countT++;
        if (ml === 'H') countH++; else if (ml === 'I') countI++; else if (ml === 'A') countA++; else if (ml === 'T') countT++;
        row.push(sb, ml);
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
              statusSantriMDNU,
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
    const alphaFmt = (window.PPNUStorageAdapter && window.PPNUStorageAdapter.formatAlphaPercent)
      ? window.PPNUStorageAdapter.formatAlphaPercent(countA, totalJP)
      : { label: `${totalJP > 0 ? Math.round((countA / totalJP) * 100) : 0}%` };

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
