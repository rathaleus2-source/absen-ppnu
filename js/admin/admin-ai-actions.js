/**
 * admin-ai-actions.js - Kartu Konfirmasi ACC 1-Klik & Eksekutor Atomic Staf AI Admin
 */

const AI_ACTION_LABELS = {
  add_holiday: 'Tambah Hari Libur',
  remove_holiday: 'Hapus Hari Libur',
  add_izin: 'Catat Surat Izin',
  edit_cell: 'Koreksi Sel Absen',
  update_santri_status: 'Ubah Status Santri',
  bulk_fill_if_present: 'Isi Hadir Bersyarat (Massal)',
};

const AI_BULK_SESSION_MAP = {
  asrama_subuh: { category: 'asrama', sessionKey: 'subuh', label: 'Asrama Subuh' },
  asrama_tahfidz: { category: 'asrama', sessionKey: 'tahfidz', label: 'Asrama Tahfidz Putri' },
  asrama_maghrib: { category: 'asrama', sessionKey: 'maghrib', label: 'Asrama Maghrib Putri' },
  asrama_malam: { category: 'asrama', sessionKey: 'malam', label: 'Asrama Malam' },
  mdnu_sore: { category: 'mdnu', sessionKey: 'sore', label: 'MDNU Sore' },
  mdnu_pel1: { category: 'mdnu', sessionKey: 'pel1', label: 'MDNU Pel 1' },
  mdnu_pel2: { category: 'mdnu', sessionKey: 'pel2', label: 'MDNU Pel 2' },
  mdnu_pel3: { category: 'mdnu', sessionKey: 'pel3', label: 'MDNU Pel 3' },
};

