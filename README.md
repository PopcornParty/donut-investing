# 🍩 Donut Investing

Premium financial trading terminal for Donut SMP market data.

Built with HTML, CSS, and vanilla JavaScript. No backend. Hosted on GitHub Pages.

## Features

- Live Auction House market data from https://api.donutapi.app
- Top 100 most valuable items with sorting and filtering
- Consistent $ currency formatting ($1,234 · $250K · $1.6M · $75.5B)
- High-value focus: $100K+ / $500K+ / $1M+ / $10M+ / $100M+ filters
- Dedicated High-Value Investments section (real API data only)
- Item research pages with historical charts, statistics, risk/stability scores
- Rule-based investment intelligence engine with explained recommendations
- Investment planner with countdown and review periods
- Personal portfolio with localStorage persistence, collectible-style tiles
- Local Donut AI assistant (no external APIs, keyword + intent based)
- Watchlists, price alerts (checked on load), investment journal
- Item comparisons and portfolio diversification overview
- JSON export / import for backups
- Fully responsive: hamburger menu on mobile, fixed sidebar on desktop

## Data Source

Uses the unofficial Donut SMP API: https://api.donutapi.app

All prices are **asking prices** from Auction House listings. Historical data comes from past snapshots only. No completed sales data is available or invented.

Client-side caching (5 minutes) respects rate limits.

## Deployment

1. Enable GitHub Pages in repository Settings → Pages → Deploy from branch → `main` / root.
2. Visit https://popcornparty.github.io/donut-investing/

## Limitations

- Keyless API: 10 calls/min, 24h history maximum.
- Snapshots may be incomplete (`complete: false`).
- No real-time completed transaction feed.
- Analysis is strictly rule-based; never predicts the future or perfect buy timing.
- Portfolio valuation uses current lowest listing prices.
- Price alerts are checked while the site is open.
- High-value filters only show items that actually exist in the current snapshot.

## Recent updates (v1.2)

- Consistent $ currency formatting with smart abbreviations.
- High-value item focus and price-bracket filters.
- Dedicated High-Value Investments section.
- Clear messaging when no items meet a threshold.
- Explicit distinction between asking prices and historical snapshots.
