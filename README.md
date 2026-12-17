# IncidentMind

**Investigate incidents, verify fixes, and learn from previous incidents.**

IncidentMind is a local-first AI incident response dashboard. It stores incident reports and investigation history in **PostgreSQL**, uses **Ollama (Qwen3 1.7B)** to suggest investigations, and uses **Hindsight** to recall previous incidents and remember engineer-verified resolutions.

> **Important:** AI suggestions are hypotheses, not confirmed fixes. An engineer must investigate and verify the root cause before resolving an incident. This project is intended for local development; do not expose it to the internet without adding authentication, authorization, and TLS.

## Features

- Create and track incidents with severity, affected services, descriptions, and logs.
- Run an AI investigation with likely causes and ordered diagnostic steps.
- Recall relevant previous incidents from Hindsight (when available).
- Record the verified root cause, failed attempts, and recovery checks.
- Save verified resolutions to persistent Hindsight memory and retry failed memory syncs.
- Review incidents, past investigation runs, and memory-sync status through the dashboard.

## Tech stack

| Part | Technology |
| --- | --- |
| Frontend | React, Vite, Tailwind CSS |
| API | Python, FastAPI |
| Relational database | PostgreSQL, SQLAlchemy, Alembic |
| Local AI | Ollama (`qwen3:1.7b`) |
| Incident memory | Hindsight (`hindsight-client`) |
| Container | Docker Compose (Hindsight only) |

## Before you start

Install these tools first:

