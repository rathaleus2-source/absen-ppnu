/**
 * santri-modal.js - Modal Detail Rapor & Timeline Jurnal Presensi Santri
 */
let currentModalPeriod = null;

function resolveModalPeriodFromInput(periodOverride) {
  const cfg = getNormalizedSemesterConfig();
  const fallbackPeriod = currentPeriodKartu || `sem:${cfg.activeSemesterId}`;
  const raw = String(periodOverride || '').trim();
  if (!raw) {
    return { period: fallbackPeriod, timelineMonth: 'all' };
  }
  if (raw === 'all' || raw.startsWith('sem:')) {
    return { period: raw, timelineMonth: 'all' };
  }
  if (/^\d{4}-\d{2}$/.test(raw)) {
    const mStart = `${raw}-01`;
    const [yy, mm] = raw.split('-').map(Number);
    const lastDay = String(new Date(Date.UTC(yy, mm, 0)).getUTCDate()).padStart(2, '0');
    const mEnd = `${raw}-${lastDay}`;
    const matched = (cfg.semesters || []).find(sem => {
      const sStart = sem.asramaStart || sem.mdnuStart || '0000-01-01';
      const sEnd = sem.endDate || '9999-12-31';
      return mStart <= sEnd && mEnd >= sStart;
    });
    return {
      period: matched ? `sem:${matched.id}` : `sem:${cfg.activeSemesterId}`,
      timelineMonth: raw,
    };
  }
  return { period: fallbackPeriod, timelineMonth: 'all' };
}

