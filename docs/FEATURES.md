# Feature status

This document distinguishes functionality included in the current source deliverable from features that are limited, not verified on physical hardware, or planned for later work. A successful automated test does not by itself prove operation in every real deployment environment.

## Included in the current version

| Area | Current implementation / scope |
|---|---|
| Web dashboard | React + Vite application for viewing workstation information, health, telemetry, alerts and maintenance. |
| Backend API | Node.js + Express API with validation, authentication, role checks and service-layer business logic. |
| Database | MongoDB with Mongoose models, including time-series telemetry storage. MongoDB is the only database. |
| Monitoring agent | Python source-code agent. It collects supported system metrics and sends telemetry to the backend using a device token. |
| Offline buffering | Agent keeps unsent telemetry in a bounded local queue and retries when communication is available. Queue capacity is up to 4,000 samples. |
| Workstation enrollment | Administrator-generated enrollment codes are used to enrol agents and issue device credentials. |
| Rule-based alerts | Server evaluates configured thresholds and sustained-duration conditions. |
| Health score | Score and health band are derived from open alerts; the score is rule-based, not an ML prediction. |
| Maintenance | Technicians can acknowledge/resolve alerts and manage maintenance tasks according to role permissions. |
| Optional ML code | Guarded training/evaluation/prediction pipeline is present, but live ML prediction is disabled pending validation on real data. |

## Testing and verification status

The project includes automated tests for backend logic and API behaviour, frontend rendering/utilities, Python agent behaviour and ML pipeline safeguards. The recorded test results in `TESTING.md` describe the test run and its environment. Re-run tests on the exact final submission after cleanup; do not assume a previous test result covers later file changes.

## Agent operation

The monitoring agent is provided as Python source code. Run `agent/run_agent.py` with the dependencies listed in `agent/requirements.txt` as described in `docs/INSTALLATION.md`.

## Not yet verified in the target environment

- Full interactive click-through of every screen in a real browser session.
- Real Windows temperature/fan/WMI readings on the target laboratory computers.
- SMART readings from the actual physical disks used in the lab.
- Successful delivery of alert emails through the intended SMTP server.
- Load behaviour with a large fleet of computers.
- Long-duration unattended operation and restart behaviour on the final deployment machines.

## Partially supported / environment-dependent

- Windows temperature and fan readings may require LibreHardwareMonitor or compatible sensor software. If unavailable, the agent should report a status rather than invent a value.
- SMART information depends on smartmontools, drive support and sufficient permissions.
- Fan and temperature availability varies by operating system, firmware and hardware.
- The web application polls for updates; it does not provide instantaneous push updates through WebSockets.
- Thresholds are configurable but are not automatically personalised for each workstation.

## Deliberately disabled or not implemented

- **Supervised ML predictions:** disabled until sufficient real telemetry and confirmed failure labels are available and a model passes validation. The current backend prediction service does not provide live predictions.
- **Anomaly detection:** not implemented.
- **Confirmed power-loss detection:** not possible from a missing heartbeat alone; an independent power monitor would be needed.

## Future improvements

Potential future work includes broader physical-hardware validation, browser-based end-to-end testing, SMTP delivery testing, larger-scale load testing, real-data ML validation and live prediction integration after approval.
