/**
 * storage-adapter.js - Jembatan Data & Multi-Path Atomic Adapter PPNU v2.0
 * Menerapkan 7 Benteng Keamanan Sistem:
 * 1. Multi-Path Atomic Update (anti-stomping race condition antar-ustadz)
 * 2. Gembok Data Historis (Freeze <= 2026-10-31)
 * 3. Evaluasi Reaktif Izin Resmi
 * 4. Standarisasi Format ISO YYYY-MM-DD
 * 5. Sharding Cache Per-Kelas (~50 KB, anti-quota error 5MB di HP)
 * 6. Sanitasi Wajib PIN UPPERCASE
 * 7. Kasta Tertinggi Verifikasi Ustadz & Audit Trail Santri Nakal
 */

const PPNUStorageAdapter = {
  // Batas default penguncian arsip historis (dapat diubah fleksibel via Cloud saat klarifikasi semester)
  DEFAULT_FROZEN_UNTIL_DATE: '2026-10-31',
  FROZEN_UNTIL_DATE: '2026-10-31',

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
  module.exports = PPNUStorageAdapter;
}
