import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";

/**
 * Modelo roteirizado para testar o chat sem custo (COACH_MODEL=mock, só local).
 * 1ª chamada: pede a ferramenta getReadiness. 2ª: responde em texto usando o resultado.
 * Mensagem "erro-cartao" simula a recusa do AI Gateway.
 */
const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 10, text: 10, reasoning: undefined },
};

export function mockCoachModel() {
  return new MockLanguageModelV4({
    doStream: async ({ prompt }) => {
      const flat = JSON.stringify(prompt);
      if (flat.includes("erro-cartao")) {
        throw Object.assign(new Error("To use free AI Gateway credit, add a credit card"), {
          statusCode: 403,
        });
      }
      const hasToolResult = prompt.some((m) => m.role === "tool");
      const chunks: unknown[] = hasToolResult
        ? [
            { type: "text-start", id: "t1" },
            ...["Olhei seus números: ", "prontidão e sono estão bons. ", "Pode fazer o treino planejado hoje."].map(
              (delta) => ({ type: "text-delta", id: "t1", delta }),
            ),
            { type: "text-end", id: "t1" },
            { type: "finish", finishReason: { unified: "stop", raw: undefined }, usage },
          ]
        : [
            { type: "tool-call", toolCallId: "call-1", toolName: "getReadiness", input: "{}" },
            { type: "finish", finishReason: { unified: "tool-calls", raw: undefined }, usage },
          ];
      return { stream: simulateReadableStream({ chunks, chunkDelayInMs: 250 }) } as never;
    },
  });
}
