# ADR 0004: Move model labelling, censoring and calibration

**Status:** Accepted

**Decision.** One row per homeowner per month. Label = newly listed within the horizon after the snapshot. Drop rows at/after the listing. Drop rows whose horizon is not fully observable **regardless of label**. Train histogram gradient boosting on the earliest period, calibrate (isotonic) on the next period, test on the latest. Compare with rules v1 on precision@10 per agent per month; switch only after two consecutive wins.

**Why.** An earlier version kept unobservable positives and dropped unobservable negatives; the test suite caught the inflated base rate (predicted 10% vs actual 14%). Out-of-time evaluation matches how the model is used.
