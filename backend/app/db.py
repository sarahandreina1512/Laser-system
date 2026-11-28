from collections.abc import AsyncIterator
from typing import Any
from uuid import uuid4

from sqlalchemy.engine import URL, make_url
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy.pool import NullPool

from app.config import settings
from app.realtime import hub


def db_options(url: str) -> tuple[URL, dict[str, Any]]:
    """Normaliza la URL y calcula los argumentos del motor (SSL y pooler de Supabase).

    - `postgres://` y `postgresql://` se convierten a `postgresql+asyncpg://` (así las copias del panel de Supabase funcionan).
    - Supabase exige SSL y a veces añade `?sslmode=` / `?pgbouncer=true`, que asyncpg no entiende: se quitan y se pasa `ssl`.
    - Pooler en modo transacción (puerto 6543): sin sentencias preparadas y sin pool propio (NullPool).
    """
    u = make_url(url)
    if u.drivername in ("postgres", "postgresql"):
        u = u.set(drivername="postgresql+asyncpg")
    query = dict(u.query)
    sslmode = query.pop("sslmode", None)
    query.pop("pgbouncer", None)
    u = u.set(query=query)
    if u.get_backend_name() != "postgresql":
        return u, {}  # SQLite (desarrollo y tests)
    host = u.host or ""
    connect_args: dict[str, Any] = {}
    if sslmode not in (None, "disable") or "supabase" in host:
        connect_args["ssl"] = "require"
    if "pooler.supabase.com" in host or u.port == 6543:
        connect_args.update(statement_cache_size=0, prepared_statement_cache_size=0,
                            prepared_statement_name_func=lambda: f"__asyncpg_{uuid4()}__")
        return u, {"connect_args": connect_args, "poolclass": NullPool}
    return u, {"connect_args": connect_args, "pool_pre_ping": True}


def build_engine(url: str) -> AsyncEngine:
    u, kwargs = db_options(url)
    return create_async_engine(u, **kwargs)


engine = build_engine(settings.DATABASE_URL)
SessionLocal = async_sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


async def commit_and_notify(session: AsyncSession) -> None:
    """Commit y, solo después, aviso en vivo: los clientes nunca refrescan datos sin confirmar."""
    await session.commit()
    events = session.info.pop("events", None)
    if events:
        await hub.broadcast({"type": "changed", "entities": sorted(events)})


async def get_session() -> AsyncIterator[AsyncSession]:
    async with SessionLocal() as session:
        try:
            yield session
            await commit_and_notify(session)  # una transacción por petición (datos + audit_log)
        except Exception:
            await session.rollback()
            raise