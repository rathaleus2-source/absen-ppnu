/**
 * pengurus-nav-panels.js - Pengelola Kamar Penuh Kontak WA & Pengaturan Izin Portal Keamanan
 */

let pengurusKontakSubTab = 'inbox'; // 'inbox' | 'contacts' | 'vcf'

function getPengurusExtraTabs() {
  return {
    kontak: {
      btn: document.getElementById('tabBtnKontak'),
      panel: document.getElementById('panelKontak'),
      title: 'Kontak WA & Antrean',
    },
    pengaturan: {
      btn: document.getElementById('tabBtnPengaturan'),
      panel: document.getElementById('panelPengaturanIzin'),
      title: 'Pengaturan Izin & QRIS',
    },
  };
}

function setPengurusKontakSubTab(mode) {
  const valid = ['inbox', 'contacts', 'vcf'].includes(mode) ? mode : 'inbox';
  pengurusKontakSubTab = valid;

  if (typeof contactInboxView !== 'undefined' && (valid === 'inbox' || valid === 'vcf')) {
    contactInboxView = valid;
  }

  const btnInbox = document.getElementById('btnTabContactInbox');
  const btnContacts = document.getElementById('btnTabSantriContacts');
  const btnVcf = document.getElementById('btnTabContactVcf');

  const panelInbox = document.getElementById('panelContactInboxTab');
  const panelContacts = document.getElementById('panelSantriContactsTab');
  const panelVcf = document.getElementById('panelContactVcfTab');

  const setBtnState = (btn, active, activeBg) => {
    if (!btn) return;
    btn.className = active
      ? `flex-1 min-h-[44px] px-3 py-2 rounded-xl ${activeBg} text-white text-xs font-bold flex items-center justify-center gap-1.5 transition`
      : 'flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition';
  };

  setBtnState(btnInbox, valid === 'inbox', 'bg-slate-900');
  setBtnState(btnContacts, valid === 'contacts', 'bg-slate-900');
  setBtnState(btnVcf, valid === 'vcf', 'bg-emerald-800');

  if (panelInbox) panelInbox.classList.toggle('hidden', valid !== 'inbox');
  if (panelContacts) panelContacts.classList.toggle('hidden', valid !== 'contacts');
  if (panelVcf) panelVcf.classList.toggle('hidden', valid !== 'vcf');

  if (valid === 'inbox') {
    if (typeof setContactInboxFeedback === 'function') setContactInboxFeedback('');
    if (typeof updateContactInboxBadge === 'function') updateContactInboxBadge();
    if (typeof renderContactInboxList === 'function') renderContactInboxList();
  } else if (valid === 'contacts') {
    if (typeof setSantriContactsFeedback === 'function') setSantriContactsFeedback('');
    if (typeof renderSantriContactsList === 'function') renderSantriContactsList();
  } else if (valid === 'vcf') {
    if (typeof setContactInboxFeedback === 'function') setContactInboxFeedback('');
    if (typeof renderContactVcfTab === 'function') renderContactVcfTab();
  }
}

function renderPengurusKontakPanel() {
  setPengurusKontakSubTab(pengurusKontakSubTab);
}

function syncPengaturanIzinForms() {
  if (typeof populateIzinPaymentConfigForm === 'function') {
    populateIzinPaymentConfigForm();
  }
  if (typeof populateIzinApprovalConfigForm === 'function') {
    populateIzinApprovalConfigForm();
  }
}

function renderPengurusExtraTab(tab) {
  if (tab === 'kontak') {
    renderPengurusKontakPanel();
  } else if (tab === 'pengaturan') {
    syncPengaturanIzinForms();
  }
}
