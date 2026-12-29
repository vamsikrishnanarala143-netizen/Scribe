"""Offline checks for the Railway API and the browser's cross-origin requests."""

import json
import os
import re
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

    async def post_visit(self):
        login = await self.client.post("/login", json=self.login)
        headers = {"Origin": self.origin, "Authorization": "Bearer " + login.json()["token"]}
        response = await self.client.post("/visits", headers=headers, json={
            "patient": {"name": "Example"}, "transcript": "Fictional test transcript",
        })
        self.assertEqual(response.headers["access-control-allow-origin"], self.origin)
        return response

    async def test_doctor_permission_denied_stops_before_insert(self):
        denied = httpx.Response(403, json={
            "code": "42501", "message": "permission denied for table doctor",
            "hint": "GRANT SELECT ON public.doctor TO anon;", "details": "Fictional test transcript",
        })
        with patch.object(httpx.HTTPTransport, "handle_request", return_value=denied) as send:
            with self.assertLogs("main", level="ERROR") as logs:
                result = await self.post_visit()
        send.assert_called_once()
        self.assertEqual(send.call_args.args[0].url.path, "/rest/v1/doctor")
        self.assertEqual(result.status_code, 502)
        self.assertIn("doctor profile", result.json()["detail"])
        self.assertIn("42501", result.json()["detail"])
        self.assertIn("42501", logs.output[0])
        for private in ("GRANT SELECT", "Fictional test transcript"):
            self.assertNotIn(private, result.text + str(logs.output))

    async def test_publishable_key_blocked_before_database_request(self):
        with patch("main.supabase_key", "sb_publishable_offline"):
            with patch.object(httpx.HTTPTransport, "handle_request") as send:
                result = await self.post_visit()
        send.assert_not_called()
        self.assertEqual(result.status_code, 503)
        self.assertIn("SUPABASE_SECRET_KEY", result.json()["detail"])
        self.assertNotIn("sb_publishable_offline", result.text)

    async def test_visit_saved_with_doctor_and_id(self):
        doctor = {"name": "Test doctor"}
        replies = [
            httpx.Response(200, json=[{"data": doctor}]),
            httpx.Response(201, json=[{"id": "test-id"}]),
        ]
        with patch.object(httpx.HTTPTransport, "handle_request", side_effect=replies) as send:
            result = await self.post_visit()
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json(), {"id": "test-id"})
        insert = send.call_args.args[0]
        self.assertEqual((insert.method, insert.url.path), ("POST", "/rest/v1/visits"))
        self.assertEqual(insert.url.params["select"], "id")
        self.assertEqual(json.loads(insert.content)["record"]["doctor"], doctor)

    async def test_visit_timeout_or_missing_id_does_not_report_success(self):
        for reply, status in [(httpx.ReadTimeout("timeout"), 503), (httpx.Response(201, json=[]), 502)]:
            with self.subTest(status=status):
                replies = [httpx.Response(200, json=[]), reply]
                with patch.object(httpx.HTTPTransport, "handle_request", side_effect=replies):
                    with self.assertLogs("main", level="ERROR"):
                        result = await self.post_visit()
                self.assertEqual(result.status_code, status)
                self.assertIn("Check History", result.json()["detail"])

    async def test_saved_visit_pdf_with_sparse_profile_and_long_list(self):
        login = await self.client.post("/login", json=self.login)
        headers = {"Authorization": "Bearer " + login.json()["token"]}
        path = "/visits/00000000-0000-4000-8000-000000000001/pdf"
        self.assertEqual((await self.client.get(path)).status_code, 401)
        for count in (0, 40):
            record = {
                "patient": {"name": "Test & Example", "age": 0},
                "doctor": {} if not count else {"clinic": "Example clinic", "name": "Test doctor"},
                "findings": "Example < 5\nSecond line",
                "medicines": [{"name": f"Sample {i}", "dose": "Sample only"} for i in range(count)],
            }
            with self.subTest(count=count), patch("main.query_data", return_value=[{"record": record}]) as query:
                result = await self.client.get(path, headers=headers)
                query.assert_called_once()
                self.assertEqual(result.status_code, 200)
                self.assertEqual(result.headers["content-type"], "application/pdf")
                self.assertTrue(result.content.startswith(b"%PDF-"))
                self.assertTrue(result.content.rstrip().endswith(b"%%EOF"))
                pages = re.findall(rb"/Type\s*/Page\b", result.content)
                if count:
                    self.assertGreater(len(pages), 1)
                else:
                    self.assertEqual(len(pages), 1)

    async def test_trash_and_restore_only_change_one_timestamp(self):
        visit_id = "00000000-0000-4000-8000-000000000002"
        url = f"/visits/{visit_id}/trash"
        self.assertEqual((await self.client.put(url, json={"trashed": True})).status_code, 401)
        login = await self.client.post("/login", json=self.login)
        self.client.headers["Authorization"] = "Bearer " + login.json()["token"]
        self.assertEqual((await self.client.put(url, json={"trashed": "true"})).status_code, 422)
        self.assertEqual((await self.client.put("/visits/all/trash", json={"trashed": True})).status_code, 422)
        for trashed in (True, False):
            reply = httpx.Response(200, json=[{"id": visit_id}])
            with patch.object(httpx.HTTPTransport, "handle_request", return_value=reply) as send:
                result = await self.client.put(url, json={"trashed": trashed})
            self.assertEqual(result.json(), {"id": visit_id, "trashed": trashed})
            send.assert_called_once()
            request = send.call_args.args[0]
            self.assertEqual((request.method, request.url.path), ("PATCH", "/rest/v1/visits"))
            self.assertEqual(request.url.params["id"], "eq." + visit_id)
            self.assertEqual(request.url.params["select"], "id")
            payload = json.loads(request.content)
            self.assertEqual(list(payload), ["trashed_at"])
            self.assertEqual(payload["trashed_at"] is not None, trashed)
        with patch.object(httpx.HTTPTransport, "handle_request", return_value=httpx.Response(200, json=[])):
            self.assertEqual((await self.client.put(url, json={"trashed": True})).status_code, 404)

    async def test_trash_filter_and_unavailable_pdf(self):
        login = await self.client.post("/login", json=self.login)
        self.client.headers["Authorization"] = "Bearer " + login.json()["token"]
        paths = [("/visits?q=test", 200, "is.null"), ("/visits?trash=true", 200, "not.is.null"),
                 ("/visits/00000000-0000-4000-8000-000000000002/pdf", 404, "is.null")]
        for path, status, condition in paths:
            with patch.object(httpx.HTTPTransport, "handle_request", return_value=httpx.Response(200, json=[])) as send:
                result = await self.client.get(path)
            self.assertEqual(result.status_code, status)
            self.assertEqual(send.call_args.args[0].url.params["trashed_at"], condition)

    async def test_history_and_pdf_before_trash_migration(self):
        login = await self.client.post("/login", json=self.login)
        self.client.headers["Authorization"] = "Bearer " + login.json()["token"]
        missing = {"code": "42703", "message": "column visits.trashed_at does not exist"}
        for path, rows in [("/visits", [{"patient_name": "Example"}]),
                           ("/visits/00000000-0000-4000-8000-000000000002/pdf", [{"record": {}}])]:
            responses = [httpx.Response(400, json=missing), httpx.Response(200, json=rows)]
            with patch.object(httpx.HTTPTransport, "handle_request", side_effect=responses) as send:
                result = await self.client.get(path)
            self.assertEqual(result.status_code, 200)
            self.assertNotIn("trashed_at", str(send.call_args.args[0].url))
            self.assertEqual(send.call_count, 2)
