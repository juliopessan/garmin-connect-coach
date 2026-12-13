import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { exchangeCode } from "@/lib/garmin/oauth";
import { backfill, fetchGarminUserId } from "@/lib/garmin/client";
import { store } from "@/lib/store";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const jar = await cookies();
  const saved = jar.get("garmin_oauth")?.value;
  jar.delete("garmin_oauth");

  const home = new URL("/", req.url);
  if (!code || !saved) return NextResponse.redirect(new URL("/?error=oauth", req.url));
  const { verifier, state: expected } = JSON.parse(saved);
  if (state !== expected) return NextResponse.redirect(new URL("/?error=state", req.url));

  try {
    const tokens = await exchangeCode(code, verifier);
    await store.setTokens(tokens);
    const garminUserId = await fetchGarminUserId();
    await store.setTokens({ ...tokens, garminUserId });
    // Histórico inicial; depois os webhooks mantêm tudo em dia.
    await backfill(28).catch((e) => console.error("backfill falhou", e));
  } catch (e) {
    console.error(e);
    return NextResponse.redirect(new URL("/?error=token", req.url));
  }
  return NextResponse.redirect(home);
}
