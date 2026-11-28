"""Activa Row Level Security en todas las tablas (solo PostgreSQL/Supabase).

Supabase expone el esquema `public` por su API REST (PostgREST) con la clave anónima. Sin RLS cualquiera con esa
clave podría leer o escribir las tablas. Con RLS y sin políticas, anon/authenticated no ven nada; la API de AURA
se conecta como dueño de las tablas (rol postgres), que no queda sujeto a RLS, y aplica su propio RBAC.
"""
from alembic import op

revision = "0003"
down_revision = "0002"

TABLES = ["users", "workers", "cubicles", "clients", "body_zones", "combos", "combo_zones", "appointments",
          "appointment_zones", "appointment_status_history", "bcv_rates", "audit_log", "settings", "alembic_version"]


def _is_postgres() -> bool:
    return op.get_bind().dialect.name == "postgresql"


def upgrade():
    if _is_postgres():
        for t in TABLES:
            op.execute(f'ALTER TABLE public."{t}" ENABLE ROW LEVEL SECURITY')


def downgrade():
    if _is_postgres():
        for t in TABLES:
            op.execute(f'ALTER TABLE public."{t}" DISABLE ROW LEVEL SECURITY')