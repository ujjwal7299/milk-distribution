from fastapi import Cookie, Header
import jwt
from config.database import get_database
from exceptions.api_exception import ApiException
from helpers.jwt_helper import decode_access_token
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
    return supplier
