# Predictive maintenance (optional, disabled until validated)

**Delivery status:** the ML code is an offline preparation/training/evaluation pipeline. It is not an active live prediction feature in the current application.

LabTwin ships with **rule-based alerts only**. There is no failure probability anywhere in the UI.
This folder is the path to a genuine model once enough real data exists. Three different things are
kept apart everywhere (API `kind`, UI labels, e-mails):

| kind | what it is | status |
|---|---|---|
| `rule` | fixed thresholds with sustained-duration checks | active |
| `anomaly` | statistical "unusual for this machine" detection | not implemented |
| `ml` | validated supervised model | disabled (`ML_ENABLED=false`) |

The model in the earlier "Lab Twin 4" project was trained on **simulated** fleets and a formula-based engine;
neither was carried over because its scores say nothing about real lab computers.

## What you need before training
* Weeks of real telemetry from several computers (`npm run export:telemetry`).
* Confirmed hardware failures with dates, recorded as `failures.csv`:
  `workstationId,timestamp,kind` (e.g. `WS-1A2B3C4D,2026-12-02T09:30:00Z,disk_failure`).
* At least 5 machines, 30 positive windows and 3 distinct failing machines (enforced in code).

## Steps
```bash
pip install -r ml/requirements.txt
cd backend && npm run export:telemetry -- --out ../ml/data/telemetry.jsonl --days 90 && cd ..
python -m ml.training.train --telemetry ml/data/telemetry.jsonl --failures ml/data/failures.csv --out ml/models
python -m ml.evaluation.evaluate --telemetry ml/data/telemetry.jsonl --failures ml/data/failures.csv --models ml/models
python -m ml.evaluation.evaluate ... --approve        # only after reading the report; refused if the bar is not met
```
Training writes `validated: false`. `prediction/predict.py` refuses to output anything until a person approves.
The backend side is `backend/src/services/mlService.js` (currently a stub that returns no predictions); wiring it to
`predict.py` is the last step, after approval.
