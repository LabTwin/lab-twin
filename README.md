# LabTwin – Digital Twin based Lab Health Monitoring and Predictive Workstation Maintenance

B.Tech CSE (Data Science) Project-I, Brainware University. One unified system: **React + Vite**, **Node.js + Express**, **MongoDB** (the only database), a **Python agent** (psutil, PyInstaller) that runs on each lab computer, and an **optional, disabled-until-validated** scikit-learn module.

* Real monitoring only: every number comes from an agent on a real computer. Sensors a machine does not expose are reported as *unavailable / permission denied / sensor error / not supported*; nothing is simulated.
* Health alerts are **rule-based** (thresholds + sustained duration). Anomaly detection and ML predictions are separate kinds and are **not active**.
* A missing heartbeat is shown as "disconnected (lost contact)", never as a confirmed power cut.
* The look of the original *lab-digital-twin* UI is preserved (palette, fonts, sidebar, cards, lab map).

```
frontend/   React + Vite + Tailwind SPA            backend/   Express API, Mongoose models, services
agent/      Python agent, installers, build_exe.py ml/        optional scikit-learn pipeline (guarded)
tests/      backend · frontend · agent · ml        docs/      INSTALLATION · ARCHITECTURE · API · AUDIT · HARDENING · TESTING · FEATURES · WINDOWS_SENSORS
```

## Quick start (development)
```bash
cp .env.example .env            # set JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
mongod --version                # MongoDB 6.0+ must be running
cd backend && npm install && npm start          # API on :5000
cd frontend && npm install && npm run dev       # UI on :5173
```
Sign in as the admin → *Workstations → Add a computer* → install the agent on a lab PC (see `docs/INSTALLATION.md`).
Test agent from source on the same machine: `cd agent && pip install -r requirements.txt && python run_agent.py setup --server http://localhost:5000 --code XXXXX-XXXXX && python run_agent.py run`.

## Roles
Viewer (read) · Technician (acknowledge/resolve alerts, manage maintenance) · Admin (computers, enrollment codes, thresholds, e-mail, users). New sign-ups are Viewers.

## Status
`docs/FEATURES.md` lists what is verified and what is not, `docs/TESTING.md` has the exact results, and `docs/HARDENING.md` records what the last review found and fixed. In short: the backend has been run against a real MongoDB 7.0 with 40 live API checks, the built web app is served by that backend, and a real agent has reported into it. Windows paths, the `.exe` build and click-through testing in a browser have not been run.



