from __future__ import annotations

import json
import sys
from pathlib import Path

import joblib
import numpy as np

from ml.training.dataset import FEATURES


def predict(features: dict, models_dir: Path) -> dict:
    meta_path, model_path = models_dir / "metadata.json", models_dir / "model.joblib"
    if not meta_path.is_file() or not model_path.is_file():
        return {"enabled": False, "reason": "no trained model installed"}
    meta = json.loads(meta_path.read_text())
    if meta.get("validated") is not True:
        return {"enabled": False, "reason": "model has not been validated"}
    row = np.array([[float(features[k]) if features.get(k) is not None else np.nan for k in FEATURES]])
    prob = float(joblib.load(model_path).predict_proba(row)[0, 1])
    return {
        "enabled": True,
        "kind": "ml",
        "probability": prob,
        "horizon_days": meta["horizon_days"],
        "model": meta["model"],
        "validated": True,
    }


if __name__ == "__main__":
    models = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("models")
    print(json.dumps(predict(json.load(sys.stdin), models)))
