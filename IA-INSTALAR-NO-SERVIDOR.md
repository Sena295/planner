# IA do Planner: como funcionava, o que quebrou no servidor e como instalar

Escrito em 28/10/2026 depois de reproduzir, no PC SENA, os erros que apareceram no servidor. **Tudo abaixo foi testado**, exceto o que está marcado como "precisa do Sena".

## Resumo (leia só isto se estiver com pressa)

1. **A IA do Planner já pode funcionar no servidor agora, com o Gemini.** A chave do Gemini que está salva no servidor está **certa**. O "resposta vazia" era um erro do botão Testar (ele pedia só 20 tokens de resposta e o Gemini gasta isso "pensando"). Isso foi corrigido nesta versão: atualize o Docker (`atualizar-docker.cmd`) e clique em Testar de novo.
2. **A chave da Anthropic API está sem créditos.** Esse erro ("credit balance is too low") é da conta da API em console.anthropic.com, que é **paga à parte** da assinatura do Claude (Pro/Max). Não é bug do Planner. Ou se põem créditos lá, ou se deixa de usar essa chave.
3. **Para usar a assinatura do Claude no servidor,** gere um token com `claude setup-token` e ponha no `.env` (passo B abaixo). Esse token **não é** uma chave de API: é outra coisa.
4. **NVIDIA e OpenRouter nunca foram salvos** no servidor. Havia um bug na tela: o botão Testar testava o que já estava salvo e não a chave recém-colada. Também foi corrigido: agora o Testar salva a chave colada e depois testa.

Para ver o estado real a qualquer momento, rode **`diagnostico-ia.cmd`**. Ele testa cada motor com uma chamada de verdade e mostra o erro exato, sem imprimir nenhuma chave.

## Como a IA funcionava no PC SENA (e por que "parou" no servidor)

No PC SENA **nunca foi configurada nenhuma chave de API**. A IA vinha de duas formas, e nenhuma delas existe no servidor:

| Onde | Como a IA era obtida |
|---|---|
| Planner direto no PC (porta 8878) | O servidor Node chama `claude -p` (Claude Code), que usa o **login da assinatura feito nesse PC** (`C:\Users\carlo\.claude\.credentials.json`). |
| Planner no Docker do PC (porta 8877) | O container não tem esse login. Ele pergunta ao servidor do PC pela **"ponte"** (`http://host.docker.internal:8878`), que usa o `claude -p` do PC. |

Ao mudar para o servidor, o container perdeu os dois caminhos: não há login do Claude dentro do Docker e não há um Planner rodando no Windows do servidor. Sobraram só as chaves que foram coladas na tela (Anthropic API e Gemini).

### Por que não copiei o login do Claude do PC SENA para o servidor

O arquivo `.credentials.json` guarda um token de acesso que **expira em poucas horas** e um token de renovação. Se dois computadores usarem o mesmo arquivo, quando um renova o outro pode ser desconectado, inclusive o PC SENA. O jeito suportado para um servidor é `claude setup-token`, que gera um token de longa duração. Por isso o caminho certo é o passo B. **Não existe nenhuma chave de API a ser repassada:** as únicas que existem são as duas que já estão no `dados\ia-config.json` do servidor.

## Os motores e a ordem de tentativa

O Planner tenta na ordem e usa o **primeiro que responder** (o "Preferido" da tela vai para a frente):

| Ordem | Motor | O que precisa | Custo |
|---|---|---|---|
| 1 | `api` Anthropic API | chave `sk-ant-api...` com **créditos** (console.anthropic.com) | pago por uso |
| 2 | `cli` Assinatura do Claude | token `CLAUDE_CODE_OAUTH_TOKEN` no `.env` (Docker) ou login do Claude Code no PC | dentro da assinatura |
| 3 | `gemini` Google Gemini | chave de aistudio.google.com/apikey | grátis com limite |
| 4 | `nvidia` Nemotron | chave de build.nvidia.com | créditos grátis |
| 5 | `openrouter` | chave de openrouter.ai/keys (modelo `openrouter/free`) | grátis com limite |
| 6 | `ponte` | outro Planner com IA, via `IA_PONTE_URL` | depende |
| 7 | `local` | llama.cpp do Yuno na porta 8080 | grátis, só no PC |

