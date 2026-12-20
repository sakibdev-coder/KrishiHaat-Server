# KrishiHaat — Server (API)

Backend API for **KrishiHaat**, a Bangladesh-focused, farm-to-home harvest pre-order platform connecting verified farmer groups directly with city buyers.

- **Client repository:** https://github.com/sakibdev-coder/KrishiHaat-Client
- **Live API URL:** _Not deployed yet (update after Render deployment)_
- **Admin credentials:** Provisioned via environment variables (`ADMIN_EMAIL` and `ADMIN_PASSWORD`). Never commit real credentials.

## Key Features

- Modular feature-based Express 5 + TypeScript + Mongoose architecture (`src/features/*`).
- BetterAuth with MongoDB adapter, additional user fields (`role`, `phone`, `district`, `address`, `farmName`, `isVerified`), optional Google OAuth, and JWT/JWKS verification.
- Role-based middlewares (`verifyToken`, `verifyUser`, `verifyOperator`, `verifyAdmin`) with operator verification enforcement on batch mutations.
- Five core MongoDB collections (`user`, `crops`, `batches`, `orders`, `payments`) plus optional `reviews` collection for delivered order ratings.
- Server-side search, filtering, sorting, and pagination (`9` batches/page default) for harvest batches.
- Server-side price calculation and atomic conditional stock decrement (`availableKg: { $gte: quantityKg }`) preventing overselling; falls back to `cancelled` / `refund_pending` while preserving the `VALID` payment record.
- SSLCommerz hosted checkout initiation and server-side payment validation callbacks (`success`, `fail`, `cancel`, `ipn`).
- Google Gemini server-side AI features: Harvest Helper chat (`POST /api/ai/chat`) grounded in live open batches, and crop storage & recipe tips (`POST /api/ai/crop-tips/:batchId`).
- MongoDB aggregation pipelines for Operator and Admin analytics dashboards (including monthly revenue chart).
- Authenticated PDF invoice generation (`pdf-lib`) for paid orders.
- Automatic idempotent seed data on startup (8 crops, 2 verified operators, 10 batches across open/sold-out/dispatched/delivered states, 3 paid sample orders).

## Tech Stack & Packages

- **Runtime & Framework:** Node.js `>=22.18`, Express `^5.1.0`, TypeScript `^5.9.0`
- **Database:** MongoDB `^7.9.1`, Mongoose `^9.13.6`
- **Auth:** `better-auth` `^1.7.31`, optional `@better-auth/infra` `^0.4.36` dashboard plugin
- **AI:** `@google/genai` `^3.12.0`
- **Validation & Utilities:** `zod` `^4.6.7`, `cors` `^2.8.5`, `dotenv` `^16.5.0`, `pdf-lib` `^1.17.1`

## Environment Variables

Copy `.env.example` to `.env` and fill in your values:

- `MONGODB_URI`
- `PORT` (default `4000`)
- `WEB_ORIGIN` (exact frontend origin for CORS and BetterAuth `trustedOrigins`)
- `API_BASE_URL` (public API origin used for SSLCommerz callback URLs)
- `BETTER_AUTH_SECRET` (random secret, 32+ characters)
- `BETTER_AUTH_API_KEY` (optional; enables the Better Auth Infrastructure dashboard plugin)
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (optional)
- `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` (optional startup bootstrap)
- `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD`, `SSLCOMMERZ_MODE` (`sandbox` | `production`)
- `GEMINI_API_KEY`, `GEMINI_MODEL` (optional, server-only)

## Scripts

```bash
npm install
npm run dev       # Start watch server
npm run build     # Compile TypeScript to dist/
npm start         # Run compiled production server (dist/index.js)
npm test          # Run API unit & route tests
```

The Render blueprint is in `render.yaml`; configure its `sync: false` values in Render's environment settings.
