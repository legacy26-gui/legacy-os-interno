"use client";

import { useSyncExternalStore } from "react";

// A conversa com a Áquila mora AQUI, fora das telas: trocar de página não cancela a pergunta nem apaga a resposta. As telas só
// mostram o que está guardado, e o menu avisa quando ela termina. Fica no navegador (sessionStorage) até fechar a aba.

export type Msg = { de: "eu" | "falcao"; texto: string; falhou?: boolean };
interface Estado { dono: string; msgs: Msg[]; pensandoDesde: number | null; naoVista: boolean }

const VAZIO: Estado = { dono: "", msgs: [], pensandoDesde: null, naoVista: false };
const CHAVE = "aquila-conversa";
const LIMITE_MS = 85_000;

let estado: Estado = VAZIO;
let telaAberta = false;
const ouvintes = new Set<() => void>();

function mudar(novo: Partial<Estado>) {
  estado = { ...estado, ...novo };
  try { sessionStorage.setItem(CHAVE, JSON.stringify({ dono: estado.dono, msgs: estado.msgs.slice(-30) })); } catch {}
  ouvintes.forEach((f) => f());
}

/** Prepara a conversa DESTA pessoa. Outra pessoa no mesmo aparelho começa do zero. */
export function abrirCopiloto(dono: string) {
  if (estado.dono === dono) return;
  let msgs: Msg[] = [];
  try {
    const g = JSON.parse(sessionStorage.getItem(CHAVE) ?? "null") as { dono?: string; msgs?: Msg[] } | null;
    if (g?.dono === dono && Array.isArray(g.msgs)) msgs = g.msgs;
  } catch {}
  mudar({ ...VAZIO, dono, msgs });
}

/** A tela da conversa está aberta? É o que decide se a resposta precisa de aviso. */
export function verConversa(aberta: boolean) {
  telaAberta = aberta;
  if (aberta && estado.naoVista) mudar({ naoVista: false });
}

export const limparConversa = () => mudar({ msgs: [], naoVista: false });

export async function perguntar(texto: string) {
  const pergunta = texto.trim();
  if (!pergunta || estado.pensandoDesde) return;
  const dono = estado.dono;
  const historico = estado.msgs.filter((m) => !m.falhou).slice(-6);
  mudar({ msgs: [...estado.msgs, { de: "eu", texto: pergunta }], pensandoDesde: Date.now(), naoVista: false });

  let resposta: Msg;
  try {
    const r = await fetch("/api/loja/copiloto", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pergunta, historico }), signal: AbortSignal.timeout(LIMITE_MS) });
    const j = r.redirected ? { erro: "Sua sessão terminou. Entre de novo." } : ((await r.json()) as { resposta?: string; erro?: string });
    resposta = j.resposta ? { de: "falcao", texto: j.resposta } : { de: "falcao", texto: j.erro ?? "Não consegui responder agora. Tente de novo.", falhou: true };
  } catch (e) {
    resposta = { de: "falcao", falhou: true, texto: e instanceof DOMException && e.name === "TimeoutError" ? "Demorou demais e eu parei. Tente de novo ou pergunte uma coisa por vez." : "Sem internet. Tente de novo." };
  }
  if (estado.dono !== dono) return; // saiu e outra pessoa entrou: a resposta não é dela
  mudar({ msgs: [...estado.msgs, resposta], pensandoDesde: null, naoVista: !telaAberta });
}

const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
export const useCopiloto = () => useSyncExternalStore(assinar, () => estado, () => VAZIO);
