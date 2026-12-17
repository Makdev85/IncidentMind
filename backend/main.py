import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from config import settings
from database import engine
from routes import router
from services import memory, model_ready

for name in ("httpx", "httpcore", "hindsight_client", "hindsight_client_api"):
    logging.getLogger(name).setLevel(logging.CRITICAL)


@asynccontextmanager
async def lifespan(app):
    yield
    engine.dispose()


app = FastAPI(title="IncidentMind", lifespan=lifespan)
app.include_router(router)


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    return JSONResponse(
        {"detail": "Check required fields, field lengths and allowed values."}, 422
    )


@app.exception_handler(SQLAlchemyError)
async def unavailable(request, exc):
    return JSONResponse(
        {"detail": "Database unavailable. Check PostgreSQL and migrations."}, 503
    )


@app.get("/health")
@app.get("/api/health")
def health():
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
    try:
        with memory(timeout=4) as client:
            client.get_version()
        connected = True
    except Exception:
        connected = False
    return {
        "postgres": True,
        "ollama": model_ready(),
        "model": settings.ollama_model,
        "hindsight": connected,
    }
