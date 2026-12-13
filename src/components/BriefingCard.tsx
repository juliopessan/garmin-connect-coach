"use client";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import type { Briefing } from "@/lib/coach/briefing";

type PushState = "checking" | "unsupported" | "ios-install" | "denied" | "off" | "on" | "busy";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function detect(): Exclude<PushState, "on" | "off" | "busy"> | "ready" {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone;
  if (ios && !standalone) return "ios-install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  return "ready";
}

export function BriefingCard({ briefing }: { briefing: Briefing }) {
  const [push, setPush] = useState<PushState>("checking");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const d = detect();
      if (d !== "ready") return !cancelled && setPush(d);
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      if (!cancelled) setPush(sub ? "on" : "off");
    })().catch(() => !cancelled && setPush("unsupported"));
    return () => {
      cancelled = true;
    };
  }, []);

  async function enable() {
    setPush("busy");
    setMsg(null);
    try {
      if ((await Notification.requestPermission()) !== "granted") return setPush("denied");
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const { publicKey } = await (await fetch("/api/push/subscribe")).json();
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) });
      const res = await fetch("/api/push/subscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub) });
      if (!res.ok) throw new Error();
      setPush("on");
      setMsg("Pronto! O briefing chega todo dia a partir das 7h.");
    } catch {
      setPush("off");
      setMsg("Não foi possível ativar as notificações neste navegador.");
    }
  }

  async function disable() {
    setPush("busy");
    const reg = await navigator.serviceWorker.getRegistration("/sw.js");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await fetch("/api/push/subscribe", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
      await sub.unsubscribe();
    }
    setPush("off");
    setMsg(null);
  }

  async function test() {
    setMsg("Enviando…");
    const r = await (await fetch("/api/briefing/test", { method: "POST" })).json().catch(() => ({}));
    setMsg(r.sent ? "Notificação de teste enviada." : "Nenhum aparelho recebeu. Desative e ative de novo.");
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass flex flex-col gap-4 rounded-3xl p-5 md:flex-row md:items-start md:justify-between"
      aria-label="Briefing do dia"
    >
      <div className="space-y-1.5">
        <h2 className="font-semibold">☀️ {briefing.title}</h2>
        <ul className="space-y-1 text-sm text-zinc-300">
          {briefing.lines.map((l) => (
            <li key={l} className={l.startsWith("Ajustado") ? "text-amber-200" : l.startsWith("Atenção") ? "text-amber-300" : ""}>{l}</li>
          ))}
        </ul>
      </div>
      <div className="shrink-0 space-y-2 text-sm md:max-w-64 md:text-right">
        {push === "off" && (
          <button onClick={enable} className="rounded-xl bg-emerald-600 px-4 py-2 font-semibold">🔔 Receber todo dia às 7h</button>
        )}
        {push === "busy" && <span className="text-zinc-400">Aguarde…</span>}
        {push === "on" && (
          <div className="flex flex-wrap gap-2 md:justify-end">
            <span className="rounded-xl bg-emerald-950/50 px-3 py-2 text-emerald-300">🔔 Ativado</span>
            <button onClick={test} className="rounded-xl bg-zinc-800 px-3 py-2 hover:bg-zinc-700">Enviar teste</button>
            <button onClick={disable} className="px-2 py-2 text-zinc-500 hover:text-white">Desativar</button>
          </div>
        )}
        {push === "ios-install" && (
          <p className="text-xs text-zinc-400">
            Para receber no iPhone: toque em <b>Compartilhar → Adicionar à Tela de Início</b>, abra o Coach pelo ícone e ative aqui.
          </p>
        )}
        {push === "denied" && <p className="text-xs text-zinc-400">Notificações bloqueadas. Libere nas configurações do navegador para este site.</p>}
        {push === "unsupported" && <p className="text-xs text-zinc-400">Este navegador não aceita notificações. O briefing fica sempre aqui no painel.</p>}
        {msg && <p className="text-xs text-zinc-400" role="status">{msg}</p>}
      </div>
    </motion.section>
  );
}
