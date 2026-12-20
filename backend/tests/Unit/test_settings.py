import asyncio
import sys
import unittest
from datetime import datetime, timezone
from pathlib import Path

from bson import ObjectId
from pymongo import ReturnDocument

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

import controllers.settings_controller as settings_controller  # noqa: E402
from exceptions.api_exception import ApiException  # noqa: E402
from validators.settings_validator import PriceHikeRequest, SupplierProfileUpdateRequest  # noqa: E402


class FakeCursor:
    def __init__(self, items: list[dict]):
        self.items = list(items)

    def sort(self, key, direction=1):
        self.items.sort(key=lambda d: d.get(key) or "", reverse=(direction < 0))
        return self

    async def to_list(self, length=1000):
        return self.items[:length]


class FakeCollection:
    def __init__(self, initial: list[dict] | None = None):
        self.docs: list[dict] = list(initial or [])

    def _matches(self, doc: dict, query: dict) -> bool:
        return all(doc.get(k) == v for k, v in query.items())

    def find(self, query: dict, projection: dict | None = None):
        return FakeCursor([dict(doc) for doc in self.docs if self._matches(doc, query)])

    async def find_one(self, query: dict):
        for doc in self.docs:
            if self._matches(doc, query):
                return dict(doc)
        return None

    async def update_one(self, query: dict, update: dict, upsert: bool = False):
        for doc in self.docs:
            if self._matches(doc, query):
                if "$set" in update:
                    doc.update(update["$set"])
                return
        if upsert:
            new_doc = dict(query)
            new_doc.setdefault("_id", ObjectId())
            if "$set" in update:
                new_doc.update(update["$set"])
            if "$setOnInsert" in update:
                new_doc.update(update["$setOnInsert"])
            self.docs.append(new_doc)

    async def find_one_and_update(
        self,
        query: dict,
        update: dict,
        return_document=ReturnDocument.AFTER,
    ):
        for doc in self.docs:
            if self._matches(doc, query):
                if "$set" in update:
                    doc.update(update["$set"])
                return dict(doc)
        return None

    async def bulk_write(self, operations: list):
        for op in operations:
            await self.update_one(op._filter, op._doc, upsert=False)


class FakeDatabase:
    def __init__(self, collections: dict[str, FakeCollection]):
        self.collections = collections

    def __getitem__(self, name: str) -> FakeCollection:
        return self.collections.setdefault(name, FakeCollection())


def run_coro(coro):
    try:
        coro.send(None)
    except StopIteration as stop:
        return stop.value
    raise AssertionError("Coroutine unexpectedly yielded")


