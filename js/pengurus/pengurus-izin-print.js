/**
 * pengurus-izin-print.js - Cetak Surat Izin Resmi PPNU (3 Template A4 Landscape 2-Up)
 * Memakai @media print bawaan browser tanpa library eksternal.
 */
const PRINT_BULAN_INDO = [
  '', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const PRINT_BULAN_ROMAWI = [
  '', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII',
];

const PRINT_HARI_INDO = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jum\u2019at', 'Sabtu'];

const PRINT_SESSION_ORDER = {
  asrama_subuh: 0,
  asrama_tahfidz: 1,
  mdnu_sore: 2,
  asrama_maghrib: 3,
  mdnu_pel1: 4,
  mdnu_pel2: 5,
  mdnu_pel3: 6,
  asrama_malam: 7,
};

const PRINT_STAMP_ASSETS = {
  lurah: { alt: 'Stempel Disetujui Ketua Pondok', cls: 'izin-stamp-img izin-stamp-round' },
  kepesantrenan: { alt: 'Stempel Disetujui Bidang Kepesantrenan', cls: 'izin-stamp-img izin-stamp-rect' },
};
const SAFE_STAMP_DATA_URL_RE = /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/;
const PRINT_STAMP_CACHE_KEY = 'ppnu_cached_izinPrintAssets';
let pengurusPrintStampAssets = { lurah: '', kepesantrenan: '' };

function sanitizeStampDataUrl(val) {
  const s = String(val || '').trim();
  return SAFE_STAMP_DATA_URL_RE.test(s) ? s : '';
}
function setPengurusPrintAssets(raw) {
  const src = (raw && typeof raw === 'object') ? raw : {};
  pengurusPrintStampAssets = { lurah: sanitizeStampDataUrl(src.lurah), kepesantrenan: sanitizeStampDataUrl(src.kepesantrenan) };
  try { sessionStorage.setItem(PRINT_STAMP_CACHE_KEY, JSON.stringify(pengurusPrintStampAssets)); } catch (e) {}
  const modal = (typeof document !== 'undefined') ? document.getElementById('modalPrintSuratIzin') : null;
  if (modal && !modal.classList.contains('hidden') && currentPrintSuratId) renderPrintSuratPreview();
}
function loadPengurusPrintAssetsSessionCache() {
  try { const raw = sessionStorage.getItem(PRINT_STAMP_CACHE_KEY); if (raw) setPengurusPrintAssets(JSON.parse(raw)); } catch (e) {}
}
function clearPengurusPrintAssetsCache() {
  pengurusPrintStampAssets = { lurah: '', kepesantrenan: '' };
  try { sessionStorage.removeItem(PRINT_STAMP_CACHE_KEY); localStorage.removeItem(PRINT_STAMP_CACHE_KEY); } catch (e) {}
}
function attachPengurusPrintAssetsListeners() {
  if (typeof db === 'undefined' || !db || typeof bindPengurusListener !== 'function') return;
  const root = (typeof PPNUConfig !== 'undefined' && PPNUConfig.ROOT_PATH) || 'absensi_ppnu';
  bindPengurusListener(db.ref(`${root}/izinPrintAssets`), snap => setPengurusPrintAssets(snap.val()));
}
function resolvePrintStampSrc(roleKey, customStamps) {
  const custom = (customStamps && typeof customStamps === 'object') ? sanitizeStampDataUrl(customStamps[roleKey]) : '';
  return custom || sanitizeStampDataUrl(pengurusPrintStampAssets[roleKey]);
}

const GENERIC_OFFICIAL_LABELS = new Set([
  'ketua pondok',
  'lurah',
  'bidang kepesantrenan',
  'kepesantrenan',
  'keamanan',
  'pos keamanan',
  'kesiswaan mdnu',
  'kesiswaan',
  'pengurus putri',
]);

function isMdnuPrintScope(item) {
  if (typeof getEffectiveIzinScope === 'function') return getEffectiveIzinScope(item) === 'mdnu';
  return Boolean(item && String(item.izinScope || '').toLowerCase().trim() === 'mdnu');
}

function isPutriPrintScope(item) {
  if (typeof getEffectiveIzinScope === 'function') return getEffectiveIzinScope(item) === 'putri';
  return Boolean(item && String(item.izinScope || '').toLowerCase().trim() === 'putri');
}

function isPutriLajuPrint(item) {
  if (!item) return false;
  if (typeof resolveSantriIzinRoute === 'function' && item.pin && typeof statusAsramaMap !== 'undefined') {
    return Boolean(resolveSantriIzinRoute({ pin: item.pin }).isExemptAsrama);
  }
  if (Array.isArray(item.keys) && item.keys.length > 0) {
    return !item.keys.some(k => String(k || '').endsWith('__asrama'));
  }
  return false;
}

function resolveOfficialNameForPrint(roleKey, officialNames) {
  const src = (officialNames && typeof officialNames === 'object') ? officialNames : {};
  const fieldMap = {
    lurah: 'lurahNama',
    kepesantrenan: 'kepesantrenanNama',
    keamanan: 'keamananNama',
    kesiswaan_mdnu: 'kesiswaanMdnuNama',
  };
  const field = fieldMap[roleKey];
  if (!field) return '';
  const cleaned = String(src[field] || '').trim();
  if (!cleaned) return '';
  if (GENERIC_OFFICIAL_LABELS.has(cleaned.toLowerCase())) return '';
  return cleaned;
}

let currentPrintSuratId = null;

function escapePrintHtml(str) {
  if (typeof escapeHtml === 'function') return escapeHtml(str);
  return String(str === undefined || str === null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toRomanMonth(monthNum) {
  const m = Number(monthNum) || 0;
  return PRINT_BULAN_ROMAWI[m] || '';
}

function formatKelasTingkatSurat(kelasRaw, pinRaw) {
  const code = String(kelasRaw || '').toUpperCase().trim()
    || String(pinRaw || '').toUpperCase().trim().slice(0, 3);
  const match = code.match(/^([1-6])\s*([UWA])\s*([A-Z])$/);
  if (!match) return kelasRaw || '-';
  const angka = match[1];
  const hurufTingkat = match[2];
  const paralel = match[3];
  const tingkatMap = {
    U: 'Ulya',
    W: 'Wustho',
    A: 'Awaliyah',
  };
  return `${angka} ${paralel} / ${tingkatMap[hurufTingkat] || hurufTingkat}`;
}

function formatHariTanggalIndo(dateISO) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateISO || ''))) return dateISO || '-';
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const hari = PRINT_HARI_INDO[dt.getUTCDay()] || '';
  const bulan = PRINT_BULAN_INDO[m] || String(m);
  return `${hari}, ${d} ${bulan} ${y}`;
}

