/**
 * storage-adapter.js - Jembatan Data & Multi-Path Atomic Adapter PPNU v2.0
 * Menerapkan 7 Benteng Keamanan Sistem:
 * 1. Multi-Path Atomic Update (anti-stomping race condition antar-ustadz)
 * 2. Gembok Data Historis (Freeze <= 2026-11-30)
 * 3. Evaluasi Reaktif Izin Resmi
 * 4. Standarisasi Format ISO YYYY-MM-DD
 * 5. Sharding Cache Per-Kelas (~50 KB, anti-quota error 5MB di HP)
 * 6. Sanitasi Wajib PIN UPPERCASE
 * 7. Kasta Tertinggi Verifikasi Ustadz & Audit Trail Santri Nakal
 */

const PPNUStorageAdapter = {
  // Batas default penguncian arsip historis (dapat diubah fleksibel via Cloud saat klarifikasi semester)
  DEFAULT_FROZEN_UNTIL_DATE: '2026-11-30',
  FROZEN_UNTIL_DATE: '2026-11-30',

  // Konfigurasi default pemisah periode Semester 1 & Semester 2
  DEFAULT_SEMESTER_CONFIG: {
    activeSemesterId: 'sem1_2026',
    semesters: [
      {
        id: 'sem1_2026',
        label: 'Semester 1 (2026/2027)',
        shortLabel: 'Semester 1',
        asramaStart: '2026-07-14',
        mdnuStart: '2026-07-18',
        endDate: '2026-11-30',
        status: 'closed',
      },
      {
        id: 'sem2_2026',
        label: 'Semester 2 (2026/2027)',
        shortLabel: 'Semester 2',
        asramaStart: '2026-12-01',
        mdnuStart: '2026-12-01',
        endDate: '',
        status: 'upcoming',
      },
    ],
  },

  // Ambang Batas Maksimal Toleransi Alpha Pesantren (15%)
  MAX_ALPHA_TOLERANCE_PERCENT: 15,

  /**
   * Memperbarui batas tanggal freeze dari pengaturan Cloud / Admin
   * @param {string|null} dateISO - Format YYYY-MM-DD, atau null untuk reset ke default
   */
  setFrozenUntilDate(dateISO) {
    if (typeof dateISO === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateISO)) {
      this.FROZEN_UNTIL_DATE = dateISO;
    } else {
      this.FROZEN_UNTIL_DATE = this.DEFAULT_FROZEN_UNTIL_DATE;
    }
    return this.FROZEN_UNTIL_DATE;
  },

  /**
   * Mengambil batas tanggal freeze aktif saat ini
   * @returns {string}
   */
  getFrozenUntilDate() {
    return this.FROZEN_UNTIL_DATE || this.DEFAULT_FROZEN_UNTIL_DATE;
  },

  /**
   * Sanitasi PIN wajib huruf besar tanpa spasi
   * @param {string} pin
   * @returns {string} Contoh: '1UA01'
   */
  sanitizePin(pin) {
    return String(pin || '').toUpperCase().trim().replace(/[.#$\[\]\/\u0000-\u001F\u007F]/g, '');
  },

  /**
   * Cek apakah tanggal termasuk zona beku historis (Juli - Oktober 2026)
   * @param {string} dateISO - Format: YYYY-MM-DD
   * @returns {boolean}
   */
  isDateFrozen(dateISO) {
    if (!dateISO) return false;
    return String(dateISO) <= this.FROZEN_UNTIL_DATE;
  },

  /**
   * Menyusun payload Multi-Path Atomic Update untuk penyimpanan kelas
   * Mencegah bentrokan data ketika 5 Ustadz menyimpan kelas bersamaan
   * 
   * @param {'mdnu'|'asrama'} category - Kategori absensi
   * @param {string} dateISO - Tanggal format YYYY-MM-DD
   * @param {string} sessionKey - 'sore' | 'pel1' | 'pel2' | 'pel3' | 'subuh' | 'malam'
   * @param {Array<{ pin: string, nama?: string, status: string, time?: string, byUstadz?: boolean }>} records
   * @returns {{ updates: Object, santriNakal: Array, error?: string }}
   */
  buildMultiPathClassUpdate(category, dateISO, sessionKey, records = []) {
    // Benteng 2: Tolak keras penulisan pada tanggal lampau yang sudah di-freeze
    if (this.isDateFrozen(dateISO)) {
      throw new Error(`DITOLAK: Tanggal ${dateISO} berada dalam periode historis terkunci (<= ${this.FROZEN_UNTIL_DATE})`);
    }

    const updates = {};
    const santriNakal = [];
    const rootMatrix = (category === 'asrama') ? 'asramaMatrix' : 'mdnuMatrix';

    records.forEach(rec => {
      const pin = this.sanitizePin(rec.pin);
      if (!pin) return;

      const status = String(rec.status || '-').toUpperCase().trim();
      const timeVal = rec.time ? String(rec.time).trim() : '';
      const byUstadz = Boolean(rec.byUstadz);

      // Lewati sel netral yang tidak disentuh ustadz agar tidak mengotori database
      if (status === '-' && !byUstadz) {
        return;
      }

      // Benteng 3: Izin resmi dari permissionDetailsMap tetap reaktif (jangan hardcode ke matriks jika bukan override ustadz)
      if (status === 'I' && !byUstadz) {
        return;
      }

      // Jika ustadz mengembalikan sel ke netral ('-'), hapus status, override & alert penangguhan
      if (status === '-' && byUstadz) {
        updates[`/absensi_ppnu/${rootMatrix}/${pin}/${dateISO}/${sessionKey}`] = null;
        updates[`/absensi_ppnu/manualCellOverrides/${pin}__${dateISO}__${sessionKey}__${category}`] = null;
        updates[`/absensi_ppnu/penangguhanSantri/${dateISO}__${pin}__${sessionKey}`] = null;
        return;
      }

      // 1. Path spesifik sel matriks santri
      updates[`/absensi_ppnu/${rootMatrix}/${pin}/${dateISO}/${sessionKey}`] = status;

      // 2. Path jam scan (jika ada jam tap fisik)
      if (timeVal) {
        updates[`/absensi_ppnu/${rootMatrix}/${pin}/${dateISO}/${sessionKey}_time`] = timeVal;
      }

      // 3. Catatan override ustadz (Kasta tertinggi verifikasi)
      if (byUstadz) {
        updates[`/absensi_ppnu/manualCellOverrides/${pin}__${dateISO}__${sessionKey}__${category}`] = status;
      }

      // 4. Deteksi Audit Trail Santri Nakal (Ada jam tap mesin tapi diubah Alpha/Takzir oleh Ustadz)
      if (timeVal && (status === 'A' || status === 'T') && byUstadz) {
        const alertKey = `${dateISO}__${pin}__${sessionKey}`;
        const nakalData = {
          pin,
          nama: rec.nama || pin,
          tanggal: dateISO,
          sesi: sessionKey,
          kategori: category,
          scanTime: timeVal,
          statusVonis: status,
          waktuDicatat: new Date().toISOString(),
          alasan: status === 'T' ? 'Ditangguhkan Ustadz (Tap tapi tidak ngaji)' : 'Vonis Alpha Ustadz (Bolos kelas)',
        };

        // Salurkan ke meja Pengurus Keamanan
        updates[`/absensi_ppnu/penangguhanSantri/${alertKey}`] = nakalData;
        santriNakal.push(nakalData);
      } else if (byUstadz) {
        // Bersihkan alert lama jika ustadz mengoreksi vonis kembali ke H / I
        updates[`/absensi_ppnu/penangguhanSantri/${dateISO}__${pin}__${sessionKey}`] = null;
      }
    });

    // Metadata update terakhir
    updates['/absensi_ppnu/meta/lastUpdated'] = new Date().toISOString();

    return { updates, santriNakal };
  },

  /**
   * Sharding Cache Lokal Per-Kelas
   * Menyimpan data kelas di localStorage secara terpisah (~50 KB per kelas)
   * Mengeliminasi 100% risiko QuotaExceededError 5MB di browser HP
   * 
   * @param {string} classId - '1UA', '2WA', dll
   * @param {Object} data - Data cache kelas
   */
  saveClassCache(classId, data) {
    if (typeof localStorage === 'undefined') return;
    try {
      const key = `ppnu_cache_class_${this.sanitizePin(classId)}`;
      const payload = {
        timestamp: Date.now(),
        data,
      };
      localStorage.setItem(key, JSON.stringify(payload));
    } catch (e) {
      console.warn('Gagal menyimpan cache lokal kelas:', e);
    }
  },

  /**
   * Membaca Cache Lokal Per-Kelas
   * @param {string} classId
   * @returns {Object|null}
   */
  loadClassCache(classId) {
    if (typeof localStorage === 'undefined') return null;
    try {
      const key = `ppnu_cache_class_${this.sanitizePin(classId)}`;
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed.data || null;
    } catch (e) {
      return null;
    }
  },

  /**
   * Pemformat persentase Alpha 1 desimal (koma Indonesia) & evaluasi ketat < 15%
   * - Bilangan bulat pas tampil tanpa ',0' (misal: 0%, 15%)
   * - Desimal tampil 1 angka di belakang koma (misal: 14,78 -> 14,8%)
   * - Angka asli < 15% dijaga maksimal tampil 14,9% agar warna & angka selalu selaras
   *
   * @param {number} countAlpha
   * @param {number} totalSessions
   * @returns {{ raw: number, value: number, numberText: string, label: string, isOverLimit: boolean }}
   */
  formatAlphaPercent(countAlpha = 0, totalSessions = 0) {
    if (!totalSessions || totalSessions <= 0) {
      return { raw: 0, value: 0, numberText: '0', label: '0%', isOverLimit: false };
    }
    const raw = (countAlpha / totalSessions) * 100;
    const isOverLimit = (countAlpha * 100 >= totalSessions * this.MAX_ALPHA_TOLERANCE_PERCENT);
    let rounded = Math.round(raw * 10) / 10;
    if (!isOverLimit && rounded >= this.MAX_ALPHA_TOLERANCE_PERCENT) {
      rounded = this.MAX_ALPHA_TOLERANCE_PERCENT - 0.1;
    }
    const numberText = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace('.', ',');
    return {
      raw,
      value: rounded,
      numberText,
      label: `${numberText}%`,
      isOverLimit,
    };
  },

  /**
   * Klasifikasi santri yang melewati ambang batas >= 15% Alpha ke 3 tingkat tanpa label SP:
   * - Aman: < 15%
   * - Ringan: 15% <= alpha < 20%
   * - Sedang: 20% <= alpha < 25%
   * - Berat: >= 25% (sub-tag > 30% bila >= 30%)
   *
   * @param {number} countAlpha
   * @param {number} totalSessions
   * @returns {{ tier: string, label: string, rangeLabel: string, isOverLimit: boolean, isOver30: boolean, raw: number, value: number, numberText: string, percentLabel: string }}
   */
  classifyAlphaTier(countAlpha = 0, totalSessions = 0) {
    if (!totalSessions || totalSessions <= 0) {
      return {
        tier: 'aman',
        label: 'Aman',
        rangeLabel: '< 15%',
        isOverLimit: false,
        isOver30: false,
        raw: 0,
        value: 0,
        numberText: '0',
        percentLabel: '0%',
      };
    }

    const isOver15 = (countAlpha * 100 >= totalSessions * this.MAX_ALPHA_TOLERANCE_PERCENT);
    const isOver20 = (countAlpha * 100 >= totalSessions * 20);
    const isOver25 = (countAlpha * 100 >= totalSessions * 25);
    const isOver30 = (countAlpha * 100 >= totalSessions * 30);

    const fmt = this.formatAlphaPercent(countAlpha, totalSessions);
    let displayVal = fmt.value;
    if (!isOver20 && displayVal >= 20) displayVal = 19.9;
    else if (!isOver25 && displayVal >= 25) displayVal = 24.9;
    else if (!isOver30 && displayVal >= 30) displayVal = 29.9;

    const numberText = Number.isInteger(displayVal) ? String(displayVal) : displayVal.toFixed(1).replace('.', ',');
    const percentLabel = `${numberText}%`;

    let tier = 'aman';
    let label = 'Aman';
    let rangeLabel = '< 15%';
    if (!isOver15) {
      tier = 'aman';
      label = 'Aman';
      rangeLabel = '< 15%';
    } else if (isOver25) {
      tier = 'berat';
      label = 'Berat';
      rangeLabel = isOver30 ? '≥ 30%' : '25–30%';
    } else if (isOver20) {
      tier = 'sedang';
      label = 'Sedang';
      rangeLabel = '20–25%';
    } else {
      tier = 'ringan';
      label = 'Ringan';
      rangeLabel = '15–20%';
    }

    return {
      tier,
      label,
      rangeLabel,
      isOverLimit: isOver15,
      isOver30,
      raw: fmt.raw,
      value: displayVal,
      numberText,
      percentLabel,
    };
  },

  /**
   * Membangun daftar key permissionDetailsMap ({PIN}__{YYYY-MM-DD}__{sesi}__{kategori})
   * dengan menghormati gembok freeze, pembebasan asrama santri Laju/Kantin,
   * serta rentang Mulai Sesi s.d. Sampai Sesi lintas hari.
   */
  buildIzinSessionKeys({ pin, startDateISO, endDateISO, modeSesi = 'all', startSesi = 'asrama_subuh', endSesi = 'asrama_malam', sessions = [], isExemptAsrama = false, isPutri = null, frozenUntilDate = null } = {}) {
    const cleanPin = this.sanitizePin(pin);
    if (!cleanPin || !/^\d{4}-\d{2}-\d{2}$/.test(String(startDateISO || ''))) {
      return { keys: [], totalDays: 0, activeDays: 0, skippedFrozenDates: [] };
    }
    const endISO = /^\d{4}-\d{2}-\d{2}$/.test(String(endDateISO || '')) ? endDateISO : startDateISO;
    if (endISO < startDateISO) {
      return { keys: [], totalDays: 0, activeDays: 0, skippedFrozenDates: [] };
    }

    const putriFlag = (isPutri === null || isPutri === undefined)
      ? /^(2UB|2WB|1WB)/.test(cleanPin)
      : Boolean(isPutri);
    const exemptAsr = Boolean(isExemptAsrama);
    const putriRules = (typeof window !== 'undefined' && window.PPNUAsramaPutriRules) || (typeof PPNUAsramaPutriRules !== 'undefined' ? PPNUAsramaPutriRules : null);
    const isAllowedForStudent = (s, curDateISO = '') => {
      if (exemptAsr && s.cat === 'asrama') return false;
      if (putriFlag) {
        if (s.cat === 'asrama') {
          if (s.sess === 'malam') return false;
          return curDateISO ? (putriRules ? putriRules.isActiveOnDate(curDateISO) : curDateISO >= '2026-12-01') : true;
        }
        return (s.id === 'mdnu_pel1' || s.id === 'mdnu_pel2');
      }
      if (s.sess === 'tahfidz' || s.sess === 'maghrib') return false;
      return true;
    };

    const ORDERED_SESSIONS = [
      { id: 'asrama_subuh',   cat: 'asrama', sess: 'subuh',   order: 0 },
      { id: 'asrama_tahfidz', cat: 'asrama', sess: 'tahfidz', order: 1 },
      { id: 'mdnu_sore',      cat: 'mdnu',   sess: 'sore',    order: 2 },
      { id: 'asrama_maghrib', cat: 'asrama', sess: 'maghrib', order: 3 },
      { id: 'mdnu_pel1',      cat: 'mdnu',   sess: 'pel1',    order: 4 },
      { id: 'mdnu_pel2',      cat: 'mdnu',   sess: 'pel2',    order: 5 },
      { id: 'mdnu_pel3',      cat: 'mdnu',   sess: 'pel3',    order: 6 },
      { id: 'asrama_malam',   cat: 'asrama', sess: 'malam',   order: 7 },
    ];
    const orderById = {};
    const byId = {};
    ORDERED_SESSIONS.forEach(s => {
      orderById[s.id] = s.order;
      byId[s.id] = s;
    });

    const isCustom = (modeSesi === 'custom');
    const customPairs = [];
    let startOrder = 0;
    let endOrder = 7;

    if (isCustom) {
      (Array.isArray(sessions) ? sessions : []).forEach(s => {
        const mapped = byId[s];
        if (!mapped) return;
        if (!isAllowedForStudent(mapped)) return;
        customPairs.push(mapped);
      });
    } else {
      startOrder = (orderById[startSesi] !== undefined) ? orderById[startSesi] : 0;
      endOrder = (orderById[endSesi] !== undefined) ? orderById[endSesi] : 7;
      if (startDateISO === endISO && startOrder > endOrder) {
        return { keys: [], totalDays: 0, activeDays: 0, skippedFrozenDates: [] };
      }
    }

    const freeze = frozenUntilDate || this.getFrozenUntilDate();
    const [sy, sm, sd] = startDateISO.split('-').map(Number);
    const [ey, em, ed] = endISO.split('-').map(Number);
    let cur = Date.UTC(sy, sm - 1, sd);
    const stop = Date.UTC(ey, em - 1, ed);

    const keys = [];
    const skippedFrozenDates = [];
    let totalDays = 0;
    let activeDays = 0;

    while (cur <= stop && totalDays < 60) {
      const dateISO = new Date(cur).toISOString().slice(0, 10);
      totalDays++;
      if (freeze && dateISO <= freeze) {
        skippedFrozenDates.push(dateISO);
      } else {
        activeDays++;
        if (isCustom) {
          customPairs.forEach((s) => {
            if (isAllowedForStudent(s, dateISO)) {
              keys.push(`${cleanPin}__${dateISO}__${s.sess}__${s.cat}`);
            }
          });
        } else {
          const dayMin = (dateISO === startDateISO) ? startOrder : 0;
          const dayMax = (dateISO === endISO) ? endOrder : 7;
          ORDERED_SESSIONS.forEach(s => {
            if (s.order >= dayMin && s.order <= dayMax && isAllowedForStudent(s, dateISO)) {
              keys.push(`${cleanPin}__${dateISO}__${s.sess}__${s.cat}`);
            }
          });
        }
      }
      cur += 86400000;
    }

    return { keys, totalDays, activeDays, skippedFrozenDates };
  },

  /**
   * Evaluasi otomatis status kepulangan santri berdasar data fingerprint (*_time) & Hadir ('H')
   * mulai tanggal akhir izin (tglSelesai) s.d. hari ini (todayISO).
   */
  evaluateIzinReturnStatus({ izin, todayISO, asramaMatrix = {}, mdnuMatrix = {} } = {}) {
    function diffDaysISO(fromISO, toISO) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fromISO || '')) || !/^\d{4}-\d{2}-\d{2}$/.test(String(toISO || ''))) return 0;
      const [y1, m1, d1] = fromISO.split('-').map(Number);
      const [y2, m2, d2] = toISO.split('-').map(Number);
      return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
    }

    if (!izin || !izin.keluarPondok) {
      return { code: 'di_pondok', label: 'Izin Di Pondok', isLate: false, daysLate: 0, scanInfo: null };
    }

    const endDate = izin.tglSelesai || izin.tglMulai || todayISO;
    const startDate = izin.tglMulai || endDate;
    const orderByStartId = {
      asrama_subuh: 0,
      asrama_tahfidz: 1,
      mdnu_sore: 2,
      asrama_maghrib: 3,
      mdnu_pel1: 4,
      mdnu_pel2: 5,
      mdnu_pel3: 6,
      asrama_malam: 7,
    };
    const startOrder = (izin.modeSesi !== 'custom' && izin.startSesi && orderByStartId[izin.startSesi] !== undefined)
      ? orderByStartId[izin.startSesi]
      : 0;
    const sessOrderMap = { subuh: 0, tahfidz: 1, sore: 2, maghrib: 3, pel1: 4, pel2: 5, pel3: 6, malam: 7 };

    if (izin.manualReturnedAt) {
      const retDate = String(izin.manualReturnedAt).slice(0, 10);
      const isLate = Boolean(endDate && retDate > endDate);
      const daysLate = isLate ? Math.max(1, diffDaysISO(endDate, retDate)) : 0;
      return {
        code: isLate ? 'kembali_terlambat' : 'kembali_manual',
        label: isLate ? 'Kembali Terlambat (Konfirmasi Pos)' : 'Sudah Kembali (Konfirmasi Pos)',
        isLate,
        daysLate,
        scanInfo: { dateISO: retDate, time: izin.manualReturnedTime || '', source: 'Konfirmasi Pos' },
      };
    }

    const cleanPin = this.sanitizePin(izin.pin);
    const asrDates = (asramaMatrix && asramaMatrix[cleanPin]) || {};
    const mdnDates = (mdnuMatrix && mdnuMatrix[cleanPin]) || {};
    const allDates = Array.from(new Set([...Object.keys(asrDates), ...Object.keys(mdnDates)])).sort();

    const sessLabelMap = {
      subuh: 'Hadir Subuh',
      tahfidz: 'Hadir Tahfidz',
      maghrib: 'Hadir Maghrib',
      malam: 'Hadir Malam',
      sore: 'Hadir Sore',
      pel1: 'Hadir Pel 1',
      pel2: 'Hadir Pel 2',
      pel3: 'Hadir Pel 3',
    };

    let firstHit = null;
    for (let i = 0; i < allDates.length; i++) {
      const dISO = allDates[i];
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dISO)) continue;
      if (dISO < endDate || (todayISO && dISO > todayISO)) continue;

      const minSessOrder = (dISO === startDate && startOrder > 0) ? startOrder : 0;
      const dayHits = [];
      const aRec = asrDates[dISO] || {};
      ['subuh', 'tahfidz', 'maghrib', 'malam'].forEach(sess => {
        if ((sessOrderMap[sess] || 0) < minSessOrder) return;
        const t = String(aRec[`${sess}_time`] || '').trim();
        if (t || aRec[sess] === 'H') {
          dayHits.push({ dateISO: dISO, time: t, source: t ? `Finger (${sess})` : sessLabelMap[sess] });
        }
      });

      const mRec = mdnDates[dISO] || {};
      ['sore', 'pel1', 'pel2', 'pel3'].forEach(sess => {
        if ((sessOrderMap[sess] || 0) < minSessOrder) return;
        const t = String(mRec[`${sess}_time`] || '').trim();
        if (t || mRec[sess] === 'H') {
          dayHits.push({ dateISO: dISO, time: t, source: t ? `Finger (${sess})` : sessLabelMap[sess] });
        }
      });

      if (dayHits.length > 0) {
        dayHits.sort((x, y) => {
          if (x.time && !y.time) return -1;
          if (!x.time && y.time) return 1;
          if (x.time && y.time) return x.time.localeCompare(y.time);
          return 0;
        });
        firstHit = dayHits[0];
        break;
      }
    }

    if (firstHit) {
      if (firstHit.dateISO <= endDate) {
        return { code: 'kembali_tepat', label: 'Sudah Kembali', isLate: false, daysLate: 0, scanInfo: firstHit };
      }
      return {
        code: 'kembali_terlambat',
        label: 'Kembali Terlambat',
        isLate: true,
        daysLate: Math.max(1, diffDaysISO(endDate, firstHit.dateISO)),
        scanInfo: firstHit,
      };
    }

    if (!todayISO || todayISO <= endDate) {
      return { code: 'sedang_diluar', label: 'Sedang Di Luar', isLate: false, daysLate: 0, scanInfo: null };
    }

    return {
      code: 'belum_kembali_telat',
      label: 'Melewati Batas',
      isLate: true,
      daysLate: Math.max(1, diffDaysISO(endDate, todayISO)),
      scanInfo: null,
    };
  },

  /**
   * Kalkulator Cerdas Kedisiplinan Santri: Ambang Batas Ketat < 15% Alpha & Pemulihan
   * Menghitung apakah santri dalam batas aman (< 15%), atau butuh berapa jam hadir lagi berturut-turut
   * 
   * @param {number} totalHadir - Jumlah sesi hadir (H)
   * @param {number} totalIzin - Jumlah sesi izin (I)
   * @param {number} totalAlpha - Jumlah sesi alpha (A)
   * @returns {{ totalSesi: number, alphaPercent: string, alphaPercentNum: number, alphaPercentRaw: number, isSafe: boolean, neededSessions: number, message: string }}
   */
  calculateDisciplineStatus(totalHadir = 0, totalIzin = 0, totalAlpha = 0) {
    const totalSesi = totalHadir + totalIzin + totalAlpha;
    if (totalSesi === 0) {
      return {
        totalSesi: 0,
        alphaPercent: '0',
        alphaPercentNum: 0,
        alphaPercentRaw: 0,
        isSafe: true,
        neededSessions: 0,
        message: 'Belum ada data sesi kegiatan pada bulan ini.',
      };
    }

    const fmt = this.formatAlphaPercent(totalAlpha, totalSesi);
    const isSafe = !fmt.isOverLimit;

    if (isSafe) {
      return {
        totalSesi,
        alphaPercent: fmt.numberText,
        alphaPercentNum: fmt.value,
        alphaPercentRaw: fmt.raw,
        isSafe: true,
        neededSessions: 0,
        message: 'Alhamdulillah, kehadiranmu aman! Terus istiqomah dan pertahankan ngajinya!',
      };
    }

    // Hitung berapa sesi hadir berturut-turut (X) yang dibutuhkan agar:
    // totalAlpha / (totalSesi + X) < 0.15  <=>  100 * totalAlpha < 15 * (totalSesi + X)
    const requiredTotalSessions = Math.floor((totalAlpha * 100) / this.MAX_ALPHA_TOLERANCE_PERCENT) + 1;
    const neededSessions = Math.max(1, requiredTotalSessions - totalSesi);

    return {
      totalSesi,
      alphaPercent: fmt.numberText,
      alphaPercentNum: fmt.value,
      alphaPercentRaw: fmt.raw,
      isSafe: false,
      neededSessions,
      message: `Perhatian: Ketidakhadiranmu mencapai ${fmt.label} (Batas aman < ${this.MAX_ALPHA_TOLERANCE_PERCENT}%). Kamu butuh hadir minimal ${neededSessions} jam pelajaran lagi berturut-turut tanpa alpa agar kehadiranmu kembali aman!`,
    };
  },

};

// Ekspor Browser & Node.js
if (typeof window !== 'undefined') {
  window.PPNUStorageAdapter = PPNUStorageAdapter;
}
if (typeof module !== 'undefined' && module.exports) {
  try {
    Object.assign(PPNUStorageAdapter, require('./semester-period.js'));
  } catch (e) {}
  module.exports = PPNUStorageAdapter;
}
