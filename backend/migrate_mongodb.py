"""Copia as colecoes do MongoDB antigo para PostgreSQL sem apagar a origem."""
import asyncio
import os
from datetime import datetime, timezone

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from sqlalchemy.dialects.postgresql import insert

from database import Document, PostgresDocumentStore

load_dotenv()
COLLECTIONS = ("users", "equipment", "warranties", "maintenance", "audit_logs", "files")


def parse_date(value):
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    if isinstance(value, str):
        try:
            parsed = datetime.fromisoformat(value)
            return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
        except ValueError:
            pass
    return datetime.now(timezone.utc)


async def migrate():
    source_client = AsyncIOMotorClient(os.environ["MONGO_URL"])
    source = source_client[os.environ["DB_NAME"]]
    target = PostgresDocumentStore(os.environ["DATABASE_URL"])
    await target.init()
    counts = {}
    try:
        async with target.session_factory() as session:
            for collection_name in COLLECTIONS:
                documents = await source[collection_name].find({}, {"_id": 0}).to_list(100000)
                for document in documents:
                    statement = insert(Document).values(
                        collection=collection_name,
                        document_id=document["id"],
                        data=document,
                        created_at=parse_date(document.get("created_at")),
                    ).on_conflict_do_update(
                        index_elements=[Document.collection, Document.document_id],
                        set_={"data": document},
                    )
                    await session.execute(statement)
                counts[collection_name] = len(documents)
            await session.commit()
    finally:
        await target.close()
        source_client.close()
    print(counts)


if __name__ == "__main__":
    asyncio.run(migrate())
