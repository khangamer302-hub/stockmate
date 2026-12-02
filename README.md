# StockMate

Inventory and order management for small shops and WhatsApp sellers. The demo opens immediately with sample products and orders under tenant `store_demo_001`. Demo changes stay in your browser.

## Run locally

1. Install Node.js 22 or later.
2. Run `npm ci` and `npm run dev` for the demo. Run `npm run build` to create the production assets.
3. Use Vercel CLI with `vercel dev` to run the frontend and the workspace API together.

## Connect Firebase and PostgreSQL

1. In Firebase, register a Web app and enable Email/Password authentication. Copy its four web config values into the corresponding `VITE_FIREBASE_*` variables from `.env.example`.
2. Set `FIREBASE_SERVICE_ACCOUNT_JSON` as a server-only environment variable using service-account JSON for the same Firebase project. Firebase Admin uses it to verify the user token and revocation status.
3. Create a PostgreSQL database on Google Cloud SQL. Apply `db/schema.sql` with a migration role. Grant the separate runtime login `USAGE` on the schema and `SELECT, INSERT, UPDATE` on these four tenant tables and the stores table. The runtime login must be neither superuser nor a member of a role with `BYPASSRLS`.
4. Set `DATABASE_URL` to the runtime login connection string. Set up Cloud SQL connectivity from the hosting environment and use verified TLS with the server CA. Keep this configuration and Firebase server credentials in Vercel environment variables. To run locally, use an ignored `.env.local`.
5. Add the environment values to the Vercel project, then deploy or redeploy. Any `VITE_` values are embedded during the build.

## Source folders

- `db/schema.sql` — PostgreSQL tables, tenant-scoped foreign keys and row-level security.
- `api/workspace.js` — Firebase token verification, tenant context and transactional operations.
- `server/validation.js` — request validation.
- `src/` — React dashboard, inventory, orders, invoices and local demo.

The authenticated user creates one workspace and becomes its owner. Tenant identity comes from the verified Firebase UID. The API sets the user and tenant on the PostgreSQL transaction, and RLS checks both. Orders use client-generated request IDs for retry safety. Each order locks product rows in consistent ID order and conditionally deducts stock. A failure rolls back the order, line items and stock adjustments together. Cancellation locks the order and returns stock once. Invoice lines retain their original prices and names after inventory edits.

The initial version includes product inventory, low-stock alerts, stock logs, order payment status, printable invoices and WhatsApp sharing. Staff invites, suppliers, categories and product labels are outside this version.
