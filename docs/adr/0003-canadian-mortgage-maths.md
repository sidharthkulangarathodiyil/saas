# ADR 0003: Canadian mortgage maths

**Status:** Accepted

**Decision.** Fixed-rate balances use semi-annual compounding (Interest Act s. 6: interest "calculated yearly or half-yearly, not in advance"), monthly rate (1 + r/2)^(1/6) − 1. Payments are recalculated at each renewal on the remaining amortization. Equity uses scenario ranges: minimum legal down payment for the purchase date (with default-insurance premium) and 20% down, with rates from the historical effective new-loan series ±0.75 points.

**Why.** US-style r/12 compounding overstates interest. A single-point estimate hides real uncertainty; ranges with visible assumptions are honest and defensible.

**Check.** $100,000 at 6% over 25 years = $639.81/month (test in `test/mortgage.test.ts`).
