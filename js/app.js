// app.js - Main application logic (complete)
let marketItems = [];
let currentView = 'dashboard';
let isLoading = false;
let lastSnapshot = null;

async function init() {
  updateStatus('Loading market data...');
  showRetry(false);
  try {
    const ah = await getAHItems();
    lastSnapshot = {
      at: ah.snapshot?.at || Date.now(),
      pages: ah.snapshot?.pages || 0,
      complete: !!ah.snapshot?.complete,
      itemCount: (ah.items || []).length
    };
    marketItems = (ah.items || []).filter(i => i.lowest_unit_price > 0);
    marketItems.sort((a, b) => (b.lowest_unit_price * (b.total_count || 0)) - (a.lowest_unit_price * (a.total_count || 0)));
    const complete = lastSnapshot.complete ? 'Complete' : 'Partial sweep';
    updateStatus(`${marketItems.length} items · ${lastSnapshot.pages} pages · ${complete}`);
    renderDashboard();
    renderBalance();
  } catch (e) {
    console.error(e);
    updateStatus('Failed to load data');
    showRetry(true);
    document.getElementById('dashboard-stats').innerHTML = `<div class="error-msg">Could not load market data. ${e.message || ''} <button onclick="init()">Retry</button></div>`;
  }
  setupNavigation();
  setupMobileMenu();
  setupSearch();
  setupControls();
  setupAI();
  if (location.hash) showView(location.hash.slice(1));
}

function updateStatus(msg) {
  const el = document.getElementById('data-status');
  if (el) el.textContent = msg;
}
function showRetry(show) {
  const btn = document.getElementById('retry-btn');
  if (btn) btn.style.display = show ? 'block' : 'none';
}

function setupNavigation() {
  document.querySelectorAll('.nav-links a').forEach(a => {
    a.addEventListener('click', e => {
      e.preventDefault();
      const view = a.dataset.view;
      showView(view);
      closeMobileMenu();
    });
  });
  document.getElementById('retry-btn')?.addEventListener('click', init);
}

function showView(view) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-links a').forEach(a => a.classList.remove('active'));
  const target = document.getElementById(`view-${view}`) || document.getElementById('view-dashboard');
  if (target) target.classList.add('active');
  document.querySelector(`[data-view="${view}"]`)?.classList.add('active');
  currentView = view;
  history.replaceState(null, '', `#${view}`);

  if (view === 'market') renderMarket();
  if (view === 'portfolio') renderPortfolio();
  if (view === 'planner') renderPlanner();
  if (view === 'watchlist') renderWatchlist();
  if (view === 'journal') renderJournal();
  if (view === 'ai') renderAISuggestions();
  if (view === 'compare') renderCompare();
  if (view === 'alerts') renderAlerts();
}

function setupMobileMenu() {
  const hamburger = document.getElementById('hamburger');
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('overlay');
  hamburger?.addEventListener('click', () => {
    sidebar.classList.toggle('open');
    overlay.classList.toggle('active');
  });
  overlay?.addEventListener('click', closeMobileMenu);
}
function closeMobileMenu() {
  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('overlay')?.classList.remove('active');
}

function setupSearch() {
  const input = document.getElementById('global-search');
  const results = document.getElementById('search-results');
  input?.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    if (q.length < 2) { results.style.display = 'none'; return; }
    const matches = marketItems.filter(i => i.item.includes(q) || formatItemName(i.item).toLowerCase().includes(q)).slice(0, 8);
    let html = matches.map(i => `<div data-item="${i.item}">${formatItemName(i.item)} — ${formatPrice(i.lowest_unit_price)} (sweep)</div>`).join('');
    if (!matches.find(i => i.item === q) && /^[a-z0-9_]+$/.test(q)) {
      html += `<div data-item="${q}" style="border-top:1px solid var(--border);font-style:italic">Search real price for "${q}" (not in sweep)</div>`;
    }
    if (!html) { results.style.display = 'none'; return; }
    results.innerHTML = html;
    results.style.display = 'block';
  });
  results?.addEventListener('click', e => {
    const item = e.target.dataset.item || e.target.closest('[data-item]')?.dataset.item;
    if (item) { showItem(item); input.value = ''; results.style.display = 'none'; }
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('.search-bar')) results.style.display = 'none';
  });
}

