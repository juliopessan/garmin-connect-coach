import Link from "next/link";
import Recorder from "./Recorder";

export const metadata = { title: "Gravar treino · Garmin Coach" };

export default function Page() {
  return (
    <main className="mx-auto w-full max-w-md p-6">
      <Link href="/" className="text-sm text-zinc-400">← Voltar</Link>
      <h1 className="my-4 text-2xl font-bold">Gravar com GPS do celular</h1>
      <Recorder />
    </main>
  );
}
