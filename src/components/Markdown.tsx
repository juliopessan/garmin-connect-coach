"use client";
import { memo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

/**
 * Renderiza o Markdown do coach como HTML limpo.
 * Seguro: HTML cru vindo do modelo é descartado (skipHtml), e o react-markdown
 * já bloqueia URLs perigosas (javascript:, data: etc.).
 */
const components: Components = {
  p: ({ children }) => <p className="leading-relaxed">{children}</p>,
  strong: ({ children }) => <strong className="font-semibold text-white">{children}</strong>,
  em: ({ children }) => <em className="text-zinc-300">{children}</em>,
  h1: ({ children }) => <h3 className="pt-1 text-base font-bold text-emerald-300">{children}</h3>,
  h2: ({ children }) => <h3 className="pt-1 text-base font-bold text-emerald-300">{children}</h3>,
  h3: ({ children }) => <h4 className="pt-1 text-sm font-semibold uppercase tracking-wide text-emerald-300/90">{children}</h4>,
  h4: ({ children }) => <h4 className="pt-1 text-sm font-semibold text-emerald-300/90">{children}</h4>,
  ul: ({ children }) => <ul className="space-y-1.5 pl-1">{children}</ul>,
  ol: ({ children }) => <ol className="list-decimal space-y-1.5 pl-6 marker:font-semibold marker:text-emerald-400">{children}</ol>,
  // Em listas simples, um ponto verde; em numeradas, o número nativo (estilizado no <ol>).
  li: ({ children }) => (
    <li className="leading-relaxed [ul>&]:relative [ul>&]:pl-4 [ul>&]:before:absolute [ul>&]:before:left-0 [ul>&]:before:top-[0.6em] [ul>&]:before:h-1.5 [ul>&]:before:w-1.5 [ul>&]:before:rounded-full [ul>&]:before:bg-emerald-400">
      {children}
    </li>
  ),
  a: ({ children, href }) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-emerald-300 underline underline-offset-2 hover:text-emerald-200">
      {children}
    </a>
  ),
  code: ({ children }) => <code className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[0.85em] text-emerald-200">{children}</code>,
  pre: ({ children }) => <pre className="overflow-x-auto rounded-xl bg-zinc-900 p-3 text-sm">{children}</pre>,
  blockquote: ({ children }) => <blockquote className="border-l-2 border-emerald-500/60 pl-3 text-zinc-300">{children}</blockquote>,
  hr: () => <hr className="border-white/10" />,
  table: ({ children }) => (
    <div className="overflow-x-auto rounded-xl border border-white/10">
      <table className="w-full text-left text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-white/5 text-xs uppercase tracking-wide text-zinc-400">{children}</thead>,
  th: ({ children }) => <th className="px-3 py-2 font-medium">{children}</th>,
  td: ({ children }) => <td className="border-t border-white/5 px-3 py-2 tabular-nums">{children}</td>,
};

export const Markdown = memo(function Markdown({ text }: { text: string }) {
  return (
    <div className="space-y-3 text-[0.95rem] text-zinc-200">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components} skipHtml>
        {text}
      </ReactMarkdown>
    </div>
  );
});
