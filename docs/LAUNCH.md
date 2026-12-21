# Launch checklist (online-only start)

## 1. Environment variables (Vercel → Settings → Environment Variables)

| Variable | What it is |
| --- | --- |
| `DATABASE_URL` | Production Neon connection string. Use a **separate** database from development. |
| `AUTH_SECRET` | Long random string (`openssl rand -base64 32`). **Required**: with none set, sign-in refuses to work. |
| `NEXT_PUBLIC_APP_URL` | Your live site, e.g. `https://defoodies.com` (used in emailed links). |
| `PAYSTACK_SECRET_KEY` | **Live** secret key (`sk_live_…`). |
| `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` | **Live** public key (`pk_live_…`). |
| `RESEND_API_KEY` | Resend API key. |
| `MAIL_FROM` | e.g. `De-Foodies City Hub <orders@defoodiescityhub.com>`. The domain must be verified in Resend (Domains → add the DNS records), otherwise emails only reach you. |
| `MAIL_REPLY_TO` | Optional. Where customer replies go, e.g. your Zoho inbox `support@defoodiescityhub.com`. Resend only sends mail; it can't receive it. |
| `BLOB_READ_WRITE_TOKEN` | Vercel → Storage → create a Blob store → connect to the project. Needed for dish photo uploads. |
| `NEXT_PUBLIC_META_PIXEL_ID` | Optional. Meta Events Manager → your dataset (pixel) ID, digits only. Turns on Facebook/Instagram ad tracking: page views, dish views, add to cart, checkout started, purchase. Empty = no Meta script at all. |
| `META_AD_ACCOUNT_ID` | Optional. Your ad account ID (Business Settings → Ad accounts), digits only. With the token below, shows ad spend and results per campaign on Admin → Marketing. |
| `META_ADS_ACCESS_TOKEN` | Optional, secret. Business Settings → Users → System users → add one (Employee role), give it the ad account (View performance), then Generate token with only `ads_read`. Pick "Never" for expiry. Never put it in a `NEXT_PUBLIC_` variable. |
| `META_GRAPH_VERSION` | Optional. Meta API version, default `v25.0`. Only change it if Meta retires that version. |
| `CRON_SECRET` | Long random string. Only needed once meal-prep subscriptions are switched on. |

### Coming-soon pre-orders (all optional except the first two)

While `COMING_SOON=true`, the public site is one page where people can already build an order, pay, and message you on WhatsApp.

| Variable | What it does |
| --- | --- |
| `COMING_SOON` | `true` shows the pre-order page everywhere public. Remove it (or set `false`) on opening day. Staff can still sign in. |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | Your business WhatsApp, digits only with country code, e.g. `2348031234567`. Without it, the "Send my order on WhatsApp" button is hidden. |
| `PREORDER_AREAS` | Comma-separated delivery areas for the dropdown, e.g. `Ikeja,Yaba,Lekki`. Empty = customers type their area. |
| `OPENING_NOTE` | Shown as "Opening mid-January". Leave empty to promise no date. |
| `FOUNDING_SPOTS` | e.g. `100`. Shows a real "spots left" counter and "Founding order #n" on the stamp. Empty = no counter. |
| `FOUNDING_PERK` | The perk in plain words, e.g. `Free delivery on your first order`. Display only: you honour it by hand. |
| `PREORDER_ALERT_EMAIL` | Optional. Emails you each time a pre-order is paid. |
| `ORDER_ALERT_EMAIL` | Emails the team each time a normal order is paid: customer, items, how it's fulfilled, where it came from, plus a button that opens WhatsApp with a confirmation to the customer already typed. Separate several addresses with commas, e.g. `owner@gmail.com,kitchen@gmail.com`. Empty = no alert. |

**Opening day:** go to `/admin/preorders` → **Send all to the kitchen**, then remove `COMING_SOON`. Paid pre-orders sit in the "held" state until you do this, so they never clutter the kitchen screen early. To refund one, open it in Orders and cancel it.

### Delivery pricing (Chowdeck + Google)