function bukaModalDetail(pin, periodOverride = null) {
  if (!pin) return;
  pin = String(pin).toUpperCase().trim();
  const { period: activePeriod, timelineMonth: initTimelineMonth } = resolveModalPeriodFromInput(periodOverride);
  currentModalPeriod = activePeriod;
  const isSnapMode = Boolean(getClosedSnapshotForPeriod(activePeriod));
  let santri = buildKartuMasterList(activePeriod).find(s => String(s.pin).toUpperCase().trim() === pin);
  if (!santri) santri = getSantriMasterList().find(s => String(s.pin).toUpperCase().trim() === pin);
  if (!santri) return;

  const asramaStatus = isSnapMode
    ? String(santri.status || 'mukim').toLowerCase().trim()
    : String((statusSantriAsrama && statusSantriAsrama[pin]) || santri.status || 'mukim').toLowerCase().trim();
  const isPutri = Boolean(window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass && window.PPNUSantriStore.isPutriClass(pin));
  const isPutriAsrActive = isSnapMode ? false : (window.PPNUAsramaPutriRules ? PPNUAsramaPutriRules.isActiveForPeriod(activePeriod, getNormalizedSemesterConfig()) : false);
  const isLaju = isSnapMode
    ? Boolean(santri.isLaju)
    : ((isPutri && !isPutriAsrActive) || (asramaStatus === 'laju' || asramaStatus === 'kantin'));
  const isPutriExemptAsrama = isPutri && isLaju;
  const isKantin = (!isPutri && asramaStatus === 'kantin');
  const rekap = hitungRekapSantri(pin, isLaju, null, activePeriod);

  const cfg = getNormalizedSemesterConfig();
  const resolvedP = (window.PPNUStorageAdapter && window.PPNUStorageAdapter.resolvePeriodDateRange)
    ? window.PPNUStorageAdapter.resolvePeriodDateRange(activePeriod, 'asrama', cfg, getSantriTodayISO(), true)
    : { shortLabel: 'Semester 1' };
  const periodBadgeEl = document.getElementById('modalPeriodBadge');
  if (periodBadgeEl) periodBadgeEl.innerText = resolvedP.shortLabel || resolvedP.label || 'Semester 1';

  // Log Scan Hari Ini
  const mToday = (mdnuMatrixData[pin] && mdnuMatrixData[pin][currentDateISO]) || {};
  const aToday = (asramaMatrixData[pin] && asramaMatrixData[pin][currentDateISO]) || {};
  const fpTime = mToday.sore_time || mToday.pel1_time || mToday.pel2_time || mToday.pel3_time || aToday.subuh_time || aToday.malam_time || '';

  let domisiliText = 'Santri Mukim';
  if (isPutri) domisiliText = isPutriExemptAsrama ? 'Santri Putri (MDNU)' : 'Santri Putri (Mukim)';
  else if (isKantin) domisiliText = 'Santri Kantin (Laju Khusus)';
  else if (isLaju) domisiliText = 'Santri Laju';
  else if (asramaStatus === 'cuti' || (!isSnapMode && statusSantriMDNU && statusSantriMDNU[pin] === 'cuti')) domisiliText = 'Santri Cuti';
  const activeCuti = (!isSnapMode && window.PPNURules && window.PPNURules.getActiveCutiEntry)
    ? window.PPNURules.getActiveCutiEntry(pin, 'any', currentDateISO, statusSantriAsrama, statusSantriMDNU, typeof cutiSantri !== 'undefined' ? cutiSantri : {})
    : null;
  const cutiSuffix = (activeCuti && domisiliText !== 'Santri Cuti')
    ? ` • Sedang Cuti${activeCuti.selesai ? ` (s.d. ${activeCuti.selesai})` : ''}`
    : '';

  document.getElementById('modalPin').innerText = pin;
  document.getElementById('modalNama').innerText = santri.name || santri.nama || pin;
  document.getElementById('modalKelasKependudukan').innerText = `Kelas ${santri.kelas || '-'} • ${domisiliText}${cutiSuffix}`;

  // 1. Kotak Vonis Kelayakan Naik Kelas
  const boxVonis = document.getElementById('modalVonisNaikKelas');
  if (rekap.isNaikKelasAman) {
    boxVonis.className = 'p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1';
    const amanDesc = isPutriExemptAsrama
      ? `Kehadiran MDNU (${rekap.mdnu.alphaPercent}%) aman di bawah batas toleransi 15%. Rapor siap diproses.`
      : `Kehadiran MDNU (${rekap.mdnu.alphaPercent}%) dan Asrama (${rekap.asrama.alphaPercent}%) keduanya aman di bawah batas toleransi 15%. Rapor siap diproses.`;
    boxVonis.innerHTML = `
      <div class="flex items-center gap-1.5 font-bold text-xs text-emerald-800">
        <span>🎉 Selamat! Memenuhi Syarat Naik Kelas</span>
      </div>
      <p class="text-[11px] text-emerald-700 leading-relaxed">
        ${amanDesc}
      </p>
    `;
  } else {
    let alasan = [];
    if (!rekap.mdnu.isSafe) {
      alasan.push(isSnapMode
        ? `MDNU alpa ${rekap.mdnu.alphaPercent}%`
        : `MDNU alpa ${rekap.mdnu.alphaPercent}% (butuh +${rekap.mdnu.neededSessions} jam)`);
    }
    if (!isPutriExemptAsrama && !rekap.asrama.isSafe) {
      alasan.push(isSnapMode
        ? `Asrama alpa ${rekap.asrama.alphaPercent}%`
        : `Asrama alpa ${rekap.asrama.alphaPercent}% (butuh +${rekap.asrama.neededSessions} sesi)`);
    }

    boxVonis.className = 'p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 space-y-1';
    const warningBody = isSnapMode
      ? `Arsip final periode telah ditutup. Kendala presensi: <b>${alasan.join(' dan ')}</b>. Hubungi Pengurus Keamanan / Madrasah untuk klarifikasi rapor.`
      : `Kendala presensi: <b>${alasan.join(' dan ')}</b>. Segera penuhi jam kehadiran tanpa bolos atau hubungi Pengurus Keamanan!`;
    boxVonis.innerHTML = `
      <div class="flex items-center gap-1.5 font-bold text-xs text-rose-800">
        <span>⚠️ Peringatan: Terancam Tidak Naik Kelas</span>
      </div>
      <p class="text-[11px] text-rose-700 leading-relaxed">
        ${warningBody}
      </p>
    `;
  }

  // 2. Data Rapor MDNU
  const mdnuTitleEl = document.getElementById('modalMdnuTitleText');
  if (mdnuTitleEl) {
    mdnuTitleEl.innerHTML = isPutri
      ? '<span>🏢</span> Rapor Madrasah MDNU (Jam 1 &amp; 2)'
      : '<span>🏢</span> Rapor Madrasah MDNU (Sore &amp; Pel 1-3)';
  }
  const mdnuBadge = document.getElementById('modalMdnuBadge');
  mdnuBadge.className = rekap.mdnu.isSafe 
    ? 'text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-white text-teal-900 border border-teal-300 shrink-0'
    : 'text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-rose-700 text-white shrink-0';
  mdnuBadge.innerText = rekap.mdnu.isSafe ? `Aman (${rekap.mdnu.alphaPercent}%)` : `Alpa ${rekap.mdnu.alphaPercent}%`;
  document.getElementById('modalMdnuH').innerText = rekap.mdnu.hadir;
  document.getElementById('modalMdnuI').innerText = rekap.mdnu.izin;
  document.getElementById('modalMdnuA').innerText = rekap.mdnu.alpha;
  document.getElementById('modalMdnuT').innerText = rekap.mdnu.takzir;
  document.getElementById('modalMdnuCalcMsg').innerText = isSnapMode
    ? (rekap.mdnu.isSafe
        ? 'Arsip final MDNU berstatus aman (< 15% alpa).'
        : `Arsip final MDNU mencapai ${rekap.mdnu.alphaPercent}% alpa (batas aman < 15%).`)
    : rekap.mdnu.message;

  // 3. Data Rapor Asrama
  const asramaCard = document.getElementById('modalAsramaCard');
  if (asramaCard) asramaCard.classList.toggle('hidden', isPutriExemptAsrama);
  const asramaTitleEl = document.getElementById('modalAsramaTitle');
  if (asramaTitleEl) {
    asramaTitleEl.innerHTML = isPutri
      ? '<span>🕌</span> Rapor Asrama Putri (Subuh, Tahfidz, Maghrib)'
      : '<span>🕌</span> Rapor Asrama Putra (Subuh &amp; Malam)';
  }
  const fpLogBox = document.getElementById('modalFpLogBox');
  if (fpLogBox) fpLogBox.classList.toggle('hidden', isPutri);
  const asramaBadge = document.getElementById('modalAsramaBadge');
  asramaBadge.className = rekap.asrama.isSafe 
    ? 'text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-white text-emerald-900 border border-emerald-300 shrink-0'
    : 'text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-rose-700 text-white shrink-0';
  asramaBadge.innerText = rekap.asrama.isSafe ? `Aman (${rekap.asrama.alphaPercent}%)` : `Alpa ${rekap.asrama.alphaPercent}%`;
  document.getElementById('modalAsramaH').innerText = rekap.asrama.hadir;
  document.getElementById('modalAsramaI').innerText = rekap.asrama.izin;
  document.getElementById('modalAsramaA').innerText = rekap.asrama.alpha;
  document.getElementById('modalAsramaT').innerText = rekap.asrama.takzir;
  let asramaMsg = '';
  if (isLaju && rekap.asrama.isExempt) {
    asramaMsg = 'Santri Laju/Kantin (Bebas kewajiban absensi asrama, otomatis memenuhi syarat).';
  } else if (isSnapMode) {
    asramaMsg = rekap.asrama.isSafe
      ? 'Arsip final Asrama berstatus aman (< 15% alpa).'
      : `Arsip final Asrama mencapai ${rekap.asrama.alphaPercent}% alpa (batas aman < 15%).`;
  } else {
    asramaMsg = (rekap.asrama.message || (isPutri ? 'Kehadiran Asrama Putri (Subuh, Tahfidz, Maghrib).' : 'Kehadiran Asrama Putra (Subuh & Malam).'))
      .replace(/jam pelajaran/gi, 'sesi asrama');
  }
  document.getElementById('modalAsramaCalcMsg').innerText = asramaMsg;

  // 4. Log Scan Finger
  document.getElementById('modalFpLog').innerText = fpTime ? `Tap ${fpTime} WIB` : 'Belum Tap';

  // 5. Render Timeline Per Tanggal
  currentModalPin = pin;
  currentTimelineFilter = 'all';
  currentTimelineMonth = initTimelineMonth || 'all';
  updateTimelineFilterTabsUI();
  renderModalTimeline();

  const modalEl = document.getElementById('detailModal');
  if (modalEl) modalEl.classList.remove('hidden');
}

