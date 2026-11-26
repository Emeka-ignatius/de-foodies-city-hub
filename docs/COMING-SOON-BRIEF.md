# De-Foodies City Hub: Coming-Soon Page Brief

**Who this is for:** a designer/creative-developer AI (Claude on the web) that will propose and build the coming-soon experience for this product's domain.
**What you must deliver:** see section 11. Short version: 3 distinct visual concepts, then full paste-ready code for the one I pick.
**Not a normal coming-soon page.** No bland logo + countdown + email box. The page should make someone *feel* the food and the product before it exists, and be memorable enough to share.

---

## 1. The business in one paragraph

De-Foodies City Hub is an **online-first Nigerian food business**. Customers browse a real menu of home-style Nigerian dishes (Jollof rice, Egusi soup, Suya, Pounded yam, Ofada rice and Ayamase stew…), customise a dish, pay online in naira, and **watch their order move live from "Confirmed" to "Delivered"**, the way you'd track a parcel. It launches **delivery-only**. A physical restaurant (pickup and dine-in) comes later; the software for that is already built but switched off. Later features: **event catering** (weddings, corporate, birthdays, wakes) and **weekly/monthly meal-prep subscriptions**.

- **Name:** De-Foodies City Hub
- **Tagline (current site copy):** "Authentic Nigerian Food, Delivered Fresh."
- **Currency:** naira, written `₦6,500`.
- **Country / audience:** Nigeria; urban, mobile-first, many on mid-range phones and uneven data. City/area of operation: **[TO CONFIRM]**.
- **Not fine dining.** Practical, home-style, generous, proudly Nigerian.

## 2. Brand voice (hard rules from the product's own design docs)

- **Plain and direct.** Say "Add to cart", "Choose your protein", "We're opening soon".
- **Never** use: "indulge", "elevate", "curated culinary journey", "effortless indulgence", "unforgettable experience", "luxury", "gourmet".
- **Real dishes only, real names:** Jollof Rice, Egusi Soup, Efo Riro, Ogbono Soup, Chicken Stew, Beef Stew, Amala, Pounded Yam, Semovita, Moi-Moi, Suya, Zobo, Chapman, Fried Plantain (Dodo). Never invent poetic dish names.
- **Real units with prices:** soups by the **litre**, proteins by **piece**, swallow by **wrap/portion**, rice by **plate**.
- Warm, confident, a little playful (the logo is hand-lettered and bubbly), never corporate.
- Naija flavour in the language is welcome if it stays natural and readable (no forced slang, no pidgin that needs decoding).

## 3. Visual identity

### Colours (final; do not substitute)
| Role | Hex | Use |
| --- | --- | --- |
| **Primary / brand base** | `#590202` | Deep maroon. Nav bar, footers, hero surfaces, buttons on white. |
| **Secondary / accent** | `#F29F05` | Amber. Highlights, active states, badges, glows, the logo colour. |
| **Page background (app)** | `#FFFFFF` | The ordering site is white with a maroon nav. |
| Text on white | `#2A0505` | Near-black maroon. |
| Muted text on white | `#6B4A47` | |
| Tinted panels (on white) | `#F7EEEA`, `#EEDFD9` | |
| Cream text on maroon | `#FBEFE6` | |
| Muted text on maroon | `#E2C3B5` | |
| Lifted maroon surfaces | `#680E0E`, `#7A1E1C`, `#8C302C` | Cards on maroon. |
| Darker maroon | `#4A0101`, `#2D0101` | Depth, gradients, vignettes. |
| Amber hover / deep | `#D98C00`; lighter amber `#FFB733` | |
| Warm caution yellow | `#CCC460` | "Prep time" / "Sold out" badges only. |

Contrast already checked: cream on maroon ≈ 11:1, dark text on amber ≈ 8.7:1, amber on maroon ≈ 6.8:1. **Amber text on white fails contrast**, so on white use maroon for text and keep amber for fills.

The coming-soon page may be **fully maroon**, **fully white**, or **split/transitioning** between them. Your call, justify it. The live site is white with a maroon nav, so a maroon coming-soon page that "opens" into white is a nice story.

### Typography
- **Montserrat** (800/900) for headlines and dish names. **Inter** for body, labels, prices. Prices use **tabular numerals**.
- Both are already loaded via `next/font`; use CSS vars `var(--font-montserrat)` / `var(--font-inter)` or the class `font-heading`. Do not add other font files.

