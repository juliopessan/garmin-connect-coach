import { GARMIN, garminEnv } from "./config";
import { store, type GarminTokens } from "../store";

function base64url(buf: ArrayBuffer | Uint8Array) {
  return Buffer.from(buf as ArrayBuffer).toString("base64url");
}

export async function createPkce() {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(48)));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return { verifier, challenge: base64url(digest) };
}

export function buildAuthorizeUrl(challenge: string, state: string) {
  const { clientId, redirectUri } = garminEnv();
  const url = new URL(GARMIN.authorizeUrl);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: clientId!,
    code_challenge: challenge,
    code_challenge_method: "S256",
    redirect_uri: redirectUri,
    state,
  }).toString();
  return url.toString();
}

async function tokenRequest(params: Record<string, string>): Promise<GarminTokens> {
  const { clientId, clientSecret } = garminEnv();
  const res = await fetch(GARMIN.tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId!, client_secret: clientSecret!, ...params }),
  });
  if (!res.ok) throw new Error(`Garmin token endpoint respondeu ${res.status}`);
  const json = await res.json();
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    // margem de 10 min antes de expirar
    expiresAt: Date.now() + (json.expires_in - 600) * 1000,
  };
}

export async function exchangeCode(code: string, verifier: string) {
  return tokenRequest({
    grant_type: "authorization_code",
    code,
    code_verifier: verifier,
    redirect_uri: garminEnv().redirectUri,
  });
}

/** Devolve um access token válido, renovando com o refresh token se preciso. */
export async function getValidAccessToken(): Promise<string | null> {
  const tokens = await store.getTokens();
  if (!tokens) return null;
  if (Date.now() < tokens.expiresAt) return tokens.accessToken;
  const fresh = await tokenRequest({ grant_type: "refresh_token", refresh_token: tokens.refreshToken });
  await store.setTokens({ ...fresh, garminUserId: tokens.garminUserId });
  return fresh.accessToken;
}