function tutupModalDetail(e) {
  const modalEl = document.getElementById('detailModal');
  if (modalEl) modalEl.classList.add('hidden');
  currentModalPin = null;
  currentModalPeriod = null;
}

function setTimelineFilter(filter) {
  currentTimelineFilter = filter;
  updateTimelineFilterTabsUI();
  renderModalTimeline();
}

function setTimelineMonth(monthKey) {
  currentTimelineMonth = monthKey || 'all';
  renderModalTimeline();
}

function updateTimelineFilterTabsUI() {
  const tabs = {
    all: document.getElementById('tabTlAll'),
    alpha: document.getElementById('tabTlAlpha'),
    izin: document.getElementById('tabTlIzin'),
    hadir: document.getElementById('tabTlHadir')
  };
  
  Object.keys(tabs).forEach(k => {
    const el = tabs[k];
    if (!el) return;
    if (k === currentTimelineFilter) {
      if (k === 'alpha') {
        el.className = 'px-2.5 py-1 rounded-lg font-bold transition shrink-0 bg-rose-700 text-white shadow-2xs';
      } else if (k === 'izin') {
        el.className = 'px-2.5 py-1 rounded-lg font-bold transition shrink-0 bg-amber-600 text-white shadow-2xs';
      } else if (k === 'hadir') {
        el.className = 'px-2.5 py-1 rounded-lg font-bold transition shrink-0 bg-emerald-700 text-white shadow-2xs';
      } else {
        el.className = 'px-2.5 py-1 rounded-lg font-bold transition shrink-0 bg-slate-900 text-white shadow-2xs';
      }
    } else {
      if (k === 'alpha') {
        el.className = 'px-2.5 py-1 rounded-lg font-bold transition shrink-0 bg-slate-100 text-rose-700 hover:bg-rose-50 border border-slate-200';
      } else if (k === 'izin') {
        el.className = 'px-2.5 py-1 rounded-lg font-bold transition shrink-0 bg-slate-100 text-amber-700 hover:bg-amber-50 border border-slate-200';
      } else if (k === 'hadir') {
        el.className = 'px-2.5 py-1 rounded-lg font-bold transition shrink-0 bg-slate-100 text-emerald-700 hover:bg-emerald-50 border border-slate-200';
      } else {
        el.className = 'px-2.5 py-1 rounded-lg font-bold transition shrink-0 bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200';
      }
    }
  });
}

