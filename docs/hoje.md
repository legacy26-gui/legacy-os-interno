# Hoje e o menu novo

**Hoje** (`/hoje`) é a primeira tela de todo mundo. Responde uma pergunta: *o que precisa de mim agora?*

- Os alertas aparecem **juntos por assunto** ("7 lojas sem verba"), do mais urgente pro menos (`src/lib/hoje/agrupar.ts`).
- Dono e gerência veem o da casa inteira; o gestor de tráfego vê o dele. As travas são as mesmas de `alertas.md`.
  Quem recebe aviso **no celular** não mudou.
- Vermelho só no nível máximo. Se tudo é vermelho, nada é urgente.

Meu Dia, Alertas e o antigo Dashboard continuam nos mesmos endereços, dentro de "Hoje" no menu.

## O menu
O mapa inteiro mora em `src/lib/navegacao.ts`: seções por assunto, e as telas de dentro só aparecem com a seção aberta.
Menu não é trava: quem protege a tela é ela mesma (`requireModuleAccess`) e o `proxy.ts`.

## As cores
Em `globals.css`. O amarelo (`accent`) é fundo, sempre com texto preto (`accent-foreground`). Pra letra e ícone use
`text-accent-texto`: no tema claro ele escurece, porque amarelo puro sobre branco não se lê.
