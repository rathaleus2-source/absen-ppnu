/**
 * santri-qris.js - Tombol & Modal QRIS Pembayaran Izin (Portal Santri, Read-Only)
 */
const SANTRI_QRIS_DEFAULT_CONFIG = {
  enabled: false,
  qrisImagePath: 'assets/qris-izin-ppnu.png',
  nominalDefault: 1000,
  tarifKeterangan: 'Rp 1.000 per surat izin (sesuai ketentuan Pos Keamanan)',
  instruksiBayar: 'Scan QRIS, lalu kirim foto bukti transfer ke Bot WA PPNU dengan keterangan nomor surat izin.',
  waBotDisplay: '',
  waBotMdnuDisplay: '',
};

let santriIzinPaymentConfig = { ...SANTRI_QRIS_DEFAULT_CONFIG };
let santriQrisToastTimer = null;

function normalizeSantriWaFallback(raw) {
  if (typeof normalizeWaNumber === 'function') return normalizeWaNumber(raw);
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const hasExplicitPlus = trimmed.startsWith('+');
  let digits = trimmed.replace(/[^\d]/g, '');
  if (!digits) return '';
  if (!hasExplicitPlus && digits.startsWith('00')) digits = digits.slice(2);
  else if (!hasExplicitPlus && digits.startsWith('0')) digits = '62' + digits.slice(1);
  if (digits.startsWith('620')) digits = '62' + digits.slice(3);
  if (!digits || digits.startsWith('0')) return '';
  const minLen = digits.startsWith('62') ? 10 : 8;
  return (digits.length >= minLen && digits.length <= 15) ? digits : '';
}

function getNormalizedSantriQrisConfig(overrideSrc) {
  const src = (overrideSrc && typeof overrideSrc === 'object')
    ? overrideSrc
    : ((santriIzinPaymentConfig && typeof santriIzinPaymentConfig === 'object') ? santriIzinPaymentConfig : {});
  const rawNom = Number(src.nominalDefault);
  return {
    enabled: src.enabled === true,
    qrisImagePath: String(src.qrisImagePath || SANTRI_QRIS_DEFAULT_CONFIG.qrisImagePath).trim() || SANTRI_QRIS_DEFAULT_CONFIG.qrisImagePath,
    nominalDefault: Number.isFinite(rawNom) && rawNom >= 0 ? Math.round(rawNom) : SANTRI_QRIS_DEFAULT_CONFIG.nominalDefault,
    tarifKeterangan: String(src.tarifKeterangan || SANTRI_QRIS_DEFAULT_CONFIG.tarifKeterangan).trim(),
    instruksiBayar: String(src.instruksiBayar || SANTRI_QRIS_DEFAULT_CONFIG.instruksiBayar).trim(),
    waBotDisplay: normalizeSantriWaFallback(src.waBotDisplay || ''),
    waBotMdnuDisplay: normalizeSantriWaFallback(src.waBotMdnuDisplay || ''),
  };
}

function formatRupiahSantriQris(amount) {
  const n = Number(amount);
  if (!Number.isFinite(n) || n < 0) return 'Rp 0';
  return 'Rp ' + Math.round(n).toLocaleString('id-ID');
}

function formatWaReadable(waDigits) {
  const clean = String(waDigits || '').replace(/[^0-9]/g, '');
  if (!clean) return '-';
  if (clean.startsWith('62')) {
    return '+62 ' + clean.slice(2).replace(/(\d{3})(\d{4})(\d+)/, '$1-$2-$3');
  }
  return '+' + clean;
}

function updateSantriQrisVisibility() {
  const cfg = getNormalizedSantriQrisConfig();
  const show = cfg.enabled === true;
  const topBtn = document.getElementById('btnOpenQrisTopbar');
  const sideBtn = document.getElementById('btnOpenQrisSidebar');
  const sideSec = document.getElementById('sectionQrisSidebar');
  if (topBtn) topBtn.classList.toggle('hidden', !show);
  if (sideBtn) sideBtn.classList.toggle('hidden', !show);
  if (sideSec) sideSec.classList.toggle('hidden', !show);

  const modal = document.getElementById('modalQrisIzin');
  if (modal && !modal.classList.contains('hidden')) {
    if (!show) {
      closeModalQrisSantri();
    } else {
      renderSantriQrisModalContent();
    }
  }
}

