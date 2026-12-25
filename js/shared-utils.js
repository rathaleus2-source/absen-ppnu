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
    .replace(/"/g, '\\"')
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

const PPNUShared = {
  escapeHtml,
  escapeJs,
  normalizeWaNumber,
  sanitizeTeacherKey,
};

if (typeof window !== 'undefined') {
  window.escapeHtml = escapeHtml;
  window.escapeJs = escapeJs;
  window.normalizeWaNumber = normalizeWaNumber;
  window.sanitizeTeacherKey = sanitizeTeacherKey;
  window.PPNUShared = PPNUShared;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = PPNUShared;
}
