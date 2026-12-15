from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
from sklearn.metrics import average_precision_score, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import GroupShuffleSplit

from ml.training.dataset import FEATURES, build_windows, load_failures, load_telemetry
from ml.training.train import SEED, candidates, check_enough

MIN_AUC = 0.80
MIN_PRECISION = 0.50
MIN_RECALL = 0.50


def evaluate(windows, models_dir: Path) -> dict:
    check_enough(windows)
    X, y, g = windows[FEATURES].to_numpy(dtype=float), windows["label"].to_numpy(), windows["workstationId"].to_numpy()
    meta = json.loads((models_dir / "metadata.json").read_text())
    split = GroupShuffleSplit(n_splits=1, test_size=0.3, random_state=SEED)
    train_idx, test_idx = next(split.split(X, y, g))
    if len(set(y[test_idx])) < 2:
        raise ValueError("The held-out machines contain only one class; collect more failure events before evaluating.")
    from sklearn.base import clone

    model = clone(candidates()[meta["model"]]).fit(X[train_idx], y[train_idx])
    prob = model.predict_proba(X[test_idx])[:, 1]
    pred = (prob >= 0.5).astype(int)
    report = {
        "held_out_machines": int(len(set(g[test_idx]))),
        "held_out_windows": int(len(test_idx)),
        "roc_auc": float(roc_auc_score(y[test_idx], prob)),
        "average_precision": float(average_precision_score(y[test_idx], prob)),
        "precision": float(precision_score(y[test_idx], pred, zero_division=0)),
        "recall": float(recall_score(y[test_idx], pred, zero_division=0)),
        "base_rate": float(np.mean(y[test_idx])),
    }
    report["passes_minimum_bar"] = bool(
        report["roc_auc"] >= MIN_AUC and report["precision"] >= MIN_PRECISION and report["recall"] >= MIN_RECALL
    )
    return report


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--telemetry", type=Path, required=True)
    ap.add_argument("--failures", type=Path, required=True)
    ap.add_argument("--models", type=Path, default=Path("models"))
    ap.add_argument("--approve", action="store_true", help="mark the model validated (only if it passed; a human decision)")
    args = ap.parse_args(argv)
    windows = build_windows(load_telemetry(args.telemetry), load_failures(args.failures))
    report = evaluate(windows, args.models)
    (args.models / "evaluation.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))
    if args.approve:
        if not report["passes_minimum_bar"]:
            print("Refusing to approve: the model does not meet the minimum bar.", file=sys.stderr)
            return 3
        meta_path = args.models / "metadata.json"
        meta = json.loads(meta_path.read_text())
        meta.update(validated=True, note="Approved after held-out evaluation. Re-evaluate whenever the fleet changes.")
        meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
        print("Model marked validated.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
