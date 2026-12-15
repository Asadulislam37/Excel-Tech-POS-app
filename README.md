# PulsePOS — Excel Tech Retail ERP

Full POS + ERP for Excel Tech (Shyamoli Square, Dhaka), built to eventually share one
database with the exceltech.com.bd storefront rebuild.

**Stack:** Next.js 16 (App Router) · Prisma 7 (Rust-free, pg driver adapter) · Neon Postgres · Tailwind CSS 4 · Netlify

## What works now (Phase 1)

- **Dashboard** — today's sales, collections, outstanding due, low stock
- **Create Invoice (POS)** — product search, IMEI/serial picking for phones,
  quantity for accessories, walk-in or registered customer, quick customer add,
  discount, split payments (Cash / bKash / Nagad / Rocket / Card / Bank), due sales
- **Serial Number Track** — scan any IMEI → purchase, sale, customer, warranty history
- **Serial Number Manage** — bulk IMEI stock-in
- **Product List** — create products with variants (color / storage), phone vs accessory
- **Purchase** — record supplier purchases with IMEI entry, supplier dues
- **Customers** — lifetime purchase, dues, reward points
- **Sold History** — invoices with serials and payment breakdown
- **Due Collection** — collect partial/full dues against invoices
- **Online store** (`/shop`) — public catalog of published products, variant picker,
  cart, checkout with Cash-on-Delivery / bKash / Nagad and Dhaka-based delivery charges
- **Online Orders** (admin) — confirm orders (auto-converts to a POS sale, assigns
  IMEIs FIFO, links/creates the customer), mark delivered (collects COD), cancel

Every other module in the sidebar (returns, exchange, requisition, quotation, SMS,
accounting, EMI, rewards, reports, configuration screens) already has its **database
schema in place** — see `prisma/schema.prisma` — and shows a phase-tagged placeholder.

## Setup

**Want to run this POS for your own shop?** Follow the step-by-step guide: [SETUP-GUIDE.md](SETUP-GUIDE.md).
Every shop gets its own copy and its own database (Neon + Netlify), with its own shop name set in
**Configuration → Shop Profile**.

Quick local run for developers:

```bash
npm ci
# .env needs DATABASE_URL (Neon pooled) and DATABASE_URL_UNPOOLED (Neon direct), plus AUTH_SECRET
npx prisma generate
npx prisma db push                    # creates all tables
npx tsx prisma/seed-accounts.ts       # chart of accounts
npx tsx prisma/seed-starter.ts        # default outlet and units
npm run dev                           # http://localhost:3000
```

The first sign-up at `/signup` creates the first shop and its owner (who also becomes the platform owner); after that sign-up stays closed until the platform owner opens it. Tables are created automatically for every shop, so `db push` and the seeds are only needed for the older single-shop setup.

Running one POS for many shops (each with its own private database, a support team, free for them): see [PLATFORM-GUIDE.md](PLATFORM-GUIDE.md).
Do not run `npm run db:seed` on a real shop: it adds demo products.

## Licence

Free for everyone under the [MIT License](LICENSE): use it, change it and share it, for your own shop or any other.
It comes with no warranty, so test it with your own data before you rely on it.

## Roadmap

| Phase | Modules |
|-------|---------|
| 1 ✅ | POS, serials, products, purchase, customers, dues |
| 2 | Returns & exchange, warranty claims, stock reports, config CRUD screens |
| 3 | EMI orders & installments, stock transfer, requisition, quotation |
| 4 | SMS campaigns, accounting (journal, vouchers, ledgers, chart of accounts) |
| 5 | Financial reports (trial balance, P&L, balance sheet), rewards program |
| 6 | exceltech.com.bd storefront on this same database (`isPublished`, `onlinePrice`, `slug` are already in the schema) |

## Notes

- Phones are `SERIALIZED` products — every unit is an IMEI-tracked `SerialUnit`.
  Accessories are `STANDARD` — tracked by quantity. Both feed `StockLedger`.
- Sales run in one DB transaction: stock, serials, payments, dues, reward points.
- Warranty end dates are stamped on each serial at sale time from the product's policy.
