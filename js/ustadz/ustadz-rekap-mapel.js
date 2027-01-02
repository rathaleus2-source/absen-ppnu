/**
 * ustadz-rekap-mapel.js - Rekap Presensi Santri per Mata Pelajaran yang Diampu Ustadz
 */
(function (globalObj) {
  const PUTRA_CLASSES = ['1UA', '2UA', '1WA', '2WA', '2AA'];
  const ALL_CLASSES = ['1UA', '2UA', '1WA', '2WA', '2AA', '2UB', '2WB', '1WB'];
  const CLASS_FULL_LABEL = {
    '2UA': '2 Ulya A',
    '1UA': '1 Ulya A',
    '2WA': '2 Wustho A',
    '1WA': '1 Wustho A',
    '2AA': '2 Awaliyah',
    '2UB': '2 Ulya B',
    '2WB': '2 Wustho B',
    '1WB': '1 Wustho B',
  };
  const ASATIDZ_TO_SANTRI_SESI = { pagi: 'subuh', sore: 'sore', jam1: 'pel1', jam2: 'pel2', jam3: 'pel3' };
  const SESI_SHORT_LABEL = { subuh: 'Pagi', sore: 'Sore', pel1: 'Pel 1', pel2: 'Pel 2', pel3: 'Pel 3' };
  const DAY_SHORT_INDO = { MINGGU: 'Ahad', SENIN: 'Senin', SELASA: 'Selasa', RABU: 'Rabu', KAMIS: 'Kamis', JUMAT: 'Jumat', SABTU: 'Sabtu' };
  const BULAN_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const BULAN_FULL = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

  const uiState = {
    selectedMapelKey: '',
    selectedPeriod: '',
    sortBy: 'alpha_desc',
    searchQuery: '',
    expandedPins: new Set(),
    lastResult: null,
  };

  function normTeacher(name) {
    if (typeof normalizeTeacherMatchKey === 'function') return normalizeTeacherMatchKey(name);
    if (globalObj && globalObj.PPNUShared && typeof globalObj.PPNUShared.normalizeTeacherMatchKey === 'function') {
      return globalObj.PPNUShared.normalizeTeacherMatchKey(name);
    }
    return String(name || '').replace(/^\s*(?:ustadzah|ustadz|ustz|ust)\.?\s+/i, '').replace(/\s+/g, ' ').replace(/[.,\s]+$/g, '').trim().toLowerCase();
  }

  function esc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function getSemesterHelper(injected) {
    if (injected && typeof injected.resolvePeriodDateRange === 'function') return injected;
    if (typeof PPNUStorageAdapter !== 'undefined' && typeof PPNUStorageAdapter.resolvePeriodDateRange === 'function') return PPNUStorageAdapter;
    if (globalObj && globalObj.PPNUStorageAdapter && typeof globalObj.PPNUStorageAdapter.resolvePeriodDateRange === 'function') return globalObj.PPNUStorageAdapter;
    return null;
  }

  function resolveSantriClassLabel(rawKelas, pin) {
    const clean = String(rawKelas || '').trim();
    if (clean && clean !== '-' && clean !== 'OTHER') {
      const upper = clean.toUpperCase();
      return CLASS_FULL_LABEL[upper] || clean;
    }
    const prefix = String(pin || '').toUpperCase().trim().slice(0, 3);
    return CLASS_FULL_LABEL[prefix] || prefix || '-';
  }

  function formatDateShortIndo(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return String(iso || '-');
    const [, m, d] = iso.split('-').map(Number);
    return `${d} ${BULAN_SHORT[m - 1] || m}`;
  }

  function buildTeacherMapelOptions({ mergedSchedule = [], teacherName = '', isPiketMode = false } = {}) {
    const myKey = normTeacher(teacherName);
    const groups = new Map();
    const classOrder = ['2UA', '1UA', '2WA', '1WA', '2AA', '2UB', '2WB', '1WB', 'ASRAMA', 'QURAN'];

    (mergedSchedule || []).forEach(slot => {
      if (!slot || slot.active === false) return;
      const sesiKey = ASATIDZ_TO_SANTRI_SESI[String(slot.sesi || '').toLowerCase().trim()];
      if (!sesiKey) return;

      const teachers = Array.isArray(slot.teachers) ? slot.teachers : [];
      if (!isPiketMode && (!myKey || !teachers.some(t => normTeacher(t) === myKey))) return;

      const kelasCode = String(slot.kelasCode || '').toUpperCase().trim();
      if (!ALL_CLASSES.includes(kelasCode) && !(sesiKey === 'subuh' && (kelasCode === 'ASRAMA' || kelasCode === 'QURAN'))) return;

      const mapelRaw = String(slot.mapel || '-').trim();
      const category = (sesiKey === 'subuh') ? 'asrama' : 'mdnu';
      const groupKey = `${kelasCode}__${category}__${mapelRaw.toLowerCase().replace(/\s+/g, ' ')}`;
      const isTeam = String(slot.tipe || '').toLowerCase() === 'sorogan' && teachers.length > 1;

      if (!groups.has(groupKey)) {
        groups.set(groupKey, {
          key: groupKey,
          kelasCode,
          kelasLabel: slot.kelasLabel || kelasCode,
          mapel: mapelRaw,
          category,
          isTeamSorogan: isTeam,
          teachers: new Set(),
          slots: [],
          daySessionKeys: new Set(),
        });
      }

      const entry = groups.get(groupKey);
      if (isTeam) entry.isTeamSorogan = true;
      teachers.forEach(t => { if (t) entry.teachers.add(t); });

      const dayKey = String(slot.day || '').toUpperCase().trim();
      const dsKey = `${dayKey}__${sesiKey}`;
      if (dayKey && !entry.daySessionKeys.has(dsKey)) {
        entry.daySessionKeys.add(dsKey);
        entry.slots.push({ day: dayKey, sesi: sesiKey, asatidzSesi: slot.sesi });
      }
    });

    return Array.from(groups.values()).map(g => {
      const slotLabels = g.slots.map(s => `${DAY_SHORT_INDO[s.day] || s.day} ${SESI_SHORT_LABEL[s.sesi] || s.sesi}`);
      return {
        key: g.key,
        kelasCode: g.kelasCode,
        kelasLabel: g.kelasLabel,
        mapel: g.mapel,
        category: g.category,
        isTeamSorogan: g.isTeamSorogan,
        teachers: Array.from(g.teachers),
        slots: g.slots,
        scheduleSummary: slotLabels.join(', '),
        displayLabel: `${g.kelasCode} — ${g.mapel} (${slotLabels.join(', ')})`,
      };
    }).sort((a, b) => {
      const ia = classOrder.indexOf(a.kelasCode);
      const ib = classOrder.indexOf(b.kelasCode);
      if ((ia === -1 ? 99 : ia) !== (ib === -1 ? 99 : ib)) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      return a.mapel.localeCompare(b.mapel, 'id');
    });
  }

  function buildPeriodOptions({ semesterConfig = null, category = 'mdnu', todayISO = '', semesterMod = null } = {}) {
    const semMod = getSemesterHelper(semesterMod);
    const today = /^\d{4}-\d{2}-\d{2}$/.test(String(todayISO || ''))
      ? String(todayISO)
      : new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);

    const options = [];
    let activeSem = null;
    if (semMod && typeof semMod.normalizeSemesterConfig === 'function') {
      const norm = semMod.normalizeSemesterConfig(semesterConfig);
      activeSem = semMod.getActiveSemester(norm);
      if (activeSem) options.push({ value: `sem:${activeSem.id}`, label: `${activeSem.label} (Aktif)` });
      norm.semesters.forEach(s => {
        if (!s || (activeSem && s.id === activeSem.id) || s.status === 'upcoming') return;
        options.push({ value: `sem:${s.id}`, label: s.label });
      });
    } else {
      options.push({ value: 'all', label: 'Semester Aktif' });
    }

    const startISO = activeSem
      ? ((category === 'mdnu' ? activeSem.mdnuStart : activeSem.asramaStart) || activeSem.asramaStart || '2026-12-01')
      : '2026-12-01';
    const rawEnd = (activeSem && activeSem.endDate && activeSem.endDate < today) ? activeSem.endDate : today;
    if (/^\d{4}-\d{2}-\d{2}$/.test(startISO) && /^\d{4}-\d{2}-\d{2}$/.test(rawEnd) && startISO <= rawEnd) {
      const months = [];
      let [y, m] = startISO.split('-').map(Number);
      const [ey, em] = rawEnd.split('-').map(Number);
      while (y < ey || (y === ey && m <= em)) {
        months.push({ value: `${y}-${String(m).padStart(2, '0')}`, label: `Bulan ${BULAN_FULL[m - 1] || m} ${y}` });
        m++;
        if (m > 12) { m = 1; y++; }
      }
      months.reverse().forEach(opt => options.push(opt));
    }
    return options;
  }

  function enumerateDatesInRange(startISO, endISO) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startISO) || !/^\d{4}-\d{2}-\d{2}$/.test(endISO) || startISO > endISO) return [];
    const out = [];
    const cur = new Date(`${startISO}T00:00:00Z`);
    const end = new Date(`${endISO}T00:00:00Z`);
    while (cur <= end) {
      out.push(cur.toISOString().slice(0, 10));
      cur.setUTCDate(cur.getUTCDate() + 1);
    }
    return out;
  }

  function computeMapelRecap(params = {}) {
    const {
      mapelOption, periodVal = '', todayISO = '', santriList = [],
      mdnuMatrix = {}, asramaMatrix = {}, manualCellOverrides = {}, permissionDetailsMap = {},
      statusSantriAsrama = {}, statusSantriMDNU = {}, cutiSantri = {}, dispensasiSantri = {},
      tglMulaiLajuSantri = {}, tanggalMulaiSantri = {}, holidaysData = {},
      settingMalamSabtuPerTanggal = {}, semesterConfig = null,
      rulesMod = null, santriStoreMod = null, semesterMod = null,
    } = params;

    const empty = { mapelOption: mapelOption || null, periodLabel: '-', dateRange: { startISO: '', endISO: '' }, totalPertemuan: 0, avgHadirPct: 0, warningCount: 0, students: [], meetingDates: [] };
    if (!mapelOption || !Array.isArray(mapelOption.slots) || mapelOption.slots.length === 0) return empty;

    const rules = rulesMod || (typeof PPNURules !== 'undefined' ? PPNURules : null);
    const store = santriStoreMod || (typeof PPNUSantriStore !== 'undefined' ? PPNUSantriStore : null);
    const semMod = getSemesterHelper(semesterMod);
    if (!rules || typeof rules.getMDNUCell !== 'function' || typeof rules.getAsramaCell !== 'function') return empty;

    const today = /^\d{4}-\d{2}-\d{2}$/.test(String(todayISO || ''))
      ? String(todayISO)
      : (typeof rules.getWIBTime === 'function' ? rules.getWIBTime().dateISO : new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10));

    const category = mapelOption.category === 'asrama' ? 'asrama' : 'mdnu';
    let effectivePeriod = periodVal;
    if (!effectivePeriod && semMod && typeof semMod.getActiveSemester === 'function') {
      const act = semMod.getActiveSemester(semesterConfig);
      if (act && act.id) effectivePeriod = `sem:${act.id}`;
    }

    let startISO = '';
    let endISO = today;
    let periodLabel = 'Semester Aktif';
    if (semMod && typeof semMod.resolvePeriodDateRange === 'function') {
      const resolved = semMod.resolvePeriodDateRange(effectivePeriod || 'all', category, semesterConfig, today, true);
      startISO = resolved.minStartISO || '';
      endISO = resolved.maxEndISO || today;
      periodLabel = resolved.label || periodLabel;
    } else if (/^\d{4}-\d{2}$/.test(effectivePeriod)) {
      const [y, m] = effectivePeriod.split('-').map(Number);
      const lastDay = String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0');
      startISO = `${effectivePeriod}-01`;
      endISO = `${effectivePeriod}-${lastDay}` > today ? today : `${effectivePeriod}-${lastDay}`;
      periodLabel = `Bulan ${BULAN_FULL[m - 1] || m} ${y}`;
    }

    const targetClasses = (mapelOption.kelasCode === 'ASRAMA' || mapelOption.kelasCode === 'QURAN') ? PUTRA_CLASSES : [mapelOption.kelasCode];
    const filteredStudents = (santriList || []).filter(s => {
      if (!s || !s.pin) return false;
      const pin = String(s.pin).toUpperCase().trim();
      const clsMatch = targetClasses.some(cls => (store && typeof store.matchSantriClass === 'function')
        ? store.matchSantriClass(s, cls)
        : (pin.startsWith(cls) || String(s.kelas || '').toUpperCase().trim() === cls));
      if (!clsMatch) return false;
      const stAsr = statusSantriAsrama[pin] || s.status || 'mukim';
      const stMdn = statusSantriMDNU[pin] || 'aktif';
      if (stAsr === 'boyong' || stMdn === 'boyong') return false;
      if (category === 'asrama' && (stAsr === 'laju' || stAsr === 'kantin')) {
        const tglLaju = tglMulaiLajuSantri[pin];
        if (!tglLaju || (startISO && tglLaju <= startISO)) return false;
      }
      return true;
    }).map(s => {
      const pin = String(s.pin).toUpperCase().trim();
      return {
        pin,
        nama: s.nama || s.name || pin,
        kelas: resolveSantriClassLabel(s.kelas, pin),
      };
    });

    if (store && typeof store.compareSantri === 'function') filteredStudents.sort((a, b) => store.compareSantri(a, b));
    else filteredStudents.sort((a, b) => a.nama.localeCompare(b.nama, 'id'));

    const dayIndexMap = ['MINGGU', 'SENIN', 'SELASA', 'RABU', 'KAMIS', 'JUMAT', 'SABTU'];
    const slotsByDay = {};
    mapelOption.slots.forEach(sl => {
      if (!slotsByDay[sl.day]) slotsByDay[sl.day] = [];
      slotsByDay[sl.day].push(sl.sesi);
    });

    const statsByPin = {};
    filteredStudents.forEach(s => {
      statsByPin[s.pin] = { pin: s.pin, nama: s.nama, kelas: s.kelas, hadir: 0, izin: 0, alpha: 0, totalWajib: 0, pctHadir: 0, pctAlpha: 0, isWarning: false, alphaDates: [], izinDates: [] };
    });

    const activeMeetings = [];
    enumerateDatesInRange(startISO, endISO).forEach(dateISO => {
      const [y, m, d] = dateISO.split('-').map(Number);
      const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
      const sesiList = slotsByDay[dayIndexMap[dow]];
      if (!sesiList || sesiList.length === 0) return;

      sesiList.forEach(sesiKey => {
        let sessionHasActiveStudent = false;
        filteredStudents.forEach(s => {
          const pin = s.pin;
          const commonArgs = { pin, dateISO, dayOfWeek: dow, mdnuMatrix, asramaMatrix, manualCellOverrides, permissionDetailsMap, settingMalamSabtuPerTanggal, holidaysData, tanggalMulaiSantri, cutiSantri, dispensasiSantri };
          const cellObj = (category === 'asrama')
            ? rules.getAsramaCell({ ...commonArgs, statusSantriAsrama, tglMulaiLajuSantri })
            : rules.getMDNUCell({ ...commonArgs, statusSantriMDNU });

          const rawVal = String((cellObj && cellObj[sesiKey]) || '-').toUpperCase().trim();
          const st = statsByPin[pin];
          const lbl = sesiList.length > 1 ? `${formatDateShortIndo(dateISO)} (${SESI_SHORT_LABEL[sesiKey] || sesiKey})` : formatDateShortIndo(dateISO);
          if (rawVal === 'H' || rawVal === 'T') {
            st.hadir++;
            sessionHasActiveStudent = true;
          } else if (rawVal === 'I') {
            st.izin++;
            st.izinDates.push({ dateISO, sesiKey, label: lbl });
            sessionHasActiveStudent = true;
          } else if (rawVal === 'A') {
            st.alpha++;
            st.alphaDates.push({ dateISO, sesiKey, label: lbl });
            sessionHasActiveStudent = true;
          }
        });
        if (sessionHasActiveStudent) activeMeetings.push({ dateISO, sesiKey });
      });
    });

    let sumPctHadir = 0;
    let countedStudents = 0;
    let warningCount = 0;
    const students = filteredStudents.map(s => {
      const st = statsByPin[s.pin];
      st.totalWajib = st.hadir + st.izin + st.alpha;
      if (st.totalWajib > 0) {
        st.pctHadir = Math.round((st.hadir / st.totalWajib) * 1000) / 10;
        st.pctAlpha = Math.round((st.alpha / st.totalWajib) * 1000) / 10;
        sumPctHadir += st.pctHadir;
        countedStudents++;
      }
      st.isWarning = st.totalWajib > 0 && st.pctAlpha >= 15;
      if (st.isWarning) warningCount++;
      st.alphaDates.reverse();
      st.izinDates.reverse();
      return st;
    });

    return {
      mapelOption,
      periodLabel,
      dateRange: { startISO, endISO },
      totalPertemuan: activeMeetings.length,
      avgHadirPct: countedStudents > 0 ? Math.round((sumPctHadir / countedStudents) * 10) / 10 : 0,
      warningCount,
      students,
      meetingDates: activeMeetings,
    };
  }

  function sortRecapStudents(students = [], sortBy = 'alpha_desc') {
    const arr = students.slice();
    if (sortBy === 'nama_asc') arr.sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    else if (sortBy === 'hadir_desc') arr.sort((a, b) => (b.pctHadir - a.pctHadir) || (a.alpha - b.alpha) || a.nama.localeCompare(b.nama, 'id'));
    else arr.sort((a, b) => (b.alpha - a.alpha) || (b.pctAlpha - a.pctAlpha) || a.nama.localeCompare(b.nama, 'id'));
    return arr;
  }

  function getBrowserRuntimeContext() {
    const mergedSchedule = (typeof getEffectiveSchedule === 'function')
      ? getEffectiveSchedule()
      : (window.PPNUAsatidzSchedule ? PPNUAsatidzSchedule.getMergedSchedule(typeof cloudAsatidzSchedule !== 'undefined' ? cloudAsatidzSchedule : {}) : []);
    const gState = (window.PPNUUstadzGuards && window.PPNUUstadzGuards.state) || {};
    return {
      mergedSchedule,
      teacherName: (typeof currentUstadzProfile !== 'undefined' && currentUstadzProfile && currentUstadzProfile.nama) || '',
      isPiket: Boolean(typeof isPiketModeUnlocked !== 'undefined' && isPiketModeUnlocked),
      todayISO: (window.PPNURules && typeof PPNURules.getWIBTime === 'function') ? PPNURules.getWIBTime().dateISO : new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10),
      semesterConfig: gState.semesterConfig || null,
      holidaysData: gState.holidaysMap || {},
      settingMalamSabtuPerTanggal: gState.malamSabtuMap || {},
      santriList: typeof rawSantriList !== 'undefined' ? rawSantriList : [],
      mdnuMatrix: typeof rawMatrixData !== 'undefined' ? rawMatrixData : {},
      asramaMatrix: typeof rawAsramaMatrixData !== 'undefined' ? rawAsramaMatrixData : {},
      manualCellOverrides: typeof manualCellOverrides !== 'undefined' ? manualCellOverrides : {},
      permissionDetailsMap: typeof permissionsMap !== 'undefined' ? permissionsMap : {},
      statusSantriAsrama: typeof statusAsramaMap !== 'undefined' ? statusAsramaMap : {},
      statusSantriMDNU: typeof statusMDNUMap !== 'undefined' ? statusMDNUMap : {},
      cutiSantri: typeof cutiSantriMap !== 'undefined' ? cutiSantriMap : {},
      dispensasiSantri: typeof dispensasiSantriMap !== 'undefined' ? dispensasiSantriMap : {},
      tglMulaiLajuSantri: typeof tglMulaiLajuMap !== 'undefined' ? tglMulaiLajuMap : {},
      tanggalMulaiSantri: typeof tanggalMulaiSantriMap !== 'undefined' ? tanggalMulaiSantriMap : {},
    };
  }

  function renderRekapMapelPanel() {
    if (typeof document === 'undefined') return;
    const panel = document.getElementById('panelRekapMapel');
    if (!panel || panel.classList.contains('hidden')) return;

    const ctx = getBrowserRuntimeContext();
    const mapelOptions = buildTeacherMapelOptions({ mergedSchedule: ctx.mergedSchedule, teacherName: ctx.teacherName, isPiketMode: ctx.isPiket });
    const selMapel = document.getElementById('selectRekapMapel');
    const selPeriod = document.getElementById('selectRekapMapelPeriod');
    const listWrap = document.getElementById('rekapMapelStudentList');
    const soroganNote = document.getElementById('rekapMapelSoroganNote');
    const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = String(val); };
    if (!selMapel || !listWrap) return;

    if (mapelOptions.length === 0) {
      selMapel.innerHTML = '<option value="">Tidak ada jadwal mapel</option>';
      uiState.lastResult = null;
      if (soroganNote) soroganNote.classList.add('hidden');
      setTxt('kpiMapelPertemuan', 0); setTxt('kpiMapelHadir', '0%'); setTxt('kpiMapelRawan', 0); setTxt('kpiMapelSantri', 0);
      listWrap.innerHTML = '<div class="bg-white rounded-2xl p-6 text-center border border-slate-200 space-y-1.5"><div class="text-sm font-extrabold text-slate-900">Belum Ada Mata Pelajaran Terdaftar</div><p class="text-xs text-slate-500 max-w-md mx-auto">Akun Anda belum terhubung dengan jadwal kelas/mapel. Hubungi pengurus MDNU atau buka Mode Piket untuk melihat seluruh mapel.</p></div>';
      return;
    }

    if (!mapelOptions.some(m => m.key === uiState.selectedMapelKey)) {
      uiState.selectedMapelKey = mapelOptions[0].key;
      uiState.expandedPins.clear();
    }
    selMapel.innerHTML = mapelOptions.map(m => `<option value="${esc(m.key)}" ${m.key === uiState.selectedMapelKey ? 'selected' : ''}>${esc(m.displayLabel)}</option>`).join('');

    const activeMapel = mapelOptions.find(m => m.key === uiState.selectedMapelKey) || mapelOptions[0];
    const periodOptions = buildPeriodOptions({ semesterConfig: ctx.semesterConfig, category: activeMapel.category, todayISO: ctx.todayISO });
    if (selPeriod) {
      if (!periodOptions.some(p => p.value === uiState.selectedPeriod)) uiState.selectedPeriod = (periodOptions[0] && periodOptions[0].value) || 'all';
      selPeriod.innerHTML = periodOptions.map(p => `<option value="${esc(p.value)}" ${p.value === uiState.selectedPeriod ? 'selected' : ''}>${esc(p.label)}</option>`).join('');
    }
    if (soroganNote) soroganNote.classList.toggle('hidden', !activeMapel.isTeamSorogan);

    const result = computeMapelRecap({ ...ctx, mapelOption: activeMapel, periodVal: uiState.selectedPeriod });
    uiState.lastResult = result;
    setTxt('kpiMapelPertemuan', result.totalPertemuan);
    setTxt('kpiMapelHadir', `${result.avgHadirPct}%`);
    setTxt('kpiMapelRawan', result.warningCount);
    setTxt('kpiMapelSantri', result.students.length);

    if (result.students.length === 0) {
      listWrap.innerHTML = `<div class="bg-white rounded-2xl p-6 text-center border border-slate-200 text-xs text-slate-500">Daftar santri kelas <b>${esc(activeMapel.kelasLabel)}</b> masih kosong atau sedang dimuat.</div>`;
      return;
    }

    const q = uiState.searchQuery.trim().toLowerCase();
    const sorted = sortRecapStudents(result.students, uiState.sortBy).filter(s => !q || s.nama.toLowerCase().includes(q) || s.pin.toLowerCase().includes(q));
    if (sorted.length === 0) {
      listWrap.innerHTML = `<div class="bg-white rounded-2xl p-5 text-center border border-slate-200 text-xs text-slate-500">Tidak ada santri yang cocok dengan pencarian "<b>${esc(uiState.searchQuery)}</b>".</div>`;
      return;
    }

    listWrap.innerHTML = sorted.map((s, idx) => {
      const expanded = uiState.expandedPins.has(s.pin);
      const borderCls = s.isWarning ? 'border-rose-300 bg-rose-50/30' : 'border-slate-200 bg-white';
      const warnBadge = s.isWarning ? `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-800 border border-rose-200">Rawan ${s.pctAlpha}% Alpha</span>` : '';
      const alphaDetail = s.alphaDates.length > 0
        ? s.alphaDates.map(d => `<span class="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 font-mono text-[11px] font-semibold">${esc(d.label)}</span>`).join('')
        : '<span class="text-xs text-emerald-700 font-semibold">Tidak pernah Alpha pada periode ini.</span>';
      const izinDetail = s.izinDates.length > 0
        ? s.izinDates.map(d => `<span class="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-mono text-[11px] font-semibold">${esc(d.label)}</span>`).join('')
        : '<span class="text-xs text-slate-500">Tidak ada catatan izin.</span>';

      return `
        <div class="rounded-2xl border ${borderCls} shadow-sm overflow-hidden">
          <button type="button" onclick="PPNUUstadzRekapMapel.toggleDetail('${esc(s.pin)}')" aria-expanded="${expanded}" class="w-full min-h-[56px] px-3.5 py-3 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50/80 transition">
            <div class="min-w-0 flex items-center gap-2 flex-wrap">
              <span class="text-[11px] font-mono font-bold text-slate-400 w-5 shrink-0">${idx + 1}.</span>
              <span class="text-[11px] font-mono font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 shrink-0">${esc(s.pin)}</span>
              <span class="text-xs sm:text-sm font-extrabold text-slate-900 truncate">${esc(s.nama)}</span>
              ${warnBadge}
            </div>
            <div class="flex items-center gap-2 sm:gap-3 pl-7 sm:pl-0 shrink-0 text-[11px] font-mono">
              <span class="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">H:${s.hadir}</span>
              <span class="px-2 py-1 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 font-bold">I:${s.izin}</span>
              <span class="px-2 py-1 rounded-lg ${s.alpha > 0 ? 'bg-rose-100 text-rose-800 border-rose-300' : 'bg-slate-100 text-slate-600 border-slate-200'} border font-extrabold">A:${s.alpha}</span>
              <span class="text-xs font-extrabold ${s.isWarning ? 'text-rose-700' : 'text-slate-800'} min-w-[46px] text-right">${s.pctHadir}%</span>
              <span class="text-slate-400 text-xs">${expanded ? '▲' : '▼'}</span>
            </div>
          </button>
          ${expanded ? `
            <div class="px-4 py-3 bg-slate-50 border-t border-slate-200 space-y-2.5 text-xs">
              <div><div class="text-[10px] font-bold uppercase tracking-wider text-rose-700 mb-1">Tanggal Alpha (${s.alpha} kali)</div><div class="flex flex-wrap gap-1.5">${alphaDetail}</div></div>
              <div><div class="text-[10px] font-bold uppercase tracking-wider text-amber-800 mb-1">Tanggal Izin (${s.izin} kali)</div><div class="flex flex-wrap gap-1.5">${izinDetail}</div></div>
            </div>
          ` : ''}
        </div>
      `;
    }).join('');
  }

  function onMapelChange(val) { uiState.selectedMapelKey = String(val || ''); uiState.expandedPins.clear(); renderRekapMapelPanel(); }
  function onPeriodChange(val) { uiState.selectedPeriod = String(val || ''); renderRekapMapelPanel(); }
  function onSortChange(val) { uiState.sortBy = String(val || 'alpha_desc'); renderRekapMapelPanel(); }
  function onSearchInput(val) { uiState.searchQuery = String(val || ''); renderRekapMapelPanel(); }
  function toggleDetail(pin) { if (uiState.expandedPins.has(pin)) uiState.expandedPins.delete(pin); else uiState.expandedPins.add(pin); renderRekapMapelPanel(); }

  function exportExcel() {
    const res = uiState.lastResult;
    if (!res || !res.mapelOption || !res.students.length) {
      if (typeof tampilkanToast === 'function') tampilkanToast('Belum ada data rekap untuk diunduh.');
      return;
    }
    if (typeof XLSX === 'undefined') {
      if (typeof tampilkanToast === 'function') tampilkanToast('Alat ekspor Excel belum siap. Coba muat ulang halaman.');
      return;
    }
    const rows = sortRecapStudents(res.students, uiState.sortBy).map((s, idx) => ({
      No: idx + 1, PIN: s.pin, 'Nama Santri': s.nama, Kelas: s.kelas,
      'Hadir (H)': s.hadir, 'Izin (I)': s.izin, 'Alpha (A)': s.alpha, 'Total Wajib': s.totalWajib,
      '% Hadir': `${s.pctHadir}%`, '% Alpha': `${s.pctAlpha}%`,
      Status: s.isWarning ? 'Rawan (>=15% Alpha)' : 'Aman',
      'Tanggal Alpha': s.alphaDates.map(d => d.label).join(', ') || '-',
      'Tanggal Izin': s.izinDates.map(d => d.label).join(', ') || '-',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rekap Mapel');
    const safeName = `${res.mapelOption.kelasCode}_${res.mapelOption.mapel}_${res.periodLabel}`.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60);
    XLSX.writeFile(wb, `Rekap_Mapel_${safeName}.xlsx`);
    if (typeof tampilkanToast === 'function') tampilkanToast('File Excel rekap mapel berhasil diunduh.');
  }

  const exported = {
    buildTeacherMapelOptions, buildPeriodOptions, computeMapelRecap, sortRecapStudents,
    renderRekapMapelPanel, onMapelChange, onPeriodChange, onSortChange, onSearchInput, toggleDetail, exportExcel,
  };
  if (typeof window !== 'undefined') window.PPNUUstadzRekapMapel = exported;
  if (typeof globalObj !== 'undefined') globalObj.PPNUUstadzRekapMapel = exported;
  if (typeof module !== 'undefined' && module.exports) module.exports = exported;
})(typeof globalThis !== 'undefined' ? globalThis : this);
