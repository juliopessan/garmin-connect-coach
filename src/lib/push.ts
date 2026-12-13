// web-push 4 é só ESM e não tem export padrão: use imports nomeados.
import { generateVAPIDKeys, sendNotification, setVapidDetails, type PushSubscription } from "web-push";
import { store } from "./store";

/**
 * Notificações Web Push (padrão dos navegadores; gratuito, sem conta em serviço externo).
 * As chaves VAPID são geradas uma vez e guardadas no banco (ou vêm de VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY).
 */
type Vapid = { publicKey: string; privateKey: string };

export async function getVapid(): Promise<Vapid> {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  }
  const saved = await store.getVapid();
  if (saved) return saved;
  const keys = generateVAPIDKeys();
  await store.setVapid(keys);
  return keys;
}

export async function addSubscription(sub: PushSubscription) {
  const subs = (await store.getPushSubscriptions()).filter((s) => s.endpoint !== sub.endpoint);
  await store.setPushSubscriptions([...subs, sub].slice(-10)); // até 10 aparelhos
}

export async function removeSubscription(endpoint: string) {
  await store.setPushSubscriptions((await store.getPushSubscriptions()).filter((s) => s.endpoint !== endpoint));
}

/** Envia para todos os aparelhos; descarta inscrições expiradas (404/410). */
export async function sendToAll(payload: { title: string; body: string; url?: string; tag?: string }) {
  const subs = await store.getPushSubscriptions();
  if (!subs.length) return { sent: 0, removed: 0, devices: 0 };
  const { publicKey, privateKey } = await getVapid();
  setVapidDetails(process.env.VAPID_SUBJECT || "mailto:coach@example.com", publicKey, privateKey);
  let sent = 0;
  const dead: string[] = [];
  await Promise.all(
    subs.map(async (s) => {
      try {
        await sendNotification(s, JSON.stringify(payload), { TTL: 6 * 3600 });
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) dead.push(s.endpoint);
        else console.error("[push] falha ao enviar:", code ?? (e as Error).name);
      }
    }),
  );
  if (dead.length) await store.setPushSubscriptions(subs.filter((s) => !dead.includes(s.endpoint)));
  return { sent, removed: dead.length, devices: subs.length };
}
