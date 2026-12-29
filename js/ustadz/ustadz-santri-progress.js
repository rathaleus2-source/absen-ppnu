/**
 * ustadz-santri-progress.js - Progres Input Bertahap & Saringan "Belum Diisi" Portal Ustadz
 */
(function (globalObj) {
  const PUTRI_CLASSES = ['2UB', '2WB', '1WB'];
  const FILLED_STATUSES = new Set(['H', 'I', 'A', 'T']);

  let _filterMode = 'all'; // 'all' | 'unfilled'

  function isPutriClass(cls) {
    const clean = String(cls || '').toUpperCase().trim();
    return PUTRI_CLASSES.some(c => clean.startsWith(c));
  }

  function isPutriStagedMode(cls, cat) {
    return String(cat || '').toLowerCase().trim() === 'asrama' && isPutriClass(cls);
  }

  function isFilledStatus(status) {
    return FILLED_STATUSES.has(String(status || '').toUpperCase().trim());
  }

  function resolveStudentStatus({
    pin,
    dateISO,
    sessionKey,
    cat,
    matrixSource = {},
    manualCellOverrides = {},
    permissionsMap = {},
    localState = null,
  } = {}) {
    const cleanPin = String(pin || '').toUpperCase().trim();
    if (!cleanPin) return '-';

    const existing = localState && localState[cleanPin];
    if (existing && existing.byUstadz) {
      return existing.status || '-';
    }

    const dayRec = (matrixSource && matrixSource[cleanPin] && matrixSource[cleanPin][dateISO]) || {};
    const fpTime = dayRec[`${sessionKey}_time`] || '';
    const savedStatus = dayRec[sessionKey] || '';
    const key = `${cleanPin}__${dateISO}__${sessionKey}__${cat}`;
    const ovrVal = (manualCellOverrides && manualCellOverrides[key]) || '';
    const cloudStatus = (ovrVal && ovrVal !== '-') ? ovrVal : savedStatus;

    if (cloudStatus && cloudStatus !== '-') return cloudStatus;
    if (fpTime) return 'H';
    if (permissionsMap && permissionsMap[key]) return 'I';
    return '-';
  }

  function computeClassProgress({
    students = [],
    dateISO,
    sessionKey,
    cat,
    matrixSource = {},
    manualCellOverrides = {},
    permissionsMap = {},
    localState = null,
  } = {}) {
    const list = Array.isArray(students) ? students : [];
    let filled = 0;
    let countH = 0;
    let countI = 0;
    let countA = 0;

    list.forEach(s => {
      const st = resolveStudentStatus({
        pin: s && s.pin,
        dateISO,
        sessionKey,
        cat,
        matrixSource,
        manualCellOverrides,
        permissionsMap,
        localState,
      });
      if (isFilledStatus(st)) filled++;
      if (st === 'H') countH++;
      else if (st === 'I') countI++;
      else if (st === 'A') countA++;
    });

    const total = list.length;
    const unfilled = Math.max(0, total - filled);
    return {
      total,
      filled,
      unfilled,
      countH,
      countI,
      countA,
      isComplete: total > 0 && unfilled === 0,
      isPartial: filled > 0 && unfilled > 0,
      isEmpty: filled === 0,
    };
  }

  function renderClassBadge({ cls, cat, progress, isSubmitted = false } = {}) {
    if (isPutriStagedMode(cls, cat) && progress) {
      if (progress.isComplete) {
        return `<span class="w-4 h-4 rounded-full bg-emerald-700 text-white inline-flex items-center justify-center text-[10px] font-black shrink-0" title="Lengkap (${progress.filled}/${progress.total} santri terisi)">✓</span>`;
      }
      if (progress.isPartial) {
        return `<span class="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-950 border border-amber-300 inline-flex items-center gap-0.5 text-[10px] font-mono font-extrabold shrink-0" title="Proses bertahap (${progress.filled}/${progress.total} santri terisi)">⏳ ${progress.filled}/${progress.total}</span>`;
      }
      return '';
    }
    if (isSubmitted) {
      return `<span class="w-4 h-4 rounded-full bg-emerald-500 text-white inline-flex items-center justify-center text-[10px] font-black shrink-0" title="Kelas sudah disimpan pada sesi ini">✓</span>`;
    }
    return '';
  }

  function getFilterMode() {
    return _filterMode;
  }

  function setFilterMode(mode) {
    _filterMode = (mode === 'unfilled') ? 'unfilled' : 'all';
    return _filterMode;
  }

  function resetFilterMode() {
    _filterMode = 'all';
    return _filterMode;
  }

  function shouldShowStudentCard(status, byUstadz = false) {
    if (_filterMode !== 'unfilled') return true;
    // Pertahankan kartu yang baru disentuh di sesi edit berjalan agar salah pencet mudah dikoreksi sebelum Simpan
    if (byUstadz) return true;
    return !isFilledStatus(status);
  }

  function buildFilterBarHtml(records = []) {
    const list = Array.isArray(records) ? records : [];
    const total = list.length;
    const unfilled = list.filter(r => !isFilledStatus(r && r.status)).length;
    if (total === 0 || (unfilled === 0 && _filterMode === 'all')) {
      return '';
    }
    const isAll = (_filterMode === 'all');
    const isUnf = (_filterMode === 'unfilled');
    const allCls = isAll
      ? 'bg-slate-900 text-white border-slate-900 font-extrabold'
      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 font-bold';
    const unfCls = isUnf
      ? 'bg-amber-700 text-white border-amber-700 font-extrabold'
      : 'bg-amber-50 text-amber-950 border-amber-300 hover:bg-amber-100 font-bold';

    return `
      <div class="flex flex-wrap items-center justify-between gap-2 bg-white rounded-2xl px-3 py-2 border border-slate-200 shadow-sm">
        <div class="text-[11px] font-semibold text-slate-600">
          ${unfilled > 0
            ? `Sisa <b class="font-mono text-amber-900">${unfilled}</b> dari <b class="font-mono text-slate-900">${total}</b> santri belum diisi`
            : `Semua <b class="font-mono text-emerald-800">${total}</b> santri sudah terisi`}
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" aria-pressed="${isAll}" onclick="setSantriFilterMode('all')" class="min-h-[38px] px-3 py-1 rounded-xl border text-xs transition active:scale-95 ${allCls}">
            Semua (${total})
          </button>
          <button type="button" aria-pressed="${isUnf}" onclick="setSantriFilterMode('unfilled')" class="min-h-[38px] px-3 py-1 rounded-xl border text-xs transition active:scale-95 ${unfCls}">
            Belum Diisi (${unfilled})
          </button>
        </div>
      </div>
    `;
  }

  function buildSaveToast({ cls, cat, sessShort, records = [], autoNote = '', nakalCount = 0 } = {}) {
    if (nakalCount > 0) {
      return `✅ Tersimpan (${sessShort})${autoNote}! ${nakalCount} santri diteruskan ke Pengurus.`;
    }
    if (isPutriStagedMode(cls, cat)) {
      const total = records.length;
      const filled = records.filter(r => isFilledStatus(r && r.status)).length;
      const unfilled = Math.max(0, total - filled);
      if (unfilled > 0) {
        return `⏳ Tersimpan bertahap: ${filled}/${total} santri ${cls} (${sessShort}) — sisa ${unfilled} belum diisi.`;
      }
      return `🎉 Presensi ${cls} (${sessShort}) lengkap tersimpan (${filled}/${total}).`;
    }
    return `🎉 Presensi ${cls} (${sessShort}) tersimpan${autoNote}.`;
  }

  const exported = {
    isPutriClass,
    isPutriStagedMode,
    isFilledStatus,
    resolveStudentStatus,
    computeClassProgress,
    renderClassBadge,
    getFilterMode,
    setFilterMode,
    resetFilterMode,
    shouldShowStudentCard,
    buildFilterBarHtml,
    buildSaveToast,
  };

  if (typeof window !== 'undefined') window.PPNUUstadzSantriProgress = exported;
  if (typeof globalObj !== 'undefined') globalObj.PPNUUstadzSantriProgress = exported;
  if (typeof module !== 'undefined' && module.exports) module.exports = exported;
})(typeof globalThis !== 'undefined' ? globalThis : this);
