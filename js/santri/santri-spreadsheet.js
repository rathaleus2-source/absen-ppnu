/**
 * santri-spreadsheet.js - Renderer Spreadsheet Asrama & MDNU Mading Santri
 */
function buildSpreadsheetDateList(periodVal, category, activePins, hideEmptyLibur = true, statusOverrides = null, filterKelas = 'all') {
  const effAsr = (statusOverrides && statusOverrides.statusAsrama) || statusSantriAsrama;
  const effMdn = (statusOverrides && statusOverrides.statusMDNU) || statusSantriMDNU;
  const cfg = getNormalizedSemesterConfig();
  const isPutriAsrActive = window.PPNUAsramaPutriRules ? PPNUAsramaPutriRules.isActiveForPeriod(periodVal, cfg) : false;
  const asrBaseSessions = (window.PPNUAsramaPutriRules && PPNUAsramaPutriRules.getSessionKeysForFilter)
    ? PPNUAsramaPutriRules.getSessionKeysForFilter(filterKelas, isPutriAsrActive)
    : ['subuh', 'malam'];
  const todayISO = getSantriTodayISO();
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

function isSantriSummaryPeriod(periodVal) {
  const val = String(periodVal || '').trim();
  if (val === 'all') return true;
  if (!val.startsWith('sem:')) return false;
  const semId = val.slice(4);
  const cfg = getNormalizedSemesterConfig();
  const sem = (cfg.semesters || []).find(s => s.id === semId);
  return Boolean(sem && sem.status === 'closed');
}

function renderSantriSummaryTable(category, table, list, periodVal, namaBulanLabel, filterKelas, statusOverrides = null) {
  const effAsr = (statusOverrides && statusOverrides.statusAsrama) || statusSantriAsrama;
  const effMdn = (statusOverrides && statusOverrides.statusMDNU) || statusSantriMDNU;
  const isArchiveSnap = Boolean(statusOverrides && statusOverrides.isArchive);
  const cutiRefDate = getSantriTodayISO();
  const isAsr = (category === 'asrama');
  const bTitle = document.getElementById(isAsr ? 'bannerAsramaTitle' : 'bannerMDNUTitle');
  const bSub = document.getElementById(isAsr ? 'bannerAsramaSub' : 'bannerMDNUSub');
  if (isAsr) {
    const isFilterPutriSum = filterKelas === 'putri' || Boolean(window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass && window.PPNUSantriStore.isPutriClass(filterKelas));
    const sumGrp = isFilterPutriSum ? 'ASRAMA PUTRI' : (filterKelas === 'all' ? 'ASRAMA (PUTRA & PUTRI)' : 'ASRAMA PUTRA');
    const labelKelasAsr = (filterKelas && !['all', 'putra', 'putri'].includes(filterKelas)) ? ` (${filterKelas})` : '';
    if (bTitle) bTitle.textContent = `REKAPITULASI ${sumGrp}${labelKelasAsr} - ${namaBulanLabel.toUpperCase()}`;
  } else {
    const kelasLabel = (filterKelas === 'all') ? 'SEMUA KELAS' : `KELAS ${filterKelas}`;
    if (bTitle) bTitle.textContent = `TABEL REKAPITULASI MDNU - ${kelasLabel} (${namaBulanLabel.toUpperCase()})`;
  }
  if (bSub) {
    bSub.textContent = `Mode Rekap Ringkas • ${list.length} Santri — Klik nama untuk riwayat lengkap, atau pilih per bulan untuk detail harian`;
  }

  const headMain = isAsr ? 'bg-emerald-100 text-emerald-950' : 'bg-indigo-100 text-indigo-950';
  const headSub = isAsr ? 'bg-emerald-50 text-emerald-950' : 'bg-indigo-50 text-indigo-950';
  const rowHover = isAsr ? 'hover:bg-emerald-50/40' : 'hover:bg-indigo-50/40';
  const accentText = isAsr ? 'hover:text-emerald-700' : 'hover:text-indigo-700';

  const dateMetaCache = (typeof buildDateMetaCacheForPeriod === 'function') ? buildDateMetaCacheForPeriod(periodVal) : null;

  let html = `<thead class="sticky-header">
    <tr class="${headMain} text-[11px]">
      <th class="col-pin sticky-col-pin font-black ${headMain}">PIN</th>
      <th class="col-nama sticky-col-nama font-black border-r-thick ${headMain}">NAMA SANTRI</th>
      <th class="col-stat bg-[#cfe2f3] text-slate-800 font-bold" title="Hadir (H)">H</th>
      <th class="col-stat bg-[#cfe2f3] text-slate-800 font-bold" title="Alpha (A)">A</th>
      <th class="col-stat bg-[#cfe2f3] text-slate-800 font-bold" title="Izin (I)">I</th>
      <th class="col-stat bg-slate-100 text-slate-800 font-bold" title="Total Jam Pelajaran / Pertemuan">JP</th>
      <th class="col-pct bg-red-100 text-red-900 font-black" title="Persentase Alpha">%</th>
      <th class="px-3 py-2 text-center font-black ${headSub}">STATUS</th>
    </tr>
  </thead>
  <tbody>`;

  list.forEach((santri, idx) => {
    const rowBg = idx % 2 === 0 ? 'bg-white' : 'bg-slate-50';
    const isLaju = (effAsr && (effAsr[santri.pin] === 'laju' || effAsr[santri.pin] === 'kantin'));
    const isCuti = isArchiveSnap
      ? (isAsr ? (effAsr && effAsr[santri.pin] === 'cuti') : (effMdn && effMdn[santri.pin] === 'cuti'))
      : (window.PPNURules && window.PPNURules.isSantriCutiOnDate
          ? window.PPNURules.isSantriCutiOnDate(santri.pin, category, cutiRefDate, effAsr, effMdn, cutiSantri)
          : (isAsr ? (effAsr && effAsr[santri.pin] === 'cuti') : (effMdn && effMdn[santri.pin] === 'cuti')));

    const rekap = (typeof hitungRekapSantri === 'function')
      ? hitungRekapSantri(santri.pin, isLaju, dateMetaCache, periodVal)
      : { mdnu: { hadir: 0, izin: 0, alpha: 0, takzir: 0, total: 0, alphaPercentLabel: '0%', isSafe: true }, asrama: { hadir: 0, izin: 0, alpha: 0, takzir: 0, total: 0, alphaPercentLabel: '0%', isSafe: true } };
    const track = isAsr ? rekap.asrama : rekap.mdnu;
    const countH = Number(track.hadir || 0);
    const countI = Number(track.izin || 0);
    const countA = Number(track.alpha || 0) + Number(track.takzir || 0);
    const totalJP = Number(track.totalSesi !== undefined ? track.totalSesi : (countH + countI + countA));
    const alphaFmt = (window.PPNUStorageAdapter && window.PPNUStorageAdapter.formatAlphaPercent)
      ? window.PPNUStorageAdapter.formatAlphaPercent(countA, totalJP)
      : { label: `${track.alphaPercent || '0'}%`, isOverLimit: !track.isSafe && totalJP > 0 };
    const isOverLimit = alphaFmt.isOverLimit;
    const pctLabel = alphaFmt.label;
    const cellPercentClass = isOverLimit ? 'bg-red-600 text-white font-black' : 'bg-white text-slate-800 font-semibold';
    const statusPill = totalJP === 0
      ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500">Belum Ada Sesi</span>'
      : (isOverLimit
          ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">Terancam &ge; 15%</span>'
          : '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">Aman &lt; 15%</span>');

    html += `<tr class="${rowBg} ${rowHover} transition">
      <td class="col-pin sticky-col-pin font-mono font-bold text-slate-700 cursor-pointer ${accentText} transition" onclick="bukaModalDetail('${escapeJs(santri.pin)}', '${escapeJs(periodVal)}')" title="Klik untuk Rapor & Riwayat Lengkap ${escapeHtml(santri.name)}">${escapeHtml(santri.pin)}</td>
      <td class="col-nama sticky-col-nama font-semibold text-slate-900 border-r-thick cursor-pointer ${accentText} hover:underline transition" onclick="bukaModalDetail('${escapeJs(santri.pin)}', '${escapeJs(periodVal)}')" title="Klik untuk melihat Rapor & Riwayat Lengkap ${escapeHtml(santri.name)}">
        <div class="flex flex-col justify-center min-w-0">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="truncate">${escapeHtml(santri.name)}</span>
            ${isAsr && isLaju ? '<span class="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-extrabold border border-amber-300 shrink-0">LAJU</span>' : ''}
            ${isCuti ? '<span class="text-[9px] px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-extrabold border border-sky-300 shrink-0">CUTI</span>' : ''}
          </div>
          <span class="block sm:hidden text-[9px] font-mono font-bold text-slate-500 leading-tight">${escapeHtml(santri.pin)}</span>
        </div>
      </td>
      <td class="col-stat font-mono font-bold text-emerald-900 bg-emerald-50/40">${countH}</td>
      <td class="col-stat font-mono font-bold text-rose-900 bg-rose-50/40">${countA}</td>
      <td class="col-stat font-mono font-bold text-amber-900 bg-amber-50/40">${countI}</td>
      <td class="col-stat font-mono font-bold text-slate-800 bg-slate-100">${totalJP}</td>
      <td class="col-pct font-mono ${cellPercentClass}">${pctLabel}</td>
      <td class="px-3 py-1.5 text-center whitespace-nowrap">${statusPill}</td>
    </tr>`;
  });

  if (list.length === 0) {
    html += `<tr><td colspan="8" class="py-6 text-center text-slate-400 text-xs">Tidak ada santri yang cocok dengan pencarian/filter.</td></tr>`;
  }

  html += `</tbody>`;
  table.innerHTML = html;
}

function renderAsramaSpreadsheet() {
  const table = document.getElementById('tableAsrama');
  if (!table) return;

  const monthVal = document.getElementById('selectMonthAsrama').value;
  const filterKelas = document.getElementById('selectKelasAsrama')?.value || 'all';
  const hideEmptyLibur = true; // REVISI SENIOR: AUTO HIDE LIBUR SELALU TRUE

  const periodRange = (window.PPNUStorageAdapter && window.PPNUStorageAdapter.resolvePeriodDateRange)
    ? window.PPNUStorageAdapter.resolvePeriodDateRange(monthVal, 'asrama', getNormalizedSemesterConfig(), getSantriTodayISO(), !/^\d{4}-\d{2}$/.test(String(monthVal || '')))
    : null;
  const periodStartISO = periodRange?.minStartISO || '';

  const cfg = getNormalizedSemesterConfig();
  const isPutriAsrActive = window.PPNUAsramaPutriRules ? PPNUAsramaPutriRules.isActiveForPeriod(monthVal, cfg) : false;
  const builtAsr = (window.PPNUSemesterArchiveHelper && window.PPNUSemesterArchiveHelper.buildSpreadsheetSantriList)
    ? window.PPNUSemesterArchiveHelper.buildSpreadsheetSantriList({
        periodVal: monthVal, category: 'asrama', semesterConfig: cfg, semesterArchives,
        liveMasterList: getSantriMasterList(), statusSantriAsrama, statusSantriMDNU, tglMulaiLajuSantri,
        filterStatus: 'mukim', periodStartISO, isPutriAsrActive,
      })
    : { list: getSantriMasterList().filter(s => s.pin && s.pin !== '-' && !isSantriBoyong(s)), effectiveStatusAsrama: statusSantriAsrama, effectiveStatusMDNU: statusSantriMDNU };
  let list = builtAsr.list;
  const effAsr = builtAsr.effectiveStatusAsrama;
  const effMdn = builtAsr.effectiveStatusMDNU;

  // Filter per kelas
  if (filterKelas === 'putra') {
    list = list.filter(s => !(window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass(s.pin)));
  } else if (filterKelas === 'putri') {
    list = list.filter(s => Boolean(window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass(s.pin)));
  } else if (filterKelas !== 'all') {
    list = list.filter(s => matchSantriClass(s, filterKelas));
  }
  list.sort(compareSantri);

  // Hitung activePins SEBELUM filter pencarian agar kolom tanggal aktif tidak ikut tersembunyi
  const activePinsAsr = list.map(s => s.pin);
  if (searchQuery) {
    list = list.filter(s => {
      const matchName = (s.name || s.nama || '').toLowerCase().includes(searchQuery);
      const matchPin = (s.pin || '').toLowerCase().includes(searchQuery);
      return matchName || matchPin;
    });
  }

  const isArchiveAsr = (builtAsr.mode === 'single_archive' || builtAsr.mode === 'month_in_archive');
  const statusOverridesAsr = { statusAsrama: effAsr, statusMDNU: effMdn, isArchive: isArchiveAsr };
  const { label: namaBulanLabel, dateList } = buildSpreadsheetDateList(monthVal, 'asrama', activePinsAsr, hideEmptyLibur, statusOverridesAsr, filterKelas);
  const cutiRefDateAsr = (() => { const t = getSantriTodayISO(); const last = dateList.length ? dateList[dateList.length - 1].dateISO : t; return (last && last < t) ? last : t; })();
  const summaryAsr = isSantriSummaryPeriod(monthVal);
  const navAsr = document.getElementById('scrollNavAsrama');
  if (navAsr) navAsr.classList.toggle('hidden', summaryAsr);
  if (summaryAsr) {
    renderSantriSummaryTable('asrama', table, list, monthVal, namaBulanLabel, filterKelas, statusOverridesAsr);
    return;
  }

  // Update Banner Asrama
  const bTitle = document.getElementById('bannerAsramaTitle');
  const bSub = document.getElementById('bannerAsramaSub');
  const isFilterPutri = filterKelas === 'putri' || Boolean(window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass(filterKelas));
  const bannerGroupAsr = isFilterPutri
    ? 'ASRAMA PUTRI'
    : ((!isPutriAsrActive || filterKelas === 'putra' || filterKelas !== 'all') ? 'ASRAMA PUTRA' : 'ASRAMA (PUTRA & PUTRI)');
  const labelKelasAsr = (filterKelas && !['all', 'putra', 'putri'].includes(filterKelas)) ? ` (${filterKelas})` : '';
  if (bTitle) bTitle.textContent = `REKAPITULASI ${bannerGroupAsr}${labelKelasAsr} - ${namaBulanLabel.toUpperCase()}`;
  if (bSub) {
    bSub.textContent = dateList.length > 0
      ? `${dateList.length} Tanggal Aktif (${dateList[0].dateISO} s.d ${dateList[dateList.length - 1].dateISO})`
      : 'Belum ada data sesi pada periode ini';
  }

  // BUILD TABLE HEADER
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
    let malamSabtuBadge = '';
    if (d.isJumat && !isFilterPutri) {
      const curVal = (settingMalamSabtuPerTanggal && settingMalamSabtuPerTanggal[d.dateISO]) || 'pel1';
      const slotName = curVal === 'pel1' ? 'Jam 1' : (curVal === 'pel2' ? 'Jam 2' : 'Jam 3');
      malamSabtuBadge = `<div class="mt-0.5"><span class="text-[9px] font-bold text-amber-900 bg-amber-200/90 px-1 py-0.5 rounded-md leading-tight">Mlm Sabtu: ${slotName}</span></div>`;
    }
    html += `<th colspan="${d.sessions.length}" data-date="${d.dateISO}" class="${bgHead} border-r-thick py-1 px-1" title="${escapeHtml(d.holidayDesc)}">
      <span class="block text-xs font-black uppercase">${d.dayName}</span>
      <span class="block text-[10.5px] font-mono font-semibold">${displayLabel}</span>
      ${malamSabtuBadge}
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
      html += `<th class="col-sesi bg-emerald-50 text-emerald-950 ${borderThick}">${label}</th>`;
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

        // READ-ONLY: Santri tidak bisa mengedit sel (tidak ada onclick modal)
        const isManual = Boolean(cell[sess + '_manual']);
        if (cell.isLaju) {
          sessionCells += `<td class="col-sesi ${borderThick} select-none">${renderBadge(val, 'asrama', true, scanTime, isManual)}</td>`;
        } else {
          sessionCells += `<td class="col-sesi ${borderThick} select-none">${renderBadge(val, 'asrama', false, scanTime, isManual)}</td>`;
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

    const sName = santri.name || santri.nama || santri.pin;
    html += `<tr class="${rowBg} hover:bg-emerald-50/40 transition">
      <td class="col-pin sticky-col-pin font-mono font-bold text-slate-700 cursor-pointer hover:text-emerald-700 transition" onclick="bukaModalDetail('${escapeJs(santri.pin)}', '${escapeJs(monthVal)}')" title="Klik untuk Rapor & Riwayat Lengkap ${escapeHtml(sName)}">${escapeHtml(santri.pin)}</td>
      <td class="col-nama sticky-col-nama font-semibold text-slate-900 border-r-thick cursor-pointer hover:text-emerald-700 hover:underline transition" onclick="bukaModalDetail('${escapeJs(santri.pin)}', '${escapeJs(monthVal)}')" title="Klik untuk melihat Rapor & Riwayat Lengkap ${escapeHtml(sName)}">
        <div class="flex flex-col justify-center min-w-0">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="truncate">${escapeHtml(sName)}</span>
            ${isLaju ? '<span class="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-extrabold border border-amber-300 shrink-0">LAJU</span>' : ''}
            ${isCutiAsrNow ? '<span class="text-[9px] px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-extrabold border border-sky-300 shrink-0">CUTI</span>' : ''}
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
  const hideEmptyLibur = true; // REVISI SENIOR: AUTO HIDE LIBUR SELALU TRUE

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

  // Hitung activePins SEBELUM filter pencarian agar kolom tanggal aktif tidak ikut tersembunyi
  const activePinsMDN = list.map(s => s.pin);
  if (searchQuery) {
    list = list.filter(s => {
      const matchName = (s.name || s.nama || '').toLowerCase().includes(searchQuery);
      const matchPin = (s.pin || '').toLowerCase().includes(searchQuery);
      return matchName || matchPin;
    });
  }

  const isArchiveMdn = (builtMdn.mode === 'single_archive' || builtMdn.mode === 'month_in_archive');
  const statusOverridesMdn = { statusAsrama: effAsr, statusMDNU: effMdn, isArchive: isArchiveMdn };
  const { label: namaBulanLabel, dateList } = buildSpreadsheetDateList(monthVal, 'mdnu', activePinsMDN, hideEmptyLibur, statusOverridesMdn);
  const cutiRefDateMdn = (() => { const t = getSantriTodayISO(); const last = dateList.length ? dateList[dateList.length - 1].dateISO : t; return (last && last < t) ? last : t; })();
  const summaryMdn = isSantriSummaryPeriod(monthVal);
  const navMdn = document.getElementById('scrollNavMDNU');
  if (navMdn) navMdn.classList.toggle('hidden', summaryMdn);
  if (summaryMdn) {
    renderSantriSummaryTable('mdnu', table, list, monthVal, namaBulanLabel, filterKelas, statusOverridesMdn);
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
    let malamSabtuBadge = '';
    if (d.isJumat) {
      const curVal = (settingMalamSabtuPerTanggal && settingMalamSabtuPerTanggal[d.dateISO]) || 'pel1';
      const slotName = curVal === 'pel1' ? 'Jam 1 Asr' : (curVal === 'pel2' ? 'Jam 2 Asr' : 'Jam 3 Asr');
      malamSabtuBadge = `<div class="mt-0.5"><span class="text-[9px] font-bold text-amber-900 bg-amber-200/90 px-1 py-0.5 rounded-md leading-tight">Mlm Sabtu: ${slotName}</span></div>`;
    }
    html += `<th colspan="${d.sessions.length}" data-date="${d.dateISO}" class="${bgHead} border-r-thick py-1 px-1" title="${escapeHtml(d.holidayDesc)}">
      <span class="block text-xs font-black uppercase">${d.dayName}</span>
      <span class="block text-[10.5px] font-mono font-semibold">${displayLabel}</span>
      ${malamSabtuBadge}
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
    d.sessions.forEach((sess, sIdx) => {
      const isLast = (sIdx === d.sessions.length - 1);
      const borderThick = isLast ? 'border-r-thick' : '';
      let label = 'Sr';
      if (sess === 'pel1') label = 'P1';
      else if (sess === 'pel2') label = 'P2';
      else if (sess === 'pel3') label = 'P3';

      if (d.isJumat) {
        const curVal = (settingMalamSabtuPerTanggal && settingMalamSabtuPerTanggal[d.dateISO]) || 'pel1';
        if (sess === curVal) {
          label = `<span class="text-rose-700 font-bold" title="Slot ini dipinjam Asrama (Libur di MDNU)">${label} (Asr)</span>`;
        }
      }
      html += `<th class="col-sesi bg-indigo-50 text-indigo-950 ${borderThick}">${label}</th>`;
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

        // READ-ONLY: Santri tidak bisa mengedit sel (tidak ada onclick modal)
        const isManual = Boolean(cell[sess + '_manual']);
        sessionCells += `<td class="col-sesi ${borderThick} select-none">${renderBadge(val, 'mdnu', false, scanTime, isManual)}</td>`;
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

    const sName = santri.name || santri.nama || santri.pin;
    html += `<tr class="${rowBg} hover:bg-indigo-50/40 transition">
      <td class="col-pin sticky-col-pin font-mono font-bold text-slate-700 cursor-pointer hover:text-indigo-700 transition" onclick="bukaModalDetail('${escapeJs(santri.pin)}', '${escapeJs(monthVal)}')" title="Klik untuk Rapor & Riwayat Lengkap ${escapeHtml(sName)}">${escapeHtml(santri.pin)}</td>
      <td class="col-nama sticky-col-nama font-semibold text-slate-900 border-r-thick cursor-pointer hover:text-indigo-700 hover:underline transition" onclick="bukaModalDetail('${escapeJs(santri.pin)}', '${escapeJs(monthVal)}')" title="Klik untuk melihat Rapor & Riwayat Lengkap ${escapeHtml(sName)}">
        <div class="flex flex-col justify-center min-w-0">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="truncate">${escapeHtml(sName)}</span>
            ${isCutiMdnNow ? '<span class="text-[9px] px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-extrabold border border-sky-300 shrink-0">CUTI</span>' : ''}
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
    const todayISO = currentDateISO || ((window.PPNURules && window.PPNURules.getWIBTime) ? window.PPNURules.getWIBTime().dateISO : new Date().toISOString().slice(0, 10));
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
