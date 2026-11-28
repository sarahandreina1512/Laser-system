import asyncio
from alembic import context
from app.config import settings
from app.db import Base, build_engine
import app.models  # noqa: registra tablas

target_metadata = Base.metadata


def _run(conn):
    context.configure(connection=conn, target_metadata=target_metadata, compare_type=True)
    with context.begin_transaction():
        context.run_migrations()


async def main():
    engine = build_engine(settings.DIRECT_URL or settings.DATABASE_URL)  # DDL por conexión directa/session pooler
    async with engine.connect() as c:
        await c.run_sync(_run)
    await engine.dispose()

asyncio.run(main())