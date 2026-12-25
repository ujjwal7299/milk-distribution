import re
from datetime import datetime, timezone
from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument


class RechargeRepository:
    def __init__(self, database: AsyncIOMotorDatabase):
        self.recharges = database["recharge_requests"]

    async def ensure_indexes(self) -> None:
        await self.recharges.create_index("supplier_id", unique=True, name="one_recharge_doc_per_supplier")
        await self.recharges.create_index("utr_number", unique=True, name="unique_recharge_utr")
        await self.recharges.create_index([("status", 1), ("created_at", -1)], name="recharge_status_date")

    async def find_by_utr(self, utr_number: str) -> dict | None:
        return await self.recharges.find_one({"utr_number": utr_number.strip().upper()})

    async def find_by_id(self, request_id: str) -> dict | None:
        try:
            return await self.recharges.find_one({"_id": ObjectId(request_id)})
        except Exception:
            return None

    async def find_latest_for_supplier(self, supplier_id: ObjectId) -> dict | None:
        return await self.recharges.find_one({"supplier_id": supplier_id})

    async def create_request(self, data: dict) -> dict:
        now = datetime.now(timezone.utc)
        payload = {
            **data,
            "utr_number": str(data["utr_number"]).strip().upper(),
            "status": "pending",
            "admin_note": "",
            "reviewed_by": None,
            "reviewed_at": None,
            "created_at": now,
            "updated_at": now,
        }
        return await self.recharges.find_one_and_update(
            {"supplier_id": data["supplier_id"]},
            {"$set": payload},
            upsert=True,
            return_document=ReturnDocument.AFTER,
        )

    async def list_requests(self, status: str | None = None, search: str = "") -> list[dict]:
        query: dict = {}
        if status and status != "all":
            query["status"] = status
        if search.strip():
            pattern = re.escape(search.strip())
            query["$or"] = [
                {"supplier_name": {"$regex": pattern, "$options": "i"}},
                {"mobile": {"$regex": pattern, "$options": "i"}},
                {"email": {"$regex": pattern, "$options": "i"}},
                {"utr_number": {"$regex": pattern, "$options": "i"}},
            ]
        return await self.recharges.find(query).sort("created_at", -1).to_list(length=200)

    async def update_status(
        self,
        request_id: ObjectId,
        status: str,
        reviewed_by: str,
        admin_note: str = "",
    ) -> dict | None:
        now = datetime.now(timezone.utc)
        return await self.recharges.find_one_and_update(
            {"_id": request_id, "status": "pending"},
            {
                "$set": {
                    "status": status,
                    "admin_note": admin_note.strip(),
                    "reviewed_by": reviewed_by,
                    "reviewed_at": now,
                    "updated_at": now,
                }
            },
            return_document=ReturnDocument.AFTER,
        )
