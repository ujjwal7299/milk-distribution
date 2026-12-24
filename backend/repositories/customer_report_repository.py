from datetime import date, datetime, time, timedelta, timezone
from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase

from helpers.customer_balance_helper import round_rupees, to_paise
from helpers.date_helper import date_as_datetime


class CustomerReportRepository:
    def __init__(self, database: AsyncIOMotorDatabase):
        self.database = database
        self.customers = database["customers"]
        self.deliveries = database["deliveries"]
        self.payments = database["payments"]

    async def list_customers(self, supplier_id: ObjectId, search: str = "") -> list[dict]:
        query: dict = {"supplier_id": supplier_id}
        if search:
            query["$or"] = [
                {"name": {"$regex": search, "$options": "i"}},
                {"mobile": {"$regex": search, "$options": "i"}},
            ]
        return await self.customers.find(
            query,
            {"name": 1, "mobile": 1, "status": 1, "milk_type": 1, "created_at": 1},
        ).sort("name", 1).to_list(length=500)

    async def customer_report(self, supplier_id: ObjectId, customer: dict, today: date) -> dict:
        start_date = today - timedelta(days=44)
        start_dt = date_as_datetime(start_date)
        end_dt = date_as_datetime(today + timedelta(days=1))
        customer_id = customer["_id"]

        opening_billed = 0
        async for record in self.deliveries.aggregate([
            {"$match": {"supplier_id": supplier_id, "customer_id": customer_id, "delivery_date": {"$lt": start_dt}}},
            {"$group": {"_id": None, "total": {"$sum": {"$round": [{"$multiply": [{"$ifNull": ["$amount", 0]}, 100]}, 0]}}}},
        ]):
            opening_billed = int(record.get("total") or 0)

        opening_paid = 0
        async for record in self.payments.aggregate([
            {"$match": {"supplier_id": supplier_id, "customer_id": customer_id, "payment_date": {"$lt": start_dt}}},
            {"$group": {"_id": None, "total": {"$sum": {"$ifNull": ["$amount_paise", {"$round": [{"$multiply": [{"$ifNull": ["$amount", 0]}, 100]}, 0]}]}}}},
        ]):
            opening_paid = int(record.get("total") or 0)

        customer_opening_paise = max(to_paise(customer.get("opening_balance")), 0)
        opening_balance = max(customer_opening_paise + opening_billed - opening_paid, 0)
        daily: dict[str, dict] = {}
        cursor = start_date
        while cursor <= today:
            key = cursor.isoformat()
            daily[key] = {
                "date": key,
                "milk_quantity_liters": 0.0,
                "milk_amount_paise": 0,
                "paid_paise": 0,
                "delivery_count": 0,
                "payments": [],
            }
            cursor += timedelta(days=1)

        async for delivery in self.deliveries.find(
            {"supplier_id": supplier_id, "customer_id": customer_id, "delivery_date": {"$gte": start_dt, "$lt": end_dt}},
            {"delivery_date": 1, "quantity": 1, "amount": 1, "milk_type": 1},
        ):
            value = delivery.get("delivery_date")
            day = value.date().isoformat() if hasattr(value, "date") else str(value)[:10]
            row = daily.get(day)
            if row is not None:
                row["milk_quantity_liters"] = round(row["milk_quantity_liters"] + float(delivery.get("quantity") or 0), 3)
                row["milk_amount_paise"] += to_paise(delivery.get("amount"))
                row["delivery_count"] += 1

        async for payment in self.payments.find(
            {"supplier_id": supplier_id, "customer_id": customer_id, "payment_date": {"$gte": start_dt, "$lt": end_dt}},
            {"payment_date": 1, "amount": 1, "amount_paise": 1, "payment_method": 1, "transaction_reference": 1},
        ):
            value = payment.get("payment_date")
            day = value.date().isoformat() if hasattr(value, "date") else str(value)[:10]
            row = daily.get(day)
            if row is not None:
                amount_paise = int(payment["amount_paise"]) if payment.get("amount_paise") is not None else to_paise(payment.get("amount"))
                row["paid_paise"] += amount_paise
                row["payments"].append({
                    "amount_paise": amount_paise,
                    "payment_method": payment.get("payment_method", ""),
                    "transaction_reference": payment.get("transaction_reference", ""),
                })

        balance_paise = opening_balance
        rows = []
        total_milk_liters = 0.0
        total_milk_amount_paise = 0
        total_paid_paise = 0
        for row in daily.values():
            balance_paise = max(balance_paise + row["milk_amount_paise"] - row["paid_paise"], 0)
            row["milk_amount"] = round_rupees(row["milk_amount_paise"] / 100)
            row["paid_amount"] = round_rupees(row["paid_paise"] / 100)
            row["remaining_balance_paise"] = balance_paise
            row["remaining_balance"] = round_rupees(balance_paise / 100)
            total_milk_liters += row["milk_quantity_liters"]
            total_milk_amount_paise += row["milk_amount_paise"]
            total_paid_paise += row["paid_paise"]
            rows.append(row)

        return {
            "customer": {
                "id": str(customer_id),
                "name": customer.get("name", ""),
                "mobile": customer.get("mobile", ""),
                "address": customer.get("address", ""),
                "status": customer.get("status", "active"),
                "milk_type": customer.get("milk_type", ""),
            },
            "period_start": start_date.isoformat(),
            "period_end": today.isoformat(),
            "opening_balance_paise": opening_balance,
            "opening_balance": round_rupees(opening_balance / 100),
            "total_milk_liters": round(total_milk_liters, 3),
            "total_milk_amount_paise": total_milk_amount_paise,
            "total_milk_amount": round_rupees(total_milk_amount_paise / 100),
            "total_paid_paise": total_paid_paise,
            "total_paid": round_rupees(total_paid_paise / 100),
            "closing_balance_paise": balance_paise,
            "closing_balance": round_rupees(balance_paise / 100),
            "days": rows,
        }
