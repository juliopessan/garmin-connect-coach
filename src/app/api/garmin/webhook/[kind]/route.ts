import { NextResponse, type NextRequest } from "next/server";
import { store } from "@/lib/store";
import type { SummaryKind } from "@/lib/garmin/types";

/**
 * Endpoint de PUSH da Health/Activity API. Cadastre no portal Garmin:
 *   dailies    -> {APP_URL}/api/garmin/webhook/dailies
 *   sleeps     -> {APP_URL}/api/garmin/webhook/sleeps
 *   hrv        -> {APP_URL}/api/garmin/webhook/hrv
 *   activities -> {APP_URL}/api/garmin/webhook/activities
 * O corpo vem como { "<tipo>": [ { userId, ...resumo } ] }.
 * A Garmin espera HTTP 200 rápido; processamento pesado deve ir para fila.
 */
const KINDS: SummaryKind[] = ["dailies", "sleeps", "hrv", "activities"];

export async function POST(req: NextRequest, ctx: { params: Promise<{ kind: string }> }) {
  const { kind } = await ctx.params;
  if (!KINDS.includes(kind as SummaryKind)) return NextResponse.json({ error: "tipo desconhecido" }, { status: 404 });

  const body = (await req.json().catch(() => null)) as Record<string, Record<string, unknown>[]> | null;
  const items = body?.[kind];
  if (!Array.isArray(items)) return NextResponse.json({ error: "corpo inválido" }, { status: 400 });

  // Só aceita dados do usuário conectado (o app é single-user por enquanto).
  const tokens = await store.getTokens();
  const mine = items.filter((i) => !tokens?.garminUserId || i.userId === tokens.garminUserId);
  await store.upsertSummaries(kind as SummaryKind, mine);
  return NextResponse.json({ ok: true, stored: mine.length });
}
