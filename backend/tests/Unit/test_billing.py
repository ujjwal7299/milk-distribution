import asyncio
import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

from bson import ObjectId
from pymongo import ReturnDocument

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

import controllers.billing_controller as billing_controller  # noqa: E402
import controllers.customer_controller as customer_controller  # noqa: E402
import controllers.delivery_controller as delivery_controller  # noqa: E402
import controllers.payment_controller as payment_controller  # noqa: E402
import controllers.report_controller as report_controller  # noqa: E402
from exceptions.api_exception import ApiException  # noqa: E402
from validators.billing_validator import SettleBillRequest  # noqa: E402
from validators.customer_validator import CustomerRequest  # noqa: E402
from validators.delivery_validator import AdjustQuantityRequest, DistributeRequest  # noqa: E402


class FakeCursor:
    def __init__(self, items: list[dict]):
        self.items = list(items)

    def sort(self, key, direction=1):
        if isinstance(key, list):
            for field, order in reversed(key):
                self.items.sort(key=lambda d: d.get(field) or datetime.min, reverse=(order < 0))
        else:
            self.items.sort(key=lambda d: d.get(key) or "", reverse=(direction < 0))
        return self

    async def to_list(self, length=1000):
        return self.items[:length]

    def __aiter__(self):
        self._iter = iter(self.items)
        return self

    async def __anext__(self):
        try:
            return next(self._iter)
        except StopIteration as exc:
            raise StopAsyncIteration from exc


class FakeCollection:
    def __init__(self, initial: list[dict] | None = None):
        self.docs: list[dict] = list(initial or [])

    def _matches(self, doc: dict, query: dict) -> bool:
        for key, value in query.items():
            if key == "$or":
                if not any(self._matches(doc, branch) for branch in value):
                    return False
                continue
            doc_val = doc.get(key)
            if isinstance(value, dict):
                if "$in" in value and doc_val not in value["$in"]:
                    return False
                if "$lte" in value and not (doc_val is not None and doc_val <= value["$lte"]):
                    return False
                if "$lt" in value and not (doc_val is not None and doc_val < value["$lt"]):
                    return False
                if "$gte" in value and not (doc_val is not None and doc_val >= value["$gte"]):
                    return False
                if "$ne" in value and doc_val == value["$ne"]:
                    return False
                if "$regex" in value:
                    if value["$regex"].lower() not in str(doc_val or "").lower():
                        return False
            else:
                if doc_val != value:
                    return False
        return True

    def _apply_update(self, doc: dict, update: dict, is_insert: bool) -> None:
        if "$set" in update:
            for k, v in update["$set"].items():
                doc[k] = v
        if is_insert and "$setOnInsert" in update:
            for k, v in update["$setOnInsert"].items():
                doc[k] = v
        if "$inc" in update:
            for k, v in update["$inc"].items():
                doc[k] = (doc.get(k) or 0) + v
        if "$unset" in update:
            for k in update["$unset"]:
                doc.pop(k, None)

    def find(self, query: dict, projection: dict | None = None):
        return FakeCursor([dict(doc) for doc in self.docs if self._matches(doc, query)])

    async def find_one(self, query: dict):
        for doc in self.docs:
            if self._matches(doc, query):
                return dict(doc)
        return None

    async def insert_one(self, document: dict):
        doc = dict(document)
        doc.setdefault("_id", ObjectId())
        self.docs.append(doc)

        class Result:
            inserted_id = doc["_id"]

        return Result()

    async def update_one(self, query: dict, update: dict):
        for doc in self.docs:
            if self._matches(doc, query):
                self._apply_update(doc, update, is_insert=False)
                return
        return

    async def find_one_and_update(
        self,
        query: dict,
        update: dict,
        upsert: bool = False,
        return_document=ReturnDocument.AFTER,
    ):
        for doc in self.docs:
            if self._matches(doc, query):
                before = dict(doc)
                self._apply_update(doc, update, is_insert=False)
                return before if return_document == ReturnDocument.BEFORE else dict(doc)
        if upsert:
            new_doc = {k: v for k, v in query.items() if not isinstance(v, dict)}
            new_doc.setdefault("_id", ObjectId())
            self._apply_update(new_doc, update, is_insert=True)
            self.docs.append(new_doc)
            return None if return_document == ReturnDocument.BEFORE else dict(new_doc)
        return None

    async def find_one_and_delete(self, query: dict):
        for idx, doc in enumerate(self.docs):
            if self._matches(doc, query):
                return dict(self.docs.pop(idx))
        return None

    async def delete_many(self, query: dict):
        self.docs = [doc for doc in self.docs if not self._matches(doc, query)]

    def aggregate(self, pipeline: list[dict]):
        rows = [dict(doc) for doc in self.docs]
        for stage in pipeline:
            if "$match" in stage:
                rows = [r for r in rows if self._matches(r, stage["$match"])]
            elif "$sort" in stage:
                for field, order in reversed(list(stage["$sort"].items())):
                    rows.sort(key=lambda d: d.get(field) or datetime.min, reverse=(order < 0))
            elif "$group" in stage:
                spec = stage["$group"]
                grouped: dict = {}
                for row in rows:
                    key = row[spec["_id"].lstrip("$")]
                    bucket = grouped.setdefault(key, {"_id": key, "_rows": []})
                    bucket["_rows"].append(row)
                out = []
                for key, bucket in grouped.items():
                    item = {"_id": key}
                    grp_rows = bucket["_rows"]
                    for field, op in spec.items():
                        if field == "_id":
                            continue
                        if "$sum" in op:
                            expr = op["$sum"]
                            if isinstance(expr, int):
                                item[field] = sum(expr for _ in grp_rows)
                            elif isinstance(expr, str):
                                item[field] = sum(float(r.get(expr.lstrip("$")) or 0) for r in grp_rows)
                            elif "$ifNull" in expr:
                                total = 0
                                for r in grp_rows:
                                    if "amount_paise" in r and r["amount_paise"] is not None:
                                        total += int(r["amount_paise"])
                                    else:
                                        total += int(round(float(r.get("amount") or 0) * 100))
                                item[field] = total
                        elif "$first" in op:
                            first_field = op["$first"].lstrip("$")
                            item[field] = grp_rows[0].get(first_field) if grp_rows else None
                    out.append(item)
                rows = out
        return FakeCursor(rows)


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


