/**
 * shared-utils.js - Utilitas Bersama Lintas Portal PPNU Absensi
 */
function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeJs(str) {
  return String(str == null ? '' : str)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/"/g, '\\u0022')
    .replace(/</g, '\\u003C')
    .replace(/>/g, '\\u003E')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
    .replace(/\r/g, '')
    .replace(/\n/g, ' ');
}

function normalizeWaNumber(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const hasExplicitPlus = trimmed.startsWith('+');
  let digits = trimmed.replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (!hasExplicitPlus && digits.startsWith('00')) {
    digits = digits.slice(2);
  } else if (!hasExplicitPlus && digits.startsWith('0')) {
    digits = '62' + digits.slice(1);
  }
  if (digits.startsWith('620')) {
    digits = '62' + digits.slice(3);
  }
  if (!digits || digits.startsWith('0')) return '';
  const minLen = digits.startsWith('62') ? 10 : 8;
  if (digits.length < minLen || digits.length > 15) return '';
  return digits;
}

function sanitizeTeacherKey(name) {
  return String(name || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 100);
}

function normalizeTeacherMatchKey(name) {
  return String(name || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^\s*(?:ustadzah|ustadz|ustz|ust)\.?\s+/i, '')
    .replace(/\s+/g, ' ')
    .replace(/[.,\s]+$/g, '')
    .trim()
    .toLowerCase();
}

function getNormalizedSemesterConfig(rawConfig) {
  const src = rawConfig !== undefined
    ? rawConfig
    : (typeof semesterConfig !== 'undefined' ? semesterConfig : null);
  if (typeof window !== 'undefined') {
    if (window.PPNUStorageAdapter && typeof window.PPNUStorageAdapter.normalizeSemesterConfig === 'function') {
      return window.PPNUStorageAdapter.normalizeSemesterConfig(src);
    }
    if (window.PPNUSemesterPeriod && typeof window.PPNUSemesterPeriod.normalizeSemesterConfig === 'function') {
      return window.PPNUSemesterPeriod.normalizeSemesterConfig(src);
    }
  }
  return {
    activeSemesterId: 'sem1_2026',
    semesters: [
      { id: 'sem1_2026', label: 'Semester 1 (2026/2027)', shortLabel: 'Semester 1', asramaStart: '2026-07-14', mdnuStart: '2026-07-18', endDate: '2026-11-30', status: 'closed' },
      { id: 'sem2_2026', label: 'Semester 2 (2026/2027)', shortLabel: 'Semester 2', asramaStart: '2026-12-01', mdnuStart: '2026-12-01', endDate: '', status: 'upcoming' },
    ],
  };
}

function _notifyCopySuccess(successMsg, onSuccess) {
  if (typeof onSuccess === 'function') {
    onSuccess(successMsg);
    return;
  }
  if (!successMsg) return;
  if (typeof showToast === 'function') {
    showToast(successMsg, '📋');
  } else if (typeof tampilkanToast === 'function') {
    tampilkanToast(successMsg);
  }
}

function _fallbackCopyTextarea(text, successMsg, onSuccess) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    _notifyCopySuccess(successMsg, onSuccess);
  } catch (e) {
    if (typeof alert === 'function') {
      alert('Salin manual teks berikut:\n\n' + text);
    }
  }
  document.body.removeChild(ta);
}

function copyTextWithFallback(text, successMsg, onSuccess) {
  if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text)
      .then(() => _notifyCopySuccess(successMsg, onSuccess))
      .catch(() => _fallbackCopyTextarea(text, successMsg, onSuccess));
  } else {
    _fallbackCopyTextarea(text, successMsg, onSuccess);
  }
}

