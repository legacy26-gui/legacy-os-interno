import type { ClienteRel } from "@/lib/relacionamento/dados";

const FAIXA = {
  otima: { rotulo: "Ótima", cor: "text-emerald-500", anel: "stroke-emerald-500" },
  boa: { rotulo: "Boa", cor: "text-lime-600", anel: "stroke-lime-500" },
  atencao: { rotulo: "Atenção", cor: "text-amber-500", anel: "stroke-amber-500" },
  critica: { rotulo: "Crítica", cor: "text-red-500", anel: "stroke-red-500" },
} as const;

export function Anel({ nota, faixa, tam = 52 }: { nota: number; faixa: ClienteRel["saude"]["faixa"]; tam?: number }) {
  const r = 22, c = 2 * Math.PI * r;
  return (
    <svg width={tam} height={tam} viewBox="0 0 52 52" className="shrink-0" aria-label={`saúde ${nota}`}>
      <circle cx="26" cy="26" r={r} className="stroke-border" strokeWidth="5" fill="none" />
      <circle cx="26" cy="26" r={r} className={FAIXA[faixa].anel} strokeWidth="5" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - nota / 100)} transform="rotate(-90 26 26)" />
      <text x="26" y="30" textAnchor="middle" className="fill-current text-[13px] font-bold">{nota}</text>
    </svg>
  );
}

