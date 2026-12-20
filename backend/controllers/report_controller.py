from fastapi import APIRouter, Depends, Query
from bson import ObjectId
from bson.errors import InvalidId

from config.database import get_database
from exceptions.api_exception import ApiException
from helpers.date_helper import today_business_date
from helpers.response_helper import success
from middleware.auth_middleware import get_authenticated_supplier
from repositories.customer_report_repository import CustomerReportRepository

router = APIRouter(prefix="/reports", tags=["Reports"])


def repository() -> CustomerReportRepository:
    return CustomerReportRepository(get_database())


@router.get("/customers")
async def customer_report_list(
    search: str = Query(default="", max_length=100),
    supplier: dict = Depends(get_authenticated_supplier),
):
    records = await repository().list_customers(supplier["_id"], search.strip())
    return success("Customer report list retrieved successfully", [
        {
            "id": str(record["_id"]),
            "name": record.get("name", ""),
            "mobile": record.get("mobile", ""),
            "status": record.get("status", "active"),
            "milk_type": record.get("milk_type", ""),
        }
        for record in records
    ])


@router.get("/customers/{customer_id}")
async def customer_45_day_report(
    customer_id: str,
    supplier: dict = Depends(get_authenticated_supplier),
):
    try:
        customer_object_id = ObjectId(customer_id)
    except (InvalidId, TypeError):
        raise ApiException(404, "Customer not found")

    repo = repository()
    customer = await repo.customers.find_one({"_id": customer_object_id, "supplier_id": supplier["_id"]})
    if not customer:
        raise ApiException(404, "Customer not found")

    report = await repo.customer_report(supplier["_id"], customer, today_business_date())
    return success("45-day customer report retrieved successfully", report)
