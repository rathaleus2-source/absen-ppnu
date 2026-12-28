/**
 * pengurus-kontrol.js - Kontrol Santri >= 15% Alpha & Tindak Lanjut
 */
const BULAN_INDO_KONTROL = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

let _kontrolPeriodOptionsCache = [];

function parseKontrolPeriodMeta(opt) {
  const raw = String(opt?.label || opt?.value || '').trim();
  const cleaned = raw.replace(/[\u2B50\u{1F300}-\u{1FAFF}\uFE0F]/gu, '').replace(/\s*\u2014\s*/g, ' ').replace(/\s+/g, ' ').trim();
  let badgeText = '';
  let badgeTone = 'slate';
  let body = cleaned;
  if (/\(Bulan Berjalan\)/i.test(body)) { badgeText = 'Berjalan'; badgeTone = 'emerald'; body = body.replace(/\(Bulan Berjalan\)/gi, '').trim(); }
  else if (/\(Belum Mulai\)/i.test(body)) { badgeText = 'Belum Mulai'; badgeTone = 'slate'; body = body.replace(/\(Belum Mulai\)/gi, '').trim(); }
  else if (/\(Terkunci\)/i.test(body)) { badgeText = 'Terkunci'; badgeTone = 'locked'; body = body.replace(/\(Terkunci\)/gi, '').trim(); }
  else if (/\bAktif\b/i.test(body)) { badgeText = 'Aktif'; badgeTone = 'emerald'; body = body.replace(/\bAktif\b/gi, '').trim(); }
  const rangeMatch = body.match(/\(([^)]+)\)\s*$/);
  const subtitle = rangeMatch ? rangeMatch[1].trim() : '';
  const shortTitle = rangeMatch ? body.replace(/\s*\([^)]+\)\s*$/, '').trim() : body;
  const section = (opt?.group === 'semester' || opt?.group === 'combined') ? 'semester' : 'month';
  return { value: opt?.value || '', shortTitle: shortTitle || body || opt?.value || '', subtitle, badgeText, badgeTone, section };
}

function renderKontrolPeriodPicker(options, selectedVal) {
  const menuEl = document.getElementById('periodMenuKontrol');
  const labelEl = document.getElementById('periodBtnLabelKontrol');
  if (!menuEl) return;
  _kontrolPeriodOptionsCache = Array.isArray(options) ? options : [];
  const parsed = _kontrolPeriodOptionsCache.map(parseKontrolPeriodMeta);
  const activeItem = parsed.find(p => p.value === selectedVal) || parsed[0];
  if (labelEl && activeItem) labelEl.textContent = activeItem.shortTitle;

  const renderRow = (item) => {
    const isSelected = (item.value === selectedVal);
    const rowCls = isSelected ? 'bg-emerald-50 text-emerald-950' : 'hover:bg-slate-50 text-slate-800';
    const checkSvg = isSelected
      ? `<svg class="w-4 h-4 text-emerald-700 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"/></svg>`
      : `<span class="w-4 shrink-0"></span>`;
    const badgeHtml = item.badgeText
      ? `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${item.badgeTone === 'emerald' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'} shrink-0">${escapeHtml(item.badgeText)}</span>`
      : '';
    const subHtml = item.subtitle ? `<span class="block text-[10.5px] font-medium text-slate-500 truncate">${escapeHtml(item.subtitle)}</span>` : '';
    return `<button type="button" role="option" aria-selected="${isSelected ? 'true' : 'false'}" onclick="selectKontrolPeriodOption('${escapeJs(item.value)}')" class="w-full min-h-[40px] px-3 py-2 flex items-center justify-between gap-2 text-left transition ${rowCls}"><span class="flex items-center gap-2 min-w-0">${checkSvg}<span class="min-w-0"><span class="block text-xs font-bold truncate">${escapeHtml(item.shortTitle)}</span>${subHtml}</span></span>${badgeHtml}</button>`;
  };

  const semItems = parsed.filter(p => p.section === 'semester');
  const monthItems = parsed.filter(p => p.section === 'month');
  let html = '';
  if (semItems.length > 0) html += `<div class="px-3 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Rekap Semester</div>` + semItems.map(renderRow).join('');
  if (semItems.length > 0 && monthItems.length > 0) html += `<div class="border-t border-slate-100 my-1.5"></div>`;
  if (monthItems.length > 0) html += `<div class="px-3 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Per Bulan</div>` + monthItems.map(renderRow).join('');
  menuEl.innerHTML = html;
}

function toggleKontrolPeriodPicker(forceClose) {
  const menuEl = document.getElementById('periodMenuKontrol');
  const btnEl = document.getElementById('periodBtnKontrol');
  const chevEl = document.getElementById('periodBtnChevronKontrol');
  if (!menuEl || !btnEl) return;
  const shouldOpen = forceClose ? false : menuEl.classList.contains('hidden');
  menuEl.classList.toggle('hidden', !shouldOpen);
  btnEl.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
  if (chevEl) chevEl.classList.toggle('rotate-180', shouldOpen);
}

