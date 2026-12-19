/**
 * ustadz-rekap-jadwal.js - Rekap Bulanan Asatidz & Kelola Jadwal (Mode Piket)
 */
function switchRekapSubTab(sub) {
  activeRekapSubTab = sub;
  const isBulanan = (sub === 'bulanan');
  document.getElementById('viewRekapBulanan').classList.toggle('hidden', !isBulanan);
  document.getElementById('viewKelolaJadwal').classList.toggle('hidden', isBulanan);
  document.getElementById('btnSubRekapBulanan').className = isBulanan
    ? 'min-h-[40px] flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-extrabold bg-slate-900 text-white transition'
    : 'min-h-[40px] flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition';
  document.getElementById('btnSubKelolaJadwal').className = !isBulanan
    ? 'min-h-[40px] flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-extrabold bg-slate-900 text-white transition'
    : 'min-h-[40px] flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition';
  renderCurrentRekapView();
}

function renderCurrentRekapView() {
  if (!isPiketModeUnlocked) return;
  if (activeRekapSubTab === 'bulanan') renderRekapBulanan();
  else renderKelolaJadwal();
}

function populateRekapMonthOptions() {
  const sel = document.getElementById('selectRekapAsatidzMonth');
  if (!sel) return;
  const cur = sel.value || 'all';
  const todayMonth = PPNURules.getWIBTime().dateISO.slice(0, 7);
  const months = new Set([todayMonth]);
  Object.keys(asatidzMatrixData || {}).forEach(d => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) months.add(d.slice(0, 7));
  });
  const namaBulan = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const sorted = Array.from(months).sort().reverse();
  let html = '<option value="all">Semua Bulan Tercatat</option>';
  sorted.forEach(ym => {
    const [y, m] = ym.split('-');
    html += `<option value="${ym}">${namaBulan[Number(m)] || m} ${y}</option>`;
  });
  sel.innerHTML = html;
  sel.value = (cur === 'all' || months.has(cur)) ? cur : 'all';
}

function renderRekapBulanan() {
  if (!window.PPNUAsatidzSchedule || !isPiketModeUnlocked) return;
  populateRekapMonthOptions();

  const monthFilter = document.getElementById('selectRekapAsatidzMonth')?.value || 'all';
  const kelompokFilter = document.getElementById('selectRekapAsatidzKelompok')?.value || 'all';
  const q = (document.getElementById('inputRekapAsatidzSearch')?.value || '').toLowerCase().trim();

  const recap = PPNUAsatidzSchedule.computeMonthlyRecap({
    monthFilter,
    kelompokFilter,
    asatidzMatrix: asatidzMatrixData,
    mergedSchedule: getEffectiveSchedule(),
    masterTeachers: getEffectiveTeachers(),
  });

  const filteredRows = q
    ? recap.rows.filter(r => r.nama.toLowerCase().includes(q))
    : recap.rows;
  window._lastAsatidzRecapRows = filteredRows;

  const sumBar = document.getElementById('rekapAsatidzSummaryBar');
  if (sumBar) {
    sumBar.innerHTML = `
      <div class="p-3 rounded-2xl bg-white border border-slate-200"><div class="text-[10px] font-bold uppercase text-slate-500">Total Mengajar</div><div class="text-lg font-extrabold font-mono text-slate-900">${recap.totals.totalMengajar}</div></div>
      <div class="p-3 rounded-2xl bg-emerald-50 border border-emerald-200"><div class="text-[10px] font-bold uppercase text-emerald-700">Jadi Badal</div><div class="text-lg font-extrabold font-mono text-emerald-900">${recap.totals.sebagaiBadal}</div></div>
      <div class="p-3 rounded-2xl bg-amber-50 border border-amber-200"><div class="text-[10px] font-bold uppercase text-amber-800">Badal / Izin</div><div class="text-lg font-extrabold font-mono text-amber-900">${recap.totals.digantikan + recap.totals.izin}</div></div>
      <div class="p-3 rounded-2xl bg-rose-50 border border-rose-200"><div class="text-[10px] font-bold uppercase text-rose-700">Kosong (K)</div><div class="text-lg font-extrabold font-mono text-rose-900">${recap.totals.kosong}</div></div>
    `;
  }

  const container = document.getElementById('rekapAsatidzListContainer');
  if (!container) return;

  if (filteredRows.length === 0) {
    container.innerHTML = `<div class="col-span-full bg-white rounded-2xl p-6 text-center text-xs text-slate-400 border border-slate-200">Tidak ada data ustadz yang cocok.</div>`;
    return;
  }

  container.innerHTML = filteredRows.map(r => `
    <div class="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm space-y-2.5">
      <div class="flex items-start justify-between gap-2">
        <h4 class="text-xs sm:text-sm font-extrabold text-slate-900 leading-snug">${escapeHtml(r.nama)}</h4>
        <span class="px-2.5 py-0.5 rounded-full bg-emerald-800 text-white text-[10.5px] font-mono font-bold shrink-0">Total: ${r.totalMengajar}x</span>
      </div>
      <div class="grid grid-cols-4 gap-1.5 text-center text-[10px]">
        <div class="p-1.5 rounded-lg bg-slate-50 border border-slate-200"><div class="text-slate-500">Pagi</div><div class="font-mono font-bold text-slate-900 text-xs">${r.hadirPagi}</div></div>
        <div class="p-1.5 rounded-lg bg-slate-50 border border-slate-200"><div class="text-slate-500">Reguler</div><div class="font-mono font-bold text-slate-900 text-xs">${r.hadirReguler}</div></div>
        <div class="p-1.5 rounded-lg bg-slate-50 border border-slate-200"><div class="text-slate-500">Sorogan</div><div class="font-mono font-bold text-slate-900 text-xs">${r.hadirSorogan}</div></div>
        <div class="p-1.5 rounded-lg bg-amber-50 border border-amber-200"><div class="text-amber-800">Badal</div><div class="font-mono font-bold text-amber-900 text-xs">${r.sebagaiBadal}</div></div>
      </div>
      <div class="flex items-center justify-between text-[10.5px] font-mono text-slate-500 pt-0.5 border-t border-slate-100">
        <span>Badal/Izin: <b class="text-amber-800">${r.digantikan + r.izin}</b> <span class="text-[9.5px] text-slate-400">(Ganti:${r.digantikan}, I:${r.izin})</span></span>
        <span>Kosong: <b class="text-rose-700">${r.kosong}</b></span>
      </div>
    </div>
  `).join('');
}

