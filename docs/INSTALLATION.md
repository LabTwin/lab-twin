# Installation and setup

This guide describes how to configure and run the LabTwin applications and Python monitoring agent.

## Requirements

- Node.js 22 or a compatible version supported by the project.
- MongoDB 6.0 or later with time-series collection support.
- Python 3.10 or later for the monitoring agent.
- `psutil` is installed through `agent/requirements.txt`.
- Optional hardware tools are described in `WINDOWS_SENSORS.md`.

No Docker setup is required by this guide.

## 1. MongoDB

Install and start MongoDB Community Server for your operating system. Confirm that the database is reachable, for example:

```bash
mongosh --eval "db.runCommand({ping:1})"
```

MongoDB is the only database used by LabTwin. There is no fallback database. If MongoDB is unavailable, the API reports a database-unavailable condition.

## 2. Configure and start the backend

From the repository root, copy `.env.example` to `.env` and configure the required values, including a strong `JWT_SECRET`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Configure SMTP values only if email notifications are required.

Generate a random secret rather than using an example value:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Then start the backend:

```bash
cd backend
npm install
npm start
```

The API uses port 5000 by default. On first startup, the backend prepares database indexes and the telemetry time-series collection and creates the initial administrator from the configured environment values, where applicable. Follow the project configuration if the environment uses a different MongoDB URI or port.

## 3. Start the frontend

Open a separate terminal from the repository root:

```bash
cd frontend
npm install
npm run dev
```

The Vite development server normally runs at `http://localhost:5173` and proxies API requests to the backend. A production frontend build can be created with:

```bash
npm run build
```

## 4. Enrol a workstation and run the agent from source

1. Sign in to LabTwin with an administrator account.
2. Open **Workstations → Add a computer** (or the equivalent enrollment screen in the current UI).
3. Generate an enrollment code. Treat it as a one-time secret and do not publish it.
4. On the computer to be monitored, open a terminal in the repository's `agent` directory.
5. Create a Python virtual environment and install the agent's runtime dependencies:

```bash
# Windows PowerShell
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt

# Linux/macOS
python -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
```

6. Enrol the computer using the backend address and the code generated in the dashboard, then start continuous monitoring:

```bash
# Windows PowerShell
.venv\Scripts\python.exe run_agent.py setup --server http://localhost:5000 --code XXXXX-XXXXX
.venv\Scripts\python.exe run_agent.py run

# Linux/macOS
.venv/bin/python run_agent.py setup --server http://localhost:5000 --code XXXXX-XXXXX
.venv/bin/python run_agent.py run
```

For a single collection/reporting cycle or to inspect agent status, use the corresponding command through the same virtual-environment Python interpreter if supported by the current agent CLI.

The example uses localhost for a development setup. For a separate workstation, replace it with the reachable server address. Use HTTPS for non-local deployments. Plain HTTP is restricted by the agent to private/loopback addresses according to its configuration.

## 5. Agent behaviour and local data

The agent collects supported system readings and sends telemetry batches to the backend using its device token. When the network is unavailable, unsent readings are kept in a local buffer and retried later. The queue is bounded to a maximum of 4,000 samples; when full, the oldest samples are dropped first.

The agent's reporting interval is controlled by the server/workstation configuration. The agent stores its configuration, credential and logs in its platform-specific data directory. Protect that directory because it contains the device credential. Do not share or commit the credential file.

Run the agent with the permissions required by the hardware sensors you intend to read. Some temperature, fan and SMART information may be unavailable without additional software or elevated permissions. See `WINDOWS_SENSORS.md`.

## 6. Accounts and passwords

- New registrations receive the Viewer role.
- Administrators can manage users and reset another user's password.
- A user whose password is reset must choose a new password at the next sign-in.
- Users can change their own password or sign out of other sessions through account settings, where available.
- Keep administrator credentials and enrollment codes private.

## 7. Production and security considerations

Before exposing LabTwin beyond a local development network:

- Serve the application and API over HTTPS, using a properly configured reverse proxy or supported TLS configuration.
- Use a strong, unique `JWT_SECRET` and secure administrator credentials.
- Enable MongoDB authentication and restrict database network access.
- Restrict access to agent data directories and device credentials.
- Configure SMTP securely if email alerts are enabled.
- Back up the MongoDB database and test restoration.
- Run the backend under an appropriate process supervisor for the deployment environment.

Do not treat the development configuration as production-ready without completing these steps.

## 8. Optional demo data

If the repository's backend scripts include the demo seed/clear commands, they can be used for clearly labelled demonstration workstations. Demo records must remain distinguishable from real workstation telemetry and must not be presented as real hardware readings. Check the current `backend/package.json` before running optional scripts.

