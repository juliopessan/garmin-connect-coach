import { NextResponse, type NextRequest } from "next/server";
import { authEnforced, isValidSession, SESSION_COOKIE } from "@/lib/auth";

/**
 * Exige login em todo o app, exceto:
 * - a própria página e a API de login;
 * - /api/ingest (protegida pelo INGEST_SECRET do sincronizador);
 * - /api/garmin/webhook (push da API oficial da Garmin);
 * - /api/garmin_login (função Python, exige o INGEST_SECRET; só o servidor a chama);
 * - /api/health/apple (Atalho do iOS, exige o token do Apple Health);
 * - /api/briefing e /api/briefing/dispatch (conferem sessão, token do Atalho ou INGEST_SECRET).
 */
const PUBLIC = [/^\/login$/, /^\/api\/login$/, /^\/api\/ingest(\/|$)/, /^\/api\/garmin\/webhook\//, /^\/api\/garmin_login$/, /^\/api\/health\/apple$/, /^\/api\/briefing(\/dispatch)?$/];

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (!authEnforced() || PUBLIC.some((re) => re.test(pathname))) return NextResponse.next();
  if (isValidSession(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "faça login" }, { status: 401 });
  }
  const login = new URL("/login", request.url);
  login.searchParams.set("next", pathname + search);
  return NextResponse.redirect(login);
}

export const config = {
  // Fora: arquivos estáticos do Next, imagens otimizadas e arquivos com extensão (favicon etc.).
  matcher: ["/((?!_next/static|_next/image|.*\\.[a-zA-Z0-9]+$).*)"],
};
