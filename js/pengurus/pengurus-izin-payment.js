/**
 * pengurus-izin-payment.js - Alur Pembayaran Izin (ACC/Tolak), Buku Kontak WA Santri & Pengaturan QRIS
 */
const DEFAULT_IZIN_PAYMENT_CONFIG = {
  enabled: false,
  qrisImagePath: 'assets/qris-izin-ppnu.png',
  nominalDefault: 1000,
  tarifKeterangan: 'Rp 1.000 per surat izin (fleksibel sesuai ketentuan Pos Keamanan)',
  instruksiBayar: 'Scan QRIS di atas, lalu kirim foto bukti transfer ke Bot WA PPNU dengan keterangan nomor surat izin.',
  waBotDisplay: '',
  waBotMdnuDisplay: '',
};

const IZIN_PAYMENT_STATUS_META = {
  awaiting_approval: {
    label: 'Menunggu ACC Pimpinan',
    shortLabel: 'ACC Pimpinan',
    badgeCls: 'bg-amber-100 text-amber-900 border-amber-300',
    borderCls: 'border-amber-300 bg-amber-50/30',
    priority: 2,
  },
  approval_rejected: {
    label: 'Ditolak Pimpinan',
    shortLabel: 'Ditolak Pimpinan',
    badgeCls: 'bg-rose-100 text-rose-900 border-rose-300',
    borderCls: 'border-rose-300 bg-rose-50/30',
    priority: 5,
  },
  pending_payment: {
    label: 'Menunggu Bayar',
    shortLabel: 'Menunggu Bayar',
    badgeCls: 'bg-amber-100 text-amber-900 border-amber-300',
    borderCls: 'border-amber-300 bg-amber-50/30',
    priority: 3,
  },
  proof_received: {
    label: 'Bukti Masuk • Cek Mutasi',
    shortLabel: 'Bukti Masuk',
    badgeCls: 'bg-sky-100 text-sky-900 border-sky-300',
    borderCls: 'border-sky-300 bg-sky-50/40',
    priority: 1,
  },
  paid_valid: {
    label: 'Sah / Lunas',
    shortLabel: 'Sah / Lunas',
    badgeCls: 'bg-emerald-100 text-emerald-900 border-emerald-200',
    borderCls: 'border-emerald-200 bg-emerald-50/20',
    priority: 6,
  },
  rejected: {
    label: 'Bukti Ditolak',
    shortLabel: 'Ditolak',
    badgeCls: 'bg-rose-100 text-rose-900 border-rose-300',
    borderCls: 'border-rose-300 bg-rose-50/30',
    priority: 4,
  },
};

let santriContactsMap = {};
let izinPaymentConfigData = { ...DEFAULT_IZIN_PAYMENT_CONFIG };

function getEffectiveIzinPaymentStatus(item) {
  if (!item || item.paymentStatus === undefined || item.paymentStatus === null || item.paymentStatus === '') {
    return 'paid_valid';
  }
  const st = String(item.paymentStatus).trim();
  if (IZIN_PAYMENT_STATUS_META[st]) return st;
  return 'pending_payment';
}

function isIzinPaidValid(item) {
  return getEffectiveIzinPaymentStatus(item) === 'paid_valid';
}

function isIzinPendingPayment(item) {
  const st = getEffectiveIzinPaymentStatus(item);
  return st === 'pending_payment' || st === 'proof_received' || st === 'rejected';
}

function getNormalizedIzinPaymentConfig() {
  const src = (izinPaymentConfigData && typeof izinPaymentConfigData === 'object') ? izinPaymentConfigData : {};
  const nom = Number(src.nominalDefault);
  return {
    enabled: src.enabled === true,
    qrisImagePath: String(src.qrisImagePath || DEFAULT_IZIN_PAYMENT_CONFIG.qrisImagePath).trim() || DEFAULT_IZIN_PAYMENT_CONFIG.qrisImagePath,
    nominalDefault: Number.isFinite(nom) && nom >= 0 ? Math.round(nom) : DEFAULT_IZIN_PAYMENT_CONFIG.nominalDefault,
    tarifKeterangan: String(src.tarifKeterangan || DEFAULT_IZIN_PAYMENT_CONFIG.tarifKeterangan).trim(),
    instruksiBayar: String(src.instruksiBayar || DEFAULT_IZIN_PAYMENT_CONFIG.instruksiBayar).trim(),
    waBotDisplay: normalizeWaNumber(src.waBotDisplay || ''),
    waBotMdnuDisplay: normalizeWaNumber(src.waBotMdnuDisplay || ''),
  };
}

function getDefaultIzinNominal() {
  return getNormalizedIzinPaymentConfig().nominalDefault;
}

function formatRupiahIzin(amount) {
  const n = Number(amount);
  if (!Number.isFinite(n) || n < 0) return 'Rp 0';
  return 'Rp ' + Math.round(n).toLocaleString('id-ID');
}

