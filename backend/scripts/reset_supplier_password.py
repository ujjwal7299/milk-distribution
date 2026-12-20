import asyncio
import getpass
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from bson import ObjectId

from config.database import get_database, close_database


async def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: python scripts/reset_supplier_password.py <supplier-email-or-id>", file=sys.stderr)
        raise SystemExit(1)

    import bcrypt

    identifier = sys.argv[1].strip()
    database = get_database()
    suppliers = database["suppliers"]

    if "@" in identifier:
        supplier = await suppliers.find_one({"email": identifier.lower()})
    else:
        try:
            supplier = await suppliers.find_one({"_id": ObjectId(identifier)})
        except Exception:
            supplier = None

    if supplier is None:
        print("Supplier account not found.", file=sys.stderr)
        await close_database()
        raise SystemExit(1)

    password = getpass.getpass("Enter new password: ")
    if len(password.encode()) < 8:
        print("Password must contain at least 8 characters.", file=sys.stderr)
        await close_database()
        raise SystemExit(1)

    password_hash = bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()
    await suppliers.update_one(
        {"_id": supplier["_id"]},
        {"$set": {"password_hash": password_hash, "updated_at": datetime.now(timezone.utc)}, "$inc": {"token_version": 1}},
    )
    print("Password reset completed. Existing sessions have been revoked.")
    await close_database()


if __name__ == "__main__":
    asyncio.run(main())