function selectKontrolPeriodOption(value) {
  const selEl = document.getElementById('selectKontrolPeriode');
  if (selEl) selEl.value = value;
  userSelectedKontrolPeriode = true;
  toggleKontrolPeriodPicker(true);
  renderKontrolPeriodPicker(_kontrolPeriodOptionsCache, value);
  renderKontrolList();
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-period-picker="kontrol"]')) toggleKontrolPeriodPicker(true);
});

function populateKontrolPeriodeOptions() {
  const sel = document.getElementById('selectKontrolPeriode');
  if (!sel) return;
  const cfg = getNormalizedSemesterConfig();
  const activeSem = (window.PPNUStorageAdapter && window.PPNUStorageAdapter.getActiveSemester)
    ? window.PPNUStorageAdapter.getActiveSemester(cfg)
    : cfg.semesters[0];
  const defaultVal = `sem:${activeSem.id}`;
  const curVal = userSelectedKontrolPeriode ? (sel.value || defaultVal) : defaultVal;
  const todayISO = (window.PPNURules && window.PPNURules.getWIBTime)
    ? window.PPNURules.getWIBTime().dateISO
    : new Date().toISOString().slice(0, 10);

  const items = (window.PPNUStorageAdapter && window.PPNUStorageAdapter.buildPeriodDropdownOptions)
    ? window.PPNUStorageAdapter.buildPeriodDropdownOptions({
        config: cfg,
        todayISO,
        frozenUntilDate: getEffectiveFreezeDate(),
        includeMonths: true,
        includeCombined: true,
      })
    : [{ value: defaultVal, label: `⭐ ${activeSem.shortLabel || activeSem.label}` }, { value: 'all', label: '📊 Gabungan 1 Tahun (Sem 1 + Sem 2)' }];

  // Letakkan opsi semester & gabungan di atas agar fokus kontrol pembinaan per semester
  const prioritized = [
    ...items.filter(i => i.group === 'semester'),
    ...items.filter(i => i.group === 'combined'),
    ...items.filter(i => i.group === 'active_month' || i.group === 'month'),
  ];
  sel.innerHTML = prioritized.map(i => `<option value="${i.value}">${i.label}</option>`).join('');
  if (Array.from(sel.options).some(o => o.value === curVal)) {
    sel.value = curVal;
  } else {
    sel.value = defaultVal;
  }
  renderKontrolPeriodPicker(prioritized, sel.value);
}

function getPeriodeLabelKontrol(periode) {
  const cfg = getNormalizedSemesterConfig();
  const todayISO = (window.PPNURules && window.PPNURules.getWIBTime)
    ? window.PPNURules.getWIBTime().dateISO
    : new Date().toISOString().slice(0, 10);
  if (window.PPNUStorageAdapter && window.PPNUStorageAdapter.resolvePeriodDateRange) {
    return window.PPNUStorageAdapter.resolvePeriodDateRange(periode || `sem:${cfg.activeSemesterId}`, 'asrama', cfg, todayISO, true).label;
  }
  if (!periode || periode === 'all') return 'Gabungan 1 Tahun (Sem 1 + Sem 2)';
  const [y, m] = periode.split('-').map(Number);
  return `${BULAN_INDO_KONTROL[m] || m} ${y || ''}`.trim();
}

function buildEvalDatesForPeriod(periode, category) {
  const cfg = getNormalizedSemesterConfig();
  const todayISO = (window.PPNURules && window.PPNURules.getWIBTime)
    ? window.PPNURules.getWIBTime().dateISO
    : new Date().toISOString().slice(0, 10);
  if (window.PPNUStorageAdapter && window.PPNUStorageAdapter.buildDateMetaForPeriod) {
    return window.PPNUStorageAdapter.buildDateMetaForPeriod(periode, category, cfg, todayISO, true);
  }
  return [];
}

function matchKontrolClass(s, filterKelas) {
  if (!filterKelas || filterKelas === 'all') return true;
  if (window.PPNUSantriStore && window.PPNUSantriStore.matchClass) {
    return window.PPNUSantriStore.matchClass(s, filterKelas);
  }
  const kelas = String((s && s.kelas) || '').toUpperCase().trim();
  const pin = String((s && s.pin) || '').toUpperCase().trim();
  const target = String(filterKelas).toUpperCase().trim();
  return kelas === target || pin.startsWith(target);
}

function setKontrolTierFilter(tier) {
  kontrolTierFilter = tier;
  renderKontrolList();
}

