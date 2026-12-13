import { NextResponse } from "next/server";
import { createSessionToken, passwordMatches, safeNext, SESSION_COOKIE } from "@/lib/auth";

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const attempt = String(form?.get("password") ?? "");
  const next = safeNext(String(form?.get("next") ?? "/"));

  if (!passwordMatches(attempt)) {
    // Atraso fixo: torna tentativa e erro lenta.
    await new Promise((r) => setTimeout(r, 800));
    const back = new URL("/login", req.url);
    back.searchParams.set("e", "1");
    back.searchParams.set("next", next);
    return NextResponse.redirect(back, 303);
  }

  const { token, maxAge } = createSessionToken();
  const res = NextResponse.redirect(new URL(next, req.url), 303);
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  });
  return res;
}