function renderDashboard() {
  const coverage = lastSnapshot || { pages: '?', complete: false, itemCount: marketItems.length };
  const localObs = loadLocalObservations();
  const holdings = getHoldings();
  const watchlist = getWatchlist();

  marketItems.slice(0, 50).forEach(i => recordObservation(i.item, i.lowest_unit_price, i.listings, 'sweep'));

  const candidates = [];
  for (const item of Object.keys(localObs)) {
    if (localObs[item].length < 2) continue;
    const m = marketItems.find(i => i.item === item);
    if (!m) continue;
    const changes = computeChanges(localObs[item], m.lowest_unit_price);
    const opp = analyzeOpportunity(item, m.lowest_unit_price, changes, m.listings, m.total_count);
    if (opp.recommendation === 'BUY CANDIDATE' || opp.recommendation === 'STRONG BUY CANDIDATE' || opp.recommendation === 'WATCH') {
      candidates.push({ item, price: m.lowest_unit_price, opp, changes });
    }
  }
  candidates.sort((a, b) => (b.opp.scores.undervalue || 0) - (a.opp.scores.undervalue || 0));

  const portfolioAlerts = [];
  for (const [item, h] of Object.entries(holdings)) {
    const m = marketItems.find(i => i.item === item);
    const current = m ? m.lowest_unit_price : null;
    const analysis = analyzeHolding(item, h, current, null);
    if (analysis.alert) {
      portfolioAlerts.push(analysis);
      addAlert({ key: `hold-${item}-${Math.round(analysis.pct)}`, message: analysis.alert, item, type: 'portfolio' });
    }
  }

  document.getElementById('dashboard-stats').innerHTML = `
    <div class="stat-card"><h3>Opportunities</h3><div class="value">${candidates.length}</div></div>
    <div class="stat-card"><h3>Portfolio Alerts</h3><div class="value">${portfolioAlerts.length}</div></div>
    <div class="stat-card"><h3>Watchlist</h3><div class="value">${watchlist.length}</div></div>
    <div class="stat-card"><h3>Sweep Items</h3><div class="value">${marketItems.length}</div></div>
  `;

  const oppPanel = document.getElementById('opportunities');
  if (oppPanel) {
    oppPanel.innerHTML = '<h3>Potential Opportunities</h3>' +
      (candidates.length ? candidates.slice(0, 6).map(c =>
        `<div style="padding:6px 0;border-bottom:1px solid var(--border);cursor:pointer" onclick="showItem('${c.item}')">
          <strong>${formatItemName(c.item)}</strong> · ${formatPrice(c.price)}<br>
          <span style="font-size:0.85rem;color:var(--text-muted)">${c.opp.recommendation} · ${c.opp.reasons[0] || ''}</span>
        </div>`
      ).join('') : '<p style="color:var(--text-muted);font-size:0.9rem">No opportunities detected yet. History builds as you use the site and as scheduled snapshots accumulate.</p>');
  }

  const paPanel = document.getElementById('portfolio-alerts');
  if (paPanel) {
    paPanel.innerHTML = '<h3>Portfolio Alerts</h3>' +
      (portfolioAlerts.length ? portfolioAlerts.map(a =>
        `<div style="padding:6px 0;border-bottom:1px solid var(--border);cursor:pointer" onclick="showItem('${a.item}')">
          <strong>${formatItemName(a.item)}</strong> · ${a.alert}<br>
          <span style="font-size:0.85rem">${a.recommendation}: ${a.reasons[0] || ''}</span>
        </div>`
      ).join('') : '<p style="color:var(--text-muted);font-size:0.9rem">No portfolio alerts. Record purchases to start monitoring.</p>');
  }

  const covPanel = document.getElementById('coverage');
  if (covPanel) {
    covPanel.innerHTML = `<h3>Data Coverage</h3>
      <p style="font-size:0.9rem;color:var(--text-muted)">
        Overview sweep: <strong>${coverage.pages || '?'} pages</strong> · <strong>${coverage.itemCount} items</strong> · Complete: <strong>${coverage.complete ? 'Yes' : 'No'}</strong><br>
        Local observations: ${Object.keys(localObs).length} items.<br>
        Scheduled snapshots collect priority items every 6 hours.
      </p>
      <p style="font-size:0.85rem;color:var(--warning);margin-top:6px">Overview is a cheapest-first partial sweep. Expensive-only items need a dedicated search. Historical averages require accumulated observations — they are never invented.</p>`;
  }
}

