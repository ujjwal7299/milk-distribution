import asyncio
import re
from datetime import datetime, timezone
from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase


class CustomerRepository:
    def __init__(self, database: AsyncIOMotorDatabase):
        self.database = database
        self.customers = database["customers"]

    async def list(self, supplier_id: ObjectId, search: str = "", status: str = "") -> list[dict]:
        query = {"supplier_id": supplier_id}
        if status:
            query["status"] = status
        if search:
            pattern = re.escape(search)
            query["$or"] = [
                {"name": {"$regex": pattern, "$options": "i"}},
                {"mobile": {"$regex": pattern, "$options": "i"}},
            ]
        return await self.customers.find(query).sort("name", 1).to_list(length=500)

    async def create(self, supplier_id: ObjectId, data: dict) -> dict:
        now = datetime.now(timezone.utc)
        document = {
            **data,
            "supplier_id": supplier_id,
            "total_billed": 0.0,
            "total_paid": 0.0,
            "due_amount": 0.0,
            "last_payment_date": None,
            "created_at": now,
            "updated_at": now,
        }
        result = await self.customers.insert_one(document)
        document["_id"] = result.inserted_id
        return document

    async def find(self, supplier_id: ObjectId, customer_id: str) -> dict | None:
        try:
            return await self.customers.find_one({"supplier_id": supplier_id, "_id": ObjectId(customer_id)})
        except Exception:
            return None

    async def update(self, supplier_id: ObjectId, customer_id: str, data: dict) -> dict | None:
        try:
            customer_object_id = ObjectId(customer_id)
        except Exception:
            return None
        data["updated_at"] = datetime.now(timezone.utc)
        result = await self.customers.find_one_and_update(
            {"supplier_id": supplier_id, "_id": customer_object_id},
            {"$set": data},
            return_document=True,
        )
        return result

    async def delete(self, supplier_id: ObjectId, customer_id: str) -> bool:
        try:
            result = await self.customers.delete_one({"supplier_id": supplier_id, "_id": ObjectId(customer_id)})
            return result.deleted_count == 1
        except Exception:
            return False

    async def detail_history(self, supplier_id: ObjectId, customer_id: ObjectId) -> dict:
        deliveries_task = (
            self.database["deliveries"]
            .find(
                {"supplier_id": supplier_id, "customer_id": customer_id},
                {"supplier_id": 1, "customer_id": 1, "delivery_date": 1, "quantity": 1, "milk_type": 1, "amount": 1},
            )
            .sort("delivery_date", -1)
            .to_list(length=200)
        )
        payments_task = (
            self.database["payments"]
            .find(
                {"supplier_id": supplier_id, "customer_id": customer_id},
                {"supplier_id": 1, "customer_id": 1, "amount": 1, "amount_paise": 1, "payment_date": 1, "payment_method": 1, "transaction_reference": 1},
            )
            .sort("payment_date", -1)
            .to_list(length=200)
        )
        bills_task = (
            self.database["monthly_bills"]
            .find({"supplier_id": supplier_id, "customer_id": customer_id})
            .sort("billing_period", -1)
            .to_list(length=100)
        )
        deliveries, payments, bills = await asyncio.gather(deliveries_task, payments_task, bills_task)
        return {"deliveries": deliveries, "payments": payments, "bills": bills}
