import type { ActivitySummary } from "../garmin/types";
import type { CoachMetrics } from "./metrics";
import { addDays, localDate, mondayOf, weekday } from "../dates";

/**
 * Plano semanal adaptativo.
 * - generatePlan: monta a semana a partir do objetivo e do volume recente (regras, sem IA).
 * - adaptDay: ajusta o treino do dia com base em prontidão, HRV, sono e ACWR, explicando o motivo.
 * Regras simples e transparentes: nunca aumentam a carga, só reduzem quando há sinal de fadiga.
 */
export type Goal = "base" | "5k" | "10k" | "meia" | "maratona";
export type SessionType = "rest" | "easy" | "long" | "intervals" | "tempo" | "strides";

export interface Session {
  type: SessionType;
  title: string;
  durationMin: number;
  zone: string; // ex.: "Z2", "Z4", "—"
  description: string;
}

export interface PlanDay {
  date: string; // YYYY-MM-DD
  planned: Session;
  /** Ajuste manual feito pelo coach no chat (tem prioridade sobre o planejado). */
  override?: Session & { reason: string };
}

export interface TrainingPlan {
  goal: Goal;
  daysPerWeek: number;
  longRunDay: number; // 0 = domingo
  weekStart: string; // primeiro dia do plano (o dia em que foi criado ou renovado)
  createdAt: number;
  baseWeeklyMin: number;
  /** Quantos dias o atleta pediu (pode ser maior que daysPerWeek, se não coube no volume). */
  requestedDays?: number;
  note?: string;
  days: PlanDay[];
}

export interface PlanOptions {
  goal: Goal;
  daysPerWeek: number; // 3–6
  longRunDay?: number; // 0–6, padrão domingo
  weekStart?: string;
}

export const GOAL_LABEL: Record<Goal, string> = {
  base: "Base aeróbica",
  "5k": "5 km",
  "10k": "10 km",
  meia: "Meia maratona (21 km)",
  maratona: "Maratona (42 km)",
};

const HARD: SessionType[] = ["intervals", "tempo", "long"];
export const isHard = (t: SessionType) => HARD.includes(t);

/** Volume semanal recente (minutos de corrida/caminhada) — média das últimas 4 semanas completas. */
export function recentWeeklyMinutes(activities: ActivitySummary[], today = localDate()): number {
  const start = addDays(mondayOf(today), -28);
  const end = mondayOf(today);
  const mins = activities
    .filter((a) => ["RUNNING", "WALKING"].includes(a.activityType))
    .filter((a) => {
      const d = localDate(new Date(a.startTimeInSeconds * 1000));
      return d >= start && d < end;
    })
    .reduce((s, a) => s + a.durationInSeconds / 60, 0);
  return Math.round(mins / 4);
}

function qualitySession(goal: Goal, slot: number, mins: number): Session {
  const m = Math.round(mins);
  if (goal === "base") {
    const total = Math.max(m, 30);
    return { type: "strides", title: "Leve + educativos", durationMin: total, zone: "Z2", description: `${total - 8} min leve em Z2 + 6 tiros de 20 s soltos (recuperação andando).` };
  }
  const intervalsFirst = goal === "5k" || goal === "10k";
  if ((slot === 0) === intervalsFirst) {
    const reps = goal === "5k" ? 6 : 5;
    const repMin = goal === "5k" ? 3 : 4;
    // 15 aquecimento + tiros com 2 min de trote entre eles + 10 desaquecimento
    const total = Math.max(m, 15 + reps * repMin + (reps - 1) * 2 + 10);
    return {
      type: "intervals",
      title: `Intervalado ${reps}×${repMin} min`,
      durationMin: total,
      zone: "Z4–Z5",
      description: `15 min aquecimento leve · ${reps}× ${repMin} min forte (Z4–Z5) com 2 min de trote entre eles · ${total - 15 - reps * repMin - (reps - 1) * 2} min desaquecimento.`,
    };
  }
  const tempo = Math.max(15, Math.round(m * 0.45));
  const total = Math.max(m, 15 + tempo + 10);
  return {
    type: "tempo",
    title: `Ritmo ${tempo} min`,
    durationMin: total,
    zone: "Z3–Z4",
    description: `15 min aquecimento · ${tempo} min em ritmo de prova controlado (Z3–Z4) · ${total - 15 - tempo} min desaquecimento.`,
  };
}

const easy = (mins: number): Session => ({
  type: "easy",
  title: "Rodagem leve",
  durationMin: Math.round(mins),
  zone: "Z2",
  description: `${Math.round(mins)} min confortáveis em Z2 (dá para conversar).`,
});
const rest = (): Session => ({ type: "rest", title: "Descanso", durationMin: 0, zone: "—", description: "Descanso ou mobilidade leve (10–15 min)." });

