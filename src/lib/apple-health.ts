import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { z } from "zod";
import type { ActivitySummary } from "./garmin/types";
import { localDate } from "./dates";
import { store } from "./store";

/**
 * Apple Health → Garmin Coach, via um Atalho do iOS (app Atalhos), sem app nem assinatura.
 * O Atalho envia um JSON por dia com "Authorization: Bearer <token>".
 * O token é gerado no app, mostrado uma vez e guardado só como hash.
 */
export const APPLE_SOURCE = "apple-health";

const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export async function createAppleToken(): Promise<string> {
  const token = `ah_${randomBytes(24).toString("base64url")}`;
  await store.setAppleHealth({ tokenHash: hash(token), createdAt: Date.now() });
  return token;
}

export async function verifyAppleToken(req: Request): Promise<boolean> {
  const state = await store.getAppleHealth();
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!state || !token) return false;
  const a = Buffer.from(hash(token));
  const b = Buffer.from(state.tokenHash);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Número vindo do Atalho, em formato brasileiro ou americano:
 * 7.5 · "7,5" · "12.034" (milhar) · "12.034,5" · "12,034.5" · "7,5 h" · "" (vazio = ausente).
 */
export function parseLocaleNumber(v: unknown): number | undefined {
  if (v == null || v === "") return undefined;
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  let t = String(v).replace(/[\s\u00a0]/g, "").match(/-?[\d.,]+/)?.[0];
  if (!t || !/\d/.test(t)) return undefined;
  const lastDot = t.lastIndexOf(".");
  const lastComma = t.lastIndexOf(",");
  if (lastDot >= 0 && lastComma >= 0) {
    // Os dois aparecem: o que vem por último é o decimal.
    t = lastComma > lastDot ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  } else if (lastComma >= 0) {
    t = /^-?\d{1,3}(,\d{3})+$/.test(t) && t.split(",").length > 2 ? t.replace(/,/g, "") : t.replace(",", ".");
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) {
    t = t.replace(/\./g, ""); // "12.034" = doze mil e trinta e quatro
  }
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

const num = z.preprocess(parseLocaleNumber, z.number().finite().optional());

/** Data YYYY-MM-DD (aceita ISO completo); vazia = hoje no fuso do atleta. */
const day = z.preprocess((v) => {
  if (v == null || v === "") return localDate();
  const s = String(v);
  const iso = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? undefined : localDate(d);
}, z.string({ error: "data inválida: use AAAA-MM-DD ou ISO 8601 (ação Formatar Data → ISO 8601)" }).regex(/^\d{4}-\d{2}-\d{2}$/));

const Workout = z.object({
  type: z.string().max(60).default("Treino"),
  start: z.string().max(60),
  durationMin: num,
  distanceKm: num,
  avgHr: num,
  maxHr: num,
  kcal: num,
});

export const ApplePayload = z.object({
  date: day,
  steps: num,
  restingHR: num,
  hrv: num, // ms (SDNN no Apple Health)
  sleepHours: num,
  sleepMinutes: num,
  sleepSeconds: num,
  activeKcal: num,
  workouts: z.array(Workout).max(50).default([]),
});
export type ApplePayload = z.infer<typeof ApplePayload>;

/** Tipo de treino do Apple Health → nosso tipo. */
export function workoutType(t: string): string {
  const k = t.toLowerCase();
  if (/corr|run/.test(k)) return "RUNNING";
  if (/cicl|bike|pedal|cycl/.test(k)) return "CYCLING";
  if (/camin|walk|hik|trilha/.test(k)) return "WALKING";
  if (/nata|swim/.test(k)) return "SWIMMING";
  return "OTHER";
}

/** Dois treinos são o mesmo se começam com até 10 min de diferença e a duração bate em ±25%. */
export function sameWorkout(a: Pick<ActivitySummary, "startTimeInSeconds" | "durationInSeconds">, b: Pick<ActivitySummary, "startTimeInSeconds" | "durationInSeconds">) {
  const startClose = Math.abs(a.startTimeInSeconds - b.startTimeInSeconds) <= 600;
  const longer = Math.max(a.durationInSeconds, b.durationInSeconds);
  return startClose && Math.abs(a.durationInSeconds - b.durationInSeconds) <= longer * 0.25;
}

/** Grava o envio do Atalho. Treinos que já vieram do Garmin/GPS são ignorados. */
export async function ingestApple(p: ApplePayload) {
  const date = p.date;
  const counts = { dailies: 0, sleeps: 0, hrv: 0, activities: 0, duplicates: 0 };

  if (p.steps != null || p.restingHR != null || p.activeKcal != null) {
    await store.upsertSummaries("dailies", [
      {
        summaryId: `apple-${date}`,
        source: APPLE_SOURCE,
        calendarDate: date,
        steps: Math.round(p.steps ?? 0),
        ...(p.restingHR != null && { restingHeartRateInBeatsPerMinute: Math.round(p.restingHR) }),
        ...(p.activeKcal != null && { activeKilocalories: Math.round(p.activeKcal) }),
      },
    ]);
    counts.dailies = 1;
  }

  // Aceita segundos, minutos ou horas. "Minutos" acima de 24 h só podem ser segundos (erro comum no Atalho).
  const sleepSec =
    p.sleepSeconds != null
      ? p.sleepSeconds
      : p.sleepMinutes != null
        ? p.sleepMinutes > 1440 ? p.sleepMinutes : p.sleepMinutes * 60
        : p.sleepHours != null ? p.sleepHours * 3600 : null;
  if (sleepSec != null && sleepSec > 0 && sleepSec < 20 * 3600) {
    await store.upsertSummaries("sleeps", [{ summaryId: `apple-${date}`, source: APPLE_SOURCE, calendarDate: date, durationInSeconds: Math.round(sleepSec) }]);
    counts.sleeps = 1;
  }

  if (p.hrv != null && p.hrv > 0 && p.hrv < 300) {
    await store.upsertSummaries("hrv", [{ summaryId: `apple-${date}`, source: APPLE_SOURCE, calendarDate: date, lastNightAvg: Math.round(p.hrv) }]);
    counts.hrv = 1;
  }

  if (p.workouts.length) {
    const existing = (await store.listSummaries<ActivitySummary>("activities")).filter((a) => a.source !== APPLE_SOURCE);
    const fresh: ActivitySummary[] = [];
    for (const w of p.workouts) {
      const start = new Date(w.start);
      if (Number.isNaN(start.getTime()) || !w.durationMin || w.durationMin <= 0) continue;
      const act: ActivitySummary = {
        summaryId: `apple-${Math.floor(start.getTime() / 1000)}`,
        source: APPLE_SOURCE,
        activityType: workoutType(w.type),
        activityName: w.type,
        startTimeInSeconds: Math.floor(start.getTime() / 1000),
        durationInSeconds: Math.round(w.durationMin * 60),
        ...(w.distanceKm != null && { distanceInMeters: Math.round(w.distanceKm * 1000) }),
        ...(w.avgHr != null && { averageHeartRateInBeatsPerMinute: Math.round(w.avgHr) }),
        ...(w.maxHr != null && { maxHeartRateInBeatsPerMinute: Math.round(w.maxHr) }),
        ...(w.kcal != null && { activeKilocalories: Math.round(w.kcal) }),
        ...(w.distanceKm && w.durationMin && { averageSpeedInMetersPerSecond: (w.distanceKm * 1000) / (w.durationMin * 60) }),
      };
      if (existing.some((e) => sameWorkout(e, act))) counts.duplicates++;
      else fresh.push(act);
    }
    await store.upsertSummaries("activities", fresh as unknown as Record<string, unknown>[]);
    counts.activities = fresh.length;
  }

  const state = await store.getAppleHealth();
  if (state) {
    const r = (n?: number, d = 0) => (n == null ? undefined : Math.round(n * 10 ** d) / 10 ** d);
    await store.setAppleHealth({
      ...state,
      lastReceivedAt: Date.now(),
      last: {
        date,
        steps: r(p.steps),
        restingHR: r(p.restingHR),
        hrv: r(p.hrv),
        sleepMinutes: sleepSec != null ? Math.round(sleepSec / 60) : undefined,
        activeKcal: r(p.activeKcal),
        workouts: counts.activities,
        duplicates: counts.duplicates,
      },
    });
  }
  return counts;
}
