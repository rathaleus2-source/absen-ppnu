/**
 * pengurus-izin-approval.js - Alur Persetujuan Berjenjang Pimpinan (>= 2 Hari),
 * Snapshot % Alpha, Konfigurasi WA Pimpinan Privat & Aksi ACC/Tolak Pimpinan
 */
const DEFAULT_IZIN_APPROVAL_CONFIG = {
  lurahNama: 'Ketua Pondok',
  lurahWa: '',
  kepesantrenanNama: 'Bidang Kepesantrenan',
  kepesantrenanWa: '',
  keamananNama: '',
  kesiswaanMdnuNama: '',
  autoNotifyWa: true,
};

const IZIN_APPROVAL_STATUS_META = {
  not_required: { label: 'Langsung Bayar', shortLabel: '1 Hari', badgeCls: 'bg-slate-100 text-slate-700 border-slate-200' },
  awaiting_lurah: { label: 'Menunggu ACC Lurah', shortLabel: 'Tunggu Lurah', badgeCls: 'bg-amber-100 text-amber-900 border-amber-300' },
  awaiting_kepesantrenan: { label: 'Menunggu ACC Kepesantrenan', shortLabel: 'Tunggu Kepesantrenan', badgeCls: 'bg-teal-100 text-teal-900 border-teal-300' },
  approved: { label: 'ACC Pimpinan Selesai', shortLabel: 'ACC Pimpinan', badgeCls: 'bg-emerald-100 text-emerald-900 border-emerald-200' },
  rejected_lurah: { label: 'Ditolak Lurah', shortLabel: 'Ditolak Lurah', badgeCls: 'bg-rose-100 text-rose-900 border-rose-300' },
  rejected_kepesantrenan: { label: 'Ditolak Kepesantrenan', shortLabel: 'Ditolak Kepesantrenan', badgeCls: 'bg-rose-100 text-rose-900 border-rose-300' },
};

let izinApprovalConfigData = { ...DEFAULT_IZIN_APPROVAL_CONFIG };

function computeIzinApprovalTier(totalDays) {
  const days = Math.max(1, Number(totalDays) || 1);
  return days <= 1 ? 1 : (days === 2 ? 2 : 3);
}

function getEffectiveIzinApprovalStatus(item) {
  // Surat izin lama tanpa field approvalStatus dianggap lolos (backward-compatible mutlak).
  if (!item || !item.approvalStatus) return 'not_required';
  const st = String(item.approvalStatus).trim();
  return IZIN_APPROVAL_STATUS_META[st] ? st : 'not_required';
}

function getEffectiveIzinApprovalTier(item) {
  if (!item) return 1;
  if (item.approvalTier !== undefined && item.approvalTier !== null && item.approvalTier !== '') {
    return computeIzinApprovalTier(item.approvalTier);
  }
  return item.approvalStatus ? computeIzinApprovalTier(item.totalDays || 1) : 1;
}

function isIzinAwaitingPimpinan(item) {
  const st = getEffectiveIzinApprovalStatus(item);
  return st === 'awaiting_lurah' || st === 'awaiting_kepesantrenan';
}

function isIzinApprovalRejected(item) {
  const st = getEffectiveIzinApprovalStatus(item);
  return st === 'rejected_lurah' || st === 'rejected_kepesantrenan';
}

function normalizeWaFallback(raw) {
  if (typeof normalizeWaNumber === 'function') return normalizeWaNumber(raw);
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const hasExplicitPlus = trimmed.startsWith('+');
  let digits = trimmed.replace(/[^\d]/g, '');
  if (!digits) return '';
  if (!hasExplicitPlus && digits.startsWith('00')) digits = digits.slice(2);
  else if (!hasExplicitPlus && digits.startsWith('0')) digits = '62' + digits.slice(1);
  if (digits.startsWith('620')) digits = '62' + digits.slice(3);
  if (!digits || digits.startsWith('0')) return '';
  const minLen = digits.startsWith('62') ? 10 : 8;
  return (digits.length >= minLen && digits.length <= 15) ? digits : '';
}

function getNormalizedIzinApprovalConfig(overrideSrc) {
  const src = (overrideSrc && typeof overrideSrc === 'object')
    ? overrideSrc
    : ((izinApprovalConfigData && typeof izinApprovalConfigData === 'object') ? izinApprovalConfigData : {});
  return {
    lurahNama: String(src.lurahNama || DEFAULT_IZIN_APPROVAL_CONFIG.lurahNama).trim() || DEFAULT_IZIN_APPROVAL_CONFIG.lurahNama,
    lurahWa: normalizeWaFallback(src.lurahWa || ''),
    kepesantrenanNama: String(src.kepesantrenanNama || DEFAULT_IZIN_APPROVAL_CONFIG.kepesantrenanNama).trim() || DEFAULT_IZIN_APPROVAL_CONFIG.kepesantrenanNama,
    kepesantrenanWa: normalizeWaFallback(src.kepesantrenanWa || ''),
    keamananNama: String(src.keamananNama || '').trim(),
    kesiswaanMdnuNama: String(src.kesiswaanMdnuNama || '').trim(),
    autoNotifyWa: src.autoNotifyWa !== false,
  };
}

