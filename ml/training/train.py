from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from .dataset import FEATURES, build_windows, load_failures, load_telemetry

SEED = 7
MIN_MACHINES = 5
MIN_POSITIVE_WINDOWS = 30
MIN_FAILING_MACHINES = 3


class NotEnoughData(Exception):
    pass


def check_enough(windows: pd.DataFrame) -> None:
    machines = windows["workstationId"].nunique()
    positives = int(windows["label"].sum())
    failing = windows.loc[windows["label"] == 1, "workstationId"].nunique()
    problems = []
    if machines < MIN_MACHINES:
        problems.append(f"{machines} machines (need at least {MIN_MACHINES})")
    if positives < MIN_POSITIVE_WINDOWS:
        problems.append(f"{positives} positive windows (need at least {MIN_POSITIVE_WINDOWS})")
    if failing < MIN_FAILING_MACHINES:
        problems.append(f"{failing} distinct machines with a confirmed failure (need at least {MIN_FAILING_MACHINES})")
    if problems:
        raise NotEnoughData(
            "Not enough real data to train a trustworthy model: "
            + "; ".join(problems)
            + ". Keep collecting telemetry and recording confirmed failures."
        )


def candidates() -> dict:
    def imp():
        return SimpleImputer(strategy="median", add_indicator=True)

    return {
        "logistic_regression": make_pipeline(
            imp(), StandardScaler(), LogisticRegression(class_weight="balanced", max_iter=2000, random_state=SEED)
        ),
        "random_forest": make_pipeline(
            imp(),
            RandomForestClassifier(n_estimators=200, min_samples_leaf=5, class_weight="balanced_subsample", random_state=SEED, n_jobs=-1),
        ),
        "gradient_boosting": HistGradientBoostingClassifier(max_depth=4, learning_rate=0.05, random_state=SEED),
    }


def train(windows: pd.DataFrame, out_dir: Path, horizon_days: int) -> dict:
    check_enough(windows)
    X, y, groups = windows[FEATURES].to_numpy(dtype=float), windows["label"].to_numpy(), windows["workstationId"].to_numpy()
    folds = min(5, len(set(groups)))
    scores = {}
    for name, model in candidates().items():
        oof = np.zeros(len(y))
        scored = np.zeros(len(y), dtype=bool)
        for train_idx, test_idx in GroupKFold(n_splits=folds).split(X, y, groups):
            if len(set(y[train_idx])) < 2:
                continue
            fitted = sklearn.base.clone(model).fit(X[train_idx], y[train_idx])
            oof[test_idx] = fitted.predict_proba(X[test_idx])[:, 1]
            scored[test_idx] = True
        if len(set(y[scored])) < 2:
            raise NotEnoughData("Cross-validation could not score the model: too few machines with confirmed failures in each split.")
        scores[name] = float(average_precision_score(y[scored], oof[scored]))
    best = max(scores, key=scores.get)
    final = sklearn.base.clone(candidates()[best]).fit(X, y)

    out_dir.mkdir(parents=True, exist_ok=True)
    joblib.dump(final, out_dir / "model.joblib")
    meta = {
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "sklearn": sklearn.__version__,
        "model": best,
        "cv_average_precision": scores,
        "horizon_days": horizon_days,
        "features": FEATURES,
        "data_source": "real_telemetry",
        "windows": int(len(y)),
        "positive_windows": int(y.sum()),
        "machines": int(len(set(groups))),
        "validated": False,
        "note": "Not validated. Do not show predictions to users until ml.evaluation.evaluate passes on held-out machines and the model is approved.",
    }
    (out_dir / "metadata.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return meta


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--telemetry", type=Path, required=True)
    ap.add_argument("--failures", type=Path, required=True)
    ap.add_argument("--out", type=Path, default=Path("models"))
    ap.add_argument("--horizon-days", type=int, default=7)
    args = ap.parse_args(argv)
    windows = build_windows(load_telemetry(args.telemetry), load_failures(args.failures), args.horizon_days)
    if windows.empty:
        print("No usable windows were built from the telemetry.", file=sys.stderr)
        return 1
    try:
        meta = train(windows, args.out, args.horizon_days)
    except NotEnoughData as exc:
        print(exc, file=sys.stderr)
        return 2
    print(f"Trained {meta['model']} (not validated). Next: python -m ml.evaluation.evaluate --models {args.out} ...")
    return 0


if __name__ == "__main__":
    sys.exit(main())
