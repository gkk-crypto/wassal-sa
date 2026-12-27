# WASSAL API

Node.js API for order intake, admin quoting, and Moyasar hosted checkout.

## Required environment
- DATABASE_URL: PostgreSQL connection string.
- ADMIN_API_TOKEN: long random secret used as a Bearer token by the private admin integration.
- MOYASAR_SECRET_KEY: Moyasar secret API key. Keep it in Render environment variables only.
- MOYASAR_WEBHOOK_SECRET: webhook secret token configured in Moyasar Dashboard.
- PUBLIC_WEB_URL and CORS_ORIGINS: public frontend origin.

## Setup
```sh
npm install
npm run migrate
npm start
```

## Flow
1. POST /api/orders creates an unpriced order for review.
2. An authenticated admin POSTs /api/admin/orders/:id/quote with amount_halalas.
3. The API creates a Moyasar hosted checkout and returns payment_url.
4. The customer pays on Moyasar's hosted page.
5. GET /api/payments/confirm?checkout_id=... fetches the checkout directly from Moyasar and checks completed status, amount, currency, and order metadata before marking the order paid.

The browser redirect alone is never trusted as proof of payment. A protected /api/payments/moyasar-webhook endpoint also processes payment_paid, payment_failed, payment_voided, and payment_refunded events. Hosted checkouts must be enabled on the merchant's Moyasar account. Use test keys and test mode first. Do not store or handle card details. No real payments until merchant onboarding, test verification, database provisioning, legal review, and production secrets are complete.
