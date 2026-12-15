# REST API

Base path `/api`. JSON in/out. Success: `{ "ok": true, "data": … }`. Failure: `{ "ok": false, "message": "…", "details": …, "code": … }`. API responses are sent with `Cache-Control: no-store`.
Auth: the web app signs in with an **HttpOnly session cookie** (`labtwin_session`, `SameSite=Strict`, path `/api`, ends when the browser closes). Requests that change data and use the cookie must also send `X-LabTwin-Client: web`. Scripts can instead send `Authorization: Bearer <token>` with the token returned by login. Agent calls send `Authorization: Bearer ltd_…`.
Minimum role in brackets. `503 {code:"DB_UNAVAILABLE"}` when MongoDB is down.

## Public
| Method | Path | Notes |
|---|---|---|
| GET | `/health` | `{ok, database}`; 503 when MongoDB is disconnected |
| POST | `/auth/register` | `{name,email,password(8-128)}` → viewer, starts a session (`201`). Rejects common passwords and passwords containing the email address. At most `REGISTRATION_LIMIT_PER_HOUR` (default 30) new accounts per address per hour |
| POST | `/auth/login` | `{email,password}` → `{token,user}` and the session cookie. After 8 failed attempts for one account from one address, further attempts get `429` for 15 minutes |
| POST | `/auth/logout` | ends this browser's session (clears the cookie) |
| POST | `/agent/enroll` | `{code,deviceUid,name?,agentVersion,hardware{…}}` → `{workstationId,token,intervalSeconds}` (rate limited) |

## Agent (device token)
| Method | Path | Notes |
|---|---|---|
| POST | `/agent/telemetry` | `{samples:[…≤200]}` → `202 {stored,skipped,intervalSeconds}`; 422 on invalid data |
| POST | `/agent/errors` | `{errors:[{code,message}]}` → raises an agent-error alert |
| POST | `/agent/shutdown` | normal shutdown → state `offline` |
| GET | `/agent/config` | `{name,intervalSeconds,…}` |

Sample: `{ts(epoch s), cpu{percent,freqMhz}, ram{percent,usedBytes,availableBytes}, swap{percent|null,usedBytes,totalBytes}, disk{percent,readBps,writeBps,partitions[{mount,fstype,totalBytes,usedBytes,freeBytes,percent}]}, net{sentBps,recvBps}, temperature|fan|battery|smart{status,detail,…values only when status=available}, uptimeSec, bootTime}`.

## Dashboard
| Method | Path | Role | Notes |
|---|---|---|---|
| GET | `/auth/me` | any signed-in user | current user (`mustChangePassword` is true after an admin reset) |
| POST | `/auth/password` | any signed-in user | `{currentPassword,newPassword}`; signs every other device out and keeps this one signed in; `422` when the current password is wrong |
| POST | `/auth/logout-all` | any signed-in user | signs out every device on the account |
| GET | `/workstations?demo=exclude\|include\|only` | viewer | list (demo hidden by default) |
| GET | `/workstations/:id` | viewer | one workstation with latest reading, SMART, health, connection |
| GET | `/workstations/:id/telemetry?range=1h\|6h\|24h\|7d\|30d` | viewer | averaged points; gaps are `null` |
| PATCH | `/workstations/:id` | admin | `name, lab, notes, reportingIntervalSec(10-3600)` |
| DELETE | `/workstations/:id` | admin | removes it with telemetry and alerts |
| POST | `/workstations/:id/revoke-token` | admin | invalidates the agent credential |
| GET/POST | `/enrollments` | admin | list / create `{note,lab,maxUses,ttlHours}` (code returned once) |
| DELETE | `/enrollments/:id` | admin | revoke code |
| GET | `/alerts?status=open\|active\|acknowledged\|resolved&severity=&workstationId=&limit=` | viewer | |
| GET | `/alerts/summary` | viewer | open counts by severity |
| PATCH | `/alerts/:id/acknowledge` · `/resolve` | technician | |
| GET | `/maintenance?status=&workstationId=` | viewer | |
| POST | `/maintenance` | technician | `{workstationId,title,description?,scheduledFor?,technicianId?,priority?}` |
| PATCH | `/maintenance/:id` | technician | schedule, assign, `status` transitions: recommended→scheduled/dismissed, scheduled→in_progress/completed/cancelled, in_progress→completed/cancelled |
| GET | `/analytics/dashboard` | viewer | totals, lab health, latest readings, recent alerts and maintenance (demo excluded) |
| GET | `/analytics/fleet?range=` | viewer | fleet-average history |
| GET | `/users` · PATCH `/users/:id` | admin | `{role?, active?}`; cannot remove the last admin or yourself |
| POST | `/users/:id/reset-password` | admin | returns a one-time `{temporaryPassword}`; the person is signed out everywhere and every other endpoint answers `403 PASSWORD_CHANGE_REQUIRED` until they choose their own password. Not allowed for your own account |
| GET | `/users/technicians` | technician | assignable people |
| GET | `/settings` | viewer | thresholds, intervals, SMTP status, retention, ML status |
| PUT | `/settings` | admin | `{thresholds?, notifyEmails?, emailEnabled?, defaultIntervalSec?}` |
| GET | `/notifications` | technician | e-mail history |
| POST | `/notifications/test` | admin | sends a test e-mail |
| GET | `/predictions` | viewer | always `{enabled:false,…}` until a validated model exists |
