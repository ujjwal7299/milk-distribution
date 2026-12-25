import os
import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

os.environ.setdefault("JWT_SECRET", "unit-test-secret-key")
os.environ.setdefault("MONGODB_URI", "mongodb://localhost:27017")

from bson import ObjectId

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

import services.auth_service as auth_service_module  # noqa: E402
from exceptions.api_exception import ApiException  # noqa: E402
from services.auth_service import AuthService  # noqa: E402


class FakeCollection:
    def __init__(self, initial: list[dict] | None = None):
        self.docs: list[dict] = list(initial or [])

    async def find_one(self, query: dict):
        for doc in self.docs:
            if all(doc.get(k) == v for k, v in query.items()):
                return dict(doc)
        return None

    async def insert_one(self, document: dict):
        doc = dict(document)
        doc["_id"] = doc.get("_id") or ObjectId()
        self.docs.append(doc)
        return type("InsertResult", (), {"inserted_id": doc["_id"]})()

    async def update_one(self, query: dict, update: dict, upsert: bool = False):
        for doc in self.docs:
            if all(doc.get(k) == v for k, v in query.items()):
                if "$set" in update:
                    doc.update(update["$set"])
                if "$inc" in update:
                    for k, v in update["$inc"].items():
                        doc[k] = (doc.get(k) or 0) + v
                return
        if upsert:
            doc = dict(query)
            if "$set" in update:
                doc.update(update["$set"])
            self.docs.append(doc)

    async def delete_one(self, query: dict):
        for i, doc in enumerate(self.docs):
            if all(doc.get(k) == v for k, v in query.items()):
                self.docs.pop(i)
                return


class FakeDatabase:
    def __init__(self, suppliers: FakeCollection, verifications: FakeCollection):
        self.collections = {
            "suppliers": suppliers,
            "email_verifications": verifications,
        }

    def __getitem__(self, name: str):
        return self.collections[name]


def run_coro(coro):
    try:
        coro.send(None)
    except StopIteration as stop:
        return stop.value
    raise AssertionError("Coroutine unexpectedly yielded")


class RegisterOtpTests(unittest.TestCase):
    def setUp(self):
        self.suppliers = FakeCollection([
            {
                "_id": ObjectId(),
                "full_name": "Existing Supplier",
                "email": "existing@example.com",
                "mobile": "9999999999",
                "account_status": "active",
            }
        ])
        self.verifications = FakeCollection()
        self.fake_db = FakeDatabase(self.suppliers, self.verifications)
        self.sent_emails: list[dict] = []

        self._orig_get_db = auth_service_module.get_database
        self._orig_send_email = auth_service_module.send_registration_otp_email

        auth_service_module.get_database = lambda: self.fake_db

        async def fake_send_email(to_email: str, to_name: str, otp: str, ttl_minutes: int):
            self.sent_emails.append({"to_email": to_email, "to_name": to_name, "otp": otp})

        auth_service_module.send_registration_otp_email = fake_send_email

    def tearDown(self):
        auth_service_module.get_database = self._orig_get_db
        auth_service_module.send_registration_otp_email = self._orig_send_email

    def test_send_otp_and_complete_registration(self):
        service = AuthService()
        run_coro(service.request_registration_otp("new@example.com", "9876543210", "New Dairy"))
        self.assertEqual(len(self.sent_emails), 1)
        otp = self.sent_emails[0]["otp"]
        self.assertEqual(len(otp), 6)

        # Wrong OTP rejected
        with self.assertRaises(ApiException) as bad_err:
            run_coro(service.register({
                "full_name": "New Dairy",
                "business_name": "",
                "mobile": "9876543210",
                "email": "new@example.com",
                "password": "Password123",
                "otp": "000000" if otp != "000000" else "111111",
                "address": "",
                "city": "",
                "state": "",
            }))
        self.assertEqual(bad_err.exception.status_code, 422)

        # Valid OTP creates supplier and removes verification doc
        supplier, token = run_coro(service.register({
            "full_name": "New Dairy",
            "business_name": "",
            "mobile": "9876543210",
            "email": "new@example.com",
            "password": "Password123",
            "otp": otp,
            "address": "",
            "city": "",
            "state": "",
        }))
        self.assertEqual(supplier["email"], "new@example.com")
        self.assertEqual(supplier["subscription_status"], "trial")
        self.assertEqual(supplier["remaining_days"], 3)
        self.assertTrue(token)
        self.assertEqual(len(self.verifications.docs), 0)

    def test_duplicate_email_and_expired_otp_rejected(self):
        service = AuthService()
        with self.assertRaises(ApiException) as dup_err:
            run_coro(service.request_registration_otp("existing@example.com", "9111111111", "Dup"))
        self.assertEqual(dup_err.exception.status_code, 409)

        run_coro(service.request_registration_otp("fresh@example.com", "9111111111", "Fresh"))
        otp = self.sent_emails[-1]["otp"]
        self.verifications.docs[0]["expires_at"] = datetime.now(timezone.utc) - timedelta(seconds=1)

        with self.assertRaises(ApiException) as exp_err:
            run_coro(service.register({
                "full_name": "Fresh",
                "business_name": "",
                "mobile": "9111111111",
                "email": "fresh@example.com",
                "password": "Password123",
                "otp": otp,
                "address": "",
                "city": "",
                "state": "",
            }))
        self.assertEqual(exp_err.exception.status_code, 422)


if __name__ == "__main__":
    unittest.main()
