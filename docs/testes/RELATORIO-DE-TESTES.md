# Relatório de testes, 25/10/2026

Vídeos: [tour-planner-3.1.mp4](tour-planner-3.1.mp4), com as telas finais em 12 cenas, e [gravacao-dos-testes.mp4](gravacao-dos-testes.mp4), com as 18 cenas da primeira rodada.

## 1. Testes automáticos: 297 de 297 passando

`npm test` roda o app num navegador simulado (jsdom), clicando de verdade nos botões. Eles também passaram **dentro do container Docker**.

| Grupo | O que confere |
| --- | --- |
| [1] a [16] | Planner original: abas, tarefas, repetição, filtros, busca, colunas, calendário, dia, blocos, financeiro, notas, atalhos, Manual BDA, BDA AG e agentes |
| [17] Captura | Contexto vira aba, projetos e tarefas. A IA inválida é limpa. Reaproveita aba e projeto sem duplicar. Testa desfazer, modo prévia, modo local sem IA, projeto feito à mão e o atalho 7. |
| [18] Monitor | Estimativa, dica e dependência vindas da IA. Previsão de término, risco de prazo, atraso, próxima ação respeitando a dependência, aviso do agente Monitor, análise da IA (diagnóstico, dicas, estimativa corrigida, tarefa nova com desfazer), edição manual e limpeza. |

## 2. Testes no app de verdade (Docker deste PC, com os seus dados)

| Recurso | Resultado |
| --- | --- |
| Docker novo no ar, dados preservados no rebuild | OK |
| Captura sem IA (modo local) | OK, depois de uma correção (ver abaixo) |
| Desfazer captura com confirmação | OK. Volta exatamente ao estado anterior. |
| Projeto à mão, tarefa no projeto, concluir pelo cartão | OK |
| Busca, filtros (prioridade, status, ocultar concluídas), ordenação, colunas | OK |
| Calendário, visão do dia, período Semana/Mês | OK |
| Tarefa repetida: criar, concluir, editar, excluir | OK |
| Notes com data ("amanhã às 9h"), que vira tarefa | OK |
| Financeiro: lançar e excluir | OK |
| Agentes (6, com o novo Monitor), Executar todos | OK |
| Tema escuro, notificações, tecla C | OK |
| Excluir aba com o conteúdo | OK |

## 3. IA de verdade (Claude da sua assinatura)

| Teste | Resultado |
| --- | --- |
| Oferta low ticket por texto | Aba Low Ticket com 3 projetos e 22 tarefas, mais briefing e checklist |
| Vídeo do TikTok (ponte e casa, estilo desenho) | Aba Vídeos TikTok com projetos de estilo, ponte e casa |
| Link do YouTube + contexto | Leu o título do vídeo, entendeu que era só referência de formato e criou a aba Canal Pontes com o link como bloco |
| Analisar com IA | Diagnóstico ("sem folga, comece hoje"), próximo passo, 5 dicas e previsão |

## 4. Voz (Whisper)

Foi usado um ditado de 28 s falado rápido, com "tipo", "né", "ó" e palavras em inglês. O microfone foi simulado com o áudio, e o resto do caminho é o real: botão Falar, trechos enviados ao Whisper e plano montado pelo Claude.

- **Cortes:** os trechos são cortados nas pausas da fala, em 10,8 s, 16,9 s e 24,1 s, e não mais no meio da palavra.
- **Velocidade:** o Whisper `base` dentro do Docker transcreve 15 s de áudio em **6 s**. No Windows, com a CPU ocupada por outro processo, leva 18 s.
- **Resultado:** o Claude montou "Canal Receita Fit" com 3 projetos e 19 tarefas, cada uma com estimativa, dica e dependência. Entrou o microfone de até R$ 300 até quarta, os posts de segunda, quarta e sexta, a parceria até o fim do mês e o boleto da internet amanhã cedo. Isso mesmo com palavras mal transcritas.

## 5. Problemas encontrados e corrigidos durante os testes

1. **Modo local sem IA criava projetos duplicados.** "projeto alfa amanhã" virava o projeto "Alfa amanha". Frases como "Aba X." e "Projeto A e projeto B" viravam tarefas. Corrigido e coberto por 3 testes novos.
2. **Resumo dizia "1 tarefas".** O plural foi corrigido.
3. **Status da IA no Docker dizia "conectada" sem login.** Agora só diz isso quando existe token ou login.
4. **Gravar o estado aceitava JSON quebrado.** Agora valida e grava de forma atômica (arquivo temporário e depois rename).
5. **Corte de áudio a cada 10 s partia palavras.** Agora o corte acontece na pausa.
6. **Script de atualização: um parêntese num aviso quebrava o .cmd.** Corrigido.
7. **Cartão de projeto: título longo vazava do cartão.** Corrigido.

## 6. Segunda rodada (o que tinha ficado sem teste de ponta a ponta)

| Teste | Resultado |
| --- | --- |
| Assistente (área Agentes), com a nova cadeia de IA | "Marcar reunião com o contador quinta às 15h e anotar os recibos" virou tarefa em 29/10 às 15:00 e nota. Aprovar criou a tarefa na Agenda. |
| Pergunta ao Assistente | "O que tenho de mais urgente hoje?" teve resposta correta, com base nas tarefas reais. |
| Modo prévia com IA real | Mostrou a árvore (Festa Aniversário: 4 projetos, 24 tarefas) sem criar nada. "Criar tudo" criou e abriu a aba. |
| "Pedir ao agente as próximas tarefas" | Acrescentou 8 tarefas ao mesmo projeto, sem aba nova, sem duplicar projeto e sem repetir tarefa. |
| Celular e tema escuro | Cartões de projeto, Captura e tabela sem rolagem lateral da página. **Corrigido:** no celular, a chave "Criar direto / Mostrar prévia" aparecia só com ícone e sem texto. |
| Ferramentas de dev depois da reorganização | `npm test` passou nas 297 verificações. `npm run shots` gerou as capturas. |
| Docker reconstruído com a correção | Dados intactos (5 abas, 4 tarefas). O script detectou o Docker Desktop fechado e parou sem mexer em nada. |

