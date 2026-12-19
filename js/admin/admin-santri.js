/**
 * admin-santri.js - Kelola Data & Status Santri Induk
 */
function renderSantriIndukList() {
  const tbody = document.getElementById('tbodySantriInduk');
  if (!tbody) return;

  let list = getSantriMasterList();
  const search = (document.getElementById('inputSearchSantriInduk')?.value || '').toLowerCase().trim();

  // Counts
  let cAll = list.length, cMukim = 0, cLaju = 0, cPutri = 0, cKantin = 0, cCuti = 0, cBoyong = 0;
  list.forEach(s => {
    const pin = s.pin;
    const isPutriPin = Boolean(window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass(pin));
    const stAsr = (pin && statusSantriAsrama[pin]) || s.status;
    const stMdn = (pin && statusSantriMDNU[pin]) || '';
    const isBoyong = (stAsr === 'boyong' || stMdn === 'boyong' || s.status === 'boyong');
    const isCuti = !isBoyong && (stAsr === 'cuti' || stMdn === 'cuti');
    const isKantin = !isPutriPin && (s.status === 'kantin' || s.kamar === 'Kantin' || stAsr === 'kantin');
    const isLaju = !isPutriPin && (stAsr === 'laju' || s.status === 'laju');

    if (isBoyong) cBoyong++;
    else if (isCuti) cCuti++;
    else if (isPutriPin) cPutri++;
    else if (isKantin) cKantin++;
    else if (isLaju) cLaju++;
    else cMukim++;
  });

  document.getElementById('badgeTotalSantri').textContent = cAll;
  document.getElementById('countFsAll').textContent = cAll;
  document.getElementById('countFsMukim').textContent = cMukim;
  document.getElementById('countFsLaju').textContent = cLaju;
  const elCountPutri = document.getElementById('countFsPutri');
  if (elCountPutri) elCountPutri.textContent = cPutri;
  document.getElementById('countFsKantin').textContent = cKantin;
  const elCountCuti = document.getElementById('countFsCuti');
  if (elCountCuti) elCountCuti.textContent = cCuti;
  document.getElementById('countFsBoyong').textContent = cBoyong;

  // Filter by active tab & search
  let filtered = list.filter(s => {
    const pin = s.pin;
    const isPutriPin = Boolean(window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass(pin));
    const stAsr = (pin && statusSantriAsrama[pin]) || s.status;
    const stMdn = (pin && statusSantriMDNU[pin]) || '';
    const isBoyong = (stAsr === 'boyong' || stMdn === 'boyong' || s.status === 'boyong');
    const isCuti = !isBoyong && (stAsr === 'cuti' || stMdn === 'cuti');
    const isKantin = !isPutriPin && (s.status === 'kantin' || s.kamar === 'Kantin' || stAsr === 'kantin');
    const isLaju = !isPutriPin && (stAsr === 'laju' || s.status === 'laju');
    const isMukim = (!isPutriPin && !isBoyong && !isCuti && !isKantin && !isLaju);

    if (filterSantriIndukActive === 'mukim' && !isMukim) return false;
    if (filterSantriIndukActive === 'laju' && !isLaju) return false;
    if (filterSantriIndukActive === 'putri' && !isPutriPin) return false;
    if (filterSantriIndukActive === 'kantin' && !isKantin) return false;
    if (filterSantriIndukActive === 'cuti' && !isCuti) return false;
    if (filterSantriIndukActive === 'boyong' && !isBoyong) return false;

    if (search) {
      const matchName = (s.name || s.nama || '').toLowerCase().includes(search);
      const matchPin = (s.pin || '').toLowerCase().includes(search);
      const matchKelas = (s.kelas || '').toLowerCase().includes(search);
      const matchKamar = (s.kamar || '').toLowerCase().includes(search);
      if (!matchName && !matchPin && !matchKelas && !matchKamar) return false;
    }

    return true;
  });

  let html = '';
  let cardsHtml = '';
  filtered.forEach((s, idx) => {
    const pin = s.pin;
    const stAsr = (pin && statusSantriAsrama[pin]) || s.status || 'mukim';
    const stMdn = (pin && statusSantriMDNU[pin]) || (s.status === 'boyong' ? 'boyong' : 'aktif');
    const isBoyong = (stAsr === 'boyong' || stMdn === 'boyong' || s.status === 'boyong');
    const isCutiAsr = !isBoyong && (stAsr === 'cuti');
    const isCutiMdn = !isBoyong && (stMdn === 'cuti');
    const isCutiAny = isCutiAsr || isCutiMdn;
    const isKantin = (s.status === 'kantin' || s.kamar === 'Kantin' || stAsr === 'kantin');
    const isLaju = (stAsr === 'laju' || s.status === 'laju');
    const cutiInfo = (pin && cutiSantri && cutiSantri[pin]) || {};
    
    let tglInfo = '-';
    if (isBoyong && s.tglBoyong) {
      tglInfo = `Boyong: ${s.tglBoyong}`;
    } else if (isCutiAny) {
      const mulai = cutiInfo.mulai || 'Sekarang';
      const selesai = cutiInfo.selesai || 'Seterusnya';
      tglInfo = `Cuti: ${mulai} s.d ${selesai}`;
      if (cutiInfo.alasan) tglInfo += ` (${cutiInfo.alasan})`;
    } else if (isLaju && (tglMulaiLajuSantri[pin] || s.tglMulaiLaju)) {
      tglInfo = tglMulaiLajuSantri[pin] || s.tglMulaiLaju;
    }

    const sName = s.name || s.nama || s.pin || '-';
    const sKelas = s.kelas || '-';
    const sKamar = s.kamar || '-';

    const isPutriPin = Boolean(window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass(pin));
    let badgeAsr = `<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-[10px]">Mukim</span>`;
    if (isPutriPin) badgeAsr = `<span class="px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200 font-bold text-[10px]">Putri (MDNU)</span>`;
    else if (isBoyong) badgeAsr = `<span class="px-2 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200 font-bold text-[10px]">Boyong</span>`;
    else if (isCutiAsr) badgeAsr = `<span class="px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-300 font-bold text-[10px]">Cuti</span>`;
    else if (isKantin) badgeAsr = `<span class="px-2 py-0.5 rounded-full bg-purple-50 text-purple-800 border border-purple-200 font-bold text-[10px]">Kantin</span>`;
    else if (isLaju) badgeAsr = `<span class="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-bold text-[10px]">Laju</span>`;

    let badgeMdn = `<span class="px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 font-bold text-[10px]">Aktif</span>`;
    if (isBoyong) badgeMdn = `<span class="px-2 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200 font-bold text-[10px]">Boyong</span>`;
    else if (isCutiMdn) badgeMdn = `<span class="px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-300 font-bold text-[10px]">Cuti</span>`;

    html += `<tr class="hover:bg-slate-50 transition">
      <td class="py-2.5 px-3 font-mono text-slate-500 text-center">${idx + 1}</td>
      <td class="py-2.5 px-3 font-mono font-bold text-slate-900">${s.pin}</td>
      <td class="py-2.5 px-3 font-semibold text-slate-900">${sName}</td>
      <td class="py-2.5 px-3 font-mono font-bold text-slate-600">${sKamar}</td>
      <td class="py-2.5 px-3 font-mono font-bold text-slate-600">${sKelas}</td>
      <td class="py-2.5 px-3">${badgeAsr}</td>
      <td class="py-2.5 px-3">${badgeMdn}</td>
      <td class="py-2.5 px-3 font-mono text-[11px] text-slate-600">${tglInfo}</td>
      <td class="py-2.5 px-3 text-center">
        <button type="button" onclick="openModalEditSantri('${s.pin}')" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] transition">
          Edit
        </button>
      </td>
    </tr>`;

    cardsHtml += `<div class="p-3 rounded-2xl border border-slate-200 bg-white shadow-2xs space-y-2">
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">${s.pin}</span>
            <span class="text-[11px] font-mono font-bold text-slate-500">${sKelas} • Kamar ${sKamar}</span>
          </div>
          <div class="text-sm font-extrabold text-slate-900 mt-1 leading-snug">${sName}</div>
        </div>
        <button type="button" onclick="openModalEditSantri('${s.pin}')" class="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shrink-0 active:scale-95 transition">
          Edit
        </button>
      </div>
      <div class="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 text-[11px]">
        <span class="text-slate-400 font-semibold">Asrama:</span>${badgeAsr}
        <span class="text-slate-400 font-semibold ml-1">MDNU:</span>${badgeMdn}
        ${tglInfo !== '-' ? `<span class="w-full text-[11px] font-mono text-slate-600 mt-0.5">${tglInfo}</span>` : ''}
      </div>
    </div>`;
  });

  if (filtered.length === 0) {
    html = `<tr><td colspan="9" class="p-6 text-center text-slate-400 text-xs">Tidak ada data santri yang cocok.</td></tr>`;
    cardsHtml = `<div class="p-6 text-center text-slate-400 text-xs bg-slate-50 rounded-2xl border border-slate-200">Tidak ada data santri yang cocok.</div>`;
  }

  tbody.innerHTML = html;
  const mobContainer = document.getElementById('mobileSantriIndukCards');
  if (mobContainer) mobContainer.innerHTML = cardsHtml;
}

