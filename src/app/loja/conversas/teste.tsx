"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { criarConversaDeTeste } from "@/lib/actions/loja";

export function BotaoConversaDeTeste() {
  const router = useRouter();
  const [pend, start] = useTransition();
  return (
    <button disabled={pend} onClick={() => start(async () => { const r = await criarConversaDeTeste(); router.push(`/loja/conversas/${r.id}`); })} className="text-xs border border-[#282C32] text-[#9298A1] hover:text-white rounded-lg px-3 py-1.5 disabled:opacity-50">
      {pend ? "Abrindo…" : "Conversa de teste"}
    </button>
  );
}
