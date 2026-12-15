# Testing report

This document records the test scope described for the project. Results are environment-specific and should be treated as historical results until the tests are re-run against the exact final submission.

## Recorded environment

The last documented full run used Linux, Node.js 22.23, Python 3.12, MongoDB 7.0.34, Mongoose 9.13, React 19.2 and Vite 7.3. No Windows machine or real browser click-through session was used for that run.

## Recorded results

| Suite / activity | Recorded result |
|---|---|
| Backend pure logic, configuration checks and agent-to-backend contract | 30 passed; 3 live suites skipped in that non-live run |
| Live API suites against MongoDB 7.0 | 40 passed, 0 failed |
| Frontend utilities and component/page rendering | 7 passed |
| Python monitoring agent tests | 39 passed |
| ML pipeline safeguard/mechanics tests | 3 passed |
| Frontend production build | `npm run build` succeeded |
| Lint and format checks | Reported clean in the recorded run |
| Manual integration check | A real agent enrolled and reported to the backend using MongoDB; the built frontend was served by the backend |

These figures describe the recorded test run; they are not a guarantee that the cleaned final copy has been retested. Re-run the applicable test commands after making changes.

## Test commands

Run the test commands from the relevant project directories as shown below.

### Backend

From `backend/`:

```bash
npm install
npm test
```

The backend test script uses Node's built-in test runner. Live integration tests require a running MongoDB instance and the environment variables expected by the suite. Use a disposable test database because integration tests create and modify records.

### Frontend

From `frontend/`:

```bash
npm install
npm test
npm run build
```

### Python agent and ML

Install the Python test dependencies listed in the repository's applicable requirements files, then run from the repository root:

```bash
python -m pytest tests/agent
python -m pytest tests/ml
```

The Python test commands require pytest and the dependencies used by the tests. The exact available test files are under `tests/agent/` and `tests/ml/`.

## What the recorded API tests cover

- Authentication sessions, cookie attributes, logout and password change flows.
- Role checks, user activation/deactivation and administrator password reset.
- Enrollment code use, telemetry validation and idempotent retry handling.
- Alert generation, agent errors, shutdown state, credential revocation and cleanup.
- Settings validation, maintenance state transitions, analytics responses and API error handling.

## Verification still required

1. **Browser interaction:** manually sign in and exercise the dashboard, workstation detail, charts, alerts, maintenance and settings screens in a real browser.
2. **Hardware sensors:** verify temperature, fan, battery and SMART readings on the actual target machines. Availability depends on hardware, drivers, external sensor tools and permissions.
3. **Email delivery:** configure the intended SMTP server, send a test message and verify actual receipt. A recorded notification attempt is not proof of delivery.
4. **Load testing:** measure behaviour with the expected number of laboratory computers and reporting interval.
5. **Long-running operation:** run the source agent for an extended period and observe buffering, reconnects, credential handling and process stability.
6. **Deployment operation:** start the Python monitoring agent on the target computer and verify that it remains connected and reports telemetry.

## Known limitations

- A full browser click-through was not part of the recorded run.
- Real Windows sensor readings were not verified on physical Windows hardware.
- Real SMTP delivery was not verified.
- Large-fleet load behaviour was not measured.
