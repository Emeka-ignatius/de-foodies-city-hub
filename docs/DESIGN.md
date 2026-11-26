---
name: De-Foodies City Hub System
# Source of truth in code: app/globals.css (:root = light theme, .theme-maroon = maroon surfaces)
colors:
  # Brand
  primary: '#590202'
  on-primary: '#ffffff'
  primary-dim: '#3f0101'
  primary-container: '#f6e1dc'
  secondary: '#f29f05'
  on-secondary: '#2a0505'
  secondary-dim: '#d98c00'
  secondary-light: '#ffb733'
  # Light theme (the default page)
  background: '#ffffff'
  surface: '#ffffff'
  surface-high: '#f7eeea'
  surface-highest: '#eedfd9'
  on-surface: '#2a0505'
  on-surface-variant: '#6b4a47'
  outline: '#a3827d'
  outline-variant: '#e6d5cf'
  # Maroon surfaces (nav, footer, floating cart bar, tracking cards, catering promo): add class `theme-maroon`
  maroon-background: '#590202'
  maroon-surface: '#680e0e'
  maroon-surface-high: '#7a1e1c'
  maroon-surface-highest: '#8c302c'
  maroon-deep: '#4a0101'
  maroon-darkest: '#2d0101'
  maroon-on-surface: '#fbefe6'
  maroon-on-surface-variant: '#e2c3b5'
  maroon-outline: '#b98a7c'
  maroon-outline-variant: '#8a4a44'
  # Status
  warning-badge: '#ccc460'
  on-warning-badge: '#1a1600'
  warning-text: '#b45309'
  success: '#15803d'
  success-on-maroon: '#4ade80'
  error: '#b91c1c'
  error-on-maroon: '#ff9a8a'
  error-container: '#fde8e6'
  glass-bg: rgba(255, 255, 255, 0.85)
  glass-border: rgba(89, 2, 2, 0.14)
  scrim-overlay: rgba(42, 5, 5, 0.70)
typography:
  display-lg:
    fontFamily: Montserrat
    fontSize: 48px
    fontWeight: '800'
    lineHeight: '1.1'
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Montserrat
    fontSize: 32px
    fontWeight: '700'
    lineHeight: '1.2'
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Montserrat
    fontSize: 24px
    fontWeight: '700'
    lineHeight: '1.3'
  body-lg:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '400'
    lineHeight: '1.6'
  body-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: '1.5'
  label-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '600'
    lineHeight: '1'
    letterSpacing: 0.05em
  headline-lg-mobile:
    fontFamily: Montserrat
    fontSize: 28px
    fontWeight: '700'
    lineHeight: '1.2'
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  grid-gutter: 1.5rem
  bento-gap: 1rem
  container-padding-mobile: 1.25rem
  container-padding-desktop: 4rem
---

## Brand & Style

De-Foodies City Hub is a **practical, home-style Nigerian food business that starts online**: customers order from a real menu, pay in naira and watch the order move from the kitchen to their door. The interface is a clean **Bento Grid** of food cards on a white page, anchored by a deep maroon navigation bar and an amber accent. It should feel friendly, generous and fast, not like fine dining.

- **Not "premium boutique".** Earlier versions of this document described "effortless indulgence" and a dark, lavender "lifestyle boutique" look. That is retired. The product is proudly everyday and Nigerian.
- **Voice:** plain and direct. "Add to cart", "Choose your protein", "Opening soon". Never "indulge", "elevate", "curated culinary journey", "unforgettable experience" or "luxury".
- **Real dishes and units only.** Jollof Rice, Egusi Soup, Efo Riro, Suya, Pounded Yam, Amala, Moi-Moi, Zobo… Never invent poetic dish names. Always show the unit with the price: soups and drinks by the **litre**, proteins by **piece**, swallow by **wrap/portion**, rice by **plate**.
- **Currency:** naira, written `₦6,500`, with tabular numerals.

## Logo

