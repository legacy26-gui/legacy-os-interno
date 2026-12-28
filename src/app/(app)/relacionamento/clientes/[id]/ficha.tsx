import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { diaDaCasa } from "@/lib/dia-da-casa";
import { carteiraDoRelacionamento } from "@/lib/relacionamento/dados";
import { TIPOS, TIPOS_DA_AGENDA } from "@/lib/relacionamento/tipos";
import { Cartao, NovoRegistro } from "../../componentes";
import { opcoes, registrosNaTela } from "../../servidor";
import { Anel } from "../../anel";
import { FormDono } from "./dono";
import { AcessosDaLoja } from "./acessos";
import { WhatsappDaLoja } from "./whatsapp-loja";

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");
const br = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "UTC" });
const haDias = (n: number) => new Date(Date.now() - n * 86_400_000);
const reais = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

// Ficha 360° da loja: tudo do relacionamento num lugar só. `dentroDaLoja`: é a aba da página da loja, que já tem o nome no topo.
export async function FichaDoRelacionamento({ id, dentroDaLoja = false }: { id: string; dentroDaLoja?: boolean }) {
  const c = await prisma.client.findUnique({ where: { id }, include: { manager: { select: { name: true } } } });
  if (!c) notFound();
  const noventa = haDias(90);
  const [carteira, op, registros, visitas, historico, vendas] = await Promise.all([
    carteiraDoRelacionamento(),
    opcoes(),
    registrosNaTela({ clientId: id }, [{ criadoEm: "desc" }], 200),
    prisma.visitaDaLoja.findMany({ where: { clientId: id }, orderBy: { dia: "desc" }, take: 20, include: { quem: { select: { name: true } } } }),
    prisma.clientHistory.findMany({ where: { clientId: id }, orderBy: { createdAt: "desc" }, take: 20, include: { author: { select: { name: true } } } }),
    prisma.clientSale.findMany({ where: { clientId: id, soldAt: { gte: noventa } }, select: { value: true, adSpend: true, soldAt: true } }),
  ]);
  const zap = await prisma.lojaWhatsapp.findUnique({ where: { clientId: id }, select: { segredo: true, numero: true } });
  const acessos = await prisma.lojista.findMany({ where: { clientId: id }, orderBy: [{ papel: "asc" }, { criadoEm: "asc" }], select: { id: true, nome: true, email: true, papel: true, ativo: true, ultimoAcessoEm: true } });
  const eu = carteira.find((x) => x.id === id);
  const abertos = (t: string) => registros.filter((r) => r.tipo === t && (r.status === "aberto" || r.status === "andamento"));
  const agenda = registros.filter((r) => (TIPOS_DA_AGENDA as string[]).includes(r.tipo) && r.status === "aberto").sort((a, b) => (a.quando ?? "9").localeCompare(b.quando ?? "9"));
  // A visita registrada pela rota existe nos dois lugares (agenda e histórico de visitas): aqui aparece uma vez só.
  const diasComRegistro = new Set(registros.filter((r) => r.tipo === "visita" && r.feitoEm).map((r) => diaDaCasa(new Date(r.feitoEm!))));
  const linha = [
    ...registros.filter((r) => r.status === "resolvido" || !(TIPOS_DA_AGENDA as string[]).includes(r.tipo)).map((r) => ({ d: new Date(r.feitoEm ?? r.criadoEm), emoji: TIPOS[r.tipo].emoji, txt: r.titulo, sub: r.descricao, quem: r.responsavel })),
    ...visitas.filter((v) => !diasComRegistro.has(iso(v.dia))).map((v) => ({ d: v.dia, emoji: "📍", txt: "Visita registrada", sub: v.nota, quem: v.quem?.name.split(" ")[0] ?? null })),
    ...historico.map((h) => ({ d: h.createdAt, emoji: "📝", txt: h.note, sub: null, quem: h.author?.name.split(" ")[0] ?? null })),
  ].sort((a, b) => b.d.getTime() - a.d.getTime()).slice(0, 30);
  const total = vendas.reduce((s, v) => s + Number(v.value), 0);
  const investido = vendas.reduce((s, v) => s + Number(v.adSpend), 0);
  const fixo = { id: c.id, nome: c.companyName };
  const bloco = "rounded-3xl border border-border bg-surface p-5 flex flex-col gap-3";

  return (
    <div className="flex flex-col gap-5">
      {!dentroDaLoja && <Link href="/relacionamento/clientes" className="text-sm text-accent-texto font-semibold">← Clientes</Link>}
      <section className={`${bloco} sm:flex-row sm:items-center`}>
        {eu && <Anel nota={eu.saude.nota} faixa={eu.saude.faixa} tam={84} />}
        <div className="flex-1 min-w-0">
          {dentroDaLoja ? <h2 className="text-xl font-bold">{eu ? `Nota ${eu.saude.nota}` : "Relacionamento"}</h2> : <h1 className="text-xl sm:text-2xl font-bold">{c.companyName}</h1>}
          <p className="text-sm text-foreground-muted">{[c.city, c.state].filter(Boolean).join("/") || "—"} · gestor {c.manager?.name ?? "—"} · {c.plan ?? "plano —"} · cliente desde {c.startDate ? br(c.startDate) : "—"}</p>
          {eu && eu.saude.motivos.length > 0 && <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">Por que essa nota: {eu.saude.motivos.join(" · ")}</p>}
        </div>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 w-full sm:w-auto">
          <NovoRegistro tipos={["visita", "ligacao", "reuniao", "retorno", "compromisso"]} clientes={op.clientes} pessoas={op.pessoas} clienteFixo={fixo} rotuloDoBotao="Agendar / registrar" grande />
          <NovoRegistro tipos={["intervencao"]} clientes={op.clientes} pessoas={op.pessoas} clienteFixo={fixo} rotuloDoBotao="Problema" />
          <NovoRegistro tipos={["oportunidade"]} clientes={op.clientes} pessoas={op.pessoas} clienteFixo={fixo} rotuloDoBotao="Oportunidade" />
          <NovoRegistro tipos={["acao"]} clientes={op.clientes} pessoas={op.pessoas} clienteFixo={fixo} rotuloDoBotao="Ação" />
        </div>
      </section>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          ["🛒", "Vendas (90 dias)", String(vendas.length)],
          ["💰", "Vendido (90 dias)", total ? reais(total) : "—"],
          ["📣", "Investido em anúncio", investido ? reais(investido) : "—"],
          ["😊", "Satisfação", eu?.satisfacao ? `${eu.satisfacao}/5` : "—"],
        ].map(([e, r, v]) => (
          <div key={r} className="rounded-2xl border border-border bg-surface p-4"><p className="text-xl">{e}</p><p className="text-2xl font-bold tabular-nums">{v}</p><p className="text-xs text-foreground-muted">{r}</p></div>
        ))}
      </div>

      <div className="grid lg:grid-cols-[1fr_1.2fr] gap-5 items-start">
        <div className="flex flex-col gap-5">
          <section className={bloco}>
            <h2 className="font-bold">👤 Loja e proprietário</h2>
            <p className="text-sm">Contato: <b>{c.contactName}</b>{c.whatsapp || c.phone ? ` · ${c.whatsapp ?? c.phone}` : ""}{c.email ? ` · ${c.email}` : ""}</p>
            <FormDono clientId={c.id} donoNome={c.donoNome ?? ""} donoAniversario={iso(c.donoAniversario)} lojaAniversario={iso(c.lojaAniversario)} />
          </section>
          <section className={bloco}>
            <h2 className="font-bold">🦅 App da loja (Falcão)</h2>
            <AcessosDaLoja clientId={c.id} nomeNoApp={c.nomeNoApp ?? ""} acessos={acessos.map((a) => ({ id: a.id, nome: a.nome, email: a.email, papel: a.papel, ativo: a.ativo, ultimoAcesso: a.ultimoAcessoEm ? br(a.ultimoAcessoEm) : null }))} />
            <WhatsappDaLoja clientId={c.id} ligado={zap ? `/api/loja/whatsapp/${zap.segredo}` : null} numero={zap?.numero ?? ""} />
          </section>
          <section className={bloco}>
            <h2 className="font-bold">📅 Próximos compromissos</h2>
            {agenda.length ? agenda.map((r) => <Cartao key={r.id} r={r} compacto />) : <p className="text-sm text-foreground-muted">Nada agendado.</p>}
          </section>
          <section className={bloco}>
            <h2 className="font-bold">🛠️ Problemas abertos</h2>
            {abertos("intervencao").length ? abertos("intervencao").map((r) => <Cartao key={r.id} r={r} />) : <p className="text-sm text-emerald-600 dark:text-emerald-400">Nenhum problema aberto. ✨</p>}
          </section>
          <section className={bloco}>
            <h2 className="font-bold">💎 Oportunidades</h2>
            {abertos("oportunidade").length ? abertos("oportunidade").map((r) => <Cartao key={r.id} r={r} />) : <p className="text-sm text-foreground-muted">Nenhuma em aberto.</p>}
          </section>
        </div>
        <section className={bloco}>
          <h2 className="font-bold">🕓 Histórico de relacionamento</h2>
          {linha.length === 0 && <p className="text-sm text-foreground-muted">Nada registrado ainda.</p>}
          <ol className="relative border-l border-border ml-2 flex flex-col gap-4">
            {linha.map((l, i) => (
              <li key={i} className="pl-5 relative">
                <span className="absolute -left-3 top-0 w-6 h-6 rounded-full bg-surface border border-border flex items-center justify-center text-xs">{l.emoji}</span>
                <p className="text-sm font-semibold">{l.txt}</p>
                {l.sub && l.sub !== l.txt && <p className="text-sm text-foreground-muted whitespace-pre-line">{l.sub}</p>}
                <p className="text-xs text-foreground-muted">{br(l.d)}{l.quem ? ` · ${l.quem}` : ""}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
