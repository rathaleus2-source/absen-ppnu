/**
 * asrama-putri-rules.js - Pusat Konfigurasi & Aturan Asrama Putri PPNU v2.0
 */
const PPNUAsramaPutriRules = {
  PUTRI_CLASSES: ['2UB', '2WB', '1WB'],
  DEFAULT_START_DATE: '2026-12-01',
  _startDate: '2026-12-01',

  SCHEDULE: {
    subuh: { key: 'subuh', name: 'Subuh', startTime: '05:00', cutoffTime: '06:30', offDays: [0, 5] },
    malam: { key: 'malam', name: 'Malam', startTime: '18:30', cutoffTime: '23:00', activeDays: [4, 5] },
  },

  isPutri(pinOrClass) {
    const clean = String(pinOrClass || '').toUpperCase().trim();
    return this.PUTRI_CLASSES.some(c => clean.startsWith(c));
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
    if (s === 'subuh') {
      return !this.SCHEDULE.subuh.offDays.includes(dayIndex);
    }
    if (s === 'malam') {
      return this.SCHEDULE.malam.activeDays.includes(dayIndex);
    }
    return false;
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
