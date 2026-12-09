"""Builds the training panel: one row per (ownership, snapshot month).

Label: 1 if the property is newly listed within `horizon` months AFTER the
snapshot month, else 0. Leakage and censoring rules:
- features are computed by the caller "as of" the snapshot month only
- snapshots after the first listing are dropped (the event already happened)
- snapshots whose full horizon is not yet observable are dropped (censored),
  whatever their label
"""

from __future__ import annotations

import pandas as pd


def label_panel(
    snapshots: pd.DataFrame,
    outcomes: pd.DataFrame,
    horizon: int,
    data_end: pd.Period,
) -> pd.DataFrame:
    """
    snapshots: columns [ownership_id, snapshot_month (Period[M]), ...features]
    outcomes:  columns [ownership_id, listed_month (Period[M])]
    """
    first = outcomes.groupby("ownership_id", as_index=False)["listed_month"].min()
    df = snapshots.merge(first, on="ownership_id", how="left")

    # Drop rows at/after the event.
    after_event = df["listed_month"].notna() & (df["snapshot_month"] >= df["listed_month"])
    df = df.loc[~after_event].copy()

    months_ahead = (df["listed_month"] - df["snapshot_month"]).apply(
        lambda x: x.n if pd.notna(x) else None
    )
    df["label"] = ((months_ahead.notna()) & (months_ahead <= horizon)).astype(int)

    # Censoring: keep only snapshots whose full horizon is observable. Dropping
    # unobservable negatives but keeping positives would inflate the base rate
    # and break calibration, so both are dropped.
    observable = (data_end - df["snapshot_month"]).apply(lambda x: x.n) >= horizon
    df = df.loc[observable].copy()
    return df.drop(columns=["listed_month"]).reset_index(drop=True)


def time_split(df: pd.DataFrame, train_end: pd.Period, calib_end: pd.Period):
    """Out-of-time split: train <= train_end < calibration <= calib_end < test."""
    train = df[df["snapshot_month"] <= train_end]
    calib = df[(df["snapshot_month"] > train_end) & (df["snapshot_month"] <= calib_end)]
    test = df[df["snapshot_month"] > calib_end]
    return train, calib, test
