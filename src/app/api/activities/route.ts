import { NextResponse } from "next/server";
import { z } from "zod";
import { store } from "@/lib/store";
import { requestIsAuthorized } from "@/lib/auth";

// Recebe atividades gravadas pelo GPS do celular (para pulseiras sem GPS).
const Activity = z.object({
  activityType: z.enum(["RUNNING", "WALKING", "CYCLING"]),
  startTimeInSeconds: z.number().int(),
  durationInSeconds: z.number().int().positive(),
  distanceInMeters: z.number().nonnegative(),
  averageHeartRateInBeatsPerMinute: z.number().int().positive().optional(),
  track: z.array(z.tuple([z.number(), z.number(), z.number()])).max(20000), // [lat, lon, t]
});

export async function POST(req: Request) {
  if (!requestIsAuthorized(req)) return Response.json({ error: "faça login" }, { status: 401 });
  const parsed = Activity.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues }, { status: 400 });
  const a = parsed.data;
  const summaryId = `phone-${a.startTimeInSeconds}`;
  await store.upsertSummaries("activities", [
    {
      ...a,
      summaryId,
      activityName: "Gravada no celular",
      averageSpeedInMetersPerSecond: a.distanceInMeters / a.durationInSeconds,
      source: "phone-gps",
    },
  ]);
  return NextResponse.json({ ok: true, summaryId });
}