function formatIsoTimeWibShort(iso) {
  const ms = Date.parse(iso || '');
  if (!Number.isFinite(ms)) return '-';
  const wib = new Date(ms + 7 * 3600000);
  const dd = String(wib.getUTCDate()).padStart(2, '0');
  const mo = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const hh = String(wib.getUTCHours()).padStart(2, '0');
  const mm = String(wib.getUTCMinutes()).padStart(2, '0');
  return `${dd}/${mo} ${hh}:${mm} WIB`;
}

function clearPengurusPaymentCache() {
  try { sessionStorage.removeItem('ppnu_cached_santriContacts'); } catch (_) {}
  try { localStorage.removeItem('ppnu_cached_santriContacts'); } catch (_) {}
  santriContactsMap = {};
  izinPaymentConfigData = { ...DEFAULT_IZIN_PAYMENT_CONFIG };
}

function loadPengurusPaymentSessionCache() {
  try {
    if (!Object.keys(santriContactsMap || {}).length) {
      const c = sessionStorage.getItem('ppnu_cached_santriContacts');
      if (c) santriContactsMap = JSON.parse(c);
    }
  } catch (_) {}
}

function attachPengurusPaymentListeners() {
  if (!db || typeof bindPengurusListener !== 'function') return;
  const root = PPNUConfig.ROOT_PATH;
  bindPengurusListener(db.ref(`${root}/santriContacts`), snap => {
    santriContactsMap = snap.val() || {};
    try { sessionStorage.setItem('ppnu_cached_santriContacts', JSON.stringify(santriContactsMap)); } catch (_) {}
    updateSantriContactsBadge();
    if (typeof activeTab !== 'undefined' && activeTab === 'kontak') {
      renderSantriContactsList();
    }
  });
  bindPengurusListener(db.ref(`${root}/izinPaymentConfig`), snap => {
    izinPaymentConfigData = snap.exists() ? (snap.val() || {}) : { ...DEFAULT_IZIN_PAYMENT_CONFIG };
    updateQrisConfigStatusPill();
    if (typeof activeTab !== 'undefined' && activeTab === 'pengaturan') {
      populateIzinPaymentConfigForm();
    }
  });
}

function updateSantriContactsBadge() {
  const badge = document.getElementById('badgeSantriContactsCount');
  if (!badge) return;
  const filled = Object.values(santriContactsMap || {}).filter(c => c && normalizeWaNumber(c.wa)).length;
  badge.textContent = String(filled);
}

function updateQrisConfigStatusPill() {
  const pill = document.getElementById('pillQrisStatusPengurus');
  if (!pill) return;
  const cfg = getNormalizedIzinPaymentConfig();
  if (cfg.enabled) {
    pill.textContent = `QRIS Santri: Aktif (${formatRupiahIzin(cfg.nominalDefault)})`;
    pill.className = 'text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300';
  } else {
    pill.textContent = `QRIS Santri: Disembunyikan (${formatRupiahIzin(cfg.nominalDefault)})`;
    pill.className = 'text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300';
  }
}

