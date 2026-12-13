"use client";
import { useChat } from "@ai-sdk/react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { SpinningVerbs, TOOL_VERBS } from "./motion/SpinningVerbs";
import { Markdown } from "./Markdown";

const SUGGESTIONS = [
  { icon: "🔋", text: "Como está minha recuperação hoje?" },
  { icon: "📅", text: "Monte meu treino de amanhã" },
  { icon: "⚠️", text: "Estou treinando demais?" },
];

const TOOL_DONE: Record<string, string> = {
  getReadiness: "Prontidão analisada",
  getRecentActivities: "Treinos revisados",
  getSleepAndRecovery: "Sono e HRV lidos",
  getTrainingPlan: "Plano consultado",
  createTrainingPlan: "Plano criado",
  adjustPlanDay: "Plano ajustado",
  sendWorkoutToWatch: "Treino enviado",
};

export default function Chat() {
  const { messages, sendMessage, status, error, stop } = useChat();
  const [input, setInput] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const refreshed = useRef(new Set<string>());

  // Quando o coach cria ou ajusta o plano, atualiza o painel (uma vez por chamada).
  useEffect(() => {
    for (const m of messages)
      for (const p of m.parts) {
        if ((p.type === "tool-createTrainingPlan" || p.type === "tool-adjustPlanDay") && "state" in p && p.state === "output-available") {
          const id = (p as { toolCallId: string }).toolCallId;
          if (!refreshed.current.has(id)) {
            refreshed.current.add(id);
            router.refresh();
          }
        }
      }
  }, [messages, router]);
  const busy = status === "submitted" || status === "streaming";
  const send = (text: string) => {
    if (text.trim() && !busy) {
      sendMessage({ text });
      setInput("");
    }
  };

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [messages, status]);

  // Mostra verbos genéricos enquanto o modelo ainda não começou a escrever.
  const last = messages.at(-1);
  const waiting =
    status === "submitted" ||
    (status === "streaming" && last?.role === "assistant" && !last.parts.some((p) => p.type === "text" && p.text));

  return (
    <motion.section
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 160, damping: 22, delay: 0.5 }}
      className="glass flex h-[min(62vh,640px)] min-h-[420px] flex-col overflow-hidden rounded-3xl"
    >
      <header className="flex items-center gap-3 border-b border-white/5 px-5 py-3">
        <motion.div
          aria-hidden
          className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 text-lg"
          animate={busy ? { rotate: [0, 8, -8, 0], scale: [1, 1.08, 1] } : { rotate: 0, scale: 1 }}
          transition={busy ? { duration: 1.2, repeat: Infinity } : {}}
        >
          🏅
        </motion.div>
        <div>
          <div className="font-semibold">Seu coach</div>
          <div className="text-xs text-zinc-500">{busy ? <span className="text-emerald-400">pensando…</span> : "online · lê seus dados antes de responder"}</div>
        </div>
      </header>

      <div ref={scroller} className="flex-1 space-y-4 overflow-y-auto p-5">
        {messages.length === 0 && (
          <motion.div initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.08, delayChildren: 0.7 } } }} className="flex h-full flex-col items-center justify-center gap-4 text-center">
            <motion.p variants={{ hidden: { opacity: 0 }, show: { opacity: 1 } }} className="text-zinc-400">
              Pergunte qualquer coisa sobre seu treino.
            </motion.p>
            <div className="flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <motion.button
                  key={s.text}
                  variants={{ hidden: { opacity: 0, y: 10, scale: 0.9 }, show: { opacity: 1, y: 0, scale: 1 } }}
                  whileHover={{ scale: 1.05, y: -2 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => send(s.text)}
                  className="rounded-full border border-white/10 bg-zinc-800/70 px-4 py-2 text-sm hover:border-emerald-500/50"
                >
                  <span aria-hidden className="mr-1">{s.icon}</span>
                  {s.text}
                </motion.button>
              ))}
            </div>
          </motion.div>
        )}

        <AnimatePresence initial={false}>
          {messages.map((m) => (
            <motion.div
              key={m.id}
              layout="position"
              initial={{ opacity: 0, y: 16, scale: 0.96, x: m.role === "user" ? 20 : -20 }}
              animate={{ opacity: 1, y: 0, scale: 1, x: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 24 }}
              className={m.role === "user" ? "ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-emerald-700 px-4 py-2.5" : "max-w-[95%] space-y-2"}
            >
              {m.parts.map((p, i) => {
                if (p.type === "text")
                  return m.role === "user" ? (
                    <p key={i} className="whitespace-pre-wrap leading-relaxed">{p.text}</p>
                  ) : (
                    <Markdown key={i} text={p.text} />
                  );
                if (p.type.startsWith("tool-") && "state" in p) {
                  const name = p.type.slice(5);
                  const done = p.state === "output-available";
                  const failed = p.state === "output-error";
                  return (
                    <motion.div
                      key={i}
                      layout
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs ${
                        failed ? "border-red-500/40 text-red-300" : done ? "border-emerald-500/30 text-emerald-300" : "border-white/10"
                      }`}
                    >
                      {failed ? "✕ Falhou" : done ? (
                        <>
                          <motion.span initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 500, damping: 15 }}>✓</motion.span>
                          {TOOL_DONE[name] ?? name}
                        </>
                      ) : (
                        <SpinningVerbs verbs={TOOL_VERBS[name] ?? ["Consultando"]} interval={1200} className="text-xs" />
                      )}
                    </motion.div>
                  );
                }
                return null;
              })}
            </motion.div>
          ))}
        </AnimatePresence>

        <AnimatePresence>
          {waiting && (
            <motion.div key="thinking" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }}>
              <SpinningVerbs />
            </motion.div>
          )}
        </AnimatePresence>

        {error && (
          <motion.p initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: [0, -6, 6, -3, 0] }} className="rounded-xl bg-red-950/60 p-3 text-sm text-red-300">
            {error.message || "O coach não respondeu agora. Tente de novo."}
          </motion.p>
        )}
      </div>

      <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex gap-2 border-t border-white/5 p-3">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Pergunte ao seu coach…"
          aria-label="Mensagem para o coach"
          className="flex-1 rounded-xl bg-zinc-800/80 px-4 py-3 outline-none ring-emerald-500/50 transition focus:ring-2"
        />
        <AnimatePresence mode="popLayout" initial={false}>
          {busy ? (
            <motion.button key="stop" type="button" onClick={stop} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} whileTap={{ scale: 0.9 }}
              className="rounded-xl bg-zinc-700 px-4 font-semibold">Parar</motion.button>
          ) : (
            <motion.button key="send" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.9 }}
              disabled={!input.trim()} className="rounded-xl bg-emerald-600 px-5 font-semibold disabled:opacity-40">Enviar</motion.button>
          )}
        </AnimatePresence>
      </form>
    </motion.section>
  );
}
