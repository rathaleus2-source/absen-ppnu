/**
 * period-picker.js - Dropdown Pemilih Periode & Bulan Bersama (Admin & Mading Santri)
 */
const _periodOptionsCache = { asrama: [], mdnu: [] };

function parsePeriodOptionMeta(opt) {
  const raw = String(opt?.label || opt?.value || '').trim();
  const cleaned = raw
    .replace(/[\u2B50\u{1F300}-\u{1FAFF}\uFE0F]/gu, '')
    .replace(/\s*\u2014\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  let badgeText = '';
  let badgeTone = 'slate';
  let body = cleaned;

  if (/\(Bulan Berjalan\)/i.test(body)) {
    badgeText = 'Berjalan';
    badgeTone = 'emerald';
    body = body.replace(/\(Bulan Berjalan\)/gi, '').trim();
  } else if (/\(Belum Mulai\)/i.test(body)) {
    badgeText = 'Belum Mulai';
    badgeTone = 'slate';
    body = body.replace(/\(Belum Mulai\)/gi, '').trim();
  } else if (/\(Terkunci\)/i.test(body)) {
    badgeText = 'Terkunci';
    badgeTone = 'locked';
    body = body.replace(/\(Terkunci\)/gi, '').trim();
  } else if (/\(Arsip\)/i.test(body)) {
    badgeText = 'Arsip';
    badgeTone = 'slate';
    body = body.replace(/\(Arsip\)/gi, '').trim();
  } else if (/\bAktif\b/i.test(body)) {
    badgeText = 'Aktif';
    badgeTone = 'emerald';
    body = body.replace(/\bAktif\b/gi, '').trim();
  }

  const rangeMatch = body.match(/\(([^)]+)\)\s*$/);
  const subtitle = rangeMatch ? rangeMatch[1].trim() : '';
  const shortTitle = rangeMatch ? body.replace(/\s*\([^)]+\)\s*$/, '').trim() : body;
  const section = (opt?.group === 'semester' || opt?.group === 'combined') ? 'semester' : 'month';

  return {
    value: opt?.value || '',
    shortTitle: shortTitle || body || opt?.value || '',
    subtitle,
    badgeText,
    badgeTone,
    section,
  };
}

function renderCustomPeriodPicker(cat, options, selectedVal) {
  const isAsr = (cat === 'asrama');
  const menuEl = document.getElementById(isAsr ? 'periodMenuAsrama' : 'periodMenuMDNU');
  const labelEl = document.getElementById(isAsr ? 'periodBtnLabelAsrama' : 'periodBtnLabelMDNU');
  if (!menuEl) return;

  _periodOptionsCache[cat] = Array.isArray(options) ? options : [];
  const parsed = _periodOptionsCache[cat].map(parsePeriodOptionMeta);
  const activeItem = parsed.find(p => p.value === selectedVal) || parsed[0];
  if (labelEl && activeItem) labelEl.textContent = activeItem.shortTitle;

  const renderBadge = (item) => {
    if (!item.badgeText) return '';
    if (item.badgeTone === 'emerald') {
      return `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 shrink-0">${escapeHtml(item.badgeText)}</span>`;
    }
    if (item.badgeTone === 'locked') {
      return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 shrink-0"><svg class="w-2.5 h-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>${escapeHtml(item.badgeText)}</span>`;
    }
    return `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 shrink-0">${escapeHtml(item.badgeText)}</span>`;
  };

  const renderRow = (item) => {
    const isSelected = (item.value === selectedVal);
    const rowCls = isSelected ? 'bg-emerald-50 text-emerald-950' : 'hover:bg-slate-50 text-slate-800';
    const checkSvg = isSelected
      ? `<svg class="w-4 h-4 text-emerald-700 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"/></svg>`
      : `<span class="w-4 shrink-0"></span>`;
    const subHtml = item.subtitle
      ? `<span class="block text-[10.5px] font-medium text-slate-500 truncate">${escapeHtml(item.subtitle)}</span>`
      : '';
    return `
      <button type="button" role="option" aria-selected="${isSelected ? 'true' : 'false'}"
        onclick="selectPeriodOption('${escapeJs(cat)}', '${escapeJs(item.value)}')"
        class="w-full min-h-[40px] px-3 py-2 flex items-center justify-between gap-2 text-left transition ${rowCls}">
        <span class="flex items-center gap-2 min-w-0">
          ${checkSvg}
          <span class="min-w-0">
            <span class="block text-xs font-bold truncate">${escapeHtml(item.shortTitle)}</span>
            ${subHtml}
          </span>
        </span>
        ${renderBadge(item)}
      </button>`;
  };

  const semItems = parsed.filter(p => p.section === 'semester');
  const monthItems = parsed.filter(p => p.section === 'month');
  let html = '';
  if (semItems.length > 0) {
    html += `<div class="px-3 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Rekap Semester</div>` + semItems.map(renderRow).join('');
  }
  if (semItems.length > 0 && monthItems.length > 0) {
    html += `<div class="border-t border-slate-100 my-1.5"></div>`;
  }
  if (monthItems.length > 0) {
    html += `<div class="px-3 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Per Bulan</div>` + monthItems.map(renderRow).join('');
  }
  menuEl.innerHTML = html;
}

function togglePeriodPicker(cat, forceClose) {
  const other = (cat === 'asrama') ? 'mdnu' : 'asrama';
  if (!forceClose) togglePeriodPicker(other, true);

  const isAsr = (cat === 'asrama');
  const menuEl = document.getElementById(isAsr ? 'periodMenuAsrama' : 'periodMenuMDNU');
  const btnEl = document.getElementById(isAsr ? 'periodBtnAsrama' : 'periodBtnMDNU');
  const chevEl = document.getElementById(isAsr ? 'periodBtnChevronAsrama' : 'periodBtnChevronMDNU');
  if (!menuEl || !btnEl) return;

  const isHidden = menuEl.classList.contains('hidden');
  const shouldOpen = forceClose ? false : isHidden;
  menuEl.classList.toggle('hidden', !shouldOpen);
  btnEl.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
  if (chevEl) chevEl.classList.toggle('rotate-180', shouldOpen);
}

function selectPeriodOption(cat, value) {
  const isAsr = (cat === 'asrama');
  if (typeof adminShowDailyDetail !== 'undefined') {
    adminShowDailyDetail[isAsr ? 'asrama' : 'mdnu'] = false;
  }
  const selEl = document.getElementById(isAsr ? 'selectMonthAsrama' : 'selectMonthMDNU');
  if (selEl) selEl.value = value;
  if (isAsr) {
    if (typeof userSelectedAsramaMonth !== 'undefined') userSelectedAsramaMonth = true;
  } else {
    if (typeof userSelectedMDNUMonth !== 'undefined') userSelectedMDNUMonth = true;
  }
  togglePeriodPicker(cat, true);
  renderCustomPeriodPicker(cat, _periodOptionsCache[cat], value);
  if (isAsr) {
    if (typeof renderAsramaSpreadsheet === 'function') renderAsramaSpreadsheet();
  } else {
    if (typeof renderMDNUSpreadsheet === 'function') renderMDNUSpreadsheet();
  }
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-period-picker="asrama"]')) togglePeriodPicker('asrama', true);
  if (!e.target.closest('[data-period-picker="mdnu"]')) togglePeriodPicker('mdnu', true);
});
