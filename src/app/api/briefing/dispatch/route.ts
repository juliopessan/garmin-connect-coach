import { isAuthorizedIngest, unauthorized } from "@/lib/ingest-auth";
import { getBriefing, localHour } from "@/lib/coach/briefing";
import { localDate } from "@/lib/dates";
import { sendToAll } from "@/lib/push";
import { store } from "@/lib/store";

/**
 * Chamado pelo GitHub Actions a cada hora (depois da sincronização).
 * Envia o briefing uma vez por dia, a partir de BRIEFING_HOUR (padrão 7h, fuso do atleta).
 * ?force=1 envia mesmo assim (útil para testar).
 */
export async function POST(req: Request) {
  if (!isAuthorizedIngest(req)) return unauthorized();
  const force = new URL(req.url).searchParams.get("force") === "1";
  const today = localDate();
  const hour = localHour();
  const startHour = Number(process.env.BRIEFING_HOUR ?? 7);

  if (!force) {
    if (hour < startHour) return Response.json({ skipped: `antes das ${startHour}h (agora ${hour}h)` });
    if ((await store.getBriefingSent()) === today) return Response.json({ skipped: "já enviado hoje" });
  }
  const b = await getBriefing();
  const result = await sendToAll({ title: b.title, body: b.body, url: "/", tag: `briefing-${today}` });
  if (result.devices === 0) return Response.json({ skipped: "nenhum aparelho com notificação ativada", ...result });
  if (result.sent > 0) await store.setBriefingSent(today);
  return Response.json({ ok: true, date: today, ...result });
}
