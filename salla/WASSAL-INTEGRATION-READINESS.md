# WASSAL × Salla — Integration Readiness

## Decision
- Keep AI OFFICE at https://salla.sa/ai-office unchanged.
- WASSAL is a separate brand, storefront, customer experience, and operating system.
- Do not rename, overwrite, or repurpose the AI OFFICE store.

## Current verified project state
- WASSAL static site: https://wassal-sa.onrender.com
- WASSAL API: https://wassal-api.onrender.com
- GitHub: https://github.com/gkk-crypto/wassal-sa
- Render API service is deployed and starts successfully.
- API currently requires PostgreSQL for order intake and admin order management.
- No PostgreSQL instance was found in the Render workspace during the last check.
- Payment provider secrets and production database configuration are not confirmed.
- Therefore, do not advertise live order acceptance or collect real payments yet.

## Salla integration strategy
Use a separate Salla store for WASSAL, subject to merchant eligibility and Salla's approval:
1. Create/identify a WASSAL store without changing AI OFFICE.
2. Confirm the merchant account/CR and freelance document activities permit the intended delivery/intermediation services.
3. Register a Salla app and use OAuth authorization; never ask the merchant to share their Salla password or OTP.
4. Request the minimum scopes required for products and orders, initially read-only where possible.
5. Store client secrets and access/refresh tokens only in Render environment variables or a proper secret store.
6. Add webhook verification, replay protection, event idempotency, and token refresh handling before syncing orders.
7. Keep variable-price/custom jobs in WASSAL's own order workflow; only list fixed-price, clearly scoped services in Salla.
8. Do not accept payment for a delivery or service unless the scope, price, refund terms, provider role, and merchant/payment account setup are approved.

## Required production gates
- Provision a durable PostgreSQL database. Do not create a paid resource without the owner's explicit approval of the plan and cost.
- Run schema migrations and automated tests.
- Configure strong admin credentials and rotate any credentials previously exposed in chat or logs.
- Configure Moyasar production credentials and webhook secret only after merchant onboarding and test-mode validation.
- Verify checkout status server-to-server; never trust browser redirects as payment proof.
- Verify payment amount, currency, order ID, and gateway payment ID; make webhook processing idempotent.
- Test failed, cancelled, duplicate, delayed, and refunded payments.
- Confirm business/legal requirements, service coverage, courier agreements, customer support, privacy, cancellation, and refund terms.
- Perform a controlled end-to-end test before opening public order intake.

## Owner action needed for Salla access
The owner must authorize the WASSAL Salla app through Salla's OAuth consent screen, or create a separate WASSAL store and grant a least-privilege staff/API authorization supported by Salla. Do not send passwords or one-time codes in chat.

## Explicit safety boundaries
- Preserve the AI OFFICE store and its products, payment configuration, and merchant identity.
- No paid plans, paid infrastructure, or real payment activation without explicit cost/activation approval.
- Never claim the platform is live for real orders or payments until all production gates pass.
