/**
 * admin-wa-contacts.js - Pengaturan Pengingat Jadwal Ustadz & Buku Kontak WA Privat (Portal Admin)
 */
let waAsatidzContactsMap = {};
let waReminderConfigData = {};
let waReminderLogsMap = {};
let waCloudScheduleMap = {};
let waCloudTeachersMap = {};
let waListenersAttached = false;
let waListenerRefs = [];

const WA_DEFAULT_CONFIG = {
  enabled: false,
  testMode: true,
  testWhitelistWa: [],
  scheduleWib: { pagiPrevNight: '20:30', soreSameDay: '13:30', malamSameDay: '16:30' },
  delayMinSec: 10,
  delayMaxSec: 15,
  portalUrl: 'https://rathaleus2-source.github.io/absen-ppnu/ustadz.html',
};

function waNormPhone(raw) {
  if (typeof normalizeWaNumber === 'function') return normalizeWaNumber(raw);
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const hasExplicitPlus = trimmed.startsWith('+');
  let d = trimmed.replace(/[^0-9]/g, '');
  if (!d) return '';
  if (!hasExplicitPlus && d.startsWith('00')) d = d.slice(2);
  else if (!hasExplicitPlus && d.startsWith('0')) d = '62' + d.slice(1);
  if (d.startsWith('620')) d = '62' + d.slice(3);
  if (!d || d.startsWith('0')) return '';
  const minLen = d.startsWith('62') ? 10 : 8;
  return (d.length >= minLen && d.length <= 15) ? d : '';
}

function waTeacherKey(name) {
  if (typeof sanitizeTeacherKey === 'function') return sanitizeTeacherKey(name);
  return String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 100);
}

function formatIsoToWib(iso, withDate = false) {
  const ms = Date.parse(iso || '');
  if (!Number.isFinite(ms)) return '-';
  const wib = new Date(ms + 7 * 3600000);
  const hh = String(wib.getUTCHours()).padStart(2, '0');
  const mm = String(wib.getUTCMinutes()).padStart(2, '0');
  if (!withDate) return `${hh}:${mm} WIB`;
  const dd = String(wib.getUTCDate()).padStart(2, '0');
  const mo = String(wib.getUTCMonth() + 1).padStart(2, '0');
  return `${dd}/${mo} ${hh}:${mm} WIB`;
}

function getNormalizedWaConfig() {
  const src = (waReminderConfigData && typeof waReminderConfigData === 'object') ? waReminderConfigData : {};
  const sc = (src.scheduleWib && typeof src.scheduleWib === 'object') ? src.scheduleWib : {};
  const wlRaw = src.testWhitelistWa;
  const wlArr = Array.isArray(wlRaw) ? wlRaw : (wlRaw && typeof wlRaw === 'object' ? Object.values(wlRaw) : []);
  const minD = Math.min(60, Math.max(5, Number(src.delayMinSec) || 10));
  return {
    enabled: src.enabled === true,
    testMode: src.testMode !== false,
    testWhitelistWa: wlArr.map(waNormPhone).filter(Boolean),
    scheduleWib: {
      pagiPrevNight: sc.pagiPrevNight || WA_DEFAULT_CONFIG.scheduleWib.pagiPrevNight,
      soreSameDay: sc.soreSameDay || WA_DEFAULT_CONFIG.scheduleWib.soreSameDay,
      malamSameDay: sc.malamSameDay || WA_DEFAULT_CONFIG.scheduleWib.malamSameDay,
    },
    delayMinSec: minD,
    delayMaxSec: Math.min(120, Math.max(minD, Number(src.delayMaxSec) || 15)),
    portalUrl: String(src.portalUrl || WA_DEFAULT_CONFIG.portalUrl).trim() || WA_DEFAULT_CONFIG.portalUrl,
  };
}

function detachAdminWaListeners() {
  waListenerRefs.forEach(({ ref, cb }) => { try { ref.off('value', cb); } catch (_) {} });
  waListenerRefs = [];
  waListenersAttached = false;
}