function computeBulkFillIfPresentPlan(payload) {
  const p = payload || {};
  const dateISO = String(p.dateISO || '').trim();
  const parsedSessions = (Array.isArray(p.sessions) ? p.sessions : [])
    .map((s) => AI_BULK_SESSION_MAP[String(s || '').toLowerCase().trim()])
    .filter(Boolean);
  const rawClasses = Array.isArray(p.classes) && p.classes.length ? p.classes : ['all'];
  const useAllClasses = rawClasses.some((c) => String(c || '').toLowerCase().trim() === 'all');
  const classes = useAllClasses
    ? ['all']
    : Array.from(new Set(rawClasses.map((c) => String(c || '').toUpperCase().trim()).filter(Boolean)));
  const targetStatus = String(p.targetStatus || 'H').toUpperCase().trim() === 'K' ? 'K' : 'H';
  const reason = String(p.reason || 'Acara / Hadir Bersyarat').trim();

  const emptyPlan = { dateISO, parsedSessions, classes, targetStatus, reason, matchedPresentCount: 0, affectedSantri: [], changes: [] };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateISO) || parsedSessions.length < 2) return emptyPlan;

  const dayOfWeek = new Date(`${dateISO}T00:00:00Z`).getUTCDay();
  const master = typeof getSantriMasterList === 'function'
    ? getSantriMasterList()
    : (typeof rawSantriList !== 'undefined' ? rawSantriList : []);
  const stAsrMap = typeof statusSantriAsrama !== 'undefined' ? statusSantriAsrama : {};
  const stMdnMap = typeof statusSantriMDNU !== 'undefined' ? statusSantriMDNU : {};
  const asrMat = typeof asramaMatrixData !== 'undefined' ? asramaMatrixData : {};
  const mdnMat = typeof mdnuMatrixData !== 'undefined' ? mdnuMatrixData : {};
  const ovrMap = typeof manualCellOverrides !== 'undefined' ? manualCellOverrides : {};
  const permMap = typeof permissionDetailsMap !== 'undefined' ? permissionDetailsMap : {};
  const rules = (typeof window !== 'undefined' && window.PPNURules) ? window.PPNURules : null;

  let list = (Array.isArray(master) ? master : []).filter((s) => {
    if (!s || !s.pin || s.pin === '-') return false;
    const pin = String(s.pin).toUpperCase().trim();
    if (stAsrMap[pin] === 'boyong' || stMdnMap[pin] === 'boyong') return false;
    return true;
  });

  if (!useAllClasses) {
    list = list.filter((s) => {
      const pin = String(s.pin).toUpperCase().trim();
      const sKelas = String(s.kelas || pin.slice(0, 3)).toUpperCase().trim();
      return classes.some((cls) => (typeof matchSantriClass === 'function' ? matchSantriClass(s, cls) : sKelas === cls));
    });
  }

  const protectedStatuses = new Set(['I', 'K', 'T', 'H', 'LIBUR', 'LAJU', 'CUTI', 'BELUM', 'BOYONG']);
  let matchedPresentCount = 0;
  const affectedSantri = [];
  const changes = [];

  list.forEach((s) => {
    const pin = String(s.pin).toUpperCase().trim();
    const nama = s.nama || s.name || pin;
    const kelas = String(s.kelas || pin.slice(0, 3) || '-');

    const asrCell = (rules && rules.getAsramaCell)
      ? rules.getAsramaCell({
          pin,
          dateISO,
          dayOfWeek,
          asramaMatrix: asrMat,
          mdnuMatrix: mdnMat,
          manualCellOverrides: ovrMap,
          permissionDetailsMap: permMap,
          specialLiburAsrama: typeof specialLiburAsrama !== 'undefined' ? specialLiburAsrama : {},
          settingMalamSabtuPerTanggal: typeof settingMalamSabtuPerTanggal !== 'undefined' ? settingMalamSabtuPerTanggal : {},
          holidaysData: typeof holidaysData !== 'undefined' ? holidaysData : {},
          statusSantriAsrama: stAsrMap,
          tglMulaiLajuSantri: typeof tglMulaiLajuSantri !== 'undefined' ? tglMulaiLajuSantri : {},
          tanggalMulaiSantri: typeof tanggalMulaiSantri !== 'undefined' ? tanggalMulaiSantri : {},
          cutiSantri: typeof cutiSantri !== 'undefined' ? cutiSantri : {},
          dispensasiSantri: typeof dispensasiSantri !== 'undefined' ? dispensasiSantri : {},
        })
      : null;

    const mdnCell = (rules && rules.getMDNUCell)
      ? rules.getMDNUCell({
          pin,
          dateISO,
          dayOfWeek,
          mdnuMatrix: mdnMat,
          asramaMatrix: asrMat,
          manualCellOverrides: ovrMap,
          permissionDetailsMap: permMap,
          settingMalamSabtuPerTanggal: typeof settingMalamSabtuPerTanggal !== 'undefined' ? settingMalamSabtuPerTanggal : {},
          holidaysData: typeof holidaysData !== 'undefined' ? holidaysData : {},
          tanggalMulaiSantri: typeof tanggalMulaiSantri !== 'undefined' ? tanggalMulaiSantri : {},
          statusSantriMDNU: stMdnMap,
          cutiSantri: typeof cutiSantri !== 'undefined' ? cutiSantri : {},
          dispensasiSantri: typeof dispensasiSantri !== 'undefined' ? dispensasiSantri : {},
        })
      : null;

    const evals = parsedSessions.map((sess) => {
      const matData = sess.category === 'asrama' ? asrMat : mdnMat;
      const matRec = (matData[pin] && matData[pin][dateISO]) || {};
      const detailKey = `${pin}__${dateISO}__${sess.sessionKey}__${sess.category}`;
      const hasScanTime = Boolean(matRec[`${sess.sessionKey}_time`]);
      const rawVal = String(matRec[sess.sessionKey] || '').trim().toUpperCase();
      const ovrVal = String(ovrMap[detailKey] || '').trim().toUpperCase();
      const hasPerm = Boolean(permMap[detailKey]);

      let effVal = '';
      if (sess.category === 'asrama' && asrCell) effVal = asrCell[sess.sessionKey];
      else if (sess.category === 'mdnu' && mdnCell) effVal = mdnCell[sess.sessionKey];
      else {
        const isLajuAsr = sess.category === 'asrama' && (stAsrMap[pin] === 'laju' || stAsrMap[pin] === 'kantin');
        effVal = isLajuAsr ? 'LAJU' : (ovrVal || (hasPerm ? 'I' : '') || rawVal || '-');
      }
      const effUpper = String(effVal || '').trim().toUpperCase();

      let isPresent = hasScanTime || effUpper === 'H' || /^\d{1,2}:\d{2}/.test(effUpper) || rawVal === 'H' || /^\d{1,2}:\d{2}/.test(rawVal);
      if (ovrVal && ovrVal !== 'H') isPresent = false;

      const isProtected = hasScanTime || isPresent || hasPerm
        || protectedStatuses.has(effUpper)
        || protectedStatuses.has(rawVal)
        || protectedStatuses.has(ovrVal);
      const canFill = !isProtected && (effUpper === '' || effUpper === '-' || effUpper === 'A');

      return { sess, effUpper, isPresent, canFill };
    });

    if (!evals.some((e) => e.isPresent)) return;
    matchedPresentCount++;

    const santriSessLabels = [];
    evals.forEach((e) => {
      if (!e.canFill) return;
      santriSessLabels.push(e.sess.label);
      changes.push({
        pin,
        nama,
        kelas,
        category: e.sess.category,
        sessionKey: e.sess.sessionKey,
        label: e.sess.label,
        fromStatus: e.effUpper || '-',
        toStatus: targetStatus,
      });
    });

    if (santriSessLabels.length > 0) {
      affectedSantri.push({ pin, nama, kelas, sessions: santriSessLabels });
    }
  });

  return { dateISO, parsedSessions, classes, targetStatus, reason, matchedPresentCount, affectedSantri, changes };
}

