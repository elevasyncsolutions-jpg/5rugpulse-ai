const BASE = 'https://public-api.birdeye.so';
const CHAIN = process.env.BIRDEYE_CHAIN || 'solana';
const CACHE_MS = 30000;
let cache = null;
let cacheAt = 0;

const WATCHLIST = [
  {
    symbol: 'SOL', name: 'Solana', address: 'So11111111111111111111111111111111111111112',
    logo: 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111112/logo.png', category: 'Core asset'
  },
  {
    symbol: 'USDC', name: 'USD Coin', address: 'EPjFWdd5AufqSSqeM2qGfjnKqwe9Fq5rbJwqqcGgFZf',
    logo: 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/EPjFWdd5AufqSSqeM2qGfjnKqwe9Fq5rbJwqqcGgFZf/logo.png', category: 'Stable liquidity'
  },
  {
    symbol: 'JUP', name: 'Jupiter', address: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    logo: 'https://static.jup.ag/jup/icon.png', category: 'DEX routing'
  },
  {
    symbol: 'WIF', name: 'dogwifhat', address: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLefr8hsEKpQ',
    logo: '', category: 'Meme watch'
  },
  {
    symbol: 'PYTH', name: 'Pyth Network', address: 'HZ1JovNiVvGrGNiiYvEozEVgWLkXG8YGn5SFnZ8nGx7',
    logo: '', category: 'Oracle infra'
  }
];

function out(statusCode, body, headers = {}) {
  return {
    statusCode,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, OPTIONS',
      'access-control-allow-headers': 'content-type',
      ...headers
    },
    body: JSON.stringify(body)
  };
}

function key() { return process.env.BIRDEYE_API_KEY || ''; }
function n(v, fallback = 0) { const x = Number(v); return Number.isFinite(x) ? x : fallback; }
function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

async function be(path, params = {}, timeoutMs = 7000) {
  const url = new URL(BASE + path);
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v)); });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        accept: 'application/json',
        'x-chain': CHAIN,
        'X-API-KEY': key(),
        'x-api-key': key()
      }
    });
    const text = await res.text();
    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
    if (!res.ok) {
      const msg = data?.message || data?.error || data?.raw || `HTTP ${res.status}`;
      throw new Error(String(msg).slice(0, 180));
    }
    return data;
  } finally {
    clearTimeout(timeout);
  }
}

function listFrom(p) {
  if (!p) return [];
  if (Array.isArray(p)) return p;
  if (Array.isArray(p.data)) return p.data;
  if (Array.isArray(p.data?.items)) return p.data.items;
  if (Array.isArray(p.data?.tokens)) return p.data.tokens;
  if (Array.isArray(p.items)) return p.items;
  if (Array.isArray(p.tokens)) return p.tokens;
  return [];
}

function normalize(raw) {
  const t = raw || {};
  return {
    address: String(t.address || t.token_address || t.mint || t.id || '').trim(),
    name: t.name || t.token_name || t.baseToken?.name || 'Unknown',
    symbol: String(t.symbol || t.token_symbol || t.baseToken?.symbol || 'TOKEN').replace(/[<>]/g, '').slice(0, 12),
    logo: t.logoURI || t.logo_uri || t.logo || t.icon || t.image || '',
    price: n(t.price || t.value || t.priceUsd || t.price_usd, 0),
    liquidity: n(t.liquidity || t.liquidity_usd || t.liquidityUsd || t.vLiquidity, 0),
    volume24h: n(t.volume24hUSD || t.volume24h || t.v24hUSD || t.volume_24h_usd, 0),
    change24h: n(t.priceChange24hPercent || t.price_change_24h_percent || t.priceChange24h || t.change24h, 0),
    rank: n(t.rank || t.trendingRank || t.sortRank, 999),
    source: 'birdeye-list'
  };
}

async function tokenSecurity(address) {
  try {
    const s = await be('/defi/token_security', { address }, 4500);
    const d = s.data || s || {};
    const flags = [];
    const checks = ['is_scam','isScam','freeze_authority','freezeAuthority','mint_authority','mintAuthority','has_mint_authority','has_freeze_authority'];
    for (const c of checks) if (d[c] === true || d[c] === 'true') flags.push(c.replaceAll('_', ' '));
    const ownerPct = n(d.ownerPercentage || d.owner_percentage || d.top10HolderPercent || d.top_10_holder_percent, 0);
    if (ownerPct > 40) flags.push('holder concentration');
    return { flags, raw: d };
  } catch (e) {
    return { flags: [], raw: {}, note: e.message };
  }
}

async function priceFor(address) {
  const p = await be('/defi/price', { address, include_liquidity: true, ui_amount_mode: 'raw' }, 6000);
  const d = p.data || p || {};
  return {
    price: n(d.value || d.price || d.priceUsd || d.price_usd, 0),
    liquidity: n(d.liquidity || d.liquidity_usd || d.liquidityUsd, 0),
    updateUnixTime: d.updateUnixTime || d.update_unix_time || null
  };
}

