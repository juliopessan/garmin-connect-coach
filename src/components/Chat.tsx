"use client";
import { useChat } from "@ai-sdk/react";
import { useState } from "react";

const SUGGESTIONS = ["Como está minha recuperação hoje?", "Monte meu treino de amanhã", "Estou treinando demais?"];

export default function Chat() {
  const { messages, sendMessage, status, error } = useChat();
  const [input, setInput] = useState("");
  const busy = status === "submitted" || status === "streaming";
  const send = (text: string) => { if (text.trim() && !busy) { sendMessage({ text }); setInput(""); } };

  return (
    <div className="flex h-[70vh] flex-col rounded-2xl bg-zinc-900">
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {messages.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <button key={s} onClick={() => send(s)} className="rounded-full bg-zinc-800 px-3 py-1.5 text-sm hover:bg-zinc-700">{s}</button>
            ))}
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={m.role === "user" ? "ml-auto max-w-[85%] rounded-xl bg-emerald-800 p-3" : "max-w-[95%]"}>
            {m.parts.map((p, i) =>
              p.type === "text" ? <p key={i} className="whitespace-pre-wrap">{p.text}</p>
              : p.type.startsWith("tool-") ? <p key={i} className="text-xs text-zinc-500">🔎 consultando {p.type.slice(5)}…</p>
              : null,
            )}
          </div>
        ))}
        {error && <p className="text-sm text-red-400">Erro do coach: {error.message}</p>}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex gap-2 border-t border-zinc-800 p-3">
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Pergunte ao seu coach…"
          className="flex-1 rounded-lg bg-zinc-800 p-3 outline-none" />
        <button disabled={busy} className="rounded-lg bg-emerald-600 px-4 font-semibold disabled:opacity-50">Enviar</button>
      </form>
    </div>
  );
}
