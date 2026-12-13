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
    return String(pin || '').toUpperCase().trim();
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

      // Jika ustadz mengembalikan sel ke netral ('-'), hapus status & override agar kembali ke evaluasi otomatis
      if (status === '-' && byUstadz) {
        updates[`/absensi_ppnu/${rootMatrix}/${pin}/${dateISO}/${sessionKey}`] = null;
        updates[`/absensi_ppnu/manualCellOverrides/${pin}__${dateISO}__${sessionKey}__${category}`] = null;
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
  buildIzinSessionKeys({ pin, startDateISO, endDateISO, modeSesi = 'all', startSesi = 'asrama_subuh', endSesi = 'asrama_malam', sessions = [], isExemptAsrama = false, frozenUntilDate = null } = {}) {
    const cleanPin = this.sanitizePin(pin);
    if (!cleanPin || !/^\d{4}-\d{2}-\d{2}$/.test(String(startDateISO || ''))) {
      return { keys: [], totalDays: 0, activeDays: 0, skippedFrozenDates: [] };
    }
    const endISO = /^\d{4}-\d{2}-\d{2}$/.test(String(endDateISO || '')) ? endDateISO : startDateISO;
    if (endISO < startDateISO) {
      return { keys: [], totalDays: 0, activeDays: 0, skippedFrozenDates: [] };
    }

    const ORDERED_SESSIONS = [
      { id: 'asrama_subuh', cat: 'asrama', sess: 'subuh', order: 0 },
      { id: 'mdnu_sore',    cat: 'mdnu',   sess: 'sore',  order: 1 },
      { id: 'mdnu_pel1',    cat: 'mdnu',   sess: 'pel1',  order: 2 },
      { id: 'mdnu_pel2',    cat: 'mdnu',   sess: 'pel2',  order: 3 },
      { id: 'mdnu_pel3',    cat: 'mdnu',   sess: 'pel3',  order: 4 },
      { id: 'asrama_malam', cat: 'asrama', sess: 'malam', order: 5 },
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
    let endOrder = 5;

    if (isCustom) {
      (Array.isArray(sessions) ? sessions : []).forEach(s => {
        const mapped = byId[s];
        if (!mapped) return;
        if (isExemptAsrama && mapped.cat === 'asrama') return;
        customPairs.push(mapped);
      });
    } else {
      startOrder = (orderById[startSesi] !== undefined) ? orderById[startSesi] : 0;
      endOrder = (orderById[endSesi] !== undefined) ? orderById[endSesi] : 5;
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
          customPairs.forEach(({ cat, sess }) => {
            keys.push(`${cleanPin}__${dateISO}__${sess}__${cat}`);
          });
        } else {
          const dayMin = (dateISO === startDateISO) ? startOrder : 0;
          const dayMax = (dateISO === endISO) ? endOrder : 5;
          ORDERED_SESSIONS.forEach(s => {
            if (s.order >= dayMin && s.order <= dayMax && !(isExemptAsrama && s.cat === 'asrama')) {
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
      mdnu_sore: 1,
      mdnu_pel1: 2,
      mdnu_pel2: 3,
      mdnu_pel3: 4,
      asrama_malam: 5,
    };
    const startOrder = (izin.modeSesi !== 'custom' && izin.startSesi && orderByStartId[izin.startSesi] !== undefined)
      ? orderByStartId[izin.startSesi]
      : 0;
    const sessOrderMap = { subuh: 0, sore: 1, pel1: 2, pel2: 3, pel3: 4, malam: 5 };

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
      ['subuh', 'malam'].forEach(sess => {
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

  /**
   * Normalisasi konfigurasi semester dari Firebase/cache agar selalu memiliki struktur valid.
   * @param {Object|null} rawConfig
   * @returns {{ activeSemesterId: string, semesters: Array<Object> }}
   */
  normalizeSemesterConfig(rawConfig) {
    const def = this.DEFAULT_SEMESTER_CONFIG;
    const cloneDefault = () => ({
      activeSemesterId: def.activeSemesterId,
      semesters: def.semesters.map(s => ({ ...s })),
    });
    if (!rawConfig || typeof rawConfig !== 'object' || !Array.isArray(rawConfig.semesters) || rawConfig.semesters.length === 0) {
      return cloneDefault();
    }

    const isoRe = /^\d{4}-\d{2}-\d{2}$/;
    const cleanSemesters = rawConfig.semesters
      .filter(s => s && typeof s === 'object' && s.id)
      .map(s => {
        const id = String(s.id).trim();
        const defMatch = def.semesters.find(d => d.id === id) || {};
        const asramaStart = isoRe.test(String(s.asramaStart || '')) ? String(s.asramaStart) : (defMatch.asramaStart || '2026-07-14');
        const mdnuStart = isoRe.test(String(s.mdnuStart || '')) ? String(s.mdnuStart) : (defMatch.mdnuStart || asramaStart);
        const endDate = isoRe.test(String(s.endDate || '')) ? String(s.endDate) : '';
        return {
          id,
          label: String(s.label || defMatch.label || id).trim(),
          shortLabel: String(s.shortLabel || defMatch.shortLabel || s.label || id).trim(),
          asramaStart,
          mdnuStart,
          endDate,
          status: String(s.status || defMatch.status || 'active').trim(),
        };
      });

    if (cleanSemesters.length === 0) return cloneDefault();
    const rawActive = String(rawConfig.activeSemesterId || '').trim();
    const activeValid = cleanSemesters.some(s => s.id === rawActive);
    return {
      activeSemesterId: activeValid ? rawActive : cleanSemesters[0].id,
      semesters: cleanSemesters,
    };
  },

  /**
   * Mengambil objek semester berdasarkan ID.
   * @param {Object|null} config
   * @param {string} semId
   * @returns {Object|null}
   */
  getSemesterById(config, semId) {
    const norm = this.normalizeSemesterConfig(config);
    const target = String(semId || '').trim();
    return norm.semesters.find(s => s.id === target) || null;
  },

  /**
   * Mengambil objek semester aktif saat ini.
   * @param {Object|null} config
   * @returns {Object}
   */
  getActiveSemester(config) {
    const norm = this.normalizeSemesterConfig(config);
    return this.getSemesterById(norm, norm.activeSemesterId) || norm.semesters[0];
  },

  /**
   * Sanitasi nilai periode menjadi key Firebase yang aman (bebas ':', '.', '/', dll).
   * @param {string} periodVal
   * @returns {string}
   */
  sanitizePeriodKey(periodVal) {
    const raw = String(periodVal || 'all').trim();
    if (!raw || raw === 'all') return 'all';
    return raw.replace(/[^a-zA-Z0-9_-]/g, '_');
  },

  /**
   * Format ringkas rentang tanggal Indonesia (mis. "Jul–Nov 2026" atau "14 Jul–30 Nov 2026").
   * @param {string} startISO
   * @param {string} endISO
   * @returns {string}
   */
  formatShortRangeIndo(startISO, endISO) {
    const bln = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const parse = (iso) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return null;
      const [y, m, d] = iso.split('-').map(Number);
      return { y, m, d, mName: bln[m - 1] || String(m) };
    };
    const s = parse(startISO);
    const e = parse(endISO);
    if (!s && !e) return '';
    if (s && !e) return `Mulai ${s.d} ${s.mName} ${s.y}`;
    if (!s && e) return `s.d. ${e.d} ${e.mName} ${e.y}`;
    if (s.y === e.y) return `${s.mName}–${e.mName} ${e.y}`;
    return `${s.mName} ${s.y}–${e.mName} ${e.y}`;
  },

  /**
   * Mengubah nilai periode ('sem:sem1_2026', 'all', atau 'YYYY-MM') menjadi rentang tanggal valid.
   * @param {string} periodVal
   * @param {'asrama'|'mdnu'} category
   * @param {Object|null} config
   * @param {string} todayISO
   * @param {boolean} capAtToday
   */
  resolvePeriodDateRange(periodVal, category = 'asrama', config = null, todayISO = '', capAtToday = true) {
    const norm = this.normalizeSemesterConfig(config);
    const val = String(periodVal || 'all').trim();
    const today = /^\d{4}-\d{2}-\d{2}$/.test(String(todayISO || ''))
      ? String(todayISO)
      : new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);

    const monthNamesFull = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
    ];

    if (val.startsWith('sem:')) {
      const semId = val.slice(4).trim();
      const sem = this.getSemesterById(norm, semId) || this.getActiveSemester(norm);
      const startISO = (category === 'mdnu')
        ? (sem.mdnuStart || sem.asramaStart)
        : (sem.asramaStart || sem.mdnuStart);
      let endISO = sem.endDate || today;
      if (capAtToday && today && endISO > today) endISO = today;
      const ranges = (startISO && endISO && startISO <= endISO)
        ? [{ startISO, endISO, semesterId: sem.id }]
        : [];
      return {
        mode: 'semester',
        label: sem.label,
        shortLabel: sem.shortLabel || sem.label,
        semesterId: sem.id,
        semester: sem,
        ranges,
        minStartISO: startISO || '',
        maxEndISO: endISO || '',
      };
    }

    if (/^\d{4}-\d{2}$/.test(val)) {
      const [yearStr, monthStr] = val.split('-');
      const year = parseInt(yearStr, 10);
      const month = parseInt(monthStr, 10);
      const lastDay = String(new Date(Date.UTC(year, month, 0)).getUTCDate()).padStart(2, '0');
      const startDay = (val === '2026-07') ? (category === 'mdnu' ? '18' : '14') : '01';
      const startISO = `${val}-${startDay}`;
      let endISO = `${val}-${lastDay}`;
      if (capAtToday && today && endISO > today) endISO = today;
      const ranges = (startISO <= endISO) ? [{ startISO, endISO }] : [];
      const monthLabel = `${monthNamesFull[month - 1] || monthStr} ${yearStr}`;
      return {
        mode: 'month',
        label: monthLabel,
        shortLabel: monthLabel,
        semesterId: null,
        semester: null,
        ranges,
        minStartISO: startISO,
        maxEndISO: endISO,
      };
    }

    // Mode Gabungan 1 Tahun ('all'): satukan seluruh semester valid tanpa memasukkan celah libur antar-semester
    const ranges = [];
    norm.semesters.forEach(sem => {
      const startISO = (category === 'mdnu')
        ? (sem.mdnuStart || sem.asramaStart)
        : (sem.asramaStart || sem.mdnuStart);
      let endISO = sem.endDate || today;
      if (capAtToday && today && endISO > today) endISO = today;
      if (startISO && endISO && startISO <= endISO) {
        ranges.push({ startISO, endISO, semesterId: sem.id });
      }
    });
    ranges.sort((a, b) => a.startISO.localeCompare(b.startISO));
    const minStartISO = ranges.length > 0 ? ranges[0].startISO : '';
    const maxEndISO = ranges.length > 0 ? ranges[ranges.length - 1].endISO : '';

    return {
      mode: 'combined',
      label: 'Gabungan 1 Tahun (Sem 1 + Sem 2)',
      shortLabel: 'Gabungan 1 Tahun',
      semesterId: null,
      semester: null,
      ranges,
      minStartISO,
      maxEndISO,
    };
  },

  /**
   * Membangun daftar metadata tanggal urut kronologis untuk periode terpilih.
   * @param {string} periodVal
   * @param {'asrama'|'mdnu'} category
   * @param {Object|null} config
   * @param {string} todayISO
   * @param {boolean} capAtToday
   * @returns {Array<{ dateISO: string, dayOfWeek: number, year: number, month: number, day: number, displayLabel: string }>}
   */
  buildDateMetaForPeriod(periodVal, category = 'asrama', config = null, todayISO = '', capAtToday = true) {
    const resolved = this.resolvePeriodDateRange(periodVal, category, config, todayISO, capAtToday);
    const seen = new Set();
    const out = [];

    resolved.ranges.forEach(r => {
      const [sy, sm, sd] = r.startISO.split('-').map(Number);
      const [ey, em, ed] = r.endISO.split('-').map(Number);
      let cur = Date.UTC(sy, sm - 1, sd);
      const stop = Date.UTC(ey, em - 1, ed);
      let guard = 0;
      while (cur <= stop && guard < 800) {
        const dt = new Date(cur);
        const dateISO = dt.toISOString().slice(0, 10);
        if (!seen.has(dateISO)) {
          seen.add(dateISO);
          const year = dt.getUTCFullYear();
          const month = dt.getUTCMonth() + 1;
          const day = dt.getUTCDate();
          out.push({
            dateISO,
            dayOfWeek: dt.getUTCDay(),
            year,
            month,
            day,
            displayLabel: `${day}/${String(month).padStart(2, '0')}`,
          });
        }
        cur += 86400000;
        guard++;
      }
    });

    out.sort((a, b) => a.dateISO.localeCompare(b.dateISO));
    return out;
  },

  /**
   * Membangun daftar opsi dropdown periode (Bulan Aktif, Semester 1, Semester 2, Gabungan 1 Tahun, & Arsip Bulanan).
   * @param {Object} params
   * @returns {Array<{ value: string, label: string, group: string }>}
   */
  buildPeriodDropdownOptions({ config = null, todayISO = '', frozenUntilDate = null, includeMonths = true, includeCombined = true } = {}) {
    const norm = this.normalizeSemesterConfig(config);
    const today = /^\d{4}-\d{2}-\d{2}$/.test(String(todayISO || ''))
      ? String(todayISO)
      : new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
    const freeze = frozenUntilDate || this.getFrozenUntilDate();
    const curYear = parseInt(today.slice(0, 4), 10) || 2026;
    const curMonth = parseInt(today.slice(5, 7), 10) || 12;

    const monthNamesFull = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
    ];
    const months = [];
    for (let y = curYear; y >= 2026; y--) {
      const mStart = (y === curYear) ? curMonth : 12;
      const mEnd = (y === 2026) ? 7 : 1;
      for (let m = mStart; m >= mEnd; m--) {
        const key = `${y}-${String(m).padStart(2, '0')}`;
        const lastDay = String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0');
        const monthEndISO = `${key}-${lastDay}`;
        const isLocked = Boolean(freeze && monthEndISO <= freeze);
        const baseLabel = `${monthNamesFull[m - 1]} ${y}`;
        months.push({
          key,
          baseLabel,
          isLocked,
          isLatest: (y === curYear && m === curMonth),
        });
      }
    }

    const options = [];
    if (includeMonths && months.length > 0) {
      const first = months[0];
      options.push({
        value: first.key,
        label: `${first.baseLabel} (Bulan Berjalan)${first.isLocked ? ' (Terkunci)' : ''}`,
        group: 'active_month',
      });
    }

    const activeSem = this.getActiveSemester(norm);
    const activeRangeTxt = this.formatShortRangeIndo(activeSem.asramaStart, activeSem.endDate);
    options.push({
      value: `sem:${activeSem.id}`,
      label: `⭐ ${activeSem.shortLabel || activeSem.label}${activeRangeTxt ? ` (${activeRangeTxt})` : ''} — Aktif`,
      group: 'semester',
    });

    norm.semesters.forEach(sem => {
      if (sem.id === activeSem.id) return;
      const rangeTxt = this.formatShortRangeIndo(sem.asramaStart, sem.endDate);
      let prefix = '📘';
      let suffix = '';
      if (sem.status === 'closed') {
        prefix = '📦';
        suffix = ' (Arsip)';
      } else if (sem.status === 'upcoming') {
        prefix = '🗓️';
        suffix = ' (Belum Mulai)';
      }
      options.push({
        value: `sem:${sem.id}`,
        label: `${prefix} ${sem.shortLabel || sem.label}${rangeTxt ? ` (${rangeTxt})` : ''}${suffix}`,
        group: 'semester',
      });
    });

    if (includeCombined) {
      options.push({
        value: 'all',
        label: '📊 Gabungan 1 Tahun (Sem 1 + Sem 2)',
        group: 'combined',
      });
    }

    if (includeMonths) {
      for (let i = 1; i < months.length; i++) {
        const m = months[i];
        options.push({
          value: m.key,
          label: `${m.baseLabel}${m.isLocked ? ' (Terkunci)' : ''}`,
          group: 'month',
        });
      }
    }

    return options;
  },

  /**
   * Menghitung rekap snapshot final suatu semester untuk seluruh santri non-boyong.
   * Dipakai baik saat tutup semester (Node/Admin) maupun tombol Perbarui Snapshot Semester 1.
   */
  computeSemesterSnapshot({
    semester,
    santriList = [],
    asramaMatrix = {},
    mdnuMatrix = {},
    manualCellOverrides = {},
    permissionDetailsMap = {},
    specialLiburAsrama = {},
    settingMalamSabtuPerTanggal = {},
    holidaysData = {},
    statusSantriAsrama = {},
    statusSantriMDNU = {},
    tglMulaiLajuSantri = {},
    tanggalMulaiSantri = {},
    cutiSantri = {},
    dispensasiSantri = {},
    rulesLib = null,
    todayISO = '',
  } = {}) {
    const rules = rulesLib || (typeof window !== 'undefined' && window.PPNURules ? window.PPNURules : null);
    if (!rules) {
      throw new Error('PPNURules tidak tersedia untuk menghitung snapshot semester.');
    }
    const sem = semester || this.DEFAULT_SEMESTER_CONFIG.semesters[0];
    const semPeriodVal = `sem:${sem.id}`;
    const singleSemConfig = { activeSemesterId: sem.id, semesters: [sem] };
    const asramaDates = this.buildDateMetaForPeriod(semPeriodVal, 'asrama', singleSemConfig, todayISO, Boolean(todayISO));
    const mdnuDates = this.buildDateMetaForPeriod(semPeriodVal, 'mdnu', singleSemConfig, todayISO, Boolean(todayISO));

    const students = {};
    let count = 0;

    (santriList || []).forEach(s => {
      if (!s || !s.pin || s.pin === '-') return;
      const pin = this.sanitizePin(s.pin);
      const statusAsrama = String((statusSantriAsrama && statusSantriAsrama[pin]) || s.status || 'mukim').toLowerCase().trim();
      const statusMDNU = String((statusSantriMDNU && statusSantriMDNU[pin]) || s.status || 'mukim').toLowerCase().trim();
      if (statusAsrama === 'boyong' || statusMDNU === 'boyong' || s.status === 'boyong') return;

      const isKantin = (statusAsrama === 'kantin');
      const isLaju = (statusAsrama === 'laju' || isKantin);
      const hasMidSemesterLaju = Boolean(tglMulaiLajuSantri && tglMulaiLajuSantri[pin]);

      // 1. MDNU
      let mdnH = 0, mdnI = 0, mdnA = 0, mdnT = 0;
      mdnuDates.forEach(d => {
        const cell = rules.getMDNUCell({
          pin,
          dateISO: d.dateISO,
          dayOfWeek: d.dayOfWeek,
          mdnuMatrix,
          asramaMatrix,
          manualCellOverrides,
          permissionDetailsMap,
          settingMalamSabtuPerTanggal,
          holidaysData,
          tanggalMulaiSantri,
          statusSantriMDNU,
          cutiSantri,
          dispensasiSantri,
        });
        ['sore', 'pel1', 'pel2', 'pel3'].forEach(sesi => {
          const v = cell[sesi];
          if (v === 'H') mdnH++;
          else if (v === 'I') mdnI++;
          else if (v === 'A') mdnA++;
          else if (v === 'T') mdnT++;
        });
      });
      const mdnDisc = this.calculateDisciplineStatus(mdnH, mdnI, mdnA + mdnT);

      // 2. Asrama
      let asrH = 0, asrI = 0, asrA = 0, asrT = 0;
      if (!isLaju || hasMidSemesterLaju) {
        asramaDates.forEach(d => {
          const cell = rules.getAsramaCell({
            pin,
            dateISO: d.dateISO,
            dayOfWeek: d.dayOfWeek,
            asramaMatrix,
            mdnuMatrix,
            manualCellOverrides,
            permissionDetailsMap,
            specialLiburAsrama,
            settingMalamSabtuPerTanggal,
            holidaysData,
            statusSantriAsrama,
            tglMulaiLajuSantri,
            tanggalMulaiSantri,
            cutiSantri,
            dispensasiSantri,
          });
          ['subuh', 'malam'].forEach(sesi => {
            const v = cell[sesi];
            if (v === 'H') asrH++;
            else if (v === 'I') asrI++;
            else if (v === 'A') asrA++;
            else if (v === 'T') asrT++;
          });
        });
      }
      const asrCalc = this.calculateDisciplineStatus(asrH, asrI, asrA + asrT);
      const isExemptFull = isLaju && !hasMidSemesterLaju;
      const asrIsSafe = isExemptFull ? true : asrCalc.isSafe;
      const asrNeeded = isExemptFull ? 0 : asrCalc.neededSessions;

      const kelas = s.kelas || (pin.length >= 3 ? pin.substring(0, 3) : '-');
      students[pin] = {
        pin,
        nama: s.nama || s.name || pin,
        kelas,
        kamar: s.kamar || '-',
        statusAsrama,
        statusMDNU,
        isLaju,
        isKantin,
        hasMidSemesterLaju,
        asrama: {
          hadir: asrH,
          izin: asrI,
          alpha: asrA,
          takzir: asrT,
          totalSesi: asrCalc.totalSesi,
          alphaPercent: asrCalc.alphaPercent,
          alphaPercentNum: asrCalc.alphaPercentNum,
          isSafe: asrIsSafe,
          neededSessions: asrNeeded,
        },
        mdnu: {
          hadir: mdnH,
          izin: mdnI,
          alpha: mdnA,
          takzir: mdnT,
          totalSesi: mdnDisc.totalSesi,
          alphaPercent: mdnDisc.alphaPercent,
          alphaPercentNum: mdnDisc.alphaPercentNum,
          isSafe: mdnDisc.isSafe,
          neededSessions: mdnDisc.neededSessions,
        },
        isNaikKelasAman: mdnDisc.isSafe && asrIsSafe,
      };
      count++;
    });

    return {
      semesterId: sem.id,
      label: sem.label || sem.shortLabel || sem.id,
      asramaStart: sem.asramaStart || '2026-07-14',
      mdnuStart: sem.mdnuStart || '2026-07-18',
      endDate: sem.endDate || '2026-11-30',
      createdAt: new Date().toISOString(),
      totalSantri: count,
      students,
    };
  },
};

// Ekspor Browser & Node.js
if (typeof window !== 'undefined') {
  window.PPNUStorageAdapter = PPNUStorageAdapter;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = PPNUStorageAdapter;
}
