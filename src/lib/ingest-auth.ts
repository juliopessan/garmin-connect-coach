import { timingSafeEqual } from "crypto";

/** Valida "Authorization: Bearer <INGEST_SECRET>" em tempo constante. */
export function isAuthorizedIngest(req: Request): boolean {
  const secret = process.env.INGEST_SECRET;
  if (!secret || secret.length < 24) return false; // sem segredo forte, ninguém entra
  const header = req.headers.get("authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice(7) : "";
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const unauthorized = () => Response.json({ error: "não autorizado" }, { status: 401 });
