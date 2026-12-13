import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { buildAuthorizeUrl, createPkce } from "@/lib/garmin/oauth";
import { garminEnv } from "@/lib/garmin/config";
import { requestIsAuthorized } from "@/lib/auth";

// Início do OAuth 2.0 PKCE: guarda verifier+state em cookie httpOnly e redireciona.
export async function GET(req: Request) {
  if (!requestIsAuthorized(req)) return Response.json({ error: "faça login" }, { status: 401 });
  if (!garminEnv().configured) {
    return NextResponse.json({ error: "Defina GARMIN_CLIENT_ID e GARMIN_CLIENT_SECRET." }, { status: 500 });
  }
  const { verifier, challenge } = await createPkce();
  const state = crypto.randomUUID();
  (await cookies()).set("garmin_oauth", JSON.stringify({ verifier, state }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 600,
    path: "/",
  });
  return NextResponse.redirect(buildAuthorizeUrl(challenge, state));
}
