import { NovoRegistro, Quadro } from "../componentes";
import { opcoes, registrosNaTela } from "../servidor";

export default async function Pagina() {
  const [op, registros] = await Promise.all([
    opcoes(),
    registrosNaTela({ tipo: "intervencao", status: { not: "cancelado" } }, [{ prioridade: "asc" }, { quando: "asc" }, { criadoEm: "desc" }]),
  ]);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-xl font-bold">Central de intervenções</h2>
          <p className="text-sm text-foreground-muted">Problema das lojas: prioridade, plano de solução, responsável, prazo e validação com o cliente.</p>
        </div>
        <NovoRegistro tipos={["intervencao"]} clientes={op.clientes} pessoas={op.pessoas} grande />
      </div>
      <Quadro tipo="intervencao" registros={registros} />
    </div>
  );
}
