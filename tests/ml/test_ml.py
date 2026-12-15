import json
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from ml.evaluation.evaluate import evaluate
from ml.prediction.predict import predict
from ml.training.dataset import FEATURES, build_windows
from ml.training.train import NotEnoughData, check_enough, train


def fake_fleet(machines, failing, hours=24 * 30, seed=1):
    rng = np.random.default_rng(seed)
    rows, fails = [], []
    start = pd.Timestamp("2026-01-01", tz="UTC")
    for m in range(machines):
        ws = f"WS-{m:04d}"
        will_fail = m < failing
        for h in range(hours):
            ts = start + pd.Timedelta(hours=h)
            drift = (h / hours) * 20 if will_fail else 0
            rows.append(
                json.dumps(
                    {
                        "kind": "telemetry",
                        "workstationId": ws,
                        "ts": ts.isoformat(),
                        "cpu": 20 + rng.normal(0, 3),
                        "ram": 40 + rng.normal(0, 3),
                        "tempC": 45 + drift + rng.normal(0, 2),
                        "diskPct": 50,
                        "diskRead": 100,
                        "diskWrite": 100,
                        "uptimeSec": h * 3600,
                        "smart": {"reallocated": int(drift), "pending": 0, "uncorrectable": 0},
                    }
                )
            )
        if will_fail:
            fails.append({"workstationId": ws, "timestamp": (start + pd.Timedelta(hours=hours - 1)).isoformat(), "kind": "disk_failure"})
    return rows, pd.DataFrame(fails)


class MlPipelineTests(unittest.TestCase):
    def windows(self, machines, failing):
        rows, fails = fake_fleet(machines, failing)
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "t.jsonl"
            p.write_text("\n".join(rows))
            from ml.training.dataset import load_telemetry

            tele = load_telemetry(p)
        if len(fails):
            fails["timestamp"] = pd.to_datetime(fails["timestamp"], utc=True)
        else:
            fails = pd.DataFrame(columns=["workstationId", "timestamp", "kind"])
        return build_windows(tele, fails)

    def test_refuses_tiny_or_unlabelled_data(self):
        with self.assertRaises(NotEnoughData):
            check_enough(self.windows(3, 1))
        with self.assertRaises(NotEnoughData):
            check_enough(self.windows(8, 0))

    def test_trains_but_stays_unvalidated_and_prediction_refuses(self):
        w = self.windows(10, 6)
        with tempfile.TemporaryDirectory() as d:
            out = Path(d)
            meta = train(w, out, 7)
            self.assertFalse(meta["validated"])
            self.assertEqual(meta["data_source"], "real_telemetry")
            self.assertEqual(sorted(meta["features"]), sorted(FEATURES))
            res = predict({k: 1.0 for k in FEATURES}, out)
            self.assertFalse(res["enabled"])
            self.assertIn("not been validated", res["reason"])
            report = evaluate(w, out)
            self.assertIn("roc_auc", report)
            self.assertIn("passes_minimum_bar", report)
            meta_path = out / "metadata.json"
            m = json.loads(meta_path.read_text())
            m["validated"] = True
            meta_path.write_text(json.dumps(m))
            ok = predict({k: 1.0 for k in FEATURES}, out)
            self.assertTrue(ok["enabled"])
            self.assertEqual(ok["kind"], "ml")
            self.assertTrue(0 <= ok["probability"] <= 1)

    def test_no_model_means_disabled(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertFalse(predict({}, Path(d))["enabled"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