function formatTglIndo(iso) {
  if (!iso) return '-';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  const hari = days[d.getDay()] || '';
  const tgl = parts[2];
  const bln = months[Number(parts[1]) - 1] || parts[1];
  const thn = parts[0];
  return `${hari}, ${tgl} ${bln} ${thn}`;
}

function renderSessionBadge(title, val, time, isManual = false) {
  const manualHint = isManual ? `<div class="text-[7.5px] font-bold text-sky-700 mt-0.5">Manual</div>` : '';
  if (val === 'H') {
    const bg = isManual ? 'bg-sky-50 border-sky-300 border-dashed' : 'bg-emerald-50 border-emerald-200';
    const tc1 = isManual ? 'text-sky-700' : 'text-emerald-600';
    const tc2 = isManual ? 'text-sky-900' : 'text-emerald-800';
    return `
      <div class="p-1 rounded-lg ${bg} border text-center" title="${isManual ? 'Hadir (Input/Ubah Manual)' : 'Hadir'}">
        <div class="text-[8.5px] ${tc1} font-medium">${title}</div>
        <div class="text-[10px] font-extrabold ${tc2}">Hadir</div>
        ${time ? `<div class="text-[8px] font-mono font-bold ${tc1}">${time}</div>` : ''}
        ${manualHint}
      </div>
    `;
  }
  if (val === 'A') {
    return `
      <div class="p-1 rounded-lg bg-rose-100 border ${isManual ? 'border-dashed border-rose-400' : 'border-rose-300'} text-center" title="${isManual ? 'ALPHA (Diubah Manual)' : 'ALPHA'}">
        <div class="text-[8.5px] text-rose-600 font-bold">${title}</div>
        <div class="text-[10px] font-black text-rose-800">ALPHA</div>
        <div class="text-[8px] text-rose-600 font-semibold">${isManual ? 'Manual' : 'Bolos'}</div>
      </div>
    `;
  }
  if (val === 'I') {
    return `
      <div class="p-1 rounded-lg bg-amber-50 border ${isManual ? 'border-dashed border-amber-400' : 'border-amber-200'} text-center" title="${isManual ? 'Izin (Input/Ubah Manual)' : 'Izin'}">
        <div class="text-[8.5px] text-amber-600 font-medium">${title}</div>
        <div class="text-[10px] font-bold text-amber-800">Izin</div>
        <div class="text-[8px] text-amber-600">${isManual ? 'Manual' : 'Surat'}</div>
      </div>
    `;
  }
  if (val === 'T') {
    return `
      <div class="p-1 rounded-lg bg-indigo-50 border ${isManual ? 'border-dashed border-indigo-400' : 'border-indigo-200'} text-center" title="${isManual ? 'Takzir (Diubah Manual)' : 'Takzir'}">
        <div class="text-[8.5px] text-indigo-600 font-medium">${title}</div>
        <div class="text-[10px] font-bold text-indigo-800">Takzir</div>
        <div class="text-[8px] text-indigo-600">${isManual ? 'Manual' : 'Sanksi'}</div>
      </div>
    `;
  }
  if (val === 'K' || val === 'KKN') {
    return `
      <div class="p-1 rounded-lg bg-teal-50 border ${isManual ? 'border-dashed border-teal-400' : 'border-teal-200'} text-center" title="Dispensasi (KKN / Tugas Pondok)">
        <div class="text-[8.5px] text-teal-700 font-medium">${title}</div>
        <div class="text-[10px] font-bold text-teal-900">Dispen</div>
        <div class="text-[8px] text-teal-700">KKN</div>
      </div>
    `;
  }
  if (val === 'LIBUR' || val === 'LAJU') {
    return `
      <div class="p-1 rounded-lg bg-slate-50 border border-slate-100 text-center">
        <div class="text-[8.5px] text-slate-400 font-medium">${title}</div>
        <div class="text-[10px] font-bold text-slate-400 italic">${val === 'LAJU' ? 'Laju' : 'Libur'}</div>
      </div>
    `;
  }
  return `
    <div class="p-1 rounded-lg bg-slate-50 border border-slate-100 text-center">
      <div class="text-[8.5px] text-slate-400 font-medium">${title}</div>
      <div class="text-[10px] font-bold text-slate-300">-</div>
    </div>
  `;
}

