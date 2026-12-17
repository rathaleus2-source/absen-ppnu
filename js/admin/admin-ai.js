/**
 * admin-ai.js - Asisten AI Portal Superadmin (n8n / VPS)
 */
let aiAdminConfig = {};
let aiChatMessagesList = [];
let aiChatBusy = false;
let aiLastUserPrompt = '';

function getAiSessionId() {
  try {
    let sid = sessionStorage.getItem('ppnu_ai_admin_session_id');
    if (!sid) {
      sid = 'adm_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
      sessionStorage.setItem('ppnu_ai_admin_session_id', sid);
    }
    return sid;
  } catch (e) {
    return 'adm_fallback';
  }
}

function escapeHtmlAi(str) {
  return escapeHtml(str);
}

function formatAiReplyHtml(rawText) {
  let html = escapeHtmlAi(rawText || '');
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\n/g, '<br>');
  return html;
}

function updateAiConfigUI() {
  const url = String(aiAdminConfig.webhookUrl || '').trim();
  const status = String(aiAdminConfig.status || '').toLowerCase();
  const isOnline = Boolean(url) && status === 'online';
  const isConfigured = Boolean(url);

  const inputEl = document.getElementById('inputAiWebhookUrl');
  if (inputEl && document.activeElement !== inputEl) inputEl.value = url;

  const dotEl = document.getElementById('aiConfigStatusDot');
  const txtEl = document.getElementById('aiConfigStatusText');
  const badgeEl = document.getElementById('aiConfigStatusBadge');
  const metaEl = document.getElementById('aiConfigMetaText');
  const fabDot = document.getElementById('aiFabStatusDot');
  const drDot = document.getElementById('aiDrawerStatusDot');
  const drTxt = document.getElementById('aiDrawerStatusText');
  const drChip = document.getElementById('aiDrawerStatusChip');
  const notice = document.getElementById('aiDrawerConfigNotice');

  if (dotEl && txtEl && badgeEl) {
    if (isOnline) {
      dotEl.className = 'w-2 h-2 rounded-full bg-emerald-600';
      txtEl.textContent = 'Online';
      badgeEl.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800 self-start sm:self-auto';
    } else if (isConfigured) {
      dotEl.className = 'w-2 h-2 rounded-full bg-slate-400';
      txtEl.textContent = 'Offline';
      badgeEl.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700 self-start sm:self-auto';
    } else {
      dotEl.className = 'w-2 h-2 rounded-full bg-amber-500';
      txtEl.textContent = 'Belum Diatur';
      badgeEl.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800 self-start sm:self-auto';
    }
  }

  if (fabDot) fabDot.className = isOnline ? 'w-2 h-2 rounded-full bg-emerald-300' : 'w-2 h-2 rounded-full bg-slate-300';
  if (drDot && drTxt && drChip) {
    if (isOnline) {
      drDot.className = 'w-1.5 h-1.5 rounded-full bg-emerald-600';
      drTxt.textContent = 'Online';
      drChip.className = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-800';
    } else {
      drDot.className = 'w-1.5 h-1.5 rounded-full bg-slate-400';
      drTxt.textContent = isConfigured ? 'Offline' : 'Belum Diatur';
      drChip.className = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-600';
    }
  }
  if (notice) notice.classList.toggle('hidden', isOnline);

  if (metaEl) {
    const srcLabel = url.includes('workers.dev')
      ? 'Cloudflare Worker'
      : (aiAdminConfig.source === 'vps_manual' ? 'Cloudflare Worker / VPS' : (aiAdminConfig.source === 'local_tunnel' ? 'Tunnel Lokal' : 'belum tersambung'));
    let timeLabel = '';
    if (aiAdminConfig.updatedAt) {
      try {
        timeLabel = ' | Diperbarui: ' + new Date(aiAdminConfig.updatedAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'short', timeStyle: 'short' }) + ' WIB';
      } catch (e) {}
    }
    metaEl.textContent = 'Sumber: ' + srcLabel + timeLabel;
  }
}

