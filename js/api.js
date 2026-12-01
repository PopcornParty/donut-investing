// api.js - Donut SMP API client with caching
const API_BASE = 'https://api.donutapi.app';
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes
const cache = {};

async function fetchWithCache(url, key) {
  const now = Date.now();
  if (cache[key] && now - cache[key].ts < CACHE_TTL) {
    return cache[key].data;
  }
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    cache[key] = { data, ts: now };
    return data;
  } catch (e) {
    console.error('API error:', e);
    if (cache[key]) return cache[key].data; // stale on error
    throw e;
  }
}

async function getStatus() {
  return fetchWithCache(`${API_BASE}/v1/status`, 'status');
}

async function getAHItems() {
  const data = await fetchWithCache(`${API_BASE}/v1/ah/items`, 'ah-items');
  return data;
}

async function getItemListings(item) {
  return fetchWithCache(`${API_BASE}/v1/ah?item=${encodeURIComponent(item)}&limit=45`, `ah-${item}`);
}

async function getOrders(item = '') {
  const url = item ? `${API_BASE}/v1/orders?item=${encodeURIComponent(item)}` : `${API_BASE}/v1/orders`;
  return fetchWithCache(url, `orders-${item || 'all'}`);
}

async function getHistory(item, type = 'ah', hours = 24) {
  return fetchWithCache(`${API_BASE}/v1/history?item=${encodeURIComponent(item)}&type=${type}&hours=${hours}`, `hist-${item}-${type}-${hours}`);
}

/**
 * Format a monetary value with $ and smart abbreviation.
 * Examples: $1,234 · $250K · $1.6M · $75.5B
 */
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
