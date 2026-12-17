"""Real PostgreSQL tests. No remote requests except to a closed local port by default."""

import os
import unittest
from uuid import uuid4

from fastapi.testclient import TestClient

from config import settings
from database import Base, Session, engine
from main import app


class Workflow(unittest.TestCase):
    def setUp(self):
        self.addCleanup(engine.dispose)
        connection = engine.connect()
        self.addCleanup(connection.close)
        self.addCleanup(
            Session.configure,
            bind=engine,
            join_transaction_mode="conditional_savepoint",
        )
        schema = "test_" + uuid4().hex
        connection.exec_driver_sql(f'CREATE SCHEMA "{schema}"')
        connection.exec_driver_sql(f'SET LOCAL search_path TO "{schema}"')
        Base.metadata.create_all(connection)
        Session.configure(bind=connection, join_transaction_mode="create_savepoint")
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.report = dict(
            title="Database connection exhaustion",
            severity="High",
            description="Pool timeouts after checkout traffic fell.",
            services=["checkout", "postgres"],
            logs="Authorization: Bearer sensitive-value",
        )
        self.outcome = dict(
            root_cause="Leaked checkout connections after payment exceptions",
            failed_attempts="Increasing pool size delayed exhaustion.",
            resolution="Release connections in finally. Load test confirmed recovery.",
            verified=True,
        )
        for name in (
            "hindsight_bank",
            "hindsight_api_url",
            "ollama_api_url",
            "hindsight_api_key",
        ):
            self.addCleanup(setattr, settings, name, getattr(settings, name))
        settings.hindsight_bank = schema

    def post(self, path, payload=None, expected=200):
        response = self.client.post("/api/incidents" + path, json=payload)
        self.assertEqual(response.status_code, expected)
        self.assertNotIn("sensitive-value", response.text)
        return response.json()

    def test_offline_workflow(self):
        from pydantic import SecretStr

        settings.hindsight_api_url = "http://127.0.0.1:1"
        settings.hindsight_api_key = SecretStr("")
        settings.ollama_api_url = "http://127.0.0.1:1"
        self.post("", dict(self.report, title=" "), 422)
        self.post("", dict(self.report, services=[]), 422)
        case = self.post("", self.report, 201)
        self.assertIn("[redacted]", case["logs"])
        self.post("/1/retain", expected=409)
        run = self.post("/1/investigate")["investigations"][0]
        self.assertEqual(len(run["warnings"]), 2)
        self.assertIsNone(run["analysis"])
        self.post("/1/resolve", dict(self.outcome, verified=False), 422)
        case = self.post("/1/resolve", self.outcome)
        self.assertEqual(case["status"], "Resolved")
        self.assertFalse(self.post("/1/retain")["retained"])
        self.post("/1/resolve", self.outcome, 409)
        self.post("/1/investigate", expected=409)
        stored = self.client.get("/api/incidents/1").json()
        self.assertEqual(stored["resolution"], self.outcome["resolution"])
        self.assertEqual(stored["investigations"], [run])

    @unittest.skipUnless(os.getenv("OLLAMA_TEST") == "1", "Requires local Ollama")
    def test_local_analysis(self):
        settings.hindsight_api_url = "http://127.0.0.1:1"
        self.post("", self.report, 201)
        run = self.post("/1/investigate")["investigations"][0]
        self.assertIsNotNone(run["analysis"], run["warnings"])
        self.assertTrue(run["analysis"]["hypotheses"])
        self.assertTrue(run["analysis"]["steps"])
        self.assertEqual(
            self.client.get("/api/incidents/1").json()["investigations"], [run]
        )

    @unittest.skipUnless(
        os.getenv("LIVE_TEST") == "1", "Requires live Ollama and Hindsight"
    )
    def test_live_memory(self):
        self.post("", self.report, 201)
        self.assertTrue(self.post("/1/resolve", self.outcome)["retained"])
        self.post("", dict(self.report, title="Checkout pool exhausted again"), 201)
        run = self.post("/2/investigate")["investigations"][0]
        self.assertFalse(run["warnings"])
        self.assertTrue(run["memories"])
        self.assertTrue(run["analysis"]["steps"])
