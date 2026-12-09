# Sena Planner v2 — o que mudou

Continua sendo um `index.html` único, sem framework e sem build obrigatório para usar.
A diferença é que o arquivo agora é **gerado** a partir de `src/`, para o código ficar legível.

## Como abrir no dia a dia

Duplo clique em **`D:\Syntra\Sena Planner.lnk`** (ou no `Sena Planner.cmd` ao lado).
Ele sobe o servidor local se precisar e abre `http://127.0.0.1:8877` no navegador.

Abra sempre por esse endereço. O `index.html` também abre por duplo clique, mas o
navegador trata `file://` como outro lugar: nesse modo o app aparece **vazio**, porque
os seus dados ficam guardados no endereço `127.0.0.1:8877`.

## Como desenvolver

```powershell
npm start        # gera o index.html e sobe http://127.0.0.1:8877
npm test         # gera e roda 212 verificações funcionais em DOM real (jsdom)
npm run shots    # gera capturas de tela das telas principais em shots/
```

O `npm test` precisa do jsdom (`npm install`), usado só no teste — o app não depende
de nada externo.

## Estrutura

| Arquivo | Papel |
| --- | --- |
| `src/extra.css` | camada de estilos nova, sobre o CSS aprovado do protótipo |
| `src/body.html` | markup fixo da página |
| `src/app-core.js` | estado, migração, datas, menus, leitura de português |
| `src/app-render.js` | renderização de abas, tabela, calendário, dia, blocos, finanças, notas |
| `src/app-dialogs.js` | janelas de tarefa, aba, bloco, lançamento, nota, filtros, colunas |
| `src/app-events.js` | cliques, menus de contexto, arrastar e soltar, atalhos |
| `build.cjs` | junta tudo em `index.html`, preservando o CSS aprovado |
| `test.cjs` | percorre os fluxos clicando de verdade no DOM |
| `index-v1.backup.html` | a versão anterior, intacta |

Editar `index.html` na mão funciona, mas o próximo `build` sobrescreve. Mexa em `src/`.

## Mudança de modelo de dados

Antes as abas eram textos (`"Atividades"`) e as tarefas apontavam para o nome da aba —
por isso renomear quebrava o vínculo e a tabela só existia em abas com nome fixo.

Agora cada aba é um objeto com `id` próprio, e tarefas e blocos apontam para esse id:

```js
tabs.pessoal = [{ id, name, icon, table, finance }]
tasks = [{ id, area, tabId, ... }]
blocks = { [tabId]: [...] }
views  = { [tabId]: { mode, search, filters, sort, columns, day, calMonth } }
```

A chave do `localStorage` passou a ser `sena-planner-v2`. Os dados da versão anterior
(`sena-plano-prototipo-v1`) são **migrados automaticamente** na primeira abertura, com
abas, tarefas, notas, lançamentos, blocos, tema e aba ativa preservados. O backup antigo
continua no navegador, intocado.

## O que foi resolvido (era P0)

- **Menu `...` em toda aba** — renomear (com ícone), duplicar, mover para os lados,
  ativar/remover a tabela de tarefas e excluir. A última aba de uma área não pode ser
  excluída.
- **Excluir aba com destino do conteúdo** — a janela mostra quantas tarefas e blocos
  existem e deixa escolher entre mover para outra aba ou apagar em definitivo.
- **Menu `...` em todo bloco** — editar, duplicar, mover para cima/baixo, remover.
  A tabela de tarefas é tratada como bloco especial: remover avisa que as tarefas ficam
  salvas e voltam se a tabela for reativada.
- **Fluxos completos de edição** — lançamento financeiro e anotação agora editam e
  excluem; tarefa ganhou menu de linha (editar, concluir, duplicar, adiar, excluir).
- **Frase de protótipo removida**, substituída por um discreto “Salvo às HH:MM”.

## O que foi acrescentado (era P1/P2)

- **Busca, filtros e ordenação por aba**, com chips do que está ativo e preferências
  salvas separadamente em cada aba.
- **Colunas configuráveis** — mostrar, ocultar e reordenar; menu no cabeçalho de cada
  coluna; ordenação clicando no título.
- **Três visões da mesma aba** — lista, calendário mensal e agenda do dia.
- **Notes com confirmação** — nada vira tarefa sozinho. O texto é lido em português
  (“hoje”, “amanhã”, “depois de amanhã”, “sexta”, “próxima semana”, “em 3 dias”,
  “às 14h”, “14h30”, “25/12/2026”) e a janela mostra título, destino, data e hora para
  você confirmar ou cancelar.
- **Conclusão em um clique** na tabela e na visão do dia, com tarefas em atraso
  destacadas em vermelho e contadas no cabeçalho.
