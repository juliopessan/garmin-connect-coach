import { requestIsAuthorized } from "@/lib/auth";
import { verifyAppleToken } from "@/lib/apple-health";
import { isAuthorizedIngest } from "@/lib/ingest-auth";
import { getBriefing } from "@/lib/coach/briefing";

/**
 * Briefing do dia. Aceita a sessão do app, o token do Atalho (Apple Health) ou o INGEST_SECRET.
 * ?format=text devolve texto simples (para o Atalho mostrar como notificação).
 */
export async function GET(req: Request) {
  const ok = requestIsAuthorized(req) || isAuthorizedIngest(req) || (await verifyAppleToken(req));
  if (!ok) return Response.json({ error: "não autorizado" }, { status: 401 });
  const b = await getBriefing();
  if (new URL(req.url).searchParams.get("format") === "text") {
    return new Response(`${b.title}\n${b.lines.join("\n")}`, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  }
  return Response.json(b, { headers: { "Cache-Control": "no-store" } });
}
