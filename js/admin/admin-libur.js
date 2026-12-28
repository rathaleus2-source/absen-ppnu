/**
 * admin-libur.js - Alokasi Malam Sabtu & Manajemen Hari Libur
 */
let activeMalamSabtuDate = '';

function setTabMalamSabtuAktif(dateISO) {
  activeMalamSabtuDate = dateISO;
  renderAdminPanelMalamSabtu();
}

function renderAdminPanelMalamSabtu() {
  const container = document.getElementById('containerMalamSabtuContent');
  if (!container) return;

  const selectBulan = document.getElementById('selectBulanMalamSabtu');
  const monthVal = selectBulan ? selectBulan.value : '2026-10';
  const [yearStr, monthStr] = monthVal.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);
  const totalDays = new Date(year, month, 0).getDate();

  // Kumpulkan seluruh tanggal Jumat dalam bulan ini
  const jumatDates = [];
  const startDay = (monthVal === '2026-07') ? 14 : 1;
  for (let day = startDay; day <= totalDays; day++) {
    const dt = new Date(year, month - 1, day);
    if (dt.getDay() === 5) { // 5 = Jumat
      const dd = String(day).padStart(2, '0');
      const dateISO = `${yearStr}-${monthStr}-${dd}`;
      jumatDates.push({
        day,
        month,
        dateISO,
        displayLabel: `${dd}/${monthStr}/${yearStr}`,
        isFrozen: (dateISO <= getFrozenDate())
      });
    }
  }

  if (jumatDates.length === 0) {
    container.innerHTML = `<div class="bg-white border border-amber-200 rounded-2xl p-6 text-center text-xs text-amber-800 italic">Tidak ada tanggal Jumat (Malam Sabtu) pada bulan yang dipilih.</div>`;
    return;
  }

  if (!activeMalamSabtuDate || !jumatDates.some(d => d.dateISO === activeMalamSabtuDate)) {
    activeMalamSabtuDate = jumatDates[0].dateISO;
  }

  const activeObj = jumatDates.find(d => d.dateISO === activeMalamSabtuDate) || jumatDates[0];
  const curSetting = (settingMalamSabtuPerTanggal && settingMalamSabtuPerTanggal[activeObj.dateISO]) || 'pel1';
  const isFrozen = activeObj.isFrozen;

  // 1. Tab Navigasi Tanggal Jumat
  let tabsHtml = `<div class="bg-white rounded-xl border border-slate-300 border-l-4 border-l-slate-600 overflow-hidden">
    <div class="bg-slate-100/90 border-b border-slate-200 px-4 py-2.5 flex items-center justify-between gap-2">
      <span class="text-xs font-extrabold text-slate-900 uppercase tracking-wide">Pilih Tanggal Jumat Malam</span>
      <span class="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-white text-slate-800 border border-slate-300">${jumatDates.length} Tanggal Jumat</span>
    </div>
    <div class="p-3">
    <div class="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">`;

  jumatDates.forEach(d => {
    const isSelected = (d.dateISO === activeMalamSabtuDate);
    const dVal = (settingMalamSabtuPerTanggal && settingMalamSabtuPerTanggal[d.dateISO]) || 'pel1';
    const slotLabel = dVal === 'pel1' ? 'Jam 1' : (dVal === 'pel2' ? 'Jam 2' : 'Jam 3');

    const btnClass = isSelected
      ? 'bg-amber-600 text-white shadow-xs border-amber-600 font-extrabold ring-2 ring-amber-400/40'
      : 'bg-slate-50 text-slate-700 hover:bg-amber-50 hover:border-amber-300 border-slate-200 font-semibold';
    const badgeClass = isSelected
      ? 'bg-amber-900 text-amber-100'
      : 'bg-white text-amber-900 border border-amber-200';

    tabsHtml += `
      <button type="button" onclick="setTabMalamSabtuAktif('${d.dateISO}')"
        class="touch-target px-3.5 py-2 rounded-xl text-xs border transition flex items-center gap-2 shrink-0 cursor-pointer ${btnClass}">
        <span>Jumat, ${d.displayLabel}</span>
        <span class="text-[10px] px-2 py-0.5 rounded-full font-mono font-bold ${badgeClass}">${slotLabel}</span>
        ${d.isFrozen ? '<span title="Data Historis Terkunci">🧊</span>' : ''}
      </button>
    `;
  });

  tabsHtml += `</div></div></div>`;

  // 2. Options Card Jam 1, Jam 2, Jam 3
  const options = [
    {
      key: 'pel1',
      title: 'Jam 1 (Sesi Awal)',
      jam: '18:30 - 19:40 WIB',
      asrama: 'Asrama mengambil Jam 1 (Cutoff 19:40 WIB)',
      mdnu: 'MDNU: Pel 2 (19:40-21:00) & Pel 3 (21:00-22:30) Aktif',
      mdnuLibur: 'Pel 1 MDNU: Libur (Dipinjam Asrama)'
    },
    {
      key: 'pel2',
      title: 'Jam 2 (Sesi Tengah)',
      jam: '19:40 - 21:00 WIB',
      asrama: 'Asrama mengambil Jam 2 (Cutoff 21:00 WIB)',
      mdnu: 'MDNU: Pel 1 (18:30-19:40) & Pel 3 (21:00-22:30) Aktif',
      mdnuLibur: 'Pel 2 MDNU: Libur (Dipinjam Asrama)'
    },
    {
      key: 'pel3',
      title: 'Jam 3 (Sesi Akhir)',
      jam: '21:00 - 22:30 WIB',
      asrama: 'Asrama mengambil Jam 3 (Cutoff 22:30 WIB)',
      mdnu: 'MDNU: Pel 1 (18:30-19:40) & Pel 2 (19:40-21:00) Aktif',
      mdnuLibur: 'Pel 3 MDNU: Libur (Dipinjam Asrama)'
    }
  ];

  let frozenWarning = '';
  if (isFrozen) {
    frozenWarning = `
      <div class="bg-amber-50 border border-amber-300 rounded-xl p-3 text-xs text-amber-900 flex items-center gap-2">
        <span class="text-base">🧊</span>
        <div>
          <b>Gembok Proteksi Historis:</b> Tanggal <span class="font-mono font-bold">${activeObj.dateISO}</span> berada pada periode historis terkunci (≤ ${getFrozenDate()}). Nilai ini terkunci mutlak demi integritas data arsip pesantren dan tidak dapat diubah.
        </div>
      </div>
    `;
  }

  let cardsHtml = `
    <div class="bg-white rounded-xl border border-amber-200 border-l-4 border-l-amber-600 overflow-hidden">
      <div class="bg-amber-100/65 border-b border-amber-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="w-9 h-9 rounded-xl bg-white border border-amber-200 text-amber-700 font-black text-sm flex items-center justify-center shrink-0">📅</div>
          <div class="min-w-0">
            <h3 class="font-extrabold text-slate-900 text-sm leading-tight">Pengaturan Tanggal: <span class="text-amber-900 font-mono">${activeObj.dateISO}</span> (Jumat Malam)</h3>
            <p class="text-[11px] text-slate-700 mt-0.5">Pilih alokasi jam belajar Asrama untuk tanggal terpilih di atas:</p>
          </div>
        </div>
        <span class="self-start sm:self-auto text-[11px] font-bold px-3 py-1 rounded-full bg-amber-700 text-white shrink-0">
          Terpilih: ${curSetting === 'pel1' ? 'Jam 1 (Sesi Awal)' : (curSetting === 'pel2' ? 'Jam 2 (Sesi Tengah)' : 'Jam 3 (Sesi Akhir)')}
        </span>
      </div>

      <div class="p-4 sm:p-5 space-y-3">
      ${frozenWarning}

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
  `;

  options.forEach(opt => {
    const isSelected = (curSetting === opt.key);
    const cardClass = isSelected
      ? 'bg-amber-50/80 border-2 border-amber-500 ring-2 ring-amber-400/30 shadow-xs'
      : (isFrozen
          ? 'bg-slate-50 border border-slate-200 opacity-60 cursor-not-allowed'
          : 'bg-slate-50/70 border border-slate-200 hover:border-amber-300 hover:bg-amber-50/40 cursor-pointer');

    const checkIcon = isSelected
      ? `<span class="w-5 h-5 rounded-full bg-amber-600 text-white text-xs flex items-center justify-center font-black">✓</span>`
      : `<span class="w-5 h-5 rounded-full border border-slate-300 bg-white"></span>`;

    const clickAction = isFrozen
      ? `alert('Tanggal ini sudah di-freeze (kunci mutlak) untuk menjaga integritas data historis.')`
      : `ubahSettingMalamSabtuTanggal('${activeObj.dateISO}', '${opt.key}')`;

    cardsHtml += `
      <div onclick="${clickAction}"
        class="p-4 rounded-xl transition flex flex-col justify-between gap-3 ${cardClass}">
        <div class="flex items-start justify-between gap-2">
          <div>
            <span class="font-extrabold text-xs sm:text-sm text-slate-900 block">${opt.title}</span>
            <span class="font-mono text-[11px] font-bold text-amber-800 block mt-0.5">${opt.jam}</span>
          </div>
          ${checkIcon}
        </div>
        <div class="space-y-1.5 pt-2 border-t border-slate-200/60 text-[11px]">
          <div class="text-slate-800 font-semibold flex items-start gap-1.5">
            <span class="text-amber-600 font-bold shrink-0">🏠</span>
            <span>${opt.asrama}</span>
          </div>
          <div class="text-emerald-700 font-semibold flex items-start gap-1.5">
            <span class="text-emerald-600 font-bold shrink-0">📚</span>
            <span>${opt.mdnu}</span>
          </div>
          <div class="text-slate-500 text-[10px] italic flex items-start gap-1.5 pt-0.5">
            <span class="text-slate-400 font-bold shrink-0">⚪</span>
            <span>${opt.mdnuLibur}</span>
          </div>
        </div>
      </div>
    `;
  });

  cardsHtml += `
      </div>
      </div>
    </div>
  `;

  container.innerHTML = tabsHtml + cardsHtml;
}

