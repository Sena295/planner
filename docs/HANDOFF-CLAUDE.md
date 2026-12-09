# Sena Planner — documento de handoff para evolução

## Contexto e objetivo

O **Sena Planner** é um organizador pessoal e profissional inspirado na liberdade do Notion, porém com uma interface mais direta e menos carregada. Ele concentra tarefas, agenda, finanças, notas e blocos de conteúdo.

O usuário é **Sena**, trabalha com dados, TI e performance de vendas. O produto precisa funcionar para vida pessoal e trabalho, em computador e celular, e futuramente sincronizar dados entre dispositivos pelo login.

Esta pasta contém o protótipo local funcional: `index.html`. É o ponto de partida visual e de navegação. A prioridade é deixá-lo sólido e pronto para uso amanhã, começando pela experiência local e pelos pontos de interação que faltam.

## Como abrir localmente

Arquivo principal: `D:\Syntra\sena-planner-prototype\index.html`.

Ele pode abrir por duplo clique. Para testar por um servidor local, executar na pasta do projeto:

```powershell
node preview-server.cjs
```

Depois acessar `http://127.0.0.1:8877`.

`preview-server.cjs` somente entrega o arquivo HTML. Ele não possui API, autenticação ou banco de dados.

## Estado atual da arquitetura

### Frontend

- Um único arquivo `index.html` contém estrutura HTML, CSS e JavaScript puro.
- Não há React, Vue, Tailwind, biblioteca de componentes ou sistema de build.
- Os ícones são SVGs inline de traço fino, definidos no objeto `iconPaths`. Não usar emojis em nenhuma parte da interface.
- O JavaScript usa renderização por string HTML: toda alteração chama `render()` e reconstrói a área de conteúdo.
- O estado principal está no objeto `state`.

### Persistência local

- Os dados são gravados com `localStorage` na chave `sena-plano-prototipo-v1`.
- Por isso, alterações persistem apenas no navegador e computador atuais.
- Tema, abas, tarefas, notas, lançamentos financeiros e blocos são salvos localmente.
- O painel de notificações abre apenas uma vez por sessão, controlado por `sessionStorage` na chave `sena-notifications-shown`.

### Backend

**Não existe backend nesta versão local.** Não há login, banco, usuários, sincronização, upload de arquivos, notificações push, envio de e-mail ou controle de acesso.

O backend futuro deve substituir a dependência em `localStorage`, preservando o comportamento visual já aprovado. Para uma entrega rápida, uma opção prática é Supabase (Auth + Postgres + Storage). Firebase também serve. Caso seja usado Node/Express ou outra solução, as entidades e endpoints abaixo continuam válidos.

## Modelo de dados atual

O estado inicial está na constante `seed` dentro de `index.html`.

```ts
type PlannerState = {
  theme: 'light' | 'dark'
  area: 'pessoal' | 'trabalho' | 'notes'
  period: 'semana' | 'mes' | 'ano'
  activeTabs: Record<'pessoal' | 'trabalho', string>
  tabs: {
    pessoal: string[]
    trabalho: string[]
  }
  tasks: Task[]
  notes: Note[]
  transactions: Transaction[]
  blocks: Record<string, Block[]> // chave: `${area}|${nomeDaAba}`
}

type Task = {
  id: number
  area: 'pessoal' | 'trabalho'
  tab: string
  title: string
  description: string
  requester: string
  owners: string[]
  dependents: string[]
  due: string // YYYY-MM-DD
  time: string // HH:MM
  status: 'Nova' | 'Pendente' | 'Em andamento' | 'Concluída'
  priority: 'Baixa' | 'Média' | 'Alta'
  category: string
}

type Note = { id: number; text: string; created: string }

type Transaction = {
  id: number
  title: string
  type: 'Entrada' | 'Saída'
  category: string
  amount: number
  date: string // YYYY-MM-DD
}

type Block = {
  id: number
  type: 'table' | 'text' | 'list' | 'checklist' | 'image' | 'link' | 'quote' | 'divider'
  title: string
  value: string
  checked?: boolean[]
}
```

## Visual e regras de design

### Direção visual

- Interface limpa e editorial, com bastante espaço em branco.
- Modo claro: fundo branco, superfícies brancas, linhas cinza claras, texto quase preto.
- Modo escuro: fundo `#111`, superfícies `#181818`, bordas `#343434`, texto claro.
- A cor só comunica informação: status e prioridade. A navegação não deve ficar azul nem ter gradientes chamativos.
- Sem emojis. Usar somente ícones SVG/Lucide/Feather no estilo outline, com espessura consistente.
- Bordas arredondadas discretas, sem aparência infantil ou excesso de sombras.
- Tipografia atual usa a fonte do sistema; pode ser refinada com Inter, Manrope ou Geist, mantendo legibilidade.

