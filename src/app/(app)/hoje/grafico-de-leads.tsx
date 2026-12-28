import type { LeadsDoDia } from "@/lib/hoje/numeros";

// O gráfico de leads por dia. SVG desenhado no servidor: são 14 pontos, não vale mandar uma biblioteca pro
// celular de ninguém por isso.

const LARGURA = 600;
const ALTURA = 150;
const FOLGA = 6;

const ddmm = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "UTC" });

export function GraficoDeLeads({ dias }: { dias: LeadsDoDia[] }) {
  const maior = Math.max(1, ...dias.map((d) => d.leads));
  const pontos = dias.map((d, i) => {
    const x = (i * LARGURA) / Math.max(1, dias.length - 1);
    const y = ALTURA - FOLGA - (d.leads / maior) * (ALTURA - 2 * FOLGA);
    return `${x.toFixed(1)} ${y.toFixed(1)}`;
  });
  const linha = `M${pontos.join("L")}`;
  const total = dias.reduce((t, d) => t + d.leads, 0);

  return (
    <section className="rounded-2xl border border-border bg-surface p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold">Leads por dia</h2>
        <span className="text-sm text-foreground-muted">{total} em {dias.length} dias</span>
      </div>
      <svg
        viewBox={`0 0 ${LARGURA} ${ALTURA}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`Leads por dia, de ${ddmm(dias[0].dia)} a ${ddmm(dias[dias.length - 1].dia)}. Maior dia: ${maior}.`}
        className="block w-full h-32 mt-4 text-[#d9a900] dark:text-accent"
      >
        <path d={`${linha}L${LARGURA} ${ALTURA}L0 ${ALTURA}Z`} fill="currentColor" fillOpacity={0.12} />
        <path d={linha} fill="none" stroke="currentColor" strokeWidth={2.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </svg>
      <div className="flex justify-between mt-2 text-xs text-foreground-muted">
        <span>{ddmm(dias[0].dia)}</span>
        <span>maior dia: {maior}</span>
        <span>{ddmm(dias[dias.length - 1].dia)}</span>
      </div>
    </section>
  );
}
