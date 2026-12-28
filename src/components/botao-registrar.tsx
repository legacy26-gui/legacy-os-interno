"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { registrosDaPessoa, type QuemNavega } from "@/lib/navegacao";

// "+ Registrar": um lugar só pra anotar qualquer coisa, em vez de lembrar em que tela mora cada formulário.
export function BotaoRegistrar(quem: QuemNavega) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const registros = registrosDaPessoa(quem);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  if (registros.length === 0) return null;

  return (
    <div ref={caixa} className="relative">
      <button
        type="button"
        onClick={() => setAberto(!aberto)}
        aria-expanded={aberto}
        aria-label="Registrar"
        className="h-11 px-3 sm:px-4 rounded-xl bg-accent text-accent-foreground text-sm font-bold inline-flex items-center gap-2 hover:brightness-105 transition"
      >
        <Plus size={18} /> <span className="hidden sm:inline">Registrar</span>
      </button>
      {aberto && (
        <div className="absolute right-0 top-[calc(100%+6px)] z-50 w-56 p-1.5 rounded-xl border border-border bg-surface shadow-lg flex flex-col">
          {registros.map(({ href, rotulo, icone: Icone }) => (
            <Link key={rotulo} href={href} onClick={() => setAberto(false)} className="min-h-11 px-3 rounded-lg flex items-center gap-3 text-sm font-medium hover:bg-surface-muted">
              <Icone size={17} className="text-accent-texto" /> {rotulo}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
