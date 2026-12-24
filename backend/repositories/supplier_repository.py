from datetime import datetime, timezone
from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument


class SupplierRepository:
    def __init__(self, database: AsyncIOMotorDatabase):
        self.suppliers = database["suppliers"]

    async def ensure_indexes(self) -> None:
        await self.suppliers.create_index("email", unique=True, name="unique_supplier_email")
        await self.suppliers.create_index("mobile", unique=True, name="unique_supplier_mobile")

    async def find_by_email(self, email: str) -> dict | None:
        return await self.suppliers.find_one({"email": email.lower()})

    async def find_by_mobile(self, mobile: str) -> dict | None:
        return await self.suppliers.find_one({"mobile": mobile})

    async def find_by_id(self, supplier_id: str) -> dict | None:
        try:
            return await self.suppliers.find_one({"_id": ObjectId(supplier_id)})
        except Exception:
            return None

    async def create(self, supplier: dict) -> dict:
        now = datetime.now(timezone.utc)
        document = {
            **supplier,
            "email": supplier["email"].lower(),
            "account_status": "active",
            "token_version": 1,
            "created_at": now,
            "updated_at": now,
        }
        result = await self.suppliers.insert_one(document)
        document["_id"] = result.inserted_id
        return document

    async def revoke_tokens(self, supplier_id: ObjectId) -> None:
        await self.suppliers.update_one(
            {"_id": supplier_id},
            {"$inc": {"token_version": 1}, "$set": {"updated_at": datetime.now(timezone.utc)}},
        )

    async def update_profile(self, supplier_id: ObjectId, data: dict) -> dict | None:
        payload = {
            "full_name": data["full_name"],
            "business_name": data.get("business_name", ""),
            "mobile": data["mobile"],
            "email": data["email"].lower(),
            "address": data.get("address", ""),
            "city": data.get("city", ""),
            "state": data.get("state", ""),
            "updated_at": datetime.now(timezone.utc),
        }
        return await self.suppliers.find_one_and_update(
            {"_id": supplier_id},
            {"$set": payload},
            return_document=ReturnDocument.AFTER,
        )

    async def set_reset_otp(
        self,
        supplier_id: ObjectId,
        otp_hash: str,
        expires_at: datetime,
        requested_at: datetime,
    ) -> None:
        await self.suppliers.update_one(
            {"_id": supplier_id},
            {
                "$set": {
                    "reset_otp_hash": otp_hash,
                    "reset_otp_expires_at": expires_at,
                    "reset_otp_requested_at": requested_at,
                    "reset_otp_attempts": 0,
                    "updated_at": datetime.now(timezone.utc),
                }
            },
        )

    async def increment_reset_attempts(self, supplier_id: ObjectId) -> None:
        await self.suppliers.update_one(
            {"_id": supplier_id},
            {"$inc": {"reset_otp_attempts": 1}},
        )

    async def reset_password(self, supplier_id: ObjectId, password_hash: str) -> None:
        await self.suppliers.update_one(
            {"_id": supplier_id},
            {
                "$set": {
                    "password_hash": password_hash,
                    "updated_at": datetime.now(timezone.utc),
                },
                "$unset": {
                    "reset_otp_hash": "",
                    "reset_otp_expires_at": "",
                    "reset_otp_requested_at": "",
                    "reset_otp_attempts": "",
                },
                "$inc": {"token_version": 1},
            },
        )
