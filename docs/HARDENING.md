# Review and hardening record



A full read-through of the backend, frontend, agent and ML code, followed by running the system for real (backend + MongoDB 7.0 + built frontend + real agent). Every item below was either reproduced or confirmed in the code, then fixed and covered by a test where a test is possible.

## Found only by running it against MongoDB
| Problem | Effect | Fix |
|---|---|---|
| Changing `ALERT_RETENTION_DAYS` on an existing database caused an index-options conflict | The server refused to start; telemetry retention changes were never applied either | `prepareDb` now adjusts the TTL indexes with `collMod` before Mongoose touches them |
| A clean Ctrl+C logged `ERROR MongoDB disconnected` | Alarming noise on every normal stop | The disconnect log is suppressed once shutdown has begun |

## Configuration
| Problem | Fix |
|---|---|
| `JWT_EXPIRES_IN=3600` gave tokens that last 3 seconds (a bare number in a string is milliseconds); `abc` made every login a 500 | Validated at start-up with a clear message |
| Typos such as `PORT=abc` fell back to defaults silently; `REQUIRE_HTTPS=1` did **not** enforce HTTPS; a lone `TLS_CERT_FILE` silently served plain HTTP; `REQUIRE_HTTPS=true` without a proxy or certificate refused every request | All rejected at start-up with the exact variable named |
| `.env.example` mentioned TLS but listed no variables | Added |

## Authentication and sessions
| Problem | Fix |
|---|---|
| Session token lived in `localStorage`, readable by any script on the page | HttpOnly, SameSite=Strict cookie; `Secure` when served over HTTPS; state-changing calls need an `X-LabTwin-Client` header. Bearer tokens still work for scripts |
| No logout on the server, no password change | `POST /auth/logout`, `/auth/logout-all`, `/auth/password` (ends other sessions, keeps the current one) |
| A forgotten password had no remedy | Admin reset with a one-time temporary password and a forced change at next sign-in |
| One shared per-address limiter for login and sign-up; no per-account throttle; 10 sign-ups/hour would block a class behind one shared address | Failed-login limits per address and per account, sign-up limit counts only successes and is configurable (`REGISTRATION_LIMIT_PER_HOUR`, default 30) |
| Any 8-character password was accepted | Rejects common passwords, single repeated characters and passwords containing the email address; applied to sign-up, change, bootstrap admin and `create-admin` |
| `create-admin` echoed the password and offered no confirmation | Hidden, confirmed prompt; asks before resetting an existing account |
| Token carried a `role` claim that nothing should trust | Removed; the role is always read from the database |

## Data handling
| Problem | Fix |
|---|---|
| Notes, lab and maintenance descriptions could not be cleared (empty text was treated as "not provided") | Explicit `allowEmpty` handling |
| Thresholds accepted sustain times above the 25 minutes of history the engine keeps (such alerts could never fire), and battery, uptime, agent-error and SMART values were unchecked; `emailEnabled: "false"` counted as true | Complete validation with per-field messages |
| Validation message read "between 1 and undefined" | Fixed |
| A rescheduled maintenance task never sent its reminder again | The reminder flag resets when the date changes |
| An enrollment code was used up even when the server failed to enrol the computer | The use is returned on server-side failure |

## Stability and performance
| Problem | Fix |
|---|---|
| E-mail sending used nodemailer's default timeouts (minutes) while an agent's upload waited on it | 10-20 second limits |
| The monitor ran several queries per computer on every tick, forever, and one failing computer aborted the whole tick | One batched query, per-computer isolation, stale agent errors are cleared |
| Fleet analytics rescanned every machine's telemetry on every poll | 60 second cache |
| API answers could be stored by shared browser caches | `Cache-Control: no-store` |
| The logger could throw on circular data and mask the real error | Safe serialisation |

## Web app
| Problem | Fix |
|---|---|
| A slow answer could overwrite a newer one (changing the chart range quickly) | Superseded responses are ignored; data also refreshes when the tab becomes visible again |
| No request time-out; a hung server left spinners forever | 20 second limit with a clear message |
| The sign-in page told everyone about `ADMIN_EMAIL` and server setup | Plain wording and a pointer to the administrator |
| Dialogs did not take or return focus; a click that ended a text selection outside the dialog closed it | Focus handling, Tab trapping, mousedown-based backdrop |
| Failed acknowledge/resolve actions on a computer page were swallowed | Shown to the user |
| SVG animation ignored the "reduce motion" setting; chart gradient ids could collide | Respected; ids are unique |
| One 706 kB script | Per-page chunks: about 260 kB to first screen, charts load only where used |
| A render error blanked the whole app | Error boundary with a reload button |
| One page title for every screen | Per-page titles |

