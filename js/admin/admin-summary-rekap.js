/**
 * admin-summary-rekap.js - Mode Rekap Ringkas Semester Tertutup & Gabungan 1 Tahun (Portal Superadmin)
 */
const adminShowDailyDetail = { asrama: false, mdnu: false };

function isAdminSummaryPeriod(periodVal) {
  const val = String(periodVal || '').trim();
  if (val === 'all') return true;
  if (!val.startsWith('sem:')) return false;
  const semId = val.slice(4);
  const cfg = getNormalizedSemesterConfig();
  const sem = (cfg.semesters || []).find(s => s.id === semId);
  return Boolean(sem && sem.status === 'closed');
}

function toggleAdminDailyDetail(category) {
  const cat = (category === 'asrama') ? 'asrama' : 'mdnu';
  adminShowDailyDetail[cat] = !adminShowDailyDetail[cat];
  if (cat === 'asrama') renderAsramaSpreadsheet();
  else renderMDNUSpreadsheet();
}

function updateAdminBannerDetailToggle(category, periodVal, isSummaryActive) {
  const isAsr = (category === 'asrama');
  const btn = document.getElementById(isAsr ? 'btnToggleDetailAsrama' : 'btnToggleDetailMDNU');
  const nav = document.getElementById(isAsr ? 'scrollNavAsrama' : 'scrollNavMDNU');
  const canSummary = isAdminSummaryPeriod(periodVal);

  if (!canSummary) {
    adminShowDailyDetail[isAsr ? 'asrama' : 'mdnu'] = false;
  }
  if (btn) {
    btn.classList.toggle('hidden', !canSummary);
    if (canSummary) {
      btn.textContent = isSummaryActive ? 'Lihat Detail Harian' : 'Mode Ringkas';
    }
  }
  if (nav) {
    nav.classList.toggle('hidden', Boolean(isSummaryActive));
  }
}

function evalAdminLiveCounts(pin, category, dateList) {
  let countH = 0, countI = 0, countA = 0, totalJP = 0;
  const isAsr = (category === 'asrama');
  (dateList || []).forEach(d => {
    const cell = isAsr
      ? (window.PPNURules && window.PPNURules.getAsramaCell
          ? window.PPNURules.getAsramaCell({
              pin, dateISO: d.dateISO, dayOfWeek: d.dayOfWeek,
              asramaMatrix: asramaMatrixData, mdnuMatrix: mdnuMatrixData,
              manualCellOverrides, permissionDetailsMap, specialLiburAsrama,
              settingMalamSabtuPerTanggal, holidaysData, statusSantriAsrama,
              tglMulaiLajuSantri, tanggalMulaiSantri, cutiSantri, dispensasiSantri,
            })
          : {})
      : (window.PPNURules && window.PPNURules.getMDNUCell
          ? window.PPNURules.getMDNUCell({
              pin, dateISO: d.dateISO, dayOfWeek: d.dayOfWeek,
              mdnuMatrix: mdnuMatrixData, manualCellOverrides, permissionDetailsMap,
              settingMalamSabtuPerTanggal, holidaysData, statusSantriMDNU,
              tanggalMulaiSantri, cutiSantri, dispensasiSantri,
            })
          : {});
    (d.sessions || []).forEach(sess => {
      const val = cell[sess];
      if (val && val !== '-' && val !== 'LIBUR' && val !== 'LAJU' && val !== 'BELUM' && val !== 'BELUM_MULAI' && val !== 'K' && val !== 'KKN') {
        totalJP++;
        if (val === 'H') countH++;
        else if (val === 'I') countI++;
        else if (val === 'A' || val === 'T') countA++;
      }
    });
  });
  return { countH, countI, countA, totalJP };
}

