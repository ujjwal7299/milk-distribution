from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase

from helpers.customer_balance_helper import ensure_customer_balances, iso_date, round_rupees, to_paise


class BillingRepository:
    def __init__(self, database: AsyncIOMotorDatabase):
        self.database = database
        self.customers = database["customers"]

    @staticmethod
    def _build_customer_row(customer: dict) -> dict:
        billed_amount = max(round_rupees(customer.get("total_billed")), 0.0)
        paid_amount = max(round_rupees(customer.get("total_paid")), 0.0)
        due_amount = max(
            round_rupees(customer["due_amount"]) if "due_amount" in customer else round_rupees(billed_amount - paid_amount),
            0.0,
        )
        advance_amount = max(
            round_rupees(customer["advance_amount"]) if "advance_amount" in customer else round_rupees(paid_amount - billed_amount),
            0.0,
        )
        return {
            "customer_id": str(customer["_id"]),
            "name": customer.get("name", ""),
            "mobile": customer.get("mobile", ""),
            "milk_type": customer.get("milk_type", ""),
            "status": customer.get("status", "active"),
            "billed_paise": to_paise(billed_amount),
            "billed_amount": billed_amount,
            "paid_paise": to_paise(paid_amount),
            "paid_amount": paid_amount,
            "due_paise": to_paise(due_amount),
            "due_amount": due_amount,
            "advance_paise": to_paise(advance_amount),
            "advance_amount": advance_amount,
            "last_payment_date": iso_date(customer.get("last_payment_date")),
        }

    async def summary_and_customers(self, supplier_id: ObjectId, search: str = "") -> dict:
        projection = {
            "name": 1,
            "mobile": 1,
            "milk_type": 1,
            "status": 1,
            "total_billed": 1,
            "total_paid": 1,
            "due_amount": 1,
            "advance_amount": 1,
            "last_payment_date": 1,
            "total_billed_paise": 1,
            "total_paid_paise": 1,
            "due_paise": 1,
        }
        all_customers = await self.customers.find({"supplier_id": supplier_id}, projection).sort("name", 1).to_list(length=500)
        await ensure_customer_balances(self.database, supplier_id, all_customers)

        total_billed_paise = 0
        total_paid_paise = 0
        total_due_paise = 0
        total_advance_paise = 0

        search_lower = search.strip().lower()
        rows = []

        for customer in all_customers:
            row = self._build_customer_row(customer)
            total_billed_paise += row["billed_paise"]
            total_paid_paise += row["paid_paise"]
            total_due_paise += row["due_paise"]
            total_advance_paise += row["advance_paise"]

            if search_lower:
                name_match = search_lower in row["name"].lower()
                mobile_match = search_lower in row["mobile"].lower()
                if not (name_match or mobile_match):
                    continue
            rows.append(row)

        return {
            "total_billed_paise": total_billed_paise,
            "total_paid_paise": total_paid_paise,
            "total_due_paise": total_due_paise,
            "total_advance_paise": total_advance_paise,
            "customers": rows,
        }

    async def customer_bill(self, supplier_id: ObjectId, customer: dict) -> dict:
        await ensure_customer_balances(self.database, supplier_id, [customer])
        return self._build_customer_row(customer)