function attachAdminWaListeners() {
  const adminUid = (window.PPNUConfig && window.PPNUConfig.ADMIN_UID) || '';
  if (!db || !auth || !auth.currentUser || auth.currentUser.uid !== adminUid || waListenersAttached) return;
  waListenersAttached = true;

  const root = getDbRoot();
  const bind = (path, onVal, onErr) => {
    const ref = db.ref(`${root}/${path}`);
    const cb = snap => {
      onVal(snap.exists() ? (snap.val() || {}) : {});
      if (currentAdminTab === 'waBot') renderAdminWaContactsPanel();
    };
    ref.on('value', cb, err => {
      if (typeof onErr === 'function') onErr(err);
      else console.warn(`Gagal memuat ${path}:`, err && err.code ? err.code : err);
    });
    waListenerRefs.push({ ref, cb });
  };

  bind('asatidzContacts', v => { waAsatidzContactsMap = v; }, err => setWaFeedback(`Gagal baca kontak WA (${err.code || 'izin ditolak'}). Pastikan database.rules.json sudah dipublish.`, true));
  bind('asatidzReminderConfig', v => { waReminderConfigData = v; });
  bind('asatidzReminderLogs', v => { waReminderLogsMap = v; });
  bind('asatidzSchedule', v => { waCloudScheduleMap = v; });
  bind('asatidzMasterTeachers', v => { waCloudTeachersMap = v; });
}

function getMergedWaTeacherRows() {
  const schedMod = window.PPNUAsatidzSchedule;
  const mergedSched = schedMod ? schedMod.getMergedSchedule(waCloudScheduleMap) : [];
  const masterNames = schedMod ? schedMod.getMergedMasterTeachers(waCloudTeachersMap, mergedSched) : [];
  const rowMap = new Map();

  masterNames.forEach(nama => {
    const key = waTeacherKey(nama);
    if (!key) return;
    const saved = waAsatidzContactsMap[key] || null;
    rowMap.set(key, { key, nama: (saved && saved.nama) || nama, wa: (saved && saved.wa) || '', remindEnabled: saved ? saved.remindEnabled !== false : true });
  });
  Object.entries(waAsatidzContactsMap || {}).forEach(([key, val]) => {
    if (!val || typeof val !== 'object' || rowMap.has(key)) return;
    rowMap.set(key, { key, nama: val.nama || key, wa: val.wa || '', remindEnabled: val.remindEnabled !== false });
  });
  return Array.from(rowMap.values()).sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
}

function setWaFeedback(msg, isError = false) {
  const el = document.getElementById('waReminderFeedback');
  if (!el) return;
  el.textContent = msg || '';
  el.className = isError ? 'text-xs font-semibold text-rose-700' : 'text-xs font-semibold text-emerald-800';
}

function renderAdminWaContactsPanel() {
  if (!waListenersAttached) attachAdminWaListeners();
  updateWaConfigFormUI();
  renderWaContactsList();
  renderWaLogsList();
}

function updateWaConfigFormUI() {
  const cfg = getNormalizedWaConfig();
  const badge = document.getElementById('badgeWaReminderStatus');
  if (badge) {
    if (!cfg.enabled) {
      badge.className = 'text-[11px] font-mono font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-300 shrink-0';
      badge.textContent = 'Nonaktif';
    } else if (cfg.testMode) {
      badge.className = 'text-[11px] font-mono font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 shrink-0';
      badge.textContent = 'Aktif • Mode Uji Coba';
    } else {
      badge.className = 'text-[11px] font-mono font-bold px-2.5 py-1 rounded-full bg-emerald-700 text-white border border-emerald-800 shrink-0';
      badge.textContent = 'Aktif • Live Semua Ustadz';
    }
  }

  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = Boolean(v); };
  setChk('chkWaReminderEnabled', cfg.enabled);
  setChk('chkWaReminderTestMode', cfg.testMode);
  setVal('inputWaJamPagi', cfg.scheduleWib.pagiPrevNight);
  setVal('inputWaJamSore', cfg.scheduleWib.soreSameDay);
  setVal('inputWaJamMalam', cfg.scheduleWib.malamSameDay);
  setVal('inputWaDelayMin', cfg.delayMinSec);
  setVal('inputWaDelayMax', cfg.delayMaxSec);
  setVal('inputWaWhitelist', cfg.testWhitelistWa.join(', '));
  setVal('inputWaPortalUrl', cfg.portalUrl);

  const elTestDate = document.getElementById('inputWaTestDate');
  if (elTestDate && !elTestDate.value) elTestDate.value = getAdminTodayISO();

  const trigEl = document.getElementById('waManualTriggerStatus');
  const trig = waReminderLogsMap && waReminderLogsMap._manualTrigger;
  if (trigEl) {
    trigEl.textContent = trig
      ? `[${String(trig.status || '-').toUpperCase()}] ${trig.summary || 'Menunggu proses Bot WA di VPS...'} (${formatIsoToWib(trig.processedAt || trig.requestedAt, true)})`
      : 'Belum ada riwayat kirim tes.';
  }
}

