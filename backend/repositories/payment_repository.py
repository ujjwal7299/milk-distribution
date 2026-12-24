from datetime import date, datetime, time, timedelta, timezone
from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase

from helpers.customer_balance_helper import apply_customer_balance_delta, ensure_customer_balances, round_rupees, to_paise


class PaymentRepository:
    def __init__(self, database: AsyncIOMotorDatabase):
        self.database = database
        self.payments = database["payments"]
        self.deliveries = database["deliveries"]
        self.customers = database["customers"]

    async def ensure_indexes(self) -> None:
        await self.payments.create_index([("supplier_id", 1), ("customer_id", 1), ("payment_date", -1)], name="supplier_customer_payment_date")
        await self.payments.create_index([("supplier_id", 1), ("payment_date", -1), ("created_at", -1)], name="supplier_payment_date_created")

    async def customer_exists(self, supplier_id: ObjectId, customer_id: ObjectId) -> dict | None:
        return await self.customers.find_one({"_id": customer_id, "supplier_id": supplier_id})

    async def customer_outstanding_paise(self, supplier_id: ObjectId, customer_id: ObjectId) -> int:
        customer = await self.customers.find_one({"_id": customer_id, "supplier_id": supplier_id})
        if not customer:
            return 0
        await ensure_customer_balances(self.database, supplier_id, [customer])
        return max(to_paise(customer.get("due_amount")), 0)

    async def create_with_customer(
        self,
        supplier_id: ObjectId,
        customer: dict,
        amount_paise: int,
        payment_date: date,
        payment_method: str,
        reference: str,
    ) -> tuple[dict, dict | None]:
        now = datetime.now(timezone.utc)
        payment_datetime = datetime.combine(payment_date, time.min)
        paid_amount = round_rupees(amount_paise / 100)
        document = {
            "supplier_id": supplier_id,
            "customer_id": customer["_id"],
            "customer_name": customer.get("name", ""),
            "amount_paise": amount_paise,
            "amount": paid_amount,
            "payment_date": payment_datetime,
            "payment_method": payment_method,
            "transaction_reference": reference,
            "created_at": now,
            "updated_at": now,
        }
        result = await self.payments.insert_one(document)
        document["_id"] = result.inserted_id
        updated_customer = await apply_customer_balance_delta(
            self.database,
            supplier_id,
            customer["_id"],
            paid_delta=paid_amount,
            last_payment_date=payment_datetime,
            customer=customer,
        )
        return document, updated_customer

    async def create(self, supplier_id: ObjectId, customer: dict, amount_paise: int, payment_date: date, payment_method: str, reference: str) -> dict:
        document, _ = await self.create_with_customer(
            supplier_id, customer, amount_paise, payment_date, payment_method, reference
        )
        return document

    async def list(
        self,
        supplier_id: ObjectId,
        customer_id: ObjectId | None = None,
        search: str = "",
        payment_date: date | None = None,
    ) -> list[dict]:
        query: dict = {"supplier_id": supplier_id}
        if customer_id:
            query["customer_id"] = customer_id
        if payment_date:
            start = datetime.combine(payment_date, time.min)
            end = start + timedelta(days=1)
            query["payment_date"] = {"$gte": start, "$lt": end}
        if search:
            query["$or"] = [
                {"customer_name": {"$regex": search, "$options": "i"}},
                {"transaction_reference": {"$regex": search, "$options": "i"}},
            ]
        return await self.payments.find(query).sort([("payment_date", -1), ("created_at", -1)]).to_list(length=1000)

    async def delete(self, supplier_id: ObjectId, payment_id: ObjectId) -> bool:
        deleted = await self.payments.find_one_and_delete({"supplier_id": supplier_id, "_id": payment_id})
        if not deleted:
            return False
        deleted_amount = round_rupees(
            (deleted["amount_paise"] / 100) if "amount_paise" in deleted else deleted.get("amount")
        )
        await apply_customer_balance_delta(
            self.database,
            supplier_id,
            deleted["customer_id"],
            paid_delta=-deleted_amount,
            refresh_last_payment=True,
        )
        return True

    async def summary(self, supplier_id: ObjectId) -> dict:
        projection = {
            "name": 1,
            "total_billed": 1,
            "total_paid": 1,
            "due_amount": 1,
            "advance_amount": 1,
            "last_payment_date": 1,
            "total_billed_paise": 1,
            "total_paid_paise": 1,
            "due_paise": 1,
        }
        customers = await self.customers.find({"supplier_id": supplier_id}, projection).to_list(length=500)
        await ensure_customer_balances(self.database, supplier_id, customers)

        total_paid_paise = 0
        total_outstanding_paise = 0
        total_advance_paise = 0
        customer_balances = []

        for customer in customers:
            paid_paise = max(to_paise(customer.get("total_paid")), 0)
            outstanding = max(to_paise(customer.get("due_amount")), 0)
            advance = max(to_paise(customer.get("advance_amount")), 0)
            total_paid_paise += paid_paise
            total_outstanding_paise += outstanding
            total_advance_paise += advance
            customer_balances.append({
                "customer_id": str(customer["_id"]),
                "customer_name": customer.get("name", ""),
                "paid_paise": paid_paise,
                "outstanding_paise": outstanding,
                "advance_paise": advance,
            })

        customer_balances.sort(key=lambda item: (item["outstanding_paise"], item["advance_paise"]), reverse=True)
        return {
            "total_paid_paise": total_paid_paise,
            "total_outstanding_paise": total_outstanding_paise,
            "total_advance_paise": total_advance_paise,
            "customer_balances": customer_balances,
        }
