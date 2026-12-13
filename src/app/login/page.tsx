import { Suspense } from "react";
import { authConfigured, MIN_PASSWORD_LENGTH, safeNext } from "@/lib/auth";

export const metadata = { title: "Entrar · Garmin Coach" };

type Params = Promise<{ e?: string; next?: string }>;

export default function LoginPage({ searchParams }: { searchParams: Params }) {
  return (
    <main className="grid min-h-[100dvh] w-full place-items-center p-6">
      <Suspense fallback={<div className="glass h-80 w-full max-w-sm rounded-3xl" />}>
        <LoginForm searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function LoginForm({ searchParams }: { searchParams: Params }) {
  const { e, next } = await searchParams;
  const configured = authConfigured();

  return (
      <form action="/api/login" method="post" className="glass w-full max-w-sm space-y-5 rounded-3xl p-8">
        <div className="space-y-1 text-center">
          <div className="text-4xl" aria-hidden>⌚</div>
          <h1 className="bg-gradient-to-r from-white to-emerald-300 bg-clip-text text-2xl font-black text-transparent">
            Garmin Coach
          </h1>
          <p className="text-sm text-zinc-400">Seus dados de saúde ficam atrás desta senha.</p>
        </div>

        {!configured ? (
          <p role="alert" className="rounded-xl border border-amber-500/30 bg-amber-950/50 p-3 text-sm text-amber-200">
            Acesso fechado: defina <code>APP_PASSWORD</code> (mínimo {MIN_PASSWORD_LENGTH} caracteres) nas variáveis
            do projeto na Vercel e faça um redeploy.
          </p>
        ) : (
          <>
            <input type="hidden" name="next" value={safeNext(next)} />
            <label className="block space-y-2">
              <span className="text-sm text-zinc-300">Senha</span>
              <input
                type="password"
                name="password"
                required
                autoFocus
                autoComplete="current-password"
                className="w-full rounded-xl bg-zinc-800/80 px-4 py-3 outline-none ring-emerald-500/50 focus:ring-2"
              />
            </label>
            {e && (
              <p role="alert" className="text-sm text-red-300">
                Senha incorreta.
              </p>
            )}
            <button className="w-full rounded-xl bg-emerald-600 py-3 font-semibold shadow-lg shadow-emerald-900/40">
              Entrar
            </button>
          </>
        )}
      </form>
  );
}
