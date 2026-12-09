# Atlas ↔ Sena Planner: guia de integração

Para o Carlos e para qualquer IA ou dev que mexa no Atlas (`Voip Team\atlas`). Escrito em 26/10/2026, depois de ler o `atlas/planner_bridge.py` e testar a integração nova de ponta a ponta.

## ✅ Situação: ponte v3 instalada em 26/10/2026

- `Voip Team/atlas/planner_bridge.py` agora é a v3, tanto na cópia local (`.gemini/antigravity/scratch/Main - Pessoal/Voip Team`) quanto na de rede. A v2 ficou em `atlas/planner_bridge.v2-backup-20261026.py`.
- `data/atlas_config.json` ganhou `"paths": {"planner_url": "http://127.0.0.1:8877"}`. O original ficou em `data/atlas_config.v2-backup-20261026.json`.
- O Atlas deste PC foi reiniciado e testado **ao vivo** pela API dele (porta 8890, sem voz). Passou em 6 de 6:
  - "anota no planner: … amanhã às 9h" virou tarefa real no Planner para 27/10 às 09:00, com solicitante Atlas;
  - "o que eu tenho hoje no planner" respondeu com os dados reais;
  - excluir pelo nome funcionou, e os seus dados voltaram a 4 tarefas.
- **Novas habilidades de voz, também instaladas em 26/10:**
  - "Atlas, **planeja meu dia** no planner": a IA do Planner monta a agenda, o Atlas fala o resumo e os horários entram no Planner. Depois do fim do dia (19:00), ele planeja **amanhã** a partir das 08:00.
  - "Atlas, **o que eu fiz hoje** no planner?": diz as tarefas concluídas hoje e o tempo de cronômetro, com o projeto em que você mais trabalhou.
  - "Atlas, **quem eu estou esperando** no planner?": lista as tarefas em "Aguardando" e de quem.
  - Funções novas na ponte: `plan_day()`, `what_i_did_today()` e `waiting_list()`. No Planner entraram o pedido `agendar` (`{alvo, prazo, hora, estimativaMin}`) e o bloco `feitoHoje` no `/api/atlas/resumo`.
  - Testes:
    - com a IA real num servidor isolado, as 4 habilidades passaram (às 20:53 planejou o dia seguinte: 10:00, 14:00 e 18:30, com os horários aplicados);
    - ao vivo pelo Atlas, com os seus dados e só leitura, passaram 3 de 3;
    - as suítes anteriores continuaram passando (15 de 15 e 19 de 19), e o Planner foi a 360 de 360.
- **Para voltar à v2:** copie o `planner_bridge.v2-backup-20261026.py` por cima do `planner_bridge.py` e reinicie com `Atlas - Encerrar.vbs` e depois `Atlas.vbs`.

## 1. O que estava errado na ponte antiga (`atlas/planner_bridge.py`, v2)

| Problema | Consequência |
| --- | --- |
| Escreve direto em `\\192.168.1.13\...\Planner\sena-planner-data.json` (config `paths.planner_dir`) | O Planner novo (pasta **Planner Agent**, no Docker) lê `Planner Agent\dados\sena-planner-data.json`. **Nada do que o Atlas grava aparece.** |
| Grava o estado inteiro do arquivo | O app aberto no navegador também grava o estado inteiro. Um apaga o outro: **perda de dados**. |
| Se não acha o arquivo, cria e **salva dados de exemplo** ("Agendar consulta de rotina", "Atualizar dashboard de vendas"…) | Dados falsos entram como se fossem seus. As 4 tarefas que estão hoje no Planner vieram daí. |
| `add_task` sem horário põe o horário de agora | Tarefas com horários aleatórios. |
| `PUBLIC_PLANNER_URL` aponta para `chatgpt.site` | "Atlas, abre o Planner" abre o endereço antigo. |

## 2. A solução: `planner_bridge_v3.py` (nesta pasta)

É uma **troca direta**: tem as mesmas funções e os mesmos retornos que o `brain.py`, o `server.py` e o `mentor_engine.py` já importam:

`PUBLIC_PLANNER_URL, add_task, complete_task, delete_task, add_note, add_transaction, get_planner_summary, load_planner_state, parse_and_execute`

