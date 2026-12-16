# De-Foodies City Hub: Search & Discovery Playbook (SEO · AEO · GEO · AIO)

**For:** the owner and whoever runs marketing, plus the developer who maintains the site.
**Goal:** when someone in Lagos asks Google, Google Maps, ChatGPT, Perplexity, Gemini or a friend on WhatsApp *"where can I order good Nigerian food / jollof / egusi near me?"*, De-Foodies is in the answer.
**Last updated:** 3 December 2026 (added `/soups` and `/catering`)

---

## 1. The four disciplines, in plain words

| Term | What it means | Where people see it | Our main lever |
| --- | --- | --- | --- |
| **SEO**: Search Engine Optimisation | Ranking in Google/Bing's blue links and the Map Pack | Google Search, Google Maps | Google Business Profile, fast pages, keyword-matched pages, reviews, links |
| **AEO**: Answer Engine Optimisation | Being *the* answer: featured snippets, "People also ask", voice answers | Google snippets, Siri/Google Assistant | Question-shaped content with a one-sentence direct answer (our `/faq`) |
| **GEO**: Generative Engine Optimisation | Being named and cited by AI chat assistants | ChatGPT, Perplexity, Claude, Gemini, Copilot | Consistent facts across the web, `llms.txt`, structured data, third-party mentions |
| **AIO**: AI Overview Optimisation | Being cited in Google's AI Overviews / AI Mode at the top of results | Google Search | Same as SEO + AEO, plus strong entity signals (schema, reviews, Business Profile) |

They overlap heavily. One rule serves all four: **say the same true facts, in plain language, in many trusted places, in a format machines can read.**

---

## 2. Market research

