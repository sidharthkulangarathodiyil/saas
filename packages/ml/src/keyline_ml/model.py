"""Gradient-boosted classifier with isotonic calibration on a later time slice.

Output is a calibrated probability of listing within the horizon, so
"0.18" means roughly 18 in 100 similar homeowners listed. Ranking quality is
judged by precision@k per agent (agents call ~10 people a day).
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.frozen import FrozenEstimator

from . import FEATURES


@dataclass
class MoveModel:
    calibrated: CalibratedClassifierCV
    features: list[str]
    medians: pd.Series

    def predict_proba(self, X: pd.DataFrame) -> np.ndarray:
        return self.calibrated.predict_proba(X[self.features])[:, 1]


def train(train_df: pd.DataFrame, calib_df: pd.DataFrame, features: list[str] = FEATURES, seed: int = 7) -> MoveModel:
    base = HistGradientBoostingClassifier(
        learning_rate=0.05,
        max_iter=400,
        max_leaf_nodes=31,
        min_samples_leaf=50,
        l2_regularization=1.0,
        early_stopping=True,
        validation_fraction=0.15,
        random_state=seed,
    )
    base.fit(train_df[features], train_df["label"])
    calibrated = CalibratedClassifierCV(FrozenEstimator(base), method="isotonic")
    calibrated.fit(calib_df[features], calib_df["label"])
    return MoveModel(calibrated=calibrated, features=list(features), medians=train_df[features].median())


def explain_row(model: MoveModel, row: pd.Series, top: int = 3) -> list[tuple[str, float]]:
    """Local reasons: drop in probability when each feature is reset to its median."""
    x = row[model.features].to_frame().T.astype(float)
    p = model.predict_proba(x)[0]
    deltas = []
    for f in model.features:
        x2 = x.copy()
        x2[f] = model.medians[f]
        deltas.append((f, float(p - model.predict_proba(x2)[0])))
    deltas.sort(key=lambda t: t[1], reverse=True)
    return [d for d in deltas if d[1] > 0][:top]
