import { z } from "zod";
import { store } from "@/lib/store";
import { isAuthorizedIngest, unauthorized } from "@/lib/ingest-auth";

/**
 * Guarda a sessão do Garmin Connect (tokens gerados pela biblioteca garminconnect).
 * O sincronizador lê antes de rodar e grava de volta a versão renovada,
 * porque o refresh token pode mudar a cada renovação.
 * Nunca é exposta ao navegador: só com o INGEST_SECRET.
 */
export async function GET(req: Request) {
  if (!isAuthorizedIngest(req)) return unauthorized();
  const session = await store.getGarminSession();
  if (!session) return Response.json({ error: "sem sessão: rode sync/garmin_login.py" }, { status: 404 });
  return Response.json({ session });
}

const Body = z.object({ session: z.string().min(20).max(20000) });

export async function PUT(req: Request) {
  if (!isAuthorizedIngest(req)) return unauthorized();
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "sessão inválida" }, { status: 400 });
  try {
    JSON.parse(parsed.data.session); // a biblioteca serializa a sessão como JSON
  } catch {
    return Response.json({ error: "sessão não é JSON" }, { status: 400 });
  }
  await store.setGarminSession(parsed.data.session);
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!isAuthorizedIngest(req)) return unauthorized();
  await store.setGarminSession(undefined);
  return Response.json({ ok: true });
}
