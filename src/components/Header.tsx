"use client";
import { motion } from "motion/react";

function ago(ms: number) {
  const min = Math.round((Date.now() - ms) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  return h < 48 ? `há ${h} h` : `há ${Math.round(h / 24)} dias`;
}

export function Header({ connected, official, demo, lastSyncAt, canLogout }: { connected: boolean; official: boolean; demo: boolean; lastSyncAt?: number; canLogout?: boolean }) {
  return (
    <motion.header
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 200, damping: 22 }}
      className="space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <motion.span
            aria-hidden
            className="text-3xl"
            animate={{ rotate: [0, 14, -6, 0] }}
            transition={{ duration: 1.4, delay: 0.4, ease: "easeInOut" }}
          >
            ⌚
          </motion.span>
          <div>
            <h1 className="bg-gradient-to-r from-white to-emerald-300 bg-clip-text text-2xl font-black tracking-tight text-transparent">
              Garmin Coach
            </h1>
            <p suppressHydrationWarning className="text-xs text-zinc-500">{new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <motion.a whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }} href="/gravar"
            className="relative overflow-hidden rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold shadow-lg shadow-emerald-900/40">
            <motion.span aria-hidden className="absolute inset-0 bg-gradient-to-r from-transparent via-white/25 to-transparent"
              initial={{ x: "-100%" }} animate={{ x: "100%" }} transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 2.5 }} />
            <span className="relative">📍 Gravar treino</span>
          </motion.a>
          {lastSyncAt && (
            <span suppressHydrationWarning title={new Date(lastSyncAt).toLocaleString("pt-BR")}
              className="glass hidden items-center gap-2 rounded-xl px-3 py-2 text-xs text-zinc-400 sm:flex">
              <motion.span aria-hidden className="h-2 w-2 rounded-full bg-emerald-400"
                animate={{ opacity: [1, 0.4, 1] }} transition={{ duration: 2.4, repeat: Infinity }} />
              Garmin sincronizado {ago(lastSyncAt)}
            </span>
          )}
          {canLogout && (
            <form action="/api/logout" method="post">
              <motion.button whileTap={{ scale: 0.96 }} aria-label="Sair" title="Sair" className="glass rounded-xl px-3 py-2 text-sm text-zinc-300">
                Sair
              </motion.button>
            </form>
          )}
          {!official ? null : connected ? (
            <form action="/api/auth/garmin/disconnect" method="post">
              <motion.button whileTap={{ scale: 0.96 }} className="glass rounded-xl px-4 py-2 text-sm">Desconectar</motion.button>
            </form>
          ) : (
            <motion.a whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }} href="/api/auth/garmin" className="glass rounded-xl px-4 py-2 text-sm">
              Conectar Garmin
            </motion.a>
          )}
        </div>
      </div>
      {demo && (
        <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} transition={{ delay: 0.3 }}
          className="flex items-center gap-2 rounded-xl border border-amber-500/20 bg-amber-950/40 px-4 py-2 text-sm text-amber-200">
          <motion.span aria-hidden animate={{ opacity: [1, 0.3, 1] }} transition={{ duration: 2, repeat: Infinity }} className="h-2 w-2 rounded-full bg-amber-400" />
          Modo demo: dados simulados até a primeira sincronização com o Garmin Connect. Corridas gravadas pelo GPS do celular aparecem junto.
        </motion.p>
      )}
    </motion.header>
  );
}
