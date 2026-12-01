// storage.js - localStorage persistence
const STORAGE_KEY = 'donut-investing-v1';

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : defaultData();
  } catch {
    return defaultData();
  }
}

function saveData(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function defaultData() {
  return {
    balance: 0,
    holdings: {},
    transactions: [],
    watchlist: [],
    journal: [],
    plans: [],
    alerts: []
  };
}

let appData = loadData();

function updateBalance(amount) {
  appData.balance = Number(amount) || 0;
  saveData(appData);
}

function addPurchase(item, qty, price) {
  qty = Number(qty); price = Number(price);
  if (!appData.holdings[item]) appData.holdings[item] = { quantity: 0, avgPrice: 0, totalCost: 0 };
  const h = appData.holdings[item];
  const newTotal = h.totalCost + (qty * price);
  h.quantity += qty;
  h.totalCost = newTotal;
  h.avgPrice = h.quantity > 0 ? newTotal / h.quantity : 0;
  appData.transactions.push({ type: 'buy', item, qty, price, ts: Date.now() });
  saveData(appData);
}

function addSale(item, qty, price) {
  if (!appData.holdings[item] || appData.holdings[item].quantity < qty) return false;
  const h = appData.holdings[item];
  h.quantity -= qty;
  if (h.quantity === 0) delete appData.holdings[item];
  appData.transactions.push({ type: 'sell', item, qty, price, ts: Date.now() });
  saveData(appData);
  return true;
}

function getHoldings() { return appData.holdings; }
function getTransactions() { return appData.transactions; }
function getWatchlist() { return appData.watchlist; }
function addToWatchlist(item) {
  if (!appData.watchlist.includes(item)) appData.watchlist.push(item);
  saveData(appData);
}
function removeFromWatchlist(item) {
  appData.watchlist = appData.watchlist.filter(i => i !== item);
  saveData(appData);
}
function getJournal() { return appData.journal; }
function addJournal(text) {
  appData.journal.push({ text, ts: Date.now() });
  saveData(appData);
}
function getPlans() { return appData.plans; }
function addPlan(plan) {
  appData.plans.push({ ...plan, id: Date.now(), created: Date.now() });
  saveData(appData);
}
function getAlerts() { return appData.alerts || []; }
function addAlert(alert) {
  if (!appData.alerts) appData.alerts = [];
  const key = alert.key || alert.message;
  const existing = appData.alerts.find(a => a.key === key && (Date.now() - a.ts) < 12 * 3600000);
  if (existing) return;
  appData.alerts.unshift({ ...alert, key, ts: Date.now(), read: false });
  if (appData.alerts.length > 50) appData.alerts = appData.alerts.slice(0, 50);
  saveData(appData);
}
function markAlertsRead() {
  (appData.alerts || []).forEach(a => a.read = true);
  saveData(appData);
}
function clearAlerts() {
  appData.alerts = [];
  saveData(appData);
}
function exportData() { return JSON.stringify(appData, null, 2); }
function importData(json) {
  try {
    appData = JSON.parse(json);
    saveData(appData);
    return true;
  } catch { return false; }
}
