# Pasele × Shopify CoDi — App Frontend

Minimal Node/Express app that shows a CoDi QR payment page for Shopify orders.

## Setup

```bash
cd bounties/shopify/shopify-app
cp .env.example .env
# Edit .env → set API_BASE_URL to your CDK-deployed API Gateway URL
npm install
npm start
```

Open `http://localhost:3456` in your browser.

## Shopify Partner Dashboard Setup

1. Go to [partners.shopify.com](https://partners.shopify.com) → Apps → Create app
2. Choose "Custom app" (or "Public app" for distribution)
3. Set App URL to your tunnel (e.g. `https://your-tunnel.ngrok.io`)
4. Set Allowed redirection URL(s) to `https://your-tunnel.ngrok.io/auth/callback`
5. Copy the API key and secret into `.env`
6. Update `shopify.app.toml` with your `client_id`
7. Install on a development store for testing

## How It Works

1. Merchant enters order ID + amount → "Generar QR CoDi"
2. Frontend calls `POST /api/charges` → proxied to API Gateway → Lambda creates QR via Pey
3. QR is displayed; page polls `GET /api/charges/{id}` every 2 seconds
4. When Pey sends `codi.qr.payment_received` webhook → charge status flips to `paid`
5. Merchant clicks "Generar token de desbloqueo" → `POST /api/charges/{id}/unlock`
6. Unlock token is displayed (would trigger locker hardware in production)

## Production Notes

- Add Shopify App Bridge for embedded admin experience
- Implement OAuth session tokens for multi-tenant auth
- Replace polling with WebSocket or SSE for real-time updates
- Connect unlock token to real locker/fulfillment API
