# StockMate

StockMate helps small shops and WhatsApp sellers track inventory, manage orders, and share customer invoices from one dashboard.

[Try the live demo](https://stockmate-vert.vercel.app/)

The demo starts with sample products and orders. Changes are saved in your browser. To try the full workflow, add a product, create an order, open its invoice, then cancel the order and check the restored stock.

## Features

- **Dashboard** with stock value, daily orders, paid revenue, gross profit, pending payments, and low-stock alerts.
- **Inventory** with SKU search, stock filters, price and margin tracking, stock adjustments, and CSV export.
- **Orders** with multiple products, stock validation, and paid, pending, or cancelled status.
- **Invoices** ready to print, save as PDF, or share on WhatsApp.
- **Stock history** for opening stock, manual adjustments, sales, and cancellations.

## Run locally

Install Node.js 22 or later, then run:

```bash
git clone https://github.com/khangamer302-hub/stockmate.git
cd stockmate
npm ci
npm run dev
```

Open the local URL shown by Vite. Run `npm run build` to build the frontend. Use `vercel dev` with the Vercel CLI to run the frontend and workspace API together.

## Configure live workspaces

The hosted app currently runs in demo mode. Live sign-in and shared storage require Firebase Authentication and Google Cloud SQL for PostgreSQL.

1. Register a Firebase Web App and enable the Email/Password sign-in provider. Set the web API key, auth domain, project ID, and app ID using [`.env.example`](.env.example). Storage bucket and messaging sender ID are optional web configuration values. Set the measurement ID to enable Firebase Analytics in supported browsers.
2. Set `FIREBASE_SERVICE_ACCOUNT_JSON` as a server-only environment variable for the same Firebase project. Firebase Admin uses it to verify ID tokens and check whether they have been revoked.
3. Apply [`db/schema.sql`](db/schema.sql) to the PostgreSQL database using a migration role. Grant a separate runtime role schema `USAGE` and `SELECT`, `INSERT`, and `UPDATE` on `stores`, `products`, `orders`, `order_items`, and `stock_logs`. Use a runtime role without superuser or `BYPASSRLS` privileges.
4. Set `DATABASE_URL` to the runtime connection string. Configure Cloud SQL network access from the host and use TLS that verifies the server certificate. Keep local values in an ignored `.env.local` and set production values in the Vercel project.
5. Redeploy on Vercel so the frontend is built with the Firebase web config. Sign up and create a store to test the live workspace.

## How it works

React and Vite power the frontend. A Vercel serverless endpoint verifies the Firebase ID token and looks up the user's workspace. PostgreSQL row-level security and tenant-scoped foreign keys protect store data.

Order creation saves the order and deducts stock in one database transaction. If a product has insufficient stock, the transaction rolls back. Retrying the same order request avoids a second deduction. Cancelling an order restores stock once, and invoices retain the product names and prices recorded when the order was placed.

| Path | Purpose |
| --- | --- |
| [`src/`](src/) | Dashboard, inventory, orders, invoices, and demo data |
| [`api/workspace.js`](api/workspace.js) | Authentication, workspace access, and stock transactions |
| [`server/validation.js`](server/validation.js) | API request validation |
| [`db/schema.sql`](db/schema.sql) | PostgreSQL schema and row-level security |
