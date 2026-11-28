"""Tasa BCV: lectura de la API configurada, sincronización diaria y consulta por fecha."""
import logging
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from typing import Any, Awaitable, Callable
from zoneinfo import ZoneInfo

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models import BcvRate
from app.repositories.base import AuditService

log = logging.getLogger("aura.bcv")
# Rutas probadas cuando BCV_JSON_PATH está vacío (DolarAPI usa "promedio"; otros proveedores, las demás).
CANDIDATES = ("promedio", "rate", "price", "usd", "monitors.usd.price", "data.promedio", "data.rate")
CENTS = Decimal("0.0001")


def today_ve() -> date:
    """Fecha de hoy en la zona del negocio (en un servidor UTC, `date.today()` cambia de día a las 20:00 en Caracas)."""
    return datetime.now(ZoneInfo(settings.BCV_TIMEZONE)).date()


def _walk(data: Any, path: str) -> Any:
    for part in path.split("."):
        data = data[int(part)] if isinstance(data, list) else data[part]
    return data


def _to_rate(value: Any) -> Decimal | None:
    try:
        text = str(value).strip()
        if "," in text and "." not in text:
            text = text.replace(",", ".")
        rate = Decimal(text)
        return rate if 0 < rate < 1_000_000 else None  # descarta ceros, NaN y valores absurdos
    except Exception:
        return None


def extract_rate(data: Any, path: str = "") -> Decimal | None:
    for p in ([path] if path else CANDIDATES):
        try:
            rate = _to_rate(_walk(data, p))
        except (KeyError, IndexError, ValueError, TypeError):
            continue
        if rate:
            return rate
    return None


async def fetch_remote() -> Decimal | None:
    """Consulta BCV_API_URL. Devuelve None si no está configurada, falla o no trae una tasa válida."""
    if not settings.BCV_API_URL:
        return None
    try:
        async with httpx.AsyncClient(timeout=10, follow_redirects=True) as client:
            resp = await client.get(settings.BCV_API_URL, headers={"Accept": "application/json"})
            resp.raise_for_status()
            rate = extract_rate(resp.json(), settings.BCV_JSON_PATH)
    except Exception as exc:
        log.warning("BCV: no se pudo consultar la API (%s)", exc)
        return None
    if rate is None:
        log.warning("BCV: la respuesta no trae una tasa válida; revisa BCV_JSON_PATH")
    return rate


async def rate_for(session: AsyncSession, day: date) -> BcvRate | None:
    """Tasa del día o la más reciente anterior (el BCV no publica fines de semana)."""
    return await session.scalar(select(BcvRate).where(BcvRate.date <= day).order_by(BcvRate.date.desc()))


async def upsert_rate(session: AsyncSession, day: date, rate: Decimal, source: str) -> BcvRate:
    row = await session.scalar(select(BcvRate).where(BcvRate.date == day))
    if row:
        row.rate, row.source = rate, source
    else:
        row = BcvRate(date=day, rate=rate, source=source)
        session.add(row)
    await session.flush()
    return row


@dataclass(frozen=True)
class SyncResult:
    status: str  # updated | unchanged | skipped_manual | failed
    rate: Decimal | None = None
    day: date | None = None


async def sync_today(session: AsyncSession, force: bool = False,
                     fetcher: Callable[[], Awaitable[Decimal | None]] | None = None) -> SyncResult:
    """Actualiza la tasa de hoy desde la API. Una tasa cargada a mano por el admin no se pisa (salvo force).
    Las citas ya creadas conservan la tasa con que se guardaron (RN-05)."""
    day = today_ve()
    current = await session.scalar(select(BcvRate).where(BcvRate.date == day))
    if current and current.source == "manual" and not force:
        return SyncResult("skipped_manual", current.rate, day)
    fetched = await (fetcher or fetch_remote)()
    if fetched is None:
        return SyncResult("failed", None, day)
    rate = fetched.quantize(CENTS)
    if current and current.source == "api" and current.rate == rate:
        return SyncResult("unchanged", rate, day)
    before = {"rate": str(current.rate), "source": current.source} if current else None
    row = await upsert_rate(session, day, rate, "api")
    AuditService(session, None).record("bcv_rates", row.id, "sync", before, {"rate": str(rate), "source": "api"})  # RN-08
    return SyncResult("updated", rate, day)