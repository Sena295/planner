# Sena Planner v3: Captura e Projetos

> **Atualização de 25/10/2026, madrugada.**
> - A pasta foi reorganizada em `backend/`, `frontend/`, `docker/`, `scripts/`, `tests/`, `docs/` e `legado/`, e os caminhos citados abaixo mudaram de lugar. Veja o `README.md` da raiz.
> - Entraram também:
>   - voz de alta precisão, com o Whisper recebendo trechos cortados nas pausas mais o ditado do navegador, conciliados pela IA (`backend/voz.cjs`, `backend/transcrever.py`);
>   - tempo estimado, dica e dependência em cada tarefa;
>   - o agente **Monitor de Projetos**, com previsão de término, risco, atrasos e próxima ação;
>   - **Analisar com IA**, no menu do projeto (`frontend/src/app-monitor.js`);
>   - o procedimento do Docker em `COMO-ATUALIZAR-O-DOCKER.md` e o script `atualizar-docker.cmd`.

## A ideia

Você não escreve tarefa. Você fala, cola um link ou joga um contexto solto, e o **Agente de Captura**:

1. lê os links (TikTok, YouTube e Instagram pelo `yt-dlp` e pelo oEmbed; sites pelo HTML da página),
2. entende o que você quer,
3. cria sozinho as **abas**, os **projetos dentro de cada aba**, as **tarefas** com prazo e prioridade, e um **Briefing** com a estratégia,
4. registra tudo no histórico, com botão **Desfazer**.

Exemplo: "oferta de low ticket com projeto professores, projeto consultoria e projeto planilhas"
vira a aba **Low Ticket** em Trabalho, com os três projetos, de 6 a 10 tarefas cada e um briefing com checklist de lançamento.

## Onde fica

- **Captura** é o primeiro item da barra lateral, e também a tecla `7`.
- O botão **Capturar** no topo e a tecla `C` abrem a captura rápida em qualquer tela.
- **Falar** liga o ditado em português. Isso funciona no Chrome e no Edge. Quando você para de falar, o agente organiza sozinho (dá para desligar isso).
  Em qualquer navegador também dá para usar o ditado do Windows: `Win + H` dentro da caixa de texto.
- **Criar direto** (padrão) cria tudo na hora. **Mostrar prévia** mostra a árvore do plano antes, com o botão "Criar tudo".
- Se você mandar um contexto que já tem aba ou projeto, o agente acrescenta nele e não repete tarefa.
- No menu `...` de um projeto, **Pedir ao agente as próximas tarefas** completa o projeto sozinho.
- Na área Agentes, um pedido longo ou com link é repassado para a Captura.

## Projetos

Agora cada aba pode ter projetos. A tarefa aponta para o projeto por `projectId`.

- O cartão de cada projeto mostra o status, a prioridade, a barra de progresso e as tarefas, que dá para concluir ali mesmo.
- Os projetos se criam à mão pelo botão **Novo projeto**, no fim da aba ou no painel Projetos.
- A janela da tarefa ganhou o campo **Projeto**, e a tabela ganhou a coluna **Projeto**.
- Ao duplicar ou excluir uma aba, os projetos acompanham o conteúdo.

## Cérebro (motores de IA)

Fica em `ia-motores.cjs`, e só o servidor usa. Nenhuma chave vai para o navegador. Ele tenta nesta ordem:

| Ordem | Motor | Precisa de |
| --- | --- | --- |
| 1 | Anthropic API | `ANTHROPIC_API_KEY` no ambiente |
| 2 | Claude Code instalado (`claude -p`) | estar logado no Claude Code. Usa a sua assinatura, sem chave. Roda sem ferramentas, sem MCP e sem sessão salva. |
| 3 | Modelo local do Yuno | Yuno aberto. O endereço padrão é `http://127.0.0.1:8080/v1/chat/completions`, e dá para trocar por `iaLocalUrl` no `config.json` ou por `IA_LOCAL_URL`. |
| — | Modo local | nenhum. Separa as frases em tarefas e entende datas como "amanhã às 10h". |

O assistente da área Agentes passou a usar a mesma cadeia. Antes, ele só funcionava com a chave da API.

No Docker, a imagem instala o Claude Code. Preencha o `.env` com uma das opções do `.env.exemplo` (o recomendado é `CLAUDE_CODE_OAUTH_TOKEN`, gerado com `claude setup-token`) e rode `atualizar-servidor.cmd` no servidor.

## Arquivos novos ou alterados

| Arquivo | O que mudou |
| --- | --- |
| `ia-motores.cjs` | **novo**: cadeia de motores de IA e leitura de links |
| `src/app-captura.js` | **novo**: área Captura, ditado, plano, aplicar e desfazer, cartões de projeto |
| `src/app-captura-eventos.js` | **novo**: cliques e teclas da Captura e dos projetos |
| `preview-server.cjs` | rotas `/api/ia/status`, `/api/captura/plano` e `/api/captura/link`. A porta pode vir de `PORT`. |
| `src/app-core.js` | `projects`, `capturas`, `capturaModo`, a coluna Projeto e ícones novos |
| `src/app-render.js`, `src/app-dialogs.js`, `src/app-events.js`, `src/app-agentes.js`, `src/body.html`, `src/extra.css` | integração e visual |
| `test.cjs` | seção 17 com 27 verificações da Captura e dos projetos. O total é de 274, e todas passam. |
| `Abrir Planner com IA.cmd` | sobe o servidor na porta 8878 e abre a Captura |

## Como rodar

```powershell
npm install        # só para os testes (jsdom)
npm test           # gera o index.html e roda as 274 verificações
$env:PORT=8878; node preview-server.cjs
```

Ou dê dois cliques em **Abrir Planner com IA.cmd**.
