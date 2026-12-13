import { Suspense } from "react";
import { connection } from "next/server";
import Chat from "@/components/Chat";
import { getAthleteData } from "@/lib/data";
import { computeMetrics } from "@/lib/coach/metrics";
import { isDemoMode } from "@/lib/garmin/config";
import { store } from "@/lib/store";

export default function Home() {
  return (
    <Suspense fallback={<main className="p-6 text-zinc-400">Carregando seus dados…</main>}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  await connection();
  const data = await getAthleteData();
  const m = computeMetrics(data);
  const connected = !isDemoMode() && Boolean(await store.getTokens());
  const maxLoad = Math.max(1, ...m.loadByDay.map((d) => d.load));
  const tone = m.readiness >= 70 ? "text-emerald-400" : m.readiness >= 45 ? "text-amber-400" : "text-red-400";

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Garmin Coach</h1>
        <div className="flex gap-2">
          <a href="/gravar" className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold">📍 Gravar treino (GPS)</a>
          {connected ? (
            <form action="/api/auth/garmin/disconnect" method="post">
              <button className="rounded-lg bg-zinc-800 px-3 py-2 text-sm">Desconectar Garmin</button>
            </form>
          ) : (
            <a href="/api/auth/garmin" className="rounded-lg bg-zinc-800 px-3 py-2 text-sm">Conectar Garmin</a>
          )}
        </div>
      </header>
      {data.source === "demo" && (
        <p className="rounded-lg bg-amber-950 p-3 text-sm text-amber-200">
          Modo demo: dados simulados. Corridas gravadas pelo GPS do celular aparecem junto.
        </p>
      )}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Card label="Prontidão" value={<span className={tone}>{m.readiness}</span>} />
        <Card label="ACWR" value={m.acwr} hint={m.acwr > 1.3 ? "acima da zona segura" : "0,8–1,3 ideal"} />
        <Card label="HRV 7d" value={`${m.hrv7} ms`} hint={`${m.hrvDeltaPct > 0 ? "+" : ""}${m.hrvDeltaPct}% vs base`} />
        <Card label="Sono" value={`${m.sleepHours ?? "--"} h`} hint={`score ${m.sleepScore}`} />
        <Card label="Semana" value={`${m.weekKm} km`} hint={`FC repouso ${m.restingHr}`} />
      </section>
      <section className="rounded-2xl bg-zinc-900 p-4">
        <h2 className="mb-3 text-sm text-zinc-400">Carga diária, 28 dias</h2>
        <div className="flex h-24 items-end gap-1">
          {m.loadByDay.map((d) => (
            <div key={d.date} title={`${d.date}: ${d.load}`} className="flex-1 rounded-t bg-emerald-600/80"
              style={{ height: `${(d.load / maxLoad) * 100}%`, minHeight: d.load ? 2 : 0 }} />
          ))}
        </div>
      </section>
      <Chat />
    </main>
  );
}

function Card({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl bg-zinc-900 p-4">
      <div className="text-xs text-zinc-400">{label}</div>
      <div className="text-2xl font-bold tabular-nums">{value}</div>
      {hint && <div className="text-xs text-zinc-500">{hint}</div>}
    </div>
  );
}
