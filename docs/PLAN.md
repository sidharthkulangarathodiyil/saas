# Keyline: Renewal, Equity and Consent Radar for Canadian REALTORS®

> **Version:** 0.3 (replaces 0.2): adds IDX + VOW feed integration
> **Date:** December 2026
> **Launch market:** Ontario (GTA first) → BC → Alberta → Quebec
> **Working name:** Keyline (placeholder; trademark search pending)

### How to read this plan

Nothing in a business plan can be "100% accurate": forecasts change, competitors ship, and laws are interpreted by regulators and courts. This version labels every important claim so you know how much weight it can bear:

| Label | Meaning |
|---|---|
| **[V]** Verified | Checked against a primary or reputable source (listed in §20). Still re-check before external use. |
| **[R]** Research | From your research PDFs; I have not re-verified every figure. |
| **[E]** Estimate | My estimate or a planning assumption. Validate with real data. |
| **[L]** Legal | Encodes my reading of a law or rule. **Have Canadian counsel confirm before launch.** |

### What changed in v0.3 (IDX + VOW approval)

1. **Own valuations from VOW sold data.** A comparable-sales model (`valuation/comps.ts`) becomes the main value source. Teranet becomes optional (coverage gaps, second opinion) instead of a launch blocker.
2. **Real closing dates.** Agent records are matched to feed properties (`address/match.ts`) and checked against sold history (`feeds/ownership.ts`): missing dates and prices get filled, wrong ones get flagged, and a **later sale means the client has likely moved**.
3. **Listing alerts and ML labels from day one.** New, expired and terminated listings on tracked homes are detected (`feeds/events.ts`). An expired listing is a high-priority call. The same events are the training labels for the move model, using historical feed data.
4. **Display rules enforced in code.** Every feed-derived value passes `canShow(policy, dataClass, surface)`. Defaults are conservative: VOW data only in the logged-in portal and agent app. Loosen only to match the agreement's wording, recorded in `feed_policies.basis`.
5. **Multi-source value view, done legally.** Homeowners see every licensed source (recent nearby sales, any licensed AVM, the agent's CMA, the index) side by side, plus any estimates they typed in themselves. **No scraping** of Zillow, Redfin, HouseSigma or similar: their terms forbid it, Canadian courts have enforced website terms of use, and copying their numbers into client emails is commercial redistribution. Links to those sites are fine (check each site's terms on linking and use of its name or logo).

**Still to confirm in the agreements (§8.1):** which board(s); whether the approval covers agents at other brokerages; whether derived values may appear in emails; whether feed data may be used to train models.

### What changed from v0.1

1. **Competitors corrected.** Monthly equity reports already exist in Canada (Ownwell, Broki, BrokerBot, BrokerPlus), and Homebot **does not operate in Canada**. Our gap is narrower: **realtor-first**, affordable, renewal- and equity-driven, and compliance-aware. [R]
2. **CASL changes the core product.** Implied consent from a purchase lasts only **2 years**, and an email *asking* for consent is itself a commercial message. Most past clients worth calling about a renewal (5+ years since closing) **cannot legally be emailed** without express consent. The product now includes a **consent engine and a consent-recovery flow** (exempt calls and mailed postcards with a QR opt-in). [V][L]
3. **Price raised to $49/$99.** The real buyers are ~25,000–30,000 serious producers who already pay $40–100/month for tools. $29 would attract low-transaction agents who churn out of the industry. [R][E]
4. **Valuation data source identified.** Teranet licenses a Canadian AVM ("Home Value Range") covering >80% of properties nationally and >90% in urban centres. Price and terms must be negotiated in Phase 0. [V]
5. **Mortgage maths made Canadian.** Semi-annual compounding, historical minimum down payment rules and default-insurance premiums are now in the code. [V]
6. **Real, tested code skeleton.** The calculations, compliance rules, import and scoring are implemented and tested; the database script runs on Postgres 16; the ML pipeline runs on synthetic data. See §15.

---

## Table of contents