### Cores semânticas já aplicadas

| Elemento | Cor |
| --- | --- |
| Nova | azul |
| Pendente | amarelo/âmbar |
| Em andamento | roxo |
| Concluída | verde |
| Prioridade alta | vermelho |
| Prioridade média | amarelo/âmbar |
| Prioridade baixa | verde |

As cores devem funcionar em ambos os temas e sempre ter texto legível.

### Estrutura da página

1. **Barra lateral esquerda**
   - Marca `SENA`.
   - Áreas principais: Pessoal, Trabalho e Notes.
   - Ícones atuais: casa, maleta e nota.
   - Em telas pequenas, a barra lateral é substituída por uma barra fixa inferior.

2. **Cabeçalho**
   - Data atual.
   - Título: `Bem-vindo, Sena`.
   - Botão de tema com sol/lua.
   - Botão de sino com contador e popover de prioridades.

3. **Introdução e abas horizontais**
   - Pessoal: Atividades e Financeiro.
   - Trabalho: Agenda, Links e Textos.
   - O botão `＋` cria abas personalizadas.
   - Notes não apresenta abas.

4. **Conteúdo**
   - Quatro métricas: abertas, para hoje, alta prioridade e concluídas.
   - Tabela de tarefas por aba quando ela possui tabela.
   - Em Financeiro: resumo de entradas, saídas e saldo, seguido da tabela de tarefas.
   - Blocos livres são exibidos depois da tabela.

## Funcionalidades que já funcionam

### Áreas, abas e navegação

- Alternar entre Pessoal, Trabalho e Notes.
- Criar uma aba em Pessoal ou Trabalho pelo botão `＋`.
- Alternar a aba ativa.
- Alternar os filtros Semana, Mês e Ano. O filtro considera data atual até os próximos 7 dias, próximo mês ou próximo ano; ele não representa semana/mês/ano de calendário completos.
- Alternar tema claro/escuro.

### Tarefas

- Criar tarefa por `Nova tarefa`, `Adicionar` ou botão no rodapé da tabela.
- Editar tarefa ao clicar na linha da tabela ou pressionar Enter com a linha focada.
- Excluir tarefa dentro do modal de edição.
- Campos disponíveis: título, descrição, solicitante, categoria, múltiplos responsáveis, múltiplos dependentes, data, horário, status e prioridade.
- Responsáveis e dependentes usam texto separado por vírgulas e aparecem como avatares de iniciais.
- A lista é ordenada por prazo e horário dentro da aba atual.

### Notificações

- O sino mostra todas as tarefas não concluídas, ordenadas por prioridade (Alta, Média, Baixa), depois por data e horário.
- O popover exibe somente as primeiras cinco tarefas.
- Não há alertas do sistema operacional, envio de e-mail ou lembrete em segundo plano.

### Notes

- Salva uma nota livre e mostra as notas mais recentes.
- Se o texto contém data `DD/MM` ou `DD/MM/AAAA`, ou horário `HH:MM`, cria uma tarefa automaticamente em `Pessoal > Atividades`.
- A tarefa gerada recebe solicitante `Notes`, responsável `Sena`, categoria `Anotação`, status `Nova` e prioridade `Média`.
- Limitação: a extração usa regex simples. Uma data ou hora em qualquer contexto gera tarefa; não há prévia, confirmação, seleção de destino, recorrência ou entendimento robusto de linguagem natural.

### Blocos

O botão `Adicionar bloco` permite criar:

- tabela;
- texto;
- lista;
- checklist;
- imagem por URL pública;
- link por URL pública;
- destaque/citação;
- divisor.

Checklists preservam os itens marcados. Imagens e links exigem URL iniciada por `http://` ou `https://`. Não há upload local de imagem, edição, reordenação ou remoção de blocos.

### Financeiro

- Cria lançamento de entrada ou saída com descrição, valor, categoria e data.
- Calcula entradas, saídas e saldo do mês atual.
- Mostra lançamentos apenas do mês atual.
- Não há edição, exclusão, recorrência, contas, cartões, metas, gráficos ou exportação.

## Lacunas e melhorias necessárias — prioridade para amanhã

### P0 — corrigir antes de considerar pronto