function exportRekapAsatidzExcel() {
  const rows = window._lastAsatidzRecapRows || [];
  if (rows.length === 0 || typeof XLSX === 'undefined') {
    tampilkanToast('Tidak ada data untuk diexport atau SheetJS belum termuat.');
    return;
  }
  const monthFilter = document.getElementById('selectRekapAsatidzMonth')?.value || 'all';
  const data = rows.map((r, i) => ({
    No: i + 1,
    'Nama Ustadz/Ustadzah': r.nama,
    'Hadir Pagi': r.hadirPagi,
    'Hadir Reguler': r.hadirReguler,
    'Hadir Sorogan': r.hadirSorogan,
    'Sebagai Badal': r.sebagaiBadal,
    'Total Mengajar': r.totalMengajar,
    'Digantikan Badal': r.digantikan,
    Izin: r.izin,
    Kosong: r.kosong,
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap Asatidz');
  XLSX.writeFile(wb, `Rekap_Asatidz_PPNU_${monthFilter}.xlsx`);
  tampilkanToast('📥 File Excel Rekap Asatidz berhasil diunduh!');
}

function copyRekapAsatidzWa() {
  const rows = (window._lastAsatidzRecapRows || []).filter(r => r.totalMengajar > 0 || r.izin > 0 || r.kosong > 0 || r.digantikan > 0);
  if (rows.length === 0) {
    tampilkanToast('Belum ada catatan absensi asatidz pada periode ini.');
    return;
  }
  const monthFilter = document.getElementById('selectRekapAsatidzMonth')?.value || 'all';
  const lines = [`*REKAP MENGAJAR ASATIDZ (${monthFilter})*`, ''];
  rows.forEach((r, idx) => {
    lines.push(`${idx + 1}. ${r.nama} — Total *${r.totalMengajar}x* (Pagi:${r.hadirPagi}, Reg:${r.hadirReguler}, Sor:${r.hadirSorogan}, Badal:${r.sebagaiBadal} | Ganti:${r.digantikan}, I:${r.izin}, K:${r.kosong})`);
  });
  copyTextWithFallback(lines.join('\n'), '📋 Rekap bulanan disalin ke clipboard!');
}

function renderKelolaJadwal() {
  if (!window.PPNUAsatidzSchedule || !isPiketModeUnlocked) return;
  const dayKey = document.getElementById('selectJadwalDay')?.value || 'SENIN';
  const sesiFilter = document.getElementById('selectJadwalSesiFilter')?.value || 'all';

  const customPills = document.getElementById('customMasterTeachersPills');
  if (customPills) {
    const entries = Object.entries(cloudAsatidzTeachers || {});
    customPills.innerHTML = entries.map(([k, val]) => {
      const nama = typeof val === 'object' && val ? val.nama : val;
      return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10.5px] font-semibold text-slate-700">${escapeHtml(nama)} <button type="button" onclick="hapusMasterUstadz('${escapeJs(k)}')" class="text-rose-600 font-bold ml-0.5">&times;</button></span>`;
    }).join('');
  }

  const slots = getEffectiveSchedule()
    .filter(s => s.day === dayKey && (sesiFilter === 'all' || s.sesi === sesiFilter))
    .sort((a, b) => {
      const oa = (PPNUAsatidzSchedule.ASATIDZ_SESSIONS[a.sesi] || {}).order || 99;
      const ob = (PPNUAsatidzSchedule.ASATIDZ_SESSIONS[b.sesi] || {}).order || 99;
      return oa - ob;
    });

  const container = document.getElementById('jadwalListContainer');
  if (!container) return;
  if (slots.length === 0) {
    container.innerHTML = `<div class="col-span-full bg-white rounded-2xl p-6 text-center text-xs text-slate-400 border border-slate-200">Belum ada jadwal aktif untuk hari &amp; sesi ini.</div>`;
    return;
  }

  container.innerHTML = slots.map(sl => {
    const sLbl = (PPNUAsatidzSchedule.ASATIDZ_SESSIONS[sl.sesi] || {}).short || sl.sesi;
    const sIdJs = escapeJs(sl.id);
    return `
      <div class="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm space-y-2 flex flex-col justify-between">
        <div class="space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5">
              <span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-900 text-white">${escapeHtml(sLbl)}</span>
              <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${sl.kelompok === 'Putri' ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'}">${escapeHtml(sl.kelompok)}</span>
            </div>
            <span class="text-[10px] font-mono text-slate-400">${escapeHtml(sl.kelasCode)}</span>
          </div>
          <div class="text-xs font-extrabold text-slate-900">${escapeHtml(sl.kelasLabel)} &bull; <span class="text-emerald-800">${escapeHtml(sl.mapel)}</span></div>
          <div class="text-[11px] text-slate-600 leading-relaxed">${sl.teachers.map(t => escapeHtml(t)).join('<br>')}</div>
          ${sl.defaultBadal ? `<div class="text-[10px] text-amber-800 font-semibold">Badal default: ${escapeHtml(sl.defaultBadal)}</div>` : ''}
        </div>
        <div class="pt-1.5 border-t border-slate-100 flex items-center gap-2">
          <button type="button" onclick="openModalEditJadwal('${sIdJs}')" class="min-h-[36px] flex-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold">✏️ Edit</button>
          <button type="button" onclick="hapusSlotJadwal('${sIdJs}')" class="min-h-[36px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold">🗑️ Hapus</button>
        </div>
      </div>
    `;
  }).join('');
}

function openModalEditJadwal(slotId = null) {
  const existing = slotId ? getEffectiveSchedule().find(s => s.id === slotId) : null;
  document.getElementById('editJadwalId').value = existing ? existing.id : '';
  document.getElementById('modalJadwalTitle').innerText = existing ? `Edit Jadwal (${existing.kelasLabel})` : 'Tambah Slot Jadwal Baru';
  document.getElementById('editJadwalDay').value = existing ? existing.day : (document.getElementById('selectJadwalDay')?.value || 'SENIN');
  document.getElementById('editJadwalSesi').value = existing ? existing.sesi : 'pagi';
  document.getElementById('editJadwalKelompok').value = existing ? existing.kelompok : 'Putra';
  document.getElementById('editJadwalKelasCode').value = existing ? existing.kelasCode : '';
  document.getElementById('editJadwalTipe').value = existing ? existing.tipe : 'regular';
  document.getElementById('editJadwalKelasLabel').value = existing ? existing.kelasLabel : '';
  document.getElementById('editJadwalMapel').value = existing ? existing.mapel : '';
  document.getElementById('editJadwalTeachers').value = existing ? (existing.teachers || []).join('\n') : '';
  document.getElementById('editJadwalDefaultBadal').value = existing ? (existing.defaultBadal || '') : '';
  document.getElementById('modalEditJadwal').classList.remove('hidden');
}

function closeModalEditJadwal() {
  const m = document.getElementById('modalEditJadwal');
  if (m) m.classList.add('hidden');
}

function simpanSlotJadwal(e) {
  if (e) e.preventDefault();
  if (!db || !isPiketModeUnlocked) return;

  const editId = (document.getElementById('editJadwalId').value || '').trim();
  const day = document.getElementById('editJadwalDay').value;
  const sesi = document.getElementById('editJadwalSesi').value;
  const kelompok = document.getElementById('editJadwalKelompok').value;
  const kelasCode = (document.getElementById('editJadwalKelasCode').value || '').toUpperCase().trim() || 'OTHER';
  const tipe = document.getElementById('editJadwalTipe').value || 'regular';
  const kelasLabel = (document.getElementById('editJadwalKelasLabel').value || '').trim();
  const mapel = (document.getElementById('editJadwalMapel').value || '').trim();
  const teachers = String(document.getElementById('editJadwalTeachers').value || '').split(/[\n,;]+/).map(t => t.trim()).filter(Boolean);
  const defaultBadal = (document.getElementById('editJadwalDefaultBadal').value || '').trim();

  if (teachers.length === 0) {
    tampilkanToast('Masukkan minimal 1 nama ustadz pengampu.');
    return;
  }

  const slotId = editId || `${day}_${sesi}_${kelasCode}_${Date.now().toString(36)}`;
  const payload = { id: slotId, day, sesi, kelompok, kelasCode, kelasLabel, tipe, mapel, teachers, defaultBadal, active: true };

  const root = PPNUConfig.ROOT_PATH;
  const updates = {};
  updates[`${root}/asatidzSchedule/${slotId}`] = payload;

  db.ref().update(updates)
    .then(() => {
      cloudAsatidzSchedule[slotId] = payload;
      try { localStorage.setItem('ppnu_cached_asatidzSchedule', JSON.stringify(cloudAsatidzSchedule)); } catch (err) {}
      closeModalEditJadwal();
      refreshAsatidzViews();
      tampilkanToast('✅ Slot jadwal asatidz tersimpan!');
    })
    .catch(err => {
      console.error('Gagal simpan jadwal:', err);
      tampilkanToast('❌ Gagal menyimpan jadwal ke Cloud');
    });
}

function hapusSlotJadwal(slotId) {
  if (!db || !isPiketModeUnlocked) return;
  if (!confirm('Hapus slot jadwal mengajar ini dari daftar?')) return;
  const root = PPNUConfig.ROOT_PATH;
  const updates = {};
  updates[`${root}/asatidzSchedule/${slotId}`] = { deleted: true, active: false };
  db.ref().update(updates)
    .then(() => {
      cloudAsatidzSchedule[slotId] = { deleted: true, active: false };
      refreshAsatidzViews();
      tampilkanToast('🗑️ Slot jadwal dihapus.');
    })
    .catch(err => tampilkanToast('❌ Gagal menghapus jadwal'));
}

function tambahMasterUstadz() {
  if (!db || !isPiketModeUnlocked) return;
  const inp = document.getElementById('inputMasterTeacherNew');
  const nama = (inp ? inp.value : '').trim();
  if (!nama) return;
  const key = `t_${Date.now().toString(36)}`;
  const root = PPNUConfig.ROOT_PATH;
  const updates = {};
  updates[`${root}/asatidzMasterTeachers/${key}`] = { nama };
  db.ref().update(updates)
    .then(() => {
      cloudAsatidzTeachers[key] = { nama };
      if (inp) inp.value = '';
      renderKelolaJadwal();
      tampilkanToast(`✅ ${nama} ditambahkan ke daftar badal.`);
    })
    .catch(err => {
      console.error('Gagal tambah master ustadz:', err);
      tampilkanToast('❌ Gagal menambah nama ustadz ke Cloud.');
    });
}

function hapusMasterUstadz(key) {
  if (!db || !isPiketModeUnlocked) return;
  const root = PPNUConfig.ROOT_PATH;
  const updates = {};
  updates[`${root}/asatidzMasterTeachers/${key}`] = null;
  db.ref().update(updates)
    .then(() => {
      delete cloudAsatidzTeachers[key];
      renderKelolaJadwal();
      tampilkanToast('🗑️ Nama ustadz dihapus dari daftar badal.');
    })
    .catch(err => {
      console.error('Gagal hapus master ustadz:', err);
      tampilkanToast('❌ Gagal menghapus nama ustadz dari Cloud.');
    });
}
