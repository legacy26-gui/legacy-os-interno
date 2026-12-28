"use client";

import { useOptimistic, useState, useTransition } from "react";
import { CalendarDays, Check, ChevronRight, Clock, Pencil, Scissors, Undo2, Video, type LucideIcon } from "lucide-react";
import { moverGravacao } from "@/lib/actions/gravacoes";
import { ETAPAS_DA_GRAVACAO, ROTULO_DA_ETAPA, etapaDaGravacao, type EtapaDaGravacao } from "@/lib/gravacoes";
import type { LojaOpcao } from "./gravacao-form";
import { FormularioDeEdicao, type GravacaoNaTela } from "./gravacao-linha";

// O quadro das gravações: marcada → em edição → entregue.
//
// No computador dá pra arrastar. No celular, onde arrastar briga com a rolagem, o botão do cartão faz a mesma coisa — e é por
// isso que ele existe também no computador: a ação principal não pode depender de descobrir que o cartão arrasta.

const TIPO_ARRASTADO = "x-gravacao";

const ICONE: Record<EtapaDaGravacao, LucideIcon> = { marcada: CalendarDays, edicao: Scissors, entregue: Check };
const VAZIO: Record<EtapaDaGravacao, string> = {
  marcada: "Nenhuma gravação marcada.",
  edicao: "Nada em edição.",
  entregue: "Nenhuma entrega nos últimos 7 dias.",
};

