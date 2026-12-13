/**
 * Dispara o workflow "Garmin sync" no GitHub Actions (workflow_dispatch).
 * Precisa de GITHUB_SYNC_TOKEN: token fine-grained com "Actions: read and write"
 * só neste repositório. O repositório vem das variáveis de sistema da Vercel
 * (VERCEL_GIT_REPO_OWNER/SLUG) ou de GITHUB_REPO ("dono/repo").
 */
const WORKFLOW = "garmin-sync.yml";

export function syncRepo(): string | null {
  if (process.env.GITHUB_REPO) return process.env.GITHUB_REPO;
  const owner = process.env.VERCEL_GIT_REPO_OWNER;
  const slug = process.env.VERCEL_GIT_REPO_SLUG;
  return owner && slug ? `${owner}/${slug}` : null;
}

export const syncButtonConfigured = () => Boolean(process.env.GITHUB_SYNC_TOKEN && syncRepo());

export async function dispatchSync(days: number): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const repo = syncRepo();
  const token = process.env.GITHUB_SYNC_TOKEN;
  if (!repo || !token) {
    return { ok: false, status: 501, error: "Botão não configurado: defina GITHUB_SYNC_TOKEN na Vercel." };
  }
  const api = process.env.GITHUB_API_URL || "https://api.github.com";
  const res = await fetch(`${api}/repos/${repo}/actions/workflows/${WORKFLOW}/dispatches`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ref: process.env.GITHUB_SYNC_REF || "main", inputs: { days: String(days) } }),
  });
  if (res.status === 204) return { ok: true };
  console.error("[sync] GitHub respondeu", res.status, (await res.text()).slice(0, 300));
  if (res.status === 401) return { ok: false, status: 502, error: "O GitHub recusou o GITHUB_SYNC_TOKEN (expirado ou inválido)." };
  if (res.status === 403 || res.status === 404)
    return { ok: false, status: 502, error: "O token não tem permissão para disparar Actions neste repositório." };
  return { ok: false, status: 502, error: "Não foi possível iniciar a sincronização no GitHub." };
}
