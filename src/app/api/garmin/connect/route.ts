import { z } from "zod";
import { requestIsAuthorized } from "@/lib/auth";
import { dispatchSync, syncButtonConfigured } from "@/lib/github-sync";
import { store } from "@/lib/store";

/**
 * Conecta a conta do Garmin Connect pelo app.
 * O login roda na função Python api/garmin_login.py (biblioteca garminconnect);
 * esta rota guarda a sessão no banco e dispara a primeira sincronização.
 * E-mail e senha só passam por aqui em memória: nada é gravado nem registrado.
 */
const MFA_TTL_MS = 10 * 60 * 1000;
const FIRST_SYNC_DAYS = 28;

const Body = z.union([
  z.object({ email: z.string().email().max(200), password: z.string().min(1).max(200) }),
  z.object({ code: z.string().regex(/^\d{4,8}$/) }),
]);

type LoginResult =
  | { status: "ok"; session: string }
  | { status: "needs_mfa"; client_state: unknown }
  | { status: "error"; code: string; message: string };

async function callGarminLogin(req: Request, payload: object): Promise<LoginResult> {
  const secret = process.env.INGEST_SECRET;
  if (!secret || secret.length < 24) {
    return { status: "error", code: "config", message: "Defina INGEST_SECRET na Vercel (mínimo 24 caracteres)." };
  }
  // Mesma origem pela qual o navegador chegou (funciona em produção e nos previews).
  const url = process.env.GARMIN_LOGIN_URL || new URL("/api/garmin_login", req.url).toString();
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(120_000),
    });
    if (res.status === 404) {
      return { status: "error", code: "config", message: "Função de login não encontrada neste deploy (api/garmin_login.py)." };
    }
    return (await res.json()) as LoginResult;
  } catch (e) {
    console.error("[garmin/connect] falha ao chamar a função de login:", (e as Error).name);
    return { status: "error", code: "unexpected", message: "Não foi possível falar com a função de login. Tente de novo." };
  }
}

async function finishConnection(session: string) {
  await store.setGarminSession(session);
  await store.setMfaPending(undefined);
  // Primeira carga: 28 dias de histórico (o ACWR precisa de pelo menos 21).
  if (!syncButtonConfigured()) return { status: "connected", syncStarted: false };
  const result = await dispatchSync(FIRST_SYNC_DAYS);
  if (!result.ok) return { status: "connected", syncStarted: false, syncError: result.error };
  const requestedAt = Date.now();
  await store.setSyncMeta({ ...(await store.getSyncMeta()), requestedAt });
  return { status: "connected", syncStarted: true, requestedAt };
}

export async function POST(req: Request) {
  if (!requestIsAuthorized(req)) return Response.json({ error: "faça login" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ status: "error", message: "Preencha os campos corretamente." }, { status: 400 });

  let result: LoginResult;
  if ("email" in parsed.data) {
    await store.setMfaPending(undefined);
    result = await callGarminLogin(req, { action: "start", email: parsed.data.email, password: parsed.data.password });
  } else {
    const pending = await store.getMfaPending();
    if (!pending || pending.expiresAt < Date.now()) {
      await store.setMfaPending(undefined);
      return Response.json({ status: "error", message: "O código expirou. Comece o login de novo." }, { status: 410 });
    }
    result = await callGarminLogin(req, { action: "mfa", client_state: pending.clientState, code: parsed.data.code });
  }

  if (result.status === "needs_mfa") {
    await store.setMfaPending({ clientState: result.client_state, expiresAt: Date.now() + MFA_TTL_MS });
    return Response.json({ status: "needs_mfa" });
  }
  if (result.status === "ok") return Response.json(await finishConnection(result.session));

  const httpStatus = result.code === "bad_credentials" || result.code === "mfa_invalid" ? 401 : result.code === "rate_limited" ? 429 : 502;
  return Response.json({ status: "error", code: result.code, message: result.message }, { status: httpStatus });
}

/** Desconecta: apaga a sessão do Garmin do banco. */
export async function DELETE(req: Request) {
  if (!requestIsAuthorized(req)) return Response.json({ error: "faça login" }, { status: 401 });
  await store.setGarminSession(undefined);
  await store.setMfaPending(undefined);
  return Response.json({ status: "disconnected" });
}
