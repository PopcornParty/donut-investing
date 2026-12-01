// api.js - Donut SMP API client with persistent cache and rate-limit respect
const API_BASE = 'https://api.donutapi.app';
const CACHE_KEY = 'donut-api-cache-v1';
const CACHE_TTL = 20 * 60 * 1000;
const OVERVIEW_TTL = 30 * 60 * 1000;
const pending = {};
let requestCount = 0;
let lastSuccess = null;
let rateLimitedUntil = 0;

const PRIORITY_ITEMS = [
  'elytra', 'netherite_ingot', 'netherite_block', 'netherite_sword',
  'netherite_helmet', 'netherite_chestplate', 'netherite_leggings',
  'netherite_boots', 'totem_of_undying', 'diamond_block', 'emerald_block'
];

function loadCache() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); } catch { return {}; }
}
function saveCache(c) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch {}
}
const persistentCache = loadCache();

function getCached(key, ttl) {
  const entry = persistentCache[key];
  if (!entry) return null;
  if (Date.now() - entry.ts > ttl) return null;
  return entry.data;
}

async function apiFetch(url, key, ttl = CACHE_TTL, force = false) {
  if (!force) {
    const cached = getCached(key, ttl);
    if (cached) return cached;
  }
  if (Date.now() < rateLimitedUntil) {
    const cached = persistentCache[key];
    if (cached) return cached.data;
    throw new Error('Rate limited. Try again later.');
  }
  if (pending[key]) return pending[key];

  pending[key] = (async () => {
    try {
      requestCount++;
      updateApiIndicator();
      const res = await fetch(url);
      if (res.status === 429) {
        const retry = parseInt(res.headers.get('Retry-After') || '60', 10);
        rateLimitedUntil = Date.now() + retry * 1000;
        const cached = persistentCache[key];
        if (cached) return cached.data;
        throw new Error(`Rate limited. Retry after ${retry}s`);
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      persistentCache[key] = { data, ts: Date.now() };
      saveCache(persistentCache);
      lastSuccess = Date.now();
      updateApiIndicator();
      return data;
    } finally {
      delete pending[key];
    }
  })();
  return pending[key];
}

function updateApiIndicator() {
  const el = document.getElementById('api-status');
  if (!el) return;
  const mins = lastSuccess ? Math.round((Date.now() - lastSuccess) / 60000) : null;
  el.textContent = `API: ${requestCount} calls this session · Last success: ${mins == null ? 'never' : mins + 'm ago'}`;
}

async function getStatus() {
  return apiFetch(`${API_BASE}/v1/status`, 'status', 60 * 1000);
}
async function getAHItems(force = false) {
  return apiFetch(`${API_BASE}/v1/ah/items`, 'ah-items', OVERVIEW_TTL, force);
}
async function getItemListings(item, force = false) {
  return apiFetch(`${API_BASE}/v1/ah?item=${encodeURIComponent(item)}&limit=45`, `ah-${item}`, CACHE_TTL, force);
}
async function getHistory(item, type = 'ah', hours = 24, force = false) {
  return apiFetch(`${API_BASE}/v1/history?item=${encodeURIComponent(item)}&type=${type}&hours=${hours}`, `hist-${item}-${type}-${hours}`, 30 * 60 * 1000, force);
}
async function getOrders(item = '', force = false) {
  const url = item ? `${API_BASE}/v1/orders?item=${encodeURIComponent(item)}` : `${API_BASE}/v1/orders`;
  return apiFetch(url, `orders-${item || 'all'}`, CACHE_TTL, force);
}

async function getRealPrice(item, force = false) {
  try {
    const data = await getItemListings(item, force);
    if (data && data.listings && data.listings.length) {
      return {
        item,
        unit_price: data.listings[0].unit_price,
        total_price: data.listings[0].price,
        count: data.listings[0].count,
        listings: data.listings.length,
        source: data.snapshot?.source || 'search',
        complete: !!data.snapshot?.complete,
        at: data.snapshot?.at || Date.now()
      };
    }
  } catch (e) {
    console.warn('Failed real price for', item, e);
  }
  return null;
}

function formatPrice(p) {
  if (p == null || isNaN(p)) return 'N/A';
  const n = Number(p);
  if (n === 0) return '$0';
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1e12) return `${sign}$${(abs / 1e12).toFixed(abs >= 1e13 ? 0 : 1)}T`;
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(abs >= 1e10 ? 0 : 1)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(abs >= 1e7 ? 0 : 1)}M`;
  if (abs >= 1e4) return `${sign}$${(abs / 1e3).toFixed(abs >= 1e5 ? 0 : 1)}K`;
  return `${sign}$${Math.round(abs).toLocaleString()}`;
}
function formatItemName(id) {
  return id.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

window.PRIORITY_ITEMS = PRIORITY_ITEMS;
window.getRealPrice = getRealPrice;
window.apiFetch = apiFetch;
window.getCached = getCached;
window.updateApiIndicator = updateApiIndicator;
window.getApiStats = () => ({ requestCount, lastSuccess, rateLimitedUntil });
