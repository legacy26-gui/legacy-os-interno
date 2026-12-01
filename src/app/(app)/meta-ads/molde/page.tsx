import { redirect } from "next/navigation";
import { Voltar } from "@/components/voltar";
import { requireModuleAccess } from "@/lib/dal";
import { lerMolde } from "@/lib/meta/anuncio-pelo-molde";
import { FormularioDoMolde } from "./formulario";

// O molde ÚNICO da agência pro "Anúncio novo": vale pra toda loja. Só a direção mexe.
export default async function MoldePage() {
  const user = await requireModuleAccess("clientes");
  if (user.role !== "ADMIN" && user.role !== "GERENTE") redirect("/meta-ads");
  const m = await lerMolde();
  return (
    <div className="flex flex-col gap-5 max-w-2xl">
      <Voltar href="/meta-ads">Meta Ads</Voltar>
      <div>
        <h1 className="text-xl font-semibold">Molde da agência</h1>
        <p className="text-sm text-foreground-muted mt-0.5">
          O jeito padrão de todo anúncio novo, em qualquer loja. Por loja muda só a página, o WhatsApp e a cidade. Mudar aqui vale pros próximos anúncios (os que já existem não mudam).
        </p>
      </div>
      <FormularioDoMolde
        inicial={{
          objetivo: m.objetivo === "engajamento" ? "engajamento" : "leads",
          orcamentoCents: m.orcamentoCents,
          idadeMin: m.idadeMin,
          idadeMax: m.idadeMax,
          genero: m.genero === "homens" || m.genero === "mulheres" ? m.genero : "todos",
          raioKm: m.raioKm,
          boasVindas: m.boasVindas ?? "",
          mensagemPronta: m.mensagemPronta ?? "",
        }}
      />
    </div>
  );
}
