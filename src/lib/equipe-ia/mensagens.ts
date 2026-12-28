import { bloco, mensagem } from "@/lib/whatsapp/formato";
import { agente, ehAgente } from "./gente";

// Como a equipe de IA aparece no WhatsApp. Puro.

interface RecadoNaMensagem {
  numero: number;
  agente: string;
  titulo: string;
  texto: string;
  pessoaNome: string | null;
  prazo: Date | null;
}

const dd = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "UTC", day: "2-digit", month: "2-digit" });

/** Diz ANTES do sim quem vai receber a tarefa: aprovar avisa essa pessoa na hora. */
export const quemFaz = (r: Pick<RecadoNaMensagem, "pessoaNome" | "prazo">) => (r.pessoaNome ? `Se aprovar, vira tarefa de ${r.pessoaNome}${r.prazo ? ` até ${dd(r.prazo)}` : ""}` : "Sem responsável ainda");
const nomeDe = (id: string) => (ehAgente(id) ? agente(id).nome : "Equipe");

export function textoDosRecados(cabecalho: string, recados: RecadoNaMensagem[]): string {
  const n = recados[0]?.numero;
  return mensagem(cabecalho, [
    ...recados.map((r) => bloco("🦅", nomeDe(r.agente), [`*${r.numero}. ${r.titulo}*`, r.texto, `_${quemFaz(r)}_`])),
    n === undefined ? null : `👉 _Responde *aprova ${n}* ou *recusa ${n} porque…*. Para conversar, começa com o nome: ${nomeDe(recados[0].agente)}, …_`,
  ]);
}

export function textoDaReuniao(r: { resumo: string; discordam: string | null }, propostas: RecadoNaMensagem[]): string {
  return textoDosRecados(`🦅 *Reunião da equipe de IA*\n${r.resumo}${r.discordam ? `\n\n*Ainda discordam:* ${r.discordam}` : ""}`, propostas);
}
