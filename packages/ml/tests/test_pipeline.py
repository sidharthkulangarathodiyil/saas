import pandas as pd

from keyline_ml.evaluate import report
from keyline_ml.model import explain_row, train
from keyline_ml.panel import label_panel, time_split
from keyline_ml.synthetic import make_panel


def test_label_panel_drops_post_event_and_censored_rows():
    snaps = pd.DataFrame({
        "ownership_id": [1, 1, 1, 2, 2],
        "snapshot_month": pd.PeriodIndex(["2025-01", "2025-02", "2025-03", "2025-01", "2025-06"], freq="M"),
    })
    outcomes = pd.DataFrame({"ownership_id": [1], "listed_month": pd.PeriodIndex(["2025-03"], freq="M")})
    df = label_panel(snaps, outcomes, horizon=3, data_end=pd.Period("2025-07", freq="M"))
    # owner 1: Jan/Feb labelled 1, Mar dropped (event month). owner 2: Jan kept (6 months observable), Jun censored.
    assert df[df.ownership_id == 1]["label"].tolist() == [1, 1]
    assert df[df.ownership_id == 2]["snapshot_month"].astype(str).tolist() == ["2025-01"]


def test_model_beats_baseline_and_is_calibrated_on_synthetic():
    snaps, outcomes, end = make_panel(n_owners=2500, months=36)
    df = label_panel(snaps, outcomes, horizon=6, data_end=end)
    train_df, calib_df, test_df = time_split(df, pd.Period("2024-06", "M"), pd.Period("2024-12", "M"))
    assert train_df.snapshot_month.max() < calib_df.snapshot_month.min() < test_df.snapshot_month.min()

    model = train(train_df, calib_df)
    test_df = test_df.copy()
    test_df["p"] = model.predict_proba(test_df)
    test_df["rules"] = (test_df.months_to_renewal <= 6) * 30 + (test_df.equity_pct >= 0.4) * 10 + (test_df.opens_60d >= 3) * 10

    m, r = report(test_df, "p"), report(test_df, "rules")
    assert m["pr_auc"] > r["pr_auc"]
    assert m["precision_at_10"] >= r["precision_at_10"]
    assert abs(test_df["p"].mean() - test_df["label"].mean()) < 0.03  # calibrated on average

    top = test_df.nlargest(1, "p").iloc[0]
    reasons = explain_row(model, top)
    assert 1 <= len(reasons) <= 3
