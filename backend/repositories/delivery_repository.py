import re
from datetime import date, datetime, timezone
from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError, OperationFailure

from helpers.customer_balance_helper import apply_customer_balance_delta, ensure_customer_balances, round_rupees, to_paise
from helpers.date_helper import date_as_datetime


class DeliveryRepository:
    SLOT = "daily"

    def __init__(self, database: AsyncIOMotorDatabase):
        self.database = database
        self.deliveries = database["deliveries"]
        self.payments = database["payments"]
        self.customers = database["customers"]

    async def ensure_indexes(self) -> None:
        try:
            await self.deliveries.drop_index("prevent_duplicate_delivery")
        except OperationFailure:
            pass
        await self.deliveries.create_index(
            [("supplier_id", 1), ("customer_id", 1), ("delivery_date", 1), ("delivery_slot", 1)],
            unique=True,
            name="one_delivery_per_slot",
        )

    async def list_for_date(self, supplier_id: ObjectId, delivery_date: date) -> list[dict]:
        return await self.deliveries.find({
            "supplier_id": supplier_id,
            "delivery_date": date_as_datetime(delivery_date),
        }).sort("created_at", -1).to_list(length=1000)

    async def find_today(self, supplier_id: ObjectId, customer_id: ObjectId, delivery_date: date) -> dict | None:
        return await self.deliveries.find_one({
            "supplier_id": supplier_id,
            "customer_id": customer_id,
            "delivery_date": date_as_datetime(delivery_date),
            "delivery_slot": self.SLOT,
        })

    async def upsert_delivery(
        self,
        supplier_id: ObjectId,
        customer: dict,
        delivery_date: date,
        quantity: float,
        source: str,
    ) -> dict:
        now = datetime.now(timezone.utc)
        unit_price = round(float(customer.get("individual_milk_price") or 0), 2)
        quantity = round(float(quantity), 3)
        amount = round(quantity * unit_price, 2)
        delivery_dt = date_as_datetime(delivery_date)
        payload = {
            "supplier_id": supplier_id,
            "customer_id": customer["_id"],
            "customer_name": customer.get("name", ""),
            "milk_type": customer.get("milk_type", "Cow"),
            "delivery_date": delivery_dt,
            "delivery_slot": self.SLOT,
            "quantity": quantity,
            "unit_price": unit_price,
            "amount": amount,
            "source": source,
            "updated_at": now,
        }
        try:
            if source == "distributed":
                record = await self.deliveries.find_one_and_update(
                    {
                        "supplier_id": supplier_id,
                        "customer_id": customer["_id"],
                        "delivery_date": delivery_dt,
                        "delivery_slot": self.SLOT,
                    },
                    {"$set": payload, "$setOnInsert": {"created_at": now}},
                    upsert=True,
                    return_document=ReturnDocument.AFTER,
                )
                if not record:
                    raise RuntimeError("Unable to save delivery")
                delta_amount = round_rupees(amount)
            else:
                previous = await self.deliveries.find_one_and_update(
                    {
                        "supplier_id": supplier_id,
                        "customer_id": customer["_id"],
                        "delivery_date": delivery_dt,
                        "delivery_slot": self.SLOT,
                    },
                    {"$set": payload, "$setOnInsert": {"created_at": now}},
                    upsert=True,
                    return_document=ReturnDocument.BEFORE,
                )
                record = {**previous, **payload} if previous else await self.find_today(supplier_id, customer["_id"], delivery_date)
                if not record:
                    raise RuntimeError("Unable to save delivery")
                old_amount = round_rupees(previous.get("amount")) if previous else 0.0
                delta_amount = round_rupees(amount - old_amount)
            await apply_customer_balance_delta(
                self.database,
                supplier_id,
                customer["_id"],
                billed_delta=delta_amount,
                customer=customer,
            )
            return record
        except DuplicateKeyError:
            existing = await self.find_today(supplier_id, customer["_id"], delivery_date)
            if not existing:
                raise
            return existing

    async def undo_delivery(
        self,
        supplier_id: ObjectId,
        customer_id: ObjectId,
        delivery_date: date,
    ) -> dict | None:
        deleted = await self.deliveries.find_one_and_delete({
            "supplier_id": supplier_id,
            "customer_id": customer_id,
            "delivery_date": date_as_datetime(delivery_date),
            "delivery_slot": self.SLOT,
        })
        if not deleted:
            return None
        removed_amount = round_rupees(deleted.get("amount"))
        if removed_amount:
            await apply_customer_balance_delta(
                self.database,
                supplier_id,
                customer_id,
                billed_delta=-removed_amount,
            )
        return deleted

    async def dashboard_rows(self, supplier_id: ObjectId, search: str, today: date) -> tuple[list[dict], dict]:
        query: dict = {"supplier_id": supplier_id}
        if search:
            pattern = re.escape(search)
            query["$or"] = [
                {"name": {"$regex": pattern, "$options": "i"}},
                {"mobile": {"$regex": pattern, "$options": "i"}},
            ]
        projection = {
            "supplier_id": 1,
            "name": 1,
            "mobile": 1,
            "milk_type": 1,
            "default_quantity": 1,
            "individual_milk_price": 1,
            "delivery_schedule": 1,
            "status": 1,
            "total_billed": 1,
            "total_paid": 1,
            "due_amount": 1,
            "advance_amount": 1,
            "last_payment_date": 1,
            "total_billed_paise": 1,
            "total_paid_paise": 1,
            "due_paise": 1,
        }
        customers = await self.customers.find(query, projection).sort("name", 1).to_list(length=500)
        await ensure_customer_balances(self.database, supplier_id, customers)
        customer_ids = [customer["_id"] for customer in customers]
        today_dt = date_as_datetime(today)

        today_stats: dict[str, dict] = {}
        if customer_ids:
            async for row in self.deliveries.aggregate([
                {"$match": {"supplier_id": supplier_id, "customer_id": {"$in": customer_ids}, "delivery_date": today_dt}},
                {"$group": {
                    "_id": "$customer_id",
                    "today_quantity": {"$sum": "$quantity"},
                    "today_amount": {"$sum": "$amount"},
                    "today_count": {"$sum": 1},
                }},
            ]):
                today_stats[str(row["_id"])] = row

        rows = []
        today_delivery_liters = 0.0
        today_sales = 0.0
        outstanding_paise = 0
        active_count = 0

        for customer in customers:
            key = str(customer["_id"])
            stats = today_stats.get(key, {})
            total_amount = max(round_rupees(customer.get("total_billed")), 0.0)
            paid_amount = max(round_rupees(customer.get("total_paid")), 0.0)
            due_amount = max(
                round_rupees(customer["due_amount"]) if "due_amount" in customer else round_rupees(total_amount - paid_amount),
                0.0,
            )
            advance_amount = max(
                round_rupees(customer["advance_amount"]) if "advance_amount" in customer else round_rupees(paid_amount - total_amount),
                0.0,
            )
            due_paise = to_paise(due_amount)
            today_quantity = round(float(stats.get("today_quantity") or 0), 3)
            today_amount = round(float(stats.get("today_amount") or 0), 2)
            distributed_today = int(stats.get("today_count") or 0) > 0

            outstanding_paise += due_paise
            today_delivery_liters += today_quantity
            today_sales += today_amount
            if customer.get("status") == "active":
                active_count += 1
            rows.append({
                **customer,
                "today_quantity": today_quantity,
                "today_amount": today_amount,
                "distributed_today": distributed_today,
                "total_amount": total_amount,
                "paid_amount": paid_amount,
                "outstanding_amount": due_amount,
                "advance_amount": advance_amount,
            })

        summary = {
            "active_customers": active_count,
            "today_delivery_liters": round(today_delivery_liters, 3),
            "today_sales": round(today_sales, 2),
            "outstanding": outstanding_paise / 100,
        }
        return rows, summary
