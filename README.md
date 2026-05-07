# RugPulse AI — Netlify Live Version

RugPulse AI is a Birdeye-powered Solana token radar for the Birdeye Data BIP Sprint.

It uses Netlify Functions so the browser calls:

`/.netlify/functions/radar`

Then Netlify calls Birdeye server-side. This avoids browser CORS problems and keeps the API key out of frontend JavaScript.

## Endpoints used

- `/defi/token_trending`
- `/defi/v2/tokens/new_listing`
- `/defi/token_security`
- `/defi/price`

If list endpoints return empty for the account plan, the app automatically falls back to live Birdeye price + security calls for known Solana assets. It never displays fake demo tokens in the final V4 build.

## Netlify settings

Build command: `npm run build`

Publish directory: `public`

Functions directory: `netlify/functions`

Environment variables:

- `BIRDEYE_API_KEY`
- `BIRDEYE_CHAIN=solana`