async function handleSaveWaReminderConfig(e) {
  e.preventDefault();
  if (!db) { setWaFeedback('Koneksi Firebase belum siap.', true); return; }
  const enabled = Boolean(document.getElementById('chkWaReminderEnabled')?.checked);
  const testMode = Boolean(document.getElementById('chkWaReminderTestMode')?.checked);
  const pagiPrevNight = (document.getElementById('inputWaJamPagi')?.value || '20:30').trim();
  const soreSameDay = (document.getElementById('inputWaJamSore')?.value || '13:30').trim();
  const malamSameDay = (document.getElementById('inputWaJamMalam')?.value || '16:30').trim();
  const delayMinSec = Math.min(60, Math.max(5, parseInt(document.getElementById('inputWaDelayMin')?.value, 10) || 10));
  const delayMaxSec = Math.min(120, Math.max(delayMinSec, parseInt(document.getElementById('inputWaDelayMax')?.value, 10) || 15));
  const portalUrl = (document.getElementById('inputWaPortalUrl')?.value || WA_DEFAULT_CONFIG.portalUrl).trim();
  const wlRaw = document.getElementById('inputWaWhitelist')?.value || '';
  const testWhitelistWa = Array.from(new Set(wlRaw.split(/[\n,;]+/).map(waNormPhone).filter(Boolean)));

  if (enabled && !testMode && !confirm('Aktifkan pengingat LIVE ke seluruh nomor Ustadz terdaftar? Pastikan para Ustadz sudah menyimpan nomor Bot WA.')) return;

  const payload = {
    enabled, testMode, testWhitelistWa,
    scheduleWib: { pagiPrevNight, soreSameDay, malamSameDay },
    delayMinSec, delayMaxSec, portalUrl,
    updatedAt: new Date().toISOString(),
  };

  try {
    await db.ref(`${getDbRoot()}/asatidzReminderConfig`).set(payload);
    waReminderConfigData = payload;
    updateWaConfigFormUI();
    setWaFeedback(`Pengaturan tersimpan (${enabled ? (testMode ? 'Aktif • Mode Uji Coba' : 'Aktif • LIVE') : 'Nonaktif'}).`);
  } catch (err) {
    setWaFeedback(`Gagal menyimpan pengaturan: ${err.message}`, true);
  }
}

async function handleTriggerWaTestReminder() {
  if (!db) return;
  const cfg = getNormalizedWaConfig();
  if (cfg.testWhitelistWa.length === 0) {
    setWaFeedback('Isi dulu minimal 1 nomor WA di Whitelist Uji Coba lalu klik Simpan Pengaturan.', true);
    return;
  }
  const wave = document.getElementById('selectWaTestWave')?.value || 'malam';
  const targetDateISO = document.getElementById('inputWaTestDate')?.value || getAdminTodayISO();
  const payload = {
    requestId: `req_${Date.now()}`,
    wave, targetDateISO,
    status: 'pending',
    requestedAt: new Date().toISOString(),
    summary: `Menunggu Bot WA VPS memproses tes ${wave.toUpperCase()} (${targetDateISO}) ke whitelist...`,
  };
  try {
    await db.ref(`${getDbRoot()}/asatidzReminderLogs/_manualTrigger`).set(payload);
    setWaFeedback('Permintaan tes terkirim ke Bot WA VPS (diproses maksimal 1 menit jika WA tersambung).');
  } catch (err) {
    setWaFeedback(`Gagal mengirim permintaan tes: ${err.message}`, true);
  }
}

function handleCopyWaAnnouncement() {
  const text = [
    "Assalamu'alaikum wr. wb.",
    'Yth. Bapak/Ibu Asatidz PP. Nurul Ummah,',
    '',
    'Mulai semester ini, nomor WhatsApp resmi pondok ini akan digunakan untuk mengirimkan pengingat jadwal mengajar otomatis (Ngaji Pagi, MDNU Sore, dan MDNU Malam) beserta tautan Portal Presensi Ustadz.',
    '',
    'Mohon berkenan menyimpan (save) nomor ini di kontak HP panjenengan agar tautan presensi dapat langsung diklik dan pesan pengingat tidak terhambat.',
    '',
    'Terima kasih atas perhatian dan rawuhnya.',
    "Wassalamu'alaikum wr. wb.",
  ].join('\n');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text)
      .then(() => setWaFeedback('Teks pengumuman save nomor Bot WA disalin ke clipboard.'))
      .catch(() => prompt('Salin teks pengumuman berikut:', text));
  } else {
    prompt('Salin teks pengumuman berikut:', text);
  }
}