function renderModalTimeline() {
  const pin = currentModalPin;
  const container = document.getElementById('modalTimelineContainer');
  if (!pin || !container) return;
  const isPutri = Boolean(window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass && window.PPNUSantriStore.isPutriClass(pin));

  const mdnuHistory = mdnuMatrixData[pin] || {};
  const asramaHistory = asramaMatrixData[pin] || {};

  // Himpun seluruh tanggal yang terekam atau memiliki izin/override
  const dateSet = new Set([
    ...Object.keys(mdnuHistory).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)),
    ...Object.keys(asramaHistory).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d))
  ]);
  const pinPrefix = `${pin}__`;
  if (permissionDetailsMap) {
    Object.keys(permissionDetailsMap).forEach(k => {
      if (k.startsWith(pinPrefix)) {
        const parts = k.split('__');
        if (parts[1] && /^\d{4}-\d{2}-\d{2}$/.test(parts[1])) dateSet.add(parts[1]);
      }
    });
  }
  if (manualCellOverrides) {
    Object.keys(manualCellOverrides).forEach(k => {
      if (k.startsWith(pinPrefix)) {
        const parts = k.split('__');
        if (parts[1] && /^\d{4}-\d{2}-\d{2}$/.test(parts[1])) dateSet.add(parts[1]);
      }
    });
  }
  if (currentDateISO && /^\d{4}-\d{2}-\d{2}$/.test(currentDateISO)) {
    dateSet.add(currentDateISO);
  }

  const allDatesRaw = Array.from(dateSet).sort((a, b) => b.localeCompare(a));
  const activePeriod = currentModalPeriod || currentPeriodKartu || `sem:${getNormalizedSemesterConfig().activeSemesterId}`;
  const cfg = getNormalizedSemesterConfig();
  const todayISO = getSantriTodayISO();
  const resAsr = (window.PPNUStorageAdapter && window.PPNUStorageAdapter.resolvePeriodDateRange)
    ? window.PPNUStorageAdapter.resolvePeriodDateRange(activePeriod, 'asrama', cfg, todayISO, true)
    : { ranges: [] };
  const resMdn = (window.PPNUStorageAdapter && window.PPNUStorageAdapter.resolvePeriodDateRange)
    ? window.PPNUStorageAdapter.resolvePeriodDateRange(activePeriod, 'mdnu', cfg, todayISO, true)
    : { ranges: [] };
  const activeRanges = [...(resAsr.ranges || []), ...(resMdn.ranges || [])];
  const allDates = allDatesRaw.filter(d => activeRanges.some(r => d >= r.startISO && d <= r.endISO));

  // Populasikan dropdown filter bulan pada Modal Detail Santri
  const selMonthEl = document.getElementById('selectModalTimelineMonth');
  const monthNamesFull = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const availableMonths = [];
  const seenMonths = new Set();
  allDates.forEach(d => {
    const ym = d.slice(0, 7);
    if (!seenMonths.has(ym)) {
      seenMonths.add(ym);
      availableMonths.push(ym);
    }
  });
  if (currentTimelineMonth !== 'all' && !seenMonths.has(currentTimelineMonth)) {
    currentTimelineMonth = 'all';
  }
  if (selMonthEl) {
    let mHtml = `<option value="all">Semua Bulan (${allDates.length} hari)</option>`;
    availableMonths.forEach(ym => {
      const [y, m] = ym.split('-');
      const mLabel = `${monthNamesFull[Number(m) - 1] || m} ${y}`;
      mHtml += `<option value="${ym}">${mLabel}</option>`;
    });
    selMonthEl.innerHTML = mHtml;
    selMonthEl.value = currentTimelineMonth;
  }

  const datesToEval = (currentTimelineMonth === 'all')
    ? allDates
    : allDates.filter(d => d.startsWith(currentTimelineMonth + '-'));

  let totalWithRecord = 0;
  let countAlpha = 0;
  let countIzin = 0;
  let countHadir = 0;

  const dayRecords = datesToEval.map(d => {
    const parts = d.split('-');
    const dayOfWeek = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])).getDay();

    const mdnCell = (window.PPNURules && window.PPNURules.getMDNUCell)
      ? window.PPNURules.getMDNUCell({
          pin,
          dateISO: d,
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

    const asrCell = (window.PPNURules && window.PPNURules.getAsramaCell)
      ? window.PPNURules.getAsramaCell({
          pin,
          dateISO: d,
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

    const mdnuList = isPutri
      ? [
          { key: 'pel1', label: 'Jam 1', val: mdnCell.pel1, time: mdnCell.pel1_time, manual: Boolean(mdnCell.pel1_manual) },
          { key: 'pel2', label: 'Jam 2', val: mdnCell.pel2, time: mdnCell.pel2_time, manual: Boolean(mdnCell.pel2_manual) }
        ]
      : [
          { key: 'sore', label: 'Sore', val: mdnCell.sore, time: mdnCell.sore_time, manual: Boolean(mdnCell.sore_manual) },
          { key: 'pel1', label: 'Pel 1', val: mdnCell.pel1, time: mdnCell.pel1_time, manual: Boolean(mdnCell.pel1_manual) },
          { key: 'pel2', label: 'Pel 2', val: mdnCell.pel2, time: mdnCell.pel2_time, manual: Boolean(mdnCell.pel2_manual) },
          { key: 'pel3', label: 'Pel 3', val: mdnCell.pel3, time: mdnCell.pel3_time, manual: Boolean(mdnCell.pel3_manual) }
        ];

    const isPutriAsrActiveT = window.PPNUAsramaPutriRules ? PPNUAsramaPutriRules.isActiveOnDate(d) : (d >= '2026-12-01');
    const showAsramaT = !isPutri || isPutriAsrActiveT;
    const asramaList = showAsramaT
      ? (isPutri
          ? [
              { key: 'subuh', label: 'Subuh', val: asrCell.subuh, time: asrCell.subuh_time, manual: Boolean(asrCell.subuh_manual) },
              { key: 'tahfidz', label: 'Tahfidz', val: asrCell.tahfidz, time: asrCell.tahfidz_time, manual: Boolean(asrCell.tahfidz_manual) },
              { key: 'maghrib', label: 'Maghrib', val: asrCell.maghrib, time: asrCell.maghrib_time, manual: Boolean(asrCell.maghrib_manual) }
            ]
          : [
              { key: 'subuh', label: 'Subuh', val: asrCell.subuh, time: asrCell.subuh_time, manual: Boolean(asrCell.subuh_manual) },
              { key: 'malam', label: 'Malam', val: asrCell.malam, time: asrCell.malam_time, manual: Boolean(asrCell.malam_manual) }
            ])
      : [];

    const allSessions = [...mdnuList, ...asramaList];
    const hasAnySession = allSessions.some(s => s.val && s.val !== '-' && s.val !== 'LIBUR' && s.val !== 'LAJU' && s.val !== 'BELUM' && s.val !== 'BELUM_MULAI');

    const hasA = allSessions.some(s => s.val === 'A' || s.val === 'T');
    const hasI = allSessions.some(s => s.val === 'I');
    const hasH = allSessions.some(s => s.val === 'H');
    const isFullHadir = hasH && !hasA;

    if (hasAnySession) totalWithRecord++;
    if (hasA) countAlpha++;
    if (hasI) countIzin++;
    if (isFullHadir) countHadir++;

    // Kumpulkan semua surat izin resmi unik pada tanggal ini
    const permList = [];
    const seenPerm = new Set();
    if (permissionDetailsMap) {
      Object.keys(permissionDetailsMap).forEach(k => {
        if (k.startsWith(`${pin}__${d}__`)) {
          const pObj = permissionDetailsMap[k];
          if (!pObj) return;
          const alasan = typeof pObj === 'object' ? (pObj.alasan || 'Izin Resmi') : String(pObj);
          const pemberi = typeof pObj === 'object' ? (pObj.pemberiIzin || 'Pos Keamanan') : 'Pos Keamanan';
          const durasi = (typeof pObj === 'object' && pObj.durasi) ? ` - ${pObj.durasi}` : '';
          const sig = `${alasan}|${pemberi}|${durasi}`;
          if (!seenPerm.has(sig)) {
            seenPerm.add(sig);
            permList.push({ alasan, pemberi, durasi });
          }
        }
      });
    }

    return {
      dateISO: d,
      indoDate: formatTglIndo(d),
      isToday: (d === currentDateISO),
      hasAnySession,
      hasA,
      hasI,
      hasH,
      isFullHadir,
      mdnuList,
      asramaList,
      permList
    };
  });

  const countEl = document.getElementById('modalTimelineCount');
  if (countEl) countEl.innerText = `${totalWithRecord} Hari Tercatat`;
  const cntAlphaEl = document.getElementById('badgeCountAlpha');
  if (cntAlphaEl) cntAlphaEl.innerText = countAlpha;
  const cntIzinEl = document.getElementById('badgeCountIzin');
  if (cntIzinEl) cntIzinEl.innerText = countIzin;

  let filtered = dayRecords.filter(r => {
    if (currentTimelineFilter === 'alpha') return r.hasA;
    if (currentTimelineFilter === 'izin') return r.hasI;
    if (currentTimelineFilter === 'hadir') return r.isFullHadir;
    return r.hasAnySession || r.isToday;
  });

  if (filtered.length === 0) {
    if (currentTimelineFilter === 'alpha') {
      container.innerHTML = `
        <div class="p-5 text-center bg-emerald-50/70 rounded-2xl border border-emerald-200 space-y-1.5">
          <div class="text-2xl">🎉</div>
          <div class="text-xs font-bold text-emerald-900">Alhamdulillah, Nol Alpa!</div>
          <p class="text-[10.5px] text-emerald-700 leading-tight">
            Tidak ditemukan catatan bolos/alpha pada santri ini. Disiplin terjaga dengan baik!
          </p>
        </div>
      `;
    } else if (currentTimelineFilter === 'izin') {
      container.innerHTML = `
        <div class="p-5 text-center bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
          <div class="text-2xl">📋</div>
          <div class="text-xs font-bold text-slate-700">Tidak Ada Riwayat Izin</div>
          <p class="text-[10px] text-slate-500">Santri tidak tercatat memiliki izin tertulis pada data saat ini.</p>
        </div>
      `;
    } else {
      container.innerHTML = `
        <div class="p-5 text-center bg-slate-50 rounded-2xl border border-slate-200 text-slate-400 text-xs">
          Belum ada rekaman presensi pada filter ini.
        </div>
      `;
    }
    return;
  }

  let html = '';
  filtered.forEach(r => {
    let cardBorder = 'border-slate-200 bg-white';
    let statusPill = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">Hadir Sebagian</span>`;

    if (r.hasA) {
      cardBorder = 'border-rose-300 bg-rose-50/30 shadow-sm';
      statusPill = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 flex items-center gap-1">
        <span class="w-1.5 h-1.5 rounded-full bg-rose-500"></span> Ada Alpha
      </span>`;
    } else if (r.hasI) {
      cardBorder = 'border-amber-300 bg-amber-50/30';
      statusPill = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 flex items-center gap-1">
        <span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span> Izin Resmi
      </span>`;
    } else if (r.isFullHadir) {
      cardBorder = 'border-emerald-200 bg-white';
      statusPill = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 flex items-center gap-1">
        <span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Hadir Penuh
      </span>`;
    }

    html += `
      <div class="p-2.5 rounded-2xl border ${cardBorder} space-y-2 transition">
        <div class="flex items-center justify-between text-xs">
          <div class="font-extrabold text-slate-800 flex items-center gap-1.5">
            <span>${r.indoDate}</span>
            ${r.isToday ? '<span class="text-[9px] bg-slate-900 text-white font-bold px-1.5 py-0.5 rounded-full">Hari Ini</span>' : ''}
          </div>
          <div>${statusPill}</div>
        </div>

        <!-- Sesi MDNU -->
        <div class="bg-white/90 p-2 rounded-xl border border-slate-200 space-y-1">
          <div class="text-[9.5px] font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
            <span class="flex items-center gap-1">🏢 <span>MDNU (Ngaji Kitab)</span></span>
            <span class="text-[9px] font-mono text-slate-400 font-normal">${isPutri ? 'Jam 1 &amp; 2' : 'Sore &amp; Pel 1-3'}</span>
          </div>
          <div class="grid ${isPutri ? 'grid-cols-2' : 'grid-cols-4'} gap-1">
            ${r.mdnuList.map(s => renderSessionBadge(s.label, s.val, s.time, s.manual)).join('')}
          </div>
        </div>

        ${r.asramaList.length > 0 ? `<!-- Sesi Asrama -->
        <div class="bg-white/90 p-2 rounded-xl border border-slate-200 space-y-1">
          <div class="text-[9.5px] font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
            <span class="flex items-center gap-1">🕌 <span>Asrama Pondok</span></span>
            <span class="text-[9px] font-mono text-slate-400 font-normal">${isPutri ? 'Subuh, Tahfidz &amp; Maghrib' : 'Subuh &amp; Malam'}</span>
          </div>
          <div class="grid ${isPutri ? 'grid-cols-3' : 'grid-cols-2'} gap-1">
            ${r.asramaList.map(s => renderSessionBadge(s.label, s.val, s.time, s.manual)).join('')}
          </div>
        </div>` : ''}

        <!-- Catatan Surat Izin jika ada -->
        ${r.permList && r.permList.length > 0 ? r.permList.map(p => `
          <div class="p-2 rounded-xl bg-amber-50 border border-amber-200 text-[10px] text-amber-900 flex items-start gap-1.5">
            <span class="text-xs">📋</span>
            <div class="leading-tight">
              <b>Surat Izin:</b> ${escapeHtml(p.alasan)} 
              <span class="text-amber-700">(${escapeHtml(p.pemberi)}${escapeHtml(p.durasi)})</span>
            </div>
          </div>
        `).join('') : ''}
      </div>
    `;
  });

  container.innerHTML = html;
}