function formatTanggalIndo(dateISO) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateISO || ''))) return dateISO || '-';
  const [y, m, d] = dateISO.split('-').map(Number);
  const bulan = PRINT_BULAN_INDO[m] || String(m);
  return `${d} ${bulan} ${y}`;
}

function formatWibStampCompact(iso) {
  const ms = Date.parse(iso || '');
  if (!Number.isFinite(ms)) return '';
  const wib = new Date(ms + 7 * 3600000);
  const dd = String(wib.getUTCDate()).padStart(2, '0');
  const mo = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const hh = String(wib.getUTCHours()).padStart(2, '0');
  const mm = String(wib.getUTCMinutes()).padStart(2, '0');
  return `${dd}/${mo} ${hh}:${mm}`;
}

function resolveSuratDateISO(item) {
  if (item && item.createdAt) {
    const ms = Date.parse(item.createdAt);
    if (Number.isFinite(ms)) {
      const wib = new Date(ms + 7 * 3600000);
      return wib.toISOString().slice(0, 10);
    }
  }
  if (item && /^\d{4}-\d{2}-\d{2}$/.test(String(item.tglMulai || ''))) return item.tglMulai;
  if (typeof window !== 'undefined' && window.PPNURules && window.PPNURules.getWIBTime) {
    return window.PPNURules.getWIBTime().dateISO;
  }
  return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
}

