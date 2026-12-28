/**
 * admin-santri.js - Kelola Data & Status Santri Induk
 */
function renderSantriIndukList() {
  const tbody = document.getElementById('tbodySantriInduk');
  if (!tbody) return;

  let list = getSantriMasterList();
  const search = (document.getElementById('inputSearchSantriInduk')?.value || '').toLowerCase().trim();
  const todayISO = (typeof getAdminTodayISO === 'function') ? getAdminTodayISO() : '';
  const resolveActiveCuti = (pin, cat) => (window.PPNURules && window.PPNURules.getActiveCutiEntry)
    ? window.PPNURules.getActiveCutiEntry(pin, cat, todayISO, statusSantriAsrama, statusSantriMDNU, cutiSantri)
    : null;
  const classifySantriRow = (s) => {
    const pin = s.pin;
    const isPutriPin = Boolean(window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass(pin));
    const stAsr = (pin && statusSantriAsrama[pin]) || s.status;
    const stMdn = (pin && statusSantriMDNU[pin]) || '';
    const isBoyong = (stAsr === 'boyong' || stMdn === 'boyong' || s.status === 'boyong');
    const isLegacyCuti = !isBoyong && (stAsr === 'cuti' || stMdn === 'cuti');
    const cutiAsr = !isBoyong ? resolveActiveCuti(pin, 'asrama') : null;
    const cutiMdn = !isBoyong ? resolveActiveCuti(pin, 'mdnu') : null;
    const activeCuti = cutiAsr || cutiMdn;
    const isCuti = Boolean(activeCuti || isLegacyCuti);
    const isKantin = !isPutriPin && !isBoyong && (s.status === 'kantin' || s.kamar === 'Kantin' || stAsr === 'kantin');
    const isLaju = !isPutriPin && !isBoyong && !isKantin && (stAsr === 'laju' || s.status === 'laju');
    const isPutri = isPutriPin && !isBoyong;
    const isMukim = !isPutriPin && !isBoyong && !isLegacyCuti && !isKantin && !isLaju;
    return { isPutriPin, isPutri, stAsr, stMdn, isBoyong, isLegacyCuti, cutiAsr, cutiMdn, activeCuti, isCuti, isKantin, isLaju, isMukim };
  };

  let cAll = list.length, cMukim = 0, cLaju = 0, cPutri = 0, cKantin = 0, cCuti = 0, cBoyong = 0;
  list.forEach(s => {
    const cls = classifySantriRow(s);
    if (cls.isCuti) cCuti++;
    if (cls.isBoyong) cBoyong++;
    else if (cls.isPutri) cPutri++;
    else if (cls.isKantin) cKantin++;
    else if (cls.isLaju) cLaju++;
    else if (cls.isMukim) cMukim++;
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

  let filtered = list.filter(s => {
    const cls = classifySantriRow(s);

    if (filterSantriIndukActive === 'mukim' && !cls.isMukim) return false;
    if (filterSantriIndukActive === 'laju' && !cls.isLaju) return false;
    if (filterSantriIndukActive === 'putri' && !cls.isPutri) return false;
    if (filterSantriIndukActive === 'kantin' && !cls.isKantin) return false;
    if (filterSantriIndukActive === 'cuti' && !cls.isCuti) return false;
    if (filterSantriIndukActive === 'boyong' && !cls.isBoyong) return false;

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
  const pillCuti = `<span class="px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-300 font-bold text-[10px]">Cuti</span>`;
  filtered.forEach((s, idx) => {
    const pin = s.pin;
    const cls = classifySantriRow(s);
    const { isPutriPin, isBoyong, cutiAsr, cutiMdn, activeCuti, isCuti: isCutiAny, isKantin, isLaju } = cls;
    const stAsr = cls.stAsr || 'mukim';
    const stMdn = cls.stMdn || (isBoyong ? 'boyong' : 'aktif');
    const isCutiAsr = Boolean(cutiAsr || (!isBoyong && stAsr === 'cuti'));
    const isCutiMdn = Boolean(cutiMdn || (!isBoyong && stMdn === 'cuti'));

    let tglInfo = '-';
    if (isBoyong && s.tglBoyong) {
      tglInfo = `Boyong: ${s.tglBoyong}`;
    } else if (isCutiAny) {
      const info = activeCuti || (pin && cutiSantri && cutiSantri[pin]) || {};
      const mulai = info.mulai || 'Sekarang';
      const selesai = info.selesai || 'Tanpa batas';
      tglInfo = `Cuti: ${mulai} s.d. ${selesai}`;
      if (info.alasan) tglInfo += ` (${info.alasan})`;
    } else if (isLaju && (tglMulaiLajuSantri[pin] || s.tglMulaiLaju)) {
      tglInfo = tglMulaiLajuSantri[pin] || s.tglMulaiLaju;
    }

    const sName = s.name || s.nama || s.pin || '-';
    const sKelas = s.kelas || '-';
    const sKamar = s.kamar || '-';

    let badgeAsr = `<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-[10px]">Mukim</span>`;
    if (isPutriPin && !isBoyong) {
      if (stAsr === 'laju' || stAsr === 'kantin') badgeAsr = `<span class="px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200 font-bold text-[10px]">Putri (${stAsr === 'kantin' ? 'Kantin' : 'Laju'})</span>`;
      else if (stAsr === 'cuti') badgeAsr = pillCuti;
      else badgeAsr = `<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-[10px]">Putri • Mukim</span>`;
      if (isCutiAsr && stAsr !== 'cuti') badgeAsr = `<span class="inline-flex items-center gap-1 flex-wrap">${badgeAsr}${pillCuti}</span>`;
    }
    else if (isBoyong) badgeAsr = `<span class="px-2 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200 font-bold text-[10px]">Boyong</span>`;
    else if (stAsr === 'cuti') badgeAsr = pillCuti;
    else if (isKantin) badgeAsr = `<span class="px-2 py-0.5 rounded-full bg-purple-50 text-purple-800 border border-purple-200 font-bold text-[10px]">Kantin</span>`;
    else if (isLaju) badgeAsr = `<span class="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-bold text-[10px]">Laju</span>`;
    else if (isCutiAsr) badgeAsr = `<span class="inline-flex items-center gap-1 flex-wrap">${badgeAsr}${pillCuti}</span>`;

    let badgeMdn = `<span class="px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 font-bold text-[10px]">Aktif</span>`;
    if (isBoyong) badgeMdn = `<span class="px-2 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200 font-bold text-[10px]">Boyong</span>`;
    else if (stMdn === 'cuti') badgeMdn = pillCuti;
    else if (isCutiMdn) badgeMdn = `<span class="inline-flex items-center gap-1 flex-wrap">${badgeMdn}${pillCuti}</span>`;

    html += `<tr class="hover:bg-slate-50 transition">
      <td class="py-2.5 px-3 font-mono text-slate-500 text-center">${idx + 1}</td>
      <td class="py-2.5 px-3 font-mono font-bold text-slate-900">${escapeHtml(s.pin)}</td>
      <td class="py-2.5 px-3 font-semibold text-slate-900">${escapeHtml(sName)}</td>
      <td class="py-2.5 px-3 font-mono font-bold text-slate-600">${escapeHtml(sKamar)}</td>
      <td class="py-2.5 px-3 font-mono font-bold text-slate-600">${escapeHtml(sKelas)}</td>
      <td class="py-2.5 px-3">${badgeAsr}</td>
      <td class="py-2.5 px-3">${badgeMdn}</td>
      <td class="py-2.5 px-3 font-mono text-[11px] text-slate-600">${escapeHtml(tglInfo)}</td>
      <td class="py-2.5 px-3 text-center">
        <button type="button" onclick="openModalEditSantri('${escapeJs(s.pin)}')" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] transition">
          Edit
        </button>
      </td>
    </tr>`;

    cardsHtml += `<div class="p-3 rounded-2xl border border-slate-200 bg-white shadow-2xs space-y-2">
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">${escapeHtml(s.pin)}</span>
            <span class="text-[11px] font-mono font-bold text-slate-500">${escapeHtml(sKelas)} • Kamar ${escapeHtml(sKamar)}</span>
          </div>
          <div class="text-sm font-extrabold text-slate-900 mt-1 leading-snug">${escapeHtml(sName)}</div>
        </div>
        <button type="button" onclick="openModalEditSantri('${escapeJs(s.pin)}')" class="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shrink-0 active:scale-95 transition">
          Edit
        </button>
      </div>
      <div class="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 text-[11px]">
        <span class="text-slate-400 font-semibold">Asrama:</span>${badgeAsr}
        <span class="text-slate-400 font-semibold ml-1">MDNU:</span>${badgeMdn}
        ${tglInfo !== '-' ? `<span class="w-full text-[11px] font-mono text-slate-600 mt-0.5">${escapeHtml(tglInfo)}</span>` : ''}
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
  const isPutriPin = Boolean(window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass(pin));
  const rawKelas = (santri && santri.kelas) || (window.PPNUSantriStore ? window.PPNUSantriStore.extractClassFromPin(pin) : '1UA');
  const normKelas = (window.PPNUSantriStore && window.PPNUSantriStore.extractClassFromPin(rawKelas) !== 'OTHER')
    ? window.PPNUSantriStore.extractClassFromPin(rawKelas)
    : (window.PPNUSantriStore ? window.PPNUSantriStore.extractClassFromPin(pin) : '1UA');
  const kamar = (santri && santri.kamar && santri.kamar !== '-') ? santri.kamar : (isPutriPin ? 'Putri' : '');
  const stAsr = (statusSantriAsrama && statusSantriAsrama[pin]) || santri?.status || 'mukim';
  const stMdn = (statusSantriMDNU && statusSantriMDNU[pin]) || (stAsr === 'boyong' ? 'boyong' : 'aktif');
  const tglLaju = (tglMulaiLajuSantri && tglMulaiLajuSantri[pin]) || santri?.tglMulaiLaju || '';
  const tglMulai = (tanggalMulaiSantri && tanggalMulaiSantri[pin]) || '';
  const tglBoyong = (santri && santri.tglBoyong) || '';
  const cutiInfo = (cutiSantri && cutiSantri[pin]) || {};

  document.getElementById('editSantriPinHidden').value = pin;
  document.getElementById('editSantriPin').textContent = `PIN: ${pin}`;
  document.getElementById('editSantriNama').textContent = name;
  const elNamaIn = document.getElementById('editSantriNamaInput');
  if (elNamaIn) elNamaIn.value = name;
  const elKelas = document.getElementById('editSantriKelas');
  if (elKelas && Array.from(elKelas.options).some(o => o.value === normKelas)) elKelas.value = normKelas;
  const elKamar = document.getElementById('editSantriKamar');
  if (elKamar) elKamar.value = kamar;
  const elMulai = document.getElementById('editTglMulaiMondok');
  if (elMulai) elMulai.value = tglMulai;
  const elBoyong = document.getElementById('editTglBoyong');
  if (elBoyong) elBoyong.value = tglBoyong;

  const elAsr = document.getElementById('editStatusAsrama');
  const elPutriNote = document.getElementById('editAsramaPutriNote');
  if (elAsr) {
    elAsr.value = stAsr;
    elAsr.disabled = false;
  }
  if (elPutriNote) elPutriNote.classList.add('hidden');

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

function toggleStatusFieldsVisibility(isOpening = false, changedField = '') {
  const elAsr = document.getElementById('editStatusAsrama');
  const elMdn = document.getElementById('editStatusMDNU');
  const pin = document.getElementById('editSantriPinHidden')?.value || '';
  const isPutriPin = Boolean(window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass(pin));

  if (!isOpening && changedField === 'asrama' && elAsr && elAsr.value === 'boyong' && elMdn) {
    elMdn.value = 'boyong';
  } else if (!isOpening && changedField === 'mdnu' && elMdn && elMdn.value === 'boyong' && elAsr) {
    elAsr.value = 'boyong';
  } else if (!isOpening && changedField === 'mdnu' && elMdn && elMdn.value !== 'boyong' && elAsr && elAsr.value === 'boyong') {
    elAsr.value = 'mukim';
  }

  const stAsr = elAsr ? elAsr.value : 'mukim';
  const stMdn = elMdn ? elMdn.value : 'aktif';
  const rowLaju = document.getElementById('rowTglMulaiLaju');
  if (rowLaju) {
    rowLaju.classList.toggle('hidden', stAsr !== 'laju' && stAsr !== 'kantin');
  }

  const rowBoyong = document.getElementById('rowTglBoyong');
  if (rowBoyong) {
    rowBoyong.classList.toggle('hidden', stAsr !== 'boyong' && stMdn !== 'boyong');
  }

  const rowCuti = document.getElementById('rowJadwalCuti');
  if (rowCuti) {
    if (stAsr === 'cuti' || stMdn === 'cuti') {
      rowCuti.classList.remove('hidden');
      const elMulaiCuti = document.getElementById('editTglMulaiCuti');
      if (!isOpening && elMulaiCuti && !elMulaiCuti.value) {
        elMulaiCuti.value = getAdminTodayISO();
      }
    } else {
      rowCuti.classList.add('hidden');
    }
  }
}

async function handleSimpanStatusSantri(e) {
  e.preventDefault();
  const pin = String(document.getElementById('editSantriPinHidden').value || '').toUpperCase().trim();
  const isPutriPin = Boolean(window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass(pin));
  const namaBaru = (document.getElementById('editSantriNamaInput')?.value || '').trim();
  const kelasBaru = (document.getElementById('editSantriKelas')?.value || '').toUpperCase().trim();
  const kamarBaru = (document.getElementById('editSantriKamar')?.value || '').trim() || '-';
  const tglMulaiMondok = (document.getElementById('editTglMulaiMondok')?.value || '').trim();
  const tglBoyong = (document.getElementById('editTglBoyong')?.value || '').trim();
  let stAsr = document.getElementById('editStatusAsrama').value;
  let stMdn = document.getElementById('editStatusMDNU').value;
  const tglLaju = document.getElementById('editTglMulaiLaju').value;
  const tglMulaiCuti = document.getElementById('editTglMulaiCuti').value.trim();
  const tglSelesaiCuti = document.getElementById('editTglSelesaiCuti').value.trim();
  const alasanCuti = document.getElementById('editAlasanCuti').value.trim();

  if (!namaBaru) {
    alert('Nama lengkap santri wajib diisi.');
    return;
  }
  if (stAsr === 'boyong' || stMdn === 'boyong') {
    stAsr = 'boyong';
    stMdn = 'boyong';
  }

  const prevStAsr = String((statusSantriAsrama && statusSantriAsrama[pin]) || '').toLowerCase().trim();
  const prevStMdn = String((statusSantriMDNU && statusSantriMDNU[pin]) || '').toLowerCase().trim();
  const wasLegacyCuti = (prevStAsr === 'cuti' || prevStMdn === 'cuti');

  const isCuti = (stAsr === 'cuti' || stMdn === 'cuti');
  if (isCuti && tglMulaiCuti && tglSelesaiCuti && tglSelesaiCuti < tglMulaiCuti) {
    alert("Tanggal selesai cuti tidak boleh lebih awal dari tanggal mulai cuti.");
    return;
  }

  try {
    const root = getDbRoot();
    const fbKey = (typeof dataSantriIndukKeyByPin !== 'undefined' && dataSantriIndukKeyByPin[pin]) || pin;
    const updates = {};
    updates[`${root}/dataSantriInduk/${fbKey}/nama`] = namaBaru;
    updates[`${root}/dataSantriInduk/${fbKey}/name`] = namaBaru;
    updates[`${root}/dataSantriInduk/${fbKey}/kelas`] = kelasBaru;
    updates[`${root}/dataSantriInduk/${fbKey}/kamar`] = kamarBaru;
    updates[`${root}/dataSantriInduk/${fbKey}/status`] = stAsr;
    updates[`${root}/dataSantriInduk/${fbKey}/tglBoyong`] = (stAsr === 'boyong') ? tglBoyong : '';
    updates[`${root}/dataSantriInduk/${fbKey}/tglMulaiLaju`] = (stAsr === 'laju' || stAsr === 'kantin') ? (tglLaju || '') : '';

    updates[`${root}/statusSantriAsrama/${pin}`] = stAsr;
    updates[`${root}/statusSantriMDNU/${pin}`] = stMdn;
    if ((stAsr === 'laju' || stAsr === 'kantin') && tglLaju) {
      updates[`${root}/tglMulaiLajuSantri/${pin}`] = tglLaju;
    } else if (stAsr !== 'laju' && stAsr !== 'kantin') {
      updates[`${root}/tglMulaiLajuSantri/${pin}`] = null;
    }
    updates[`${root}/tanggalMulaiSantri/${pin}`] = tglMulaiMondok || null;

    if (isCuti) {
      const cutiScope = (stAsr === 'cuti' && stMdn === 'cuti') ? 'both' : (stAsr === 'cuti' ? 'asrama' : 'mdnu');
      updates[`${root}/cutiSantri/${pin}/mulai`] = tglMulaiCuti || '';
      updates[`${root}/cutiSantri/${pin}/selesai`] = tglSelesaiCuti || '';
      updates[`${root}/cutiSantri/${pin}/alasan`] = alasanCuti || '';
      updates[`${root}/cutiSantri/${pin}/scope`] = cutiScope;
    } else if (wasLegacyCuti) {
      updates[`${root}/cutiSantri/${pin}/mulai`] = null;
      updates[`${root}/cutiSantri/${pin}/selesai`] = null;
      updates[`${root}/cutiSantri/${pin}/alasan`] = null;
      updates[`${root}/cutiSantri/${pin}/scope`] = null;
    }

    const dbRef = db || (adminFirebaseApp && adminFirebaseApp.database());
    if (dbRef) {
      const listSnap = await dbRef.ref(`${root}/santriList`).once('value');
      const listVal = listSnap.val();
      if (listVal) {
        const entries = Array.isArray(listVal) ? listVal.map((v, i) => [String(i), v]) : Object.entries(listVal);
        const match = entries.find(([, item]) => item && String(item.pin || '').toUpperCase().trim() === pin);
        if (match) {
          updates[`${root}/santriList/${match[0]}/nama`] = namaBaru;
          updates[`${root}/santriList/${match[0]}/kelas`] = kelasBaru;
        }
      }
      await dbRef.ref().update(updates);
    }

    const idx = rawSantriList.findIndex(s => String(s.pin).toUpperCase().trim() === pin);
    if (idx >= 0) {
      rawSantriList[idx] = {
        ...rawSantriList[idx],
        nama: namaBaru,
        name: namaBaru,
        kelas: kelasBaru,
        kamar: kamarBaru,
        status: stAsr,
        tglBoyong: (stAsr === 'boyong') ? tglBoyong : '',
        tglMulaiLaju: (stAsr === 'laju' || stAsr === 'kantin') ? (tglLaju || '') : ''
      };
    }
    statusSantriAsrama[pin] = stAsr;
    statusSantriMDNU[pin] = stMdn;
    if ((stAsr === 'laju' || stAsr === 'kantin') && tglLaju) tglMulaiLajuSantri[pin] = tglLaju;
    else delete tglMulaiLajuSantri[pin];

    if (tglMulaiMondok) tanggalMulaiSantri[pin] = tglMulaiMondok;
    else delete tanggalMulaiSantri[pin];

    if (isCuti) {
      const cutiScope = (stAsr === 'cuti' && stMdn === 'cuti') ? 'both' : (stAsr === 'cuti' ? 'asrama' : 'mdnu');
      const existingNode = (cutiSantri[pin] && typeof cutiSantri[pin] === 'object') ? { ...cutiSantri[pin] } : {};
      cutiSantri[pin] = {
        ...existingNode,
        mulai: tglMulaiCuti || '',
        selesai: tglSelesaiCuti || '',
        alasan: alasanCuti || '',
        scope: cutiScope,
      };
    } else if (wasLegacyCuti && cutiSantri[pin] && typeof cutiSantri[pin] === 'object') {
      const cleaned = { ...cutiSantri[pin] };
      delete cleaned.mulai;
      delete cleaned.selesai;
      delete cleaned.alasan;
      delete cleaned.scope;
      if (Object.keys(cleaned).length > 0) cutiSantri[pin] = cleaned;
      else delete cutiSantri[pin];
    }

    try {
      localStorage.setItem('ppnu_cached_santriList', JSON.stringify(rawSantriList));
      localStorage.setItem('ppnu_cached_statusAsrama', JSON.stringify(statusSantriAsrama));
      localStorage.setItem('ppnu_cached_statusMDNU', JSON.stringify(statusSantriMDNU));
      localStorage.setItem('ppnu_cached_tanggalMulaiSantri', JSON.stringify(tanggalMulaiSantri));
      localStorage.setItem('ppnu_cached_cutiSantri', JSON.stringify(cutiSantri));
    } catch (e) {}

    alert("Data & status santri berhasil diperbarui!");
    closeModalEditSantri();
    renderSantriIndukList();
    renderAsramaSpreadsheet();
    renderMDNUSpreadsheet();
  } catch (err) {
    alert("Gagal menyimpan perubahan: " + err.message);
  }
}

function openModalTambahSantri() {
  const pinEl = document.getElementById('addSantriPin');
  const namaEl = document.getElementById('addSantriNama');
  const kelasEl = document.getElementById('addSantriKelas');
  const kamarEl = document.getElementById('addSantriKamar');
  const stEl = document.getElementById('addSantriStatusAsrama');
  const tglEl = document.getElementById('addSantriTglMulai');
  if (pinEl) pinEl.value = '';
  if (namaEl) namaEl.value = '';
  if (kelasEl) kelasEl.value = '1UA';
  if (kamarEl) kamarEl.value = '';
  if (stEl) { stEl.value = 'mukim'; stEl.disabled = false; }
  if (tglEl) tglEl.value = getAdminTodayISO();

  const modal = document.getElementById('modalTambahSantri');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
  if (pinEl) setTimeout(() => pinEl.focus(), 60);
}

function closeModalTambahSantri() {
  const modal = document.getElementById('modalTambahSantri');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

function onTambahSantriPinInput() {
  const pin = (document.getElementById('addSantriPin')?.value || '').toUpperCase().trim();
  const kelasEl = document.getElementById('addSantriKelas');
  const stEl = document.getElementById('addSantriStatusAsrama');
  const kamarEl = document.getElementById('addSantriKamar');
  if (window.PPNUSantriStore) {
    const ext = window.PPNUSantriStore.extractClassFromPin(pin);
    if (ext !== 'OTHER' && kelasEl) kelasEl.value = ext;
    const isPutriNew = window.PPNUSantriStore.isPutriClass(pin);
    if (stEl) {
      stEl.disabled = false;
      if (isPutriNew && !stEl.value) stEl.value = 'mukim';
    }
    if (kamarEl && isPutriNew && !kamarEl.value) kamarEl.value = 'Putri';
  }
}

async function handleTambahSantriSubmit(e) {
  e.preventDefault();
  const cleanPin = (document.getElementById('addSantriPin')?.value || '').toUpperCase().trim();
  const cleanNama = (document.getElementById('addSantriNama')?.value || '').trim();
  const cleanKelas = (document.getElementById('addSantriKelas')?.value || '1UA').toUpperCase().trim();
  const isPutriNew = Boolean(window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass(cleanPin));
  const rawKamar = (document.getElementById('addSantriKamar')?.value || '').trim();
  const cleanKamar = rawKamar || (isPutriNew ? 'Putri' : '-');
  const statusAsrama = document.getElementById('addSantriStatusAsrama')?.value || 'mukim';
  const tglMulai = (document.getElementById('addSantriTglMulai')?.value || '').trim();

  if (!cleanPin || !cleanNama) {
    alert('PIN dan nama lengkap santri wajib diisi.');
    return;
  }
  const exists = getSantriMasterList().some(s => String(s.pin || '').toUpperCase().trim() === cleanPin);
  if (exists) {
    alert(`PIN ${cleanPin} sudah terdaftar! Gunakan tombol Edit pada daftar santri.`);
    return;
  }

  const btn = document.getElementById('btnSubmitTambahSantri');
  if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }

  const newSantri = {
    pin: cleanPin,
    nama: cleanNama,
    name: cleanNama,
    kelas: cleanKelas,
    kamar: cleanKamar,
    status: statusAsrama
  };

  try {
    const root = getDbRoot();
    const updates = {};
    updates[`${root}/dataSantriInduk/${cleanPin}`] = newSantri;
    updates[`${root}/statusSantriAsrama/${cleanPin}`] = statusAsrama;
    updates[`${root}/statusSantriMDNU/${cleanPin}`] = 'aktif';
    if (tglMulai) {
      updates[`${root}/tanggalMulaiSantri/${cleanPin}`] = tglMulai;
    }

    const dbRef = db || (adminFirebaseApp && adminFirebaseApp.database());
    if (dbRef) {
      const listSnap = await dbRef.ref(`${root}/santriList`).once('value');
      const listVal = listSnap.val();
      let nextIdx = 0;
      let alreadyInList = false;
      if (Array.isArray(listVal)) {
        nextIdx = listVal.length;
        alreadyInList = listVal.some(item => item && String(item.pin || '').toUpperCase().trim() === cleanPin);
      } else if (listVal && typeof listVal === 'object') {
        const numericKeys = Object.keys(listVal).map(k => Number(k)).filter(n => Number.isInteger(n) && n >= 0);
        nextIdx = numericKeys.length ? Math.max(...numericKeys) + 1 : Object.keys(listVal).length;
        alreadyInList = Object.values(listVal).some(item => item && String(item.pin || '').toUpperCase().trim() === cleanPin);
      }
      if (!alreadyInList) {
        updates[`${root}/santriList/${nextIdx}`] = { nama: cleanNama, pin: cleanPin, kelas: cleanKelas };
      }
      await dbRef.ref().update(updates);
    }

    if (typeof dataSantriIndukKeyByPin !== 'undefined') dataSantriIndukKeyByPin[cleanPin] = cleanPin;
    rawSantriList.push(newSantri);
    statusSantriAsrama[cleanPin] = statusAsrama;
    statusSantriMDNU[cleanPin] = 'aktif';
    if (tglMulai) tanggalMulaiSantri[cleanPin] = tglMulai;

    try {
      localStorage.setItem('ppnu_cached_santriList', JSON.stringify(rawSantriList));
      localStorage.setItem('ppnu_cached_statusAsrama', JSON.stringify(statusSantriAsrama));
      localStorage.setItem('ppnu_cached_statusMDNU', JSON.stringify(statusSantriMDNU));
      localStorage.setItem('ppnu_cached_tanggalMulaiSantri', JSON.stringify(tanggalMulaiSantri));
    } catch (e) {}

    closeModalTambahSantri();
    alert(`Santri ${cleanNama} (${cleanPin}) berhasil ditambahkan!`);
    renderSantriIndukList();
    renderAsramaSpreadsheet();
    renderMDNUSpreadsheet();
  } catch (err) {
    alert("Gagal menambahkan santri: " + err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Simpan Santri'; }
  }
}
