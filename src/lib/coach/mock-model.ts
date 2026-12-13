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

/** Resposta longa em Markdown, para testar a renderização (pergunta contendo "markdown"). */
const SAMPLE_MARKDOWN = `**Recuperação: moderada, com sinais de fadiga acumulada.** Prontidão de **58/100**.

**O que os números mostram**

- **HRV:** média de 7 dias em 62 ms, 4% abaixo da base de 65 ms. Hoje está em 57 ms.
- **FC de repouso:** 53 bpm hoje, contra 49–50 bpm no início da semana.
- **ACWR:** 1,21 (carga aguda 100, crônica 82), na zona segura, perto do limite.

| Métrica | Hoje | Base |
|---|---|---|
| HRV | 57 ms | 65 ms |
| FC repouso | 53 bpm | 50 bpm |

**Minha recomendação**

1. **Hoje:** nada de treino intenso adicional.
2. **Próximos 1–2 dias:** treino fácil, em zona 1–2.
3. **Sono:** priorize ao menos 8 h.

<script>window.__xss = true</script>
Veja [um link perigoso](javascript:window.__xss=true) e o \`código\` inline.`;

function chunkText(text: string) {
  return text.match(/[\s\S]{1,40}/g) ?? [];
}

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
            ...chunkText(flat.includes("markdown") ? SAMPLE_MARKDOWN : "Olhei seus números: prontidão e sono estão bons. Pode fazer o treino planejado hoje.").map(
              (delta) => ({ type: "text-delta", id: "t1", delta }),
            ),
            { type: "text-end", id: "t1" },
            { type: "finish", finishReason: { unified: "stop", raw: undefined }, usage },
          ]
        : flat.includes("monte um plano")
          ? [
              { type: "tool-call", toolCallId: "call-plan", toolName: "createTrainingPlan", input: JSON.stringify({ goal: "meia", daysPerWeek: 4, longRunDay: 6 }) },
              { type: "finish", finishReason: { unified: "tool-calls", raw: undefined }, usage },
            ]
        : [
            { type: "tool-call", toolCallId: "call-1", toolName: "getReadiness", input: "{}" },
            { type: "finish", finishReason: { unified: "tool-calls", raw: undefined }, usage },
          ];
      return { stream: simulateReadableStream({ chunks, chunkDelayInMs: 40 }) } as never;
    },
  });
}
