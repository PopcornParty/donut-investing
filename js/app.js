// app.js - Main application logic
let marketItems = [];
let expensiveItems = [];
let currentView = 'dashboard';
let isLoading = false;
let lastSnapshot = null;
let uiReady = false;

function init() {
  if (uiReady) return;
  uiReady = true;

  setupNavigation();
  setupMobileMenu();
  setupSearch();
  setupControls();
  setupAI();
  setupMarketControls();

  if (location.hash) showView(location.hash.slice(1));

  loadMarketData();
}

async function loadMarketData(force = false) {
  if (isLoading) return;
  isLoading = true;
  updateStatus(force ? 'Refreshing...' : 'Loading market data...');
  showRetry(false);
  try {
    const ah = await getAHItems(force);
    lastSnapshot = {
      at: ah.snapshot?.at || Date.now(),
      pages: ah.snapshot?.pages || 0,
      complete: !!ah.snapshot?.complete,
      itemCount: (ah.items || []).length
    };
    marketItems = (ah.items || []).filter(i => i.lowest_unit_price > 0);
    marketItems.sort((a, b) => (b.lowest_unit_price * (b.total_count || 0)) - (a.lowest_unit_price * (a.total_count || 0)));

    updateStatus('Fetching expensive item prices...');
    expensiveItems = [];
    for (const id of PRIORITY_ITEMS) {
      const real = await getRealPrice(id, force);
      if (real && real.unit_price) {
        expensiveItems.push({
          item: id,
          lowest_unit_price: real.unit_price,
          total_price: real.total_price,
          listings: real.listings,
          total_count: real.count || 1,
          source: real.source,
          at: real.at
        });
        recordObservation(id, real.unit_price, real.listings, 'search');
      }
      await new Promise(r => setTimeout(r, 100));
    }
    expensiveItems.sort((a, b) => b.lowest_unit_price - a.lowest_unit_price);

    const complete = lastSnapshot.complete ? 'Complete' : 'Partial sweep';
    updateStatus(`${expensiveItems.length} expensive · ${marketItems.length} sweep · ${complete}`);
    renderDashboard();
    renderBalance();
    if (currentView === 'market') renderMarket();
    if (currentView === 'portfolio') renderPortfolio();
    if (currentView === 'investments') renderInvestments();
  } catch (e) {
    console.error(e);
    updateStatus('Failed to load data');
    showRetry(true);
    const stats = document.getElementById('dashboard-stats');
    if (stats) stats.innerHTML = `<div class="error-msg">Could not load market data. ${e.message || ''} <button onclick="loadMarketData()">Retry</button></div>`;
  } finally {
    isLoading = false;
  }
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
  document.getElementById('retry-btn')?.addEventListener('click', loadMarketData);
  document.getElementById('refresh-btn')?.addEventListener('click', () => loadMarketData(true));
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
  if (view === 'investments') renderInvestments();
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
    const matches = [...expensiveItems, ...marketItems].filter(i => i.item.includes(q) || formatItemName(i.item).toLowerCase().includes(q)).slice(0, 8);
    let html = matches.map(i => `<div data-item="${i.item}">${formatItemName(i.item)} — ${formatPrice(i.lowest_unit_price)} ${expensiveItems.find(e => e.item === i.item) ? '(real)' : '(sweep)'}</div>`).join('');
    if (!matches.find(i => i.item === q) && /^[a-z0-9_]+$/.test(q)) {
      html += `<div data-item="${q}" style="border-top:1px solid var(--border);font-style:italic">Search real price for "${q}"</div>`;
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

function setupMarketControls() {
  document.getElementById('sort-by')?.addEventListener('change', renderMarket);
  document.getElementById('price-bracket')?.addEventListener('change', renderMarket);
  document.getElementById('market-search')?.addEventListener('input', renderMarket);
}

function renderDashboard() {
  const coverage = lastSnapshot || { pages: '?', complete: false, itemCount: marketItems.length };
  const localObs = loadLocalObservations();
  const holdings = getHoldings();
  const watchlist = getWatchlist();

  const candidates = [];
  for (const ei of expensiveItems) {
    const pts = localObs[ei.item] || [];
    if (pts.length < 2) continue;
    const changes = computeChanges(pts, ei.lowest_unit_price);
    const opp = analyzeOpportunity(ei.item, ei.lowest_unit_price, changes, ei.listings, ei.total_count);
    if (opp.recommendation === 'BUY CANDIDATE' || opp.recommendation === 'STRONG BUY CANDIDATE' || opp.recommendation === 'WATCH') {
      candidates.push({ item: ei.item, price: ei.lowest_unit_price, opp, changes });
    }
  }
  candidates.sort((a, b) => (b.opp.scores.undervalue || 0) - (a.opp.scores.undervalue || 0));

  const portfolioAlerts = [];
  for (const [item, h] of Object.entries(holdings)) {
    const ei = expensiveItems.find(i => i.item === item) || marketItems.find(i => i.item === item);
    const current = ei ? ei.lowest_unit_price : null;
    const analysis = analyzeHolding(item, h, current, null);
    if (analysis.alert) {
      portfolioAlerts.push(analysis);
      addAlert({ key: `hold-${item}-${Math.round(analysis.pct)}`, message: analysis.alert, item, type: 'portfolio' });
    }
  }

  const stats = document.getElementById('dashboard-stats');
  if (stats) stats.innerHTML = `
    <div class="stat-card"><h3>Expensive Tracked</h3><div class="value">${expensiveItems.length}</div></div>
    <div class="stat-card"><h3>Opportunities</h3><div class="value">${candidates.length}</div></div>
    <div class="stat-card"><h3>Portfolio Alerts</h3><div class="value">${portfolioAlerts.length}</div></div>
    <div class="stat-card"><h3>Watchlist</h3><div class="value">${watchlist.length}</div></div>
  `;

  const oppPanel = document.getElementById('opportunities');
  if (oppPanel) {
    const topExp = expensiveItems.slice(0, 6);
    oppPanel.innerHTML = '<h3>Expensive Items (Real Prices)</h3>' +
      (topExp.length ? topExp.map(e =>
        `<div style="padding:6px 0;border-bottom:1px solid var(--border);cursor:pointer" onclick="showItem('${e.item}')">
          <strong>${formatItemName(e.item)}</strong> · ${formatPrice(e.lowest_unit_price)}<br>
          <span style="font-size:0.85rem;color:var(--text-muted)">${e.listings} listings · ${e.source}</span>
        </div>`
      ).join('') : '<p style="color:var(--text-muted)">Loading expensive item prices...</p>') +
      (candidates.length ? '<h3 style="margin-top:12px">Potential Opportunities</h3>' + candidates.slice(0, 4).map(c =>
        `<div style="padding:4px 0;cursor:pointer" onclick="showItem('${c.item}')"><strong>${formatItemName(c.item)}</strong> · ${c.opp.recommendation}</div>`
      ).join('') : '');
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
        Expensive items via dedicated search: <strong>${expensiveItems.length}</strong><br>
        Overview sweep (cheap items only): <strong>${coverage.itemCount}</strong> items · ${coverage.pages || '?'} pages · Complete: ${coverage.complete ? 'Yes' : 'No'}<br>
        Local observations: ${Object.keys(localObs).length} items.
      </p>
      <p style="font-size:0.85rem;color:var(--warning);margin-top:6px">Expensive item prices come from dedicated searches, not the incomplete cheapest-first overview. Historical averages require accumulated observations.</p>`;
  }
}

function renderInvestments() {
  const localObs = loadLocalObservations();
  const ranked = rankInvestments(expensiveItems, localObs);
  const best = getBestOpportunity(ranked);
  const recoveries = getRecoveries(ranked);
  const drops = getDrops(ranked);
  const highRisk = getHighRisk(ranked);

  const summary = document.getElementById('invest-summary');
  if (summary) {
    summary.innerHTML = `
      <div class="stat-card"><h3>Tracked</h3><div class="value">${expensiveItems.length}</div></div>
      <div class="stat-card"><h3>With History</h3><div class="value">${ranked.filter(r => r.changes && r.changes.points >= 3).length}</div></div>
      <div class="stat-card"><h3>Buy Candidates</h3><div class="value">${ranked.filter(r => r.analysis.recommendation.includes('BUY')).length}</div></div>
      <div class="stat-card"><h3>High Risk</h3><div class="value">${highRisk.length}</div></div>
    `;
  }

  const bestEl = document.getElementById('invest-best');
  if (bestEl) {
    if (best) {
      const pct = best.changes && best.changes.avg ? (((best.price - best.changes.avg) / best.changes.avg) * 100).toFixed(0) : null;
      bestEl.innerHTML = `<h3>Best Opportunity</h3>
        <div style="cursor:pointer" onclick="showItem('${best.item}')">
          <strong>${formatItemName(best.item)}</strong> · ${formatPrice(best.price)}<br>
          <span style="color:var(--accent)">${best.analysis.recommendation}</span> · Confidence: ${best.analysis.confidence}<br>
          <span style="font-size:0.85rem;color:var(--text-muted)">${best.analysis.reasons[0] || 'Limited evidence.'}</span>
          ${pct != null ? `<br><span style="font-size:0.85rem">${pct}% vs recorded average</span>` : '<br><span style="font-size:0.85rem;color:var(--warning)">Insufficient history for average comparison</span>'}
        </div>`;
    } else {
      bestEl.innerHTML = '<h3>Best Opportunity</h3><p style="color:var(--text-muted)">No candidates yet. History builds as you use the site and snapshots accumulate.</p>';
    }
  }

  const recEl = document.getElementById('invest-recoveries');
  if (recEl) {
    recEl.innerHTML = '<h3>Potential Recoveries</h3>' +
      (recoveries.length ? recoveries.map(r => `<div style="padding:4px 0;cursor:pointer" onclick="showItem('${r.item}')">${formatItemName(r.item)} · near low</div>`).join('') : '<p style="color:var(--text-muted);font-size:0.9rem">None detected with current data.</p>');
  }

  const dropEl = document.getElementById('invest-drops');
  if (dropEl) {
    dropEl.innerHTML = '<h3>Recent Drops</h3>' +
      (drops.length ? drops.map(r => `<div style="padding:4px 0;cursor:pointer" onclick="showItem('${r.item}')">${formatItemName(r.item)} · ${r.changes.h24.pct.toFixed(0)}% (24h)</div>`).join('') : '<p style="color:var(--text-muted);font-size:0.9rem">No significant drops in available history.</p>');
  }

  const table = document.getElementById('invest-rankings');
  if (table) {
    if (!ranked.length) {
      table.innerHTML = '<p style="padding:16px;color:var(--text-muted)">No expensive items loaded. Data loads in the background or from cache.</p>';
    } else {
      table.innerHTML = `<table>
        <thead><tr><th>#</th><th>Item</th><th>Price</th><th>vs Avg</th><th>Listings</th><th>Rating</th><th>Confidence</th></tr></thead>
        <tbody>
          ${ranked.slice(0, 20).map((r, i) => {
            const pct = r.changes && r.changes.avg ? (((r.price - r.changes.avg) / r.changes.avg) * 100).toFixed(0) + '%' : '—';
            return `<tr onclick="showItem('${r.item}')">
              <td>${i + 1}</td>
              <td>${formatItemName(r.item)}</td>
              <td>${formatPrice(r.price)}</td>
              <td>${pct}</td>
              <td>${r.listings}</td>
              <td>${r.analysis.recommendation}</td>
              <td>${r.analysis.confidence}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>`;
    }
  }

  const chart = document.getElementById('invest-chart');
  const note = document.getElementById('invest-chart-note');
  if (chart && best) {
    const pts = localObs[best.item] || [];
    if (pts.length >= 2) {
      drawLineChart(chart, pts, formatItemName(best.item) + ' (local observations)');
      if (note) note.textContent = `${pts.length} local observations. API history is limited to ~24h and is not auto-fetched for every candidate.`;
    } else {
      chart.getContext('2d').clearRect(0, 0, chart.width || 600, chart.height || 200);
      if (note) note.textContent = 'Insufficient local observations for a chart. Open the item to collect more data over time.';
    }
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

  let list = [...expensiveItems];
  if (minPrice > 0) list = list.filter(i => i.lowest_unit_price >= minPrice);
  if (filter) list = list.filter(i => i.item.includes(filter) || formatItemName(i.item).toLowerCase().includes(filter));

  if (sortBy === 'price') list.sort((a, b) => b.lowest_unit_price - a.lowest_unit_price);
  else if (sortBy === 'listings') list.sort((a, b) => b.listings - a.listings);
  else list.sort((a, b) => (b.lowest_unit_price * (b.total_count || 0)) - (a.lowest_unit_price * (a.total_count || 0)));

  const hvSection = document.getElementById('high-value-section');
  if (hvSection) {
    hvSection.style.display = 'block';
    hvSection.innerHTML = `<h3>Expensive Items (Dedicated Search)</h3>
      <p style="font-size:0.85rem;color:var(--text-muted);margin:6px 0">Prices below come from individual item searches, not the incomplete overview sweep. ${expensiveItems.length} items loaded.</p>`;
  }

  const table = document.getElementById('market-table');
  if (!table) return;
  if (!list.length) {
    table.innerHTML = '<p style="padding:16px;color:var(--text-muted)">No expensive items match the current filters. Try searching any item ID in the top bar for a real-time lookup.</p>';
    return;
  }

  table.innerHTML = `
    <table>
      <thead><tr><th>Item</th><th>Lowest Unit Price</th><th>Listings</th><th>Source</th></tr></thead>
      <tbody>
        ${list.map(i => `<tr onclick="showItem('${i.item}')">
          <td>${formatItemName(i.item)}</td>
          <td>${formatPrice(i.lowest_unit_price)}</td>
          <td>${i.listings}</td>
          <td>${i.source || 'search'}</td>
        </tr>`).join('')}
      </tbody>
    </table>`;
}

async function showItem(id) {
  showView('item');
  const details = document.getElementById('item-details');
  if (!details) return;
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
  const summary = document.getElementById('portfolio-summary');
  if (summary) summary.innerHTML = `
    <div class="stat-card"><h3>Portfolio Value</h3><div class="value">${formatPrice(total)}</div></div>
    <div class="stat-card"><h3>Unrealized P/L</h3><div class="value" style="color:${unrealized >= 0 ? 'var(--success)' : 'var(--danger)'}">${formatPrice(unrealized)}</div></div>
    <div class="stat-card"><h3>Balance</h3><div class="value">${formatPrice(appData.balance)}</div></div>
  `;
  const grid = document.getElementById('collection-grid');
  if (!grid) return;
  const entries = Object.entries(holdings);
  grid.innerHTML = entries.length ? entries.map(([item, h]) => {
    const ei = expensiveItems.find(i => i.item === item) || marketItems.find(i => i.item === item);
    const curr = ei ? ei.lowest_unit_price : h.avgPrice;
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
  const txEl = document.getElementById('transaction-history');
  if (txEl) txEl.innerHTML = txs.length ?
    '<h3 style="margin:16px 0 8px">Recent Transactions</h3>' + txs.map(t =>
      `<div style="padding:6px 0;border-bottom:1px solid var(--border);font-size:0.9rem">
        ${new Date(t.ts).toLocaleString()} · ${t.type.toUpperCase()} ${t.qty} ${formatItemName(t.item)} @ ${formatPrice(t.price)}
      </div>`
    ).join('') : '';
}
function renderBalance() {
  const bal = formatPrice(appData.balance);
  const bd = document.getElementById('balance-display');
  if (bd) bd.textContent = `Balance: ${bal}`;
  const mb = document.getElementById('mobile-balance');
  if (mb) mb.textContent = bal;
}

function renderPlanner() {
  const items = [...expensiveItems, ...marketItems.slice(0, 40)];
  const form = document.getElementById('planner-form');
  if (form) form.innerHTML = `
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
  const active = document.getElementById('active-plans');
  if (active) active.innerHTML = plans.length ? plans.map(p => {
    const end = p.created + p.days * 86400000;
    const leftMs = Math.max(0, end - Date.now());
    const daysLeft = Math.ceil(leftMs / 86400000);
    const item = expensiveItems.find(i => i.item === p.item) || marketItems.find(i => i.item === p.item);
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
  const el = document.getElementById('watchlist-items');
  if (!el) return;
  el.innerHTML = wl.length ? wl.map(item => {
    const ei = expensiveItems.find(i => i.item === item) || marketItems.find(i => i.item === item);
    return `<div class="panel" style="margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
      <div><strong>${formatItemName(item)}</strong><br><span style="color:var(--text-muted)">${ei ? formatPrice(ei.lowest_unit_price) + ' · ' + ei.listings + ' listings' : 'No current data — open to search'}</span></div>
      <div>
        <button onclick="showItem('${item}')">View</button>
        <button class="danger" onclick="removeFromWatchlist('${item}'); renderWatchlist();">Remove</button>
      </div>
    </div>`;
  }).join('') : '<p style="color:var(--text-muted)">Watchlist is empty. Add items from their research pages.</p>';
}

function renderJournal() {
  const entries = getJournal().slice().reverse();
  const el = document.getElementById('journal-entries');
  if (!el) return;
  el.innerHTML = entries.length ? entries.map((j, idx) => {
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
  if (!chat) return;
  chat.innerHTML += `<div class="ai-message ai-user">${escapeHtml(q)}</div>`;
  const context = { topItem: expensiveItems[0] ? formatItemName(expensiveItems[0].item) : null };
  const reply = getAIResponse(q, context);
  chat.innerHTML += `<div class="ai-message ai-bot">${escapeHtml(reply)}</div>`;
  chat.scrollTop = chat.scrollHeight;
  input.value = '';
}
function renderAISuggestions() {
  const el = document.getElementById('suggested-questions');
  if (el) el.innerHTML = suggested.map(s =>
    `<button onclick="document.getElementById('ai-query').value='${s.replace(/'/g, "\\'")}'; sendAI();">${s}</button>`
  ).join('');
}

function renderCompare() {
  const opts = [...expensiveItems, ...marketItems.slice(0, 30)].map(i => `<option value="${i.item}">${formatItemName(i.item)}</option>`).join('');
  const sel = document.getElementById('compare-selectors');
  if (sel) sel.innerHTML = `
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <select id="cmp1" style="flex:1;min-width:140px">${opts}</select>
      <select id="cmp2" style="flex:1;min-width:140px">${opts}</select>
      <button onclick="doCompare()">Compare</button>
    </div>
  `;
}
function doCompare() {
  const a = expensiveItems.find(i => i.item === document.getElementById('cmp1')?.value) || marketItems.find(i => i.item === document.getElementById('cmp1')?.value);
  const b = expensiveItems.find(i => i.item === document.getElementById('cmp2')?.value) || marketItems.find(i => i.item === document.getElementById('cmp2')?.value);
  const res = document.getElementById('compare-results');
  if (!a || !b || !res) return;
  res.innerHTML = `
    <div class="panels" style="margin-top:12px">
      <div class="panel"><h3>${formatItemName(a.item)}</h3>Price: ${formatPrice(a.lowest_unit_price)}<br>Listings: ${a.listings}</div>
      <div class="panel"><h3>${formatItemName(b.item)}</h3>Price: ${formatPrice(b.lowest_unit_price)}<br>Listings: ${b.listings}</div>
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
  return str.replace(/[&<>"']/g, m => ({'&':'&','<':'<','>':'>','"':'"',"'":'&#39;'}[m]));
}

window.showItem = showItem;
window.createPlan = createPlan;
window.doCompare = doCompare;
window.toggleWatch = toggleWatch;
window.deletePlan = deletePlan;
window.deleteJournal = deleteJournal;
window.sendAI = sendAI;
window.renderAlerts = renderAlerts;
window.renderInvestments = renderInvestments;
window.markAlertsRead = markAlertsRead;
window.clearAlerts = clearAlerts;
window.loadMarketData = loadMarketData;
window.init = init;

document.addEventListener('DOMContentLoaded', init);
if (document.readyState !== 'loading') init();
