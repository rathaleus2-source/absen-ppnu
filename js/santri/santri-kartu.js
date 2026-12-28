/**
 * santri-kartu.js - Kartu Santri & Kalkulasi Batas Aman Alpha < 15%
 */
function getClosedSnapshotForPeriod(periodVal) {
  const val = String(periodVal || currentPeriodKartu || '').trim();
  if (!val.startsWith('sem:')) return null;
  const semId = val.slice(4).trim();
  const cfg = getNormalizedSemesterConfig();
  const semObj = cfg.semesters.find(s => s.id === semId);
  const arc = semesterArchives && semesterArchives[semId];
  if (semObj && semObj.status === 'closed' && arc && arc.students && Object.keys(arc.students).length > 0) {
    return arc;
  }
  return null;
}

function buildKartuMasterList(periodVal) {
  const arc = getClosedSnapshotForPeriod(periodVal || currentPeriodKartu);
  if (arc && arc.students) {
    return Object.values(arc.students)
      .map(st => ({
        pin: st.pin,
        nama: st.nama || st.pin,
        name: st.nama || st.pin,
        kelas: st.kelas || '-',
        kamar: st.kamar || '-',
        status: st.statusAsrama || 'mukim',
        statusMDNU: st.statusMDNU || 'mukim',
        isLaju: Boolean(st.isLaju),
        isKantin: Boolean(st.isKantin),
        hasMidSemesterLaju: Boolean(st.hasMidSemesterLaju),
      }))
      .sort(compareSantri);
  }
  return getSantriMasterList()
    .filter(s => s && s.pin && s.pin !== '-')
    .filter(s => {
      const stA = (statusSantriAsrama && statusSantriAsrama[s.pin]) || s.status;
      const stM = (statusSantriMDNU && statusSantriMDNU[s.pin]) || s.status;
      return stA !== 'boyong' && stM !== 'boyong';
    });
}

function renderPeriodTabsKartu() {
  const container = document.getElementById('periodTabsKartu');
  const rangeBadge = document.getElementById('labelPeriodKartuRange');
  if (!container) return;

  const cfg = getNormalizedSemesterConfig();
  if (!currentPeriodKartu) currentPeriodKartu = `sem:${cfg.activeSemesterId}`;

  const items = cfg.semesters.map(sem => {
    const val = `sem:${sem.id}`;
    let icon = '📘';
    if (sem.status === 'closed') icon = '📦';
    else if (sem.id === cfg.activeSemesterId) icon = '🟢';
    else if (sem.status === 'upcoming') icon = '🗓️';
    return { value: val, label: `${icon} ${sem.shortLabel || sem.label}`, sem };
  });
  items.push({ value: 'all', label: '📊 Gabungan 1 Tahun', sem: null });

  container.innerHTML = items.map(it => {
    const isActive = (it.value === currentPeriodKartu);
    const cls = isActive
      ? 'bg-emerald-700 text-white font-extrabold shadow-sm'
      : 'bg-white border border-slate-200 text-slate-700 font-bold hover:bg-slate-50';
    return `<button type="button" onclick="gantiPeriodKartu('${it.value}')" class="min-h-[40px] px-3 py-1.5 rounded-xl text-xs transition active:scale-95 shrink-0 flex items-center gap-1.5 ${cls}">${it.label}</button>`;
  }).join('');

  if (rangeBadge) {
    const resolved = (window.PPNUStorageAdapter && window.PPNUStorageAdapter.resolvePeriodDateRange)
      ? window.PPNUStorageAdapter.resolvePeriodDateRange(currentPeriodKartu, 'asrama', cfg, getSantriTodayISO(), true)
      : { mode: 'semester', label: currentPeriodKartu };
    const arc = getClosedSnapshotForPeriod(currentPeriodKartu);
    if (arc) {
      rangeBadge.textContent = `📦 Arsip Final (${arc.asramaStart} s.d. ${arc.endDate})`;
    } else if (resolved.mode === 'combined') {
      rangeBadge.textContent = '📊 Gabungan Sem 1 + Sem 2';
    } else if (resolved.semester && resolved.semester.status === 'upcoming' && !hasMatrixDataForMonth(asramaMatrixData, (resolved.semester.asramaStart || '').slice(0, 7))) {
      rangeBadge.textContent = '🗓️ Persiapan Semester 2 (Mulai 0%)';
    } else {
      rangeBadge.textContent = `${resolved.minStartISO || '-'} s.d. ${resolved.maxEndISO || '-'}`;
    }
  }
}

