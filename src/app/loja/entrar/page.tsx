import { FormEntrar } from "../formularios";

export const metadata = { title: "Falcão — Legacy" };

export default function Entrar() {
  return (
    <div className="min-h-dvh flex items-center justify-center p-4 bg-gradient-to-b from-black to-black">
      <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-zinc-900/80 p-6 flex flex-col gap-5 text-white">
        <div className="text-center">
          <p className="text-4xl w-16 h-16 mx-auto rounded-2xl bg-yellow-400 text-black flex items-center justify-center">🦅</p>
          <h1 className="text-2xl font-bold mt-1">Falcão</h1>
          <p className="text-sm text-white/60">A IA que ajuda o dono da loja · Legacy</p>
        </div>
        <FormEntrar />
        <p className="text-xs text-white/40 text-center">Acesso criado pela equipe Legacy. Esqueceu a senha? Fale com o seu gestor.</p>
      </div>
    </div>
  );
}
