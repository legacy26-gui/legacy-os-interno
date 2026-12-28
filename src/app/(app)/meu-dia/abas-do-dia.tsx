"use client";

import { useState } from "react";

// As abas do Meu Dia: uma coisa por vez (lojas, tarefas, relatórios, robô, saúde), com o contador do que falta em cada uma.
// O conteúdo vem pronto do servidor; aqui só se escolhe qual aparece. A aba fica no endereço (#tarefas…) pra voltar nela.

export interface AbaDoDia {
  chave: string;
  rotulo: string;
  emoji: string;
  /** O que falta (some quando 0). */
  pendente?: number;
  /** Vermelho em vez de roxo. */
  urgente?: boolean;
  /** Frase curta embaixo do número, no resumo. */
  resumo: string;
  conteudo: React.ReactNode;
}

export function AbasDoDia({ abas, inicial }: { abas: AbaDoDia[]; inicial: string }) {
  // A aba do endereço (#tarefas…) vale na hora de abrir: voltar pra tela cai na mesma aba.
  const [ativa, setAtiva] = useState(() => {
    if (typeof window === "undefined") return inicial;
    const h = window.location.hash.replace("#", "");
    return abas.some((a) => a.chave === h) ? h : inicial;
  });
  const escolher = (c: string) => {
    setAtiva(c);
    history.replaceState(null, "", `#${c}`);
  };
  const atual = abas.find((a) => a.chave === ativa) ?? abas[0];
  return (
    <div className="flex flex-col gap-4">
      {/* O resumo é também o menu: cada cartão abre a sua aba. */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {abas.map((a) => {
          const sel = a.chave === atual.chave;
          const tem = (a.pendente ?? 0) > 0;
          return (
            <button
              key={a.chave}
              type="button"
              onClick={() => escolher(a.chave)}
              aria-pressed={sel}
              className={`text-left rounded-2xl border px-4 py-3 transition-all ${
                sel ? "border-accent ring-2 ring-accent/30 bg-accent/5 shadow-sm" : "border-border bg-surface hover:border-accent/50"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold flex items-center gap-1.5">
                  <span aria-hidden>{a.emoji}</span> {a.rotulo}
                </span>
                {tem && (
                  <span className={`min-w-6 h-6 px-1.5 rounded-full text-xs font-bold flex items-center justify-center ${a.urgente ? "bg-red-500 text-white" : "bg-accent text-accent-foreground"}`}>
                    {a.pendente}
                  </span>
                )}
                {!tem && <span className="text-emerald-500 text-sm font-bold">✓</span>}
              </div>
              <p className={`text-xs mt-1 ${a.urgente && tem ? "text-red-500" : "text-foreground-muted"}`}>{a.resumo}</p>
            </button>
          );
        })}
      </div>
      <div key={atual.chave} className="flex flex-col gap-4 animate-[fadeIn_.15s_ease-out]">
        {atual.conteudo}
      </div>
    </div>
  );
}