function renderAlerts() {
  const alerts = getAlerts();
  const el = document.getElementById('alerts-list');
  if (!el) return;
  if (!alerts.length) {
    el.innerHTML = '<p style="color:var(--text-muted)">No alerts yet. Alerts appear when portfolio holdings move significantly or opportunities are detected.</p>';
    return;
  }
  el.innerHTML = alerts.map(a => `
    <div class="panel" style="margin-bottom:8px;${a.read ? 'opacity:0.7' : ''}">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <div>
          <strong>${a.type === 'portfolio' ? 'Portfolio' : 'Market'}</strong> · ${new Date(a.ts).toLocaleString()}<br>
          <span>${a.message}</span>
        </div>
        ${a.item ? `<button onclick="showItem('${a.item}')">View</button>` : ''}
      </div>
    </div>
  `).join('') + `<div style="margin-top:12px"><button onclick="markAlertsRead(); renderAlerts();">Mark all read</button> <button class="danger" onclick="clearAlerts(); renderAlerts();">Clear</button></div>`;
}

function renderMarket() {
  const sortBy = document.getElementById('sort-by')?.value || 'price';
  const minPrice = Number(document.getElementById('price-bracket')?.value || 0);
  const filter = (document.getElementById('market-search')?.value || '').toLowerCase();

  let list = [...marketItems];
  if (minPrice > 0) list = list.filter(i => i.lowest_unit_price >= minPrice);
  if (filter) list = list.filter(i => i.item.includes(filter) || formatItemName(i.item).toLowerCase().includes(filter));

  if (sortBy === 'price') list.sort((a, b) => b.lowest_unit_price - a.lowest_unit_price);
  else if (sortBy === 'listings') list.sort((a, b) => b.listings - a.listings);
  else list.sort((a, b) => (b.lowest_unit_price * (b.total_count || 0)) - (a.lowest_unit_price * (a.total_count || 0)));

  const top100 = list.slice(0, 100);

  const hvSection = document.getElementById('high-value-section');
  if (hvSection) {
    const coverage = lastSnapshot || {};
    hvSection.style.display = 'block';
    hvSection.innerHTML = `<h3>Data Coverage</h3>
      <p style="font-size:0.9rem;color:var(--text-muted);margin:6px 0">
        Partial cheapest-first sweep: <strong>${coverage.pages || '?'} pages</strong> · <strong>${coverage.itemCount || marketItems.length} unique items</strong> · Complete: <strong>${coverage.complete ? 'Yes' : 'No'}</strong>
      </p>
      <p style="font-size:0.85rem;color:var(--warning)">Expensive-only items are missing from this list. Open any item's research page or search its ID for the real lowest asking price.</p>`;
  }

  if (!top100.length) {
    document.getElementById('market-table').innerHTML = '<p style="padding:16px;color:var(--text-muted)">No items match the current filters.</p>';
    return;
  }

  document.getElementById('market-table').innerHTML = `
    <table>
      <thead><tr><th>Item</th><th>Lowest Price</th><th>Listings</th><th>Total</th><th>Est. Value</th></tr></thead>
      <tbody>
        ${top100.map(i => `<tr onclick="showItem('${i.item}')">
          <td>${formatItemName(i.item)}</td>
          <td>${formatPrice(i.lowest_unit_price)}</td>
          <td>${i.listings}</td>
          <td>${i.total_count || 0}</td>
          <td>${formatPrice(i.lowest_unit_price * (i.total_count || 0))}</td>
        </tr>`).join('')}
      </tbody>
    </table>`;
}
document.getElementById('sort-by')?.addEventListener('change', renderMarket);
document.getElementById('price-bracket')?.addEventListener('change', renderMarket);
document.getElementById('market-search')?.addEventListener('input', renderMarket);

