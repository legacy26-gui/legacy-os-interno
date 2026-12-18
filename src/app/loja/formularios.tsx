"use client";

import { useActionState } from "react";
import { entrarNaLoja, sairDoAppDaLoja, trocarSenhaDaLoja } from "@/lib/actions/loja";

const campo = "w-full px-4 py-3 rounded-xl border border-white/15 bg-white/5 text-white placeholder:text-white/40 text-base focus:outline-none focus:ring-2 focus:ring-orange-500/60";

export function FormEntrar() {
  const [st, acao, pend] = useActionState(entrarNaLoja, undefined);
  return (
    <form action={acao} className="flex flex-col gap-3">
      <input name="email" type="email" required autoComplete="email" placeholder="Seu e-mail" className={campo} />
      <input name="senha" type="password" required autoComplete="current-password" placeholder="Senha" className={campo} />
      {st?.erro && <p className="text-sm text-red-500">{st.erro}</p>}
      <button disabled={pend} className="px-4 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 text-white font-semibold disabled:opacity-60">{pend ? "Entrando…" : "Entrar"}</button>
    </form>
  );
}

export function FormSenha() {
  const [st, acao, pend] = useActionState(trocarSenhaDaLoja, undefined);
  return (
    <form action={acao} className="flex flex-col gap-3">
      <input name="senha" type="password" required minLength={8} autoComplete="new-password" placeholder="Nova senha (mín. 8)" className={campo} />
      <input name="confirma" type="password" required autoComplete="new-password" placeholder="Repita a senha" className={campo} />
      {st?.erro && <p className="text-sm text-red-500">{st.erro}</p>}
      <button disabled={pend} className="px-4 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 text-white font-semibold disabled:opacity-60">{pend ? "Salvando…" : "Salvar senha"}</button>
    </form>
  );
}

export function BotaoSair() {
  return <form action={sairDoAppDaLoja} className="inline"><button className="text-xs text-white/70 hover:text-white underline-offset-2 hover:underline">Sair</button></form>;
}
