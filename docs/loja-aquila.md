# Áquila dentro do Legacy One

O lojista usa só o Legacy One. A Áquila (outro repositório) continua sendo o motor que responde no WhatsApp.

- **Ida:** a Áquila manda cada conversa para `/api/loja/aquila/<segredo>`.
- **Volta:** `src/lib/loja/aquila.ts` chama `/api/aquila/ponte` na Áquila com o mesmo segredo: pausar, devolver, enviar, ler e gravar ajustes.
- **`AQUILA_URL`** na Vercel é o endereço da Áquila. Sem ela o app funciona, mas diz que ela não está ligada.
- **Quem atende** fica em `LojaLead.iaAtiva`. A Áquila informa em `pausada`.
- **Sem repetir mensagem:** a resposta do vendedor volta pela ponte; a rota reconhece pelo id do WhatsApp e, se ele mudou, pelo texto.
- Loja com a Áquila ligada não mostra a IA simples do app em Ajustes: duas IAs responderiam o mesmo cliente.

Publicar nesta ordem: **Áquila primeiro**, depois `AQUILA_URL`, depois o Legacy One.
Os nomes internos (`falcao.ts`, `falcao-ia.ts`) ficaram para não bater com o ramo `fase-final`; trocar depois de juntar.
