"use client";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Portal } from "./Portal";

function ago(ms?: number | null) {
  if (!ms) return "nunca";
  const min = Math.round((Date.now() - ms) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  return h < 48 ? `há ${h} h` : `há ${Math.round(h / 24)} dias`;
}

function Copy({ text, label }: { text: string; label: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text).catch(() => {});
        setOk(true);
        setTimeout(() => setOk(false), 1500);
      }}
      className="shrink-0 rounded-lg bg-zinc-700 px-2.5 py-1 text-xs hover:bg-zinc-600"
    >
      {ok ? "Copiado ✓" : label}
    </button>
  );
}

const STEPS = [
  { t: "Abra o app Atalhos → aba Automação → + → Hora do Dia", d: "Escolha 21:30, Diariamente, e marque Executar Imediatamente." },
  { t: "Passos", d: "Ação Encontrar Amostras de Saúde: Tipo Passos, Data de Início é hoje. Depois Calcular Estatísticas → Soma." },
  { t: "Frequência cardíaca em repouso", d: "Encontrar Amostras de Saúde: Tipo Frequência Cardíaca em Repouso, hoje, Limite 1." },
  { t: "Variabilidade da FC (HRV)", d: "Encontrar Amostras de Saúde: Tipo Variabilidade da Frequência Cardíaca, hoje. Calcular Estatísticas → Média." },
  { t: "Sono da última noite", d: "Encontrar Amostras de Saúde: Tipo Análise do Sono, nas últimas 24 horas, valor Dormindo. Calcular Estatísticas → Soma da duração, em minutos." },
  { t: "Energia ativa (opcional)", d: "Encontrar Amostras de Saúde: Tipo Energia Ativa, hoje. Calcular Estatísticas → Soma." },
  { t: "Dicionário", d: "Ação Dicionário com as chaves abaixo, cada uma apontando para o resultado do passo correspondente." },
  { t: "Obter Conteúdo do URL", d: "URL do endpoint, Método POST, Cabeçalho Authorization = Bearer + token, Corpo da Requisição JSON = o Dicionário." },
];

const KEYS = `date      → Data Atual (formato ISO 8601)
steps     → Passos
restingHR → FC em repouso
hrv       → Média da VFC
sleepMinutes → Soma do sono (min)
activeKcal   → Energia ativa`;