function buildIzinPermissionSyncUpdates({ izinId, record, keys, existingKeys = null, existingWasValid = false }) {
  const root = PPNUConfig.ROOT_PATH;
  const updates = {};
  const validKeys = Array.isArray(keys) ? keys.filter(k => {
    const dISO = String(k || '').split('__')[1];
    return Boolean(dISO && !PPNUStorageAdapter.isDateFrozen(dISO));
  }) : [];

  const newKeySet = new Set(validKeys);
  if (existingWasValid && Array.isArray(existingKeys)) {
    existingKeys.forEach(oldKey => {
      if (newKeySet.has(oldKey)) return;
      const [oldPin, dISO, oldSess, oldCat] = String(oldKey || '').split('__');
      if (!dISO || PPNUStorageAdapter.isDateFrozen(dISO)) return;
      const curPerm = permissionsMap && permissionsMap[oldKey];
      if (curPerm && curPerm.suratIzinId && curPerm.suratIzinId !== izinId) return;
      updates[`${root}/permissionDetailsMap/${oldKey}`] = null;
      if (manualCellOverrides && manualCellOverrides[oldKey] === 'I') {
        updates[`${root}/manualCellOverrides/${oldKey}`] = null;
      }
      const oldMatData = oldCat === 'asrama' ? asramaMatrixData : mdnuMatrixData;
      const oldMatRec = oldMatData && oldMatData[oldPin] && oldMatData[oldPin][dISO];
      const oldScanTime = oldMatRec && oldMatRec[`${oldSess}_time`];
      const oldMatVal = oldMatRec && oldMatRec[oldSess];
      if (!oldScanTime && oldMatVal === 'I') {
        const oldMatRoot = oldCat === 'asrama' ? 'asramaMatrix' : 'mdnuMatrix';
        updates[`${root}/${oldMatRoot}/${oldPin}/${dISO}/${oldSess}`] = null;
      }
    });
  }

  const takzirConflictKeys = validKeys.filter(key => {
    const [kPin, kDate, kSess, kCat] = key.split('__');
    const matData = kCat === 'asrama' ? asramaMatrixData : mdnuMatrixData;
    const matRec = (matData && matData[kPin] && matData[kPin][kDate]) || {};
    return matRec[kSess] === 'T' || (manualCellOverrides && manualCellOverrides[key] === 'T');
  });

  let overrideTakzir = false;
  if (takzirConflictKeys.length > 0) {
    overrideTakzir = confirm(
      `Terdapat ${takzirConflictKeys.length} sesi pada tanggal ini yang sedang berstatus Takzir (T).\n`
      + 'Timpa status Takzir menjadi Izin (I) sesuai surat izin resmi?'
    );
    if (!overrideTakzir) return { cancelled: true, updates: {} };
  }

  const permPayload = {
    alasan: `[${record.kategori || 'Izin'}] ${record.alasan || '-'}`,
    durasi: (record.totalDays || 1) > 1 ? `${record.totalDays} Hari` : '1 Hari',
    noIzin: record.noIzin || '',
    pemberiIzin: record.pemberiIzin || 'Pos Keamanan Pondok',
    suratIzinId: izinId,
    waktuDicatat: new Date().toISOString(),
  };

  validKeys.forEach(key => {
    const [kPin, kDate, kSess, kCat] = key.split('__');
    const matData = kCat === 'asrama' ? asramaMatrixData : mdnuMatrixData;
    const matRec = (matData && matData[kPin] && matData[kPin][kDate]) || {};
    const scanTime = matRec[`${kSess}_time`];
    const curMatVal = matRec[kSess];

    updates[`${root}/permissionDetailsMap/${key}`] = permPayload;

    if (overrideTakzir && takzirConflictKeys.includes(key)) {
      const matRoot = kCat === 'asrama' ? 'asramaMatrix' : 'mdnuMatrix';
      updates[`${root}/${matRoot}/${kPin}/${kDate}/${kSess}`] = 'I';
      updates[`${root}/manualCellOverrides/${key}`] = 'I';
      updates[`${root}/takzirDetailsMap/${key}`] = null;
    } else if (!scanTime && curMatVal !== 'H') {
      if (manualCellOverrides && manualCellOverrides[key] === 'A') {
        updates[`${root}/manualCellOverrides/${key}`] = 'I';
      }
      if (curMatVal === 'A') {
        const matRoot = kCat === 'asrama' ? 'asramaMatrix' : 'mdnuMatrix';
        updates[`${root}/${matRoot}/${kPin}/${kDate}/${kSess}`] = 'I';
      }
    }
  });

  return { cancelled: false, updates, appliedCount: validKeys.length };
}

