import { getAthleteData } from "../data";
import { athleteTz, localDate } from "../dates";
import { detectContradictions } from "./explain";
import { computeMetrics, type CoachMetrics } from "./metrics";
import { getPlanView, type PlanView } from "./plan-view";

/**
 * Briefing matinal: montado por regras a partir dos seus números (sem IA:
 * sai igual todo dia, sem custo e sem inventar nada).
 */
export interface Briefing {
  date: string;
  title: string;
  /** Texto curto para a notificação (até ~3 linhas). */
  body: string;
  /** Versão completa para o app. */
  lines: string[];
}

const fmt = (n: number, d = 1) => n.toFixed(d).replace(".", ",");

export function buildBriefing(m: CoachMetrics, plan: PlanView | null, contradictions: { title: string }[], date = localDate()): Briefing {
  const status = m.readiness >= 70 ? "pronto para treinar forte" : m.readiness >= 45 ? "recuperação parcial" : "dia de recuperar";
  const lines: string[] = [];
  lines.push(`Prontidão ${m.readiness}/100: ${status}.`);

  const sleep = m.sleepHours != null ? `${fmt(m.sleepHours)} h de sono${m.sleepScoreEstimated ? "" : ` (score ${m.sleepScore})`}` : null;
  const hrv = m.hrvBaseline ? `HRV ${m.hrvDeltaPct > 0 ? "+" : ""}${m.hrvDeltaPct}% vs sua base` : null;
  const parts = [sleep, hrv, `Body Battery ${m.bodyBattery}`].filter(Boolean);
  lines.push(parts.join(" · ") + ".");

  const today = plan?.days.find((d) => d.isToday);
  let todayLine: string;
  if (today) {
    const s = today.session;
    todayLine = s.type === "rest" ? "Hoje: descanso." : `Hoje: ${s.title} · ${s.durationMin} min (${s.zone}).`;
    lines.push(todayLine);
    if (today.adjusted && today.reason) lines.push(`Ajustado: ${today.reason}`);
  } else {
    todayLine =
      m.readiness >= 70 ? "Sugestão: bom dia para um treino de qualidade." : m.readiness >= 45 ? "Sugestão: treino leve a moderado." : "Sugestão: descanso ou algo bem leve.";
    lines.push(todayLine + " Monte um plano semanal no app para treinos sob medida.");
  }
  if (contradictions.length) lines.push(`Atenção: ${contradictions.map((c) => c.title.toLowerCase()).join("; ")}.`);

  return {
    date,
    title: `Bom dia! Prontidão ${m.readiness}`,
    body: [todayLine, today?.adjusted ? "Treino ajustado pela sua recuperação." : parts.join(" · ")].join("\n"),
    lines,
  };
}

export async function getBriefing(): Promise<Briefing> {
  const data = await getAthleteData();
  const m = computeMetrics(data);
  return buildBriefing(m, await getPlanView(), detectContradictions(m, data));
}

/** Hora local do atleta (0–23). */
export function localHour(d = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: athleteTz(), hour: "2-digit", hour12: false }).format(d)) % 24;
}
