/**
 * ustadz-guards.js - Sinkronisasi Kalender, Gembok Mode Piket & Penanda Simpan Portal Ustadz
 */
(function (globalObj) {
  const PUTRA_CLASSES = ['1UA', '2UA', '1WA', '2WA', '2AA'];
  const PUTRI_CLASSES = ['2UB', '2WB', '1WB'];
  const DEFAULT_FROZEN = '2026-11-30';

  function isPutriCode(code) {
    const clean = String(code || '').toUpperCase().trim();
    return PUTRI_CLASSES.some(c => clean.startsWith(c));
  }

  const state = {
    holidaysMap: {},
    malamSabtuMap: {},
    classSubmissionsMap: {},
    semesterConfig: null,
  };

  function setSemesterConfig(cfg) {
    state.semesterConfig = (cfg && typeof cfg === 'object') ? cfg : null;
    return state.semesterConfig;
  }

  function evaluateKbmPeriodGuard({ sessionKey = '', dateISO = '', semesterConfig } = {}) {
    const rawCfg = (semesterConfig !== undefined) ? semesterConfig : state.semesterConfig;
    if (!rawCfg || !dateISO || !/^\d{4}-\d{2}-\d{2}$/.test(String(dateISO))) {
      return { isInactive: false, reason: '', badgeText: '', message: '' };
    }
    const adapter = getStorageAdapter();
    const norm = (adapter && typeof adapter.normalizeSemesterConfig === 'function')
      ? adapter.normalizeSemesterConfig(rawCfg)
      : rawCfg;
    const semesters = (norm && Array.isArray(norm.semesters)) ? norm.semesters : [];
    if (semesters.length === 0) {
      return { isInactive: false, reason: '', badgeText: '', message: '' };
    }

    const cat = sessionKey ? mapAsatidzSesiToCategorySession(sessionKey).cat : '';
    const getStart = (sem) => {
      if (!sem) return '';
      if (cat === 'mdnu') return sem.mdnuStart || sem.asramaStart || '';
      if (cat === 'asrama') return sem.asramaStart || sem.mdnuStart || '';
      const a = sem.asramaStart || '';
      const m = sem.mdnuStart || '';
      if (a && m) return a < m ? a : m;
      return a || m || '';
    };

    const targetDate = String(dateISO);
    const activeCoverage = semesters.some(sem => {
      if (!sem || sem.status === 'upcoming') return false;
      const start = getStart(sem);
      const end = sem.endDate || '';
      return (!start || targetDate >= start) && (!end || targetDate <= end);
    });
    if (activeCoverage) {
      return { isInactive: false, reason: '', badgeText: '', message: '' };
    }

    const activeSem = semesters.find(sem => sem && sem.status === 'active') || null;
    if (activeSem) {
      const start = getStart(activeSem);
      if (start && targetDate < start) {
        return {
          isInactive: true,
          reason: 'kbm_not_started',
          badgeText: '🔒 KBM Belum Dimulai',
          message: `KBM ${activeSem.shortLabel || activeSem.label || ''} baru dimulai tanggal ${start}.`,
        };
      }
      return {
        isInactive: true,
        reason: 'kbm_ended',
        badgeText: '🔒 KBM Sedang Libur',
        message: `Periode KBM ${activeSem.shortLabel || activeSem.label || ''} telah berakhir.`,
      };
    }

    const upcomingSem = semesters.find(sem => sem && sem.status === 'upcoming') || null;
    const semLabel = (upcomingSem && (upcomingSem.shortLabel || upcomingSem.label)) || 'Semester 2';
    return {
      isInactive: true,
      reason: 'kbm_not_started',
      badgeText: '🔒 KBM Belum Berjalan',
      message: `KBM belum berjalan (${semLabel} belum diaktifkan di Portal Admin → Pengaturan Semester).`,
    };
  }

  function getStorageAdapter() {
    return (typeof PPNUStorageAdapter !== 'undefined' && PPNUStorageAdapter)
      || (globalObj && globalObj.PPNUStorageAdapter)
      || null;
  }

  function getRules(injected) {
    return injected
      || (typeof PPNURules !== 'undefined' && PPNURules)
      || (globalObj && globalObj.PPNURules)
      || null;
  }

  function getScheduleMod(injected) {
    return injected
      || (typeof PPNUAsatidzSchedule !== 'undefined' && PPNUAsatidzSchedule)
      || (globalObj && globalObj.PPNUAsatidzSchedule)
      || null;
  }

  function getFrozenDate(injected) {
    if (typeof injected === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(injected)) return injected;
    const adapter = getStorageAdapter();
    if (adapter && typeof adapter.getFrozenUntilDate === 'function') {
      return adapter.getFrozenUntilDate();
    }
    return DEFAULT_FROZEN;
  }

  function getNextDayISO(dateISO) {
    if (!dateISO || !/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return '';
    const [y, m, d] = dateISO.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + 1));
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
  }

  function getDayIndexFromISO(dateISO) {
    if (!dateISO || !/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return -1;
    const [y, m, d] = dateISO.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  }

  function getBorrowedMalamSabtuSession(dateISO, malamSabtuMap) {
    const map = malamSabtuMap || state.malamSabtuMap || {};
    const val = map[dateISO];
    if (val === 'pel1' || val === 'pel2' || val === 'pel3') return val;
    return 'pel1';
  }

  function getPutriRules() {
    const ref = (typeof window !== 'undefined' && window.PPNUAsramaPutriRules)
      || (typeof PPNUAsramaPutriRules !== 'undefined' && PPNUAsramaPutriRules)
      || (globalObj && globalObj.PPNUAsramaPutriRules)
      || null;
    if (ref) return ref;
    if (typeof require === 'function') {
      try { return require('../asrama-putri-rules.js'); } catch (e) {}
    }
    return null;
  }

  function mapAsatidzSesiToCategorySession(sesi) {
    const s = String(sesi || '').toLowerCase().trim();
    if (s === 'pagi' || s === 'subuh') return { cat: 'asrama', sess: 'subuh' };
    if (s === 'tahfidz') return { cat: 'asrama', sess: 'tahfidz' };
    if (s === 'maghrib') return { cat: 'asrama', sess: 'maghrib' };
    if (s === 'malam') return { cat: 'asrama', sess: 'malam' };
    if (s === 'sore') return { cat: 'mdnu', sess: 'sore' };
    if (s === 'jam1' || s === 'pel1') return { cat: 'mdnu', sess: 'pel1' };
    if (s === 'jam2' || s === 'pel2') return { cat: 'mdnu', sess: 'pel2' };
    if (s === 'jam3' || s === 'pel3') return { cat: 'mdnu', sess: 'pel3' };
    return { cat: 'mdnu', sess: s || 'pel1' };
  }

  function isSessionOffByCalendar({ sessionKey, dateISO, classId = '', holidaysMap, malamSabtuMap, rules, semesterConfig } = {}) {
    if (!dateISO || !/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) {
      return { isOff: false, reason: '', badgeText: '', message: '' };
    }
    const { cat, sess } = mapAsatidzSesiToCategorySession(sessionKey);
    const dow = getDayIndexFromISO(dateISO);
    const isPutri = isPutriCode(classId);

    if (isPutri) {
      const pr = getPutriRules();
      if (pr && typeof pr.evaluateSessionOff === 'function') {
        const cfg = (semesterConfig !== undefined) ? semesterConfig : state.semesterConfig;
        const res = pr.evaluateSessionOff(sess, dateISO, cfg);
        if (res && res.isOff) return res;
      }
    } else {
      if (sess === 'tahfidz' || sess === 'maghrib') {
        return {
          isOff: true,
          reason: 'putra_no_session',
          badgeText: '🔒 Khusus Asrama Putri',
          message: 'Sesi Tahfidz & Maghrib khusus untuk Asrama Putri.',
        };
      }
      if (sess === 'subuh' && (dow === 0 || dow === 5)) {
        return {
          isOff: true,
          reason: 'routine_holiday',
          badgeText: '🔒 Libur Rutin Subuh',
          message: 'Sesi Pagi libur rutin Jumat & Ahad.',
        };
      }
      if (sess === 'malam') {
        const cleanClass = String(classId || '').toUpperCase().trim();
        const isActiveMalam = (dow === 4 || dow === 5 || (dow === 0 && cleanClass === '1UA'));
        if (!isActiveMalam) {
          return {
            isOff: true,
            reason: 'routine_holiday',
            badgeText: '🔒 Tidak Ada Asrama Malam',
            message: 'Asrama Malam dijadwalkan Kamis & Jumat malam (serta Ahad malam khusus 1UA).',
          };
        }
      }

      if (sess === 'sore') {
        const cleanClass = String(classId || '').toUpperCase().trim();
        if (dow !== 0 && dow !== 4 && dow !== 6) {
          return {
            isOff: true,
            reason: 'sore_no_schedule',
            badgeText: '🔒 Tidak Ada Sesi Sore',
            message: 'Sesi Sore hanya berlaku untuk 1UA (Sabtu & Ahad) dan 2WA (Kamis).',
          };
        }
        if (cleanClass) {
          const allowedSore = (cleanClass === '1UA' && (dow === 0 || dow === 6))
            || (cleanClass === '2WA' && dow === 4);
          if (!allowedSore) {
            return {
              isOff: true,
              reason: 'sore_class_off',
              badgeText: '🔒 Tidak Ada Sesi Sore',
              message: `Kelas ${cleanClass} tidak memiliki jadwal MDNU Sore pada hari ini.`,
            };
          }
        }
      }

      if (dow === 4 && (sess === 'pel1' || sess === 'pel2' || sess === 'pel3')) {
        return {
          isOff: true,
          reason: 'thursday_night_holiday',
          badgeText: '🔒 Libur Kamis Malam',
          message: 'Kamis malam (Malam Jumat) rutin libur MDNU.',
        };
      }

      if (dow === 5 && (sess === 'pel1' || sess === 'pel2' || sess === 'pel3')) {
        const borrowed = getBorrowedMalamSabtuSession(dateISO, malamSabtuMap);
        if (sess === borrowed) {
          return {
            isOff: true,
            reason: 'malam_sabtu_borrowed',
            badgeText: '🔒 Dipakai Asrama',
            message: 'Sesi ini dipakai kegiatan Asrama (Malam Sabtu), tidak ada kelas MDNU.',
          };
        }
      }
    }

    const r = getRules(rules);
    const hMap = holidaysMap || state.holidaysMap || {};
    if (r && typeof r.isSessionHoliday === 'function' && r.isSessionHoliday(hMap, dateISO, cat, sess, { isPutri })) {
      const desc = typeof r.getHolidayDescription === 'function' ? r.getHolidayDescription(hMap, dateISO, { isPutri }) : '';
      return {
        isOff: true,
        reason: 'admin_holiday',
        badgeText: '🔒 Libur Khusus',
        message: 'Hari/sesi ini diliburkan Admin' + (desc ? `: ${desc}` : '.'),
      };
    }

    return { isOff: false, reason: '', badgeText: '', message: '' };
  }

  function detectLiveSantriSession({ wibTime, classId = '', allowedSessions = null, holidaysMap, malamSabtuMap, rules, semesterConfig } = {}) {
    if (!wibTime || !wibTime.dateISO || !wibTime.timeStr) return '';
    const time = String(wibTime.timeStr).slice(0, 5);
    const dateISO = wibTime.dateISO;
    const dow = getDayIndexFromISO(dateISO);

    const pr = getPutriRules();
    const isPutriPengurus = Boolean(pr && Array.isArray(allowedSessions) && allowedSessions.some(s => pr.isPutriOnlySessionKey(s)) && !allowedSessions.includes('pel1'));
    const onlyAsrama = Array.isArray(allowedSessions) && allowedSessions.length > 0 && allowedSessions.every(s => s === 'subuh' || s === 'malam');
    let candidate = '';
    if (isPutriPengurus) {
      candidate = pr.detectLiveSession(time, dow);
    } else {
      if (time >= '05:00' && time < '06:30') candidate = 'subuh';
      else if (onlyAsrama && time >= '18:30' && time <= '23:00') candidate = 'malam';
      else if (time >= '15:00' && time < '18:00' && (dow === 0 || dow === 4 || dow === 6)) candidate = 'sore';
      else if (time >= '18:30' && time < '19:40') candidate = 'pel1';
      else if (time >= '19:40' && time < '21:00') candidate = 'pel2';
      else if (time >= '21:00' && time <= '22:30') candidate = 'pel3';
      if (!candidate && isPutriCode(classId) && pr) candidate = pr.detectLiveSession(time, dow);
    }

    if (!candidate) return '';
    if (evaluateKbmPeriodGuard({ sessionKey: candidate, dateISO, semesterConfig }).isInactive) return '';
    const off = isSessionOffByCalendar({ sessionKey: candidate, dateISO, classId, holidaysMap, malamSabtuMap, rules });
    return off.isOff ? '' : candidate;
  }

  function evaluateSantriSessionGuard({
    sessionKey,
    targetDateISO,
    classId = '',
    wibTime,
    isPiketMode = false,
    holidaysMap,
    malamSabtuMap,
    frozenUntilDate,
    scheduleMod,
    rules,
    semesterConfig,
  } = {}) {
    const frozen = getFrozenDate(frozenUntilDate);
    if (targetDateISO && String(targetDateISO) <= frozen) {
      return {
        allowed: false,
        reason: 'frozen',
        badgeText: '🔒 Arsip Terkunci',
        message: `Tanggal ${targetDateISO} terkunci dalam arsip historis (<= ${frozen}).`,
        windowLabel: '',
      };
    }

    const kbm = evaluateKbmPeriodGuard({ sessionKey, dateISO: targetDateISO, semesterConfig });
    if (kbm.isInactive) {
      return {
        allowed: false,
        reason: kbm.reason,
        badgeText: kbm.badgeText,
        message: kbm.message,
        windowLabel: '',
      };
    }

    const off = isSessionOffByCalendar({ sessionKey, dateISO: targetDateISO, classId, holidaysMap, malamSabtuMap, rules, semesterConfig });
    if (off.isOff) {
      return {
        allowed: false,
        reason: off.reason,
        badgeText: off.badgeText,
        message: off.message,
        windowLabel: '',
      };
    }

    const pr = getPutriRules();
    const putriLock = (isPutriCode(classId) && pr && typeof pr.evaluateTimeLock === 'function')
      ? pr.evaluateTimeLock({ sessionKey, targetDateISO, wibTime, isPiketMode })
      : null;
    if (putriLock) {
      return { ...putriLock, holidayNotice: '' };
    }

    const sched = getScheduleMod(scheduleMod);
    const base = sched && typeof sched.evaluateSessionTimeLock === 'function'
      ? sched.evaluateSessionTimeLock({ sessionKey, targetDateISO, wibTime, isPiketMode })
      : { allowed: true, reason: '', badgeText: '', message: '', windowLabel: '' };

    return {
      ...base,
      holidayNotice: '',
    };
  }

  function evaluateAsatidzEntryGuard({
    sesi,
    targetDateISO,
    classId = '',
    isPiketMode = false,
    holidaysMap,
    malamSabtuMap,
    frozenUntilDate,
    rules,
    semesterConfig,
  } = {}) {
    const holidayInfo = isSessionOffByCalendar({ sessionKey: sesi, dateISO: targetDateISO, classId, holidaysMap, malamSabtuMap, rules });
    const kbmInfo = evaluateKbmPeriodGuard({ sessionKey: sesi, dateISO: targetDateISO, semesterConfig });
    const frozen = getFrozenDate(frozenUntilDate);
    if (targetDateISO && String(targetDateISO) <= frozen) {
      return {
        allowed: false,
        reason: 'frozen',
        badgeText: '🔒 Arsip Terkunci',
        message: `Tanggal ${targetDateISO} terkunci historis (<= ${frozen}).`,
        holidayInfo,
        kbmInfo,
      };
    }

    if (kbmInfo.isInactive) {
      return {
        allowed: false,
        reason: kbmInfo.reason,
        badgeText: kbmInfo.badgeText,
        message: kbmInfo.message,
        holidayInfo,
        kbmInfo,
      };
    }

    if (holidayInfo.isOff) {
      return {
        allowed: false,
        reason: holidayInfo.reason,
        badgeText: holidayInfo.badgeText,
        message: holidayInfo.message,
        holidayInfo,
        kbmInfo,
      };
    }

    if (!isPiketMode) {
      return {
        allowed: false,
        reason: 'piket_only',
        badgeText: '🔒 Khusus Piket',
        message: 'Pengisian absen asatidz sementara khusus petugas Piket. Buka Mode Piket untuk mengisi.',
        holidayInfo,
        kbmInfo,
      };
    }

    return {
      allowed: true,
      reason: 'piket_unlocked',
      badgeText: '🔓 Mode Piket',
      message: '',
      holidayInfo,
      kbmInfo,
    };
  }

  function isAsatidzSlotHoliday(slot, dateISO, holidaysMap, malamSabtuMap, rules, semesterConfig) {
    if (!slot) return false;
    if (evaluateKbmPeriodGuard({ sessionKey: slot.sesi, dateISO, semesterConfig }).isInactive) return true;
    return isSessionOffByCalendar({
      sessionKey: slot.sesi,
      dateISO,
      classId: slot.kelasCode || '',
      holidaysMap,
      malamSabtuMap,
      rules,
    }).isOff;
  }

  function hasClassSubmission({ cls, dateISO, sessionKey, cat, classSubmissionsMap, manualCellOverrides, students } = {}) {
    const subs = classSubmissionsMap || state.classSubmissionsMap || {};
    if (subs[`${dateISO}__${cls}__${sessionKey}__${cat}`]) return true;
    if (!Array.isArray(students) || students.length === 0 || !manualCellOverrides) return false;
    return students.some(s => {
      const k = `${s.pin}__${dateISO}__${sessionKey}__${cat}`;
      return manualCellOverrides[k] !== undefined && manualCellOverrides[k] !== null;
    });
  }

  function hasAsatidzSlotSantriSaved({ slot, dateISO, classSubmissionsMap, manualCellOverrides, scheduleMod } = {}) {
    const sched = getScheduleMod(scheduleMod);
    if (!slot || !sched || typeof sched.mapAsatidzSessionToSantriCheck !== 'function') return false;
    const mapped = sched.mapAsatidzSessionToSantriCheck(slot.sesi, slot.kelasCode);
    if (!mapped) return false;
    const subs = classSubmissionsMap || state.classSubmissionsMap || {};
    const ovr = manualCellOverrides || {};
    const suffix = `__${dateISO}__${mapped.sess}__${mapped.cat}`;

    if (mapped.anyPutraClass) {
      if (PUTRA_CLASSES.some(c => Boolean(subs[`${dateISO}__${c}__${mapped.sess}__${mapped.cat}`]))) return true;
      return Object.keys(ovr).some(k => k.endsWith(suffix) && ovr[k] !== null);
    }

    if (subs[`${dateISO}__${slot.kelasCode}__${mapped.sess}__${mapped.cat}`]) return true;
    const prefix = `${slot.kelasCode}`;
    return Object.keys(ovr).some(k => k.startsWith(prefix) && k.endsWith(suffix) && ovr[k] !== null);
  }

  function getAsatidzActorLabel(profile, isPiketMode) {
    const nama = profile && profile.nama ? String(profile.nama).trim() : '';
    if (nama) return isPiketMode ? `Piket (${nama})` : nama;
    return isPiketMode ? 'Piket Pengelola' : 'Ustadz';
  }

  function buildAutoHadirAsatidzUpdates({
    root,
    dateISO,
    sessionKey,
    kelasCode,
    profile,
    isPiketMode = false,
    mergedSchedule = [],
    asatidzMatrixData = {},
    wibTime,
    frozenUntilDate,
    scheduleMod,
  } = {}) {
    const empty = { updates: {}, entries: [] };
    if (isPiketMode) return empty;
    const myName = profile && profile.nama ? String(profile.nama).trim() : '';
    if (!myName) return empty;
    const matchKeyOf = (raw) => (
      typeof globalObj.normalizeTeacherMatchKey === 'function'
        ? globalObj.normalizeTeacherMatchKey(raw)
        : String(raw || '').replace(/^\s*(?:ustadzah|ustadz|ustz|ust)\.?\s+/i, '').replace(/\s+/g, ' ').replace(/[.,\s]+$/g, '').trim().toLowerCase()
    );
    const myKey = matchKeyOf(myName);
    if (!dateISO || String(dateISO) <= getFrozenDate(frozenUntilDate)) return empty;

    const sessionMap = { subuh: 'pagi', sore: 'sore', pel1: 'jam1', pel2: 'jam2', pel3: 'jam3' };
    const asatidzSesi = sessionMap[String(sessionKey || '').toLowerCase().trim()];
    if (!asatidzSesi) return empty;

    const sched = getScheduleMod(scheduleMod);
    if (!sched || typeof sched.getScheduleForDate !== 'function' || typeof sched.expandSlotEntries !== 'function') {
      return empty;
    }

    const kCode = String(kelasCode || '').toUpperCase().trim();
    const daySlots = sched.getScheduleForDate(dateISO, mergedSchedule, { sesi: asatidzSesi });
    const dayMatrix = (asatidzMatrixData && asatidzMatrixData[dateISO]) || {};
    const skipSet = sched.SKIP_MASTER_TEACHERS;
    const updates = {};
    const entries = [];

    daySlots.forEach(sl => {
      const slCode = String(sl.kelasCode || '').toUpperCase().trim();
      const matchesClass = (slCode === kCode) || (asatidzSesi === 'pagi' && (slCode === 'ASRAMA' || slCode === 'QURAN'));
      if (!matchesClass) return;

      sched.expandSlotEntries(sl).forEach(entry => {
        if (skipSet && skipSet.has(entry.teacherName)) return;
        const entryKeyName = matchKeyOf(entry.teacherName);
        if (entryKeyName !== myKey) return;

        const existing = dayMatrix[entry.entryKey];
        if (existing && existing.status) return;

        const payload = {
          status: 'H',
          slotId: entry.slot.id,
          sesi: entry.slot.sesi,
          kelompok: entry.slot.kelompok || 'Putra',
          kelasCode: entry.slot.kelasCode || '',
          tipe: entry.slot.tipe || 'regular',
          teacherName: myName,
          badalName: '',
          catatan: `Auto Hadir dari Absen Santri (${kCode})`,
          waktu: (wibTime && wibTime.timeStr) || '',
          dicatatOleh: `Auto Absen Santri (${myName})`,
          autoFromSantri: true,
          updatedAt: new Date().toISOString(),
        };
        updates[`/${root}/asatidzMatrix/${dateISO}/${entry.entryKey}`] = payload;
        entries.push({ entryKey: entry.entryKey, payload });
      });
    });

    return { updates, entries };
  }

  function syncDateInputMinBounds() {
    if (typeof document === 'undefined') return;
    const minISO = getNextDayISO(getFrozenDate());
    if (!minISO) return;
    ['inputTanggalUstadz', 'inputTanggalAsatidzA'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.setAttribute('min', minISO);
    });
  }

  function loadOfflineCalendarCache() {
    if (typeof localStorage === 'undefined') return;
    try {
      const frozen = localStorage.getItem('ppnu_cached_frozenUntilDate');
      const adapter = getStorageAdapter();
      if (frozen && /^\d{4}-\d{2}-\d{2}$/.test(frozen) && adapter && typeof adapter.setFrozenUntilDate === 'function') {
        adapter.setFrozenUntilDate(frozen);
      }
      const h = localStorage.getItem('ppnu_cached_holidays');
      if (h) state.holidaysMap = JSON.parse(h) || {};
      const ms = localStorage.getItem('ppnu_cached_malamSabtu');
      if (ms) state.malamSabtuMap = JSON.parse(ms) || {};
      const cs = localStorage.getItem('ppnu_cached_classSubmissions');
      if (cs) state.classSubmissionsMap = JSON.parse(cs) || {};
      const sc = localStorage.getItem('ppnu_cached_semesterConfig');
      if (sc) state.semesterConfig = JSON.parse(sc) || null;
    } catch (e) {}
    syncDateInputMinBounds();
  }

  function recordLocalClassSubmission(key, value) {
    if (!key) return;
    state.classSubmissionsMap[key] = value;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('ppnu_cached_classSubmissions', JSON.stringify(state.classSubmissionsMap));
      }
    } catch (e) {}
  }

  function initCalendarSync(db, root, onUpdate) {
    if (!db || !root) return;
    const notify = (kind) => { if (typeof onUpdate === 'function') onUpdate(kind); };

    db.ref(`${root}/frozenUntilDate`).on('value', snap => {
      const val = snap.val();
      const adapter = getStorageAdapter();
      if (adapter && typeof adapter.setFrozenUntilDate === 'function') {
        adapter.setFrozenUntilDate(val);
      }
      try {
        if (typeof localStorage !== 'undefined') {
          if (val && /^\d{4}-\d{2}-\d{2}$/.test(val)) localStorage.setItem('ppnu_cached_frozenUntilDate', val);
          else localStorage.removeItem('ppnu_cached_frozenUntilDate');
        }
      } catch (e) {}
      syncDateInputMinBounds();
      notify('frozen');
    });

    db.ref(`${root}/holidays`).on('value', snap => {
      state.holidaysMap = snap.val() || {};
      try { if (typeof localStorage !== 'undefined') localStorage.setItem('ppnu_cached_holidays', JSON.stringify(state.holidaysMap)); } catch (e) {}
      notify('holidays');
    });

    db.ref(`${root}/settingMalamSabtuPerTanggal`).on('value', snap => {
      state.malamSabtuMap = snap.val() || {};
      try { if (typeof localStorage !== 'undefined') localStorage.setItem('ppnu_cached_malamSabtu', JSON.stringify(state.malamSabtuMap)); } catch (e) {}
      notify('malamSabtu');
    });

    db.ref(`${root}/meta/classSubmissions`).on('value', snap => {
      state.classSubmissionsMap = snap.val() || {};
      try { if (typeof localStorage !== 'undefined') localStorage.setItem('ppnu_cached_classSubmissions', JSON.stringify(state.classSubmissionsMap)); } catch (e) {}
      notify('classSubmissions');
    });

    db.ref(`${root}/semesterConfig`).on('value', snap => {
      const adapter = getStorageAdapter();
      state.semesterConfig = snap.val() || (adapter && adapter.DEFAULT_SEMESTER_CONFIG) || null;
      if (state.semesterConfig && typeof window !== 'undefined' && window.PPNUAsramaPutriRules && typeof window.PPNUAsramaPutriRules.setStartDateFromSemesterConfig === 'function') {
        window.PPNUAsramaPutriRules.setStartDateFromSemesterConfig(state.semesterConfig);
      }
      try {
        if (typeof localStorage !== 'undefined' && state.semesterConfig) {
          localStorage.setItem('ppnu_cached_semesterConfig', JSON.stringify(state.semesterConfig));
        }
      } catch (e) {}
      notify('semesterConfig');
    });
  }

  const exported = {
    state,
    setSemesterConfig,
    evaluateKbmPeriodGuard,
    getNextDayISO,
    getDayIndexFromISO,
    getBorrowedMalamSabtuSession,
    mapAsatidzSesiToCategorySession,
    isSessionOffByCalendar,
    detectLiveSantriSession,
    evaluateSantriSessionGuard,
    evaluateAsatidzEntryGuard,
    isAsatidzSlotHoliday,
    hasClassSubmission,
    hasAsatidzSlotSantriSaved,
    getAsatidzActorLabel,
    buildAutoHadirAsatidzUpdates,
    syncDateInputMinBounds,
    loadOfflineCalendarCache,
    recordLocalClassSubmission,
    initCalendarSync,
  };

  if (typeof window !== 'undefined') window.PPNUUstadzGuards = exported;
  if (typeof globalObj !== 'undefined') globalObj.PPNUUstadzGuards = exported;
  if (typeof module !== 'undefined' && module.exports) module.exports = exported;
})(typeof globalThis !== 'undefined' ? globalThis : this);
