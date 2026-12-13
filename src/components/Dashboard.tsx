"use client";
import { AnimatePresence, motion, type Variants } from "motion/react";
import { useState } from "react";
import type { Contradiction, MetricExplanation, MetricKey } from "@/lib/coach/explain";
import { Sparkline } from "./Sparkline";
import type { CoachMetrics } from "@/lib/coach/metrics";
import { AnimatedNumber } from "./motion/AnimatedNumber";
import { ReadinessRing } from "./motion/ReadinessRing";
import { LoadChart } from "./motion/LoadChart";

const container: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.07, delayChildren: 0.1 } } };
const item: Variants = {
  hidden: { opacity: 0, y: 18, scale: 0.97 },
  show: { opacity: 1, y: 0, scale: 1, transition: { type: "spring", stiffness: 220, damping: 22 } },
};

type Stat = { key: MetricKey; label: string; value: number | null; decimals?: number; suffix: string; hint: string; warn?: boolean; icon: string };

function ExplainPanel({ e, onClose }: { e: MetricExplanation; onClose: () => void }) {
  return (
    <motion.section
      key={e.key}
      initial={{ opacity: 0, y: -8, height: 0 }}
      animate={{ opacity: 1, y: 0, height: "auto" }}
      exit={{ opacity: 0, y: -8, height: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 28 }}
      className="glass overflow-hidden rounded-3xl"
      aria-label={`Por que: ${e.title}`}
    >
      <div className="grid gap-5 p-5 md:grid-cols-[1.2fr_1fr]">
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-semibold">Por quê? · {e.title}</h2>
            <button onClick={onClose} aria-label="Fechar explicação" className="text-zinc-500 hover:text-white">✕</button>
          </div>
          <p className="text-sm text-zinc-300"><span className="text-zinc-500">Conta:</span> {e.formula}</p>
          <dl className="divide-y divide-white/5 rounded-2xl bg-zinc-900/60 text-sm">
            {e.inputs.map((i) => (
              <div key={i.label} className="flex justify-between gap-4 px-3 py-2">
                <dt className="text-zinc-400">{i.label}</dt>
                <dd className="text-right font-medium tabular-nums">{i.value}</dd>
              </div>
            ))}
          </dl>
          <p className="rounded-xl bg-emerald-950/30 px-3 py-2 text-sm text-emerald-100">{e.meaning}</p>
        </div>
        <div className="space-y-2">
          <div className="text-xs text-zinc-400">{e.trendLabel}</div>
          <Sparkline points={e.trend} kind={e.key === "acwr" || e.key === "week" ? "bars" : "line"} reference={e.reference} />
        </div>
      </div>
    </motion.section>
  );
}

export function Dashboard({ m, explain, contradictions = [] }: { m: CoachMetrics; explain?: Record<MetricKey, MetricExplanation>; contradictions?: Contradiction[] }) {
  const [open, setOpen] = useState<MetricKey | null>(null);
  const toggle = (k: MetricKey) => setOpen((cur) => (cur === k ? null : k));
  const stats: Stat[] = [
    m.acwr == null
      ? { key: "acwr", label: "ACWR", icon: "⚖️", value: null, suffix: "", hint: `precisa de 21 dias (tem ${m.historyDays})` }
      : { key: "acwr", label: "ACWR", icon: "⚖️", value: m.acwr, decimals: 2, suffix: "", hint: m.acwr > 1.3 ? "acima da zona segura" : "zona segura 0,8–1,3", warn: m.acwr > 1.3 },
    { key: "hrv", label: "HRV 7d", icon: "💓", value: m.hrv7, suffix: " ms", hint: `${m.hrvDeltaPct > 0 ? "+" : ""}${m.hrvDeltaPct}% vs base`, warn: m.hrvDeltaPct < -7 },
    { key: "sleep", label: "Sono", icon: "🌙", value: m.sleepHours ?? 0, decimals: 1, suffix: " h", hint: `score ${m.sleepScore}`, warn: m.sleepScore < 60 },
    { key: "week", label: "Semana", icon: "🏃", value: m.weekKm, suffix: " km", hint: `FC repouso ${m.restingHr} bpm` },
    { key: "bodyBattery", label: "Body Battery", icon: "🔋", value: m.bodyBattery, suffix: "", hint: "pico de hoje", warn: m.bodyBattery < 40 },
  ];

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="space-y-4">
      {contradictions.length > 0 && (
        <motion.section variants={item} role="status" className="space-y-2 rounded-2xl border border-amber-500/25 bg-amber-950/30 p-4">
          <div className="text-sm font-semibold text-amber-200">⚠️ Os dados de hoje não batem entre si</div>
          <ul className="space-y-1.5 text-sm text-amber-100/90">
            {contradictions.map((c) => (
              <li key={c.title}><b>{c.title}.</b> {c.detail}</li>
            ))}
          </ul>
        </motion.section>
      )}
      <div className="grid gap-4 md:grid-cols-[auto_1fr]">
        <motion.button
          type="button"
          variants={item}
          onClick={() => explain && toggle("readiness")}
          aria-expanded={open === "readiness"}
          title="Toque para ver como a prontidão é calculada"
          className={`glass flex items-center justify-center rounded-3xl p-6 ${open === "readiness" ? "ring-1 ring-emerald-400/50" : ""}`}
        >
          <ReadinessRing score={m.readiness} />
        </motion.button>
        <motion.div variants={container} className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 md:content-center">
          {stats.map((s) => (
            <motion.button
              type="button"
              key={s.label}
              variants={item}
              onClick={() => explain && toggle(s.key)}
              aria-expanded={open === s.key}
              title={`Toque para ver o porquê de ${s.label}`}
              whileHover={{ y: -4, transition: { type: "spring", stiffness: 400, damping: 20 } }}
              className={`glass rounded-2xl p-4 text-left ${open === s.key ? "ring-1 ring-emerald-400/60" : s.warn ? "ring-1 ring-amber-500/50" : ""}`}
            >
              <div className="flex items-center justify-between text-xs text-zinc-400">
                {s.label}
                <span aria-hidden>{s.icon}</span>
              </div>
              <div className="mt-1 text-2xl font-bold">
                {s.value == null ? <span className="text-zinc-600">—</span> : <AnimatedNumber value={s.value} decimals={s.decimals} suffix={s.suffix} />}
              </div>
              <div className={`text-xs ${s.warn ? "text-amber-400" : "text-zinc-500"}`}>{s.hint}</div>
              {explain && <div className="mt-1 text-[10px] text-zinc-600">por quê? ›</div>}
            </motion.button>
          ))}
        </motion.div>
      </div>
      <AnimatePresence>{open && explain && <ExplainPanel e={explain[open]} onClose={() => setOpen(null)} />}</AnimatePresence>
      <motion.section variants={item} className="glass rounded-3xl p-5">
        <LoadChart days={m.loadByDay} />
      </motion.section>
    </motion.div>
  );
}
