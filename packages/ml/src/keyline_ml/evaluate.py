"""Metrics that match how the product is used."""

from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score


def precision_at_k(df: pd.DataFrame, score_col: str, k: int = 10, group_cols=("org_id", "snapshot_month")) -> float:
    """Mean share of true movers among each agent's top-k for each month."""
    def top_k(g: pd.DataFrame) -> float:
        return g.nlargest(k, score_col)["label"].mean()
    return float(df.groupby(list(group_cols)).apply(top_k, include_groups=False).mean())


def report(df: pd.DataFrame, score_col: str, k: int = 10) -> dict:
    y, s = df["label"].to_numpy(), df[score_col].to_numpy()
    return {
        "rows": int(len(df)),
        "base_rate": float(y.mean()),
        "pr_auc": float(average_precision_score(y, s)),
        "roc_auc": float(roc_auc_score(y, s)),
        "brier": float(brier_score_loss(y, np.clip(s, 0, 1))) if s.max() <= 1 else None,
        f"precision_at_{k}": precision_at_k(df, score_col, k),
    }


def calibration_table(df: pd.DataFrame, score_col: str, bins: int = 10) -> pd.DataFrame:
    q = pd.qcut(df[score_col], q=bins, duplicates="drop")
    return df.groupby(q, observed=True).agg(predicted=(score_col, "mean"), actual=("label", "mean"), n=("label", "size")).reset_index()
