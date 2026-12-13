"use client";
import { motion } from "motion/react";

/** Minigráfico de tendência (linha ou barras), com linha de referência opcional. */
export function Sparkline({
  points,
  kind = "line",
  reference,
  height = 72,
}: {
  points: { label: string; value: number | null }[];
  kind?: "line" | "bars";
  reference?: { value: number; label: string };
  height?: number;
}) {
  const W = 320;
  const H = height;
  const vals = points.map((p) => p.value).filter((v): v is number => v != null);
  if (vals.length === 0) return <p className="text-xs text-zinc-500">Sem dados suficientes para a tendência.</p>;
  const all = reference ? [...vals, reference.value] : vals;
  const min = kind === "bars" ? 0 : Math.min(...all) * 0.95;
  const max = Math.max(...all) * 1.05 || 1;
  const x = (i: number) => (points.length === 1 ? W / 2 : (i / (points.length - 1)) * (W - 8) + 4);
  const y = (v: number) => H - 6 - ((v - min) / (max - min || 1)) * (H - 12);

  const segments: string[] = [];
  let cur = "";
  points.forEach((p, i) => {
    if (p.value == null) {
      if (cur) segments.push(cur);
      cur = "";
    } else cur += `${cur ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`;
  });
  if (cur) segments.push(cur);
  const last = [...points].reverse().find((p) => p.value != null);
  const lastIdx = points.lastIndexOf(last!);

  return (
    <figure className="space-y-1">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Tendência: ${points.map((p) => `${p.label} ${p.value ?? "sem dado"}`).join(", ")}`}>
        {reference && (
          <>
            <line x1={0} x2={W} y1={y(reference.value)} y2={y(reference.value)} stroke="#71717a" strokeDasharray="4 4" strokeWidth={1} />
            <text x={W - 2} y={y(reference.value) - 3} textAnchor="end" fontSize={10} fill="#a1a1aa">{reference.label} {reference.value}</text>
          </>
        )}
        {kind === "bars"
          ? points.map((p, i) => {
              const bw = Math.max(4, (W - 8) / points.length - 4);
              const h = p.value != null ? H - 6 - y(p.value) : 0;
              return (
                <motion.rect key={i} x={x(i) - bw / 2} width={bw} rx={2} y={H - 6 - h} height={h}
                  fill={i === points.length - 1 ? "#fbbf24" : "#10b981"} opacity={0.85}
                  initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} style={{ originY: 1 }} transition={{ delay: i * 0.03 }} />
              );
            })
          : segments.map((d, i) => (
              <motion.path key={i} d={d} fill="none" stroke="#34d399" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"
                initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8, ease: "easeOut" }} />
            ))}
        {kind === "line" && last?.value != null && <circle cx={x(lastIdx)} cy={y(last.value)} r={3.5} fill="#fbbf24" />}
      </svg>
      <figcaption className="flex justify-between text-[10px] text-zinc-500">
        <span>{points[0]?.label}</span>
        <span>{points.at(-1)?.label}</span>
      </figcaption>
    </figure>
  );
}
