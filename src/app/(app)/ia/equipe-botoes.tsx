"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { aprovarRecado, recusarRecado } from "@/lib/actions/equipe-ia";

const campo = "w-full rounded-xl border border-border bg-background px-4 py-3 text-base";
const principal = "min-h-11 px-5 rounded-xl font-semibold bg-accent text-accent-foreground hover:brightness-105 disabled:opacity-60";
const secundario = "min-h-11 px-4 rounded-xl font-semibold border border-border hover:bg-surface-muted disabled:opacity-60";

export function FalarComEquipe({ equipe }: { equipe: { id: string; nome: string; cargo: string }[] }) {
  const router = useRouter();
  const [com, setCom] = useState("todos");
  const [texto, setTexto] = useState("");
  const [pensando, setPensando] = useState(false);
  const [resposta, setResposta] = useState<{ de: string; texto: string } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const reuniao = com === "todos";

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!texto.trim() || pensando) return;
    setPensando(true);
    setErro(null);
    const r = await fetch("/api/equipe-ia/falar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ com, texto }) })
      .then((x) => x.json() as Promise<{ resposta?: string; erro?: string }>)
      .catch(() => ({ resposta: undefined, erro: "Não consegui falar com o sistema. Tente de novo." }));
    setPensando(false);
    if (!r.resposta) return setErro(r.erro ?? "Tente de novo.");
    setResposta({ de: reuniao ? "Resumo da reunião" : (equipe.find((a) => a.id === com)?.nome ?? ""), texto: r.resposta });
    setTexto("");
    if (reuniao) router.refresh();
  }

  return (
    <form onSubmit={enviar} className="rounded-2xl border border-border bg-surface p-5 flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Falar com a equipe</h2>
      <select value={com} onChange={(e) => setCom(e.target.value)} aria-label="Com quem" className={campo}>
        <option value="todos">Reunião com todos</option>
        {equipe.map((a) => <option key={a.id} value={a.id}>{a.nome}, {a.cargo}</option>)}
      </select>
      <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} maxLength={3000} aria-label="Mensagem" placeholder={reuniao ? "O que vocês precisam resolver?" : "Escreva sua mensagem"} className={campo} />
      <button disabled={pensando || !texto.trim()} className={`${principal} self-start`}>{pensando ? (reuniao ? "Em reunião, cerca de um minuto" : "Pensando") : reuniao ? "Começar reunião" : "Enviar"}</button>
      {erro && <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">{erro}</p>}
      {resposta && <div role="status" className="rounded-xl bg-surface-muted p-4"><p className="font-semibold">{resposta.de}</p><p className="mt-1 whitespace-pre-wrap">{resposta.texto}</p></div>}
    </form>
  );
}

export function Decidir({ numero }: { numero: number }) {
  const [salvando, comecar] = useTransition();
  const [recusando, setRecusando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const agir = (f: () => Promise<{ ok: boolean; texto: string }>) =>
    comecar(async () => {
      const r = await f().catch(() => ({ ok: false, texto: "Não consegui salvar. Tente de novo." }));
      if (!r.ok) setAviso(r.texto);
    });

  return (
    <div className="mt-4 flex flex-col gap-2">
      {recusando ? (
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} aria-label="Motivo" placeholder="Por que não? Eles aprendem com isso" className={campo} />
          <button type="button" disabled={salvando} onClick={() => agir(() => recusarRecado(numero, motivo))} className={principal}>Recusar</button>
          <button type="button" onClick={() => setRecusando(false)} className={secundario}>Voltar</button>
        </div>
      ) : (
        <div className="flex gap-2.5">
          <button type="button" disabled={salvando} onClick={() => agir(() => aprovarRecado(numero))} className={principal}>Aprovar</button>
          <button type="button" disabled={salvando} onClick={() => setRecusando(true)} className={secundario}>Recusar</button>
        </div>
      )}
      {aviso && <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">{aviso}</p>}
    </div>
  );
}
