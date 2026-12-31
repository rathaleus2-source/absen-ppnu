/**
 * pengurus-contact-vcf.js - Pure Helpers Konflik/Plat Motor & 1-Klik Export .vcf vCard 3.0
 */
function normalizeWaSafe(raw) {
  if (typeof normalizeWaNumber === 'function') return normalizeWaNumber(raw);
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const hasExplicitPlus = trimmed.startsWith('+');
  let digits = trimmed.replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (!hasExplicitPlus && digits.startsWith('00')) digits = digits.slice(2);
  else if (!hasExplicitPlus && digits.startsWith('0')) digits = '62' + digits.slice(1);
  if (digits.startsWith('620')) digits = '62' + digits.slice(3);
  if (!digits || digits.startsWith('0')) return '';
  const minLen = digits.startsWith('62') ? 10 : 8;
  return (digits.length >= minLen && digits.length <= 15) ? digits : '';
}

function normalizePlatMotorClient(raw) {
  const cleaned = String(raw || '')
    .replace(/^(?:plat(?:\s+motor)?|no\.?\s*pol(?:isi)?|nopol|motor)\s*[:=-]?\s*/i, '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  const m = cleaned.match(/^([A-Z]{1,2})\s*([0-9]{1,4})\s*([A-Z]{0,3})$/);
  if (!m) return '';
  const [, area, digits, suffix] = m;
  if (!suffix && digits.length < 2) return '';
  return `${area} ${digits}${suffix ? ` ${suffix}` : ''}`.slice(0, 16);
}

function detectInboxConflicts(entry, contactsMap = {}, overridePin = '') {
  const pin = String(overridePin || (entry && entry.pin) || '').toUpperCase().trim();
  const wa = normalizeWaSafe(entry && entry.wa);
  const existing = (contactsMap && pin && contactsMap[pin]) || null;
  const oldWa = normalizeWaSafe(existing && existing.wa);
  const overwriteOldWa = Boolean(oldWa && wa && oldWa !== wa);
  const alreadySameWa = Boolean(oldWa && wa && oldWa === wa);

  let duplicateOwnerPin = '';
  let duplicateOwnerNama = '';
  if (wa && contactsMap) {
    for (const [otherPin, rec] of Object.entries(contactsMap)) {
      const cleanOther = String(otherPin || '').toUpperCase().trim();
      if (!cleanOther || cleanOther === pin || !rec) continue;
      if (normalizeWaSafe(rec.wa) === wa) {
        duplicateOwnerPin = cleanOther;
        duplicateOwnerNama = rec.nama || cleanOther;
        break;
      }
    }
  }

  const isValid = Boolean(pin && !/[.#$\[\]/]/.test(pin) && wa);
  const isSafe = Boolean(isValid && !overwriteOldWa && !duplicateOwnerPin);
  return {
    pin,
    wa,
    oldWa,
    overwriteOldWa,
    alreadySameWa,
    duplicateOwnerPin,
    duplicateOwnerNama,
    isValid,
    isSafe,
  };
}

function selectSafeBatchEntries(entriesMap = {}, contactsMap = {}, overridePinMap = {}) {
  const pending = Object.entries(entriesMap || {})
    .filter(([, item]) => item && (item.status || 'pending') === 'pending')
    .map(([id, item]) => {
      const overridePin = (overridePinMap && overridePinMap[id]) || '';
      const conflict = detectInboxConflicts(item, contactsMap, overridePin);
      return { id, item, conflict };
    });

  // Hitung bentrok internal antrean (2 entri pending mengincar PIN atau WA yang sama)
  const pinCount = new Map();
  const waCount = new Map();
  pending.forEach(({ conflict }) => {
    if (!conflict.isValid) return;
    pinCount.set(conflict.pin, (pinCount.get(conflict.pin) || 0) + 1);
    waCount.set(conflict.wa, (waCount.get(conflict.wa) || 0) + 1);
  });

  const safe = [];
  const skipped = [];
  pending.forEach(row => {
    const internalCollision = (pinCount.get(row.conflict.pin) || 0) > 1
      || (waCount.get(row.conflict.wa) || 0) > 1;
    if (row.conflict.isSafe && !internalCollision) safe.push(row);
    else skipped.push({ ...row, internalCollision });
  });
  return { safe, skipped };
}

function classifyContactScope(pin, santriObj, routeResolver = null) {
  const cleanPin = String(pin || '').toUpperCase().trim();
  const resolver = typeof routeResolver === 'function'
    ? routeResolver
    : (typeof resolveSantriIzinRoute === 'function' ? resolveSantriIzinRoute : null);

  if (resolver) {
    const route = resolver({ pin: cleanPin, santriObj });
    if (route && route.isPutri) return { scope: 'putri', statusLabel: route.metaLabel || 'Putri' };
    if (route && route.izinScope === 'mdnu') return { scope: 'mdnu', statusLabel: 'Laju (MDNU)' };
    if (route && route.isKantin) return { scope: 'asrama', statusLabel: 'Kantin (Asrama)' };
    return { scope: 'asrama', statusLabel: 'Mukim' };
  }

  const isPutri = /^(2UB|2WB|1WB)/.test(cleanPin);
  const st = String((santriObj && santriObj.status) || 'mukim').toLowerCase().trim();
  if (isPutri) return { scope: 'putri', statusLabel: st === 'laju' ? 'Putri (Laju)' : 'Putri (Mukim)' };
  if (st === 'laju') return { scope: 'mdnu', statusLabel: 'Laju (MDNU)' };
  if (st === 'kantin') return { scope: 'asrama', statusLabel: 'Kantin (Asrama)' };
  return { scope: 'asrama', statusLabel: 'Mukim' };
}

function filterContactsForVcf({
  contactsMap = {},
  santriList = [],
  scopeFilter = 'all',
  onlyWithPlat = false,
  searchQuery = '',
  routeResolver = null,
} = {}) {
  const byPin = new Map();
  (santriList || []).forEach(s => {
    const p = String((s && s.pin) || '').toUpperCase().trim();
    if (p) byPin.set(p, s);
  });

  const q = String(searchQuery || '').toLowerCase().trim();
  const rows = [];
  Object.entries(contactsMap || {}).forEach(([rawPin, rec]) => {
    if (!rec) return;
    const pin = String(rec.pin || rawPin || '').toUpperCase().trim();
    const wa = normalizeWaSafe(rec.wa);
    if (!pin || !wa) return;

    const sObj = byPin.get(pin) || null;
    const nama = (sObj && sObj.nama) || rec.nama || pin;
    const kelas = (sObj && sObj.kelas) || pin.slice(0, 3) || '-';
    const kamar = (sObj && sObj.kamar) || '-';
    const waWali = normalizeWaSafe(rec.waWali);
    const platMotor = normalizePlatMotorClient(rec.platMotor || '');
    const { scope, statusLabel } = classifyContactScope(pin, sObj, routeResolver);

    if (scopeFilter && scopeFilter !== 'all' && scope !== scopeFilter) return;
    if (onlyWithPlat && !platMotor) return;
    if (q) {
      const hay = `${pin} ${nama} ${kelas} ${kamar} ${wa} ${waWali} ${platMotor} ${statusLabel}`.toLowerCase();
      if (!hay.includes(q)) return;
    }

    rows.push({ pin, nama, kelas, kamar, wa, waWali, platMotor, scope, statusLabel });
  });

  rows.sort((a, b) => a.kelas.localeCompare(b.kelas, 'id') || a.nama.localeCompare(b.nama, 'id'));
  return rows;
}

function escapeVcardValue(str) {
  return String(str == null ? '' : str)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function buildVcardContent(contactRows = [], { includeWali = false } = {}) {
  const blocks = [];
  (contactRows || []).forEach(row => {
    const wa = normalizeWaSafe(row && row.wa);
    const pin = String((row && row.pin) || '').toUpperCase().trim();
    if (!wa || !pin) return;

    const nama = String((row && row.nama) || pin).trim();
    const kelas = String((row && row.kelas) || '-').trim();
    const kamar = String((row && row.kamar) || '-').trim();
    const statusLabel = String((row && row.statusLabel) || 'Santri').trim();
    const platMotor = normalizePlatMotorClient((row && row.platMotor) || '');
    const waWali = includeWali ? normalizeWaSafe(row && row.waWali) : '';

    const fn = `${nama} - ${pin}`;
    const kmPart = (kamar && kamar !== '-' && !/^(laju|kantin|putri)$/i.test(kamar)) ? `Km. ${kamar}` : '';
    const title = [statusLabel, kmPart, platMotor ? `Plat ${platMotor}` : ''].filter(Boolean).join(' • ');
    const note = [
      `PIN: ${pin}`,
      `Kelas: ${kelas}`,
      `Kamar: ${kamar}`,
      `Status: ${statusLabel}`,
      platMotor ? `Plat Motor: ${platMotor}` : '',
    ].filter(Boolean).join(' | ');

    const lines = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `N:${escapeVcardValue(fn)};;;;`,
      `FN:${escapeVcardValue(fn)}`,
      `ORG:${escapeVcardValue(`PPNU - ${kelas}`)}`,
      `TITLE:${escapeVcardValue(title)}`,
      `TEL;TYPE=CELL,VOICE:+${wa}`,
    ];
    if (waWali) lines.push(`TEL;TYPE=HOME,VOICE:+${waWali}`);
    lines.push(`NOTE:${escapeVcardValue(note)}`);
    lines.push('END:VCARD');
    blocks.push(lines.join('\r\n'));
  });
  return blocks.length ? `${blocks.join('\r\n')}\r\n` : '';
}

function getCurrentVcfFilteredRows(overrideScope = '') {
  const scopeFilter = overrideScope || document.getElementById('vcfScopeFilter')?.value || 'all';
  const onlyWithPlat = !overrideScope && Boolean(document.getElementById('vcfOnlyWithPlat')?.checked);
  const searchQuery = overrideScope ? '' : (document.getElementById('vcfSearchInput')?.value || '');
  const santriList = typeof getActiveNonBoyongSantri === 'function' ? getActiveNonBoyongSantri() : [];
  return {
    scopeFilter,
    rows: filterContactsForVcf({
      contactsMap: (typeof santriContactsMap !== 'undefined' && santriContactsMap) || {},
      santriList,
      scopeFilter,
      onlyWithPlat,
      searchQuery,
    }),
  };
}

function renderContactVcfTab() {
  const host = document.getElementById('listContactVcfPreview');
  const summaryEl = document.getElementById('vcfExportSummary');
  const btnExport = document.getElementById('btnExportVcfPrimary');
  if (!host) return;

  const { rows } = getCurrentVcfFilteredRows();
  const withPlatCount = rows.filter(r => r.platMotor).length;
  if (summaryEl) {
    summaryEl.textContent = `${rows.length} kontak siap export • ${withPlatCount} punya plat motor`;
  }
  if (btnExport) {
    btnExport.disabled = rows.length === 0;
    btnExport.textContent = rows.length > 0 ? `📇 Unduh .vcf (${rows.length} Kontak)` : '📇 Belum Ada Kontak';
  }

  if (!rows.length) {
    host.innerHTML = '<div class="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-2xl border border-slate-200">Belum ada kontak tersimpan yang cocok dengan filter ini.</div>';
    return;
  }

  let html = rows.slice(0, 80).map(r => {
    const safePin = escapeHtml(r.pin);
    const safePinJs = escapeJs(r.pin);
    const scopeCls = r.scope === 'mdnu'
      ? 'bg-teal-100 text-teal-900 border-teal-300'
      : r.scope === 'putri'
        ? 'bg-amber-100 text-amber-950 border-amber-300'
        : 'bg-emerald-100 text-emerald-900 border-emerald-200';
    return `
      <div class="p-3 bg-white flex flex-col sm:flex-row sm:items-center gap-2">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-900 text-white">${safePin}</span>
            <span class="text-xs font-bold text-slate-900 truncate">${escapeHtml(r.nama)}</span>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${scopeCls}">${escapeHtml(r.statusLabel)}</span>
          </div>
          <div class="text-[11px] text-slate-600 mt-0.5 font-mono">+${escapeHtml(r.wa)}${r.waWali ? ` • Wali +${escapeHtml(r.waWali)}` : ''}</div>
        </div>
        <div class="flex items-center gap-1.5 w-full sm:w-auto shrink-0">
          <input type="text" id="vcfPlat_${safePin}" value="${escapeHtml(r.platMotor)}" placeholder="Plat motor" aria-label="Plat motor ${escapeHtml(r.nama)}"
            class="flex-1 sm:flex-none sm:w-36 min-h-[44px] px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono font-bold uppercase text-slate-900 placeholder:normal-case placeholder:font-sans placeholder:font-normal">
          <button type="button" onclick="saveContactPlatMotor('${safePinJs}')" class="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition shrink-0">
            Simpan
          </button>
        </div>
      </div>
    `;
  }).join('');

  if (rows.length > 80) {
    html += `<div class="p-2.5 text-center text-[11px] text-slate-500 bg-slate-50">Menampilkan 80 dari ${rows.length} kontak &mdash; tombol Unduh .vcf tetap mengekspor seluruh ${rows.length} kontak.</div>`;
  }
  host.innerHTML = html;
}

async function saveContactPlatMotor(pin) {
  if (!db) return;
  const cleanPin = String(pin || '').toUpperCase().trim();
  const inp = document.getElementById(`vcfPlat_${cleanPin}`);
  const raw = inp ? String(inp.value || '').trim() : '';
  const cleanPlat = raw ? normalizePlatMotorClient(raw) : '';
  if (raw && !cleanPlat) {
    if (typeof setContactInboxFeedback === 'function') {
      setContactInboxFeedback(`Format plat motor "${raw}" tidak valid (contoh: AB 1234 XY).`, true);
    }
    return;
  }

  const root = PPNUConfig.ROOT_PATH;
  const nowIso = new Date().toISOString();
  const updates = {};
  updates[`${root}/santriContacts/${cleanPin}/platMotor`] = cleanPlat;
  updates[`${root}/santriContacts/${cleanPin}/updatedAt`] = nowIso;

  try {
    await db.ref().update(updates);
    if (typeof santriContactsMap !== 'undefined' && santriContactsMap[cleanPin]) {
      santriContactsMap[cleanPin].platMotor = cleanPlat;
      santriContactsMap[cleanPin].updatedAt = nowIso;
    }
    if (typeof setContactInboxFeedback === 'function') {
      setContactInboxFeedback(cleanPlat ? `Plat motor ${cleanPin} disimpan (${cleanPlat}).` : `Plat motor ${cleanPin} dikosongkan.`);
    }
    showToast('Plat motor tersimpan', '✅');
    renderContactVcfTab();
  } catch (err) {
    if (typeof setContactInboxFeedback === 'function') {
      setContactInboxFeedback(`Gagal menyimpan plat motor: ${err.message}`, true);
    }
  }
}

function exportSantriContactsVcf(overrideScope = '') {
  const { scopeFilter, rows } = getCurrentVcfFilteredRows(overrideScope);
  if (!rows.length) {
    showToast('Belum ada kontak yang cocok untuk diunduh.', '⚠️');
    return;
  }
  const includeWali = !overrideScope && Boolean(document.getElementById('vcfIncludeWali')?.checked);
  const vcfText = buildVcardContent(rows, { includeWali });
  const dateISO = (window.PPNURules && typeof PPNURules.getWIBTime === 'function')
    ? PPNURules.getWIBTime().dateISO
    : new Date().toISOString().slice(0, 10);
  const scopeTagMap = { all: 'Semua', asrama: 'Asrama', mdnu: 'MDNU', putri: 'Putri' };
  const filename = `Kontak-Santri-PPNU-${scopeTagMap[scopeFilter] || 'Semua'}-${dateISO}.vcf`;

  const blob = new Blob([vcfText], { type: 'text/vcard;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`Berhasil unduh ${rows.length} kontak (${filename})`, '📇');
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    normalizeWaSafe,
    normalizePlatMotorClient,
    detectInboxConflicts,
    selectSafeBatchEntries,
    classifyContactScope,
    filterContactsForVcf,
    escapeVcardValue,
    buildVcardContent,
  };
}
