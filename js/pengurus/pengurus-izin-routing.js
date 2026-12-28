/**
 * pengurus-izin-routing.js - Routing Eksplisit 3 Jalur Surat Izin (Asrama, MDNU, Putri)
 * Mukim/Kantin Putra -> asrama (Bot WA Asrama), Laju Putra -> mdnu (Bot WA MDNU),
 * Santri Putri (2UB/2WB/1WB, Mukim & Laju) -> putri (2-tahap di Portal, tanpa Bot WA).
 */
const PEMBERI_IZIN_OPTIONS = [
  'Pos Keamanan Pondok',
  'Kesiswaan MDNU',
  'Pengurus Putri',
  'Pengurus Keamanan',
  'Pengasuh Pondok',
];

const AUTO_SWITCH_PEMBERI_SET = new Set([
  '',
  'Pos Keamanan Pondok',
  'Kesiswaan MDNU',
  'Pengurus Putri',
  'Pengurus Keamanan',
]);

function isPutriPinForRouting(pin) {
  const cleanPin = String(pin || '').toUpperCase().trim();
  if (!cleanPin) return false;
  if (typeof window !== 'undefined' && window.PPNUSantriStore && typeof window.PPNUSantriStore.isPutriClass === 'function') {
    return window.PPNUSantriStore.isPutriClass(cleanPin);
  }
  return /^(2UB|2WB|1WB)/.test(cleanPin);
}

function resolveSantriIzinRoute(params = {}) {
  const opts = (params && typeof params === 'object') ? params : {};
  const santriObj = (opts.santriObj && typeof opts.santriObj === 'object') ? opts.santriObj : null;
  const cleanPin = String(opts.pin || (santriObj && santriObj.pin) || '').toUpperCase().trim();

  const asrMap = opts.statusAsramaMap !== undefined
    ? opts.statusAsramaMap
    : (typeof statusAsramaMap !== 'undefined' ? statusAsramaMap : null);
  const mdnMap = opts.statusMDNUMap !== undefined
    ? opts.statusMDNUMap
    : (typeof statusMDNUMap !== 'undefined' ? statusMDNUMap : null);

  const isPutri = isPutriPinForRouting(cleanPin);
  const asrRaw = String((asrMap && asrMap[cleanPin]) || (santriObj && santriObj.status) || 'mukim').toLowerCase().trim();
  const mdnRaw = String((mdnMap && mdnMap[cleanPin]) || '').toLowerCase().trim();

  const isKantin = asrRaw === 'kantin' || mdnRaw === 'kantin';
  const isLaju = !isKantin && asrRaw === 'laju';
  const isExemptAsrama = isKantin || isLaju;

  // Santri Putri (2UB/2WB/1WB): 2 tahap langsung di Portal Pengurus tanpa ACC Lurah & tanpa Bot WA.
  if (isPutri) {
    if (isExemptAsrama) {
      return {
        pin: cleanPin,
        izinScope: 'putri',
        routeType: 'putri_laju',
        isPutri: true,
        isKantin,
        isLaju,
        isExemptAsrama: true,
        defaultPemberiIzin: 'Pengurus Putri',
        metaLabel: 'Putri (Laju • Jalur Putri)',
        statusBadgeText: 'Santri Putri (Laju) • Jalur Putri',
        statusBadgeCls: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-stone-100 text-stone-900 border border-stone-300',
        hintHtml: 'ℹ️ Santri <b>Putri (Laju)</b> masuk <b>Jalur Putri (Tanpa Bot WA)</b> khusus <b>MDNU Jam 1 &amp; Jam 2</b>. Baik 1, 2, maupun &ge; 3 hari langsung masuk <b>Menunggu Bayar</b> di Portal — klik <b>ACC Lunas</b> di Portal untuk mengesahkan.',
      };
    }
    return {
      pin: cleanPin,
      izinScope: 'putri',
      routeType: 'putri_mukim',
      isPutri: true,
      isKantin: false,
      isLaju: false,
      isExemptAsrama: false,
      defaultPemberiIzin: 'Pengurus Putri',
      metaLabel: 'Putri (Mukim • Jalur Putri)',
      statusBadgeText: 'Santri Putri • Jalur Putri',
      statusBadgeCls: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-stone-100 text-stone-900 border border-stone-300',
      hintHtml: 'ℹ️ Santri <b>Putri (Mukim)</b> masuk <b>Jalur Putri (Tanpa Bot WA)</b> untuk <b>Asrama (Subuh, Tahfidz, Maghrib)</b> &amp; <b>MDNU Jam 1–2</b>. Baik 1, 2, maupun &ge; 3 hari langsung masuk <b>Menunggu Bayar</b> di Portal — klik <b>ACC Lunas</b> di Portal untuk mengesahkan.',
    };
  }

  // Kantin Putra tinggal di pondok: bebas sesi Asrama, tetapi jalur ACC & Bot WA tetap Asrama.
  if (isKantin) {
    return {
      pin: cleanPin,
      izinScope: 'asrama',
      routeType: 'kantin',
      isPutri: false,
      isKantin: true,
      isLaju: false,
      isExemptAsrama: true,
      defaultPemberiIzin: 'Pos Keamanan Pondok',
      metaLabel: 'Kantin (Jalur Asrama)',
      statusBadgeText: 'Santri Kantin • Jalur Asrama',
      statusBadgeCls: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200',
      hintHtml: 'ℹ️ Santri <b>Kantin</b> dibebaskan dari sesi Asrama (Subuh &amp; Malam), namun alur ACC Pimpinan (2/&ge;3 hr) &amp; Bot WA tetap lewat <b>Jalur Asrama</b>.',
    };
  }

  // Laju Putra: Jalur MDNU (Opsi A — 1 gerbang verifikasi di Grup Pengurus MDNU).
  if (isLaju) {
    return {
      pin: cleanPin,
      izinScope: 'mdnu',
      routeType: 'laju',
      isPutri: false,
      isKantin: false,
      isLaju: true,
      isExemptAsrama: true,
      defaultPemberiIzin: 'Kesiswaan MDNU',
      metaLabel: 'Laju (Jalur MDNU)',
      statusBadgeText: 'Santri Laju • Jalur MDNU',
      statusBadgeCls: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-900 border border-teal-300',
      hintHtml: 'ℹ️ Santri <b>Laju</b> masuk <b>Jalur MDNU</b> (khusus sesi MDNU). Baik 1, 2, maupun &ge; 3 hari langsung verifikasi 1 gerbang <b>Grup Pengurus MDNU</b> &amp; surat TTD <b>Kesiswaan MDNU</b>.',
    };
  }

  return {
    pin: cleanPin,
    izinScope: 'asrama',
    routeType: 'mukim',
    isPutri: false,
    isKantin: false,
    isLaju: false,
    isExemptAsrama: false,
    defaultPemberiIzin: 'Pos Keamanan Pondok',
    metaLabel: '',
    statusBadgeText: 'Santri Mukim',
    statusBadgeCls: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-200',
    hintHtml: '',
  };
}