class SettingsPriceHikeTests(unittest.TestCase):
    def setUp(self):
        self.supplier_id = ObjectId()
        self.other_supplier_id = ObjectId()
        self.supplier = {
            "_id": self.supplier_id,
            "full_name": "Ramesh Patel",
            "business_name": "Patel Dairy",
            "email": "ramesh@example.com",
            "mobile": "9876543210",
            "account_status": "active",
        }
        now = datetime.now(timezone.utc)
        self.fake_db = FakeDatabase({
            "customers": FakeCollection([
                {
                    "_id": ObjectId(),
                    "supplier_id": self.supplier_id,
                    "name": "Chotu",
                    "milk_type": "Cow",
                    "individual_milk_price": 50.0,
                    "status": "active",
                    "total_billed": 150.0,
                    "total_paid": 0.0,
                    "due_amount": 150.0,
                    "created_at": now,
                },
                {
                    "_id": ObjectId(),
                    "supplier_id": self.supplier_id,
                    "name": "Meera",
                    "milk_type": "Buffalo",
                    "individual_milk_price": 70.0,
                    "status": "inactive",
                    "total_billed": 0.0,
                    "total_paid": 0.0,
                    "due_amount": 0.0,
                    "created_at": now,
                },
                {
                    "_id": ObjectId(),
                    "supplier_id": self.other_supplier_id,
                    "name": "Other Supplier Customer",
                    "milk_type": "Cow",
                    "individual_milk_price": 60.0,
                    "status": "active",
                    "created_at": now,
                },
            ]),
            "supplier_settings": FakeCollection([]),
            "suppliers": FakeCollection([
                {
                    "_id": self.supplier_id,
                    "full_name": "Ramesh Patel",
                    "business_name": "Patel Dairy",
                    "email": "ramesh@example.com",
                    "mobile": "9876543210",
                    "address": "Main Road",
                    "city": "Patna",
                    "state": "Bihar",
                    "account_status": "active",
                },
                {
                    "_id": self.other_supplier_id,
                    "full_name": "Suresh Yadav",
                    "business_name": "Yadav Dairy",
                    "email": "suresh@example.com",
                    "mobile": "9111111111",
                    "account_status": "active",
                },
            ]),
        })
        self._orig_get_db = settings_controller.get_database
        settings_controller.get_database = lambda: self.fake_db
        self._orig_gather = asyncio.gather

        async def _seq_gather(*coros):
            return [await c for c in coros]

        asyncio.gather = _seq_gather

    def tearDown(self):
        asyncio.gather = self._orig_gather
        settings_controller.get_database = self._orig_get_db

    def test_price_hike_increases_all_customers_and_logs_history(self):
        initial = run_coro(settings_controller.get_settings(supplier=self.supplier))["data"]
        self.assertEqual(initial["total_customers"], 2)
        self.assertEqual(initial["active_customers"], 1)
        self.assertEqual(initial["milk_types"], ["Buffalo", "Cow"])

        # Hike all customers by ₹5
        res = run_coro(settings_controller.hike_milk_price(
            PriceHikeRequest(amount=5, status="all", milk_type=""),
            supplier=self.supplier,
        ))
        data = res["data"]
        self.assertEqual(data["updated_count"], 2)
        prices = {c["name"]: c["individual_milk_price"] for c in data["customer_previews"]}
        self.assertEqual(prices["Chotu"], 55.0)
        self.assertEqual(prices["Meera"], 75.0)
        self.assertEqual(len(data["price_hikes"]), 1)
        self.assertEqual(data["price_hikes"][0]["amount"], 5.0)

        # Ensure other supplier's customer was NOT touched
        other = run_coro(self.fake_db["customers"].find_one({"supplier_id": self.other_supplier_id}))
        self.assertEqual(other["individual_milk_price"], 60.0)

        # Ensure existing customer due_amount was NOT retroactively changed
        chotu = run_coro(self.fake_db["customers"].find_one({"supplier_id": self.supplier_id, "name": "Chotu"}))
        self.assertEqual(chotu["due_amount"], 150.0)

        # Hike active Cow customers only by ₹2.5
        res2 = run_coro(settings_controller.hike_milk_price(
            PriceHikeRequest(amount=2.5, status="active", milk_type="Cow"),
            supplier=self.supplier,
        ))["data"]
        self.assertEqual(res2["updated_count"], 1)
        prices2 = {c["name"]: c["individual_milk_price"] for c in res2["customer_previews"]}
        self.assertEqual(prices2["Chotu"], 57.5)
        self.assertEqual(prices2["Meera"], 75.0)

        # No matching customer returns 422
        with self.assertRaises(ApiException) as exc:
            run_coro(settings_controller.hike_milk_price(
                PriceHikeRequest(amount=5, status="active", milk_type="Buffalo"),
                supplier=self.supplier,
            ))
        self.assertEqual(exc.exception.status_code, 422)

        # Negative adjustment decreases price for all matching customers
        res3 = run_coro(settings_controller.hike_milk_price(
            PriceHikeRequest(amount=-5, status="all", milk_type=""),
            supplier=self.supplier,
        ))
        self.assertIn("decreased", res3["message"])
        prices3 = {c["name"]: c["individual_milk_price"] for c in res3["data"]["customer_previews"]}
        self.assertEqual(prices3["Chotu"], 52.5)
        self.assertEqual(prices3["Meera"], 70.0)

        # Reject zero amount
        with self.assertRaises(ValueError):
            PriceHikeRequest(amount=0, status="all", milk_type="")

        # Reject decrease that drops price <= 0
        with self.assertRaises(ApiException) as low_exc:
            run_coro(settings_controller.hike_milk_price(
                PriceHikeRequest(amount=-60, status="all", milk_type=""),
                supplier=self.supplier,
            ))
        self.assertEqual(low_exc.exception.status_code, 422)

    def test_update_supplier_profile(self):
        res = run_coro(settings_controller.update_profile(
            SupplierProfileUpdateRequest(
                full_name="Ramesh Kumar Patel",
                business_name="Patel Fresh Dairy",
                mobile_number="9988776655",
                email="ramesh.new@example.com",
                address="Station Road",
                city="Gaya",
                state="Bihar",
            ),
            supplier=self.supplier,
        ))
        updated = res["data"]["supplier"]
        self.assertEqual(updated["full_name"], "Ramesh Kumar Patel")
        self.assertEqual(updated["business_name"], "Patel Fresh Dairy")
        self.assertEqual(updated["mobile_number"], "9988776655")
        self.assertEqual(updated["email"], "ramesh.new@example.com")
        self.assertEqual(updated["city"], "Gaya")

        # Duplicate email from another supplier rejected
        with self.assertRaises(ApiException) as email_err:
            run_coro(settings_controller.update_profile(
                SupplierProfileUpdateRequest(
                    full_name="Ramesh Kumar Patel",
                    business_name="",
                    mobile_number="9988776655",
                    email="suresh@example.com",
                ),
                supplier=self.supplier,
            ))
        self.assertEqual(email_err.exception.status_code, 409)

        # Duplicate mobile from another supplier rejected
        with self.assertRaises(ApiException) as mobile_err:
            run_coro(settings_controller.update_profile(
                SupplierProfileUpdateRequest(
                    full_name="Ramesh Kumar Patel",
                    business_name="",
                    mobile_number="9111111111",
                    email="ramesh.new@example.com",
                ),
                supplier=self.supplier,
            ))
        self.assertEqual(mobile_err.exception.status_code, 409)


if __name__ == "__main__":
    unittest.main()
