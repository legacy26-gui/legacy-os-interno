"use client";

import { useState, useTransition } from "react";
import { moverNoQuadro } from "@/lib/actions/relacionamento";

// Arrastar e soltar nos quadros (kanban) do Legacy Relationship. No computador: arrasta o cartão pra outra coluna. No celular
// (onde arrastar não funciona bem): o menu "Mover para…" no cartão.

export type Quadro = "onboarding" | "registro";

export function Coluna({ quadro, destino, className, children }: { quadro: Quadro; destino: string; className?: string; children: React.ReactNode }) {
  const [sobre, setSobre] = useState(false);
  const [pendente, comecar] = useTransition();
  return (
    <section
      className={`${className ?? ""} transition-all ${sobre ? "ring-2 ring-accent ring-offset-2 ring-offset-background" : ""} ${pendente ? "opacity-70" : ""}`}
      onDragOver={(e) => { if (e.dataTransfer.types.includes(`x-${quadro}`)) { e.preventDefault(); setSobre(true); } }}
      onDragLeave={() => setSobre(false)}
      onDrop={(e) => {
        setSobre(false);
        const id = e.dataTransfer.getData(`x-${quadro}`);
        if (id) comecar(async () => { await moverNoQuadro(quadro, id, destino); });
      }}
    >
      {children}
    </section>
  );
}

export function Arrastavel({ quadro, id, children, className }: { quadro: Quadro; id: string; children: React.ReactNode; className?: string }) {
  const [arrastando, setArrastando] = useState(false);
  return (
    <div
      draggable
      onDragStart={(e) => { e.dataTransfer.setData(`x-${quadro}`, id); e.dataTransfer.effectAllowed = "move"; setArrastando(true); }}
      onDragEnd={() => setArrastando(false)}
      className={`${className ?? ""} cursor-grab active:cursor-grabbing ${arrastando ? "opacity-40" : ""}`}
    >
      {children}
    </div>
  );
}

export function MoverPara({ quadro, id, atual, opcoes }: { quadro: Quadro; id: string; atual: string; opcoes: { v: string; rotulo: string }[] }) {
  const [pendente, comecar] = useTransition();
  return (
    <select
      aria-label="Mover para"
      disabled={pendente}
      value=""
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => { const v = e.target.value; if (v) comecar(async () => { await moverNoQuadro(quadro, id, v); }); }}
      className="text-xs rounded-lg border border-border bg-surface px-2 py-1.5 max-w-36"
    >
      <option value="">Mover para…</option>
      {opcoes.filter((o) => o.v !== atual).map((o) => <option key={o.v} value={o.v}>{o.rotulo}</option>)}
    </select>
  );
}
