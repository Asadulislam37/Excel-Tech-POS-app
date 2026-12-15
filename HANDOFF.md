# Excel Tech POS — Handoff Summary

A complete handoff so a fresh session can continue seamlessly.

_Last updated: 2026-12-16 (multi-shop platform, per-shop courier and daily report, clean-up)._

**Read first:** this is no longer a single-shop app. It is a **hosted multi-shop platform**: one app,
one separate Neon database per shop. Excel Tech is the "original" shop on it. The owner runs it for free
for friends and other shops, with a support team. See `PLATFORM-GUIDE.md` for the owner's view.

## 1. Project & Goal
**Excel Tech POS** — a full POS + ERP web app for a mobile-phone shop (Excel Tech, Shyamoli Square,
Dhaka). The owner (Asadul Islam) sells phones (IMEI-tracked) and accessories (quantity-tracked), takes
Facebook orders, and delivers via Steadfast courier. Feature set modelled on a reference app called
**AmarPOS**. Originally scaffolded as "PulsePOS". Other shops can now use the same app under the owner's
platform, each with its own shop name and private data.

- **Live:** https://exceltechpos.netlify.app
- **GitHub:** https://github.com/Asadulislam37/Excel-Tech-POS-app (branch `main` only; **public repo**, MIT licence)
- **Stack:** Next.js 16.5 (App Router) · Prisma 7 (`@prisma/adapter-neon` in the app, `@prisma/adapter-pg`
  in scripts) · Neon Postgres (AWS us-east-2, same region as the Netlify functions) · Tailwind CSS 4 · Netlify
- **Local path:** `D:\Trading Bot Gold\Excel-Tech-POS-app` (Windows, Git Bash + PowerShell). It is the only
  working folder; old feature worktrees and branches were deleted.