function resolvePrintTemplateType(item) {
  const days = Math.max(1, Number(item && item.totalDays) || 1);
  if (days <= 1) return 'A';
  if (days === 2) return 'B';
  return 'C';
}

function getTemplateACoveredActivities(item) {
  const covered = { jam1: false, jam2: false, jam3: false, subuh: false, tahfidz: false, maghrib: false };
  if (!item) return covered;

  if (Array.isArray(item.keys) && item.keys.length > 0) {
    item.keys.forEach(k => {
      const s = String(k || '');
      if (s.endsWith('__pel1__mdnu')) covered.jam1 = true;
      else if (s.endsWith('__pel2__mdnu')) covered.jam2 = true;
      else if (s.endsWith('__pel3__mdnu')) covered.jam3 = true;
      else if (s.endsWith('__subuh__asrama')) covered.subuh = true;
      else if (s.endsWith('__tahfidz__asrama')) covered.tahfidz = true;
      else if (s.endsWith('__maghrib__asrama')) covered.maghrib = true;
    });
    return covered;
  }

  if (item.modeSesi === 'custom' && Array.isArray(item.sessions)) {
    const set = new Set(item.sessions);
    covered.jam1 = set.has('mdnu_pel1');
    covered.jam2 = set.has('mdnu_pel2');
    covered.jam3 = set.has('mdnu_pel3');
    covered.subuh = set.has('asrama_subuh');
    covered.tahfidz = set.has('asrama_tahfidz');
    covered.maghrib = set.has('asrama_maghrib');
    return covered;
  }

  const startOrd = PRINT_SESSION_ORDER[item.startSesi || 'asrama_subuh'] ?? 0;
  const endOrd = PRINT_SESSION_ORDER[item.endSesi || 'asrama_malam'] ?? 7;
  covered.subuh = startOrd <= PRINT_SESSION_ORDER.asrama_subuh && PRINT_SESSION_ORDER.asrama_subuh <= endOrd;
  covered.tahfidz = startOrd <= PRINT_SESSION_ORDER.asrama_tahfidz && PRINT_SESSION_ORDER.asrama_tahfidz <= endOrd;
  covered.maghrib = startOrd <= PRINT_SESSION_ORDER.asrama_maghrib && PRINT_SESSION_ORDER.asrama_maghrib <= endOrd;
  covered.jam1 = startOrd <= PRINT_SESSION_ORDER.mdnu_pel1 && PRINT_SESSION_ORDER.mdnu_pel1 <= endOrd;
  covered.jam2 = startOrd <= PRINT_SESSION_ORDER.mdnu_pel2 && PRINT_SESSION_ORDER.mdnu_pel2 <= endOrd;
  covered.jam3 = startOrd <= PRINT_SESSION_ORDER.mdnu_pel3 && PRINT_SESSION_ORDER.mdnu_pel3 <= endOrd;
  return covered;
}

function buildSignatureBlockHtml(roleLabel, approvalRec, forceBlanko, blockOpts = {}) {
  const roleKey = blockOpts.roleKey || '';
  const officialName = String(blockOpts.officialName || '').trim();
  const nameLineHtml = officialName
    ? `<div class="izin-sig-line izin-sig-named">${escapePrintHtml(officialName)}</div>`
    : `<div class="izin-sig-line">(...............................)</div>`;

  const isApproved = Boolean(
    !forceBlanko
    && approvalRec
    && approvalRec.status === 'approved'
  );
  if (isApproved) {
    let prefix = 'ACC SAH';
    if (approvalRec.method === 'wa_direct') prefix = 'ACC WA';
    else if (approvalRec.method === 'keamanan_paid') prefix = 'SAH DIGITAL';
    const stampTime = formatWibStampCompact(approvalRec.at);
    const stampText = stampTime ? `${prefix} \u2022 ${stampTime}` : prefix;
    const asset = PRINT_STAMP_ASSETS[roleKey];
    const stampSrc = asset ? resolvePrintStampSrc(roleKey, blockOpts.stampAssets) : '';
    const stampInnerHtml = (asset && stampSrc)
      ? `<img src="${stampSrc}" alt="${escapePrintHtml(asset.alt)}" class="${asset.cls}"><div class="izin-wa-stamp-meta">${escapePrintHtml(stampText)}</div>`
      : `<div class="izin-wa-stamp">${escapePrintHtml(stampText)}</div>`;
    return `
      <div class="izin-sig-col">
        <div class="izin-sig-role">${escapePrintHtml(roleLabel)}</div>
        <div class="izin-sig-space izin-sig-stamped">
          ${stampInnerHtml}
        </div>
        ${nameLineHtml}
      </div>
    `;
  }
  return `
    <div class="izin-sig-col">
      <div class="izin-sig-role">${escapePrintHtml(roleLabel)}</div>
      <div class="izin-sig-space"></div>
      ${nameLineHtml}
    </div>
  `;
}