function getEffectiveIzinScope(item) {
  const raw = String((item && item.izinScope) || '').toLowerCase().trim();
  if (raw === 'mdnu') return 'mdnu';
  if (raw === 'putri') return 'putri';
  return 'asrama';
}

function isMdnuIzinRecord(item) {
  return getEffectiveIzinScope(item) === 'mdnu';
}

function isPutriIzinRecord(item) {
  return getEffectiveIzinScope(item) === 'putri';
}

function isSingleGateIzinScope(scopeOrItem) {
  const sc = typeof scopeOrItem === 'string'
    ? String(scopeOrItem || '').toLowerCase().trim()
    : getEffectiveIzinScope(scopeOrItem);
  return sc === 'mdnu' || sc === 'putri';
}

function isAutoSwitchPemberiIzin(val) {
  return AUTO_SWITCH_PEMBERI_SET.has(String(val || '').trim());
}

function populatePemberiIzinSelectOptions(selectEl, preferredValue = '') {
  if (!selectEl) return;
  const esc = typeof escapeHtml === 'function'
    ? escapeHtml
    : (s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'));
  const targetVal = String(preferredValue || selectEl.value || PEMBERI_IZIN_OPTIONS[0]).trim() || PEMBERI_IZIN_OPTIONS[0];
  const opts = [...PEMBERI_IZIN_OPTIONS];
  if (targetVal && !opts.includes(targetVal)) opts.push(targetVal);
  selectEl.innerHTML = opts.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
  selectEl.value = targetVal;
}

function renderIzinScopeBadge(item) {
  const sc = getEffectiveIzinScope(item);
  if (sc === 'mdnu') {
    return '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-900 border border-teal-300">Jalur MDNU</span>';
  }
  if (sc === 'putri') {
    return '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-stone-100 text-stone-800 border border-stone-300">Jalur Putri &bull; Tanpa Bot</span>';
  }
  return '';
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    PEMBERI_IZIN_OPTIONS,
    isPutriPinForRouting,
    resolveSantriIzinRoute,
    getEffectiveIzinScope,
    isMdnuIzinRecord,
    isPutriIzinRecord,
    isSingleGateIzinScope,
    isAutoSwitchPemberiIzin,
    populatePemberiIzinSelectOptions,
    renderIzinScopeBadge,
  };
}
