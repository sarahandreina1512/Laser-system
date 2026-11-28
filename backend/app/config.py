from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    # --- Base de datos (Supabase = PostgreSQL gestionado) ---
    DATABASE_URL: str = "sqlite+aiosqlite:///./aura.db"  # SQLite solo en desarrollo
    DIRECT_URL: str = ""  # opcional: conexión directa o session pooler (5432) para migraciones de Alembic
    SUPABASE_URL: str = ""
    SUPABASE_KEY: str = ""
    # --- Seguridad ---
    JWT_SECRET: str = "dev-secret-change-me"
    ACCESS_MINUTES: int = 30
    REFRESH_DAYS: int = 7
    # --- Tasa BCV ---
    BCV_API_URL: str = ""
    BCV_JSON_PATH: str = ""  # ruta a la tasa en el JSON (ej. "promedio"); vacío = autodetectar
    BCV_TIMEZONE: str = "America/Caracas"
    BCV_SYNC_TIMES: str = "08:00,17:30"  # HH:MM separadas por coma, en BCV_TIMEZONE
    SCHEDULER_ENABLED: bool = True


settings = Settings()