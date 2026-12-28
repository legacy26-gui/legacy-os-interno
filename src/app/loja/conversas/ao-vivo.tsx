"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** A lista anda sozinha, como no WhatsApp: busca de novo a cada 10 s, só com a tela aberta e ninguém escrevendo na busca. */
export function AoVivo() {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState !== "visible" || (document.activeElement as HTMLInputElement | null)?.name === "q") return;
      router.refresh();
    }, 10_000);
    return () => clearInterval(t);
  }, [router]);
  return null;
}
