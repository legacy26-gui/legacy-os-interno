"use client";

import { useRouter } from "next/navigation";
import { PassoLoja, type Config } from "../anuncio-novo/assistente";

/** Primeira vez da loja: conta, página e WhatsApp — dentro da própria tela de subir. Salvou, a tela recarrega já nos 3 passos. */
export function ConfigurarLoja(p: { clientId: string; loja: string; contas: { id: string; nome: string }[]; config: Config | null; raioPadrao: number }) {
  const router = useRouter();
  return <PassoLoja {...p} salvo={() => router.refresh()} />;
}