async function ubahSettingMalamSabtuTanggal(dateISO, sesi) {
  if (dateISO <= getFrozenDate()) {
    alert('Tanggal ini sudah di-freeze (kunci mutlak) untuk menjaga integritas data historis.');
    return;
  }
  if (!db) {
    alert('Koneksi Firebase belum siap.');
    return;
  }

  settingMalamSabtuPerTanggal[dateISO] = sesi;
  try {
    localStorage.setItem('ppnu_cached_settingMalamSabtu', JSON.stringify(settingMalamSabtuPerTanggal));
  } catch (e) {}

  const root = (window.PPNUConfig && window.PPNUConfig.ROOT_PATH) || 'absensi_ppnu';

  // Atomic update multi-path: update setting dan re-distribusikan jam scan yang sudah ada
  const updates = {};
  updates[`${root}/settingMalamSabtuPerTanggal/${dateISO}`] = sesi;

  const allPins = Object.keys(rawSantriList.reduce((acc, s) => { if (s && s.pin && s.pin !== '-') acc[s.pin] = true; return acc; }, {}));
  allPins.forEach(pin => {
    const a_rec = (asramaMatrixData[pin] && asramaMatrixData[pin][dateISO]) || {};
    const m_rec = (mdnuMatrixData[pin] && mdnuMatrixData[pin][dateISO]) || {};
    const hasAnyScan = Boolean(a_rec.malam_time || m_rec.pel1_time || m_rec.pel2_time || m_rec.pel3_time);
    const hasOldLibur = (m_rec.pel1 === 'LIBUR' || m_rec.pel2 === 'LIBUR' || m_rec.pel3 === 'LIBUR');
    if (!hasAnyScan && !hasOldLibur) return;

    const resolved = (window.PPNURules && window.PPNURules.resolveMalamSabtuScans)
      ? window.PPNURules.resolveMalamSabtuScans(a_rec, m_rec)
      : { j1: '', j2: '', j3: '' };

    const slotMap = { pel1: 'j1', pel2: 'j2', pel3: 'j3' };
    if (!asramaMatrixData[pin]) asramaMatrixData[pin] = {};
    if (!asramaMatrixData[pin][dateISO]) asramaMatrixData[pin][dateISO] = {};
    if (!mdnuMatrixData[pin]) mdnuMatrixData[pin] = {};
    if (!mdnuMatrixData[pin][dateISO]) mdnuMatrixData[pin][dateISO] = {};

    const borrowedTime = resolved[slotMap[sesi]] || '';
    if (borrowedTime) {
      updates[`${root}/asramaMatrix/${pin}/${dateISO}/malam`] = 'H';
      updates[`${root}/asramaMatrix/${pin}/${dateISO}/malam_time`] = borrowedTime;
      asramaMatrixData[pin][dateISO].malam = 'H';
      asramaMatrixData[pin][dateISO].malam_time = borrowedTime;
    } else {
      updates[`${root}/asramaMatrix/${pin}/${dateISO}/malam`] = null;
      updates[`${root}/asramaMatrix/${pin}/${dateISO}/malam_time`] = null;
      delete asramaMatrixData[pin][dateISO].malam;
      delete asramaMatrixData[pin][dateISO].malam_time;
    }

    ['pel1', 'pel2', 'pel3'].forEach(slot => {
      if (slot === sesi) {
        updates[`${root}/mdnuMatrix/${pin}/${dateISO}/${slot}`] = 'LIBUR';
        updates[`${root}/mdnuMatrix/${pin}/${dateISO}/${slot}_time`] = null;
        mdnuMatrixData[pin][dateISO][slot] = 'LIBUR';
        delete mdnuMatrixData[pin][dateISO][`${slot}_time`];
      } else {
        const slotTime = resolved[slotMap[slot]] || '';
        if (slotTime) {
          updates[`${root}/mdnuMatrix/${pin}/${dateISO}/${slot}`] = 'H';
          updates[`${root}/mdnuMatrix/${pin}/${dateISO}/${slot}_time`] = slotTime;
          mdnuMatrixData[pin][dateISO][slot] = 'H';
          mdnuMatrixData[pin][dateISO][`${slot}_time`] = slotTime;
        } else if (m_rec[slot] === 'LIBUR') {
          updates[`${root}/mdnuMatrix/${pin}/${dateISO}/${slot}`] = null;
          updates[`${root}/mdnuMatrix/${pin}/${dateISO}/${slot}_time`] = null;
          delete mdnuMatrixData[pin][dateISO][slot];
          delete mdnuMatrixData[pin][dateISO][`${slot}_time`];
        }
      }
    });
  });

  try {
    await db.ref().update(updates);
    renderAdminPanelMalamSabtu();
    if (typeof renderAsramaSpreadsheet === 'function') renderAsramaSpreadsheet();
    if (typeof renderMDNUSpreadsheet === 'function') renderMDNUSpreadsheet();
  } catch (err) {
    console.error('Gagal menyimpan setting Malam Sabtu:', err);
    alert('Gagal menyimpan ke Firebase: ' + err.message);
  }
}