const PPNU_HOLIDAY_SESSION_LABELS = {
  asrama_subuh: 'Asr Subuh',
  asrama_tahfidz: 'Asr Tahfidz',
  asrama_maghrib: 'Asr Maghrib',
  asrama_malam: 'Asr Malam',
  mdnu_sore: 'MDNU Sore',
  mdnu_pel1: 'MDNU Pel 1',
  mdnu_pel2: 'MDNU Pel 2',
  mdnu_pel3: 'MDNU Pel 3',
};

function normalizeHolidayTarget(raw) {
  const t = String(raw || 'all').toLowerCase().trim();
  if (t === 'putra' || t === 'putri') return t;
  return 'all';
}

function _normalizeSingleHolidayEntry(raw, fallbackId) {
  if (!raw) return null;
  if (typeof raw === 'string') {
    return { id: fallbackId || 'legacy', target: 'all', desc: raw, scope: 'all', sessions: ['all'], updatedAt: 0 };
  }
  if (typeof raw !== 'object') return null;
  const rawSessions = Array.isArray(raw.sessions)
    ? raw.sessions
    : (raw.sessions && typeof raw.sessions === 'object' ? Object.values(raw.sessions) : []);
  const cleanSessions = rawSessions.map(s => String(s || '').trim()).filter(Boolean);
  const isAllScope = raw.scope === 'all' || cleanSessions.length === 0 || cleanSessions.includes('all');
  return {
    id: String(raw.id || fallbackId || 'hol_0').trim(),
    target: normalizeHolidayTarget(raw.target),
    desc: String(raw.desc || '').trim(),
    scope: isAllScope ? 'all' : 'custom',
    sessions: isAllScope ? ['all'] : Array.from(new Set(cleanSessions)),
    updatedAt: Number(raw.updatedAt) || 0,
  };
}

function normalizeHolidayEntries(rawHoliday) {
  if (!rawHoliday) return [];
  if (typeof rawHoliday === 'string') {
    return [_normalizeSingleHolidayEntry(rawHoliday, 'legacy')];
  }
  if (typeof rawHoliday !== 'object') return [];
  if (rawHoliday.entries !== undefined && rawHoliday.entries !== null) {
    const list = Array.isArray(rawHoliday.entries) ? rawHoliday.entries : Object.values(rawHoliday.entries);
    return list.map((item, idx) => _normalizeSingleHolidayEntry(item, `hol_${idx}`)).filter(Boolean);
  }
  const single = _normalizeSingleHolidayEntry(rawHoliday, rawHoliday.id || 'hol_0');
  return single ? [single] : [];
}

function _resolveHolidayIsPutri(opts) {
  if (opts === true || opts === false) return opts;
  if (!opts || typeof opts !== 'object') return null;
  if (typeof opts.isPutri === 'boolean') return opts.isPutri;
  const grp = String(opts.kelompok || '').toLowerCase().trim();
  if (grp === 'putri') return true;
  if (grp === 'putra') return false;
  const code = String(opts.pin || opts.classId || opts.pinOrClass || '').toUpperCase().trim();
  if (code) return /^(2UB|2WB|1WB)/.test(code);
  return null;
}

function doesHolidayTargetMatch(target, opts) {
  const normTarget = normalizeHolidayTarget(target);
  if (normTarget === 'all') return true;
  const isPutri = _resolveHolidayIsPutri(opts);
  if (isPutri === null) return false;
  return normTarget === (isPutri ? 'putri' : 'putra');
}

function isHolidayEntryMatchingSession(entry, category, sessionKey) {
  if (!entry) return false;
  if (entry.scope === 'all') return true;
  const sessList = Array.isArray(entry.sessions) ? entry.sessions : [];
  if (sessList.includes('all')) return true;
  if (sessList.includes(`${category}_${sessionKey}`)) return true;
  return sessList.includes(sessionKey);
}

function isSessionHolidayScoped(holidaysData, dateISO, category, sessionKey, opts) {
  if (!holidaysData || !dateISO) return false;
  const entries = normalizeHolidayEntries(holidaysData[dateISO]);
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (!doesHolidayTargetMatch(entry.target, opts)) continue;
    if (isHolidayEntryMatchingSession(entry, category, sessionKey)) return true;
  }
  return false;
}

