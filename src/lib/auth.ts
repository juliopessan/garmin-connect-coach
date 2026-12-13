import { createHash, createHmac, timingSafeEqual } from "crypto";

/**
 * Proteção por senha única (APP_PASSWORD).
 * A sessão é um cookie "expiração.assinatura", assinado com HMAC de uma chave
 * derivada da senha: trocar a senha invalida todas as sessões.
 */
export const SESSION_COOKIE = "gc_session";
export const SESSION_DAYS = 30;
export const MIN_PASSWORD_LENGTH = 12;

const password = () => process.env.APP_PASSWORD ?? "";

/** Senha definida e forte o bastante. */
export const authConfigured = () => password().length >= MIN_PASSWORD_LENGTH;

/** Na Vercel o app fica fechado sem senha; localmente, sem senha, fica aberto. */
export const authEnforced = () => authConfigured() || Boolean(process.env.VERCEL);

const key = () => createHash("sha256").update(`garmin-coach-session:${password()}`).digest();
const sign = (exp: number) => createHmac("sha256", key()).update(`v1.${exp}`).digest("base64url");

export function createSessionToken(now = Date.now()) {
  const exp = now + SESSION_DAYS * 86400e3;
  return { token: `${exp}.${sign(exp)}`, maxAge: SESSION_DAYS * 86400 };
}

export function isValidSession(token: string | undefined): boolean {
  if (!authConfigured() || !token) return false;
  const [expStr, sig] = token.split(".");
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Date.now() || !sig) return false;
  const a = Buffer.from(sig);
  const b = Buffer.from(sign(exp));
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Compara senhas em tempo constante (hash antes, para igualar os tamanhos). */
export function passwordMatches(attempt: string): boolean {
  if (!authConfigured()) return false;
  const a = createHash("sha256").update(attempt).digest();
  const b = createHash("sha256").update(password()).digest();
  return timingSafeEqual(a, b);
}

/** Só aceita destinos internos ("/x"), nunca "//site" ou URLs absolutas. */
export function safeNext(next: string | null | undefined): string {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/";
}

/** Para route handlers: checagem extra além do proxy (defesa em profundidade). */
export function requestIsAuthorized(req: Request): boolean {
  if (!authEnforced()) return true;
  const cookie = req.headers.get("cookie") ?? "";
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`));
  return isValidSession(match?.[1]);
}
