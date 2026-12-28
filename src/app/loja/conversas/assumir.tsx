"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { assumirLead } from "@/lib/actions/loja";

export function AssumirAqui({ id }: { id: string }) {
  const router = useRouter();
  const [pend, start] = useTransition();
  return (
    <button disabled={pend} onClick={(e) => { e.preventDefault(); e.stopPropagation(); start(async () => { const r = await assumirLead(id); if (r.aviso) window.alert(r.aviso); router.refresh(); }); }} className="text-[11px] font-semibold bg-yellow-400 text-[#090B0D] rounded-lg px-2.5 py-1 shrink-0 disabled:opacity-50">
      {pend ? "…" : "Assumir"}
    </button>
  );
}
