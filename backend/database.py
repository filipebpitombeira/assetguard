import json
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import DateTime, String, select
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class Document(Base):
    __tablename__ = "assetguard_documents"

    collection: Mapped[str] = mapped_column(String(64), primary_key=True)
    document_id: Mapped[str] = mapped_column(String(255), primary_key=True)
    data: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class UpdateResult:
    def __init__(self, matched_count):
        self.matched_count = matched_count


class DeleteResult:
    def __init__(self, deleted_count):
        self.deleted_count = deleted_count


def matches(document, query):
    for key, expected in query.items():
        actual = document.get(key)
        if isinstance(expected, dict):
            for operator, value in expected.items():
                if operator == "$gte" and not (actual is not None and actual >= value):
                    return False
                if operator == "$lte" and not (actual is not None and actual <= value):
                    return False
        elif actual != expected:
            return False
    return True


def project(document, projection):
    result = dict(document)
    if not projection:
        return result
    excluded = {key for key, value in projection.items() if value == 0}
    included = {key for key, value in projection.items() if value == 1}
    if included:
        return {key: result[key] for key in included if key in result}
    return {key: value for key, value in result.items() if key not in excluded}


class Cursor:
    def __init__(self, collection, query, projection):
        self.collection = collection
        self.query = query
        self.projection = projection
        self.sort_field = None
        self.sort_direction = 1
        self.skip_count = 0
        self.limit_count = None

    def sort(self, field, direction=1):
        self.sort_field = field
        self.sort_direction = direction
        return self

    def skip(self, count):
        self.skip_count = count
        return self

    def limit(self, count):
        self.limit_count = count
        return self

    async def to_list(self, length=None):
        documents = [doc for doc in await self.collection.all() if matches(doc, self.query)]
        if self.sort_field:
            documents.sort(key=lambda doc: doc.get(self.sort_field) or "", reverse=self.sort_direction < 0)
        documents = documents[self.skip_count:]
        if self.limit_count is not None:
            documents = documents[:self.limit_count]
        elif length is not None:
            documents = documents[:length]
        return [project(doc, self.projection) for doc in documents]


class Collection:
    def __init__(self, store, name):
        self.store = store
        self.name = name

    async def all(self):
        async with self.store.session_factory() as session:
            result = await session.execute(select(Document.data).where(Document.collection == self.name))
            return [row[0] for row in result.all()]

    def find(self, query=None, projection=None):
        return Cursor(self, query or {}, projection)

    async def find_one(self, query, projection=None):
        for document in await self.all():
            if matches(document, query):
                return project(document, projection)
        return None

    async def insert_one(self, document):
        document = json.loads(json.dumps(document, default=str))
        async with self.store.session_factory() as session:
            session.add(Document(collection=self.name, document_id=document["id"], data=document, created_at=datetime.now(timezone.utc)))
            await session.commit()

    async def update_one(self, query, update_doc):
        async with self.store.session_factory() as session:
            result = await session.execute(select(Document).where(Document.collection == self.name))
            for row in result.scalars():
                if matches(row.data, query):
                    data = dict(row.data)
                    data.update(update_doc.get("$set", {}))
                    row.data = json.loads(json.dumps(data, default=str))
                    await session.commit()
                    return UpdateResult(1)
        return UpdateResult(0)

    async def delete_one(self, query):
        return await self.delete_many(query, many=False)

    async def delete_many(self, query, many=True):
        async with self.store.session_factory() as session:
            result = await session.execute(select(Document).where(Document.collection == self.name))
            deleted = 0
            for row in result.scalars().all():
                if matches(row.data, query):
                    await session.delete(row)
                    deleted += 1
                    if not many:
                        break
            if deleted:
                await session.commit()
            return DeleteResult(deleted)

    async def count_documents(self, query):
        return sum(1 for document in await self.all() if matches(document, query))

    async def create_index(self, *args, **kwargs):
        return None


class PostgresDocumentStore:
    def __init__(self, url):
        self.engine = create_async_engine(url, pool_pre_ping=True)
        self.session_factory = async_sessionmaker(self.engine, expire_on_commit=False)

    def __getattr__(self, name):
        if name.startswith("_"):
            raise AttributeError(name)
        return Collection(self, name)

    async def init(self):
        async with self.engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)

    async def close(self):
        await self.engine.dispose()
