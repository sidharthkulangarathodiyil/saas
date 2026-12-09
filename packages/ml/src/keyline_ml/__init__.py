"""Keyline move-likelihood model (v2). Replaces rules_v1 once real outcomes exist."""

FEATURES = [
    "months_to_renewal",
    "renewal_confidence",   # 0 none, 1 low, 2 medium, 3 high
    "tenure_months",
    "equity_mid",
    "equity_pct",
    "opens_60d",
    "portal_views_30d",
    "positive_replies_90d",
    "checkin_moving",       # 1 yes, 0 no answer, -1 said not moving
    "value_change_12m",
    "is_condo",
]
