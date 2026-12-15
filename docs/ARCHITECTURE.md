# Architecture

```
 Lab computer                                   Server
┌──────────────────────┐   HTTPS/REST    ┌───────────────────────────┐   ┌───────────┐
│ labtwin-agent (Python│  Bearer token   │ Express API (Node.js)     │──▶│ MongoDB   │
│ psutil, smartctl)    │ ───────────────▶│ routes→controllers→services│   │ users     │
│ · collect every N s  │  /api/agent/*   │ · validation, rate limits │   │ workstations
│ · JSONL queue offline│                 │ · alert engine (rules)    │   │ telemetry (time-series)
└──────────────────────┘                 │ · monitor loop, e-mail    │   │ alerts, maintenance
                                         └───────────▲───────────────┘   │ agentEnrollments
 Browser: React + Vite SPA ─ cookie ───────────────────┘ /api/*           │ notifications, settings
                                                                          │ modelPredictions (unused)
```
Optional ML (`ml/`, Python/scikit-learn) works offline on an export and is not wired to the UI.

## Code layout
Layers depend only downward; nothing below imports from above.

```
backend/src
  routes/        URL → middleware → controller; role and rate-limit rules live here
  controllers/   HTTP only: read and validate the request, call one service, shape the response
  services/      all business rules and database work
    accountService     register, sign in, change password, sign out everywhere
    userService        roles, activation, admin password reset
    enrollmentService  one-time codes: create, redeem atomically, refund
    agentService       enroll a computer, record agent errors and shutdowns
    workstationService list, update, delete, telemetry history
    ingestService      validate-then-store telemetry, run the alert engine
    alertEngine        pure rules: samples + thresholds → desired alerts
    alertService       reconcile desired alerts with stored ones, health, acknowledge/resolve
    maintenanceService playbook recommendations, manual tasks, state transitions
    analyticsService   dashboard summary, cached fleet history
    monitorService     background loop: lost contact, agent-error expiry, reminders
    emailService, settingsService, serializers, health, connection
  middleware/    auth (cookie or Bearer, role checks), validation helpers, rate limits, errors
  models/        Mongoose schemas
  config/        environment parsing, start-up checks, database set-up
  utils/         pure helpers: password policy, sample validation, security, time

agent/labtwin_agent
  main.py        command-line entry point for agent setup and reporting
  runtime.py     reporting engine: batching, retry, error reports, single-instance lock, logging
  collector.py   builds one sample from the sensors
  sensors.py     temperature, fans, battery, number cleaning
  hardware.py    hardware description and device id
  smart.py       smartctl reading        system.py  platform helpers
  config.py, client.py, buffer.py, service.py

frontend/src
  pages/         one file per screen: loads data and composes components
  components/    ui (building blocks), layout, account, settings, workstation, twin, charts, alerts
  hooks/ context/ services/ utils/
```

## Data flow
1. Admin creates an **enrollment code** (hash stored, expiry, max uses).
2. Agent `setup` posts code + hashed device id + hardware → server atomically consumes one use, creates (or re-uses, by device id) the workstation and returns a **device token** (only its SHA-256 is stored). Same computer enrolling twice = same workstation.
3. Agent posts batches of samples (`POST /api/agent/telemetry`, ≤200 samples, oldest first). The server validates every field (ranges, sensor statuses), skips samples not newer than the newest stored one (so retries are idempotent), evaluates the rules, stores compact documents in the **time-series** collection, updates the workstation's `latest`, reconciles alerts and recomputes health. The reply carries the current reporting interval.
4. The React app polls the API (15–30 s) and shows what is stored. Nothing is generated in the browser.

## Sensor handling
Temperature, fan, battery and SMART blocks carry `status ∈ {available, unavailable, permission_denied, sensor_error, not_supported}`. Values exist only when `available`; the server converts missing/out-of-range readings to `sensor_error`. Rules ignore anything not `available`. Charts leave gaps; cards show the reason.

## Connection states (derived on every read from `lastSyncAt`)
| state | meaning |
|---|---|
| waiting | registered, no data yet |
| online | reported within `max(3 × interval, 120 s)` |
| offline | the agent reported a normal shutdown |
| disconnected | contact lost without a shutdown report — cause unknown (network, power, crash, agent stopped). Never presented as a confirmed power cut. |

## Alerts
Rule alerts (`kind: "rule"`): CPU, memory, disk space, temperature (sustained), SMART failure / bad sectors / NVMe wear, battery wear, long uptime, disconnected, agent error. Thresholds and sustain times are configurable (Settings). A partial unique index allows one open alert per workstation + rule; a problem that clears resolves its alert automatically. `anomaly` and `ml` kinds exist in the schema to keep them distinct but nothing produces them yet.

E-mail: only for allow-listed rules at or above `EMAIL_MIN_SEVERITY`, once when the alert is created, with a cooldown per workstation+rule; every attempt (sent / failed / skipped) is stored in `notifications`.

## Health score
`healthFromAlerts`: the worst open rule alert decides the band (none 85–100, info 65–84, warning 45–64, critical 0–44), each extra alert lowers the score by 4 inside the band. Explainable, deterministic, not machine learning; the UI says "rule-based".

## Security summary
scrypt password hashing · common-password and email-in-password checks · session in an HttpOnly, SameSite=Strict cookie (not readable by page scripts) with a required `X-LabTwin-Client` header on state-changing calls · JWT (HS256, expiry, token-version revocation, role re-checked in MongoDB per request) · logout, sign-out-everywhere, password change that ends other sessions, admin password reset with forced change · login throttling per address and per account · agent tokens and enrollment codes stored hashed · helmet, CORS allow-list, rate limits, 2 MB body limit · validated inputs · environment-only secrets · HTTPS via proxy or built-in TLS · agents can write only to their own workstation (token-bound) · roles: viewer (read), technician (alerts, maintenance), admin (computers, codes, settings, users).

## Retention
Telemetry TTL (`TELEMETRY_RETENTION_DAYS`, applied with `collMod` at start-up), resolved alerts (`ALERT_RETENTION_DAYS`), notifications (90 days), expired enrollment codes (1 day after expiry). The agent queue is capped at 4000 samples.
