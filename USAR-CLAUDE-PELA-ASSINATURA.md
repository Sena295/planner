# Usar o Claude pela assinatura no Planner do servidor

Para o Planner usar o **Claude da sua assinatura (Pro ou Max)**, sem chave de API e sem pagar créditos. É o melhor motor para a Captura e os Agentes.

## O jeito fácil: um arquivo faz tudo

No **servidor** (o computador que roda o Docker), abra a pasta `Planner Agent` e dê dois cliques em:

### `configurar-claude-assinatura.cmd`

Ele faz, e explica na tela o que está fazendo:

1. **Gera o token:** abre o login do Claude no navegador. Entre na conta que tem a assinatura. No fim aparece um token que começa com `sk-ant-oat01-`. **Copie o token inteiro.**
2. **Recebe o token:** você cola, e ele **não aparece na tela**. Se você colar uma chave de API (`sk-ant-api...`) ou um token cortado, ele recusa e explica.
3. **Grava no `.env`:** troca só a linha `CLAUDE_CODE_OAUTH_TOKEN=`. As outras chaves que já estiverem no `.env` ficam como estão, e o `.env` antigo é guardado como `.env.antes-do-claude`.
4. **Recria o Planner no Docker** (alguns segundos) para ele ler o token.
5. **Testa de verdade:** roda o diagnóstico dentro do container. Se aparecer `cli  FUNCIONA`, está pronto.

Depois, no Planner: menu ⋯ › **Motores de IA** › marque **Claude (sua assinatura)** como **Preferido** › **Salvar**.

Se o Claude Code não estiver instalado no servidor, o arquivo avisa e mostra o comando para instalar:
```
irm https://claude.ai/install.ps1 | iex
```

## O jeito manual (se preferir)

1. No servidor, num terminal: `claude setup-token`. Entre na conta e copie o token `sk-ant-oat01-...`.
2. Na pasta `Planner Agent`, copie `.env.exemplo` para `.env` (o nome começa com ponto e não tem extensão).
3. No `.env`, deixe a linha assim, **sem espaços e sem aspas**:
   ```
   CLAUDE_CODE_OAUTH_TOKEN=sk-ant-oat01-...o-token-inteiro...
   ```
4. Dê dois cliques em `atualizar-docker.cmd`. **Só mudar o `.env` não basta:** o container precisa ser recriado para ler o token.
5. Dê dois cliques em `diagnostico-ia.cmd`. A linha `cli` deve dizer `FUNCIONA`.

## Por que dava erro antes

- **No PC SENA** a IA usava o login do Claude Code feito naquele computador. **O Docker não enxerga esse login**, e o servidor também não tem. Por isso a assinatura "nunca funcionava" no servidor, por mais que se testasse.
- **Token ≠ chave de API.** A chave `sk-ant-api...` do console.anthropic.com é cobrada à parte (e deu "sem créditos"). O token da assinatura é outra coisa, `sk-ant-oat01-...`, e só se obtém com `claude setup-token`.
- O token vale por cerca de **1 ano**. Quando vencer, rode o `configurar-claude-assinatura.cmd` de novo.

## Se der erro

| O que aparece | O que fazer |
|---|---|
| `cli  FALHOU: ... 401 OAuth access token is invalid` | O token foi colado cortado ou errado. Rode o arquivo de novo e gere outro. |
| `cli  não configurado` | O `.env` não chegou ao container. Rode o arquivo de novo (ele recria o container). |
| "O Claude Code não está instalado" | Instale com o comando acima e rode de novo. |
| O navegador não abriu para o login | Rode `claude setup-token` num terminal e copie o endereço que ele mostra para o navegador. |
| "O Docker não está rodando" | Abra o Docker Desktop, espere ficar verde e rode de novo. O token já ficou salvo no `.env`. |
| Funciona, mas a Captura demora ~8 s | É normal: o Claude Code leva alguns segundos para iniciar a cada pedido. O Gemini é mais rápido; escolha o Preferido conforme o que valoriza. |

## Segurança

- O token fica **só** no arquivo `.env` do servidor. Ele não entra na imagem do Docker, não é copiado pelas sincronizações de pasta (`.env` é sempre excluído) e não vai para o Git.
- Se a pasta `Planner Agent` do servidor é compartilhada na rede, quem tem acesso a ela consegue ler o `.env`. Confira quem tem acesso.
- Para revogar o token, entre em claude.ai › Configurações › e remova o acesso. Depois gere outro.
