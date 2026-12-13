"use client";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

const fmtDay = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit" });

export function LoadChart({ days }: { days: { date: string; load: number }[] }) {
  const max = Math.max(1, ...days.map((d) => d.load));
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? days.length - 1;

  return (
    <div>
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-sm text-zinc-400">Carga diária · 28 dias</h2>
        <AnimatePresence mode="wait">
          <motion.span
            key={shown}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="text-sm tabular-nums text-zinc-300"
          >
            {fmtDay(days[shown].date)} · <b className="text-emerald-300">{days[shown].load}</b> TRIMP
          </motion.span>
        </AnimatePresence>
      </div>
      <div className="flex h-28 items-end gap-1" onMouseLeave={() => setHover(null)}>
        {days.map((d, i) => {
          const isToday = i === days.length - 1;
          const active = shown === i;
          return (
            <motion.button
              key={d.date}
              type="button"
              aria-label={`${fmtDay(d.date)}: carga ${d.load}`}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              className={`flex-1 origin-bottom rounded-t ${
                d.load === 0 ? "bg-zinc-800" : isToday ? "bg-amber-400" : active ? "bg-emerald-300" : "bg-emerald-600/80"
              }`}
              style={{ height: `${Math.max(d.load ? 4 : 2, (d.load / max) * 100)}%` }}
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
              whileHover={{ scaleX: 1.15 }}
              transition={{ type: "spring", stiffness: 180, damping: 18, delay: 0.3 + i * 0.025 }}
            />
          );
        })}
      </div>
    </div>
  );
}
