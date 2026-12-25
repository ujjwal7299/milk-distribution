import os
import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

os.environ.setdefault("JWT_SECRET", "unit-test-secret-key")
os.environ.setdefault("MONGODB_URI", "mongodb://localhost:27017")
os.environ.setdefault("ADMIN_EMAIL", "admin@puredairy.in")
os.environ.setdefault("UPI_ID", "puredairy@okaxis")
os.environ.setdefault("UPI_PAYEE_NAME", "PureDairy")
os.environ.setdefault("PLAN_AMOUNT", "599")
os.environ.setdefault("PLAN_DAYS", "30")

import bcrypt
from bson import ObjectId

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

import controllers.admin_controller as admin_controller  # noqa: E402
import controllers.subscription_controller as subscription_controller  # noqa: E402
import services.auth_service as auth_service_module  # noqa: E402
from exceptions.api_exception import ApiException  # noqa: E402
from services.auth_service import AuthService  # noqa: E402
from validators.subscription_validator import ManualActivateRequest, RejectRechargeRequest, SubmitUtrRequest  # noqa: E402


class FakeCursor:
    def __init__(self, docs: list[dict]):
        self.docs = docs

    def sort(self, key, direction=1):
        self.docs = sorted(
            self.docs,
            key=lambda d: d.get(key) or datetime.min.replace(tzinfo=timezone.utc),
            reverse=(direction == -1),
        )
        return self

    async def to_list(self, length=None):
        return [dict(d) for d in (self.docs[:length] if length else self.docs)]


class FakeCollection:
    def __init__(self, initial: list[dict] | None = None):
        self.docs: list[dict] = list(initial or [])

    def _matches(self, doc: dict, query: dict) -> bool:
        for k, v in query.items():
            if k == "$or":
                if not any(self._matches(doc, sub) for sub in v):
                    return False
            elif isinstance(v, dict) and "$regex" in v:
                import re
                if not re.search(v["$regex"], str(doc.get(k) or ""), re.IGNORECASE):
                    return False
            elif doc.get(k) != v:
                return False
        return True

    async def find_one(self, query: dict):
        for doc in self.docs:
            if self._matches(doc, query):
                return dict(doc)
        return None

    def find(self, query: dict | None = None):
        q = query or {}
        return FakeCursor([dict(d) for d in self.docs if self._matches(d, q)])

    async def insert_one(self, document: dict):
        doc = dict(document)
        doc["_id"] = doc.get("_id") or ObjectId()
        self.docs.append(doc)
        return type("InsertResult", (), {"inserted_id": doc["_id"]})()

    async def find_one_and_update(self, query: dict, update: dict, upsert: bool = False, return_document=None):
        for doc in self.docs:
            if self._matches(doc, query):
                if "$set" in update:
                    doc.update(update["$set"])
                return dict(doc)
        if upsert:
            doc = dict(query)
            doc["_id"] = ObjectId()
            if "$set" in update:
                doc.update(update["$set"])
            self.docs.append(doc)
            return dict(doc)
        return None


class FakeDatabase:
    def __init__(self, suppliers: FakeCollection, recharges: FakeCollection):
        self.collections = {
            "suppliers": suppliers,
            "email_verifications": FakeCollection(),
            "recharge_requests": recharges,
        }

    def __getitem__(self, name: str):
        return self.collections[name]


def run_coro(coro):
    try:
        coro.send(None)
    except StopIteration as stop:
        return stop.value
    raise AssertionError("Coroutine unexpectedly yielded")