A diferença é que ela conversa pela **API do Planner**, e não pelo arquivo:
- **Leitura:** `GET /api/atlas/resumo` (resumo pronto para falar) e `GET /api/state` (estado completo, só leitura).
- **Escrita:** `POST /api/atlas/acoes` (caixa de entrada). O Planner aberto busca os pedidos a cada 10 s e aplica com a mesma lógica dos botões, então ninguém sobrescreve ninguém. Se nenhum Planner estiver aberto, os pedidos esperam e entram assim que ele abrir.
- **Planner desligado:** os pedidos vão para `data/planner_fila.json` e seguem sozinhos na próxima chamada, ou ao chamar `enviar_pendentes()`.
- **`save_planner_state` foi desativada de propósito** (só registra um aviso).
- **Nunca cria dados de exemplo.**

O que é novo para o Atlas:

| Função | O que faz |
| --- | --- |
| `capture(texto)` | Manda texto livre (ditado, ideia, link) para a IA do Planner montar abas, projetos e tarefas. O servidor já deixa o plano pronto, e o app aplica com histórico e "Desfazer". |
| `start_timer(alvo)` / `stop_timer()` | Liga e para o cronômetro de uma tarefa. |
| `get_planner_summary()` | Mantém as chaves antigas e acrescenta `next_task`, `doing_now`, `overdue_*`, `waiting_*`, `projects` e `inbox`. |
| `request_status(id)` | Diz se um pedido está pendente, aplicado ou se falhou (com o motivo). |
| `add_task(..., tab=, project=, next_step=, estimate_min=, waiting_for=)` | Campos extras opcionais. |

Voz (`parse_and_execute`) — além do que já entendia, agora entende:
- "o que eu tenho hoje / por onde começo / o que está atrasado" → responde com o que está em andamento, a agenda de hoje, as atrasadas e a sugestão de onde começar;
- "começa a tarefa X" e "para o cronômetro";
- contexto longo, "projeto…", "quero montar…" ou link → `capture`, e a IA organiza.

### Como trocar (2 minutos)

1. Faça backup de `Voip Team\atlas\planner_bridge.py`.
2. Copie `docs\atlas\planner_bridge_v3.py` por cima dele, com o nome `planner_bridge.py`.
3. Em `Voip Team\data\atlas_config.json`, dentro de `"paths"`, acrescente:
   `"planner_url": "http://127.0.0.1:8877"` (o Docker deste PC). Se for usar o atalho "Abrir Planner com IA", que roda sem Docker na porta 8878, use `"http://127.0.0.1:8878"`. O `planner_dir` antigo pode ficar, porque não é mais usado.
4. Reinicie o Atlas (`Atlas - Encerrar.vbs` e depois `Atlas.vbs`).
5. Teste: "Atlas, o que eu tenho hoje no planner?" e "Atlas, anota no planner: revisar contrato amanhã às 15h".

Os testes desta ponte (15 de 15 passando, rodados contra o Planner e a IA de verdade) estão descritos na seção 5.

## 3. API do Planner para o Atlas

Base: `http://127.0.0.1:8877`. As rotas não têm senha porque só respondem neste computador. Pela rede, a porta 9003 do servidor passa pelo Caddy, que pede senha.

### `POST /api/atlas/acoes` (mandar pedidos)
```json
{ "origem": "atlas", "acoes": [
  { "tipo": "tarefa", "dados": { "titulo": "Revisar contrato", "prazo": "2026-10-27", "hora": "15:00", "area": "trabalho",
                                 "aba": "Agenda", "projeto": "", "prioridade": "Alta", "proximoPasso": "Abrir o PDF", "estimativaMin": 45 } },
  { "tipo": "nota", "dados": { "texto": "Ideia: …" } },
  { "tipo": "lancamento", "dados": { "titulo": "Uber", "valor": 27.9, "tipo": "Saída", "categoria": "Transporte" } },
  { "tipo": "concluir", "dados": { "alvo": "id-da-tarefa ou parte do título" } },
  { "tipo": "excluir",  "dados": { "alvo": "…" } },
  { "tipo": "iniciar",  "dados": { "alvo": "…" } },
  { "tipo": "parar",    "dados": {} },
  { "tipo": "captura",  "dados": { "texto": "quero montar um projeto de…" } }
]}
```
Resposta: `{ "ok": true, "ids": ["atl-…"], "recusados": [], "plannerAberto": true, "entra": "em segundos" }`

