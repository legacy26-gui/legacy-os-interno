"use client";

import Link from "next/link";
import { Arrastavel, Coluna } from "@/components/kanban-arrastar";
import { useState, useTransition } from "react";
import { usePathname } from "next/navigation";
import { Cake, CalendarDays, ChartColumn, Check, ChevronRight, FileText, Gem, HeartPulse, LayoutGrid, Loader2, Map as MapIcon, Megaphone, Plus, Rocket, Route, Store, Trash2, UserPlus, Wrench, X, type LucideIcon } from "lucide-react";
import { apagarRegistro, atualizarRegistro, criarRegistro } from "@/lib/actions/relacionamento";
import { CATEGORIAS_DE_OPORTUNIDADE, COLUNAS, PRIORIDADES, STATUS, TIPOS, type DadosRel, type PrioridadeRel, type StatusRel, type TipoRel } from "@/lib/relacionamento/tipos";

// Os pedaços de tela do Legacy Relationship: abas, formulário de novo registro, cartão e quadro em colunas.

export interface Opcao { id: string; nome: string }
export interface RegistroNaTela {
  id: string;
  tipo: TipoRel;
  titulo: string;
  descricao: string | null;
  status: StatusRel;
  prioridade: PrioridadeRel;
  quando: string | null;
  feitoEm: string | null;
  cliente: Opcao | null;
  responsavel: string | null;
  dados: DadosRel;
  origem: string;
  criadoEm: string;
}

const campo = "w-full px-3 py-2.5 rounded-xl border border-border bg-background text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-accent/40";
const rotulo = "text-xs font-medium text-foreground-muted";

const ABAS = [
  { href: "/relacionamento", rotulo: "Painel", icone: LayoutGrid },
  { href: "/relacionamento/rota", rotulo: "Rota de hoje", icone: Route },
  { href: "/relacionamento/semana", rotulo: "Visitas da semana", icone: FileText },
  { href: "/relacionamento/clientes", rotulo: "Clientes", icone: Store },
  { href: "/relacionamento/agenda", rotulo: "Agenda", icone: CalendarDays },
  { href: "/relacionamento/intervencoes", rotulo: "Problemas", icone: Wrench },
  { href: "/relacionamento/oportunidades", rotulo: "Oportunidades", icone: Gem },
  { href: "/relacionamento/indicacoes", rotulo: "Indicações", icone: UserPlus },
  { href: "/relacionamento/acoes", rotulo: "Ações comerciais", icone: Megaphone },
  { href: "/relacionamento/onboarding", rotulo: "Onboarding", icone: Rocket },
  { href: "/relacionamento/saude", rotulo: "Nota das lojas", icone: HeartPulse },
  { href: "/relacionamento/mapa", rotulo: "Mapa e viagens", icone: MapIcon },
  { href: "/relacionamento/encantamento", rotulo: "Datas especiais", icone: Cake },
  { href: "/relacionamento/relatorios", rotulo: "Relatórios", icone: ChartColumn },
];

