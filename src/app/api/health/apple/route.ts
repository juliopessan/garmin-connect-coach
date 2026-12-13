import { ApplePayload, ingestApple, verifyAppleToken } from "@/lib/apple-health";

/** Recebe o envio diário do Atalho do iOS (Apple Health). */
export async function POST(req: Request) {
  if (!(await verifyAppleToken(req))) return Response.json({ error: "token inválido: gere um novo no app" }, { status: 401 });
  const raw = await req.json().catch(() => null);
  const parsed = ApplePayload.safeParse(raw);
  if (!parsed.success) {
    return Response.json(
      { error: "Formato inválido", detalhes: parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`) },
      { status: 400 },
    );
  }
  const counts = await ingestApple(parsed.data);
  return Response.json({ ok: true, date: parsed.data.date, ...counts });
}
