from fastapi import APIRouter, Depends, Query
from bson import ObjectId

from exceptions.api_exception import ApiException
from helpers.response_helper import success
from middleware.auth_middleware import get_authenticated_supplier
from config.database import get_database
from repositories.billing_repository import BillingRepository
from repositories.customer_repository import CustomerRepository
from validators.customer_validator import CustomerRequest

router = APIRouter(prefix="/customers", tags=["Customers"])


def repository() -> CustomerRepository:
    return CustomerRepository(get_database())


def serialize(document: dict) -> dict:
    document = dict(document)
    document["id"] = str(document.pop("_id"))
    document["supplier_id"] = str(document["supplier_id"])
    if "customer_id" in document:
        document["customer_id"] = str(document["customer_id"])
    if "delivery_date" in document:
        value = document["delivery_date"]
        if hasattr(value, "date"):
            document["delivery_date"] = value.date().isoformat()
        elif hasattr(value, "isoformat"):
            document["delivery_date"] = value.isoformat()[:10]
    for key in ("created_at", "updated_at", "payment_date", "billing_period", "last_payment_date"):
        if key in document and document[key] is not None:
            document[key] = document[key].isoformat() if hasattr(document[key], "isoformat") else str(document[key])
    return document


@router.get("")
async def list_customers(search: str = "", status: str = "", supplier: dict = Depends(get_authenticated_supplier)):
    records = await repository().list(supplier["_id"], search.strip(), status.strip())
    return success("Customers retrieved successfully", [serialize(record) for record in records])


@router.post("", status_code=201)
async def create_customer(request: CustomerRequest, supplier: dict = Depends(get_authenticated_supplier)):
    repo = repository()
    existing = await repo.customers.find_one({"supplier_id": supplier["_id"], "mobile": request.mobile_number})
    if existing:
        raise ApiException(409, "A customer with this mobile number already exists", {"mobile_number": "Mobile number is already registered"})
    record = await repo.create(supplier["_id"], {
        "name": request.name,
        "mobile": request.mobile_number,
        "address": request.address,
        "milk_type": request.milk_type,
        "default_quantity": request.default_quantity,
        "individual_milk_price": request.individual_milk_price,
        "opening_balance": request.opening_balance,
        "delivery_schedule": request.delivery_schedule,
        "status": request.status,
        "notes": request.notes,
    })
    return success("Customer created successfully", serialize(record))


@router.get("/{customer_id}")
async def get_customer(customer_id: str, supplier: dict = Depends(get_authenticated_supplier)):
    record = await repository().find(supplier["_id"], customer_id)
    if not record:
        raise ApiException(404, "Customer not found")
    try:
        customer_object_id = ObjectId(customer_id)
    except Exception:
        raise ApiException(404, "Customer not found")
    history = await repository().detail_history(supplier["_id"], customer_object_id)
    billing = await BillingRepository(get_database()).customer_bill(supplier["_id"], record)
    return success("Customer retrieved successfully", {
        "customer": serialize(record),
        "deliveries": [serialize(item) for item in history["deliveries"]],
        "payments": [serialize(item) for item in history["payments"]],
        "bills": [serialize(item) for item in history["bills"]],
        "billing": billing,
    })


@router.put("/{customer_id}")
async def update_customer(customer_id: str, request: CustomerRequest, supplier: dict = Depends(get_authenticated_supplier)):
    repo = repository()
    existing = await repo.find(supplier["_id"], customer_id)
    if not existing:
        raise ApiException(404, "Customer not found")
    duplicate = await repo.customers.find_one({"supplier_id": supplier["_id"], "mobile": request.mobile_number, "_id": {"$ne": ObjectId(customer_id)}})
    if duplicate:
        raise ApiException(409, "A customer with this mobile number already exists", {"mobile_number": "Mobile number is already registered"})
    record = await repo.update(supplier["_id"], customer_id, {
        "name": request.name,
        "mobile": request.mobile_number,
        "address": request.address,
        "milk_type": request.milk_type,
        "default_quantity": request.default_quantity,
        "individual_milk_price": request.individual_milk_price,
        "opening_balance": request.opening_balance,
        "delivery_schedule": request.delivery_schedule,
        "status": request.status,
        "notes": request.notes,
    })
    return success("Customer updated successfully", serialize(record))


@router.patch("/{customer_id}/status")
async def update_customer_status(customer_id: str, status: dict, supplier: dict = Depends(get_authenticated_supplier)):
    value = status.get("status")
    if value not in ("active", "inactive"):
        raise ApiException(422, "Status must be active or inactive")
    record = await repository().update(supplier["_id"], customer_id, {"status": value})
    if not record:
        raise ApiException(404, "Customer not found")
    return success("Customer status updated successfully", serialize(record))


@router.delete("/{customer_id}")
async def delete_customer(customer_id: str, supplier: dict = Depends(get_authenticated_supplier)):
    if not await repository().delete(supplier["_id"], customer_id):
        raise ApiException(404, "Customer not found")
    return success("Customer deleted successfully", None)