async function showItem(id) {
  showView('item');
  const details = document.getElementById('item-details');
  details.innerHTML = '<p>Loading real search price...</p>';
  try {
    const overview = marketItems.find(i => i.item === id) || {};
    const searchData = await getItemListings(id).catch(() => null);
    const hist = await getHistory(id, 'ah', 24).catch(() => ({ points: [] }));

    let realLowest = null;
    let searchSource = 'unavailable';
    let searchComplete = false;
    let listingCount = overview.listings || 0;

    if (searchData && searchData.listings && searchData.listings.length) {
      realLowest = searchData.listings[0].unit_price;
      searchSource = searchData.snapshot?.source || 'search';
      searchComplete = !!searchData.snapshot?.complete;
      listingCount = searchData.listings.length;
      recordObservation(id, realLowest, listingCount, 'search');
    } else if (overview.lowest_unit_price) {
      realLowest = overview.lowest_unit_price;
      searchSource = 'sweep-only';
      recordObservation(id, realLowest, overview.listings, 'sweep');
    }

    const localPts = loadLocalObservations()[id] || [];
    const changes = computeChanges(localPts, realLowest);
    const analysis = analyzeOpportunity(id, realLowest, changes, listingCount, overview.total_count);
    const inWatch = getWatchlist().includes(id);

    details.innerHTML = `
      <h1>${formatItemName(id)}</h1>
      <p style="color:var(--text-muted);margin-bottom:12px">ID: ${id} · Source: <strong>${searchSource}</strong> ${searchComplete ? '(complete search)' : ''}</p>
      <div class="stats-grid">
        <div class="stat-card"><h3>Lowest Asking Price</h3><div class="value">${realLowest != null ? formatPrice(realLowest) : 'N/A'}</div></div>
        <div class="stat-card"><h3>Listings</h3><div class="value">${listingCount}</div></div>
        <div class="stat-card"><h3>Observations</h3><div class="value">${changes.points || 0}</div></div>
        <div class="stat-card"><h3>Confidence</h3><div class="value">${analysis.confidence || 'low'}</div></div>
      </div>
      <div class="panel" style="margin:12px 0">
        <h3>Recommendation: ${analysis.recommendation}</h3>
        <ul style="margin:8px 0 0 18px;color:var(--text-muted)">${analysis.reasons.map(r => `<li>${r}</li>`).join('') || '<li>Insufficient data for a recommendation.</li>'}</ul>
        ${analysis.risks && analysis.risks.length ? '<p style="margin-top:8px;color:var(--warning)"><strong>Risks:</strong> ' + analysis.risks.join(' ') + '</p>' : ''}
      </div>
      <canvas id="item-chart" style="width:100%;max-width:700px;height:180px;background:var(--panel);border-radius:8px;margin:12px 0"></canvas>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
        <button onclick="toggleWatch('${id}')">${inWatch ? 'Remove from Watchlist' : 'Add to Watchlist'}</button>
        <button onclick="showView('planner')">Plan Investment</button>
      </div>
      <p style="font-size:0.8rem;color:var(--text-muted);margin-top:12px">
        Real lowest price comes from a dedicated item search. Overview prices come from a cheapest-first partial sweep. Chart uses available historical observations only. Missing windows are not filled with invented data.
      </p>
    `;
    setTimeout(() => {
      const canvas = document.getElementById('item-chart');
      if (canvas && hist.points) drawLineChart(canvas, hist.points, 'Historical Snapshot Price');
    }, 50);
  } catch (e) {
    details.innerHTML = `<div class="error-msg">Failed to load item. ${e.message}</div>`;
  }
}
function toggleWatch(id) {
  if (getWatchlist().includes(id)) removeFromWatchlist(id);
  else addToWatchlist(id);
  showItem(id);
}

