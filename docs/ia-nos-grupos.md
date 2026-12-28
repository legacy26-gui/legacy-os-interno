# IA nos grupos

A IA que fala no grupo da loja **sem ser chamada**: avisa que vai pausar um carro, pede vídeo de outro, pergunta se vendeu,
confirma preço. Tela: `/ia-nos-grupos`. Regras: `src/lib/ia-no-grupo/avisos.ts`.

**Hoje é só prévia: nada é enviado.** A equipe lê o que ela diria, com os dados de verdade.

## As travas
- 1 mensagem por loja por dia; o mesmo carro só volta depois de 7 dias; seg. a sex., das 9h às 18h.
- Sempre se apresenta como IA da Legacy.
- Não fala sozinha de preço acima da FIPE, lead caro nem lead que não vira venda: isso é conversa de gente.

## O que falta pra ligar
1. Tabela com o que já foi dito em cada grupo (é ela que faz valer o "não repetir").
2. Liga e desliga por loja, começando desligado.
3. Entender a resposta: *manter*, *vendido*, vídeo recebido.
4. Pausar de verdade só depois do aviso, com registro em `MetaAcao` e botão de desfazer.
