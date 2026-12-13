import { isDemoMode } from "./garmin/config";
import { mockAthleteData } from "./garmin/mock";
import { store } from "./store";
import type { ActivitySummary, AthleteData, DailySummary, HrvSummary, SleepSummary } from "./garmin/types";
import { APPLE_SOURCE, sameWorkout } from "./apple-health";

/**
 * Junta registros do mesmo dia vindos de fontes diferentes: o Garmin tem prioridade
 * e o Apple Health só completa campos que faltam.
 */
function mergeByDate<T extends { calendarDate: string; source?: string }>(items: T[]): T[] {
  const byDate = new Map<string, T>();
  const rank = (x: T) => (x.source === APPLE_SOURCE ? 0 : 1); // Garmin (sem source) vence
  for (const item of [...items].sort((a, b) => rank(a) - rank(b))) {
    const prev = byDate.get(item.calendarDate);
    const defined = Object.fromEntries(Object.entries(item).filter(([, v]) => v != null)) as T;
    byDate.set(item.calendarDate, prev ? { ...prev, ...defined } : item);
  }
  return [...byDate.values()];
}

/** HRV não se mistura entre fontes (escalas diferentes): por dia, Garmin se houver, senão Apple. */
function pickHrv(items: HrvSummary[]): HrvSummary[] {
  const byDate = new Map<string, HrvSummary>();
  for (const h of items) {
    const prev = byDate.get(h.calendarDate);
    if (!prev || (prev.source === APPLE_SOURCE && h.source !== APPLE_SOURCE)) byDate.set(h.calendarDate, h);
  }
  return [...byDate.values()];
}

/** Treinos do Apple Health que coincidem com um do Garmin ou do GPS do celular são descartados. */
function dedupeActivities(items: ActivitySummary[]): ActivitySummary[] {
  const others = items.filter((a) => a.source !== APPLE_SOURCE);
  const apple = items.filter((a) => a.source === APPLE_SOURCE && !others.some((o) => sameWorkout(o, a)));
  return [...others, ...apple];
}

const byDate = <T extends { calendarDate: string }>(a: T, b: T) => a.calendarDate.localeCompare(b.calendarDate);
const byStart = (a: ActivitySummary, b: ActivitySummary) => a.startTimeInSeconds - b.startTimeInSeconds;

/**
 * Ponto único de leitura.
 * Há dados reais quando existem resumos diários no banco: Garmin (sincronizador ou API
 * oficial) e/ou Apple Health (Atalho do iOS). Sem eles, o app usa o modo demo.
 * Corridas gravadas pelo GPS do celular entram nos dois casos.
 */
export async function getAthleteData(): Promise<AthleteData> {
  const [dailies, sleeps, hrv, activities] = await Promise.all([
    store.listSummaries<DailySummary>("dailies"),
    store.listSummaries<SleepSummary>("sleeps"),
    store.listSummaries<HrvSummary>("hrv"),
    store.listSummaries<ActivitySummary & { source?: string }>("activities"),
  ]);

  const forcedDemo = process.env.GARMIN_DEMO === "1";
  if (!forcedDemo && dailies.length > 0) {
    return {
      source: "garmin",
      dailies: mergeByDate(dailies).sort(byDate),
      sleeps: mergeByDate(sleeps).sort(byDate),
      hrv: pickHrv(hrv).sort(byDate),
      activities: dedupeActivities(activities).sort(byStart),
    };
  }

  const demo = mockAthleteData();
  const phone = activities.filter((a) => a.source === "phone-gps");
  demo.activities = [...demo.activities, ...phone].sort(byStart);
  return demo;
}

/** O botão "Conectar Garmin" (OAuth oficial) só aparece com credenciais do programa de desenvolvedor. */
export const officialApiAvailable = () => !isDemoMode();