function renderPortfolio() {
  const holdings = getHoldings();
  const { total, unrealized } = calculatePortfolioValue(holdings, marketItems);
  document.getElementById('portfolio-summary').innerHTML = `
    <div class="stat-card"><h3>Portfolio Value</h3><div class="value">${formatPrice(total)}</div></div>
    <div class="stat-card"><h3>Unrealized P/L</h3><div class="value" style="color:${unrealized >= 0 ? 'var(--success)' : 'var(--danger)'}">${formatPrice(unrealized)}</div></div>
    <div class="stat-card"><h3>Balance</h3><div class="value">${formatPrice(appData.balance)}</div></div>
  `;
  const grid = document.getElementById('collection-grid');
  const entries = Object.entries(holdings);
  grid.innerHTML = entries.length ? entries.map(([item, h]) => {
    const m = marketItems.find(i => i.item === item);
    const curr = m ? m.lowest_unit_price : h.avgPrice;
    const pl = (curr - h.avgPrice) * h.quantity;
    const pct = h.avgPrice > 0 ? ((curr - h.avgPrice) / h.avgPrice) * 100 : 0;
    return `<div class="collection-tile" onclick="showItem('${item}')">
      <strong>${formatItemName(item)}</strong>
      <div>Qty: ${h.quantity}</div>
      <div>Avg: ${formatPrice(h.avgPrice)}</div>
      <div>Now: ${formatPrice(curr)}</div>
      <div style="color:${pl >= 0 ? 'var(--success)' : 'var(--danger)'};font-weight:600">${formatPrice(pl)} (${pct.toFixed(0)}%)</div>
    </div>`;
  }).join('') : '<p style="color:var(--text-muted)">No holdings yet. Record a purchase.</p>';

  const txs = getTransactions().slice(-15).reverse();
  document.getElementById('transaction-history').innerHTML = txs.length ? 
    '<h3 style="margin:16px 0 8px">Recent Transactions</h3>' + txs.map(t =>
      `<div style="padding:6px 0;border-bottom:1px solid var(--border);font-size:0.9rem">
        ${new Date(t.ts).toLocaleString()} · ${t.type.toUpperCase()} ${t.qty} ${formatItemName(t.item)} @ ${formatPrice(t.price)}
      </div>`
    ).join('') : '';
}
function renderBalance() {
  const bal = formatPrice(appData.balance);
  document.getElementById('balance-display').textContent = `Balance: ${bal}`;
  const mb = document.getElementById('mobile-balance');
  if (mb) mb.textContent = bal;
}

