"use client";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { SpinningVerbs } from "./motion/SpinningVerbs";
import { Portal } from "./Portal";

type Step =
  | { kind: "closed" }
  | { kind: "credentials"; error?: string }
  | { kind: "mfa"; error?: string }
  | { kind: "working"; verbs: string[] }
  | { kind: "importing" }
  | { kind: "done"; note?: string };

const LOGIN_VERBS = ["Falando com o Garmin Connect", "Conferindo a senha", "Abrindo a sessão"];
const IMPORT_VERBS = ["Importando 28 dias", "Lendo noites de sono", "Baixando HRV", "Somando treinos", "Calculando prontidão"];

export function ConnectGarmin() {
  const router = useRouter();
  const [step, setStep] = useState<Step>({ kind: "closed" });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const open = step.kind !== "closed";
  const close = () => {
    if (step.kind === "working" || step.kind === "importing") return;
    // Só atualiza o painel ao fechar: a atualização troca este botão pelo de sincronizar
    // e desmontaria a janela antes de mostrar a mensagem de sucesso.
    if (step.kind === "done") router.refresh();
    setPassword("");
    setCode("");
    setStep({ kind: "closed" });
  };

  function waitForImport(requestedAt: number) {
    timer.current = setTimeout(async () => {
      try {
        const s = await (await fetch("/api/sync", { cache: "no-store" })).json();
        if (s.lastSyncAt && s.lastSyncAt >= requestedAt) {
          setStep({ kind: "done" });
          return;
        }
      } catch {
        /* tenta de novo */
      }
      if (Date.now() - requestedAt > 6 * 60 * 1000) {
        setStep({ kind: "done", note: "A importação está demorando. Os dados aparecem assim que o GitHub Actions terminar." });
        return;
      }
      waitForImport(requestedAt);
    }, 5000);
  }

  async function submit(body: object, from: "credentials" | "mfa") {
    setStep({ kind: "working", verbs: LOGIN_VERBS });
    try {
      const res = await fetch("/api/garmin/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const r = await res.json().catch(() => ({}));
      if (r.status === "needs_mfa") {
        setPassword(""); // a senha não fica na memória da página
        return setStep({ kind: "mfa" });
      }
      if (r.status === "connected") {
        setPassword("");
        setCode("");
        if (r.syncStarted) {
          setStep({ kind: "importing" });
          return waitForImport(r.requestedAt);
        }
        return setStep({
          kind: "done",
          note: r.syncError
            ? `Conta conectada, mas a importação não começou: ${r.syncError}`
            : "Conta conectada! Os dados chegam na próxima sincronização automática (de hora em hora). Para buscar na hora, configure GITHUB_SYNC_TOKEN.",
        });
      }
      if (res.status === 410) return setStep({ kind: "credentials", error: r.message });
      setStep(from === "mfa" ? { kind: "mfa", error: r.message } : { kind: "credentials", error: r.message ?? "Não foi possível conectar." });
    } catch {
      setStep(from === "mfa" ? { kind: "mfa", error: "Sem conexão. Tente de novo." } : { kind: "credentials", error: "Sem conexão. Tente de novo." });
    }
  }

  return (
    <>
      <motion.button
        type="button"
        onClick={() => setStep({ kind: "credentials" })}
        whileHover={{ scale: 1.04 }}
        whileTap={{ scale: 0.96 }}
        className="glass flex items-center gap-2 rounded-xl border-emerald-500/40 px-3 py-2 text-sm text-emerald-200"
      >
        <span aria-hidden>🔗</span> Conectar Garmin
      </motion.button>

      <Portal>
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => e.target === e.currentTarget && close()}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="connect-title"
              initial={{ scale: 0.94, y: 12, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.96, y: 8, opacity: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 26 }}
              className="glass w-full max-w-md space-y-5 rounded-3xl p-7 text-left"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 id="connect-title" className="text-lg font-bold">Conectar Garmin Connect</h2>
                  <p className="text-xs text-zinc-400">Acesso pessoal, não oficial. A senha não é salva.</p>
                </div>
                {(step.kind === "credentials" || step.kind === "mfa" || step.kind === "done") && (
                  <button onClick={close} aria-label="Fechar" className="text-zinc-500 hover:text-white">✕</button>
                )}
              </div>

              <AnimatePresence mode="wait">
                {step.kind === "credentials" && (
                  <motion.form
                    key="cred"
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -16 }}
                    onSubmit={(e) => {
                      e.preventDefault();
                      submit({ email, password }, "credentials");
                    }}
                    className="space-y-3"
                  >
                    <label className="block space-y-1">
                      <span className="text-sm text-zinc-300">E-mail do Garmin Connect</span>
                      <input type="email" required autoFocus autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)}
                        className="w-full rounded-xl bg-zinc-800/80 px-4 py-3 outline-none ring-emerald-500/50 focus:ring-2" />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-sm text-zinc-300">Senha do Garmin Connect</span>
                      <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)}
                        className="w-full rounded-xl bg-zinc-800/80 px-4 py-3 outline-none ring-emerald-500/50 focus:ring-2" />
                    </label>
                    {step.error && <p role="alert" className="text-sm text-red-300">{step.error}</p>}
                    <button className="w-full rounded-xl bg-emerald-600 py-3 font-semibold">Conectar</button>
                    <p className="text-[11px] leading-relaxed text-zinc-500">
                      Usa a biblioteca não oficial <code>garminconnect</code>. Só a sessão (tokens) é guardada, no banco do app.
                    </p>
                  </motion.form>
                )}

                {step.kind === "mfa" && (
                  <motion.form
                    key="mfa"
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -16 }}
                    onSubmit={(e) => {
                      e.preventDefault();
                      submit({ code }, "mfa");
                    }}
                    className="space-y-3"
                  >
                    <p className="text-sm text-zinc-300">A Garmin enviou um código de verificação para o seu e-mail ou app.</p>
                    <input inputMode="numeric" autoComplete="one-time-code" autoFocus required pattern="\d{4,8}" placeholder="Código"
                      value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                      className="w-full rounded-xl bg-zinc-800/80 px-4 py-3 text-center text-2xl tracking-[0.4em] outline-none ring-emerald-500/50 focus:ring-2" />
                    {step.error && <p role="alert" className="text-sm text-red-300">{step.error}</p>}
                    <button className="w-full rounded-xl bg-emerald-600 py-3 font-semibold">Confirmar</button>
                  </motion.form>
                )}

                {(step.kind === "working" || step.kind === "importing") && (
                  <motion.div key="work" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="grid place-items-center gap-3 py-8">
                    <SpinningVerbs verbs={step.kind === "working" ? step.verbs : IMPORT_VERBS} interval={1500} />
                    {step.kind === "importing" && (
                      <p className="text-center text-xs text-zinc-500">Conta conectada ✓ Importando o histórico (30 s a 2 min).</p>
                    )}
                  </motion.div>
                )}

                {step.kind === "done" && (
                  <motion.div key="done" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="space-y-4 py-2 text-center">
                    <div className="text-4xl">🏅</div>
                    <p className="font-semibold">{step.note ? "Conta conectada" : "Tudo pronto! Seus dados chegaram."}</p>
                    {step.note && <p className="text-sm text-zinc-400">{step.note}</p>}
                    <button onClick={close} className="w-full rounded-xl bg-emerald-600 py-3 font-semibold">Ver meu painel</button>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      </Portal>
    </>
  );
}
