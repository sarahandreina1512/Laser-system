import { useMutation, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { CalendarClock, CalendarDays, CheckCircle2, DoorOpen, Hourglass, LayoutDashboard, UserX } from "lucide-react";
import { useState, type ReactNode } from "react";
import { api, apiError, type Appt } from "../api";
import { NoShowModal, RescheduleModal } from "../components/ApptFlows";
import LaserGun from "../components/icons/LaserGun";
import CubicleStrip from "../components/panel/CubicleStrip";
import Timeline from "../components/panel/Timeline";
import WeekHeat from "../components/panel/Weekheat";
import { useAppts, useNames } from "../data";
import { useAuth, useToast } from "../store";
import { Button, Card } from "../ui";
import { AttendModal } from "./DayManagement";

type Col = "pending" | "reception" | "treatment" | "done";
const ic = { size: 20, strokeWidth: 1.5 };
// Etapas del flujo de atención; el acento de arriba se intensifica (beige → oliva) a medida que avanza el paciente.
const COLS: { id: Col; title: string; icon: ReactNode; top: string; empty: string }[] = [
  { id: "pending", title: "Por llegar / Agendadas", icon: <CalendarClock {...ic} />, top: "border-t-beige", empty: "Nadie por llegar" },
  { id: "reception", title: "En recepción / Espera", icon: <Hourglass {...ic} />, top: "border-t-olive/40", empty: "Sala de espera vacía" },
  { id: "treatment", title: "En tratamiento", icon: <LaserGun {...ic} />, top: "border-t-olive", empty: "Ninguna sesión en curso" },
  { id: "done", title: "Completado / Salida", icon: <CheckCircle2 {...ic} />, top: "border-t-olive/70", empty: "Aún no hay sesiones completadas" },
];
const stageOf = (a: Appt): Col => a.status === "Atendida" ? "done" : a.flow_stage === "treatment" ? "treatment" : a.flow_stage === "reception" ? "reception" : "pending";

function Kpi({ icon, label, value, sub, accent = false }: { icon: ReactNode; label: string; value: string | number; sub: string; accent?: boolean }) {
  return (
    <Card className="flex items-center justify-between gap-3 p-4">
      <div className="min-w-0">
        <p className="text-xs text-gray-500">{label}</p>
        <p className={`text-[28px] font-semibold leading-tight ${accent ? "text-terracotta" : "text-olive"}`}>{value}</p>
        <p className="truncate text-xs text-gray-500">{sub}</p>
      </div>
      <span className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-full ${accent ? "bg-terracotta/10 text-terracotta" : "bg-olive/10 text-olive"}`}>{icon}</span>
    </Card>);
}

export default function Dashboard() {
  const q = useAppts({ date: format(new Date(), "yyyy-MM-dd") });
  const names = useNames(), qc = useQueryClient(), toast = useToast((t) => t.show), isAdmin = useAuth((s) => s.role) === "admin";
  const [tab, setTab] = useState<"agenda" | "week">("agenda");
  const [flow, setFlow] = useState<{ kind: "attend" | "noshow" | "resched"; a: Appt } | null>(null);

  const today = (q.data ?? []).filter((a) => a.status !== "Cancelada");
  const board = today.filter((a) => ["Programada", "Confirmada", "Atendida"].includes(a.status));
  const done = today.filter((a) => a.status === "Atendida").length;
  const absent = today.filter((a) => a.status === "No asistió" || a.status === "Reagendada").length;
  const cubActive = names.options?.cubicles.length ?? 0, cubTotal = names.options?.cubicles_total ?? 0;
  const inUse = new Set(board.filter((a) => a.flow_stage === "treatment" && a.status !== "Atendida").map((a) => a.cubicle_id)).size;

  const stage = useMutation({
    mutationFn: (p: { id: number; stage: "reception" | "treatment" | null }) => api.post(`/appointments/${p.id}/stage`, { stage: p.stage }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["appts"] }), onError: (e) => toast("error", apiError(e).message),
  });
  const move = (a: Appt, s: "reception" | "treatment" | null) => stage.mutate({ id: a.id, stage: s });
  const sm = "px-3 py-1.5 text-xs";
  const actions = (a: Appt, col: Col) => ({
    pending: <><Button variant="primary" className={sm} onClick={() => move(a, "reception")} disabled={stage.isPending}>Llegó</Button>
      <Button variant="text" className={`${sm} text-terracotta`} onClick={() => setFlow({ kind: "noshow", a })}>No asistió</Button></>,
    reception: <><Button variant="primary" className={sm} onClick={() => move(a, "treatment")} disabled={stage.isPending}>Pasar a sala</Button>
      <Button variant="text" className={sm} onClick={() => move(a, null)}>Volver</Button></>,
    treatment: <><Button variant="primary" className={sm} onClick={() => setFlow({ kind: "attend", a })}>Finalizar</Button>
      <Button variant="text" className={sm} onClick={() => move(a, "reception")}>Volver</Button></>,
    done: <Button variant="text" className={sm} onClick={() => setFlow({ kind: "resched", a })}>Reagendar (+21 días)</Button>,
  })[col];

  return (
    <div>
      <div className="mb-5">
        <h1 className="flex items-center gap-2"><LayoutDashboard size={24} strokeWidth={1.5} />Panel</h1>
        <p className="text-xs capitalize text-gray-500">{format(new Date(), "EEEE d 'de' MMMM yyyy", { locale: es })}</p>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={<CalendarDays size={40} strokeWidth={1.5} />} label="Citas del día" value={today.length} sub="Programadas hoy" />
        <Kpi icon={<CheckCircle2 size={36} strokeWidth={1.5} />} label="Atendidas" value={done} sub="Completadas" />
        <Kpi accent icon={<UserX size={36} strokeWidth={1.5} />} label="No asistió" value={absent} sub="Ausencias" />
        <Kpi icon={<DoorOpen size={36} strokeWidth={1.5} />} label="Cubículos activos" value={`${cubActive} / ${cubTotal}`}
          sub={`${inUse} en uso · ${Math.max(0, cubActive - inUse)} libres`} />
      </div>

      <div className="mb-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {COLS.map((col) => {
          const items = board.filter((a) => stageOf(a) === col.id).sort((a, b) => a.start_at.localeCompare(b.start_at));
          return (
            <Card key={col.id} className={`overflow-hidden border-t-4 ${col.top}`}>
              <div className="flex items-center justify-between bg-bone px-3 py-2.5">
                <span className="flex items-center gap-2 text-sm font-semibold text-olive">{col.icon}{col.title}</span>
                <span className="rounded-full bg-beige/40 px-2.5 py-0.5 text-xs font-semibold text-olive">{items.length}</span>
              </div>
              <div className="max-h-[26rem] space-y-2 overflow-y-auto p-3">
                {items.length === 0 && <p className="py-4 text-center text-xs text-gray-500">{col.empty}</p>}
                {items.map((a) => (
                  <div key={a.id} className="rounded-ctl border border-beige/70 bg-bone p-2.5">
                    <p className="text-sm font-semibold text-olive">{format(parseISO(a.start_at), "HH:mm")} · {a.client_name}</p>
                    <p className="text-xs">{a.zones.join(", ")}</p>
                    <p className="text-xs text-gray-500">{names.cubicle(a.cubicle_id)} · {names.worker(a.worker_id)}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">{actions(a, col.id)}</div>
                  </div>))}
              </div>
            </Card>);
        })}
      </div>

      <Card className="overflow-hidden">
        <div className="flex border-b border-beige bg-bone px-2">
          {([["agenda", "Agenda de hoy"], ["week", "Ocupación semanal"]] as const).map(([id, label]) => (
            <button key={id} onClick={() => setTab(id)} className={`border-b-2 px-4 py-3 ${tab === id ? "border-olive font-semibold text-olive" : "border-transparent"}`}>{label}</button>))}
        </div>
        <div className="p-4">
          {tab === "agenda" ? (
            <>
              <CubicleStrip info={names.options?.cubicle_info ?? []} appts={today} canConfigure={isAdmin} />
              <Timeline appts={today} cubicles={names.options?.cubicles ?? []} open={names.options?.business_hours.open ?? "08:00"}
                close={names.options?.business_hours.close ?? "19:00"} cubicleName={names.cubicle} workerName={names.worker} />
            </>
          ) : <WeekHeat />}
        </div>
      </Card>

      {flow?.kind === "attend" && <AttendModal a={flow.a} onClose={() => setFlow(null)} />}
      {flow?.kind === "noshow" && <NoShowModal a={flow.a} onClose={() => setFlow(null)} />}
      {flow?.kind === "resched" && <RescheduleModal a={flow.a} onClose={() => setFlow(null)} />}
    </div>
  );
}