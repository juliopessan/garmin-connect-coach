import { GARMIN } from "./config";
import { getValidAccessToken } from "./oauth";
import { store } from "../store";
import type { SummaryKind } from "./types";

async function garminFetch(path: string, init?: RequestInit) {
  const token = await getValidAccessToken();
  if (!token) throw new Error("Conta Garmin não conectada.");
  const res = await fetch(GARMIN.apiBase + path, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) throw new Error(`Garmin API ${path} respondeu ${res.status}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

export async function fetchGarminUserId(): Promise<string> {
  const json = await garminFetch(GARMIN.userIdPath);
  return json.userId;
}

/** Desconecta: a Garmin exige que o app chame DELETE /user/registration. */
export async function deregisterUser() {
  await garminFetch(GARMIN.registrationPath, { method: "DELETE" });
}

/**
 * Backfill via pull: a Health API aceita no máximo 24h por chamada, então
 * percorremos dia a dia. O fluxo principal em produção é push (webhooks).
 */
export async function backfill(days = 28) {
  const now = Math.floor(Date.now() / 1000);
  const kinds = Object.keys(GARMIN.pull) as SummaryKind[];
  for (let i = days; i > 0; i--) {
    const start = now - i * 86400;
    const qs = `?uploadStartTimeInSeconds=${start}&uploadEndTimeInSeconds=${start + 86400}`;
    for (const kind of kinds) {
      const items = await garminFetch(GARMIN.pull[kind] + qs);
      if (Array.isArray(items) && items.length) await store.upsertSummaries(kind, items);
    }
  }
}

export interface WorkoutStep {
  description: string;
  durationMinutes: number;
  intensity: "WARMUP" | "ACTIVE" | "RECOVERY" | "COOLDOWN" | "INTERVAL";
  targetHrZone?: number; // 1-5
}

/** Cria um treino estruturado (Training API) e agenda para uma data. */
export async function pushWorkout(name: string, sport: "RUNNING" | "CYCLING", date: string, steps: WorkoutStep[]) {
  const workout = await garminFetch(GARMIN.workoutPath, {
    method: "POST",
    body: JSON.stringify({
      workoutName: name,
      sport,
      workoutProvider: "Garmin Coach",
      workoutSourceId: "Garmin Coach",
      segments: [
        {
          segmentOrder: 1,
          sport,
          steps: steps.map((s, i) => ({
            type: "WorkoutStep",
            stepOrder: i + 1,
            intensity: s.intensity,
            description: s.description,
            durationType: "TIME",
            durationValue: s.durationMinutes * 60,
            ...(s.targetHrZone
              ? { targetType: "HEART_RATE_ZONE", targetValue: s.targetHrZone }
              : { targetType: "OPEN" }),
          })),
        },
      ],
    }),
  });
  await garminFetch(GARMIN.schedulePath, {
    method: "POST",
    body: JSON.stringify({ workoutId: workout.workoutId, date }),
  });
  return { workoutId: workout.workoutId as number, date };
}
