# KrishiHaat — Server API

Backend API for **KrishiHaat**, a farm-to-home harvest pre-order platform connecting verified farmer groups with city buyers.

- **Client repository:** https://github.com/sakibdev-coder/KrishiHaat-Client
- **Live site:** https://krishihaat-client-eight.vercel.app
- **Live API URL:** https://krishihaat-server-zeta.vercel.app

## Test accounts

- **Admin:** `admin@krishihaat.com` / `KrishiHaatAdmin1`
- **Operator (verified):** `sonar-bangla@example.test` / `OperatorHarvest1`
- **Operator (verified):** `padma-orchard@example.test` / `OperatorHarvest1`
- **User (Buyer):** `ayesha.rahman@example.test` / `BuyerHarvest1`

## Key Features

- Modular Express + TypeScript + Mongoose architecture (`src/features/*`).
- BetterAuth with MongoDB adapter, additional user fields, Google OAuth, and JWT verification.
- Role middlewares: `verifyToken`, `verifyUser`, `verifyOperator`, `verifyAdmin`.
- Five core collections: `user`, `crops`, `batches`, `orders`, `payments`.
- Server-side search, filter, sort, and pagination for harvest batches.
- SSLCommerz sandbox checkout with server-side validation and atomic stock updates.
- Gemini Harvest Helper chat and crop storage/recipe tips. The Gemini key stays on the server.
- MongoDB aggregation pipelines for operator and admin dashboards.
- Automatic seed data: 8 crops, 2 verified operators, 10+ batches, and paid sample orders.

## Environment Variables

Copy `.env.example` to `.env` and fill in your values:

- `MONGODB_URI`
- `PORT`
- `WEB_ORIGIN`
- `API_BASE_URL`
- `BETTER_AUTH_SECRET`
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
- `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`
- `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD`, `SSLCOMMERZ_MODE`
- `GEMINI_API_KEY`, `GEMINI_MODEL`

## Scripts

```bash
npm install
npm run dev
npm run build
npm start
npm test
```
