from datetime import date, datetime, time, timedelta
from app.services.occupancy import occupancy
from tests.test_phase2 import DAY, body, env  # noqa: F401


def test_occupancy_windows_and_clipping():
    iv = [(datetime(2026, 10, 5, 10), datetime(2026, 10, 5, 11, 30)), (datetime(2026, 10, 5, 12, 30), datetime(2026, 10, 5, 13, 30))]
    r = occupancy(date(2026, 10, 5), iv, time(9), time(18), 2)
    assert (r["total"]["capacity_min"], r["total"]["booked_min"], r["total"]["pct"]) == (1080, 150, 14)
    assert r["morning"]["pct"] == 25 and r["afternoon"]["pct"] == 5   # la cita de 12:30 se reparte entre turnos


def test_occupancy_without_resources_is_none():
    assert occupancy(date(2026, 10, 5), [], time(9), time(18), 0)["total"]["pct"] is None


async def test_week_endpoint(env):
    c, A, W, ids = env
    await c.post("/appointments", json=body(ids[0]), headers=W)   # 90 min a las 10:00
    monday = DAY.date() - timedelta(days=DAY.weekday())
    r = await c.get("/dashboard/week", params={"start": monday}, headers=W)
    days = r.json()["days"]
    d = next(x for x in days if x["date"] == DAY.date().isoformat())
    assert len(days) == 7 and d["appointments"] == 1 and d["resources"] == 2
    assert (d["total"]["pct"], d["morning"]["pct"], d["afternoon"]["pct"]) == (8, 19, 0)
    o = (await c.get("/options", headers=W)).json()
    assert o["cubicles_total"] == 2 and o["business_hours"] == {"open": "09:00", "close": "18:00"}
    assert [c["capacity"] for c in o["cubicle_info"]] == [1, 1] and all(c["active"] for c in o["cubicle_info"])