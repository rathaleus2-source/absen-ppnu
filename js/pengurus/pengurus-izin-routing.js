/**
 * pengurus-izin-routing.js - Routing Eksplisit Jalur Surat Izin (Asrama vs MDNU)
 * Memisahkan status Mukim, Kantin (tetap Jalur Asrama), Laju Putra (Jalur MDNU Opsi A),
 * dan Asrama Putri (HOLD tetap perilaku lama). Tidak menggunakan isExemptAsrama mentah.
 */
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

  // Asrama Putri (2UB/2WB/1WB): HOLD perilaku lama sampai ada konfirmasi resmi Putri.
  if (isPutri) {
    if (isExemptAsrama) {
      return {
        pin: cleanPin,
        izinScope: 'asrama',
        routeType: 'putri_hold',
        isPutri: true,
        isKantin,
        isLaju,
        isExemptAsrama: true,
        defaultPemberiIzin: 'Pos Keamanan Pondok',
        metaLabel: 'Putri (Laju)',
        statusBadgeText: 'Santri Putri (Laju)',
        statusBadgeCls: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200',
        hintHtml: 'ℹ️ Surat izin santri <b>Putri (Laju)</b> otomatis hanya diterapkan pada <b>MDNU Jam 1 &amp; Jam 2</b> (tanpa Asrama, Sore, &amp; Jam 3; jalur proses tetap mengikuti alur standar).',
      };
    }
    return {
      pin: cleanPin,
      izinScope: 'asrama',
      routeType: 'putri_hold',
      isPutri: true,
      isKantin: false,
      isLaju: false,
      isExemptAsrama: false,
      defaultPemberiIzin: 'Pos Keamanan Pondok',
      metaLabel: 'Putri (Mukim)',
      statusBadgeText: 'Santri Putri (Mukim)',
      statusBadgeCls: 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-200',
      hintHtml: 'ℹ️ Surat izin santri <b>Putri (Mukim)</b> berlaku untuk <b>Asrama (Subuh, Tahfidz, Maghrib)</b> dan <b>MDNU Jam 1 &amp; Jam 2</b> (tanpa Sore &amp; Jam 3).',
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
  if (item && String(item.izinScope || '').toLowerCase().trim() === 'mdnu') {
    return 'mdnu';
  }
  return 'asrama';
}

function isMdnuIzinRecord(item) {
  return getEffectiveIzinScope(item) === 'mdnu';
}

function renderIzinScopeBadge(item) {
  if (!isMdnuIzinRecord(item)) return '';
  return '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-900 border border-teal-300">Jalur MDNU</span>';
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    isPutriPinForRouting,
    resolveSantriIzinRoute,
    getEffectiveIzinScope,
    isMdnuIzinRecord,
    renderIzinScopeBadge,
  };
}
