"use client";
import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

const subscribe = () => () => {};

/**
 * Renderiza no <body>. Necessário para janelas modais: um ancestral com backdrop-filter
 * (o efeito "vidro") prende elementos position:fixed dentro dele em vez de cobrir a tela.
 */
export function Portal({ children }: { children: React.ReactNode }) {
  // true só no navegador (no servidor não existe document.body).
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  return mounted ? createPortal(children, document.body) : null;
}