### Shape and feel
- Rounded: cards 16–24px radius, pills fully rounded, buttons 12–16px. Soft shadows, no harsh borders.
- Existing UI uses a "bento grid" of food cards and glassy floating bars. Familiar, friendly, app-like.

### Logo
- File: `/assets/de-foodies-logo-trimmed.png` (3050 × 1380, transparent PNG, **amber `#F29F05` artwork**). The untrimmed original is `/assets/de-foodies-logo.png` (3994 × 2143, same art with a lot of empty padding; don't use it directly).
- It is a **hand-lettered, bubbly wordmark**: a chef's hat outline sits over "De-Foodies", with "City Hub" on a second line, slightly rotated upward to the right.
- It is amber-only, so it **works on maroon, and is weak on white** (low contrast). Place it on maroon/dark, or ask me for a maroon variant if you want it on white.
- You may recolour or animate it (e.g. the hat, the letters drawing in), but keep it recognisably the same mark. If you want an SVG version for line-draw animation, say so and describe what you need; I can have it vectorised.

## 4. What the product actually is (so the page can reference the real thing)

### The customer journey (and the page can echo any of these moments)
1. Land on the menu. Category pills: **All Menu · Soups & Stews · Rice Dishes · Swallow · Proteins · Sides · Drinks · Combos & Feasts**.
2. Tap a dish, a detail sheet opens with options (e.g. Spice Level: *Standard Smoky* / *Extra Fiery Ayamase +₦500*), quantity, price.
3. Add to cart. A floating maroon cart bar shows "3 items in cart · ₦9,500 · Checkout".
4. Checkout: delivery address, phone, pay online with Paystack (card; other Paystack methods depend on the account settings).
5. **Live order tracking**, the signature feature. A horizontal stepper: **Confirmed → Preparing → Ready → Out for delivery → Delivered**, with a live map panel and an "arriving in ~15 mins" estimate. No refresh needed; it updates itself.
6. An itemised receipt and a support button. Emails exist for password setup, cancellations/refunds and (later) meal-plan billing.

### Behind the scenes (good visual material: "the kitchen is real")
- **Kitchen screen:** a live queue of order tickets that cooks tap "Preparing → Ready".
- **Rider screen:** big mobile cards with the address, a call button and "Take this delivery → Out for delivery → Delivered".
- **Admin:** menu, prices, team, orders, refunds.

### Pricing facts (real)
- Flat **₦1,500 delivery** fee. VAT **7.5%**. Prices are per litre / piece / wrap / plate.

### Real menu sample (names, prices and units are real starter data)
| Dish | Price | Unit | Category |
| --- | --- | --- | --- |
| Ofada Feast Combo (Ofada rice, 1L Ayamase stew, 2 assorted meats, fried plantain, chilled zobo) | ₦6,500 | combo | Combos & Feasts |
| Smoky Party Jollof Rice ("firewood smoky", tomato & red pepper base) | ₦3,000 | plate | Rice Dishes |
| Egusi Soup (melon seed, palm oil, stockfish, crayfish, leafy veg) | ₦2,500 | litre | Soups & Stews |
| Efo Riro (rich vegetable stew) | ₦3,200 | litre | Soups & Stews |
| Prime Beef Suya Skewers | ₦4,500 | portion | Proteins |
| Crispy Fried Chicken Wings (8pcs) | ₦5,000 | 8 pcs | Proteins |
| Pounded Yam | ₦800 | wrap | Swallow |
| Abula Special (Amala with Gbegiri & Ewedu) | ₦4,800 | portion | Swallow |
| Fried Plantain (Dodo) | ₦1,500 | portion | Sides |
| Peppered Moi-Moi Leaf Special | ₦1,800 | wrap | Sides |
| Chilled Zobo Infusion | ₦1,200 | litre | Drinks |

Prep times are 15–20 minutes. (Final menu and prices will be set by the owner before launch; treat these as representative.)

### What is coming after launch (can be teased, but label honestly)
- **Event catering:** "Order catering for your event." Corporate events, weddings, birthdays, office lunches, wakes/memorials. Request-a-quote.
- **Weekly meal plans:** "Weekly meal plans, sorted." Pick your meals, set your schedule; pause, skip or cancel any time. Shown as *Coming soon* on the site today.
- **Pickup & dine-in** once the physical space opens.

## 5. Brand story hooks (raw material for the concept)

- The product is a **live tracker**: a progress journey from "order placed" to "at your door". The coming-soon page *is* the same journey with the final step still pending. (See concept seed A.)
- The kitchen works from **order tickets**. The page could be a ticket that prints/fills in.
- Food **sound, heat and smell** words: sizzle, smoky, firewood, steam, pepper, palm oil, bubbling stew.
- "City Hub": a gathering point; a hub where Nigerian city food comes together.
- It is **online first, restaurant later**: the "doors aren't open yet, but the kitchen is warming up".

## 6. Concept seeds (starting points, not requirements. Propose better.)

- **A. The tracker that hasn't finished.** The real five-step tracker (Confirmed → Preparing → Ready → Out for delivery → Delivered). Steps fill in as the visitor scrolls/waits, ending on a pulsing final step: "Opening soon". Ties directly to the signature feature.
- **B. The kitchen ticket.** A paper order-ticket slides out of a printer, line items type in (real dishes, real prices), the total ticks up, then stamps **"OPENING SOON"**. The email box is the "name for the order".
- **C. Heat & steam.** Full-maroon stage; amber light rises like a flame/heat shimmer; steam wisps rise off a pot; the logo "cooks" in. Dish names bubble up one at a time.
- **D. The menu board / buka sign.** A hand-painted street-food menu board that gets "painted in" letter by letter, each dish and price appearing like a chalk/paint reveal, with the maroon/amber palette.
- **E. Ingredient marquee.** Oversized type scrolling the real dish names (Jollof · Egusi · Suya · Amala · Ofada…) like a ticker, with one interactive element (hover/tap pops a dish).
- **F. Doors opening.** Two maroon panels (the doors) that part to reveal the white site's menu behind, on a timer, scroll or a tap. A metaphor for the launch.

Pick or combine; originality is encouraged. What matters is that it is **ownable to this brand** (maroon + amber, hand-lettered logo, real Nigerian dishes, live tracking).

## 7. What the page must contain

1. The logo (see section 3).
2. A headline and one supporting line (copy bank in section 9).
3. **Email capture** ("Tell me when you open"): the form can be designed now; backend contract in section 10.
4. A clear statement that it is **opening soon**. Launch date: **[TO CONFIRM, leave as a clearly marked placeholder or omit; do not invent a date]**.
5. Social/contact links as placeholders: Instagram **[handle TBD]**, WhatsApp **[number TBD]**, email **[TBD]**.
6. A very small footer line: © De-Foodies City Hub. (Optionally "Powered by WebSync", linking to https://www.websync.com.ng, which is the existing site-footer credit.)
7. Optional: a subtle "staff sign in" link to `/login` (the owner and staff use it during the coming-soon period).

## 8. What to avoid

- A generic centred logo + date + email box with nothing else.
- Stock "fine dining" imagery: white tablecloths, plated micro-portions, cutlery flat-lays, dark moody restaurant interiors.
- Fake countdowns to an invented date, fake "join 2,000 foodies!" social proof, fake testimonials.
- Anything claiming a specific city, delivery time or price that is not in this brief.
- Heavy video (more than 1 MB), autoplay audio, cursor-hijacking, scroll-jacking that traps the user.
- Purple/lavender (the old palette; fully retired) or any colour outside section 3.

## 9. Copy bank (reuse or improve, keeping the voice rules)

- Headlines: "Opening soon." · "The kitchen's warming up." · "Real Nigerian food. Almost ready." · "Jollof, Egusi, Suya and more, coming to your door." · "Good food is on its way."
- Support lines: "Authentic Nigerian food, delivered fresh." · "Order online, watch it cook, track it to your door." · "Be first to order when we open."
- Email prompt: "Tell me when you open" · "Get a message the minute we open."
- Email button: "Notify me" · "Count me in".
- Success: "You're on the list. We'll message you the minute we open." · Error: "That email doesn't look right. Check it and try again."
- Micro-copy ideas: "Order placed → Preparing → On the way → At your door", "Fresh, hot, tracked."

## 10. Technical constraints (the code must run in this exact setup)

- **Stack:** Next.js **16** (App Router), React **19**, TypeScript, **Tailwind CSS v4**. Animation libraries **already installed:** `gsap@3.15` and `@gsap/react`. Prefer these or plain CSS/SVG. **Do not add new dependencies** (no framer-motion, three.js, lottie, etc.) unless you can show it's essential and tiny.
- **Where it goes:** replace the file `app/coming-soon/page.tsx` (a server component may import a `"use client"` component). It is shown at *every* public URL via a rewrite while `COMING_SOON=true`. The site's nav, cart and footer are **not** rendered on this page: you own the full viewport.
- **Important scrolling quirk:** the page does not scroll on `window`. The layout is `body { height: 100dvh; overflow: hidden }` with an inner scroll container `.app-shell-content { overflow-y: auto }`. So `window` scroll events and GSAP ScrollTrigger default to the wrong element. Either design the page as **a single screen with no scrolling** (preferred), or use `scroller: ".app-shell-content"` for ScrollTrigger and avoid relying on `window.scrollY`.
- **Design tokens available as CSS variables:** `--brand-primary` (maroon on white pages), `--brand-secondary` (#F29F05), `--brand-bg`, `--brand-on-surface`, etc. Adding the class `theme-maroon` to an element flips the tokens to the maroon-surface set (maroon bg, cream text, amber accent). You can also just use the hex values from section 3.
- **Images:** `next/image` is configured for local `/public` files plus `images.unsplash.com`, `res.cloudinary.com`, `*.public.blob.vercel-storage.com`. No other hosts. Prefer **inline SVG and CSS** over photos; keep any photo under ~150 KB.
- **Performance budget:** first paint fast on a mid-range Android over 4G. Keep added page weight under ~500 KB excluding the existing fonts. No layout shift. Animate `transform`/`opacity` only.
- **Accessibility:** respect `prefers-reduced-motion` (provide a calm static or minimal version), keep contrast per section 3, visible focus states, real `<button>`/`<form>`/labels, readable at 320 px width, works with touch. Animated text must still be a single readable string for screen readers (`aria-label` or visually-hidden text).
- **Mobile first.** Most visitors are on phones. Design for 360 × 780 first, then scale up. Also check 1440 × 900.
- **Email capture contract:** the backend does not exist yet; I'll add it to match whatever you design. Assume `POST /api/waitlist` with JSON `{ "email": string }`, responding `{ "ok": true }` or `{ "ok": false, "error": string }` (error text is user-safe). Handle loading, success, error and "already signed up" (respond as success) states. Do not store anything in the browser; do not call third-party services.

## 11. What I want back from you

1. **Three distinct concepts** (don't make them variations of one idea). For each: a name, a 2–3 sentence description of the motion and layout, how it uses the brand and real product facts, why it would be shared/remembered, and a rough complexity/performance estimate. A quick text wireframe or description of the first 5 seconds is enough.
2. A **recommendation** of which to build and why, and what you'd cut for a "reduced motion" version.
3. After I pick one: **one paste-ready implementation**: a single `app/coming-soon/page.tsx` plus at most one client component file (give its path), using Tailwind v4 classes + CSS variables, GSAP only if needed. Include any keyframes/CSS needed inline (a `<style>` block or Tailwind arbitrary values). No placeholder lorem; use the copy bank. Mark placeholders clearly (`[LAUNCH DATE]`, `[INSTAGRAM]`).
4. A short list of any assets you want me to produce (an SVG of the logo, a chef-hat line drawing, a texture, etc.) with exact specs.

## 12. Source documents in the project (attach if useful)

- Screens designed so far (PNG mockups): `public/pages-image/`: `HomeMenuBrowseFullPage.png`, `CartDrawer.png`, `Checkout.png`, `Order Tracking&Confirmation.png`, `Item&ComboDetailModal.png`, `Meal-PrepSubscription(v2).png`, `EventCatering(v1.5).png`, `BranchAdmin Dashboard - Enhanced`. **Note:** these mockups predate the rebrand and show the old lavender/black palette. Use them for layout and tone only; colours come from section 3.
- Per-screen written specs: `docs/system-ui/01…11-*.md` (same caveat on colours).
- Full original design system notes: `docs/DESIGN.md` (old palette).
- Logo: `public/assets/de-foodies-logo-trimmed.png`.