class BillingEndpointTests(unittest.TestCase):
    def setUp(self):
        self.supplier_id = ObjectId()
        self.supplier = {
            "_id": self.supplier_id,
            "full_name": "Test Supplier",
            "account_status": "active",
        }
        self.customer_a_id = ObjectId()
        self.customer_b_id = ObjectId()
        now = datetime.now(timezone.utc)
        old_dt = datetime.combine((datetime.now() - timedelta(days=100)).date(), datetime.min.time())

        # Note: customers start WITHOUT balance fields to also test legacy backfill
        self.fake_db = FakeDatabase({
            "customers": FakeCollection([
                {
                    "_id": self.customer_a_id,
                    "supplier_id": self.supplier_id,
                    "name": "Amit Sharma",
                    "mobile": "9876543210",
                    "milk_type": "Cow",
                    "default_quantity": 2.0,
                    "individual_milk_price": 60.0,
                    "delivery_schedule": "daily",
                    "status": "active",
                    "notes": "",
                    "created_at": now,
                    "updated_at": now,
                },
                {
                    "_id": self.customer_b_id,
                    "supplier_id": self.supplier_id,
                    "name": "Priya Verma",
                    "mobile": "9123456789",
                    "milk_type": "Buffalo",
                    "default_quantity": 1.0,
                    "individual_milk_price": 80.0,
                    "delivery_schedule": "morning",
                    "status": "active",
                    "notes": "",
                    "created_at": now,
                    "updated_at": now,
                },
            ]),
            "deliveries": FakeCollection([
                {
                    "_id": ObjectId(),
                    "supplier_id": self.supplier_id,
                    "customer_id": self.customer_a_id,
                    "customer_name": "Amit Sharma",
                    "milk_type": "Cow",
                    "delivery_date": old_dt,
                    "delivery_slot": "daily",
                    "quantity": 5.0,
                    "unit_price": 60.0,
                    "amount": 300.0,
                },
                {
                    "_id": ObjectId(),
                    "supplier_id": self.supplier_id,
                    "customer_id": self.customer_b_id,
                    "customer_name": "Priya Verma",
                    "milk_type": "Buffalo",
                    "delivery_date": old_dt,
                    "delivery_slot": "daily",
                    "quantity": 2.0,
                    "unit_price": 80.0,
                    "amount": 160.0,
                },
            ]),
            "payments": FakeCollection([]),
            "monthly_bills": FakeCollection([]),
        })

        self._orig_getters = (
            billing_controller.get_database,
            customer_controller.get_database,
            delivery_controller.get_database,
            payment_controller.get_database,
        )
        billing_controller.get_database = lambda: self.fake_db
        customer_controller.get_database = lambda: self.fake_db
        delivery_controller.get_database = lambda: self.fake_db
        payment_controller.get_database = lambda: self.fake_db
        report_controller.get_database = lambda: self.fake_db
        self._orig_gather = asyncio.gather

        async def _seq_gather(*coros):
            return [await c for c in coros]

        asyncio.gather = _seq_gather

    def tearDown(self):
        asyncio.gather = self._orig_gather
        (
            billing_controller.get_database,
            customer_controller.get_database,
            delivery_controller.get_database,
            payment_controller.get_database,
        ) = self._orig_getters

    def test_customer_balances_persist_after_90_day_delivery_purge(self):
        # 1. Initial load backfills customer documents and returns totals
        res = run_coro(billing_controller.list_billing(search="", supplier=self.supplier))
        data = res["data"]
        self.assertEqual(data["total_billed_paise"], 46000)
        self.assertEqual(data["total_due_paise"], 46000)

        # Verify fields stored directly in customers collection as clean rupees (no *_paise)
        amit_doc = run_coro(self.fake_db["customers"].find_one({"_id": self.customer_a_id}))
        self.assertEqual(amit_doc["total_billed"], 300.0)
        self.assertEqual(amit_doc["total_paid"], 0.0)
        self.assertEqual(amit_doc["due_amount"], 300.0)
        self.assertNotIn("due_paise", amit_doc)
        self.assertNotIn("total_billed_paise", amit_doc)

        # 2. Search works
        search_data = run_coro(billing_controller.list_billing(search="priya", supplier=self.supplier))["data"]
        self.assertEqual(len(search_data["customers"]), 1)
        self.assertEqual(search_data["customers"][0]["name"], "Priya Verma")

        # 3. Partial settlement updates customer collection directly
        settle_res = run_coro(billing_controller.settle_bill(
            SettleBillRequest(
                customer_id=str(self.customer_a_id),
                amount=125.0,
                payment_method="upi",
                transaction_reference="Bill settlement",
            ),
            supplier=self.supplier,
        ))
        payment_id = settle_res["data"]["payment"]["id"]
        self.assertEqual(settle_res["data"]["customer"]["due_amount"], 175.0)

        amit_doc = run_coro(self.fake_db["customers"].find_one({"_id": self.customer_a_id}))
        self.assertEqual(amit_doc["total_paid"], 125.0)
        self.assertEqual(amit_doc["due_amount"], 175.0)

        # 5. Simulate deleting deliveries older than 90 days!
        cutoff = datetime.combine((datetime.now() - timedelta(days=90)).date(), datetime.min.time())
        run_coro(self.fake_db["deliveries"].delete_many({"delivery_date": {"$lt": cutoff}}))
        self.assertEqual(len(self.fake_db["deliveries"].docs), 0)

        # Global amounts MUST still be preserved everywhere despite deliveries being purged
        after_purge_billing = run_coro(billing_controller.list_billing(search="", supplier=self.supplier))["data"]
        self.assertEqual(after_purge_billing["total_billed_paise"], 46000)
        self.assertEqual(after_purge_billing["total_paid_paise"], 12500)
        self.assertEqual(after_purge_billing["total_due_paise"], 33500)

        dash_data = run_coro(delivery_controller.dashboard_summary(search="", supplier=self.supplier))["data"]
        self.assertEqual(dash_data["outstanding"], 335.0)
        amit_row = next(row for row in dash_data["customers"] if row["id"] == str(self.customer_a_id))
        self.assertEqual(amit_row["outstanding_amount"], 175.0)

        payments_data = run_coro(payment_controller.list_payments(customer_id=None, search="", date=None, supplier=self.supplier))["data"]
        self.assertEqual(payments_data["total_outstanding_paise"], 33500)
        self.assertEqual(len(payments_data["payments"]), 1)

        today_str = datetime.now().date().isoformat()
        today_payments = run_coro(payment_controller.list_payments(customer_id=None, search="", date=today_str, supplier=self.supplier))["data"]
        self.assertEqual(len(today_payments["payments"]), 1)

        old_payments = run_coro(payment_controller.list_payments(customer_id=None, search="", date="2020-01-01", supplier=self.supplier))["data"]
        self.assertEqual(len(old_payments["payments"]), 0)

        # 6. Distribute today (+2L * 60 = +120) and adjust (+1L = +60 delta, not +180)
        run_coro(delivery_controller.distribute(DistributeRequest(customer_id=str(self.customer_a_id)), supplier=self.supplier))
        amit_doc = run_coro(self.fake_db["customers"].find_one({"_id": self.customer_a_id}))
        self.assertEqual(amit_doc["total_billed"], 420.0)  # 300 + 120
        self.assertEqual(amit_doc["due_amount"], 295.0)    # 420 - 125

        run_coro(delivery_controller.adjust_quantity(AdjustQuantityRequest(customer_id=str(self.customer_a_id), quantity=3.0), supplier=self.supplier))
        amit_doc = run_coro(self.fake_db["customers"].find_one({"_id": self.customer_a_id}))
        self.assertEqual(amit_doc["total_billed"], 480.0)  # 300 + 180
        self.assertEqual(amit_doc["due_amount"], 355.0)    # 480 - 125

        # 7. Deleting payment reverts paid & restores due on customer collection
        run_coro(payment_controller.delete_payment(payment_id, supplier=self.supplier))
        amit_doc = run_coro(self.fake_db["customers"].find_one({"_id": self.customer_a_id}))
        self.assertEqual(amit_doc["total_paid"], 0.0)
        self.assertEqual(amit_doc["due_amount"], 480.0)

        detail_data = run_coro(customer_controller.get_customer(str(self.customer_a_id), supplier=self.supplier))["data"]
        self.assertEqual(detail_data["billing"]["billed_amount"], 480.0)
        self.assertEqual(detail_data["billing"]["due_amount"], 480.0)
        self.assertIn("created_at", detail_data["customer"])

        # 8. Undo today's distribution deletes today's delivery and subtracts billed/due amount
        undo_res = run_coro(delivery_controller.undo_today_delivery(str(self.customer_a_id), supplier=self.supplier))
        self.assertEqual(undo_res["data"]["amount"], 180.0)
        amit_doc = run_coro(self.fake_db["customers"].find_one({"_id": self.customer_a_id}))
        self.assertEqual(amit_doc["total_billed"], 300.0)
        self.assertEqual(amit_doc["due_amount"], 300.0)

        with self.assertRaises(ApiException) as undo_err:
            run_coro(delivery_controller.undo_today_delivery(str(self.customer_a_id), supplier=self.supplier))
        self.assertEqual(undo_err.exception.status_code, 404)

    def test_legacy_paise_fields_migrate_to_rupees(self):
        legacy_id = ObjectId()
        now = datetime.now(timezone.utc)
        self.fake_db["customers"].docs.append({
            "_id": legacy_id,
            "supplier_id": self.supplier_id,
            "name": "Chotu",
            "mobile": "1234567890",
            "milk_type": "Cow",
            "default_quantity": 1.5,
            "individual_milk_price": 50.0,
            "delivery_schedule": "daily",
            "status": "active",
            "total_billed_paise": 15000,
            "total_paid_paise": 0,
            "due_paise": 15000,
            "last_payment_date": None,
            "created_at": now,
            "updated_at": now,
        })
        res = run_coro(billing_controller.list_billing(search="Chotu", supplier=self.supplier))["data"]
        chotu_row = res["customers"][0]
        self.assertEqual(chotu_row["billed_amount"], 150.0)
        self.assertEqual(chotu_row["due_amount"], 150.0)
        chotu_doc = run_coro(self.fake_db["customers"].find_one({"_id": legacy_id}))
        self.assertEqual(chotu_doc["total_billed"], 150.0)
        self.assertEqual(chotu_doc["due_amount"], 150.0)
        self.assertNotIn("due_paise", chotu_doc)

    def test_customer_opening_balance_reflects_everywhere(self):
        created = run_coro(customer_controller.create_customer(
            CustomerRequest(
                name="Suresh",
                mobile_number="9988776655",
                milk_type="Cow",
                default_quantity=1.0,
                individual_milk_price=60.0,
                opening_balance=500.0,
            ),
            supplier=self.supplier,
        ))["data"]
        cid = created["id"]
        self.assertEqual(created["opening_balance"], 500.0)
        self.assertEqual(created["total_billed"], 500.0)
        self.assertEqual(created["due_amount"], 500.0)

        # Dashboard
        dash = run_coro(delivery_controller.dashboard_summary(search="Suresh", supplier=self.supplier))["data"]
        self.assertEqual(dash["customers"][0]["outstanding_amount"], 500.0)

        # Billing
        bill = run_coro(billing_controller.list_billing(search="Suresh", supplier=self.supplier))["data"]["customers"][0]
        self.assertEqual(bill["billed_amount"], 500.0)
        self.assertEqual(bill["due_amount"], 500.0)

        # Payments
        pay_summary = run_coro(payment_controller.list_payments(customer_id=None, search="", date=None, supplier=self.supplier))["data"]
        suresh_bal = next(b for b in pay_summary["customer_balances"] if b["customer_id"] == cid)
        self.assertEqual(suresh_bal["outstanding_paise"], 50000)

        # Reports
        rep = run_coro(report_controller.customer_45_day_report(cid, supplier=self.supplier))["data"]
        self.assertEqual(rep["opening_balance"], 500.0)
        self.assertEqual(rep["closing_balance"], 500.0)

        # Settle ₹200 of opening balance -> ₹300 due
        settled = run_coro(billing_controller.settle_bill(
            SettleBillRequest(customer_id=cid, amount=200.0, payment_method="cash"),
            supplier=self.supplier,
        ))["data"]["customer"]
        self.assertEqual(settled["due_amount"], 300.0)

    def test_advance_payment_and_consumption_on_delivery(self):
        # customer_b (Priya Verma) has 160 billed, 0 paid -> pay 250 via settle_bill => 90 advance
        settle_res = run_coro(billing_controller.settle_bill(
            SettleBillRequest(
                customer_id=str(self.customer_b_id),
                amount=250.0,
                payment_method="cash",
            ),
            supplier=self.supplier,
        ))["data"]["customer"]
        self.assertEqual(settle_res["due_amount"], 0.0)
        self.assertEqual(settle_res["advance_amount"], 90.0)

        # Billing summary & payments summary reflect advance_paise
        billing_data = run_coro(billing_controller.list_billing(search="Priya", supplier=self.supplier))["data"]
        self.assertEqual(billing_data["total_advance_paise"], 9000)
        priya_bill = billing_data["customers"][0]
        self.assertEqual(priya_bill["due_paise"], 0)
        self.assertEqual(priya_bill["advance_paise"], 9000)

        pay_data = run_coro(payment_controller.list_payments(customer_id=None, search="", date=None, supplier=self.supplier))["data"]
        self.assertEqual(pay_data["total_advance_paise"], 9000)

        # Distribute today (+1L * 80 = +80): consumes 80 advance, leaving 10 advance and 0 due
        run_coro(delivery_controller.distribute(DistributeRequest(customer_id=str(self.customer_b_id)), supplier=self.supplier))
        priya_doc = run_coro(self.fake_db["customers"].find_one({"_id": self.customer_b_id}))
        self.assertEqual(priya_doc["advance_amount"], 10.0)
        self.assertEqual(priya_doc["due_amount"], 0.0)

        # Adjust quantity to 2L (+1L * 80 = +80): consumes remaining 10 advance, leaving 70 due
        run_coro(delivery_controller.adjust_quantity(AdjustQuantityRequest(customer_id=str(self.customer_b_id), quantity=2.0), supplier=self.supplier))
        priya_doc = run_coro(self.fake_db["customers"].find_one({"_id": self.customer_b_id}))
        self.assertEqual(priya_doc["advance_amount"], 0.0)
        self.assertEqual(priya_doc["due_amount"], 70.0)


if __name__ == "__main__":
    unittest.main()
