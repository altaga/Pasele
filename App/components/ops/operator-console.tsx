"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Consent } from "@/components/ui/consent";
import { field, label as labelClass } from "@/components/ui/field";
import { Notice, SectionTitle } from "@/components/ui/shell";
import { Status } from "@/components/ui/status";
import { FaceCamera } from "@/components/face-camera";
import { EventsBoard } from "@/components/ops/events-board";
import { send, SENSITIVITY_LABEL, STATUS_LABEL, STATUS_TONE } from "@/lib/utils";

type Row = { id: string; name: string; sensitivity: string; status: string };

export function OperatorLogin() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await send("/api/operator/session", "POST", { password });
      location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className={labelClass} htmlFor="operator-password">
        Contraseña de operador
        <input
          id="operator-password"
          type="password"
          autoComplete="current-password"
          enterKeyHint="go"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={field}
        />
      </label>
      <Button type="submit">Entrar</Button>
      {error ? <Notice>{error}</Notice> : null}
    </form>
  );
}

function LockerRow({ row, onChange }: { row: Row; onChange: () => void }) {
  const [enrolling, setEnrolling] = useState(false);
  const [label, setLabel] = useState("");
  const [consent, setConsent] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const run = async (path: string, method: "POST" | "DELETE", done: string) => {
    try {
      await send(`/api/assets/${row.id}/${path}`, method);
      setMessage(done);
      onChange();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Error");
    }
  };

  const enroll = async (image: string) => {
    await send(`/api/assets/${row.id}/face/enroll`, "POST", { image, userLabel: label, consent });
    onChange();
    return "Persona autorizada registrada.";
  };

  return (
    <li className="space-y-4 rounded-card border border-line bg-surface p-4">
      <div>
        <p className="font-semibold">{row.name}</p>
        <p className="mt-0.5 text-sm text-muted">{SENSITIVITY_LABEL[row.sensitivity] ?? row.sensitivity}</p>
        <p className="mt-2">
          <Status tone={STATUS_TONE[row.status] ?? "idle"}>{STATUS_LABEL[row.status] ?? row.status}</Status>
        </p>
      </div>
      {row.sensitivity !== "none" ? (
        <Button onClick={() => setEnrolling((v) => !v)} aria-expanded={enrolling} variant={enrolling ? "secondary" : "primary"}>
          {enrolling ? "Cerrar cámara" : "Registrar persona autorizada"}
        </Button>
      ) : null}
      {enrolling ? (
        <div className="space-y-3">
          <label className={labelClass}>
            Nombre de la persona
            <input maxLength={60} autoComplete="off" value={label} onChange={(e) => setLabel(e.target.value)} className={field} />
          </label>
          <Consent checked={consent} onChange={setConsent}>
            La persona está presente y consiente que su rostro se registre en Amazon Rekognition. La foto no se guarda.
          </Consent>
          <FaceCamera action="Registrar rostro" disabled={!consent || !label.trim()} onPhoto={enroll} />
        </div>
      ) : null}
      <div className="grid auto-cols-fr grid-flow-col gap-2">
        <Button variant="secondary" onClick={() => run("reset", "POST", "Caja cerrada.")}>Forzar cierre</Button>
        {row.sensitivity !== "none" ? (
          <Button variant="danger" onClick={() => run("face/enroll", "DELETE", "Registros faciales eliminados.")}>
            Borrar rostros
          </Button>
        ) : null}
      </div>
      <p role="status" className="text-sm empty:hidden">{message}</p>
    </li>
  );
}

export function OperatorConsole() {
  const [rows, setRows] = useState<Row[]>([]);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/assets", { cache: "no-store" });
    if (res.ok) setRows((await res.json()).assets);
  }, []);

  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const id = setInterval(refresh, 3000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [refresh]);

  const logout = async () => {
    await send("/api/operator/session", "DELETE");
    location.reload();
  };

  return (
    <div className="space-y-8">
      <section aria-labelledby="boxes">
        <SectionTitle id="boxes">Cajas</SectionTitle>
        <ul className="space-y-3">
          {rows.map((row) => (
            <LockerRow key={row.id} row={row} onChange={refresh} />
          ))}
        </ul>
      </section>
      <section aria-labelledby="activity">
        <SectionTitle id="activity">Actividad reciente</SectionTitle>
        <EventsBoard />
      </section>
      <Button variant="secondary" onClick={logout}>Cerrar sesión</Button>
    </div>
  );
}
