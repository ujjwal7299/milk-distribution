from datetime import datetime, timedelta, timezone
from bson import ObjectId
from bson.errors import InvalidId
from fastapi import APIRouter, Depends, Query

from config.database import get_database
from config.settings import get_settings
from controllers.subscription_controller import serialize_recharge
from exceptions.api_exception import ApiException
from helpers.email_helper import send_subscription_activated_email
from helpers.response_helper import success
from helpers.subscription_helper import effective_subscription_status, is_admin_supplier, parse_utc, remaining_subscription_days
from middleware.auth_middleware import get_authenticated_admin
from repositories.recharge_repository import RechargeRepository
from repositories.supplier_repository import SupplierRepository
from validators.subscription_validator import ManualActivateRequest, RejectRechargeRequest

router = APIRouter(prefix="/admin", tags=["Admin"])


def parse_object_id(value: str, label: str = "Record") -> ObjectId:
    try:
        return ObjectId(value)
    except (InvalidId, TypeError):
        raise ApiException(404, f"{label} not found")


def serialize_admin_supplier(doc: dict) -> dict:
    expires_at = doc.get("subscription_expires_at")
    created_at = doc.get("created_at")
    updated_at = doc.get("updated_at")
    return {
        "id": str(doc["_id"]),
        "full_name": doc.get("full_name", ""),
        "business_name": doc.get("business_name", ""),
        "email": doc.get("email", ""),
        "mobile_number": doc.get("mobile", ""),
        "address": doc.get("address", ""),
        "city": doc.get("city", ""),
        "state": doc.get("state", ""),
        "account_status": doc.get("account_status", "active"),
        "subscription_status": effective_subscription_status(doc),
        "subscription_expires_at": expires_at.isoformat() if hasattr(expires_at, "isoformat") else expires_at,
        "remaining_days": remaining_subscription_days(doc),
        "created_at": created_at.isoformat() if hasattr(created_at, "isoformat") else created_at,
        "updated_at": updated_at.isoformat() if hasattr(updated_at, "isoformat") else updated_at,
    }


@router.get("/recharges")
async def list_recharges(
    status: str = Query(default="pending"),
    search: str = Query(default=""),
    admin: dict = Depends(get_authenticated_admin),
):
    rows = await RechargeRepository(get_database()).list_requests(status=status, search=search)
    return success("Recharge requests retrieved", [serialize_recharge(r) for r in rows])


@router.post("/recharges/{request_id}/approve")
async def approve_recharge(request_id: str, admin: dict = Depends(get_authenticated_admin)):
    req_oid = parse_object_id(request_id, "Recharge request")
    db = get_database()
    recharges = RechargeRepository(db)
    suppliers = SupplierRepository(db)
    settings = get_settings()

    existing = await recharges.find_by_id(request_id)
    if not existing:
        raise ApiException(404, "Recharge request not found")
    if existing.get("status") != "pending":
        raise ApiException(422, f"Request is already {existing.get('status')}")

    supplier = await suppliers.find_by_id(str(existing["supplier_id"]))
    if not supplier:
        raise ApiException(404, "Supplier not found")

    now = datetime.now(timezone.utc)
    current_expiry = parse_utc(supplier.get("subscription_expires_at"))
    base_date = current_expiry if (current_expiry and current_expiry > now) else now
    days = int(existing.get("plan_days") or settings.plan_days or 30)
    new_expiry = base_date + timedelta(days=days)

    updated_req = await recharges.update_status(
        req_oid,
        "approved",
        reviewed_by=admin.get("email", "admin"),
    )
    if not updated_req:
        raise ApiException(422, "Recharge request was already processed")

    updated_supplier = await suppliers.set_subscription(supplier["_id"], "active", new_expiry)
    try:
        await send_subscription_activated_email(
            to_email=supplier["email"],
            to_name=supplier.get("full_name", ""),
            amount=int(existing.get("amount") or settings.plan_amount),
            expires_at_str=new_expiry.strftime("%d %b %Y"),
        )
    except Exception:
        pass
    return success("Recharge approved and supplier activated", {
        "request": serialize_recharge(updated_req),
        "supplier": serialize_admin_supplier(updated_supplier),
    })


@router.post("/recharges/{request_id}/reject")
async def reject_recharge(
    request_id: str,
    body: RejectRechargeRequest,
    admin: dict = Depends(get_authenticated_admin),
):
    req_oid = parse_object_id(request_id, "Recharge request")
    recharges = RechargeRepository(get_database())

    existing = await recharges.find_by_id(request_id)
    if not existing:
        raise ApiException(404, "Recharge request not found")
    if existing.get("status") != "pending":
        raise ApiException(422, f"Request is already {existing.get('status')}")

    updated = await recharges.update_status(
        req_oid,
        "rejected",
        reviewed_by=admin.get("email", "admin"),
        admin_note=body.reason or "UTR could not be verified",
    )
    return success("Recharge request rejected", serialize_recharge(updated))


@router.get("/suppliers")
async def list_suppliers(search: str = Query(default=""), admin: dict = Depends(get_authenticated_admin)):
    docs = await SupplierRepository(get_database()).list_suppliers(search=search)
    items = [serialize_admin_supplier(doc) for doc in docs if not is_admin_supplier(doc)]
    return success("Suppliers retrieved", items)


@router.post("/suppliers/{supplier_id}/activate")
async def activate_supplier(
    supplier_id: str,
    body: ManualActivateRequest,
    admin: dict = Depends(get_authenticated_admin),
):
    supplier_oid = parse_object_id(supplier_id, "Supplier")
    suppliers = SupplierRepository(get_database())
    supplier = await suppliers.find_by_id(supplier_id)
    if not supplier or is_admin_supplier(supplier):
        raise ApiException(404, "Supplier not found")

    settings = get_settings()
    days = int(body.days or settings.plan_days)
    now = datetime.now(timezone.utc)
    current_expiry = parse_utc(supplier.get("subscription_expires_at"))
    base_date = current_expiry if (current_expiry and current_expiry > now) else now
    new_expiry = base_date + timedelta(days=days)

    updated = await suppliers.set_subscription(supplier_oid, "active", new_expiry)
    return success(f"Supplier activated for {days} days", serialize_admin_supplier(updated))


@router.post("/suppliers/{supplier_id}/deactivate")
async def deactivate_supplier(supplier_id: str, admin: dict = Depends(get_authenticated_admin)):
    supplier_oid = parse_object_id(supplier_id, "Supplier")
    suppliers = SupplierRepository(get_database())
    supplier = await suppliers.find_by_id(supplier_id)
    if not supplier or is_admin_supplier(supplier):
        raise ApiException(404, "Supplier not found")

    updated = await suppliers.set_subscription(supplier_oid, "expired", datetime.now(timezone.utc))
    return success("Supplier subscription deactivated", serialize_admin_supplier(updated))


@router.post("/suppliers/{supplier_id}/toggle-account")
async def toggle_supplier_account(supplier_id: str, admin: dict = Depends(get_authenticated_admin)):
    supplier_oid = parse_object_id(supplier_id, "Supplier")
    suppliers = SupplierRepository(get_database())
    supplier = await suppliers.find_by_id(supplier_id)
    if not supplier or is_admin_supplier(supplier):
        raise ApiException(404, "Supplier not found")

    next_status = "inactive" if supplier.get("account_status", "active") == "active" else "active"
    updated = await suppliers.set_account_status(supplier_oid, next_status)
    label = "suspended" if next_status == "inactive" else "restored"
    return success(f"Supplier account {label}", serialize_admin_supplier(updated))
