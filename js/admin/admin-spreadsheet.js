/**
 * admin-spreadsheet.js - Renderer Spreadsheet Asrama/MDNU, Edit Sel, Input Massal & Export Excel
 */
function buildAdminSpreadsheetDateList(periodVal, category, activePins, hideEmptyLibur, statusOverrides = null, filterKelas = 'all') {
  const effAsr = (statusOverrides && statusOverrides.statusAsrama) || statusSantriAsrama;
  const effMdn = (statusOverrides && statusOverrides.statusMDNU) || statusSantriMDNU;
  const cfg = getNormalizedSemesterConfig();
  const isPutriAsrActive = window.PPNUAsramaPutriRules ? PPNUAsramaPutriRules.isActiveForPeriod(periodVal, cfg) : false;
  const asrBaseSessions = (window.PPNUAsramaPutriRules && PPNUAsramaPutriRules.getSessionKeysForFilter)
    ? PPNUAsramaPutriRules.getSessionKeysForFilter(filterKelas, isPutriAsrActive)
    : ['subuh', 'malam'];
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
    let sessions = (category === 'asrama') ? asrBaseSessions.slice() : ['sore', 'pel1', 'pel2', 'pel3'];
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
                  statusSantriAsrama: effAsr,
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
                  statusSantriMDNU: effMdn,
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

function isSantriBoyong(s) {
  const pin = String(s?.pin || '').toUpperCase().trim();
  const stAsr = (pin && statusSantriAsrama && statusSantriAsrama[pin]) || s?.status;
  const stMdn = (pin && statusSantriMDNU && statusSantriMDNU[pin]) || '';
  return stAsr === 'boyong' || stMdn === 'boyong' || s?.status === 'boyong';
}

function renderAsramaSpreadsheet() {
  const table = document.getElementById('tableAsrama');
  if (!table) return;

  const monthVal = document.getElementById('selectMonthAsrama').value; // '2026-10'
  const filterKelas = document.getElementById('selectKelasAsrama')?.value || 'all';
  const filterStatus = document.getElementById('selectStatusAsrama').value;
  const hideEmptyLibur = document.getElementById('chkHideEmptyAsrama').checked;

  const periodRange = (window.PPNUStorageAdapter && window.PPNUStorageAdapter.resolvePeriodDateRange)
    ? window.PPNUStorageAdapter.resolvePeriodDateRange(monthVal, 'asrama', getNormalizedSemesterConfig(), getAdminTodayISO(), !/^\d{4}-\d{2}$/.test(String(monthVal || '')))
    : null;
  const periodStartISO = periodRange?.minStartISO || '';

  const cfg = getNormalizedSemesterConfig();
  const isPutriAsrActive = window.PPNUAsramaPutriRules ? PPNUAsramaPutriRules.isActiveForPeriod(monthVal, cfg) : false;
  const builtAsr = (window.PPNUSemesterArchiveHelper && window.PPNUSemesterArchiveHelper.buildSpreadsheetSantriList)
    ? window.PPNUSemesterArchiveHelper.buildSpreadsheetSantriList({
        periodVal: monthVal, category: 'asrama', semesterConfig: cfg, semesterArchives,
        liveMasterList: getSantriMasterList(), statusSantriAsrama, statusSantriMDNU, tglMulaiLajuSantri,
        filterStatus, periodStartISO, isPutriAsrActive,
      })
    : { list: getSantriMasterList().filter(s => s.pin && s.pin !== '-' && !isSantriBoyong(s)), effectiveStatusAsrama: statusSantriAsrama, effectiveStatusMDNU: statusSantriMDNU };
  let list = builtAsr.list;
  const effAsr = builtAsr.effectiveStatusAsrama;
  const effMdn = builtAsr.effectiveStatusMDNU;

  if (filterKelas === 'putra') {
    list = list.filter(s => !(window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass(s.pin)));
  } else if (filterKelas === 'putri') {
    list = list.filter(s => Boolean(window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass(s.pin)));
  } else if (filterKelas !== 'all') {
    list = list.filter(s => matchSantriClass(s, filterKelas));
  }
  list.sort(compareSantri);

  // Hitung activePins SEBELUM filter pencarian agar kolom aktif tidak ikut tersembunyi
  const activePinsAsr = list.map(s => s.pin);
  const searchAsr = (document.getElementById('inputSearchAsrama')?.value || '').toLowerCase().trim();
  if (searchAsr) {
    list = list.filter(s => (s.name || s.nama || '').toLowerCase().includes(searchAsr) || (s.pin || '').toLowerCase().includes(searchAsr));
  }

  const isArchiveAsr = (builtAsr.mode === 'single_archive' || builtAsr.mode === 'month_in_archive');
  const statusOverridesAsr = { statusAsrama: effAsr, statusMDNU: effMdn, isArchive: isArchiveAsr };
  const { label: namaBulanLabel, dateList } = buildAdminSpreadsheetDateList(monthVal, 'asrama', activePinsAsr, hideEmptyLibur, statusOverridesAsr, filterKelas);
  const cutiRefDateAsr = (() => { const t = getAdminTodayISO(); const last = dateList.length ? dateList[dateList.length - 1].dateISO : t; return (last && last < t) ? last : t; })();

  const isSummaryOnlyAsr = (typeof isAdminSummaryPeriod === 'function')
    && isAdminSummaryPeriod(monthVal)
    && !(typeof adminShowDailyDetail !== 'undefined' && adminShowDailyDetail.asrama);
  if (typeof updateAdminBannerDetailToggle === 'function') {
    updateAdminBannerDetailToggle('asrama', monthVal, isSummaryOnlyAsr);
  }
  if (isSummaryOnlyAsr && typeof renderAdminSummaryTable === 'function') {
    renderAdminSummaryTable('asrama', table, list, monthVal, namaBulanLabel, dateList, filterKelas, statusOverridesAsr);
    return;
  }

  // Update Banner Asrama
  const bTitle = document.getElementById('bannerAsramaTitle');
  const bSub = document.getElementById('bannerAsramaSub');
  const isFilterPutri = filterKelas === 'putri' || Boolean(window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass(filterKelas));
  const bannerGroupAsr = isFilterPutri
    ? 'ASRAMA PUTRI'
    : ((!isPutriAsrActive || filterKelas === 'putra' || filterKelas !== 'all') ? 'ASRAMA PUTRA' : 'ASRAMA (PUTRA & PUTRI)');
  const labelKelasAsr = (filterKelas && !['all', 'putra', 'putri'].includes(filterKelas)) ? ` [KELAS ${filterKelas}]` : '';
  if (bTitle) bTitle.textContent = `REKAPITULASI ${bannerGroupAsr}${labelKelasAsr} - ${namaBulanLabel.toUpperCase()}`;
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
    if (d.isJumat && !isFilterPutri) {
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
    html += `<th colspan="${d.sessions.length}" data-date="${d.dateISO}" class="${bgHead} border-r-thick py-1 px-1" title="${escapeHtml(d.holidayDesc)}">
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
      let label = (window.PPNUAsramaPutriRules && PPNUAsramaPutriRules.getSessionLabel)
        ? PPNUAsramaPutriRules.getSessionLabel(sess, true)
        : ((sess === 'subuh') ? 'Subuh' : 'Malam');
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

    const isLaju = (effAsr[santri.pin] === 'laju' || effAsr[santri.pin] === 'kantin');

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
            statusSantriAsrama: effAsr,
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
          else if (val === 'A' || val === 'T') countA++;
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

    const isCutiAsrNow = isArchiveAsr
      ? Boolean(effAsr && effAsr[santri.pin] === 'cuti')
      : (window.PPNURules && window.PPNURules.isSantriCutiOnDate
          ? window.PPNURules.isSantriCutiOnDate(santri.pin, 'asrama', cutiRefDateAsr, effAsr, effMdn, cutiSantri)
          : Boolean(effAsr && effAsr[santri.pin] === 'cuti'));

    html += `<tr class="${rowBg} hover:bg-emerald-50/40 transition">
      <td class="col-pin sticky-col-pin font-mono font-bold text-slate-700">${escapeHtml(santri.pin)}</td>
      <td class="col-nama sticky-col-nama font-semibold text-slate-900 border-r-thick" title="${escapeHtml(santri.name)}">
        <div class="flex flex-col justify-center min-w-0">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="truncate">${escapeHtml(santri.name)}</span>
            ${isLaju ? '<span class="text-[9px] px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 font-extrabold border border-amber-300 shrink-0">LAJU</span>' : ''}
            ${isCutiAsrNow ? '<span class="text-[9px] px-1.5 py-0.2 rounded bg-sky-100 text-sky-800 font-extrabold border border-sky-300 shrink-0">CUTI</span>' : ''}
          </div>
          <span class="block sm:hidden text-[9px] font-mono font-bold text-slate-500 leading-tight">${escapeHtml(santri.pin)}</span>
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

  const cfg = getNormalizedSemesterConfig();
  const builtMdn = (window.PPNUSemesterArchiveHelper && window.PPNUSemesterArchiveHelper.buildSpreadsheetSantriList)
    ? window.PPNUSemesterArchiveHelper.buildSpreadsheetSantriList({
        periodVal: monthVal, category: 'mdnu', semesterConfig: cfg, semesterArchives,
        liveMasterList: getSantriMasterList(), statusSantriAsrama, statusSantriMDNU, tglMulaiLajuSantri,
      })
    : { list: getSantriMasterList().filter(s => s.pin && s.pin !== '-' && !isSantriBoyong(s)), effectiveStatusAsrama: statusSantriAsrama, effectiveStatusMDNU: statusSantriMDNU };
  let list = builtMdn.list;
  const effAsr = builtMdn.effectiveStatusAsrama;
  const effMdn = builtMdn.effectiveStatusMDNU;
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

  const isArchiveMdn = (builtMdn.mode === 'single_archive' || builtMdn.mode === 'month_in_archive');
  const statusOverridesMdn = { statusAsrama: effAsr, statusMDNU: effMdn, isArchive: isArchiveMdn };
  const { label: namaBulanLabel, dateList } = buildAdminSpreadsheetDateList(monthVal, 'mdnu', activePinsMDN, hideEmptyLibur, statusOverridesMdn);
  const cutiRefDateMdn = (() => { const t = getAdminTodayISO(); const last = dateList.length ? dateList[dateList.length - 1].dateISO : t; return (last && last < t) ? last : t; })();

  const isSummaryOnlyMdn = (typeof isAdminSummaryPeriod === 'function')
    && isAdminSummaryPeriod(monthVal)
    && !(typeof adminShowDailyDetail !== 'undefined' && adminShowDailyDetail.mdnu);
  if (typeof updateAdminBannerDetailToggle === 'function') {
    updateAdminBannerDetailToggle('mdnu', monthVal, isSummaryOnlyMdn);
  }
  if (isSummaryOnlyMdn && typeof renderAdminSummaryTable === 'function') {
    renderAdminSummaryTable('mdnu', table, list, monthVal, namaBulanLabel, dateList, filterKelas, statusOverridesMdn);
    return;
  }

  // Update Banner MDNU
  const bTitle = document.getElementById('bannerMDNUTitle');
  const bSub = document.getElementById('bannerMDNUSub');
  const kelasLabel = (filterKelas === 'all') ? 'SEMUA KELAS' : `KELAS ${filterKelas}`;
  if (bTitle) bTitle.textContent = `TABEL REKAPITULASI MDNU - ${kelasLabel} (${namaBulanLabel.toUpperCase()})`;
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
    html += `<th colspan="${d.sessions.length}" data-date="${d.dateISO}" class="${bgHead} border-r-thick py-1 px-1" title="${escapeHtml(d.holidayDesc)}">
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
            statusSantriMDNU: effMdn,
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
          else if (val === 'A' || val === 'T') countA++;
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

    const isCutiMdnNow = isArchiveMdn
      ? Boolean(effMdn && effMdn[santri.pin] === 'cuti')
      : (window.PPNURules && window.PPNURules.isSantriCutiOnDate
          ? window.PPNURules.isSantriCutiOnDate(santri.pin, 'mdnu', cutiRefDateMdn, effAsr, effMdn, cutiSantri)
          : Boolean(effMdn && effMdn[santri.pin] === 'cuti'));

    html += `<tr class="${rowBg} hover:bg-indigo-50/40 transition">
      <td class="col-pin sticky-col-pin font-mono font-bold text-slate-700">${escapeHtml(santri.pin)}</td>
      <td class="col-nama sticky-col-nama font-semibold text-slate-900 border-r-thick" title="${escapeHtml(santri.name)}">
        <div class="flex flex-col justify-center min-w-0">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="truncate">${escapeHtml(santri.name)}</span>
            ${isCutiMdnNow ? '<span class="text-[9px] px-1.5 py-0.2 rounded bg-sky-100 text-sky-800 font-extrabold border border-sky-300 shrink-0">CUTI</span>' : ''}
          </div>
          <span class="block sm:hidden text-[9px] font-mono font-bold text-slate-500 leading-tight">${escapeHtml(santri.pin)}</span>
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