function updateKontrolTierButtons(counts) {
  const btnMap = {
    all: document.getElementById('btnTierAll'),
    ringan: document.getElementById('btnTierRingan'),
    sedang: document.getElementById('btnTierSedang'),
    berat: document.getElementById('btnTierBerat'),
  };
  const elAll = document.getElementById('statKontrolAll');
  const elRingan = document.getElementById('statKontrolRingan');
  const elSedang = document.getElementById('statKontrolSedang');
  const elBerat = document.getElementById('statKontrolBerat');
  if (elAll) elAll.innerText = counts.all;
  if (elRingan) elRingan.innerText = counts.ringan;
  if (elSedang) elSedang.innerText = counts.sedang;
  if (elBerat) elBerat.innerText = counts.berat;

  const styles = {
    all: {
      active: 'text-left p-3 rounded-2xl border-2 border-slate-900 bg-slate-900 text-white shadow-sm transition active:scale-[0.98]',
      idle: 'text-left p-3 rounded-2xl border border-slate-200 bg-white text-slate-900 hover:bg-slate-50 shadow-sm transition active:scale-[0.98]',
      subActive: 'text-[10px] font-bold uppercase tracking-wider text-slate-300',
      subIdle: 'text-[10px] font-bold uppercase tracking-wider text-slate-500'
    },
    ringan: {
      active: 'text-left p-3 rounded-2xl border-2 border-amber-600 bg-amber-100 text-amber-950 shadow-sm transition active:scale-[0.98]',
      idle: 'text-left p-3 rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100/70 shadow-sm transition active:scale-[0.98]',
    },
    sedang: {
      active: 'text-left p-3 rounded-2xl border-2 border-orange-600 bg-orange-100 text-orange-950 shadow-sm transition active:scale-[0.98]',
      idle: 'text-left p-3 rounded-2xl border border-orange-200 bg-orange-50 text-orange-900 hover:bg-orange-100/70 shadow-sm transition active:scale-[0.98]',
    },
    berat: {
      active: 'text-left p-3 rounded-2xl border-2 border-rose-600 bg-rose-100 text-rose-950 shadow-sm transition active:scale-[0.98]',
      idle: 'text-left p-3 rounded-2xl border border-rose-200 bg-rose-50 text-rose-900 hover:bg-rose-100/70 shadow-sm transition active:scale-[0.98]',
    }
  };

  Object.keys(btnMap).forEach(k => {
    const btn = btnMap[k];
    if (!btn) return;
    const isAct = (kontrolTierFilter === k);
    btn.className = isAct ? styles[k].active : styles[k].idle;
    if (k === 'all' && btn.firstElementChild) {
      btn.firstElementChild.className = isAct ? styles.all.subActive : styles.all.subIdle;
    }
  });
}

function getKontrolNoteKey(periode) {
  return (window.PPNUStorageAdapter && window.PPNUStorageAdapter.sanitizePeriodKey)
    ? window.PPNUStorageAdapter.sanitizePeriodKey(periode || 'all')
    : String(periode || 'all').replace(/[^a-zA-Z0-9_-]/g, '_');
}

