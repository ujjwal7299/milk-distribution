import asyncio
import getpass
import os
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if not (Path.cwd() / ".env").exists() and (BACKEND_DIR / ".env").exists():
    os.chdir(BACKEND_DIR)
sys.path.insert(0, str(BACKEND_DIR))

import bcrypt
from bson import ObjectId

from config.database import close_database, get_database


async def find_supplier(suppliers_col, identifier: str) -> dict | None:
    cleaned = identifier.strip()
    if not cleaned:
        return None
    if "@" in cleaned:
        return await suppliers_col.find_one({"email": cleaned.lower()})

    normalized_mobile = re.sub(r"[^0-9+]", "", cleaned)
    if normalized_mobile:
        supplier = await suppliers_col.find_one({"mobile": normalized_mobile})
        if supplier is not None:
            return supplier

    try:
        return await suppliers_col.find_one({"_id": ObjectId(cleaned)})
    except Exception:
        return None


async def update_supplier_password(suppliers_col, supplier_id, new_password: str) -> None:
    password_hash = bcrypt.hashpw(new_password.encode(), bcrypt.gensalt()).decode()
    await suppliers_col.update_one(
        {"_id": supplier_id},
        {
            "$set": {"password_hash": password_hash, "updated_at": datetime.now(timezone.utc)},
            "$inc": {"token_version": 1},
        },
    )


async def main() -> None:
    identifier = sys.argv[1].strip() if len(sys.argv) > 1 else input("Enter supplier email or mobile number: ").strip()
    if not identifier:
        print("Email or mobile number is required.", file=sys.stderr)
        raise SystemExit(1)

    database = get_database()
    try:
        suppliers = database["suppliers"]
        supplier = await find_supplier(suppliers, identifier)
        if supplier is None:
            print("Supplier account not found.", file=sys.stderr)
            raise SystemExit(1)

        print(f"Found supplier: {supplier.get('full_name', '')} ({supplier.get('email', '')} / {supplier.get('mobile', '')})")
        password = getpass.getpass("Enter new password (min 8 characters): ")
        confirm = getpass.getpass("Confirm new password: ")

        if password != confirm:
            print("Passwords do not match.", file=sys.stderr)
            raise SystemExit(1)
        if len(password.encode()) < 8 or len(password.encode()) > 72:
            print("Password must be between 8 and 72 bytes.", file=sys.stderr)
            raise SystemExit(1)

        await update_supplier_password(suppliers, supplier["_id"], password)
        print("Password updated successfully. Existing sessions have been revoked.")
    finally:
        await close_database()


if __name__ == "__main__":
    asyncio.run(main())
