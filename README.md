# Sena Planner 3: Captura com IA

Você fala, cola um link ou joga um contexto, e o Planner monta sozinho as **abas**, os **projetos** e as **tarefas**. Cada tarefa vem com tempo estimado, dica e dependência. Depois, um **Monitor** acompanha o ritmo de cada projeto e avisa quando o prazo corre risco.

- **Usar no dia a dia:** abra pelo endereço de sempre. No servidor é `http://127.0.0.1:9003`. Neste PC é `http://127.0.0.1:8877` (Docker) ou o atalho `Abrir Planner com IA.cmd`.
- **Atualizar o Docker:** veja [COMO-ATUALIZAR-O-DOCKER.md](COMO-ATUALIZAR-O-DOCKER.md). Resumindo, é dar dois cliques em `atualizar-docker.cmd`.

## O que tem de novo

| Recurso | Como funciona |
| --- | --- |
| **Captura** (tecla `7`, ou o botão Capturar / tecla `C` em qualquer tela) | Texto, voz ou link vira aba, projetos, tarefas e um briefing. Se o assunto já existe, ele acrescenta no lugar certo e não repete. Toda captura pode ser **desfeita**. |
| **Voz de alta precisão** | Enquanto você fala, o áudio vai em trechos cortados nas pausas para o **Whisper**, e o ditado do navegador mostra o texto na hora. A IA compara as duas transcrições, o que funciona bem com fala rápida e palavras cortadas. |
| **Links** | TikTok, YouTube, Instagram (título e descrição) e qualquer site (texto da página). |
| **Projetos** | Cartões com progresso, tarefas, previsão de término, a próxima ação e dicas. |
| **IA que gerencia** | Cada tarefa tem tempo estimado, dica e dependência ("depois de…"). No menu do projeto há "Analisar com IA", que devolve diagnóstico, próximo passo, dicas, corrige estimativas e cria as tarefas que faltam. |
| **Monitor** (agente) | Roda ao abrir o Planner e a cada 15 minutos. Calcula o ritmo real, prevê o término, avisa sobre risco e atrasos e mostra o projeto que terminou. |
| **Autonomia** | Por padrão, o modo é "Criar direto". O modo "Mostrar prévia" mostra a árvore do plano antes de criar. |
| **Hoje** (primeiro item do menu, tecla `0`) | A tela para bater o olho e começar. **Comece por esta** (ou **Fazendo agora**, com o cronômetro), com o próximo passo e o botão Começar agora. Abaixo: a agenda de hoje por horário, Atrasadas, Aguardando alguém e o tempo trabalhado hoje por projeto. |
| **Diagnóstico** (⋯ › Diagnóstico, ou "Testar microfone" na Captura) | Grava 5 s do seu microfone, mostra o volume e o que o Whisper entendeu, confere a IA e os avisos. O cartão **Primeiros passos**, na tela Hoje, guia o que falta configurar. |
| **Tarefa completa** | Clique numa tarefa e abre um **painel lateral** com: cronômetro, status em 1 clique (Nova, Pendente, Em andamento, **Aguardando**, **Em revisão**, **Bloqueada**, Concluída), **subtarefas**, histórico de tempo, descrição, **próximo passo**, **aguardando de quem/o quê** e **pasta ou link** (botão Abrir no Explorer). |
| **Cronômetro** | O ▶ ao lado de cada tarefa liga o tempo; o cronômetro fica no topo; o tempo gasto aparece contra o estimado em cada linha. Um por vez; concluir a tarefa para o cronômetro. |
| **Barra de dias** | Todas · Atrasadas · Hoje · Amanhã · os próximos dias · Sem data, cada um com o número de tarefas. |
| **Planejar meu dia** | A IA monta a agenda de hoje hora a hora (prazos, prioridade, dependência, estimativa, pausas) e aplica os horários com 1 clique. |
| **IA em tudo** | No menu `...` de uma tarefa, **Detalhar com IA** quebra a tarefa em passos com tempo e dependência. No menu de uma nota, **Organizar com IA** transforma a nota em aba, projetos e tarefas. Na área Agentes, um pedido longo ou com link vai direto para a Captura. |
| **Avisos do Windows** | No menu `...` do topo, **Ligar avisos do Windows**. Você recebe um lembrete 15 min antes de cada tarefa com horário, e os alertas do Monitor chegam mesmo com a aba em segundo plano. |
| **Liga sozinho** | **Já ativado neste PC:** o servidor com IA e o Docker Desktop sobem ao entrar no Windows. Para desligar, rode `ativar-inicio-automatico.cmd` e escolha D. |

## Cérebro

