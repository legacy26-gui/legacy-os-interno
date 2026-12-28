# Equipe de IA

Helena (chefe), Caio (tráfego), Lia (relacionamento), Nina (publicitária) e Davi (comercial). Só o dono (ADMIN) fala com eles.

## Onde mexer
- `src/lib/equipe-ia/gente.ts`: quem são e o que entendem no WhatsApp (puro).
- `fatos.ts`: o que cada um lê do sistema. São contas prontas; o modelo não calcula nem busca.
- `pensar.ts`: conversa, reunião (opinam sem ouvir os outros, comentam, a chefe fecha) e puxar assunto.
- `decidir.ts`: aprovar cria uma `Tarefa` e avisa a pessoa; recusar guarda o motivo, que entra nas próximas respostas.
- `robo.ts` + `/api/equipe-ia/rodar`: segunda reunião, terça a sábado até 2 propostas, 8h45, uma vez por dia.
- `lib/whatsapp/equipe-no-privado.ts`: a ponte com o WhatsApp. Tela: `/ia?aba=equipe`.

## Cuidados
- Escrever sem ser chamada começa desligado (`equipe_ia_textos`, chave `avisos`).
- "Treinar" é mudar manual, regras e decisões. Não existe modelo treinado.
- Mensalidade, caixa e telefone de lead não entram nos fatos.
- "Nina," com vírgula vem antes de tudo; sem vírgula só entra depois das conversas em andamento (pode ser nome de loja).
- Tabelas novas: migração `20261228160000_equipe_de_ia`, só cria. Na prévia elas não existem e a aba explica isso.