function computeKontrolDataset(periode, jalur) {
  const cfg = getNormalizedSemesterConfig();
  const noteKey = getKontrolNoteKey(periode);
  const notesPeriod = (kontrolAlphaNotes && (kontrolAlphaNotes[noteKey] || kontrolAlphaNotes[periode || 'all'])) || {};
  const out = [];

  const pushKontrolEntry = ({ pin, nama, kelas, kamar, isPutri = false, isExemptAsrama, asrH, asrI, asrTotalAlpha, mdnH, mdnI, mdnTotalAlpha }) => {
    const asrTotalJP = asrH + asrI + asrTotalAlpha;
    const asrTier = isExemptAsrama
      ? PPNUStorageAdapter.classifyAlphaTier(0, 0)
      : PPNUStorageAdapter.classifyAlphaTier(asrTotalAlpha, asrTotalJP);
    const mdnTotalJP = mdnH + mdnI + mdnTotalAlpha;
    const mdnTier = PPNUStorageAdapter.classifyAlphaTier(mdnTotalAlpha, mdnTotalJP);

    const asrEligible = !isExemptAsrama && asrTier.isOverLimit;
    const mdnEligible = mdnTier.isOverLimit;
    let include = false;
    let primary = null;
    let primaryTrack = '';

    if (jalur === 'asrama') {
      include = asrEligible;
      primary = asrTier;
      primaryTrack = 'Asrama';
    } else if (jalur === 'mdnu') {
      include = mdnEligible;
      primary = mdnTier;
      primaryTrack = 'MDNU';
    } else {
      include = asrEligible || mdnEligible;
      const asrRatio = (!isExemptAsrama && asrTotalJP > 0) ? (asrTotalAlpha / asrTotalJP) : -1;
      const mdnRatio = (mdnTotalJP > 0) ? (mdnTotalAlpha / mdnTotalJP) : -1;
      if (asrRatio >= mdnRatio) {
        primary = asrTier;
        primaryTrack = (asrEligible && mdnEligible) ? 'Asrama & MDNU' : 'Asrama';
      } else {
        primary = mdnTier;
        primaryTrack = (asrEligible && mdnEligible) ? 'MDNU & Asrama' : 'MDNU';
      }
    }

    if (!include || !primary || primary.tier === 'aman') return;

    const noteRec = notesPeriod[pin] || null;
    const tlStatus = (noteRec && noteRec.status) ? noteRec.status : 'belum';
    out.push({
      pin,
      nama: nama || pin,
      kelas: kelas || '-',
      kamar: kamar || '-',
      isPutri: Boolean(isPutri),
      isExemptAsrama,
      asrama: { hadir: asrH, izin: asrI, alpha: asrTotalAlpha, jp: asrTotalJP, ...asrTier },
      mdnu: { hadir: mdnH, izin: mdnI, alpha: mdnTotalAlpha, jp: mdnTotalJP, ...mdnTier },
      primary,
      primaryTrack,
      noteRec,
      tlStatus,
    });
  };

  // Mode 1: Semester tertutup yang memiliki snapshot arsip
  if (String(periode || '').startsWith('sem:')) {
    const semId = String(periode).slice(4).trim();
    const semObj = cfg.semesters.find(s => s.id === semId);
    const arc = semesterArchives && semesterArchives[semId];
    if (semObj && semObj.status === 'closed' && arc && arc.students && Object.keys(arc.students).length > 0) {
      Object.values(arc.students).forEach(st => {
        const cleanPin = String(st.pin || '').toUpperCase().trim();
        const isPutri = Boolean((window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass && window.PPNUSantriStore.isPutriClass(cleanPin)) || /^(2UB|2WB|1WB)/.test(cleanPin));
        const asr = st.asrama || {};
        const mdn = st.mdnu || {};
        const isExemptAsrama = Boolean(st.isLaju && !st.hasMidSemesterLaju);
        pushKontrolEntry({
          pin: cleanPin,
          nama: st.nama,
          kelas: st.kelas,
          kamar: st.kamar,
          isPutri,
          isExemptAsrama,
          asrH: asr.hadir || 0,
          asrI: asr.izin || 0,
          asrTotalAlpha: (asr.alpha || 0) + (asr.takzir || 0),
          mdnH: mdn.hadir || 0,
          mdnI: mdn.izin || 0,
          mdnTotalAlpha: (mdn.alpha || 0) + (mdn.takzir || 0),
        });
      });
      out.sort((a, b) => {
        if (Math.abs(b.primary.raw - a.primary.raw) > 1e-9) return b.primary.raw - a.primary.raw;
        const maxAlphaB = Math.max(b.asrama.alpha, b.mdnu.alpha);
        const maxAlphaA = Math.max(a.asrama.alpha, a.mdnu.alpha);
        if (maxAlphaB !== maxAlphaA) return maxAlphaB - maxAlphaA;
        return a.nama.localeCompare(b.nama);
      });
      return out;
    }
  }

  if (!rawSantriList || rawSantriList.length === 0) return [];

  const closedSemIds = (periode === 'all')
    ? cfg.semesters.filter(s => s.status === 'closed' && semesterArchives && semesterArchives[s.id] && semesterArchives[s.id].students).map(s => s.id)
    : [];
  let asramaDates = [];
  let mdnuDates = [];
  if (periode === 'all' && closedSemIds.length > 0) {
    const liveSems = cfg.semesters.filter(s => !closedSemIds.includes(s.id));
    const liveCfg = { activeSemesterId: cfg.activeSemesterId, semesters: liveSems };
    const todayISO = (window.PPNURules && window.PPNURules.getWIBTime) ? window.PPNURules.getWIBTime().dateISO : new Date().toISOString().slice(0, 10);
    if (liveSems.length > 0 && window.PPNUStorageAdapter && window.PPNUStorageAdapter.buildDateMetaForPeriod) {
      asramaDates = PPNUStorageAdapter.buildDateMetaForPeriod('all', 'asrama', liveCfg, todayISO, true);
      mdnuDates = PPNUStorageAdapter.buildDateMetaForPeriod('all', 'mdnu', liveCfg, todayISO, true);
    }
  } else {
    asramaDates = buildEvalDatesForPeriod(periode, 'asrama');
    mdnuDates = buildEvalDatesForPeriod(periode, 'mdnu');
  }

  rawSantriList.forEach(s => {
    const pin = String(s.pin || '').toUpperCase().trim();
    if (!pin || pin === '-') return;
    const asrSt = String((statusAsramaMap && statusAsramaMap[pin]) || s.status || 'mukim').toLowerCase().trim();
    const mdnSt = String((statusMDNUMap && statusMDNUMap[pin]) || '').toLowerCase().trim();
    if (asrSt === 'boyong' || mdnSt === 'boyong' || s.status === 'boyong') return;

    const isPutri = Boolean(window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass && window.PPNUSantriStore.isPutriClass(pin));
    const isPutriAsrActive = window.PPNUAsramaPutriRules ? PPNUAsramaPutriRules.isActiveForPeriod(periode, cfg) : true;
    const isLaju = (isPutri && !isPutriAsrActive) || (asrSt === 'laju' || asrSt === 'kantin' || mdnSt === 'kantin' || s.status === 'laju' || s.status === 'kantin');
    const hasMidLaju = Boolean(tglMulaiLajuSantri && tglMulaiLajuSantri[pin]);
    const skipLiveAsrama = isLaju && !hasMidLaju;

    let asrH = 0, asrI = 0, asrA = 0, asrT = 0;
    let mdnH = 0, mdnI = 0, mdnA = 0, mdnT = 0;
    let wasMukimInClosed = false;

    if (closedSemIds.length > 0) {
      closedSemIds.forEach(sId => {
        const snap = semesterArchives[sId] && semesterArchives[sId].students && semesterArchives[sId].students[pin];
        if (snap) {
          const a = snap.asrama || {};
          const m = snap.mdnu || {};
          asrH += a.hadir || 0; asrI += a.izin || 0; asrA += a.alpha || 0; asrT += a.takzir || 0;
          mdnH += m.hadir || 0; mdnI += m.izin || 0; mdnA += m.alpha || 0; mdnT += m.takzir || 0;
          if (!snap.isLaju || snap.hasMidSemesterLaju) wasMukimInClosed = true;
        }
      });
    }

    if (!skipLiveAsrama) {
      asramaDates.forEach(d => {
        const cell = PPNURules.getAsramaCell({
          pin,
          dateISO: d.dateISO,
          dayOfWeek: d.dayOfWeek,
          asramaMatrix: asramaMatrixData,
          mdnuMatrix: mdnuMatrixData,
          manualCellOverrides,
          permissionDetailsMap: permissionsMap,
          specialLiburAsrama,
          settingMalamSabtuPerTanggal,
          holidaysData,
          statusSantriAsrama: statusAsramaMap,
          tglMulaiLajuSantri,
          tanggalMulaiSantri,
          cutiSantri: cutiSantriMap,
          dispensasiSantri: dispensasiSantriMap,
        });
        const asrSessList = (window.PPNUAsramaPutriRules && PPNUAsramaPutriRules.getSessionKeysForPin)
          ? PPNUAsramaPutriRules.getSessionKeysForPin(pin)
          : ['subuh', 'malam'];
        asrSessList.forEach(sesi => {
          const v = cell[sesi];
          if (v === 'H') asrH++;
          else if (v === 'I') asrI++;
          else if (v === 'A') asrA++;
          else if (v === 'T') asrT++;
        });
      });
    }

    mdnuDates.forEach(d => {
      const cell = PPNURules.getMDNUCell({
        pin,
        dateISO: d.dateISO,
        dayOfWeek: d.dayOfWeek,
        mdnuMatrix: mdnuMatrixData,
        asramaMatrix: asramaMatrixData,
        manualCellOverrides,
        permissionDetailsMap: permissionsMap,
        settingMalamSabtuPerTanggal,
        holidaysData,
        tanggalMulaiSantri,
        statusSantriMDNU: statusMDNUMap,
        cutiSantri: cutiSantriMap,
        dispensasiSantri: dispensasiSantriMap,
      });
      ['sore', 'pel1', 'pel2', 'pel3'].forEach(sesi => {
        const v = cell[sesi];
        if (v === 'H') mdnH++;
        else if (v === 'I') mdnI++;
        else if (v === 'A') mdnA++;
        else if (v === 'T') mdnT++;
      });
    });

    const kelas = s.kelas || (window.PPNUSantriStore ? window.PPNUSantriStore.extractClassFromPin(pin) : pin.substring(0, 3));
    pushKontrolEntry({
      pin,
      nama: s.nama || s.name || pin,
      kelas,
      kamar: s.kamar || '-',
      isPutri,
      isExemptAsrama: skipLiveAsrama && !wasMukimInClosed,
      asrH,
      asrI,
      asrTotalAlpha: asrA + asrT,
      mdnH,
      mdnI,
      mdnTotalAlpha: mdnA + mdnT,
    });
  });

  out.sort((a, b) => {
    if (Math.abs(b.primary.raw - a.primary.raw) > 1e-9) return b.primary.raw - a.primary.raw;
    const maxAlphaB = Math.max(b.asrama.alpha, b.mdnu.alpha);
    const maxAlphaA = Math.max(a.asrama.alpha, a.mdnu.alpha);
    if (maxAlphaB !== maxAlphaA) return maxAlphaB - maxAlphaA;
    return a.nama.localeCompare(b.nama);
  });

  return out;
}