function buildSingleSuratHtml(item, opts = {}) {
  const forceBlanko = Boolean(opts.forceBlanko);
  const isMdnu = isMdnuPrintScope(item);
  const isPutriScope = isPutriPrintScope(item);
  const isPutriLaju = isPutriScope && isPutriLajuPrint(item);
  const tpl = resolvePrintTemplateType(item);
  const days = Math.max(1, Number(item && item.totalDays) || 1);
  const refDate = (item && /^\d{4}-\d{2}-\d{2}$/.test(String(item.tglMulai || '')))
    ? item.tglMulai
    : resolveSuratDateISO(item);
  const [refYear, refMonth] = refDate.split('-');
  const romanMonth = toRomanMonth(Number(refMonth));
  const noClean = String((item && item.noIzin) || '').trim();
  const nomorHtml = noClean
    ? `<span>${escapePrintHtml(noClean)}</span>/PPNU/${escapePrintHtml(romanMonth)}/${escapePrintHtml(refYear)}`
    : `<span class="izin-blank-num"></span>/PPNU/${escapePrintHtml(romanMonth)}/${escapePrintHtml(refYear)}`;

  const nama = escapePrintHtml((item && (item.nama || item.pin)) || '-');
  const kelasTingkat = escapePrintHtml(formatKelasTingkatSurat(item && item.kelas, item && item.pin));
  const alasan = escapePrintHtml((item && item.alasan) || '-');
  const issueDateText = escapePrintHtml(formatTanggalIndo(resolveSuratDateISO(item)));
  const approvals = (item && item.approvals && typeof item.approvals === 'object') ? item.approvals : {};

  const tujuanLine2 = tpl === 'C'
    ? 'Bapak Kepala MDNU dan Pengelola AMT'
    : 'Bapak Kepala MDNU';
  const recipientHtml = isMdnu
    ? `
        <div class="izin-recipient">
          <div>Kepada Yth.</div>
          <div>Bapak Kepala MDNU</div>
          <div>c.q Bapak Ustadz ____________________</div>
          <div>Di &ndash;</div>
          <div class="izin-tempat">Tempat</div>
        </div>
      `
    : (isPutriScope
        ? `
            <div class="izin-recipient">
              <div>Kepada Yth.</div>
              ${isPutriLaju ? '' : '<div>Pengurus Pondok Putri</div>'}
              <div>Bapak Kepala MDNU</div>
              <div>c.q Bapak Ustadz/Ustadzah ____________________</div>
              <div>Di &ndash;</div>
              <div class="izin-tempat">Tempat</div>
            </div>
          `
        : `
            <div class="izin-recipient">
              <div>Kepada Yth.</div>
              <div>Bapak Ketua Pondok</div>
              <div>${escapePrintHtml(tujuanLine2)}</div>
              <div>c.q Bapak Ustadz ____________________</div>
              <div>Di &ndash;</div>
              <div class="izin-tempat">Tempat</div>
            </div>
          `);

  let durasiPhrase = '1 (Satu) Hari';
  if (tpl === 'B') durasiPhrase = '2 (Dua) Hari';
  else if (tpl === 'C') durasiPhrase = days > 3 ? `3 (tiga) Hari atau lebih (${days} Hari)` : '3 (tiga) Hari atau lebih';
  const kegiatanScopePhrase = (isMdnu || isPutriLaju)
    ? 'kegiatan belajar mengajar di Madrasah Diniyah Nurul Ummah (MDNU) Pondok Pesantren Nurul Ummah'
    : 'kegiatan Pondok Pesantren dan atau kegiatan belajar mengajar di Pondok Pesantren Nurul Ummah';

  let detailTableHtml = '';
  if (tpl === 'A') {
    const hariTgl = escapePrintHtml(formatHariTanggalIndo(item && item.tglMulai));
    detailTableHtml = `
      <table class="izin-detail-table">
        <tr><td class="izin-dt-lbl">Hari, tanggal</td><td class="izin-dt-sep">:</td><td>${hariTgl}</td></tr>
        <tr><td class="izin-dt-lbl">Alasan</td><td class="izin-dt-sep">:</td><td>${alasan}</td></tr>
      </table>
    `;
  } else {
    const mulaiTxt = escapePrintHtml(formatHariTanggalIndo(item && item.tglMulai));
    const sampaiTxt = escapePrintHtml(formatHariTanggalIndo((item && item.tglSelesai) || (item && item.tglMulai)));
    detailTableHtml = `
      <table class="izin-detail-table">
        <tr><td class="izin-dt-lbl">Mulai hari, tanggal</td><td class="izin-dt-sep">:</td><td>${mulaiTxt}</td></tr>
        <tr><td class="izin-dt-lbl">Sampai hari, tanggal</td><td class="izin-dt-sep">:</td><td>${sampaiTxt}</td></tr>
        <tr><td class="izin-dt-lbl">Alasan</td><td class="izin-dt-sep">:</td><td>${alasan}</td></tr>
      </table>
    `;
  }

  let activitiesHtml = '';
  if (tpl === 'A') {
    const cov = getTemplateACoveredActivities(item);
    const prPrint = (typeof window !== 'undefined' && window.PPNUAsramaPutriRules) ? window.PPNUAsramaPutriRules : null;
    const isPutriPrint = Boolean(prPrint ? prPrint.isPutri(item && item.pin) : /^(2UB|2WB|1WB)/i.test(String((item && item.pin) || '').trim()));
    const items = isMdnu
      ? [
          { key: 'jam1', text: 'a. JAM I MDNU' },
          { key: 'jam2', text: 'b. JAM II MDNU' },
          { key: 'jam3', text: 'c. JAM III MDNU' },
        ]
      : (isPutriLaju
          ? [
              { key: 'jam1', text: 'a. JAM I MDNU' },
              { key: 'jam2', text: 'b. JAM II MDNU' },
            ]
          : (isPutriPrint
              ? [
                  { key: 'jam1', text: 'a. JAM I MDNU' },
                  { key: 'jam2', text: 'b. JAM II MDNU' },
                  { key: 'subuh', text: 'c. Jamaah Subuh Asrama' },
                  { key: 'tahfidz', text: 'd. Tahfidz / Ngaji Pagi' },
                  { key: 'maghrib', text: 'e. Jamaah Maghrib Asrama' },
                ]
              : [
                  { key: 'jam1', text: 'a. JAM I MDNU' },
                  { key: 'jam2', text: 'b. JAM II MDNU' },
                  { key: 'jam3', text: 'c. JAM III MDNU' },
                  { key: 'subuh', text: 'd. Ngaji Asrama Ba\u2019da Subuh' },
                ]));
    activitiesHtml = `
      <div class="izin-activities">
        <div>Meninggalkan Kegiatan (lingkari sesuai kebutuhan) :</div>
        <div class="izin-act-list">
          ${items.map(act => `<div class="izin-act-row"><span class="${cov[act.key] ? 'izin-act-circled' : 'izin-act-plain'}">${escapePrintHtml(act.text)}</span></div>`).join('')}
        </div>
      </div>
    `;
  }

  const keamananRec = (item && item.paymentStatus === 'paid_valid')
    ? { status: 'approved', method: 'keamanan_paid', at: item.validatedAt || item.updatedAt || item.createdAt || '' }
    : null;

  const officialNames = (opts && opts.officialNames && typeof opts.officialNames === 'object')
    ? opts.officialNames
    : (typeof getNormalizedIzinApprovalConfig === 'function' ? getNormalizedIzinApprovalConfig() : {});

  const makeSig = (roleLabel, approvalRec, roleKey) => buildSignatureBlockHtml(
    roleLabel,
    approvalRec,
    forceBlanko,
    { roleKey, officialName: resolveOfficialNameForPrint(roleKey, officialNames), stampAssets: opts && opts.stampAssets }
  );

  let signaturesHtml = '';
  if (isMdnu) {
    signaturesHtml = `
      <div class="izin-sig-grid izin-sig-single">
        <div></div>
        ${makeSig('Kesiswaan MDNU', keamananRec, 'kesiswaan_mdnu')}
      </div>
    `;
  } else if (isPutriScope) {
    signaturesHtml = `
      <div class="izin-sig-grid izin-sig-single">
        <div></div>
        ${makeSig('Pengurus Putri', keamananRec, 'pengurus_putri')}
      </div>
    `;
  } else if (tpl === 'A') {
    signaturesHtml = `
      <div class="izin-sig-grid izin-sig-single">
        <div></div>
        ${makeSig('Keamanan', keamananRec, 'keamanan')}
      </div>
    `;
  } else if (tpl === 'B') {
    signaturesHtml = `
      <div class="izin-sig-grid izin-sig-dual">
        ${makeSig('Ketua Pondok', approvals.lurah, 'lurah')}
        ${makeSig('Keamanan', keamananRec, 'keamanan')}
      </div>
    `;
  } else {
    signaturesHtml = `
      <div class="izin-sig-grid izin-sig-dual">
        ${makeSig('Bidang Kepesantrenan', approvals.kepesantrenan, 'kepesantrenan')}
        ${makeSig('Ketua Pondok', approvals.lurah, 'lurah')}
      </div>
    `;
  }

  return `
    <article class="izin-surat-card" data-template="${tpl}" data-scope="${isMdnu ? 'mdnu' : (isPutriScope ? 'putri' : 'asrama')}">
      <div class="izin-surat-inner">
        <div class="izin-header-meta">
          <table class="izin-hdr-table">
            <tr><td class="izin-hdr-lbl">Nomor</td><td class="izin-hdr-sep">:</td><td>${nomorHtml}</td></tr>
            <tr><td class="izin-hdr-lbl">Hal</td><td class="izin-hdr-sep">:</td><td><strong>Permohonan Izin</strong></td></tr>
          </table>
        </div>

        ${recipientHtml}

        <div class="izin-salam"><em>Assalamu\u2019alaikum Wr. Wb.</em></div>

        <div class="izin-intro">Dengan ini kami beritahukan bahwa siswa di bawah ini :</div>
        <table class="izin-detail-table izin-identity-table">
          <tr><td class="izin-dt-lbl">Nama</td><td class="izin-dt-sep">:</td><td><strong>${nama}</strong></td></tr>
          <tr><td class="izin-dt-lbl">Kelas/Tingkat</td><td class="izin-dt-sep">:</td><td>${kelasTingkat}</td></tr>
        </table>

        <p class="izin-paragraph">
          Mohon izin tidak dapat mengikuti ${kegiatanScopePhrase} selama <strong>${escapePrintHtml(durasiPhrase)}</strong> yaitu pada:
        </p>

        ${detailTableHtml}
        ${activitiesHtml}

        <p class="izin-paragraph">
          Demikian permohonan izin ini kami sampaikan, atas perhatiannya kami ucapkan terima kasih.
        </p>

        <div class="izin-salam"><em>Wassalamu\u2019alaikum Wr. Wb.</em></div>

        <div class="izin-date-right">Yogyakarta, ${issueDateText}</div>

        ${signaturesHtml}
      </div>
    </article>
  `;
}

