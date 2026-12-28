"use client";

import { useState, useTransition } from "react";
import { ativarLojista, criarAcessoDaLoja, novaSenhaDoLojista, salvarNomeNoApp } from "@/lib/actions/loja";

export interface AcessoNaTela { id: string; nome: string; email: string; papel: string; ativo: boolean; ultimoAcesso: string | null }

const campo = "w-full px-3 py-2.5 rounded-xl border border-border bg-background text-base sm:text-sm";

/** Acessos do app da loja (Falcão): a equipe cria o do dono e dos vendedores; a senha provisória aparece uma vez. */
export function AcessosDaLoja({ clientId, acessos, nomeNoApp }: { clientId: string; acessos: AcessoNaTela[]; nomeNoApp: string }) {
  const [nome, setNome] = useState(nomeNoApp);
  const [f, setF] = useState({ nome: "", email: "", whatsapp: "", papel: "dono" as "dono" | "vendedor" });
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [pend, start] = useTransition();
  const link = typeof window !== "undefined" ? `${window.location.origin}/loja/entrar` : "/loja/entrar";
  const mostrarSenha = (quem: string, email: string, senha: string) =>
    setMsg({ tipo: "ok", texto: `Acesso de ${quem}: entra em ${link} com ${email} e a senha provisória ${senha} (no 1º acesso ela troca). Copie agora — a senha não aparece de novo.` });

  return (
    <div className="flex flex-col gap-3">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); start(async () => { await salvarNomeNoApp(clientId, nome); setMsg({ tipo: "ok", texto: "Nome da loja no app salvo." }); }); }}>
        <input className={campo} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome da loja no app (ex.: R2 Multimarcas)" />
        <button disabled={pend} className="px-3 rounded-xl border border-border text-sm font-semibold shrink-0">Salvar</button>
      </form>
      {acessos.length === 0 && <p className="text-sm text-foreground-muted">Nenhum acesso ainda. Crie o do dono primeiro.</p>}
      {acessos.map((a) => (
        <div key={a.id} className={`flex items-center gap-2 flex-wrap rounded-xl border border-border p-2.5 text-sm ${a.ativo ? "" : "opacity-50"}`}>
          <span className="font-semibold">{a.nome}</span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-surface-muted">{a.papel}</span>
          <span className="text-xs text-foreground-muted truncate">{a.email}</span>
          <span className="text-xs text-foreground-muted">{a.ultimoAcesso ? `último acesso ${a.ultimoAcesso}` : "nunca entrou"}</span>
          <span className="ml-auto flex gap-2">
            <button type="button" disabled={pend} onClick={() => start(async () => { const r = await novaSenhaDoLojista(a.id); if (r.senha) mostrarSenha(a.nome, a.email, r.senha); })} className="text-xs text-accent-texto font-semibold">nova senha</button>
            <button type="button" disabled={pend} onClick={() => start(async () => { await ativarLojista(a.id, !a.ativo); })} className="text-xs text-foreground-muted">{a.ativo ? "desativar" : "reativar"}</button>
          </span>
        </div>
      ))}
      <form className="grid sm:grid-cols-2 gap-2 rounded-2xl border border-dashed border-border p-3" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await criarAcessoDaLoja({ clientId, ...f }); if (r.ok && r.senha) { mostrarSenha(f.nome, f.email.trim().toLowerCase(), r.senha); setF({ nome: "", email: "", whatsapp: "", papel: "vendedor" }); } else setMsg({ tipo: "erro", texto: r.erro ?? "Não deu." }); }); }}>
        <input className={campo} placeholder="Nome" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
        <input className={campo} type="email" placeholder="E-mail" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <input className={campo} placeholder="WhatsApp (opcional)" value={f.whatsapp} onChange={(e) => setF({ ...f, whatsapp: e.target.value })} />
        <div className="flex gap-2">
          {(["dono", "vendedor"] as const).map((p) => <button key={p} type="button" onClick={() => setF({ ...f, papel: p })} className={`flex-1 rounded-xl border py-2 text-sm font-semibold capitalize ${f.papel === p ? "border-accent bg-accent/10" : "border-border"}`}>{p}</button>)}
        </div>
        <button disabled={pend} className="sm:col-span-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 text-white font-semibold disabled:opacity-50">{pend ? "Criando…" : "Criar acesso ao Falcão"}</button>
      </form>
      {msg && <p className={`text-sm rounded-xl p-3 ${msg.tipo === "ok" ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-red-500/10 text-red-600"}`}>{msg.texto}</p>}
    </div>
  );
}
