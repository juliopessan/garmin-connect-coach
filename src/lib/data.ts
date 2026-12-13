import { isDemoMode } from "./garmin/config";
import { mockAthleteData } from "./garmin/mock";
import { store } from "./store";
import type { ActivitySummary, AthleteData, DailySummary, HrvSummary, SleepSummary } from "./garmin/types";

const byDate = <T extends { calendarDate: string }>(a: T, b: T) => a.calendarDate.localeCompare(b.calendarDate);
const byStart = (a: ActivitySummary, b: ActivitySummary) => a.startTimeInSeconds - b.startTimeInSeconds;

/**
 * Ponto único de leitura.
 * Há dados reais quando existem resumos diários no banco, vindos do sincronizador
 * (acesso pessoal) ou dos webhooks da API oficial. Sem eles, o app usa o modo demo.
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
      dailies: dailies.sort(byDate),
      sleeps: sleeps.sort(byDate),
      hrv: hrv.sort(byDate),
      activities: activities.sort(byStart),
    };
  }

  const demo = mockAthleteData();
  const phone = activities.filter((a) => a.source === "phone-gps");
  demo.activities = [...demo.activities, ...phone].sort(byStart);
  return demo;
}

/** O botão "Conectar Garmin" (OAuth oficial) só aparece com credenciais do programa de desenvolvedor. */
export const officialApiAvailable = () => !isDemoMode();
