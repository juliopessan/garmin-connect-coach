import { anthropic } from "@ai-sdk/anthropic";
import type { LanguageModel } from "ai";

/**
 * Qual IA responde como coach.
 * - ANTHROPIC_API_KEY definida: chama a API da Anthropic direto (sem AI Gateway).
 * - Senão: Vercel AI Gateway (na Vercel autentica sozinho; local usa AI_GATEWAY_API_KEY).
 * Modelo padrão: Claude Haiku 5.5 (rápido e barato para chat). Troque com COACH_MODEL.
 */
export const DEFAULT_GATEWAY_MODEL = "anthropic/claude-haiku-5.5";
export const DEFAULT_DIRECT_MODEL = "claude-haiku-5-5";

export interface CoachModel {
  model: LanguageModel;
  provider: "anthropic" | "gateway" | "mock";
  name: string;
}

export async function coachModel(): Promise<CoachModel> {
  // Modo de teste local (nunca na Vercel): respostas roteirizadas, sem custo.
  if (process.env.COACH_MODEL === "mock" && !process.env.VERCEL) {
    const { mockCoachModel } = await import("./mock-model");
    return { model: mockCoachModel(), provider: "mock", name: "mock" };
  }

  if (process.env.ANTHROPIC_API_KEY) {
    // Aceita também o formato do Gateway ("anthropic/claude-haiku-5.5") e converte.
    const configured = process.env.COACH_MODEL?.replace(/^anthropic\//, "").replace(/\./g, "-");
    const name = configured || DEFAULT_DIRECT_MODEL;
    return { model: anthropic(name), provider: "anthropic", name };
  }

  const name = process.env.COACH_MODEL || DEFAULT_GATEWAY_MODEL;
  return { model: name, provider: "gateway", name };
}

/** Traduz falhas do provedor em mensagens úteis, sem vazar detalhes do servidor. */
export function friendlyAiError(error: unknown): string {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  const status = (error as { statusCode?: number })?.statusCode;
  if (/credit card|customer_verification_required/i.test(text))
    return "O AI Gateway da Vercel pede um cartão cadastrado para liberar os créditos gratuitos. Cadastre em Vercel → AI Gateway, ou defina ANTHROPIC_API_KEY para usar a Anthropic direto.";
  if (status === 401 || /unauthori[sz]ed|invalid.*api.?key|authentication/i.test(text))
    return "A chave da IA foi recusada. Confira AI_GATEWAY_API_KEY ou ANTHROPIC_API_KEY nas variáveis do projeto.";
  if (status === 429 || /rate.?limit|too many requests/i.test(text))
    return "Muitas perguntas seguidas: o limite da IA foi atingido. Tente de novo em instantes.";
  if (status === 404 || /model.*not.*found|no such model/i.test(text))
    return "O modelo configurado em COACH_MODEL não existe. Remova a variável para usar o padrão (Claude Haiku 5.5).";
  if (/insufficient|credit balance|billing|quota/i.test(text))
    return "Os créditos da IA acabaram. Verifique o saldo no AI Gateway ou na Anthropic.";
  return "O coach não conseguiu responder agora. Tente de novo em instantes.";
}
