import { z } from "zod";
import { store } from "@/lib/store";
import { isAuthorizedIngest, unauthorized } from "@/lib/ingest-auth";

/**
 * Recebe os dados enviados pelo sincronizador (sync/garmin_sync.py, no GitHub Actions).
 * Os itens já chegam no formato de src/lib/garmin/types.ts.
 */
const Daily = z.object({ calendarDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).passthrough();
const Activity = z.object({ summaryId: z.string(), startTimeInSeconds: z.number(), durationInSeconds: z.number() }).passthrough();
const Body = z.object({
  dailies: z.array(Daily).max(400).default([]),
  sleeps: z.array(Daily).max(400).default([]),
  hrv: z.array(Daily).max(400).default([]),
  activities: z.array(Activity).max(2000).default([]),
  days: z.number().int().positive().optional(),
});

export async function POST(req: Request) {
  if (!isAuthorizedIngest(req)) return unauthorized();
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues.slice(0, 5) }, { status: 400 });
  const { days, ...kinds } = parsed.data;

  const counts: Record<string, number> = {};
  for (const [kind, items] of Object.entries(kinds)) {
    await store.upsertSummaries(kind as keyof typeof kinds, items);
    counts[kind] = items.length;
  }
  const prev = await store.getSyncMeta();
  await store.setSyncMeta({ ...prev, lastSyncAt: Date.now(), lastSyncDays: days, lastSyncCounts: counts });
  return Response.json({ ok: true, counts });
}
