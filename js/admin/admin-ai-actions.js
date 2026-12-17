/**
 * admin-ai-actions.js - Kartu Konfirmasi ACC 1-Klik & Eksekutor Atomic Staf AI Admin
 */

const AI_ACTION_LABELS = {
  add_holiday: 'Tambah Hari Libur',
  remove_holiday: 'Hapus Hari Libur',
  add_izin: 'Catat Surat Izin',
  edit_cell: 'Koreksi Sel Absen',
  update_santri_status: 'Ubah Status Santri',
};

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

  return `
    <div class="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
      <div class="flex items-center justify-between gap-2">
        <span class="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[10px] font-extrabold text-amber-900 uppercase tracking-wide">${escapeHtml(title)}</span>
        <span class="text-[10px] font-semibold text-slate-500">Perlu ACC Mandor</span>
      </div>
      <div class="space-y-1 bg-white border border-slate-200/80 rounded-lg p-2.5">${rowsHtml}</div>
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
      dates.forEach((dISO) => {
        const payload = { desc: p.desc, scope, sessions: [...sessions], updatedAt: Date.now() };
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
      const isExemptAsrama = stAsr === 'laju' || stAsr === 'kantin';
      const built = PPNUStorageAdapter.buildIzinSessionKeys({
        pin,
        startDateISO: p.tglMulai,
        endDateISO: p.tglSelesai || p.tglMulai,
        modeSesi: p.modeSesi || 'all',
        isExemptAsrama,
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
      const sessionKey = String(p.sessionKey || '').trim();
      const newStatus = String(p.status || '').toUpperCase().trim();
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
        }
      }
      if (typeof manualCellOverrides !== 'undefined') {
        if (newStatus === '-') delete manualCellOverrides[detailKey];
        else manualCellOverrides[detailKey] = newStatus;
      }
      if (category === 'asrama' && typeof renderAsramaSpreadsheet === 'function') renderAsramaSpreadsheet();
      if (category === 'mdnu' && typeof renderMDNUSpreadsheet === 'function') renderMDNUSpreadsheet();
      successMsg = `Sel ${pin} (${dateISO} ${sessionKey}) diubah ke "${newStatus}".`;
    } else if (proposal.type === 'update_santri_status') {
      const pin = String(p.pin || '').toUpperCase().trim();
      const st = String(p.status || '').toLowerCase().trim();
      if (!pin) throw new Error('PIN santri tidak valid.');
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
        updates[`${root}/cutiSantri/${pin}`] = { mulai: p.cutiMulai || '', selesai: p.cutiSelesai || '', alasan: p.alasanCuti || '' };
      } else {
        updates[`${root}/cutiSantri/${pin}`] = null;
      }
      await ref.update(updates);
      if (typeof statusSantriAsrama !== 'undefined') statusSantriAsrama[pin] = stAsr;
      if (typeof statusSantriMDNU !== 'undefined') statusSantriMDNU[pin] = stMdn;
      if (typeof renderSantriIndukList === 'function') renderSantriIndukList();
      if (typeof renderAsramaSpreadsheet === 'function') renderAsramaSpreadsheet();
      if (typeof renderMDNUSpreadsheet === 'function') renderMDNUSpreadsheet();
      successMsg = `Status ${pin} diperbarui menjadi ${st.toUpperCase()}.`;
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
