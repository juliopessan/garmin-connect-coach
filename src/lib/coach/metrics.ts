import type { ActivitySummary, AthleteData } from "../garmin/types";

/**
 * Carga de treino aproximada (TRIMP de Banister simplificado):
 * minutos × intensidade relativa da FC. Sem FC, usa só a duração.
 */
export function activityLoad(a: ActivitySummary, restingHr = 50, maxHr = 190) {
  const min = a.durationInSeconds / 60;
  if (!a.averageHeartRateInBeatsPerMinute) return min * 0.5;
  const hrr = (a.averageHeartRateInBeatsPerMinute - restingHr) / (maxHr - restingHr);
  return min * hrr * 0.64 * Math.exp(1.92 * hrr);
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
const dayKey = (s: number) => new Date(s * 1000).toISOString().slice(0, 10);

export function computeMetrics(data: AthleteData) {
  const maxHr = Math.max(185, ...data.activities.map((a) => a.maxHeartRateInBeatsPerMinute ?? 0));
  const rhr = avg(data.dailies.slice(-14).map((d) => d.restingHeartRateInBeatsPerMinute ?? 50)) || 50;

  // Carga diária dos últimos 28 dias.
  const loadByDay = new Map<string, number>();
  for (const a of data.activities) {
    const k = dayKey(a.startTimeInSeconds);
    loadByDay.set(k, (loadByDay.get(k) ?? 0) + activityLoad(a, rhr, maxHr));
  }
  const days: { date: string; load: number }[] = [];
  for (let i = 27; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const k = d.toISOString().slice(0, 10);
    days.push({ date: k, load: Math.round(loadByDay.get(k) ?? 0) });
  }
  // Dias anteriores ao início dos dados não são "descanso": ficam fora da média crônica.
  const firstDates = [
    data.dailies[0]?.calendarDate,
    data.activities[0] ? dayKey(data.activities[0].startTimeInSeconds) : undefined,
  ].filter((d): d is string => Boolean(d));
  const firstDay = firstDates.sort()[0];
  const historyDays = firstDay ? Math.floor((Date.now() - new Date(firstDay + "T00:00:00Z").getTime()) / 86400e3) + 1 : 0;
  const window = days.slice(-Math.min(28, Math.max(1, historyDays)));
  const acute = avg(days.slice(-7).map((d) => d.load));
  const chronic = avg(window.map((d) => d.load));
  // ACWR só é confiável com ~3 semanas de histórico.
  const acwrReliable = historyDays >= 21 && chronic > 0;
  const acwr = acwrReliable ? acute / chronic : null;

  // HRV: média de 7 dias vs linha de base de 28 dias.
  // Apple (SDNN) e Garmin (RMSSD) medem HRV em escalas diferentes: a base usa só a fonte mais recente.
  const hrvSource = data.hrv.at(-1)?.source ?? "garmin";
  const hrvVals = data.hrv
    .filter((h) => (h.source ?? "garmin") === hrvSource)
    .map((h) => h.lastNightAvg)
    .filter((v): v is number => v != null);
  const hrv7 = avg(hrvVals.slice(-7));
  const hrvBase = avg(hrvVals.slice(-28));
  const hrvDelta = hrvBase ? (hrv7 - hrvBase) / hrvBase : 0;

  const lastSleep = data.sleeps.at(-1);
  const lastDaily = data.dailies.at(-1);
  // Sem score (Apple Health não tem): estima pela duração e sinaliza como estimado.
  const measuredScore = lastSleep?.overallSleepScore?.value;
  const sleepScoreEstimated = measuredScore == null;
  const sleepScore =
    measuredScore ?? (lastSleep?.durationInSeconds ? Math.min(100, Math.round((lastSleep.durationInSeconds / 3600 / 8) * 85)) : 70);
  const bodyBattery = lastDaily?.bodyBatteryHighestValue ?? 70;

  // Prontidão 0-100: heurística transparente, não diagnóstico.
  // HRV 10% abaixo da base => 0; 10% acima => 100.
  const hrvScore = Math.max(0, Math.min(100, 50 + hrvDelta * 500));
  let readiness = 0.35 * sleepScore + 0.35 * bodyBattery + 0.3 * hrvScore;
  // Penalidade por carga alta, com teto: sozinha nunca zera a prontidão.
  if (acwr != null && acwr > 1.3) readiness -= Math.min(30, (acwr - 1.3) * 40);
  readiness = Math.round(Math.max(0, Math.min(100, readiness)));

  return {
    readiness,
    acwr: acwr == null ? null : +acwr.toFixed(2),
    historyDays,
    acuteLoad: Math.round(acute),
    chronicLoad: Math.round(chronic),
    hrv7: Math.round(hrv7),
    hrvBaseline: Math.round(hrvBase),
    hrvDeltaPct: Math.round(hrvDelta * 100),
    restingHr: Math.round(rhr),
    sleepScore,
    sleepScoreEstimated,
    hrvSource: hrvSource === "apple-health" ? "Apple Health (SDNN)" : "Garmin (RMSSD)",
    sleepHours: lastSleep ? +(lastSleep.durationInSeconds / 3600).toFixed(1) : null,
    bodyBattery,
    loadByDay: days,
    weekKm: Math.round(
      data.activities
        .filter((a) => a.startTimeInSeconds * 1000 > Date.now() - 7 * 86400e3)
        .reduce((s, a) => s + (a.distanceInMeters ?? 0), 0) / 1000,
    ),
  };
}

export type CoachMetrics = ReturnType<typeof computeMetrics>;
