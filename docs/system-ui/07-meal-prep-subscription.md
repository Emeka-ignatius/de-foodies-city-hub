# De-Foodies City Hub — Screen: Meal-Prep Subscription (v2)

## Brand Context (do not skip — read before generating)
This is a practical, home-style Nigerian food ordering platform — not fine dining.
- **Voice:** "Weekly meal plans, sorted." Never "Effortless Indulgence" or "curated culinary precision."
- **Real dishes and units:** the plan is built from the same real menu — Jollof Rice, Egusi Soup, Chicken Stew, etc. — using the same liter/piece/wrap/portion logic as Instant Ordering, just applied to a recurring cycle.
- **Color:** `#D1B3FF` dominant background across the plan-builder hero and primary CTAs, `#121212` grounding the meal-grid preview and dietary chips for legibility, `#7A767B` secondary text.
- **Type:** Montserrat for the headline and plan names, Inter for descriptions, prices, and controls (bold, tabular figures for pricing).

---

## Screen Purpose
Lets a customer build a recurring weekly/monthly meal plan from real menu items, see transparent discount tiers, and — separately — manage an active subscription with visible pause/skip/cancel controls (this is the single biggest lever against subscription churn, so it must never be buried in settings).

## Layout — Plan Builder

**1. Headline**
- "Weekly meal plans, sorted." — plain, direct.
- Short subtext: what it actually is ("Pick your meals, set your schedule, we handle the rest").

**2. Weekly Routine Section**
- Delivery frequency selector: 1×/week, 2×/week, or "anytime" cadence, depending on what's operationally offered.

**3. Build Your Plan Section**
- Meals-per-week stepper: 6 / 10 / 14 / 20 meals.
- Monthly discount tiers shown plainly and honestly, e.g.: "4 deliveries/month — Save 10%" — never a vague "special pricing" claim with no number attached.

**4. Dietary Preference Chips**
- Only real categories that the actual menu supports (e.g., Balanced, High Protein, Plant-Based) — don't invent categories the kitchen can't fulfill.

**5. Meal Grid Preview**
- Thumbnail cards of real dishes included in the plan at this configuration, same visual treatment as the Instant Ordering menu cards.

**6. Sticky Summary Bar**
- "Weekly Plan · 10 Meals · ₦XX,XXX" + "Checkout" CTA.

## Layout — Manage Subscription (secondary view, same screen family)
- Current plan summary: "Weekly Plan — 10 meals — ₦XX,XXX — next delivery: Wednesday."
- **Pause Subscription** and **Skip Next Delivery** buttons, both prominent and one tap away — not nested in a settings menu.
- Cancel option available but visually secondary to Pause/Skip (giving the customer an easy off-ramp short of full cancellation first).

## States
- **Plan updated:** live price recalculation as meals-per-week or frequency changes.
- **Paused:** clear banner on the account view — "Your plan is paused. Resume anytime." with a one-tap "Resume" button.
- **Skip confirmed:** brief confirmation — "Next delivery skipped. Your following delivery is unaffected."

## Copy Examples
| Element | Correct copy |
|---|---|
| Headline | "Weekly meal plans, sorted." |
| Discount tier | "4 deliveries/month — Save 10%" |
| Summary bar | "Weekly Plan · 10 Meals · ₦135,000" |
| Pause button | "Pause Subscription" |
| Skip button | "Skip Next Delivery" |
| Paused banner | "Your plan is paused. Resume anytime." |

---

## Update — Build Decisions (supersedes the numbers above where they differ)

**Source of truth for the layout is now the approved plan-builder UI**, not the 6/10/14/20 stepper in the original spec.

### What the UI is
- Header: "Weekly meal plans, sorted."
- **1. Meals per Week** (Step 1 of 3): selectable tiles, one may carry a "Popular" badge.
- **2. Delivery Schedule** (Step 2 of 3): radio list of Weekly / Bi-Weekly / Monthly, each with an honest "Save X%" or "Standard" tag.
- **On the Menu Next Week:** horizontal strip of real dishes.
- **Plan Summary** (sticky on desktop): base plan, frequency, discount line (only when > 0), delivery, **Total per delivery**, "Select Meals →" (Step 3 chooses the dishes).

