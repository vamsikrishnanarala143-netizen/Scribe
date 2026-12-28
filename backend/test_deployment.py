"""Offline checks for the Railway API and the browser's cross-origin requests."""

import os
import secrets
import unittest
from unittest.mock import patch

import httpx


class DeploymentTests(unittest.IsolatedAsyncioTestCase):
    @classmethod
    def setUpClass(cls):
        cls.origin = "https://scribe.example.org"
        cls.login = {"username": "test", "password": secrets.token_urlsafe()}
        cls.enterClassContext(patch.dict(os.environ, {
            "FRONTEND_ORIGIN": cls.origin + "/",
            "SUPABASE_URL": "https://db.example.org",
            "SUPABASE_SECRET_KEY": "offline",
            "DEEPGRAM_API_KEY": "offline",
            "GROQ_API_KEY": "offline",
            "DEMO_USERNAME": cls.login["username"],
            "DEMO_PASSWORD": cls.login["password"],
            "TOKEN_SECRET": secrets.token_urlsafe(32),
        }))
        import main
        cls.app = main.app

    async def asyncSetUp(self):
        self.client = await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=self.app), base_url="https://api.example.org"
        ))

    async def test_health_and_cors(self):
        health = await self.client.get("/health")
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.json(), {"ok": True})
        headers = {
            "Origin": self.origin,
            "Access-Control-Request-Method": "PUT",
            "Access-Control-Request-Headers": "authorization,content-type",
        }
        allowed = await self.client.options("/doctor", headers=headers)
        self.assertEqual(allowed.headers["access-control-allow-origin"], self.origin)
        headers["Origin"] = "https://other.example.org"
        denied = await self.client.options("/doctor", headers=headers)
        self.assertNotIn("access-control-allow-origin", denied.headers)

    async def test_login_and_consent(self):
        self.assertEqual((await self.client.get("/visits")).status_code, 401)
        self.assertEqual((await self.client.post("/login", json={})).status_code, 401)
        login = await self.client.post("/login", json=self.login)
        self.assertEqual(login.status_code, 200)
        self.client.headers["Authorization"] = "Bearer " + login.json()["token"]
        with patch("main.httpx.post") as provider:
            result = await self.client.post("/transcribe", data={"consent": "false"},
                                            files={"audio": ("test.webm", b"test", "audio/webm")})
            self.assertEqual(result.status_code, 400)
            provider.assert_not_called()