function syncKontrolBadgeDom(total) {
  const el = document.getElementById('badgeKontrolCount');
  if (!el) return;
  if (total > 0) {
    el.innerText = total;
    el.classList.remove('hidden');
  } else {
    el.classList.add('hidden');
  }
}

function updateKontrolBadgeCount() {
  const cfg = getNormalizedSemesterConfig();
  const periode = document.getElementById('selectKontrolPeriode')?.value || `sem:${cfg.activeSemesterId}`;
  const items = computeKontrolDataset(periode, 'both');
  syncKontrolBadgeDom(items.length);
}

function populateKontrolKelasSelect() {
  const sel = document.getElementById('selectKontrolKelas');
  if (!sel || !window.PPNUConfig) return;
  const curVal = sel.value || 'all';
  const putra = Array.isArray(PPNUConfig.OFFICIAL_CLASSES) ? PPNUConfig.OFFICIAL_CLASSES : [];
  const putri = Array.isArray(PPNUConfig.PUTRI_CLASSES) ? PPNUConfig.PUTRI_CLASSES : [];
  const all = [...putra, ...putri];
  if (!all.length) return;
  let html = '<option value="all">Semua Kelas</option>';
  putra.forEach(c => { html += `<option value="${escapeHtml(c)}">Kelas ${escapeHtml(c)}</option>`; });
  putri.forEach(c => { html += `<option value="${escapeHtml(c)}">Kelas ${escapeHtml(c)} (Putri)</option>`; });
  sel.innerHTML = html;
  sel.value = (curVal !== 'all' && all.includes(curVal)) ? curVal : 'all';
}