/** Distribui os dias de treino na semana, longão no dia escolhido e treinos fortes espaçados. */
function pickTrainingDays(daysPerWeek: number, longRunDay: number): number[] {
  // Ordem de preferência a partir do dia seguinte ao longão, espaçando os dias.
  const prefs: Record<number, number[]> = {
    3: [2, 4],
    4: [2, 4, 5],
    5: [1, 2, 4, 5],
    6: [1, 2, 3, 4, 5],
  };
  const offsets = prefs[daysPerWeek] ?? prefs[4];
  return [longRunDay, ...offsets.map((o) => (longRunDay + o) % 7)];
}

/** Distância entre dias da semana considerando a virada (sábado → domingo → segunda). */
const circDist = (a: number, b: number) => Math.min((a - b + 7) % 7, (b - a + 7) % 7);

/**
 * Escolhe os dias dos treinos fortes entre os dias de treino, maximizando a distância
 * ao longão e entre si (nunca dois fortes em dias seguidos, nem na virada da semana).
 */
function pickQualityDays(trainingDays: number[], longRunDay: number, count: number): number[] {
  const candidates = trainingDays.filter((d) => d !== longRunDay);
  if (count === 1) {
    return [candidates.reduce((best, d) => (circDist(d, longRunDay) > circDist(best, longRunDay) ? d : best))];
  }
  let best: number[] = [];
  let bestScore = -1;
  for (const a of candidates)
    for (const b of candidates) {
      if (a >= b) continue;
      const score = Math.min(circDist(a, longRunDay), circDist(b, longRunDay), circDist(a, b));
      if (score > bestScore) [best, bestScore] = [[a, b], score];
    }
  // Sem par com folga de 2 dias: fica só com 1 treino forte (segurança acima de volume).
  return bestScore >= 2 ? best : [best[0]];
}

/**
 * Gera o plano respeitando o volume seguro: se os dias pedidos não cabem no volume
 * (ex.: 6 dias com pouco histórico), reduz os treinos fortes e depois os dias, e explica.
 */
export function generatePlan(opts: PlanOptions, activities: ActivitySummary[], metrics?: CoachMetrics): TrainingPlan {
  const requested = Math.min(6, Math.max(3, Math.round(opts.daysPerWeek)));
  const total = (p: TrainingPlan) => p.days.reduce((s, d) => s + d.planned.durationMin, 0);
  let plan = buildPlan({ ...opts, daysPerWeek: requested }, activities, metrics);
  if (total(plan) > plan.baseWeeklyMin * 1.15) plan = buildPlan({ ...opts, daysPerWeek: requested }, activities, metrics, 1);
  let days = requested;
  while (total(plan) > plan.baseWeeklyMin * 1.15 && days > 3) {
    days--;
    plan = buildPlan({ ...opts, daysPerWeek: days }, activities, metrics, 1);
  }
  plan.requestedDays = requested;
  if (days < requested) {
    plan.note = `Com seu volume atual (~${plan.baseWeeklyMin} min/semana), ${days} dias de treino bastam. Os dias aumentam conforme o volume cresce.`;
  }
  return plan;
}

function buildPlan(opts: PlanOptions, activities: ActivitySummary[], metrics?: CoachMetrics, maxQuality?: number): TrainingPlan {
  const daysPerWeek = Math.min(6, Math.max(3, Math.round(opts.daysPerWeek)));
  const longRunDay = opts.longRunDay ?? 0;
  // O plano cobre os próximos 7 dias a partir de hoje (criado num domingo, não fica no passado).
  const weekStart = opts.weekStart ?? localDate();

  // Volume: +5% sobre a média recente; segura se a carga já está alta (ACWR > 1,3).
  const recent = recentWeeklyMinutes(activities);
  const floor = { base: 120, "5k": 140, "10k": 160, meia: 200, maratona: 240 }[opts.goal];
  const grow = metrics?.acwr != null && metrics.acwr > 1.3 ? 1 : 1.05;
  const weekly = Math.round(Math.max(floor, recent * grow));

  const longCap = { base: 90, "5k": 75, "10k": 90, meia: 120, maratona: 160 }[opts.goal];
  const longMin = Math.min(longCap, Math.round(weekly * 0.3));
  const qualityCount = Math.min(maxQuality ?? 2, opts.goal === "base" ? 1 : daysPerWeek >= 5 ? 2 : 1);
  const qualityMin = Math.round(weekly * 0.18);
  const easyCount = daysPerWeek - 1 - qualityCount;

  const trainingDays = pickTrainingDays(daysPerWeek, longRunDay);
  const qualityDays = pickQualityDays(trainingDays, longRunDay, qualityCount);
  // Treinos fortes primeiro (a estrutura define a duração); as rodagens leves ficam com o que sobra.
  const qualitySessions = qualityDays.map((_, i) => qualitySession(opts.goal, i, qualityMin));
  const qualityTotal = qualitySessions.reduce((sum, q) => sum + q.durationMin, 0);
  const leveCount = easyCount + (qualityCount - qualityDays.length); // forte descartado vira leve
  const easyMin = leveCount > 0 ? Math.max(20, Math.round((weekly - longMin - qualityTotal) / leveCount)) : 0;

  const days: PlanDay[] = [];
  let q = 0;
  for (let i = 0; i < 7; i++) {
    const date = addDays(weekStart, i);
    const wd = weekday(date);
    let planned: Session;
    if (wd === longRunDay) {
      planned = {
        type: "long",
        title: `Longão ${longMin} min`,
        durationMin: longMin,
        zone: "Z2",
        description: `${longMin} min contínuos em Z2. Hidrate a cada 20–30 min se passar de 75 min.`,
      };
    } else if (qualityDays.includes(wd)) {
      planned = qualitySessions[q++];
    } else if (trainingDays.includes(wd)) {
      planned = easy(easyMin);
    } else {
      planned = rest();
    }
    days.push({ date, planned });
  }

  return { goal: opts.goal, daysPerWeek, longRunDay, weekStart, createdAt: Date.now(), baseWeeklyMin: weekly, days };
}

