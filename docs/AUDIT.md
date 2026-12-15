# Technical audit of the two source projects

Date of audit: 11 Nov 2026. Sources: `lab-digital-twin.zip` (**ORIG**), `labtwin (4).zip` (**LT4**), Review-I and Review-II.


Everything below was observed in the files; nothing is assumed.

## 1. What each project is

| | ORIG (lab-digital-twin) | LT4 (labtwin 4) |
|---|---|---|
| Frontend | React + Vite + Tailwind, warm cream / mint / teal / forest design, Space Grotesk + Inter + JetBrains Mono | A separate plain-JS front end (`web/`) plus a second `frontend/` folder |
| Backend | Node + Express, role-based auth | Node server using `node:sqlite` |
| Database | **JSON file store** (`backend/src/db/data/db.json`) | **SQLite** (`server/src/db.js`, `schema.sql`); MongoDB only "when `MONGODB_URI` is set" |
| Agent | small Node script (`backend/agent/labtwin-agent.js`) | Python agent (psutil, SMART and local buffering) |
| ML | formula-based predictive controllers, "what-if" simulator | scikit-learn trained on **synthetic** data (`metadata.json`: `data_source: synthetic`, `is_real_data: false`) |

## 2. Findings against the requirements

### Retain (re-used or ported)
* **ORIG visual identity**: `tailwind.config.js`, `index.css`, `index.html`, `package.json` dependency set and lockfile are carried over unchanged; Card, Button, StatPill, PcIcon, sidebar and top-bar markup, the HealthRing, the hub-and-spoke lab map and the status colours were ported with the same classes.
* **ORIG**: role model (viewer / technician / admin, new sign-ups start as viewer), protected routes, scrypt password hashing idea.
* **LT4 agent design**: psutil collection, per-computer hashed device id, enrollment code flow (only hashes stored), graceful-shutdown report, `smartctl` parsing and private-network rule for plain HTTP.

### Modify
* Agent buffer: LT4 used **SQLite** → replaced by a plain **JSON-Lines file queue** (requirement: file-based queue, no SQLite anywhere).
* Agent sensors: LT4 returned `null` for missing sensors → replaced by the five explicit statuses (`available / unavailable / permission_denied / sensor_error / not_supported`), enforced again server-side.
* Agent metrics extended to the full list in the brief (swap, CPU frequency, physical cores, partitions, disk I/O rates, interfaces, boot time, fan, battery health, manufacturer/model, drive models); sample format is camelCase JSON validated by the backend.
* Reporting interval: now set by the administrator on the dashboard and picked up by the agent from each server reply (ORIG/LT4 set it on the agent).
* Disconnection wording: states are `waiting / online / offline (clean shutdown) / disconnected (lost contact)`. ORIG used a "power cut" notion; the system never claims a power failure from a missing heartbeat.
* Alerts: one open alert per workstation+rule (unique partial index), sustained-duration checks, auto-resolution, e-mail once per problem plus cooldown.

### Remove
* ORIG `frontend/src/lib/data.js`: a **seeded-random fleet of fictional lab instruments** ("Analytical Balance", "PCR Thermocycler", …) and generated 24-hour histories. Removed entirely; every number on screen now comes from an agent via the API.
* ORIG formula-based predictive controllers and the what-if simulator; LT4 `rules.js` formula "predictive" engine. Presented as predictions but not ML.
* ORIG `ReplayScrubber` (24-hour "replay" built from generated states).
* ORIG JSON file store and LT4 SQLite database / `schema.sql` → **MongoDB only**.
* LT4 demo fleet (`server/src/demo.js`) and `ml/synth.py`, `export_demo.py`, `make_fixtures.py`, the synthetic model files: results say nothing about real computers.
* LT4 Docker files (`Dockerfile`, `docker-compose.yml`): not required by the brief.
* ORIG e-mail OTP sign-up (`otp.js`): would lock people out whenever SMTP is not configured. Sign-up is open and starts at Viewer; an admin promotes. (Can be re-added later if the lab wants verified e-mail.)
* Two front ends in LT4 and two agents (Node and Python): one React front end and one Python agent remain.

### Missing in both, now implemented
* MongoDB models with indexes, a **time-series telemetry collection** and TTL retention.
* Workstation detail page with hardware, history charts, SMART, partitions, alerts, maintenance.
* Real analytics (fleet and per-computer), maintenance workflow with technician assignment and reminders.
* Email notification history and SMTP via environment variables.
* Enrollment codes managed from the UI, revoke credential, delete computer.
* Demo data limited to two clearly labelled records created only by an explicit command.

### Security and performance problems found
* LT4 stored the primary data in SQLite and optionally in a second store ("two competing databases").
* Agent credentials must be hashed at rest: done (SHA-256 of a 256-bit token; enrollment codes also hashed).
* Per-request role re-check against MongoDB, token-version invalidation on role change, login timing equalisation, rate limits on login / enrollment / telemetry, `helmet`, strict CORS, body-size limit, input validation with range checks.
* Telemetry stores only changing readings; hardware details live once on the workstation document (no repeated static data).

## 3. Mandatory-stack check of the result
No SQLite, MySQL, PostgreSQL, Flask, Flux, TensorFlow, Docker or second frontend framework exists in the project (verified by search, see `docs/TESTING.md`).
