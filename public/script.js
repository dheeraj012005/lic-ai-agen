const $ = (id) => document.getElementById(id);
let leads = [];
let calls = [];

function token() {
  return localStorage.getItem('adminPassword') || '';
}

function authHeaders() {
  return {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token()}`
  };
}

function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.style.display = 'block';
  setTimeout(() => el.style.display = 'none', 3000);
}

function savePassword() {
  localStorage.setItem('adminPassword', $('adminPassword').value);
  toast('Password saved');
  refreshAll();
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: { ...authHeaders(), ...(options.headers || {}) }
  });
  if (!res.ok) {
    let text = await res.text();
    try { text = JSON.parse(text).error || text; } catch {}
    throw new Error(text);
  }
  return res.json();
}

async function refreshAll() {
  try {
    const data = await api('/api/dashboard');
    leads = data.leads || [];
    calls = data.calls || [];
    renderStats(data.stats || {});
    renderLeads();
    renderCalls();
  } catch (err) {
    toast(err.message || 'Refresh failed');
  }
}

function renderStats(stats) {
  $('leadCount').textContent = stats.leads || 0;
  $('callCount').textContent = stats.calls || 0;
  $('hotLeadCount').textContent = stats.hotLeads || 0;
  $('callbackCount').textContent = stats.callbacks || 0;
}

function renderLeads() {
  $('leadRows').innerHTML = leads.map(lead => `
    <tr>
      <td>${escapeHtml(lead.name || '-')}</td>
      <td>${escapeHtml(lead.phone || '-')}</td>
      <td>${escapeHtml(lead.city || '-')}</td>
      <td><span class="badge">${escapeHtml(lead.status || 'NEW')}</span></td>
      <td>${escapeHtml(lead.policyGoal || '-')}</td>
      <td><button onclick="startLeadCall('${lead.id}')">Call</button></td>
    </tr>
  `).join('');
}

function renderCalls() {
  $('callRows').innerHTML = calls.map(call => {
    const transcript = (call.transcript || []).map(t => `${t.speaker}: ${t.text}`).join('\n');
    const summary = call.summary ? `<p><b>Summary:</b> ${escapeHtml(call.summary.summary || '')}</p><p><b>Next:</b> ${escapeHtml(call.summary.nextAction || '')}</p>` : '';
    return `
      <div class="call">
        <div class="callTop">
          <div>
            <h4>${escapeHtml(call.to || '-')}</h4>
            <p>Status: <b>${escapeHtml(call.status || '-')}</b> | ${new Date(call.createdAt).toLocaleString()}</p>
          </div>
          <button onclick="summarizeCall('${call.callSid}')">Summarize</button>
        </div>
        ${summary}
        <div class="transcript">${escapeHtml(transcript || 'No transcript yet')}</div>
      </div>
    `;
  }).join('');
}

async function addLead() {
  try {
    const lead = {
      name: $('name').value.trim(),
      phone: $('phone').value.trim(),
      city: $('city').value.trim(),
      source: $('source').value.trim(),
      note: $('note').value.trim()
    };
    if (!lead.phone) return toast('Phone is required');
    await api('/api/leads', { method: 'POST', body: JSON.stringify(lead) });
    ['name','phone','city','source','note'].forEach(id => $(id).value = '');
    toast('Lead added');
    refreshAll();
  } catch (err) { toast(err.message); }
}

async function startLeadCall(leadId) {
  try {
    await api('/api/calls/start', { method: 'POST', body: JSON.stringify({ leadId }) });
    toast('Call started');
    refreshAll();
  } catch (err) { toast(err.message); }
}

async function startDirectCall() {
  try {
    const phone = $('directPhone').value.trim();
    if (!phone) return toast('Enter phone number');
    await api('/api/calls/start', { method: 'POST', body: JSON.stringify({ phone }) });
    toast('Direct call started');
    refreshAll();
  } catch (err) { toast(err.message); }
}

async function summarizeCall(callSid) {
  try {
    await api(`/api/calls/${encodeURIComponent(callSid)}/summarize`, { method: 'POST' });
    toast('Call summarized');
    refreshAll();
  } catch (err) { toast(err.message); }
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
}

window.addEventListener('DOMContentLoaded', () => {
  $('adminPassword').value = token();
  refreshAll();
});
