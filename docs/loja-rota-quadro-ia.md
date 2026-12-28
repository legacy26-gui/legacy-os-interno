# Página da loja, rota, quadro de gravações e IA

Nada aqui criou tabela ou coluna: tudo usa o que o banco já tinha.

## Loja: `/clientes/[id]?aba=…`
Abas em `src/lib/loja-abas.ts` (quem vê cada uma sai de `permissions.ts`). A página confere a carteira uma vez e as abas confiam nela.
`/gestao-contas/[id]` só redireciona para a aba `rotina`. `/relacionamento/clientes/[id]` continua, porque o CS pode não ter a tela Lojas; é o mesmo componente da aba.

## Rota: `/relacionamento/rota`
- `lib/relacionamento/rota.ts` busca, `pauta.ts` escreve "o que conversar" por regra (sem IA).
- `concluirVisita` grava visita, problema, oportunidade e próxima visita de uma vez, e atualiza a última visita da loja. Toque duplo não duplica.
- O cadastro não tem a rua da loja: o mapa abre pela busca "nome + cidade".

## Gravações
Etapas saem de `gravadaOk` e `entregueEm`: marcada → em edição → entregue. Entregar avisa o gestor no WhatsApp, por isso pede confirmação.

## IA: `/ia`
- `lib/ia/decisoes.ts`: quais sugestões viram botão (pausar ou anunciar). Pausar usa a mesma ação e o mesmo registro do Meta Ads.
- "Agora não" guarda em `alerta_estados` (chave `ia:…`) por 7 dias, só para a pessoa que clicou.
- Nos grupos continua em modo teste. Limites é só do dono.