| Variable | What it is |
|---|---|
| `CHOWDECK_SECRET_KEY` | Chowdeck dashboard → Settings → Developers |
| `CHOWDECK_MERCHANT_REF` | Same page (looks like `ref_…`) |
| `GOOGLE_MAPS_API_KEY` | Google Cloud key with **only the Geocoding API** enabled. `API_KEY` is also read, but the clearer name is preferred |
| `KITCHEN_LOCATION` | Optional, from before branches. Rider pickup point of the **main** branch as `latitude,longitude`, used only while that branch has no map pin. Better: pin every branch on **Admin → Branches** (Find on map) and remove this |
| `OWN_RIDER_BANDS` | Optional. Our own rider's price by road distance from the kitchen, as `km:fee` pairs. Default `5:2000,10:3500,20:4500,*:5500` (`*` = any distance further). Drop the `*` band to stop offering our rider past the last distance; `off` hides our rider. Customers see this next to Chowdeck's live price and choose |

How it works: the customer types the full address and presses **Search**. That is the only time Google is called, and only for an address nobody has searched in the last 30 days: answers are cached in the customer's browser, in server memory and in the `AddressLookup` table (30 days is the most Google's terms allow). Max 15 Google searches per visitor per 10 minutes; cached answers don't count. Chowdeck then quotes the fee for that exact point; the server quotes again when the order is created and saves the fee on the order. If Chowdeck or Google is down the customer pays the standard ₦1,500 instead of being blocked. With either key missing, delivery stays at the flat ₦1,500.

Booking riders: in `/admin/orders`, open a paid delivery order → **Book Chowdeck rider** (when the food is nearly ready). Older orders without a map point show **Find address on map** first. **Check rider status** refreshes Chowdeck's status.

### Takeaway packs

No settings needed. Delivery and pickup orders pay for packs; dine-in never does:

- Combos and spaghetti plates: ₦400 each. Turkey Rice Feast: ₦600 (pack + salad container). Salad: ₦200.
- Loose items (rice by the scoop, proteins, plantain, stew) share **one** ₦400 pack per order.
- Change any dish in `/admin/catalog` → edit → "Takeaway pack charge per portion" (empty = automatic, 0 = no pack).
- Packs are shown as their own line and are not taxed (VAT is on the food). The rule lives in `constants/pricing.ts`.

### Marketing: analytics, promo codes, referrals

No env vars needed. Everything is under `/admin/marketing`.

