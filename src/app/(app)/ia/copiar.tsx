"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** Quem manda no grupo é a gestora: ela copia, ajusta do jeito dela e envia do próprio WhatsApp. */
export function CopiarMensagem({ texto }: { texto: string }) {
  const [estado, setEstado] = useState<"parado" | "copiado" | "falhou">("parado");
  async function copiar() {
    const ok = await navigator.clipboard.writeText(texto).then(() => true, () => false);
    setEstado(ok ? "copiado" : "falhou");
    if (ok) setTimeout(() => setEstado("parado"), 2500);
  }
  return (
    <div>
      <button type="button" onClick={copiar} className="min-h-11 px-5 rounded-xl inline-flex items-center gap-2 font-semibold bg-accent text-accent-foreground hover:brightness-105">
        {estado === "copiado" ? <Check size={17} aria-hidden /> : <Copy size={17} aria-hidden />} {estado === "copiado" ? "Copiada" : "Copiar mensagem"}
      </button>
      {estado === "falhou" && <p role="alert" className="mt-1.5 text-sm font-medium text-red-700 dark:text-red-400">Não consegui copiar. Selecione o texto e copie.</p>}
    </div>
  );
}
