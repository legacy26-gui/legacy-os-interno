import "server-only";

import { prisma } from "@/lib/prisma";
import { ehBrendon } from "@/lib/permissions";
import { diaDaCasaComoData } from "@/lib/dia-da-casa";
import { bloco, SEPARA_BLOCOS } from "@/lib/whatsapp/formato";
import { TIPOS, TIPOS_DA_AGENDA, type TipoRel } from "./tipos";
import { carteiraDoRelacionamento, prioridades } from "./dados";

// O bloco do Legacy Relationship na mensagem das 8h30 de quem cuida do relacionamento: agenda de hoje + prioridades.
export async function blocoDoRelacionamento(u: { email: string | null; role: string }, agora: Date = new Date()): Promise<string | null> {
  if (!ehBrendon(u.email)) return null;
  const hoje = diaDaCasaComoData(agora);
  const inicio = new Date(hoje.getTime() + 3 * 3600_000);
  const fim = new Date(inicio.getTime() + 86_400_000);
  const [agenda, problemas, carteira] = await Promise.all([
    prisma.relRegistro.findMany({ where: { tipo: { in: [...TIPOS_DA_AGENDA] }, status: "aberto", quando: { lt: fim } }, include: { client: { select: { companyName: true } } }, orderBy: { quando: "asc" }, take: 12 }),
    prisma.relRegistro.count({ where: { tipo: "intervencao", status: { in: ["aberto", "andamento"] } } }),
    carteiraDoRelacionamento(agora),
  ]);
  const hora = (d: Date) => d.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
  const blocos: string[] = [];
  blocos.push(
    bloco(
      "📅",
      "Agenda de hoje",
      agenda.length
        ? agenda.map((r) => {
            const atrasado = r.quando && r.quando < inicio;
            return `${TIPOS[r.tipo as TipoRel]?.emoji ?? "•"} ${atrasado ? "🔴 *atrasado*" : `*${r.quando ? hora(r.quando) : "--:--"}*`} · ${r.client?.companyName ?? r.titulo}`;
          })
        : ["Nada agendado. Bom dia pra ligar pra quem está sumido 😉"],
      { conta: agenda.length || "", dica: "Fez? Me manda: liguei pra Vilela: … / visitei a Vilela" },
    ),
  );
  const prio = prioridades(carteira, 5);
  if (prio.length) {
    blocos.push(bloco("🎯", "Prioridades da carteira", prio.map((p) => `• *${p.nome}* (saúde ${p.nota})\n      _${p.acao.toLowerCase()} — ${p.motivo}_`), { conta: problemas ? `${problemas} problema(s) aberto(s)` : "" }));
  }
  return blocos.join(SEPARA_BLOCOS);
}
