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

function formatPrice(p) {
  if (p == null) return 'N/A';
  return Math.round(p).toLocaleString();
}

function formatItemName(id) {
  return id.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}
