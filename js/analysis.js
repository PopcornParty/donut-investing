// analysis.js - Rule-based investment intelligence
function analyzeItem(itemData, history) {
  const rec = { recommendation: 'INSUFFICIENT DATA', reasons: [], scores: {} };
  if (!itemData || !itemData.lowest_unit_price) {
    rec.reasons.push('No current listing data available.');
    return rec;
  }
  const price = itemData.lowest_unit_price;
  const listings = itemData.listings || 0;
  const total = itemData.total_count || 0;

  let stability = 50, risk = 50, liquidity = Math.min(100, listings * 2);
  let growthSignal = 0;

  if (history && history.points && history.points.length > 3) {
    const prices = history.points.map(p => p.price).filter(p => p > 0);
    if (prices.length > 2) {
      const min = Math.min(...prices), max = Math.max(...prices);
      const avg = prices.reduce((a,b)=>a+b,0)/prices.length;
      const vol = max > 0 ? (max - min) / avg : 0;
      stability = Math.max(0, 100 - vol * 50);
      risk = Math.min(100, vol * 60 + (listings < 5 ? 20 : 0));
      const recent = prices.slice(-3);
      const older = prices.slice(0, -3);
      if (older.length && recent.length) {
        const recentAvg = recent.reduce((a,b)=>a+b)/recent.length;
        const olderAvg = older.reduce((a,b)=>a+b)/older.length;
        growthSignal = ((recentAvg - olderAvg) / olderAvg) * 100;
      }
    }
  } else {
    rec.reasons.push('Limited historical observations.');
  }

  if (listings < 5) {
    risk += 15;
    rec.reasons.push('Low listing count indicates potential supply shortage or thin market.');
  }
  if (listings > 50) {
    liquidity += 10;
    rec.reasons.push('High listing volume suggests good liquidity.');
  }

  if (growthSignal > 15 && stability > 60 && risk < 50) {
    rec.recommendation = 'BUY CANDIDATE';
    rec.reasons.push(`Positive recent price trend (+${growthSignal.toFixed(1)}%) with relatively stable history.`);
  } else if (growthSignal < -20 && risk > 60) {
    rec.recommendation = 'SELL REVIEW';
    rec.reasons.push('Significant recent decline with elevated volatility.');
  } else if (risk > 70) {
    rec.recommendation = 'HIGH RISK';
    rec.reasons.push('High volatility or very low liquidity.');
  } else if (stability > 70 && listings > 10) {
    rec.recommendation = 'HOLD';
    rec.reasons.push('Stable pricing with adequate listings.');
  } else {
    rec.recommendation = 'WATCH';
    rec.reasons.push('Mixed signals; monitor for clearer trend.');
  }

  rec.scores = { stability: Math.round(stability), risk: Math.round(risk), liquidity: Math.round(liquidity), growth: Math.round(growthSignal) };
  return rec;
}

function calculatePortfolioValue(holdings, marketItems) {
  let total = 0, unrealized = 0;
  for (const [item, h] of Object.entries(holdings)) {
    const m = marketItems.find(i => i.item === item);
    const current = m ? m.lowest_unit_price : h.avgPrice;
    const value = h.quantity * current;
    total += value;
    unrealized += value - h.totalCost;
  }
  return { total, unrealized };
}
