import { Suspense } from "react";
import { connection } from "next/server";
import Chat from "@/components/Chat";
import { Dashboard } from "@/components/Dashboard";
import { Header } from "@/components/Header";
import { PlanSection } from "@/components/PlanSection";
import { DataSources } from "@/components/DataSources";
import { BriefingCard } from "@/components/BriefingCard";
import { buildBriefing } from "@/lib/coach/briefing";
import { getPlanView } from "@/lib/coach/plan-view";
import { detectContradictions, explainMetrics } from "@/lib/coach/explain";
import { SpinningVerbs } from "@/components/motion/SpinningVerbs";
import { getAthleteData, officialApiAvailable } from "@/lib/data";
import { computeMetrics } from "@/lib/coach/metrics";
import { store } from "@/lib/store";
import { authConfigured } from "@/lib/auth";

const LOADING_VERBS = ["Sincronizando o relógio", "Buscando seus treinos", "Lendo a noite de sono", "Calculando prontidão"];

export default function Home() {
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <Suspense
        fallback={
          <div className="grid h-[60vh] place-items-center">
            <SpinningVerbs verbs={LOADING_VERBS} className="text-lg" />
          </div>
        }
      >
        <Content />
      </Suspense>
    </main>
  );
}

async function Content() {
  await connection();
  const data = await getAthleteData();
  const metrics = computeMetrics(data);
  const contradictions = detectContradictions(metrics, data);
  const official = officialApiAvailable();
  const connected = official && Boolean(await store.getTokens());
  const [meta, garminSession, plan, apple] = await Promise.all([store.getSyncMeta(), store.getGarminSession(), getPlanView(), store.getAppleHealth()]);
  return (
    <>
      <Header connected={connected} official={official} demo={data.source === "demo"} lastSyncAt={meta.lastSyncAt} canLogout={authConfigured()} garminLinked={Boolean(garminSession)} />
      <BriefingCard briefing={buildBriefing(metrics, plan, contradictions)} />
      <Dashboard m={metrics} explain={explainMetrics(metrics, data)} contradictions={contradictions} />
      <PlanSection plan={plan} />
      <Chat />
      <DataSources
        garmin={{ linked: Boolean(garminSession), lastSyncAt: meta.lastSyncAt }}
        apple={{ configured: Boolean(apple), lastReceivedAt: apple?.lastReceivedAt, last: apple?.last }}
      />
    </>
  );
}
