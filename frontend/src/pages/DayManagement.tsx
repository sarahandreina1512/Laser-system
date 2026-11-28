import { useMutation, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { CheckCircle2, UserX } from "lucide-react";
import { useState } from "react";
import { api, apiError, type Appt } from "../api";
import { NoShowModal } from "../components/ApptFlows";
import { bs, useAppts, useNames, usd } from "../data";
import { useAuth, useToast } from "../store";
import { Banner, Button, Card, EmptyState, Modal, StatusBadge, inputCls } from "../ui";

type Tab = "next" | "done" | "no";
const TABS: { id: Tab; label: string; match: (a: Appt) => boolean }[] = [
  { id: "next", label: "Próximas", match: (a) => a.status === "Programada" || a.status === "Confirmada" },
  { id: "done", label: "Atendidas", match: (a) => a.status === "Atendida" },
  { id: "no", label: "No asistió", match: (a) => a.status === "No asistió" || a.status === "Reagendada" },
];

export default function DayManagement() {
  const today = format(new Date(), "yyyy-MM-dd");
  const [tab, setTab] = useState<Tab>("next");
  const [modal, setModal] = useState<{ kind: "attend" | "noshow"; a: Appt } | null>(null);
  const q = useAppts({ date: today });
  const names = useNames();
  const list = (q.data ?? []).filter((a) => a.status !== "Cancelada");

  return (
    <div className={`mx-auto max-w-2xl transition-opacity duration-300 ${q.isFetching ? "opacity-70" : ""}`}>
      <h1 className="mb-1 flex items-center gap-2"><CheckCircle2 size={24} strokeWidth={1.5} />Gestión del día</h1>
      <p className="mb-4 text-xs capitalize">{format(new Date(), "EEEE d 'de' MMMM yyyy", { locale: es })}</p>
      <div className="mb-4 flex border-b border-beige">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`border-b-2 px-4 py-2 ${tab === t.id ? "border-olive font-semibold text-olive" : "border-transparent"}`}>
            {t.label} ({list.filter(t.match).length})</button>))}
      </div>
      <div className="space-y-3">
        {list.filter(TABS.find((t) => t.id === tab)!.match).map((a) => (
          <Card key={a.id} className="p-4">
            <div className="flex items-start justify-between gap-2">
              <div><p className="text-lg font-semibold text-olive">{format(parseISO(a.start_at), "HH:mm")} · {a.client_name}</p>
                <p className="text-xs">{a.zones.join(", ")} · {names.cubicle(a.cubicle_id)} · {names.worker(a.worker_id)}</p></div>
              <StatusBadge status={a.status} />
            </div>
            <p className="mt-2 font-semibold text-olive">{usd(a.price_usd)}{a.price_bs != null && <span className="font-normal text-ink"> · {bs(a.price_bs)}</span>}</p>
            {a.rescheduled_to && <p className="mt-1 text-xs text-terracotta">↳ Reagendada → {format(parseISO(a.rescheduled_to.start_at), "dd/MM")}</p>}
            {tab === "next" && (
              <div className="mt-3 grid grid-cols-2 gap-3">
                <Button variant="primary" className="py-3 text-base" onClick={() => setModal({ kind: "attend", a })}><CheckCircle2 size={20} strokeWidth={1.5} />Asistió</Button>
                <Button variant="ghost" className="border-terracotta/40 py-3 text-base text-terracotta hover:bg-terracotta/10" onClick={() => setModal({ kind: "noshow", a })}><UserX size={20} strokeWidth={1.5} />No asistió</Button>
              </div>)}
          </Card>))}
        {q.data && list.filter(TABS.find((t) => t.id === tab)!.match).length === 0 && <EmptyState icon={<CheckCircle2 />} text="Nada por aquí por ahora." />}
      </div>
      {modal?.kind === "attend" && <AttendModal a={modal.a} onClose={() => setModal(null)} />}
      {modal?.kind === "noshow" && <NoShowModal a={modal.a} onClose={() => setModal(null)} />}
    </div>
  );
}

export function AttendModal({ a, onClose }: { a: Appt; onClose: () => void }) {
  const isAdmin = useAuth((s) => s.role) === "admin", qc = useQueryClient(), toast = useToast((t) => t.show);
  const [price, setPrice] = useState(String(a.price_usd)), [rate, setRate] = useState(String(a.bcv_rate ?? "")), [obs, setObs] = useState("");
  const [err, setErr] = useState("");
  const total = Number(price) * Number(rate);
  const save = useMutation({
    mutationFn: () => api.post(`/appointments/${a.id}/attend`, {
      price_usd: Number(price), observations: obs || null,
      ...(isAdmin && rate && Number(rate) !== a.bcv_rate ? { bcv_rate: Number(rate) } : {})
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["appts"] }); toast("ok", "Cambio registrado"); onClose(); },
    onError: (e) => setErr(apiError(e).message),
  });
  return (
    <Modal title="Asistió" onClose={onClose} footer={<><Button variant="text" onClick={onClose}>Cancelar</Button>
      <Button variant="primary" disabled={save.isPending || !(Number(price) >= 0) || price === ""} onClick={() => save.mutate()}>Guardar</Button></>}>
      <div className="space-y-3">
        {err && <Banner text={err} />}
        <label className="block"><span className="mb-1 block text-xs">Precio USD</span>
          <input className={inputCls} type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        <label className="block"><span className="mb-1 block text-xs">Tasa BCV {isAdmin ? "" : "(solo un administrador puede editarla)"}</span>
          <input className={inputCls} type="number" min="0" step="0.0001" value={rate} readOnly={!isAdmin} disabled={!isAdmin} onChange={(e) => setRate(e.target.value)} /></label>
        <p className="text-xs">Conversión Bs.: <span className="font-semibold text-olive">{total > 0 ? bs(total) : "—"}</span></p>
        <label className="block"><span className="mb-1 block text-xs">Observaciones</span>
          <textarea className={inputCls} rows={3} value={obs} onChange={(e) => setObs(e.target.value)} /></label>
      </div>
    </Modal>
  );
}