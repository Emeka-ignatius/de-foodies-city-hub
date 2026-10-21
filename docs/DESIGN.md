---
name: De-Foodies City Hub System
colors:
  surface: '#151217'
  surface-dim: '#151217'
  surface-bright: '#3b383d'
  surface-container-lowest: '#0f0d12'
  surface-container-low: '#1d1b1f'
  surface-container: '#211f23'
  surface-container-high: '#2c292e'
  surface-container-highest: '#373439'
  on-surface: '#e7e0e7'
  on-surface-variant: '#ccc4d1'
  inverse-surface: '#e7e0e7'
  inverse-on-surface: '#322f34'
  outline: '#958e9a'
  outline-variant: '#4a454f'
  surface-tint: '#d6baff'
  primary: '#e7d5ff'
  on-primary: '#3c2263'
  primary-container: '#d1b3ff'
  on-primary-container: '#5b4184'
  inverse-primary: '#6b5195'
  secondary: '#c8c6c5'
  on-secondary: '#313030'
  secondary-container: '#4a4949'
  on-secondary-container: '#bab8b7'
  tertiary: '#e9e079'
  on-tertiary: '#353100'
  tertiary-container: '#ccc460'
  on-tertiary-container: '#555000'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#ecdcff'
  primary-fixed-dim: '#d6baff'
  on-primary-fixed: '#26084d'
  on-primary-fixed-variant: '#53397c'
  secondary-fixed: '#e5e2e1'
  secondary-fixed-dim: '#c8c6c5'
  on-secondary-fixed: '#1c1b1b'
  on-secondary-fixed-variant: '#474646'
  tertiary-fixed: '#efe67e'
  tertiary-fixed-dim: '#d2ca65'
  on-tertiary-fixed: '#1e1c00'
  on-tertiary-fixed-variant: '#4d4800'
  background: '#151217'
  on-background: '#e7e0e7'
  surface-variant: '#373439'
  glass-bg: rgba(0, 0, 0, 0.6)
  glass-border: rgba(255, 255, 255, 0.1)
  scrim-overlay: rgba(23, 23, 23, 0.85)
  success-green: '#4ADE80'
  error-red: '#F87171'
typography:
  display-lg:
    fontFamily: Montserrat
    fontSize: 48px
    fontWeight: '700'
    lineHeight: '1.1'
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Montserrat
    fontSize: 32px
    fontWeight: '600'
    lineHeight: '1.2'
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Montserrat
    fontSize: 24px
    fontWeight: '600'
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
    fontWeight: '600'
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

This design system embodies a **Modern Minimalist** aesthetic with a sophisticated **Bento Grid** structural foundation. It is designed to position a single-brand hybrid kitchen as a premium, tech-forward culinary destination. The visual narrative balances clinical precision with sensory warmth, achieved through high-resolution food photography set against a stark, high-contrast backdrop.

The emotional response should be one of "effortless indulgence." By utilizing glassmorphic accents and modular card layouts, the UI feels lightweight and organized, even when managing complex workflows like meal subscriptions and event catering. The contrast between deep blacks and vibrant lavender creates a distinctive brand signature that feels more "lifestyle boutique" than "fast food."

## Colors

The palette is anchored by a vibrant **Lavender Purple** (extracted from brand assets), used sparingly for primary actions, branding, and status highlights. To maintain a premium "City Hub" feel, the default mode is **Dark**, utilizing deep blacks and charcoals to allow food photography to "pop" without visual noise.

- **Primary:** Lavender (#D1B3FF) for high-intent CTAs and active states.
- **Neutral:** A scale of deep neutrals from `#000000` to `#737373`.
- **Surface Strategy:** Use `neutral-900` for cards and `neutral-950` for the global background.
- **Contrast Guardrail:** For any text overlaying imagery, a mandatory `scrim-overlay` (neutral-900 at 85% opacity) must be applied to ensure WCAG AA legibility for white or lavender typography.

## Typography

The typography system relies on a pairing of **Montserrat** for headlines and **Inter** for utility and body text. 

- **Headlines:** Use generous tracking (-0.02em) on larger displays to create a tighter, more "editorial" feel.
- **Body:** Inter is chosen for its exceptional legibility in the "Quick Pick" blocks and modifier lists.
- **Labels:** Small labels (e.g., "Instant Delivery" or "Sold Out") should always use uppercase with increased tracking to differentiate them from body content.

## Layout & Spacing

This design system uses a **Fluid Bento Grid** model. The core layout relies on a 12-column grid on desktop, which simplifies to a 2-column grid on mobile.

- **Bento Logic:** Modules should follow fixed aspect ratios (1:1, 2:1, 2:2). 
- **The 2x2 "Hero Combo":** This block is reserved for high-margin signature items and should occupy 50% of the grid width on desktop.
- **Safe Areas:** All content blocks must maintain a minimum `bento-gap` of 16px to prevent visual crowding.
- **Breakpoints:**
  - Mobile (< 640px): 1-column stack.
  - Tablet (640px - 1024px): 6-column / 2-column Bento.
  - Desktop (> 1024px): 12-column / multi-span Bento.

## Elevation & Depth

Hierarchy is established through **Glassmorphism** and **Tonal Layering** rather than traditional drop shadows.

- **Surface 0 (Background):** Pure black (#000000).
- **Surface 1 (Cards):** Deep Grey (#121212) with a subtle 1px border (`white/5`).
- **Glassmorphic Layer:** Used for floating UI elements like the Sticky Header and Cart Bar. Apply `backdrop-blur-md`, a semi-transparent black fill (`bg-black/60`), and a crisp top-border (`border-white/10`).
- **Interaction Depth:** When hovering over a Bento card, use a subtle scale-up (1.02) and increase border-opacity rather than adding a shadow.

## Shapes

The design system uses a **Rounded** (0.5rem) shape language. This softens the "Brutalist" tendencies of a Bento grid, making the food items feel more approachable. 

- **Cards:** Use `rounded-lg` (1rem) for all Bento blocks to create clear separation.
- **Interactive Elements:** Buttons and inputs follow the standard 0.5rem radius.
- **Badges:** Use fully rounded (pill-shaped) corners for status indicators (e.g., "Vegetarian", "Spicy") to differentiate them from structural blocks.

## Components

### Buttons
- **Primary:** Solid Lavender (#D1B3FF) with black text. No shadows.
- **Secondary:** Transparent with 1px border (#D1B3FF) and Lavender text.
- **Glass Action:** For overlaying on photos: `bg-black/60 backdrop-blur-md border border-white/20`.

### Bento Cards
- **Default:** `bg-neutral-900` container.
- **Hover State:** Increase border-white opacity from 0.05 to 0.2.
- **Sold Out State:** `grayscale opacity-60` filter applied to the entire card with a centered glassmorphic badge.

### Input Fields
- Dark-themed inputs: `bg-neutral-900 border-neutral-800 focus:border-primary`.
- For guest checkout, labels should be high-contrast (`white/90`).

### Chips & Badges
- Used inside cards for categories or dietaries.
- Styling: `bg-black/60 backdrop-blur-md text-xs font-bold`.

### Floating Cart Bar
- Sticky bottom placement.
- Uses the full glassmorphic specification: `backdrop-blur-md bg-black/60 border-t border-white/10`.