function getHolidayDescriptionScoped(holidaysData, dateISO, opts) {
  if (!holidaysData || !dateISO) return '';
  const entries = normalizeHolidayEntries(holidaysData[dateISO]);
  if (entries.length === 0) return '';
  const isPutri = _resolveHolidayIsPutri(opts);
  const matched = isPutri === null ? entries : entries.filter(e => doesHolidayTargetMatch(e.target, opts));
  const useList = matched.length > 0 ? matched : entries;
  return useList.map(e => {
    const prefix = (useList.length > 1 || (isPutri === null && e.target !== 'all'))
      ? (e.target === 'putra' ? '[Putra] ' : (e.target === 'putri' ? '[Putri] ' : ''))
      : '';
    return `${prefix}${e.desc || '-'}`.trim();
  }).filter(Boolean).join(' • ');
}

function getHolidaySessionLabelsScoped(holidaysData, dateISO, opts) {
  if (!holidaysData || !dateISO) return '';
  const entries = normalizeHolidayEntries(holidaysData[dateISO]);
  if (entries.length === 0) return '';
  const isPutri = _resolveHolidayIsPutri(opts);
  const matched = isPutri === null ? entries : entries.filter(e => doesHolidayTargetMatch(e.target, opts));
  const useList = matched.length > 0 ? matched : entries;
  return useList.map(e => {
    const tgt = e.target === 'putra' ? 'Putra: ' : (e.target === 'putri' ? 'Putri: ' : '');
    if (e.scope === 'all' || !e.sessions || e.sessions.includes('all')) {
      return `${tgt}Seharian Penuh`;
    }
    const labels = e.sessions.map(s => PPNU_HOLIDAY_SESSION_LABELS[s] || s);
    return `${tgt}${labels.length ? labels.join(', ') : 'Seharian Penuh'}`;
  }).join(' | ');
}

function serializeHolidayEntries(entries) {
  const clean = (Array.isArray(entries) ? entries : [])
    .map((item, idx) => _normalizeSingleHolidayEntry(item, `hol_${idx}`))
    .filter(Boolean);
  if (clean.length === 0) return null;
  if (clean.length === 1) {
    const e = clean[0];
    return {
      desc: e.desc,
      scope: e.scope,
      sessions: [...e.sessions],
      target: e.target,
      updatedAt: e.updatedAt || Date.now(),
    };
  }
  const summaryDesc = clean.map(e => {
    const p = e.target === 'putra' ? '[Putra] ' : (e.target === 'putri' ? '[Putri] ' : '');
    return `${p}${e.desc || '-'}`;
  }).join(' • ');
  return {
    entries: clean.map(e => ({
      id: e.id,
      target: e.target,
      desc: e.desc,
      scope: e.scope,
      sessions: [...e.sessions],
      updatedAt: e.updatedAt || Date.now(),
    })),
    desc: summaryDesc,
    scope: 'multi',
    updatedAt: Date.now(),
  };
}

function appendHolidayEntry(existingRaw, newEntry) {
  const current = normalizeHolidayEntries(existingRaw);
  const fresh = _normalizeSingleHolidayEntry(newEntry, `hol_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`);
  if (!fresh) return serializeHolidayEntries(current);
  const sig = (e) => `${e.target}|${e.scope}|${[...(e.sessions || [])].sort().join(',')}`;
  const freshSig = sig(fresh);
  const existingIdx = current.findIndex(e => sig(e) === freshSig);
  if (existingIdx >= 0) {
    current[existingIdx] = { ...fresh, id: current[existingIdx].id };
  } else {
    current.push(fresh);
  }
  return serializeHolidayEntries(current);
}