function gantiPeriodKartu(periodVal) {
  currentPeriodKartu = periodVal || 'all';
  renderPeriodTabsKartu();
  renderClassTabsKartu();
  renderKartuSantri();
}

function renderClassTabsKartu() {
  const container = document.getElementById('classTabsKartu');
  if (!container) return;
  const classes = ['all', '1UA', '2UA', '1WA', '2WA', '2AA', '2UB', '2WB', '1WB'];
  const master = buildKartuMasterList(currentPeriodKartu);
  
  let html = '';
  classes.forEach(cls => {
    const isActive = (cls === currentClassKartu);
    let count = 0;
    if (cls === 'all') {
      count = master.length;
    } else {
      count = master.filter(s => matchSantriClass(s, cls)).length;
    }
    const label = (cls === 'all') ? 'Semua' : `Kelas ${cls}`;
    const activeClass = isActive
      ? 'bg-slate-900 text-white font-extrabold shadow-sm'
      : 'bg-white border border-slate-200 text-slate-700 font-bold hover:bg-slate-50';
    const badgeClass = isActive ? 'bg-slate-700 text-slate-200' : 'bg-slate-100 text-slate-500';

    html += `
      <button type="button" onclick="gantiKelasKartu('${cls}')" class="touch-target px-3 py-1.5 rounded-xl text-xs transition active:scale-95 shrink-0 flex items-center gap-1.5 ${activeClass}">
        <span>${label}</span>
        <span class="text-[10px] font-mono ${badgeClass} px-1.5 py-0.5 rounded-full">${count}</span>
      </button>
    `;
  });
  container.innerHTML = html;
}

function gantiKelasKartu(cls) {
  currentClassKartu = cls;
  renderClassTabsKartu();
  renderKartuSantri();
}

function handleFilterStatusKartu() {
  const sel = document.getElementById('selectStatusKartu');
  currentFilterStatusKartu = sel ? sel.value : 'all';
  renderKartuSantri();
}

function buildCumulativeDateMeta(startISO) {
  const todayISO = currentDateISO || ((window.PPNURules && window.PPNURules.getWIBTime)
    ? window.PPNURules.getWIBTime().dateISO
    : new Date().toISOString().slice(0, 10));
  if (!startISO || startISO > todayISO) return [];
  const [sy, sm, sd] = startISO.split('-').map(Number);
  const [ey, em, ed] = todayISO.split('-').map(Number);
  const cur = new Date(sy, sm - 1, sd);
  const end = new Date(ey, em - 1, ed);
  const result = [];
  while (cur <= end) {
    const yyyy = cur.getFullYear();
    const mm = String(cur.getMonth() + 1).padStart(2, '0');
    const dd = String(cur.getDate()).padStart(2, '0');
    result.push({
      dateISO: `${yyyy}-${mm}-${dd}`,
      dayOfWeek: cur.getDay()
    });
    cur.setDate(cur.getDate() + 1);
  }
  return result;
}

function buildDateMetaCacheForPeriod(periodVal) {
  const cfg = getNormalizedSemesterConfig();
  const todayISO = getSantriTodayISO();
  const val = String(periodVal || currentPeriodKartu || `sem:${cfg.activeSemesterId}`).trim();
  const closedSemIds = cfg.semesters
    .filter(s => s.status === 'closed' && semesterArchives && semesterArchives[s.id] && semesterArchives[s.id].students)
    .map(s => s.id);

  const getDates = (p, cat) => (window.PPNUStorageAdapter && window.PPNUStorageAdapter.buildDateMetaForPeriod)
    ? window.PPNUStorageAdapter.buildDateMetaForPeriod(p, cat, cfg, todayISO, true)
    : buildCumulativeDateMeta(cat === 'mdnu' ? '2026-07-18' : '2026-07-14');

  if (val === 'all' && closedSemIds.length > 0) {
    const liveSems = cfg.semesters.filter(s => !closedSemIds.includes(s.id));
    const liveCfg = { activeSemesterId: cfg.activeSemesterId, semesters: liveSems };
    const liveMdnuDates = liveSems.length > 0
      ? PPNUStorageAdapter.buildDateMetaForPeriod('all', 'mdnu', liveCfg, todayISO, true)
      : [];
    const liveAsramaDates = liveSems.length > 0
      ? PPNUStorageAdapter.buildDateMetaForPeriod('all', 'asrama', liveCfg, todayISO, true)
      : [];
    return { periodVal: val, closedSemIds, liveMdnuDates, liveAsramaDates, mdnuDates: [], asramaDates: [] };
  }

  return {
    periodVal: val,
    closedSemIds: [],
    mdnuDates: getDates(val, 'mdnu'),
    asramaDates: getDates(val, 'asrama'),
  };
}