1. **Menu de contexto `...` para abas**
   - Todo tab deve exibir `...` ao passar o mouse ou quando estiver ativo.
   - Ao clicar, abrir menu acessível com: Renomear, Duplicar (opcional), Excluir.
   - As abas padrão devem poder ser renomeadas/excluídas somente se o produto permitir; recomendação: permitir com confirmação, exceto manter uma aba obrigatória por área.
   - Antes de excluir, exibir confirmação com impacto: remover tarefas e blocos associados ou mover para outra aba.
   - Melhor UX: modal de exclusão com um select `Mover conteúdo para` e opção `Excluir conteúdo definitivamente`.
   - Ao excluir a aba ativa, selecionar a primeira aba restante.
   - Se a área ficar sem abas, criar automaticamente uma nova aba vazia ou impedir a exclusão da última.

2. **Menu de contexto para blocos**
   - Cada bloco precisa de `...`: editar, duplicar, mover para cima, mover para baixo, remover.
   - A tabela de tarefas é um bloco especial: apagar deve exigir confirmação, porque tarefas podem existir vinculadas à aba.

3. **Persistência segura para produção**
   - O protótipo local continua útil, mas não atende ao objetivo de abrir o mesmo conteúdo em computadores diferentes.
   - Implementar login por e-mail/senha ou magic link, dados por usuário e sincronização.
   - Manter uma cópia local ou cache para evitar perda em instabilidade de rede.

4. **Fluxos de edição completos**
   - Financeiro: editar e excluir lançamento.
   - Notes: editar, excluir e converter manualmente uma nota em tarefa.
   - Blocos: editar, excluir, reordenar.
   - Abas: renomear e excluir.

5. **Remover a frase de protótipo da interface**
   - Hoje existe no rodapé: `Protótipo local: suas alterações ficam neste navegador...`.
   - Retirar na experiência final ou transformar em indicador de sincronização discreto.

### P1 — muito importante para a experiência

1. **Rich text e comando `/` ou `@`**
   - O pedido original era inserção de blocos por comando dentro da página, semelhante ao Notion.
   - A implementação atual usa modal de escolha de bloco e não tem editor rich text real.
   - Implementar editor por blocos usando Tiptap, Lexical ou BlockNote. Tiptap é uma escolha simples para React; BlockNote é a aproximação mais rápida do comportamento Notion.
   - Manter blocos existentes e dar suporte a título, parágrafo, checklist, tabela, imagem, link, citação, divisor e lista.

2. **Tabela configurável**
   - A tabela atual tem colunas fixas.
   - Permitir ocultar, mostrar, renomear, reordenar e adicionar propriedades/colunas.
   - Tipos recomendados: texto, seleção, múltipla seleção, pessoa, data/hora, status, prioridade, URL, checkbox, número/moeda e fórmula futura.
   - Criar menu `...` no cabeçalho de cada coluna.

3. **Filtros, ordenação e busca**
   - Busca por título, descrição, pessoa e categoria.
   - Filtros por status, prioridade, responsável, solicitante, categoria, data e aba.
   - Ordenação configurável, inclusive por prioridade, prazo e criação.
   - Salvar as preferências de visualização por aba.

4. **Notes com confirmação inteligente**
   - Ao detectar uma data/hora, mostrar: “Criar tarefa?” com título editável, destino, data, horário e prioridade.
   - Não criar tarefa automaticamente sem dar opção de cancelar.
   - Reconhecer expressões em português: hoje, amanhã, sexta, próxima semana, às 14h, 14:30.

5. **Agenda útil**
   - Hoje `Agenda` é apenas uma aba de tabela.
   - Criar visualizações lista, calendário mensal e agenda diária/semanal, todas olhando para as mesmas tarefas.

### P2 — evolução após o núcleo

- Drag and drop para abas, blocos e tarefas.
- Tarefas recorrentes.
- Subtarefas e dependências entre tarefas reais.
- Anexos com upload e prévia.
- Dashboard com gráficos de produtividade e financeiro.
- Exportar/importar JSON, CSV e backup.
- Compartilhar área ou aba com permissões de visualização/edição.
- PWA/offline e notificações push para tarefas próximas.
- Atalhos de teclado, incluindo `N` para tarefa e `/` para abrir o menu de blocos.
- Acessibilidade completa: foco em modais, navegação por teclado, `aria-label`, contraste e leitores de tela.

## Recomendações visuais específicas

1. O botão `＋` não deve ser texto largo nem usar emoji; usar ícone SVG de plus com tooltip “Nova aba” ou “Adicionar”.
2. Colocar `...` em tabs, blocos, linhas de tarefa e lançamentos financeiros. Ícone SVG `MoreHorizontal`, não três caracteres de ponto se quiser manter coerência visual.
3. No hover de tab, revelar o menu sem aumentar a altura da barra.
4. No mobile, menus de `...` devem abrir como bottom sheet, não popover pequeno.
5. Destacar a aba ativa com linha inferior e cor de texto, sem bloco colorido forte.
6. A tabela deve ter cabeçalho fixo em listas longas e largura responsiva; em celular, usar cartões ou visualização horizontal bem controlada.
7. Trocar os avatares de iniciais genéricos por chips com nome quando houver espaço ou por tooltip acessível.
8. Criar estados vazios específicos para cada aba: “Sem tarefas”, “Sem lançamentos”, “Sem blocos” e CTAs diretos.
9. Quando salvar ou sincronizar, usar indicador discreto “Salvo agora” em vez de mensagens repetitivas.

