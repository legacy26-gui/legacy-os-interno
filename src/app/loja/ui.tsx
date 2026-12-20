// Legacy One — componentes do Design System "Legacy — A Evolução". Use estes no lugar de classes soltas:
// a aparência do app inteiro sai daqui + dos tokens em globals.css (.lo).
import type { LucideIcon } from "lucide-react";

/** Classes base (pra quem precisa compor). */
export const ds = {
  card: "rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800",
  superficie: "bg-zinc-50 dark:bg-[#111419]",
  campo: "w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#111419] text-base sm:text-sm placeholder:text-zinc-400 focus:outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400/20",
  botao: "inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium disabled:opacity-40",
  primario: "bg-yellow-400 text-[#090B0D] hover:bg-yellow-300",
  secundario: "border border-zinc-300 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600",
  fantasma: "text-zinc-500 hover:text-zinc-900 dark:hover:text-white",
  selo: "inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md",
  texto2: "text-zinc-500",
} as const;

export function Card({ children, className = "", as: Tag = "section" }: { children: React.ReactNode; className?: string; as?: "section" | "div" | "article" }) {
  return <Tag className={`${ds.card} p-5 ${className}`}>{children}</Tag>;
}

/** Título de bloco: rótulo institucional pequeno (Montserrat espaçado) + título em Inter. */
export function TituloDoBloco({ rotulo, titulo, acao, icone: Icone }: { rotulo?: string; titulo: string; acao?: React.ReactNode; icone?: LucideIcon }) {
  return (
    <div className="flex items-start gap-3 mb-3">
      {Icone && <Icone size={18} strokeWidth={1.6} className="text-yellow-400 mt-0.5 shrink-0" />}
      <div className="flex-1 min-w-0">
        {rotulo && <p className="lo-rotulo text-zinc-500 mb-1">{rotulo}</p>}
        <h2 className="text-[15px] font-medium tracking-tight">{titulo}</h2>
      </div>
      {acao}
    </div>
  );
}

export function Indicador({ rotulo, valor, detalhe, tom }: { rotulo: string; valor: React.ReactNode; detalhe?: React.ReactNode; tom?: "bom" | "ruim" | "destaque" }) {
  const cor = tom === "bom" ? "text-emerald-500" : tom === "ruim" ? "text-red-500" : tom === "destaque" ? "text-yellow-400" : "";
  return (
    <div className={`${ds.card} p-4`}>
      <p className="lo-rotulo text-zinc-500">{rotulo}</p>
      <p className={`text-2xl font-light tracking-tight mt-1.5 tabular-nums ${cor}`}>{valor}</p>
      {detalhe && <div className="text-[11px] text-zinc-500 mt-0.5">{detalhe}</div>}
    </div>
  );
}

/** Nota do lead (0–10) sem emoji: barrinha de temperatura. */
export function NotaDoLead({ nota, titulo }: { nota: number | null | undefined; titulo?: string | null }) {
  if (nota === null || nota === undefined) return null;
  const cor = nota >= 7 ? "bg-yellow-400" : nota >= 4 ? "bg-zinc-400" : "bg-sky-500/70";
  return (
    <span title={titulo ?? `Nota do lead: ${nota}/10`} className="inline-flex items-center gap-1 text-[11px] font-medium tabular-nums shrink-0">
      <span className="w-6 h-1 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden"><span className={`block h-full ${cor}`} style={{ width: `${nota * 10}%` }} /></span>
      {nota}
    </span>
  );
}