function renderPlanner() {
  const items = marketItems.slice(0, 60);
  document.getElementById('planner-form').innerHTML = `
    <h3>New Plan</h3>
    <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">
      <select id="plan-item" style="flex:1;min-width:160px">${items.map(i => `<option value="${i.item}">${formatItemName(i.item)}</option>`).join('')}</select>
      <select id="plan-days"><option value="1">1 day</option><option value="3">3 days</option><option value="7" selected>7 days</option><option value="14">14 days</option></select>
      <input type="number" id="plan-target" placeholder="Target price ($)" style="width:140px">
      <textarea id="plan-reason" placeholder="Your reasoning" style="flex:1;min-width:200px;min-height:60px"></textarea>
      <button onclick="createPlan()">Create Plan</button>
    </div>
  `;
  const plans = getPlans();
  document.getElementById('active-plans').innerHTML = plans.length ? plans.map(p => {
    const end = p.created + p.days * 86400000;
    const leftMs = Math.max(0, end - Date.now());
    const daysLeft = Math.ceil(leftMs / 86400000);
    const item = marketItems.find(i => i.item === p.item);
    const current = item ? item.lowest_unit_price : null;
    return `<div class="panel" style="margin-top:12px">
      <strong>${formatItemName(p.item)}</strong> · Target ${formatPrice(p.target)} · ${daysLeft}d left
      <div style="color:var(--text-muted);font-size:0.9rem;margin:4px 0">${p.reason || ''}</div>
      ${current ? `<div>Current: ${formatPrice(current)} ${current <= p.target ? '✅ Target reached' : ''}</div>` : ''}
      <button class="danger" style="margin-top:8px" onclick="deletePlan(${p.id})">Delete</button>
    </div>`;
  }).join('') : '<p style="color:var(--text-muted);margin-top:12px">No active plans.</p>';
}
function createPlan() {
  const item = document.getElementById('plan-item')?.value;
  const days = Number(document.getElementById('plan-days')?.value || 7);
  const target = Number(document.getElementById('plan-target')?.value);
  const reason = document.getElementById('plan-reason')?.value || '';
  if (!item || !target) return alert('Select item and set target price');
  addPlan({ item, days, target, reason });
  renderPlanner();
}
function deletePlan(id) {
  appData.plans = appData.plans.filter(p => p.id !== id);
  saveData(appData);
  renderPlanner();
}

function renderWatchlist() {
  const wl = getWatchlist();
  document.getElementById('watchlist-items').innerHTML = wl.length ? wl.map(item => {
    const m = marketItems.find(i => i.item === item);
    return `<div class="panel" style="margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
      <div><strong>${formatItemName(item)}</strong><br><span style="color:var(--text-muted)">${m ? formatPrice(m.lowest_unit_price) + ' · ' + m.listings + ' listings' : 'No data'}</span></div>
      <div>
        <button onclick="showItem('${item}')">View</button>
        <button class="danger" onclick="removeFromWatchlist('${item}'); renderWatchlist();">Remove</button>
      </div>
    </div>`;
  }).join('') : '<p style="color:var(--text-muted)">Watchlist is empty. Add items from their research pages.</p>';
}

function renderJournal() {
  const entries = getJournal().slice().reverse();
  document.getElementById('journal-entries').innerHTML = entries.length ? entries.map((j, idx) => {
    const realIndex = getJournal().length - 1 - idx;
    return `
    <div class="panel" style="margin-bottom:8px">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <small style="color:var(--text-muted)">${new Date(j.ts).toLocaleString()}</small>
        <button class="danger" style="padding:4px 8px;font-size:0.8rem" onclick="deleteJournal(${realIndex})">Delete</button>
      </div>
      <div style="margin-top:6px">${j.text.replace(/\n/g, '<br>')}</div>
    </div>`;
  }).join('') : '<p style="color:var(--text-muted)">No notes yet.</p>';
}
function deleteJournal(realIndex) {
  if (realIndex >= 0 && realIndex < appData.journal.length) {
    appData.journal.splice(realIndex, 1);
    saveData(appData);
    renderJournal();
  }
}

function setupAI() {
  document.getElementById('ai-send')?.addEventListener('click', sendAI);
  document.getElementById('ai-query')?.addEventListener('keydown', e => { if (e.key === 'Enter') sendAI(); });
}
function sendAI() {
  const input = document.getElementById('ai-query');
  const q = input?.value.trim();
  if (!q) return;
  const chat = document.getElementById('ai-chat');
  chat.innerHTML += `<div class="ai-message ai-user">${escapeHtml(q)}</div>`;
  const context = { topItem: marketItems[0] ? formatItemName(marketItems[0].item) : null };
  const reply = getAIResponse(q, context);
  chat.innerHTML += `<div class="ai-message ai-bot">${escapeHtml(reply)}</div>`;
  chat.scrollTop = chat.scrollHeight;
  input.value = '';
}
function renderAISuggestions() {
  document.getElementById('suggested-questions').innerHTML = suggested.map(s =>
    `<button onclick="document.getElementById('ai-query').value='${s.replace(/'/g, "\\'")}'; sendAI();">${s}</button>`
  ).join('');
}