- **Arrastar e soltar** abas e blocos.
- **Backup** — exportar e importar JSON pelo menu `...` do topo.
- **Atalhos**: `N` nova tarefa, `/` busca, `T` tema, `1` `2` `3` áreas, `Enter` abre a
  linha em foco, `Esc` fecha. `?` mostra a lista.
- **Tarefas que se repetem** — o campo **Repete** cobre: todo dia; dias úteis (seg a
  sex); em dias escolhidos da semana (Qua e Qui, por exemplo); a cada X dias; todo mês
  num dia fixo, inclusive “último dia do mês”; todo mês numa semana (“toda última
  sexta”, “toda primeira segunda”); e todo ano na mesma data. Todas aceitam intervalo
  (“a cada 2 semanas”, “a cada 3 meses”) e uma data final opcional em **Repetir até**,
  que encerra a repetição sozinha. Dia 31 cai no último dia dos meses curtos e volta a
  31 no mês seguinte; 29/02 vira 28/02 em ano comum. A tarefa marcada assim volta a
  aparecer **aberta** quando o ciclo vira, e o dia cumprido fica guardado: o diálogo mostra
  “cumprida X das últimas 7 vezes”, com um ponto por ocorrência (só os dias em que ela era esperada). Um dia não cumprido apenas
  não entra no histórico — nada se acumula como atraso. Tarefas sem repetição continuam
  concluídas para sempre. O atalho “Repetir toda semana neste dia” está no menu `...` da linha, e o
  card passou a mostrar **Concluídas hoje**.
- **Estados vazios próprios** para cada situação, com ação direta.
- **Celular**: os menus `...` abrem como bottom sheet e ficam sempre visíveis.

## Manual BDA

Quarta área da barra lateral, abaixo de Notes. Mostra o arquivo
`Painel - Manual das Agências.html` gerado pelo `Dashboard Agencias.py`, dentro do
app, com os filtros e abas do painel funcionando normalmente.

O servidor local expõe três rotas para isso:

| Rota | Para quê |
| --- | --- |
| `GET /api/manual` | diz onde está o painel, o tamanho e a hora da última geração |
| `GET /manual/painel.html` | entrega o painel, sem cache |
| `POST /api/manual/config` | grava em `config.json` o caminho informado pela tela |
| `POST /api/manual/gerar` | roda o `Dashboard Agencias.py` e devolve o que ele imprimiu |

O botao **Gerar painel** roda o `Dashboard Agencias.py` sem sair do app: o servidor
chama o Python, espera terminar (limite de 3 minutos), mostra o relato do script numa
caixa embaixo e ja troca o painel pela versao nova. Se o script falhar, aparece o erro
e o traceback, e o painel antigo continua na tela. O botao so aparece quando o `.py`
e encontrado junto do painel.

A tela pergunta ao servidor a cada 4 segundos se o arquivo mudou (só enquanto a área
está aberta e a janela visível). Quando você roda o `Dashboard Agencias.py`, o painel
é regerado e a tela troca sozinha pela versão nova, avisando por um toast — sem F5.

O caminho é procurado nesta ordem: `config.json` →
`D:\Syntra\0. Manual das Agências\Dashboard\` → `..\0. Manual das Agências\Dashboard\`
→ `Manual BDA\` dentro da instalação. Não achando, a área explica o que fazer e
oferece um campo para colar o caminho, que fica salvo.

Também dá para abrir direto numa área pelo endereço: `#manual`, `#pessoal`,
`#trabalho`, `#notes`. O atalho de teclado `4` leva ao Manual BDA.

## Levar para outro computador

```powershell
npm run empacotar     # gera instalador/SenaPlanner-Instalador.zip
```

No outro computador: descompactar e rodar `instalar.cmd`. Ele copia o app para
`%LOCALAPPDATA%\Sena Planner`, cria atalhos na Área de Trabalho e no Menu Iniciar,
e avisa se não achar Node nem Python. Não precisa de administrador nem mexe no
registro. `instalar.cmd "D:\OutraPasta" /auto` instala em outro lugar sem perguntas.

O pacote traz **dois servidores**: `preview-server.cjs` (Node) e `servidor.py`
(Python, só biblioteca padrão). O atalho usa o que existir na máquina — assim o app
funciona em computador que só tenha um dos dois.

Os dados **não** vão junto: eles moram no navegador. Para levar, exporte o backup
JSON pelo menu `...` no computador atual e importe no novo.

## O que continua pendente

- **Login e sincronização entre dispositivos.** Os dados seguem no navegador. Esse passo
  precisa de uma decisão sua (Supabase, Firebase ou backend próprio) e de credenciais;
  o modelo de dados já está no formato certo para virar tabelas. Até lá, o backup em
  JSON cobre a troca de máquina.
- Rich text com comando `/` dentro da página (hoje os blocos são criados por janela).
- Subtarefas e anexos.
