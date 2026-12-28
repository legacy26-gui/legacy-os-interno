"use client";

import { useState, useTransition } from "react";
import { Check, Loader2, PauseCircle } from "lucide-react";
import { deixarParaDepois } from "@/lib/actions/ia";
import { mudarStatusDoAnuncio } from "@/lib/actions/meta-ads";

/** Pausa na Meta. Usa a mesma ação da chave do Meta Ads: mesma trava de carteira, mesmo registro, mesmo jeito de religar. */
export function PausarAnuncios({ clientId, loja, anuncios }: { clientId: string; loja: string; anuncios: { adId: string; nome: string }[] }) {
  const [pausando, comecar] = useTransition();
  const [pausados, setPausados] = useState<string[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const varios = anuncios.length > 1;

  function pausar() {
    if (!window.confirm(`Pausar ${varios ? `${anuncios.length} anúncios` : `"${anuncios[0].nome}"`} da ${loja} na Meta?\n\nPara de gastar na hora. Dá para religar depois.`)) return;
    comecar(async () => {
      setErro(null);
      const feitos = [...pausados];
      let falha: string | null = null;
      // Um de cada vez, e tentando de novo só os que faltaram: se o segundo falhar, o primeiro já está parado e registrado.
      for (const a of anuncios.filter((x) => !feitos.includes(x.adId))) {
        const r = await mudarStatusDoAnuncio(clientId, "anuncio", a.adId, false).catch(() => ({ erro: "Não consegui falar com o sistema. Tente de novo." }));
        if (r?.erro) falha = r.erro;
        else feitos.push(a.adId);
      }
      setPausados(feitos);
      setErro(falha);
    });
  }

  if (pausados.length === anuncios.length) {
    return <p role="status" className="min-h-11 inline-flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-400"><Check size={18} aria-hidden /> Pausado</p>;
  }
  return (
    <div className="flex flex-col gap-1.5">
      <button type="button" disabled={pausando} onClick={pausar} className="min-h-11 px-5 rounded-xl inline-flex items-center justify-center gap-2 font-semibold bg-accent text-accent-foreground hover:brightness-105 disabled:opacity-60">
        {pausando ? <Loader2 size={17} className="animate-spin" aria-hidden /> : <PauseCircle size={17} aria-hidden />}
        {pausando ? "Pausando" : varios ? `Pausar os ${anuncios.length}` : "Pausar"}
      </button>
      {erro && <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">{erro}</p>}
    </div>
  );
}

export function AgoraNao({ chave }: { chave: string }) {
  const [salvando, comecar] = useTransition();
  return (
    <button
      type="button"
      disabled={salvando}
      title="Sai da tela por 7 dias e volta se continuar igual"
      onClick={() => comecar(async () => { await deixarParaDepois(chave); })}
      className="min-h-11 px-4 rounded-xl font-semibold text-foreground-muted border border-border hover:bg-surface-muted disabled:opacity-60"
    >
      Agora não
    </button>
  );
}
