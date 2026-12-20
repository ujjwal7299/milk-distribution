import asyncio
from datetime import datetime, timezone
from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import UpdateOne


CUSTOMER_SETTINGS_PROJECTION = {
    "name": 1,
    "milk_type": 1,
    "status": 1,
    "individual_milk_price": 1,
}


class SettingsRepository:
    def __init__(self, database: AsyncIOMotorDatabase):
        self.database = database
        self.customers = database["customers"]
        self.supplier_settings = database["supplier_settings"]

    async def get_settings(self, supplier_id: ObjectId) -> dict:
        customers_task = (
            self.customers.find({"supplier_id": supplier_id}, CUSTOMER_SETTINGS_PROJECTION)
            .sort("name", 1)
            .to_list(length=5000)
        )
        settings_task = self.supplier_settings.find_one({"supplier_id": supplier_id})
        customers, settings_doc = await asyncio.gather(customers_task, settings_task)
        milk_types = sorted({
            str(c.get("milk_type") or "").strip()
            for c in customers
            if str(c.get("milk_type") or "").strip()
        })
        history = []
        if settings_doc and isinstance(settings_doc.get("price_hikes"), list):
            for entry in settings_doc["price_hikes"][:10]:
                applied_at = entry.get("applied_at")
                history.append({
                    "amount": float(entry.get("amount") or 0),
                    "status": entry.get("status", "all"),
                    "milk_type": entry.get("milk_type", ""),
                    "updated_count": int(entry.get("updated_count") or 0),
                    "applied_at": applied_at.isoformat() if hasattr(applied_at, "isoformat") else str(applied_at or ""),
                })

        return {
            "total_customers": len(customers),
            "active_customers": sum(1 for c in customers if c.get("status") == "active"),
            "milk_types": milk_types,
            "customer_previews": [
                {
                    "id": str(c["_id"]),
                    "name": c.get("name", ""),
                    "milk_type": c.get("milk_type", ""),
                    "status": c.get("status", "active"),
                    "individual_milk_price": round(float(c.get("individual_milk_price") or 0), 2),
                }
                for c in customers
            ],
            "price_hikes": history,
        }

    async def apply_price_hike(
        self,
        supplier_id: ObjectId,
        amount: float,
        status: str = "all",
        milk_type: str = "",
    ) -> dict:
        query: dict = {"supplier_id": supplier_id}
        if status == "active":
            query["status"] = "active"
        if milk_type:
            query["milk_type"] = milk_type

        customers = await self.customers.find(query).to_list(length=5000)
        now = datetime.now(timezone.utc)
        hike_amount = round(float(amount), 2)

        operations = []
        for customer in customers:
            current_price = float(customer.get("individual_milk_price") or 0)
            new_price = round(current_price + hike_amount, 2)
            operations.append(
                UpdateOne(
                    {"_id": customer["_id"], "supplier_id": supplier_id},
                    {"$set": {"individual_milk_price": new_price, "updated_at": now}},
                )
            )

        if operations:
            await self.customers.bulk_write(operations)

        history_entry = {
            "amount": hike_amount,
            "status": status,
            "milk_type": milk_type,
            "updated_count": len(customers),
            "applied_at": now,
        }
        existing = await self.supplier_settings.find_one({"supplier_id": supplier_id})
        existing_hikes = list(existing.get("price_hikes", [])) if existing else []
        updated_hikes = [history_entry, *existing_hikes][:20]

        await self.supplier_settings.update_one(
            {"supplier_id": supplier_id},
            {
                "$set": {
                    "supplier_id": supplier_id,
                    "price_hikes": updated_hikes,
                    "updated_at": now,
                },
                "$setOnInsert": {"created_at": now},
            },
            upsert=True,
        )

        overview = await self.get_settings(supplier_id)
        return {
            "updated_count": len(customers),
            "amount": hike_amount,
            **overview,
        }