- Files: `public/assets/de-foodies-logo-trimmed.png` (use this one; 3050 × 1380, transparent) and `public/assets/de-foodies-logo.png` (original, with large empty padding).
- A hand-lettered, bubbly wordmark with a chef's-hat outline, **amber (`#F29F05`) only**. It is strong on maroon (≈ 6.8:1) and weak on white (≈ 2.2:1), so **always place it on a maroon surface**: the nav bar, the footer, a maroon badge on the login pages, the coming-soon page.
- Display it with `next/image`, giving realistic `width`/`height` for the size it is shown at (not the file's full size) so the optimiser serves a small copy. Nav: height 44px. Footer: 56px. Login badge: 64px.

## Colors

Two roles, plus white:

- **Primary: Maroon `#590202`.** Buttons, links, selected states and headings accents on white, and the base of every maroon surface.
- **Secondary: Amber `#F29F05`.** Highlights, the active nav tab, the "Order Now" button, badges, focus rings and glows, and the logo colour.
- **Background: White `#FFFFFF`.** The default page. Text is near-black maroon `#2A0505`; secondary text `#6B4A47`.

How they pair:

| On | Text | Fill / accent |
| --- | --- | --- |
| White page / cards | `#2A0505`, secondary `#6B4A47` | Maroon buttons with white text; tinted panels `#F7EEEA`, selected `#EEDFD9` |
| Maroon surfaces | cream `#FBEFE6`, secondary `#E2C3B5` | Amber buttons with `#2A0505` text |
| Amber fills | `#2A0505` | n/a |

- **Amber text on white fails contrast.** Use maroon for text on white; keep amber for fills, borders and glows.
- **Contrast checked (WCAG AA):** maroon-black on white ≈ 18.7:1; white on maroon ≈ 14.6:1; cream on maroon ≈ 13:1; dark text on amber ≈ 8.7:1; secondary text on white ≈ 7.8:1; amber on maroon ≈ 6.8:1; error red on white ≈ 6.5:1; success green and caution brown on white ≈ 5:1. Amber on white is only ≈ 2.2:1.
- **Status colours** are deliberately outside the brand pair so they never read as "brand": success green `#15803D` (`#4ADE80` on maroon), error red `#B91C1C` (`#FF9A8A` on maroon), caution amber-brown `#B45309`, and the warm yellow `#CCC460` reserved for "Sold out" and prep-time pills.
- **Photo overlays:** text that sits over a photo needs a scrim (`rgba(42, 5, 5, 0.70)` or darker) so it stays legible. On the menu cards the title and price sit *below* the photo, not over it.

### Using the tokens in code

Components use CSS variables (defined in `app/globals.css`), not hex values: `var(--brand-primary)`, `var(--brand-secondary)`, `var(--brand-bg)`, `var(--brand-surface)`, `var(--brand-surface-high)`, `var(--brand-on-surface)`, `var(--brand-secondary-text)`, `var(--brand-outline-variant)`, `var(--glass-border)`, and so on. The shadcn tokens (`--background`, `--primary`, `--secondary`, …) follow the same palette.

To make a region maroon, add the class **`theme-maroon`** to its container. Every token inside flips to the maroon set (maroon background, cream text, amber as `--brand-primary`), so child components need no changes. It is used on: the navbar, the footer, the floating cart bar, the catering promo card, the order-tracking cards and the logo badge on login pages.

**Staff portals** (`/admin`, `/kitchen`, `/delivery`) are a separate, dense dark UI built on neutral grays with the amber accent. They do not use the customer tokens.

## Typography

**Montserrat** for headlines and dish names, **Inter** for body, labels and prices. Both load through `next/font` (`--font-montserrat`, `--font-inter`); use the `font-heading` class for Montserrat.

- **Headlines:** heavy weights (700–900) with slightly tight tracking (-0.02em) on large sizes.
- **Body:** Inter, comfortable line height (1.5–1.6).
- **Prices and counts:** always tabular numerals (`tabular-nums`), bold.
- **Labels:** small labels such as "SOLD OUT" or "SIGNATURE COMBO" are uppercase with wide tracking (0.05em).

## Layout & Spacing

A **Fluid Bento Grid**: 12 columns on desktop collapsing to 2 and then 1 on mobile.

- **Bento logic:** modules keep fixed proportions (1:1, 2:1, 2:2). The 2×2 "Hero Combo" is reserved for the featured signature item and takes about half the grid width on desktop.
- **Gap:** minimum 16px (`bento-gap`) between blocks.
- **Breakpoints:** mobile < 640px (1 column); tablet 640–1024px; desktop > 1024px.
- **Page chrome:** a sticky maroon header (64px) with the logo left, tabs centre (Menu · Catering · Meal-Prep · Tracking for signed-in customers), and search, cart and Order Now on the right. The footer is maroon too.
- **Mobile first.** Most customers are on phones over mobile data; design for ~360px first.

## Elevation & Depth

Depth comes from **tint, soft borders and light shadows**, with glass used only for floating bars.

- **Page:** white. **Cards:** white with a 1px border `rgba(89, 2, 2, 0.14)` and a very soft shadow.
- **Tinted panels** (inputs, chips, hovered rows): `#F7EEEA`; **selected / raised:** `#EEDFD9`.
- **Floating cart bar:** a maroon pill (`theme-maroon`, about 96% opaque) with `backdrop-blur`, an amber hairline border and a soft amber glow.
- **Interaction:** on hover, Bento cards lift slightly (`-translate-y-0.5`), the border shifts toward the primary colour (about 40%) and a faint amber shadow appears. Avoid heavy drop shadows.

## Shapes

A **Rounded** language softens the grid and keeps food approachable.

- **Cards:** 1rem to 1.5rem (`rounded-2xl` / `rounded-3xl` for hero cards).
- **Buttons and inputs:** 0.75rem to 1rem; full pills for category chips and status badges.
- **Badges:** fully rounded (pill) so they read differently from structural blocks.

## Components

### Buttons
- **Primary:** solid maroon (`--brand-primary`) with white text (`--brand-on-primary`). Hover: darker maroon (`--brand-primary-dim`).
- **Accent (on maroon surfaces):** solid amber with `#2A0505` text. This is the "Order Now" and "Checkout" button on the nav and cart bar.
- **Secondary / quiet:** tinted `#F7EEEA` with maroon-black text, or a 1px outline.
- **Destructive text actions** (e.g. Sign Out hover) use the error red.
- Always keep a visible focus ring (amber, 2px, with an offset).

### Navigation
- Maroon bar. Inactive tabs use the secondary text colour; the **active tab is an amber pill** with dark text. The cart count badge is amber.

### Category pills
- Active: filled maroon with white text. Inactive: `#F7EEEA` with a subtle maroon-tinted border and dark text; hover shifts the text to maroon.

### Bento cards
- **Default:** white card, soft border, photo on top fading into the white content area, title / description / "from ₦" price / "Add to Cart" button below.
- **Badges over photos:** "Signature Combo" (amber fill, dark text), "Popular" (green), prep time (`#CCC460`).
- **Sold out:** the whole card is greyed (`grayscale`, reduced opacity) with a centred `#CCC460` "Sold Out Today" pill. The item cannot be added.
- **Catering promo:** a maroon gradient card (`theme-maroon`) with cream text and an amber button.

### Inputs
- Tinted fill (`--brand-surface-high`), 1px soft border, dark text, muted placeholder, amber focus ring. Labels are small uppercase text in the secondary colour. Errors use the error red, shown directly under the field.

### Order tracking
- A **maroon card** (`theme-maroon`) holding a map panel with an ETA badge, the status stepper (Confirmed → Preparing → Ready → Out for delivery → Delivered; the steps differ for pickup and dine-in), and a maroon itemised receipt. The active step is amber, completed steps are checked, future steps are muted.

### Toasts and dialogs
- Toasts and dialogs use the surface tokens (white with the soft border). Overlays behind dialogs are a dark scrim.

## Accessibility & motion

- Meet WCAG AA contrast (see Colors). Never put amber text on white.
- Real `<button>`, `<form>` and labels; keyboard focus always visible.
- Respect `prefers-reduced-motion`. Animate `transform` and `opacity` only. Existing motion uses GSAP (installed) and CSS transitions.

## Coming soon / maintenance mode

While `COMING_SOON=true` the public site shows only `app/coming-soon/page.tsx` (see `proxy.ts` and `lib/coming-soon.ts`), without the nav, cart or footer. The full creative brief for that page is in `docs/COMING-SOON-BRIEF.md`.

## Changelog

- **Rebrand:** the original dark / lavender (`#D1B3FF`) system was replaced. Primary is now maroon `#590202`, secondary amber `#F29F05`, background white; the nav, footer and tracking cards stay maroon. The logo is now used in place of the "DF" mark and text wordmark.
- The older scrim/glass spec (black at 60–85%) now applies only to dark overlays and the floating cart bar.
