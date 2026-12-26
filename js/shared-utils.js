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
  let digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    digits = '62' + digits.slice(1);
  } else if (digits.startsWith('8') && digits.length >= 9 && digits.length <= 13) {
    digits = '62' + digits;
  } else if (digits.startsWith('620')) {
    digits = '62' + digits.slice(3);
  }
  if (!digits.startsWith('62') || digits.length < 10 || digits.length > 15) {
    return '';
  }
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

const PPNUShared = {
  escapeHtml,
  escapeJs,
  normalizeWaNumber,
  sanitizeTeacherKey,
  getNormalizedSemesterConfig,
  copyTextWithFallback,
};

if (typeof window !== 'undefined') {
  window.escapeHtml = escapeHtml;
  window.escapeJs = escapeJs;
  window.normalizeWaNumber = normalizeWaNumber;
  window.sanitizeTeacherKey = sanitizeTeacherKey;
  window.getNormalizedSemesterConfig = getNormalizedSemesterConfig;
  window.copyTextWithFallback = copyTextWithFallback;
  window.PPNUShared = PPNUShared;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = PPNUShared;
}
