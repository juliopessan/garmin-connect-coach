"use client";
import { useEffect, useRef, useState } from "react";

type Pt = [number, number, number]; // lat, lon, epoch s

function haversine(a: Pt, b: Pt) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad, dLon = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export default function Recorder() {
  const [state, setState] = useState<"idle" | "rec" | "paused" | "saving" | "saved">("idle");
  const [dist, setDist] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [type, setType] = useState<"RUNNING" | "WALKING" | "CYCLING">("RUNNING");
  const [hr, setHr] = useState("");
  const [error, setError] = useState<string | null>(null);
  const track = useRef<Pt[]>([]);
  const watchId = useRef<number | null>(null);
  const start = useRef(0);
  const wake = useRef<{ release(): Promise<void> } | null>(null);

  useEffect(() => {
    if (state !== "rec") return;
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [state]);

  async function begin() {
    if (!navigator.geolocation) return setError("Este navegador não tem GPS/geolocalização.");
    setError(null);
    if (!start.current) start.current = Math.floor(Date.now() / 1000);
    // Mantém a tela ligada: com a tela bloqueada o navegador para de receber GPS.
    try {
      wake.current = await (navigator as Navigator & { wakeLock?: { request(t: "screen"): Promise<{ release(): Promise<void> }> } }).wakeLock?.request("screen") ?? null;
    } catch {}
    watchId.current = navigator.geolocation.watchPosition(
      (p) => {
        setError(null);
        setAccuracy(Math.round(p.coords.accuracy));
        if (p.coords.accuracy > 30) return; // descarta pontos imprecisos
        const pt: Pt = [p.coords.latitude, p.coords.longitude, Math.floor(p.timestamp / 1000)];
        const last = track.current.at(-1);
        if (last) {
          const d = haversine(last, pt);
          const dt = Math.max(1, pt[2] - last[2]);
          if (d / dt > 25 || d < 2) return; // pulo irreal (>90 km/h) ou ruído parado
          setDist((x) => x + d);
        }
        track.current.push(pt);
      },
      (e) => {
        // Timeout (código 3) é transitório: o watch continua ativo e tenta de novo.
        if (e.code === 3) return;
        setError(e.code === 1 ? "Permissão de localização negada." : "Sinal de GPS indisponível.");
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
    );
    setState("rec");
  }

  function pause() {
    if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current);
    wake.current?.release().catch(() => {});
    setState("paused");
  }

  async function finish() {
    pause();
    setState("saving");
    const res = await fetch("/api/activities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        activityType: type,
        startTimeInSeconds: start.current,
        durationInSeconds: Math.max(1, elapsed),
        distanceInMeters: Math.round(dist),
        averageHeartRateInBeatsPerMinute: hr ? Number(hr) : undefined,
        track: track.current,
      }),
    });
    if (res.ok) setState("saved");
    else { setError("Falha ao salvar a atividade."); setState("paused"); }
  }

  const km = dist / 1000;
  const pace = km > 0.05 ? elapsed / km : 0;

  return (
    <div className="space-y-6">
      <select disabled={state !== "idle"} value={type} onChange={(e) => setType(e.target.value as typeof type)}
        className="w-full rounded-lg bg-zinc-900 p-3">
        <option value="RUNNING">Corrida</option>
        <option value="WALKING">Caminhada</option>
        <option value="CYCLING">Pedal</option>
      </select>
      <div className="grid grid-cols-3 gap-3 text-center">
        <Stat label="Distância" value={`${km.toFixed(2)} km`} />
        <Stat label="Tempo" value={fmt(elapsed)} />
        <Stat label="Pace" value={pace ? `${fmt(pace)}/km` : "--"} />
      </div>
      <p className="text-center text-sm text-zinc-400">
        GPS: {accuracy == null ? "aguardando" : `±${accuracy} m`} {accuracy != null && accuracy > 30 && "(fraco)"}
      </p>
      {error && <p className="rounded bg-red-950 p-3 text-red-300">{error}</p>}
      <div className="flex gap-3">
        {(state === "idle" || state === "paused") && (
          <button onClick={begin} className="flex-1 rounded-xl bg-emerald-600 p-4 text-lg font-semibold">
            {state === "idle" ? "Iniciar" : "Retomar"}
          </button>
        )}
        {state === "rec" && <button onClick={pause} className="flex-1 rounded-xl bg-amber-600 p-4 text-lg font-semibold">Pausar</button>}
        {(state === "rec" || state === "paused") && (
          <button onClick={finish} className="flex-1 rounded-xl bg-zinc-700 p-4 text-lg font-semibold">Finalizar</button>
        )}
      </div>
      {state === "paused" && (
        <input inputMode="numeric" placeholder="FC média da pulseira (opcional)" value={hr}
          onChange={(e) => setHr(e.target.value.replace(/\D/g, ""))} className="w-full rounded-lg bg-zinc-900 p-3" />
      )}
      {state === "saved" && (
        <a href="/" className="block rounded-xl bg-emerald-700 p-4 text-center font-semibold">Salvo! Ver análise do coach →</a>
      )}
      <p className="text-xs text-zinc-500">
        Mantenha esta tela aberta durante o treino: navegadores param o GPS com a tela bloqueada.
      </p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-zinc-900 p-3">
      <div className="text-xs text-zinc-400">{label}</div>
      <div className="text-xl font-bold tabular-nums">{value}</div>
    </div>
  );
}