function populateKontrolKamarSelect() {
  const sel = document.getElementById('selectKontrolKamar');
  if (!sel) return;
  const currentVal = sel.value || 'all';
  const kamarSet = new Set();
  (rawSantriList || []).forEach(s => {
    const pin = String(s.pin || '').toUpperCase().trim();
    if (!pin || pin === '-') return;
    const asrSt = String((statusAsramaMap && statusAsramaMap[pin]) || s.status || 'mukim').toLowerCase().trim();
    const mdnSt = String((statusMDNUMap && statusMDNUMap[pin]) || '').toLowerCase().trim();
    if (asrSt === 'boyong' || mdnSt === 'boyong' || s.status === 'boyong') return;
    if (s.kamar && s.kamar !== '-') kamarSet.add(s.kamar);
  });
  const sorted = Array.from(kamarSet).sort();
  let html = '<option value="all">Semua Kamar</option>';
  sorted.forEach(k => {
    html += `<option value="${escapeHtml(k)}">${escapeHtml(k)}</option>`;
  });
  sel.innerHTML = html;
  sel.value = (currentVal !== 'all' && sorted.includes(currentVal)) ? currentVal : 'all';
}

function getFollowUpStatusMeta(status) {
  const map = {
    belum: { label: 'Belum Ditindak', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
    dibina: { label: 'Sudah Dibina', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
    panggil_wali: { label: 'Panggil Wali', cls: 'bg-amber-50 text-amber-800 border-amber-300' },
    selesai: { label: 'Selesai', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  };
  return map[status] || map.belum;
}

function renderKontrolList() {
  const container = document.getElementById('kontrolListContainer');
  if (!container) return;

  populateKontrolKelasSelect();
  populateKontrolKamarSelect();
  const cfg = getNormalizedSemesterConfig();
  const periode = document.getElementById('selectKontrolPeriode')?.value || `sem:${cfg.activeSemesterId}`;
  const jalur = document.getElementById('selectKontrolJalur')?.value || 'both';
  const kelasFilter = document.getElementById('selectKontrolKelas')?.value || 'all';
  const kamarFilter = document.getElementById('selectKontrolKamar')?.value || 'all';
  const statusFilter = document.getElementById('selectKontrolStatus')?.value || 'all';
  const query = (document.getElementById('inputKontrolSearch')?.value || '').toLowerCase().trim();

  const rawItems = computeKontrolDataset(periode, jalur);
  if (jalur === 'both') {
    syncKontrolBadgeDom(rawItems.length);
  }

  const preTierItems = rawItems.filter(item => {
    if (!matchKontrolClass(item, kelasFilter)) return false;
    if (kamarFilter !== 'all' && item.kamar !== kamarFilter) return false;
    if (statusFilter !== 'all' && item.tlStatus !== statusFilter) return false;
    if (query) {
      const matchNm = item.nama.toLowerCase().includes(query);
      const matchPin = item.pin.toLowerCase().includes(query);
      if (!matchNm && !matchPin) return false;
    }
    return true;
  });

  const counts = { all: preTierItems.length, ringan: 0, sedang: 0, berat: 0 };
  preTierItems.forEach(item => {
    if (item.primary.tier === 'ringan') counts.ringan++;
    else if (item.primary.tier === 'sedang') counts.sedang++;
    else if (item.primary.tier === 'berat') counts.berat++;
  });
  updateKontrolTierButtons(counts);

  const finalItems = preTierItems.filter(item => (
    kontrolTierFilter === 'all' || item.primary.tier === kontrolTierFilter
  ));
  kontrolLastItems = finalItems;

  if (finalItems.length === 0) {
    container.innerHTML = `
      <div class="col-span-full p-8 text-center bg-white rounded-3xl border border-slate-200 space-y-2 shadow-sm">
        <div class="text-3xl">✨</div>
        <div class="text-xs font-extrabold text-slate-800">Tidak Ada Santri di Kategori Ini</div>
        <p class="text-[11px] text-slate-500 max-w-sm mx-auto">
          Belum ada santri yang melebihi batas pada periode &amp; filter yang dipilih.
        </p>
      </div>
    `;
    return;
  }

  const tierStyleMap = {
    ringan: { badge: 'bg-amber-100 text-amber-900 border-amber-300', border: 'border-amber-200' },
    sedang: { badge: 'bg-orange-100 text-orange-900 border-orange-300', border: 'border-orange-200' },
    berat: { badge: 'bg-rose-100 text-rose-900 border-rose-300', border: 'border-rose-300' },
  };

  let html = '';
  finalItems.forEach(item => {
    const ts = tierStyleMap[item.primary.tier] || tierStyleMap.ringan;
    const fu = getFollowUpStatusMeta(item.tlStatus);
    const tierLabel = `${item.primary.label} (${item.primary.rangeLabel})`;
    const noteRec = item.noteRec;

    const asrBoxCls = item.isExemptAsrama
      ? 'bg-slate-50 border-slate-200 text-slate-500'
      : (item.asrama.isOverLimit ? 'bg-rose-50 border-rose-200 text-rose-900' : 'bg-emerald-50/70 border-emerald-200 text-emerald-900');
    const asrText = (item.isPutri && item.isExemptAsrama)
      ? '<div class="text-xs font-bold text-amber-900">MDNU Putri</div><div class="text-[10px] text-slate-400">Tidak wajib asrama</div>'
      : (item.isExemptAsrama
          ? '<div class="text-xs font-bold text-slate-500">Laju / Bebas</div><div class="text-[10px] text-slate-400">Tidak wajib asrama</div>'
          : `<div class="text-sm font-black font-mono">${item.asrama.percentLabel}</div><div class="text-[10px] font-mono opacity-80">${item.asrama.alpha} Alpa / ${item.asrama.jp} JP</div>`);

    const mdnBoxCls = item.mdnu.isOverLimit
      ? 'bg-rose-50 border-rose-200 text-rose-900'
      : 'bg-emerald-50/70 border-emerald-200 text-emerald-900';

    let noteHtml = '';
    if (noteRec && (noteRec.catatan || noteRec.status !== 'belum')) {
      const tglStr = noteRec.updatedAt ? String(noteRec.updatedAt).slice(0, 10) : '';
      noteHtml = `
        <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] space-y-0.5">
          ${noteRec.catatan ? `<div class="font-medium text-slate-800 leading-snug">"${escapeHtml(noteRec.catatan)}"</div>` : ''}
          <div class="text-[10px] text-slate-500 font-mono">
            Petugas: <b>${escapeHtml(noteRec.petugas || 'Pos Keamanan')}</b>${tglStr ? ` &bull; ${tglStr}` : ''}
          </div>
        </div>
      `;
    }

    html += `
      <div class="p-3.5 rounded-2xl bg-white border ${ts.border} shadow-sm space-y-2.5">
        <div class="flex items-start justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${ts.badge}">
              ${escapeHtml(tierLabel)}
            </span>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${fu.cls}">
              ${escapeHtml(fu.label)}
            </span>
          </div>
          <span class="text-[10px] font-mono font-bold text-slate-400 shrink-0">${escapeHtml(item.primaryTrack)}</span>
        </div>

        <div>
          <h4 class="text-sm font-extrabold text-slate-900 leading-snug">${escapeHtml(item.nama)}</h4>
          <div class="text-[11px] font-mono text-slate-500 mt-0.5">
            PIN: <b>${escapeHtml(item.pin)}</b> &bull; Kelas ${escapeHtml(item.kelas)} &bull; Kamar ${escapeHtml(item.kamar)}
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <div class="p-2 rounded-xl border ${asrBoxCls}">
            <div class="text-[10px] font-extrabold uppercase tracking-wider opacity-75">Asrama</div>
            ${asrText}
          </div>
          <div class="p-2 rounded-xl border ${mdnBoxCls}">
            <div class="text-[10px] font-extrabold uppercase tracking-wider opacity-75">MDNU</div>
            <div class="text-sm font-black font-mono">${item.mdnu.percentLabel}</div>
            <div class="text-[10px] font-mono opacity-80">${item.mdnu.alpha} Alpa / ${item.mdnu.jp} JP</div>
          </div>
        </div>

        ${noteHtml}

        <div class="grid grid-cols-2 gap-2 pt-0.5">
          <button type="button" onclick="openModalTindakLanjut('${escapeJs(item.pin)}')" class="min-h-[42px] px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1 active:scale-95 transition">
            <span>✏️ Tindak Lanjut</span>
          </button>
          <button type="button" onclick="bukaIzinDariKontrol('${escapeJs(item.pin)}')" class="min-h-[42px] px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-bold flex items-center justify-center gap-1 active:scale-95 transition">
            <span>📄 Input Izin</span>
          </button>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
}

function openModalTindakLanjut(pin) {
  const cfg = getNormalizedSemesterConfig();
  const periode = document.getElementById('selectKontrolPeriode')?.value || `sem:${cfg.activeSemesterId}`;
  const noteKey = getKontrolNoteKey(periode);
  const item = kontrolLastItems.find(x => x.pin === pin);
  const santri = item || rawSantriList.find(s => String(s.pin || '').toUpperCase().trim() === pin);
  const nama = item ? item.nama : ((santri && (santri.nama || santri.name)) || pin);
  const tierInfo = item ? `${item.primary.label} (${item.primary.percentLabel})` : 'Kontrol >= 15%';
  const existing = (kontrolAlphaNotes && ((kontrolAlphaNotes[noteKey] && kontrolAlphaNotes[noteKey][pin]) || (kontrolAlphaNotes[periode] && kontrolAlphaNotes[periode][pin]))) || {};

  tlTarget = { pin, periode, noteKey, nama };
  document.getElementById('tlPin').innerText = pin;
  document.getElementById('tlNama').innerText = nama;
  document.getElementById('tlMeta').innerText = `${getPeriodeLabelKontrol(periode)} • ${tierInfo}`;
  document.getElementById('tlStatus').value = existing.status || 'belum';
  document.getElementById('tlCatatan').value = existing.catatan || '';
  document.getElementById('tlPetugas').value = existing.petugas || 'Pos Keamanan Pondok';

  document.getElementById('modalTindakLanjut').classList.remove('hidden');
}

function closeModalTindakLanjut() {
  document.getElementById('modalTindakLanjut').classList.add('hidden');
  tlTarget = null;
}

function saveTindakLanjut() {
  if (!tlTarget || !db) return;
  const status = document.getElementById('tlStatus').value || 'belum';
  const catatan = (document.getElementById('tlCatatan').value || '').trim();
  const petugas = (document.getElementById('tlPetugas').value || '').trim() || 'Pos Keamanan Pondok';
  const root = PPNUConfig.ROOT_PATH;
  const { pin, noteKey } = tlTarget;

  const payload = (status === 'belum' && !catatan)
    ? null
    : {
        status,
        catatan,
        petugas,
        updatedAt: new Date().toISOString()
      };

  const updates = {};
  updates[`${root}/kontrolAlphaNotes/${noteKey}/${pin}`] = payload;
  updates[`${root}/meta/lastUpdated`] = new Date().toISOString();

  const btn = document.getElementById('tlBtnSave');
  if (btn) {
    btn.disabled = true;
    btn.innerText = 'Menyimpan...';
  }

  db.ref().update(updates)
    .then(() => {
      if (!kontrolAlphaNotes[noteKey]) kontrolAlphaNotes[noteKey] = {};
      if (payload === null) delete kontrolAlphaNotes[noteKey][pin];
      else kontrolAlphaNotes[noteKey][pin] = payload;
      try { sessionStorage.setItem('ppnu_cached_kontrolAlphaNotes', JSON.stringify(kontrolAlphaNotes)); } catch (e) {}
      closeModalTindakLanjut();
      renderKontrolList();
      showToast(`Catatan ${pin} tersimpan.`, '✅');
    })
    .catch(err => {
      console.error('Gagal simpan tindak lanjut:', err);
      showToast('Gagal menyimpan catatan ke Cloud', '❌');
    })
    .finally(() => {
      if (btn) {
        btn.disabled = false;
        btn.innerText = 'Simpan Tindak Lanjut';
      }
    });
}

function bukaIzinDariKontrol(pin) {
  switchTab('izin');
  openModalIzin(null, pin);
}

function copyKontrolWaReport() {
  if (!kontrolLastItems || kontrolLastItems.length === 0) {
    showToast('Tidak ada data santri untuk disalin.', 'ℹ️');
    return;
  }
  const periode = document.getElementById('selectKontrolPeriode')?.value || 'all';
  const jalur = document.getElementById('selectKontrolJalur')?.value || 'both';
  const jalurLabel = jalur === 'asrama' ? 'Asrama Saja' : (jalur === 'mdnu' ? 'MDNU Saja' : 'Asrama & MDNU');
  const groups = {
    berat: kontrolLastItems.filter(i => i.primary.tier === 'berat'),
    sedang: kontrolLastItems.filter(i => i.primary.tier === 'sedang'),
    ringan: kontrolLastItems.filter(i => i.primary.tier === 'ringan'),
  };

  const lines = [
    `*LAPORAN KONTROL SANTRI >= 15% ALPHA*`,
    `Periode: ${getPeriodeLabelKontrol(periode)}`,
    `Jalur: ${jalurLabel} | Total: ${kontrolLastItems.length} santri`,
    ''
  ];

  function appendGroup(title, arr) {
    if (!arr || arr.length === 0) return;
    lines.push(`*${title} (${arr.length} Santri)*`);
    arr.forEach((item, idx) => {
      const asrStr = (item.isPutri && item.isExemptAsrama) ? 'Putri' : (item.isExemptAsrama ? 'Laju' : `${item.asrama.percentLabel} (${item.asrama.alpha}/${item.asrama.jp})`);
      const mdnStr = `${item.mdnu.percentLabel} (${item.mdnu.alpha}/${item.mdnu.jp})`;
      const fu = item.tlStatus !== 'belum' ? ` | ${getFollowUpStatusMeta(item.tlStatus).label}` : '';
      lines.push(`${idx + 1}. ${item.nama} (${item.kelas}/${item.kamar}) — Asr: ${asrStr} | MDNU: ${mdnStr}${fu}`);
    });
    lines.push('');
  }

  appendGroup('BERAT (>= 25%)', groups.berat);
  appendGroup('SEDANG (20-25%)', groups.sedang);
  appendGroup('RINGAN (15-20%)', groups.ringan);

  const text = lines.join('\n').trim();
  copyTextWithFallback(text, 'Laporan WA disalin ke clipboard!');
}
