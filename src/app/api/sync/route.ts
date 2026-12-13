import { requestIsAuthorized } from "@/lib/auth";
import { dispatchSync, syncButtonConfigured } from "@/lib/github-sync";
import { store } from "@/lib/store";

const COOLDOWN_MS = 2 * 60 * 1000; // evita disparos repetidos (a sessão do Garmin é única)

/** Estado da sincronização, consultado pelo botão enquanto espera. */
export async function GET(req: Request) {
  if (!requestIsAuthorized(req)) return Response.json({ error: "faça login" }, { status: 401 });
  const [meta, session] = await Promise.all([store.getSyncMeta(), store.getGarminSession()]);
  return Response.json({
    configured: syncButtonConfigured(),
    hasGarminSession: Boolean(session),
    lastSyncAt: meta.lastSyncAt ?? null,
    requestedAt: meta.requestedAt ?? null,
  });
}

/** Dispara uma sincronização agora. */
export async function POST(req: Request) {
  if (!requestIsAuthorized(req)) return Response.json({ error: "faça login" }, { status: 401 });

  const meta = await store.getSyncMeta();
  if (!(await store.getGarminSession())) {
    return Response.json(
      { error: "Conta Garmin ainda não conectada: rode sync/garmin_login.py uma vez (veja o README)." },
      { status: 409 },
    );
  }
  if (meta.requestedAt && Date.now() - meta.requestedAt < COOLDOWN_MS && (meta.lastSyncAt ?? 0) < meta.requestedAt) {
    return Response.json({ error: "Já existe uma sincronização em andamento.", requestedAt: meta.requestedAt }, { status: 429 });
  }

  const days = Math.min(28, Math.max(1, Number(new URL(req.url).searchParams.get("days")) || 3));
  const result = await dispatchSync(days);
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });

  const requestedAt = Date.now();
  await store.setSyncMeta({ ...meta, requestedAt });
  return Response.json({ ok: true, requestedAt }, { status: 202 });
}