function score(token, sec = { flags: [] }) {
  const liq = n(token.liquidity);
  const vol = n(token.volume24h);
  const chg = n(token.change24h);
  const rank = n(token.rank, 999);
  const flags = sec.flags || [];
  const momentum = Math.round(Math.min(40, Math.max(4, Math.log10(Math.max(vol, 1)) * 3 + Math.max(0, 12 - rank / 8) + Math.max(0, Math.min(8, (chg + 20) / 10)))));
  let safety = 38 - flags.length * 12;
  if (liq > 0 && liq < 5000) safety -= 10;
  if (token.source === 'live-price-watchlist') safety += 2;
  safety = Math.max(0, Math.min(40, Math.round(safety)));
  const freshness = token.source === 'birdeye-list' ? 18 : 10;
  const score = Math.max(0, Math.min(100, momentum + safety + freshness));
  let verdict = 'AVOID';
  if (score >= 75 && safety >= 24) verdict = 'WATCH';
  else if (score >= 55 && safety >= 18) verdict = 'SPECULATIVE';
  else if (flags.length || safety < 18) verdict = 'DANGER';
  const reasons = [];
  if (token.source === 'live-price-watchlist') reasons.push('live Birdeye price/security backstop');
  if (rank < 100) reasons.push('visible in momentum/list feed');
  if (liq > 25000) reasons.push('usable liquidity signal');
  if (vol > 50000) reasons.push('strong 24h attention');
  if (chg > 10) reasons.push('positive price acceleration');
  if (flags.length) reasons.push(`security flags: ${flags.slice(0, 2).join(', ')}`);
  if (!reasons.length) reasons.push('limited market context returned');
  return { score, verdict, momentum, safety, freshness, flags, reasons };
}

async function liveWatchlist() {
  const tokens = [];
  let calls = 0;
  for (const base of WATCHLIST) {
    try {
      const [price, sec] = await Promise.all([priceFor(base.address), tokenSecurity(base.address)]);
      calls += 2;
      const token = { ...base, ...price, source: 'live-price-watchlist', volume24h: 0, change24h: 0, rank: 999 };
      tokens.push({ ...token, ...score(token, sec), securityRaw: sec.raw });
      await delay(80);
    } catch (e) {
      tokens.push({ ...base, source: 'price-error', price: 0, liquidity: 0, volume24h: 0, change24h: 0, rank: 999, score: 0, verdict: 'UNAVAILABLE', momentum: 0, safety: 0, freshness: 0, flags: ['price unavailable'], reasons: [e.message] });
      calls += 1;
    }
  }
  return { tokens, calls };
}

async function listMode() {
  let calls = 0;
  const results = await Promise.allSettled([
    be('/defi/token_trending', { sort_by: 'rank', sort_type: 'asc', offset: 0, limit: 24 }, 6500).then(x => { calls++; return x; }),
    be('/defi/v2/tokens/new_listing', { limit: 16, meme_platform_enabled: true }, 6500).then(x => { calls++; return x; })
  ]);
  const items = [];
  for (const r of results) if (r.status === 'fulfilled') items.push(...listFrom(r.value));
  const byAddr = new Map();
  items.map(normalize).filter(t => t.address).forEach(t => byAddr.set(t.address, { ...(byAddr.get(t.address) || {}), ...t }));
  const base = Array.from(byAddr.values()).slice(0, 10);
  const enriched = [];
  for (let i = 0; i < base.length; i++) {
    const t = base[i];
    const sec = i < 8 ? await tokenSecurity(t.address) : { flags: [], raw: {} };
    calls += i < 8 ? 1 : 0;
    enriched.push({ ...t, ...score(t, sec), securityRaw: sec.raw });
  }
  return { tokens: enriched, calls, sourceStatus: results.map(r => r.status) };
}

exports.handler = async function (event) {
  if (event.httpMethod === 'OPTIONS') return out(204, {});
  if (!key()) return out(200, { ok: true, mode: 'missing-key', reason: 'Missing BIRDEYE_API_KEY in Netlify environment', tokens: [], apiCalls: 0, generatedAt: new Date().toISOString() });
  const now = Date.now();
  if (cache && now - cacheAt < CACHE_MS) return out(200, { ...cache, cached: true, cacheAgeMs: now - cacheAt });

  try {
    const list = await listMode();
    let payload;
    if (list.tokens.length) {
      payload = { ok: true, mode: 'live', source: 'list-radar', apiCalls: list.calls, tokens: list.tokens.sort((a,b) => b.score - a.score), generatedAt: new Date().toISOString(), endpoints: ['/defi/token_trending','/defi/v2/tokens/new_listing','/defi/token_security'] };
    } else {
      const backstop = await liveWatchlist();
      payload = { ok: true, mode: 'live', source: 'price-backstop', note: 'List endpoints returned empty, using live Birdeye price/security watchlist.', apiCalls: list.calls + backstop.calls, tokens: backstop.tokens.sort((a,b) => b.score - a.score), generatedAt: new Date().toISOString(), endpoints: ['/defi/price','/defi/token_security'] };
    }
    cache = payload; cacheAt = Date.now();
    return out(200, payload, { 'cache-control': 'public, max-age=15, stale-while-revalidate=30' });
  } catch (e) {
    try {
      const backstop = await liveWatchlist();
      const payload = { ok: true, mode: 'live', source: 'price-backstop', note: 'Radar list failed, but live Birdeye price/security is active.', error: e.message, apiCalls: backstop.calls, tokens: backstop.tokens.sort((a,b) => b.score - a.score), generatedAt: new Date().toISOString(), endpoints: ['/defi/price','/defi/token_security'] };
      cache = payload; cacheAt = Date.now();
      return out(200, payload);
    } catch (e2) {
      return out(502, { ok: false, mode: 'live-error', reason: e2.message, tokens: [], generatedAt: new Date().toISOString() });
    }
  }
};