function removeHolidayEntry(existingRaw, entryIndex) {
  const current = normalizeHolidayEntries(existingRaw);
  if (entryIndex < 0 || entryIndex >= current.length) return serializeHolidayEntries(current);
  current.splice(entryIndex, 1);
  return serializeHolidayEntries(current);
}

const PPNUHolidayHelper = {
  SESSION_LABELS: PPNU_HOLIDAY_SESSION_LABELS,
  normalizeHolidayTarget,
  normalizeHolidayEntries,
  doesHolidayTargetMatch,
  isHolidayEntryMatchingSession,
  isSessionHoliday: isSessionHolidayScoped,
  getHolidayDescription: getHolidayDescriptionScoped,
  getHolidaySessionLabels: getHolidaySessionLabelsScoped,
  serializeHolidayEntries,
  appendHolidayEntry,
  removeHolidayEntry,
};

const _cloudConnState = {
  initialized: false,
  everConnected: false,
  firebaseConnected: true,
  wasShownOffline: false,
  bannerEl: null,
  reconnectTimer: null,
  graceTimer: null,
  hookedDb: null,
};

function isCloudOnline() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  if (_cloudConnState.initialized && _cloudConnState.everConnected && !_cloudConnState.firebaseConnected) {
    return false;
  }
  return true;
}

function assertCloudOnline(actionLabel = 'menyimpan data') {
  if (!isCloudOnline()) {
    throw new Error(`Koneksi internet/Cloud terputus. Gagal ${actionLabel} — cek sinyal lalu coba lagi.`);
  }
}

function withCloudTimeout(promise, timeoutMs = 12000, actionLabel = 'menyimpan data') {
  const ms = (typeof timeoutMs === 'number' && timeoutMs > 0) ? timeoutMs : 12000;
  let timerId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      reject(new Error(`Koneksi terlalu lambat (> ${Math.round(ms / 1000)} detik) saat ${actionLabel}. Cek sinyal lalu coba lagi.`));
    }, ms);
  });
  return Promise.race([Promise.resolve(promise), timeoutPromise]).finally(() => {
    if (timerId !== null) clearTimeout(timerId);
  });
}

function safeCloudUpdate(dbInstance, updates, options = {}) {
  const actionLabel = options.actionLabel || 'menyimpan data';
  const timeoutMs = options.timeoutMs || 12000;
  if (!dbInstance || typeof dbInstance.ref !== 'function') {
    return Promise.reject(new Error('Koneksi database belum siap.'));
  }
  try {
    assertCloudOnline(actionLabel);
  } catch (err) {
    return Promise.reject(err);
  }
  const ref = options.path ? dbInstance.ref(options.path) : dbInstance.ref();
  return withCloudTimeout(ref.update(updates), timeoutMs, actionLabel);
}

function _ensureConnectionBanner() {
  if (typeof document === 'undefined' || !document.body) return null;
  let el = document.getElementById('ppnuConnectionBanner');
  if (!el) {
    el = document.createElement('div');
    el.id = 'ppnuConnectionBanner';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.style.cssText = [
      'position:fixed',
      'top:12px',
      'left:50%',
      'transform:translateX(-50%)',
      'z-index:9999',
      'pointer-events:none',
      'max-width:calc(100vw - 24px)',
      'padding:8px 14px',
      'border-radius:9999px',
      'font-size:12px',
      'font-weight:700',
      'font-family:system-ui,-apple-system,sans-serif',
      'box-shadow:0 8px 24px rgba(15,23,42,0.22)',
      'transition:opacity 0.2s ease',
      'display:none',
      'text-align:center',
      'white-space:normal',
      'line-height:1.3',
    ].join(';');
    document.body.appendChild(el);
  }
  _cloudConnState.bannerEl = el;
  return el;
}