Novidade desta versão: um motor que falha por **chave recusada ou falta de crédito** fica de lado por 10 minutos (não atrasa cada pedido) e a mensagem de erro agora vem em português dizendo o que fazer.

Onde ficam as configurações:

| O quê | Onde |
|---|---|
| Chaves e modelos escolhidos na tela | `dados\ia-config.json` (só no servidor, nunca vai para o navegador) |
| Token da assinatura e chaves por variável | `.env` na pasta `Planner Agent` (modelo: `.env.exemplo`). O `docker-compose.yml` repassa o `.env` ao container (`env_file`). |
| Variáveis aceitas | `CLAUDE_CODE_OAUTH_TOKEN`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `NVIDIA_API_KEY`, `OPENROUTER_API_KEY`, `IA_PONTE_URL`, `IA_LOCAL_URL`, `AGENTES_MODELO`, `CLAUDE_CLI_MODELO` |
| Código | `backend\ia-motores.cjs` (motores), `backend\servidor.cjs` (rotas `/api/ia/*`), tela em `frontend\src\app-produtividade.js` |

## O que foi reproduzido no PC SENA com as chaves salvas do servidor

| Motor | Antes da correção | Depois |
|---|---|---|
| Anthropic API | `Your credit balance is too low...` | Mesmo erro, agora explicado em português: conta sem créditos |
| Gemini (teste de 20 tokens) | `resposta vazia` | **Funciona** (resposta "ok" em 1,7 s) |
| Gemini (pergunta de verdade, como a Captura faz) | Funcionava | Funciona (devolve o JSON certo) |
| NVIDIA, OpenRouter | `não está configurado` | Igual: não há chave salva (o bug da tela impedia o salvamento) |
| Assinatura (`claude -p`) | Funciona no PC SENA | Funciona. No container, o `claude` roda e com token inválido responde "401 OAuth access token is invalid", como esperado |

## Instalação, passo a passo

### Passo A. Atualizar o Docker do servidor (obrigatório, traz as correções)

Dê dois cliques em `atualizar-docker.cmd` na pasta `Planner Agent`. Depois, no Planner: menu ⋯ › **Motores de IA** › **Testar** no Gemini. Deve aparecer "Funcionando". **A partir daqui a Captura, os Agentes e o "Planejar meu dia" já usam o Gemini.**

### Passo B. Usar a assinatura do Claude no servidor (melhor qualidade)

> **Mais fácil:** dê dois cliques em **`configurar-claude-assinatura.cmd`**. Ele faz tudo o que está abaixo e testa no fim. O guia curto está em [USAR-CLAUDE-PELA-ASSINATURA.md](USAR-CLAUDE-PELA-ASSINATURA.md).

1. No **servidor**, abra um terminal (o servidor já tem o Claude Code) e rode:
   ```
   claude setup-token
   ```
   Ele abre o navegador para você entrar na conta do Claude e mostra um token que começa com `sk-ant-oat01-`. **Copie o token inteiro.** Ele não é a chave da API.
2. Na pasta `Planner Agent` do servidor, copie `.env.exemplo` para `.env`. O nome começa com ponto e não tem extensão.
3. Abra o `.env` e deixe a linha assim, sem espaços e sem aspas:
   ```
   CLAUDE_CODE_OAUTH_TOKEN=sk-ant-oat01-...o-token-inteiro...
   ```
4. Dê dois cliques em `atualizar-docker.cmd` (ele recria o container com o token).
5. Rode `diagnostico-ia.cmd`: a linha `cli` deve dizer **FUNCIONA**.

### Passo C (alternativa, igual ao que funcionava no PC SENA): a ponte

Use se não quiser token. Precisa de **Node.js 22 ou mais novo** instalado no Windows do servidor e do **Claude Code com login feito** nesse Windows (rode `claude` uma vez e entre).

