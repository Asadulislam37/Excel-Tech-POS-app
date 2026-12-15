# Excel Tech — AI Assistant Handoff

_Last updated: 2026-12-15._

**The customer chat bot is no longer part of this app.** The owner built the bot separately, so the
website chat widget, `chat-embed.js`, the Messenger / WhatsApp / Instagram webhooks, the customer agent
and the Train AI Chatbot page were removed. They remain in git history.

## What is still here

- **Owner assistant** (POS → AI Assistant, admin/manager): sales, profit, low and dead stock, top
  products, stock look-up, Taobao/Pinduoduo sourcing price, website search demand.
- **Sourcing price settings:** Configuration → AI & Sourcing.
- **Website search tracking and daily email** (03:00 UTC / 09:00 Dhaka).
- **Public API** that another site or bot can read: `GET /api/public/products`,
  `GET|POST /api/public/stock`, `POST /api/track/search`. See `WEBSITE-INTEGRATION.md`.

Database and deploy details: `HANDOFF.md`.

## Notes

- Model: `gemini-flash-latest` (use `-latest` aliases). Not re-tested since the move to Neon.
- The owner's PC cannot reach Gemini (geo-blocked); test the assistant on the deployed site.

## Netlify env vars

- **Used:** `GEMINI_API_KEY`, `REPORTS_SECRET`, `REPORT_EMAIL`, `SMTP_*`.
- **Optional:** `GEMINI_OWNER_MODEL`, `STOREFRONT_URL`, `CORS_ALLOW_ORIGIN`.
- **No longer used here, safe to delete:** `MESSENGER_PAGE_TOKEN`, `META_APP_SECRET`, `META_VERIFY_TOKEN`.
- **Change `REPORTS_SECRET`:** earlier versions of this file published it and it remains in git history.
  `META_VERIFY_TOKEN` was published too; change it wherever the separate bot still uses that value.

## Code map

- Assistant: `src/lib/agent/` (run.ts, tools.ts, owner.ts, gemini.ts, metrics.ts).
- Page and route: `/assistant`, `src/app/api/assistant/`.