function _renderConnectionBanner() {
  const el = _ensureConnectionBanner();
  if (!el) return;
  if (_cloudConnState.reconnectTimer) {
    clearTimeout(_cloudConnState.reconnectTimer);
    _cloudConnState.reconnectTimer = null;
  }
  const offlineByNavigator = typeof navigator !== 'undefined' && navigator.onLine === false;
  const offlineByFirebase = _cloudConnState.everConnected && !_cloudConnState.firebaseConnected;
  if (offlineByNavigator || offlineByFirebase) {
    _cloudConnState.wasShownOffline = true;
    el.textContent = '⚠️ Koneksi internet / Cloud terputus — menunggu sinyal...';
    el.style.backgroundColor = '#991b1b';
    el.style.color = '#fef2f2';
    el.style.border = '1px solid #fecaca';
    el.style.display = 'block';
    return;
  }
  if (_cloudConnState.wasShownOffline) {
    _cloudConnState.wasShownOffline = false;
    el.textContent = '✅ Koneksi Cloud tersambung kembali';
    el.style.backgroundColor = '#065f46';
    el.style.color = '#ecfdf5';
    el.style.border = '1px solid #a7f3d0';
    el.style.display = 'block';
    _cloudConnState.reconnectTimer = setTimeout(() => {
      if (_cloudConnState.bannerEl) _cloudConnState.bannerEl.style.display = 'none';
      _cloudConnState.reconnectTimer = null;
    }, 2500);
  } else {
    el.style.display = 'none';
  }
}

function initConnectionGuard(dbInstance) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (!_cloudConnState.initialized) {
    _cloudConnState.initialized = true;
    window.addEventListener('offline', () => {
      _cloudConnState.firebaseConnected = false;
      _renderConnectionBanner();
    });
    window.addEventListener('online', () => {
      if (_cloudConnState.everConnected) {
        _cloudConnState.firebaseConnected = true;
      }
      _renderConnectionBanner();
    });
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      _renderConnectionBanner();
    } else if (!_cloudConnState.graceTimer) {
      _cloudConnState.graceTimer = setTimeout(() => {
        _cloudConnState.graceTimer = null;
        if (!_cloudConnState.everConnected && !_cloudConnState.firebaseConnected) {
          _cloudConnState.everConnected = true;
          _renderConnectionBanner();
        }
      }, 3500);
    }
  }
  if (dbInstance && typeof dbInstance.ref === 'function' && _cloudConnState.hookedDb !== dbInstance) {
    _cloudConnState.hookedDb = dbInstance;
    try {
      dbInstance.ref('.info/connected').on('value', snap => {
        const connected = Boolean(snap && snap.val());
        _cloudConnState.firebaseConnected = connected;
        if (connected) {
          _cloudConnState.everConnected = true;
          if (_cloudConnState.graceTimer) {
            clearTimeout(_cloudConnState.graceTimer);
            _cloudConnState.graceTimer = null;
          }
        }
        _renderConnectionBanner();
      });
    } catch (e) {}
  }
}

const PPNUShared = {
  escapeHtml,
  escapeJs,
  normalizeWaNumber,
  sanitizeTeacherKey,
  normalizeTeacherMatchKey,
  getNormalizedSemesterConfig,
  copyTextWithFallback,
  PPNUHolidayHelper,
  initConnectionGuard,
  isCloudOnline,
  assertCloudOnline,
  withCloudTimeout,
  safeCloudUpdate,
};

if (typeof window !== 'undefined') {
  window.escapeHtml = escapeHtml;
  window.escapeJs = escapeJs;
  window.normalizeWaNumber = normalizeWaNumber;
  window.sanitizeTeacherKey = sanitizeTeacherKey;
  window.normalizeTeacherMatchKey = normalizeTeacherMatchKey;
  window.getNormalizedSemesterConfig = getNormalizedSemesterConfig;
  window.copyTextWithFallback = copyTextWithFallback;
  window.PPNUHolidayHelper = PPNUHolidayHelper;
  window.PPNUShared = PPNUShared;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = PPNUShared;
}
