# IncidentMind

React and Tailwind provide the dashboard. FastAPI stores reports, investigation history and verified outcomes in PostgreSQL. Each investigation calls Hindsight recall, then sends the report and retrieved evidence to Qwen via Ollama. Engineers confirm a cause and recovery before the API calls Hindsight retain. The application has no built-in incident data or simulated AI responses.

## Local setup

Use Python 3.12, Node.js 22.12+ or 24, PostgreSQL 16, [Ollama](https://ollama.com/download) with qwen3:1.7b and a running Hindsight service. The included Compose file uses Docker Desktop or Docker Engine with Compose. Commands below use PowerShell from the repository root.

### 1. Configure the API

```powershell
Set-Location backend
python -m venv env
.\env\Scripts\python.exe -m pip install -r requirements.txt
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Edit **backend/.env** privately. Keep it out of the frontend and version control.

| Variable | Purpose |
| --- | --- |
| OLLAMA_API_URL | Native Ollama server for FastAPI, default http://127.0.0.1:11434 |
| OLLAMA_MODEL | qwen3:1.7b for investigations and the bundled Hindsight service |
| HINDSIGHT_API_URL | Base URL, default http://localhost:8888 |
| HINDSIGHT_API_KEY | Optional bearer key for a secured Hindsight deployment |
| HINDSIGHT_BANK | Stable, dedicated bank per database and environment |
| OLLAMA_DOCKER_URL | Ollama endpoint reachable from Hindsight, default http://host.docker.internal:11434/v1 |
| POSTGRES_HOST, POSTGRES_PORT, POSTGRES_DB | PostgreSQL endpoint and database name |
| POSTGRES_USER, POSTGRES_PASSWORD | Database login with permissions for the app schema |

Pydantic Settings reads this file. Existing environment variables take precedence. SQLAlchemy builds the connection URL from individual fields. Use the original password, including any @ characters, without URL encoding. Quote values with spaces or # in dotenv. Restart FastAPI after changes and recreate the container if its settings changed.

### 2. Prepare PostgreSQL

Start PostgreSQL. If the database does not exist, create it once with a role that can create databases. Adjust the role and database names to match your settings. Enter the password at the prompt.

```powershell
createdb -h localhost -p 5432 -U postgres -W incidentmind
.\env\Scripts\python.exe -m alembic upgrade head
.\env\Scripts\python.exe -m alembic check
Set-Location ..
```

Skip createdb for an existing database. The API expects migrations to be applied before startup. Alembic uses the same settings as the application.

### 3. Start Ollama and Hindsight

Start the Ollama desktop app or run `ollama serve` in another terminal. Download the model once if missing. No LLM API key is required.

```powershell
ollama pull qwen3:1.7b
ollama list
```

FastAPI calls the native Ollama chat endpoint with JSON schema validation and thinking disabled. The first investigation can take longer while the model loads.

#### Hindsight container


Skip this step for a separately managed service. The included container follows the [Hindsight Ollama setup](https://hindsight.ai/oss/developer/models). Its named volume persists the memory store independently of the application database.

```powershell
docker compose --env-file backend/.env up -d hindsight
docker compose ps
```

The container must be able to reach Ollama on the host. If memory writes fail, check OLLAMA_DOCKER_URL and Docker networking. A separately managed Hindsight service needs its own model configuration. Allow time for initial model downloads. Keep the volume and the same bank across restarts. For reproducible deployments pin a tested container image digest in place of latest.

### 4. Run both servers

In one terminal from the root run

```powershell
Set-Location backend
.\env\Scripts\python.exe -m uvicorn main:app --no-access-log --reload --reload-exclude env
```

In another terminal from the root run

```powershell
Set-Location frontend
npm ci
npm run dev -- --host 127.0.0.1
```

Open [IncidentMind](http://127.0.0.1:5173) or the address Vite prints. Vite proxies /api to FastAPI on 127.0.0.1:8000. [API docs](http://127.0.0.1:8000/docs) include request schemas. [Health](http://127.0.0.1:8000/api/health) checks PostgreSQL and Hindsight version connectivity. The Ollama readiness check verifies that the selected model appears in the server?s installed model list. An investigation tests actual model access.

## Demonstrate incident learning

Use a separate demo database and bank for exercises. The following are illustrative lab cases. Only verify findings that you have reproduced or confirmed.

1. Report checkout timeouts after scaling replicas. In a lab where connection budgets confirm a pool sizing error, record that raising timeouts failed. Record the verified cause, reduce per-replica limits within the database budget and verify throughput under load. Select **Resolve incident**, enter the findings and confirm recovery.
2. Record a second lab case with steadily increasing checked-out connections after exceptions. If verified, record the missing connection release, failed restart workaround, cleanup fix and recovery checks. Confirm both entries show **Saved** in Memory.
3. Select **Use example**, review the database connection exhaustion report and create it. Select **Investigate with AI**. Inspect the returned Hindsight evidence, possible causes and ordered checks. Look for ways to distinguish a pool sizing issue from a leak. Recall relevance and model output vary.
4. Reopen the incident to review prior runs. Confirm the actual cause independently, document failed attempts and the verified fix, and resolve. Future investigations use the same bank.

Each investigation stores its own recall results and recommendations. A recall failure is recorded explicitly and Qwen via Ollama can continue with current evidence alone. If Qwen via Ollama fails, the run preserves any recalled evidence. Retry by starting another investigation. Resolution commits first in PostgreSQL. A failed or interrupted Hindsight write stays pending. Open the incident from **Memory** and select **Retry memory sync**. Retries reuse the incident document ID. The Memory page lists PostgreSQL outcomes and sync state. Related memories in an investigation come from Hindsight.

## Verification

Run these from backend with a PostgreSQL role that can create test schemas.

```powershell
.\env\Scripts\python.exe -m unittest -v
```

The default workflow test uses an isolated PostgreSQL schema and a closed local port to check service failures. It rolls back test data. To exercise real Qwen analysis and PostgreSQL history with Hindsight deliberately offline, run

```powershell
$env:OLLAMA_TEST = '1'
.\env\Scripts\python.exe -m unittest -v test_workflow.Workflow.test_local_analysis
Remove-Item Env:OLLAMA_TEST
```

For the full live test, first check both services. This sends synthetic lab reports to the configured services and leaves a uniquely named test bank in Hindsight.

```powershell
$env:LIVE_TEST = '1'
.\env\Scripts\python.exe -m unittest -v test_workflow.Workflow.test_live_memory
Remove-Item Env:LIVE_TEST
```

The live test requires a confirmed retain, nonempty recall and validated Qwen via Ollama steps. From frontend run `npm run lint` and `npm run build` to verify the UI.

## Data handling

Run on loopback in a trusted environment. Authentication and multi-tenant isolation are outside this local setup. Add access control and TLS before exposing the API. A production web server should serve frontend/dist and proxy /api to FastAPI.

The backend removes configured secrets and common credential patterns before storing reports and sending evidence. Automated filtering cannot identify every free-form secret. Remove sensitive data manually before submission. The model receives sanitized incident details, logs and recall results. Hindsight receives a symptom query and verified case narratives including an error excerpt. Avoid verbose request logging, sharing environment dumps or posting credentials in URLs. Review recommendations before acting. The app does not execute remediation commands.
