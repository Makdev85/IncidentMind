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
| Container | Docker Compose (five services) |

## Run with Docker

Install [Docker Desktop](https://docs.docker.com/get-docker/) with Linux containers, or Docker Engine with the Compose plugin. Start Docker and check `docker info` and `docker compose version`. Docker runs Python, Node.js, Nginx, PostgreSQL and both AI services. The first start needs internet access and several GB of disk space for images, dependencies and the model.

### 1. Configure the database

Download and extract the repository, or clone it with Git.

```bash
git clone https://github.com/Makdev85/IncidentMind.git
cd IncidentMind
```

Open a terminal in the folder containing `compose.yaml`. Copy `.env.example` to **`.env`** in that folder if it doesn't already exist. Use `Copy-Item .env.example .env` in PowerShell or `cp .env.example .env` on macOS/Linux.

In your editor, put a unique random password after `POSTGRES_PASSWORD=` and save. Single quotes around the value keep characters like `$` literal. Keep the file private. Compose uses this root file. The separate `backend/.env` is for running Python directly.

### 2. Start all five services

```bash
docker compose up -d --build
```

Open **[IncidentMind](http://localhost:5173)**. The command runs containers in the background. Check progress with `docker compose ps` and `docker compose logs -f ollama hindsight`. Press Ctrl+C to leave the logs while the containers keep running.

| Service | What happens at startup |
| --- | --- |
| postgres | PostgreSQL 16 initializes an empty data volume and accepts connections on the Compose network. |
| ollama | Starts the server, checks for `qwen3:1.7b` and downloads it if missing. Failed downloads retry automatically. |
| hindsight | Opens its embedded memory database and uses Ollama at `http://ollama:11434/v1`. |
| backend | Python 3.12 waits for PostgreSQL readiness through Compose, runs `alembic upgrade head`, then starts FastAPI. See [API docs](http://localhost:8000/docs). |
| frontend | Node.js builds React during image creation. Nginx serves the result and forwards `/api` to `http://backend:8000` after the API is healthy. |

The dashboard can open before AI setup finishes. Wait for all five services to be healthy before investigating or syncing memory. Open [API health through Nginx](http://localhost:5173/api/health) and look for

```json
{"postgres":true,"ollama":true,"model":"qwen3:1.7b","hindsight":true}
```

This checks a database query, model availability and the Hindsight API. Use the workflow below to test actual generation and recall. On CPU, saving a verified report may take several minutes, especially if Ollama is already processing another request. Compose allows up to eight minutes for the retention model call and nine minutes for the backend's memory write.


## Try your first incident

1. Open the frontend at http://localhost:5173.
2. Create an incident with a title, severity, affected service, description, and relevant non-sensitive logs. You can use the UI's example report.
3. Click **Investigate with AI**. IncidentMind asks Hindsight for relevant memory, then asks Qwen to analyze the evidence.
4. Review the proposed checks; reproduce and confirm a cause independently.
5. Select **Resolve incident** and enter the **verified root cause**, any **failed attempts**, and the **resolution and recovery checks**. Confirm the fix before submitting.
6. Visit **Memory** to check whether the verified outcome was saved to Hindsight. If the sync failed, use **Retry memory sync**.
7. Create a related incident and investigate it to see whether previous verified experience is recalled.

**Memory behavior:** PostgreSQL stores incidents, investigation history, and verified outcomes. Hindsight stores engineer-confirmed incident narratives for future recall. If Hindsight is unavailable, the app can still analyze a new incident using Ollama without historical context, and a failed memory write can be retried later.

## Stop, restart and rebuild

Run these commands from the same project folder.

| Task | Command |
| --- | --- |
| Stop containers | `docker compose stop` |
| Start existing containers | `docker compose start` |
| Restart running services | `docker compose restart` |
| Remove containers and network, keep data | `docker compose down` |
| Recreate after shutdown, code or configuration changes | `docker compose up -d --build` |
| Rebuild without cached layers | `docker compose build --no-cache` followed by `docker compose up -d` |

Compose keeps incident records in `postgres_data`, model files in `ollama_data` and Hindsight memory in `history`. **Avoid `docker compose down -v` and deleting volumes** because these operations erase data. Keep the same Compose project name (normally the folder name) to reuse the same volumes. To verify persistence, resolve and sync a sample incident, run `docker compose down`, start again, check the incident and model list, then investigate a similar report and check for the saved memory.

**Upgrading from the Hindsight-only setup** preserves the old `history` volume under the same project name. The new database starts empty. Back up and migrate any existing host PostgreSQL records before creating new incidents against an existing memory bank, since memory document IDs use incident numbers. Alternatively choose a fresh `HINDSIGHT_BANK` in the root `.env`. Host Ollama downloads are separate from Docker's model cache.

## Debugging and tests

```bash
docker compose config -q
docker compose ps -a
docker compose logs --tail=100 backend postgres
docker compose logs --tail=100 frontend ollama hindsight
docker compose exec backend alembic current
docker compose exec backend alembic check
docker compose exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT 1"'
docker compose exec ollama ollama list
docker compose exec ollama ollama run qwen3:1.7b "Reply with OK"
docker compose exec backend python -m unittest -v
```

The default tests use isolated PostgreSQL schemas. To exercise live inference, retention and recall in a separate test bank, run

```bash
docker compose exec -e OLLAMA_TEST=1 -e LIVE_TEST=1 backend python -m unittest -v
```

| Symptom | What to check |
| --- | --- |
| Docker daemon unavailable | Start Docker Desktop or the Docker Engine service and retry `docker info`. |
| Missing password | Check the root file is named `.env` (Windows may add `.txt`) and contains a nonempty `POSTGRES_PASSWORD`. |
| Authentication failure | PostgreSQL uses the initial credentials when creating the volume. Restore the original settings or change the database role password in PostgreSQL before updating `.env`. Recreating the container alone keeps the original credentials. |
| Port conflict | Free host ports 5173, 8000 and 8888. PostgreSQL and Ollama are internal only. |
| Dashboard unavailable or 502 | Check backend logs for connection or migration errors and compare [direct API health](http://localhost:8000/api/health) with the proxied endpoint. |
| Model missing or slow | Check internet access, free disk space and Docker memory. Watch Ollama logs until the download completes. CPU inference may take several minutes. |
| Memory sync failed | Check Hindsight and Ollama logs, wait for both services to become healthy and choose **Retry memory sync** on the resolved incident. |

## Optional development outside Docker

For hot reload, stop the Compose frontend and backend, then start the dependencies with `docker compose up -d postgres ollama hindsight`. To connect local processes, publish PostgreSQL and Ollama on loopback in an optional `compose.override.yaml` before starting the dependencies.

```yaml
services:
  postgres:
    ports: ["127.0.0.1:5432:5432"]
  ollama:
    ports: ["127.0.0.1:11434:11434"]
```

In `backend`, copy `.env.example` to `.env` if needed and match the root database name, user, password, model and bank. Use Python 3.12 in a virtual environment, run `python -m pip install -r requirements.txt`, `python -m alembic upgrade head` and `python -m uvicorn main:app --reload`. In another terminal in `frontend`, use Node.js 24 and run `npm ci`, then `npm run dev`. Vite proxies API requests to port 8000. Run `npm run lint` and `npm run build` to check frontend changes.


## Security and limitations

- **Development use only:** there is no built-in authentication or multi-tenant isolation. Bind services to localhost and do not forward public ports.
- **Keep credentials private:** `.env` and `backend/.env` may contain a real database password. Never commit it or paste secrets into incident reports.
- **Review logs:** automated redaction helps but cannot guarantee removal of every credential or personal detail.
- **AI is advisory:** investigation steps are suggestions, not actions executed by the app; independently validate them before remediation.
- **Persistence:** PostgreSQL and Hindsight have separate stores. Preserve both if you need history and learned memory.
- **Reproducibility:** Compose pins Ollama 0.40.24 and Hindsight 1.3.2 by image digest. When upgrading Hindsight, check compatibility with the Python client and back up the memory volume first.

## License

No license file is currently present in this repository. Contact the repository owner before assuming permission to redistribute or modify it beyond rights allowed by applicable law.

---

Made for incident responders who want every verified fix to make the next investigation better.
