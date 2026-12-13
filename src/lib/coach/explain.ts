import type { AthleteData } from "../garmin/types";
import { addDays, localDate } from "../dates";
import type { CoachMetrics } from "./metrics";

/**
 * Explicação de cada métrica do painel: a conta, os valores que entraram nela,
 * a tendência recente e o que significa. Também detecta dados contraditórios.
 */
export type MetricKey = "readiness" | "acwr" | "hrv" | "sleep" | "week" | "bodyBattery";

export interface MetricExplanation {
  key: MetricKey;
  title: string;
  formula: string;
  inputs: { label: string; value: string }[];
  trend: { label: string; value: number | null }[];
  trendLabel: string;
  reference?: { value: number; label: string };
  meaning: string;
}

export interface Contradiction {
  title: string;
  detail: string;
}

const fmt = (n: number, d = 0) => n.toFixed(d).replace(".", ",");
const lastN = <T,>(arr: T[], n: number) => arr.slice(Math.max(0, arr.length - n));
const short = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

export function explainMetrics(m: CoachMetrics, data: AthleteData): Record<MetricKey, MetricExplanation> {
  const sleeps = lastN(data.sleeps, 14);
  const hrvs = lastN(data.hrv, 14);
  const dailies = lastN(data.dailies, 14);
  const hrvScore = Math.max(0, Math.min(100, 50 + (m.hrvDeltaPct / 100) * 500));

  // km por semana nas últimas 6 semanas (janelas de 7 dias terminando hoje).
  const today = localDate();
  const weekly = Array.from({ length: 6 }, (_, i) => {
    const end = addDays(today, -7 * (5 - i));
    const start = addDays(end, -6);
    const km =
      data.activities
        .filter((a) => {
          const d = localDate(new Date(a.startTimeInSeconds * 1000));
          return d >= start && d <= end;
        })
        .reduce((s, a) => s + (a.distanceInMeters ?? 0), 0) / 1000;
    return { label: i === 5 ? "esta" : `-${5 - i} sem`, value: Math.round(km) };
  });

  const acwrMeaning =
    m.acwr == null
      ? `Com ${m.historyDays} dias de histórico, a média de 28 dias ainda não é confiável. O ACWR aparece a partir de 21 dias.`
      : m.acwr > 1.5
        ? "Carga recente bem acima do que você está acostumado: risco de lesão aumentado. Segure o volume."
        : m.acwr > 1.3
          ? "Carga subindo rápido. Ainda é aceitável, mas não aumente mais nesta semana."
          : m.acwr < 0.8
            ? "Carga recente abaixo do habitual: bom para recuperar; por muito tempo, perde condicionamento."
            : "Zona segura: você está treinando no ritmo a que o corpo está adaptado.";

  return {
    readiness: {
      key: "readiness",
      title: "Prontidão",
      formula: "35% sono + 35% Body Battery + 30% HRV − penalidade se o ACWR passar de 1,3 (máx. 30 pontos)",
      inputs: [
        { label: "Score do sono", value: `${m.sleepScore} × 0,35 = ${fmt(m.sleepScore * 0.35, 1)}` },
        { label: "Body Battery (pico)", value: `${m.bodyBattery} × 0,35 = ${fmt(m.bodyBattery * 0.35, 1)}` },
        { label: "HRV vs sua base", value: `${m.hrvDeltaPct > 0 ? "+" : ""}${m.hrvDeltaPct}% → ${fmt(hrvScore)} × 0,30 = ${fmt(hrvScore * 0.3, 1)}` },
        { label: "Penalidade de carga", value: m.acwr != null && m.acwr > 1.3 ? `−${fmt(Math.min(30, (m.acwr - 1.3) * 40), 1)}` : "nenhuma" },
        {
          label: "Total (arredondado)",
          value: `${fmt(
            m.sleepScore * 0.35 + m.bodyBattery * 0.35 + hrvScore * 0.3 - (m.acwr != null && m.acwr > 1.3 ? Math.min(30, (m.acwr - 1.3) * 40) : 0),
            1,
          )} → ${m.readiness}`,
        },
      ],
      trend: sleeps.map((s) => {
        const d = dailies.find((x) => x.calendarDate === s.calendarDate);
        const sc = s.overallSleepScore?.value;
        const bb = d?.bodyBatteryHighestValue;
        return { label: short(s.calendarDate), value: sc != null && bb != null ? Math.round(0.35 * sc + 0.35 * bb + 0.3 * 50) : null };
      }),
      trendLabel: "Sono + Body Battery por dia (HRV neutro), 14 dias",
      meaning:
        m.readiness >= 70
          ? "Corpo recuperado: dia bom para o treino forte do plano."
          : m.readiness >= 45
            ? "Recuperação parcial: treino moderado; deixe o forte para quando subir."
            : "Recuperação baixa: priorize descanso ou treino bem leve.",
    },
    acwr: {
      key: "acwr",
      title: "ACWR (carga aguda : crônica)",
      formula: "Média de carga dos últimos 7 dias ÷ média dos últimos 28 dias (só dias com dados). Carga = TRIMP: minutos × intensidade da FC.",
      inputs: [
        { label: "Carga aguda (7 dias)", value: `${m.acuteLoad} TRIMP/dia` },
        { label: "Carga crônica (28 dias)", value: `${m.chronicLoad} TRIMP/dia` },
        { label: "Histórico disponível", value: `${m.historyDays} dias` },
      ],
      trend: lastN(m.loadByDay, 14).map((d) => ({ label: short(d.date), value: d.load })),
      trendLabel: "Carga diária (TRIMP), 14 dias",
      meaning: acwrMeaning,
    },
    hrv: {
      key: "hrv",
      title: "HRV (variabilidade da frequência cardíaca)",
      formula: "Média das últimas 7 noites comparada com a média das últimas 28 (sua base).",
      inputs: [
        { label: "Média 7 noites", value: `${m.hrv7} ms` },
        { label: "Sua base (28 noites)", value: `${m.hrvBaseline} ms` },
        { label: "Diferença", value: `${m.hrvDeltaPct > 0 ? "+" : ""}${m.hrvDeltaPct}%` },
        { label: "Fonte", value: m.hrvSource },
      ],
      trend: hrvs.map((h) => ({ label: short(h.calendarDate), value: h.lastNightAvg ?? null })),
      trendLabel: "HRV por noite (ms), 14 noites",
      reference: m.hrvBaseline ? { value: m.hrvBaseline, label: "base" } : undefined,
      meaning:
        m.hrvDeltaPct <= -12
          ? "Bem abaixo da sua base: sinal forte de fadiga, estresse ou doença começando."
          : m.hrvDeltaPct <= -7
            ? "Abaixo da sua base: o corpo está pedindo recuperação."
            : m.hrvDeltaPct >= 7
              ? "Acima da sua base: boa adaptação ao treino."
              : "Dentro da faixa normal para você (±7%).",
    },
    sleep: {
      key: "sleep",
      title: "Sono",
      formula: m.sleepScoreEstimated
        ? "Horas da última noite. O Apple Health não tem score de sono: o score é estimado pela duração (8 h ≈ 85)."
        : "Horas e score da última noite (score calculado pelo Garmin: duração, fases e interrupções).",
      inputs: [
        { label: "Duração", value: m.sleepHours != null ? `${fmt(m.sleepHours, 1)} h` : "sem dado" },
        { label: "Score", value: m.sleepScoreEstimated ? `${m.sleepScore}/100 (estimado pela duração)` : `${m.sleepScore}/100` },
        { label: "Média 14 noites", value: (() => { const v = sleeps.map((s) => s.overallSleepScore?.value).filter((x): x is number => x != null); return v.length ? `${Math.round(v.reduce((a, b) => a + b, 0) / v.length)}/100` : "sem dado"; })() },
      ],
      trend: sleeps.map((s) => ({ label: short(s.calendarDate), value: s.overallSleepScore?.value ?? null })),
      trendLabel: "Score do sono por noite, 14 noites",
      meaning: m.sleepScore >= 80 ? "Noite de boa qualidade." : m.sleepScore >= 60 ? "Noite razoável." : "Noite ruim: pesa bastante na recuperação de hoje.",
    },
    week: {
      key: "week",
      title: "Volume da semana",
      formula: "Soma da distância das atividades nos últimos 7 dias (Garmin + GPS do celular).",
      inputs: [
        { label: "Últimos 7 dias", value: `${m.weekKm} km` },
        { label: "Média das 5 semanas anteriores", value: `${Math.round(weekly.slice(0, 5).reduce((s, w) => s + (w.value ?? 0), 0) / 5)} km` },
        { label: "FC de repouso (14 dias)", value: `${m.restingHr} bpm` },
      ],
      trend: weekly,
      trendLabel: "km por semana, 6 semanas",
      meaning: "Aumente o volume aos poucos (cerca de 10% por semana) para reduzir o risco de lesão.",
    },
    bodyBattery: {
      key: "bodyBattery",
      title: "Body Battery",
      formula: "Pico do dia calculado pelo Garmin a partir de HRV, estresse, sono e atividade.",
      inputs: [
        { label: "Pico de hoje", value: `${m.bodyBattery}` },
        { label: "Média 14 dias", value: (() => { const v = dailies.map((d) => d.bodyBatteryHighestValue).filter((x): x is number => x != null); return v.length ? `${Math.round(v.reduce((a, b) => a + b, 0) / v.length)}` : "sem dado"; })() },
      ],
      trend: dailies.map((d) => ({ label: short(d.calendarDate), value: d.bodyBatteryHighestValue ?? null })),
      trendLabel: "Pico diário, 14 dias",
      meaning: m.bodyBattery >= 75 ? "Energia alta para o dia." : m.bodyBattery >= 40 ? "Energia moderada." : "Energia baixa: evite esforço intenso.",
    },
  };
}

