"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { SpinningVerbs } from "@/components/motion/SpinningVerbs";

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
  const recording = state === "rec";
  const gpsColor = accuracy == null ? "bg-zinc-500" : accuracy <= 15 ? "bg-emerald-400" : accuracy <= 30 ? "bg-amber-400" : "bg-red-400";

  return (
    <div className="space-y-6">
      <div className="glass grid grid-cols-3 gap-1 rounded-2xl p-1" role="radiogroup" aria-label="Modalidade">
        {(["RUNNING", "WALKING", "CYCLING"] as const).map((t) => (
          <button key={t} role="radio" aria-checked={type === t} disabled={state !== "idle"} onClick={() => setType(t)}
            className="relative rounded-xl py-2 text-sm disabled:cursor-not-allowed">
            {type === t && (
              <motion.span layoutId="type-pill" className="absolute inset-0 rounded-xl bg-emerald-600"
                transition={{ type: "spring", stiffness: 400, damping: 30 }} />
            )}
            <span className="relative">{{ RUNNING: "🏃 Corrida", WALKING: "🚶 Caminhada", CYCLING: "🚴 Pedal" }[t]}</span>
          </button>
        ))}
      </div>

      {/* Mostrador principal: distância grande com anel pulsante enquanto grava */}
      <div className="relative grid place-items-center py-6">
        <AnimatePresence>
          {recording && [0, 1].map((k) => (
            <motion.span key={k} aria-hidden className="absolute h-56 w-56 rounded-full border-2 border-emerald-400/40"
              initial={{ scale: 0.7, opacity: 0.8 }} animate={{ scale: 1.25, opacity: 0 }} exit={{ opacity: 0 }}
              transition={{ duration: 2, repeat: Infinity, delay: k, ease: "easeOut" }} />
          ))}
        </AnimatePresence>
        <motion.div className="glass relative grid h-56 w-56 place-items-center rounded-full"
          animate={{ borderColor: recording ? "rgba(52,211,153,0.6)" : "rgba(255,255,255,0.06)" }}>
          <div className="text-center">
            <motion.div key={km.toFixed(2)} initial={{ y: -6, opacity: 0.4 }} animate={{ y: 0, opacity: 1 }}
              className="text-5xl font-black tabular-nums">{km.toFixed(2).replace(".", ",")}</motion.div>
            <div className="text-xs uppercase tracking-widest text-zinc-500">quilômetros</div>
          </div>
        </motion.div>
      </div>

      <div className="grid grid-cols-2 gap-3 text-center">
        <Stat label="Tempo" value={fmt(elapsed)} />
        <Stat label="Pace" value={pace ? `${fmt(pace)}/km` : "--"} />
      </div>

      <p className="flex items-center justify-center gap-2 text-sm text-zinc-400">
        <motion.span aria-hidden className={`h-2.5 w-2.5 rounded-full ${gpsColor}`}
          animate={recording ? { scale: [1, 1.5, 1] } : { scale: 1 }} transition={{ duration: 1, repeat: recording ? Infinity : 0 }} />
        GPS: {accuracy == null ? "aguardando sinal" : `±${accuracy} m`} {accuracy != null && accuracy > 30 && "(fraco)"}
      </p>

      <AnimatePresence>
        {error && (
          <motion.p initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0, x: [0, -6, 6, -3, 0] }} exit={{ opacity: 0 }}
            className="rounded-xl bg-red-950/70 p-3 text-red-300">{error}</motion.p>
        )}
      </AnimatePresence>

      <motion.div layout className="flex gap-3">
        <AnimatePresence mode="popLayout" initial={false}>
          {(state === "idle" || state === "paused") && (
            <motion.button key="go" layout onClick={begin} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }} whileTap={{ scale: 0.94 }}
              className="flex-1 rounded-2xl bg-emerald-600 p-4 text-lg font-bold shadow-lg shadow-emerald-900/50">
              {state === "idle" ? "▶ Iniciar" : "▶ Retomar"}
            </motion.button>
          )}
          {recording && (
            <motion.button key="pause" layout onClick={pause} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }} whileTap={{ scale: 0.94 }} className="flex-1 rounded-2xl bg-amber-600 p-4 text-lg font-bold">
              ❚❚ Pausar
            </motion.button>
          )}
          {(recording || state === "paused") && (
            <motion.button key="end" layout onClick={finish} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }} whileTap={{ scale: 0.94 }} className="flex-1 rounded-2xl bg-zinc-700 p-4 text-lg font-bold">
              ■ Finalizar
            </motion.button>
          )}
        </AnimatePresence>
      </motion.div>

      <AnimatePresence>
        {state === "paused" && (
          <motion.input initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
            inputMode="numeric" placeholder="FC média da pulseira (opcional)" value={hr}
            onChange={(e) => setHr(e.target.value.replace(/\D/g, ""))} className="glass w-full rounded-xl p-3 outline-none" />
        )}
      </AnimatePresence>

      {state === "saving" && (
        <div className="text-center"><SpinningVerbs verbs={["Salvando o treino", "Calculando carga", "Avisando o coach"]} interval={900} /></div>
      )}

      <AnimatePresence>
        {state === "saved" && (
          <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 260, damping: 16 }} className="relative space-y-3 text-center">
            {/* confete simples */}
            {Array.from({ length: 14 }).map((_, k) => (
              <motion.span key={k} aria-hidden className="absolute left-1/2 top-0 h-2 w-2 rounded-sm"
                style={{ backgroundColor: ["#34d399", "#fbbf24", "#2dd4bf", "#f472b6"][k % 4] }}
                initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
                animate={{ x: Math.cos((k / 14) * Math.PI * 2) * 140, y: Math.sin((k / 14) * Math.PI * 2) * 90 - 40, opacity: 0, rotate: 360 }}
                transition={{ duration: 1.2, ease: "easeOut" }} />
            ))}
            <div className="text-4xl">🏅</div>
            <p className="font-semibold">Treino salvo! {km.toFixed(2).replace(".", ",")} km em {fmt(elapsed)}</p>
            <Link href="/" className="block rounded-2xl bg-emerald-700 p-4 font-semibold">Ver análise do coach →</Link>
          </motion.div>
        )}
      </AnimatePresence>

      <p className="text-xs text-zinc-500">
        Mantenha esta tela aberta durante o treino: navegadores param o GPS com a tela bloqueada.
      </p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="glass rounded-2xl p-3">
      <div className="text-xs text-zinc-400">{label}</div>
      <div className="text-2xl font-bold tabular-nums">{value}</div>
    </div>
  );
}