function accPembayaranIzin(izinId) {
  const item = suratIzinMap && suratIzinMap[izinId];
  if (!item || !db) return;
  if (typeof isIzinAwaitingPimpinan === 'function' && isIzinAwaitingPimpinan(item)) {
    showToast('Belum bisa ACC Lunas: surat izin ini masih menunggu ACC Pimpinan.', '⚠️');
    return;
  }
  if (typeof isIzinApprovalRejected === 'function' && isIzinApprovalRejected(item)) {
    showToast('Surat izin ini sudah ditolak Pimpinan.', '⚠️');
    return;
  }
  if (isIzinPaidValid(item)) {
    showToast('Surat izin ini sudah berstatus Sah / Lunas.', 'ℹ️');
    return;
  }

  const freezeDate = (typeof getEffectiveFreezeDate === 'function')
    ? getEffectiveFreezeDate()
    : PPNUStorageAdapter.getFrozenUntilDate();
  let candidateKeys = Array.isArray(item.keys) ? item.keys : [];
  if (candidateKeys.length === 0 && window.PPNUStorageAdapter && PPNUStorageAdapter.buildIzinSessionKeys) {
    const rebuilt = PPNUStorageAdapter.buildIzinSessionKeys({
      pin: item.pin,
      startDateISO: item.tglMulai,
      endDateISO: item.tglSelesai || item.tglMulai,
      modeSesi: item.modeSesi || 'all',
      startSesi: item.startSesi || 'asrama_subuh',
      endSesi: item.endSesi || 'asrama_malam',
      sessions: item.sessions || [],
      isExemptAsrama: typeof isSantriExemptAsrama === 'function' ? isSantriExemptAsrama(item.pin) : false,
      isPutri: typeof isPutriSantriPin === 'function' ? isPutriSantriPin(item.pin) : null,
      frozenUntilDate: freezeDate,
    });
    candidateKeys = rebuilt.keys || [];
  }

  const activeKeys = candidateKeys.filter(k => {
    const dISO = String(k || '').split('__')[1];
    return Boolean(dISO && !PPNUStorageAdapter.isDateFrozen(dISO));
  });
  if (activeKeys.length === 0) {
    alert(`Ditolak: Semua tanggal surat izin ini berada pada arsip terkunci (<= ${freezeDate}) atau tidak ada sesi aktif.`);
    return;
  }

  const nomText = formatRupiahIzin(item.nominalTagihan ?? getDefaultIzinNominal());
  const noTxt = item.noIzin ? `No. ${item.noIzin}` : izinId;
  const isPutriScope = typeof isPutriIzinRecord === 'function' ? isPutriIzinRecord(item) : String(item.izinScope || '').toLowerCase().trim() === 'putri';
  const waConfirmNote = isPutriScope ? ' (jalur Putri — tanpa notifikasi Bot WA).' : ' dan Bot WA akan mengirim konfirmasi sah ke santri.';
  const ok = confirm(
    `ACC Lunas & Sahkan Surat Izin ${noTxt}?\n\n`
    + `Santri: ${item.nama || item.pin} (${item.pin})\n`
    + `Tagihan: ${nomText}\n`
    + `Tanggal: ${item.tglMulai}${item.tglSelesai && item.tglSelesai !== item.tglMulai ? ` s.d. ${item.tglSelesai}` : ''}\n\n`
    + `Status absen (${activeKeys.length} sesi) akan otomatis berubah menjadi I (Izin)${waConfirmNote}`
  );
  if (!ok) return;

  const syncRes = buildIzinPermissionSyncUpdates({
    izinId,
    record: item,
    keys: activeKeys,
    existingKeys: null,
    existingWasValid: false,
  });
  if (syncRes.cancelled) return;

  const root = PPNUConfig.ROOT_PATH;
  const nowIso = new Date().toISOString();
  const updates = { ...syncRes.updates };
  updates[`${root}/suratIzinList/${izinId}/paymentStatus`] = 'paid_valid';
  updates[`${root}/suratIzinList/${izinId}/validatedAt`] = nowIso;
  updates[`${root}/suratIzinList/${izinId}/validatedBy`] = 'Portal Pengurus';
  updates[`${root}/suratIzinList/${izinId}/rejectedReason`] = null;
  updates[`${root}/suratIzinList/${izinId}/updatedAt`] = nowIso;
  if (!Array.isArray(item.keys) || item.keys.length === 0) {
    updates[`${root}/suratIzinList/${izinId}/keys`] = activeKeys;
  }
  updates[`${root}/meta/lastUpdated`] = nowIso;

  db.ref().update(updates)
    .then(() => {
      suratIzinMap[izinId] = {
        ...item,
        keys: Array.isArray(item.keys) && item.keys.length > 0 ? item.keys : activeKeys,
        paymentStatus: 'paid_valid',
        validatedAt: nowIso,
        validatedBy: 'Portal Pengurus',
        rejectedReason: null,
        updatedAt: nowIso,
      };
      try { sessionStorage.setItem('ppnu_cached_suratIzinList', JSON.stringify(suratIzinMap)); } catch (_) {}
      schedulePengurusRender();
      showToast(`Izin ${item.nama || item.pin} SAH & aktif ke absensi!`, '✅');
    })
    .catch(err => {
      console.error('Gagal ACC pembayaran izin:', err);
      showToast('Gagal menyimpan ACC pembayaran ke Cloud', '❌');
    });
}

function tolakBuktiPembayaranIzin(izinId) {
  const item = suratIzinMap && suratIzinMap[izinId];
  if (!item || !db) return;
  if (typeof isIzinAwaitingPimpinan === 'function' && isIzinAwaitingPimpinan(item)) {
    showToast('Gunakan tombol Tolak Pimpinan untuk izin yang masih menunggu ACC Pimpinan.', 'ℹ️');
    return;
  }
  if (isIzinPaidValid(item)) {
    showToast('Izin sudah Sah. Gunakan tombol Batal jika ingin mencabut izin.', 'ℹ️');
    return;
  }

  const reason = prompt(
    `Tolak bukti pembayaran Izin ${item.noIzin ? `No. ${item.noIzin} ` : ''}(${item.nama || item.pin})?\n`
    + 'Tulis alasan penolakan (akan diteruskan ke santri bila ada nomor WA):',
    'Bukti transfer belum sesuai / buram, mohon kirim ulang'
  );
  if (reason === null) return;
  const cleanReason = String(reason || '').trim();
  if (!cleanReason) {
    showToast('Alasan penolakan wajib diisi.', '⚠️');
    return;
  }

  const root = PPNUConfig.ROOT_PATH;
  const nowIso = new Date().toISOString();
  const updates = {};
  updates[`${root}/suratIzinList/${izinId}/paymentStatus`] = 'rejected';
  updates[`${root}/suratIzinList/${izinId}/rejectedAt`] = nowIso;
  updates[`${root}/suratIzinList/${izinId}/rejectedBy`] = 'Portal Pengurus';
  updates[`${root}/suratIzinList/${izinId}/rejectedReason`] = cleanReason;
  updates[`${root}/suratIzinList/${izinId}/waNotif/rejectSentAt`] = null;
  updates[`${root}/suratIzinList/${izinId}/updatedAt`] = nowIso;
  updates[`${root}/meta/lastUpdated`] = nowIso;

  db.ref().update(updates)
    .then(() => {
      suratIzinMap[izinId] = {
        ...item,
        paymentStatus: 'rejected',
        rejectedAt: nowIso,
        rejectedBy: 'Portal Pengurus',
        rejectedReason: cleanReason,
        waNotif: { ...(item.waNotif || {}), rejectSentAt: null },
        updatedAt: nowIso,
      };
      try { sessionStorage.setItem('ppnu_cached_suratIzinList', JSON.stringify(suratIzinMap)); } catch (_) {}
      schedulePengurusRender();
      showToast(`Bukti bayar ${item.nama || item.pin} ditolak.`, '↩️');
    })
    .catch(err => {
      console.error('Gagal tolak bukti pembayaran:', err);
      showToast('Gagal menyimpan penolakan ke Cloud', '❌');
    });
}