- **Other docs:** `README.md`, `SETUP-GUIDE.md` (set up your own copy), `PLATFORM-GUIDE.md` (run it for
  many shops), `WEBSITE-INTEGRATION.md` (connect a shop's own website).

## 2. Multi-shop platform (how it works)
- **One Neon project/branch** holds a `platform` database (registry) plus one `shop_<hex>` database per
  shop, all on the same host and login as `DATABASE_URL` (only the database name differs).
  The `platform` database has: `platform_shop`, `platform_user` (email → shop directory),
  `platform_admin` (staff), `platform_audit`, `platform_setting`. Emails are unique platform-wide.
- **Which shop a request uses** is decided by the signed session cookie (`et_session`, field `tid`),
  never by web address. `src/lib/prisma.ts` is a Proxy that sends every `prisma.*` call to the current
  shop's client (no call-site changes needed). Resolution order: `runWithShop(shop, fn)` (AsyncLocalStorage)
  → verified session cookie → otherwise `NoShopError` (fail closed). Paused shop → `ShopPausedError`.
- **Public (no login) routes** use `publicShop(handler)` from `src/lib/platform/public.ts`:
  `?shop=<slug>` → signed-in user's shop → cookie `et_shop` (set by middleware for `/store/<slug>`) → the
  original shop. An unknown or paused shop is a 404. Wrapped routes: `api/public/*`, `api/shop/products`,
  `api/shop/delivery`, `POST api/shop/orders`, `api/track/search`, `api/webhook/steadfast`.
- **Creating a shop** (`src/lib/platform/provision.ts`): `CREATE DATABASE`, apply `TENANT_SCHEMA_SQL`
  (generated), insert the registry row, seed (chart of accounts, "Main Outlet", units), create the owner
  ADMIN, save the shop profile. Takes about 20 s on the owner's PC (should be faster in-region); routes that
  create shops export `maxDuration = 60`. **Netlify's default function limit is shorter, so watch for time-outs.**
  A template-database approach (`CREATE DATABASE ... TEMPLATE`) was tried and abandoned (Neon keeps a hidden
  session on the template).
- **Schema changes:** `src/lib/platform/tenant-schema.ts` is generated from `prisma/schema.prisma`. After
  ANY schema change run `npm run platform:schema` (`-- --check` mode exists). **Existing shop databases are NOT
  migrated automatically**; a script that loops all shops would have to be written.
- **Existing install:** on first use `ensurePlatform()` creates the `platform` database and registers the
  default database (`DATABASE_URL`'s, e.g. `neondb`) as the original shop, filling the email directory from its
  users. A brand-new install registers nothing; the first sign-up creates the first shop and the platform owner.
- **Platform panel** `/platform` (own cookie `et_platform`, role `PLATFORM`): shop list with activity, **New shop**
  card (creates shop + owner and shows a copy-ready message), pause / resume / delete (delete only paused, not
  the original, typed short name), set an owner's password, open/close public sign-up (`signup_open`), platform
  name, support team (staff accounts), recent activity log. First platform owner = signing in with the original
  shop's admin account.
- **Support visits:** staff press **Help** → session as the shared "Support Team" ADMIN
  (`support@platform.invalid`, created on demand), 2 hours, payload `sup`, audit-logged; `Shell.tsx` shows a
  yellow support bar with **Exit support**. Support sessions cannot change passwords or courier/report settings.
- **Passwords:** owners change their own in the top-right menu (`/api/auth/password`); the platform can set an
  owner's password. Forgot-password (email) links include `&s=<shopId>`.
- **Sign-up** `/signup` creates a shop (shop name + owner). It is CLOSED once the original shop exists, until the
  platform owner opens it.
- **Per-shop courier and daily report** (Configuration → **Courier & Report**, admin only, `src/lib/integrations.ts`):
  Steadfast keys are verified with Steadfast then stored **AES-256-GCM encrypted** (key derived from
  `AUTH_SECRET`) in that shop's `Setting` table; only the last 4 characters are ever shown. Only the original
  shop may fall back to the server's `STEADFAST_*` env vars; other shops never use them. The Steadfast webhook
  for a non-original shop is `.../api/webhook/steadfast?shop=<slug>`. The daily report address/on-off is per shop;
  mail is sent through the ONE server mail account (`SMTP_*`). `/api/cron/search-daily?key=REPORTS_SECRET` (called by
  the Netlify scheduled function at 03:00 UTC = 09:00 Dhaka) loops every ACTIVE shop; the original shop falls back to
  `REPORT_EMAIL`. "Today" and report times use Dhaka time for every shop.
  `STEADFAST_API_BASE` overrides the courier address (for tests only).

## 3. Current State (deployed)
Live at `main` = `origin/main` = `d872596` (feature code deployed as `7a7ca89`; the later commit only removed unused
files). The owner confirmed the platform works, including adding shops from `/platform`.
Roughly **55+ screens**. The customer chat bot and the AI Assistant were removed (the owner builds them
separately). Email, Steadfast with real keys, and the live daily report email were **not re-tested** after the
multi-shop changes; the first real daily run after the new `REPORTS_SECRET` was set was still to be confirmed.

- **Auth:** email login / sign-up / forgot / reset. Session cookie carries `tid`; cookies without it are refused
  (everyone was signed out once at the multi-shop deploy). A paused shop's sessions are refused.
- **Dashboard:** cash flow, today's summary, quick access, low stock, recent invoices.
- **Inventory:** Product List (quick-edit, barcode print, edit, activate/deactivate, 4-price model
  cost/wholesale/retail/MRP), Stock Entry, Stock Report, Stock Report Detailed, Stock Ledger,
  Stock Transfer + History (needs 2nd outlet), Serial Number Manage/Track.
- **Sales:** Create Invoice (POS with sale types, hold list, split payments), Sold History
  (view/edit/delete/SMS/courier + A4/POS/Download invoice), Sold Products report.
- **Returns & Exchange:** Sales Return, Return History/Products, Sales Exchange, Exchange
  History/Products/Return Products — all reverse stock + post journals.
- **Purchase & Return:** Purchase (POS-style, IMEI entry), History, Products, Purchase Return +
  History + Products.
- **CRM:** Customers (full add form), Customer History.
- **Accounting (ALL 16 built, real double-entry):** Daily Statement, Cash Statement, Manage Journal,
  Expense Voucher, Due Collection, Party KPI, Supplier Payment, Supplier KPI, Money Transfer,
  Money Adjustment, Ledger, Trial Balance, Profit or Loss, Balance Sheet, Chart of Account,
  Chart of Account Opening.
- **Configuration:** Shop Profile, Brand, Category, Color, Size, Unit, Warranty, Supplier, Outlet, Delivery
  Charge, **Courier & Report**, User Management.
- **Online Store:** `/shop` (original shop) and `/store/<slug>` (any shop): public catalog + checkout;
  Online Orders admin.
- **Steadfast courier:** create parcel + track from Sold History.
- **Dark/light theme** with header toggle.

**Still placeholders** ("coming in Phase X"): SMS Management (needs an SMS gateway), Warranty Claim,
Rewards (Setup/Level/History), Role Management, Reports → Day Book.
**EMI, Sales Requisition, Sales Quotation were removed from nav per owner request.**

## 4. Key Decisions
- **Access control:** staff are created by a shop admin at **/config/users** (add/deactivate/role/reset
  password, admin-only via `/api/users`; the email is reserved in the platform directory first and released
  on delete). Login rejects `isActive:false` and paused shops. Middleware gates by session (must contain `tid`);
  role is enforced inside the APIs.
- **Online orders are staff-only to read or change.** `GET /api/shop/orders` and `PATCH /api/shop/orders/[id]`
  require a login (they were wide open before 2026-12-15 and leaked customer names, phones and addresses).
  Only `POST /api/shop/orders` (customer checkout) is public.
- **Custom auth** (no Supabase/Neon Auth): scrypt password hashing (Node built-in), HMAC session cookie signed
  with Web Crypto (works in Edge middleware).
- **Accounting is real double-entry.** Every money event posts a balanced journal via `postJournal()` in
  `src/lib/accounting.ts`. Trial Balance / P&L / Balance Sheet reconcile.
- **Node built-ins over native deps** (scrypt not bcrypt; nodemailer is pure JS) so Netlify builds cleanly.
- **Manual deploys** with the Netlify CLI — NOT auto-linked to GitHub (see Gotchas for the exact flow).
- **All secrets in Netlify env vars + local `.env`** (gitignored), never in the repo (**it is public**).
  Netlify has: `DATABASE_URL`, `AUTH_SECRET`, `SMTP_HOST/PORT/USER/PASS`, `STEADFAST_API_KEY`,
  `STEADFAST_SECRET_KEY`, `REPORTS_SECRET` (rotated 2026-12-16) and probably `REPORT_EMAIL` (not re-checked). Unused leftovers the owner
  should delete in Netlify: `GEMINI_API_KEY`, `MESSENGER_PAGE_TOKEN`, `META_APP_SECRET`, `META_VERIFY_TOKEN`.
- **Database settings:** `DATABASE_URL` = Neon **pooled** address (app). `DATABASE_URL_UNPOOLED` = direct address
  (Prisma CLI, scripts, `CREATE DATABASE`; local `.env` only). Only Netlify's **production** `DATABASE_URL` is
  Neon; deploy-preview/branch-deploy values and a leftover `DIRECT_URL` may still point at the dead Supabase.
- **Local `.env` points at the LIVE database.** Never test against it; use a temporary Neon branch. A branch is a
  copy of production, so it also contains the live `platform` registry and shop databases: test scripts must drop
  `platform` and `shop_*` on the branch (after checking the host differs from the live one) before starting.
- **Invoice design:** matched the owner's exact Excel Tech PDF format.

## 5. Key Files
**Platform (`src/lib/platform/`):** `db.ts` (names, direct/pooled URLs, pg pool), `registry.ts` (platform tables,
shop and staff CRUD, audit), `tenant.ts` (AsyncLocalStorage, per-shop client cache, `resolveShop`),
`provision.ts` (create/delete shop, support user), `public.ts` (`publicShop`), `staff.ts`, `signup.ts`, `brand.ts`,
`names.ts` (slugs), `chart-of-accounts.ts`, `tenant-schema.ts` (**generated**).
**Other libs (`src/lib/`):** `prisma.ts` (the switch), `integrations.ts` (courier keys, report settings),
`daily-report.ts`, `steadfast.ts`, `accounting.ts`, `sale-journal.ts`, `session.ts`, `auth.ts`, `password.ts`,
`reset-token.ts`, `email.ts`, `courier.ts` (`applyCourierStatus` — COD auto-settle), `settings.ts`, `shop-profile.ts`,
`search-log.ts`, `business-summary.ts`, `online-order.ts`, `nav.ts`, `format.ts`, `words.ts`, `export.ts`.
**Routes:** `src/app/api/platform/*` (login, logout, overview, shops, staff, support, settings),
`api/integrations` (+ `report-now`), `api/auth/*` (login, signup, forgot, reset, me, brand, password, logout),
`api/cron/search-daily`, `api/webhook/steadfast`, plus the POS APIs (`sales`, `purchase`, `returns`, `exchanges`,
`journal`, `money`, `kpi`, `accounts`, `reports/financials`, `config/[kind]`, `users`).
**Pages:** `src/app/platform/` (panel + login), `src/app/config/integrations/`, `src/middleware.ts`
(session needs `tid`; `/store/<slug>` rewrite; `/platform` guard).
**Components:** `Shell.tsx` (sidebar, header, change-password, support bar), `AuthForm.tsx`, `AuthBrand.tsx`,
`InvoiceView.tsx`, `ConfigCrud.tsx`, and the report/tab components.

**Database setup:** new installs need no manual steps (tables are created per shop). The old manual path
(`npx prisma db push`, `prisma/seed-accounts.ts`, `prisma/seed-starter.ts`) is only for a single database. Do **not**
run `db:seed` on a real shop (adds demo products).

## 6. Open Problems / Not built
1. **Existing shop databases are not migrated** when `schema.prisma` changes (see above).
2. **Shop creation speed / Netlify time-out** is unmeasured on the live site (about 20 s locally).
3. A paused shop's already-open session gets a plain error from most APIs (no data is exposed); the app redirects
   to login via `/api/auth/me`.
4. **Sign-up has no rate limit** (it is closed by default; opening it exposes it to abuse).
5. **Costs and responsibility:** one Neon project and one Netlify site serve all shops (free-plan limits unverified);
   the owner is responsible for everyone's data and uptime. Back up regularly.
6. Public pages and the daily report use Dhaka time for every shop.
7. Unused database tables from removed features (bot/AI) may still exist in the schema; removing them needs a
   schema change plus a migration for every shop.
8. **Customer document uploads** (NID/licence photos) need file storage (not built).
9. **SMS module** — placeholders; needs a Bangladeshi SMS gateway.
10. **Loading speed** — floor is Netlify cold starts + database round trips.

## 7. Next Steps (suggested)
1. Confirm the first daily report email arrives (new `REPORTS_SECRET`; check Netlify function logs at 03:00 UTC).
2. Write a script that applies schema changes to every shop database, before the next `schema.prisma` change.
3. Measure shop-creation time on the live site; move it to a background step if it nears the function limit.
4. Remaining placeholders by value: Warranty Claim, Rewards, Role Management, Day Book, then SMS.
5. Customer document uploads (needs a file storage choice).

## 8. Gotchas (important!)
- **Build MUST use `next build --webpack`.** Turbopack crashes on this Windows path (spaces + parens). Set in package.json.
- **Prisma transactions over the network can exceed the default timeout.** Multi-step `prisma.$transaction` needs
  `{ timeout: 30000, maxWait: 15000 }`. The shop switch supports callback and array-form `$transaction`; a query
  built inside `runWithShop` but awaited outside still goes to the right shop (the client is captured when the
  query is created).
- **Route.ts files can only export HTTP handlers + Next config** (`GET`, `POST`, `dynamic`, `maxDuration`, …).
  Helpers live in `src/lib/`.
- **Custom CSS classes must be inside `@layer components`** in `globals.css`.
- **`cookies()` is async** in Next 16. Middleware runs in **Edge** — use Web Crypto (`session.ts`), not Node `crypto`.
- **Never render `new Date()`/`Date.now()` directly in SSR'd markup** (UTC server vs UTC+6 browser → hydration
  mismatch → every `<Link>` stops navigating). Fill such values in a `useEffect` (see `Shell.tsx` `todayStr`).
- **Date inputs use `src/components/DateInput.tsx`**, not native `<input type="date">` (OS locale shows Chinese).
- **React lint rule `set-state-in-effect`:** do not call a function that sets state directly inside `useEffect`;
  inline the `fetch(...).then(...)` instead (see `src/app/platform/page.tsx`, `config/integrations/page.tsx`).
- **Files may have CRLF line endings.** Edit scripts must normalize `\r\n` before matching multi-line text.
- **Neon CLI:** once a branch has several databases, `neon connection-string` needs `--database-name neondb`.
  This PC's network to Neon is flaky (`EAI_AGAIN`); retry loops help.
- **Node/npm/netlify in Bash** work via the real paths (`/c/Program Files/nodejs/node`, and the Netlify CLI at
  `$APPDATA/npm/node_modules/netlify-cli/bin/run.js`).
- **Git:** commits need `-c user.name="Asadul Islam" -c user.email=<owner's GitHub email>` (no global identity).
  Push needs the owner's OK; credentials are cached so plain `git push` works.
- **NEVER wipe data unscoped.** The live database holds real records. Temp cleanup scripts go in
  `prisma/tmp.mts` (gitignored `prisma/*.mts`), then delete them.
- **Serialized (phone) products REQUIRE IMEIs** at purchase and sale; accessories are quantity-only.
- **Steadfast:** API base `https://portal.packzy.com/api/v1`, headers `Api-Key`/`Secret-Key`. You only control
  `cod_amount`; the shop's delivery charge (Inside Dhaka 80 / Outside 120, editable at **/config/delivery**) is
  **added to COD**. **Courier COD dues are auto-settled** (`applyCourierStatus`): on status `delivered` the
  remaining due is recorded as a CASH payment and the invoice is COMPLETED, from both the webhook and "Track
  parcel". While a parcel is out its due is hidden from Due Collection (`isCourierPending`); it reappears only if
  the parcel is returned. A returned parcel does NOT auto-restock (run a Sales Return).
- **Deploy flow (manual):** commit and push, then move `.env` out of the project folder, delete `.next`, run
  `netlify deploy --build --prod`, and put `.env` back (otherwise local settings can be bundled into the upload).
  The first attempt often fails with a transient "Failed while uploading blobs … fetch failed" — just re-run.
  Netlify injects an HTML comment that causes a harmless React #418 warning on live pages.
