# How to use this POS for your own shop

This POS (point of sale) is made for phone and accessory shops, mainly in Bangladesh.
You can run your **own copy** with your **own shop name and your own data**.

**Each shop gets its own copy and its own database. Shops never see each other's data.**

Plan about **1 to 2 hours** for the first setup. Parts 3 and 4 are a bit technical. If you are
not comfortable with a computer terminal, ask a friend or a developer to do Parts 1 to 5 once.
After that, daily use needs no technical skill.

---

## What you need

| What | Why | Cost |
|---|---|---|
| A **GitHub** account (github.com) | holds your copy of the code | free |
| A **Neon** account (neon.tech) | your database, where all your data lives | free plan to start |
| A **Netlify** account (netlify.com) | puts the POS on the internet | free plan to start |
| A computer with **Node.js 22** and **Git** | used once, to create the database tables | free |
| A **Gmail** address (optional) | emails for "forgot password" and the daily report | free |
| A **Steadfast** account (optional) | courier parcels from the POS | their prices |

Check each company's current plan limits before you rely on a free plan for a busy shop.

---

## Part 1. Get your own copy of the code

1. Sign in to GitHub.
2. Open https://github.com/Asadulislam37/Excel-Tech-POS-app
3. Click **Fork**, then **Create fork**. You now have your own copy under your account.

The code is public, but **your data and passwords are never in it**. Never type a password, key or
database address into any file you push to GitHub.

---

## Part 2. Create your database (Neon)

1. Sign in to neon.tech and click **New project**. Give it your shop name.
2. Leave the region on the default (AWS US East 2). This is the same region Netlify uses, so it is fast.
3. On the project page, click **Connect**. You need **two** addresses:
   - **Pooled** address: switch **Connection pooling** ON, then copy it. The host has `-pooler` in it.
     This is your `DATABASE_URL`.
   - **Direct** address: switch **Connection pooling** OFF, then copy it. This is your `DATABASE_URL_UNPOOLED`.
4. Keep both safe, like passwords. Do not send them to anyone.

---

## Part 3. Create the tables (one time, on a computer)

> **Newer versions do this by themselves.** Each shop's tables are created automatically when the shop is created (see `PLATFORM-GUIDE.md`). You can skip the `db push` and `seed` steps below and go straight to Part 4; you only need `DATABASE_URL` and `AUTH_SECRET`.

Install **Node.js 22** (nodejs.org) and **Git** (git-scm.com) if you do not have them.

Open a terminal and run these one at a time. Use your own GitHub name instead of `YOUR-NAME`.

```powershell
git clone https://github.com/YOUR-NAME/Excel-Tech-POS-app.git my-pos
cd my-pos
npm ci
```

Create a file named `.env` inside the `my-pos` folder with these two lines, using your two Neon addresses:

```
DATABASE_URL="paste the pooled address here"
DATABASE_URL_UNPOOLED="paste the direct address here"
```

Then run:

```powershell
npx prisma generate
npx prisma db push
npx tsx prisma/seed-accounts.ts
npx tsx prisma/seed-starter.ts
```

What these do: create all tables, add the chart of accounts, and add one starting outlet and the units pcs, box and set.

**Do not run `npm run db:seed`.** It adds demo products and fake IMEIs from the original shop.

The `.env` file is private. It is already ignored by Git, so it will not be pushed. Delete it from the computer when you are done, or keep it safe.

---

## Part 4. Put the POS on the internet (Netlify)

1. Sign in to netlify.com. Click **Add new project** (some pages say **Add new site**), then **Import an existing project**, then **GitHub**.
2. Pick your fork `Excel-Tech-POS-app`. Netlify reads the build settings from the project, so do not change them.
3. **Before you deploy**, open **Environment variables** and add these two:

| Name | Value |
|---|---|
| `DATABASE_URL` | the **pooled** Neon address from Part 2 |
| `AUTH_SECRET` | a long random text, at least 40 characters. See below |

To make a random `AUTH_SECRET`, run this in a terminal and copy the result:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Keep `AUTH_SECRET` private. If you lose it or change it, everyone is signed out (no data is lost).

4. Click **Deploy**. When it finishes (a few minutes) you get an address like `https://your-name.netlify.app`.
   You can rename it in **Project configuration**, and add your own domain in **Domain management**.

Whenever you add or change an environment variable in Netlify, **deploy again** so it takes effect.

---

## Part 5. Create the owner account (do this first, right away)

1. Open `https://your-name.netlify.app/signup`.
2. Sign up with your name, email and a strong password.

**The very first sign-up creates the first shop, and its owner also becomes the platform owner.** After that, sign-up closes for everyone, until the platform owner opens it in the Platform panel (`/platform`).
So do this **immediately**, before you share the address with anyone.

---

## Part 6. Make it your shop

Sign in, then use the left menu.

