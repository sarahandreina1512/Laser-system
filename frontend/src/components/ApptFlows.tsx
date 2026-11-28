import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addDays, format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { useEffect, useState } from "react";
import { api, apiError, type Appt } from "../api";
import { useToast } from "../store";
import { Banner, Button, Modal, inputCls } from "../ui";

const chip = (on: boolean, label: string, onClick: () => void) => (
    <button key={label} onClick={onClick}
        className={`rounded-full border px-3 py-1 text-xs ${on ? "border-olive bg-olive text-bone" : "border-beige bg-bone text-olive"}`}>
        {label}
    </button>);

function SlotPicker({ date, setDate, duration, slot, setSlot }: {
    date: string; setDate: (d: string) => void; duration: number;
    slot: string | null; setSlot: (s: string | null) => void;
}) {
    const av = useQuery({
        queryKey: ["av", date, duration],
        enabled: !!date,
        queryFn: async () => (await api.get<{ slots: { start_at: string }[]; nearby_dates: string[] }>(
            "/appointments/availability", { params: { date, duration } })).data,
    });
    return (
        <>
            <label className="block"><span className="mb-1 block text-xs">Fecha</span>
                <input type="date" className={inputCls} value={date} min={format(new Date(), "yyyy-MM-dd")}
                    onChange={(e) => { setDate(e.target.value); setSlot(null); }} /></label>
            {av.data && (av.data.slots.length > 0
                ? <div className="flex flex-wrap gap-2">{av.data.slots.map((s) => chip(slot === s.start_at, format(parseISO(s.start_at), "HH:mm"), () => setSlot(s.start_at)))}</div>
                : <div><p className="mb-2 text-xs">No hay huecos ese día. Fechas cercanas:</p>
                    <div className="flex flex-wrap gap-2">{av.data.nearby_dates.map((d) => chip(false, format(parseISO(d), "EEE d MMM", { locale: es }), () => { setDate(d); setSlot(null); }))}</div></div>)}
        </>
    );
}

/** Reagendar: mismos datos, cualquier fecha; sugiere +21 días a la misma hora. */
export function RescheduleModal({ a, onClose }: { a: Appt; onClose: () => void }) {
    const qc = useQueryClient(), toast = useToast((t) => t.show);
    const [date, setDate] = useState<string>(format(addDays(parseISO(a.start_at), 21), "yyyy-MM-dd"));
    const [slot, setSlot] = useState<string | null>(null);
    const [err, setErr] = useState("");
    const sameHour = format(parseISO(a.start_at), "HH:mm");

    const av = useQuery({
        queryKey: ["av", date, a.duration_min],
        enabled: !!date,
        queryFn: async () => (await api.get<{ slots: { start_at: string }[]; nearby_dates: string[] }>(
            "/appointments/availability", { params: { date, duration: a.duration_min } })).data,
    });
    useEffect(() => {
        if (!av.data) return;
        const exact = av.data.slots.find((s) => format(parseISO(s.start_at), "HH:mm") === sameHour);
        setSlot(exact?.start_at ?? null);
    }, [av.data, sameHour]);

    const create = useMutation({
        mutationFn: () => api.post(`/appointments/${a.id}/reschedule`, { new_start_at: slot }),
        onSuccess: () => { qc.invalidateQueries({ queryKey: ["appts"] }); toast("ok", "Cita reagendada"); onClose(); },
        onError: (e) => setErr(apiError(e).message),
    });

    return (
        <Modal title="Reagendar cita" onClose={onClose}
            footer={<><Button variant="text" onClick={onClose}>Cancelar</Button>
                <Button variant="primary" disabled={!slot || create.isPending} onClick={() => create.mutate()}>Crear cita enlazada</Button></>}>
            <div className="space-y-3">
                {err && <Banner text={err} />}
                <p className="rounded-ctl bg-bone p-3 text-xs">
                    Se conservan los datos de {a.client_name}: {a.duration_min} min, {a.zones.join(", ")} y el mismo precio.
                    Se sugiere <b>21 días después a la misma hora</b>; puedes elegir cualquier otra fecha.
                </p>
                <SlotPicker date={date} setDate={setDate} duration={a.duration_min} slot={slot} setSlot={setSlot} />
            </div>
        </Modal>
    );
}

/** No asistió: pregunta si reagendar; si sí, permite cualquier fecha; si no, solo marca. */
export function NoShowModal({ a, onClose }: { a: Appt; onClose: () => void }) {
    const qc = useQueryClient(), toast = useToast((t) => t.show);
    const [want, setWant] = useState<boolean | null>(null);
    const [date, setDate] = useState<string>(format(new Date(), "yyyy-MM-dd"));
    const [slot, setSlot] = useState<string | null>(null);
    const [err, setErr] = useState("");

    const mark = useMutation({
        mutationFn: () => api.post(`/appointments/${a.id}/mark-no-show`),
        onSuccess: () => { qc.invalidateQueries({ queryKey: ["appts"] }); toast("ok", "No asistió registrado"); onClose(); },
        onError: (e) => setErr(apiError(e).message),
    });
    const link = useMutation({
        mutationFn: () => api.post(`/appointments/${a.id}/no-show`, { new_start_at: slot }),
        onSuccess: () => { qc.invalidateQueries({ queryKey: ["appts"] }); toast("ok", "Cita enlazada creada"); onClose(); },
        onError: (e) => setErr(apiError(e).message),
    });

    return (
        <Modal title="No asistió" onClose={onClose}
            footer={<><Button variant="text" onClick={onClose}>Cancelar</Button>
                {want === false && <Button variant="primary" disabled={mark.isPending} onClick={() => mark.mutate()}>Solo marcar no asistió</Button>}
                {want === true && <Button variant="primary" disabled={!slot || link.isPending} onClick={() => link.mutate()}>Crear cita enlazada</Button>}
            </>}>
            <div className="space-y-3">
                {err && <Banner text={err} />}
                {want === null && (
                    <>
                        <Banner text={`¿Deseas reagendar a ${a.client_name}?`} />
                        <div className="flex gap-2">
                            <Button variant="primary" onClick={() => setWant(true)}>Sí, reagendar</Button>
                            <Button variant="ghost" onClick={() => setWant(false)}>No, solo marcar</Button>
                        </div>
                    </>
                )}
                {want === false && (
                    <p className="rounded-ctl bg-bone p-3 text-xs">
                        Se marcará la cita como <b>No asistió</b> sin crear una nueva. Podrás reagendarla después desde el calendario.
                    </p>
                )}
                {want === true && (
                    <>
                        <p className="rounded-ctl bg-bone p-3 text-xs">
                            Elige <b>cualquier fecha</b> (sin la restricción de 21 días, porque no asistió). Se creará una cita enlazada
                            con los mismos datos.
                        </p>
                        <SlotPicker date={date} setDate={setDate} duration={a.duration_min} slot={slot} setSlot={setSlot} />
                    </>
                )}
            </div>
        </Modal>
    );
}