async function saveAiConfigToCloud() {
  const inputEl = document.getElementById('inputAiWebhookUrl');
  const fbEl = document.getElementById('aiConfigFeedback');
  const btn = document.getElementById('btnSaveAiConfig');
  const url = (inputEl ? inputEl.value : '').trim();
  if (!url || !/^https?:\/\/.+/i.test(url)) {
    if (fbEl) { fbEl.textContent = 'URL harus diawali http:// atau https://'; fbEl.className = 'font-semibold text-rose-700'; }
    return;
  }
  if (!db) return;
  try {
    if (btn) btn.disabled = true;
    if (fbEl) { fbEl.textContent = 'Menyimpan ke Cloud...'; fbEl.className = 'font-semibold text-slate-600'; }
    const root = getDbRoot();
    await db.ref(`${root}/aiConfig`).update({
      webhookUrl: url,
      source: 'vps_manual',
      status: 'online',
      updatedAt: new Date().toISOString()
    });
    if (fbEl) { fbEl.textContent = 'Tersimpan ke Cloud Firebase.'; fbEl.className = 'font-semibold text-emerald-700'; }
  } catch (e) {
    if (fbEl) { fbEl.textContent = 'Gagal menyimpan: ' + (e.message || 'error'); fbEl.className = 'font-semibold text-rose-700'; }
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function testAiConnection() {
  const inputEl = document.getElementById('inputAiWebhookUrl');
  const fbEl = document.getElementById('aiConfigFeedback');
  const btn = document.getElementById('btnTestAiConfig');
  const url = ((inputEl ? inputEl.value : '') || aiAdminConfig.webhookUrl || '').trim();
  if (!url || !/^https?:\/\/.+/i.test(url)) {
    if (fbEl) { fbEl.textContent = 'Isi URL Webhook terlebih dahulu.'; fbEl.className = 'font-semibold text-rose-700'; }
    return;
  }
  const user = auth && auth.currentUser;
  if (!user) {
    if (fbEl) { fbEl.textContent = 'Sesi Admin belum aktif.'; fbEl.className = 'font-semibold text-rose-700'; }
    return;
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  const t0 = performance.now();
  try {
    if (btn) btn.disabled = true;
    if (fbEl) { fbEl.textContent = 'Menghubungi server Asisten AI...'; fbEl.className = 'font-semibold text-slate-600'; }
    const token = await user.getIdToken();
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
      body: JSON.stringify({ action: 'ping' }),
      signal: ctrl.signal
    });
    const ms = Math.round(performance.now() - t0);
    const data = await res.json().catch(() => ({}));
    if (res.ok && data && data.ok) {
      const prov = data.provider ? `${data.provider} • ` : '';
      if (fbEl) { fbEl.textContent = `Terhubung (${ms} ms, ${prov}v${data.version || '2.6.0'}).`; fbEl.className = 'font-semibold text-emerald-700'; }
    } else {
      if (fbEl) { fbEl.textContent = `Gagal (HTTP ${res.status}): ${data.message || 'cek endpoint'}`; fbEl.className = 'font-semibold text-rose-700'; }
    }
  } catch (e) {
    const msg = e.name === 'AbortError' ? 'Timeout (>12 detik).' : 'Tidak dapat menjangkau server Asisten AI.';
    if (fbEl) { fbEl.textContent = msg; fbEl.className = 'font-semibold text-rose-700'; }
  } finally {
    clearTimeout(timer);
    if (btn) btn.disabled = false;
  }
}

function openAiDrawer() {
  const backdrop = document.getElementById('aiDrawerBackdrop');
  const drawer = document.getElementById('drawerAiAdmin');
  if (backdrop) backdrop.classList.remove('hidden');
  if (drawer) drawer.classList.remove('translate-x-full');
  renderAiChatMessages();
  setTimeout(() => {
    const inp = document.getElementById('aiChatInput');
    if (inp) inp.focus();
  }, 120);
}

function closeAiDrawer() {
  const backdrop = document.getElementById('aiDrawerBackdrop');
  const drawer = document.getElementById('drawerAiAdmin');
  if (drawer) drawer.classList.add('translate-x-full');
  if (backdrop) backdrop.classList.add('hidden');
}

function goToAiSettings() {
  closeAiDrawer();
  switchAdminTab('security');
  switchSecuritySubTab('akun');
  setTimeout(() => {
    const card = document.getElementById('cardAiSettings');
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 150);
}

function resetAiChatSession() {
  try { sessionStorage.removeItem('ppnu_ai_admin_session_id'); } catch (e) {}
  aiChatMessagesList = [];
  aiLastUserPrompt = '';
  renderAiChatMessages();
}

function useAiQuickPrompt(text) {
  const inp = document.getElementById('aiChatInput');
  if (!inp || aiChatBusy) return;
  inp.value = text;
  sendAiPrompt(text);
}

function copyAiReplyForWa(idx, btnEl) {
  const item = aiChatMessagesList[idx];
  if (!item || !item.text) return;
  const waText = item.text.replace(/\*\*([^*]+)\*\*/g, '*$1*');
  navigator.clipboard.writeText(waText).then(() => {
    if (btnEl) {
      const old = btnEl.textContent;
      btnEl.textContent = 'Tersalin';
      setTimeout(() => { btnEl.textContent = old; }, 2000);
    }
  }).catch(() => {});
}

function retryLastAiPrompt() {
  if (aiLastUserPrompt && !aiChatBusy) sendAiPrompt(aiLastUserPrompt);
}

function renderAiChatMessages() {
  const box = document.getElementById('aiChatMessages');
  if (!box) return;
  if (aiChatMessagesList.length === 0 && !aiChatBusy) {
    box.innerHTML = `
      <div class="bg-white border border-slate-200 rounded-xl p-4 text-xs text-slate-600 space-y-2">
        <p class="font-bold text-slate-800">Staf AI Absensi PPNU siap membantu</p>
        <p class="leading-relaxed">Tanyakan rekap santri, jadwal ustadz, absensi harian, aturan pondok, draf WA, atau suruh siapkan aksi (tambah libur, catat izin, koreksi sel, ubah status) dengan persetujuan 1 klik.</p>
      </div>`;
    return;
  }
  let html = '';
  aiChatMessagesList.forEach((m, idx) => {
    if (m.role === 'user') {
      html += `<div class="flex justify-end"><div class="max-w-[85%] rounded-xl bg-emerald-700 text-white px-3.5 py-2.5 text-xs leading-relaxed">${escapeHtmlAi(m.text)}</div></div>`;
    } else if (m.role === 'error') {
      html += `
        <div class="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-900 space-y-2">
          <p class="font-semibold">${escapeHtmlAi(m.text)}</p>
          <button type="button" onclick="retryLastAiPrompt()" class="px-2.5 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-bold text-[11px] transition">Coba Lagi</button>
        </div>`;
    } else {
      const actionCardHtml = (m.proposal && typeof renderAiActionCardHtml === 'function')
        ? renderAiActionCardHtml(idx, m.proposal, m.proposalState || 'pending', m.proposalResultMsg || '')
        : '';
      html += `
        <div class="bg-white border border-slate-200 rounded-xl p-3.5 text-xs text-slate-800 space-y-2 shadow-2xs">
          <div class="leading-relaxed break-words">${formatAiReplyHtml(m.text)}</div>
          ${actionCardHtml}
          <div class="pt-1 border-t border-slate-100 flex justify-end">
            <button type="button" onclick="copyAiReplyForWa(${idx}, this)" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 border border-slate-200 text-[11px] font-bold text-slate-700 transition">Salin WA</button>
          </div>
        </div>`;
    }
  });
  if (aiChatBusy) {
    html += `<div class="bg-white border border-slate-200 rounded-xl p-3 text-xs text-slate-500 font-semibold">Memeriksa data absensi PPNU...</div>`;
  }
  box.innerHTML = html;
  box.scrollTop = box.scrollHeight;
}

function handleAiChatSubmit(e) {
  e.preventDefault();
  const inp = document.getElementById('aiChatInput');
  if (!inp || aiChatBusy) return;
  const msg = inp.value.trim();
  if (!msg) return;
  inp.value = '';
  sendAiPrompt(msg);
}

async function sendAiPrompt(msg) {
  const url = String(aiAdminConfig.webhookUrl || '').trim();
  if (!url) {
    const history = aiChatMessagesList
    .filter(m => m && (m.role === 'user' || m.role === 'ai') && m.text)
    .slice(-6)
    .map(m => ({ role: m.role, text: m.text }));
  aiLastUserPrompt = msg;
    aiChatMessagesList.push({ role: 'user', text: msg });
    aiChatMessagesList.push({ role: 'error', text: 'URL Webhook Asisten AI belum diatur. Buka Pengaturan AI untuk menghubungkan ke n8n/VPS.' });
    renderAiChatMessages();
    return;
  }
  const user = auth && auth.currentUser;
  if (!user) {
    aiChatMessagesList.push({ role: 'error', text: 'Sesi Superadmin tidak aktif. Silakan login ulang.' });
    renderAiChatMessages();
    return;
  }
  const history = aiChatMessagesList
    .filter(m => m && (m.role === 'user' || m.role === 'ai') && m.text)
    .slice(-6)
    .map(m => ({ role: m.role, text: m.text }));
  aiLastUserPrompt = msg;
  aiChatMessagesList.push({ role: 'user', text: msg });
  aiChatBusy = true;
  const sendBtn = document.getElementById('btnSendAiChat');
  if (sendBtn) sendBtn.disabled = true;
  renderAiChatMessages();

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45000);
  try {
    const token = await user.getIdToken();
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
      body: JSON.stringify({ action: 'chat', message: msg, sessionId: getAiSessionId(), history }),
      signal: ctrl.signal
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data && data.ok) {
      aiChatMessagesList.push({
        role: 'ai',
        text: data.reply || '(Tidak ada balasan)',
        proposal: data.proposal || null,
        proposalState: data.proposal ? 'pending' : '',
        proposalResultMsg: ''
      });
    } else {
      aiChatMessagesList.push({ role: 'error', text: `Gagal (HTTP ${res.status}): ${data.message || 'Terjadi kesalahan pada server Asisten AI.'}` });
    }
  } catch (e) {
    const errTxt = e.name === 'AbortError'
      ? 'Permintaan melebihi batas waktu (45 detik). Coba pertanyaan yang lebih spesifik.'
      : 'Tidak dapat terhubung ke server Asisten AI. Pastikan URL Worker / server aktif.';
    aiChatMessagesList.push({ role: 'error', text: errTxt });
  } finally {
    clearTimeout(timer);
    aiChatBusy = false;
    if (sendBtn) sendBtn.disabled = false;
    renderAiChatMessages();
  }
}
