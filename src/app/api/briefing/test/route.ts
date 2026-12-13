import { requestIsAuthorized } from "@/lib/auth";
import { getBriefing } from "@/lib/coach/briefing";
import { sendToAll } from "@/lib/push";

/** Manda o briefing agora para os aparelhos (não conta como o envio do dia). */
export async function POST(req: Request) {
  if (!requestIsAuthorized(req)) return Response.json({ error: "faça login" }, { status: 401 });
  const b = await getBriefing();
  return Response.json(await sendToAll({ title: b.title, body: b.body, url: "/", tag: "briefing-teste" }));
}