| | Ordem de uso |
| --- | --- |
| IA | Escolha em **⋯ › Motores de IA** (ou clicando em "Cérebro" na Captura): Claude (assinatura), Anthropic API, **Google Gemini**, **NVIDIA Nemotron** (padrão `nvidia/nemotron-3-ultra-550b-a55b`), **OpenRouter** (tem Nemotron grátis), ponte para o PC e modelo local do Yuno. Cole a chave na tela, teste, liste os modelos e escolha o preferido. Os online funcionam em qualquer computador. |
| Voz | Whisper `base` no Docker e no PC (no Ryzen 5 3400G: 9 s de fala em cerca de 3 s; o `small` é mais preciso, mas leva o mesmo tempo da fala, então o texto atrasa. Para usar o `small`, ponha `WHISPER_MODELO=small` no `.env`) · ditado do Chrome/Edge · medidor de volume no botão · ditado do Windows (`Win + H`) |

## Estrutura

```
Planner Agent/
├── README.md                  este arquivo
├── COMO-ATUALIZAR-O-DOCKER.md procedimento de atualização
├── atualizar-docker.cmd       sobe/atualiza o Docker (com migração e backup dos dados)
├── ativar-inicio-automatico.cmd  liga/desliga o Planner ao entrar no Windows
├── Abrir Planner com IA.cmd   roda sem Docker, na porta 8878
├── .env.exemplo               modelo do .env (token da IA no Docker)
├── package.json               npm start | npm test | npm run build | npm run docker
│
├── backend/                   servidor Node (sem dependências)
│   ├── servidor.cjs           rotas: app, estado, IA, captura, voz, análise, Manual BDA
│   ├── ia-motores.cjs         cadeia de motores de IA e leitura de links
│   ├── voz.cjs                fila de transcrição com o Whisper sempre carregado
│   ├── atlas-inbox.cjs        caixa de entrada e resumo para o Atlas
│   ├── transcrever.py         faster-whisper (modo arquivo e modo servidor)
│   └── config.json            caminhos opcionais (Manual BDA, IA local)
│
├── frontend/
│   ├── src/                   código do app (HTML, CSS e JS puros, sem framework)
│   │   ├── app-core.js        estado, dados, datas, menus
│   │   ├── app-render.js      telas
│   │   ├── app-dialogs.js     janelas
│   │   ├── app-agentes.js     agentes (Notas, Prioridades, Financeiro, Monitor, Captura, Assistente)
│   │   ├── app-captura.js     Captura, voz, plano, desfazer, cartões de projeto
│   │   ├── app-monitor.js     previsão, risco, próxima ação, análise da IA, avisos do Windows
│   │   ├── app-produtividade.js  cronômetro, barra de dias, painel da tarefa, planejar o dia, motores de IA
│   │   ├── app-events*.js     cliques, teclas, arrastar
│   │   ├── body.html, extra.css
│   ├── base/prototipo-v1.html CSS aprovado do protótipo (a base visual)
│   ├── public/                ícone
│   └── dist/index.html        gerado pelo build (não editar)
│
├── scripts/                   build.cjs (gera o dist), shots.cjs (capturas de tela)
│   └── windows/               servidor-oculto.vbs (início automático), conferir-planner.ps1
├── tests/test.cjs             360 verificações em DOM real (jsdom)
├── docker/                    Dockerfile, docker-compose.yml, Dockerfile.dockerignore
├── cloud/                     versão Cloudflare Workers (opcional)
├── docs/                      histórico de mudanças, handoff, testes e docs/atlas (integração com o Atlas)
├── legado/                    instalador antigo (serviço Windows), mantido como referência
└── dados/                     seus dados, backups e o modelo do Whisper (não vai para a rede nem para o Git)
```

## Desenvolvimento

```
npm install      (só para os testes)
npm test         (gera o app e roda as 360 verificações)
npm start        (servidor em http://127.0.0.1:8877; mude com PORT=8878)
```

Edite em `frontend/src/` e rode `npm run build`. O `frontend/dist/index.html` é gerado.

## Atlas

O Atlas fala com o Planner por uma caixa de entrada (`/api/atlas/*`), sem escrever no arquivo de dados. Guia completo, problemas da ponte antiga e ponte nova pronta para trocar: **[docs/atlas/INTEGRACAO-ATLAS.md](docs/atlas/INTEGRACAO-ATLAS.md)** e `docs/atlas/planner_bridge_v3.py`.

## Outras rotas do servidor

O servidor já tem portas de entrada prontas, todas em `http://127.0.0.1:8877`:

| Rota | O que faz |
| --- | --- |
| `GET /api/ia/status` | Motores de IA e de voz disponíveis |
| `GET` / `PUT /api/state` | Lê ou grava o estado inteiro do Planner (JSON) |
| `POST /api/captura/plano` `{texto, contexto}` | Devolve o plano (abas, projetos e tarefas) para um texto. Quem aplica é o app. |
| `POST /api/voz/trecho` (áudio) | Transcreve com o Whisper |
| `POST /api/projeto/analise` `{projeto, contexto}` | Diagnóstico, dicas e estimativas de um projeto |
