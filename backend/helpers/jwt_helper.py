from datetime import datetime, timedelta, timezone
import jwt
from config.settings import get_settings


def create_access_token(supplier_id: str, token_version: int) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "iss": settings.app_url,
        "iat": now,
        "exp": now + timedelta(seconds=settings.jwt_ttl),
        "sub": supplier_id,
        "tv": token_version,
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


def decode_access_token(token: str) -> dict:
    settings = get_settings()
    return jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
