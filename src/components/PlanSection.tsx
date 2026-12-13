"use client";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PlanView } from "@/lib/coach/plan-view";
import { SpinningVerbs } from "./motion/SpinningVerbs";

const GOALS = [
  { key: "base", label: "Base aeróbica" },
  { key: "5k", label: "5 km" },
  { key: "10k", label: "10 km" },
  { key: "meia", label: "Meia (21 km)" },
  { key: "maratona", label: "Maratona" },
] as const;
const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const TYPE_STYLE: Record<string, string> = {
  rest: "text-zinc-500",
  easy: "text-emerald-300",
  strides: "text-emerald-300",
  long: "text-sky-300",
  tempo: "text-amber-300",
  intervals: "text-rose-300",
};

function PlanForm({ initial, onDone, onCancel }: { initial?: PlanView; onDone: () => void; onCancel?: () => void }) {
  const [goal, setGoal] = useState<string>(initial?.goalKey ?? "10k");
  const [days, setDays] = useState(initial?.daysPerWeek ?? 4);
  const [longDay, setLongDay] = useState(initial?.longRunDay ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ goal, daysPerWeek: days, longRunDay: longDay }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError("Não foi possível criar o plano. Tente de novo.");
    onDone();
  }

  const pill = (active: boolean) => `rounded-xl px-3 py-2 text-sm transition ${active ? "bg-emerald-600 text-white" : "bg-zinc-800/70 text-zinc-300 hover:bg-zinc-700"}`;

  return (
    <form onSubmit={submit} className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="text-xs text-zinc-400">Objetivo</legend>
        <div className="flex flex-wrap gap-2">
          {GOALS.map((g) => (
            <button type="button" key={g.key} aria-pressed={goal === g.key} onClick={() => setGoal(g.key)} className={pill(goal === g.key)}>{g.label}</button>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-6">
        <fieldset className="space-y-2">
          <legend className="text-xs text-zinc-400">Dias de treino por semana</legend>
          <div className="flex gap-2">
            {[3, 4, 5, 6].map((d) => (
              <button type="button" key={d} aria-pressed={days === d} onClick={() => setDays(d)} className={pill(days === d)}>{d}</button>
            ))}
          </div>
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="text-xs text-zinc-400">Dia do longão</legend>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((w, i) => (
              <button type="button" key={w} aria-pressed={longDay === i} onClick={() => setLongDay(i)} className={pill(longDay === i)}>{w}</button>
            ))}
          </div>
        </fieldset>
      </div>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <div className="flex gap-2">
        <button disabled={busy} className="rounded-xl bg-emerald-600 px-5 py-2.5 font-semibold disabled:opacity-60">
          {busy ? <SpinningVerbs verbs={["Montando a semana", "Calculando volume", "Distribuindo treinos"]} interval={900} className="text-sm text-white" /> : initial ? "Refazer plano" : "Montar meu plano"}
        </button>
        {onCancel && <button type="button" onClick={onCancel} className="rounded-xl px-4 py-2.5 text-sm text-zinc-400 hover:text-white">Cancelar</button>}
      </div>
      <p className="text-[11px] text-zinc-500">O volume parte do que você treinou nas últimas 4 semanas. Todo dia, se prontidão, HRV, sono ou carga indicarem fadiga, o treino forte vira leve, e o app explica por quê.</p>
    </form>
  );
}

export function PlanSection({ plan }: { plan: PlanView | null }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const done = () => {
    setEditing(false);
    router.refresh();
  };

  if (!plan || editing) {
    return (
      <section className="glass space-y-4 rounded-3xl p-5">
        <div>
          <h2 className="font-semibold">{plan ? "Refazer o plano da semana" : "Plano semanal adaptativo"}</h2>
          {!plan && <p className="text-sm text-zinc-400">Diga seu objetivo: o coach monta a semana e ajusta cada dia conforme sua recuperação.</p>}
        </div>
        <PlanForm initial={plan ?? undefined} onDone={done} onCancel={plan ? () => setEditing(false) : undefined} />
      </section>
    );
  }

  const today = plan.days.find((d) => d.isToday);
  const focus = plan.days.find((d) => d.date === selected) ?? today ?? plan.days[0];
  const totalMin = plan.days.reduce((s, d) => s + d.session.durationMin, 0);

  return (
    <section className="glass space-y-4 rounded-3xl p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">
          Plano da semana <span className="font-normal text-zinc-400">· {plan.goal} · {plan.daysPerWeek} dias · {totalMin} min</span>
        </h2>
        <button onClick={() => setEditing(true)} className="text-xs text-zinc-400 underline-offset-2 hover:text-white hover:underline">Refazer plano</button>
      </div>
      {plan.note && <p className="rounded-xl bg-sky-950/40 px-3 py-2 text-xs text-sky-200">{plan.note}</p>}

      <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1 md:grid md:grid-cols-7 md:overflow-visible">
        {plan.days.map((d, i) => (
          <motion.button
            key={d.date}
            type="button"
            onClick={() => setSelected(d.date)}
            aria-pressed={focus?.date === d.date}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: d.isPast && !d.done ? 0.55 : 1, y: 0 }}
            transition={{ delay: 0.05 * i, type: "spring", stiffness: 260, damping: 22 }}
            whileHover={{ y: -3 }}
            className={`relative min-w-[8.5rem] snap-start rounded-2xl border p-3 text-left ${
              d.isToday ? "border-emerald-500/60 bg-emerald-950/30" : focus?.date === d.date ? "border-white/20 bg-white/5" : "border-white/5 bg-zinc-900/40"
            }`}
          >
            <div className="flex items-center justify-between text-[11px] uppercase tracking-wide text-zinc-500">
              <span>{d.isToday ? "Hoje" : d.weekday.slice(0, 3)}</span>
              {d.done && <span className="text-emerald-400" aria-label="feito">✓</span>}
            </div>
            <div className={`mt-1 text-sm font-semibold leading-tight ${TYPE_STYLE[d.session.type]}`}>{d.session.title}</div>
            <div className="mt-1 text-xs text-zinc-400">{d.session.type === "rest" ? "—" : `${d.session.durationMin} min · ${d.session.zone}`}</div>
            {d.adjusted && (
              <span className="mt-2 inline-block rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-300">Ajustado</span>
            )}
          </motion.button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {focus && (
          <motion.div
            key={focus.date}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="rounded-2xl bg-zinc-900/60 p-4 text-sm"
          >
            <div className="font-semibold">
              {focus.isToday ? "Hoje" : focus.weekday} · {focus.session.title}
            </div>
            <p className="mt-1 text-zinc-300">{focus.session.description}</p>
            {focus.adjusted && focus.reason && (
              <p className="mt-2 rounded-xl border border-amber-500/20 bg-amber-950/30 px-3 py-2 text-amber-200">
                <b>Por que mudou:</b> {focus.reason}
              </p>
            )}
            {focus.done && <p className="mt-2 text-emerald-300">✓ Treino registrado neste dia.</p>}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
