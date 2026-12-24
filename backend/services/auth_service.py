import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

import bcrypt
from config.database import get_database
from config.settings import get_settings
from exceptions.api_exception import ApiException
from helpers.email_helper import send_password_reset_email, send_registration_otp_email
from helpers.jwt_helper import create_access_token
from repositories.supplier_repository import SupplierRepository


class AuthService:
    def __init__(self):
        self.repository = SupplierRepository(get_database())

    async def request_registration_otp(self, email: str, mobile: str, full_name: str = "") -> None:
        normalized_email = email.lower().strip()
        if await self.repository.find_by_email(normalized_email):
            raise ApiException(409, "An account with this email already exists", {"email": "Email is already registered"})
        if await self.repository.find_by_mobile(mobile):
            raise ApiException(409, "An account with this mobile number already exists", {"mobile_number": "Mobile number is already registered"})

        settings = get_settings()
        now = datetime.now(timezone.utc)
        existing = await self.repository.find_email_verification(normalized_email)
        if existing is not None:
            last_requested = existing.get("requested_at")
            if last_requested is not None:
                if last_requested.tzinfo is None:
                    last_requested = last_requested.replace(tzinfo=timezone.utc)
                if (now - last_requested).total_seconds() < settings.password_reset_cooldown_seconds:
                    raise ApiException(429, "Please wait a minute before requesting another verification code")

        otp = f"{secrets.randbelow(1_000_000):06d}"
        otp_hash = self._hash_otp(normalized_email, otp)
        expires_at = now + timedelta(seconds=settings.password_reset_ttl_seconds)
        ttl_minutes = max(1, settings.password_reset_ttl_seconds // 60)

        await send_registration_otp_email(
            to_email=normalized_email,
            to_name=full_name,
            otp=otp,
            ttl_minutes=ttl_minutes,
        )
        await self.repository.upsert_email_verification(normalized_email, otp_hash, expires_at, now)

    async def register(self, data: dict) -> tuple[dict, str]:
        normalized_email = data["email"].lower().strip()
        if await self.repository.find_by_email(normalized_email):
            raise ApiException(409, "An account with this email already exists", {"email": "Email is already registered"})
        if await self.repository.find_by_mobile(data["mobile"]):
            raise ApiException(409, "An account with this mobile number already exists", {"mobile_number": "Mobile number is already registered"})

        otp = str(data.pop("otp", "")).strip()
        verification = await self.repository.find_email_verification(normalized_email)
        if (
            verification is None
            or not verification.get("otp_hash")
            or not verification.get("expires_at")
            or int(verification.get("attempts") or 0) >= 5
        ):
            raise ApiException(422, "Invalid or expired verification code")

        expires_at = verification["expires_at"]
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if datetime.now(timezone.utc) > expires_at:
            raise ApiException(422, "Verification code has expired. Please request a new one")

        candidate_hash = self._hash_otp(normalized_email, otp)
        if not hmac.compare_digest(candidate_hash, verification["otp_hash"]):
            await self.repository.increment_email_verification_attempts(normalized_email)
            raise ApiException(422, "Invalid or expired verification code")

        password = data.pop("password")
        supplier = await self.repository.create({
            **data,
            "email": normalized_email,
            "password_hash": bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode(),
        })
        await self.repository.delete_email_verification(normalized_email)
        token = create_access_token(str(supplier["_id"]), supplier["token_version"])
        return self.public_supplier(supplier), token

    async def login(self, email: str, password: str) -> tuple[dict, str]:
        supplier = await self.repository.find_by_email(email)
        if supplier is None or not bcrypt.checkpw(password.encode(), supplier["password_hash"].encode()):
            raise ApiException(401, "Invalid email or password")
        if supplier.get("account_status", "inactive") != "active":
            raise ApiException(403, "This account is inactive")

        token = create_access_token(str(supplier["_id"]), supplier.get("token_version", 1))
        return self.public_supplier(supplier), token

    @staticmethod
    def _hash_otp(email: str, otp: str) -> str:
        return hashlib.sha256(f"{email.lower()}:{otp}".encode("utf-8")).hexdigest()

    async def request_password_reset(self, email: str) -> None:
        normalized_email = email.lower().strip()
        supplier = await self.repository.find_by_email(normalized_email)
        if supplier is None or supplier.get("account_status", "inactive") != "active":
            return

        settings = get_settings()
        now = datetime.now(timezone.utc)
        last_requested = supplier.get("reset_otp_requested_at")
        if last_requested is not None:
            if last_requested.tzinfo is None:
                last_requested = last_requested.replace(tzinfo=timezone.utc)
            if (now - last_requested).total_seconds() < settings.password_reset_cooldown_seconds:
                raise ApiException(429, "Please wait a minute before requesting another reset code")

        otp = f"{secrets.randbelow(1_000_000):06d}"
        otp_hash = self._hash_otp(normalized_email, otp)
        expires_at = now + timedelta(seconds=settings.password_reset_ttl_seconds)

        ttl_minutes = max(1, settings.password_reset_ttl_seconds // 60)
        await send_password_reset_email(
            to_email=supplier["email"],
            to_name=supplier.get("full_name", ""),
            otp=otp,
            ttl_minutes=ttl_minutes,
        )
        await self.repository.set_reset_otp(supplier["_id"], otp_hash, expires_at, now)

    async def reset_password_with_otp(self, email: str, otp: str, new_password: str) -> None:
        normalized_email = email.lower().strip()
        supplier = await self.repository.find_by_email(normalized_email)
        if supplier is None or supplier.get("account_status", "inactive") != "active":
            raise ApiException(422, "Invalid or expired reset code")

        stored_hash = supplier.get("reset_otp_hash")
        expires_at = supplier.get("reset_otp_expires_at")
        attempts = int(supplier.get("reset_otp_attempts") or 0)
        if not stored_hash or not expires_at or attempts >= 5:
            raise ApiException(422, "Invalid or expired reset code")

        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if datetime.now(timezone.utc) > expires_at:
            raise ApiException(422, "Reset code has expired. Please request a new one")

        candidate_hash = self._hash_otp(normalized_email, otp.strip())
        if not hmac.compare_digest(candidate_hash, stored_hash):
            await self.repository.increment_reset_attempts(supplier["_id"])
            raise ApiException(422, "Invalid or expired reset code")

        password_hash = bcrypt.hashpw(new_password.encode(), bcrypt.gensalt()).decode()
        await self.repository.reset_password(supplier["_id"], password_hash)

    @staticmethod
    def public_supplier(supplier: dict) -> dict:
        return {
            "id": str(supplier["_id"]),
            "full_name": supplier["full_name"],
            "business_name": supplier.get("business_name", ""),
            "email": supplier["email"],
            "mobile_number": supplier["mobile"],
            "address": supplier.get("address", ""),
            "city": supplier.get("city", ""),
            "state": supplier.get("state", ""),
            "account_status": supplier.get("account_status", "active"),
        }
