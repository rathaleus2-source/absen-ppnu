/**
 * semester-period.js - Konfigurasi Semester, Rentang Tanggal & Snapshot Rekap
 */
const PPNUSemesterPeriod = {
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
      if (tanggalMulaiSantri && tanggalMulaiSantri[pin] && sem.endDate && tanggalMulaiSantri[pin] > sem.endDate) return;
      const statusAsrama = String((statusSantriAsrama && statusSantriAsrama[pin]) || s.status || 'mukim').toLowerCase().trim();
      const statusMDNU = String((statusSantriMDNU && statusSantriMDNU[pin]) || s.status || 'mukim').toLowerCase().trim();
      if (statusAsrama === 'boyong' || statusMDNU === 'boyong' || s.status === 'boyong') return;

      const isPutri = /^(2UB|2WB|1WB)/.test(pin);
      const isKantin = (!isPutri && statusAsrama === 'kantin');
      const putriRules = (typeof window !== 'undefined' && window.PPNUAsramaPutriRules) || null;
      const isPutriAsramaInSem = putriRules ? putriRules.isActiveForPeriod(semPeriodVal, singleSemConfig) : (sem.id !== 'sem1_2026');
      const isLaju = (isPutri && !isPutriAsramaInSem) || (statusAsrama === 'laju' || isKantin);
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
          const asrSessKeys = (typeof window !== 'undefined' && window.PPNUAsramaPutriRules && window.PPNUAsramaPutriRules.getSessionKeysForPin)
            ? window.PPNUAsramaPutriRules.getSessionKeysForPin(pin)
            : (/^(2UB|2WB|1WB)/.test(pin) ? ['subuh', 'tahfidz', 'maghrib'] : ['subuh', 'malam']);
          asrSessKeys.forEach(sesi => {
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

if (typeof window !== 'undefined' && window.PPNUStorageAdapter) {
  Object.assign(window.PPNUStorageAdapter, PPNUSemesterPeriod);
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = PPNUSemesterPeriod;
}