function buildA4TwoUpPrintHtml(item, opts = {}) {
  const single = buildSingleSuratHtml(item, opts);
  return `
    <div class="izin-print-sheet">
      <div class="izin-print-half">${single}</div>
      <div class="izin-print-cutline" aria-hidden="true"></div>
      <div class="izin-print-half">${single}</div>
    </div>
  `;
}

function getPrintTemplateLabel(item) {
  if (isMdnuPrintScope(item)) {
    const days = Math.max(1, Number(item && item.totalDays) || 1);
    return `Jalur MDNU (Laju) \u2022 ${days} Hari (TTD Kesiswaan MDNU)`;
  }
  if (isPutriPrintScope(item)) {
    const days = Math.max(1, Number(item && item.totalDays) || 1);
    return `Jalur Putri (Tanpa Bot) \u2022 ${days} Hari (TTD Pengurus Putri)`;
  }
  const tpl = resolvePrintTemplateType(item);
  if (tpl === 'A') return 'Template A \u2022 1 Hari (TTD Keamanan)';
  if (tpl === 'B') return 'Template B \u2022 2 Hari (TTD Ketua Pondok & Keamanan)';
  return 'Template C \u2022 >= 3 Hari (TTD Bidang Kepesantrenan & Ketua Pondok)';
}

