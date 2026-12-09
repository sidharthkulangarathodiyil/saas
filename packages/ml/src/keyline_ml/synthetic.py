"""Synthetic data for pipeline tests only. Never used to report real accuracy."""

from __future__ import annotations

import numpy as np
import pandas as pd


def make_panel(n_owners: int = 3000, months: int = 36, n_orgs: int = 30, seed: int = 1):
    rng = np.random.default_rng(seed)
    start = pd.Period("2023-01", freq="M")
    rows, outcomes = [], []
    for oid in range(n_owners):
        org = f"org{oid % n_orgs}"
        renewal_offset = int(rng.integers(0, 60))
        equity_pct = float(np.clip(rng.normal(0.35, 0.15), 0, 0.95))
        tenure0 = int(rng.integers(12, 180))
        engaged = float(rng.random())
        is_condo = int(rng.random() < 0.3)
        listed = None
        for m in range(months):
            month = start + m
            mtr = (renewal_offset - m) % 60
            opens = int(rng.poisson(3 * engaged))
            portal = int(rng.random() < 0.2 * engaged)
            checkin = 1 if (rng.random() < 0.02 and engaged > 0.6) else 0
            rows.append({
                "ownership_id": oid, "org_id": org, "snapshot_month": month,
                "months_to_renewal": mtr, "renewal_confidence": 2, "tenure_months": tenure0 + m,
                "equity_mid": equity_pct * 900_000, "equity_pct": equity_pct,
                "opens_60d": opens, "portal_views_30d": portal, "positive_replies_90d": int(checkin),
                "checkin_moving": checkin, "value_change_12m": float(rng.normal(0.01, 0.04)), "is_condo": is_condo,
            })
            if listed is None:
                logit = -6.2 + 1.6 * (mtr <= 6) + 0.9 * (mtr <= 12) + 1.8 * equity_pct + 0.25 * opens + 0.8 * portal + 2.0 * checkin
                if rng.random() < 1 / (1 + np.exp(-logit)):
                    listed = month + 1
                    outcomes.append({"ownership_id": oid, "listed_month": listed})
        # owners keep being observed; panel builder drops post-event rows
    return pd.DataFrame(rows), pd.DataFrame(outcomes, columns=["ownership_id", "listed_month"]), start + months - 1
