import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { CARTEIRA } from "@/lib/carteira";
import { CadastroDeDatas } from "./cadastro";

type Data = { clientId: string; loja: string; tipo: string; emoji: string; dia: Date; anos: number | null; dias: number };
const hojeUTC = () => { const n = new Date(Date.now() - 3 * 3_600_000); return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate())); };

function proxima(d: Date, hoje: Date) {
  let alvo = new Date(Date.UTC(hoje.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  if (alvo < hoje) alvo = new Date(Date.UTC(hoje.getUTCFullYear() + 1, d.getUTCMonth(), d.getUTCDate()));
  return { alvo, anos: alvo.getUTCFullYear() - d.getUTCFullYear(), dias: Math.round((alvo.getTime() - hoje.getTime()) / 86_400_000) };
}

// Calendário de encantamento: aniversário do dono, da loja e de parceria com a Legacy — com antecedência pra preparar o mimo.
export default async function Encantamento() {
  const hoje = hojeUTC();
  const cs = await prisma.client.findMany({ where: CARTEIRA, select: { id: true, companyName: true, donoNome: true, donoAniversario: true, lojaAniversario: true, startDate: true, datasEspeciais: true }, orderBy: { companyName: "asc" } });
  const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");
  const outrasDe = (c: (typeof cs)[number]) => (Array.isArray(c.datasEspeciais) ? (c.datasEspeciais as { rotulo: string; data: string }[]) : []);
  const datas: Data[] = [];
  for (const c of cs) {
    const add = (d: Date | null, tipo: string, emoji: string, contaAnos: boolean) => { if (!d) return; const p = proxima(d, hoje); datas.push({ clientId: c.id, loja: c.companyName, tipo, emoji, dia: p.alvo, anos: contaAnos && p.anos > 0 ? p.anos : null, dias: p.dias }); };
    add(c.donoAniversario, c.donoNome?.trim() ? `Aniversário de ${c.donoNome.trim()}` : "Aniversário do dono", "🎂", false);
    add(c.lojaAniversario, "Aniversário da loja", "🏪", true);
    add(c.startDate, "Parceria com a Legacy", "🤝", true);
    for (const o of outrasDe(c)) add(new Date(`${o.data}T12:00:00Z`), o.rotulo, "⭐", false);
  }
  datas.sort((a, b) => a.dias - b.dias);
  const semData = cs.filter((c) => !c.donoAniversario).length;
  const lojas = cs.map((c) => ({ id: c.id, nome: c.companyName, donoNome: c.donoNome ?? "", donoAniversario: iso(c.donoAniversario), lojaAniversario: iso(c.lojaAniversario), outras: outrasDe(c) }));
  const grupos = [
    { r: "Esta semana", l: datas.filter((d) => d.dias <= 7) },
    { r: "Próximos 30 dias", l: datas.filter((d) => d.dias > 7 && d.dias <= 30) },
    { r: "Próximos 90 dias", l: datas.filter((d) => d.dias > 30 && d.dias <= 90) },
  ];
  return (
    <div className="flex flex-col gap-5">
      <div><h2 className="text-xl font-bold">🎂 Calendário de encantamento</h2>
        <p className="text-sm text-foreground-muted">Datas pra surpreender o cliente{semData > 0 ? ` — ${semData} loja(s) ainda sem aniversário do dono` : ""}.</p></div>
      <CadastroDeDatas lojas={lojas} />
      {grupos.map((g) => (
        <section key={g.r} className="flex flex-col gap-2">
          <h3 className="font-bold">{g.r} <span className="font-normal text-foreground-muted">· {g.l.length}</span></h3>
          {g.l.length === 0 ? <p className="text-sm text-foreground-muted">Nada.</p> : (
            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-2">
              {g.l.map((d, i) => (
                <Link key={i} href={`/relacionamento/clientes/${d.clientId}`} className={`rounded-2xl border bg-surface p-3 flex items-center gap-3 hover:shadow-md ${d.dias === 0 ? "border-fuchsia-500 bg-fuchsia-500/10" : "border-border"}`}>
                  <span className="text-2xl">{d.emoji}</span>
                  <div className="min-w-0 flex-1"><p className="font-semibold truncate">{d.loja}</p><p className="text-xs text-foreground-muted truncate">{d.tipo}{d.anos ? ` · ${d.anos} ano(s)` : ""}</p></div>
                  <div className="text-right shrink-0"><p className="text-sm font-bold">{d.dia.toLocaleDateString("pt-BR", { timeZone: "UTC", day: "2-digit", month: "2-digit" })}</p><p className="text-xs text-foreground-muted">{d.dias === 0 ? "HOJE 🎉" : `em ${d.dias}d`}</p></div>
                </Link>
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
