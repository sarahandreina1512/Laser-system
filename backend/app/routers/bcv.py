from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from app.db import get_session
from app.deps import require_staff
from app.services import bcv

router = APIRouter(prefix="/bcv", tags=["bcv"])


@router.get("/current")
async def current(s: AsyncSession = Depends(get_session), _=Depends(require_staff)):
    today = bcv.today_ve()
    row = await bcv.rate_for(s, today)
    if not row or row.date != today:  # la tarea diaria aún no corrió: intenta la API; si falla queda la última conocida
        await bcv.sync_today(s)
        row = await bcv.rate_for(s, today)
    if not row:
        raise HTTPException(404, detail={"code": "no_bcv_rate", "message": "Sin tasa disponible."})
    return {"date": row.date, "rate": row.rate, "source": row.source, "stale": row.date != today}