export function QuadroDeGravacoes({ gravacoes, lojas, podeEscolherLoja }: { gravacoes: GravacaoNaTela[]; lojas: LojaOpcao[]; podeEscolherLoja: boolean }) {
  // Muda na tela na hora; se o servidor recusar, a lista volta sozinha pro que está gravado.
  const [naTela, mudarNaTela] = useOptimistic(gravacoes, (lista, m: { id: string; destino: EtapaDaGravacao }) =>
    lista.map((g) => (g.id === m.id ? { ...g, gravado: m.destino !== "marcada", entregue: m.destino === "entregue", atrasada: m.destino === "entregue" ? false : g.atrasada } : g)),
  );
  const [, comecar] = useTransition();
  const [sobre, setSobre] = useState<EtapaDaGravacao | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  function mover(id: string, destino: EtapaDaGravacao) {
    const g = naTela.find((x) => x.id === id);
    if (!g || etapaDaGravacao(g) === destino) return;
    // Entregar manda WhatsApp pro gestor da loja, e mensagem enviada não volta. Um arrasto torto não pode mandar.
    if (destino === "entregue" && g.clientId && !window.confirm(`Entregar ${g.loja}?\n\nO gestor da loja recebe um aviso no WhatsApp.`)) return;
    setErro(null);
    comecar(async () => {
      mudarNaTela({ id, destino });
      const r = await moverGravacao(id, destino).catch(() => ({ ok: false }));
      if (!r.ok) setErro("Não consegui mover. Atualize a página e tente de novo.");
    });
  }

  return (
    <div className="flex flex-col gap-2">
      {erro && <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">{erro}</p>}
      <div className="grid md:grid-cols-3 gap-4 items-start">
        {ETAPAS_DA_GRAVACAO.map((etapa) => {
          const Icone = ICONE[etapa];
          const itens = naTela.filter((g) => etapaDaGravacao(g) === etapa);
          return (
            <section
              key={etapa}
              aria-label={ROTULO_DA_ETAPA[etapa]}
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes(TIPO_ARRASTADO)) return;
                e.preventDefault();
                setSobre(etapa);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSobre(null);
              }}
              onDrop={(e) => {
                setSobre(null);
                const id = e.dataTransfer.getData(TIPO_ARRASTADO);
                if (id) mover(id, etapa);
              }}
              // No celular as colunas ficam uma embaixo da outra: a vazia só empurraria o trabalho pra baixo.
              className={`${itens.length === 0 && naTela.length > 0 ? "hidden md:flex" : "flex"} rounded-2xl border bg-surface p-3 flex-col gap-2.5 transition-colors ${sobre === etapa ? "border-accent bg-accent/5" : "border-border"}`}
            >
              <header className="flex items-center gap-2.5 px-1.5 min-h-9">
                <Icone size={18} className="text-accent-texto" aria-hidden />
                <h2 className="flex-1 font-semibold">{ROTULO_DA_ETAPA[etapa]}</h2>
                <span className="text-sm text-foreground-muted tabular-nums">{itens.length}</span>
              </header>
              {itens.length === 0 ? (
                <p className="px-1.5 py-6 text-center text-sm text-foreground-muted">{VAZIO[etapa]}</p>
              ) : (
                itens.map((g) => <Cartao key={g.id} g={g} etapa={etapa} mover={mover} lojas={lojas} podeEscolherLoja={podeEscolherLoja} />)
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Cartao({ g, etapa, mover, lojas, podeEscolherLoja }: {
  g: GravacaoNaTela;
  etapa: EtapaDaGravacao;
  mover: (id: string, destino: EtapaDaGravacao) => void;
  lojas: LojaOpcao[];
  podeEscolherLoja: boolean;
}) {
  const [editando, setEditando] = useState(false);
  const [arrastando, setArrastando] = useState(false);

  if (editando) {
    return (
      <div className="rounded-xl bg-surface-muted px-3">
        <FormularioDeEdicao gravacao={g} lojas={lojas} podeEscolherLoja={podeEscolherLoja} fechar={() => setEditando(false)} />
      </div>
    );
  }

  return (
    <article
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(TIPO_ARRASTADO, g.id);
        e.dataTransfer.effectAllowed = "move";
        setArrastando(true);
      }}
      onDragEnd={() => setArrastando(false)}
      className={`rounded-xl bg-surface-muted p-3.5 flex flex-col gap-3 md:cursor-grab md:active:cursor-grabbing ${arrastando ? "opacity-40" : ""}`}
    >
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <p className="font-semibold leading-snug">{g.loja}</p>
          <p className="mt-1 text-[13px] text-foreground-muted flex items-center gap-1.5">
            <Video size={14} aria-hidden /> {g.quantidade} {g.quantidade === 1 ? "vídeo" : "vídeos"} · {g.dataLabel} {g.horaLabel}
          </p>
          {etapa !== "entregue" && (
            <p className={`mt-1 text-[13px] flex items-center gap-1.5 ${g.atrasada ? "font-semibold text-red-700 dark:text-red-400" : "text-foreground-muted"}`}>
              <Clock size={14} aria-hidden /> {g.atrasada ? `Atrasada, era para ${g.entregaLabel}` : `Entregar até ${g.entregaLabel}`}
            </p>
          )}
          {g.observacao && <p className="mt-1.5 text-[13px] text-foreground-muted">{g.observacao}</p>}
        </div>
        <button type="button" onClick={() => setEditando(true)} aria-label={`Corrigir ou apagar ${g.loja}`} className="shrink-0 -mr-1.5 -mt-1.5 w-11 h-11 rounded-lg flex items-center justify-center text-foreground-muted hover:bg-surface">
          <Pencil size={15} />
        </button>
      </div>

      <div className="flex items-center gap-2">
        {etapa === "marcada" && <BotaoDeAvancar onClick={() => mover(g.id, "edicao")}>Já gravei</BotaoDeAvancar>}
        {etapa === "edicao" && <BotaoDeAvancar destaque onClick={() => mover(g.id, "entregue")}>Entreguei</BotaoDeAvancar>}
        {etapa !== "marcada" && (
          <button
            type="button"
            onClick={() => mover(g.id, etapa === "entregue" ? "edicao" : "marcada")}
            className="min-h-11 md:min-h-9 px-3 rounded-lg inline-flex items-center gap-1.5 text-[13px] font-medium text-foreground-muted hover:bg-surface"
          >
            <Undo2 size={14} aria-hidden /> Voltar
          </button>
        )}
      </div>
    </article>
  );
}

function BotaoDeAvancar({ children, onClick, destaque = false }: { children: React.ReactNode; onClick: () => void; destaque?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex-1 min-h-11 md:min-h-9 px-3 rounded-lg inline-flex items-center justify-center gap-1 text-sm font-semibold ${
        destaque ? "bg-accent text-accent-foreground hover:brightness-105" : "border border-border bg-surface hover:bg-background"
      }`}
    >
      {children} <ChevronRight size={15} aria-hidden />
    </button>
  );
}
