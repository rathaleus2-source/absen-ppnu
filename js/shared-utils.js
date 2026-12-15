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

const PPNUShared = {
  escapeHtml,
  escapeJs,
};

if (typeof window !== 'undefined') {
  window.escapeHtml = escapeHtml;
  window.escapeJs = escapeJs;
  window.PPNUShared = PPNUShared;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = PPNUShared;
}
