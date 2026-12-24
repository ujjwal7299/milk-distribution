from fastapi import APIRouter, Depends, Query
from bson import ObjectId
from bson.errors import InvalidId

from exceptions.api_exception import ApiException
from helpers.response_helper import success
from helpers.date_helper import today_business_date, parse_date
from middleware.auth_middleware import get_authenticated_supplier
from config.database import get_database
from repositories.customer_repository import CustomerRepository
from repositories.delivery_repository import DeliveryRepository
from validators.delivery_validator import AdjustQuantityRequest, DistributeRequest

router = APIRouter(tags=["Deliveries"])


def deliveries() -> DeliveryRepository:
    return DeliveryRepository(get_database())


def customers() -> CustomerRepository:
    return CustomerRepository(get_database())


def serialize_customer_row(document: dict) -> dict:
    document = dict(document)
    document["id"] = str(document.pop("_id"))
    document["supplier_id"] = str(document["supplier_id"])
    for key in ("created_at", "updated_at", "last_payment_date"):
        if key in document and hasattr(document[key], "isoformat"):
            document[key] = document[key].isoformat()
    return document


def serialize_delivery(document: dict) -> dict:
    document = dict(document)
    document["id"] = str(document.pop("_id"))
    document["supplier_id"] = str(document["supplier_id"])
    document["customer_id"] = str(document["customer_id"])
    if hasattr(document.get("delivery_date"), "date"):
        document["delivery_date"] = document["delivery_date"].date().isoformat()
    elif hasattr(document.get("delivery_date"), "isoformat"):
        document["delivery_date"] = document["delivery_date"].isoformat()[:10]
    for key in ("created_at", "updated_at"):
        if key in document and hasattr(document[key], "isoformat"):
            document[key] = document[key].isoformat()
    return document


def object_id(value: str, label: str = "Customer") -> ObjectId:
    try:
        return ObjectId(value)
    except (InvalidId, TypeError):
        raise ApiException(404, f"{label} not found")


@router.get("/dashboard")
async def dashboard_summary(search: str = "", supplier: dict = Depends(get_authenticated_supplier)):
    today = today_business_date()
    rows, summary = await deliveries().dashboard_rows(supplier["_id"], search.strip(), today)
    return success("Dashboard retrieved successfully", {
        **summary,
        "business_date": today.isoformat(),
        "customers": [serialize_customer_row(row) for row in rows],
    })


@router.get("/deliveries")
async def list_deliveries(date: str | None = Query(default=None), supplier: dict = Depends(get_authenticated_supplier)):
    try:
        delivery_date = parse_date(date)
    except ValueError as exc:
        raise ApiException(422, str(exc))
    records = await deliveries().list_for_date(supplier["_id"], delivery_date)
    return success("Deliveries retrieved successfully", [serialize_delivery(record) for record in records])


async def _record_delivery(supplier: dict, customer_id: str, quantity: float | None, source: str) -> dict:
    repo = deliveries()
    customer = await customers().find(supplier["_id"], customer_id)
    if not customer:
        raise ApiException(404, "Customer not found")
    if customer.get("status") != "active":
        raise ApiException(422, "Inactive customers cannot receive milk")
    qty = float(customer.get("default_quantity") or 0) if quantity is None else quantity
    if qty <= 0:
        raise ApiException(422, "A valid milk quantity is required")
    today = today_business_date()
    if source == "distributed":
        existing = await repo.find_today(supplier["_id"], customer["_id"], today)
        if existing:
            raise ApiException(409, "Milk is already marked as distributed for today")
    record = await repo.upsert_delivery(supplier["_id"], customer, today, qty, source)
    return serialize_delivery(record)


@router.post("/deliveries/distribute", status_code=201)
async def distribute(request: DistributeRequest, supplier: dict = Depends(get_authenticated_supplier)):
    object_id(request.customer_id)
    data = await _record_delivery(supplier, request.customer_id, None, "distributed")
    return success("Milk marked as distributed for today", data)


@router.post("/deliveries/adjust", status_code=201)
async def adjust_quantity(request: AdjustQuantityRequest, supplier: dict = Depends(get_authenticated_supplier)):
    object_id(request.customer_id)
    data = await _record_delivery(supplier, request.customer_id, request.quantity, "adjusted")
    return success("Today's milk quantity updated", data)


@router.delete("/deliveries/today/{customer_id}")
async def undo_today_delivery(customer_id: str, supplier: dict = Depends(get_authenticated_supplier)):
    customer_oid = object_id(customer_id)
    customer = await customers().find(supplier["_id"], customer_id)
    if not customer:
        raise ApiException(404, "Customer not found")
    today = today_business_date()
    deleted = await deliveries().undo_delivery(supplier["_id"], customer_oid, today)
    if not deleted:
        raise ApiException(404, "No distribution found for today")
    return success("Today's distribution removed", serialize_delivery(deleted))