## Proposta de backend mínimo

### Autenticação

- Registro/login por e-mail e senha, com recuperação de senha.
- Alternativa preferível: magic link por e-mail para reduzir fricção.
- Cada dado deve ser isolado por `user_id` no servidor, nunca confiando no id recebido do navegador.

### Entidades de banco

- `users`: id, nome, e-mail, avatar, timezone, created_at.
- `spaces`: id, user_id, nome (`Pessoal`/`Trabalho`), posição.
- `tabs`: id, space_id, nome, ícone, posição, created_at, updated_at.
- `tasks`: id, user_id, tab_id, título, descrição, solicitante, status, prioridade, categoria, data, horário, posição, created_at, updated_at, completed_at.
- `task_people`: task_id, pessoa_id/nome, papel (`responsável` ou `dependente`). Para MVP, nome textual já é aceitável; para colaboração, criar `people` e relacionamentos.
- `notes`: id, user_id, texto, created_at, updated_at, converted_task_id opcional.
- `blocks`: id, tab_id, tipo, título, conteúdo JSON, posição, created_at, updated_at.
- `transactions`: id, user_id, tab_id opcional, tipo, título, categoria, valor, data, created_at, updated_at.
- `attachments`: id, user_id, block_id/task_id, storage_path, mime_type, nome, tamanho.
- `notification_preferences`: user_id, antecedência, push_enabled, e-mail_enabled.

### Endpoints mínimos (se não usar SDK do Supabase diretamente)

```text
POST   /auth/register
POST   /auth/login
POST   /auth/logout
GET    /me

GET    /spaces
GET    /tabs?spaceId=
POST   /tabs
PATCH  /tabs/:id
DELETE /tabs/:id?moveContentTo=

GET    /tasks?tabId=&filters=
POST   /tasks
PATCH  /tasks/:id
DELETE /tasks/:id

GET    /notes
POST   /notes
PATCH  /notes/:id
DELETE /notes/:id
POST   /notes/:id/convert-to-task

GET    /blocks?tabId=
POST   /blocks
PATCH  /blocks/:id
DELETE /blocks/:id
POST   /blocks/reorder

GET    /transactions
POST   /transactions
PATCH  /transactions/:id
DELETE /transactions/:id

POST   /uploads
```

### Requisitos de segurança

- Senhas com hash forte (Argon2 ou bcrypt); nunca salvar senha em texto.
- Sessão segura por cookie HttpOnly/Secure/SameSite ou tokens bem gerenciados.
- Verificar `user_id` em toda leitura e mutação.
- Validar entrada no servidor, inclusive tamanho de texto, URLs e valores financeiros.
- Limitar tentativas de login e usar recuperação de senha segura.
- Fazer backup/exportação do conteúdo do usuário.

## Critérios de aceite para amanhã

O produto estará pronto para demonstração e uso quando:

1. Pessoal, Trabalho e Notes funcionarem sem recarregar a página.
2. Abas puderem criar, renomear e excluir pelo menu `...`, com confirmação e tratamento do conteúdo associado.
3. Tarefas puderem criar, editar e excluir, com os campos atuais preservados.
4. Blocos e lançamentos financeiros puderem criar, editar e excluir.
5. Não houver emojis; apenas ícones de traço.
6. Claro e escuro estiverem visualmente coerentes.
7. Desktop e celular estiverem navegáveis.
8. O estado não se perder ao recarregar a página.
9. Se a entrega incluir login, os dados do mesmo usuário aparecerem em mais de um dispositivo.
10. O visual não exibir plano, assinatura ou outros elementos de plataforma.

## Observações importantes para quem vai implementar

- Não descartar a base sem necessidade: o protótipo tem boa parte dos fluxos e regras de negócio em JavaScript simples.
- Para crescer com segurança, migrar gradualmente para React + TypeScript, separando componentes, estado e chamadas de API.
- Priorizar os menus `...` e operações de remoção/edição antes de adicionar novas telas.
- Sempre confirmar ações destrutivas e explicar o destino de tarefas/blocos quando uma aba for apagada.
- Não reintroduzir emojis, azul dominante, cards excessivos ou aparência de dashboard genérico.
- O produto deve continuar parecendo uma ferramenta pessoal, silenciosa e prática.