function renderSantriQrisModalContent() {
  const cfg = getNormalizedSantriQrisConfig();
  const img = document.getElementById('qrisModalImage');
  const dlBtn = document.getElementById('qrisModalDownloadBtn');
  const fallback = document.getElementById('qrisModalImageFallback');
  const tarifEl = document.getElementById('qrisModalTarif');
  const ketEl = document.getElementById('qrisModalTarifKet');
  const insEl = document.getElementById('qrisModalInstruksi');
  const waBox = document.getElementById('qrisModalWaActionBox');
  const waEmpty = document.getElementById('qrisModalWaEmptyNote');
  const waDualHeading = document.getElementById('qrisModalWaDualHeading');
  const waAsramaCard = document.getElementById('qrisModalWaAsramaCard');
  const waAsramaTitle = document.getElementById('qrisModalWaAsramaTitle');
  const waNumEl = document.getElementById('qrisModalWaNumber');
  const waLink = document.getElementById('qrisModalWaLink');
  const waLinkText = document.getElementById('qrisModalWaLinkText');
  const waMdnuCard = document.getElementById('qrisModalWaMdnuCard');
  const waMdnuNumEl = document.getElementById('qrisModalWaMdnuNumber');
  const waMdnuLink = document.getElementById('qrisModalWaMdnuLink');

  if (tarifEl) {
    tarifEl.textContent = cfg.nominalDefault > 0
      ? formatRupiahSantriQris(cfg.nominalDefault)
      : 'Sesuai Ketentuan Pos';
  }
  if (ketEl) ketEl.textContent = cfg.tarifKeterangan || 'Sesuai ketentuan Pos Keamanan';
  if (insEl) insEl.textContent = cfg.instruksiBayar || SANTRI_QRIS_DEFAULT_CONFIG.instruksiBayar;

  if (img && fallback) {
    const showLoaded = () => {
      img.classList.remove('hidden');
      fallback.classList.add('hidden');
      if (dlBtn) dlBtn.classList.remove('hidden');
    };
    const showFailed = () => {
      img.classList.add('hidden');
      fallback.classList.remove('hidden');
      if (dlBtn) dlBtn.classList.add('hidden');
    };

    if (cfg.qrisImagePath) {
      img.onload = showLoaded;
      img.onerror = showFailed;
      if (dlBtn) {
        dlBtn.href = cfg.qrisImagePath;
        const extMatch = cfg.qrisImagePath.split('?')[0].match(/\.(png|jpe?g|webp|svg)$/i);
        const ext = extMatch ? extMatch[1].toLowerCase() : 'png';
        dlBtn.setAttribute('download', `QRIS-Izin-PPNU.${ext}`);
      }
      if (img.getAttribute('src') === cfg.qrisImagePath && img.complete) {
        if (img.naturalWidth > 0) showLoaded();
        else showFailed();
      } else {
        if (dlBtn) dlBtn.classList.add('hidden');
        img.src = cfg.qrisImagePath;
      }
    } else {
      showFailed();
    }
  }

  const hasAsrama = Boolean(cfg.waBotDisplay);
  const hasMdnu = Boolean(cfg.waBotMdnuDisplay);
  const isDualBot = hasAsrama && hasMdnu;

  if (hasAsrama || hasMdnu) {
    if (waBox) waBox.classList.remove('hidden');
    if (waEmpty) waEmpty.classList.add('hidden');
    if (waDualHeading) waDualHeading.classList.toggle('hidden', !isDualBot);

    if (waAsramaCard) waAsramaCard.classList.toggle('hidden', !hasAsrama);
    if (hasAsrama) {
      if (waAsramaTitle) {
        waAsramaTitle.textContent = isDualBot ? 'Bot WA Asrama • Mukim & Kantin' : 'Nomor Bot WA PPNU';
      }
      if (waNumEl) waNumEl.textContent = formatWaReadable(cfg.waBotDisplay);
      if (waLink) {
        const prefill = encodeURIComponent('Assalamu\'alaikum, ini bukti pembayaran surat izin saya.');
        waLink.href = `https://wa.me/${cfg.waBotDisplay}?text=${prefill}`;
      }
      if (waLinkText) {
        waLinkText.textContent = isDualBot ? 'Kirim Bukti ke Bot Asrama (Mukim/Kantin)' : 'Kirim Bukti Bayar via WhatsApp';
      }
    }

    if (waMdnuCard) waMdnuCard.classList.toggle('hidden', !hasMdnu);
    if (hasMdnu) {
      if (waMdnuNumEl) waMdnuNumEl.textContent = formatWaReadable(cfg.waBotMdnuDisplay);
      if (waMdnuLink) {
        const prefillMdnu = encodeURIComponent('Assalamu\'alaikum, ini bukti pembayaran surat izin santri Laju (MDNU) saya.');
        waMdnuLink.href = `https://wa.me/${cfg.waBotMdnuDisplay}?text=${prefillMdnu}`;
      }
    }
  } else {
    if (waBox) waBox.classList.add('hidden');
    if (waEmpty) waEmpty.classList.remove('hidden');
  }
}

