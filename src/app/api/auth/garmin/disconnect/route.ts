import { NextResponse } from "next/server";
import { deregisterUser } from "@/lib/garmin/client";
import { store } from "@/lib/store";

export async function POST(req: Request) {
  await deregisterUser().catch((e) => console.error("deregistration falhou", e));
  await store.setTokens(undefined);
  return NextResponse.redirect(new URL("/", req.url), 303);
}
