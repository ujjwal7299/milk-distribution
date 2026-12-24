import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from config.database import get_database, close_database
from helpers.customer_balance_helper import ensure_customer_balances


COLLECTION_NAMES = [
    "suppliers", "customers", "milk_types", "deliveries", "payments",
    "monthly_bills", "supplier_settings",
]


async def main() -> None:
    database = get_database()
    await database.command("ping")
    existing = await database.list_collection_names()
    if "activity_logs" in existing:
        await database["activity_logs"].drop()
        existing.remove("activity_logs")
    for name in COLLECTION_NAMES:
        if name not in existing:
            await database.create_collection(name)

    await database["suppliers"].create_index("email", unique=True, name="unique_supplier_email")
    await database["suppliers"].create_index("mobile", unique=True, name="unique_supplier_mobile")
    await database["customers"].create_index([("supplier_id", 1), ("mobile", 1)], unique=True, name="supplier_customer_mobile")
    await database["customers"].create_index([("supplier_id", 1), ("status", 1), ("name", 1)])
    await database["customers"].create_index([("supplier_id", 1), ("name", 1)], name="supplier_customer_name")
    await database["milk_types"].create_index([("supplier_id", 1), ("name", 1)], unique=True)
    try:
        await database["deliveries"].drop_index("prevent_duplicate_delivery")
    except Exception:
        pass
    await database["deliveries"].create_index([
        ("supplier_id", 1), ("customer_id", 1), ("delivery_date", 1), ("delivery_slot", 1),
    ], unique=True, name="one_delivery_per_slot")
    await database["deliveries"].create_index([("supplier_id", 1), ("delivery_date", -1)], name="supplier_delivery_date")
    await database["payments"].create_index([("supplier_id", 1), ("customer_id", 1), ("payment_date", -1)])
    await database["payments"].create_index([("supplier_id", 1), ("payment_date", -1), ("created_at", -1)], name="supplier_payment_date_created")
    await database["monthly_bills"].create_index([("supplier_id", 1), ("customer_id", 1), ("billing_period", 1)], unique=True, name="unique_monthly_customer_bill")
    await database["supplier_settings"].create_index("supplier_id", unique=True)

    supplier_ids = await database["customers"].distinct("supplier_id")
    for supplier_id in supplier_ids:
        customers = await database["customers"].find({"supplier_id": supplier_id}).to_list(length=5000)
        await ensure_customer_balances(database, supplier_id, customers)

    print("Database collections, indexes, and customer balances initialized successfully.")
    await close_database()


if __name__ == "__main__":
    asyncio.run(main())