1. [Executive summary](#1-executive-summary)
2. [Market](#2-market)
3. [Competition](#3-competition)
4. [Positioning and the hook](#4-positioning-and-the-hook)
5. [The consent problem, and why it's our advantage](#5-the-consent-problem-and-why-its-our-advantage)
6. [Product](#6-product)
7. [Pricing and unit economics](#7-pricing-and-unit-economics)
8. [Data sources and licensing](#8-data-sources-and-licensing)
9. [Core calculations](#9-core-calculations)
10. [Prediction model](#10-prediction-model)
11. [Architecture](#11-architecture)
12. [Database](#12-database)
13. [AI text-back assistant](#13-ai-text-back-assistant)
14. [Compliance checklist](#14-compliance-checklist)
15. [Code skeleton (what's built and tested)](#15-code-skeleton-whats-built-and-tested)
16. [Go-to-market and ads](#16-go-to-market-and-ads)
17. [Roadmap](#17-roadmap)
18. [Metrics](#18-metrics)
19. [Risks](#19-risks)
20. [Sources](#20-sources)

---

## 1. Executive summary

**Problem.** Agents' best source of the next deal is past clients, but they don't know who is ready to move, when to call, or whether they're even allowed to email them.

**Insight.** Most Canadian mortgages run on 5-year terms. [V] At maturity a homeowner can renew, switch lenders or sell **without a prepayment penalty**, a natural moment to review a move. Agents already know each client's closing date, so they can estimate the renewal date. About 940,000 mortgages renew in 2027 (CMHC). [V]

**Product.** Keyline turns an agent's past-client list into:
1. **Radar:** who likely renews in the next 12–24 months, who has the equity to move, and **who the agent may legally contact today, and how**.
2. **Consent recovery:** for clients without valid consent, an exempt phone call or a mailed postcard with a QR opt-in, rebuilding an opted-in database.
3. **Monthly branded updates** (value range, equity, renewal countdown, check-in) to opted-in homeowners.
4. **Daily call list** with reasons and the legal channel for each contact.
5. **(Pro) AI text-back assistant** for homeowner replies.

**Why we can win.**
- Canadian equity-report incumbents are mortgage-broker-first; Ownwell says realtors cannot subscribe directly; the only realtor-direct option found is BrokerBot at ~$899/month. [R]
- Homebot, the US category leader, does not operate in Canada. [R]
- Nobody we found leads with **compliance-aware** outreach: telling an agent exactly who they may contact, by which channel, and fixing the gaps. [E]

**Targets.** $20k MRR within 12 months ≈ 250–400 paying agents at a $49–99 mix. [R][E]

---

## 2. Market

### 2.1 Size

| Metric | Figure | Label |
|---|---|---|
| CREA REALTOR® members | ~155,980 (Q1 2026), down from 164,598 peak (2023) | [R] |
| Ontario individual registrants (RECO) | 106,679 (end of 2024) | [R] |
| Licensed mortgage professionals | ~35,000–45,000 (ON + BC + AB ≈ 28,000) | [R] |
| TRREB agents with zero transactions (2025) | ~30,000 of ~73,000 (54%) | [R] |
| Agents closing 5+ deals | ~10–18% | [R] |
| **Realistic buyers** | ~78,000 active agents; **~25,000–30,000 serious producers** | [R] |
| CREA terminations (2025) | 23,851, vs 12,728 new members, implying ~14–15% annual exit | [R] |
| 2026 home sales forecast | 444,530 (−5.2% vs 2025), the third downgrade of the year | [V] |
| 2027 home sales forecast | 464,235 (+4.4%) | [V] |
| Mortgage renewals | ~1.15M in 2026, ~940,000 in 2027 | [V] |

### 2.2 What this means

1. **Sell to serious producers, not the licence count.** They have databases worth working and leave the industry less often. [R]
2. **~14% industry exit is a churn floor.** Some customers will leave real estate entirely; acquisition must outpace it. [R]
3. **Contracting market.** Growth comes from share gains, not a rising tide. [R]
4. **Database work is the playbook already.** Agents send monthly emails, market updates and home-value check-ins; we automate a proven behaviour rather than teaching a new one. [R]
5. **~80% of agents are solo (US benchmark).** Build for self-serve, with a team tier for the minority. Canadian split unknown. [R]

### 2.3 Revenue math

| Price | Agents for $20k MRR | Agents for $40k MRR |
|---|---|---|
| $49 | ~410 | ~820 |
| $75 blended | ~270 | ~535 |
| $99 | ~200 | ~405 |

1,000 paying agents ≈ 3–4% of serious producers: ambitious but plausible over 2–3 years. [R]

---

## 3. Competition

### 3.1 Direct: automated homeowner reports in Canada

| Product | Sells to | Price (CAD) | Realtors can buy directly? | Notes | Label |
|---|---|---|---|---|---|
| **Ownwell** | Mortgage brokers | $100–125/mo + $200 setup (100 clients) | No; only via broker co-brand | Mortgage-centric (penalties, renewal, refi) | [R] |
| **Broki** | Mortgage brokers | $99/user | No; realtor appears as in-report "Spotlight" | Renewal messages at 30/60/90/120/150 days | [R][V] |
| **BrokerBot** | Brokers and realtors | ~$899/mo | Yes | Enterprise pricing | [R] |
| **BrokerPlus** | Mortgage brokers | $99/mo ($79 annual) | No | Funded; brokerage-wide rollout 2026 | [R][V] |
| **Homsie** | Agents (Toronto) | US$62–415/mo | Yes | Value updates, signals, listed/expired events | [V] |
| **Lone Wolf Cloud CMA Homebeat** | Agents | ~US$33/mo | Yes, available in Canada | Closest affordable realtor competitor | [R] |
| **IXACT Contact** | Agents | ~$47–55/mo | Yes | Includes a done-for-you monthly newsletter | [R] |
| **BoldTrail / BoomTown / CINC** | Agents, teams | ~$499–1,000/mo | Yes | BoldTrail's Canadian page reportedly doesn't show valuations | [R] |
| **Homebot** | US agents and loan officers | US$50 solo / $25 co-sponsored | **Not in Canada** | Feature benchmark | [R] |

### 3.2 Where the gap actually is

- ❌ "No one sends monthly equity reports in Canada": **false**. [R]
- ✅ **Realtor-first and affordable**, built around listing triggers (renewal, equity), not mortgage maintenance. [R][E]
- ✅ **One tool for realtors and mortgage agents together**, affordable (co-sponsorship). [R]
- ✅ **Compliance-aware outreach:** who you may contact, how, and how to recover consent. Not seen in competitor materials reviewed. [E] *Validate with hands-on competitor trials.*

### 3.3 Homeowners won't pay

Every consumer-facing product in this space is free to homeowners (Mortgage Monitor, Home.CA, HouseSigma). No homeowner-paid tier. [R]

---

## 4. Positioning and the hook

**One-liner:** *Know which past clients are renewing, who can afford to move, and who you're allowed to contact. Then reach them the right way.*

**Primary hook (ads):** the free **Radar Report**. Upload a past-client list and in about a minute see:
- how many likely renew in the next 12 and 24 months,
- how many have estimated equity of $250k+,
- **how many you can legally email or text today, how many you can call, and how many need consent recovery**.

The consent line is the surprise that makes the report memorable: most agents have never seen it.

**Message pillars:** timely (renewal wave) · actionable (names, reasons, channel) · safe (built-in CASL and do-not-call rules) · Canadian (data in Canada, Canadian mortgage maths).

---

## 5. The consent problem, and why it's our advantage

### 5.1 The rules [V][L]

| Rule | What it means for past clients |
|---|---|
| CASL implied consent from a purchase or contract | Valid for **2 years** after the transaction (or contract end). |
| CASL implied consent from an inquiry | Valid for **6 months**. |
| Express consent | No expiry until withdrawn. |
| A request for consent sent by email/text | **Is itself a commercial electronic message**: you need consent to send it. |
| Unsubscribe | Must take effect within **10 business days**. |
| Personal relationship exemption | Narrow; requires real, two-way personal communication. Agent attestation per contact, reviewed. |
| Live phone calls | Outside CASL; covered by the CRTC Unsolicited Telecommunications Rules. |
| National DNCL exemption (existing business relationship) | Purchase/contract within **18 months**, inquiry within 6 months, or express consent. Otherwise check the number against the National DNCL first. |
| Addressed physical mail | Outside CASL and DNCL (privacy law still applies). |

### 5.2 Consequence

A client who closed 5 years ago (exactly the renewal target) usually has **no implied consent left for email or text**, and the agent **cannot email them to ask**. Calls need a National DNCL check unless the client gave express consent. Many agent tools ignore this. [L]

### 5.3 Our design

1. **At import**, record the consent basis and evidence for each contact (express consent already collected, contract dates, attestation).
2. **The engine** (code: `packages/core/src/compliance`) decides per contact and per channel: email/SMS allowed until a date, call exempt or needs DNCL check, mail.
3. **Consent recovery:**
   - **Exempt call** (where allowed) with a script that asks for permission to send updates. The agent records verbal express consent (who, when, wording).
   - **Postcard with QR code** (print-and-mail API): "See your home's estimated value and renewal timing." The homeowner opts in on the portal, which records express consent with the exact wording, timestamp and IP.
4. **Going forward:** a closing-day consent form (express consent) for every new client, so the database stays opted in.
5. **Expiry warnings:** 60 days before implied consent expires, prompt the agent to get express consent while it's still allowed to ask by email.

Postcards cost money, so they become a paid credit, and the opt-in rate becomes a key metric (§18).

---

## 6. Product

### 6.1 Plans and features

| Capability | Free Radar | Solo $49 | Pro $99 | Team $79/seat (min 3) | Partner $99 (mortgage) |
|---|:-:|:-:|:-:|:-:|:-:|
| Radar summary (renewal, equity, consent) | ✅ | ✅ | ✅ | ✅ | ✅ |
| Homes tracked | summary only | 300 | 1,000 | 1,000/seat | 1,000 |
| Consent centre + recovery flows | — | ✅ | ✅ | ✅ | ✅ |
| Monthly email update (opted-in contacts) | — | ✅ | ✅ | ✅ | ✅ |
| SMS update + AI text-back | — | — | ✅ | ✅ | ✅ |
| Postcard credits included | — | — | 25/mo | 25/seat | 25/mo |
| Daily call list with legal channel | — | ✅ | ✅ | ✅ | ✅ |
| AI-drafted messages (never auto-sent) | — | 20/mo | Unlimited | Unlimited | Unlimited |
| Listing pitch generator | — | — | ✅ | ✅ | — |
| Co-sponsor up to 5 realtors (they get Solo free) | — | — | — | — | ✅ |
| CRM sync, shared lists, leaderboard | — | — | ✅ | ✅ | ✅ |

All prices CAD, monthly; annual = 2 months free. [E]

### 6.2 Key flows

**Radar (lead magnet):** upload → confirm columns and day/month order → processing → aggregates only (no names) → email gate → account. Raw files are deleted after 7 days if no account is created.

**Monthly update (opted-in only):** value range with method label, equity range with visible assumptions, renewal countdown, one check-in question (renewal month? moving in 12 months?), agent call to action, CASL footer (sender, mailing address, unsubscribe).

**Daily call list:** top 10 per agent: score, top 3 reasons, **the legal channel** (call exempt / DNCL check needed / email / text / postcard), and a draft message.

**Partner co-sponsorship:** a mortgage agent sponsors realtors; homeowners see both professionals; selling questions go to the realtor, mortgage questions to the mortgage agent. This is the "one tool for both" gap. [R]

### 6.3 Feature parity with Homebot and Homsie

Legend: ✅ logic built and tested in `packages/core` (screens still to build) · 🟡 designed, not built · ⏭ later or skipped.

| Feature | Homebot | Homsie | Keyline | Where / notes |
|---|:-:|:-:|:-:|---|
| Home value estimate | ✅ | ✅ | ✅ | `valuation/comps.ts` (VOW sold data), `pickBestValuation` |
| Multiple sources side by side | — | — | ✅ | `valuation/sources.ts`; licensed sources only, no scraping |
| Tune value (homeowner adds renovations/comps) | ✅ | — | ✅ | `owner_adjusted` method + check-in question |
| Equity tracker | ✅ | ✅ | ✅ | `equity/estimate.ts` (Canadian maths, ranges) |
| Equity milestones | ✅ | — | ✅ | `insights/picker.ts` |
| Refinance scenarios | ✅ (US refi) | — | ✅ Canadian version | Renewal countdown + `affordability/equity-explorer.ts` (cash-out 80%, HELOC 65%, penalty-free at maturity) |
| Purchasing power | ✅ | — | ✅ | `affordability/purchasing-power.ts` (stress test, GDS/TDS, minimum down payment, insurance premium) |
| Move-up / equity explorer | ✅ | — | ✅ | `moveUpPower` (sale proceeds, Ontario land transfer tax) |
| Rental potential | ✅ (short-term) | — | ✅ long-term | `valuation/rent.ts` from leased comparables (many Canadian cities restrict short-term rentals) |
| Market temperature | ✅ | ✅ (local market) | ✅ | `market/temperature.ts` (CREA 45–65% balanced band) |
| "What's important now" lead insight | ✅ | — | ✅ | `insights/picker.ts` |
| Homeowner check-in questions | ✅ | — | ✅ | `digest/build.ts` `pickCheckin` (renewal month, moving, renovations, balance) |
| Monthly digest assembly | ✅ | ✅ | ✅ | `digest/build.ts`, with per-surface feed rules |
| Email delivery | ✅ | ✅ | 🟡 | Worker `digest-send.ts` (consent-gated); email templates to build |
| SMS delivery | — | ✅ | 🟡 | Pro plan; STOP/ARRET handling designed |
| Open / click / portal tracking | ✅ | ✅ | 🟡 | `events` table; tracking endpoints to build |
| Likely-to-sell score | ✅ | ✅ ("getting ready to move") | ✅ | `scoring/rules-v1.ts` now; calibrated model in `packages/ml` |
| Opportunity lists | ✅ | ✅ | ✅ | `lists/opportunities.ts` (11 lists, incl. expired listings, listed elsewhere, moved, needs consent) |
| Listed / expired alerts | — | ✅ | ✅ | `feeds/events.ts` |
| CMA request button | ✅ | — | 🟡 | Event + call-list item; UI to build |
| Agent branding | ✅ | ✅ | 🟡 | Organization fields exist; templates to build |
| Homeowner portal | ✅ | ✅ | 🟡 | Routes outlined |
| Lead-capture widget ("what's my home worth") | ✅ | ✅ | 🟡 | Radar + portal opt-in; embeddable widget to build |
| CRM sync / webhooks | ✅ | ✅ | 🟡 | Webhook events designed |
| AI assistant connection (MCP) | ✅ (HomebotAI) | ✅ | 🟡 | Planned for Pro |
| Lender/partner co-sponsorship | ✅ | — | 🟡 | `sponsorships` table; billing to build |
| Buyer digest / home search | ✅ | — | ⏭ | Later phase, through the VOW site |
| Chrome extension, video email | ✅ | — | ⏭ | Not planned for year 1 |
| **CASL / do-not-call consent engine** | — | — | ✅ | `compliance/*`: not offered by either |
| **Mortgage renewal radar** | — | — | ✅ | `renewal/estimate.ts`: Canada-specific |
| **Sold-history check of client records** | — | — | ✅ | `feeds/ownership.ts`: fills dates, detects moves |

**Summary:** the logic behind every core Homebot/Homsie feature now exists and is tested, plus three things neither has (consent engine, renewal radar, sold-history checks). What's left is mostly delivery: email/SMS templates, tracking, the agent dashboard and homeowner portal screens, and integrations.

---

## 7. Pricing and unit economics

### 7.1 Why $49/$99 [R][E]

- Serious producers already spend $50–250/month on tech; Canadian CRM entry plans are $40–100.
- Comparable products: Homsie US$62, Homebeat ~US$33, IXACT ~$47–55, mortgage-side tools $99–125.
- **Price is not the differentiator; the realtor-first renewal + consent niche is.**
- A lower price attracts low-transaction agents, the group most likely to leave the industry.

### 7.2 Cost to serve (fill in after Phase 0 quotes) [E]

```
cost per home per month =
    valuation refreshes per month × price per AVM call
  + emails (≈ $0.001 each)
  + SMS (Pro; ≈ $0.01–0.02 each)
  + AI (≈ $0.005–0.02)
  + compute/storage (≈ $0.005)
postcards: pass-through cost (+ margin), via credits
```

**The AVM price is the swing cost.** At an illustrative $0.05 per call, monthly refreshes for 300 homes cost $15. Mitigations: refresh monthly only for engaged or near-renewal homes and quarterly for the rest; cache within licence terms; negotiate tiered pricing. Recalculate margins as soon as you have a quote.

### 7.3 Year-1 targets [E]

| Metric | Target |
|---|---|
| Paying agents at month 12 | 250–400 ($20k MRR) |
| Radar upload → account | 25–35% |
| Account → paid within 30 days | 8–15% |
| Monthly logo churn | < 3% (industry exit sets a floor) |
| Payback on paid acquisition | < 4 months |

---

## 8. Data sources and licensing

| Need | Source | Status | Label |
|---|---|---|---|
| Listings, sold history, outcomes | **IDX + VOW feeds** (RESO Web API), approved | Build sync (`packages/data-sources`) | [E] |
| Property value (primary) | **Own comparable-sales model on VOW sold data** | Validate accuracy by area before showing to homeowners | [E] |
| Property value (secondary / gaps) | **Teranet AVM / "Home Value Range"** (DataConnect): gradient-boosting model plus comparable-sales model; >80% of Canadian properties, >90% urban | Optional; get quote | [V] |
| Value trend / fallback | MLS® Home Price Index (CREA and boards) | Licence for commercial derived use needed; not assumed | [V] |
| Agent's own valuation | Agent CMA entered in app | Always allowed; highest priority | [E] |
| Address normalization | Licensed Canadian address API | Quote | [E] |
| Historical mortgage rates | Effective rates on **new** 5-year fixed loans (Bank of Canada / Statistics Canada series) | Public; **not posted rates**, which overstate | [V] |
| Listings and outcomes (ML labels) | Board VOW feed through a partner brokerage | Later phase; VOW rules apply | [V] |
| Consent and engagement | First-party | Ours, with consent | — |

### 8.1 IDX and VOW: how they're used

| Data | From | Used for | Shown where (default policy) |
|---|---|---|---|
| Active listings | IDX, VOW | Listing alerts on tracked homes; buyer search (later) | Public site and portal with attribution (IDX); portal and agent app (VOW) |
| Sold history | VOW | Closing date/price check, comparables, "client moved" detection | Logged-in portal and agent app only |
| Expired / terminated | VOW | High-priority call alerts | Agent app and portal only |
| Our value range (derived) | VOW | Monthly update, portal | Portal and agent app; **email only if the agreement allows** |
| Area statistics | VOW | Listing pitch, portal | Portal and agent app |

**Questions to answer from the agreement text before launch** (record answers in `feed_policies`):
1. Which board(s) and which brokerage(s) does the approval cover? Can agents at **other brokerages** use a product built on it?
2. May values derived from VOW sold data appear in emails/SMS to registered clients?
3. May feed data be used to build models (comparables, move prediction)?
4. What registration does a homeowner need to see sold comparables in the portal?
5. Storage, caching and retention limits; required attributions and disclaimers.

**Valuation accuracy gate:** before comparable-sales values go to homeowners in an area, back-test on recent sales there: median absolute % error and share within 10% of the sale price. Below target, show a wider range or fall back to the agent's CMA.

**Rules we follow:**
- Every valuation stores `method`, `provider`, `asOf`, and inputs; a `data_licences` table records allowed uses and cache limits per source.
- CREA DDF rules prohibit AI training on DDF content. [V] IDX/VOW feeds have their own terms: model use of feed data only where the agreement allows it (question 3 above).
- Value priority: agent CMA > homeowner-adjusted > comparable sales (confidence ≥ 0.5) > licensed AVM > weaker comparable sales > index (`pickBestValuation`).
- Accuracy measures for any value source: **median absolute % error (MdAPE)**, **% within 10% of sale price (PPE10)**, **coverage**, by area. [E]
- **No scraping** of third-party estimates, by script or by hand. [L]

---

## 9. Core calculations

All implemented and tested in `packages/core` (§15).

### 9.1 Renewal estimate
- Next maturity = closing (or refinance) date + term (default 60 months), rolled forward past earlier maturities.
- **Confidence:** confirmed → high (exact month); first term → medium (±1 month); after rollovers → low (±3 months), because early renewals, refinances and switches are invisible.
- No closing date → "unknown", never a guess.

### 9.2 Mortgage balance (Canadian maths) [V]
- Fixed-rate monthly rate = (1 + r/2)^(1/6) − 1 (interest calculated half-yearly, not in advance). Check: $100,000 at 6% over 25 years = **$639.81/month**.
- At each renewal, the payment is recalculated on the remaining balance and amortization.

### 9.3 Equity range
- Scenarios: **minimum legal down payment for the purchase date** (with insurance premium added) and **20% down**; rates from the historical series ±0.75 points.
- Minimum down payment rules encoded: from 2024-12-15, 5% of the first $500k + 10% of the rest under $1.5M; 2016-02-15 to 2024-12-14, the same tiers under $1M; 2012-07-09 to 2016-02-14, 5% under $1M; $1M/$1.5M+ requires 20%. [V]
- Default-insurance premium by loan-to-value (2017 schedule; verify current). [E]
- A balance confirmed by the homeowner overrides the model.

### 9.4 Value
- Priority: agent CMA > homeowner-adjusted > licensed AVM > index-adjusted fallback.
- Index-adjusted band widens with time since purchase (8% base, +1 point per 3 years, max 15%).

### 9.5 Consent and call permission
As in §5.1, per contact and per channel, with expiry dates.

---

## 10. Prediction model

### 10.1 Version 1 (launch): transparent rules
Renewal proximity (scaled by confidence), equity, tenure, engagement, check-in answers, cooldown after a recent contact. Top 3 reasons shown. Code: `scoring/rules-v1.ts`.

### 10.2 Version 2 (once there are real outcomes): calibrated gradient boosting
- **Unit:** one row per homeowner per month (snapshot).
- **Label:** the property is newly listed within the next 6 or 12 months (VOW feed match) or the agent records a conversion.
- **Leakage and censoring rules:** features only as of the snapshot; rows after the listing dropped; rows whose full horizon isn't observable yet dropped **whatever their label** (keeping only positives inflates the base rate and breaks calibration; this was caught and fixed by the tests).
- **Model:** histogram gradient boosting, then **isotonic calibration on a later time slice**, so "18%" means about 18 in 100 similar homeowners listed.
- **Evaluation (out of time):** precision@10 per agent per month (agents call ~10 people a day), PR-AUC, Brier score, calibration table, always compared to rules v1.
- **Reasons:** change in probability when each feature is reset to its median (SHAP when dependencies are available).
- **Switch-over rule:** replace rules v1 only when v2 beats it on precision@10 in two consecutive out-of-time windows. [E]
- **Fairness:** no protected characteristics or proxies (names, language guesses). Quarterly audit.

Code: `packages/ml`. On synthetic data the pipeline gives precision@10 of 0.26 vs 0.20 for the rules. That only proves the plumbing works; real accuracy is unknown until there is real data.

---

## 11. Architecture

| Layer | Choice |
|---|---|
| Language | TypeScript (app, workers, core); Python (ML) |
| Web | Next.js App Router |
| Database | PostgreSQL 16 + PostGIS, Canadian region, row-level security per organization |
| Jobs | BullMQ on Redis; one idempotency key per job (e.g. `digest:{contact}:{month}`) |
| Email / SMS | Transactional providers with DKIM/SPF/DMARC; Canadian numbers, STOP/ARRET handling |
| Mail | Print-and-mail API for postcards (Canadian addresses) |
| Payments | Stripe (CAD; GST/HST via Stripe Tax) |
| AI | LLM API with zero-retention / no-training terms |
| Hosting | AWS ca-central-1 or Azure Canada Central; Terraform |

**Design rules:** all business rules live in `packages/core` as pure, tested functions; the consent check runs before every send and cannot be bypassed; every estimate stores its method and inputs; no production personal data in lower environments.

---

## 12. Database

Full script: `packages/db/migrations/0001_init.sql` (tested on Postgres 16). PostGIS in `0002_postgis.sql`.

Key tables: `organizations`, `users` (licence type and number), `memberships`, `sponsorships` (mortgage partner → realtor), `contacts`, `properties`, `ownerships`, **`consents`** (basis, basis date, evidence; personal/family exemptions require an attesting user), **`consent_withdrawals`** (with the 10-business-day deadline), **`call_permissions`** (DNCL status), `mortgage_profiles`, `rate_history`, `price_index`, `valuations` (method, provider, range check), `equity_estimates`, `digests` (records the consent basis used), **`mail_pieces`** (postcards with QR tokens), `messages`, `events`, `checkin_responses`, `scores` (score and calibrated probability), `call_tasks` (legal channel), **`listing_outcomes`** (ML labels), `imports`, `radar_uploads` (7-day purge), `subscriptions`, **`data_licences`**, `audit_log`, `privacy_requests`.

Tested: the script applies cleanly; row-level security hides other organizations' rows; checks reject an invalid postal code, an unattested personal-relationship consent and an out-of-order value range.

---

## 13. AI text-back assistant

Unchanged in design from v0.1, plus:
- Replies only to contacts with valid SMS/email consent; a STOP/ARRET reply is processed before anything else.
- Restricted, read-only tools for one contact (value, renewal, area trend, handoff).
- Never quotes rates, recommends lenders, or gives legal, tax or mortgage advice; distress topics hand off to the agent immediately.
- First AI reply in a thread says it is an automated assistant.

---

## 14. Compliance checklist

**Must be true before launch** (all [L], confirm with counsel):
- [ ] Consent gate blocks email/SMS with no valid basis (implemented: `cemPermission`; tested).
- [ ] Consent requests are only sent electronically where a valid basis exists.
- [ ] Unsubscribe within one click, honoured immediately (legal max 10 business days), link valid ≥ 60 days.
- [ ] Sender identification in every message: agent, brokerage, mailing address, contact method.
- [ ] Phone list shows DNCL status; brokerage DNCL registration recorded; calling hours respected (implemented: `callPermission`, `withinCallingHours`; verify hours).
- [ ] Postcard QR opt-in records the exact wording, timestamp and IP.
- [ ] Personal/family exemption only with per-contact attestation (enforced in the database).
- [ ] Privacy (PIPEDA; Quebec Law 25 for Quebec): data processing agreement with agents, privacy impact assessment, data in Canada, access/deletion requests, breach runbook.
- [ ] Real estate advertising rules: brokerage name, valuations labelled as estimates, AI images labelled.
- [ ] Mortgage content informational only; mortgage questions routed to licensed partners.
- [ ] Data licences recorded with allowed uses; no training on MLS listing content.

---

## 15. Code skeleton (what's built and tested)

```
keyline/
├── apps/
│   ├── web/                     Next.js routes (outlines with responsibilities)
│   │   └── app/(marketing) (app) (portal) api/webhooks unsubscribe
│   └── worker/
│       └── src/jobs/            14 job outlines + digest-send.ts (real consent-gated logic, typechecks)
├── packages/
│   ├── core/                    ✅ implemented + 52 tests passing
│   │   ├── src/dates.ts
│   │   ├── src/mortgage/canadian.ts        semi-annual compounding, renewals
│   │   ├── src/mortgage/down-payment.ts    minimum down payment by date, insurance premium
│   │   ├── src/renewal/estimate.ts         renewal month, window, confidence
│   │   ├── src/equity/estimate.ts          scenario ranges, confirmed override
│   │   ├── src/valuation/                  provider interface, priority, index fallback
│   │   ├── src/compliance/casl.ts          consent bases, expiry, withdrawals, unsubscribe deadline
│   │   ├── src/compliance/dncl.ts          DNCL exemptions, calling hours
│   │   ├── src/compliance/outreach.ts      legal channel per contact, consent recovery
│   │   ├── src/scoring/rules-v1.ts         score + reasons
│   │   ├── src/insights/picker.ts          monthly lead block, equity milestones
│   │   ├── src/radar/summarize.ts          Radar Report aggregates incl. consent breakdown
│   │   └── src/import/                     RFC 4180 CSV parser, column detection, field parsers
│   │   ├── src/feeds/                      ✅ display policy, RESO mapping, ownership reconciliation, listing events
│   │   ├── src/address/match.ts            ✅ Canadian address parsing and matching
│   │   ├── src/valuation/comps.ts          ✅ comparable-sales valuation
│   │   ├── src/valuation/sources.ts        ✅ multi-source value view (licensed + homeowner-entered)
│   │   ├── src/valuation/rent.ts           ✅ long-term rent from leased comparables
│   │   ├── src/market/temperature.ts       ✅ sales-to-new-listings, months of inventory, sale-to-list
│   │   ├── src/affordability/              ✅ purchasing power (stress test, GDS/TDS), equity explorer, move-up, Ontario LTT
│   │   ├── src/lists/opportunities.ts      ✅ 11 opportunity lists
│   │   ├── src/digest/build.ts             ✅ monthly update assembly with feed rules per surface
│   ├── data-sources/            ✅ RESO Web API incremental sync client (paging, retries, watermark); 1 test
│   ├── db/migrations/           ✅ 0001_init.sql + 0003_feeds.sql tested on Postgres 16; 0002_postgis.sql
│   └── ml/                      ✅ panel labelling, calibrated model, metrics; 2 tests passing
└── docs/                        PLAN.md (this file), ADRs
```

Run: `cd packages/core && npx tsx --test test/*.test.ts` · `cd packages/ml && python -m pytest -q`.

**What the tests pin down** (examples): $639.81 textbook payment; balance after a renewal at a new rate; down payment for $1.2M in 2025 ($95k) vs 2023 ($240k); a 2022 closing → renewal April 2027 (medium confidence); implied consent from a June 2025 purchase valid until June 2027; a 2021 client → no email, call needs DNCL check, postcard recovery; CSV with quoted commas, line breaks and BOM; ambiguous dates flagged, not guessed.

---

## 16. Go-to-market and ads

### 16.1 Phases
1. **Phase 0 (weeks 0–4):** data quotes (Teranet AVM; address API; print-and-mail), counsel review of the consent design, **20-agent survey** in your network: willingness to pay on top of their CRM, and how many past clients have express consent on file (the two biggest research gaps). [R]
2. **Design partners (weeks 4–12):** 10–15 serious producers, free 3 months; measure renewal confirmation accuracy and postcard opt-in rate.
3. **Landing page test:** $1,000–1,500 on ads to the Radar page; measure cost per upload before scaling.
4. **Ontario paid launch**, then board events, mortgage-partner channel, BC/AB.

### 16.2 Ad hooks (test 3 × 2 formats)
- *"940,000 Canadian mortgages renew in 2027. Which of your past clients are one of them, and can you legally email them? Free check in 60 seconds."*
- *"Your next listing is already in your database. Keyline shows who, when, and how to reach them."*
- *"Most agents can legally email fewer past clients than they think. See your number free."* (validate with design-partner data before using)

### 16.3 Channels
Meta/Instagram (Ontario agents, brokerage-page engagers, lookalikes), Google Search (realtor CRM Canada, past client follow up), LinkedIn for team leads, OREA/TRREB events, mortgage partners (each brings 5 realtors), and your warm network first. [R]

---

## 17. Roadmap

| Phase | Timing | Scope | Exit criteria |
|---|---|---|---|
| **0. Validate** | Weeks 0–4 | Feed agreement answers (§8.1), legal review, 20-agent survey, comps back-test on one area | Feed scope confirmed; consent design signed off; WTP ≥ $49; comps accuracy measured |
| **1. Radar** ✅ prototype | Weeks 3–8 | Browser-only upload, column mapping, renewal + consent summary, data check, email gate (`apps/radar-web`). Equity/values come after sign-up (server side, VOW comparables) | Under 60s for 1k rows; design partners use it |
| **2. Solo** (dashboard UI ✅ on sample data) | Weeks 8–14 | Contacts, consent centre, monthly email (opted-in), portal opt-in, call list, Stripe | First 25 paying |
| **3. Recovery + Pro** | Weeks 14–22 | Postcards + QR, SMS, AI drafts and text-back, listing pitch | Postcard opt-in rate measured |
| **4. Team + Partner** | Months 5–8 | Seats, co-sponsorship, CRM sync | 250 paying |
| **5. Data moat** | Months 8–14 | VOW outcomes, ML v2 (if it beats rules) | v2 beats rules on precision@10 twice |
| **6. Expansion** | Months 12–24 | BC, AB; French; SOC 2 Type I | 1,000 paying |

---

## 18. Metrics

| Area | Metric |
|---|---|
| Acquisition | Cost per Radar upload; upload → account; account → paid |
| **Consent** | **% of contacts with valid email/SMS consent**; postcard → opt-in rate; call → verbal consent rate; consents expiring in 60 days |
| Data quality | Renewal confirmation rate; estimated vs confirmed month error; AVM coverage |
| Agent value | Calls/texts made from the list; conversations; conversions; attributed deal value |
| Homeowner | Open rate; check-in answer rate; portal visits |
| Model | precision@10, calibration, vs rules baseline |
| Revenue | MRR, plan mix, net revenue retention, logo churn (vs ~14% industry exit) |
| Compliance | Sends blocked by the gate; unsubscribe time; complaint rate |

---

## 19. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Most past clients lack consent, so the update has a small audience at first | High | Consent recovery is a feature; call list works without email consent where calls are exempt; closing-day consent going forward |
| Postcard opt-in rate is low | High | Test copy/offer with design partners before scaling; agent's face and name on the card; useful offer (value + renewal timing) |
| AVM licence too expensive or restrictive | High | Phase 0 quotes; tiered refresh; agent CMA + index fallback; renegotiate at volume |
| Mortgage-first incumbents add a realtor plan | Medium | Move fast; consent and listing-trigger depth; partner model turns brokers into a channel |
| Industry churn (~14%/yr) | Medium | Target serious producers; annual plans; team/brokerage deals |
| Regulatory interpretation differs from ours | High | Counsel review; conservative defaults; audit trail of consent evidence |
| Low willingness to add another tool | Medium | Survey in Phase 0; CRM sync; position as "listing pipeline", not "newsletter" |

---

## 20. Sources

**Your research PDFs (December 2026):** *Sizing the Canadian realtor and mortgage-agent market* and *Project important findings* (CREA/RECO/FSRA/BCFSA/RECA/OACIQ counts, TRREB transaction distribution, churn, NAR spend benchmarks, competitor pricing for Ownwell, Broki, BrokerBot, BrokerPlus, Homebot, Homebeat, BoldTrail, IXACT).

**Verified in this session:**
- CASL implied consent periods and consent-request rule: CRTC guidance on implied consent (crtc.gc.ca/eng/com500/guide.htm); ISED CASL consent page; CASL s. 1(3) and s. 10.
- CASL does not apply to live voice calls: CRTC CASL FAQ (crtc.gc.ca/eng/com500/faq500.htm).
- National DNCL exemptions (18 months / 6 months / express consent): lnnte-dncl.gc.ca exemptions page; CRTC bulletin 2009-283 on real estate agents.
- Interest Act s. 6 ("calculated yearly or half-yearly, not in advance"); FCAC fixed mortgage information box (compounded twice per year).
- Minimum down payment and $1.5M insured cap from 2024-12-15: Department of Finance Canada news releases.
- Teranet AVM methodology and coverage: teranet.ca (DataConnect AVM; AVM product sheet).
- CREA forecasts (Oct 2026), CMHC renewal volumes (via Mortgage Professional Alert), Bank of Canada renewal analysis.
- CREA DDF AI rules (no training on listing content): cloud.info.realtor.ca.

**Still to verify before external use:** default-insurance premium schedule (current), CRTC calling hours, MLS® HPI licensing terms, Teranet pricing, print-and-mail provider pricing, competitor features via hands-on trials.