function toggleLiburTarget(target) {
  const t = (target === 'putra' || target === 'putri') ? target : 'all';
  const scopeAllLabel = document.getElementById('labelLiburScopeAll');
  const headAsr = document.getElementById('headingLiburAsrama');
  const headMdn = document.getElementById('headingLiburMDNU');
  const subuhLabel = document.getElementById('labelLiburAsramaSubuh');
  if (scopeAllLabel) {
    scopeAllLabel.textContent = t === 'putra' ? 'Seharian (Putra)' : (t === 'putri' ? 'Seharian (Putri)' : 'Seharian (Semua Sesi)');
  }
  if (headAsr) {
    headAsr.innerHTML = t === 'putra' ? '<span>🕌</span> Asrama Putra' : (t === 'putri' ? '<span>🕌</span> Asrama Putri' : '<span>🕌</span> Asrama (Putra &amp; Putri)');
  }
  if (headMdn) {
    headMdn.innerHTML = t === 'putra' ? '<span>📖</span> MDNU Putra' : (t === 'putri' ? '<span>📖</span> MDNU Putri' : '<span>📖</span> MDNU (Putra &amp; Putri)');
  }
  if (subuhLabel) {
    subuhLabel.textContent = t === 'putra' ? 'Subuh Putra (05:00 - 06:30)' : (t === 'putri' ? 'Subuh Putri (04:30 - 05:30)' : 'Subuh (Putra 05:00 / Putri 04:30)');
  }
  document.querySelectorAll('#containerCustomLiburSessions label[data-libur-target]').forEach(lbl => {
    const dt = lbl.getAttribute('data-libur-target') || 'both';
    const visible = (t === 'all') || (dt === 'both') || (dt === t);
    lbl.classList.toggle('hidden', !visible);
    const cb = lbl.querySelector('input[name="liburSess"]');
    if (cb && !visible) cb.checked = false;
  });
}

