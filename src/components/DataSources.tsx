"use client";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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

type Step = { t: string; d: string };
const PHASES: { title: string; note?: string; steps: Step[] }[] = [
  {
    title: "Fase 1 · Teste da ligação (2 min)",
    note: "Faça no iPhone: as ações de Saúde não existem no app Atalhos do Mac.",
    steps: [
      { t: "Novo atalho", d: "App Atalhos → aba Atalhos → + → dê o nome “Garmin Coach”." },
      { t: "Dicionário", d: "Adicione a ação Dicionário com um item: chave steps, tipo Número, valor 1." },
      { t: "Obter Conteúdo do URL", d: "URL do endpoint (acima). Toque em “Mostrar Mais”: Método POST; Cabeçalhos: Authorization = Bearer … (o cabeçalho copiado); Corpo da Requisição: JSON → escolha o Dicionário." },
      { t: "Mostrar Resultado", d: "Adicione no fim e toque ▶. Deve aparecer {\"ok\":true…}, e o “Último envio” aqui no app mostra 1 passo." },
    ],
  },
  {
    title: "Fase 2 · Métricas (adicione uma por vez, antes do Dicionário)",
    note: "Em cada uma: Encontrar Amostras de Saúde → filtro Tipo e Data de Início; depois Calcular Estatísticas. No Dicionário, troque o valor pela variável do resultado. Rode e confira o número no “Último envio”.",
    steps: [
      { t: "Passos → steps", d: "Tipo: Passos · Data de Início: hoje · Calcular Estatísticas: Soma." },
      { t: "FC em repouso → restingHR", d: "Tipo: Frequência Cardíaca em Repouso · hoje · Ordenar por Data de Início, mais recente primeiro · Limite 1." },
      { t: "HRV → hrv", d: "Tipo: Variabilidade da Frequência Cardíaca · hoje · Calcular Estatísticas: Média." },
      { t: "Sono → sleepMinutes", d: "Tipo: Sono · Data de Início nos últimos 1 dia · Obter Detalhes da Amostra de Saúde: Duração · Calcular Estatísticas: Soma. Se o total vier maior que o real, adicione o filtro Valor não é “Na Cama” nem “Acordado”." },
      { t: "Calorias ativas → activeKcal (opcional)", d: "Tipo: Calorias Ativas (pode aparecer como Energia Ativa) · hoje · Calcular Estatísticas: Soma." },
      { t: "Data → date", d: "Ação Data Atual → Formatar Data: ISO 8601. Use no Dicionário na chave date." },
    ],
  },
  {
    title: "Fase 3 · Todo dia sozinho",
    steps: [
      { t: "Tire o Mostrar Resultado", d: "Ele só serve para o teste." },
      { t: "Automação", d: "Aba Automação → + → Hora do Dia: 21:30, Diariamente → Executar Imediatamente → ação Executar Atalho: Garmin Coach." },
    ],
  },
];

const KEYS = `date         → Data formatada (ISO 8601)
steps        → Passos (soma)
restingHR    → FC em repouso
hrv          → HRV (média)
sleepMinutes → Sono (soma da duração)
activeKcal   → Calorias ativas (soma)`;

function LastPayload({ last, at }: { last?: AppleLast | null; at?: number | null }) {
  if (!last || !at) return <p className="text-xs text-zinc-500">Nenhum envio recebido ainda.</p>;
  const items = [
    last.steps != null && `${last.steps.toLocaleString("pt-BR")} ${last.steps === 1 ? "passo" : "passos"}`,
    last.restingHR != null && `FC repouso ${last.restingHR}`,
    last.hrv != null && `HRV ${last.hrv} ms`,
    last.sleepMinutes != null && `sono ${(last.sleepMinutes / 60).toFixed(1).replace(".", ",")} h`,
    last.activeKcal != null && `${Math.round(last.activeKcal)} kcal ativas`,
    last.workouts > 0 && `${last.workouts} treino(s)`,
    last.duplicates > 0 && `${last.duplicates} repetido(s) ignorado(s)`,
  ].filter(Boolean);
  return (
    <p className="text-xs text-emerald-200">
      Último envio {ago(at)} (dia {last.date.slice(8, 10)}/{last.date.slice(5, 7)}): {items.length ? items.join(" · ") : "sem métricas"}
    </p>
  );
}

type AppleLast = { date: string; steps?: number; restingHR?: number; hrv?: number; sleepMinutes?: number; activeKcal?: number; workouts: number; duplicates: number };

export function DataSources({
  garmin,
  apple,
}: {
  garmin: { linked: boolean; lastSyncAt?: number };
  apple: { configured: boolean; lastReceivedAt?: number | null; last?: AppleLast | null };
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [creds, setCreds] = useState<{ token: string; endpoint: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState<{ lastReceivedAt?: number | null; last?: AppleLast | null } | null>(null);

  // Com a janela aberta, consulta o último envio a cada 4 s: dá para ver o teste do Atalho chegar.
  useEffect(() => {
    if (!open) return;
    const tick = async () => {
      const r = await fetch("/api/health/apple/token", { cache: "no-store" }).then((x) => x.json()).catch(() => null);
      if (r) setLive({ lastReceivedAt: r.lastReceivedAt, last: r.last });
    };
    tick();
    const id = setInterval(tick, 4000);
    return () => clearInterval(id);
  }, [open]);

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
          {apple.last && <div className="mt-1"><LastPayload last={apple.last} at={apple.lastReceivedAt} /></div>}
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

              <div className="rounded-xl bg-zinc-900/70 px-3 py-2">
                <LastPayload last={live?.last ?? apple.last} at={live?.lastReceivedAt ?? apple.lastReceivedAt} />
              </div>

              {PHASES.map((ph) => (
                <div key={ph.title} className="space-y-2">
                  <h3 className="text-sm font-semibold text-emerald-300">{ph.title}</h3>
                  {ph.note && <p className="text-xs text-zinc-400">{ph.note}</p>}
                  <ol className="space-y-2 text-sm">
                    {ph.steps.map((st, i) => (
                      <li key={st.t} className="flex gap-3">
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-zinc-800 text-xs">{i + 1}</span>
                        <span><b>{st.t}.</b> <span className="text-zinc-300">{st.d}</span></span>
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs text-zinc-400">Chaves do Dicionário <Copy text={KEYS} label="Copiar" /></div>
                <pre className="overflow-x-auto rounded-xl bg-zinc-900 p-3 text-xs text-zinc-300">{KEYS}</pre>
              </div>
              <p className="text-[11px] text-zinc-500">
                Os nomes podem variar um pouco conforme a versão do iOS. O app aceita números com vírgula, datas ISO e sono em minutos ou segundos. Campos vazios são ignorados.
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      </Portal>
    </section>
  );
}