export function DataSources({
  garmin,
  apple,
}: {
  garmin: { linked: boolean; lastSyncAt?: number };
  apple: { configured: boolean; lastReceivedAt?: number | null };
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [creds, setCreds] = useState<{ token: string; endpoint: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    if (apple.configured && !confirm("Gerar um token novo desativa o Atalho atual até você atualizar o token nele. Continuar?")) return;
    setBusy(true);
    setError(null);
    const res = await fetch("/api/health/apple/token", { method: "POST" }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError("Não foi possível gerar o token.");
    setCreds(await res.json());
  }

  async function disconnect() {
    if (!confirm("Desconectar o Apple Health? O Atalho deixa de ser aceito (os dados já recebidos ficam).")) return;
    await fetch("/api/health/apple/token", { method: "DELETE" });
    setCreds(null);
    setOpen(false);
    router.refresh();
  }

  const close = () => {
    setOpen(false);
    setCreds(null); // o token some da tela ao fechar
    router.refresh();
  };

  return (
    <section className="glass space-y-3 rounded-3xl p-5">
      <h2 className="font-semibold">Fontes de dados</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-zinc-900/60 p-4">
          <div className="flex items-center gap-2 font-medium">
            <span className={`h-2 w-2 rounded-full ${garmin.linked ? "bg-emerald-400" : "bg-zinc-600"}`} aria-hidden /> Garmin Connect
          </div>
          <p className="mt-1 text-sm text-zinc-400">
            {garmin.linked ? `Conectado · última sincronização ${ago(garmin.lastSyncAt)}` : "Não conectado: use “Conectar Garmin” no topo."}
          </p>
        </div>
        <div className="rounded-2xl bg-zinc-900/60 p-4">
          <div className="flex items-center gap-2 font-medium">
            <span className={`h-2 w-2 rounded-full ${apple.configured ? (apple.lastReceivedAt ? "bg-emerald-400" : "bg-amber-400") : "bg-zinc-600"}`} aria-hidden /> Apple Health
          </div>
          <p className="mt-1 text-sm text-zinc-400">
            {apple.configured
              ? apple.lastReceivedAt
                ? `Recebendo pelo Atalho · último envio ${ago(apple.lastReceivedAt)}`
                : "Token criado: aguardando o primeiro envio do Atalho."
              : "Pelo app Atalhos do iPhone, sem instalar nada."}
          </p>
          <button onClick={() => setOpen(true)} className="mt-2 text-sm text-emerald-300 underline-offset-2 hover:underline">
            {apple.configured ? "Ver configuração" : "Configurar Apple Health"}
          </button>
        </div>
      </div>
      <p className="text-[11px] text-zinc-500">
        Quando o mesmo dado vem das duas fontes, o Garmin tem prioridade e o Apple Health completa o que faltar. Treinos repetidos (mesmo horário) contam uma vez só.
      </p>

      <Portal>
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => e.target === e.currentTarget && close()}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="apple-title"
              initial={{ scale: 0.95, y: 12, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.97, opacity: 0 }}
              className="glass my-8 w-full max-w-2xl space-y-4 rounded-3xl p-6"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h2 id="apple-title" className="text-lg font-bold">Apple Health pelo app Atalhos</h2>
                  <p className="text-xs text-zinc-400">O iPhone envia um resumo por dia. O token fica só no seu Atalho.</p>
                </div>
                <button onClick={close} aria-label="Fechar" className="text-zinc-500 hover:text-white">✕</button>
              </div>

              {creds ? (
                <div className="space-y-2 rounded-2xl border border-emerald-500/30 bg-emerald-950/30 p-4 text-sm">
                  <p className="font-medium text-emerald-200">Guarde agora: o token não será mostrado de novo.</p>
                  <div className="flex items-center gap-2"><code className="min-w-0 flex-1 truncate rounded bg-zinc-900 px-2 py-1">{creds.endpoint}</code><Copy text={creds.endpoint} label="Copiar URL" /></div>
                  <div className="flex items-center gap-2"><code className="min-w-0 flex-1 truncate rounded bg-zinc-900 px-2 py-1">Bearer {creds.token}</code><Copy text={`Bearer ${creds.token}`} label="Copiar cabeçalho" /></div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <button onClick={generate} disabled={busy} className="rounded-xl bg-emerald-600 px-4 py-2.5 font-semibold disabled:opacity-60">
                    {busy ? "Gerando…" : apple.configured ? "Gerar token novo" : "Gerar token do Atalho"}
                  </button>
                  {apple.configured && <button onClick={disconnect} className="text-sm text-red-300 hover:underline">Desconectar</button>}
                  {error && <span role="alert" className="text-sm text-red-300">{error}</span>}
                </div>
              )}

              <ol className="space-y-2 text-sm">
                {STEPS.map((s, i) => (
                  <li key={s.t} className="flex gap-3">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-zinc-800 text-xs">{i + 1}</span>
                    <span><b>{s.t}.</b> <span className="text-zinc-300">{s.d}</span></span>
                  </li>
                ))}
              </ol>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs text-zinc-400">Chaves do Dicionário <Copy text={KEYS} label="Copiar" /></div>
                <pre className="overflow-x-auto rounded-xl bg-zinc-900 p-3 text-xs text-zinc-300">{KEYS}</pre>
              </div>
              <p className="text-[11px] text-zinc-500">
                Os nomes das ações podem variar um pouco conforme a versão do iOS. Números com vírgula e datas em ISO são aceitos. Campos vazios são ignorados.
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      </Portal>
    </section>
  );
}