### Nothing is hardcoded — admin controls the content
The figures in the design mock (4 / 7 / 12 meals, 5% / 10% discounts, ₦1,500 delivery, Sunday) are **demo values only**. In the product:
- Admins create the **meals-per-week tiers** (count + price per meal + Popular flag), the **frequency options** (label, description, discount %), and the **delivery settings** (fee, delivery weekday, change cutoff hours) at `/admin/meal-prep`.
- Admins choose which **dishes** are available for meal plans (these drive "On the Menu Next Week" and the Step 3 picker).
- Customers only ever see rows marked **Published**. Pricing is computed by one shared function (`lib/meal-plan-pricing.ts`) for the live preview, and recomputed on the server at subscribe time. Existing subscribers keep a price snapshot, so later admin edits never change a running plan.

### Release control: Coming Soon, SYSTEM_ADMIN only
- The whole feature sits behind the `meal_prep` feature flag. **Default is OFF.**
- While OFF, `/subscriptions` shows a "Coming soon" page and the server refuses any subscribe/charge action.
- **Only a SYSTEM_ADMIN** can switch it on (`/admin/features`). A plain ADMIN can prepare tiers, discounts and dishes but **cannot release** the feature.
- A SYSTEM_ADMIN can preview the real page before release with `/subscriptions?preview=1`.

### Billing model (planned)
Each delivery becomes a normal order, so it flows through the existing kitchen, delivery and tracking screens. The first payment goes through Paystack checkout and saves the card's reusable authorization. A daily job creates each cycle's order and charges the saved card. Paystack's built-in recurring plans are not used because they have no bi-weekly interval and make skip/pause awkward. Skip, Pause, Resume and Cancel remain one-tap controls on the manage view (original spec section stands).

### Decision: a delivery covers every week it spans
"Meals per week" is honoured literally. Each frequency has an admin-set **weeks covered** (default Weekly 1, Bi-Weekly 2, Monthly 4), so one delivery carries `meals per week x weeks covered` meals (7/week on Bi-Weekly = 14 meals). The discount applies to the plan price and the delivery fee is charged once per delivery. The summary always states the real count ("Base Plan (14 Meals)").

### Step 3 flow (built)
Select Meals (sign-in required; the draft survives the login round trip) -> pick exactly the plan's meal count from the admin-selected dishes -> delivery address and phone -> pay the first delivery via Paystack (card saved for later cycles) -> subscription becomes ACTIVE. The server recomputes the price, validates the dishes and enforces the feature flag; the webhook and the client verify share one idempotent activation function.

### Open questions
- Cutoff rule wording shown to customers ("Changes close 48 hours before delivery").

### Delivery cycle rules (built)
- **Rhythm:** a delivery recurs every `weeks covered x 7` days, using the value frozen when the customer subscribed.
- **Cutoff:** the admin-set number of hours before each delivery. Until then the customer can skip. At the cutoff the saved card is charged and the delivery is locked.
- **Kitchen:** a paid delivery becomes a normal order 24 hours before its day, so it appears in the kitchen queue, delivery console and customer tracking.
- **Skip Next Delivery** skips the next delivery that can still be changed. If the next one is already paid or inside the cutoff, the one after it is skipped and the customer is told the date.
- **Pause** stops new charges; deliveries already paid for still arrive. **Resume** jumps to the next delivery that is still open for changes. Unpaid deliveries that fell inside the pause are skipped, never charged retroactively.
- **Cancel** removes unpaid future deliveries; paid ones still arrive.
- **Failed charge:** retried on later daily runs, up to 3 attempts. The customer is emailed on the first failure and when we give up (the delivery is then skipped). No saved card means it fails straight away.
- **Manage screen** (`/subscriptions/manage`) is deliberately not behind the release flag, so existing subscribers can always pause or cancel.