1. Instale o Node.js (nodejs.org, versão LTS).
2. Na pasta `Planner Agent`, dê dois cliques em `Abrir Planner com IA.cmd` (sobe o Planner do Windows na porta 8878).
3. Dê dois cliques em `ativar-inicio-automatico.cmd` para ele subir sozinho com o Windows.
4. O Docker já fala com ele sozinho (`IA_PONTE_URL` padrão: `http://host.docker.internal:8878`). Rode `diagnostico-ia.cmd`: a linha `ponte` deve dizer **FUNCIONA**.

### Passo D. Chaves online (opcional)

Menu ⋯ › **Motores de IA**. Para cada provedor: cole a chave no campo, clique em **Testar** (agora ele já salva a chave colada) e, se quiser, **Salvar**. As chaves:
- Gemini: https://aistudio.google.com/apikey
- NVIDIA (Nemotron): https://build.nvidia.com (modelo `nvidia/nemotron-3-ultra-550b-a55b`)
- OpenRouter: https://openrouter.ai/keys (modelo `openrouter/free`)

Cole só a chave, sem espaços nem aspas. Se uma chave sempre falha, use **Remover chave** e cole de novo.

**Nemotron sem chave da NVIDIA:** o OpenRouter oferece o Nemotron grátis. Na linha do **OpenRouter**, no campo **Modelo**, troque `openrouter/free` por `nvidia/nemotron-3-ultra-550b-a55b:free` e clique em **Testar** (testado em 28/10/2026: funciona, ~2,5 s). Outros Nemotron grátis lá: `nvidia/nemotron-3.5-super-vl:free`, `nvidia/nemotron-3.5-lightning:free`, `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free`. O botão **Listar modelos** do OpenRouter mostra os grátis (terminam em `:free`). Para marcar o OpenRouter como o primeiro a ser usado, escolha **Preferido** nele.

## Se algo der errado

| Mensagem | Significado e o que fazer |
|---|---|
| `sem créditos` / `credit balance is too low` | A Anthropic API não tem créditos. Ou compre créditos em console.anthropic.com › Plans & Billing, ou clique em **Remover chave** na Anthropic API e use o passo B. |
| `chave recusada` / `invalid x-api-key` / `API key not valid` | Chave errada, cortada ou de outro provedor. Cole de novo, inteira. |
| `resposta vazia` (versão antiga) | Atualize o Docker (passo A). Foi corrigido. |
| `Este motor não está configurado` | Não há chave (ou token) salvo para ele. Cole a chave e clique em Testar. |
| `limite de uso do provedor atingido` | Limite grátis do provedor (429). Espere ou use outro motor. |
| `sem conexão com a internet a partir deste servidor` | O servidor está sem internet ou um firewall bloqueia o provedor. |
| `Failed to authenticate... 401 OAuth access token is invalid` (motor `cli`) | O token do `.env` está errado ou venceu. Gere outro com `claude setup-token` (passo B). |
| `Nenhum motor de IA disponível neste servidor` | Nada configurado. Faça o passo A ou B. |
| Mudou o `.env` e nada mudou | O container precisa ser recriado: rode `atualizar-docker.cmd`. Reiniciar só o Docker Desktop não relê o `.env`. |

Sem nenhum motor, a Captura continua funcionando no **modo local** (sem IA): separa frases em tarefas e entende datas como "amanhã às 10h".

## Para quem está instalando (um Claude, por exemplo)

- Rode sempre `diagnostico-ia.cmd` antes e depois de mudar algo, e use o resultado real, não suposição.
- Não imprima, copie nem registre chaves ou tokens. O diagnóstico já mostra só o formato.
- Não copie o `.credentials.json` do Claude de um computador para outro (ver a seção acima).
- Se o motor `cli` mostrar **não configurado** no servidor, falta o `CLAUDE_CODE_OAUTH_TOKEN` no `.env` e a recriação do container. Esse token só o Sena consegue gerar, porque exige login no navegador.
