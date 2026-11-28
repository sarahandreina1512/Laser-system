from decimal import Decimal
import pytest
from sqlalchemy import func, select
from app import models as m
from app.config import settings
from app.scheduler import start_scheduler
from app.services import bcv


def fetcher(value):
    async def f():
        return value
    return f


def test_extract_rate_variants():
    assert bcv.extract_rate({"fuente": "oficial", "promedio": 36.5}) == Decimal("36.5")          # DolarAPI
    assert bcv.extract_rate({"monitors": {"usd": {"price": "36,52"}}}) == Decimal("36.52")       # coma decimal
    assert bcv.extract_rate({"data": [{"x": 1}, {"rate": 40}]}, "data.1.rate") == Decimal("40")  # ruta explícita
    for bad in ({"promedio": 0}, {"promedio": "abc"}, {"promedio": "nan"}, {"promedio": 10**9}, [], {}):
        assert bcv.extract_rate(bad) is None


async def test_sync_creates_updates_and_respects_manual(client):
    async with client.session_factory() as s:
        r = await bcv.sync_today(s, fetcher=fetcher(Decimal("40.5")))
        assert (r.status, r.rate) == ("updated", Decimal("40.5"))
        await s.commit()
        assert (await bcv.sync_today(s, fetcher=fetcher(Decimal("40.5")))).status == "unchanged"
        assert (await bcv.sync_today(s, fetcher=fetcher(Decimal("41")))).status == "updated"
        await s.commit()
        await bcv.upsert_rate(s, bcv.today_ve(), Decimal("50"), "manual")   # tasa cargada por el admin
        await s.commit()
        assert (await bcv.sync_today(s, fetcher=fetcher(Decimal("60")))).status == "skipped_manual"
        assert (await bcv.sync_today(s, fetcher=fetcher(Decimal("60")), force=True)).status == "updated"
        assert (await bcv.sync_today(s, fetcher=fetcher(None), force=True)).status == "failed"   # API caída: no toca nada
        row = await bcv.rate_for(s, bcv.today_ve())
        assert row.rate == Decimal("60") and row.source == "api"
        await s.commit()
        n = await s.scalar(select(func.count()).select_from(m.AuditLog).where(m.AuditLog.action == "sync"))
        assert n == 3   # alta + cambio + forzado: toda escritura deja auditoría (RN-08)


async def test_scheduler_needs_flag_and_url(monkeypatch):
    monkeypatch.setattr(settings, "SCHEDULER_ENABLED", False)
    assert start_scheduler() is None
    monkeypatch.setattr(settings, "SCHEDULER_ENABLED", True)
    monkeypatch.setattr(settings, "BCV_API_URL", "")
    assert start_scheduler() is None


async def test_scheduler_registers_daily_jobs_and_validates_times(monkeypatch):
    monkeypatch.setattr(settings, "SCHEDULER_ENABLED", True)
    monkeypatch.setattr(settings, "BCV_API_URL", "https://example.test/rate")
    monkeypatch.setattr(settings, "BCV_SYNC_TIMES", "08:00, 17:30")
    sched = start_scheduler()
    try:
        assert {"bcv-08:00", "bcv-17:30", "bcv-startup"} <= {j.id for j in sched.get_jobs()}
    finally:
        sched.shutdown(wait=False)
    monkeypatch.setattr(settings, "BCV_SYNC_TIMES", "25:99")
    with pytest.raises(ValueError):
        start_scheduler()