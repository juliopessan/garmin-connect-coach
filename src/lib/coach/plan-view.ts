import { getAthleteData } from "../data";
import { localDate, weekday, WEEKDAY_PT } from "../dates";
import { store } from "../store";
import { computeMetrics, type CoachMetrics } from "./metrics";
import { adaptDay, dayDone, generatePlan, GOAL_LABEL, type Session, type TrainingPlan } from "./plan";

export interface PlanDayView {
  date: string;
  weekday: string;
  session: Session;
  planned: Session;
  adjusted: boolean;
  reason?: string;
  done: boolean;
  isToday: boolean;
  isPast: boolean;
}

export interface PlanView {
  goal: string;
  goalKey: TrainingPlan["goal"];
  daysPerWeek: number;
  longRunDay: number;
  weekStart: string;
  baseWeeklyMin: number;
  note?: string;
  today: string;
  days: PlanDayView[];
}

/**
 * Carrega o plano e o renova quando os 7 dias acabam: gera os próximos com o mesmo objetivo,
 * recalculando o volume pelo que foi treinado de fato (progressão adaptativa).
 */
export async function loadPlan(): Promise<{ plan: TrainingPlan | undefined; metrics: CoachMetrics; activities: Awaited<ReturnType<typeof getAthleteData>>["activities"] }> {
  const data = await getAthleteData();
  const metrics = computeMetrics(data);
  let plan = await store.getPlan();
  const today = localDate();
  // Os 7 dias acabaram: gera os próximos 7 a partir de hoje, com o volume do que foi treinado.
  if (plan && today > plan.days[plan.days.length - 1].date) {
    plan = generatePlan(
      { goal: plan.goal, daysPerWeek: plan.requestedDays ?? plan.daysPerWeek, longRunDay: plan.longRunDay, weekStart: today },
      data.activities,
      metrics,
    );
    await store.setPlan(plan);
  }
  return { plan, metrics, activities: data.activities };
}

export function toView(plan: TrainingPlan, metrics: CoachMetrics, activities: Parameters<typeof dayDone>[1]): PlanView {
  const today = localDate();
  return {
    goal: GOAL_LABEL[plan.goal],
    goalKey: plan.goal,
    daysPerWeek: plan.daysPerWeek,
    longRunDay: plan.longRunDay,
    weekStart: plan.weekStart,
    baseWeeklyMin: plan.baseWeeklyMin,
    note: plan.note,
    today,
    days: plan.days.map((d) => {
      const a = adaptDay(d, metrics, today);
      return {
        date: d.date,
        weekday: WEEKDAY_PT[weekday(d.date)],
        session: a.session,
        planned: d.planned,
        adjusted: a.adjusted,
        reason: a.reason,
        done: d.date <= today && dayDone(d, activities, a.session),
        isToday: d.date === today,
        isPast: d.date < today,
      };
    }),
  };
}

export async function getPlanView(): Promise<PlanView | null> {
  const { plan, metrics, activities } = await loadPlan();
  return plan ? toView(plan, metrics, activities) : null;
}
