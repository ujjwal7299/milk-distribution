from datetime import datetime, timezone
from fastapi import APIRouter, Query
from pymongo.errors import DuplicateKeyError

from config.database import get_database
from config.settings import get_settings
from exceptions.api_exception import ApiException
from helpers.email_helper import send_admin_utr_notification_email, send_expiry_reminder_email
from helpers.response_helper import success
from helpers.subscription_helper import (
    build_upi_uri,
    effective_subscription_status,
    is_admin_supplier,
    parse_utc,
    remaining_subscription_days,
)
from repositories.recharge_repository import RechargeRepository
from repositories.supplier_repository import SupplierRepository
from validators.subscription_validator import SubmitUtrRequest

router = APIRouter(prefix="/subscription", tags=["Subscription"])


def serialize_recharge(doc: dict | None) -> dict | None:
    if not doc:
        return None
    return {
        "id": str(doc["_id"]),
        "supplier_id": str(doc["supplier_id"]),
        "supplier_name": doc.get("supplier_name", ""),
        "business_name": doc.get("business_name", ""),
        "mobile": doc.get("mobile", ""),
        "email": doc.get("email", ""),
        "amount": doc.get("amount", 0),
        "months": doc.get("months", 1),
        "plan_days": doc.get("plan_days", 0),
        "utr_number": doc.get("utr_number", ""),
        "status": doc.get("status", "pending"),
        "admin_note": doc.get("admin_note", ""),
        "created_at": doc["created_at"].isoformat() if hasattr(doc.get("created_at"), "isoformat") else doc.get("created_at"),
        "reviewed_at": doc["reviewed_at"].isoformat() if hasattr(doc.get("reviewed_at"), "isoformat") else doc.get("reviewed_at"),
    }


@router.get("/status")
async def subscription_status(
    email: str = Query(..., min_length=3),
    months: int = Query(default=1, ge=1, le=24),
):
    settings = get_settings()
    db = get_database()
    supplier = await SupplierRepository(db).find_by_email(email.lower().strip())
    if not supplier:
        raise ApiException(404, "No supplier account found for this email")

    latest = await RechargeRepository(db).find_latest_for_supplier(supplier["_id"])
    months_count = int(months) if isinstance(months, int) else 1
    selected_amount = int(months_count * settings.plan_amount)
    selected_days = int(months_count * settings.plan_days)
    note = f"PureDairy {selected_amount} ({months_count}m) - {supplier.get('mobile', '')}".strip(" -")
    upi_uri = build_upi_uri(settings.upi_id, settings.upi_payee_name, selected_amount, note)
    expires_at = supplier.get("subscription_expires_at")

    return success("Subscription details retrieved", {
        "email": supplier["email"],
        "full_name": supplier.get("full_name", ""),
        "is_admin": is_admin_supplier(supplier),
        "subscription_status": effective_subscription_status(supplier),
        "subscription_expires_at": expires_at.isoformat() if hasattr(expires_at, "isoformat") else expires_at,
        "remaining_days": remaining_subscription_days(supplier),
        "plan_amount": settings.plan_amount,
        "plan_days": settings.plan_days,
        "selected_months": months_count,
        "selected_amount": selected_amount,
        "selected_days": selected_days,
        "upi_id": settings.upi_id,
        "upi_payee_name": settings.upi_payee_name,
        "upi_uri": upi_uri,
        "latest_request": serialize_recharge(latest),
    })


@router.post("/submit-utr", status_code=201)
async def submit_utr(request: SubmitUtrRequest):
    settings = get_settings()
    db = get_database()
    supplier = await SupplierRepository(db).find_by_email(str(request.email).lower().strip())
    if not supplier:
        raise ApiException(404, "No supplier account found for this email")

    recharges = RechargeRepository(db)
    if await recharges.find_by_utr(request.utr_number):
        raise ApiException(409, "This UTR number has already been submitted")

    amount = int(request.months * settings.plan_amount)
    plan_days = int(request.months * settings.plan_days)

    try:
        created = await recharges.create_request({
            "supplier_id": supplier["_id"],
            "supplier_name": supplier.get("full_name", ""),
            "business_name": supplier.get("business_name", ""),
            "mobile": supplier.get("mobile", ""),
            "email": supplier["email"],
            "amount": amount,
            "months": request.months,
            "plan_days": plan_days,
            "utr_number": request.utr_number,
        })
    except DuplicateKeyError:
        raise ApiException(409, "This UTR number has already been submitted")

    if settings.admin_email:
        try:
            await send_admin_utr_notification_email(
                admin_email=settings.admin_email,
                supplier_name=supplier.get("full_name", ""),
                supplier_email=supplier["email"],
                mobile=supplier.get("mobile", ""),
                amount=amount,
                utr_number=request.utr_number,
                months=request.months,
                plan_days=plan_days,
            )
        except Exception:
            pass

    return success(
        "UTR submitted! Admin will verify your payment and activate your account shortly.",
        serialize_recharge(created),
    )


@router.api_route("/send-expiry-alerts", methods=["GET", "POST"])
async def send_expiry_alerts(secret: str = Query(default="")):
    settings = get_settings()
    if settings.cron_secret and secret != settings.cron_secret:
        raise ApiException(403, "Invalid cron secret")

    repo = SupplierRepository(get_database())
    suppliers = await repo.list_suppliers()
    now = datetime.now(timezone.utc)
    reminded_before = 0
    reminded_expired = 0

    for supplier in suppliers:
        if is_admin_supplier(supplier):
            continue
        expires_at = parse_utc(supplier.get("subscription_expires_at"))
        if expires_at is None:
            continue

        marker = expires_at.isoformat()
        hours_left = (expires_at - now).total_seconds() / 3600.0
        expires_label = expires_at.strftime("%d %b %Y")

        if 0 < hours_left <= 24 and supplier.get("reminded_before_expiry_for") != marker:
            try:
                await send_expiry_reminder_email(
                    to_email=supplier["email"],
                    to_name=supplier.get("full_name", ""),
                    is_expired=False,
                    expires_at_str=expires_label,
                    amount=settings.plan_amount,
                )
                await repo.mark_expiry_reminded(supplier["_id"], "reminded_before_expiry_for", marker)
                reminded_before += 1
            except Exception:
                pass
        elif hours_left <= 0 and supplier.get("reminded_expired_for") != marker:
            try:
                await send_expiry_reminder_email(
                    to_email=supplier["email"],
                    to_name=supplier.get("full_name", ""),
                    is_expired=True,
                    expires_at_str=expires_label,
                    amount=settings.plan_amount,
                )
                await repo.mark_expiry_reminded(supplier["_id"], "reminded_expired_for", marker)
                reminded_expired += 1
            except Exception:
                pass

    return success("Expiry alerts processed", {
        "reminded_before_expiry": reminded_before,
        "reminded_expired": reminded_expired,
    })
