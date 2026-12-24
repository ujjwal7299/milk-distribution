import asyncio
from fastapi import APIRouter, Depends, Query
from bson import ObjectId
from bson.errors import InvalidId

from config.database import get_database
from exceptions.api_exception import ApiException
from helpers.date_helper import parse_date
from helpers.response_helper import success
from middleware.auth_middleware import get_authenticated_supplier
from repositories.customer_repository import CustomerRepository
from repositories.payment_repository import PaymentRepository
from validators.payment_validator import PaymentRequest

router = APIRouter(tags=["Payments"])


def payments() -> PaymentRepository:
    return PaymentRepository(get_database())


def customers() -> CustomerRepository:
    return CustomerRepository(get_database())


def object_id(value: str, label: str) -> ObjectId:
    try:
        return ObjectId(value)
    except (InvalidId, TypeError):
        raise ApiException(404, f"{label} not found")


def serialize_payment(document: dict) -> dict:
    document = dict(document)
    document["id"] = str(document.pop("_id"))
    document["supplier_id"] = str(document["supplier_id"])
    document["customer_id"] = str(document["customer_id"])
    amount_paise = int(document.get("amount_paise") or round(float(document.get("amount") or 0) * 100))
    document["amount_paise"] = amount_paise
    document["amount"] = amount_paise / 100
    payment_date = document.get("payment_date")
    if hasattr(payment_date, "date"):
        document["payment_date"] = payment_date.date().isoformat()
    elif hasattr(payment_date, "isoformat"):
        document["payment_date"] = payment_date.isoformat()[:10]
    for key in ("created_at", "updated_at"):
        if key in document and hasattr(document[key], "isoformat"):
            document[key] = document[key].isoformat()
    return document


@router.get("/payments")
async def list_payments(
    customer_id: str | None = Query(default=None),
    search: str = "",
    date: str | None = Query(default=None),
    supplier: dict = Depends(get_authenticated_supplier),
):
    customer_object_id = object_id(customer_id, "Customer") if customer_id else None
    if customer_object_id:
        customer = await customers().find(supplier["_id"], str(customer_object_id))
        if not customer:
            raise ApiException(404, "Customer not found")
    try:
        payment_date = parse_date(date)
    except ValueError as exc:
        raise ApiException(422, str(exc))
    repo = payments()
    records, summary = await asyncio.gather(
        repo.list(supplier["_id"], customer_object_id, search.strip(), payment_date),
        repo.summary(supplier["_id"]),
    )
    return success("Payments retrieved successfully", {
        "payments": [serialize_payment(record) for record in records],
        **summary,
    })


@router.post("/payments", status_code=201)
async def create_payment(request: PaymentRequest, supplier: dict = Depends(get_authenticated_supplier)):
    customer_id = object_id(request.customer_id, "Customer")
    customer = await customers().find(supplier["_id"], str(customer_id))
    if not customer:
        raise ApiException(404, "Customer not found")

    amount_paise = int(round(request.amount * 100))
    outstanding_paise = await payments().customer_outstanding_paise(supplier["_id"], customer_id)
    if amount_paise > outstanding_paise:
        raise ApiException(422, "Payment exceeds the customer's outstanding balance", {
            "amount": f"Maximum allowed payment is ₹{outstanding_paise / 100:.2f}"
        })

    record = await payments().create(
        supplier["_id"], customer, amount_paise, request.payment_date,
        request.payment_method, request.transaction_reference,
    )
    remaining = await payments().customer_outstanding_paise(supplier["_id"], customer_id)
    return success("Payment recorded successfully", {
        "payment": serialize_payment(record),
        "outstanding_paise": remaining,
    })


@router.delete("/payments/{payment_id}")
async def delete_payment(payment_id: str, supplier: dict = Depends(get_authenticated_supplier)):
    payment_object_id = object_id(payment_id, "Payment")
    if not await payments().delete(supplier["_id"], payment_object_id):
        raise ApiException(404, "Payment not found")
    return success("Payment deleted successfully", None)
