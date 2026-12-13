import { requestIsAuthorized } from "@/lib/auth";
import { createAppleToken } from "@/lib/apple-health";
import { store } from "@/lib/store";

const unauthorized = () => Response.json({ error: "faça login" }, { status: 401 });

/** Estado da conexão (nunca devolve o token). */
export async function GET(req: Request) {
  if (!requestIsAuthorized(req)) return unauthorized();
  const s = await store.getAppleHealth();
  return Response.json({ configured: Boolean(s), createdAt: s?.createdAt ?? null, lastReceivedAt: s?.lastReceivedAt ?? null, last: s?.last ?? null });
}

/** Gera um token novo (invalida o anterior). Mostrado uma única vez. */
export async function POST(req: Request) {
  if (!requestIsAuthorized(req)) return unauthorized();
  const token = await createAppleToken();
  return Response.json({ token, endpoint: new URL("/api/health/apple", req.url).toString() }, { status: 201 });
}

/** Desconecta: o Atalho para de ser aceito. */
export async function DELETE(req: Request) {
  if (!requestIsAuthorized(req)) return unauthorized();
  await store.setAppleHealth(undefined);
  return Response.json({ configured: false });
}