## Agent runtime
| Problem | Fix |
|---|---|
| The credential file was created readable, then restricted | Created with mode 0600 and swapped in atomically |
| A recycled process id of an unrelated program could stop the agent starting | The lock checks the command line |
| A batch rejected by the server (for example, clock far ahead) was dropped silently | Dropped as before, but now reported to the dashboard as an agent error |

## ML
Cross-validation crashed when a training split held a single class; such splits are now skipped and the run fails with a clear message if nothing could be scored.

## Structure (second pass)
| Problem | Fix |
|---|---|
| Nine of ten controllers held business rules and queried the database directly | A service layer (see *Code layout* in `ARCHITECTURE.md`); controllers only parse the request, call one service and shape the reply |
| Settings routes were mounted at `/` with `requireAuth` for the whole router, so **every unknown API path answered 401**; an agent hitting an unknown endpoint (version mismatch) would read that as a revoked token and stop | Authentication is applied per route; unknown paths answer 404 for everyone (tested, including with an agent token) |
| The forced password change was enforced with `req.baseUrl.endsWith('/auth')` | An explicit `requireSession` (allowed while a change is pending) beside `requireAuth` |
| Agent `collector.py` (354 lines) and `main.py` (330 lines) did several jobs each | Split into `system`, `hardware`, `sensors`, `collector` and `runtime`; the largest module is now 267 lines |
| The Settings and workstation pages were 165-line files mixing data loading, forms and layout | Split into focused components; pages only load data and compose |
| The agent forwarded its `Authorization` header across HTTP redirects | Redirects are refused with a clear message (tested) |
| The agent-to-backend contract test turned an import error into a silent skip | It now skips only when Python tooling is missing and fails on any other problem (proved by breaking it on purpose) |
| No linter or formatter | ESLint (JS/JSX), ruff (Python, including import order), Prettier and `ruff format`; `npm run lint` and `npm run format:check` |

## Third pass (cross-check against an independent set of changes)
Comparing this project with another improved version of the same codebase, run through identical probes and `npm audit`, showed gaps that the first two passes had missed.
| Problem | Fix |
|---|---|
| **Operator injection**: `technicianId` in the maintenance API went straight into a database query, so `{"$ne": null}` matched and attached an arbitrary technician or admin | `objectId` validator on create and update (a null or empty value still clears the field); unit and live tests |
| **Vulnerable dependencies**: `npm audit` reported 3 backend issues (2 critical, 1 high: Mongoose `sanitizeFilter` bypass, MongoDB driver, Nodemailer SMTP command injection) and 6 frontend issues (React Router, Vite, source-map-js, postcss-selector-parser) | Mongoose 9, Nodemailer 10, Vite 7, React Router 7.18.7 and refreshed transitive pins; `npm audit` now reports zero for backend, frontend and tooling; the full suite, including the live tests, passes on the new versions |
| A single per-address API limit throttled labs whose computers share one address (165 of 720 agent requests refused in a test) | Agents are limited per computer (300 requests a minute) plus a generous per-address ceiling; people are still limited per address |
| Every JSON body could be 2 MB | 100 kB for the web app, 1 MB for agents |
| `?range=constructor` (an object prototype name) was accepted as a chart range | Own-property lookup; refused with 422 |
| Built asset files were re-downloaded on every visit | Hashed assets are cached for a year (`immutable`) |
| List endpoints built full Mongoose documents only to serialise them | `.lean()` reads |
| Polling could overlap itself on a slow network; Escape did not close the mobile menu; no favicon (a 404 on every page load) | Overlapping polls are skipped; Escape closes the menu; inline favicon |

## Deliberately not changed
* Open registration reveals whether an email is already registered. Fixing that needs e-mail verification; sign-up stays open at Viewer level.
* There is no per-device session list; "sign out everywhere" is the control.
* Windows paths, the `.exe` build and a real browser click-through were not run (see `docs/TESTING.md`).