function getAiActionDbRef() {
  if (typeof db !== 'undefined' && db) return db.ref();
  if (typeof adminFirebaseApp !== 'undefined' && adminFirebaseApp) return adminFirebaseApp.database().ref();
  return null;
}

function buildAiActionDetailRows(proposal) {
  const p = (proposal && proposal.payload) || {};
  const rows = [];
  if (proposal.type === 'add_holiday') {
    const tgl = p.endDate && p.endDate !== p.startDate ? `${p.startDate} s.d. ${p.endDate}` : p.startDate;
    rows.push(['Tanggal', tgl || '-']);
    rows.push(['Keterangan', p.desc || '-']);
    rows.push(['Cakupan', p.scope === 'custom' ? (p.sessions || []).join(', ') : 'Seharian (Semua Sesi)']);
  } else if (proposal.type === 'remove_holiday') {
    rows.push(['Tanggal Dihapus', p.dateISO || '-']);
  } else if (proposal.type === 'add_izin') {
    const tgl = p.tglSelesai && p.tglSelesai !== p.tglMulai ? `${p.tglMulai} s.d. ${p.tglSelesai}` : p.tglMulai;
    rows.push(['Santri', `${p.pin || '-'} — ${p.nama || '-'}`]);
    rows.push(['Tanggal', tgl || '-']);
    rows.push(['Kategori', p.kategori || 'Lainnya']);
    rows.push(['Alasan', p.alasan || '-']);
    rows.push(['Keluar Pondok', p.keluarPondok ? 'Ya' : 'Tidak']);
  } else if (proposal.type === 'edit_cell') {
    rows.push(['Santri', `${p.pin || '-'} — ${p.nama || '-'}`]);
    rows.push(['Kategori / Sesi', `${String(p.category || '').toUpperCase()} / ${p.sessionKey || '-'}`]);
    rows.push(['Tanggal', p.dateISO || '-']);
    rows.push(['Status Baru', p.status || '-']);
  } else if (proposal.type === 'update_santri_status') {
    rows.push(['Santri', `${p.pin || '-'} — ${p.nama || '-'}`]);
    rows.push(['Status Baru', String(p.status || '-').toUpperCase()]);
    if (p.tglMulaiLaju) rows.push(['Mulai Laju', p.tglMulaiLaju]);
    if (p.cutiMulai || p.cutiSelesai) rows.push(['Rentang Cuti', `${p.cutiMulai || '-'} s.d. ${p.cutiSelesai || '-'}`]);
    if (p.alasanCuti) rows.push(['Alasan Cuti', p.alasanCuti]);
  } else if (proposal.type === 'bulk_fill_if_present') {
    const sessLabels = (Array.isArray(p.sessions) ? p.sessions : []).map((s) => (AI_BULK_SESSION_MAP[s] ? AI_BULK_SESSION_MAP[s].label : s)).join(', ');
    const clsLabel = (!Array.isArray(p.classes) || p.classes.includes('all')) ? 'Semua Kelas' : p.classes.join(', ');
    rows.push(['Tanggal', p.dateISO || '-']);
    rows.push(['Acara / Alasan', p.reason || '-']);
    rows.push(['Sesi Dicakup', sessLabels || '-']);
    rows.push(['Filter Kelas', clsLabel]);
    rows.push(['Aturan', `>=1 hadir -> kosong/A jadi ${p.targetStatus || 'H'} (I/K/jam scan tetap)`]);
  }
  return rows;
}

