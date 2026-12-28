/**
 * session-rules.js - Modul Resmi Aturan Waktu & Logika Sesi PPNU Absensi v2.0
 * Berisi seluruh logika bisnis pesantren: jam cutoff, Malam Sabtu, status santri (Laju/Kantin/Boyong/Takzir/Dispensasi KKN),
 * pemutihan libur khusus, konversi zona waktu WIB, dan prioritas Hadir > Izin.
 */

const PPNURules = {
  // Batas Penguncian Data Historis
  FROZEN_UNTIL_DATE: '2026-11-30',

  // Definisi Sesi Asrama
  ASRAMA_SESSIONS: {
    subuh: {
      key: 'subuh',
      name: 'Subuh',
      startTime: '05:00',
      cutoffTime: '06:30',
      offDays: [0, 5], // 0: Minggu, 5: Jumat (Libur Rutin)
    },
    malam: {
      key: 'malam',
      name: 'Malam',
      startTime: '18:30',
      cutoffTime: '23:00', // Rutin (Kamis malam / Malam Jumat)
      activeDays: [4, 5],  // 4: Kamis malam, 5: Jumat malam (Malam Sabtu)
      specialSchedule: {
        '1UA': [0],        // Hari Minggu malam aktif jam 21:00 - 22:30
      },
    },
  },

  // Definisi Sesi MDNU
  MDNU_SESSIONS: {
    sore: {
      key: 'sore',
      name: 'Sore',
      startTime: '15:00',
      cutoffTime: '18:00',
      classSchedule: {
        '1UA': [0, 6], // Minggu & Sabtu (15:00 - 18:00)
        '2WA': [4],    // Kamis (15:00 - 18:00)
      },
    },
    pel1: {
      key: 'pel1',
      name: 'Pelajaran 1',
      startTime: '18:30',
      cutoffTime: '19:40',
    },
    pel2: {
      key: 'pel2',
      name: 'Pelajaran 2',
      startTime: '19:40',
      cutoffTime: '21:00',
    },
    pel3: {
      key: 'pel3',
      name: 'Pelajaran 3',
      startTime: '21:00',
      cutoffTime: '22:30',
    },
  },

  // Pemetaan Jenjang Kelas Resmi MDNU PPNU
  CLASS_NAMES: {
    '2AA': 'Kelas 2 Awwaliyah (2AA)',
    '1WA': 'Kelas 1 Wustho (1WA)',
    '2WA': 'Kelas 2 Wustho (2WA)',
    '1UA': 'Kelas 1 Ulya (1UA)',
    '2UA': 'Kelas 2 Ulya (2UA)',
    '2UB': 'Kelas 2 Ulya B (2UB)',
    '2WB': 'Kelas 2 Wustho B (2WB)',
    '1WB': 'Kelas 1 Wustho B (1WB)',
  },

  /**
   * Mengambil nama lengkap jenjang kelas ramah santri
   * @param {string} classCode - '1UA', '2WA', dll
   * @returns {string} Contoh: 'Kelas 1 Ulya (1UA)'
   */
  getClassName(classCode = '') {
    const clean = String(classCode).toUpperCase().trim();
    return this.CLASS_NAMES[clean] || (clean ? `Kelas ${clean}` : '-');
  },


  _serverOffsetMs: 0,

  setServerOffsetMs(offset) {
    if (typeof offset === 'number' && !isNaN(offset)) {
      this._serverOffsetMs = offset;
    }
  },

  getNow() {
    return new Date(Date.now() + this._serverOffsetMs);
  },

  getWIBDate(date = null) {
    const targetDate = date instanceof Date ? date : this.getNow();
    const utc = targetDate.getTime() + (targetDate.getTimezoneOffset() * 60000);
    return new Date(utc + (3600000 * 7));
  },

  /**
   * Helper paten konversi waktu ke WIB (UTC+7)
   * Terikat ke Firebase Server Time untuk mencegah manipulasi jam HP santri
   * @param {Date} [date] - Tanggal acuan (default: server-synchronized date)
   * @returns {{ dateISO: string, displayDate: string, timeStr: string, timeWithSec: string, totalMinutes: number, dayIndex: number }}
   */
  getWIBTime(date = null) {
    const wib = this.getWIBDate(date);
    const y = wib.getFullYear();
    const m = String(wib.getMonth() + 1).padStart(2, '0');
    const d = String(wib.getDate()).padStart(2, '0');
    const hh = String(wib.getHours()).padStart(2, '0');
    const mm = String(wib.getMinutes()).padStart(2, '0');
    const ss = String(wib.getSeconds()).padStart(2, '0');
    const dayIndex = wib.getDay(); // 0: Minggu, 1: Senin, ..., 5: Jumat, 6: Sabtu

    return {
      dateISO: `${y}-${m}-${d}`,
      displayDate: `${d}/${m}/${y}`,
      timeStr: `${hh}:${mm}`,
      timeWithSec: `${hh}:${mm}:${ss}`,
      totalMinutes: wib.getHours() * 60 + wib.getMinutes(),
      dayIndex,
    };
  },

  /**
   * Mengambil batas cutoff Asrama Malam
   * - Kamis malam (Malam Jumat): 23:00 WIB
   * - Jumat malam (Malam Sabtu): Mengikuti jam sesi MDNU yang dipinjam (pel1: 19:40, pel2: 21:00, pel3: 22:30)
   * - Minggu malam (Khusus 1UA): 22:30 WIB
   * @param {number} dayIndex - 0: Minggu, 4: Kamis, 5: Jumat
   * @param {string} [classId] - Contoh: '1UA'
   * @param {string} [borrowedSlot] - 'pel1' | 'pel2' | 'pel3'
   * @returns {string} Jam cutoff WIB
   */
  getAsramaMalamCutoff(dayIndex, classId = '', borrowedSlot = 'pel1') {
    if (dayIndex === 4) return '23:00'; // Kamis malam
    if (dayIndex === 5) {               // Jumat malam (Malam Sabtu)
      if (borrowedSlot === 'pel2') return '21:00';
      if (borrowedSlot === 'pel3') return '22:30';
      return '19:40';
    }
    if (dayIndex === 0 && String(classId).toUpperCase().startsWith('1UA')) {
      return '22:30'; // Minggu malam khusus 1UA
    }
    return '23:00';
  },

  /**
   * Cek apakah suatu sesi terjadwal aktif untuk kelas dan hari tertentu
   * @param {'asrama'|'mdnu'} category
   * @param {string} sessionKey - 'subuh'|'malam'|'sore'|'pel1'|'pel2'|'pel3'
   * @param {number} dayIndex - 0: Minggu, 1: Senin, ..., 6: Sabtu
   * @param {string} [classId] - '1UA', '2WA', dll
   * @param {string} [settingMalamSabtu] - 'pel1' | 'pel2' | 'pel3'
   * @returns {boolean}
   */
  isPutriClass(pinOrClass) {
    const clean = String(pinOrClass || '').toUpperCase().trim();
    return clean.startsWith('2UB') || clean.startsWith('2WB') || clean.startsWith('1WB');
  },

  isSessionScheduled(category, sessionKey, dayIndex, classId = '', settingMalamSabtu = 'pel1', dateISO = '') {
    const cleanClass = String(classId || '').toUpperCase().trim();
    if (this.isPutriClass(cleanClass)) {
      const pr = (typeof window !== 'undefined' && window.PPNUAsramaPutriRules) || (typeof PPNUAsramaPutriRules !== 'undefined' ? PPNUAsramaPutriRules : null);
      if (category === 'asrama') {
        if (pr && typeof pr.isSessionScheduled === 'function') return pr.isSessionScheduled(sessionKey, dayIndex);
        if (sessionKey === 'subuh' || sessionKey === 'maghrib') return true;
        if (sessionKey === 'tahfidz') return dayIndex !== 0 && dayIndex !== 5;
        return false;
      }
      if (category === 'mdnu') {
        if (sessionKey === 'sore' || sessionKey === 'pel3') return false;
        if (dayIndex === 4) return false;
        if (dayIndex === 5) {
          const fridayPel2Active = pr ? pr.isMdnuFridayKajianActive(dateISO) : (!dateISO || dateISO >= '2026-12-01');
          return sessionKey === 'pel1' || (sessionKey === 'pel2' && fridayPel2Active);
        }
        return true;
      }
      return false;
    }

    if (category === 'asrama') {
      if (sessionKey === 'subuh') {
        // Libur Jumat (5) & Minggu (0)
        return dayIndex !== 0 && dayIndex !== 5;
      }
      if (sessionKey === 'malam') {
        if (dayIndex === 4 || dayIndex === 5) return true;
        if (dayIndex === 0 && cleanClass.startsWith('1UA')) return true;
        return false;
      }
      return false;
    }

    if (category === 'mdnu') {
      if (sessionKey === 'sore') {
        if ((dayIndex === 0 || dayIndex === 6) && cleanClass.startsWith('1UA')) return true;
        if (dayIndex === 4 && cleanClass.startsWith('2WA')) return true;
        return false;
      }

      // Pelajaran Malam (pel1, pel2, pel3):
      // Kamis malam (day 4) LIBUR TOTAL MDNU
      if (dayIndex === 4) return false;

      // Jumat malam (Malam Sabtu): sesi yang dipinjam Asrama berstatus LIBUR
      if (dayIndex === 5) {
        return sessionKey !== settingMalamSabtu;
      }

      // Hari biasa: aktif
      return true;
    }

    return false;
  },

  /**
   * Cek apakah suatu sesi berstatus LIBUR khusus berdasarkan konfigurasi Superadmin
   * Kompatibel dengan:
   * 1. Format legacy: string 'Keterangan Libur' -> Seharian penuh (semua sesi)
   * 2. Format baru: objek { desc, scope: 'all'|'custom', sessions: ['asrama_subuh', 'mdnu_pel1', ...] }
   * @param {Object} holidaysData
   * @param {string} dateISO - 'YYYY-MM-DD'
   * @param {'asrama'|'mdnu'} category
   * @param {string} sessionKey - 'subuh'|'malam'|'sore'|'pel1'|'pel2'|'pel3'
   * @returns {boolean}
   */
  isSessionHoliday(holidaysData, dateISO, category, sessionKey) {
    if (!holidaysData || !dateISO) return false;
    const holiday = holidaysData[dateISO];
    if (!holiday) return false;

    // 1. Format legacy string: Seharian penuh (semua sesi)
    if (typeof holiday === 'string') return true;

    // 2. Format objek
    if (typeof holiday === 'object') {
      if (holiday.scope === 'all') return true;
      const sessList = Array.isArray(holiday.sessions) ? holiday.sessions : [];
      if (sessList.includes('all')) return true;

      // Cek format prefix spesifik: 'asrama_subuh', 'mdnu_pel1'
      const prefixed = category + '_' + sessionKey;
      if (sessList.includes(prefixed)) return true;

      // Fallback tanpa prefix
      if (sessList.includes(sessionKey)) return true;
    }

    return false;
  },

  /**
   * Mengambil teks keterangan hari libur
   * @param {Object} holidaysData
   * @param {string} dateISO
   * @returns {string}
   */
  getHolidayDescription(holidaysData, dateISO) {
    if (!holidaysData || !dateISO) return '';
    const holiday = holidaysData[dateISO];
    if (!holiday) return '';
    if (typeof holiday === 'string') return holiday;
    if (typeof holiday === 'object') return holiday.desc || '';
    return '';
  },

  /**
   * Mengambil label ringkas sesi apa saja yang diliburkan
   * @param {Object} holidaysData
   * @param {string} dateISO
   * @returns {string}
   */
  getHolidaySessionLabels(holidaysData, dateISO) {
    if (!holidaysData || !dateISO) return '';
    const holiday = holidaysData[dateISO];
    if (!holiday) return '';
    if (typeof holiday === 'string' || holiday.scope === 'all') return 'Seharian Penuh';
    const sessList = Array.isArray(holiday.sessions) ? holiday.sessions : [];
    if (sessList.includes('all')) return 'Seharian Penuh';

    const labelMap = {
      'asrama_subuh': 'Asr Subuh',
      'asrama_tahfidz': 'Asr Tahfidz',
      'asrama_maghrib': 'Asr Maghrib',
      'asrama_malam': 'Asr Malam',
      'mdnu_sore': 'MDNU Sore',
      'mdnu_pel1': 'MDNU Pel 1',
      'mdnu_pel2': 'MDNU Pel 2',
      'mdnu_pel3': 'MDNU Pel 3',
    };
    const labels = sessList.map(s => labelMap[s] || s);
    return labels.length > 0 ? labels.join(', ') : 'Seharian Penuh';
  },

  /**
   * Mengambil sesi yang sedang berlangsung saat ini (Real-time active session detector)
   * Berguna untuk portal Ustadz agar langsung membuka sesi yang pas tanpa pilih manual
   * @param {'mdnu'|'asrama'} category
   * @param {string} currentTimeStr - '19:15'
   * @param {number} dayIndex - 0: Minggu s.d 6: Sabtu
   * @param {string} [classId] - '1UA'
   * @param {string} [settingMalamSabtu] - 'pel1'
   * @returns {string|null} Key sesi yang aktif atau null jika di luar jam sesi
   */
  detectCurrentActiveSession(category, currentTimeStr, dayIndex, classId = '', settingMalamSabtu = 'pel1') {
    const sessions = category === 'asrama' ? this.ASRAMA_SESSIONS : this.MDNU_SESSIONS;

    for (const key of Object.keys(sessions)) {
      if (!this.isSessionScheduled(category, key, dayIndex, classId, settingMalamSabtu)) {
        continue;
      }
      const s = sessions[key];
      let cutoff = s.cutoffTime;
      if (category === 'asrama' && key === 'malam') {
        cutoff = this.getAsramaMalamCutoff(dayIndex, classId, settingMalamSabtu);
      }

      if (currentTimeStr >= s.startTime && currentTimeStr <= cutoff) {
        return key;
      }
    }
    return null;
  },

  /**
   * Cek apakah santri berhak tampil di tabel Asrama
   * @param {Object} santri - Data santri (status, tanggal_laju, tanggal_boyong)
   * @param {string} dateStr - Tanggal evaluasi (format: YYYY-MM-DD)
   * @returns {boolean}
   */
  isEligibleForAsrama(santri, dateStr) {
    if (!santri) return false;

    // Santri Boyong otomatis hilang total setelah tanggal boyong
    if (santri.status === 'Boyong' || santri.status === 'boyong') {
      if (santri.tanggal_boyong && dateStr >= santri.tanggal_boyong) {
        return false;
      }
    }

    // Santri Kantin diperlakukan sama dengan Laju (bebas Asrama)
    if (santri.status === 'Kantin' || santri.status === 'kantin') {
      return false;
    }

    // Santri Laju bebas Asrama (atau jika mulai laju di tengah semester)
    if (santri.status === 'Laju' || santri.status === 'laju') {
      if (santri.tanggal_laju) {
        return dateStr < santri.tanggal_laju;
      }
      return false;
    }

    return true; // Santri Mukim normal
  },

  /**
   * Cek apakah santri berhak tampil di tabel MDNU
   * @param {Object} santri - Data santri
   * @param {string} dateStr - Tanggal evaluasi (format: YYYY-MM-DD)
   * @returns {boolean}
   */
  isEligibleForMDNU(santri, dateStr) {
    if (!santri) return false;

    // Santri Boyong hilang total dari MDNU setelah tanggal boyong
    if (santri.status === 'Boyong' || santri.status === 'boyong') {
      if (santri.tanggal_boyong && dateStr >= santri.tanggal_boyong) {
        return false;
      }
    }

    // Mukim, Laju, dan Kantin WAJIB ikut MDNU
    return true;
  },

  /**
   * Tentukan status kehadiran santri secara real-time
   * Mematuhi prioritas:
   * 1. LIBUR (Rutin / Khusus Admin)
   * 2. BELUM_MULAI_MONDOK (Santri baru masuk di tengah periode)
   * 3. LAJU_MID_SEMESTER (Laju di tengah semester pada tab Asrama)
   * 4. VERIFIKASI_USTADZ / OVERRIDE_ADMIN (Mata kepala ustadz mengalahkan mesin!)
   * 5. HADIR_FISIK (H > I: Hadir nyata mesin mengalahkan surat izin)
   * 6. SUSPEND_TAKZIR (Scan finger tapi tidak ngaji -> Status 'T')
   * 7. IZIN_RESMI (Surat Keamanan Google Form -> Status 'I')
   * 8. DISPENSASI_KKN (Tugas luar pondok / KKN -> Status 'K')
   * 9. JAM_BERJALAN (Sebelum cutoff -> Netral '-')
   * 10. LEWAT_CUTOFF (Sah Alpha 'A')
   * 
   * @param {Object} params
   * @param {boolean} params.isHoliday - Apakah hari libur rutin/khusus
   * @param {boolean} params.isBeforeMondok - Apakah sebelum santri baru mulai mondok
   * @param {boolean} params.isLajuMidSemester - Apakah santri sudah mulai laju di asrama
   * @param {string|null} params.manualUstadzStatus - Status verifikasi ustadz / override admin ("H"/"I"/"A"/"T"/"K")
   * @param {string|null} params.earliestScanTime - Jam scan fisik terawal ("05:15")
   * @param {boolean} params.isSuspended - Apakah santri ditangguhkan/takzir
   * @param {boolean} params.hasPermission - Apakah ada izin resmi Google Form
   * @param {Object|null} params.permissionDetail - Rincian surat izin (alasan, acc, noIzin)
   * @param {boolean} params.isDispensasi - Apakah santri dapat dispensasi (KKN / Tugas Pondok)
   * @param {string} params.sessionCutoff - Jam cutoff ("06:30")
   * @param {string} params.currentTimeStr - Jam sekarang WIB ("06:45")
   * @returns {{ status: string, label: string, isFinal: boolean, detail?: Object }}
   */
  determineStatus({
    isHoliday = false,
    isBeforeMondok = false,
    isLajuMidSemester = false,
    manualUstadzStatus = null,
    earliestScanTime = null,
    isSuspended = false,
    hasPermission = false,
    permissionDetail = null,
    isDispensasi = false,
    sessionCutoff = '06:30',
    currentTimeStr = '00:00',
  }) {
    // 1. PEMUTIHAN LIBUR MUTLAK: Jika libur, abaikan scan iseng!
    if (isHoliday) {
      return { status: 'LIBUR', label: 'LIBUR', isFinal: true };
    }

    // 2. SANTRI BELUM MULAI MONDOK: Bebas Alpha, tampil strip (-)
    if (isBeforeMondok && !earliestScanTime) {
      return { status: '-', label: '-', isFinal: true };
    }

    // 3. LAJU TENGAH SEMESTER (ASRAMA): Bebas Asrama
    if (isLajuMidSemester) {
      return { status: 'LAJU', label: 'LAJU', isFinal: true };
    }

    // 4. MODEL HYBRID: Verifikasi Ustadz / Override Admin mengalahkan mesin!
    // (Jika santri tap finger lalu kabur, ustadz di kelas berhak mencap 'A' atau 'T')
    if (manualUstadzStatus) {
      return {
        status: manualUstadzStatus,
        label: manualUstadzStatus === 'H' && earliestScanTime ? earliestScanTime : `${manualUstadzStatus} (Ustadz)`,
        isFinal: true,
      };
    }

    // 5. PRIORITAS HADIR FISIK (H > I): Hadir nyata mengalahkan izin!
    if (earliestScanTime) {
      if (isSuspended) {
        return {
          status: 'T',
          label: `${earliestScanTime} (Takzir)`,
          isFinal: true,
        };
      }
      return {
        status: 'H',
        label: earliestScanTime,
        isFinal: true,
      };
    }

    // 6. IZIN RESMI KEAMANAN
    if (hasPermission) {
      return {
        status: 'I',
        label: 'Izin',
        isFinal: true,
        detail: permissionDetail || null,
      };
    }

    // 7. DISPENSASI KKN / TUGAS PONDOK (STATUS 'K')
    if (isDispensasi) {
      return {
        status: 'K',
        label: 'Dispensasi',
        isFinal: true,
      };
    }

    // 8. SEBELUM CUTOFF: Status WAJIB Netral Strip (-)
    const isPastCutoff = currentTimeStr >= sessionCutoff;
    if (!isPastCutoff) {
      return {
        status: '-',
        label: '-',
        isFinal: false,
      };
    }

    // 9. SUDAH LEWAT CUTOFF: Resmi Alpha (A)
    return {
      status: 'A',
      label: 'Alpha',
      isFinal: true,
    };
  },

  /**
   * Helper siklus toggle manual admin saat klik sel
   * @param {string} currentStatus - 'H' | 'A' | 'I' | 'T' | 'K' | '-'
   * @returns {string} Status berikutnya
   */
  getNextManualStatus(currentStatus) {
    if (currentStatus === 'H') return 'A';
    if (currentStatus === 'A') return 'I';
    if (currentStatus === 'I') return 'T';
    if (currentStatus === 'T') return 'K';
    if (currentStatus === 'K') return 'H';
    return 'H';
  },

  /**
   * Helper QoL: Deteksi apakah suatu sesi/tanggal 100% libur kosong
   * @param {Array<string>} cellValues - Daftar status seluruh santri pada sesi tersebut
   * @param {boolean} hideEmptyLiburColumns - Pengaturan aktifkan sembunyikan kolom libur
   * @returns {boolean} True jika kolom harus disembunyikan
   */
  shouldHideSessionColumn(cellValues, hideEmptyLiburColumns = true) {
    if (!hideEmptyLiburColumns) return false;
    if (!cellValues || cellValues.length === 0) return true;

    const hasActivePresence = cellValues.some(v => {
      return v === 'H' || v === 'A' || v === 'I' || v === 'T' || v === 'K' || v === 'BELUM_MULAI' || (typeof v === 'string' && v.includes(':'));
    });

    return !hasActivePresence;
  },

  /**
   * Helper Cerdas: Deteksi apakah sesi jadwal belum melewati batas akhir jam absen (Cutoff)
   * Sebelum jam cutoff berakhir: status santri yang belum finger tetap tanda strip (-) netral
   * Setelah jam cutoff lewat: santri yang tidak finger dan tidak izin baru resmi menjadi Alpha (A)
   * @param {string} dateISO - '2026-10-20'
   * @param {string} sessionKey - 'subuh'|'malam'|'sore'|'pel1'|'pel2'|'pel3'
   * @param {'asrama'|'mdnu'} category
   * @returns {boolean} True jika sesi belum lewat cutoff (netral)
   */
  isSesiBelumLewatBatas(dateISO, sessionKey, category = 'asrama', opts = null) {
    const wib = this.getWIBTime();
    const todayISO = wib.dateISO;

    if (dateISO > todayISO) return true; // Tanggal masa depan pasti belum lewat
    if (dateISO < todayISO) return false; // Tanggal masa lalu sudah lewat / selesai

    // Tanggal HARI INI: cek jam sekarang terhadap BATAS AKHIR (CUTOFF) jam absen
    const curMinutes = wib.totalMinutes;
    const isPutri = Boolean(opts && (opts === true || opts.isPutri));

    if (category === 'asrama') {
      if (isPutri || sessionKey === 'tahfidz' || sessionKey === 'maghrib') {
        const pr = (typeof window !== 'undefined' && window.PPNUAsramaPutriRules) || (typeof PPNUAsramaPutriRules !== 'undefined' ? PPNUAsramaPutriRules : null);
        const cutoffMins = pr && typeof pr.getCutoffMinutes === 'function' ? pr.getCutoffMinutes(sessionKey) : null;
        if (cutoffMins !== null) return curMinutes <= cutoffMins;
        if (sessionKey === 'subuh') return curMinutes <= (5 * 60 + 30);
        if (sessionKey === 'tahfidz') return curMinutes <= (8 * 60);
        if (sessionKey === 'maghrib') return curMinutes <= (18 * 60 + 30);
      }
      if (sessionKey === 'subuh') return curMinutes <= (6 * 60 + 30); // 06:30 WIB
      if (sessionKey === 'malam') return curMinutes <= (23 * 60);      // 23:00 WIB
    }

    if (category === 'mdnu') {
      if (sessionKey === 'sore') return curMinutes <= (18 * 60);       // 18:00 WIB
      if (sessionKey === 'pel1') return curMinutes <= (19 * 60 + 40);  // 19:40 WIB
      if (sessionKey === 'pel2') return curMinutes <= (21 * 60);       // 21:00 WIB
      if (sessionKey === 'pel3') return curMinutes <= (22 * 60 + 30);  // 22:30 WIB
    }

    return false;
  },

  /**
   * Helper cerdas: mendistribusikan jam scan Jumat malam (Malam Sabtu)
   * Mengumpulkan seluruh rekaman scan malam (dari Asrama maupun MDNU)
   * lalu mengalokasikannya secara dinamis sesuai setting Malam Sabtu (pel1, pel2, atau pel3).
   */
  resolveMalamSabtuScans(asrRaw = {}, mdnRaw = {}) {
    const times = [
      asrRaw ? asrRaw.malam_time : '',
      mdnRaw ? mdnRaw.pel1_time : '',
      mdnRaw ? mdnRaw.pel2_time : '',
      mdnRaw ? mdnRaw.pel3_time : ''
    ].filter(Boolean);

    let j1 = '', j2 = '', j3 = '';
    times.forEach(t => {
      const parts = String(t).split(':');
      if (parts.length >= 2) {
        const mins = parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10);
        if (mins >= 18 * 60 + 30 && mins < 19 * 60 + 40) {
          if (!j1 || mins < (parseInt(j1.split(':')[0], 10) * 60 + parseInt(j1.split(':')[1], 10))) j1 = t;
        } else if (mins >= 19 * 60 + 40 && mins < 21 * 60) {
          if (!j2 || mins < (parseInt(j2.split(':')[0], 10) * 60 + parseInt(j2.split(':')[1], 10))) j2 = t;
        } else if (mins >= 21 * 60 && mins <= 22 * 60 + 30) {
          if (!j3 || mins < (parseInt(j3.split(':')[0], 10) * 60 + parseInt(j3.split(':')[1], 10))) j3 = t;
        }
      }
    });

    return { j1, j2, j3 };
  },

};

// Dukung ekspor ES module maupun browser window global
if (typeof module !== 'undefined' && module.exports) {
  try {
    Object.assign(PPNURules, require('./session-cell-eval.js'));
  } catch (e) {}
  module.exports = PPNURules;
} else if (typeof window !== 'undefined') {
  window.PPNURules = PPNURules;
  window.SessionRules = PPNURules;
}
