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
import { generatePlan, GOAL_LABEL } from "@/lib/coach/plan";
import { getPlanView, loadPlan } from "@/lib/coach/plan-view";
import { store } from "@/lib/store";
import { detectContradictions } from "@/lib/coach/explain";
import { requestIsAuthorized } from "@/lib/auth";

const systemPrompt = () => `Você é o Garmin Coach, um treinador de endurance experiente, direto e encorajador.
Responda em português do Brasil.
- Baseie toda recomendação nos dados: chame as ferramentas antes de opinar.
- Explique o "porquê" com números (HRV vs base, ACWR, sono, Body Battery).
- ACWR entre 0,8 e 1,3 é a zona segura; acima de 1,5 o risco de lesão sobe.
- Se acwr vier null, o histórico é curto (historyDays < 21): diga isso e não tire conclusões sobre carga.
- HRV mais de 7% abaixo da base sugere recuperação; priorize treino leve ou descanso.
- Antes de enviar um treino ao relógio, descreva-o e peça confirmação explícita.
- Plano semanal: consulte com getTrainingPlan antes de recomendar o treino do dia. O app já ajusta
  sozinho o treino de HOJE quando há fadiga (campo adjusted/reason): explique esse ajuste com os números.
- Para criar ou refazer o plano use createTrainingPlan; para mudar um dia específico (viagem, dor,
  preferência) use adjustPlanDay com um motivo claro. Nunca aumente carga num dia de fadiga.
- Se getReadiness trouxer contradictions (dados que não batem), mencione-as e seja conservador.
- Formate respostas em Markdown simples (negrito, listas curtas).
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
          const data = await getAthleteData();
          const metrics = computeMetrics(data);
          const { loadByDay, ...m } = metrics;
          return { ...m, last7DaysLoad: loadByDay.slice(-7), contradictions: detectContradictions(metrics, data) };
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
      getTrainingPlan: tool({
        description: "Plano da semana: treino de cada dia, ajustes automáticos de hoje (com motivo) e treinos já feitos.",
        inputSchema: z.object({}),
        execute: async () => (await getPlanView()) ?? { plan: null, message: "Ainda não há plano. Ofereça criar um com createTrainingPlan." },
      }),
      createTrainingPlan: tool({
        description: "Cria (ou refaz) o plano semanal. O volume parte das últimas 4 semanas do atleta e pode reduzir os dias se não couberem com segurança.",
        inputSchema: z.object({
          goal: z.enum(["base", "5k", "10k", "meia", "maratona"]),
          daysPerWeek: z.number().int().min(3).max(6),
          longRunDay: z.number().int().min(0).max(6).describe("0 = domingo … 6 = sábado").default(0),
        }),
        execute: async (input) => {
          const { metrics, activities } = await loadPlan();
          await store.setPlan(generatePlan(input, activities, metrics));
          return { created: true, goal: GOAL_LABEL[input.goal], plan: await getPlanView() };
        },
      }),
      adjustPlanDay: tool({
        description: "Muda o treino de um dia do plano (ex.: viagem, dor, troca de dia). Use só com motivo claro; nunca aumente carga com sinais de fadiga.",
        inputSchema: z.object({
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("YYYY-MM-DD, dentro da semana do plano"),
          type: z.enum(["rest", "easy", "long", "intervals", "tempo", "strides"]),
          title: z.string().max(60),
          durationMin: z.number().int().min(0).max(240),
          zone: z.string().max(10),
          description: z.string().max(300),
          reason: z.string().max(200).describe("Motivo, mostrado ao atleta no painel"),
        }),
        execute: async ({ date, reason, ...session }) => {
          const { plan } = await loadPlan();
          if (!plan) return { updated: false, message: "Não há plano. Crie um com createTrainingPlan." };
          const day = plan.days.find((d) => d.date === date);
          if (!day) return { updated: false, message: `A data ${date} não está na semana do plano (${plan.weekStart} a ${plan.days[6].date}).` };
          day.override = { ...session, reason };
          await store.setPlan(plan);
          return { updated: true, date, session, reason };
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