function renderAiActionCardHtml(msgIdx, proposal, state, resultMsg) {
  if (!proposal || !proposal.type) return '';
  const title = AI_ACTION_LABELS[proposal.type] || 'Usulan Aksi';
  const rows = buildAiActionDetailRows(proposal);
  const rowsHtml = rows
    .map(([k, v]) => `<div class="flex justify-between gap-2 text-[11px]"><span class="text-slate-500 shrink-0">${escapeHtml(k)}</span><span class="font-bold text-slate-800 text-right break-words">${escapeHtml(v)}</span></div>`)
    .join('');

  let footerHtml = '';
  if (state === 'running') {
    footerHtml = `<div class="text-[11px] font-bold text-slate-600 py-1">Menyimpan perubahan ke Firebase...</div>`;
  } else if (state === 'done') {
    footerHtml = `<div class="rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-2 text-[11px] font-bold text-emerald-800">${escapeHtml(resultMsg || 'Berhasil disimpan ke Firebase.')}</div>`;
  } else if (state === 'cancelled') {
    footerHtml = `<div class="rounded-lg bg-slate-100 border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600">Dibatalkan oleh Mandor</div>`;
  } else if (state === 'error') {
    footerHtml = `
      <div class="rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-2 text-[11px] font-semibold text-rose-900">${escapeHtml(resultMsg || 'Gagal menyimpan perubahan.')}</div>
      <div class="flex gap-2">
        <button type="button" onclick="executeAiActionProposal(${msgIdx})" class="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold transition">Coba Lagi</button>
        <button type="button" onclick="cancelAiActionProposal(${msgIdx})" class="min-h-[40px] px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[11px] font-bold transition">Batal</button>
      </div>`;
  } else {
    footerHtml = `
      <div class="flex gap-2 pt-1">
        <button type="button" onclick="executeAiActionProposal(${msgIdx})" class="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold transition">Setujui &amp; Jalankan</button>
        <button type="button" onclick="cancelAiActionProposal(${msgIdx})" class="min-h-[40px] px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[11px] font-bold transition">Batal</button>
      </div>`;
  }

  let previewHtml = '';
  if (proposal.type === 'bulk_fill_if_present' && state !== 'done' && state !== 'cancelled') {
    const plan = computeBulkFillIfPresentPlan(proposal.payload);
    const listItems = plan.affectedSantri.slice(0, 30)
      .map((s) => `<div class="text-[10px] text-slate-700">${escapeHtml(s.pin)} ${escapeHtml(s.nama)} (${escapeHtml(s.sessions.join(', '))})</div>`)
      .join('');
    const extraCount = plan.affectedSantri.length > 30 ? `<div class="text-[10px] font-semibold text-slate-500 pt-0.5">+${plan.affectedSantri.length - 30} santri lainnya</div>` : '';
    const detailsHtml = plan.affectedSantri.length > 0
      ? `<details class="pt-1"><summary class="cursor-pointer text-[10px] font-bold text-emerald-800">Lihat daftar ${plan.affectedSantri.length} santri terdampak</summary><div class="mt-1.5 max-h-32 overflow-y-auto space-y-0.5 pl-2 border-l-2 border-emerald-200">${listItems}${extraCount}</div></details>`
      : '';
    previewHtml = `
      <div class="rounded-lg bg-emerald-50/70 border border-emerald-200 px-2.5 py-2 space-y-1">
        <div class="text-[11px] font-bold text-emerald-900">Pratinjau Live: ${plan.affectedSantri.length} santri (${plan.changes.length} sel kosong/Alpha akan diisi ${escapeHtml(plan.targetStatus)})</div>
        <div class="text-[10px] text-slate-600">Ditemukan ${plan.matchedPresentCount} santri dengan minimal 1x hadir/finger pada sesi tersebut.</div>
        ${detailsHtml}
      </div>`;
  }

  return `
    <div class="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
      <div class="flex items-center justify-between gap-2">
        <span class="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[10px] font-extrabold text-amber-900 uppercase tracking-wide">${escapeHtml(title)}</span>
        <span class="text-[10px] font-semibold text-slate-500">Perlu ACC Mandor</span>
      </div>
      <div class="space-y-1 bg-white border border-slate-200/80 rounded-lg p-2.5">${rowsHtml}</div>
      ${previewHtml}
      ${footerHtml}
    </div>`;
}

function cancelAiActionProposal(msgIdx) {
  const item = typeof aiChatMessagesList !== 'undefined' ? aiChatMessagesList[msgIdx] : null;
  if (!item) return;
  item.proposalState = 'cancelled';
  if (typeof renderAiChatMessages === 'function') renderAiChatMessages();
}

function localBuildDateRangeISO(startISO, endISO) {
  if (typeof buildDateRangeISO === 'function') return buildDateRangeISO(startISO, endISO);
  if (!startISO) return [];
  const end = endISO || startISO;
  if (end < startISO) return null;
  const [y1, m1, d1] = startISO.split('-').map(Number);
  const [y2, m2, d2] = end.split('-').map(Number);
  let cur = Date.UTC(y1, m1 - 1, d1);
  const stop = Date.UTC(y2, m2 - 1, d2);
  const out = [];
  while (cur <= stop && out.length <= 95) {
    out.push(new Date(cur).toISOString().slice(0, 10));
    cur += 86400000;
  }
  return out;
}

