import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { BotaoRegistrar } from "@/components/botao-registrar";
import { BuscaGlobal } from "@/components/busca-global";
import { ThemeToggle } from "@/components/theme-toggle";
import { SeletorEmpresa } from "@/components/seletor-empresa";
import { SininhoAlertas, SininhoVazio } from "@/components/sininho-alertas";
import { logout } from "@/lib/actions/auth";
import { canAccessModule, moduleServesEmpresa, ROLE_LABELS } from "@/lib/permissions";
import { EMPRESA_LABELS } from "@/lib/empresa";
import type { Empresa, Role } from "@/generated/prisma/enums";

export function Topbar({
  name,
  role,
  email,
  empresa,
  empresas,
}: {
  name: string;
  role: Role;
  email: string;
  empresa: Empresa;
  empresas: Empresa[];
}) {
  // O padding de cima é a área do notch: fica 0 no navegador e reserva o espaço
  // do relógio quando o app está instalado na tela de início. A barra em si
  // continua com 64px de altura, dentro.
  const podeBuscar = canAccessModule(role, "clientes", email) && moduleServesEmpresa("clientes", empresa);

  return (
    <header className="border-b border-border bg-background flex-shrink-0 pt-[env(safe-area-inset-top,0px)]">
      <div className="h-16 flex items-center gap-2 sm:gap-3 pl-16 pr-3 md:px-8">
        <div className="flex-1 min-w-0">{podeBuscar && <BuscaGlobal />}</div>
        <div className="flex items-center gap-2 sm:gap-3">
          <BotaoRegistrar role={role} email={email} empresa={empresa} />
          <SeletorEmpresa atual={empresa} empresas={empresas} rotulos={EMPRESA_LABELS} />
          {/* Dentro de Suspense: a conta dos alertas não pode atrasar o
              desenho do cabeçalho em toda navegação do sistema. */}
          <Suspense fallback={<SininhoVazio />}>
            <SininhoAlertas />
          </Suspense>
          <ThemeToggle />
          <div className="hidden sm:flex items-center gap-2.5 pl-1">
            <div className="w-8 h-8 rounded-full bg-accent/15 text-accent-texto flex items-center justify-center font-semibold text-xs flex-shrink-0">
              {name.charAt(0).toUpperCase()}
            </div>
            <div className="hidden lg:block leading-tight">
              <p className="text-sm font-medium">{name}</p>
              <p className="text-xs text-foreground-muted">{ROLE_LABELS[role]}</p>
            </div>
          </div>
          <form action={logout}>
            <button
              type="submit"
              className="hidden sm:flex items-center justify-center w-11 h-11 rounded-xl border border-border bg-surface-muted hover:bg-border/60 transition-colors text-foreground-muted"
              aria-label="Sair"
            >
              <LogOut size={16} />
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
