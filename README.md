# Donut Investing

Premium financial trading terminal for Donut SMP market data.

Built with HTML, CSS, and vanilla JavaScript. No backend. Hosted on GitHub Pages.

## Features

- Live Auction House market data from https://api.donutapi.app
- Top 100 most valuable items
- Item research pages with historical charts, statistics, risk/stability scores
- Rule-based investment intelligence engine with explained recommendations
- Investment planner with countdown and review
- Personal portfolio with localStorage persistence, collectible-style tiles
- Local Donut AI assistant (no external APIs)
- Watchlists, price alerts, investment journal
- Portfolio diversification analysis, item comparisons
- Historical strategy simulator (where data allows)
- Responsive design for PC and mobile

## Data Source

Uses the unofficial Donut SMP API: https://api.donutapi.app

All prices are asking prices from Auction House listings. Historical data comes from past snapshots. No completed sales data is available.

Respects rate limits with aggressive client-side caching.

## Deployment

1. Enable GitHub Pages in repository Settings → Pages → Deploy from branch → main / root.
2. Visit https://popcornparty.github.io/donut-investing/

## Limitations

- Keyless API: 10 calls/min, 24h history max.
- Snapshots may be incomplete (page caps).
- No real-time completed transaction data.
- All analysis is rule-based, not predictive.
