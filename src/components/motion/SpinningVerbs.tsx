"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";

/** Verbos que o coach "faz" enquanto pensa. Gerúndio, tom de treinador. */
export const THINKING_VERBS = [
  "Analisando",
  "Cronometrando",
  "Aquecendo",
  "Calculando carga",
  "Lendo seu HRV",
  "Comparando o sono",
  "Medindo o pace",
  "Periodizando",
  "Consultando a planilha",
  "Ajustando zonas",
  "Hidratando",
  "Alongando os dados",
  "Contando passadas",
  "Respirando fundo",
];

/** Verbos específicos por ferramenta chamada pelo coach. */
export const TOOL_VERBS: Record<string, string[]> = {
  getReadiness: ["Medindo prontidão", "Calculando ACWR", "Checando Body Battery"],
  getRecentActivities: ["Revendo seus treinos", "Somando quilômetros", "Lendo frequência cardíaca"],
  getSleepAndRecovery: ["Analisando o sono", "Lendo HRV noturno", "Checando recuperação"],
  getTrainingPlan: ["Abrindo seu plano", "Conferindo a semana"],
  createTrainingPlan: ["Montando a semana", "Calculando volume", "Espaçando os treinos fortes"],
  adjustPlanDay: ["Ajustando o plano", "Reorganizando a semana"],
  sendWorkoutToWatch: ["Montando o treino", "Sincronizando com o relógio", "Enviando à Garmin"],
};

const GLYPHS = ["·", "✢", "✳", "✶", "✻", "✽", "✻", "✶", "✳", "✢"];

export function SpinningVerbs({
  verbs = THINKING_VERBS,
  interval = 1800,
  className = "",
}: {
  verbs?: string[];
  interval?: number;
  className?: string;
}) {
  const [i, setI] = useState(0);
  const [g, setG] = useState(0);
  useEffect(() => {
    const v = setInterval(() => setI((x) => (x + 1) % verbs.length), interval);
    const s = setInterval(() => setG((x) => (x + 1) % GLYPHS.length), 120);
    return () => {
      clearInterval(v);
      clearInterval(s);
    };
  }, [verbs, interval]);

  return (
    <span role="status" aria-live="polite" className={`inline-flex items-center gap-2 text-emerald-300 ${className}`}>
      <span aria-hidden className="inline-block w-4 text-center font-mono text-amber-300">
        {GLYPHS[g]}
      </span>
      <span className="relative inline-flex h-6 overflow-hidden">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={verbs[i]}
            initial={{ y: 14, opacity: 0, filter: "blur(4px)" }}
            animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
            exit={{ y: -14, opacity: 0, filter: "blur(4px)" }}
            transition={{ type: "spring", stiffness: 260, damping: 24 }}
            className="whitespace-nowrap bg-gradient-to-r from-emerald-300 via-teal-200 to-emerald-300 bg-[length:200%_100%] bg-clip-text text-transparent animate-shimmer"
          >
            {verbs[i]}…
          </motion.span>
        </AnimatePresence>
      </span>
    </span>
  );
}