function renderPrintSuratPreview() {
  if (!currentPrintSuratId || typeof suratIzinMap === 'undefined') return;
  const item = suratIzinMap[currentPrintSuratId];
  if (!item) return;

  const forceBlanko = Boolean(document.getElementById('chkPrintBlankoTtd')?.checked);
  const html = buildA4TwoUpPrintHtml(item, { forceBlanko });

  const previewHost = document.getElementById('printSuratPreviewHost');
  const printMount = document.getElementById('izinPrintMount');
  const tplBadge = document.getElementById('printSuratTemplateBadge');
  const titleEl = document.getElementById('printSuratTitle');

  if (previewHost) previewHost.innerHTML = html;
  if (printMount) printMount.innerHTML = html;
  if (tplBadge) tplBadge.textContent = getPrintTemplateLabel(item);
  if (titleEl) {
    const noTxt = item.noIzin ? `No. ${item.noIzin} \u2022 ` : '';
    titleEl.textContent = `Cetak Surat Izin \u2022 ${noTxt}${item.nama || item.pin}`;
  }
}

function openPrintSuratIzin(izinId) {
  if (typeof suratIzinMap === 'undefined' || !suratIzinMap[izinId]) {
    if (typeof showToast === 'function') showToast('Data surat izin tidak ditemukan.', '⚠️');
    return;
  }
  currentPrintSuratId = izinId;
  const item = suratIzinMap[izinId];
  const modal = document.getElementById('modalPrintSuratIzin');
  if (!modal) return;

  const chk = document.getElementById('chkPrintBlankoTtd');
  if (chk) chk.checked = false;

  renderPrintSuratPreview();
  modal.classList.remove('hidden');
}

function togglePrintBlankoMode() {
  renderPrintSuratPreview();
}

function closeModalPrintSuratIzin() {
  const modal = document.getElementById('modalPrintSuratIzin');
  if (modal) modal.classList.add('hidden');
}

function triggerPrintSuratIzin() {
  renderPrintSuratPreview();
  window.print();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    PRINT_STAMP_ASSETS,
    setPengurusPrintAssets,
    clearPengurusPrintAssetsCache,
    isMdnuPrintScope,
    isPutriPrintScope,
    resolveOfficialNameForPrint,
    toRomanMonth,
    formatKelasTingkatSurat,
    formatHariTanggalIndo,
    formatTanggalIndo,
    resolvePrintTemplateType,
    getPrintTemplateLabel,
    getTemplateACoveredActivities,
    buildSingleSuratHtml,
    buildA4TwoUpPrintHtml,
  };
}
