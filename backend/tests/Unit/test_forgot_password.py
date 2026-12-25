import os
import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

os.environ.setdefault("JWT_SECRET", "unit-test-secret-key")
os.environ.setdefault("MONGODB_URI", "mongodb://localhost:27017")

import bcrypt
from bson import ObjectId

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

import services.auth_service as auth_service_module  # noqa: E402
from exceptions.api_exception import ApiException  # noqa: E402
from services.auth_service import AuthService  # noqa: E402


class FakeSuppliersCollection:
    def __init__(self, initial: list[dict] | None = None):
        self.docs: list[dict] = list(initial or [])

    async def find_one(self, query: dict):
        for doc in self.docs:
            if all(doc.get(k) == v for k, v in query.items()):
                return dict(doc)
        return None

    async def update_one(self, query: dict, update: dict):
        for doc in self.docs:
            if all(doc.get(k) == v for k, v in query.items()):
                if "$set" in update:
                    doc.update(update["$set"])
                if "$inc" in update:
                    for k, v in update["$inc"].items():
                        doc[k] = (doc.get(k) or 0) + v
                if "$unset" in update:
                    for k in update["$unset"]:
                        doc.pop(k, None)
                return


class FakeDatabase:
    def __init__(self, suppliers: FakeSuppliersCollection):
        self.suppliers = suppliers
        self.email_verifications = FakeSuppliersCollection()

    def __getitem__(self, name: str):
        if name == "suppliers":
            return self.suppliers
        if name == "email_verifications":
            return self.email_verifications
        raise KeyError(name)


def run_coro(coro):
    try:
        coro.send(None)
    except StopIteration as stop:
        return stop.value
    raise AssertionError("Coroutine unexpectedly yielded")


class ForgotPasswordTests(unittest.TestCase):
    def setUp(self):
        self.supplier_id = ObjectId()
        self.old_hash = bcrypt.hashpw(b"OldPass123", bcrypt.gensalt()).decode()
        self.suppliers = FakeSuppliersCollection([
            {
                "_id": self.supplier_id,
                "full_name": "Test Supplier",
                "business_name": "Test Dairy",
                "email": "supplier@example.com",
                "mobile": "9876543210",
                "password_hash": self.old_hash,
                "account_status": "active",
                "subscription_status": "active",
                "subscription_expires_at": datetime.now(timezone.utc) + timedelta(days=30),
                "token_version": 1,
            }
        ])
        self.fake_db = FakeDatabase(self.suppliers)
        self.sent_emails: list[dict] = []

        self._orig_get_db = auth_service_module.get_database
        self._orig_send_email = auth_service_module.send_password_reset_email

        auth_service_module.get_database = lambda: self.fake_db

        async def _fake_send(to_email: str, to_name: str, otp: str, ttl_minutes: int):
            self.sent_emails.append({"to_email": to_email, "to_name": to_name, "otp": otp, "ttl": ttl_minutes})

        auth_service_module.send_password_reset_email = _fake_send

    def tearDown(self):
        auth_service_module.get_database = self._orig_get_db
        auth_service_module.send_password_reset_email = self._orig_send_email

    def test_forgot_and_reset_password_flow(self):
        service = AuthService()

        # Unknown email silently succeeds without sending an email
        run_coro(service.request_password_reset("unknown@example.com"))
        self.assertEqual(len(self.sent_emails), 0)

        # Valid email sends 6-digit OTP and stores hashed OTP
        run_coro(service.request_password_reset("supplier@example.com"))
        self.assertEqual(len(self.sent_emails), 1)
        otp = self.sent_emails[0]["otp"]
        self.assertEqual(len(otp), 6)
        self.assertTrue(otp.isdigit())

        doc = self.suppliers.docs[0]
        self.assertIn("reset_otp_hash", doc)
        self.assertNotEqual(doc["reset_otp_hash"], otp)

        # Immediate repeat triggers 429 cooldown
        with self.assertRaises(ApiException) as cooldown_err:
            run_coro(service.request_password_reset("supplier@example.com"))
        self.assertEqual(cooldown_err.exception.status_code, 429)

        # Wrong OTP increments attempts
        wrong_otp = "000000" if otp != "000000" else "111111"
        with self.assertRaises(ApiException) as wrong_err:
            run_coro(service.reset_password_with_otp("supplier@example.com", wrong_otp, "NewPass123"))
        self.assertEqual(wrong_err.exception.status_code, 422)
        self.assertEqual(self.suppliers.docs[0]["reset_otp_attempts"], 1)

        # Valid OTP updates password, clears OTP fields, and revokes token_version
        run_coro(service.reset_password_with_otp("supplier@example.com", otp, "NewPass123"))
        updated = self.suppliers.docs[0]
        self.assertEqual(updated["token_version"], 2)
        self.assertNotIn("reset_otp_hash", updated)
        self.assertNotIn("reset_otp_expires_at", updated)

        # Old password fails, new password succeeds
        with self.assertRaises(ApiException):
            run_coro(service.login("supplier@example.com", "OldPass123"))
        logged_in, _token = run_coro(service.login("supplier@example.com", "NewPass123"))
        self.assertEqual(logged_in["email"], "supplier@example.com")

    def test_expired_otp_rejected(self):
        service = AuthService()
        run_coro(service.request_password_reset("supplier@example.com"))
        otp = self.sent_emails[0]["otp"]
        self.suppliers.docs[0]["reset_otp_expires_at"] = datetime.now(timezone.utc) - timedelta(minutes=1)

        with self.assertRaises(ApiException) as exp_err:
            run_coro(service.reset_password_with_otp("supplier@example.com", otp, "NewPass123"))
        self.assertEqual(exp_err.exception.status_code, 422)


if __name__ == "__main__":
    unittest.main()
