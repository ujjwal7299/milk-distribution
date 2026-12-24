from datetime import datetime, timezone
from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument

LEGACY_PAISE_FIELDS = ("total_billed_paise", "total_paid_paise", "due_paise")


def iso_date(value) -> str | None:
    if hasattr(value, "date"):
        return value.date().isoformat()
    if hasattr(value, "isoformat"):
        return value.isoformat()[:10]
    if isinstance(value, str) and value:
        return value[:10]
    return None


def round_rupees(value) -> float:
    return round(float(value or 0), 2)


def to_paise(value) -> int:
    return int(round(float(value or 0) * 100))


async def ensure_customer_balances(
    database: AsyncIOMotorDatabase,
    supplier_id: ObjectId,
    customers: list[dict],
) -> None:
    """Initialize or migrate global rupee balance fields directly on customers."""
    needs_init = [
        c for c in customers
        if "total_billed" not in c
        or "total_paid" not in c
        or "due_amount" not in c
        or "advance_amount" not in c
        or any(field in c for field in LEGACY_PAISE_FIELDS)
    ]
    if not needs_init:
        return

    needs_aggregation = [
        c for c in needs_init
        if ("total_billed" not in c and "total_billed_paise" not in c)
        or ("total_paid" not in c and "total_paid_paise" not in c)
    ]

    billed_map: dict[str, float] = {}
    paid_map: dict[str, tuple[float, datetime | None]] = {}

    if needs_aggregation:
        agg_ids = [c["_id"] for c in needs_aggregation]
        async for row in database["deliveries"].aggregate([
            {"$match": {"supplier_id": supplier_id, "customer_id": {"$in": agg_ids}}},
            {"$group": {"_id": "$customer_id", "billed": {"$sum": "$amount"}}},
        ]):
            billed_map[str(row["_id"])] = round_rupees(row.get("billed"))

        async for row in database["payments"].aggregate([
            {"$match": {"supplier_id": supplier_id, "customer_id": {"$in": agg_ids}}},
            {"$sort": {"payment_date": -1, "created_at": -1}},
            {"$group": {
                "_id": "$customer_id",
                "paid_paise": {
                    "$sum": {
                        "$ifNull": [
                            "$amount_paise",
                            {"$round": [{"$multiply": [{"$ifNull": ["$amount", 0]}, 100]}, 0]},
                        ]
                    }
                },
                "last_payment_date": {"$first": "$payment_date"},
            }},
        ]):
            paid_map[str(row["_id"])] = (round_rupees((row.get("paid_paise") or 0) / 100), row.get("last_payment_date"))

    for customer in needs_init:
        key = str(customer["_id"])
        if "total_billed" in customer:
            total_billed = max(round_rupees(customer["total_billed"]), 0.0)
        elif "total_billed_paise" in customer:
            total_billed = max(round_rupees((customer["total_billed_paise"] or 0) / 100), 0.0)
        else:
            total_billed = max(billed_map.get(key, 0.0), 0.0)

        if "total_paid" in customer:
            total_paid = max(round_rupees(customer["total_paid"]), 0.0)
            last_payment_date = customer.get("last_payment_date")
        elif "total_paid_paise" in customer:
            total_paid = max(round_rupees((customer["total_paid_paise"] or 0) / 100), 0.0)
            last_payment_date = customer.get("last_payment_date")
        else:
            total_paid, last_payment_date = paid_map.get(key, (0.0, None))
            total_paid = max(total_paid, 0.0)

        due_amount = round_rupees(max(total_billed - total_paid, 0.0))
        advance_amount = round_rupees(max(total_paid - total_billed, 0.0))
        fields = {
            "total_billed": total_billed,
            "total_paid": total_paid,
            "due_amount": due_amount,
            "advance_amount": advance_amount,
            "last_payment_date": last_payment_date,
        }
        unset_fields = {field: "" for field in LEGACY_PAISE_FIELDS if field in customer}
        update_doc: dict = {"$set": fields}
        if unset_fields:
            update_doc["$unset"] = unset_fields

        await database["customers"].update_one(
            {"_id": customer["_id"], "supplier_id": supplier_id},
            update_doc,
        )
        for field in LEGACY_PAISE_FIELDS:
            customer.pop(field, None)
        customer.update(fields)


async def apply_customer_balance_delta(
    database: AsyncIOMotorDatabase,
    supplier_id: ObjectId,
    customer_id: ObjectId,
    billed_delta: float = 0.0,
    paid_delta: float = 0.0,
    last_payment_date: datetime | None = None,
    refresh_last_payment: bool = False,
    customer: dict | None = None,
) -> dict | None:
    """Update customer rupee balance fields directly on the customers collection."""
    customers_col = database["customers"]
    if customer is None:
        customer = await customers_col.find_one({"_id": customer_id, "supplier_id": supplier_id})
    if not customer:
        return None

    await ensure_customer_balances(database, supplier_id, [customer])

    now = datetime.now(timezone.utc)
    billed_paise = max(to_paise(customer.get("total_billed")) + to_paise(billed_delta), 0)
    paid_paise = max(to_paise(customer.get("total_paid")) + to_paise(paid_delta), 0)
    due_paise = max(billed_paise - paid_paise, 0)
    advance_paise = max(paid_paise - billed_paise, 0)

    final_set: dict = {
        "total_billed": round_rupees(billed_paise / 100),
        "total_paid": round_rupees(paid_paise / 100),
        "due_amount": round_rupees(due_paise / 100),
        "advance_amount": round_rupees(advance_paise / 100),
        "updated_at": now,
    }

    if last_payment_date is not None:
        existing_last = customer.get("last_payment_date")
        if existing_last is None or (iso_date(last_payment_date) or "") >= (iso_date(existing_last) or ""):
            final_set["last_payment_date"] = last_payment_date
    elif refresh_last_payment:
        latest = await database["payments"].find(
            {"supplier_id": supplier_id, "customer_id": customer_id},
            {"payment_date": 1},
        ).sort([("payment_date", -1), ("created_at", -1)]).to_list(length=1)
        final_set["last_payment_date"] = latest[0].get("payment_date") if latest else None

    return await customers_col.find_one_and_update(
        {"_id": customer_id, "supplier_id": supplier_id},
        {"$set": final_set},
        return_document=ReturnDocument.AFTER,
    )
