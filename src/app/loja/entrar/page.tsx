import { FormEntrar } from "../formularios";

export const metadata = { title: "Falcão — Legacy" };

export default function Entrar() {
  return (
    <div className="min-h-dvh flex items-center justify-center p-4 bg-gradient-to-b from-black to-black">
      <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-zinc-900/80 p-6 flex flex-col gap-5 text-white">
        <div className="flex flex-col items-center text-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/loja/legacy-one.webp" alt="Legacy One" className="h-5 w-auto" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/loja/falcao.webp" alt="Falcão" className="w-52 h-52 object-contain -mb-2" />
          <h1 className="text-2xl font-semibold">Falcão</h1>
          <p className="text-sm text-white/60">O copiloto que ajuda o dono da loja a vender mais.</p>
        </div>
        <FormEntrar />
        <p className="text-xs text-white/40 text-center">Acesso criado pela equipe Legacy. Esqueceu a senha? Fale com o seu gestor.</p>
      </div>
    </div>
  );
}