1. **Configuration → Shop Profile**: your shop name, short line under the name, address, phone,
   website, footer note, invoice terms and logo. This appears on invoices, the online store and
   emails. You can choose to print the shop header on invoices.
2. **Configuration → Outlet**: rename "Main Outlet" to your shop name and add your address.
3. **Configuration → Delivery Charge**: set the charge inside and outside your main city.
4. **Configuration → User Management**: add your staff and choose their roles. Only an admin can do this.
5. **Configuration**: add your **Brand, Category, Color, Size, Unit, Warranty** and **Supplier** lists.
6. **Accounting → Chart Of Account Opening**: enter your opening cash, bank and mobile-money balances.
7. **Inventory → Product List**: add products.
   - **Phones** are tracked by IMEI. Every phone needs its IMEI when you buy and when you sell.
   - **Accessories** are tracked by quantity.
8. **Purchase** (or **Stock Entry**): bring your stock in.
9. **Sales → Create Invoice**: start selling. Choose Cash, bKash, Nagad, Rocket, Card or Bank,
   split payments, or sell on due.
10. To show a product in your **online store** (`/shop`), open **Inventory → Product List**, open the **⋯** menu on the product and choose **Show in online shop**.

---

## Part 7. Optional extras

### Email (forgot password and daily report)
Without email, staff cannot reset a forgotten password by themselves. Add these in Netlify, then deploy again:

| Name | Value |
|---|---|
| `SMTP_HOST` | `smtp.gmail.com` |
| `SMTP_PORT` | `465` |
| `SMTP_USER` | your Gmail address |
| `SMTP_PASS` | a Gmail **App Password** (Google Account, Security, 2-Step Verification, App passwords). Not your normal password |
| `MAIL_FROM` | optional, the "from" name and address |

### Daily report email
Every day at 9:00 AM Dhaka time the POS can email you yesterday's website search demand and today's sales.
Add `REPORTS_SECRET` (a long random text, made the same way as `AUTH_SECRET`). Email settings above are also needed.
Then, in the POS, open **Configuration > Courier & Report**, tick **Send me the daily report** and enter the email address. (`REPORT_EMAIL` still works for the original shop.)

### Steadfast courier
Open **Configuration > Courier & Report** in the POS and enter the API key and secret key from your Steadfast portal. They are checked and stored encrypted for your shop only.
The page also shows the webhook address to put in the Steadfast portal. Then you can create and track parcels from **Sold History**.
(The old `STEADFAST_API_KEY` / `STEADFAST_SECRET_KEY` variables still work for the original shop.)

### Your own website
If you have a separate website, it can read your products and live stock from your POS. See
`WEBSITE-INTEGRATION.md`.

---

## Keeping your data safe

- Your data is in Neon. Look at Neon's **Backups / Restore** page and learn how far back you can restore on your plan.
- Use a strong, different password for GitHub, Neon, Netlify and the POS. Turn on 2-step sign-in for each.
- Never share `DATABASE_URL`, `AUTH_SECRET` or other keys. If one leaks, make a new one in the provider's website, change it in Netlify, and deploy again.
- Make a staff account for each person. Do not share the owner login.

---

## Getting updates later

When the original project improves, open your fork on GitHub and click **Sync fork**, then **Update branch**.
Netlify rebuilds your site by itself. If a release says it changes the database tables, run
`npx prisma db push` again on your computer (Part 3) and read what it says before you accept it.

---

## Good to know

- Made for **Bangladesh**: Taka (BDT), bKash/Nagad/Rocket, Steadfast courier, "inside / outside Dhaka" delivery, and the daily report uses Dhaka time.
- Not finished yet (they show a "coming soon" page): SMS, Warranty Claim, Rewards, Role Management, Day Book. Customer document photo upload is not built.
- It does not include any AI or chat bot.
- It is **free for everyone** under the MIT License (see `LICENSE`). There is no fee and no warranty.
- You pay your own hosting. You own your own data.

---

## If something goes wrong

| What you see | What to do |
|---|---|
| "AUTH_SECRET is not set" | Add `AUTH_SECRET` in Netlify and deploy again. |
| Pages show an error or never load | `DATABASE_URL` is wrong or missing in Netlify. Use the **pooled** address, then deploy again. |
| "No outlet configured. Run the seed script first." | Run `npx tsx prisma/seed-starter.ts` (Part 3). |
| A command in Part 3 shows an error about the network or a missing table | Wait one minute and run the same command again. The four commands are safe to run twice. |
| Sign-up says "Registration is closed" | An owner account already exists. Sign in, or ask that admin to add you in User Management. |
| "Forgot password" does not email | Email is not set up. See Part 7. |
| Deploy fails with "uploading blobs" | A temporary Netlify error. Click **Retry deploy**. |
| You changed a setting and nothing changed | Deploy again in Netlify. |