class SubscriptionAndAdminTests(unittest.TestCase):
    def setUp(self):
        self.admin_id = ObjectId()
        self.supplier_id = ObjectId()
        pw_hash = bcrypt.hashpw(b"SecretPass123", bcrypt.gensalt()).decode()
        now = datetime.now(timezone.utc)

        self.suppliers = FakeCollection([
            {
                "_id": self.admin_id,
                "full_name": "Ujjwal Admin",
                "email": "admin@puredairy.in",
                "mobile": "9999999999",
                "password_hash": pw_hash,
                "account_status": "active",
                "is_admin": True,
                "subscription_status": "active",
                "token_version": 1,
                "created_at": now,
            },
            {
                "_id": self.supplier_id,
                "full_name": "Ramesh Dairy",
                "business_name": "Patel Milk",
                "email": "ramesh@example.com",
                "mobile": "9876543210",
                "password_hash": pw_hash,
                "account_status": "active",
                "is_admin": False,
                "subscription_status": "pending",
                "subscription_expires_at": None,
                "token_version": 1,
                "created_at": now,
            },
        ])
        self.recharges = FakeCollection()
        self.fake_db = FakeDatabase(self.suppliers, self.recharges)

        self._orig_auth_db = auth_service_module.get_database
        self._orig_sub_db = subscription_controller.get_database
        self._orig_admin_db = admin_controller.get_database

        auth_service_module.get_database = lambda: self.fake_db
        subscription_controller.get_database = lambda: self.fake_db
        admin_controller.get_database = lambda: self.fake_db

    def tearDown(self):
        auth_service_module.get_database = self._orig_auth_db
        subscription_controller.get_database = self._orig_sub_db
        admin_controller.get_database = self._orig_admin_db

    def test_unpaid_supplier_blocked_until_admin_approves_utr(self):
        auth = AuthService()
        # 1. Unpaid supplier cannot login
        with self.assertRaises(ApiException) as login_err:
            run_coro(auth.login("ramesh@example.com", "SecretPass123"))
        self.assertEqual(login_err.exception.status_code, 403)
        self.assertEqual(login_err.exception.detail["errors"]["code"], "SUBSCRIPTION_REQUIRED")

        # 2. Admin can login without subscription expiry
        admin_data, admin_token = run_coro(auth.login("admin@puredairy.in", "SecretPass123"))
        self.assertTrue(admin_data["is_admin"])
        self.assertTrue(admin_token)

        # 3. Subscription status returns pre-filled ₹599 UPI URI
        status_res = run_coro(subscription_controller.subscription_status(email="ramesh@example.com"))["data"]
        self.assertEqual(status_res["plan_amount"], 599)
        self.assertIn("am=599", status_res["upi_uri"])

        # 4. Supplier submits UTR (duplicate UTR rejected)
        sub_res = run_coro(subscription_controller.submit_utr(
            SubmitUtrRequest(email="ramesh@example.com", utr_number="435612345678")
        ))["data"]
        self.assertEqual(sub_res["status"], "pending")

        with self.assertRaises(ApiException) as dup_err:
            run_coro(subscription_controller.submit_utr(
                SubmitUtrRequest(email="ramesh@example.com", utr_number="435612345678")
            ))
        self.assertEqual(dup_err.exception.status_code, 409)

        # 5. Admin lists pending recharges and approves
        admin_doc = run_coro(self.suppliers.find_one({"_id": self.admin_id}))
        pending = run_coro(admin_controller.list_recharges(status="pending", search="", admin=admin_doc))["data"]
        self.assertEqual(len(pending), 1)

        approved = run_coro(admin_controller.approve_recharge(pending[0]["id"], admin=admin_doc))["data"]
        self.assertEqual(approved["request"]["status"], "approved")
        self.assertEqual(approved["supplier"]["subscription_status"], "active")

        # 6. Now supplier can login
        sup_data, sup_token = run_coro(auth.login("ramesh@example.com", "SecretPass123"))
        self.assertEqual(sup_data["subscription_status"], "active")
        self.assertTrue(sup_token)

        # 7. Admin can deactivate and manually re-activate
        deact = run_coro(admin_controller.deactivate_supplier(str(self.supplier_id), admin=admin_doc))["data"]
        self.assertEqual(deact["subscription_status"], "expired")

        act = run_coro(admin_controller.activate_supplier(
            str(self.supplier_id),
            ManualActivateRequest(days=30),
            admin=admin_doc,
        ))["data"]
        self.assertEqual(act["subscription_status"], "active")

    def test_reject_recharge_keeps_supplier_blocked(self):
        admin_doc = run_coro(self.suppliers.find_one({"_id": self.admin_id}))
        sub_res = run_coro(subscription_controller.submit_utr(
            SubmitUtrRequest(email="ramesh@example.com", utr_number="998877665544")
        ))["data"]
        rej = run_coro(admin_controller.reject_recharge(
            sub_res["id"],
            RejectRechargeRequest(reason="UTR not found in bank"),
            admin=admin_doc,
        ))["data"]
        self.assertEqual(rej["status"], "rejected")
        self.assertEqual(rej["admin_note"], "UTR not found in bank")

    def test_six_month_plan_and_expiry_alerts(self):
        # 1. Status with 6 months computes 6 * 599 = 3594 and 180 days
        status_res = run_coro(subscription_controller.subscription_status(email="ramesh@example.com", months=6))["data"]
        self.assertEqual(status_res["selected_amount"], 3594)
        self.assertEqual(status_res["selected_days"], 180)
        self.assertIn("am=3594", status_res["upi_uri"])

        # 2. Submit 6-month UTR and approve -> 180 remaining days
        sub = run_coro(subscription_controller.submit_utr(
            SubmitUtrRequest(email="ramesh@example.com", utr_number="6MONTHUTR1234", months=6)
        ))["data"]
        self.assertEqual(sub["amount"], 3594)
        self.assertEqual(sub["plan_days"], 180)

        admin_doc = run_coro(self.suppliers.find_one({"_id": self.admin_id}))
        approved = run_coro(admin_controller.approve_recharge(sub["id"], admin=admin_doc))["data"]
        self.assertGreaterEqual(approved["supplier"]["remaining_days"], 179)

        # 3. Expiry alerts: 12 hours before expiry + expired day, no duplicates
        sent = []
        orig_send = subscription_controller.send_expiry_reminder_email

        async def fake_reminder(to_email, to_name, is_expired, expires_at_str, amount):
            sent.append((to_email, is_expired))

        subscription_controller.send_expiry_reminder_email = fake_reminder
        try:
            # Need update_one on FakeCollection for mark_expiry_reminded
            async def fake_update_one(query, update):
                for d in self.suppliers.docs:
                    if d.get("_id") == query.get("_id") and "$set" in update:
                        d.update(update["$set"])

            self.suppliers.update_one = fake_update_one

            # Set expiry to 12 hours from now
            self.suppliers.docs[1]["subscription_expires_at"] = datetime.now(timezone.utc) + timedelta(hours=12)
            res1 = run_coro(subscription_controller.send_expiry_alerts(secret=""))["data"]
            self.assertEqual(res1["reminded_before_expiry"], 1)
            # Second run should not duplicate
            res2 = run_coro(subscription_controller.send_expiry_alerts(secret=""))["data"]
            self.assertEqual(res2["reminded_before_expiry"], 0)

            # Set expiry to 1 hour ago
            self.suppliers.docs[1]["subscription_expires_at"] = datetime.now(timezone.utc) - timedelta(hours=1)
            res3 = run_coro(subscription_controller.send_expiry_alerts(secret=""))["data"]
            self.assertEqual(res3["reminded_expired"], 1)
            self.assertEqual(sent, [("ramesh@example.com", False), ("ramesh@example.com", True)])
        finally:
            subscription_controller.send_expiry_reminder_email = orig_send


if __name__ == "__main__":
    unittest.main()
