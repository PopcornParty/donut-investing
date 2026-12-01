// history.js - Persistent historical observations and change calculations
const LOCAL_OBS_KEY = 'donut-investing-obs-v1';

function loadLocalObservations() {
  try {
    const raw = localStorage.getItem(LOCAL_OBS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveLocalObservations(obs) {
  localStorage.setItem(LOCAL_OBS_KEY, JSON.stringify(obs));
}

function recordObservation(item, unitPrice, listings, source) {
  if (!item || unitPrice == null || isNaN(unitPrice)) return;
  const obs = loadLocalObservations();
  if (!obs[item]) obs[item] = [];
  const now = Date.now();
  const last = obs[item][obs[item].length - 1];
  if (last && now - last.at < 10 * 60 * 1000 && Math.abs(last.price - unitPrice) < 1) return;
  obs[item].push({ at: now, price: Number(unitPrice), listings: listings || 0, source: source || 'live' });
  if (obs[item].length > 200) obs[item] = obs[item].slice(-200);
  saveLocalObservations(obs);
}

async function loadCommittedSnapshots() {
  try {
    const res = await fetch('data/snapshots/latest.json');
    if (res.ok) return [await res.json()];
  } catch {}
  return [];
}

function mergeHistory(item, apiPoints, localObs, committedSnaps) {
  const points = [];
  if (apiPoints && Array.isArray(apiPoints)) {
    apiPoints.forEach(p => {
      if (p.price > 0) points.push({ at: p.at, price: p.price, listings: p.listings || 0, source: 'api-history' });
    });
  }
  const local = localObs[item] || [];
  local.forEach(p => points.push({ at: p.at, price: p.price, listings: p.listings || 0, source: p.source || 'local' }));
  committedSnaps.forEach(snap => {
    const pri = (snap.priority || []).find(p => p.item === item);
    if (pri && pri.unit_price) {
      points.push({ at: new Date(snap.collected_at).getTime(), price: pri.unit_price, listings: pri.listings || 0, source: 'committed' });
    }
  });
  const byTime = {};
  points.forEach(p => {
    const bucket = Math.floor(p.at / (5 * 60 * 1000));
    if (!byTime[bucket] || p.at > byTime[bucket].at) byTime[bucket] = p;
  });
  return Object.values(byTime).sort((a, b) => a.at - b.at);
}

function computeChanges(points, currentPrice) {
  if (!points || !points.length || currentPrice == null) return { available: false };
  const now = Date.now();
  const result = { available: true, points: points.length };
  const windows = { h24: 24, d7: 7 * 24, d30: 30 * 24, d60: 60 * 24 };
  for (const [key, hours] of Object.entries(windows)) {
    const cutoff = now - hours * 3600000;
    const past = points.filter(p => p.at <= cutoff).pop();
    if (past && past.price > 0) {
      const pct = ((currentPrice - past.price) / past.price) * 100;
      result[key] = { price: past.price, pct: Math.round(pct * 10) / 10, ageHours: Math.round((now - past.at) / 3600000) };
    } else {
      result[key] = null;
    }
  }
  const prices = points.map(p => p.price).filter(p => p > 0);
  if (prices.length) {
    const sorted = [...prices].sort((a, b) => a - b);
    result.min = sorted[0];
    result.max = sorted[sorted.length - 1];
    result.avg = Math.round(prices.reduce((a, b) => a + b, 0) / prices.length);
    result.median = sorted[Math.floor(sorted.length / 2)];
    result.nearLow = currentPrice <= result.min * 1.05;
  }
  return result;
}

window.recordObservation = recordObservation;
window.loadLocalObservations = loadLocalObservations;
window.loadCommittedSnapshots = loadCommittedSnapshots;
window.mergeHistory = mergeHistory;
window.computeChanges = computeChanges;