function computeAdminSummaryRow(santri, category, periodVal, dateList) {
  const pin = String(santri.pin || '').toUpperCase().trim();
  const val = String(periodVal || '').trim();

  if (val.startsWith('sem:')) {
    const semId = val.slice(4);
    const snap = semesterArchives && semesterArchives[semId] && semesterArchives[semId].students && semesterArchives[semId].students[pin];
    if (snap && snap[category]) {
      const c = snap[category];
      const countH = Number(c.hadir || 0);
      const countI = Number(c.izin || 0);
      const countA = Number(c.alpha || 0) + Number(c.takzir || 0);
      return { countH, countI, countA, totalJP: countH + countI + countA, fromSnapshot: true };
    }
  }

  if (val === 'all') {
    const cfg = getNormalizedSemesterConfig();
    const closedSems = (cfg.semesters || []).filter(s => s.status === 'closed' && semesterArchives && semesterArchives[s.id] && semesterArchives[s.id].students);
    if (closedSems.length > 0) {
      let countH = 0, countI = 0, countA = 0;
      const coveredRanges = [];
      closedSems.forEach(s => {
        const startISO = category === 'asrama' ? (s.asramaStart || '2026-07-14') : (s.mdnuStart || '2026-07-18');
        const endISO = s.endDate || '2026-11-30';
        coveredRanges.push([startISO, endISO]);
        const snap = semesterArchives[s.id].students[pin];
        if (snap && snap[category]) {
          const c = snap[category];
          countH += Number(c.hadir || 0);
          countI += Number(c.izin || 0);
          countA += Number(c.alpha || 0) + Number(c.takzir || 0);
        }
      });
      const isBoyongLive = (statusSantriAsrama && statusSantriAsrama[pin] === 'boyong') || (statusSantriMDNU && statusSantriMDNU[pin] === 'boyong');
      if (!isBoyongLive) {
        const liveDates = (dateList || []).filter(d => !coveredRanges.some(([st, en]) => d.dateISO >= st && d.dateISO <= en));
        const live = evalAdminLiveCounts(pin, category, liveDates);
        countH += live.countH;
        countI += live.countI;
        countA += live.countA;
      }
      return { countH, countI, countA, totalJP: countH + countI + countA, fromSnapshot: true };
    }
  }

  const live = evalAdminLiveCounts(pin, category, dateList);
  return { ...live, fromSnapshot: false };
}

