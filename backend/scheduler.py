"""Tarea diaria del BCV (APScheduler). Corre dentro del proceso de la API; ver README para varios workers."""
import logging
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

from app.config import settings
from app.db import SessionLocal, commit_and_notify
from app.services.bcv import SyncResult, sync_today

log = logging.getLogger("aura.bcv")
MAX_ATTEMPTS, RETRY_MINUTES = 4, 15
scheduler: AsyncIOScheduler | None = None


async def bcv_job(attempt: int = 1) -> None:
    """Sincroniza la tasa; si la API falla, reintenta cada 15 min (hasta 4 intentos) y deja la última tasa conocida."""
    result: SyncResult | None = None
    try:
        async with SessionLocal() as session:
            result = await sync_today(session)
            await commit_and_notify(session)  # avisa en vivo a las pantallas abiertas
    except Exception:
        log.exception("BCV: error inesperado en la tarea diaria")
    log.info("BCV: intento %s -> %s %s", attempt, result.status if result else "error", result.rate if result else "")
    if (result is None or result.status == "failed") and scheduler and attempt < MAX_ATTEMPTS:
        when = datetime.now(ZoneInfo(settings.BCV_TIMEZONE)) + timedelta(minutes=RETRY_MINUTES)
        scheduler.add_job(bcv_job, "date", run_date=when, args=[attempt + 1], id="bcv-retry", replace_existing=True)


def _parse_times(raw: str) -> list[tuple[int, int]]:
    out = []
    for item in raw.split(","):
        hh, mm = item.strip().split(":")
        if not (0 <= int(hh) < 24 and 0 <= int(mm) < 60):
            raise ValueError(f"Hora inválida en BCV_SYNC_TIMES: {item!r}")
        out.append((int(hh), int(mm)))
    return out


def start_scheduler() -> AsyncIOScheduler | None:
    global scheduler
    if not settings.SCHEDULER_ENABLED:
        return None
    if not settings.BCV_API_URL:
        log.info("BCV_API_URL vacío: no se programa la tarea diaria (el admin carga la tasa a mano)")
        return None
    tz = ZoneInfo(settings.BCV_TIMEZONE)
    scheduler = AsyncIOScheduler(timezone=tz)
    for hh, mm in _parse_times(settings.BCV_SYNC_TIMES):
        scheduler.add_job(bcv_job, CronTrigger(hour=hh, minute=mm, timezone=tz), id=f"bcv-{hh:02d}:{mm:02d}",
                          max_instances=1, coalesce=True, misfire_grace_time=3600, replace_existing=True)
    scheduler.add_job(bcv_job, "date", run_date=datetime.now(tz) + timedelta(seconds=5), id="bcv-startup")  # al arrancar: recupera lo perdido
    scheduler.start()
    return scheduler