from sqlalchemy.pool import NullPool
from app.db import db_options


def test_supabase_transaction_pooler():
    u, kw = db_options("postgresql://postgres.abc:pw@aws-0-us-east-1.pooler.supabase.com:6543/postgres?sslmode=require&pgbouncer=true")
    assert u.drivername == "postgresql+asyncpg" and "sslmode" not in u.query and "pgbouncer" not in u.query
    assert kw["poolclass"] is NullPool
    args = kw["connect_args"]
    assert args["ssl"] == "require" and args["statement_cache_size"] == 0 and args["prepared_statement_cache_size"] == 0
    assert args["prepared_statement_name_func"]() != args["prepared_statement_name_func"]()  # nombres únicos


def test_supabase_direct_local_and_sqlite():
    u, kw = db_options("postgres://postgres:pw@db.abc.supabase.co:5432/postgres")
    assert u.drivername == "postgresql+asyncpg" and kw["connect_args"] == {"ssl": "require"} and kw["pool_pre_ping"] is True
    _, kw = db_options("postgresql+asyncpg://aura:aura@db:5432/aura")
    assert kw["connect_args"] == {}  # Postgres local (Docker): sin SSL
    u, kw = db_options("sqlite+aiosqlite:///./x.db")
    assert kw == {} and u.get_backend_name() == "sqlite"