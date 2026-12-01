// analysis.js - Investment opportunity engine
function analyzeOpportunity(item, currentPrice, changes, listings, totalCount) {
  const rec = {
    recommendation: 'INSUFFICIENT DATA',
    confidence: 'low',
    reasons: [],
    risks: [],
    scores: {},
    evidence: {}
  };
  if (!currentPrice || currentPrice <= 0) {
    rec.reasons.push('No current asking price available.');
    return rec;
  }
  rec.evidence.current = currentPrice;
  rec.evidence.listings = listings || 0;
  rec.evidence.totalCount = totalCount || 0;

  if (!changes || !changes.available || changes.points < 3) {
    rec.reasons.push('Fewer than 3 historical observations. Cannot assess undervaluation.');
    rec.recommendation = 'INSUFFICIENT DATA';
    rec.confidence = 'low';
    return rec;
  }

  const avg = changes.avg || currentPrice;
  const pctFromAvg = ((currentPrice - avg) / avg) * 100;
  rec.evidence.avg = avg;
  rec.evidence.pctFromAvg = Math.round(pctFromAvg * 10) / 10;
  rec.evidence.nearLow = !!changes.nearLow;
  rec.evidence.points = changes.points;

  let score = 0;
  if (pctFromAvg <= -40) {
    score += 40;
    rec.reasons.push(`Current price is ${Math.abs(pctFromAvg).toFixed(0)}% below recorded average (${formatPrice(avg)}).`);
  } else if (pctFromAvg <= -20) {
    score += 20;
    rec.reasons.push(`Current price is ${Math.abs(pctFromAvg).toFixed(0)}% below recorded average.`);
  }
  if (changes.nearLow) {
    score += 25;
    rec.reasons.push('Price is near the lowest observed level in available history.');
  }
  if (changes.h24 && changes.h24.pct <= -25) {
    score += 15;
    rec.reasons.push(`Sharp 24h drop of ${changes.h24.pct.toFixed(0)}%.`);
  }
  if (listings && listings < 8) {
    score += 10;
    rec.reasons.push('Low listing count may indicate tighter supply.');
  }
  if (changes.d7 && changes.d7.pct > 10) {
    score -= 10;
    rec.risks.push('Price has already risen over the last 7 days.');
  }
  if (changes.points >= 5 && changes.min && currentPrice > changes.min * 1.1 && pctFromAvg < -15) {
    score += 10;
    rec.reasons.push('Price is recovering from a recent low while still below average.');
  }

  if (changes.points >= 20) rec.confidence = 'medium';
  if (changes.points >= 50 && (changes.d7 || changes.d30)) rec.confidence = 'high';
  if (!changes.d7 && !changes.d30) {
    rec.risks.push('History is short (mostly under 24h). Longer-term average is not available.');
    rec.confidence = 'low';
  }

  if (score >= 50 && rec.confidence !== 'low') rec.recommendation = 'STRONG BUY CANDIDATE';
  else if (score >= 35) rec.recommendation = 'BUY CANDIDATE';
  else if (score >= 15) rec.recommendation = 'WATCH';
  else if (pctFromAvg > 30 && changes.h24 && changes.h24.pct > 15) rec.recommendation = 'HIGH RISK';
  else rec.recommendation = 'WATCH';

  if (rec.recommendation === 'STRONG BUY CANDIDATE' || rec.recommendation === 'BUY CANDIDATE') {
    rec.risks.push('This does not guarantee a return to prior highs. Supply, demand, or game changes could keep the price low.');
  }

  rec.scores = {
    undervalue: Math.min(100, Math.max(0, score)),
    dataPoints: changes.points,
    confidence: rec.confidence
  };
  return rec;
}

function analyzeHolding(item, holding, currentPrice, changes) {
  const result = {
    item,
    quantity: holding.quantity,
    avgPrice: holding.avgPrice,
    currentPrice,
    unrealized: 0,
    pct: 0,
    recommendation: 'INSUFFICIENT DATA',
    alert: null,
    reasons: []
  };
  if (!currentPrice) {
    result.reasons.push('No current market price available for this holding.');
    return result;
  }
  result.unrealized = (currentPrice - holding.avgPrice) * holding.quantity;
  result.pct = holding.avgPrice > 0 ? ((currentPrice - holding.avgPrice) / holding.avgPrice) * 100 : 0;

  if (result.pct <= -30) {
    result.alert = `Down ${Math.abs(result.pct).toFixed(0)}% since purchase (${formatPrice(result.unrealized)} unrealized).`;
    if (changes && changes.h24 && changes.h24.pct <= -15) {
      result.recommendation = 'SELL REVIEW';
      result.reasons.push('Large drop from purchase price and continued short-term decline.');
    } else {
      result.recommendation = 'HOLD';
      result.reasons.push('Significant drop from purchase price, but short-term trend is not clearly continuing downward. Review before deciding.');
    }
  } else if (result.pct <= -15) {
    result.recommendation = 'WATCH';
    result.reasons.push('Moderate unrealized loss. Monitor for further decline or recovery.');
  } else if (result.pct >= 20) {
    result.recommendation = 'HOLD';
    result.reasons.push('Position is currently profitable. Consider your original plan.');
  } else {
    result.recommendation = 'HOLD';
    result.reasons.push('Price is near purchase level.');
  }
  return result;
}

function calculatePortfolioValue(holdings, marketItems) {
  let total = 0, unrealized = 0;
  for (const [item, h] of Object.entries(holdings)) {
    const m = marketItems.find(i => i.item === item);
    const current = m ? m.lowest_unit_price : h.avgPrice;
    const value = h.quantity * current;
    total += value;
    unrealized += value - (h.totalCost || h.avgPrice * h.quantity);
  }
  return { total, unrealized };
}

window.analyzeOpportunity = analyzeOpportunity;
window.analyzeHolding = analyzeHolding;