### Demais rotas

| Rota | Para quê |
| --- | --- |
| `GET /api/atlas/acoes?id=atl-…` | Situação do pedido: `pendente`, `aplicada` ou `falhou`, com `resultado`. |
| `GET /api/atlas/resumo` | `totais`, `proxima`, `fazendoAgora`, `hojeLista`, `atrasadasLista`, `aguardandoLista`, `projetos`, `notasRecentes`, `inbox`. |
| `GET /api/state` | Estado completo do Planner. **Só leitura**: não use `PUT` de fora. |
| `POST /api/captura/plano` `{texto, contexto}` | Só devolve o plano da IA, sem aplicar nada. |
| `POST /api/voz/trecho` (áudio) | Transcreve com o Whisper do Planner. O Atlas já tem o dele, mas pode usar este. |
| `GET /api/voz/log?n=30` | Últimos trechos de voz transcritos (tamanho, duração, tempo, erro; sem o texto falado). Bom para o Atlas saber se a voz do Planner está saudável. |
| `GET /api/ia/status` | Motores de IA e de voz disponíveis. |

Os pedidos ficam em `Planner Agent\dados\inbox.json` (últimos 500).

## 4. Ideias para as próximas integrações (para conversarmos)

- **Mentor do Atlas usando `next_task` e `projects`:** o `mentor_engine` já fala de "risco de abandono". Com o resumo novo, ele pode citar a próxima ação real do projeto e ligar o cronômetro com um "sim".
- **Bom dia do Atlas:** juntar o `MorningDigest` com o "Planejar meu dia" do Planner (`POST /api/planejar`).
- **"Atlas, o que eu fiz hoje?":** somar o tempo do cronômetro por projeto (o dado já existe em `timeLog` de cada tarefa).
- **Aguardando:** o Atlas pode cobrar sozinho quem você está esperando (`aguardandoLista`), com aprovação antes de mandar qualquer mensagem.

## 5. Como foi testado

**No Planner:** a seção [23] de `tests/test.cjs` cobre os 8 tipos de pedido, o caso de alvo inexistente e a limpeza. O total é de **359 de 359**.

**Ponte contra o servidor real** (Planner aberto, Claude respondendo). Passaram **15 de 15**:
- resumo;
- tarefa, nota e lançamento;
- "começa a tarefa", "o que eu tenho hoje", "para o cronômetro", concluir pelo nome;
- tarefa inexistente;
- captura longa organizada pela IA (plano feito no servidor, uma chamada só);
- fila local com o Planner desligado;
- proteção do `save_planner_state`.

**Dentro do pacote do Atlas**: cópia do `atlas/` com o `config.py` e o `atlas_config.json` reais e o **mesmo Python do Atlas** (`pythoncore-3.14`). Passaram **19 de 19**:
- Todas as importações de `brain.py`, `server.py` e `mentor_engine.py` existem na v3.
- O `planner_url` vem do `atlas_config.json`.
- As chamadas idênticas às rotas `/api/planner/*` do `server.py` funcionam, inclusive `res['task']['title']` e `res['deleted']['title']`.
- O `load_planner_state()['tasks']` do Mentor funciona.
- As frases que o `brain.py` encaminha funcionam.

O `brain.py` e o `server.py` **não** foram importados de propósito: isso criaria os motores do Atlas, e o Mentor escreveria na memória real dele na rede.

### O que os testes encontraram e já está corrigido
1. **"anota no planner: ligar para o banco amanhã às 10h" virava nota, e não tarefa**, porque "a*nota no planner*" contém "nota no planner". O bug **existia também na v2**. Agora "nota" e "ideia" só contam como palavras inteiras.
2. **"no planner" sobrava no texto** ("almoço no planner", "No planner: ideia…"), também herdado da v2. Agora sai de qualquer ponto da frase.
3. **Corrida de tempo:** o app confirmava "aplicada" antes de salvar no servidor, então uma consulta logo em seguida ainda não enxergava a mudança. Agora o app salva primeiro e confirma depois: "aplicada" garante que o Atlas já vê.
