import type { AthleteData } from "./types";

// Gerador determinístico: os mesmos dados a cada carregamento.
function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

export function mockAthleteData(days = 42): AthleteData {
  const r = rng(42);
  const out: AthleteData = { source: "demo", dailies: [], sleeps: [], hrv: [], activities: [] };
  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const date = d.toISOString().slice(0, 10);
    const dow = d.getDay();
    // Últimos 5 dias: bloco pesado, HRV caindo (para o coach ter o que dizer).
    const fatigue = i < 5 ? (5 - i) * 0.6 : 0;
    out.dailies.push({
      calendarDate: date,
      steps: Math.round(7000 + r() * 6000),
      restingHeartRateInBeatsPerMinute: Math.round(48 + r() * 3 + fatigue),
      averageStressLevel: Math.round(25 + r() * 10 + fatigue * 3),
      bodyBatteryHighestValue: Math.round(85 - fatigue * 6 + r() * 10),
      bodyBatteryLowestValue: Math.round(20 + r() * 10),
      activeKilocalories: Math.round(400 + r() * 500),
    });
    out.sleeps.push({
      calendarDate: date,
      durationInSeconds: Math.round((6.3 + r() * 1.8 - fatigue * 0.15) * 3600),
      deepSleepDurationInSeconds: Math.round((1 + r() * 0.6) * 3600),
      remSleepInSeconds: Math.round((1.3 + r() * 0.5) * 3600),
      overallSleepScore: { value: Math.round(78 + r() * 12 - fatigue * 4) },
    });
    out.hrv.push({ calendarDate: date, lastNightAvg: Math.round(62 + r() * 6 - fatigue * 3) });

    const plan: Record<number, [string, number, number, number] | null> = {
      // [tipo, minutos, FC média, pace m/s]
      0: ["RUNNING", 95, 148, 3.0], // longão domingo
      1: null,
      2: ["RUNNING", 50, 162, 3.5], // intervalado
      3: ["CYCLING", 60, 135, 8.0],
      4: ["RUNNING", 45, 145, 3.1],
      5: null,
      6: ["RUNNING", 40, 140, 3.0],
    };
    const p = plan[dow];
    if (p) {
      const [type, min, hr, speed] = p;
      const dur = Math.round((min + (i < 5 ? 15 : 0)) * 60 * (0.9 + r() * 0.2));
      out.activities.push({
        summaryId: `demo-${date}`,
        activityType: type,
        activityName: type === "RUNNING" ? "Corrida" : "Pedal",
        startTimeInSeconds: Math.floor(d.setHours(6, 30) / 1000),
        durationInSeconds: dur,
        distanceInMeters: Math.round(dur * speed),
        averageHeartRateInBeatsPerMinute: Math.round(hr + r() * 6 + fatigue * 2),
        maxHeartRateInBeatsPerMinute: Math.round(hr + 20 + r() * 8),
        averageSpeedInMetersPerSecond: speed,
      });
    }
  }
  return out;
}