function renderIzinPaymentBadge(item) {
  const st = getEffectiveIzinPaymentStatus(item);
  if ((st === 'awaiting_approval' || st === 'approval_rejected') && typeof renderIzinApprovalBadge === 'function') {
    return '';
  }
  const meta = IZIN_PAYMENT_STATUS_META[st] || IZIN_PAYMENT_STATUS_META.pending_payment;
  return `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${meta.badgeCls}">${escapeHtml(meta.label)}</span>`;
}

function renderIzinPaymentDetailsBlock(item) {
  const st = getEffectiveIzinPaymentStatus(item);
  const hasNominal = item && item.nominalTagihan !== undefined && item.nominalTagihan !== null && item.nominalTagihan !== '';
  const nomTxt = hasNominal ? formatRupiahIzin(item.nominalTagihan) : null;
  const proof = item && item.paymentProof && typeof item.paymentProof === 'object' ? item.paymentProof : null;
  const notif = item && item.waNotif && typeof item.waNotif === 'object' ? item.waNotif : null;

  const lines = [];
  if (nomTxt) {
    lines.push(`<div class="flex items-center justify-between gap-2"><span class="text-slate-500">Biaya Izin:</span><span class="font-mono font-bold text-slate-900">${escapeHtml(nomTxt)}</span></div>`);
  }
  if (proof && (proof.senderWa || proof.receivedAt || proof.driveUrl)) {
    const waLabel = proof.senderWa ? escapeHtml(proof.senderWa) : '-';
    const timeLabel = proof.receivedAt ? ` • ${escapeHtml(formatIsoTimeWibShort(proof.receivedAt))}` : '';
    const driveLink = proof.driveUrl && /^https:\/\/[^\s"'<>]+$/i.test(String(proof.driveUrl).trim())
      ? ` <a href="${escapeHtml(proof.driveUrl)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center px-1.5 py-0.5 rounded bg-white border border-slate-300 text-emerald-800 font-bold hover:bg-emerald-50">🖼️ Lihat Bukti</a>`
      : '';
    lines.push(`<div class="flex items-center justify-between gap-2 flex-wrap"><span class="text-slate-500">Bukti Bayar WA:</span><span class="font-mono font-semibold text-sky-900 text-right">${waLabel}${timeLabel}${driveLink}</span></div>`);
  }
  if (st === 'rejected' && item.rejectedReason) {
    lines.push(`<div class="text-[11px] text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1 mt-1"><b>Alasan Tolak:</b> ${escapeHtml(item.rejectedReason)}</div>`);
  }
  if (st === 'paid_valid' && item.validatedAt) {
    const byTxt = item.validatedBy ? ` (${escapeHtml(item.validatedBy)})` : '';
    const waSent = notif && notif.validSentAt ? ' • Notif WA Terkirim' : '';
    lines.push(`<div class="text-[10.5px] text-emerald-800 pt-0.5">Disahkan ${escapeHtml(formatIsoTimeWibShort(item.validatedAt))}${byTxt}${escapeHtml(waSent)}</div>`);
  }
  if (st === 'awaiting_approval') {
    lines.push(`<div class="text-[10.5px] text-amber-800 font-semibold pt-0.5">Belum masuk absensi — menunggu ACC pimpinan sebelum bayar QRIS.</div>`);
  } else if (st === 'pending_payment' || st === 'proof_received') {
    const isPutriNote = typeof isPutriIzinRecord === 'function' ? isPutriIzinRecord(item) : String((item && item.izinScope) || '').toLowerCase().trim() === 'putri';
    lines.push(`<div class="text-[10.5px] text-amber-800 font-semibold pt-0.5">${isPutriNote ? 'Belum masuk absensi — klik ACC Lunas di Portal (tanpa Bot WA).' : 'Belum masuk ke absensi (menunggu ACC Lunas).'}</div>`);
  }

  return lines.join('');
}

function renderIzinPaymentActionButtons(item, sId) {
  const st = getEffectiveIzinPaymentStatus(item);
  if (st === 'paid_valid' || st === 'awaiting_approval' || st === 'approval_rejected') return '';
  return `
    <button type="button" onclick="accPembayaranIzin('${sId}')" class="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold transition shadow-sm">
      ✅ ACC Lunas
    </button>
    <button type="button" onclick="tolakBuktiPembayaranIzin('${sId}')" class="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold transition">
      ↩️ Tolak
    </button>
  `;
}

// ================= BUKU KONTAK WA SANTRI (KAMAR PENUH) =================
function openModalSantriContacts() {
  if (typeof switchTab === 'function') switchTab('kontak');
  if (typeof setPengurusKontakSubTab === 'function') setPengurusKontakSubTab('contacts');
}

function closeModalSantriContacts() {
  // Kamar penuh — tidak ada modal yang perlu ditutup
}

function toggleSantriContactsBulkBox() {
  const box = document.getElementById('boxSantriContactsBulk');
  if (box) box.classList.toggle('hidden');
}

function setSantriContactsFeedback(msg, isError = false) {
  const el = document.getElementById('santriContactsFeedback');
  if (!el) return;
  if (!msg) {
    el.classList.add('hidden');
    el.textContent = '';
    return;
  }
  el.textContent = msg;
  el.className = isError
    ? 'text-xs font-semibold px-3 py-2 rounded-xl bg-rose-50 text-rose-800 border border-rose-200'
    : 'text-xs font-semibold px-3 py-2 rounded-xl bg-emerald-50 text-emerald-900 border border-emerald-200';
}

function renderSantriContactsList() {
  const container = document.getElementById('listSantriContacts');
  const summaryEl = document.getElementById('santriContactsSummary');
  if (!container) return;

  const allSantri = typeof getActiveNonBoyongSantri === 'function' ? getActiveNonBoyongSantri() : [];
  const q = (document.getElementById('searchSantriContacts')?.value || '').toLowerCase().trim();
  const filterState = document.getElementById('filterSantriContactsState')?.value || 'all';

  let filledCount = 0;
  const rows = allSantri.map(s => {
    const saved = santriContactsMap[s.pin] || null;
    const wa = saved && saved.wa ? String(saved.wa) : '';
    const waWali = saved && saved.waWali ? String(saved.waWali) : '';
    if (normalizeWaNumber(wa)) filledCount++;
    return { ...s, wa, waWali };
  });

  if (summaryEl) {
    summaryEl.textContent = `${filledCount} / ${rows.length} Santri Terisi WA`;
  }

  const filtered = rows.filter(r => {
    const hasWa = Boolean(normalizeWaNumber(r.wa));
    if (filterState === 'filled' && !hasWa) return false;
    if (filterState === 'empty' && hasWa) return false;
    if (!q) return true;
    return r.nama.toLowerCase().includes(q)
      || r.pin.toLowerCase().includes(q)
      || r.kelas.toLowerCase().includes(q)
      || r.wa.includes(q)
      || r.waWali.includes(q);
  });

  if (filtered.length === 0) {
    container.innerHTML = '<div class="p-6 text-center text-xs text-slate-500">Tidak ada santri yang cocok dengan filter ini.</div>';
    return;
  }

  const slice = filtered.slice(0, 80);
  let html = slice.map(r => {
    const safePin = escapeHtml(r.pin);
    const safePinJs = escapeJs(r.pin);
    const safeNamaJs = escapeJs(r.nama);
    const hasWa = Boolean(normalizeWaNumber(r.wa));
    const chip = hasWa
      ? '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900">Terisi</span>'
      : '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Kosong</span>';
    return `
      <div class="p-3 bg-white flex flex-col sm:flex-row sm:items-center gap-2">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-900 text-white">${safePin}</span>
            <span class="text-xs font-bold text-slate-900 truncate">${escapeHtml(r.nama)}</span>
            ${chip}
          </div>
          <div class="text-[10.5px] text-slate-500 mt-0.5">${escapeHtml(r.kelas)} &bull; Km. ${escapeHtml(r.kamar || '-')}</div>
        </div>
        <div class="flex flex-wrap sm:flex-nowrap items-center gap-1.5 shrink-0">
          <input type="tel" id="scWa_${safePin}" value="${escapeHtml(r.wa)}" placeholder="WA Santri (08xx / +kode)" aria-label="Nomor WA Santri ${escapeHtml(r.nama)}"
            class="w-full sm:w-36 min-h-[42px] px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono text-slate-900">
          <input type="tel" id="scWali_${safePin}" value="${escapeHtml(r.waWali)}" placeholder="WA Wali (opsional)" aria-label="Nomor WA Wali ${escapeHtml(r.nama)}"
            class="w-full sm:w-36 min-h-[42px] px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-slate-800">
          <button type="button" onclick="saveSingleSantriContact('${safePinJs}', '${safeNamaJs}')"
            class="w-full sm:w-auto min-h-[42px] px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition shrink-0">
            Simpan
          </button>
        </div>
      </div>
    `;
  }).join('');

  if (filtered.length > 80) {
    html += `<div class="p-2.5 text-center text-[11px] text-slate-500 bg-slate-50">Menampilkan 80 dari ${filtered.length} santri &mdash; ketik nama atau PIN untuk mempersempit.</div>`;
  }
  container.innerHTML = html;
}

async function saveSingleSantriContact(pin, nama) {
  if (!db) return;
  const cleanPin = String(pin || '').toUpperCase().trim();
  const rawWa = document.getElementById(`scWa_${cleanPin}`)?.value || '';
  const rawWali = document.getElementById(`scWali_${cleanPin}`)?.value || '';
  const root = PPNUConfig.ROOT_PATH;

  if (!rawWa.trim() && !rawWali.trim()) {
    try {
      await db.ref(`${root}/santriContacts/${cleanPin}`).remove();
      delete santriContactsMap[cleanPin];
      renderSantriContactsList();
      updateSantriContactsBadge();
      setSantriContactsFeedback(`Kontak WA ${nama} (${cleanPin}) dikosongkan.`);
    } catch (err) {
      setSantriContactsFeedback(`Gagal menghapus kontak: ${err.message}`, true);
    }
    return;
  }

  const normWa = rawWa.trim() ? normalizeWaNumber(rawWa) : '';
  const normWali = rawWali.trim() ? normalizeWaNumber(rawWali) : '';
  if (rawWa.trim() && !normWa) {
    setSantriContactsFeedback(`Format WA santri "${rawWa}" tidak valid. Gunakan 08xx (lokal) atau kode negara seperti +62 / +1.`, true);
    return;
  }
  if (rawWali.trim() && !normWali) {
    setSantriContactsFeedback(`Format WA wali "${rawWali}" tidak valid. Gunakan 08xx (lokal) atau kode negara seperti +62 / +1.`, true);
    return;
  }

  const existingPlat = (santriContactsMap[cleanPin] && santriContactsMap[cleanPin].platMotor) || '';
  const record = {
    pin: cleanPin,
    nama: nama || cleanPin,
    wa: normWa,
    waWali: normWali,
    ...(existingPlat ? { platMotor: existingPlat } : {}),
    updatedAt: new Date().toISOString(),
  };
  try {
    await db.ref(`${root}/santriContacts/${cleanPin}`).set(record);
    santriContactsMap[cleanPin] = record;
    try { sessionStorage.setItem('ppnu_cached_santriContacts', JSON.stringify(santriContactsMap)); } catch (_) {}
    renderSantriContactsList();
    updateSantriContactsBadge();
    setSantriContactsFeedback(`Kontak ${nama} (${cleanPin}) tersimpan.`);
  } catch (err) {
    setSantriContactsFeedback(`Gagal menyimpan kontak: ${err.message}`, true);
  }
}

async function handleBulkImportSantriContacts() {
  if (!db) return;
  const raw = document.getElementById('inputSantriContactsBulk')?.value || '';
  const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (lines.length === 0) {
    setSantriContactsFeedback('Tempel daftar "PIN | Nomor WA" terlebih dahulu.', true);
    return;
  }

  const allSantri = typeof getActiveNonBoyongSantri === 'function' ? getActiveNonBoyongSantri() : [];
  const byPin = new Map(allSantri.map(s => [s.pin, s]));
  const root = PPNUConfig.ROOT_PATH;
  const updates = {};
  const nowIso = new Date().toISOString();
  let saved = 0;
  let skipped = 0;

  lines.forEach(line => {
    const parts = line.split(/[|\t,;]+/).map(p => p.trim()).filter(Boolean);
    if (parts.length < 2) { skipped++; return; }
    const pin = String(parts[0] || '').toUpperCase().trim();
    const wa = normalizeWaNumber(parts[1]);
    const waWali = parts[2] ? normalizeWaNumber(parts[2]) : '';
    if (!pin || /[.#$\[\]/]/.test(pin) || !wa) { skipped++; return; }
    const santri = byPin.get(pin);
    const existingPlat = (santriContactsMap[pin] && santriContactsMap[pin].platMotor) || '';
    updates[`${root}/santriContacts/${pin}`] = {
      pin,
      nama: (santri && santri.nama) || (santriContactsMap[pin] && santriContactsMap[pin].nama) || pin,
      wa,
      waWali,
      ...(existingPlat ? { platMotor: existingPlat } : {}),
      updatedAt: nowIso,
    };
    saved++;
  });

  if (saved === 0) {
    setSantriContactsFeedback('Tidak ada baris valid. Contoh format: 1UA05 | 081234567890 atau +12025550147', true);
    return;
  }

  try {
    await db.ref().update(updates);
    const ta = document.getElementById('inputSantriContactsBulk');
    if (ta) ta.value = '';
    setSantriContactsFeedback(`Impor berhasil: ${saved} kontak disimpan${skipped ? `, ${skipped} baris dilewati` : ''}.`);
  } catch (err) {
    setSantriContactsFeedback(`Gagal impor massal: ${err.message}`, true);
  }
}

// ================= PENGATURAN QRIS & TARIF IZIN (KAMAR PENUH) =================
function populateIzinPaymentConfigForm() {
  const cfg = getNormalizedIzinPaymentConfig();
  const elEn = document.getElementById('cfgIzinQrisEnabled');
  const elNom = document.getElementById('cfgIzinNominalDefault');
  const elPath = document.getElementById('cfgIzinQrisPath');
  const elKet = document.getElementById('cfgIzinTarifKet');
  const elBot = document.getElementById('cfgIzinWaBot');
  const elBotMdnu = document.getElementById('cfgIzinWaBotMdnu');
  const elIns = document.getElementById('cfgIzinInstruksi');
  if (elEn) elEn.checked = cfg.enabled;
  if (elNom) elNom.value = String(cfg.nominalDefault);
  if (elPath) elPath.value = cfg.qrisImagePath;
  if (elKet) elKet.value = cfg.tarifKeterangan;
  if (elBot) elBot.value = cfg.waBotDisplay;
  if (elBotMdnu) elBotMdnu.value = cfg.waBotMdnuDisplay;
  if (elIns) elIns.value = cfg.instruksiBayar;
  updateCfgQrisPreview();
}

function openModalIzinPaymentConfig() {
  if (typeof switchTab === 'function') switchTab('pengaturan');
  populateIzinPaymentConfigForm();
}

function closeModalIzinPaymentConfig() {
  // Kamar penuh — tidak ada modal yang perlu ditutup
}

function updateCfgQrisPreview() {
  const img = document.getElementById('cfgQrisPreviewImg');
  const fallback = document.getElementById('cfgQrisPreviewFallback');
  const pathVal = (document.getElementById('cfgIzinQrisPath')?.value || '').trim();
  if (!img || !fallback) return;
  if (!pathVal) {
    img.classList.add('hidden');
    fallback.classList.remove('hidden');
    return;
  }
  img.onload = () => {
    img.classList.remove('hidden');
    fallback.classList.add('hidden');
  };
  img.onerror = () => {
    img.classList.add('hidden');
    fallback.classList.remove('hidden');
  };
  img.src = pathVal;
}

async function handleSaveIzinPaymentConfig(e) {
  if (e) e.preventDefault();
  if (!db) {
    showToast('Koneksi database belum siap', '⚠️');
    return;
  }

  const enabled = Boolean(document.getElementById('cfgIzinQrisEnabled')?.checked);
  const rawNom = Number(document.getElementById('cfgIzinNominalDefault')?.value);
  const nominalDefault = Number.isFinite(rawNom) && rawNom >= 0 ? Math.round(rawNom) : 0;
  const qrisImagePath = String(document.getElementById('cfgIzinQrisPath')?.value || '').trim() || DEFAULT_IZIN_PAYMENT_CONFIG.qrisImagePath;
  const tarifKeterangan = String(document.getElementById('cfgIzinTarifKet')?.value || '').trim();
  const rawWaBot = String(document.getElementById('cfgIzinWaBot')?.value || '').trim();
  const waBotDisplay = rawWaBot ? normalizeWaNumber(rawWaBot) : '';
  const rawWaBotMdnu = String(document.getElementById('cfgIzinWaBotMdnu')?.value || '').trim();
  const waBotMdnuDisplay = rawWaBotMdnu ? normalizeWaNumber(rawWaBotMdnu) : '';
  const instruksiBayar = String(document.getElementById('cfgIzinInstruksi')?.value || '').trim();

  if (rawWaBot && !waBotDisplay) {
    showToast('Nomor WA Bot Asrama tidak valid. Gunakan 08xx (lokal) atau kode negara (+62 / +1).', '⚠️');
    return;
  }
  if (rawWaBotMdnu && !waBotMdnuDisplay) {
    showToast('Nomor WA Bot MDNU tidak valid. Gunakan 08xx (lokal) atau kode negara (+62 / +1).', '⚠️');
    return;
  }

  const payload = {
    enabled,
    qrisImagePath,
    nominalDefault,
    tarifKeterangan: tarifKeterangan || `${formatRupiahIzin(nominalDefault)} per izin`,
    instruksiBayar: instruksiBayar || DEFAULT_IZIN_PAYMENT_CONFIG.instruksiBayar,
    waBotDisplay,
    waBotMdnuDisplay,
    updatedAt: new Date().toISOString(),
  };

  const btn = document.getElementById('btnSaveIzinPaymentConfig');
  if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }

  try {
    await db.ref(`${PPNUConfig.ROOT_PATH}/izinPaymentConfig`).set(payload);
    izinPaymentConfigData = payload;
    updateQrisConfigStatusPill();
    closeModalIzinPaymentConfig();
    showToast('Pengaturan QRIS & Tarif Izin tersimpan!', '✅');
  } catch (err) {
    console.error('Gagal simpan izinPaymentConfig:', err);
    showToast('Gagal menyimpan pengaturan QRIS ke Cloud', '❌');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Simpan Pengaturan QRIS'; }
  }
}
