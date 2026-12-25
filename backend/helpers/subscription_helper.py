from datetime import datetime, timezone
import math
from urllib.parse import quote
from config.settings import get_settings


def is_admin_supplier(supplier: dict | None) -> bool:
    if not supplier:
        return False
    settings = get_settings()
    email = str(supplier.get("email") or "").lower().strip()
    admin_email = str(settings.admin_email or "").lower().strip()
    return bool(supplier.get("is_admin")) or (bool(admin_email) and email == admin_email)


def parse_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def is_subscription_active(supplier: dict | None) -> bool:
    if not supplier:
        return False
    if is_admin_supplier(supplier):
        return True
    if supplier.get("subscription_status") not in ("active", "trial"):
        return False
    expires_at = parse_utc(supplier.get("subscription_expires_at"))
    if expires_at is None:
        return False
    return expires_at > datetime.now(timezone.utc)


def effective_subscription_status(supplier: dict) -> str:
    if is_admin_supplier(supplier):
        return "admin"
    if is_subscription_active(supplier):
        return "trial" if supplier.get("subscription_status") == "trial" else "active"
    if supplier.get("subscription_expires_at") is not None:
        return "expired"
    return str(supplier.get("subscription_status") or "pending")


def remaining_subscription_days(supplier: dict | None) -> int:
    if not supplier or is_admin_supplier(supplier):
        return 0
    expires_at = parse_utc(supplier.get("subscription_expires_at"))
    if expires_at is None:
        return 0
    seconds = (expires_at - datetime.now(timezone.utc)).total_seconds()
    if seconds <= 0:
        return 0
    return max(1, math.ceil(seconds / 86400))


def build_upi_uri(upi_id: str, payee_name: str, amount: int, note: str) -> str:
    if not upi_id.strip():
        return ""
    return (
        f"upi://pay?pa={quote(upi_id.strip())}"
        f"&pn={quote(payee_name.strip() or 'PureDairy')}"
        f"&am={int(amount)}"
        f"&cu=INR"
        f"&tn={quote(note.strip())}"
    )
