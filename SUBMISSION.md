# RugPulse AI — Superteam Submission

RugPulse AI is a real-time Solana market/risk radar built with Birdeye Data.

The product turns raw onchain market data into a simple trader-facing signal: WATCH, SPECULATIVE, DANGER, or UNAVAILABLE. It scores tokens using live momentum, liquidity, price availability, and token-security signals.

Birdeye endpoints used:

- `/defi/token_trending` for market attention and ranking
- `/defi/v2/tokens/new_listing` for fresh token discovery
- `/defi/token_security` for risk flags
- `/defi/price` as a reliable live backstop when list endpoints return empty

The project uses Netlify Functions as a server-side API proxy, keeping the Birdeye API key protected while still allowing the public dashboard to refresh live data.
