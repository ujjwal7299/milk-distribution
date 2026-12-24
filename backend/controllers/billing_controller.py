from fastapi import APIRouter, Depends

from config.database import get_database
from controllers.payment_controller import object_id, serialize_payment
from exceptions.api_exception import ApiException
from helpers.customer_balance_helper import ensure_customer_balances, to_paise
from helpers.date_helper import today_business_date
from helpers.response_helper import success
from middleware.auth_middleware import get_authenticated_supplier
from repositories.billing_repository import BillingRepository
from repositories.customer_repository import CustomerRepository
from repositories.payment_repository import PaymentRepository
from validators.billing_validator import SettleBillRequest

router = APIRouter(prefix="/billing", tags=["Billing"])


def billing_repo() -> BillingRepository:
    return BillingRepository(get_database())


def payment_repo() -> PaymentRepository:
    return PaymentRepository(get_database())


def customer_repo() -> CustomerRepository:
    return CustomerRepository(get_database())


@router.get("")
async def list_billing(search: str = "", supplier: dict = Depends(get_authenticated_supplier)):
    data = await billing_repo().summary_and_customers(supplier["_id"], search)
    return success("Billing details retrieved successfully", data)


@router.post("/settle", status_code=201)
async def settle_bill(request: SettleBillRequest, supplier: dict = Depends(get_authenticated_supplier)):
    customer_id = object_id(request.customer_id, "Customer")
    database = get_database()
    customer = await CustomerRepository(database).find(supplier["_id"], str(customer_id))
    if not customer:
        raise ApiException(404, "Customer not found")

    await ensure_customer_balances(database, supplier["_id"], [customer])
    due_paise = max(to_paise(customer.get("due_amount")), 0)
    amount_paise = int(round(request.amount * 100))
    if due_paise <= 0:
        raise ApiException(422, "This customer has no due amount to settle", {
            "amount": "Customer balance is already settled"
        })
    if amount_paise > due_paise:
        raise ApiException(422, "Settlement amount exceeds the customer's due amount", {
            "amount": f"Maximum allowed settlement is ₹{due_paise / 100:.2f}"
        })

    payment_date = request.payment_date or today_business_date()
    reference = request.transaction_reference or "Bill settlement"
    record, updated_customer_doc = await PaymentRepository(database).create_with_customer(
        supplier["_id"],
        customer,
        amount_paise,
        payment_date,
        request.payment_method,
        reference,
    )
    updated_customer = BillingRepository._build_customer_row(updated_customer_doc or customer)
    return success("Bill settled successfully", {
        "payment": serialize_payment(record),
        "customer": updated_customer,
    })
