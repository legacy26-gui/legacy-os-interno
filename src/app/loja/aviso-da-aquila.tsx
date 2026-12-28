"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { IconeDaAquila } from "./aquila-marca";
import { abrirCopiloto, useCopiloto } from "./copiloto";

/** Ela terminou de pensar e a pessoa está em outra tela: um aviso no canto leva pra resposta. */
export function AvisoDaAquila({ eu }: { eu: string }) {
  const { naoVista, msgs } = useCopiloto();
  const [fechadoEm, setFechadoEm] = useState(0);
  useEffect(() => { abrirCopiloto(eu); }, [eu]);
  if (!naoVista || fechadoEm === msgs.length) return null;
  const ultima = msgs[msgs.length - 1];
  return (
    <div role="status" className="fixed z-50 right-4 left-4 sm:left-auto sm:w-96 bottom-28 lg:bottom-6 rounded-2xl bg-yellow-400 text-[#090B0D] shadow-lg flex items-center">
      <Link href="/loja/aquila" className="flex-1 min-w-0 flex items-center gap-3 p-4">
        <IconeDaAquila size={28} />
        <span className="min-w-0"><b className="block">{ultima?.falhou ? "A Áquila não conseguiu responder" : "A Áquila respondeu"}</b><span className="block text-sm truncate">{ultima?.texto.replace(/\*/g, "")}</span></span>
      </Link>
      <button type="button" aria-label="Fechar aviso" onClick={() => setFechadoEm(msgs.length)} className="w-12 h-12 flex items-center justify-center"><X size={18} /></button>
    </div>
  );
}