function toggleLiburScope(scope) {
  const container = document.getElementById('containerCustomLiburSessions');
  if (!container) return;
  container.classList.toggle('hidden', scope !== 'custom');
}

function selectAllLiburSess(category) {
  const isVisible = (el) => {
    const lbl = el.closest('label[data-libur-target]');
    return !lbl || !lbl.classList.contains('hidden');
  };
  if (category === 'asrama') {
    document.querySelectorAll('input[name="liburSess"][value^="asrama_"]').forEach(el => { if (isVisible(el)) el.checked = true; });
  } else if (category === 'mdnu') {
    document.querySelectorAll('input[name="liburSess"][value^="mdnu_"]').forEach(el => { if (isVisible(el)) el.checked = true; });
  } else if (category === 'all') {
    document.querySelectorAll('input[name="liburSess"]').forEach(el => { if (isVisible(el)) el.checked = true; });
  } else if (category === 'none') {
    document.querySelectorAll('input[name="liburSess"]').forEach(el => el.checked = false);
  }
}

function renderLiburTable() {
  const tbody = document.getElementById('tbodyLiburKhusus');
  const countEl = document.getElementById('countLiburLabel');
  if (!tbody) return;

  const holHelper = window.PPNUHolidayHelper;
  const keys = Object.keys(holidaysData).sort();
  const labelMap = {
    asrama_subuh: '<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">Asr Subuh</span>',
    asrama_tahfidz: '<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">Asr Tahfidz</span>',
    asrama_maghrib: '<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">Asr Maghrib</span>',
    asrama_malam: '<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">Asr Malam</span>',
    mdnu_sore: '<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">MDNU Sore</span>',
    mdnu_pel1: '<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">MDNU Pel 1</span>',
    mdnu_pel2: '<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">MDNU Pel 2</span>',
    mdnu_pel3: '<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">MDNU Pel 3</span>',
  };
  const targetBadge = (t) => {
    if (t === 'putra') return '<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-teal-100 text-teal-900 border border-teal-300 whitespace-nowrap">Putra</span>';
    if (t === 'putri') return '<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-900 border border-rose-300 whitespace-nowrap">Putri</span>';
    return '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-300 whitespace-nowrap">Semua</span>';
  };

  let html = '';
  let cardsHtml = '';
  let rowNo = 0;

  keys.forEach((dateISO) => {
    const entries = holHelper ? holHelper.normalizeHolidayEntries(holidaysData[dateISO]) : [];
    entries.forEach((entry, entryIdx) => {
      rowNo++;
      const desc = entry.desc || '-';
      const tgtHtml = targetBadge(entry.target);
      let badgeHtml = '';
      if (entry.scope === 'all' || !entry.sessions || entry.sessions.includes('all')) {
        const scopeText = entry.target === 'putra' ? 'Seharian (Putra)' : (entry.target === 'putri' ? 'Seharian (Putri)' : 'Seharian (Semua Sesi)');
        badgeHtml = `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-200">${scopeText}</span>`;
      } else {
        const tags = entry.sessions.map(s => labelMap[s] || `<span class="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-100 text-slate-700">${escapeHtml(s)}</span>`);
        badgeHtml = `<div class="flex flex-wrap gap-1">${tags.join('')}</div>`;
      }

      html += `<tr class="hover:bg-slate-50 transition">
        <td class="py-2.5 px-3 font-mono text-slate-500 text-center">${rowNo}</td>
        <td class="py-2.5 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">${escapeHtml(dateISO)}</td>
        <td class="py-2.5 px-3">${tgtHtml}</td>
        <td class="py-2.5 px-3 font-medium text-slate-800">${escapeHtml(desc)}</td>
        <td class="py-2.5 px-3">${badgeHtml}</td>
        <td class="py-2.5 px-3 text-center">
          <button type="button" onclick="handleHapusLibur('${escapeJs(dateISO)}', ${entryIdx})" class="px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] border border-rose-200 transition">
            Hapus
          </button>
        </td>
      </tr>`;

      cardsHtml += `<div class="p-3 rounded-2xl border border-slate-200 bg-white shadow-2xs space-y-2">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="inline-block text-[11px] font-mono font-extrabold px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 border border-slate-200">${escapeHtml(dateISO)}</span>
              ${tgtHtml}
            </div>
            <div class="text-sm font-bold text-slate-900 mt-1 leading-snug">${escapeHtml(desc)}</div>
          </div>
          <button type="button" onclick="handleHapusLibur('${escapeJs(dateISO)}', ${entryIdx})" class="min-h-[40px] px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs border border-rose-200 shrink-0 active:scale-95 transition">
            Hapus
          </button>
        </div>
        <div class="pt-1 border-t border-slate-100">
          ${badgeHtml}
        </div>
      </div>`;
    });
  });

  if (countEl) {
    countEl.textContent = rowNo > keys.length
      ? `${keys.length} Tanggal (${rowNo} Aturan)`
      : `${keys.length} Hari Terjadwal`;
  }

  if (rowNo === 0) {
    html = `<tr><td colspan="6" class="p-6 text-center text-slate-400 text-xs">Belum ada hari libur khusus yang didaftarkan.</td></tr>`;
    cardsHtml = `<div class="p-6 text-center text-slate-400 text-xs bg-slate-50 rounded-2xl border border-slate-200">Belum ada hari libur khusus yang didaftarkan.</div>`;
  }

  tbody.innerHTML = html;
  const mobLiburCards = document.getElementById('mobileLiburKhususCards');
  if (mobLiburCards) mobLiburCards.innerHTML = cardsHtml;
}