| Tool | Recommended version | Installation |
| --- | --- | --- |
| Git | Recent stable version | [git-scm.com/downloads](https://git-scm.com/downloads) |
| Python | **3.12** | [python.org/downloads](https://www.python.org/downloads/) |
| Node.js | **22.12+** or **24** | [nodejs.org](https://nodejs.org/) |
| PostgreSQL | **16** | [postgresql.org/download](https://www.postgresql.org/download/) |
| Ollama | Current supported release | [ollama.com/download](https://ollama.com/download) |
| Docker Desktop / Docker Engine + Compose | Recent stable version | [docs.docker.com/get-docker](https://docs.docker.com/get-docker/) |

Docker Desktop is used **only for Hindsight** in this setup. You run PostgreSQL, Ollama, FastAPI, and Vite separately.

On Windows, the commands below use **PowerShell** (the terminal in VS Code is fine). On macOS/Linux, use the alternative commands where shown. Open **a new terminal** after installing tools so your PATH is refreshed.

Verify installed tools:

```powershell
git --version
python --version
node --version
npm --version
psql --version
ollama --version
docker --version
docker compose version
```

If `python` is not recognized on Windows, try `py -3.12 --version` and use `py -3.12` instead of `python` when creating the virtual environment. If `psql` is not recognized, open **SQL Shell (psql)** installed with PostgreSQL or add PostgreSQL's `bin` folder to PATH.

## Quick start: Windows (PowerShell)

Follow the steps **in order**. The working directory matters: some commands run from the project root and others from `backend` or `frontend`.

### 1. Download the project

```powershell
git clone https://github.com/Makdev85/IncidentMind.git
cd IncidentMind
```

You should now see the `backend`, `frontend`, and `compose.yaml` files/folders.

### 2. Set up PostgreSQL

1. Install PostgreSQL 16 and remember the password you choose for the default `postgres` user.
2. Make sure the PostgreSQL service is running (Windows **Services** app, or your PostgreSQL installation's service manager).
3. Create a database named `incidentmind`.

If `createdb` is available in your terminal, run **from the project root**:

```powershell
createdb -h localhost -p 5432 -U postgres -W incidentmind
```

Enter the password for the `postgres` database user when prompted. **The password does not display while typing; that is normal.**

**Alternative:** If `createdb` is not on your PATH, open **SQL Shell (psql)**, connect as `postgres`, and run:

```sql
CREATE DATABASE incidentmind;
```

Use the existing database if you already created it. Do not create it again.

### 3. Create and configure the backend environment

From the project root:

```powershell
cd backend
python -m venv env
.\env\Scripts\python.exe -m pip install --upgrade pip
.\env\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
```

If `.env` already exists, **do not overwrite it**. Instead skip the last command.

Open `backend/.env` in VS Code or a text editor. The repository includes these variables:

```dotenv
OLLAMA_API_URL=http://127.0.0.1:11434
OLLAMA_MODEL=qwen3:1.7b
OLLAMA_DOCKER_URL=http://host.docker.internal:11434/v1
HINDSIGHT_API_URL=http://localhost:8888
HINDSIGHT_API_KEY=
HINDSIGHT_BANK=incidentmind
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_DB=incidentmind
POSTGRES_USER=postgres
POSTGRES_PASSWORD=YOUR_POSTGRES_PASSWORD
```

**Replace `YOUR_POSTGRES_PASSWORD` with the PostgreSQL password you set in step 2.** Do not put quotation marks around a simple password. For values containing spaces or `#`, use dotenv-compatible quotes. `POSTGRES_PASSWORD` is the local PostgreSQL login password, **not** an API key.

What these settings mean:

| Setting | Explanation |
| --- | --- |
| `POSTGRES_HOST`, `POSTGRES_PORT` | Where PostgreSQL is running (default: local port 5432). |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Database name and PostgreSQL credentials. |
| `OLLAMA_API_URL` | Ollama's local endpoint, called by FastAPI. |
| `OLLAMA_MODEL` | The Ollama model that IncidentMind uses. |
| `OLLAMA_DOCKER_URL` | Host Ollama URL **from inside** the Hindsight container. |
| `HINDSIGHT_API_URL` | Hindsight HTTP endpoint called by FastAPI. |
| `HINDSIGHT_API_KEY` | Leave blank for the included local container; set only for a secured external service. |
| `HINDSIGHT_BANK` | Persistent namespace used for your saved incident memories. |

Keep `.env` private—never commit or share real passwords. The repository's `.gitignore` rules exclude `.env` files.

### 4. Create the database tables

Stay in `backend` and apply the included Alembic migrations:

```powershell
.\env\Scripts\python.exe -m alembic upgrade head
.\env\Scripts\python.exe -m alembic check
```

Migrations create/update the application's PostgreSQL schema. **Do not skip this step.**

Then return to the repository root:

```powershell
cd ..
```

### 5. Install and start the AI model (Ollama)

Open Ollama from your applications menu. If it is not already running, open a **new terminal** and run:

```powershell
ollama serve
```

If Ollama says the port is already in use because its desktop app is running, that is normally fine: **do not start a second server**.

In another terminal, download the model once:

```powershell
ollama pull qwen3:1.7b
ollama list
```

Make sure `qwen3:1.7b` appears in the model list. This project **does not require a Groq API key**: the checked-in backend directly calls Ollama. On low-memory machines, the model may run slowly; wait for it to load on the first request.

### 6. Start Hindsight using Docker Compose

Launch Docker Desktop and wait until its Docker engine is running. In PowerShell **from the repository root** (where `compose.yaml` lives), run:

```powershell
docker compose --env-file backend/.env up -d hindsight
docker compose ps
```

This runs Hindsight on **http://127.0.0.1:8888**. Docker Compose passes the selected Ollama model and the Docker-accessible Ollama URL to Hindsight. Its memory data is stored in a named Docker volume.

If the container stops or cannot connect to Ollama:

```powershell
docker compose logs --tail=100 hindsight
```

Check that Ollama is running and `OLLAMA_DOCKER_URL=http://host.docker.internal:11434/v1` is configured. Container startup may include initial model setup. A running container alone does **not** guarantee working memory recall; verify health and then test an investigation.

### 7. Start the FastAPI backend

Open a **new PowerShell terminal** and run:

```powershell
cd IncidentMind\backend
.\env\Scripts\python.exe -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

If your terminal already starts inside the `IncidentMind` project folder, run `cd backend` instead of `cd IncidentMind\backend`.

Keep this terminal running. API documentation is available at:

- **API docs:** http://127.0.0.1:8000/docs
- **Health check:** http://127.0.0.1:8000/api/health

For a healthy local setup, expect a JSON response resembling:

```json
{
  "postgres": true,
  "ollama": true,
  "model": "qwen3:1.7b",
  "hindsight": true
}
```

`ollama: true` means the requested model is installed and visible; it does not prove that a full AI generation succeeds. Test an actual investigation to confirm end-to-end operation.

### 8. Start the React frontend

Open **one more PowerShell terminal**. From the project root:

```powershell
cd frontend
npm ci
npm run dev
```

The frontend uses the repository's `package-lock.json`. `npm ci` installs its pinned dependency tree without changing the lockfile.

Open **http://localhost:5173** (or the URL Vite displays). Vite proxies `/api` requests to FastAPI on port **8000**, so the backend must be running for the app to work.

🎉 **You can now use IncidentMind locally.**

## macOS / Linux commands

The overall sequence is the same, but Python virtual-environment commands differ. Ensure `python3` points to a compatible Python **3.12** installation, or explicitly use `python3.12`.

```bash
git clone https://github.com/Makdev85/IncidentMind.git
cd IncidentMind

# Create the PostgreSQL database first, using your installed tools.
# Example when the postgres role is available:
createdb -h localhost -p 5432 -U postgres -W incidentmind

cd backend
python3.12 -m venv env
./env/bin/python -m pip install --upgrade pip
./env/bin/python -m pip install -r requirements.txt
cp .env.example .env

# Edit .env and set POSTGRES_PASSWORD before continuing.
./env/bin/python -m alembic upgrade head
./env/bin/python -m alembic check
cd ..

ollama pull qwen3:1.7b
# Start Ollama separately if it is not running.
docker compose --env-file backend/.env up -d hindsight
```

In a new terminal **from `IncidentMind`**:

```bash
cd backend
./env/bin/python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

In a second terminal **from `IncidentMind`**:

```bash
cd frontend
npm ci
npm run dev
```

On Linux, Docker's `host.docker.internal` mapping is supplied by the included Compose configuration. Depending on your local Ollama networking setup, Ollama may need to listen on an address reachable by Docker rather than only `127.0.0.1`. Avoid exposing Ollama publicly; check local firewall/network configuration if Hindsight cannot reach it.

## Project layout

```text
IncidentMind/
├── backend/
│   ├── .env.example         # Settings template
│   ├── config.py            # Environment settings
│   ├── main.py              # FastAPI entry point and health endpoint
│   ├── routes.py            # Incident API endpoints
│   ├── services.py          # Ollama + Hindsight integrations
│   ├── models.py            # SQLAlchemy models
│   ├── migrations/          # Database schema changes
│   ├── requirements.txt     # Python dependencies
│   └── test_workflow.py     # Backend tests
├── frontend/
│   ├── src/                 # React application
│   ├── package.json
│   ├── package-lock.json
│   └── vite.config.js       # /api proxy to FastAPI
├── compose.yaml             # Hindsight container only
└── README.md
```

## Try your first incident

1. Open the frontend at http://localhost:5173.
2. Create an incident with a title, severity, affected service, description, and relevant non-sensitive logs. You can use the UI's example report.
3. Click **Investigate with AI**. IncidentMind asks Hindsight for relevant memory, then asks Qwen to analyze the evidence.
4. Review the proposed checks; reproduce and confirm a cause independently.
5. Select **Resolve incident** and enter the **verified root cause**, any **failed attempts**, and the **resolution and recovery checks**. Confirm the fix before submitting.
6. Visit **Memory** to check whether the verified outcome was saved to Hindsight. If the sync failed, use **Retry memory sync**.
7. Create a related incident and investigate it to see whether previous verified experience is recalled.

**Memory behavior:** PostgreSQL stores incidents, investigation history, and verified outcomes. Hindsight stores engineer-confirmed incident narratives for future recall. If Hindsight is unavailable, the app can still analyze a new incident using Ollama without historical context, and a failed memory write can be retried later.

## Run tests

From the `backend` directory, after PostgreSQL and migrations are configured:

**Windows:**

```powershell
.\env\Scripts\python.exe -m unittest -v
```

**macOS / Linux:**

```bash
./env/bin/python -m unittest -v
```

The default backend tests require a PostgreSQL role able to create isolated test schemas.

Optional live integration tests are documented in `backend/test_workflow.py`. They require Ollama or both AI services to be available and may create a dedicated Hindsight test bank. To test the frontend:

```bash
cd frontend
npm run lint
npm run build
```

## Common errors and fixes

| Problem | Cause / fix |
| --- | --- |
| `python` not found | Install Python 3.12 and add it to PATH; on Windows try `py -3.12`. |
| PowerShell blocks `Activate.ps1` | You do **not** need to activate the environment. Use `env\Scripts\python.exe` as shown. |
| `psql` or `createdb` not recognized | Use **SQL Shell (psql)** or add PostgreSQL's `bin` directory to PATH. |
| `password authentication failed for user postgres` | Check `POSTGRES_PASSWORD` in `backend/.env` against your PostgreSQL login. |
| `database "incidentmind" does not exist` | Create the database in step 2 and confirm `POSTGRES_DB=incidentmind`. |
| `connection refused` on port 5432 | Start the PostgreSQL service and check host/port in `.env`. |
| `relation ... does not exist` | Run `python -m alembic upgrade head` from `backend` using the virtual-environment Python. |
| `ModuleNotFoundError` | Install `backend/requirements.txt` into the virtual environment and run Uvicorn with the same Python executable. |
| Ollama unreachable / `ollama: false` | Launch Ollama, run `ollama list`, confirm `qwen3:1.7b`, and check port 11434. |
| Hindsight recall failed / `hindsight: false` | Check `docker compose ps`, container logs, and its access to Ollama through `OLLAMA_DOCKER_URL`. |
| Port 8000, 8888, 11434 or 5173 already in use | Stop the conflicting process; use the documented ports because the frontend proxy and service URLs assume them. |
| `npm ci` fails | Verify Node.js version and run it from `frontend`, which includes `package-lock.json`. |
| Frontend loads but API calls fail | Ensure FastAPI is running at `http://127.0.0.1:8000` and inspect `/api/health`. |
| Memory sync is pending | Restore Hindsight connectivity, open the resolved incident, and choose **Retry memory sync**. |

After editing `backend/.env`, restart FastAPI. If you changed Hindsight's container environment, recreate it:

```powershell
docker compose --env-file backend/.env up -d --force-recreate hindsight
```

**Do not run** `docker compose down -v` unless you intentionally want to delete the named Hindsight memory volume.

## Stop and restart

Stop Vite and FastAPI by pressing **Ctrl+C** in their respective terminals. To stop Hindsight while preserving saved memory, from the repository root:

```powershell
docker compose stop hindsight
```

On the next run, ensure PostgreSQL and Ollama are started, then:

```powershell
docker compose --env-file backend/.env up -d hindsight
```

Restart FastAPI and Vite using the commands from steps 7 and 8. You only need to re-run database migrations when the code's migrations change; you do **not** need to reinstall dependencies every time.

## Security and limitations

- **Development use only:** there is no built-in authentication or multi-tenant isolation. Bind services to localhost and do not forward public ports.
- **Keep credentials private:** `backend/.env` may contain a real database password. Never commit it or paste secrets into incident reports.
- **Review logs:** automated redaction helps but cannot guarantee removal of every credential or personal detail.
- **AI is advisory:** investigation steps are suggestions, not actions executed by the app; independently validate them before remediation.
- **Persistence:** PostgreSQL and Hindsight have separate stores. Preserve both if you need history and learned memory.
- **Reproducibility:** for production or team deployment, pin and test Docker image versions and protect access to PostgreSQL, Ollama, Hindsight, and the API.

## License

No license file is currently present in this repository. Contact the repository owner before assuming permission to redistribute or modify it beyond rights allowed by applicable law.

---

Made for incident responders who want every verified fix to make the next investigation better.
