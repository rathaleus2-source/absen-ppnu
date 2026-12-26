/**
 * semester-archive-helper.js - Helper Rentang Periode & Pengaman Snapshot Arsip Semester
 * Dual-export (Browser window.PPNUSemesterArchiveHelper + Node.js module.exports)
 */
const PPNUSemesterArchiveHelper = (() => {
  const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
  const YM_RE = /^\d{4}-\d{2}$/;
  const CLASS_ORDER = ['2UA', '1UA', '2WA', '1WA', '2AA', '2UB', '2WB', '1WB'];
  const BULAN_SHORT = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const DEFAULT_SEMESTERS = [
    { id: 'sem1_2026', label: 'Semester 1 (2026/2027)', shortLabel: 'Semester 1', asramaStart: '2026-07-14', mdnuStart: '2026-07-18', endDate: '2026-11-30', status: 'closed' },
    { id: 'sem2_2026', label: 'Semester 2 (2026/2027)', shortLabel: 'Semester 2', asramaStart: '2026-12-01', mdnuStart: '2026-12-01', endDate: '', status: 'upcoming' },
  ];

  const extractISO = (v) => { const s = String(v || '').trim().slice(0, 10); return ISO_RE.test(s) ? s : ''; };
  const minISO = (a, b) => { const x = extractISO(a), y = extractISO(b); return !x ? y : (!y ? x : (x <= y ? x : y)); };
  const monthBounds = (ym) => {
    const [y, m] = ym.split('-').map(Number);
    return { startISO: `${ym}-01`, endISO: `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}` };
  };
  const getTodayISO = (opts) => extractISO(opts && opts.todayISO)
    || (typeof window !== 'undefined' && window.PPNURules && window.PPNURules.getWIBTime ? window.PPNURules.getWIBTime().dateISO : new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10));

  function normalizeConfig(raw) {
    if (typeof window !== 'undefined') {
      const src = window.PPNUStorageAdapter || window.PPNUSemesterPeriod;
      if (src && typeof src.normalizeSemesterConfig === 'function') return src.normalizeSemesterConfig(raw);
    }
    const fallback = () => ({ activeSemesterId: 'sem1_2026', semesters: DEFAULT_SEMESTERS.map(s => ({ ...s })) });
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.semesters) || !raw.semesters.length) return fallback();
    const clean = raw.semesters.filter(s => s && s.id).map(s => {
      const id = String(s.id).trim();
      const def = DEFAULT_SEMESTERS.find(d => d.id === id) || {};
      const asramaStart = extractISO(s.asramaStart) || def.asramaStart || '2026-07-14';
      return {
        id,
        label: String(s.label || def.label || id).trim(),
        shortLabel: String(s.shortLabel || def.shortLabel || s.label || id).trim(),
        asramaStart,
        mdnuStart: extractISO(s.mdnuStart) || def.mdnuStart || asramaStart,
        endDate: extractISO(s.endDate),
        status: String(s.status || def.status || 'active').trim(),
      };
    });
    if (!clean.length) return fallback();
    const act = String(raw.activeSemesterId || '').trim();
    return { activeSemesterId: clean.some(s => s.id === act) ? act : clean[0].id, semesters: clean };
  }

  function isPutriPin(pin) {
    const clean = String(pin || '').toUpperCase().trim();
    if (typeof window !== 'undefined' && window.PPNUSantriStore && window.PPNUSantriStore.isPutriClass) {
      return window.PPNUSantriStore.isPutriClass(clean);
    }
    return /^(2UB|2WB|1WB)/.test(clean);
  }

  function compareSantriItems(a, b) {
    if (typeof window !== 'undefined' && window.PPNUSantriStore && window.PPNUSantriStore.compareSantri) {
      return window.PPNUSantriStore.compareSantri(a, b);
    }
    const pA = String((a && a.pin) || a || '').toUpperCase().trim();
    const pB = String((b && b.pin) || b || '').toUpperCase().trim();
    const prio = (p) => { const i = CLASS_ORDER.findIndex(c => p.startsWith(c)); return i === -1 ? 999 : i; };
    return (prio(pA) - prio(pB)) || pA.localeCompare(pB, undefined, { numeric: true, sensitivity: 'base' });
  }

  function formatShortRange(startISO, endISO) {
    if (typeof window !== 'undefined' && window.PPNUStorageAdapter && window.PPNUStorageAdapter.formatShortRangeIndo) {
      return window.PPNUStorageAdapter.formatShortRangeIndo(startISO, endISO);
    }
    const s = extractISO(startISO), e = extractISO(endISO);
    if (!s && !e) return '';
    const p = (iso) => { const [y, m, d] = iso.split('-').map(Number); return { y, d, nm: BULAN_SHORT[m] || String(m) }; };
    const ps = s ? p(s) : null, pe = e ? p(e) : null;
    if (ps && !pe) return `Mulai ${ps.d} ${ps.nm} ${ps.y}`;
    if (!ps && pe) return `s.d. ${pe.d} ${pe.nm} ${pe.y}`;
    return ps.y === pe.y ? `${ps.nm}–${pe.nm} ${ps.y}` : `${ps.nm} ${ps.y}–${pe.nm} ${pe.y}`;
  }

  function resolvePeriodDateBounds(periodVal, config = null, opts = {}) {
    const val = String(periodVal || 'all').trim();
    const capAtToday = Boolean(opts && opts.capAtToday);
    const today = getTodayISO(opts);
    if (!val || val === 'all') return { mode: 'all', minStartISO: '', maxEndISO: '', semester: null };
    if (YM_RE.test(val)) {
      const { startISO, endISO } = monthBounds(val);
      return { mode: 'month', minStartISO: startISO, maxEndISO: (capAtToday && today && endISO > today) ? today : endISO, semester: null };
    }
    if (val.startsWith('sem:')) {
      const norm = normalizeConfig(config);
      const semId = val.slice(4).trim();
      const sem = norm.semesters.find(s => s.id === semId) || norm.semesters.find(s => s.id === norm.activeSemesterId) || norm.semesters[0];
      let maxEndISO = extractISO(sem.endDate) || (capAtToday ? today : '9999-12-31');
      if (capAtToday && today && maxEndISO > today) maxEndISO = today;
      return { mode: 'semester', minStartISO: minISO(sem.asramaStart, sem.mdnuStart), maxEndISO, semester: sem };
    }
    return { mode: 'all', minStartISO: '', maxEndISO: '', semester: null };
  }

  function isDateRangeInPeriod(startISO, endISO, periodVal, config = null, opts = {}) {
    const bounds = resolvePeriodDateBounds(periodVal, config, opts);
    if (bounds.mode === 'all') return true;
    const sISO = extractISO(startISO);
    const eISO = extractISO(endISO) || sISO;
    if (!sISO && !eISO) return false;
    const lo = (sISO && eISO && sISO > eISO) ? eISO : (sISO || eISO);
    const hi = (sISO && eISO && sISO > eISO) ? sISO : (eISO || sISO);
    return Boolean(bounds.minStartISO && bounds.maxEndISO && lo <= bounds.maxEndISO && hi >= bounds.minStartISO);
  }

  function resolveClosedArchiveForPeriod(periodVal, semesterConfig = null, semesterArchives = {}) {
    const norm = normalizeConfig(semesterConfig);
    const archives = (semesterArchives && typeof semesterArchives === 'object') ? semesterArchives : {};
    const val = String(periodVal || 'all').trim();
    const hasArc = (id) => Boolean(archives[id] && archives[id].students && Object.keys(archives[id].students).length > 0);

    if (val.startsWith('sem:')) {
      const sem = norm.semesters.find(s => s.id === val.slice(4).trim());
      if (sem && sem.status === 'closed' && hasArc(sem.id)) return { mode: 'single_archive', semester: sem, archive: archives[sem.id] };
      return { mode: 'live' };
    }
    if (YM_RE.test(val)) {
      const { startISO: mStart, endISO: mEnd } = monthBounds(val);
      for (const sem of norm.semesters) {
        if (sem.status !== 'closed' || !extractISO(sem.endDate) || !hasArc(sem.id)) continue;
        const semStart = minISO(sem.asramaStart, sem.mdnuStart);
        if (semStart && (mStart >= semStart || mStart.slice(0, 7) === semStart.slice(0, 7)) && mEnd <= sem.endDate) {
          return { mode: 'month_in_archive', semester: sem, archive: archives[sem.id] };
        }
      }
      return { mode: 'live' };
    }
    if (val === 'all') {
      const closedArchives = norm.semesters.filter(s => s.status === 'closed' && hasArc(s.id)).map(s => ({ semester: s, archive: archives[s.id] }));
      if (closedArchives.length > 0) return { mode: 'combined', closedArchives };
    }
    return { mode: 'live' };
  }

  function buildSpreadsheetSantriList({
    periodVal = 'all', category = 'asrama', semesterConfig = null, semesterArchives = {},
    liveMasterList = [], statusSantriAsrama = {}, statusSantriMDNU = {}, tglMulaiLajuSantri = {},
    filterStatus = 'mukim', periodStartISO = '', isPutriAsrActive = false,
  } = {}) {
    const archiveInfo = resolveClosedArchiveForPeriod(periodVal, semesterConfig, semesterArchives);
    const liveAsr = statusSantriAsrama || {}, liveMdn = statusSantriMDNU || {}, lajuMap = tglMulaiLajuSantri || {};

    const toArchiveRow = (st) => {
      const pin = String((st && st.pin) || '').toUpperCase().trim();
      if (!pin || pin === '-') return null;
      const stAsr = String(st.statusAsrama || 'mukim').toLowerCase().trim();
      const stMdn = String(st.statusMDNU || 'mukim').toLowerCase().trim();
      if (stAsr === 'boyong' || stMdn === 'boyong') return null;
      const tglLaju = lajuMap[pin] || st.tglMulaiLaju || '';
      if (category === 'asrama') {
        if (!isPutriAsrActive && isPutriPin(pin)) return null;
        if (filterStatus === 'mukim') {
          const isLajuSnap = Boolean(st.isLaju) || stAsr === 'laju' || stAsr === 'kantin';
          if (isLajuSnap && !(st.hasMidSemesterLaju && tglLaju && (!periodStartISO || periodStartISO < tglLaju))) return null;
        }
      }
      const nama = st.nama || st.name || pin;
      return {
        row: { pin, nama, name: nama, kelas: st.kelas || (pin.length >= 3 ? pin.substring(0, 3) : '-'), kamar: st.kamar || '-', status: stAsr, statusMDNU: stMdn, tglMulaiLaju: tglLaju },
        stAsr, stMdn,
      };
    };

    const filterLiveRows = () => (liveMasterList || []).filter(s => {
      if (!s || !s.pin || s.pin === '-') return false;
      const pin = String(s.pin).toUpperCase().trim();
      const stAsr = String(liveAsr[pin] || s.status || 'mukim').toLowerCase().trim();
      const stMdn = String(liveMdn[pin] || '').toLowerCase().trim();
      if (stAsr === 'boyong' || stMdn === 'boyong' || String(s.status || '').toLowerCase().trim() === 'boyong') return false;
      if (category === 'asrama') {
        if (!isPutriAsrActive && isPutriPin(pin)) return false;
        if (filterStatus === 'mukim' && (stAsr === 'laju' || stAsr === 'kantin')) {
          const tglLaju = lajuMap[pin] || s.tglMulaiLaju || '';
          return Boolean(tglLaju && periodStartISO && periodStartISO < tglLaju);
        }
      }
      return true;
    });

    if (archiveInfo.mode === 'single_archive' || archiveInfo.mode === 'month_in_archive') {
      const effectiveStatusAsrama = { ...liveAsr }, effectiveStatusMDNU = { ...liveMdn };
      const list = [];
      Object.values(archiveInfo.archive.students || {}).forEach(st => {
        const pin = String((st && st.pin) || '').toUpperCase().trim();
        if (pin && pin !== '-') {
          effectiveStatusAsrama[pin] = String(st.statusAsrama || 'mukim').toLowerCase().trim();
          effectiveStatusMDNU[pin] = String(st.statusMDNU || 'mukim').toLowerCase().trim();
        }
        const mapped = toArchiveRow(st);
        if (mapped) list.push(mapped.row);
      });
      return { list: list.sort(compareSantriItems), mode: archiveInfo.mode, archiveInfo, effectiveStatusAsrama, effectiveStatusMDNU };
    }

    if (archiveInfo.mode === 'combined') {
      const effectiveStatusAsrama = { ...liveAsr }, effectiveStatusMDNU = { ...liveMdn };
      const byPin = new Map();
      filterLiveRows().forEach(s => { const p = String(s.pin).toUpperCase().trim(); if (!byPin.has(p)) byPin.set(p, s); });
      archiveInfo.closedArchives.forEach(({ archive }) => {
        Object.values(archive.students || {}).forEach(st => {
          const mapped = toArchiveRow(st);
          if (!mapped || byPin.has(mapped.row.pin)) return;
          byPin.set(mapped.row.pin, mapped.row);
          effectiveStatusAsrama[mapped.row.pin] = mapped.stAsr;
          effectiveStatusMDNU[mapped.row.pin] = mapped.stMdn;
        });
      });
      return { list: Array.from(byPin.values()).sort(compareSantriItems), mode: 'combined', archiveInfo, effectiveStatusAsrama, effectiveStatusMDNU };
    }

    return { list: filterLiveRows().sort(compareSantriItems), mode: 'live', archiveInfo, effectiveStatusAsrama: liveAsr, effectiveStatusMDNU: liveMdn };
  }

  function buildSimplePeriodOptions({ config = null, includeMonths = false, monthKeys = [], allLabel = 'Semua Periode' } = {}) {
    const norm = normalizeConfig(config);
    const activeSem = norm.semesters.find(s => s.id === norm.activeSemesterId) || norm.semesters[0];
    const defaultVal = `sem:${activeSem.id}`;
    const mkRange = (s) => formatShortRange(minISO(s.asramaStart, s.mdnuStart), s.endDate);
    const options = [{ value: defaultVal, label: `⭐ ${activeSem.shortLabel || activeSem.label}${mkRange(activeSem) ? ` (${mkRange(activeSem)})` : ''} — Aktif`, group: 'semester' }];
    norm.semesters.forEach(sem => {
      if (sem.id === activeSem.id) return;
      const r = mkRange(sem);
      const pre = sem.status === 'closed' ? '📦' : (sem.status === 'upcoming' ? '🗓️' : '📘');
      const suf = sem.status === 'closed' ? ' (Arsip)' : (sem.status === 'upcoming' ? ' (Belum Mulai)' : '');
      options.push({ value: `sem:${sem.id}`, label: `${pre} ${sem.shortLabel || sem.label}${r ? ` (${r})` : ''}${suf}`, group: 'semester' });
    });
    options.push({ value: 'all', label: `📊 ${allLabel}`, group: 'all' });
    if (includeMonths && Array.isArray(monthKeys) && monthKeys.length > 0) {
      Array.from(new Set(monthKeys.filter(m => YM_RE.test(String(m || ''))))).sort().reverse().forEach(ym => {
        const [yr, mo] = ym.split('-');
        options.push({ value: ym, label: `📅 ${BULAN_SHORT[Number(mo)] || mo} ${yr}`, group: 'month' });
      });
    }
    return { defaultVal, options };
  }

  return { resolvePeriodDateBounds, isDateRangeInPeriod, resolveClosedArchiveForPeriod, buildSpreadsheetSantriList, buildSimplePeriodOptions };
})();

if (typeof window !== 'undefined') window.PPNUSemesterArchiveHelper = PPNUSemesterArchiveHelper;
if (typeof module !== 'undefined' && module.exports) module.exports = PPNUSemesterArchiveHelper;