export function AbasDoRelacionamento() {
  const p = usePathname();
  return (
    <nav className="flex gap-1.5 overflow-x-auto snap-x -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap sm:overflow-visible [scrollbar-width:none]">
      {ABAS.map((a) => {
        const ativa = a.href === "/relacionamento" ? p === a.href : p.startsWith(a.href);
        return (
          <Link
            key={a.href}
            href={a.href}
            ref={ativa ? (el) => el?.scrollIntoView({ block: "nearest", inline: "center" }) : undefined}
            className={`shrink-0 snap-start inline-flex items-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-xl text-sm font-semibold transition-all ${
              ativa ? "bg-foreground text-background" : "border border-border bg-surface text-foreground hover:bg-surface-muted"
            }`}
          >
            <a.icone size={15} aria-hidden /> {a.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}

/** "+ Nova intervenção" etc.: abre o formulário certo pro tipo. */
export function NovoRegistro({ tipos, clientes, pessoas, clienteFixo, rotuloDoBotao, grande = false, classe, icone }: { tipos: TipoRel[]; clientes: Opcao[]; pessoas: Opcao[]; clienteFixo?: Opcao; rotuloDoBotao?: string; grande?: boolean; classe?: string; icone?: React.ReactNode }) {
  const [aberto, setAberto] = useState(false);
  const [tipo, setTipo] = useState<TipoRel>(tipos[0]);
  const [clientId, setClientId] = useState(clienteFixo?.id ?? "");
  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [prioridade, setPrioridade] = useState<PrioridadeRel>("media");
  const [quando, setQuando] = useState("");
  const [responsavelId, setResponsavelId] = useState("");
  const [dados, setDados] = useState<DadosRel>({});
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, comecar] = useTransition();
  const ehAgenda = TIPOS[tipo].agenda;
  const muda = <K extends keyof DadosRel>(k: K, v: DadosRel[K]) => setDados((d) => ({ ...d, [k]: v }));

  function salvar() {
    setErro(null);
    comecar(async () => {
      const r = await criarRegistro({ tipo, clientId: clientId || null, titulo, descricao, prioridade, quando: quando || null, responsavelId: responsavelId || null, dados });
      if (!r.ok) return setErro(r.erro ?? "Não salvou.");
      setAberto(false);
      setTitulo("");
      setDescricao("");
      setQuando("");
      setDados({});
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        className={classe ?? `inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all active:scale-95 sm:hover:-translate-y-0.5 ${
          grande ? "px-5 py-3.5 sm:py-3 bg-accent text-accent-foreground" : "px-4 py-3.5 sm:py-2.5 border border-border bg-surface text-foreground hover:bg-surface-muted text-sm"
        }`}
      >
        {icone ?? <Plus size={16} />} {rotuloDoBotao ?? `Nova ${TIPOS[tipos[0]].rotulo.toLowerCase()}`}
      </button>
      {aberto && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setAberto(false)}>
          <div className="w-full sm:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-surface border border-border shadow-2xl p-5 flex flex-col gap-3.5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">{TIPOS[tipo].emoji} Nova {TIPOS[tipo].rotulo.toLowerCase()}</h2>
              <button type="button" onClick={() => setAberto(false)} className="p-2 rounded-lg hover:bg-surface-muted" aria-label="Fechar"><X size={18} /></button>
            </div>
            {tipos.length > 1 && (
              <div className="flex gap-1.5 flex-wrap">
                {tipos.map((t) => (
                  <button key={t} type="button" onClick={() => setTipo(t)} className={`px-3.5 py-2 rounded-full text-sm font-medium border ${tipo === t ? "bg-accent text-accent-foreground border-accent" : "border-border"}`}>
                    {TIPOS[t].emoji} {TIPOS[t].rotulo}
                  </button>
                ))}
              </div>
            )}
            {!clienteFixo && tipo !== "indicacao" && (
              <label className="flex flex-col gap-1">
                <span className={rotulo}>Loja</span>
                <select className={campo} value={clientId} onChange={(e) => setClientId(e.target.value)}>
                  <option value="">{tipo === "acao" ? "Várias lojas / geral" : "Escolha a loja…"}</option>
                  {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              </label>
            )}
            {tipo === "indicacao" && (
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1 sm:col-span-2"><span className={rotulo}>Loja indicada</span><input className={campo} value={dados.lojaIndicada ?? ""} onChange={(e) => { muda("lojaIndicada", e.target.value); setTitulo(e.target.value); }} /></label>
                <label className="flex flex-col gap-1"><span className={rotulo}>Proprietário</span><input className={campo} value={dados.dono ?? ""} onChange={(e) => muda("dono", e.target.value)} /></label>
                <label className="flex flex-col gap-1"><span className={rotulo}>Telefone</span><input className={campo} inputMode="tel" value={dados.telefone ?? ""} onChange={(e) => muda("telefone", e.target.value)} /></label>
                <label className="flex flex-col gap-1"><span className={rotulo}>Cidade</span><input className={campo} value={dados.cidade ?? ""} onChange={(e) => muda("cidade", e.target.value)} /></label>
                <label className="flex flex-col gap-1">
                  <span className={rotulo}>Quem indicou</span>
                  <select className={campo} value={clientId} onChange={(e) => setClientId(e.target.value)}>
                    <option value="">—</option>
                    {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                  </select>
                </label>
              </div>
            )}
            {tipo !== "indicacao" && (
              <label className="flex flex-col gap-1">
                <span className={rotulo}>{ehAgenda ? "Assunto" : tipo === "intervencao" ? "Qual o problema?" : tipo === "oportunidade" ? "Qual a oportunidade?" : "Nome da ação"}</span>
                <input className={campo} value={titulo} maxLength={200} onChange={(e) => setTitulo(e.target.value)} autoFocus />
              </label>
            )}
            {tipo === "oportunidade" && (
              <div className="flex gap-1.5 flex-wrap">
                {CATEGORIAS_DE_OPORTUNIDADE.map((c) => (
                  <button key={c} type="button" onClick={() => muda("categoria", c)} className={`px-3.5 py-2 rounded-full text-sm sm:text-xs font-medium border ${dados.categoria === c ? "bg-emerald-600 text-white border-emerald-600" : "border-border"}`}>{c}</button>
                ))}
              </div>
            )}
            {(tipo === "oportunidade" || tipo === "indicacao") && (
              <div className="flex items-center gap-2 flex-wrap">
                <span className={rotulo}>Potencial:</span>
                {(["alto", "medio", "baixo"] as const).map((p) => (
                  <button key={p} type="button" onClick={() => muda("potencial", p)} className={`px-3.5 py-2 rounded-full text-sm sm:text-xs font-medium border ${dados.potencial === p ? "bg-accent text-accent-foreground border-accent" : "border-border"}`}>{p === "medio" ? "médio" : p}</button>
                ))}
              </div>
            )}
            <label className="flex flex-col gap-1">
              <span className={rotulo}>{tipo === "intervencao" ? "Detalhes" : "Descrição"} (opcional)</span>
              <textarea className={`${campo} min-h-[80px]`} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
            </label>
            {tipo === "intervencao" && (
              <label className="flex flex-col gap-1"><span className={rotulo}>Plano de solução</span><textarea className={`${campo} min-h-[60px]`} value={dados.plano ?? ""} onChange={(e) => muda("plano", e.target.value)} /></label>
            )}
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className={rotulo}>{ehAgenda ? "Quando" : "Prazo"}</span>
                <input className={campo} type="datetime-local" value={quando} onChange={(e) => setQuando(e.target.value)} />
              </label>
              <label className="flex flex-col gap-1">
                <span className={rotulo}>Responsável</span>
                <select className={campo} value={responsavelId} onChange={(e) => setResponsavelId(e.target.value)}>
                  <option value="">Eu</option>
                  {pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                </select>
              </label>
            </div>
            {!ehAgenda && (
              <div className="flex items-center gap-2">
                <span className={rotulo}>Prioridade:</span>
                {(Object.keys(PRIORIDADES) as PrioridadeRel[]).map((p) => (
                  <button key={p} type="button" onClick={() => setPrioridade(p)} className={`px-3.5 py-2 rounded-full text-sm sm:text-xs font-semibold border ${prioridade === p ? PRIORIDADES[p].cor + " border-transparent ring-2 ring-current/30" : "border-border"}`}>{PRIORIDADES[p].rotulo}</button>
                ))}
              </div>
            )}
            {erro && <p className="text-sm text-red-500">{erro}</p>}
            <button type="button" onClick={salvar} disabled={pendente} className="mt-1 inline-flex justify-center items-center gap-2 px-5 py-3 rounded-xl bg-accent text-accent-foreground font-semibold disabled:opacity-60">
              {pendente ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />} Salvar
            </button>
          </div>
        </div>
      )}
    </>
  );
}

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : null;

/** Um cartão de registro, com os botões de avançar no funil. */
export function Cartao({ r, compacto = false }: { r: RegistroNaTela; compacto?: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [pendente, comecar] = useTransition();
  const [agora] = useState(() => Date.now());
  const atrasado = r.quando && r.status !== "resolvido" && new Date(r.quando).getTime() < agora;
  const mover = (status: StatusRel) => comecar(async () => { await atualizarRegistro(r.id, { status }); });
  const ehAgenda = TIPOS[r.tipo].agenda;
  return (
    <div className={`group rounded-2xl border bg-surface p-3.5 flex flex-col gap-2 shadow-sm hover:shadow-md transition-all ${r.prioridade === "alta" && r.status !== "resolvido" ? "border-red-500/50" : "border-border"} ${pendente ? "opacity-60" : ""}`}>
      <button type="button" onClick={() => setAberto((v) => !v)} className="text-left flex flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          <span className="font-semibold text-sm leading-snug">{TIPOS[r.tipo].emoji} {r.titulo}</span>
          {!ehAgenda && <span className={`shrink-0 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${PRIORIDADES[r.prioridade].cor}`}>{PRIORIDADES[r.prioridade].rotulo}</span>}
        </div>
        <div className="flex items-center gap-2 flex-wrap text-xs text-foreground-muted">
          {r.cliente && <span className="font-medium text-foreground/80">{r.cliente.nome}</span>}
          {r.dados.cidade && <span>· {r.dados.cidade}</span>}
          {r.quando && <span className={atrasado ? "text-red-500 font-semibold" : ""}>· {atrasado ? "atrasado " : ""}{fmt(r.quando)}</span>}
          {r.responsavel && <span>· {r.responsavel}</span>}
          {r.origem === "whatsapp" && <span className="text-emerald-600 dark:text-emerald-400">· via WhatsApp</span>}
        </div>
      </button>
      {aberto && !compacto && (
        <div className="text-sm flex flex-col gap-1.5 border-t border-border pt-2">
          {r.descricao && <p className="whitespace-pre-wrap">{r.descricao}</p>}
          {r.dados.plano && <p><span className="text-foreground-muted">Plano:</span> {r.dados.plano}</p>}
          {r.dados.pessoas && <p><span className="text-foreground-muted">Pessoas:</span> {r.dados.pessoas}</p>}
          {r.dados.dono && <p><span className="text-foreground-muted">Proprietário:</span> {r.dados.dono} {r.dados.telefone && `· ${r.dados.telefone}`}</p>}
          {r.dados.categoria && <p><span className="text-foreground-muted">Tipo:</span> {r.dados.categoria}</p>}
          {r.dados.potencial && <p><span className="text-foreground-muted">Potencial:</span> {r.dados.potencial}</p>}
          {r.dados.proximasAcoes && <p><span className="text-foreground-muted">Próximas ações:</span> {r.dados.proximasAcoes}</p>}
          {r.tipo === "intervencao" && r.status === "resolvido" && (
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={!!r.dados.validadoComCliente} onChange={(e) => comecar(async () => { await atualizarRegistro(r.id, { dados: { validadoComCliente: e.target.checked } }); })} />
              Validado com o cliente
            </label>
          )}
          <button type="button" onClick={() => confirm("Apagar este registro?") && comecar(async () => { await apagarRegistro(r.id); })} className="self-end text-xs text-foreground-muted hover:text-red-500 inline-flex items-center gap-1"><Trash2 size={12} /> apagar</button>
        </div>
      )}
      <div className="flex gap-1.5 flex-wrap">
        {r.status === "aberto" && !ehAgenda && <BotaoMover onClick={() => mover("andamento")}>Começar <ChevronRight size={13} /></BotaoMover>}
        {r.status !== "resolvido" && <BotaoMover verde onClick={() => mover("resolvido")}><Check size={13} /> {ehAgenda ? "Feito" : "Resolvido"}</BotaoMover>}
        {r.status === "resolvido" && <BotaoMover onClick={() => mover("aberto")}>Reabrir</BotaoMover>}
      </div>
    </div>
  );
}

function BotaoMover({ children, onClick, verde = false }: { children: React.ReactNode; onClick: () => void; verde?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={`inline-flex items-center gap-1 text-sm sm:text-xs font-semibold px-3.5 py-2.5 sm:px-2.5 sm:py-1.5 rounded-xl sm:rounded-lg border transition-colors ${verde ? "border-emerald-500/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10" : "border-border hover:bg-surface-muted"}`}>
      {children}
    </button>
  );
}

/** O quadro em colunas (Aberto → Em andamento → Resolvido) de um tipo. */
export function Quadro({ tipo, registros }: { tipo: TipoRel; registros: RegistroNaTela[] }) {
  const nomes = COLUNAS[tipo] ?? { aberto: STATUS.aberto.rotulo, andamento: STATUS.andamento.rotulo, resolvido: STATUS.resolvido.rotulo };
  const cores = { aberto: "from-amber-500/15", andamento: "from-sky-500/15", resolvido: "from-emerald-500/15" } as const;
  return (
    <div className="grid md:grid-cols-3 gap-4 items-start">
      {(["aberto", "andamento", "resolvido"] as const).map((col) => {
        const ordem = { alta: 0, media: 1, baixa: 2 } as const;
        const lista = registros
          .filter((r) => r.status === col)
          .sort((a, b) => ordem[a.prioridade] - ordem[b.prioridade] || (a.quando ?? "9").localeCompare(b.quando ?? "9"));
        return (
          <Coluna key={col} quadro="registro" destino={col} className={`rounded-3xl border border-border bg-gradient-to-b ${cores[col]} to-transparent p-3 flex flex-col gap-2.5 min-h-[160px]`}>
            <header className="flex items-center justify-between px-1">
              <h3 className="text-sm font-bold">{nomes[col]}</h3>
              <span className="text-xs font-bold bg-surface border border-border rounded-full px-2 py-0.5">{lista.length}</span>
            </header>
            {lista.length === 0 && <p className="text-xs text-foreground-muted text-center py-6">Nada aqui.</p>}
            {lista.map((r) => <Arrastavel key={r.id} quadro="registro" id={r.id}><Cartao r={r} /></Arrastavel>)}
          </Coluna>
        );
      })}
    </div>
  );
}

/** Celular: a barra fixa embaixo com o que o Brendon mais usa — e o "+" no meio pra registrar qualquer coisa. */
export function BarraDoCelular({ clientes, pessoas }: { clientes: Opcao[]; pessoas: Opcao[] }) {
  const p = usePathname();
  const item = (href: string, Icone: LucideIcon, rotulo: string) => {
    const ativa = href === "/relacionamento" ? p === href : p.startsWith(href);
    return (
      <Link href={href} className={`flex-1 flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${ativa ? "text-accent-texto" : "text-foreground-muted"}`}>
        <Icone size={21} aria-hidden />{rotulo}
      </Link>
    );
  };
  return (
    <nav data-barra-rel className="sm:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border bg-surface/95 backdrop-blur flex items-end px-1 pb-[env(safe-area-inset-bottom)]">
      {item("/relacionamento", LayoutGrid, "Painel")}
      {item("/relacionamento/rota", Route, "Rota")}
      <div className="flex-1 flex justify-center -mt-6">
        <NovoRegistro
          tipos={["visita", "ligacao", "intervencao", "oportunidade", "indicacao", "reuniao", "retorno", "compromisso", "acao"]}
          clientes={clientes}
          pessoas={pessoas}
          rotuloDoBotao=""
          icone={<Plus size={28} />}
          classe="w-14 h-14 rounded-full bg-accent text-accent-foreground shadow-lg flex items-center justify-center active:scale-90 transition-transform"
        />
      </div>
      {item("/relacionamento/clientes", Store, "Clientes")}
      {item("/relacionamento/intervencoes", Wrench, "Problemas")}
    </nav>
  );
}