function renderAdminSummaryTable(category, table, list, periodVal, namaBulanLabel, dateList, filterKelas, statusOverrides = null) {
  const effAsr = (statusOverrides && statusOverrides.statusAsrama) || statusSantriAsrama;
  const effMdn = (statusOverrides && statusOverrides.statusMDNU) || statusSantriMDNU;
  const isArchiveSnap = Boolean(statusOverrides && statusOverrides.isArchive);
  const cutiRefDate = (() => { const t = getAdminTodayISO(); const last = (dateList && dateList.length) ? dateList[dateList.length - 1].dateISO : t; return (last && last < t) ? last : t; })();
  const isAsr = (category === 'asrama');
  const bTitle = document.getElementById(isAsr ? 'bannerAsramaTitle' : 'bannerMDNUTitle');
  const bSub = document.getElementById(isAsr ? 'bannerAsramaSub' : 'bannerMDNUSub');
  const isFilterPutriSum = filterKelas === 'putri' || Boolean(window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass && window.PPNUSantriStore.isPutriClass(filterKelas));
  const asrSumGroup = isFilterPutriSum ? 'ASRAMA PUTRI' : (filterKelas === 'all' ? 'ASRAMA (PUTRA & PUTRI)' : 'ASRAMA PUTRA');
  const labelKelas = (filterKelas && !['all', 'putra', 'putri'].includes(filterKelas)) ? (isAsr ? ` [KELAS ${filterKelas}]` : `KELAS ${filterKelas}`) : (isAsr ? '' : 'SEMUA KELAS');
  if (bTitle) {
    bTitle.textContent = isAsr
      ? `REKAPITULASI ${asrSumGroup}${labelKelas} - ${namaBulanLabel.toUpperCase()}`
      : `TABEL REKAPITULASI MDNU - ${labelKelas} (${namaBulanLabel.toUpperCase()})`;
  }
  if (bSub) {
    const modeDesc = String(periodVal || '').trim() === 'all' ? 'Gabungan 1 Tahun' : 'Arsip Final';
    bSub.textContent = `Mode Ringkas • ${modeDesc} (${list.length} santri) — Pilih per bulan untuk detail harian`;
  }

  const headMain = isAsr ? 'bg-emerald-100 text-emerald-950' : 'bg-indigo-100 text-indigo-950';
  const headSub = isAsr ? 'bg-emerald-50 text-emerald-950' : 'bg-indigo-50 text-indigo-950';
  const rowHover = isAsr ? 'hover:bg-emerald-50/40' : 'hover:bg-indigo-50/40';

  let html = `<thead class="sticky-header">
    <tr class="${headMain} text-[11px]">
      <th class="col-pin sticky-col-pin font-black ${headMain}">PIN</th>
      <th class="col-nama sticky-col-nama font-black border-r-thick ${headMain}">NAMA SANTRI</th>
      <th class="col-stat bg-[#cfe2f3] text-slate-800 font-bold">H</th>
      <th class="col-stat bg-[#cfe2f3] text-slate-800 font-bold">A</th>
      <th class="col-stat bg-[#cfe2f3] text-slate-800 font-bold">I</th>
      <th class="col-stat bg-slate-100 text-slate-800 font-bold">JP</th>
      <th class="col-pct bg-red-100 text-red-900 font-black">% ALPHA</th>
      <th class="px-3 py-2 text-center font-black ${headSub}">STATUS</th>
    </tr>
  </thead>
  <tbody>`;

  list.forEach((santri, idx) => {
    const rowBg = idx % 2 === 0 ? 'bg-white' : 'bg-slate-50';
    const { countH, countI, countA, totalJP } = computeAdminSummaryRow(santri, category, periodVal, dateList);
    const alphaFmt = (window.PPNUStorageAdapter && window.PPNUStorageAdapter.formatAlphaPercent)
      ? window.PPNUStorageAdapter.formatAlphaPercent(countA, totalJP)
      : { label: `${totalJP > 0 ? Math.round((countA / totalJP) * 100) : 0}%`, isOverLimit: (totalJP > 0 && countA * 100 >= totalJP * 15) };
    const cellPercentClass = alphaFmt.isOverLimit ? 'bg-red-600 text-white font-black' : 'bg-white text-slate-800 font-semibold';

    const statusMap = isAsr ? effAsr : effMdn;
    const stNow = statusMap && statusMap[santri.pin];
    const isLaju = isAsr && (stNow === 'laju' || stNow === 'kantin');
    const isCuti = isArchiveSnap
      ? (stNow === 'cuti')
      : (window.PPNURules && window.PPNURules.isSantriCutiOnDate
          ? window.PPNURules.isSantriCutiOnDate(santri.pin, category, cutiRefDate, effAsr, effMdn, cutiSantri)
          : (stNow === 'cuti'));
    const statusPill = totalJP === 0
      ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500">Belum Ada Sesi</span>'
      : (alphaFmt.isOverLimit
          ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">Terancam &ge; 15%</span>'
          : '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">Aman &lt; 15%</span>');

    html += `<tr class="${rowBg} ${rowHover} transition">
      <td class="col-pin sticky-col-pin font-mono font-bold text-slate-700">${escapeHtml(santri.pin)}</td>
      <td class="col-nama sticky-col-nama font-semibold text-slate-900 border-r-thick" title="${escapeHtml(santri.name)}">
        <div class="flex flex-col justify-center min-w-0">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="truncate">${escapeHtml(santri.name)}</span>
            ${isLaju ? '<span class="text-[9px] px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 font-extrabold border border-amber-300 shrink-0">LAJU</span>' : ''}
            ${isCuti ? '<span class="text-[9px] px-1.5 py-0.2 rounded bg-sky-100 text-sky-800 font-extrabold border border-sky-300 shrink-0">CUTI</span>' : ''}
          </div>
          <span class="block sm:hidden text-[9px] font-mono font-bold text-slate-500 leading-tight">${escapeHtml(santri.pin)}</span>
        </div>
      </td>
      <td class="col-stat font-mono font-bold text-emerald-900 bg-emerald-50/40">${countH}</td>
      <td class="col-stat font-mono font-bold text-rose-900 bg-rose-50/40">${countA}</td>
      <td class="col-stat font-mono font-bold text-amber-900 bg-amber-50/40">${countI}</td>
      <td class="col-stat font-mono font-bold text-slate-800 bg-slate-100">${totalJP}</td>
      <td class="col-pct font-mono ${cellPercentClass}">${alphaFmt.label}</td>
      <td class="px-3 py-1.5 text-center whitespace-nowrap">${statusPill}</td>
    </tr>`;
  });

  if (list.length === 0) {
    html += `<tr><td colspan="8" class="py-6 text-center text-slate-400 text-xs">Tidak ada santri yang cocok dengan pencarian/filter.</td></tr>`;
  }

  html += `</tbody>`;
  table.innerHTML = html;
}
