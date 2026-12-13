import { createClient, type Client } from "@libsql/client";
import type { SummaryKind } from "./garmin/types";
import type { TrainingPlan } from "./coach/plan";

/**
 * Armazenamento em SQLite (libSQL).
 * - Local: arquivo .data/coach.db
 * - Produção: Turso (SQLite hospedado), via TURSO_DATABASE_URL + TURSO_AUTH_TOKEN.
 *   Sem Turso na Vercel, cai em /tmp, que é apagado a cada reinício da função.
 */
export interface GarminTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // epoch ms
  garminUserId?: string;
}

/** Resumo do último envio do Atalho, mostrado no app para conferir os números. */
export interface AppleLastPayload {
  date: string;
  steps?: number;
  restingHR?: number;
  hrv?: number;
  sleepMinutes?: number;
  activeKcal?: number;
  workouts: number;
  duplicates: number;
}

export interface AppleHealthState {
  tokenHash: string;
  createdAt: number;
  lastReceivedAt?: number;
  last?: AppleLastPayload;
}

export interface SyncMeta {
  lastSyncAt?: number; // epoch ms
  requestedAt?: number; // epoch ms: botão "Sincronizar" acionado
  lastSyncDays?: number;
  lastSyncCounts?: Partial<Record<SummaryKind, number>>;
}

type Item = Record<string, unknown>;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS kv (
     key TEXT PRIMARY KEY,
     value TEXT NOT NULL,
     updated_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS summaries (
     kind TEXT NOT NULL,
     id TEXT NOT NULL,
     data TEXT NOT NULL,
     updated_at INTEGER NOT NULL,
     PRIMARY KEY (kind, id)
   )`,
];

export function databaseUrl() {
  if (process.env.TURSO_DATABASE_URL) return process.env.TURSO_DATABASE_URL;
  return process.env.VERCEL ? "file:/tmp/coach.db" : "file:.data/coach.db";
}
export const usingPersistentDb = () => Boolean(process.env.TURSO_DATABASE_URL) || !process.env.VERCEL;

let _client: Client | null = null;
let _ready: Promise<void> | null = null;

/** Inicialização preguiçosa: o build não precisa de banco. */
async function db(): Promise<Client> {
  if (!_client) {
    const url = databaseUrl();
    if (url.startsWith("file:.data/")) {
      const { mkdirSync } = await import("fs");
      mkdirSync(".data", { recursive: true });
    }
    _client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  }
  if (!_ready) _ready = _client.batch(SCHEMA, "write").then(() => undefined);
  try {
    await _ready;
  } catch (e) {
    _ready = null; // tenta de novo na próxima chamada
    throw e;
  }
  return _client;
}

const K = { oauth: "oauth-tokens", session: "garmin-session", meta: "sync-meta", mfa: "garmin-mfa-pending", plan: "training-plan", apple: "apple-health", vapid: "vapid-keys", push: "push-subscriptions", briefing: "briefing-sent" };

async function getJson<T>(key: string): Promise<T | undefined> {
  const rs = await (await db()).execute({ sql: "SELECT value FROM kv WHERE key = ?", args: [key] });
  const v = rs.rows[0]?.value;
  return v == null ? undefined : (JSON.parse(String(v)) as T);
}

async function setJson(key: string, value: unknown | undefined) {
  const c = await db();
  if (value === undefined) {
    await c.execute({ sql: "DELETE FROM kv WHERE key = ?", args: [key] });
    return;
  }
  await c.execute({
    sql: `INSERT INTO kv (key, value, updated_at) VALUES (?, ?, ?)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    args: [key, JSON.stringify(value), Date.now()],
  });
}

export const store = {
  // OAuth oficial (Garmin Connect Developer Program), mantido para o futuro.
  getTokens: () => getJson<GarminTokens>(K.oauth),
  setTokens: (t: GarminTokens | undefined) => setJson(K.oauth, t),

  // Sessão do acesso pessoal (JSON gerado pela biblioteca garminconnect).
  getGarminSession: () => getJson<string>(K.session),
  setGarminSession: (s: string | undefined) => setJson(K.session, s),

  // Login com verificação em duas etapas em andamento (cookies da Garmin; expira em minutos).
  getMfaPending: () => getJson<{ clientState: unknown; expiresAt: number }>(K.mfa),
  setMfaPending: (v: { clientState: unknown; expiresAt: number } | undefined) => setJson(K.mfa, v),

  getPlan: () => getJson<TrainingPlan>(K.plan),
  setPlan: (p: TrainingPlan | undefined) => setJson(K.plan, p),

  getAppleHealth: () => getJson<AppleHealthState>(K.apple),
  setAppleHealth: (v: AppleHealthState | undefined) => setJson(K.apple, v),

  getVapid: () => getJson<{ publicKey: string; privateKey: string }>(K.vapid),
  setVapid: (v: { publicKey: string; privateKey: string }) => setJson(K.vapid, v),
  getPushSubscriptions: async () => (await getJson<import("web-push").PushSubscription[]>(K.push)) ?? [],
  setPushSubscriptions: (v: import("web-push").PushSubscription[]) => setJson(K.push, v),
  /** Data (YYYY-MM-DD) do último briefing enviado: garante um por dia. */
  getBriefingSent: () => getJson<string>(K.briefing),
  setBriefingSent: (date: string) => setJson(K.briefing, date),

  getSyncMeta: async () => (await getJson<SyncMeta>(K.meta)) ?? {},
  setSyncMeta: (m: SyncMeta) => setJson(K.meta, m),

  /** Upsert por chave (summaryId ou calendarDate): reenvios não duplicam. Tudo numa transação. */
  async upsertSummaries(kind: SummaryKind, items: Item[]) {
    if (!items.length) return;
    const now = Date.now();
    await (await db()).batch(
      items.map((item) => ({
        sql: `INSERT INTO summaries (kind, id, data, updated_at) VALUES (?, ?, ?, ?)
              ON CONFLICT(kind, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
        args: [kind, String(item.summaryId ?? item.calendarDate ?? crypto.randomUUID()), JSON.stringify(item), now],
      })),
      "write",
    );
  },

  async listSummaries<T>(kind: SummaryKind): Promise<T[]> {
    const rs = await (await db()).execute({ sql: "SELECT data FROM summaries WHERE kind = ?", args: [kind] });
    return rs.rows.map((r) => JSON.parse(String(r.data)) as T);
  },
};
