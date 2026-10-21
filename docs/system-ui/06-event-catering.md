# De-Foodies City Hub — Screen: Event Catering (v1.5)

## Brand Context (do not skip — read before generating)
This is a practical, home-style Nigerian food ordering platform — not fine dining. Catering copy can be a notch more polished than instant-ordering copy (it's a higher-consideration purchase — a wedding, a corporate event), but it must stay direct and never drift into luxury marketing language.
- **Voice:** "Order catering for your event," "Request a quote" — never "Elevate Your Events" or "unforgettable culinary journey."
- **Real use cases:** corporate events, weddings, birthdays, office lunches, and wakes/memorials (a real and common catering context in this market) — describe these plainly.
- **Color:** `#D1B3FF` dominant hero/section background and primary CTAs, `#121212` grounding the package cards and form, `#7A767B` secondary text.
- **Type:** Montserrat for headline and package names, Inter for descriptions, form labels, and prices (bold, tabular figures for pricing).

---

## Screen Purpose
A lead-generation page where a prospective customer sees real catering packages with honest pricing anchors, and submits a request for a custom quote. This is schema-ready for v1.5 — the visual design can be built now even if the feature is gated at launch.

## Layout

**1. Hero Section**
- Headline: "Order catering for your event." (plain, not aspirational marketing).
- Subtext listing real use cases: "Corporate events, weddings, birthdays, office lunches, and more."
- Background photo: a real catering spread/buffet setup, not staged fine-dining imagery.

**2. Catering Packages Showcase**
- 2–3 sample package cards, each with:
  - Package name (e.g., "Corporate Package," "Wedding Package," "Small Gathering Package").
  - Real contents listed plainly (e.g., "Jollof & fried rice, 2 proteins, salad, drinks").
  - Realistic per-head price range (e.g., "from ₦3,500/head") — never "custom pricing" with no anchor at all.
  - "View Details" link/button.

**3. Request-a-Quote Form**
- Fields: Name, Email, Phone, Event Type (dropdown: Wedding / Corporate / Birthday / Other), Guest Count, Event Date, Budget Range (optional), Additional Notes.
- Submit CTA: "Submit Inquiry."

**4. Optional Testimonial Block**
- If included, keep genuine and specific rather than generic superlatives — a real-sounding quote about reliability, taste, or timeliness, not "absolutely nailed our expectations of perfection."

## States
- **Form submitted:** confirmation message — "We've received your request — expect a quote within 24 hours." No further action needed from the customer at this stage.
- **Form validation:** inline, immediate — missing required fields (Event Date, Guest Count) flagged directly under the field.
- **No packages available (edge case):** simple message directing straight to the quote form rather than showing an empty gallery.

## Copy Examples
| Element | Correct copy |
|---|---|
| Hero headline | "Order catering for your event" |
| Package CTA | "View Details" |
| Form submit | "Submit Inquiry" |
| Confirmation | "We've received your request — expect a quote within 24 hours." |