function setFilterSantriInduk(key) {
  filterSantriIndukActive = key;
  const keys = ['all', 'mukim', 'laju', 'putri', 'kantin', 'cuti', 'boyong'];
  keys.forEach(k => {
    const btn = document.getElementById('btnFs' + k.charAt(0).toUpperCase() + k.slice(1));
    if (!btn) return;
    if (k === key) {
      btn.className = "min-h-[40px] px-3 py-1.5 rounded-xl font-bold bg-slate-900 text-white shadow-2xs shrink-0";
    } else {
      btn.className = "min-h-[40px] px-3 py-1.5 rounded-xl font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200 shrink-0";
    }
  });
  renderSantriIndukList();
}

function openModalEditSantri(pin) {
  const santri = getSantriMasterList().find(s => s.pin === pin);
  const name = santri ? (santri.name || santri.nama || pin) : pin;
  const stAsr = (statusSantriAsrama && statusSantriAsrama[pin]) || santri?.status || 'mukim';
  const stMdn = (statusSantriMDNU && statusSantriMDNU[pin]) || 'aktif';
  const tglLaju = (tglMulaiLajuSantri && tglMulaiLajuSantri[pin]) || '';
  const cutiInfo = (cutiSantri && cutiSantri[pin]) || {};

  document.getElementById('editSantriPinHidden').value = pin;
  document.getElementById('editSantriPin').textContent = `PIN: ${pin}`;
  document.getElementById('editSantriNama').textContent = name;
  document.getElementById('editStatusAsrama').value = stAsr;
  document.getElementById('editStatusMDNU').value = stMdn;
  document.getElementById('editTglMulaiLaju').value = (tglLaju && tglLaju !== '-') ? tglLaju : '';
  document.getElementById('editTglMulaiCuti').value = cutiInfo.mulai || '';
  document.getElementById('editTglSelesaiCuti').value = cutiInfo.selesai || '';
  document.getElementById('editAlasanCuti').value = cutiInfo.alasan || '';

  toggleStatusFieldsVisibility(true);

  const modal = document.getElementById('modalEditSantri');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function closeModalEditSantri() {
  const modal = document.getElementById('modalEditSantri');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

function toggleStatusFieldsVisibility(isOpening = false) {
  const stAsr = document.getElementById('editStatusAsrama').value;
  const stMdn = document.getElementById('editStatusMDNU').value;
  const rowLaju = document.getElementById('rowTglMulaiLaju');
  if (stAsr === 'laju' || stAsr === 'kantin') {
    rowLaju.classList.remove('hidden');
  } else {
    rowLaju.classList.add('hidden');
  }

  const rowCuti = document.getElementById('rowJadwalCuti');
  if (stAsr === 'cuti' || stMdn === 'cuti') {
    rowCuti.classList.remove('hidden');
    const elMulaiCuti = document.getElementById('editTglMulaiCuti');
    if (!isOpening && elMulaiCuti && !elMulaiCuti.value) {
      const todayWib = (window.PPNURules && window.PPNURules.getWIBTime)
        ? window.PPNURules.getWIBTime().dateISO
        : new Date().toISOString().slice(0, 10);
      elMulaiCuti.value = todayWib;
    }
  } else {
    rowCuti.classList.add('hidden');
  }
}

async function handleSimpanStatusSantri(e) {
  e.preventDefault();
  const pin = document.getElementById('editSantriPinHidden').value;
  const stAsr = document.getElementById('editStatusAsrama').value;
  const stMdn = document.getElementById('editStatusMDNU').value;
  const tglLaju = document.getElementById('editTglMulaiLaju').value;
  const tglMulaiCuti = document.getElementById('editTglMulaiCuti').value.trim();
  const tglSelesaiCuti = document.getElementById('editTglSelesaiCuti').value.trim();
  const alasanCuti = document.getElementById('editAlasanCuti').value.trim();

  const isCuti = (stAsr === 'cuti' || stMdn === 'cuti');
  if (isCuti && tglMulaiCuti && tglSelesaiCuti && tglSelesaiCuti < tglMulaiCuti) {
    alert("Tanggal selesai cuti tidak boleh lebih awal dari tanggal mulai cuti.");
    return;
  }

  try {
    const root = getDbRoot();
    const updates = {};
    updates[`${root}/statusSantriAsrama/${pin}`] = stAsr;
    updates[`${root}/statusSantriMDNU/${pin}`] = stMdn;
    if ((stAsr === 'laju' || stAsr === 'kantin') && tglLaju) {
      updates[`${root}/tglMulaiLajuSantri/${pin}`] = tglLaju;
    } else if (stAsr !== 'laju' && stAsr !== 'kantin') {
      updates[`${root}/tglMulaiLajuSantri/${pin}`] = null;
    }

    if (isCuti) {
      updates[`${root}/cutiSantri/${pin}`] = {
        mulai: tglMulaiCuti || '',
        selesai: tglSelesaiCuti || '',
        alasan: alasanCuti || ''
      };
    } else {
      updates[`${root}/cutiSantri/${pin}`] = null;
    }

    if (db) {
      await db.ref().update(updates);
    } else if (adminFirebaseApp) {
      await adminFirebaseApp.database().ref().update(updates);
    }

    statusSantriAsrama[pin] = stAsr;
    statusSantriMDNU[pin] = stMdn;
    if ((stAsr === 'laju' || stAsr === 'kantin') && tglLaju) tglMulaiLajuSantri[pin] = tglLaju;
    else delete tglMulaiLajuSantri[pin];

    if (isCuti) {
      cutiSantri[pin] = {
        mulai: tglMulaiCuti || '',
        selesai: tglSelesaiCuti || '',
        alasan: alasanCuti || ''
      };
    } else {
      delete cutiSantri[pin];
    }

    try {
      localStorage.setItem('ppnu_cached_statusAsrama', JSON.stringify(statusSantriAsrama));
      localStorage.setItem('ppnu_cached_statusMDNU', JSON.stringify(statusSantriMDNU));
      localStorage.setItem('ppnu_cached_cutiSantri', JSON.stringify(cutiSantri));
    } catch (e) {}

    alert("Status santri berhasil diperbarui!");
    closeModalEditSantri();
    renderSantriIndukList();
    renderAsramaSpreadsheet();
    renderMDNUSpreadsheet();
  } catch (err) {
    alert("Gagal menyimpan perubahan: " + err.message);
  }
}

async function openModalTambahSantri() {
  const pin = prompt("Masukkan PIN Santri Baru (Contoh: 1UA20):");
  if (!pin) return;
  const cleanPin = pin.toUpperCase().trim();

  const nama = prompt("Masukkan Nama Lengkap Santri:");
  if (!nama) return;

  const defaultKelas = (window.PPNUSantriStore && window.PPNUSantriStore.extractClassFromPin(cleanPin) !== 'OTHER')
    ? window.PPNUSantriStore.extractClassFromPin(cleanPin)
    : "1UA";
  const kelas = prompt("Masukkan Kelas MDNU (1UA / 2UA / 1WA / 2WA / 2AA / 2UB / 2WB / 1WB):", defaultKelas);
  if (!kelas) return;

  const isPutriNew = Boolean(window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass(cleanPin));
  const kamar = isPutriNew
    ? 'Putri'
    : prompt("Masukkan Kamar Asrama (Contoh: A-01 / B-02):", "-");

  const cleanNama = nama.trim();
  const newSantri = {
    pin: cleanPin,
    nama: cleanNama,
    name: cleanNama,
    kelas: kelas.toUpperCase().trim(),
    kamar: (kamar || '-').trim(),
    status: isPutriNew ? 'laju' : 'mukim'
  };

  try {
    const root = getDbRoot();
    const updates = {};
    updates[`${root}/dataSantriInduk/${cleanPin}`] = newSantri;
    updates[`${root}/santriList/${cleanPin}`] = newSantri;
    if (isPutriNew) {
      const todayISO = getAdminTodayISO();
      updates[`${root}/statusSantriAsrama/${cleanPin}`] = 'laju';
      updates[`${root}/tanggalMulaiSantri/${cleanPin}`] = todayISO;
      statusSantriAsrama[cleanPin] = 'laju';
      tanggalMulaiSantri[cleanPin] = todayISO;
    }

    if (db) {
      await db.ref().update(updates);
    } else if (adminFirebaseApp) {
      await adminFirebaseApp.database().ref().update(updates);
    }

    const existingIdx = rawSantriList.findIndex(s => String(s.pin).toUpperCase().trim() === cleanPin);
    if (existingIdx >= 0) rawSantriList[existingIdx] = newSantri;
    else rawSantriList.push(newSantri);
    try { localStorage.setItem('ppnu_cached_santriList', JSON.stringify(rawSantriList)); } catch (e) {}

    alert(`Santri ${cleanNama} (${cleanPin}) berhasil ditambahkan!`);
    renderSantriIndukList();
    renderAsramaSpreadsheet();
    renderMDNUSpreadsheet();
  } catch (err) {
    alert("Gagal menambahkan santri: " + err.message);
  }
}