- **Where orders come from:** paid orders and food sales by source and campaign. Make the links you post with **Make a link to post**; untagged WhatsApp links count as "Direct / unknown". Tracking starts with the first order after this is deployed.
- **Visitor numbers:** Vercel → project → **Analytics** → Enable, then redeploy. No cookies. Staff pages, tracking tokens and codes are removed before anything is sent (`lib/page-view.ts`).
- **Promo codes:** created by an admin. Percent or naira off the food only (VAT is charged on what's left; packs and delivery stay full price), never more than 90% of the food. Limits count paid orders; an unpaid order holds its use for 30 minutes. A customer is recognised by account, email or phone. A customer's older unpaid order with a code is cancelled when they order again; if it gets paid anyway, the automatic refund applies.
- **Referrals:** **off until you turn them on.** The friend's first order is cheaper; the customer is emailed a one-time code when that order is marked delivered.
- A link ending in `?code=JOLLOF10` applies the code at checkout by itself.

## 2. Set up the live database (once)

```
# with DATABASE_URL pointing at the PRODUCTION database
npx prisma db push
OWNER_EMAIL=you@example.com OWNER_NAME="Your Name" OWNER_PASSWORD="a-long-password" pnpm db:bootstrap
pnpm db:menu
```

`db:bootstrap` creates the kitchen branch and your System Admin login. Do **not** run `db:seed` on production (it adds `@defoodies.test` logins).

`db:menu` loads the food menu (`constants/seed-menu.ts`) with the photos in `public/menu/`. It is safe to run again: dishes already there keep their price and photo, so change those in `/admin/catalog`.

## 3. Paystack dashboard

- Settings → API Keys & Webhooks → **Webhook URL**: `https://YOUR-SITE/api/webhooks/payment`
- Switch the account to live and complete Paystack's business verification.
- Settings → Preferences → who pays Paystack's fee. If **customers** pay it, they are charged more than the total on their receipt (about ₦690 extra on a ₦38,480 order). Choose the business if the receipt total should be exactly what they pay.

## 4. First login, in this order

1. Sign in at `/login` with the owner account → `/admin`.
2. **Dishes** (`/admin/catalog`): check the loaded menu, prices and photos.
3. **Team** (`/admin/staff`): add kitchen staff and delivery agents (they get an email to set a password).
4. **Overview**: make sure the branch is open.
5. Place a real ₦ test order, follow it through kitchen → delivery, then cancel one paid order to check the refund.

## 5. Switched off on purpose

- **Pickup and Dine-in**: off until you have a physical space. Turn on at `/admin/features` (System Admin).
- **Meal-prep subscriptions**: off ("Coming soon") until you release it at `/admin/features`.

## Known limits

- Made-to-order soups and catering are requests, not orders: nothing is paid on the site. They appear under **Soup requests** and event leads in `/admin/preorders`. The forms are on `/soups` and `/catering`, which stay live in coming-soon mode (without the cart) and after launch.
- WhatsApp is click-to-chat: nothing is sent automatically. The customer taps Send on their pre-written message, and you tap "WhatsApp" next to any order or lead in `/admin/preorders`. The official WhatsApp Business API (automatic messages) needs Meta approval and can be added later.
- Pre-orders for the same phone number replace each other while unpaid, so retrying never piles up duplicates. A pre-order is a guest order: it has no customer account.

- The live stream between payment and kitchen only works inside one server process, so the kitchen and delivery screens also refresh every 10 to 30 seconds. New orders can take up to ~10 seconds to appear.
- Dish photos must be uploaded with the Upload button (or hosted on Cloudinary/Unsplash). Other image hosts are rejected so they can't break the menu.
- Staff accounts are not tied to a branch yet. With one kitchen that doesn't matter.

### Kitchen screen

`/admin/kitchen` shows a countdown on every card. Each order is promised within 60 minutes of payment: start cooking within 5 minutes, the card turns amber with 10 minutes left and red once it's late. Press **Turn on sound** once on the kitchen tablet (browsers block sound until someone taps). It beeps for new orders and when a card needs attention. Keep the tablet's screen awake, and leave the tab open in front.

### Emails: logo and pictures

Email apps such as Gmail load the logo and dish photos from `/assets/...` on our site. `next.config.ts` sends `Cross-Origin-Resource-Policy: cross-origin` for that folder only. Without it the logo shows as a broken image.

### Branches (e.g. a weekend-only Festac kitchen)

Add and edit kitchens on **Admin → Branches**: name, address, kitchen phone (riders call it), map pin (**Find on map**), the days it cooks and its hours. "Last orders" is the closing time: no new cook-now orders after it.

What customers see:
- **Delivery:** no branch to pick. When they search their address, the order goes to the nearest kitchen that is open and has every dish in their cart, and it's priced from there ("about 2 km from our Festac kitchen"). If a nearer kitchen is closed today, they get one extra choice: **Now** from the open kitchen, or **Saturday at 10am** from the nearer one (cheaper delivery). "Now" is picked by default. Late at night, when every kitchen is closed, they can order ahead for the kitchen that opens first.
- **Pickup:** every branch as a card, with "Open now" or "Opens Saturday at 10am". A closed one can still be chosen: the order is cooked when it opens.
- The server checks the kitchen and the hours again when the order is placed. If a kitchen closed while they were paying, they're asked to choose again and aren't charged.

Cook-later orders: they wait under **Coming up** on the kitchen screen and join the queue, with their own countdown and alarm, at the scheduled time. Admin orders show a purple **COOK SAT…** tag, and the emails and the tracking page tell the customer when cooking starts.

Dishes per branch: on **Menu & Pricing**, switch off what a branch doesn't cook. Orders with that dish then go to a kitchen that has it. Keep prices the same at every branch: the menu and cart show the main branch's prices.

Teams: on **Team**, link each person to their branch. Kitchen staff and riders linked to Festac see only Festac's orders (kitchen screen, deliveries, live updates). "All branches" sees everything.

After deploying, run `npx prisma db push` once on each database (new fields: branch hours, the staff member's branch, an order's scheduled time).
