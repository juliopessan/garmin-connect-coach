"use client";
import { MotionConfig } from "motion/react";

// Respeita "reduzir movimento" do sistema operacional em todas as animações.
export function Providers({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