function isSafeHttpsUrl(url) {
  return /^https:\/\/[^\s"'<>]+$/i.test(String(url || '').trim());
}

function formatAlphaTierEntry(alpha, jp, exempt) {
  const t = exempt ? PPNUStorageAdapter.classifyAlphaTier(0, 0) : PPNUStorageAdapter.classifyAlphaTier(alpha, jp);
  return { alpha, jp, percentLabel: t.percentLabel, tier: t.tier, tierLabel: t.label };
}

function computeSantriAlphaSnapshot(pin) {
  const cleanPin = String(pin || '').toUpperCase().trim();
  if (!cleanPin || typeof window === 'undefined' || !window.PPNURules || !window.PPNUStorageAdapter) return null;
  if (typeof getNormalizedSemesterConfig !== 'function' || typeof buildEvalDatesForPeriod !== 'function') return null;

  try {
    const cfg = getNormalizedSemesterConfig();
    const activeSem = (PPNUStorageAdapter.getActiveSemester && PPNUStorageAdapter.getActiveSemester(cfg))
      || (cfg.semesters && cfg.semesters[0])
      || { id: 'sem1', label: 'Semester Aktif' };
    const periode = `sem:${activeSem.id}`;
    const periodeLabel = typeof getPeriodeLabelKontrol === 'function'
      ? getPeriodeLabelKontrol(periode)
      : (activeSem.shortLabel || activeSem.label || periode);
    const isPutri = Boolean(
      (window.PPNUSantriStore && PPNUSantriStore.isPutriClass && PPNUSantriStore.isPutriClass(cleanPin))
      || /^(2UB|2WB|1WB)/.test(cleanPin)
    );

    const buildOut = (isExemptAsrama, asrA, asrJp, mdnA, mdnJp) => ({
      periode,
      periodeLabel,
      computedAt: new Date().toISOString(),
      isExemptAsrama,
      isPutri,
      asrama: formatAlphaTierEntry(asrA, asrJp, isExemptAsrama),
      mdnu: formatAlphaTierEntry(mdnA, mdnJp, false),
    });

    const semObj = (cfg.semesters || []).find(s => s.id === activeSem.id);
    const arc = (typeof semesterArchives !== 'undefined' && semesterArchives) ? semesterArchives[activeSem.id] : null;
    if (semObj && semObj.status === 'closed' && arc && arc.students && arc.students[cleanPin]) {
      const st = arc.students[cleanPin];
      const asr = st.asrama || {}, mdn = st.mdnu || {};
      const asrAlpha = (asr.alpha || 0) + (asr.takzir || 0);
      const mdnAlpha = (mdn.alpha || 0) + (mdn.takzir || 0);
      return buildOut(
        Boolean(st.isLaju && !st.hasMidSemesterLaju),
        asrAlpha, (asr.hadir || 0) + (asr.izin || 0) + asrAlpha,
        mdnAlpha, (mdn.hadir || 0) + (mdn.izin || 0) + mdnAlpha
      );
    }

    const santriObj = (typeof rawSantriList !== 'undefined' && Array.isArray(rawSantriList))
      ? rawSantriList.find(s => String(s && s.pin || '').toUpperCase().trim() === cleanPin)
      : null;
    const asrSt = String((typeof statusAsramaMap !== 'undefined' && statusAsramaMap[cleanPin]) || (santriObj && santriObj.status) || 'mukim').toLowerCase().trim();
    const mdnSt = String((typeof statusMDNUMap !== 'undefined' && statusMDNUMap[cleanPin]) || '').toLowerCase().trim();
    const isPutriAsrActive = window.PPNUAsramaPutriRules ? PPNUAsramaPutriRules.isActiveForPeriod(periode, cfg) : true;
    const isLaju = (isPutri && !isPutriAsrActive) || (asrSt === 'laju' || asrSt === 'kantin' || mdnSt === 'kantin');
    const isExemptAsrama = isLaju && !Boolean(typeof tglMulaiLajuSantri !== 'undefined' && tglMulaiLajuSantri && tglMulaiLajuSantri[cleanPin]);

    const sharedParams = {
      pin: cleanPin,
      asramaMatrix: typeof asramaMatrixData !== 'undefined' ? asramaMatrixData : {},
      mdnuMatrix: typeof mdnuMatrixData !== 'undefined' ? mdnuMatrixData : {},
      manualCellOverrides: typeof manualCellOverrides !== 'undefined' ? manualCellOverrides : {},
      permissionDetailsMap: typeof permissionsMap !== 'undefined' ? permissionsMap : {},
      specialLiburAsrama: typeof specialLiburAsrama !== 'undefined' ? specialLiburAsrama : {},
      settingMalamSabtuPerTanggal: typeof settingMalamSabtuPerTanggal !== 'undefined' ? settingMalamSabtuPerTanggal : {},
      holidaysData: typeof holidaysData !== 'undefined' ? holidaysData : {},
      statusSantriAsrama: typeof statusAsramaMap !== 'undefined' ? statusAsramaMap : {},
      statusSantriMDNU: typeof statusMDNUMap !== 'undefined' ? statusMDNUMap : {},
      tglMulaiLajuSantri: typeof tglMulaiLajuSantri !== 'undefined' ? tglMulaiLajuSantri : {},
      tanggalMulaiSantri: typeof tanggalMulaiSantri !== 'undefined' ? tanggalMulaiSantri : {},
      cutiSantri: typeof cutiSantriMap !== 'undefined' ? cutiSantriMap : {},
      dispensasiSantri: typeof dispensasiSantriMap !== 'undefined' ? dispensasiSantriMap : {},
    };

    const tally = (dates, getCell, sessions) => {
      let h = 0, i = 0, a = 0, t = 0;
      dates.forEach(d => {
        const cell = getCell({ ...sharedParams, dateISO: d.dateISO, dayOfWeek: d.dayOfWeek });
        sessions.forEach(s => { const v = cell[s]; if (v === 'H') h++; else if (v === 'I') i++; else if (v === 'A') a++; else if (v === 'T') t++; });
      });
      return { alpha: a + t, jp: h + i + a + t };
    };

    const asrSessKeys = (window.PPNUAsramaPutriRules && PPNUAsramaPutriRules.getSessionKeysForPin)
      ? PPNUAsramaPutriRules.getSessionKeysForPin(cleanPin)
      : ['subuh', 'malam'];
    const asrRes = isExemptAsrama ? { alpha: 0, jp: 0 } : tally(buildEvalDatesForPeriod(periode, 'asrama'), PPNURules.getAsramaCell, asrSessKeys);
    const mdnRes = tally(buildEvalDatesForPeriod(periode, 'mdnu'), PPNURules.getMDNUCell, ['sore', 'pel1', 'pel2', 'pel3']);
    return buildOut(isExemptAsrama, asrRes.alpha, asrRes.jp, mdnRes.alpha, mdnRes.jp);
  } catch (_) {
    return null;
  }
}

function buildInitialIzinApprovalMeta({ totalDays, pin, izinScope, existing = null, isValidRecord = false, alphaSnapshotOverride = undefined }) {
  const rawScope = String(izinScope || (existing && existing.izinScope) || 'asrama').toLowerCase().trim();
  const effectiveScope = (rawScope === 'mdnu' || rawScope === 'putri') ? rawScope : 'asrama';
  const newTier = computeIzinApprovalTier(totalDays);
  const pack = (approvalTier, approvalStatus, paymentStatus, alphaSnapshot) => ({ approvalTier, approvalStatus, paymentStatus, alphaSnapshot });

  if (isValidRecord && existing) {
    const out = { paymentStatus: 'paid_valid' };
    if (existing.approvalTier !== undefined) out.approvalTier = existing.approvalTier;
    if (existing.approvalStatus !== undefined) out.approvalStatus = existing.approvalStatus;
    if (existing.alphaSnapshot !== undefined) out.alphaSnapshot = existing.alphaSnapshot;
    return out;
  }

  // Jalur MDNU (Laju Putra) & Jalur Putri (Tanpa Bot): 1, 2, maupun >= 3 hari skip Lurah & Kepesantrenan.
  if (effectiveScope === 'mdnu' || effectiveScope === 'putri') {
    if (!existing) return pack(1, 'not_required', 'pending_payment', null);
    const existingPay = (typeof getEffectiveIzinPaymentStatus === 'function')
      ? getEffectiveIzinPaymentStatus(existing)
      : (existing.paymentStatus || 'pending_payment');
    const unlockedPay = (existingPay === 'awaiting_approval' || existingPay === 'approval_rejected') ? 'pending_payment' : existingPay;
    return pack(1, 'not_required', unlockedPay, null);
  }

  const snap = alphaSnapshotOverride !== undefined ? alphaSnapshotOverride : (newTier >= 2 ? computeSantriAlphaSnapshot(pin) : null);
  if (!existing) {
    return newTier === 1
      ? pack(1, 'not_required', 'pending_payment', null)
      : pack(newTier, 'awaiting_lurah', 'awaiting_approval', snap);
  }

  // Edit surat yang belum disahkan (belum paid_valid): jaga urutan persetujuan tetap ketat.
  const existingPay = (typeof getEffectiveIzinPaymentStatus === 'function')
    ? getEffectiveIzinPaymentStatus(existing)
    : (existing.paymentStatus || 'pending_payment');
  const existingApp = getEffectiveIzinApprovalStatus(existing);
  const lurahApproved = Boolean(existing.approvals && existing.approvals.lurah && existing.approvals.lurah.status === 'approved');
  const kepApproved = Boolean(existing.approvals && existing.approvals.kepesantrenan && existing.approvals.kepesantrenan.status === 'approved');
  const unlockedPay = (existingPay === 'awaiting_approval' || existingPay === 'approval_rejected') ? 'pending_payment' : existingPay;

  if (newTier === 1) return pack(1, 'not_required', unlockedPay, null);
  if (newTier === 2) {
    if (lurahApproved) return pack(2, 'approved', unlockedPay, snap);
    if (existingApp === 'rejected_lurah') return pack(2, 'rejected_lurah', 'approval_rejected', snap);
    return pack(2, 'awaiting_lurah', 'awaiting_approval', snap);
  }
  if (lurahApproved && kepApproved) return pack(3, 'approved', unlockedPay, snap);
  if (lurahApproved) {
    return existingApp === 'rejected_kepesantrenan'
      ? pack(3, 'rejected_kepesantrenan', 'approval_rejected', snap)
      : pack(3, 'awaiting_kepesantrenan', 'awaiting_approval', snap);
  }
  return existingApp === 'rejected_lurah'
    ? pack(3, 'rejected_lurah', 'approval_rejected', snap)
    : pack(3, 'awaiting_lurah', 'awaiting_approval', snap);
}

function formatAlphaSnapshotCompactText(snap) {
  if (!snap || typeof snap !== 'object') return '';
  const asrTxt = snap.isExemptAsrama
    ? 'Asrama: Bebas (Laju/Kantin)'
    : `Asrama: ${snap.asrama ? snap.asrama.percentLabel : '0%'} (${snap.asrama ? `${snap.asrama.alpha}/${snap.asrama.jp}` : '0/0'})`;
  const mdnTxt = `MDNU: ${snap.mdnu ? snap.mdnu.percentLabel : '0%'} (${snap.mdnu ? `${snap.mdnu.alpha}/${snap.mdnu.jp}` : '0/0'})`;
  return `${asrTxt} • ${mdnTxt}`;
}

function updateIzinApprovalTierHint(days, pin) {
  const box = document.getElementById('izinApprovalTierHint');
  if (!box) return;
  const d = Number(days) || 0;
  if (d < 1) { box.classList.add('hidden'); return; }

  const route = (pin && typeof resolveSantriIzinRoute === 'function') ? resolveSantriIzinRoute({ pin }) : null;
  if (route && route.izinScope === 'mdnu') {
    box.classList.remove('hidden');
    box.className = 'text-[11px] px-2.5 py-2 rounded-xl bg-teal-50 border border-teal-300 text-teal-950 leading-relaxed';
    box.innerHTML = `<b>Alur Jalur MDNU (Santri Laju &bull; ${d} Hari):</b> Langsung masuk <b>Menunggu Pembayaran QRIS</b> &amp; verifikasi 1 gerbang <b>Grup Pengurus MDNU</b> (tanpa ACC Lurah/Kepesantrenan).`;
    return;
  }
  if (route && route.izinScope === 'putri') {
    box.classList.remove('hidden');
    box.className = 'text-[11px] px-2.5 py-2 rounded-xl bg-stone-100 border border-stone-300 text-stone-900 leading-relaxed';
    box.innerHTML = `<b>Alur Jalur Putri (Tanpa Bot &bull; ${d} Hari):</b> Langsung masuk <b>Menunggu Bayar</b> di Portal (tanpa ACC Lurah/Kepesantrenan &amp; tanpa Bot WA). Klik <b>ACC Lunas</b> di Portal untuk mengesahkan.`;
    return;
  }

  const tier = computeIzinApprovalTier(d);
  const cfg = getNormalizedIzinApprovalConfig();
  const snap = (tier >= 2 && pin) ? computeSantriAlphaSnapshot(pin) : null;
  const snapLine = snap ? `<div class="mt-1 font-mono text-[10.5px] opacity-90">Rekam Alpha: ${escapeHtml(formatAlphaSnapshotCompactText(snap))}</div>` : '';

  box.classList.remove('hidden');
  if (tier === 1) {
    box.className = 'text-[11px] px-2.5 py-2 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 leading-relaxed';
    box.innerHTML = '<b>Alur 1 Hari:</b> Langsung masuk <b>Menunggu Pembayaran QRIS</b> (tanpa ACC Lurah/Kepesantrenan).';
    return;
  }
  if (tier === 2) {
    const waWarn = !cfg.lurahWa ? '<div class="mt-1 text-[10.5px] font-semibold text-rose-800">Nomor WA Lurah belum diisi (atur di menu Pengaturan Izin; jalur TTD basah/Portal tetap bisa).</div>' : '';
    box.className = 'text-[11px] px-2.5 py-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 leading-relaxed';
    box.innerHTML = `<b>Alur 2 Hari (Wajib ACC Lurah):</b> Setelah simpan, menunggu ACC <b>${escapeHtml(cfg.lurahNama)}</b> dulu sebelum santri bayar QRIS.${snapLine}${waWarn}`;
    return;
  }
  const missing = [!cfg.lurahWa ? 'Lurah' : '', !cfg.kepesantrenanWa ? 'Bidang Kepesantrenan' : ''].filter(Boolean);
  const waWarn = missing.length ? `<div class="mt-1 text-[10.5px] font-semibold text-rose-800">Nomor WA ${escapeHtml(missing.join(' & '))} belum diisi (atur di menu Pengaturan Izin; jalur TTD basah/Portal tetap bisa).</div>` : '';
  box.className = 'text-[11px] px-2.5 py-2 rounded-xl bg-teal-50 border border-teal-300 text-teal-950 leading-relaxed';
  box.innerHTML = `<b>Alur &ge; 3 Hari (Estafet 2 Pimpinan):</b> Wajib ACC <b>${escapeHtml(cfg.lurahNama)}</b> dulu &rarr; lanjut <b>${escapeHtml(cfg.kepesantrenanNama)}</b> &rarr; baru bayar QRIS.${snapLine}${waWarn}`;
}

function clearPengurusApprovalCache() {
  izinApprovalConfigData = { ...DEFAULT_IZIN_APPROVAL_CONFIG };
  updateApprovalConfigStatusPill();
}

function attachPengurusApprovalListeners() {
  if (!db || typeof bindPengurusListener !== 'function') return;
  bindPengurusListener(db.ref(`${PPNUConfig.ROOT_PATH}/izinApprovalConfig`), snap => {
    izinApprovalConfigData = snap.exists() ? (snap.val() || {}) : { ...DEFAULT_IZIN_APPROVAL_CONFIG };
    updateApprovalConfigStatusPill();
    if (typeof activeTab !== 'undefined' && activeTab === 'pengaturan') populateIzinApprovalConfigForm();
  });
}

function updateApprovalConfigStatusPill() {
  const pill = document.getElementById('pillApprovalStatusPengurus');
  if (!pill) return;
  const cfg = getNormalizedIzinApprovalConfig();
  const hasL = Boolean(cfg.lurahWa), hasK = Boolean(cfg.kepesantrenanWa);
  if (hasL && hasK) {
    pill.textContent = cfg.autoNotifyWa ? 'WA Pimpinan: Siap (Lurah & Kepesantrenan)' : 'WA Pimpinan: Manual';
    pill.className = 'text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300';
  } else if (hasL || hasK) {
    pill.textContent = hasL ? 'WA Pimpinan: Baru Lurah' : 'WA Pimpinan: Baru Kepesantrenan';
    pill.className = 'text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300';
  } else {
    pill.textContent = 'WA Pimpinan: Belum Diatur';
    pill.className = 'text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-300';
  }
}

function formatApprovalMethodShort(method) {
  return method === 'wa_direct' ? 'WA Pimpinan' : method === 'group_pengurus' ? 'Grup WA (TTD)' : method === 'portal_pengurus' ? 'Portal Keamanan' : 'Pengurus';
}

function renderIzinApprovalBadge(item) {
  const appSt = getEffectiveIzinApprovalStatus(item);
  const tier = getEffectiveIzinApprovalTier(item);
  if (appSt === 'not_required' && tier <= 1) return '';
  const meta = IZIN_APPROVAL_STATUS_META[appSt];
  if (!meta) return '';
  const tierChip = tier >= 2 ? `<span class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">${tier === 2 ? '2 Hr' : '&ge;3 Hr'}</span>` : '';
  return `${tierChip}<span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${meta.badgeCls}">${escapeHtml(meta.label)}</span>`;
}

function renderIzinApprovalDetailsBlock(item) {
  const tier = getEffectiveIzinApprovalTier(item);
  const appSt = getEffectiveIzinApprovalStatus(item);
  if (tier <= 1 && appSt === 'not_required') return '';

  const lines = [];
  const approvals = (item && item.approvals && typeof item.approvals === 'object') ? item.approvals : {};
  const fmtStage = (rec, label) => {
    if (!rec || !rec.status) return `<span class="text-slate-500">${label}: Menunggu</span>`;
    const timeStr = rec.at && typeof formatIsoTimeWibShort === 'function' ? ` (${formatIsoTimeWibShort(rec.at)})` : '';
    return rec.status === 'approved'
      ? `<span class="text-emerald-800 font-semibold">${label}: ACC via ${escapeHtml(formatApprovalMethodShort(rec.method))}${escapeHtml(timeStr)}</span>`
      : `<span class="text-rose-800 font-semibold">${label}: Ditolak${escapeHtml(timeStr)}</span>`;
  };

  const stepParts = [fmtStage(approvals.lurah, 'Lurah')];
  if (tier >= 3) stepParts.push(fmtStage(approvals.kepesantrenan, 'Kepesantrenan'));
  lines.push(`<div class="pt-1 border-t border-slate-200/70 space-y-0.5"><div class="text-[10px] font-bold uppercase text-slate-500">Persetujuan Pimpinan</div><div class="text-[10.5px] leading-snug flex flex-col gap-0.5">${stepParts.map(p => `<div>${p}</div>`).join('')}</div></div>`);

  if (item && item.alphaSnapshot && typeof item.alphaSnapshot === 'object') {
    const highAlert = (item.alphaSnapshot.asrama && item.alphaSnapshot.asrama.tier && item.alphaSnapshot.asrama.tier !== 'aman')
      || (item.alphaSnapshot.mdnu && item.alphaSnapshot.mdnu.tier && item.alphaSnapshot.mdnu.tier !== 'aman');
    lines.push(`<div class="text-[10.5px] font-mono ${highAlert ? 'text-rose-800 font-semibold' : 'text-slate-600'}">Alpha: ${escapeHtml(formatAlphaSnapshotCompactText(item.alphaSnapshot))}</div>`);
  }

  const proof = item && item.approvalProof && typeof item.approvalProof === 'object' ? item.approvalProof : null;
  if (proof && (proof.senderWa || proof.receivedAt || proof.driveUrl)) {
    const timeLabel = proof.receivedAt && typeof formatIsoTimeWibShort === 'function' ? formatIsoTimeWibShort(proof.receivedAt) : '';
    const linkHtml = isSafeHttpsUrl(proof.driveUrl)
      ? ` <a href="${escapeHtml(proof.driveUrl)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center px-1.5 py-0.5 rounded bg-white border border-slate-300 text-emerald-800 font-bold hover:bg-emerald-50">🖼️ Lihat Bukti</a>`
      : '';
    lines.push(`<div class="flex items-center justify-between gap-2 flex-wrap"><span class="text-slate-500">Bukti TTD Basah:</span><span class="font-mono text-[10.5px] text-slate-800">${escapeHtml(proof.senderWa || '-')}${timeLabel ? ` • ${escapeHtml(timeLabel)}` : ''}${linkHtml}</span></div>`);
  }

  if (isIzinApprovalRejected(item) && item.rejectedReason) {
    lines.push(`<div class="text-[11px] text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1 mt-1"><b>Alasan Penolakan Pimpinan:</b> ${escapeHtml(item.rejectedReason)}</div>`);
  }
  return lines.join('');
}

function renderIzinApprovalActionButtons(item, sId) {
  const appSt = getEffectiveIzinApprovalStatus(item);
  if (appSt === 'awaiting_lurah') {
    return `<button type="button" onclick="accPimpinanIzin('${sId}', 'lurah')" class="min-h-[40px] px-3 py-1.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-bold transition shadow-sm">✅ ACC Lurah</button>`
      + `<button type="button" onclick="tolakPimpinanIzin('${sId}', 'lurah')" class="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-[11px] font-bold transition">↩️ Tolak Lurah</button>`;
  }
  if (appSt === 'awaiting_kepesantrenan') {
    return `<button type="button" onclick="accPimpinanIzin('${sId}', 'kepesantrenan')" class="min-h-[40px] px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-bold transition shadow-sm">✅ ACC Kepesantrenan</button>`
      + `<button type="button" onclick="tolakPimpinanIzin('${sId}', 'kepesantrenan')" class="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-[11px] font-bold transition">↩️ Tolak</button>`;
  }
  return '';
}

function validateStageActionTarget(izinId, stage) {
  const item = suratIzinMap && suratIzinMap[izinId];
  if (!item || !db) return null;
  const appSt = getEffectiveIzinApprovalStatus(item);
  const expected = appSt === 'awaiting_lurah' ? 'lurah' : (appSt === 'awaiting_kepesantrenan' ? 'kepesantrenan' : '');
  if (!expected || expected !== stage) {
    showToast('Status persetujuan surat ini sudah berubah.', 'ℹ️');
    return null;
  }
  return item;
}

function commitIzinApprovalDecision(izinId, item, updates, localPatch, successMsg, toastIcon) {
  db.ref().update(updates)
    .then(() => {
      suratIzinMap[izinId] = { ...item, ...localPatch };
      try { sessionStorage.setItem('ppnu_cached_suratIzinList', JSON.stringify(suratIzinMap)); } catch (_) {}
      schedulePengurusRender();
      showToast(successMsg, toastIcon);
    })
    .catch(err => {
      console.error('Gagal simpan keputusan pimpinan:', err);
      showToast('Gagal menyimpan keputusan pimpinan ke Cloud', '❌');
    });
}

function accPimpinanIzin(izinId, stage) {
  const item = validateStageActionTarget(izinId, stage);
  if (!item) return;

  const tier = getEffectiveIzinApprovalTier(item);
  const stageLabel = stage === 'lurah' ? 'Lurah (Ketua Pondok)' : 'Bidang Kepesantrenan';
  const willRelay = stage === 'lurah' && tier >= 3;
  const nextMsg = willRelay
    ? 'Surat izin (>= 3 hari) akan otomatis diteruskan ke Bidang Kepesantrenan untuk ACC tahap kedua.'
    : 'Persetujuan pimpinan selesai. Status izin lanjut ke Menunggu Pembayaran QRIS (belum masuk absensi sebelum ACC Lunas).';
  if (!confirm(`Verifikasi ACC ${stageLabel} untuk Izin ${item.noIzin ? `No. ${item.noIzin}` : izinId} (${item.nama || item.pin})?\n\n${nextMsg}`)) return;

  const root = PPNUConfig.ROOT_PATH;
  const nowIso = new Date().toISOString();
  const stageRecord = { status: 'approved', by: 'Portal Pengurus (Verifikasi TTD/Sowan)', method: 'portal_pengurus', at: nowIso };
  const notifKey = willRelay ? 'kepesantrenanSentAt' : 'approvedToPaySentAt';
  const updates = {
    [`${root}/suratIzinList/${izinId}/approvals/${stage}`]: stageRecord,
    [`${root}/suratIzinList/${izinId}/approvalStatus`]: willRelay ? 'awaiting_kepesantrenan' : 'approved',
    [`${root}/suratIzinList/${izinId}/paymentStatus`]: willRelay ? 'awaiting_approval' : 'pending_payment',
    [`${root}/suratIzinList/${izinId}/approvalNotif/${notifKey}`]: null,
    [`${root}/suratIzinList/${izinId}/updatedAt`]: nowIso,
    [`${root}/meta/lastUpdated`]: nowIso,
  };
  commitIzinApprovalDecision(
    izinId, item, updates,
    {
      approvals: { ...(item.approvals || {}), [stage]: stageRecord },
      approvalStatus: willRelay ? 'awaiting_kepesantrenan' : 'approved',
      paymentStatus: willRelay ? 'awaiting_approval' : 'pending_payment',
      approvalNotif: { ...(item.approvalNotif || {}), [notifKey]: null },
      updatedAt: nowIso,
    },
    willRelay ? 'ACC Lurah tercatat. Lanjut menunggu Bidang Kepesantrenan.' : `ACC ${stageLabel} tercatat. Santri siap bayar QRIS.`,
    '✅'
  );
}

function tolakPimpinanIzin(izinId, stage) {
  const item = validateStageActionTarget(izinId, stage);
  if (!item) return;

  const stageLabel = stage === 'lurah' ? 'Lurah (Ketua Pondok)' : 'Bidang Kepesantrenan';
  const reason = prompt(
    `Tolak pengajuan Izin ${item.noIzin ? `No. ${item.noIzin} ` : ''}(${item.nama || item.pin}) atas nama ${stageLabel}?\nTulis alasan penolakan (diteruskan ke santri):`,
    'Belum diizinkan, silakan menghadap pimpinan langsung'
  );
  if (reason === null) return;
  const cleanReason = String(reason || '').trim();
  if (!cleanReason) { showToast('Alasan penolakan wajib diisi.', '⚠️'); return; }

  const root = PPNUConfig.ROOT_PATH;
  const nowIso = new Date().toISOString();
  const nextAppStatus = stage === 'lurah' ? 'rejected_lurah' : 'rejected_kepesantrenan';
  const stageRecord = { status: 'rejected', by: 'Portal Pengurus', method: 'portal_pengurus', reason: cleanReason, at: nowIso };
  const updates = {
    [`${root}/suratIzinList/${izinId}/approvals/${stage}`]: stageRecord,
    [`${root}/suratIzinList/${izinId}/approvalStatus`]: nextAppStatus,
    [`${root}/suratIzinList/${izinId}/paymentStatus`]: 'approval_rejected',
    [`${root}/suratIzinList/${izinId}/rejectedReason`]: cleanReason,
    [`${root}/suratIzinList/${izinId}/rejectedAt`]: nowIso,
    [`${root}/suratIzinList/${izinId}/rejectedBy`]: stageLabel,
    [`${root}/suratIzinList/${izinId}/approvalNotif/rejectedSentAt`]: null,
    [`${root}/suratIzinList/${izinId}/updatedAt`]: nowIso,
    [`${root}/meta/lastUpdated`]: nowIso,
  };
  commitIzinApprovalDecision(
    izinId, item, updates,
    {
      approvals: { ...(item.approvals || {}), [stage]: stageRecord },
      approvalStatus: nextAppStatus,
      paymentStatus: 'approval_rejected',
      rejectedReason: cleanReason,
      rejectedAt: nowIso,
      rejectedBy: stageLabel,
      approvalNotif: { ...(item.approvalNotif || {}), rejectedSentAt: null },
      updatedAt: nowIso,
    },
    `Pengajuan izin ${item.nama || item.pin} ditolak (${stageLabel}).`,
    '↩️'
  );
}

function populateIzinApprovalConfigForm() {
  const cfg = getNormalizedIzinApprovalConfig();
  const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
  setVal('cfgAppLurahNama', cfg.lurahNama);
  setVal('cfgAppLurahWa', cfg.lurahWa);
  setVal('cfgAppKepNama', cfg.kepesantrenanNama);
  setVal('cfgAppKepWa', cfg.kepesantrenanWa);
  setVal('cfgAppKeamananNama', cfg.keamananNama);
  setVal('cfgAppKesiswaanMdnuNama', cfg.kesiswaanMdnuNama);
  const elAuto = document.getElementById('cfgAppAutoNotifyWa');
  if (elAuto) elAuto.checked = cfg.autoNotifyWa;
}

function openModalIzinApprovalConfig() {
  if (typeof switchTab === 'function') switchTab('pengaturan');
  populateIzinApprovalConfigForm();
}

function closeModalIzinApprovalConfig() {
  // Kamar penuh — tidak ada modal yang perlu ditutup
}

async function handleSaveIzinApprovalConfig(e) {
  if (e) e.preventDefault();
  if (!db) { showToast('Koneksi database belum siap', '⚠️'); return; }

  const rawLurahWa = String(document.getElementById('cfgAppLurahWa')?.value || '').trim();
  const lurahWa = rawLurahWa ? normalizeWaFallback(rawLurahWa) : '';
  const rawKepWa = String(document.getElementById('cfgAppKepWa')?.value || '').trim();
  const kepesantrenanWa = rawKepWa ? normalizeWaFallback(rawKepWa) : '';
  if (rawLurahWa && !lurahWa) { showToast('Nomor WA Lurah tidak valid (gunakan 08xx atau kode negara seperti +62 / +1).', '⚠️'); return; }
  if (rawKepWa && !kepesantrenanWa) { showToast('Nomor WA Bidang Kepesantrenan tidak valid (gunakan 08xx atau kode negara seperti +62 / +1).', '⚠️'); return; }

  const payload = {
    lurahNama: String(document.getElementById('cfgAppLurahNama')?.value || '').trim() || DEFAULT_IZIN_APPROVAL_CONFIG.lurahNama,
    lurahWa,
    kepesantrenanNama: String(document.getElementById('cfgAppKepNama')?.value || '').trim() || DEFAULT_IZIN_APPROVAL_CONFIG.kepesantrenanNama,
    kepesantrenanWa,
    keamananNama: String(document.getElementById('cfgAppKeamananNama')?.value || '').trim(),
    kesiswaanMdnuNama: String(document.getElementById('cfgAppKesiswaanMdnuNama')?.value || '').trim(),
    autoNotifyWa: Boolean(document.getElementById('cfgAppAutoNotifyWa')?.checked),
    updatedAt: new Date().toISOString(),
  };

  const btn = document.getElementById('btnSaveIzinApprovalConfig');
  if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }
  try {
    await db.ref(`${PPNUConfig.ROOT_PATH}/izinApprovalConfig`).set(payload);
    izinApprovalConfigData = payload;
    updateApprovalConfigStatusPill();
    closeModalIzinApprovalConfig();
    showToast('Pengaturan WA Pimpinan (Privat) tersimpan!', '✅');
  } catch (err) {
    console.error('Gagal simpan izinApprovalConfig:', err);
    showToast('Gagal menyimpan WA Pimpinan ke Cloud', '❌');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Simpan WA Pimpinan'; }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    DEFAULT_IZIN_APPROVAL_CONFIG,
    IZIN_APPROVAL_STATUS_META,
    computeIzinApprovalTier,
    getEffectiveIzinApprovalStatus,
    getEffectiveIzinApprovalTier,
    isIzinAwaitingPimpinan,
    isIzinApprovalRejected,
    getNormalizedIzinApprovalConfig,
    buildInitialIzinApprovalMeta,
    formatAlphaSnapshotCompactText,
    isSafeHttpsUrl,
  };
}
