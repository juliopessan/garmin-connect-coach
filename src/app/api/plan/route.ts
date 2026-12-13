import { z } from "zod";
import { requestIsAuthorized } from "@/lib/auth";
import { getAthleteData } from "@/lib/data";
import { computeMetrics } from "@/lib/coach/metrics";
import { generatePlan } from "@/lib/coach/plan";
import { getPlanView } from "@/lib/coach/plan-view";
import { store } from "@/lib/store";

const Create = z.object({
  goal: z.enum(["base", "5k", "10k", "meia", "maratona"]),
  daysPerWeek: z.number().int().min(3).max(6),
  longRunDay: z.number().int().min(0).max(6).default(0),
});

const unauthorized = () => Response.json({ error: "faça login" }, { status: 401 });

export async function GET(req: Request) {
  if (!requestIsAuthorized(req)) return unauthorized();
  return Response.json({ plan: await getPlanView() });
}

export async function POST(req: Request) {
  if (!requestIsAuthorized(req)) return unauthorized();
  const parsed = Create.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Dados do plano inválidos." }, { status: 400 });
  const data = await getAthleteData();
  await store.setPlan(generatePlan(parsed.data, data.activities, computeMetrics(data)));
  return Response.json({ plan: await getPlanView() }, { status: 201 });
}

export async function DELETE(req: Request) {
  if (!requestIsAuthorized(req)) return unauthorized();
  await store.setPlan(undefined);
  return Response.json({ plan: null });
}