async function executeAiActionProposal(msgIdx) {
  const item = typeof aiChatMessagesList !== 'undefined' ? aiChatMessagesList[msgIdx] : null;
  if (!item || !item.proposal) return;
  const proposal = item.proposal;
  const p = proposal.payload || {};

  const ref = getAiActionDbRef();
  const user = typeof auth !== 'undefined' && auth && auth.currentUser;
  if (!ref || !user) {
    item.proposalState = 'error';
    item.proposalResultMsg = 'Sesi Superadmin atau koneksi Firebase belum aktif.';
    if (typeof renderAiChatMessages === 'function') renderAiChatMessages();
    return;
  }

  const frozenDate = typeof getFrozenDate === 'function' ? getFrozenDate() : '2026-11-30';
  const root = typeof getDbRoot === 'function' ? getDbRoot() : 'absensi_ppnu';

  item.proposalState = 'running';
  if (typeof renderAiChatMessages === 'function') renderAiChatMessages();

  try {
    const updates = {};
    let successMsg = 'Perubahan berhasil disimpan.';

    if (proposal.type === 'add_holiday') {
      if (!p.startDate || p.startDate <= frozenDate) throw new Error(`Tanggal <= ${frozenDate} terkunci (Gembok Arsip).`);
      const dates = localBuildDateRangeISO(p.startDate, p.endDate || p.startDate);
      if (!dates || dates.length === 0) throw new Error('Rentang tanggal libur tidak valid.');
      if (dates.length > 90) throw new Error('Maksimal 90 hari dalam 1 kali simpan libur.');
      const sessions = p.scope === 'custom' && Array.isArray(p.sessions) && p.sessions.length ? p.sessions : ['all'];
      const scope = p.scope === 'custom' ? 'custom' : 'all';
      const target = (p.target === 'putra' || p.target === 'putri') ? p.target : 'all';
      const holHelper = typeof window !== 'undefined' ? window.PPNUHolidayHelper : null;
      dates.forEach((dISO) => {
        const entry = { target, desc: p.desc, scope, sessions: [...sessions], updatedAt: Date.now() };
        const existing = typeof holidaysData !== 'undefined' ? holidaysData[dISO] : null;
        const payload = holHelper ? holHelper.appendHolidayEntry(existing, entry) : entry;
        if (typeof holidaysData !== 'undefined') holidaysData[dISO] = payload;
        updates[`${root}/holidays/${dISO}`] = payload;
      });
      await ref.update(updates);
      if (typeof renderLiburTable === 'function') renderLiburTable();
      if (typeof renderAsramaSpreadsheet === 'function') renderAsramaSpreadsheet();
      if (typeof renderMDNUSpreadsheet === 'function') renderMDNUSpreadsheet();
      successMsg = `Hari libur ${dates.length > 1 ? `${p.startDate} s.d. ${p.endDate}` : p.startDate} (${p.desc}) tersimpan.`;
    } else if (proposal.type === 'remove_holiday') {
      if (!p.dateISO || p.dateISO <= frozenDate) throw new Error(`Tanggal <= ${frozenDate} terkunci (Gembok Arsip).`);
      updates[`${root}/holidays/${p.dateISO}`] = null;
      await ref.update(updates);
      if (typeof holidaysData !== 'undefined') delete holidaysData[p.dateISO];
      if (typeof renderLiburTable === 'function') renderLiburTable();
      if (typeof renderAsramaSpreadsheet === 'function') renderAsramaSpreadsheet();
      if (typeof renderMDNUSpreadsheet === 'function') renderMDNUSpreadsheet();
      successMsg = `Hari libur ${p.dateISO} berhasil dihapus.`;
    } else if (proposal.type === 'add_izin') {
      const pin = String(p.pin || '').toUpperCase().trim();
      if (!pin || !p.tglMulai || p.tglMulai <= frozenDate) throw new Error(`Tanggal <= ${frozenDate} terkunci atau PIN kosong.`);
      const santriObj = (typeof rawSantriList !== 'undefined' ? rawSantriList : []).find((s) => String(s.pin || '').toUpperCase().trim() === pin) || {};
      const stAsr = typeof statusSantriAsrama !== 'undefined' ? statusSantriAsrama[pin] : '';
      const isPutri = /^(2UB|2WB|1WB)/.test(pin);
      const isExemptAsrama = stAsr === 'laju' || stAsr === 'kantin';
      const built = PPNUStorageAdapter.buildIzinSessionKeys({
        pin,
        startDateISO: p.tglMulai,
        endDateISO: p.tglSelesai || p.tglMulai,
        modeSesi: p.modeSesi || 'all',
        isExemptAsrama,
        isPutri,
        frozenUntilDate: frozenDate,
      });
      if (!built || !built.keys || built.keys.length === 0) {
        throw new Error(`Semua tanggal berada pada arsip terkunci (<= ${frozenDate}) atau tidak ada sesi aktif.`);
      }
      const izinId = `izin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const permPayload = {
        alasan: `[${p.kategori || 'Lainnya'}] ${p.alasan}`,
        durasi: built.totalDays > 1 ? `${built.totalDays} Hari` : '1 Hari',
        noIzin: '-',
        pemberiIzin: 'Superadmin (via Staf AI)',
        keluarPondok: Boolean(p.keluarPondok),
        suratIzinId: izinId,
        waktuDicatat: new Date().toISOString(),
      };
      built.keys.forEach((key) => {
        const [kPin, kDate, kSess, kCat] = key.split('__');
        const matData = kCat === 'asrama' ? (typeof asramaMatrixData !== 'undefined' ? asramaMatrixData : {}) : (typeof mdnuMatrixData !== 'undefined' ? mdnuMatrixData : {});
        const matRec = (matData[kPin] && matData[kPin][kDate]) || {};
        updates[`${root}/permissionDetailsMap/${key}`] = permPayload;
        if (typeof permissionDetailsMap !== 'undefined') permissionDetailsMap[key] = permPayload;
        if (!matRec[`${kSess}_time`] && matRec[kSess] !== 'H') {
          if (typeof manualCellOverrides !== 'undefined' && manualCellOverrides[key] === 'A') {
            updates[`${root}/manualCellOverrides/${key}`] = 'I';
            manualCellOverrides[key] = 'I';
          }
          if (matRec[kSess] === 'A') {
            const matRoot = kCat === 'asrama' ? 'asramaMatrix' : 'mdnuMatrix';
            updates[`${root}/${matRoot}/${kPin}/${kDate}/${kSess}`] = 'I';
            matRec[kSess] = 'I';
          }
        }
      });
      updates[`${root}/suratIzinList/${izinId}`] = {
        id: izinId,
        pin,
        nama: santriObj.nama || p.nama || pin,
        kelas: santriObj.kelas || pin.slice(0, 3) || '-',
        kamar: santriObj.kamar || '-',
        kategori: p.kategori || 'Lainnya',
        keluarPondok: Boolean(p.keluarPondok),
        tglMulai: p.tglMulai,
        tglSelesai: p.tglSelesai || p.tglMulai,
        totalDays: built.totalDays,
        modeSesi: p.modeSesi || 'all',
        noIzin: '-',
        pemberiIzin: 'Superadmin (via Staf AI)',
        alasan: p.alasan,
        keys: built.keys,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await ref.update(updates);
      if (typeof renderAsramaSpreadsheet === 'function') renderAsramaSpreadsheet();
      if (typeof renderMDNUSpreadsheet === 'function') renderMDNUSpreadsheet();
      successMsg = `Surat izin ${pin} (${built.keys.length} sesi) berhasil dicatat.`;
    } else if (proposal.type === 'edit_cell') {
      const pin = String(p.pin || '').toUpperCase().trim();
      const category = p.category === 'asrama' ? 'asrama' : 'mdnu';
      const dateISO = String(p.dateISO || '').trim();
      const sessionKey = String(p.sessionKey || '').trim().toLowerCase();
      const newStatus = String(p.status || '').toUpperCase().trim();
      const validSessions = category === 'asrama' ? ['subuh', 'tahfidz', 'maghrib', 'malam'] : ['sore', 'pel1', 'pel2', 'pel3'];
      const validStatuses = ['H', 'I', 'A', 'T', 'K', '-'];
      if (!validSessions.includes(sessionKey)) {
        throw new Error(`Sesi "${sessionKey}" tidak valid untuk ${category.toUpperCase()}.`);
      }
      if (!validStatuses.includes(newStatus)) {
        throw new Error(`Status "${newStatus}" tidak valid (harus H/I/A/T/K/-).`);
      }
      if (!pin || !dateISO || dateISO <= frozenDate) throw new Error(`Tanggal ${dateISO || '-'} terkunci (<= ${frozenDate}).`);
      const matrixName = category === 'asrama' ? 'asramaMatrix' : 'mdnuMatrix';
      const detailKey = `${pin}__${dateISO}__${sessionKey}__${category}`;
      updates[`${root}/meta/lastUpdated`] = new Date().toISOString();
      if (newStatus === '-') {
        updates[`${root}/${matrixName}/${pin}/${dateISO}/${sessionKey}`] = null;
        updates[`${root}/${matrixName}/${pin}/${dateISO}/${sessionKey}_time`] = null;
        updates[`${root}/manualCellOverrides/${detailKey}`] = null;
        updates[`${root}/permissionDetailsMap/${detailKey}`] = null;
        updates[`${root}/takzirDetailsMap/${detailKey}`] = null;
      } else {
        updates[`${root}/${matrixName}/${pin}/${dateISO}/${sessionKey}`] = newStatus;
        updates[`${root}/manualCellOverrides/${detailKey}`] = newStatus;
        if (newStatus !== 'H' && newStatus !== 'T') {
          updates[`${root}/${matrixName}/${pin}/${dateISO}/${sessionKey}_time`] = null;
        }
      }
      await ref.update(updates);
      const targetMat = category === 'asrama' ? (typeof asramaMatrixData !== 'undefined' ? asramaMatrixData : null) : (typeof mdnuMatrixData !== 'undefined' ? mdnuMatrixData : null);
      if (targetMat) {
        if (!targetMat[pin]) targetMat[pin] = {};
        if (!targetMat[pin][dateISO]) targetMat[pin][dateISO] = {};
        if (newStatus === '-') {
          delete targetMat[pin][dateISO][sessionKey];
          delete targetMat[pin][dateISO][`${sessionKey}_time`];
        } else {
          targetMat[pin][dateISO][sessionKey] = newStatus;
          if (newStatus !== 'H' && newStatus !== 'T') {
            delete targetMat[pin][dateISO][`${sessionKey}_time`];
          }
        }
      }
      if (typeof manualCellOverrides !== 'undefined') {
        if (newStatus === '-') delete manualCellOverrides[detailKey];
        else manualCellOverrides[detailKey] = newStatus;
      }
      if (newStatus === '-') {
        if (typeof permissionDetailsMap !== 'undefined') delete permissionDetailsMap[detailKey];
        if (typeof takzirDetailsMap !== 'undefined') delete takzirDetailsMap[detailKey];
      }
      if (category === 'asrama' && typeof renderAsramaSpreadsheet === 'function') renderAsramaSpreadsheet();
      if (category === 'mdnu' && typeof renderMDNUSpreadsheet === 'function') renderMDNUSpreadsheet();
      successMsg = `Sel ${pin} (${dateISO} ${sessionKey}) diubah ke "${newStatus}".`;
    } else if (proposal.type === 'update_santri_status') {
      const pin = String(p.pin || '').toUpperCase().trim();
      const st = String(p.status || '').toLowerCase().trim();
      if (!pin) throw new Error('PIN santri tidak valid.');
      const prevStAsr = String((typeof statusSantriAsrama !== 'undefined' && statusSantriAsrama && statusSantriAsrama[pin]) || '').toLowerCase().trim();
      const prevStMdn = String((typeof statusSantriMDNU !== 'undefined' && statusSantriMDNU && statusSantriMDNU[pin]) || '').toLowerCase().trim();
      const wasLegacyCuti = (prevStAsr === 'cuti' || prevStMdn === 'cuti');
      const stAsr = st;
      const stMdn = st === 'cuti' ? 'cuti' : (st === 'boyong' ? 'boyong' : 'aktif');
      updates[`${root}/statusSantriAsrama/${pin}`] = stAsr;
      updates[`${root}/statusSantriMDNU/${pin}`] = stMdn;
      if ((stAsr === 'laju' || stAsr === 'kantin') && p.tglMulaiLaju) {
        updates[`${root}/tglMulaiLajuSantri/${pin}`] = p.tglMulaiLaju;
      } else if (stAsr !== 'laju' && stAsr !== 'kantin') {
        updates[`${root}/tglMulaiLajuSantri/${pin}`] = null;
      }
      if (st === 'cuti') {
        updates[`${root}/cutiSantri/${pin}/mulai`] = p.cutiMulai || '';
        updates[`${root}/cutiSantri/${pin}/selesai`] = p.cutiSelesai || '';
        updates[`${root}/cutiSantri/${pin}/alasan`] = p.alasanCuti || '';
        updates[`${root}/cutiSantri/${pin}/scope`] = 'both';
      } else if (wasLegacyCuti) {
        updates[`${root}/cutiSantri/${pin}/mulai`] = null;
        updates[`${root}/cutiSantri/${pin}/selesai`] = null;
        updates[`${root}/cutiSantri/${pin}/alasan`] = null;
        updates[`${root}/cutiSantri/${pin}/scope`] = null;
      }
      await ref.update(updates);
      if (typeof statusSantriAsrama !== 'undefined') statusSantriAsrama[pin] = stAsr;
      if (typeof statusSantriMDNU !== 'undefined') statusSantriMDNU[pin] = stMdn;
      if (typeof tglMulaiLajuSantri !== 'undefined') {
        if ((stAsr === 'laju' || stAsr === 'kantin') && p.tglMulaiLaju) tglMulaiLajuSantri[pin] = p.tglMulaiLaju;
        else if (stAsr !== 'laju' && stAsr !== 'kantin') delete tglMulaiLajuSantri[pin];
      }
      if (typeof cutiSantri !== 'undefined') {
        if (st === 'cuti') {
          const existingNode = (cutiSantri[pin] && typeof cutiSantri[pin] === 'object') ? { ...cutiSantri[pin] } : {};
          cutiSantri[pin] = { ...existingNode, mulai: p.cutiMulai || '', selesai: p.cutiSelesai || '', alasan: p.alasanCuti || '', scope: 'both' };
        } else if (wasLegacyCuti && cutiSantri[pin] && typeof cutiSantri[pin] === 'object') {
          const cleaned = { ...cutiSantri[pin] };
          delete cleaned.mulai;
          delete cleaned.selesai;
          delete cleaned.alasan;
          delete cleaned.scope;
          if (Object.keys(cleaned).length > 0) cutiSantri[pin] = cleaned;
          else delete cutiSantri[pin];
        }
      }
      try {
        if (typeof statusSantriAsrama !== 'undefined') localStorage.setItem('ppnu_cached_statusAsrama', JSON.stringify(statusSantriAsrama));
        if (typeof statusSantriMDNU !== 'undefined') localStorage.setItem('ppnu_cached_statusMDNU', JSON.stringify(statusSantriMDNU));
        if (typeof cutiSantri !== 'undefined') localStorage.setItem('ppnu_cached_cutiSantri', JSON.stringify(cutiSantri));
      } catch (e) {}
      if (typeof renderSantriIndukList === 'function') renderSantriIndukList();
      if (typeof renderAsramaSpreadsheet === 'function') renderAsramaSpreadsheet();
      if (typeof renderMDNUSpreadsheet === 'function') renderMDNUSpreadsheet();
      successMsg = `Status ${pin} diperbarui menjadi ${st.toUpperCase()}.`;
    } else if (proposal.type === 'bulk_fill_if_present') {
      if (!p.dateISO || p.dateISO <= frozenDate) throw new Error(`Tanggal <= ${frozenDate} terkunci (Gembok Arsip).`);
      const plan = computeBulkFillIfPresentPlan(p);
      if (!plan.changes.length) {
        throw new Error('Tidak ada sel kosong/Alpha yang memenuhi syarat pada tanggal ini (belum ada santri dengan >=1 hadir, atau semua sesi sudah terisi H/I/K).');
      }
      updates[`${root}/meta/lastUpdated`] = new Date().toISOString();
      let touchedAsrama = false;
      let touchedMdnu = false;
      plan.changes.forEach((ch) => {
        const matName = ch.category === 'asrama' ? 'asramaMatrix' : 'mdnuMatrix';
        const detailKey = `${ch.pin}__${plan.dateISO}__${ch.sessionKey}__${ch.category}`;
        updates[`${root}/${matName}/${ch.pin}/${plan.dateISO}/${ch.sessionKey}`] = ch.toStatus;
        updates[`${root}/manualCellOverrides/${detailKey}`] = ch.toStatus;
        if (ch.category === 'asrama') touchedAsrama = true;
        else touchedMdnu = true;
      });
      await ref.update(updates);
      plan.changes.forEach((ch) => {
        const targetMat = ch.category === 'asrama'
          ? (typeof asramaMatrixData !== 'undefined' ? asramaMatrixData : null)
          : (typeof mdnuMatrixData !== 'undefined' ? mdnuMatrixData : null);
        if (targetMat) {
          if (!targetMat[ch.pin]) targetMat[ch.pin] = {};
          if (!targetMat[ch.pin][plan.dateISO]) targetMat[ch.pin][plan.dateISO] = {};
          targetMat[ch.pin][plan.dateISO][ch.sessionKey] = ch.toStatus;
        }
        if (typeof manualCellOverrides !== 'undefined') {
          manualCellOverrides[`${ch.pin}__${plan.dateISO}__${ch.sessionKey}__${ch.category}`] = ch.toStatus;
        }
      });
      if (touchedAsrama && typeof renderAsramaSpreadsheet === 'function') renderAsramaSpreadsheet();
      if (touchedMdnu && typeof renderMDNUSpreadsheet === 'function') renderMDNUSpreadsheet();
      successMsg = `Berhasil mengisi ${plan.changes.length} sel (${plan.affectedSantri.length} santri) pada ${p.dateISO} menjadi ${plan.targetStatus}.`;
    } else {
      throw new Error('Jenis aksi tidak dikenali.');
    }

    item.proposalState = 'done';
    item.proposalResultMsg = successMsg;
  } catch (err) {
    item.proposalState = 'error';
    item.proposalResultMsg = (err && err.message) ? err.message : 'Gagal menyimpan perubahan.';
  }

  if (typeof renderAiChatMessages === 'function') renderAiChatMessages();
}