/** Situações em que os dados não batem entre si (ou estão desatualizados). */
export function detectContradictions(m: CoachMetrics, data: AthleteData): Contradiction[] {
  const out: Contradiction[] = [];
  const lastDaily = data.dailies.at(-1)?.calendarDate;
  const lastSleep = data.sleeps.at(-1);
  const today = localDate();

  if (data.source === "garmin" && lastDaily && lastDaily < addDays(today, -1)) {
    out.push({
      title: "Dados desatualizados",
      detail: `O último dia sincronizado é ${short(lastDaily)}. Prontidão e plano usam esses números até a próxima sincronização.`,
    });
  }
  if (m.bodyBattery >= 75 && m.sleepScore < 60) {
    out.push({
      title: "Body Battery alto, mas o sono foi ruim",
      detail: `Body Battery em ${m.bodyBattery}, mas o score do sono foi ${m.sleepScore}. A energia pode cair rápido: não confie só no Body Battery hoje.`,
    });
  }
  if (m.readiness >= 70 && m.hrvBaseline && m.hrvDeltaPct <= -7) {
    out.push({
      title: "Prontidão boa, mas HRV abaixo da base",
      detail: `A prontidão está em ${m.readiness}, puxada por sono e Body Battery, mas a HRV está ${m.hrvDeltaPct}% abaixo da sua base. Vá com cautela no treino forte.`,
    });
  }
  if (lastSleep && m.sleepHours != null && m.sleepHours >= 7.5 && m.sleepScore < 60) {
    out.push({
      title: "Dormiu bastante, mas mal",
      detail: `${fmt(m.sleepHours, 1)} h de sono com score ${m.sleepScore}: muitas interrupções ou pouco sono profundo. Duração sozinha engana.`,
    });
  }
  const rhrs = data.dailies.map((d) => d.restingHeartRateInBeatsPerMinute).filter((x): x is number => x != null);
  const rhrToday = rhrs.at(-1);
  const rhrBase = rhrs.length > 7 ? rhrs.slice(-15, -1).reduce((a, b) => a + b, 0) / Math.min(14, rhrs.length - 1) : null;
  if (rhrToday != null && rhrBase != null && rhrToday - rhrBase >= 5 && m.hrvDeltaPct > -7) {
    out.push({
      title: "FC de repouso subiu, mas a HRV está normal",
      detail: `FC de repouso em ${rhrToday} bpm, ${Math.round(rhrToday - rhrBase)} acima da sua média, com HRV normal. Pode ser calor, álcool, cafeína ou início de gripe: observe amanhã.`,
    });
  }
  return out;
}
