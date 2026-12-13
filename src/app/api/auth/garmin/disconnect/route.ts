import { NextResponse } from "next/server";
import { deregisterUser } from "@/lib/garmin/client";
import { store } from "@/lib/store";
import { requestIsAuthorized } from "@/lib/auth";

export async function POST(req: Request) {
  if (!requestIsAuthorized(req)) return Response.json({ error: "faça login" }, { status: 401 });
  await deregisterUser().catch((e) => console.error("deregistration falhou", e));
  await store.setTokens(undefined);
  return NextResponse.redirect(new URL("/", req.url), 303);
}
