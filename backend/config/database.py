from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from config.settings import get_settings


class Database:
    client: AsyncIOMotorClient | None = None


_db = Database()


def get_client() -> AsyncIOMotorClient:
    if _db.client is None:
        settings = get_settings()
        _db.client = AsyncIOMotorClient(
            settings.mongodb_uri,
            minPoolSize=2,
            maxPoolSize=20,
            serverSelectionTimeoutMS=5000,
        )
    return _db.client


def get_database() -> AsyncIOMotorDatabase:
    settings = get_settings()
    return get_client()[settings.mongodb_database]


async def close_database() -> None:
    if _db.client is not None:
        _db.client.close()
        _db.client = None
