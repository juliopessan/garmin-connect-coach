"use client";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { SpinningVerbs } from "./motion/SpinningVerbs";

const SYNC_VERBS = ["Chamando o Garmin Connect", "Buscando seus treinos", "Lendo a noite de sono", "Baixando HRV", "Atualizando o painel"];
const POLL_MS = 5000;
const GIVE_UP_MS = 6 * 60 * 1000; // o runner do GitHub leva de 30 s a alguns minutos

function ago(ms: number) {
  const min = Math.round((Date.now() - ms) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  return h < 48 ? `há ${h} h` : `há ${Math.round(h / 24)} dias`;
}

type State = { kind: "idle" } | { kind: "running"; since: number } | { kind: "done" } | { kind: "error"; message: string };

export function SyncButton({ lastSyncAt }: { lastSyncAt?: number }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "idle" });
  const [last, setLast] = useState(lastSyncAt);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function poll(requestedAt: number) {
    timer.current = setTimeout(async () => {
      try {
        const res = await fetch("/api/sync", { cache: "no-store" });
        const s = await res.json();
        if (s.lastSyncAt && s.lastSyncAt >= requestedAt) {
          setLast(s.lastSyncAt);
          setState({ kind: "done" });
          router.refresh(); // recarrega o painel com os dados novos
          timer.current = setTimeout(() => setState({ kind: "idle" }), 3500);
          return;
        }
      } catch {
        /* rede instável: tenta de novo no próximo ciclo */
      }
      if (Date.now() - requestedAt > GIVE_UP_MS) {
        setState({ kind: "error", message: "A sincronização está demorando. Veja o log em GitHub → Actions → Garmin sync." });
        return;
      }
      poll(requestedAt);
    }, POLL_MS);
  }

  async function start() {
    if (state.kind === "running") return;
    setState({ kind: "running", since: Date.now() });
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      const body = await res.json().catch(() => ({}));
      if (res.status === 429 && body.requestedAt) return poll(body.requestedAt); // já em andamento: acompanha
      if (!res.ok) return setState({ kind: "error", message: body.error ?? "Não foi possível sincronizar." });
      poll(body.requestedAt);
    } catch {
      setState({ kind: "error", message: "Sem conexão com o app. Tente de novo." });
    }
  }

  const running = state.kind === "running";

  return (
    <div className="relative">
      <motion.button
        type="button"
        onClick={start}
        disabled={running}
        whileTap={{ scale: 0.96 }}
        aria-live="polite"
        title={last ? `Última sincronização: ${new Date(last).toLocaleString("pt-BR")}` : "Sincronizar com o Garmin Connect"}
        className="glass flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-zinc-300 hover:text-white disabled:cursor-wait"
      >
        <motion.span
          aria-hidden
          className={`inline-block ${state.kind === "done" ? "text-emerald-400" : running ? "text-emerald-300" : "text-zinc-400"}`}
          animate={running ? { rotate: 360 } : { rotate: 0 }}
          transition={running ? { duration: 1, repeat: Infinity, ease: "linear" } : { duration: 0.3 }}
        >
          {state.kind === "done" ? "✓" : "↻"}
        </motion.span>
        {running ? (
          <SpinningVerbs verbs={SYNC_VERBS} interval={1600} className="text-xs" />
        ) : state.kind === "done" ? (
          <span className="text-emerald-300">Dados atualizados</span>
        ) : (
          <span suppressHydrationWarning>
            {last ? <>Garmin <span className="hidden sm:inline">sincronizado </span>{ago(last)}</> : "Sincronizar Garmin"}
          </span>
        )}
      </motion.button>

      <AnimatePresence>
        {state.kind === "error" && (
          <motion.div
            role="alert"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="absolute right-0 top-full z-20 mt-2 w-72 rounded-xl border border-red-500/30 bg-zinc-950/95 p-3 text-xs text-red-200 shadow-xl"
          >
            {state.message}
            <button onClick={() => setState({ kind: "idle" })} className="mt-2 block text-zinc-400 underline">
              Fechar
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
