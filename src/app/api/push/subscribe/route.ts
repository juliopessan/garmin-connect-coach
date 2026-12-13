import { z } from "zod";
import { requestIsAuthorized } from "@/lib/auth";
import { addSubscription, getVapid, removeSubscription } from "@/lib/push";
import { store } from "@/lib/store";

const unauthorized = () => Response.json({ error: "faça login" }, { status: 401 });
const Sub = z.object({ endpoint: z.string().url().max(1000), expirationTime: z.number().nullable().optional(), keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }) });

/** Chave pública (para o navegador assinar) e quantos aparelhos recebem. */
export async function GET(req: Request) {
  if (!requestIsAuthorized(req)) return unauthorized();
  const [{ publicKey }, subs] = await Promise.all([getVapid(), store.getPushSubscriptions()]);
  return Response.json({ publicKey, devices: subs.length });
}

export async function POST(req: Request) {
  if (!requestIsAuthorized(req)) return unauthorized();
  const parsed = Sub.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Inscrição inválida." }, { status: 400 });
  await addSubscription(parsed.data);
  return Response.json({ ok: true }, { status: 201 });
}

export async function DELETE(req: Request) {
  if (!requestIsAuthorized(req)) return unauthorized();
  const body = (await req.json().catch(() => null)) as { endpoint?: string } | null;
  if (body?.endpoint) await removeSubscription(body.endpoint);
  return Response.json({ ok: true });
}