function toggleWaBulkImportBox() {
  const box = document.getElementById('waBulkImportBox');
  if (box) box.classList.toggle('hidden');
}

function renderWaContactsList() {
  const container = document.getElementById('listWaAsatidzContacts');
  const countBadge = document.getElementById('countWaContactsFilled');
  if (!container) return;

  const rows = getMergedWaTeacherRows();
  const filledCount = rows.filter(r => Boolean(waNormPhone(r.wa))).length;
  if (countBadge) countBadge.textContent = `${filledCount} / ${rows.length} Terisi WA`;

  const q = (document.getElementById('searchWaTeacher')?.value || '').toLowerCase().trim();
  const filterMode = document.getElementById('filterWaContactState')?.value || 'all';
  const filtered = rows.filter(r => {
    const hasWa = Boolean(waNormPhone(r.wa));
    if (filterMode === 'filled' && !hasWa) return false;
    if (filterMode === 'empty' && hasWa) return false;
    return !q || r.nama.toLowerCase().includes(q) || String(r.wa || '').includes(q);
  });

  if (filtered.length === 0) {
    container.innerHTML = '<div class="p-4 text-center text-xs text-slate-500">Tidak ada data ustadz yang cocok dengan filter.</div>';
    return;
  }

  container.innerHTML = filtered.map(r => {
    const safeKey = escapeHtml(r.key);
    const safeName = escapeHtml(r.nama);
    const safeWa = escapeHtml(r.wa || '');
    const hasWa = Boolean(waNormPhone(r.wa));
    const statusChip = hasWa
      ? (r.remindEnabled ? '<span class="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">Aktif</span>'
                         : '<span class="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-bold">Dijeda</span>')
      : '<span class="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">Belum Ada WA</span>';

    return `
      <div class="p-3 flex flex-col sm:flex-row sm:items-center gap-2.5 bg-white hover:bg-slate-50/70">
        <div class="min-w-0 flex-1 flex items-center gap-2 flex-wrap">
          <span class="text-xs font-bold text-slate-900 break-words">${safeName}</span>
          ${statusChip}
        </div>
        <div class="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          <input type="tel" id="waInp_${safeKey}" value="${safeWa}" placeholder="08xx / +62 / +1..." aria-label="Nomor WA ${safeName}"
            class="w-full sm:w-40 min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600">
          <label class="inline-flex items-center gap-1.5 min-h-[44px] px-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer shrink-0">
            <input type="checkbox" id="waChk_${safeKey}" ${r.remindEnabled ? 'checked' : ''} class="rounded text-emerald-700">
            <span>Ingatkan</span>
          </label>
          <button type="button" onclick="saveSingleWaContact('${escapeJs(r.key)}', '${escapeJs(r.nama)}')"
            class="min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition shrink-0">
            Simpan
          </button>
        </div>
      </div>`;
  }).join('');
}

async function saveSingleWaContact(teacherKey, teacherName) {
  if (!db) return;
  const rawVal = document.getElementById(`waInp_${teacherKey}`)?.value || '';
  const remindEnabled = Boolean(document.getElementById(`waChk_${teacherKey}`)?.checked);
  const root = getDbRoot();

  if (!rawVal.trim()) {
    try {
      await db.ref(`${root}/asatidzContacts/${teacherKey}`).remove();
      delete waAsatidzContactsMap[teacherKey];
      renderWaContactsList();
      setWaFeedback(`Nomor WA ${teacherName} dikosongkan.`);
    } catch (err) {
      setWaFeedback(`Gagal menghapus kontak: ${err.message}`, true);
    }
    return;
  }

  const normalized = waNormPhone(rawVal);
  if (!normalized) {
    setWaFeedback(`Format nomor WA "${rawVal}" tidak valid. Gunakan 08xx (lokal) atau kode negara seperti +62 / +1.`, true);
    return;
  }

  const record = { nama: teacherName, wa: normalized, remindEnabled, updatedAt: new Date().toISOString() };
  try {
    await db.ref(`${root}/asatidzContacts/${teacherKey}`).set(record);
    waAsatidzContactsMap[teacherKey] = record;
    renderWaContactsList();
    setWaFeedback(`Kontak ${teacherName} (${normalized}) tersimpan.`);
  } catch (err) {
    setWaFeedback(`Gagal menyimpan kontak: ${err.message}`, true);
  }
}

