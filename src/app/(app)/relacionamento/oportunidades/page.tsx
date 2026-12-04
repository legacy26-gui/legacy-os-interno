import { NovoRegistro, Quadro } from "../componentes";
import { opcoes, registrosNaTela } from "../servidor";

export default async function Pagina() {
  const [op, registros] = await Promise.all([
    opcoes(),
    registrosNaTela({ tipo: "oportunidade", status: { not: "cancelado" } }, [{ prioridade: "asc" }, { quando: "asc" }, { criadoEm: "desc" }]),
  ]);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-xl font-bold">Oportunidades comerciais</h2>
          <p className="text-sm text-foreground-muted">Novos serviços, expansão de contrato, novas unidades e IA — e o encaminhamento pro Guilherme.</p>
        </div>
        <NovoRegistro tipos={["oportunidade"]} clientes={op.clientes} pessoas={op.pessoas} grande />
      </div>
      <Quadro tipo="oportunidade" registros={registros} />
    </div>
  );
}
