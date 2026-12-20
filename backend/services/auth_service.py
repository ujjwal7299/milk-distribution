import bcrypt
from config.database import get_database
from exceptions.api_exception import ApiException
from helpers.jwt_helper import create_access_token
from repositories.supplier_repository import SupplierRepository


class AuthService:
    def __init__(self):
        self.repository = SupplierRepository(get_database())

    async def register(self, data: dict) -> tuple[dict, str]:
        if await self.repository.find_by_email(data["email"]):
            raise ApiException(409, "An account with this email already exists", {"email": "Email is already registered"})
        if await self.repository.find_by_mobile(data["mobile"]):
            raise ApiException(409, "An account with this mobile number already exists", {"mobile_number": "Mobile number is already registered"})

        password = data.pop("password")
        supplier = await self.repository.create({**data, "password_hash": bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()})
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
