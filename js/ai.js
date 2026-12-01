// ai.js - Local Donut AI assistant (no external APIs)
const responses = {
  invest: [
    "Based on current data, look for items with stable prices and rising listing counts. Always verify with your own research.",
    "Potential buy candidates often show positive short-term trends with adequate liquidity. Check the analysis scores.",
    "I recommend reviewing items with low risk scores and positive growth signals. No guarantees."
  ],
  overpriced: [
    "Compare the current lowest listing to the historical average. If significantly above recent snapshots, it may be elevated.",
    "Check the price volatility and number of listings. Thin markets can show wide spreads."
  ],
  sell: [
    "Review your unrealized P/L and the item's current risk score. Consider if the original thesis still holds.",
    "If the item has high risk and declining trend, a sell review may be warranted."
  ],
  profitable: [
    "Your most profitable holding is calculated from current market prices versus average purchase cost.",
    "Check the portfolio view for unrealized gains ranked by item."
  ],
  stable: [
    "Items with high stability scores and many historical points tend to have less volatile asking prices.",
    "Look at the analysis panel for stability metrics derived from available snapshots."
  ],
  watch: [
    "Add items to your watchlist to monitor price and listing changes when you open the site.",
    "Watchlist alerts are checked while the page is open."
  ],
  portfolio: [
    "Your portfolio value is estimated using current lowest listing prices for owned items.",
    "Unrealized P/L is current value minus total cost basis. All data is local."
  ],
  risky: [
    "High risk often comes from low listing counts, high price volatility, or incomplete snapshots.",
    "Thin markets and incomplete data increase uncertainty."
  ],
  buytime: [
    "There is no perfect time to buy. Review current listings, history, and your target price in the planner.",
    "The countdown in the planner helps you revisit without automatic buy signals."
  ]
};

function getAIResponse(query, context = {}) {
  const q = query.toLowerCase();
  let key = 'invest';
  if (q.includes('overpriced') || q.includes('expensive')) key = 'overpriced';
  else if (q.includes('sell')) key = 'sell';
  else if (q.includes('profitable') || q.includes('profit')) key = 'profitable';
  else if (q.includes('stable')) key = 'stable';
  else if (q.includes('watch')) key = 'watch';
  else if (q.includes('portfolio') || q.includes('holdings')) key = 'portfolio';
  else if (q.includes('risk')) key = 'risky';
  else if (q.includes('buy') || q.includes('time')) key = 'buytime';

  const opts = responses[key] || responses.invest;
  let reply = opts[Math.floor(Math.random() * opts.length)];
  if (context.topItem) reply += ` Current high-value example: ${context.topItem}.`;
  return reply + " All figures use $ and are based on available Auction House asking prices and snapshots. Not financial advice.";
}

const suggested = [
  "What should I invest in?",
  "Is this item overpriced?",
  "Should I sell my investment?",
  "What is my most profitable holding?",
  "Which items are stable?",
  "What should I watch?",
  "Explain my portfolio.",
  "Why is this item risky?",
  "Is this a good time to buy?"
];
