import { exigirLojista } from "@/lib/loja/sessao";
import { FormSenha } from "../formularios";

export default async function Senha() {
  const l = await exigirLojista();
  return (
    <div className="min-h-dvh flex items-center justify-center p-4 bg-gradient-to-b from-zinc-950 to-zinc-900">
      <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-zinc-900/80 p-6 flex flex-col gap-4 text-white">
        <h1 className="text-xl font-semibold">Olá, {l.nome.split(" ")[0]}!</h1>
        <p className="text-sm text-white/70">Crie a sua senha pra entrar no Legacy One da {l.client.companyName}.</p>
        <FormSenha />
      </div>
    </div>
  );
}
