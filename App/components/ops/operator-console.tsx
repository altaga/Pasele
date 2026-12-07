"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { FaceCamera } from "@/components/face-camera";
import { EventsBoard } from "@/components/ops/events-board";
import { send, SENSITIVITY_LABEL, STATUS_LABEL } from "@/lib/utils";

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
    <form onSubmit={submit} className="max-w-sm space-y-3">
      <label className="block text-sm" htmlFor="operator-password">Contraseña de operador</label>
      <input
        id="operator-password"
        type="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="h-11 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-3"
      />
      <Button type="submit">Entrar</Button>
      <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>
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
    <li className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">{row.name}</p>
          <p className="text-sm text-[var(--muted)]">
            {SENSITIVITY_LABEL[row.sensitivity]} · {STATUS_LABEL[row.status]}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {row.sensitivity !== "none" ? (
            <>
              <Button size="sm" onClick={() => setEnrolling((v) => !v)}>
                {enrolling ? "Cerrar cámara" : "Registrar persona"}
              </Button>
              <Button size="sm" variant="outline" onClick={() => run("face/enroll", "DELETE", "Registros faciales eliminados.")}>
                Borrar registros
              </Button>
            </>
          ) : null}
          <Button size="sm" variant="outline" onClick={() => run("reset", "POST", "Casillero cerrado.")}>
            Forzar cierre
          </Button>
        </div>
      </div>
      {enrolling ? (
        <div className="max-w-md space-y-3">
          <input
            aria-label="Nombre de la persona autorizada"
            placeholder="Nombre de la persona autorizada"
            maxLength={60}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="h-11 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-3"
          />
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>La persona está presente y consiente que su rostro se registre en Amazon Rekognition. La foto no se guarda.</span>
          </label>
          <FaceCamera action="Registrar rostro" disabled={!consent || !label.trim()} onPhoto={enroll} />
        </div>
      ) : null}
      {message ? <p role="status" className="text-sm">{message}</p> : null}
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
      <Button variant="outline" size="sm" onClick={logout}>Salir</Button>
      <ul className="space-y-3">
        {rows.map((row) => (
          <LockerRow key={row.id} row={row} onChange={refresh} />
        ))}
      </ul>
      <EventsBoard />
    </div>
  );
}
