# De-Foodies City Hub — Screen: Home / Menu Browse (Instant Ordering)

## Brand Context (do not skip — read before generating)
This is a practical, home-style Nigerian food ordering platform — not fine dining.
- **Real dishes only:** Jollof Rice, Egusi Soup, Efo Riro, Ogbono Soup, Chicken Stew, Beef Stew, Assorted Meat Stew, Chicken Wings, Fried Fish, Amala, Pounded Yam, Semovita, Moin Moin, Suya, Zobo, Chapman. Never invent poetic dish names.
- **Real units, always shown with the price:** soups/stews by the **liter** (0.5L/1L/1.5L/2L), proteins by **piece count**, swallow by **wrap/portion**, rice dishes by **plate size** (Small/Regular/Large).
- **Voice:** plain and direct — "Add to cart," "Choose your protein." Never "indulge," "elevate," "curated culinary journey."
- **Color:** `#D1B3FF` (lavender) is the dominant brand surface — confident background across headers/hero/section dividers, not a rare accent. `#121212` grounds content-dense areas (menu cards) for legibility over food photography. `#CCC460` for warm badges (Sold Out, prep-time). `#7A767B` secondary text/borders. Light mode: `#FAFAFA`/`#FFFFFF`.
- **Type:** Montserrat for headlines/dish names, Inter for body/labels/prices (bold, tabular figures for numbers).
- **Shape:** 12–16px card radius, 8px spacing scale.

---

## Screen Purpose
The primary landing and browsing page for Instant Ordering — where a returning or first-time customer scans the menu, spots what they want, and starts an order fast.

## Layout

**1. Sticky Header (glassmorphic, `bg-neutral-900/85` minimum, backdrop-blur)**
- Logo (left).
- Nav tabs: Instant Ordering / Catering / Meal-Prep (center or left-aligned next to logo).
- Search icon, Cart icon with live item-count badge, Login/Account (right).

**2. Category Pill Switcher** (directly below header)
- Pills: All · Soups & Stews · Rice Dishes · Swallow · Proteins & Sides · Drinks.
- Active pill filled in lavender; inactive pills outlined/neutral.

**3. Hero Combo Block** (2×2 Bento span)
- Today's featured combo. Real photo of the actual combo as served.
- Name + exact contents + total price shown directly on the card, e.g.:
  *"Ofada Combo — 1 portion rice, 1L ayamase stew, 2pcs assorted meat — ₦6,000"*
- CTA button: "Add to Cart" (opens the item detail modal, spec'd separately).

**4. Quick Pick Blocks** (1×1 / 2×1 spans, several across the row)
- Individual popular dishes, each card shows: photo, dish name, starting price with unit (e.g. "Egusi Soup — from ₦2,500/L"), prep-time badge (e.g. "⏱ 20 mins").
- Examples: Jollof Rice, Egusi Soup, Chicken Stew, Suya, Amala & Ogbono.

**5. Explore Menu (full grid)**
- Below the Bento hero/quick-picks: complete catalog grid, filterable by the category pills above.
- Same card treatment as Quick Picks (photo, name, starting price/unit, prep-time badge).

**6. Footer**
- Locations · About Us · Contact · Sustainability · Careers.
- Simple, plain-text links — no decorative flourish.

## States (must be designed, not omitted)
- **Sold out item:** grayscale/desaturated card + "Sold Out Today" badge (`#CCC460` background), disabled hover/click.
- **Branch closed:** full-width banner at the very top of the page (above the Bento grid, below the header): *"This location is currently closed for orders."* Replaces normal browsing until resolved — not a small per-card badge.
- **Loading:** skeleton cards matching the Bento grid proportions (prevents layout shift) — not a generic spinner.
- **No search/filter results:** simple empty message + "Reset Filter" button.

## Copy Examples (use this register throughout)
| Element | Correct copy |
|---|---|
| Hero CTA | "Add to Cart" |
| Section header | "Explore Menu" |
| Empty filter state | "No dishes match this filter — reset to see everything" |
| Prep badge | "⏱ 20 mins" |
| Sold out badge | "Sold Out Today" |