function evalLiveCounts(cleanPin, mdnuDates, asramaDates, skipAsrama) {
  let mdnuH = 0, mdnuI = 0, mdnuA = 0, mdnuT = 0;
  mdnuDates.forEach(d => {
    const cell = (window.PPNURules && window.PPNURules.getMDNUCell)
      ? window.PPNURules.getMDNUCell({
          pin: cleanPin,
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
    ['sore', 'pel1', 'pel2', 'pel3'].forEach(sesi => {
      const v = cell[sesi];
      if (v === 'H') mdnuH++;
      else if (v === 'I') mdnuI++;
      else if (v === 'A') mdnuA++;
      else if (v === 'T') mdnuT++;
    });
  });

  let asramaH = 0, asramaI = 0, asramaA = 0, asramaT = 0;
  if (!skipAsrama) {
    asramaDates.forEach(d => {
      const cell = (window.PPNURules && window.PPNURules.getAsramaCell)
        ? window.PPNURules.getAsramaCell({
            pin: cleanPin,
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
      const asrSessList = (window.PPNUAsramaPutriRules && PPNUAsramaPutriRules.getSessionKeysForPin)
        ? PPNUAsramaPutriRules.getSessionKeysForPin(cleanPin)
        : ['subuh', 'malam'];
      asrSessList.forEach(sesi => {
        const v = cell[sesi];
        if (v === 'H') asramaH++;
        else if (v === 'I') asramaI++;
        else if (v === 'A') asramaA++;
        else if (v === 'T') asramaT++;
      });
    });
  }
  return { mdnuH, mdnuI, mdnuA, mdnuT, asramaH, asramaI, asramaA, asramaT };
}

// Helper Hitung Dual-Track (MDNU & Asrama) per Santri via Mesin Aturan Tunggal PPNURules + Snapshot Arsip
function hitungRekapSantri(pin, isLaju, dateMetaCache = null, periodVal = null) {
  const cleanPin = String(pin || '').toUpperCase().trim();
  const targetPeriod = String(periodVal || (dateMetaCache && dateMetaCache.periodVal) || currentPeriodKartu || 'sem:sem1_2026').trim();
  const calcDisc = (h, i, a) => (window.PPNUStorageAdapter && window.PPNUStorageAdapter.calculateDisciplineStatus)
    ? window.PPNUStorageAdapter.calculateDisciplineStatus(h, i, a)
    : calculateDisciplineFallback(h, i, a);

  // 1. Jika periode adalah semester tertutup dengan snapshot arsip -> pakai angka beku snapshot
  const closedArc = getClosedSnapshotForPeriod(targetPeriod);
  if (closedArc && closedArc.students && closedArc.students[cleanPin]) {
    const snap = closedArc.students[cleanPin];
    const m = snap.mdnu || { hadir: 0, izin: 0, alpha: 0, takzir: 0 };
    const a = snap.asrama || { hadir: 0, izin: 0, alpha: 0, takzir: 0 };
    const mdnuDisc = calcDisc(m.hadir || 0, m.izin || 0, (m.alpha || 0) + (m.takzir || 0));
    const asramaCalc = calcDisc(a.hadir || 0, a.izin || 0, (a.alpha || 0) + (a.takzir || 0));
    const isExemptFull = Boolean(snap.isLaju && !snap.hasMidSemesterLaju);
    const asramaDisc = isExemptFull
      ? { ...asramaCalc, isSafe: true, neededSessions: 0, isExempt: true }
      : { ...asramaCalc, isExempt: Boolean(snap.isLaju) };
    return {
      mdnu: { hadir: m.hadir || 0, izin: m.izin || 0, alpha: m.alpha || 0, takzir: m.takzir || 0, ...mdnuDisc },
      asrama: { hadir: a.hadir || 0, izin: a.izin || 0, alpha: a.alpha || 0, takzir: a.takzir || 0, ...asramaDisc },
      isNaikKelasAman: mdnuDisc.isSafe && asramaDisc.isSafe,
      isSnapshot: true,
    };
  }

  const cache = dateMetaCache || buildDateMetaCacheForPeriod(targetPeriod);
  const hasMidSemesterLaju = Boolean(tglMulaiLajuSantri && tglMulaiLajuSantri[cleanPin]);

  // 2. Mode Gabungan 1 Tahun ('all'): Snapshot semester tertutup + evaluasi live semester berjalan
  if (targetPeriod === 'all' && cache.closedSemIds && cache.closedSemIds.length > 0) {
    let mdnuH = 0, mdnuI = 0, mdnuA = 0, mdnuT = 0;
    let asramaH = 0, asramaI = 0, asramaA = 0, asramaT = 0;
    let wasMukimInClosed = false;

    cache.closedSemIds.forEach(sId => {
      const arc = semesterArchives && semesterArchives[sId];
      const snap = arc && arc.students && arc.students[cleanPin];
      if (snap) {
        const m = snap.mdnu || {};
        const a = snap.asrama || {};
        mdnuH += m.hadir || 0; mdnuI += m.izin || 0; mdnuA += m.alpha || 0; mdnuT += m.takzir || 0;
        asramaH += a.hadir || 0; asramaI += a.izin || 0; asramaA += a.alpha || 0; asramaT += a.takzir || 0;
        if (!snap.isLaju || snap.hasMidSemesterLaju) wasMukimInClosed = true;
      }
    });

    const isBoyongLive = (statusSantriAsrama && statusSantriAsrama[cleanPin] === 'boyong') || (statusSantriMDNU && statusSantriMDNU[cleanPin] === 'boyong');
    if (!isBoyongLive) {
      const live = evalLiveCounts(cleanPin, cache.liveMdnuDates || [], cache.liveAsramaDates || [], isLaju && !hasMidSemesterLaju);
      mdnuH += live.mdnuH; mdnuI += live.mdnuI; mdnuA += live.mdnuA; mdnuT += live.mdnuT;
      asramaH += live.asramaH; asramaI += live.asramaI; asramaA += live.asramaA; asramaT += live.asramaT;
    }

    const mdnuDisc = calcDisc(mdnuH, mdnuI, mdnuA + mdnuT);
    const asramaCalc = calcDisc(asramaH, asramaI, asramaA + asramaT);
    const isExemptFull = isLaju && !hasMidSemesterLaju && !wasMukimInClosed;
    const asramaDisc = isExemptFull
      ? { ...asramaCalc, isSafe: true, neededSessions: 0, isExempt: true }
      : { ...asramaCalc, isExempt: isLaju && !wasMukimInClosed };
    return {
      mdnu: { hadir: mdnuH, izin: mdnuI, alpha: mdnuA, takzir: mdnuT, ...mdnuDisc },
      asrama: { hadir: asramaH, izin: asramaI, alpha: asramaA, takzir: asramaT, ...asramaDisc },
      isNaikKelasAman: mdnuDisc.isSafe && asramaDisc.isSafe,
    };
  }

  // 3. Evaluasi live murni untuk semester aktif / periode terpilih
  const live = evalLiveCounts(cleanPin, cache.mdnuDates || [], cache.asramaDates || [], isLaju && !hasMidSemesterLaju);
  const mdnuDisc = calcDisc(live.mdnuH, live.mdnuI, live.mdnuA + live.mdnuT);
  const asramaCalc = calcDisc(live.asramaH, live.asramaI, live.asramaA + live.asramaT);
  const isExemptFull = isLaju && !hasMidSemesterLaju;
  const asramaDisc = isExemptFull
    ? { ...asramaCalc, isSafe: true, neededSessions: 0, isExempt: true }
    : { ...asramaCalc, isExempt: isLaju };

  return {
    mdnu: { hadir: live.mdnuH, izin: live.mdnuI, alpha: live.mdnuA, takzir: live.mdnuT, ...mdnuDisc },
    asrama: { hadir: live.asramaH, izin: live.asramaI, alpha: live.asramaA, takzir: live.asramaT, ...asramaDisc },
    isNaikKelasAman: mdnuDisc.isSafe && asramaDisc.isSafe
  };
}

function calculateDisciplineFallback(totalHadir, totalIzin, totalAlpha) {
  const totalSesi = totalHadir + totalIzin + totalAlpha;
  if (totalSesi === 0) {
    return {
      totalSesi: 0,
      alphaPercent: '0',
      isSafe: true,
      neededSessions: 0,
      message: 'Belum ada data sesi kegiatan pada bulan ini.',
    };
  }
  const raw = (totalAlpha / totalSesi) * 100;
  const isOverLimit = (totalAlpha * 100 >= totalSesi * 15);
  let rounded = Math.round(raw * 10) / 10;
  if (!isOverLimit && rounded >= 15) rounded = 14.9;
  const alphaPercent = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace('.', ',');
  if (!isOverLimit) {
    return {
      totalSesi,
      alphaPercent,
      isSafe: true,
      neededSessions: 0,
      message: 'Alhamdulillah, kehadiranmu aman! Terus istiqomah dan pertahankan ngajinya!',
    };
  }
  const requiredTotalSessions = Math.floor((totalAlpha * 100) / 15) + 1;
  const neededSessions = Math.max(1, requiredTotalSessions - totalSesi);
  return {
    totalSesi,
    alphaPercent,
    isSafe: false,
    neededSessions,
    message: `Perhatian: Ketidakhadiranmu mencapai ${alphaPercent}% (Batas aman < 15%). Butuh hadir minimal ${neededSessions} sesi lagi tanpa alpa!`,
  };
}

function renderKartuSantri() {
  const grid = document.getElementById('kartuSantriGrid');
  if (!grid) return;

  renderPeriodTabsKartu();
  const activePeriod = currentPeriodKartu || `sem:${getNormalizedSemesterConfig().activeSemesterId}`;
  let students = buildKartuMasterList(activePeriod);

  // Filter kelas
  if (currentClassKartu !== 'all') {
    students = students.filter(s => matchSantriClass(s, currentClassKartu));
  }
  students.sort(compareSantri);

  // Filter pencarian
  if (searchQuery) {
    students = students.filter(s => {
      const matchName = (s.name || s.nama || '').toLowerCase().includes(searchQuery);
      const matchPin = (s.pin || '').toLowerCase().includes(searchQuery);
      return matchName || matchPin;
    });
  }

  // Pre-calculate rekap (cache daftar tanggal/snapshot agar render instan)
  const dateMetaCache = buildDateMetaCacheForPeriod(activePeriod);
  const isSnapMode = Boolean(getClosedSnapshotForPeriod(activePeriod));
  const studentCards = students.map(s => {
    const pin = s.pin;
    const asramaStatus = isSnapMode
      ? String(s.status || 'mukim').toLowerCase().trim()
      : String((statusSantriAsrama && statusSantriAsrama[pin]) || s.status || 'mukim').toLowerCase().trim();
    const isPutri = Boolean(window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass(pin));
    const isPutriAsrActive = isSnapMode ? false : (window.PPNUAsramaPutriRules ? PPNUAsramaPutriRules.isActiveForPeriod(activePeriod, getNormalizedSemesterConfig()) : false);
    const isLaju = isSnapMode
      ? Boolean(s.isLaju)
      : ((isPutri && !isPutriAsrActive) || (asramaStatus === 'laju' || asramaStatus === 'kantin'));
    const isKantin = (!isPutri && asramaStatus === 'kantin');
    const rekap = hitungRekapSantri(pin, isLaju, dateMetaCache, activePeriod);

    // Cek tap hari ini
    const mToday = (mdnuMatrixData[pin] && mdnuMatrixData[pin][currentDateISO]) || {};
    const aToday = (asramaMatrixData[pin] && asramaMatrixData[pin][currentDateISO]) || {};
    const fpTime = mToday.sore_time || mToday.pel1_time || mToday.pel2_time || mToday.pel3_time || aToday.subuh_time || aToday.tahfidz_time || aToday.maghrib_time || aToday.malam_time || '';

    return {
      santri: s,
      pin,
      isPutri,
      isLaju,
      isKantin,
      asramaStatus,
      rekap,
      fpTime
    };
  });

  // Filter status kelayakan
  let filteredCards = studentCards;
  if (currentFilterStatusKartu === 'aman') {
    filteredCards = studentCards.filter(c => c.rekap.isNaikKelasAman);
  } else if (currentFilterStatusKartu === 'terancam') {
    filteredCards = studentCards.filter(c => !c.rekap.isNaikKelasAman);
  }

  const labelTotal = document.getElementById('labelTotalKartu');
  if (labelTotal) labelTotal.innerText = `${filteredCards.length} Santri`;

  if (filteredCards.length === 0) {
    grid.innerHTML = `
      <div class="col-span-full bg-white rounded-2xl p-8 text-center text-slate-400 border border-slate-200 text-xs">
        Tidak ada kartu santri yang cocok dengan filter yang dipilih.
      </div>
    `;
    return;
  }

  let html = '';
  filteredCards.forEach((c, idx) => {
    const s = c.santri;
    const pin = c.pin;
    const rekap = c.rekap;
    const strIdx = String(idx + 1).padStart(2, '0');

    const mdnuAlphaTotal = Number(rekap.mdnu.alpha || 0) + Number(rekap.mdnu.takzir || 0);
    const asramaAlphaTotal = Number(rekap.asrama.alpha || 0) + Number(rekap.asrama.takzir || 0);
    const mdnuNeed = (!rekap.mdnu.isSafe && !isSnapMode && rekap.mdnu.neededSessions > 0)
      ? ` &bull; +${rekap.mdnu.neededSessions} Jam`
      : '';
    const asramaNeed = (!rekap.asrama.isSafe && !isSnapMode && rekap.asrama.neededSessions > 0)
      ? ` &bull; +${rekap.asrama.neededSessions} Sesi`
      : '';

    // Pill Status MDNU
    const mdnuPill = rekap.mdnu.isSafe
      ? `<span class="inline-flex items-center gap-1 text-[10px] font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200">
           <span class="w-1.5 h-1.5 rounded-full bg-teal-500"></span> MDNU ${rekap.mdnu.alphaPercent}% (${mdnuAlphaTotal}A)
         </span>`
      : `<span class="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
           <span class="w-1.5 h-1.5 rounded-full bg-rose-500"></span> MDNU ${rekap.mdnu.alphaPercent}% (${mdnuAlphaTotal}A)${mdnuNeed}
         </span>`;

    // Pill Status Asrama (Seragam untuk seluruh santri, khusus Putri bebas asrama berlabel MDNU Putri)
    const asramaPill = (c.isPutri && c.isLaju)
      ? `<span class="inline-flex items-center gap-1 text-[10px] font-bold text-amber-900 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">MDNU Putri</span>`
      : (rekap.asrama.isSafe
      ? `<span class="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
           <span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Asrama ${rekap.asrama.alphaPercent}% (${asramaAlphaTotal}A)
         </span>`
      : `<span class="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
           <span class="w-1.5 h-1.5 rounded-full bg-rose-500"></span> Asrama ${rekap.asrama.alphaPercent}% (${asramaAlphaTotal}A)${asramaNeed}
         </span>`);

    // Vonis Bar Naik Kelas (ringkas & padat)
    const vonisBar = rekap.isNaikKelasAman
      ? `<div class="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-between text-[11px] font-bold">
           <span>Aman (&lt; 15%)</span>
           <span class="text-[10px] text-emerald-700 font-semibold flex items-center gap-0.5">
             Rincian <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
           </span>
         </div>`
      : `<div class="px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-center justify-between text-[11px] font-bold">
           <span>Terancam (&ge; 15%)</span>
           <span class="text-[10px] text-rose-700 font-semibold flex items-center gap-0.5">
             Periksa <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
           </span>
         </div>`;

    let statusDomisiliLabel = 'Mukim';
    if (c.isPutri) statusDomisiliLabel = c.isLaju ? 'Putri' : 'Putri • Mukim';
    else if (c.isKantin) statusDomisiliLabel = 'Kantin';
    else if (c.isLaju) statusDomisiliLabel = 'Laju';
    else if (c.asramaStatus === 'cuti' || (!isSnapMode && statusSantriMDNU && statusSantriMDNU[pin] === 'cuti')) statusDomisiliLabel = 'Cuti';
    const activeCuti = (!isSnapMode && window.PPNURules && window.PPNURules.getActiveCutiEntry)
      ? window.PPNURules.getActiveCutiEntry(pin, 'any', currentDateISO, statusSantriAsrama, statusSantriMDNU, typeof cutiSantri !== 'undefined' ? cutiSantri : {})
      : null;
    const cutiRange = activeCuti && activeCuti.mulai ? `${activeCuti.mulai} s.d. ${activeCuti.selesai || 'Tanpa batas'}` : '';
    const cutiTitle = activeCuti
      ? `Sedang Cuti${cutiRange ? ` (${cutiRange})` : ''}${activeCuti.alasan ? ` — ${activeCuti.alasan}` : ''}`
      : '';
    const cutiBadgeHtml = (activeCuti && statusDomisiliLabel !== 'Cuti')
      ? `<span class="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 border border-sky-300 font-bold" title="${escapeHtml(cutiTitle)}">Cuti</span>`
      : '';
    const activeDisp = (window.PPNURules && window.PPNURules.getDispensasiOnDate)
      ? window.PPNURules.getDispensasiOnDate(pin, currentDateISO, dispensasiSantri)
      : null;
    const dispBadgeHtml = activeDisp
      ? `<span class="px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 border border-teal-300 font-bold" title="Dispensasi: ${escapeHtml(activeDisp.ket || 'KKN / Tugas Pondok')} (${escapeHtml(activeDisp.dari)} s.d. ${escapeHtml(activeDisp.sampai)})">${escapeHtml(activeDisp.ket || 'Dispensasi')}</span>`
      : '';
    const tapBadgeHtml = (!isSnapMode && c.fpTime)
      ? `<span class="text-slate-300">&bull;</span><span class="font-mono text-emerald-700 font-bold">Tap ${escapeHtml(c.fpTime)}</span>`
      : '';

    html += `
      <div onclick="bukaModalDetail('${escapeJs(pin)}')" class="bg-white rounded-xl p-3 border border-slate-200/90 shadow-sm hover:border-emerald-300 hover:shadow-md transition cursor-pointer active:scale-[0.99] space-y-2 flex flex-col justify-between">
        <div class="space-y-1.5">
          <!-- Header Kartu: Index, PIN, Nama, dan Kependudukan -->
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-start gap-2 min-w-0 flex-1">
              <span class="text-xs font-mono font-bold text-slate-400 pt-0.5">${strIdx}</span>
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5">
                  <span class="text-[11px] font-mono font-bold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 shrink-0">${escapeHtml(pin)}</span>
                  <h4 class="text-xs font-bold text-slate-900 truncate" title="${escapeHtml(s.name || s.nama)}">${escapeHtml(s.name || s.nama)}</h4>
                </div>
                <div class="text-[10px] text-slate-500 mt-1 font-medium flex items-center gap-1.5 flex-wrap">
                  <span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-bold">Kelas ${escapeHtml(s.kelas || '-')}</span>
                  <span class="text-slate-300">&bull;</span>
                  <span class="text-slate-600">${statusDomisiliLabel}</span>
                  ${cutiBadgeHtml}
                  ${dispBadgeHtml}
                  ${tapBadgeHtml}
                </div>
              </div>
            </div>
          </div>

          <!-- Dual Pills Status: MDNU & Asrama -->
          <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
            ${mdnuPill}
            ${asramaPill}
          </div>
        </div>

        <!-- Kesimpulan Syarat Naik Kelas -->
        ${vonisBar}
      </div>
    `;
  });

  grid.innerHTML = html;
}