function renderCompare() {
  const opts = marketItems.slice(0, 40).map(i => `<option value="${i.item}">${formatItemName(i.item)}</option>`).join('');
  document.getElementById('compare-selectors').innerHTML = `
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <select id="cmp1" style="flex:1;min-width:140px">${opts}</select>
      <select id="cmp2" style="flex:1;min-width:140px">${opts}</select>
      <button onclick="doCompare()">Compare</button>
    </div>
  `;
}
function doCompare() {
  const a = marketItems.find(i => i.item === document.getElementById('cmp1')?.value);
  const b = marketItems.find(i => i.item === document.getElementById('cmp2')?.value);
  if (!a || !b) return;
  document.getElementById('compare-results').innerHTML = `
    <div class="panels" style="margin-top:12px">
      <div class="panel"><h3>${formatItemName(a.item)}</h3>Price: ${formatPrice(a.lowest_unit_price)}<br>Listings: ${a.listings}<br>Total: ${a.total_count || 0}</div>
      <div class="panel"><h3>${formatItemName(b.item)}</h3>Price: ${formatPrice(b.lowest_unit_price)}<br>Listings: ${b.listings}<br>Total: ${b.total_count || 0}</div>
    </div>`;
}

function setupControls() {
  document.getElementById('set-balance')?.addEventListener('click', () => {
    const v = prompt('Set your Donut SMP balance ($):');
    if (v !== null) { updateBalance(v); renderBalance(); if (currentView === 'portfolio') renderPortfolio(); }
  });
  document.getElementById('add-purchase')?.addEventListener('click', () => {
    const item = prompt('Item ID (e.g. netherite_ingot):');
    const qty = prompt('Quantity:');
    const price = prompt('Purchase price per item ($):');
    if (item && qty && price) { addPurchase(item.trim(), qty, price); renderPortfolio(); renderBalance(); }
  });
  document.getElementById('add-sale')?.addEventListener('click', () => {
    const item = prompt('Item ID to sell:');
    const qty = prompt('Quantity:');
    const price = prompt('Sale price per item ($):');
    if (item && qty && price) {
      if (addSale(item.trim(), qty, price)) { renderPortfolio(); renderBalance(); }
      else alert('Not enough quantity in holdings');
    }
  });
  document.getElementById('export-data')?.addEventListener('click', () => {
    const blob = new Blob([exportData()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'donut-investing-backup.json';
    a.click();
  });
  document.getElementById('import-data')?.addEventListener('click', () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = e => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (importData(reader.result)) { alert('Imported successfully'); location.reload(); }
        else alert('Invalid backup file');
      };
      reader.readAsText(file);
    };
    input.click();
  });
  document.getElementById('save-journal')?.addEventListener('click', () => {
    const text = document.getElementById('journal-input')?.value.trim();
    if (text) {
      addJournal(text);
      document.getElementById('journal-input').value = '';
      renderJournal();
    }
  });
}

function escapeHtml(str) {
  return str.replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
}

window.showItem = showItem;
window.createPlan = createPlan;
window.doCompare = doCompare;
window.toggleWatch = toggleWatch;
window.deletePlan = deletePlan;
window.deleteJournal = deleteJournal;
window.sendAI = sendAI;
window.renderAlerts = renderAlerts;
window.markAlertsRead = markAlertsRead;
window.clearAlerts = clearAlerts;
window.init = init;

document.addEventListener('DOMContentLoaded', init);
if (document.readyState !== 'loading') init();