## 7. Terceira rodada (26/10): IA em tudo, avisos, ponte e início automático

| Teste | Resultado |
| --- | --- |
| Testes automáticos | **309 de 309**. A seção [19] cobre: Detalhar com IA, Organizar nota com IA, lembretes, avisos do Monitor, liga/desliga e não repetir aviso. |
| Docker deste PC com IA pela ponte (sem token) | Status "Claude (sua assinatura) via PC". A captura do curso de Excel criou 3 projetos, 22 tarefas e 3 blocos. |
| Detalhar com IA no Docker | "Montar o roteiro das 5 aulas" virou 5 passos no mesmo projeto, com tempo e dependência em cadeia, sem aba nova. |
| Início automático (servidor oculto) | Sobe em 4 s e não duplica se já estiver rodando. |
| Script de atualização | Agora espera a IA responder antes de mostrar o estado. |
| Limpeza | Desfeito pelo próprio app: 4 tarefas, 5 abas, 3 notas e nada de teste sobrando. |

## 8. Quarta rodada (26/10): versão "digna de empresa"

| Teste | Resultado |
| --- | --- |
| Testes automáticos | **334 de 334**. A seção [20] cobre: barra de dias (Todas, Hoje, Amanhã, Sem data), cronômetro (ligar, tempo no topo, parar registra, um por vez, concluir para), painel lateral, subtarefas, status rápido, pasta, salvar aguardando e próximo passo, planejar o dia e motores de IA. |
| Motores online de verdade | Gemini e NVIDIA responderam "chave inválida" com chave falsa, ou seja, a rota está certa. A lista da NVIDIA mostrou que o modelo padrão antigo (nemotron-3-nano) **saiu do ar em 01/09**, então o padrão virou **nemotron-3-ultra-550b-a55b**. O OpenRouter tem Nemotron grátis. |
| Planejar meu dia com Claude real | Às 18:17, montou 2 blocos até 19:00, usando o tempo já gasto, mais 4 dicas. Aplicar pôs os horários. |
| Abrir pasta | Abriu `D:\OverAll 2\docs` no Explorer. Um caminho inexistente dá aviso claro. |
| Celular | **Corrigido:** com o cronômetro ligado, o topo alargava a página e cortava o painel. **Corrigido:** o botão ▶ ficava escondido no fim da tabela e foi para o lado da caixa de concluir. |
| Whisper small no Docker | 18 s para 15 s de fala rápida, com mais acerto que o base. |

## 9. Quinta rodada (26/10): tela Hoje e início automático

| Teste | Resultado |
| --- | --- |
| Testes automáticos | **343 de 343**. A seção [21] cobre: sugestão "Comece por esta" (atrasada e alta primeiro), agenda por horário, Atrasadas, Aguardando alguém, tempo do dia, Começar agora, tarefa nova já com data de hoje, selo e atalho 0. |
| Hoje com os seus dados reais (Docker) | Sugeriu "Agendar consulta de rotina", atrasada desde 23/10, e mostrou 3 atrasadas. |
| Início automático | Atalho na Inicialização do Windows apontando para `servidor-oculto.vbs`, e Docker Desktop com AutoStart ligado. O container tem `restart: unless-stopped`. |

## 10. Sexta rodada: Diagnóstico e Primeiros passos

| Teste | Resultado |
| --- | --- |
| Testes automáticos | **352 de 352**. A seção [22] cobre: os 4 itens dos Primeiros passos, a abertura do Diagnóstico, gravar 5 s e mostrar o que o Whisper entendeu (com microfone simulado), marcar o passo, explicar o servidor, dispensar e o item no menu. |
| Diagnóstico no Docker real | IA conectada, Whisper small, ditado disponível. Com o microfone bloqueado, a mensagem é clara. |
| Voz pelo Diagnóstico até o Docker | Os 5 s do áudio de teste foram entendidos em 9,8 s: "Então, oferta de low ticket, quero o projeto Professores…". |
| Ainda depende de você | Testar com a sua voz e o seu microfone, colocar uma chave online e rodar o `atualizar-docker.cmd` no servidor. Os três estão no cartão Primeiros passos. |

## 11. Auditoria Lighthouse (Google), padrão de mercado

| Categoria | Antes | Depois |
| --- | --- | --- |
| Desempenho | 72 | **86** (a ferramenta simula um 4G lento; na rede local abre na hora) |
| Acessibilidade | 93 | **100** |
| Boas práticas | 100 | **100** |

Correções feitas:
- Contraste AA no âmbar ("Pendente" e "Média").
- Ordem dos títulos no painel de notificações.
- Nome acessível do sino passou a incluir o número que aparece nele.
- Compressão gzip do app, que caiu de 280 KB para cerca de 60 KB.
- A fonte agora carrega sem travar a primeira pintura da tela.

## 12. Limpeza

Tudo o que foi criado nos testes foi apagado pelo próprio app, usando Desfazer e Excluir aba. Os seus dados terminaram iguais ao início: 5 abas, 4 tarefas, 3 notas, 2 lançamentos e nenhum projeto. Nenhum vestígio de "TESTE" ficou no estado salvo no servidor. Os testes de IA rodaram num servidor separado, com dados temporários.
