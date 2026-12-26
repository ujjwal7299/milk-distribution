import re
from datetime import datetime, timezone
from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument


class SupplierRepository:
    def __init__(self, database: AsyncIOMotorDatabase):
        self.suppliers = database["suppliers"]
        self.email_verifications = database["email_verifications"]

    async def ensure_indexes(self) -> None:
        await self.suppliers.create_index("email", unique=True, name="unique_supplier_email")
        await self.suppliers.create_index("mobile", unique=True, name="unique_supplier_mobile")
        await self.email_verifications.create_index("email", unique=True, name="unique_verification_email")
        await self.email_verifications.create_index(
            "expires_at",
            expireAfterSeconds=0,
            name="email_verification_ttl",
        )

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

    async def find_email_verification(self, email: str) -> dict | None:
        return await self.email_verifications.find_one({"email": email.lower()})

    async def upsert_email_verification(
        self,
        email: str,
        otp_hash: str,
        expires_at: datetime,
        requested_at: datetime,
    ) -> None:
        await self.email_verifications.update_one(
            {"email": email.lower()},
            {
                "$set": {
                    "email": email.lower(),
                    "otp_hash": otp_hash,
                    "expires_at": expires_at,
                    "requested_at": requested_at,
                    "attempts": 0,
                }
            },
            upsert=True,
        )

    async def increment_email_verification_attempts(self, email: str) -> None:
        await self.email_verifications.update_one(
            {"email": email.lower()},
            {"$inc": {"attempts": 1}},
        )

    async def delete_email_verification(self, email: str) -> None:
        await self.email_verifications.delete_one({"email": email.lower()})

    async def list_suppliers(self, search: str = "") -> list[dict]:
        query: dict = {}
        if search.strip():
            pattern = re.escape(search.strip())
            query["$or"] = [
                {"full_name": {"$regex": pattern, "$options": "i"}},
                {"business_name": {"$regex": pattern, "$options": "i"}},
                {"mobile": {"$regex": pattern, "$options": "i"}},
                {"email": {"$regex": pattern, "$options": "i"}},
            ]
        return await self.suppliers.find(query).sort("created_at", -1).to_list(length=500)

    async def set_subscription(
        self,
        supplier_id: ObjectId,
        status: str,
        expires_at: datetime | None,
    ) -> dict | None:
        return await self.suppliers.find_one_and_update(
            {"_id": supplier_id},
            {
                "$set": {
                    "subscription_status": status,
                    "subscription_expires_at": expires_at,
                    "updated_at": datetime.now(timezone.utc),
                }
            },
            return_document=ReturnDocument.AFTER,
        )

    async def mark_expiry_reminded(self, supplier_id: ObjectId, field: str, marker: str) -> None:
        await self.suppliers.update_one(
            {"_id": supplier_id},
            {"$set": {field: marker}},
        )

    async def set_account_status(self, supplier_id: ObjectId, account_status: str) -> dict | None:
        return await self.suppliers.find_one_and_update(
            {"_id": supplier_id},
            {
                "$set": {
                    "account_status": account_status,
                    "updated_at": datetime.now(timezone.utc),
                },
                "$inc": {"token_version": 1},
            },
            return_document=ReturnDocument.AFTER,
        )
