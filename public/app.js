const state = { tokens: [], filter: 'ALL', query: '' };
const $ = (id) => document.getElementById(id);
const cards = $('cards');
const statusBox = $('status');
const modeLabel = $('modeLabel');
const topScore = $('topScore');
const tokenCount = $('tokenCount');
const apiCalls = $('apiCalls');

function clean(v='') { return String(v ?? '').replace(/[<>&"']/g, m => ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[m])); }
function money(v) { const n = Number(v); if (!Number.isFinite(n) || n === 0) return '—'; if (n >= 1_000_000) return '$' + (n/1_000_000).toFixed(2) + 'M'; if (n >= 1_000) return '$' + (n/1_000).toFixed(1) + 'K'; if (n >= 1) return '$' + n.toFixed(3); return '$' + n.toPrecision(3); }
function pct(v) { const n = Number(v); if (!Number.isFinite(n) || n === 0) return '—'; return (n > 0 ? '+' : '') + n.toFixed(2) + '%'; }
function shortAddr(a='') { return a && a.length > 12 ? a.slice(0, 5) + '…' + a.slice(-5) : a; }
function setStatus(type, title, msg) { statusBox.className = `status glass ${type}`; statusBox.querySelector('b').textContent = title; statusBox.querySelector('p').textContent = msg; }

function logoHTML(t) {
  const sym = clean((t.symbol || '?').slice(0,2).toUpperCase());
  if (t.logo) return `<div class="logo"><img src="${clean(t.logo)}" alt="${clean(t.symbol)}" onerror="this.remove();this.parentElement.textContent='${sym}'" /></div>`;
  return `<div class="logo">${sym}</div>`;
}

function card(t) {
  const verdict = clean(t.verdict || 'UNAVAILABLE');
  const score = Math.max(0, Math.min(100, Number(t.score) || 0));
  const reasons = Array.isArray(t.reasons) ? t.reasons : [];
  return `<article class="card">
    <div class="card-top">
      ${logoHTML(t)}
      <div class="meta"><h3>${clean(t.symbol)}</h3><p>${clean(t.name)} · ${clean(shortAddr(t.address))}</p></div>
      <span class="badge ${verdict}">${verdict}</span>
    </div>
    <div class="score-row">
      <div class="ring" style="--score:${score}"><b>${score}</b></div>
      <div class="numbers">
        <div class="metric"><span>Momentum</span><div class="bar"><i style="--w:${Math.min(100, (Number(t.momentum)||0)/40*100)}%"></i></div><b>${Number(t.momentum)||0}/40</b></div>
        <div class="metric"><span>Safety</span><div class="bar"><i style="--w:${Math.min(100, (Number(t.safety)||0)/40*100)}%"></i></div><b>${Number(t.safety)||0}/40</b></div>
        <div class="metric"><span>Fresh</span><div class="bar"><i style="--w:${Math.min(100, (Number(t.freshness)||0)/20*100)}%"></i></div><b>${Number(t.freshness)||0}/20</b></div>
      </div>
    </div>
    <div class="prices">
      <div><small>Price</small><strong>${money(t.price)}</strong></div>
      <div><small>Liquidity</small><strong>${money(t.liquidity)}</strong></div>
      <div><small>24h Change</small><strong>${pct(t.change24h)}</strong></div>
    </div>
    <ul class="reason">${reasons.slice(0,4).map(r => `<li>${clean(r)}</li>`).join('')}</ul>
  </article>`;
}

function render() {
  const q = state.query.trim().toLowerCase();
  let filtered = state.tokens.filter(t => {
    const okFilter = state.filter === 'ALL' || t.verdict === state.filter;
    const hay = `${t.symbol} ${t.name} ${t.address}`.toLowerCase();
    return okFilter && (!q || hay.includes(q));
  });

  // Submission-safe behavior: never let a live response open on an empty wall.
  // If the selected verdict/search hides everything, reset to ALL and show returned live tokens.
  if (!filtered.length && state.tokens.length) {
    state.filter = 'ALL';
    state.query = '';
    const search = $('search');
    if (search) search.value = '';
    document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.filter === 'ALL'));
    filtered = state.tokens;
  }

  cards.innerHTML = filtered.map(card).join('') || `<div class="status glass error"><span></span><div><b>No live token cards returned yet.</b><p>Refresh once. If it remains empty, Birdeye rejected every watchlist price request for this key.</p></div></div>`;
}

async function load() {
  setStatus('loading', 'Scanning Birdeye live data…', 'Server function is calling Birdeye with protected API key.');
  try {
    const res = await fetch('/.netlify/functions/radar?ts=' + Date.now(), { cache: 'no-store' });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.reason || 'Radar endpoint failed');
    state.tokens = Array.isArray(data.tokens) ? data.tokens : [];
    modeLabel.textContent = data.mode === 'live' ? (data.source === 'price-backstop' ? 'LIVE BACKSTOP' : 'LIVE') : String(data.mode || 'UNKNOWN').toUpperCase();
    topScore.textContent = state.tokens.length ? Math.max(...state.tokens.map(t => Number(t.score)||0)) : '--';
    tokenCount.textContent = state.tokens.length;
    apiCalls.textContent = data.apiCalls || 0;
    if (data.mode === 'live') setStatus('live', data.source === 'price-backstop' ? 'Live Birdeye backstop active.' : 'Live Birdeye radar active.', data.note || `Endpoints: ${(data.endpoints || []).join(', ')}`);
    else setStatus('error', 'Radar not live.', data.reason || 'Check environment key and endpoint response.');
    render();
  } catch (e) {
    modeLabel.textContent = 'ERROR';
    setStatus('error', 'Live radar failed.', e.message || 'Unknown error');
  }
}

$('refreshBtn').addEventListener('click', load);
$('search').addEventListener('input', (e) => { state.query = e.target.value; render(); });
document.querySelectorAll('.tabs button').forEach(btn => btn.addEventListener('click', () => {
  document.querySelectorAll('.tabs button').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  state.filter = btn.dataset.filter;
  render();
}));

load();
