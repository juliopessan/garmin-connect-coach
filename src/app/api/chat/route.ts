import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  toUIMessageStream,
  tool,
  type UIMessage,
} from "ai";
import { z } from "zod";
import { getAthleteData } from "@/lib/data";
import { computeMetrics } from "@/lib/coach/metrics";
import { pushWorkout } from "@/lib/garmin/client";
import { isDemoMode } from "@/lib/garmin/config";
import { coachModel, friendlyAiError } from "@/lib/coach/model";
import { requestIsAuthorized } from "@/lib/auth";

const systemPrompt = () => `Você é o Garmin Coach, um treinador de endurance experiente, direto e encorajador.
Responda em português do Brasil.
- Baseie toda recomendação nos dados: chame as ferramentas antes de opinar.
- Explique o "porquê" com números (HRV vs base, ACWR, sono, Body Battery).
- ACWR entre 0,8 e 1,3 é a zona segura; acima de 1,5 o risco de lesão sobe.
- Se acwr vier null, o histórico é curto (historyDays < 21): diga isso e não tire conclusões sobre carga.
- HRV mais de 7% abaixo da base sugere recuperação; priorize treino leve ou descanso.
- Antes de enviar um treino ao relógio, descreva-o e peça confirmação explícita.
- Você não é médico: diante de dor, sintomas ou sinais anormais, recomende procurar um profissional.
Hoje é ${new Date().toISOString().slice(0, 10)}.`;

export async function POST(req: Request) {
  if (!requestIsAuthorized(req)) return Response.json({ error: "faça login" }, { status: 401 });
  const { messages }: { messages: UIMessage[] } = await req.json();
  const coach = await coachModel();

  const result = streamText({
    model: coach.model,
    system: systemPrompt(),
    messages: await convertToModelMessages(messages),
    stopWhen: isStepCount(6),
    tools: {
      getReadiness: tool({
        description: "Prontidão de hoje, carga aguda/crônica (ACWR), HRV, sono, Body Battery e FC de repouso.",
        inputSchema: z.object({}),
        execute: async () => {
          const { loadByDay, ...m } = computeMetrics(await getAthleteData());
          return { ...m, last7DaysLoad: loadByDay.slice(-7) };
        },
      }),
      getRecentActivities: tool({
        description: "Lista as atividades dos últimos N dias.",
        inputSchema: z.object({ days: z.number().int().min(1).max(42).default(14) }),
        execute: async ({ days }) => {
          const data = await getAthleteData();
          const since = Date.now() / 1000 - days * 86400;
          return data.activities
            .filter((a) => a.startTimeInSeconds >= since)
            .map((a) => ({
              date: new Date(a.startTimeInSeconds * 1000).toISOString().slice(0, 10),
              type: a.activityType,
              minutes: Math.round(a.durationInSeconds / 60),
              km: a.distanceInMeters ? +(a.distanceInMeters / 1000).toFixed(1) : null,
              avgHr: a.averageHeartRateInBeatsPerMinute,
              paceMinPerKm:
                a.activityType === "RUNNING" && a.averageSpeedInMetersPerSecond
                  ? +(1000 / a.averageSpeedInMetersPerSecond / 60).toFixed(2)
                  : null,
            }));
        },
      }),
      getSleepAndRecovery: tool({
        description: "Série diária de sono, HRV, FC de repouso, estresse e Body Battery.",
        inputSchema: z.object({ days: z.number().int().min(1).max(42).default(7) }),
        execute: async ({ days }) => {
          const d = await getAthleteData();
          return d.dailies.slice(-days).map((day) => {
            const s = d.sleeps.find((x) => x.calendarDate === day.calendarDate);
            const h = d.hrv.find((x) => x.calendarDate === day.calendarDate);
            return {
              date: day.calendarDate,
              sleepH: s ? +(s.durationInSeconds / 3600).toFixed(1) : null,
              sleepScore: s?.overallSleepScore?.value,
              hrv: h?.lastNightAvg,
              restingHr: day.restingHeartRateInBeatsPerMinute,
              stress: day.averageStressLevel,
              bodyBatteryMax: day.bodyBatteryHighestValue,
            };
          });
        },
      }),
      sendWorkoutToWatch: tool({
        description: "Cria um treino estruturado e agenda no relógio Garmin. Use só após confirmação do atleta.",
        inputSchema: z.object({
          name: z.string(),
          sport: z.enum(["RUNNING", "CYCLING"]),
          date: z.string().describe("YYYY-MM-DD"),
          steps: z.array(
            z.object({
              description: z.string(),
              durationMinutes: z.number().positive(),
              intensity: z.enum(["WARMUP", "ACTIVE", "RECOVERY", "COOLDOWN", "INTERVAL"]),
              targetHrZone: z.number().int().min(1).max(5).optional(),
            }),
          ),
        }),
        execute: async ({ name, sport, date, steps }) => {
          if (isDemoMode()) return { sent: false, message: "Envio ao relógio exige a API oficial da Garmin, que não está configurada. Passe o treino ao atleta em texto.", name, date };
          try {
            return await pushWorkout(name, sport, date, steps);
          } catch (e) {
            console.error(e);
            throw new Error("Não foi possível enviar o treino para a Garmin agora.");
          }
        },
      }),
    },
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      // Erros do provedor viram mensagens claras; erros de ferramenta mantêm o texto seguro delas.
      onError: (error) => {
        console.error(`[coach:${coach.provider}:${coach.name}]`, error);
        return friendlyAiError(error);
      },
      redactToolErrors: false,
    }),
  });
}
