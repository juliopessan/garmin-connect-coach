import { promises as fs } from "fs";
import path from "path";
import type { SummaryKind } from "./garmin/types";

/**
 * Armazenamento mínimo em arquivo JSON, para desenvolvimento local.
 * Em produção (serverless) troque por um banco: a interface abaixo é
 * tudo o que o resto do app usa.
 */
export interface GarminTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // epoch ms
  garminUserId?: string;
}

interface StoreShape {
  tokens?: GarminTokens;
  summaries: Record<SummaryKind, Record<string, unknown>>;
}

// Na Vercel o disco é somente leitura, exceto /tmp (efêmero: some entre instâncias).
const FILE = process.env.VERCEL
  ? path.join("/tmp", "garmin-coach", "store.json")
  : path.join(process.cwd(), ".data", "store.json");

async function load(): Promise<StoreShape> {
  try {
    return JSON.parse(await fs.readFile(FILE, "utf8"));
  } catch {
    return { summaries: { dailies: {}, sleeps: {}, hrv: {}, activities: {} } };
  }
}

async function save(data: StoreShape) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(data, null, 2));
}

export const store = {
  async getTokens() {
    return (await load()).tokens;
  },
  async setTokens(tokens: GarminTokens | undefined) {
    const d = await load();
    d.tokens = tokens;
    await save(d);
  },
  /** Upsert por chave (summaryId ou calendarDate) para deduplicar pushes repetidos. */
  async upsertSummaries(kind: SummaryKind, items: Record<string, unknown>[]) {
    const d = await load();
    for (const item of items) {
      const key = String(item.summaryId ?? item.calendarDate ?? crypto.randomUUID());
      d.summaries[kind][key] = item;
    }
    await save(d);
  },
  async listSummaries<T>(kind: SummaryKind): Promise<T[]> {
    return Object.values((await load()).summaries[kind]) as T[];
  },
};
