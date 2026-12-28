/**
 * session-cell-eval.js - Evaluasi Sel Harian (Asrama & MDNU), Cuti & Dispensasi
 */
const PPNURulesCellEval = {
  /**
   * Cek apakah tanggal berada pada periode historis yang sudah diklarifikasi (s.d. Oktober 2026)
   * sehingga nilai 'LIBUR' di database tetap dihormati (tidak ditimpa menjadi 'A').
   * @param {string} dateISO - 'YYYY-MM-DD'
   * @returns {boolean}
   */
  respectsStoredLibur(dateISO) {
    return Boolean(dateISO && dateISO <= '2026-10-31');
  },

  /**
   * Cek apakah suatu sel berasal dari input/ubah manual (override portal atau input Desember+ tanpa jam scan).
   * @param {string|undefined} ovrVal
   * @param {string} dateISO
   * @param {string|undefined} rawVal
   * @param {string|undefined} timeVal
   * @returns {boolean}
   */
  isManualCell(ovrVal, dateISO, rawVal, timeVal) {
    if (ovrVal !== undefined && ovrVal !== '-' && ovrVal !== 'LIBUR' && ovrVal !== 'BELUM') {
      return true;
    }
    return Boolean(
      dateISO &&
      dateISO >= '2026-12-01' &&
      rawVal &&
      rawVal !== '-' &&
      rawVal !== 'LIBUR' &&
      rawVal !== 'BELUM' &&
      !timeVal
    );
  },

  /**
   * Cek apakah suatu sesi pada tanggal tertentu sudah memiliki data input manual/scan.
   * Mencegah vonis Alpha ('A') palsu pada Desember 2026+ saat menunggu input manual.
   * @param {Object} matrix
   * @param {Object} manualCellOverrides
   * @param {string} dateISO
   * @param {'asrama'|'mdnu'} category
   * @param {string} sessionKey
   * @returns {boolean}
   */
  isRealSessionPresence(val, timeVal) {
    if (timeVal) return true;
    const v = String(val || '').toUpperCase().trim();
    return v === 'H' || v === 'A' || v === 'T';
  },

  hasSessionDataOnDate(matrix, manualCellOverrides, dateISO, category, sessionKey, opts = {}) {
    const excludePutri = Boolean(opts && opts.excludePutri);
    const onlyPutri = Boolean(opts && opts.onlyPutri);
    const isPutriPin = (p) => /^(2UB|2WB|1WB)/.test(String(p || '').toUpperCase().trim());
    if (matrix) {
      for (const pin in matrix) {
        if (excludePutri && isPutriPin(pin)) continue;
        if (onlyPutri && !isPutriPin(pin)) continue;
        const day = matrix[pin] && matrix[pin][dateISO];
        if (!day) continue;
        const val = day[sessionKey];
        const tVal = day[`${sessionKey}_time`];
        if (this.isRealSessionPresence(val, tVal)) {
          return true;
        }
      }
    }
    if (manualCellOverrides) {
      const needle = `__${dateISO}__${sessionKey}__${category}`;
      for (const k in manualCellOverrides) {
        const kPin = String(k).split('__')[0];
        if (excludePutri && isPutriPin(kPin)) continue;
        if (onlyPutri && !isPutriPin(kPin)) continue;
        if (k.endsWith(needle) && this.isRealSessionPresence(manualCellOverrides[k], '')) return true;
      }
    }
    return false;
  },

  hasClassSessionDataOnDate(matrix, manualCellOverrides, dateISO, classPrefix, category, sessionKey) {
    const prefix = String(classPrefix || '').toUpperCase().trim();
    if (!prefix) return false;
    if (matrix) {
      for (const pin in matrix) {
        if (!String(pin).toUpperCase().startsWith(prefix)) continue;
        const day = matrix[pin] && matrix[pin][dateISO];
        if (!day) continue;
        const val = day[sessionKey];
        const tVal = day[`${sessionKey}_time`];
        if (this.isRealSessionPresence(val, tVal)) {
          return true;
        }
      }
    }
    if (manualCellOverrides) {
      const needle = `__${dateISO}__${sessionKey}__${category}`;
      for (const k in manualCellOverrides) {
        if (k.startsWith(prefix) && k.endsWith(needle) && this.isRealSessionPresence(manualCellOverrides[k], '')) return true;
      }
    }
    return false;
  },

  /**
   * Ekstrak daftar entri cuti milik santri (mendukung format multi-entri cutiSantri[pin][cutiId]
   * sekaligus format tunggal legacy cutiSantri[pin] = { mulai, selesai, alasan }).
   * @param {string} pin
   * @param {Object} cutiSantri
   * @returns {Array<Object>}
   */
  getSantriCutiEntries(pin, cutiSantri = {}) {
    const cleanPin = String(pin || '').toUpperCase().trim();
    if (!cleanPin || !cutiSantri || typeof cutiSantri !== 'object') return [];
    const raw = cutiSantri[cleanPin];
    if (!raw || typeof raw !== 'object') return [];
    if (Array.isArray(raw)) {
      return raw.filter(item => item && typeof item === 'object');
    }
    const entries = [];
    if (typeof raw.mulai === 'string' || typeof raw.selesai === 'string') {
      entries.push(raw);
    }
    Object.entries(raw).forEach(([key, val]) => {
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        entries.push({ ...val, id: val.id || key });
      }
    });
    return entries;
  },

  /**
   * Ambil entri cuti aktif pada tanggal tertentu (atau { legacy: true } untuk status induk 'cuti').
   * Mendukung category 'asrama', 'mdnu', atau 'any' (untuk tampilan badge ringkas).
   * @param {string} pin
   * @param {'asrama'|'mdnu'|'any'} category
   * @param {string} dateISO - 'YYYY-MM-DD'
   * @param {Object} statusSantriAsrama
   * @param {Object} statusSantriMDNU
   * @param {Object} cutiSantri
   * @returns {Object|null}
   */
  getActiveCutiEntry(pin, category, dateISO, statusSantriAsrama = {}, statusSantriMDNU = {}, cutiSantri = {}) {
    const cleanPin = String(pin || '').toUpperCase().trim();
    if (!cleanPin) return null;

    const cat = category === 'any' ? 'any' : (category === 'mdnu' ? 'mdnu' : 'asrama');
    const stAsr = String((statusSantriAsrama && statusSantriAsrama[cleanPin]) || '').toLowerCase().trim();
    const stMdn = String((statusSantriMDNU && statusSantriMDNU[cleanPin]) || '').toLowerCase().trim();
    if (stAsr === 'boyong' || stMdn === 'boyong') return null;

    const isLegacyCatCuti = (cat === 'any')
      ? (stAsr === 'cuti' || stMdn === 'cuti')
      : ((cat === 'mdnu' ? stMdn : stAsr) === 'cuti');
    const entries = this.getSantriCutiEntries(cleanPin, cutiSantri);
    const isoRe = /^\d{4}-\d{2}-\d{2}$/;
    const validDate = isoRe.test(String(dateISO || ''));

    if (entries.length > 0) {
      for (const info of entries) {
        if (!info || info.deleted) continue;
        const scope = String(info.scope || 'both').toLowerCase().trim();
        if (cat !== 'any') {
          if (scope === 'asrama' && cat !== 'asrama') continue;
          if (scope === 'mdnu' && cat !== 'mdnu') continue;
        }

        const mulai = String(info.mulai || '').trim();
        const selesai = String(info.selesai || '').trim();
        const hasMulai = isoRe.test(mulai);
        const hasSelesai = isoRe.test(selesai);

        // Tanpa status induk 'cuti', entri wajib memiliki tanggal mulai valid agar tidak dianggap cuti permanen
        if (!hasMulai && !isLegacyCatCuti) continue;
        if (hasMulai && hasSelesai && selesai < mulai) continue;

        if (!validDate) {
          if (isLegacyCatCuti) return info;
          continue;
        }
        if (hasMulai && dateISO < mulai) continue;
        if (hasSelesai && dateISO > selesai) continue;
        return info;
      }
      return null;
    }

    if (isLegacyCatCuti) {
      const legacyScope = (stAsr === 'cuti' && stMdn === 'cuti') ? 'both' : (stAsr === 'cuti' ? 'asrama' : 'mdnu');
      return { mulai: '', selesai: '', alasan: '', scope: legacyScope, legacy: true };
    }
    return null;
  },

  /**
   * Cek apakah santri berstatus Cuti aktif pada tanggal tertentu untuk kategori asrama/mdnu.
   * Otomatis aktif/habis mengikuti rentang pada cutiSantri tanpa perlu mengubah status induk santri.
   * @param {string} pin
   * @param {'asrama'|'mdnu'} category
   * @param {string} dateISO - 'YYYY-MM-DD'
   * @param {Object} statusSantriAsrama
   * @param {Object} statusSantriMDNU
   * @param {Object} cutiSantri
   * @returns {boolean}
   */
  isSantriCutiOnDate(pin, category, dateISO, statusSantriAsrama = {}, statusSantriMDNU = {}, cutiSantri = {}) {
    return Boolean(this.getActiveCutiEntry(pin, category, dateISO, statusSantriAsrama, statusSantriMDNU, cutiSantri));
  },

  /**
   * Cek apakah santri memiliki dispensasi aktif (KKN / Tugas Pondok) pada tanggal tertentu.
   * @param {string} pin
   * @param {string} dateISO - 'YYYY-MM-DD'
   * @param {Object} dispensasiSantri
   * @returns {Object|null} Objek dispensasi yang aktif atau null
   */
  getDispensasiOnDate(pin, dateISO, dispensasiSantri = {}) {
    const cleanPin = String(pin || '').toUpperCase().trim();
    const list = dispensasiSantri && dispensasiSantri[cleanPin];
    if (!Array.isArray(list) || !dateISO) return null;
    for (const d of list) {
      if (!d) continue;
      if (d.dari && d.sampai) {
        if (dateISO >= d.dari && dateISO <= d.sampai) return d;
      } else if (d.dari && dateISO === d.dari) {
        return d;
      }
    }
    return null;
  },

  /**
   * Evaluasi cerdas status kehadiran santri pada Asrama (Subuh & Malam)
   * Menggabungkan riwayat database, scan fisik, izin resmi, dispensasi laju/KKN, dan cutoff
   */
  getAsramaCell({
    pin,
    dateISO,
    dayOfWeek,
    asramaMatrix = {},
    mdnuMatrix = {},
    manualCellOverrides = {},
    permissionDetailsMap = {},
    specialLiburAsrama = {},
    settingMalamSabtuPerTanggal = {},
    holidaysData = {},
    statusSantriAsrama = {},
    tglMulaiLajuSantri = {},
    tanggalMulaiSantri = {},
    cutiSantri = {},
    dispensasiSantri = {},
  }) {
    const cleanPin = String(pin || '').toUpperCase().trim();
    const isPutri = cleanPin.startsWith('2UB') || cleanPin.startsWith('2WB') || cleanPin.startsWith('1WB');
    const putriRules = (typeof window !== 'undefined' && window.PPNUAsramaPutriRules) || (typeof PPNUAsramaPutriRules !== 'undefined' ? PPNUAsramaPutriRules : null);
    if (isPutri && dateISO && !(putriRules ? putriRules.isActiveOnDate(dateISO) : dateISO >= '2026-12-01')) {
      return {
        subuh: 'LAJU',
        tahfidz: 'LAJU',
        maghrib: 'LAJU',
        malam: 'LAJU',
        subuh_time: '',
        tahfidz_time: '',
        maghrib_time: '',
        malam_time: '',
        subuh_manual: false,
        tahfidz_manual: false,
        maghrib_manual: false,
        malam_manual: false,
        isLaju: true,
        isPutri: true,
        isCuti: false,
        dispensasi: null
      };
    }
    const is1UA = cleanPin.startsWith('1UA');
    const isLaju = (statusSantriAsrama[cleanPin] === 'laju' || statusSantriAsrama[cleanPin] === 'kantin');
    const tglLaju = tglMulaiLajuSantri[cleanPin];
    const isLajuOnDate = isLaju && (!tglLaju || dateISO >= tglLaju);
    const isCutiAsrama = this.isSantriCutiOnDate(cleanPin, 'asrama', dateISO, statusSantriAsrama, {}, cutiSantri);
    const dispObj = this.getDispensasiOnDate(cleanPin, dateISO, dispensasiSantri);

    const raw = (asramaMatrix[cleanPin] && asramaMatrix[cleanPin][dateISO]) || {};

    // Asrama Putra resmi dimulai per 14 Juli 2026 (tanggal sebelumnya pondok belum mulai / libur total)
    if (dateISO && dateISO < '2026-07-14') {
      return {
        subuh: 'LIBUR',
        tahfidz: 'LIBUR',
        maghrib: 'LIBUR',
        malam: 'LIBUR',
        subuh_time: '',
        tahfidz_time: '',
        maghrib_time: '',
        malam_time: '',
        isLibur: true
      };
    }

    // Evaluasi Santri Baru Mulai Mondok di Tengah Periode:
    // Tanggal sebelum tanggal mulai mondok -> status BELUM (tanda '-') kecuali jika ada rekaman scan fisik
    const tglMulaiAsr = (tanggalMulaiSantri && tanggalMulaiSantri[cleanPin]);
    if (tglMulaiAsr && dateISO < tglMulaiAsr && !raw.subuh_time && !raw.tahfidz_time && !raw.maghrib_time && !raw.malam_time) {
      return {
        subuh: 'BELUM',
        tahfidz: 'BELUM',
        maghrib: 'BELUM',
        malam: 'BELUM',
        subuh_time: '',
        tahfidz_time: '',
        maghrib_time: '',
        malam_time: '',
        isBelum: true
      };
    }

    // Evaluasi khusus Asrama Putri (3 sesi: subuh, tahfidz, maghrib; tanpa asrama malam)
    if (isPutri) {
      const evalPutriSess = (sessKey) => {
        const ovr = manualCellOverrides[`${cleanPin}__${dateISO}__${sessKey}__asrama`];
        const hasIzin = permissionDetailsMap[`${cleanPin}__${dateISO}__${sessKey}__asrama`];
        const isSpecLibur = (specialLiburAsrama && specialLiburAsrama[dateISO]) || this.isSessionHoliday(holidaysData, dateISO, 'asrama', sessKey, { isPutri: true });
        const timeVal = raw[`${sessKey}_time`] || '';
        const isSched = putriRules ? putriRules.isSessionScheduled(sessKey, dayOfWeek) : (sessKey === 'tahfidz' ? (dayOfWeek !== 0 && dayOfWeek !== 5) : true);
        let st = '-';
        if (isSpecLibur) st = 'LIBUR';
        else if (isLajuOnDate) st = 'LAJU';
        else if (ovr !== undefined) st = ovr;
        else if (timeVal) st = 'H';
        else if (isCutiAsrama) st = 'LIBUR';
        else if (raw[sessKey] === 'H' || raw[sessKey] === 'T' || (raw[sessKey] === 'LIBUR' && this.respectsStoredLibur(dateISO))) st = raw[sessKey];
        else if (hasIzin) st = 'I';
        else if (this.respectsStoredLibur(dateISO) && raw[sessKey] && raw[sessKey] !== '-') st = raw[sessKey];
        else if (!isSched) st = 'LIBUR';
        else if (dispObj && !this.respectsStoredLibur(dateISO)) st = 'K';
        else if (raw[sessKey] && raw[sessKey] !== '-' && raw[sessKey] !== '' && raw[sessKey] !== 'LIBUR') st = raw[sessKey];
        else if (this.isSesiBelumLewatBatas(dateISO, sessKey, 'asrama', { isPutri: true })) st = '-';
        else if (dateISO >= '2026-12-01' && !this.hasSessionDataOnDate(asramaMatrix, manualCellOverrides, dateISO, 'asrama', sessKey, { onlyPutri: true })) st = '-';
        else st = 'A';
        return { val: st, time: timeVal, manual: this.isManualCell(ovr, dateISO, raw[sessKey], timeVal) };
      };
      const sSub = evalPutriSess('subuh');
      const sTah = evalPutriSess('tahfidz');
      const sMag = evalPutriSess('maghrib');
      return {
        subuh: sSub.val,
        tahfidz: sTah.val,
        maghrib: sMag.val,
        malam: 'LIBUR',
        subuh_time: sSub.time,
        tahfidz_time: sTah.time,
        maghrib_time: sMag.time,
        malam_time: '',
        subuh_manual: sSub.manual,
        tahfidz_manual: sTah.manual,
        maghrib_manual: sMag.manual,
        malam_manual: false,
        isLaju: isLajuOnDate,
        isPutri: true,
        isCuti: isCutiAsrama,
        dispensasi: dispObj
      };
    }

    const ovrSubuh = manualCellOverrides[`${cleanPin}__${dateISO}__subuh__asrama`];
    const ovrMalam = manualCellOverrides[`${cleanPin}__${dateISO}__malam__asrama`];
    const hasIzinSubuh = permissionDetailsMap[`${cleanPin}__${dateISO}__subuh__asrama`];
    const hasIzinMalam = permissionDetailsMap[`${cleanPin}__${dateISO}__malam__asrama`];
    const isSpecialLiburSubuh = (specialLiburAsrama && specialLiburAsrama[dateISO]) || this.isSessionHoliday(holidaysData, dateISO, 'asrama', 'subuh', { isPutri });
    const isSpecialLiburMalam = (specialLiburAsrama && specialLiburAsrama[dateISO]) || this.isSessionHoliday(holidaysData, dateISO, 'asrama', 'malam', { isPutri });

    // 1. Evaluasi Subuh
    let subuh = '-';
    const subuhTime = raw.subuh_time || '';
    if (isSpecialLiburSubuh) {
      subuh = 'LIBUR';
    } else if (isLajuOnDate) {
      subuh = 'LAJU';
    } else if (ovrSubuh !== undefined) {
      subuh = ovrSubuh;
    } else if (subuhTime) {
      subuh = 'H'; // Scan fisik mesin selalu hadir!
    } else if (isCutiAsrama) {
      subuh = 'LIBUR';
    } else if (raw.subuh === 'H' || raw.subuh === 'T' || (raw.subuh === 'LIBUR' && this.respectsStoredLibur(dateISO))) {
      subuh = raw.subuh;
    } else if (hasIzinSubuh) {
      subuh = 'I';
    } else if (this.respectsStoredLibur(dateISO) && raw.subuh && raw.subuh !== '-') {
      subuh = raw.subuh;
    } else if (isPutri ? (putriRules ? !putriRules.isSessionScheduled('subuh', dayOfWeek) : (dayOfWeek === 0 || dayOfWeek === 5)) : (dayOfWeek === 0 || dayOfWeek === 5)) {
      subuh = 'LIBUR'; // Rutin libur Subuh Jumat (5) & Minggu (0)
    } else if (dispObj && !this.respectsStoredLibur(dateISO)) {
      subuh = 'K';
    } else if (raw.subuh && raw.subuh !== '-' && raw.subuh !== '' && raw.subuh !== 'LIBUR') {
      subuh = raw.subuh;
    } else if (this.isSesiBelumLewatBatas(dateISO, 'subuh', 'asrama')) {
      subuh = '-';
    } else if (dateISO >= '2026-12-01' && !this.hasSessionDataOnDate(asramaMatrix, manualCellOverrides, dateISO, 'asrama', 'subuh', isPutri ? { onlyPutri: true } : { excludePutri: true })) {
      subuh = '-';
    } else {
      subuh = 'A';
    }

    // 2. Evaluasi Malam
    let malam = '-';
    let malamTime = raw.malam_time || '';

    // Resolusi cerdas khusus Jumat malam (Malam Sabtu) - khusus Putra (scan fingerprint)
    if (!isPutri && dayOfWeek === 5 && mdnuMatrix && mdnuMatrix[cleanPin]) {
      const mdnRaw = (mdnuMatrix[cleanPin] && mdnuMatrix[cleanPin][dateISO]) || {};
      const resolved = this.resolveMalamSabtuScans(raw, mdnRaw);
      const targetSlot = (settingMalamSabtuPerTanggal && settingMalamSabtuPerTanggal[dateISO]) || 'pel1';
      if (targetSlot === 'pel1' && resolved.j1) malamTime = resolved.j1;
      else if (targetSlot === 'pel2' && resolved.j2) malamTime = resolved.j2;
      else if (targetSlot === 'pel3' && resolved.j3) malamTime = resolved.j3;
      else if ((targetSlot === 'pel1' && !resolved.j1) || (targetSlot === 'pel2' && !resolved.j2) || (targetSlot === 'pel3' && !resolved.j3)) {
        malamTime = '';
      }
    }

    const isJadwalMalam = isPutri
      ? (putriRules ? putriRules.isSessionScheduled('malam', dayOfWeek) : (dayOfWeek === 4 || dayOfWeek === 5))
      : (dayOfWeek === 4 || dayOfWeek === 5 || (dayOfWeek === 0 && is1UA));

    if (isSpecialLiburMalam) {
      malam = 'LIBUR';
    } else if (isLajuOnDate) {
      malam = 'LAJU';
    } else if (ovrMalam !== undefined) {
      malam = ovrMalam;
    } else if (malamTime) {
      malam = 'H'; // Scan fisik mesin selalu hadir!
    } else if (isCutiAsrama) {
      malam = 'LIBUR';
    } else if (raw.malam === 'H' || raw.malam === 'T' || (raw.malam === 'LIBUR' && this.respectsStoredLibur(dateISO))) {
      malam = raw.malam;
    } else if (hasIzinMalam) {
      malam = 'I';
    } else if (this.respectsStoredLibur(dateISO) && raw.malam && raw.malam !== '-') {
      malam = raw.malam;
    } else if (!isJadwalMalam) {
      malam = 'LIBUR';
    } else if (dispObj && !this.respectsStoredLibur(dateISO)) {
      malam = 'K';
    } else if (raw.malam && raw.malam !== '-' && raw.malam !== '' && raw.malam !== 'LIBUR') {
      malam = raw.malam;
    } else if (this.isSesiBelumLewatBatas(dateISO, 'malam', 'asrama')) {
      malam = '-';
    } else if (dateISO >= '2026-12-01' && !this.hasSessionDataOnDate(asramaMatrix, manualCellOverrides, dateISO, 'asrama', 'malam', isPutri ? { onlyPutri: true } : { excludePutri: true })) {
      malam = '-';
    } else {
      malam = 'A';
    }

    return {
      subuh,
      tahfidz: 'LIBUR',
      maghrib: 'LIBUR',
      malam,
      subuh_time: subuhTime,
      tahfidz_time: '',
      maghrib_time: '',
      malam_time: malamTime,
      subuh_manual: this.isManualCell(ovrSubuh, dateISO, raw.subuh, subuhTime),
      tahfidz_manual: false,
      maghrib_manual: false,
      malam_manual: this.isManualCell(ovrMalam, dateISO, raw.malam, malamTime),
      isLaju: isLajuOnDate,
      isPutri,
      isCuti: isCutiAsrama,
      dispensasi: dispObj
    };
  },

  /**
   * Evaluasi cerdas status kehadiran santri pada MDNU (Sore, Pel 1, Pel 2, Pel 3)
   */
  getMDNUCell({
    pin,
    dateISO,
    dayOfWeek,
    mdnuMatrix = {},
    asramaMatrix = {},
    manualCellOverrides = {},
    permissionDetailsMap = {},
    settingMalamSabtuPerTanggal = {},
    holidaysData = {},
    tanggalMulaiSantri = {},
    statusSantriMDNU = {},
    cutiSantri = {},
    dispensasiSantri = {},
  }) {
    const cleanPin = String(pin || '').toUpperCase().trim();
    const isPutri = cleanPin.startsWith('2UB') || cleanPin.startsWith('2WB') || cleanPin.startsWith('1WB');
    const classPrefix = cleanPin.substring(0, 3);
    const is1UA = cleanPin.startsWith('1UA');
    const is2WA = cleanPin.startsWith('2WA');
    const raw = (mdnuMatrix[cleanPin] && mdnuMatrix[cleanPin][dateISO]) || {};
    const isCutiMDNU = this.isSantriCutiOnDate(cleanPin, 'mdnu', dateISO, {}, statusSantriMDNU, cutiSantri);
    const dispObj = this.getDispensasiOnDate(cleanPin, dateISO, dispensasiSantri);

    // Evaluasi Santri Baru Mulai Mondok di Tengah Periode:
    const tglMulaiMDNU = (tanggalMulaiSantri && tanggalMulaiSantri[cleanPin]);
    const hasAnyScanMDNU = Boolean(raw.sore_time || raw.pel1_time || raw.pel2_time || raw.pel3_time);
    if (tglMulaiMDNU && dateISO < tglMulaiMDNU && !hasAnyScanMDNU) {
      return {
        sore: 'BELUM',
        pel1: 'BELUM',
        pel2: 'BELUM',
        pel3: 'BELUM',
        sore_time: '',
        pel1_time: '',
        pel2_time: '',
        pel3_time: '',
        isBelum: true
      };
    }

    const isBeforeStart = (dateISO < '2026-07-18');
    const settingMalamSabtu = (settingMalamSabtuPerTanggal && settingMalamSabtuPerTanggal[dateISO]) || 'pel1';

    let resolvedMdn = { j1: '', j2: '', j3: '' };
    if (dayOfWeek === 5 && asramaMatrix && asramaMatrix[cleanPin]) {
      const asrRaw = (asramaMatrix[cleanPin] && asramaMatrix[cleanPin][dateISO]) || {};
      resolvedMdn = this.resolveMalamSabtuScans(asrRaw, raw);
    }

    const res = {
      sore: '-',
      pel1: '-',
      pel2: '-',
      pel3: '-',
      sore_time: raw.sore_time || '',
      pel1_time: raw.pel1_time || '',
      pel2_time: raw.pel2_time || '',
      pel3_time: raw.pel3_time || ''
    };

    ['sore', 'pel1', 'pel2', 'pel3'].forEach(sess => {
      const ovr = manualCellOverrides[`${cleanPin}__${dateISO}__${sess}__mdnu`];
      const hasIzin = permissionDetailsMap[`${cleanPin}__${dateISO}__${sess}__mdnu`];
      let scanTime = raw[`${sess}_time`] || '';

      if (dayOfWeek === 5) {
        if (sess === 'pel1') scanTime = resolvedMdn.j1 || scanTime;
        else if (sess === 'pel2') scanTime = resolvedMdn.j2 || scanTime;
        else if (sess === 'pel3') scanTime = resolvedMdn.j3 || scanTime;
      }

      const isSpecialLibur = this.isSessionHoliday(holidaysData, dateISO, 'mdnu', sess, { isPutri });

      let isScheduled = false;
      if (isPutri) {
        const putriRulesMdn = (typeof window !== 'undefined' && window.PPNUAsramaPutriRules) || (typeof PPNUAsramaPutriRules !== 'undefined' ? PPNUAsramaPutriRules : null);
        if (sess === 'sore' || sess === 'pel3') isScheduled = false;
        else if (dayOfWeek === 4) isScheduled = false;
        else if (dayOfWeek === 5) {
          const fridayPel2Active = putriRulesMdn ? putriRulesMdn.isMdnuFridayKajianActive(dateISO) : (dateISO >= '2026-12-01');
          isScheduled = (sess === 'pel1') || (sess === 'pel2' && fridayPel2Active);
        } else isScheduled = true;
      } else if (sess === 'sore') {
        if ((dayOfWeek === 6 || dayOfWeek === 0) && is1UA) isScheduled = true;
        else if (dayOfWeek === 4 && is2WA) isScheduled = true;
      } else {
        if (dayOfWeek === 4) {
          isScheduled = false; // Kamis malam libur total MDNU
        } else if (dayOfWeek === 5) {
          isScheduled = (sess !== settingMalamSabtu); // Sesi yang dipinjam Asrama adalah LIBUR
        } else {
          isScheduled = true;
        }
      }

      if (isBeforeStart || isSpecialLibur || !isScheduled) {
        res[sess] = 'LIBUR';
        res[`${sess}_time`] = '';
      } else if (ovr !== undefined) {
        res[sess] = ovr;
      } else if (scanTime) {
        res[sess] = 'H'; // Scan fisik mesin selalu hadir!
        res[`${sess}_time`] = scanTime;
      } else if (isCutiMDNU) {
        res[sess] = 'LIBUR';
        res[`${sess}_time`] = '';
      } else if (raw[sess] === 'H' || raw[sess] === 'T' || (raw[sess] === 'LIBUR' && this.respectsStoredLibur(dateISO))) {
        res[sess] = raw[sess];
      } else if (hasIzin) {
        res[sess] = 'I'; // Izin resmi Pos Keamanan / Kesiswaan
      } else if (dispObj && !this.respectsStoredLibur(dateISO)) {
        res[sess] = 'K';
      } else if (raw[sess] && raw[sess] !== '-' && raw[sess] !== '' && (raw[sess] !== 'LIBUR' || this.respectsStoredLibur(dateISO))) {
        res[sess] = raw[sess];
      } else if (dateISO >= '2026-12-01' && (isPutri ? !this.hasClassSessionDataOnDate(mdnuMatrix, manualCellOverrides, dateISO, classPrefix, 'mdnu', sess) : !this.hasSessionDataOnDate(mdnuMatrix, manualCellOverrides, dateISO, 'mdnu', sess, { excludePutri: true }))) {
        res[sess] = 'LIBUR';
        res[`${sess}_time`] = '';
      } else if (this.isSesiBelumLewatBatas(dateISO, sess, 'mdnu')) {
        res[sess] = '-';
      } else {
        res[sess] = 'A';
      }
      res[`${sess}_manual`] = this.isManualCell(ovr, dateISO, raw[sess], res[`${sess}_time`]);
    });
    res.isCuti = isCutiMDNU;
    res.dispensasi = dispObj;

    return res;
  },
};

if (typeof window !== 'undefined' && window.PPNURules) {
  Object.assign(window.PPNURules, PPNURulesCellEval);
  window.SessionRules = window.PPNURules;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = PPNURulesCellEval;
}