function openModalQrisSantri() {
  if (typeof toggleMobileSidebarSantri === 'function') {
    toggleMobileSidebarSantri(false);
  }
  const modal = document.getElementById('modalQrisIzin');
  if (!modal) return;
  renderSantriQrisModalContent();
  modal.classList.remove('hidden');
}

function closeModalQrisSantri(ev) {
  if (ev && ev.target && ev.currentTarget && ev.target !== ev.currentTarget) return;
  const modal = document.getElementById('modalQrisIzin');
  if (modal) modal.classList.add('hidden');
}

function copyQrisWaBotNumber(target = 'asrama') {
  const cfg = getNormalizedSantriQrisConfig();
  const isMdnu = target === 'mdnu';
  const numberToCopy = isMdnu ? cfg.waBotMdnuDisplay : cfg.waBotDisplay;
  if (!numberToCopy) return;
  const feedback = document.getElementById('qrisCopyFeedback');
  const label = (cfg.waBotDisplay && cfg.waBotMdnuDisplay)
    ? (isMdnu ? 'Nomor Bot WA MDNU (Laju) disalin!' : 'Nomor Bot WA Asrama disalin!')
    : 'Nomor Bot WA disalin!';
  const showCopied = () => {
    if (!feedback) return;
    feedback.textContent = label;
    feedback.classList.remove('hidden');
    if (santriQrisToastTimer) clearTimeout(santriQrisToastTimer);
    santriQrisToastTimer = setTimeout(() => {
      feedback.classList.add('hidden');
      santriQrisToastTimer = null;
    }, 2200);
  };

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(numberToCopy).then(showCopied).catch(() => {});
  } else {
    const ta = document.createElement('textarea');
    ta.value = numberToCopy;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); showCopied(); } catch (_) {}
    document.body.removeChild(ta);
  }
}

function initSantriQrisModule(force = false) {
  try {
    const cached = localStorage.getItem('ppnu_cached_izinPaymentConfig');
    if (cached) santriIzinPaymentConfig = JSON.parse(cached);
  } catch (_) {}
  updateSantriQrisVisibility();

  try {
    const root = (window.PPNUConfig && window.PPNUConfig.ROOT_PATH) || 'absensi_ppnu';
    const cacheMod = window.PPNURtdbEtagCache;
    if (!cacheMod || typeof cacheMod.fetchNode !== 'function') return;
    cacheMod.fetchNode(`${root}/izinPaymentConfig`, { maxAgeMs: force ? 0 : 30000 }).then(res => {
      const val = res ? res.value : null;
      santriIzinPaymentConfig = (val && typeof val === 'object') ? val : { ...SANTRI_QRIS_DEFAULT_CONFIG };
      try { localStorage.setItem('ppnu_cached_izinPaymentConfig', JSON.stringify(santriIzinPaymentConfig)); } catch (_) {}
      updateSantriQrisVisibility();
    }).catch(() => {
      updateSantriQrisVisibility();
    });
  } catch (_) {
    updateSantriQrisVisibility();
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => {
    initSantriQrisModule();
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeModalQrisSantri();
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    SANTRI_QRIS_DEFAULT_CONFIG,
    getNormalizedSantriQrisConfig,
    formatRupiahSantriQris,
    formatWaReadable,
  };
}
