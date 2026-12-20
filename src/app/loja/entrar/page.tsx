import { FormEntrar } from "../formularios";

export const metadata = { title: "Legacy One" };

// Entrada no clima da campanha "Legacy — A Evolução": fundo profundo, título leve e espaçado, Falcão discreto.
export default function Entrar() {
  return (
    <div className="min-h-dvh bg-[#090B0D] text-[#F5F5F5] grid lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-between p-12 border-r border-[#282C32] bg-[radial-gradient(ellipse_at_50%_70%,#171A1F_0%,#090B0D_65%)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/loja/legacy-one.webp" alt="Legacy One" className="h-4 w-auto self-start" />
        <div className="flex flex-col items-center text-center gap-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/loja/falcao.webp" alt="Falcão" className="w-64 h-64 object-contain opacity-95" />
          <div>
            <p className="lo-titulo text-2xl">Seu copiloto inteligente.</p>
            <p className="lo-rotulo text-[#9298A1] mt-4 !text-[11px]">Decisões mais estratégicas para sua loja.</p>
          </div>
        </div>
        <p className="lo-rotulo text-[#5A6069]">Legacy Automotivo</p>
      </div>
      <div className="flex flex-col items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm flex flex-col gap-8">
          <div className="flex flex-col items-center text-center gap-5 lg:items-start lg:text-left">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/loja/l1.webp" alt="Legacy One" className="w-12 h-12 lg:hidden" />
            <div>
              <h1 className="lo-titulo text-2xl">A nova Legacy.</h1>
              <p className="lo-rotulo text-[#9298A1] mt-3 !text-[11px]">Um novo ecossistema.</p>
            </div>
          </div>
          <FormEntrar />
          <p className="text-[12px] text-[#5A6069] text-center lg:text-left">Acesso criado pela equipe Legacy. Esqueceu a senha? Fale com o seu gestor.</p>
        </div>
      </div>
    </div>
  );
}
