// investments.js - Evidence-based investment rankings
function rankInvestments(expensiveItems, localObs) {
  const ranked = [];
  for (const ei of expensiveItems) {
    const pts = localObs[ei.item] || [];
    const changes = computeChanges(pts, ei.lowest_unit_price);
    const analysis = analyzeOpportunity(ei.item, ei.lowest_unit_price, changes, ei.listings, ei.total_count);
    ranked.push({
      item: ei.item,
      price: ei.lowest_unit_price,
      listings: ei.listings,
      changes,
      analysis,
      score: analysis.scores?.undervalue || 0
    });
  }
  ranked.sort((a, b) => b.score - a.score);
  return ranked;
}

function getBestOpportunity(ranked) {
  return ranked.find(r => r.analysis.recommendation === 'STRONG BUY CANDIDATE' || r.analysis.recommendation === 'BUY CANDIDATE') || ranked[0] || null;
}

function getRecoveries(ranked) {
  return ranked.filter(r => r.changes && r.changes.available && r.changes.nearLow && r.price > (r.changes.min || 0) * 1.05).slice(0, 5);
}

function getDrops(ranked) {
  return ranked.filter(r => r.changes && r.changes.h24 && r.changes.h24.pct <= -15).slice(0, 5);
}

function getHighRisk(ranked) {
  return ranked.filter(r => r.analysis.recommendation === 'HIGH RISK').slice(0, 5);
}

window.rankInvestments = rankInvestments;
window.getBestOpportunity = getBestOpportunity;
window.getRecoveries = getRecoveries;
window.getDrops = getDrops;
window.getHighRisk = getHighRisk;