function buildDateRangeISO(startISO, endISO) {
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

function toggleBoxHapusLiburRentang() {
  const box = document.getElementById('boxHapusLiburRentang');
  if (box) box.classList.toggle('hidden');
}

async function handleTambahLibur(e) {
  e.preventDefault();
  const tglMulai = document.getElementById('inputTglLibur').value;
  const tglAkhir = document.getElementById('inputTglLiburAkhir').value || tglMulai;
  const ket = document.getElementById('inputKetLibur').value.trim();
  const targetRadio = document.querySelector('input[name="liburTarget"]:checked');
  const target = targetRadio ? targetRadio.value : 'all';
  const scopeRadio = document.querySelector('input[name="liburScope"]:checked');
  const scope = scopeRadio ? scopeRadio.value : 'all';

  if (!tglMulai || !ket) return;
  if (tglMulai <= getFrozenDate()) {
    alert(`🔒 Tanggal s.d ${getFrozenDate()} sudah terkunci (Data Historis Freeze).`);
    return;
  }

  const dateList = buildDateRangeISO(tglMulai, tglAkhir);
  if (dateList === null) {
    alert('⚠️ "Sampai Tanggal" tidak boleh lebih awal dari "Dari Tanggal".');
    return;
  }
  if (dateList.length > 90) {
    alert('⚠️ Maksimal 90 hari dalam satu kali simpan libur.');
    return;
  }

  let newEntry = null;
  if (scope === 'all') {
    newEntry = { target, desc: ket, scope: 'all', sessions: ['all'], updatedAt: Date.now() };
  } else {
    const checkedBoxes = Array.from(document.querySelectorAll('input[name="liburSess"]:checked'))
      .filter(el => {
        const lbl = el.closest('label[data-libur-target]');
        return !lbl || !lbl.classList.contains('hidden');
      })
      .map(el => el.value);
    if (checkedBoxes.length === 0) {
      alert('⚠️ Silakan pilih minimal 1 sesi/jam yang akan diliburkan!');
      return;
    }
    newEntry = { target, desc: ket, scope: 'custom', sessions: checkedBoxes, updatedAt: Date.now() };
  }

  const root = getDbRoot();
  const holHelper = window.PPNUHolidayHelper;
  const updates = {};
  dateList.forEach(dISO => {
    const merged = holHelper
      ? holHelper.appendHolidayEntry(holidaysData[dISO], { ...newEntry, sessions: [...newEntry.sessions] })
      : { ...newEntry, sessions: [...newEntry.sessions] };
    holidaysData[dISO] = merged;
    updates[`${root}/holidays/${dISO}`] = merged;
  });

  try {
    if (db) {
      await db.ref().update(updates);
    } else if (adminFirebaseApp) {
      await adminFirebaseApp.database().ref().update(updates);
    }
    const infoRentang = dateList.length > 1
      ? `${tglMulai} s.d ${tglAkhir} (${dateList.length} hari)`
      : tglMulai;
    const tgtTxt = target === 'putra' ? ' [Khusus Putra]' : (target === 'putri' ? ' [Khusus Putri]' : '');
    alert(`Hari libur ${infoRentang}${tgtTxt} (${ket}) berhasil disimpan!`);
    document.getElementById('inputTglLiburAkhir').value = '';
    document.getElementById('inputKetLibur').value = '';
    document.querySelectorAll('input[name="liburSess"]').forEach(el => el.checked = false);
    const allTargetRadio = document.querySelector('input[name="liburTarget"][value="all"]');
    if (allTargetRadio) allTargetRadio.checked = true;
    toggleLiburTarget('all');
    const allRadio = document.querySelector('input[name="liburScope"][value="all"]');
    if (allRadio) allRadio.checked = true;
    toggleLiburScope('all');

    renderLiburTable();
    if (currentAdminTab === 'asrama') renderAsramaSpreadsheet();
    if (currentAdminTab === 'mdnu') renderMDNUSpreadsheet();
  } catch (err) {
    alert("Gagal menyimpan hari libur: " + err.message);
  }
}

async function handleHapusLibur(dateISO, entryIdx = null) {
  if (dateISO <= getFrozenDate()) {
    alert(`🔒 Jadwal libur historis s.d ${getFrozenDate()} terkunci.`);
    return;
  }
  const holHelper = window.PPNUHolidayHelper;
  const entries = holHelper ? holHelper.normalizeHolidayEntries(holidaysData[dateISO]) : [];
  const hasIdx = (typeof entryIdx === 'number' && entryIdx >= 0 && entryIdx < entries.length);
  const labelConfirm = hasIdx
    ? `Hapus jadwal libur "${entries[entryIdx].desc || '-'}" pada tanggal ${dateISO}?`
    : `Hapus seluruh jadwal libur pada tanggal ${dateISO}?`;
  if (!confirm(labelConfirm)) return;

  const nextVal = (hasIdx && holHelper) ? holHelper.removeHolidayEntry(holidaysData[dateISO], entryIdx) : null;
  if (nextVal) {
    holidaysData[dateISO] = nextVal;
  } else {
    delete holidaysData[dateISO];
  }

  try {
    const root = getDbRoot();
    const targetRef = db ? db.ref(`${root}/holidays/${dateISO}`) : (adminFirebaseApp ? adminFirebaseApp.database().ref(`${root}/holidays/${dateISO}`) : null);
    if (targetRef) {
      if (nextVal) await targetRef.set(nextVal);
      else await targetRef.remove();
    }
    alert(`Hari libur ${dateISO} berhasil dihapus.`);
    renderLiburTable();
    if (currentAdminTab === 'asrama') renderAsramaSpreadsheet();
    if (currentAdminTab === 'mdnu') renderMDNUSpreadsheet();
  } catch (err) {
    alert("Gagal menghapus: " + err.message);
  }
}

async function handleHapusLiburRentang() {
  const mulai = document.getElementById('hapusLiburMulai').value;
  const akhir = document.getElementById('hapusLiburAkhir').value || mulai;
  if (!mulai) {
    alert('Pilih tanggal awal rentang yang ingin dihapus.');
    return;
  }
  if (mulai <= getFrozenDate()) {
    alert(`🔒 Jadwal libur historis s.d ${getFrozenDate()} tidak bisa dihapus.`);
    return;
  }
  const dateList = buildDateRangeISO(mulai, akhir);
  if (dateList === null) {
    alert('⚠️ Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
    return;
  }
  const matched = dateList.filter(d => Boolean(holidaysData[d]));
  if (matched.length === 0) {
    alert('Tidak ada jadwal libur terdaftar pada rentang tanggal tersebut.');
    return;
  }
  if (!confirm(`Hapus ${matched.length} jadwal libur antara ${mulai} s.d ${akhir}?`)) return;

  const root = getDbRoot();
  const updates = {};
  matched.forEach(dISO => {
    delete holidaysData[dISO];
    updates[`${root}/holidays/${dISO}`] = null;
  });

  try {
    if (db) {
      await db.ref().update(updates);
    } else if (adminFirebaseApp) {
      await adminFirebaseApp.database().ref().update(updates);
    }
    alert(`${matched.length} jadwal libur berhasil dihapus.`);
    renderLiburTable();
    if (currentAdminTab === 'asrama') renderAsramaSpreadsheet();
    if (currentAdminTab === 'mdnu') renderMDNUSpreadsheet();
  } catch (err) {
    alert("Gagal menghapus rentang libur: " + err.message);
  }
}