export interface Adjustment {
  session: Session;
  adjusted: boolean;
  reason?: string;
  signals: string[];
}

/** Sinais de fadiga do dia, com os números (para explicar o ajuste). */
export function fatigueSignals(m: CoachMetrics): { severe: string[]; mild: string[] } {
  const severe: string[] = [];
  const mild: string[] = [];
  if (m.readiness < 45) severe.push(`prontidão ${m.readiness}/100`);
  else if (m.readiness < 60) mild.push(`prontidão ${m.readiness}/100`);
  if (m.hrvBaseline && m.hrvDeltaPct <= -12) severe.push(`HRV ${m.hrv7} ms (${m.hrvDeltaPct}% vs base)`);
  else if (m.hrvBaseline && m.hrvDeltaPct <= -7) mild.push(`HRV ${m.hrv7} ms (${m.hrvDeltaPct}% vs base)`);
  if (m.sleepScore < 50) severe.push(`sono com score ${m.sleepScore}`);
  else if (m.sleepScore < 65) mild.push(`sono com score ${m.sleepScore}`);
  if (m.acwr != null && m.acwr > 1.5) severe.push(`ACWR ${m.acwr.toFixed(2).replace(".", ",")}`);
  else if (m.acwr != null && m.acwr > 1.3) mild.push(`ACWR ${m.acwr.toFixed(2).replace(".", ",")}`);
  return { severe, mild };
}

/**
 * Ajusta o treino de HOJE (dias futuros ficam como planejados: os dados de amanhã ainda não existem).
 * - 1 sinal grave ou 2+ leves: treino forte vira descanso/leve curto.
 * - 1 sinal leve: treino forte vira rodagem leve; longão é encurtado em 30%.
 */
export function adaptDay(day: PlanDay, m: CoachMetrics, today = localDate()): Adjustment {
  const base = day.override ?? day.planned;
  if (day.override) return { session: base, adjusted: true, reason: day.override.reason, signals: [] };
  if (day.date !== today || !isHard(base.type)) return { session: base, adjusted: false, signals: [] };

  const { severe, mild } = fatigueSignals(m);
  const signals = [...severe, ...mild];
  const list = (s: string[]) => s.join(", ").replace(/, ([^,]*)$/, " e $1");

  if (severe.length >= 1 || mild.length >= 2) {
    const mins = Math.min(30, Math.round(base.durationMin * 0.4));
    return {
      session:
        severe.length >= 2
          ? rest()
          : { type: "easy", title: "Regenerativo", durationMin: mins, zone: "Z1–Z2", description: `${mins} min bem leves (Z1–Z2) ou descanso, se preferir.` },
      adjusted: true,
      reason: `Trocado (era "${base.title}") porque ${list(signals)} ${signals.length > 1 ? "indicam" : "indica"} que o corpo ainda está recuperando.`,
      signals,
    };
  }
  if (mild.length === 1) {
    if (base.type === "long") {
      const mins = Math.round(base.durationMin * 0.7);
      return {
        session: { ...base, title: `Longão encurtado ${mins} min`, durationMin: mins, description: `${mins} min em Z2, sem acelerar no final.` },
        adjusted: true,
        reason: `Encurtado 30% (era ${base.durationMin} min) por causa de ${signals[0]}.`,
        signals,
      };
    }
    return {
      session: easy(Math.round(base.durationMin * 0.8)),
      adjusted: true,
      reason: `"${base.title}" virou rodagem leve por causa de ${signals[0]}. O treino forte pode ir para outro dia da semana.`,
      signals,
    };
  }
  return { session: base, adjusted: false, signals: [] };
}

/** Treino considerado feito se houve atividade no dia com pelo menos metade do tempo planejado. */
export function dayDone(day: PlanDay, activities: ActivitySummary[], planned: Session): boolean {
  if (planned.type === "rest") return false;
  const mins = activities
    .filter((a) => localDate(new Date(a.startTimeInSeconds * 1000)) === day.date)
    .reduce((s, a) => s + a.durationInSeconds / 60, 0);
  return mins >= planned.durationMin * 0.5;
}
