"use client";
import { motion, type Variants } from "motion/react";
import type { CoachMetrics } from "@/lib/coach/metrics";
import { AnimatedNumber } from "./motion/AnimatedNumber";
import { ReadinessRing } from "./motion/ReadinessRing";
import { LoadChart } from "./motion/LoadChart";

const container: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.07, delayChildren: 0.1 } } };
const item: Variants = {
  hidden: { opacity: 0, y: 18, scale: 0.97 },
  show: { opacity: 1, y: 0, scale: 1, transition: { type: "spring", stiffness: 220, damping: 22 } },
};

type Stat = { label: string; value: number | null; decimals?: number; suffix: string; hint: string; warn?: boolean; icon: string };

export function Dashboard({ m }: { m: CoachMetrics }) {
  const stats: Stat[] = [
    m.acwr == null
      ? { label: "ACWR", icon: "⚖️", value: null, suffix: "", hint: `precisa de 21 dias (tem ${m.historyDays})` }
      : { label: "ACWR", icon: "⚖️", value: m.acwr, decimals: 2, suffix: "", hint: m.acwr > 1.3 ? "acima da zona segura" : "zona segura 0,8–1,3", warn: m.acwr > 1.3 },
    { label: "HRV 7d", icon: "💓", value: m.hrv7, suffix: " ms", hint: `${m.hrvDeltaPct > 0 ? "+" : ""}${m.hrvDeltaPct}% vs base`, warn: m.hrvDeltaPct < -7 },
    { label: "Sono", icon: "🌙", value: m.sleepHours ?? 0, decimals: 1, suffix: " h", hint: `score ${m.sleepScore}`, warn: m.sleepScore < 60 },
    { label: "Semana", icon: "🏃", value: m.weekKm, suffix: " km", hint: `FC repouso ${m.restingHr} bpm` },
    { label: "Body Battery", icon: "🔋", value: m.bodyBattery, suffix: "", hint: "pico de hoje", warn: m.bodyBattery < 40 },
  ];

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="space-y-4">
      <div className="grid gap-4 md:grid-cols-[auto_1fr]">
        <motion.section variants={item} className="glass flex items-center justify-center rounded-3xl p-6">
          <ReadinessRing score={m.readiness} />
        </motion.section>
        <motion.div variants={container} className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 md:content-center">
          {stats.map((s) => (
            <motion.div
              key={s.label}
              variants={item}
              whileHover={{ y: -4, transition: { type: "spring", stiffness: 400, damping: 20 } }}
              className={`glass rounded-2xl p-4 ${s.warn ? "ring-1 ring-amber-500/50" : ""}`}
            >
              <div className="flex items-center justify-between text-xs text-zinc-400">
                {s.label}
                <span aria-hidden>{s.icon}</span>
              </div>
              <div className="mt-1 text-2xl font-bold">
                {s.value == null ? <span className="text-zinc-600">—</span> : <AnimatedNumber value={s.value} decimals={s.decimals} suffix={s.suffix} />}
              </div>
              <div className={`text-xs ${s.warn ? "text-amber-400" : "text-zinc-500"}`}>{s.hint}</div>
            </motion.div>
          ))}
        </motion.div>
      </div>
      <motion.section variants={item} className="glass rounded-3xl p-5">
        <LoadChart days={m.loadByDay} />
      </motion.section>
    </motion.div>
  );
}
