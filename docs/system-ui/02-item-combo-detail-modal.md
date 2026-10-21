# De-Foodies City Hub — Screen: Item & Combo Detail Modal

## Brand Context (do not skip — read before generating)
This is a practical, home-style Nigerian food ordering platform — not fine dining.
- **Real dishes only:** Jollof Rice, Egusi Soup, Efo Riro, Ogbono Soup, Chicken Stew, Beef Stew, Chicken Wings, Fried Fish, Amala, Pounded Yam, Semovita, Moin Moin, Suya. Never invent poetic dish names.
- **Real units, always shown with the price:** soups/stews by the **liter** (0.5L/1L/1.5L/2L), proteins by **piece count** (2/4/6 pcs), swallow by **wrap/portion count**, rice dishes by **plate size** (Small/Regular/Large).
- **Voice:** plain and direct — "Choose your protein," "Add to cart." Never "curate," "elevate."
- **Color:** `#D1B3FF` dominant brand surface (modal background/header treatment), `#121212` for grounding content areas, `#CCC460` warm badges, `#7A767B` secondary text.
- **Type:** Montserrat for dish name, Inter for description/prices (bold, tabular figures for numbers).

---

## Screen Purpose
This is the actual "build your order" step — where quantity and customization decisions happen. It is the single most important screen for pricing accuracy, since every selection here must map to a priced modifier, never free text.

## Trigger
Opens when a customer taps any card on the Home/Menu Browse screen (hero combo or any individual dish/quick pick).

## Layout (modal on desktop, bottom sheet on mobile)

**1. Photo** — top of modal, real dish/tray photography as actually served (not fine-dining plating).

**2. Dish Name + Description** — Montserrat headline, 1–2 line honest description underneath (e.g., "Rich egusi soup cooked with ground melon seeds, spinach, and boiled eggs").

**3. Live Price Display** — updates in real time as modifiers below are selected.

**4. Required Modifier Group: Quantity/Unit**
Rendered per dish type — this is not a generic "Size" selector, it must match how the dish is actually sold:
- **Soups & stews:** liter stepper — 0.5L / 1L / 1.5L / 2L, each with its own price.
- **Proteins** (wings, chicken, fish): piece-count selector — 2 pcs / 4 pcs / 6 pcs.
- **Swallow** (amala, eba, pounded yam): wrap/portion-count selector — 1 / 2 / 3 wraps.
- **Rice dishes:** plate-size selector — Small / Regular / Large.

**5. Optional Modifier Groups**
- Protein add-on, extra swallow wrap, extra plantain, drink pairing — each rendered as a chip or checkbox row with its own visible price delta, e.g. "+ Extra Plantain — +₦500".

**6. Item Quantity Stepper**
Separate from the unit selector above — how many of this whole configured item (e.g., 2× "1L Egusi Soup with extra plantain").

**7. Sticky Bottom Bar**
- Live running total.
- Primary CTA: "Add to Cart — ₦X,XXX" (amount updates live).
- Close/back control (top corner or swipe-down on mobile bottom sheet).

## States
- **Modifier group unselected (required):** "Add to Cart" button disabled/grayed until a required selection is made; helper text: "Choose a quantity to continue."
- **Item unavailable mid-browse:** if the item goes out of stock while modal is open, replace the Add to Cart button with a disabled "Sold Out Today" state and a short note.

## Copy Examples
| Element | Correct copy |
|---|---|
| Required group label | "Choose your quantity" |
| Optional group label | "Add extras (optional)" |
| Modifier price delta | "+₦500" (never hide the number) |
| CTA | "Add to Cart — ₦4,500" |
| Disabled helper text | "Choose a quantity to continue" |
