/**
 * Garmin Connect Developer Program endpoints.
 * Fonte: documentação do programa (OAuth 2.0 PKCE, Health API, Training API).
 * Confira com a versão do PDF que a Garmin enviar após a aprovação: se algum
 * caminho mudar, basta ajustar aqui.
 */
export const GARMIN = {
  authorizeUrl: "https://connect.garmin.com/oauth2Confirm",
  tokenUrl: "https://diauth.garmin.com/di-oauth2-service/oauth/token",
  apiBase: "https://apis.garmin.com",
  userIdPath: "/wellness-api/rest/user/id",
  registrationPath: "/wellness-api/rest/user/registration",
  // Health API (pull). Janela máxima de 24h por chamada.
  pull: {
    dailies: "/wellness-api/rest/dailies",
    sleeps: "/wellness-api/rest/sleeps",
    hrv: "/wellness-api/rest/hrv",
    activities: "/wellness-api/rest/activities",
  },
  // Training API
  workoutPath: "/workoutportal/workout/v2",
  schedulePath: "/training-api/schedule/",
} as const;

export function garminEnv() {
  const clientId = process.env.GARMIN_CLIENT_ID;
  const clientSecret = process.env.GARMIN_CLIENT_SECRET;
  const appUrl = process.env.APP_URL ?? "http://localhost:3000";
  return {
    clientId,
    clientSecret,
    redirectUri: `${appUrl}/api/auth/garmin/callback`,
    configured: Boolean(clientId && clientSecret),
  };
}

/** Modo demo: sem credenciais Garmin ou forçado via GARMIN_DEMO=1. */
export function isDemoMode() {
  return process.env.GARMIN_DEMO === "1" || !garminEnv().configured;
}
