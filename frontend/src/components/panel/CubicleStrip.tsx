import { format, parseISO } from "date-fns";
import { Settings } from "lucide-react";
import { Link } from "react-router-dom";
import type { Appt, Options } from "../../api";

/** Estado en vivo y configuración de cada cubículo: Libre / En uso (en tratamiento) / Inactivo, citas de hoy y capacidad. */
export default function CubicleStrip({ info, appts, canConfigure }: { info: Options["cubicle_info"]; appts: Appt[]; canConfigure: boolean }) {
    const live = appts.filter((a) => a.status === "Programada" || a.status === "Confirmada");
    return (
        <div className="mb-4">
            <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-olive">Cubículos</h3>
                {canConfigure && <Link to="/cubiculos" className="flex items-center gap-1 text-xs text-olive underline"><Settings size={14} strokeWidth={1.5} />Configurar</Link>}
            </div>
            <div className="grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))" }}>
                {info.map((c) => {
                    const mine = appts.filter((a) => a.cubicle_id === c.id && a.status !== "Cancelada");
                    const inUse = live.some((a) => a.cubicle_id === c.id && a.flow_stage === "treatment");
                    const next = live.filter((a) => a.cubicle_id === c.id && a.flow_stage !== "treatment").sort((a, b) => a.start_at.localeCompare(b.start_at))[0];
                    const state = !c.active ? "Inactivo" : inUse ? "En uso" : "Libre";
                    const cls = !c.active ? "bg-gray-500/10 text-gray-500" : inUse ? "bg-olive text-bone" : "border border-olive/30 text-olive";
                    return (
                        <div key={c.id} className="rounded-ctl border border-beige bg-bone p-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <span className="truncate font-semibold text-olive">{c.name}</span>
                                <span className={`rounded-full px-2 py-0.5 text-[11px] ${cls}`}>{state}</span>
                            </div>
                            <p className="mt-1 text-xs text-gray-500">{mine.length} cita{mine.length === 1 ? "" : "s"} hoy · Cap. {c.capacity}</p>
                            {c.active && next && <p className="text-xs text-gray-500">Próxima {format(parseISO(next.start_at), "HH:mm")}</p>}
                        </div>);
                })}
            </div>
        </div>
    );
}