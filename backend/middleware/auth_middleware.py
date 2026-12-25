from fastapi import Cookie, Depends, Header
import jwt
from config.database import get_database
from exceptions.api_exception import ApiException
from helpers.jwt_helper import decode_access_token
from helpers.subscription_helper import is_admin_supplier, is_subscription_active
from repositories.supplier_repository import SupplierRepository


async def get_authenticated_supplier(
    authorization: str | None = Header(default=None),
    auth_token: str | None = Cookie(default=None),
) -> dict:
    token = auth_token
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()

    if not token:
        raise ApiException(401, "Authentication required")

    try:
        payload = decode_access_token(token)
        supplier = await SupplierRepository(get_database()).find_by_id(payload["sub"])
    except jwt.PyJWTError:
        raise ApiException(401, "Invalid or expired authentication token")

    if supplier is None:
        raise ApiException(403, "Account is inactive or unavailable")
    if supplier.get("account_status", "inactive") != "active":
        raise ApiException(403, "Account is inactive or unavailable")
    if int(payload.get("tv", 0)) != int(supplier.get("token_version", 1)):
        raise ApiException(401, "Session has been revoked")
    if not is_admin_supplier(supplier) and not is_subscription_active(supplier):
        raise ApiException(
            403,
            "Your subscription is inactive or expired. Please recharge to continue.",
            {"code": "SUBSCRIPTION_REQUIRED", "email": supplier.get("email", "")},
        )
    return supplier


async def get_authenticated_admin(
    supplier: dict = Depends(get_authenticated_supplier),
) -> dict:
    if not is_admin_supplier(supplier):
        raise ApiException(403, "Admin access required")
    return supplier
