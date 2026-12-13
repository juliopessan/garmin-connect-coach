import { isDemoMode } from "./garmin/config";
import { mockAthleteData } from "./garmin/mock";
import { store } from "./store";
import type { ActivitySummary, AthleteData, DailySummary, HrvSummary, SleepSummary } from "./garmin/types";

const byDate = <T extends { calendarDate: string }>(a: T, b: T) => a.calendarDate.localeCompare(b.calendarDate);

/** Ponto único de leitura: demo ou dados recebidos da Garmin via webhook/backfill. */
export async function getAthleteData(): Promise<AthleteData> {
  // Corridas gravadas pelo GPS do celular entram sempre, inclusive no modo demo.
  const phone = (await store.listSummaries<ActivitySummary & { source?: string }>("activities")).filter(
    (a) => a.source === "phone-gps",
  );
  if (isDemoMode() || !(await store.getTokens())) {
    const demo = mockAthleteData();
    demo.activities = [...demo.activities, ...phone].sort((a, b) => a.startTimeInSeconds - b.startTimeInSeconds);
    return demo;
  }
  return {
    source: "garmin",
    dailies: (await store.listSummaries<DailySummary>("dailies")).sort(byDate),
    sleeps: (await store.listSummaries<SleepSummary>("sleeps")).sort(byDate),
    hrv: (await store.listSummaries<HrvSummary>("hrv")).sort(byDate),
    activities: (await store.listSummaries<ActivitySummary>("activities")).sort(
      (a, b) => a.startTimeInSeconds - b.startTimeInSeconds,
    ),
  };
}
