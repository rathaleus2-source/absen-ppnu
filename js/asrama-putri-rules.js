/**
 * asrama-putri-rules.js - Pusat Konfigurasi & Aturan 3 Sesi Asrama Putri PPNU v2.1
 */
const PPNUAsramaPutriRules = {
  PUTRI_CLASSES: ['2UB', '2WB', '1WB'],
  SESSION_KEYS: ['subuh', 'tahfidz', 'maghrib'],
  PUTRA_SESSION_KEYS: ['subuh', 'malam'],
  ALL_ASRAMA_SESSION_KEYS: ['subuh', 'tahfidz', 'maghrib', 'malam'],
  DEFAULT_START_DATE: '2026-12-01',
  _startDate: '2026-12-01',

  SCHEDULE: {
    subuh: {
      key: 'subuh',
      name: 'Jamaah Subuh',
      shortName: 'Subuh',
      shortCol: 'S',
      startTime: '04:30',
      cutoffTime: '05:30',
      inputStart: '04:15',
      inputEnd: '06:30',
      inputLabel: '04:15 - 06:30 WIB',
      offDays: [],
    },
    tahfidz: {
      key: 'tahfidz',
      name: 'Tahfidz (Ngaji Pagi)',
      shortName: 'Tahfidz',
      shortCol: 'T',
      startTime: '07:00',
      cutoffTime: '08:00',
      inputStart: '06:45',
      inputEnd: '09:00',
      inputLabel: '06:45 - 09:00 WIB',
      offDays: [0, 5], // Libur rutin Ahad (0) & Jumat (5)
    },
    maghrib: {
      key: 'maghrib',
      name: 'Jamaah Maghrib',
      shortName: 'Maghrib',
      shortCol: 'Mg',
      startTime: '17:30',
      cutoffTime: '18:30',
      inputStart: '17:15',
      inputEnd: '19:30',
      inputLabel: '17:15 - 19:30 WIB',
      offDays: [],
    },
  },

  MDNU_FRIDAY_KAJIAN_WINDOW: {
    start: '18:30',
    end: '22:00',
    label: '18:30 - 22:00 WIB',
  },

  MDNU_FRIDAY_PEL1_WINDOW: {
    start: '18:30',
    end: '22:00',
    label: '18:30 - 22:00 WIB',
  },

  isPutri(pinOrClass) {
    const clean = String(pinOrClass || '').toUpperCase().trim();
    return this.PUTRI_CLASSES.some(c => clean.startsWith(c));
  },

  isPutriSessionKey(sessionKey) {
    return this.SESSION_KEYS.includes(String(sessionKey || '').toLowerCase().trim());
  },

  isPutriOnlySessionKey(sessionKey) {
    const s = String(sessionKey || '').toLowerCase().trim();
    return s === 'tahfidz' || s === 'maghrib';
  },

  getSessionKeysForPin(pinOrClass) {
    return this.isPutri(pinOrClass) ? this.SESSION_KEYS.slice() : this.PUTRA_SESSION_KEYS.slice();
  },

  getSessionKeysForFilter(filterKelas = 'all', isPutriAsrActive = true) {
    const f = String(filterKelas || 'all').toLowerCase().trim();
    if (f === 'putri' || this.isPutri(f)) return this.SESSION_KEYS.slice();
    if (f === 'putra' || (f !== 'all' && f !== '')) return this.PUTRA_SESSION_KEYS.slice();
    return isPutriAsrActive ? this.ALL_ASRAMA_SESSION_KEYS.slice() : this.PUTRA_SESSION_KEYS.slice();
  },

  getSessionMeta(sessionKey) {
    const s = String(sessionKey || '').toLowerCase().trim();
    return this.SCHEDULE[s] || null;
  },

  getSessionLabel(sessionKey, short = false) {
    const meta = this.getSessionMeta(sessionKey);
    if (meta) return short ? meta.shortName : meta.name;
    const s = String(sessionKey || '').toLowerCase().trim();
    if (s === 'malam') return short ? 'Malam' : 'Asrama Malam';
    return sessionKey || '';
  },

  resolveStartDateFromConfig(semesterConfig) {
    const isoRe = /^\d{4}-\d{2}-\d{2}$/;
    const sems = (semesterConfig && Array.isArray(semesterConfig.semesters)) ? semesterConfig.semesters : [];
    const target = sems.find(s => s && s.id === 'sem2_2026') || sems[1] || null;
    if (target && isoRe.test(String(target.asramaStart || '').trim())) {
      return String(target.asramaStart).trim();
    }
    return this._startDate || this.DEFAULT_START_DATE;
  },

  setStartDateFromSemesterConfig(semesterConfig) {
    this._startDate = this.resolveStartDateFromConfig(semesterConfig);
    return this._startDate;
  },

  getStartDate(semesterConfig = null) {
    if (semesterConfig && typeof semesterConfig === 'object') {
      return this.resolveStartDateFromConfig(semesterConfig);
    }
    return this._startDate || this.DEFAULT_START_DATE;
  },

  isActiveOnDate(dateISO, semesterConfig = null) {
    const d = String(dateISO || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
    return d >= this.getStartDate(semesterConfig);
  },

  isActiveForPeriod(periodVal, semesterConfig = null) {
    const val = String(periodVal || '').trim();
    const startDate = this.getStartDate(semesterConfig);
    const startMonth = startDate.slice(0, 7);

    if (val.startsWith('sem:')) {
      const semId = val.slice(4).trim();
      if (semId === 'sem1_2026') return false;
      const sems = (semesterConfig && Array.isArray(semesterConfig.semesters)) ? semesterConfig.semesters : [];
      const sem = sems.find(s => s && s.id === semId);
      if (sem && sem.endDate && /^\d{4}-\d{2}-\d{2}$/.test(String(sem.endDate)) && String(sem.endDate) < startDate) {
        return false;
      }
      return true;
    }

    if (/^\d{4}-\d{2}$/.test(val)) {
      return val >= startMonth;
    }

    if (val === 'all') return true;
    return false;
  },

  isSessionScheduled(sessionKey, dayIndex) {
    const s = String(sessionKey || '').toLowerCase().trim();
    const meta = this.SCHEDULE[s];
    if (!meta) return false;
    return !meta.offDays.includes(dayIndex);
  },

  isMdnuFridayKajianActive(dateISO, semesterConfig = null) {
    if (!dateISO) return true;
    return this.isActiveOnDate(dateISO, semesterConfig);
  },

  getCutoffMinutes(sessionKey) {
    const meta = this.getSessionMeta(sessionKey);
    if (!meta || !meta.cutoffTime) return null;
    const [hh, mm] = meta.cutoffTime.split(':').map(Number);
    return hh * 60 + mm;
  },

  getInputWindow(sessionKey, dayIndex = -1) {
    const s = String(sessionKey || '').toLowerCase().trim();
    const meta = this.SCHEDULE[s];
    if (meta) {
      return { start: meta.inputStart, end: meta.inputEnd, label: meta.inputLabel };
    }
    if ((s === 'pel1' || s === 'jam1') && dayIndex === 5) {
      return { ...this.MDNU_FRIDAY_PEL1_WINDOW };
    }
    if ((s === 'pel2' || s === 'jam2') && dayIndex === 5) {
      return { ...this.MDNU_FRIDAY_KAJIAN_WINDOW };
    }
    return null;
  },

  getAllowedSessionsForPengurus(dayIndex = -1) {
    const base = this.SESSION_KEYS.slice();
    if (dayIndex === 5) base.push('pel2');
    return base;
  },

  getDayIndexFromISO(dateISO) {
    if (!dateISO || !/^\d{4}-\d{2}-\d{2}$/.test(String(dateISO))) return -1;
    const [y, m, d] = String(dateISO).split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  },

  evaluateSessionOff(sessionKey, dateISO, semesterConfig = null) {
    const s = String(sessionKey || '').toLowerCase().trim();
    const dow = this.getDayIndexFromISO(dateISO);

    if (this.isPutriSessionKey(s)) {
      if (!this.isActiveOnDate(dateISO, semesterConfig)) {
        return {
          isOff: true,
          reason: 'putri_asrama_not_started',
          badgeText: '🔒 Mulai Semester 2',
          message: 'Absen Asrama Putri aktif mulai Semester 2.',
        };
      }
      if (!this.isSessionScheduled(s, dow)) {
        return {
          isOff: true,
          reason: 'routine_holiday',
          badgeText: '🔒 Libur Rutin Tahfidz',
          message: 'Tahfidz (Ngaji Pagi) Putri libur rutin Jumat & Ahad.',
        };
      }
      return { isOff: false, reason: '', badgeText: '', message: '' };
    }

    if (s === 'malam') {
      return {
        isOff: true,
        reason: 'putri_no_session',
        badgeText: '🔒 Tidak Ada Asrama Malam',
        message: 'Asrama Putri memakai 3 sesi (Subuh, Tahfidz, Maghrib). Tidak ada sesi Asrama Malam.',
      };
    }

    if (s === 'sore' || s === 'pel3') {
      return {
        isOff: true,
        reason: 'putri_no_session',
        badgeText: '🔒 Di Luar Sesi Putri',
        message: 'Kelas Putri hanya mengikuti MDNU Jam 1 & Jam 2.',
      };
    }

    if (dow === 4) {
      return {
        isOff: true,
        reason: 'thursday_night_holiday',
        badgeText: '🔒 Libur Kamis Malam',
        message: 'Kamis malam (Malam Jumat) rutin libur MDNU.',
      };
    }

    if (dow === 5 && (s === 'pel2' || s === 'jam2')) {
      if (this.isMdnuFridayKajianActive(dateISO, semesterConfig)) {
        return { isOff: false, reason: '', badgeText: '', message: '' };
      }
      return {
        isOff: true,
        reason: 'putri_friday_kajian',
        badgeText: '🔒 Kajian Umum (Tanpa Absen)',
        message: 'Jumat malam Jam 2 (Kajian Romo Yai) kelas Putri Semester 1 tanpa absen.',
      };
    }

    return { isOff: false, reason: '', badgeText: '', message: '' };
  },

  evaluateTimeLock({ sessionKey, targetDateISO, wibTime, isPiketMode = false } = {}) {
    const dow = this.getDayIndexFromISO(targetDateISO);
    const win = this.getInputWindow(sessionKey, dow);
    if (!win) return null;

    if (isPiketMode) {
      return { allowed: true, reason: 'piket_bypass', badgeText: '🔓 Mode Piket', message: '', windowLabel: win.label };
    }
    if (!wibTime || !wibTime.dateISO || targetDateISO !== wibTime.dateISO) {
      return {
        allowed: false,
        reason: 'wrong_date',
        badgeText: '🔒 Di Luar Hari Ini',
        message: 'Pengisian hanya dibuka pada tanggal hari berjalan. Buka Mode Piket untuk susulan.',
        windowLabel: win.label,
      };
    }
    const timeStr = String(wibTime.timeStr || '').slice(0, 5);
    if (timeStr >= win.start && timeStr <= win.end) {
      return { allowed: true, reason: 'within_window', badgeText: '🟢 Jam Sesi Aktif', message: '', windowLabel: win.label };
    }
    if (timeStr < win.start) {
      return {
        allowed: false,
        reason: 'before_window',
        badgeText: `🔒 Buka ${win.start} WIB`,
        message: `Sesi ini baru dibuka pukul ${win.label}. Buka Mode Piket untuk input lebih awal.`,
        windowLabel: win.label,
      };
    }
    return {
      allowed: false,
      reason: 'after_window',
      badgeText: `🔒 Tutup (${win.end} WIB)`,
      message: `Jam sesi (${win.label}) sudah berakhir. Buka Mode Piket untuk input susulan.`,
      windowLabel: win.label,
    };
  },

  getSessionDisplayMeta(sessionKey, isPutriContext = false, dayIndex = -1) {
    if (!isPutriContext) return null;
    const s = String(sessionKey || '').toLowerCase().trim();
    const meta = this.SCHEDULE[s];
    if (meta) {
      return {
        short: meta.shortName,
        label: `${meta.name} (${meta.startTime} - ${meta.cutoffTime} WIB • Input ${meta.inputLabel})`,
        category: 'asrama',
      };
    }
    if ((s === 'pel1' || s === 'jam1') && dayIndex === 5) {
      return {
        short: 'Jam 1',
        label: `MDNU Jam 1 Jumat (Fleksibel • Input ${this.MDNU_FRIDAY_PEL1_WINDOW.label})`,
        category: 'mdnu',
      };
    }
    if ((s === 'pel2' || s === 'jam2') && dayIndex === 5) {
      return {
        short: 'Ngaji Yai',
        label: `Ngaji Mbah Yai / Pengganti • MDNU Jam 2 (Input ${this.MDNU_FRIDAY_KAJIAN_WINDOW.label})`,
        category: 'mdnu',
      };
    }
    return null;
  },

  getPengurusAccess(dateISO, semesterConfig = null) {
    const dow = this.getDayIndexFromISO(dateISO);
    const active = this.isActiveOnDate(dateISO, semesterConfig);
    const allowedSessions = active ? this.getAllowedSessionsForPengurus(dow) : this.SESSION_KEYS.slice();
    const classesBySession = {};
    const slotMetaByKey = {};

    allowedSessions.forEach(s => {
      classesBySession[s] = this.PUTRI_CLASSES.slice();
      const m = this.SCHEDULE[s];
      const mapelLabel = m
        ? `${m.name} (${m.startTime} - ${m.cutoffTime} WIB)`
        : 'Ngaji Mbah Yai / Pengganti — MDNU Jam 2 (18:30 - 22:00 WIB)';
      this.PUTRI_CLASSES.forEach(c => {
        slotMetaByKey[`${s}__${c}`] = { mapel: mapelLabel, kelasLabel: `Kelas ${c}`, isBadal: false, badalFor: '' };
      });
    });

    return {
      restricted: true,
      isAsramaPutriScope: true,
      allowedSessions,
      classesBySession,
      slotMetaByKey,
      totalSlots: allowedSessions.length * this.PUTRI_CLASSES.length,
    };
  },

  detectLiveSession(timeStr, dayIndex) {
    const t = String(timeStr || '').slice(0, 5);
    if (!t) return '';
    for (const key of this.SESSION_KEYS) {
      const m = this.SCHEDULE[key];
      if (!this.isSessionScheduled(key, dayIndex)) continue;
      if (t >= m.inputStart && t <= m.inputEnd) return key;
    }
    if (dayIndex === 5 && t >= this.MDNU_FRIDAY_KAJIAN_WINDOW.start && t <= this.MDNU_FRIDAY_KAJIAN_WINDOW.end) {
      return 'pel2';
    }
    return '';
  },

  isAsramaPutriAccount(profile) {
    return Boolean(profile && String(profile.scope || '').toLowerCase().trim() === 'asrama_putri');
  },

  isExemptAsramaOnDate(pin, dateISO, statusAsramaMap = {}, tglMulaiLajuMap = {}, semesterConfig = null) {
    const cleanPin = String(pin || '').toUpperCase().trim();
    if (this.isPutri(cleanPin) && dateISO && !this.isActiveOnDate(dateISO, semesterConfig)) {
      return true;
    }
    const st = String((statusAsramaMap && statusAsramaMap[cleanPin]) || 'mukim').toLowerCase().trim();
    if (st === 'laju' || st === 'kantin') {
      const tglLaju = (tglMulaiLajuMap && tglMulaiLajuMap[cleanPin]) || '';
      return Boolean(!tglLaju || !dateISO || dateISO >= tglLaju);
    }
    return false;
  },
};

if (typeof window !== 'undefined') {
  window.PPNUAsramaPutriRules = PPNUAsramaPutriRules;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = PPNUAsramaPutriRules;
}
