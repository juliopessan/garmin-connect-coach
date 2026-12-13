"use client";
import { motion } from "motion/react";
import { AnimatedNumber } from "./AnimatedNumber";

export function readinessTone(score: number) {
  if (score >= 70) return { color: "#34d399", label: "Pronto para treinar forte" };
  if (score >= 45) return { color: "#fbbf24", label: "Treino moderado" };
  return { color: "#f87171", label: "Priorize recuperar" };
}

export function ReadinessRing({ score, size = 148 }: { score: number; size?: number }) {
  const r = 58;
  const { color, label } = readinessTone(score);
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative" style={{ width: size, height: size }}>
        {/* brilho pulsante atrás do anel */}
        <motion.div
          aria-hidden
          className="absolute inset-3 rounded-full blur-2xl"
          style={{ backgroundColor: color }}
          animate={{ opacity: [0.15, 0.35, 0.15], scale: [0.95, 1.05, 0.95] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
        />
        <svg viewBox="0 0 140 140" className="relative -rotate-90" width={size} height={size} role="img" aria-label={`Prontidão ${score} de 100`}>
          <circle cx="70" cy="70" r={r} fill="none" stroke="#27272a" strokeWidth="12" />
          <motion.circle
            cx="70" cy="70" r={r} fill="none" stroke={color} strokeWidth="12" strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: score / 100 }}
            transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-4xl font-black" style={{ color }}>
            <AnimatedNumber value={score} />
          </span>
          <span className="text-[10px] uppercase tracking-widest text-zinc-500">prontidão</span>
        </div>
      </div>
      <motion.span
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.2 }}
        className="text-sm font-medium"
        style={{ color }}
      >
        {label}
      </motion.span>
    </div>
  );
}
