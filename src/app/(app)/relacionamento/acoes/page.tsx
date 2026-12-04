import { NovoRegistro, Quadro } from "../componentes";
import { opcoes, registrosNaTela } from "../servidor";

export default async function Pagina() {
  const [op, registros] = await Promise.all([
    opcoes(),
    registrosNaTela({ tipo: "acao", status: { not: "cancelado" } }, [{ prioridade: "asc" }, { quando: "asc" }, { criadoEm: "desc" }]),
  ]);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-xl font-bold">Ações comerciais</h2>
          <p className="text-sm text-foreground-muted">Feirões, campanhas, eventos, treinamentos e desafios — cronograma, responsáveis e resultado.</p>
        </div>
        <NovoRegistro tipos={["acao"]} clientes={op.clientes} pessoas={op.pessoas} grande />
      </div>
      <Quadro tipo="acao" registros={registros} />
    </div>
  );
}
