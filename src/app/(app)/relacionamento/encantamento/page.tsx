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
    add(c.startDate, "Aniversário com a Legacy", "🤝", true);
    for (const o of outrasDe(c)) add(new Date(`${o.data}T12:00:00Z`), o.rotulo, "⭐", false);
  }
  datas.sort((a, b) => a.dias - b.dias);
  const semData = cs.filter((c) => !c.donoAniversario).length;
  // ── Premiações e marcos: tudo das vendas registradas (Marcar Venda). ──
  const vendas = await prisma.clientSale.findMany({ where: { clientId: { in: cs.map((c) => c.id) } }, select: { clientId: true, soldAt: true } });
  const nomeDe = new Map(cs.map((c) => [c.id, c.companyName]));
  const mesDe = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  const mesAtual = mesDe(hoje);
  const mesPassado = mesDe(new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - 1, 1)));
  const porLoja = new Map<string, { total: number; porMes: Map<string, number> }>();
  for (const v of vendas) {
    const l = porLoja.get(v.clientId) ?? { total: 0, porMes: new Map() };
    l.total++;
    const m = mesDe(v.soldAt);
    l.porMes.set(m, (l.porMes.get(m) ?? 0) + 1);
    porLoja.set(v.clientId, l);
  }
  const MARCOS = [10, 25, 50, 100, 150, 200, 300, 500, 1000];
  const nomeMes = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", timeZone: "UTC" });
  const premios: { clientId: string; emoji: string; titulo: string; sub: string; peso: number }[] = [];
  for (const [id, l] of porLoja) {
    const nome = nomeDe.get(id) ?? "";
    // Marco de vendas com a Legacy: o último atingido, se foi neste mês ou no passado (hora de comemorar).
    const recentes = (l.porMes.get(mesAtual) ?? 0) + (l.porMes.get(mesPassado) ?? 0);
    const marco = [...MARCOS].reverse().find((m) => l.total >= m && l.total - recentes < m);
    if (marco) premios.push({ clientId: id, emoji: "🏆", titulo: `${nome} passou de ${marco} vendas com a Legacy`, sub: `${l.total} vendas registradas no total`, peso: marco });
    // Recorde: o mês passado foi o melhor mês da loja (com pelo menos 3 vendas).
    const passado = l.porMes.get(mesPassado) ?? 0;
    const antes = Math.max(0, ...[...l.porMes.entries()].filter(([m]) => m < mesPassado).map(([, n]) => n));
    if (passado >= 3 && passado > antes) premios.push({ clientId: id, emoji: "🚀", titulo: `${nome}: recorde de vendas em ${nomeMes(mesPassado)}`, sub: `${passado} vendas (o melhor antes era ${antes})`, peso: 50 + passado });
  }
  premios.sort((a, b) => b.peso - a.peso);
  const ranking = [...porLoja.entries()].map(([id, l]) => ({ id, nome: nomeDe.get(id) ?? "", n: l.porMes.get(mesPassado) ?? 0 })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 3);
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
      <section className="rounded-3xl border border-border bg-gradient-to-br from-amber-500/10 to-transparent bg-surface p-4 sm:p-5 flex flex-col gap-3">
        <h3 className="font-bold">🏆 Premiações e marcos <span className="text-xs font-normal text-foreground-muted">(das vendas registradas)</span></h3>
        {ranking.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-foreground-muted mb-1.5">Pódio de {nomeMes(mesPassado)} — premiar os 3 que mais venderam</p>
            <div className="grid grid-cols-3 gap-2">
              {ranking.map((r, i) => (
                <Link key={r.id} href={`/relacionamento/clientes/${r.id}`} className="rounded-2xl border border-border bg-surface p-3 text-center hover:shadow-md">
                  <p className="text-2xl">{["🥇", "🥈", "🥉"][i]}</p><p className="font-semibold text-sm truncate">{r.nome}</p><p className="text-xs text-foreground-muted">{r.n} vendas</p>
                </Link>
              ))}
            </div>
          </div>
        )}
        {premios.length === 0 && ranking.length === 0 && <p className="text-sm text-foreground-muted">Ainda sem vendas registradas pra gerar marcos.</p>}
        <div className="grid md:grid-cols-2 gap-2">
          {premios.slice(0, 12).map((p, i) => (
            <Link key={i} href={`/relacionamento/clientes/${p.clientId}`} className="rounded-2xl border border-border bg-surface p-3 flex items-center gap-3 hover:shadow-md">
              <span className="text-2xl">{p.emoji}</span>
              <div className="min-w-0"><p className="font-semibold text-sm">{p.titulo}</p><p className="text-xs text-foreground-muted">{p.sub}</p></div>
            </Link>
          ))}
        </div>
        <p className="text-xs text-foreground-muted">💡 Ideias: placa/troféu nos marcos de 50 e 100 vendas, post de parabéns no Instagram da loja, mimo no aniversário com a Legacy, café da manhã pro pódio do mês.</p>
      </section>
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
