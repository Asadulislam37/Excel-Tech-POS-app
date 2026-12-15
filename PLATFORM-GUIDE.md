# Running one POS for many shops

This is for the person who runs the POS for other people (the platform owner). Each shop gets its own **private database** and its own shop name. Shops never see each other's data. You and your support team can open any shop to help it.

## How it works

- One website, one app. Each shop signs in with its own email and password.
- The email decides which shop a person belongs to, so **an email can belong to only one shop**.
- Every shop has its own database on your Neon account (created automatically in about 20 seconds).
- Each shop has an online store at `/store/<shop-name>`.

## Platform panel

Open `/platform` (separate sign-in from the shops).

- **First time:** sign in with the email and password of the admin of your original shop. That account becomes the platform owner.
- **Add a shop:** type the shop name, owner name, owner email and a first password. Tell the owner, and ask them to change the password.
- **Let anyone create a shop:** tick the box. Then people can sign up at `/signup`. Leave it off if you only want to add shops yourself.
- **Help a shop:** press **Help** on its row. You open the shop as the "Support Team" admin for 2 hours. A yellow bar shows you are in support mode, and every visit is recorded in Recent activity.
- **Pause / resume:** a paused shop cannot sign in and its store is closed. Data is kept.
- **Delete:** only a paused shop, and you must type its short name. This removes all its data and cannot be undone.
- **Support team:** add staff who can use the panel. Remove them when they leave.

## Good to know

- You pay the Neon and Netlify bills for all shops, and you are responsible for their data and uptime. Back up regularly.
- **Courier (Steadfast):** each shop adds its own keys in **Configuration > Courier & Report**. The keys are checked with Steadfast, then stored encrypted in that shop's own database. A shop with no keys cannot send parcels. The original shop can keep using the server's `STEADFAST_*` variables. For automatic delivery updates, the shop puts the webhook address shown on that page into its Steadfast portal.
- **Daily report:** each shop turns it on and chooses where it goes in the same page. Mails are sent through the one mail account you set up (`SMTP_*`), so shops need no email setup. The original shop keeps using `REPORT_EMAIL` until it saves its own address. The daily run needs `REPORTS_SECRET`.
- Report times and "today" use Dhaka time for every shop.
- If you change `prisma/schema.prisma`, run `npm run platform:schema` so new shops get the new tables. Existing shops are not changed automatically.
- Do not put secrets in this repository (it is public). Keep them in your host's settings.
