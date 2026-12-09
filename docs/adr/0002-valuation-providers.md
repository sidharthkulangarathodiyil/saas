# ADR 0002: License valuations; keep providers swappable

**Status:** Accepted

**Context.** Building a Canadian AVM needs sold data we can't legally train on (MLS listing content) and years of tuning. Licensed AVMs exist (Teranet "Home Value Range": >80% of Canadian properties, >90% urban). Licence terms and prices change.

**Decision.** All sources implement `ValuationProvider`. With IDX/VOW approval, our comparable-sales model on VOW sold data is the main source. Priority: agent CMA > homeowner-adjusted > comparable sales (confidence ≥ 0.5) > licensed AVM > weaker comparable sales > index (`pickBestValuation`). No scraped third-party estimates. Every valuation stores method, provider, as-of date and inputs; `data_licences` records allowed uses and cache limits.

**Consequences.** AVM cost is the main variable cost; refresh frequency is tiered (monthly for engaged or near-renewal homes, quarterly otherwise). Vendor evaluation uses MdAPE, PPE10 and coverage by region.