### 2.1 The market
- Nigeria's online food delivery market passed **~$1bn in 2025**, with forecasts of **$2.3bn–$2.7bn** over the next decade ([Business A.M.](https://businessamlive.com/digital-convenience-drives-nigerias-food-delivery-market-to-2-27bn-outlook/), [TechCabal](https://techcabal.com/2026/04/24/glovo-names-nigeria-fastest-growing-market/)).
- **Lagos is the centre of gravity.** About 70% of Glovo's Nigerian operations are in Lagos ([TechCabal](https://techcabal.com/2026/04/24/glovo-names-nigeria-fastest-growing-market/)).
- **~116 million internet users** in Nigeria (late 2026) and **183 million mobile connections**. The audience is mobile-first on mid-range phones with uneven data ([DataReportal](https://datareportal.com/reports/digital-2027-nigeria)).
- **WhatsApp is the dominant platform**: over 95% of internet users aged 16+ use it. Instagram has about 9.6 million Nigerian users ([Statista](https://www.statista.com/topics/10117/social-media-in-nigeria/), [NapoleonCat](https://stats.napoleoncat.com/social-media-users-in-nigeria/2026/)).

### 2.2 Competitive landscape

| Type | Examples | What they win on | Our angle against them |
| --- | --- | --- | --- |
| Aggregator apps | Chowdeck, Glovo, HeyFood | Choice, speed, app habit, huge ad budgets (Glovo has invested ₦37bn+) | **Don't fight on their turf. List on them** for discovery, but win *direct* orders: no commission, own customer data, WhatsApp relationship |
| QSR chains | Chicken Republic, Kilimanjaro, Mr Biggs, Tantalizers | Brand recognition, many locations | Home-style taste, generous portions, real soups, "not fast food" |
| Buka / local restaurants | Neighbourhood bukas, Instagram home kitchens | Price, authenticity | Online ordering, Paystack trust, **live tracking**, reliability |
| Instagram/WhatsApp vendors | Countless home cooks | Personal relationship | A real website, clear prices, refunds, tracking: trust |

**Important for SEO:** aggregators rank for broad terms ("food delivery Lagos") with listing pages. We can't outrank them there early. We **can** rank for specific, local, dish-level and question-level searches they don't write content for, and we can appear in their listings too.

### 2.3 Positioning (use everywhere: bio, Business Profile, directory listings)
> **De-Foodies City Hub is an online Nigerian food kitchen in Lagos. Order home-style jollof, fried rice, coconut rice, spaghetti, chicken, turkey and made-to-order soups online, pay with Paystack, and track your delivery live.**

Three proof points that differentiate us: **(1) live order tracking**, **(2) clear naira prices online + Paystack refunds**, **(3) made-to-order soups (egusi, ogbono, afang, oha), cooked at your home or delivered, priced from a market list you see before paying**.

### 2.4 Audience segments
1. **Busy professionals** (Ikeja, VI, Lekki, Yaba offices): lunch combos, reliability, tracking. Search: *"lunch delivery Lekki"*, *"rice and chicken delivery near me"*.
2. **Young urban singles / students**: price, combos, social proof. Search: *"cheap jollof rice Lagos"*, TikTok/Instagram discovery.
3. **Families & home hosts**: big pots of soup cooked to order (at their home or delivered), Sunday rice. Search: *"egusi soup delivery Lagos"*, *"someone to cook soup in my house Lagos"*.
4. **Event hosts & offices**: catering. Search: *"party jollof rice Lagos"*, *"office lunch catering Lagos"*.
5. **Diaspora gifting** (later): *"send food to family in Lagos"*. High value, low competition.

---

## 3. Keyword strategy

> **Search volumes:** no paid keyword tool was used for this plan, so priorities below are based on intent and competition, not invented numbers. **Validate** in Google Keyword Planner (free with a Google Ads account, location = Lagos), Google Trends (region = Nigeria) and, after launch, Google Search Console's *Queries* report. Re-rank this table after 60 days of real data.

### 3.1 Keyword map (one main target per page, so pages don't compete with each other)

| Priority | Keyword cluster | Intent | Target page | Status |
| --- | --- | --- | --- | --- |
| ★★★ | *de-foodies, defoodies, de foodies city hub* (brand) | Navigational | `/` | ✅ Covered (title, schema `alternateName`) |
| ★★★ | *nigerian food delivery lagos*, *order nigerian food online lagos* | Transactional | `/` | ✅ Covered (title, H1, description) |
| ★★★ | *jollof rice delivery lagos*, *where to buy jollof rice in lagos* | Transactional / local | `/` now → `/menu/jollof-rice` later | 🟡 Partly (menu schema). Needs a dish page |
| ★★★ | *egusi soup delivery lagos*, *ogbono / afang / oha soup lagos*, *someone to cook soup in my house lagos* | Transactional | `/soups` | ✅ Built. **Lowest competition, highest fit** |
| ★★ | *rice and chicken near me*, *fried rice and chicken delivery* | Transactional | `/` → combo pages | 🟡 Partly |
| ★★ | *food delivery [Ikeja/Yaba/Lekki/Surulere/VI/Ajah/Gbagada]* | Local | `/delivery/[area]` (new) | 🔴 To build, **only for areas actually served** |
| ★★ | *party jollof rice lagos*, *event catering lagos*, *office lunch catering lagos* | Commercial | `/catering` | ✅ Built |
| ★★ | *nigerian meal prep lagos*, *weekly meal plan lagos* | Commercial | `/subscriptions` | ✅ Covered (title/description updated) |
| ★ | *how much is a plate of jollof rice in lagos*, *price of food in lagos 2027* | Informational (AEO) | `/blog` / `/faq` | 🔴 Content plan |
| ★ | *how to make party jollof*, *egusi soup recipe* | Informational | `/blog` | 🔴 Later. Brand awareness, weak conversion |
| ★ | *send food to my family in lagos* | Commercial (diaspora) | `/gift` (later) | 🔴 Later |

### 3.2 Language notes for Nigerian search
- Use the words people type, including local spellings: **jollof**, **dodo** (plantain), **swallow**, **eba / amala / semo / pounded yam**, **ofada**, **ayamase**, **small chops**, **buka**. Add these to dish descriptions *only for dishes we actually sell*.
- People often search with the area, not "Lagos": *"food delivery Lekki phase 1"*, *"restaurant in Ikeja that delivers"*.
- Many searches are voice and question-shaped on mobile: *"who sells egusi soup near me"*. That is AEO territory.

---

## 4. What has been built into the site (technical foundation) ✅

All of this is code in this repo. It reads from `lib/seo.ts`, the one source of truth for business facts.

| Item | File | What it does |
| --- | --- | --- |
| Metadata system | `app/layout.tsx` | `metadataBase`, title template, Open Graph + X cards (`en_NG`), theme colour, Search Console/Bing verification hooks |
| Restaurant + Menu schema | `app/page.tsx`, `app/coming-soon/page.tsx` | JSON-LD `Restaurant` with `servesCuisine`, `areaServed`, `priceRange` and the **full live menu with naira prices**. This is the strongest GEO/AIO signal we control |
| Organization + WebSite schema | `app/layout.tsx` | Brand entity, logo, social profiles (`sameAs`), WhatsApp contact point |
| FAQ page + FAQPage schema | `app/faq/page.tsx` | 10 question-shaped answers. Note: Google now shows FAQ *rich results* mostly for government/health sites, but AI Overviews, ChatGPT and Perplexity read and quote this content |
| `robots.txt` | `app/robots.ts` | Blocks admin/kitchen/delivery/checkout/accounts; **explicitly allows** GPTBot, OAI-SearchBot, PerplexityBot, ClaudeBot, Google-Extended, Applebot-Extended and others |
| `sitemap.xml` | `app/sitemap.ts` | Only indexable pages; just `/` while in coming-soon mode (avoids duplicate content) |
| `llms.txt` | `app/llms.txt/route.ts` | Plain-text briefing for AI assistants: facts, **live menu + prices**, FAQs. Refreshes hourly |
| Share image | `app/opengraph-image.tsx` | Branded 1200×630 preview for WhatsApp/X/Facebook link shares (allowed through coming-soon mode) |
| Noindex on private pages | auth, admin, kitchen, delivery layouts; checkout, orders, manage plan | Keeps staff portals and account pages out of search |
| Canonicals | home, coming-soon, FAQ, meal plans | In coming-soon mode every URL canonicalises to `/` |
| H1 on home page | `app/page.tsx` | Home had no H1. Added visually hidden. **Designer: please make a visible version** (e.g. a small line above the menu: *"Nigerian food delivery in Lagos"*) |
| Footer | `components/layout/SiteFooter.tsx` | Replaced dead `#` links with real pages; social icons only show when a profile URL is set |

### 4.1 Environment variables to set on Vercel (required to switch it all on)

| Variable | Example | Why |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | `https://defoodies.ng` | **Critical.** Canonicals, sitemap, schema and share images all use it. Currently `localhost` locally |
| `BUSINESS_CITY` / `BUSINESS_REGION` | `Lagos` / `Lagos State` | Defaults to Lagos |
| `BRANCH_ADDRESS` | `12 Example St, Ikeja` | Only if you want the street address public. Leave empty for a delivery-only kitchen |
| `PREORDER_AREAS` | `Ikeja,Yaba,Lekki` | Feeds the FAQ, schema `areaServed` and `llms.txt` |
| `NEXT_PUBLIC_INSTAGRAM_URL`, `NEXT_PUBLIC_TIKTOK_URL`, `NEXT_PUBLIC_FACEBOOK_URL`, `NEXT_PUBLIC_X_URL`, `NEXT_PUBLIC_YOUTUBE_URL` | full profile URLs | Footer icons + schema `sameAs` (entity signal for AI engines) |
| `GOOGLE_BUSINESS_PROFILE_URL` | Maps share link | Ties the website to the Maps listing |
| `SEO_SAME_AS` | comma-separated URLs | Chowdeck/Glovo/HeyFood store pages, directory listings |
| `GOOGLE_SITE_VERIFICATION` | code from Search Console | Ownership verification (or verify by DNS instead) |
| `BING_SITE_VERIFICATION` | code from Bing Webmaster | Bing feeds ChatGPT search and Copilot |

---

## 5. Local SEO: the biggest single win (owner action, ~2 hours)

For "near me" food searches, **Google Business Profile (GBP) beats the website.**

1. **Create the Google Business Profile** at business.google.com.
   - Category: **"Nigerian restaurant"** (primary), plus *"Meal delivery"*, *"Caterer"*, *"Takeout restaurant"*.
   - Delivery-only kitchen: choose **service-area business**, **hide the address**, and list the delivery areas (the same list as `PREORDER_AREAS`).
   - Add the website, WhatsApp number, hours, menu (with prices) and the order link.
   - Upload **20+ real photos** (dishes, kitchen, packaging, riders). Add 3–5 new ones every week.
   - Post weekly *Updates* (new dish, offer, opening news).
2. **Apple Business Connect** (Apple Maps / Siri) and **Bing Places** (Bing / ChatGPT / Copilot). Copy GBP, takes 20 minutes.
3. **NAP consistency**: name exactly **"De-Foodies City Hub"**, the same phone and the same areas on every listing. Inconsistency confuses both Google and AI engines.
4. **Reviews engine** (ranking factor #1 for the Map Pack):
   - After each *Delivered* status, send the customer a WhatsApp message with the direct GBP review link (`g.page/r/.../review`).
   - Target: **50 reviews in the first 90 days**, then 10+ per month. Reply to every review within 48 hours, mentioning the dish and area naturally (*"Glad you enjoyed the jollof and turkey in Yaba!"*).
5. **Citations / directories**: VConnect, Finelib, BusinessList.com.ng, Nigeria Galleria, Tripadvisor, Foursquare, Yelp. Also list on **Chowdeck, Glovo, HeyFood**. Their pages rank and they are cited by AI engines, so they act as discovery, even if margins there are lower.

---

## 6. AEO, GEO and AIO playbook

### 6.1 How AI engines decide who to recommend
They combine (a) their search index (Google for Gemini/AI Overviews, Bing for ChatGPT and Copilot, their own crawlers for Perplexity and Claude), (b) **third-party mentions** (listicles, reviews, Reddit/Nairaland threads, blogs, directories), and (c) **structured, consistent facts**. A business only on its own website is rarely recommended. **Mentions elsewhere matter most.**

### 6.2 Actions
1. **Get into "best of" lists.** Ask Lagos food bloggers and listicle sites (Pulse, Guardian Life, Zikoko, Chowdeck's own blog features, Lagos food Instagram/TikTok pages) for inclusion in *"best jollof in Lagos"*, *"where to get egusi in Lagos"*. Offer a tasting box. AI engines quote these lists constantly.
2. **Nairaland and Reddit (r/Nigeria, r/lagos).** Be helpful, never spammy. Answer *"where to order soup in Lagos"* threads honestly and disclose that you are the owner.
3. **Verify in Bing Webmaster Tools** and submit the sitemap. Bing powers ChatGPT search and Copilot.
4. **Keep `llms.txt`, schema and the FAQ accurate.** They already update from the admin. When prices change in `/admin/catalog`, everything follows.
5. **Answer-first writing.** Every new page or post opens with a 1–2 sentence direct answer, then the detail. Use real numbers (₦ prices, areas, litres).
6. **Monthly AI visibility check.** Ask ChatGPT, Perplexity, Gemini and Google (AI Mode) these 10 prompts and log whether we appear:
   - "Where can I order Nigerian food online in Lagos?"
   - "Best jollof rice delivery in [Ikeja/Lekki/Yaba]"
   - "Who delivers egusi soup in Lagos?"
   - "Someone to cook egusi soup in my house in Lagos"
   - "Nigerian meal prep service Lagos"
   - "Party jollof catering Lagos price"
   - "What is De-Foodies City Hub?"
   - "Food delivery in Lagos with live tracking"
   - "Cheap rice and chicken delivery Lagos"
   - "Office lunch delivery Lagos"

---

## 7. Content roadmap (pages to build after launch)

Build in this order. Each page needs unique copy (≥300 words), real photos, its own title and description, and an internal link from the home page or footer.

1. ✅ **`/soups`**: built. Soup cards, the two ways (cook at home / deliver), how it works, request form, FAQ, Service + FAQPage + Breadcrumb schema. **Next:** add real photos of each soup (none exist yet) and one short paragraph per soup about how *you* cook it.
2. ✅ **`/catering`**: built. Event types, what we can serve (pulled live from the menu, with the cheapest combo as the price anchor), menu ideas, how it works, quote form, FAQ, schema. **Next:** photos from real events, and 2–3 genuine customer quotes once you have them.
3. **`/menu/[dish]`**: individual dish pages (jollof rice, fried rice, coconut rice, turkey rice feast, spaghetti combo) with photo, price, `MenuItem`/`Product` schema and an add-to-cart button. Today dishes only open in a modal, which Google can't link to.
4. **`/delivery/[area]`**: one page per area **actually served** (e.g. *"Nigerian Food Delivery in Yaba"*), with delivery time, fee and landmarks. Never publish thin, copy-paste area pages: Google penalises them.
5. **`/about`**: the people, the kitchen, the story, food-safety practices. These experience and trust signals feed Google's E-E-A-T.
6. **`/blog`**, 2 posts/month, answer-first:
   - "How much does a plate of jollof rice cost in Lagos? (2027 prices)"
   - "Party jollof vs home jollof: what's the difference?"
   - "How much does it cost to cook a pot of egusi soup in Lagos? (market list breakdown)"
   - "Egusi vs ogbono: which soup should you order?"
   - "How we cook our jollof rice" (behind the scenes, video embed)

---

## 8. Social & WhatsApp (discovery outside search)

- **Instagram + TikTok are the menu shop window.** Short videos: the pot reveal, plating, the live tracker on a phone, rider handover, customer reactions. 4–5 posts a week. Put the city and dish in captions and on-screen text (*"Jollof delivery in Yaba"*). TikTok and Instagram content is now searched directly and indexed by Google.
- **WhatsApp Business**: catalogue with prices, quick replies, labels (new / paid / regular), a Status post every day (today's menu). Use the share image from this site (`/opengraph-image`) so every shared link looks branded.
- **Referral loop**: the pre-order flow already has a share message. After launch, add "Give ₦500, get ₦500" codes. Word of mouth on WhatsApp is the #1 growth channel for Nigerian food businesses.
- **Micro-influencers** (5k–50k followers, Lagos food/lifestyle): pay in food plus a small fee. Ask them to tag the location and link the site.

---

## 9. Measurement

| Tool | Set up | Watch |
| --- | --- | --- |
| Google Search Console | Verify the domain, submit `/sitemap.xml` | Queries, clicks, indexed pages, Core Web Vitals |
| Bing Webmaster Tools | Import from Search Console | Bing/Copilot/ChatGPT visibility |
| Google Business Profile Insights | Built in | Calls, direction/website clicks, search terms |
| `/admin/marketing` | Built in | Paid orders and sales by source and campaign. Make every link you post there, so it carries its tags |
| Vercel Analytics | Vercel → Analytics → Enable | Visitors, top pages, referrers |
| AI visibility log | Spreadsheet, monthly | The 10 prompts in §6.2: appear yes/no, position, source cited |

**90-day targets after launch:** all public pages indexed · Map Pack top 3 for *"nigerian food delivery"* in 2+ served areas · 50 Google reviews · De-Foodies mentioned by at least 2 of 4 AI engines for the soup or jollof prompts · 30% of orders direct (not via aggregators).

---

## 10. 90-day action plan

**Week 0 (before launch)**
- [ ] Set the env vars in §4.1, especially `NEXT_PUBLIC_APP_URL`
- [ ] Verify Search Console + Bing Webmaster, submit sitemap
- [ ] Create the Google Business Profile, Apple Business Connect, Bing Places
- [ ] Claim Instagram/TikTok handles (same name everywhere) and set the profile env vars
- [ ] Test the share preview: paste the URL into WhatsApp

**Weeks 1–4**
- [ ] Review request message after each delivery
- [ ] List on Chowdeck / Glovo / HeyFood + 5 directories (same NAP)
- [x] Build `/soups` and `/catering`
- [ ] Add soup and event photos to `/soups` and `/catering`
- [ ] Make the home H1 visible (designer)
- [ ] 4–5 short videos a week

**Weeks 5–8**
- [x] Dish pages `/menu/[dish]`
- [ ] Outreach to 10 Lagos food bloggers/listicles
- [ ] First 4 blog posts
- [ ] First AI visibility check

**Weeks 9–12**
- [ ] Area pages for served areas with real delivery data
- [x] Promo and referral codes (`/admin/marketing`; referrals are off until switched on)
- [ ] Re-rank keywords using Search Console data; update this playbook

---

*Sources: [TechCabal: Glovo names Nigeria fastest-growing market](https://techcabal.com/2026/04/24/glovo-names-nigeria-fastest-growing-market/) · [Business A.M.: Nigeria food delivery market outlook](https://businessamlive.com/digital-convenience-drives-nigerias-food-delivery-market-to-2-27bn-outlook/) · [TechCrunch: Chowdeck](https://techcrunch.com/2024/04/30/chowdeck-hopes-to-scale-notoriously-tough-food-delivery-market/) · [DataReportal: Digital 2027 Nigeria](https://datareportal.com/reports/digital-2027-nigeria) · [Statista: Social media in Nigeria](https://www.statista.com/topics/10117/social-media-in-nigeria/) · [NapoleonCat: Nigeria 2026](https://stats.napoleoncat.com/social-media-users-in-nigeria/2026/)*