async function handleBulkImportWaContacts() {
  if (!db) return;
  const rawText = document.getElementById('inputWaBulkPaste')?.value || '';
  const lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (lines.length === 0) { setWaFeedback('Tempel daftar "Nama | Nomor WA" terlebih dahulu.', true); return; }

  const masterRows = getMergedWaTeacherRows();
  const root = getDbRoot();
  const updates = {};
  let validCount = 0;
  let invalidLines = 0;
  const nowIso = new Date().toISOString();

  lines.forEach(line => {
    const parts = line.split(/[|\t;]+/).map(p => p.trim()).filter(Boolean);
    if (parts.length < 2) { invalidLines++; return; }
    const rawName = parts[0];
    const normalizedWa = waNormPhone(parts[1]);
    if (!rawName || !normalizedWa) { invalidLines++; return; }

    const lowerIn = rawName.toLowerCase();
    const matched = masterRows.find(r => r.nama.toLowerCase() === lowerIn)
      || masterRows.find(r => r.nama.toLowerCase().includes(lowerIn) || lowerIn.includes(r.nama.toLowerCase()));
    const finalName = matched ? matched.nama : rawName;
    const key = matched ? matched.key : waTeacherKey(rawName);
    if (!key) { invalidLines++; return; }

    updates[`${root}/asatidzContacts/${key}`] = { nama: finalName, wa: normalizedWa, remindEnabled: true, updatedAt: nowIso };
    validCount++;
  });

  if (validCount === 0) { setWaFeedback('Tidak ada baris valid. Gunakan format: Nama Ustadz | 08123456789 atau +12025550147', true); return; }
  try {
    await db.ref().update(updates);
    const ta = document.getElementById('inputWaBulkPaste');
    if (ta) ta.value = '';
    setWaFeedback(`Impor selesai: ${validCount} kontak disimpan${invalidLines ? `, ${invalidLines} baris dilewati` : ''}.`);
  } catch (err) {
    setWaFeedback(`Gagal impor kontak: ${err.message}`, true);
  }
}

function renderWaLogsList() {
  const container = document.getElementById('listWaReminderLogs');
  if (!container) return;

  const entries = [];
  Object.entries(waReminderLogsMap || {}).forEach(([dateKey, byWave]) => {
    if (dateKey.startsWith('_') || !byWave || typeof byWave !== 'object') return;
    Object.entries(byWave).forEach(([wave, byTeacher]) => {
      if (!byTeacher || typeof byTeacher !== 'object') return;
      Object.entries(byTeacher).forEach(([tKey, rec]) => {
        if (rec && typeof rec === 'object') entries.push({ dateKey, wave, tKey, ...rec });
      });
    });
  });

  entries.sort((a, b) => String(b.sentAt || '').localeCompare(String(a.sentAt || '')));
  const recent = entries.slice(0, 25);
  if (recent.length === 0) {
    container.innerHTML = '<div class="p-4 text-center text-xs text-slate-500">Belum ada log pengiriman pengingat ustadz.</div>';
    return;
  }

  container.innerHTML = recent.map(item => {
    const badge = item.status === 'sent'
      ? '<span class="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">Terkirim</span>'
      : '<span class="px-2 py-0.5 rounded-md bg-rose-50 text-rose-800 border border-rose-200 text-[10px] font-bold">Gagal</span>';
    const modeTag = item.testMode ? ' • Uji Coba' : '';
    const errLine = item.error ? `<div class="text-[10px] text-rose-700 mt-0.5">${escapeHtml(item.error)}</div>` : '';
    return `
      <div class="p-3 flex items-start justify-between gap-2 text-xs">
        <div class="min-w-0">
          <div class="font-bold text-slate-900 truncate">${escapeHtml(item.nama || item.tKey)}</div>
          <div class="text-[11px] text-slate-600 font-mono mt-0.5">${escapeHtml(item.dateKey)} • ${escapeHtml(String(item.wave || '').toUpperCase())} • ${Number(item.slotsCount || 0)} slot • ${escapeHtml(item.wa || '-')}${modeTag}</div>
          ${errLine}
        </div>
        <div class="shrink-0 text-right">
          ${badge}
          <div class="text-[10px] font-mono text-slate-500 mt-1">${escapeHtml(formatIsoToWib(item.sentAt, false))}</div>
        </div>
      </div>`;
  }).join('');
}
