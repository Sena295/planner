/* ============================================================
   Sena Planner — renderização
   ============================================================ */
const initials = name => name.split(/\s+/).map(x => x[0] || '').slice(0, 2).join('').toUpperCase();
const people = names => names?.length
  ? `<div class="people">${names.slice(0, 3).map(n => `<span class="person" title="${esc(n)}">${esc(initials(n))}</span>`).join('')}${names.length > 3 ? `<span class="person-more">+${names.length - 3}</span>` : ''}</div>`
  : '—';
const pill = (label, cls) => `<span class="pill ${cls}">${esc(label)}</span>`;
const repeatChip = t => (!t.repeat || t.repeat === 'nao') ? ''
  : `<span class="repeat-chip" title="${esc(repeatLabel(t))} · cumprida ${streak(t, 7)} das últimas 7 vezes">${icon('repeat')}${esc(repeatLabel(t))}</span>`;
const ghost = (action, id, title, ico = 'more') =>
  `<button type="button" class="ghost-button" data-${action}="${esc(id)}" title="${esc(title)}" aria-label="${esc(title)}" aria-haspopup="menu">${icon(ico)}</button>`;

function render() {
  document.documentElement.dataset.theme = state.theme;
  $('#themeButton').innerHTML = icon(state.theme === 'light' ? 'moon' : 'sun');
  $('#themeButton').setAttribute('aria-label', state.theme === 'light' ? 'Ativar modo escuro' : 'Ativar modo claro');
  $$('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));
  $('#newTaskButton').innerHTML = `${icon('plus')}<span>Nova tarefa</span>`;
  $('#todayLabel').textContent = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  $$('.side-link,.mobile-bar button').forEach(b => b.classList.toggle('active', b.dataset.area === state.area));
  const TITULOS = {
    pessoal: ['Seu planejamento pessoal', 'Atividades, finanças e planos em um só lugar.'],
    trabalho: ['Seu espaço de trabalho', 'Prioridades de dados, TI e performance de vendas.'],
    notes: ['Suas anotações', 'Capture ideias e transforme compromissos em tarefas.'],
    bda: ['Tracking Week', 'Calendário de semanas — sexta a quinta.'],
    agentes: ['Seus agentes', 'Eles leem o Planner, preparam o trabalho e você aprova.'],
    hoje: ['Hoje', 'O que fazer agora, a agenda do dia, o que está atrasado e quem você está esperando.'],
    captura: ['Captura', 'Fale, cole um link ou jogue um contexto. O agente monta abas, projetos e tarefas sozinho.']
  };
  const [titulo, subtitulo] = TITULOS[state.area] || TITULOS.pessoal;
  $('#sectionTitle').textContent = titulo;
  $('#sectionSubtitle').textContent = subtitulo;
  $('#newTaskButton').classList.toggle('hidden', ['notes', 'bda', 'agentes', 'captura'].includes(state.area));
  renderTabs();
  if (state.area === 'notes') renderNotes();
  else if (state.area === 'bda') renderBdaAg();
  else if (state.area === 'agentes') renderAgentes();
  else if (state.area === 'captura') renderCaptura();
  else if (state.area === 'hoje') renderHoje();
  else renderWorkspace();
  atualizarBadgeAgentes();
  atualizarBadgeCaptura();
  renderTimerChip();
  if (ditado) atualizarBotoesDitado();   /* o botão recriado já volta "gravando" */
  atualizarBadgeHoje();
  renderNotifications();
  save();
}

function renderTabs() {
  const row = $('#tabsRow');
  const semAbas = ['hoje', 'notes', 'bda', 'agentes', 'captura'].includes(state.area);
  row.classList.toggle('hidden', semAbas);
  if (semAbas) { row.innerHTML = ''; return; }
  const active = currentTabId();
  row.innerHTML = areaTabs().map(tab => `
    <div class="tab-wrap ${tab.id === active ? 'active' : ''}" data-tab-wrap="${tab.id}" draggable="true">
      <button class="tab ${tab.id === active ? 'active' : ''}" role="tab" aria-selected="${tab.id === active}" data-tab="${tab.id}">${icon(tab.icon)} ${esc(tab.name)}</button>
      <button type="button" class="tab-menu" data-tab-menu="${tab.id}" title="Opções da aba ${esc(tab.name)}" aria-label="Opções da aba ${esc(tab.name)}" aria-haspopup="menu">${icon('more')}</button>
    </div>`).join('') +
    `<button class="tab tab-add" id="addTabButton" title="Nova aba" aria-label="Nova aba">${icon('plus')}</button>`;
}

function renderWorkspace() {
  const tab = currentTab();
  if (!tab) { $('#content').innerHTML = ''; return; }
  const v = viewOf(tab.id);
  const areaOpen = state.tasks.filter(t => t.area === state.area && t.status !== 'Concluída');
  const high = areaOpen.filter(t => t.priority === 'Alta').length;
  const today = areaOpen.filter(t => t.due === todayISO()).length;
  const late = areaOpen.filter(isOverdue).length;
  const done = state.tasks.filter(t => t.area === state.area && doneToday(t)).length;
  const repetidas = state.tasks.filter(t => t.area === state.area && t.repeat && t.repeat !== 'nao').length;
  const metrics = `<div class="overview">
    <div class="metric"><div class="metric-label">Tarefas abertas</div><div class="metric-value">${areaOpen.length}</div><div class="metric-foot">Nesta área</div></div>
    <div class="metric"><div class="metric-label">Para hoje</div><div class="metric-value">${today}</div><div class="metric-foot">${late ? `<strong>${late} em atraso</strong>` : 'Nenhuma em atraso'}</div></div>
    <div class="metric"><div class="metric-label">Alta prioridade</div><div class="metric-value">${high}</div><div class="metric-foot">Pedem atenção</div></div>
    <div class="metric"><div class="metric-label">Concluídas hoje</div><div class="metric-value">${done}</div><div class="metric-foot">${repetidas ? `${repetidas} ${repetidas === 1 ? 'tarefa repetida' : 'tarefas repetidas'}` : 'Bom progresso'}</div></div>
  </div>`;

  const blocks = blocksOfTab(tab.id);
  const blocksHtml = blocks.length
    ? `<div class="blocks" id="blocksArea">${blocks.map(renderBlock).join('')}</div>`
    : (tab.table ? '' : `<div class="workspace" style="margin-top:18px"><div class="empty">${icon('grid')}<strong>Sem blocos nesta aba</strong>Monte a página com texto, listas, checklists, imagens, links ou uma tabela de tarefas.<button class="outline-button" id="emptyAddBlock">${icon('plus')}<span>Adicionar bloco</span></button></div></div>`);

  $('#content').innerHTML = metrics
    + (tab.finance ? renderFinance() : '')
    + renderProjects(tab)
    + (tab.table ? renderTaskPanel(tab, v) : '')
    + blocksHtml
    + `<div class="workspace-foot-actions"><button class="outline-button" id="addBlockButton">${icon('plus')}<span>Adicionar bloco</span></button><button class="outline-button" data-project-new="${tab.id}">${icon('layers')}<span>Novo projeto</span></button><button class="outline-button" data-area="captura">${icon('mic')}<span>Capturar com o agente</span></button></div>`;

  const input = $('#searchInput');
  if (input && v.search) {
    const pos = searchCaret ?? input.value.length;
    input.focus();
    try { input.setSelectionRange(pos, pos); } catch (e) { /* type=search em navegador antigo */ }
  }
}

/* ---------- Painel de tarefas: cabeçalho, ferramentas e visão ---------- */
function renderTaskPanel(tab, v) {
  const all = tasksOfTab(tab.id);
  /* concluídas saem das listas: ficam no Histórico e no Calendário */
  const abertas = tarefasAbertas(all);
  const filtered = applyView(abertas, v);
  const nHist = all.length - abertas.length;
  const head = `<div class="workspace-head">
      <div><h3>${esc(tab.name)}</h3><p>${abertas.length} ${abertas.length === 1 ? 'tarefa aberta' : 'tarefas abertas'}${nHist ? ` · ${nHist} no histórico` : ''}</p></div>
      <div class="workspace-actions">
        <div class="view-switch" role="group" aria-label="Visualização">
          ${[['lista', 'rows', 'Lista'], ['calendario', 'calendar', 'Calendário'], ['dia', 'clock', 'Dia'], ['historico', 'check', 'Histórico']].map(([m, ic, label]) =>
    `<button data-view-mode="${m}" class="${v.mode === m ? 'active' : ''}" title="${label}" aria-pressed="${v.mode === m}">${icon(ic)}<span>${label}</span></button>`).join('')}
        </div>
        ${v.mode === 'lista' && (!v.dia || v.dia === 'todos') ? `<div class="periods" aria-label="Período">${[['semana', 'Semana'], ['mes', 'Mês'], ['ano', 'Ano']].map(([val, label]) => `<button class="period-button ${state.period === val ? 'active' : ''}" data-period="${val}">${label}</button>`).join('')}</div>` : ''}
        <button class="outline-button" id="planDayButton" title="A IA monta a sua agenda de hoje">${icon('sparkle')}<span>Planejar meu dia</span></button>
        <button class="outline-button" id="addTaskButton">${icon('plus')}<span>Adicionar</span></button>
      </div>
    </div>`;

  const count = activeFilterCount(v);
  const toolbar = `<div class="toolbar">
      <div class="search-box">${icon('search')}
        <input id="searchInput" type="search" placeholder="Buscar por título, pessoa, categoria…" value="${esc(v.search)}" aria-label="Buscar tarefas">
        ${v.search ? `<button type="button" class="ghost-button search-clear" id="clearSearch" title="Limpar busca" aria-label="Limpar busca">${icon('close')}</button>` : ''}
      </div>
      <button type="button" class="filter-button ${count ? 'on' : ''}" id="filterButton">${icon('filter')}<span>Filtros</span>${count ? `<span class="filter-count">${count}</span>` : ''}</button>
      <button type="button" class="filter-button" id="sortButton">${icon('sort')}<span>${esc(SORTS.find(s => s.key === v.sort.key)?.label || 'Prazo')}</span></button>
      <button type="button" class="filter-button" id="columnsButton" title="Colunas">${icon('columns')}<span>Colunas</span></button>
    </div>`;

  const chips = count ? `<div class="active-filters">${filterChips(v)}<button type="button" class="filter-chip" id="clearFilters"><span>Limpar tudo</span>${icon('close')}</button></div>` : '';

  let body;
  if (v.mode === 'calendario') body = renderCalendar(tab, v, all);
  else if (v.mode === 'dia') body = renderDay(tab, v, all);
  else if (v.mode === 'historico') body = renderHistorico(tab, v, all);
  else body = barraDias(filtered, v) + renderList(tab, v, v.dia && v.dia !== 'todos' ? filtrarDia(filtered, v.dia) : periodTasks(filtered), abertas.length);

  return `<section class="workspace">${head}${toolbar}${chips}${body}</section>`;
}

function filterChips(v) {
  const out = [];
  const chip = (label, kind, value) => `<span class="filter-chip"><span>${esc(label)}</span><button type="button" data-drop-filter="${kind}" data-drop-value="${esc(value)}" title="Remover filtro" aria-label="Remover filtro ${esc(label)}">${icon('close')}</button></span>`;
  v.filters.status.forEach(s => out.push(chip('Status: ' + s, 'status', s)));
  v.filters.priority.forEach(p => out.push(chip('Prioridade: ' + p, 'priority', p)));
  if (v.filters.owner) out.push(chip('Responsável: ' + v.filters.owner, 'owner', v.filters.owner));
  if (v.filters.requester) out.push(chip('Solicitante: ' + v.filters.requester, 'requester', v.filters.requester));
  if (v.filters.category) out.push(chip('Categoria: ' + v.filters.category, 'category', v.filters.category));
  if (v.filters.hideDone) out.push(chip('Ocultar concluídas', 'hideDone', '1'));
  return out.join('');
}

function renderList(tab, v, tasks, totalInTab) {
  const cols = v.columns;
  const arrow = key => v.sort.key === key ? (v.sort.dir === 'desc' ? icon('down') : icon('up')) : '';
  const th = cols.map((key, i) => {
    const col = COLUMNS.find(c => c.key === key);
    return `<th><div class="th-inner"><button type="button" class="th-sort" data-sort-col="${key}">${esc(col.label)}${arrow(key === 'due' ? 'due' : key)}</button>${i === cols.length - 1 ? ghost('col-menu', key, 'Opções de colunas', 'more') : ''}</div></th>`;
  }).join('');

  const rows = tasks.map(t => `
    <tr data-task="${t.id}" tabindex="0" class="st-${statusClass[t.status] || 'plain'} ${t.status === 'Concluída' ? 'done' : ''} ${isOverdue(t) ? 'overdue' : ''} ${state.timer?.taskId === t.id ? 'timing' : ''}" aria-label="Editar ${esc(t.title)}">
      <td class="col-check"><div class="check-e-play"><input type="checkbox" class="task-check" data-toggle-task="${t.id}" ${t.status === 'Concluída' ? 'checked' : ''} title="Marcar como concluída" aria-label="Concluir ${esc(t.title)}">${botaoTimer(t)}</div></td>
      <td><div class="task-title">${esc(t.title)}${repeatChip(t)}</div><div class="task-sub">${esc(t.description || 'Clique para ver e editar')}</div>${metaTarefa(t)}${t.tip ? `<div class="task-tip">${icon('sparkle')}${esc(t.tip)}</div>` : ''}${dependenciaPendente(t) ? `<div class="task-dep">${icon('link')}Depois de: ${esc(dependenciaPendente(t).title)}</div>` : ''}</td>
      ${cols.map(key => `<td${key === 'due' ? ' class="date-cell"' : ''}>${cellValue(t, key)}</td>`).join('')}
      <td class="col-actions"><div class="acoes-linha"><span class="row-actions">${ghost('task-menu', t.id, 'Opções da tarefa')}</span></div></td>
    </tr>`).join('');

  const emptyMsg = totalInTab === 0
    ? `${icon('inbox')}<strong>Nenhuma tarefa aberta nesta aba</strong>As concluídas ficam no Histórico. Crie a primeira e ela aparece aqui com prazo, status e prioridade.<button class="outline-button" id="emptyAddTask">${icon('plus')}<span>Nova tarefa</span></button>`
    : `${icon('search')}<strong>Nada encontrado neste recorte</strong>Ajuste a busca, os filtros ou o período.<button class="outline-button" id="clearFiltersEmpty">${icon('close')}<span>Limpar busca e filtros</span></button>`;

  return `<div class="table-wrap"><table class="tasks-table"><thead><tr><th class="col-check"><span class="th-inner" title="Concluída">${icon('check')}</span></th><th>Tarefa</th>${th}<th class="col-actions"><span class="sr-only"></span></th></tr></thead>
    <tbody>${tasks.length ? rows : `<tr><td colspan="${cols.length + 3}"><div class="empty">${emptyMsg}</div></td></tr>`}</tbody></table></div>
    <div class="table-footer"><span>${tasks.length} ${tasks.length === 1 ? 'tarefa' : 'tarefas'} nesta visão</span><button class="text-link" id="footerAddButton">${icon('plus')}<span>Nova tarefa</span></button></div>`;
}

function cellValue(t, key) {
  if (key === 'project') { const p = projectOf(t); return p ? `<span class="project-chip" style="--proj:${corProjeto(p)}" title="${esc(p.name)}"><i></i>${esc(p.name)}</span>` : '—'; }
  if (key === 'requester') return esc(t.requester || '—');
  if (key === 'estimate') { const g = tempoGasto(t); return t.estimate || g >= 1 ? `<span class="estimate">${icon('clock')}${g >= 1 ? esc(duracao(g)) + ' / ' : ''}${esc(duracao(t.estimate) || '—')}</span>` : '—'; }
  if (key === 'owners') return people(t.owners);
  if (key === 'dependents') return people(t.dependents);
  if (key === 'due') return `${dateLabel(t.due)}${t.time ? ' • ' + esc(t.time) : ''}${isOverdue(t) ? '<span class="overdue-tag">Em atraso</span>' : ''}`;
  if (key === 'status') return pill(t.status, statusClass[t.status] || 'plain');
  if (key === 'category') return pill(t.category || 'Geral', 'plain');
  if (key === 'priority') return pill(t.priority, priorityClass[t.priority] || 'plain');
  return '';
}

/* ---------- Calendário mensal ---------- */
function renderCalendar(tab, v, all) {
  const diaNoCalendario = t => t.due || (estaConcluida(t) ? diaConclusao(t) : '');
  const tasks = applyView(all, v).filter(diaNoCalendario);
  const first = new Date(v.calMonth + '-01T12:00:00');
  const start = new Date(first); start.setDate(1 - first.getDay());
  const byDay = {};
  tasks.forEach(t => { (byDay[diaNoCalendario(t)] ||= []).push(t); });
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    const key = iso(d);
    const items = (byDay[key] || []).sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
    cells.push(`<button type="button" class="cal-cell ${monthKey(d) !== v.calMonth ? 'out' : ''} ${key === todayISO() ? 'today' : ''}" data-cal-day="${key}">
      <span class="day-num">${d.getDate()}</span>
      ${items.slice(0, 3).map(t => `<span class="cal-item p-${esc(t.priority)} ${t.status === 'Concluída' ? 'is-done' : ''}" title="${esc(t.title)}">${t.time ? esc(t.time) + ' ' : ''}${esc(t.title)}</span>`).join('')}
      ${items.length > 3 ? `<span class="cal-more">+${items.length - 3}</span>` : ''}
    </button>`);
  }
  return `<div class="cal-head">
      <strong>${esc(monthLabel(v.calMonth))}</strong>
      <div class="cal-nav">
        <button type="button" class="ghost-button" data-cal-shift="-1" title="Mês anterior" aria-label="Mês anterior">${icon('left')}</button>
        <button type="button" class="outline-button" data-cal-shift="0">Hoje</button>
        <button type="button" class="ghost-button" data-cal-shift="1" title="Próximo mês" aria-label="Próximo mês">${icon('right')}</button>
      </div>
    </div>
    <div class="cal-grid">${['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(d => `<div class="cal-dow">${d}</div>`).join('')}${cells.join('')}</div>`;
}

/* ---------- Visão do dia ---------- */
function renderDay(tab, v, all) {
  const doDia = applyView(all, v).filter(t => t.due === v.day || (estaConcluida(t) && !t.due && diaConclusao(t) === v.day))
    .sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
  const tasks = tarefasAbertas(doDia);
  const feitas = doDia.filter(estaConcluida);
  const rows = tasks.map(t => `<div class="day-slot">
      <div class="slot-time">${esc(t.time || 'Sem hora')}</div>
      <div class="day-card ${t.status === 'Concluída' ? 'is-done' : ''}" data-task="${t.id}" tabindex="0">
        <input type="checkbox" class="task-check" data-toggle-task="${t.id}" ${t.status === 'Concluída' ? 'checked' : ''} aria-label="Concluir ${esc(t.title)}">
        <div class="grow"><strong>${esc(t.title)}</strong><small>${esc(t.description || 'Sem descrição')}</small></div>
        ${pill(t.priority, priorityClass[t.priority] || 'plain')}
        <span class="row-actions">${ghost('task-menu', t.id, 'Opções da tarefa')}</span>
      </div>
    </div>`).join('');
  return `<div class="cal-head">
      <strong>${esc(fullDate(v.day))}</strong>
      <div class="cal-nav">
        <button type="button" class="ghost-button" data-day-shift="-1" title="Dia anterior" aria-label="Dia anterior">${icon('left')}</button>
        <button type="button" class="outline-button" data-day-shift="0">Hoje</button>
        <button type="button" class="ghost-button" data-day-shift="1" title="Próximo dia" aria-label="Próximo dia">${icon('right')}</button>
      </div>
    </div>
    <div class="day-list">${tasks.length ? rows : `<div class="empty">${icon('clock')}<strong>${feitas.length ? 'Nada em aberto neste dia' : 'Nada marcado para este dia'}</strong>Use as setas para navegar ou crie uma tarefa com data.<button class="outline-button" id="emptyAddTask">${icon('plus')}<span>Nova tarefa</span></button></div>`}</div>
    ${feitas.length ? `<div class="hist-dia"><div class="hist-titulo">${icon('check')}Concluídas neste dia <span>${feitas.length}</span><small>desmarque para reabrir</small></div>${feitas.map(t => linhaHistorico(t)).join('')}</div>` : ''}
    <div class="table-footer"><span>${tasks.length} ${tasks.length === 1 ? 'tarefa' : 'tarefas'} neste dia</span><button class="text-link" id="footerAddButton">${icon('plus')}<span>Nova tarefa</span></button></div>`;
}

/* ---------- Histórico: tudo o que foi concluído nesta aba ---------- */
function linhaHistorico(t, reg = null) {
  const p = projectOf(t);
  const quando = reg ? reg.quando : t.completedAt;
  const hora = quando ? new Date(quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
  const reabrivel = !reg || reg.atual;
  return `<div class="hist-linha" data-task="${t.id}" tabindex="0">
    ${reabrivel ? `<input type="checkbox" class="task-check" data-toggle-task="${t.id}" checked title="Desmarque para reabrir" aria-label="Reabrir ${esc(t.title)}">` : `<span class="hist-rep" title="Tarefa repetida: dia cumprido">${icon('refresh')}</span>`}
    <div class="grow"><strong>${esc(t.title)}</strong>
      <small>${!reabrivel ? 'tarefa repetida · dia cumprido' : `${hora ? `às ${esc(hora)}` : 'concluída'}${t.due ? ` · prazo ${esc(dateLabel(t.due))}` : ''}`}${p ? ` · <span class="project-chip" style="--proj:${corProjeto(p)}"><i></i>${esc(p.name)}</span>` : ''}${tempoGasto(t) >= 1 ? ` · ${esc(duracao(tempoGasto(t)))}` : ''}</small></div>
    ${pill(t.priority, priorityClass[t.priority] || 'plain')}
  </div>`;
}
function renderHistorico(tab, v, all) {
  const registros = registrosHistorico(applyView(all, v));
  const LIMITE = 300;
  const grupos = [];
  registros.slice(0, LIMITE).forEach(r => {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.dia === r.dia) ultimo.itens.push(r); else grupos.push({ dia: r.dia, itens: [r] });
  });
  const rotulo = dia => dia === todayISO() ? 'Hoje' : dia === addDays(-1) ? 'Ontem' : fullDate(dia);
  const corpo = grupos.map(g => `<section class="hist-grupo"><div class="hist-titulo">${esc(rotulo(g.dia))}<span>${g.itens.length}</span></div>${g.itens.map(r => linhaHistorico(r.t, r)).join('')}</section>`).join('');
  return `<div class="hist-lista">${registros.length ? corpo : `<div class="empty">${icon('check')}<strong>Nada concluído ainda${v.search ? ' com essa busca' : ''}</strong>Quando você marcar uma tarefa como concluída, ela sai da lista e aparece aqui.</div>`}</div>
    <div class="table-footer"><span>${registros.length} ${registros.length === 1 ? 'conclusão' : 'conclusões'}${registros.length > LIMITE ? ` · mostrando as ${LIMITE} mais recentes` : ''}</span><span class="hint">Desmarque para reabrir · também aparecem no Calendário</span></div>`;
}

/* ---------- Blocos ---------- */
function blockActions(b) {
  return `<span class="block-actions">${ghost('block-menu', b.id, 'Opções do bloco')}</span>`;
}
function renderBlock(b) {
  if (b.type === 'divider') return `<div class="divider-wrap" data-block-wrap="${b.id}" draggable="true"><hr class="divider-block">${blockActions(b)}</div>`;
  let body = '';
  if (b.type === 'image') body = `<img src="${esc(b.value)}" alt="${esc(b.title || 'Imagem adicionada')}" onerror="this.replaceWith(document.createTextNode('Não foi possível carregar esta imagem.'))">`;
  else if (b.type === 'link') body = `<a href="${esc(b.value)}" target="_blank" rel="noopener noreferrer">${esc(b.value)} ↗</a>`;
  else if (b.type === 'checklist') {
    const lines = b.value.split('\n').filter(Boolean);
    const doneCount = lines.filter((_, i) => b.checked?.[i]).length;
    body = `<div class="block-meta">${doneCount} de ${lines.length} concluídos</div><div class="checklist">${lines.map((line, i) => `<label><input type="checkbox" data-check-block="${b.id}" data-check-index="${i}" ${b.checked?.[i] ? 'checked' : ''}><span>${esc(line)}</span></label>`).join('')}</div>`;
  }
  else if (b.type === 'list') body = `<ul class="inline-list">${b.value.split('\n').filter(Boolean).map(line => `<li>${esc(line)}</li>`).join('')}</ul>`;
  else if (b.type === 'quote') body = `<p class="quote-block">${esc(b.value)}</p>`;
  else body = `<p>${esc(b.value)}</p>`;
  return `<article class="block-card" data-block-wrap="${b.id}" draggable="true"><div class="block-head"><h3>${esc(b.title || '')}</h3>${blockActions(b)}</div>${body}</article>`;
}

/* ---------- Financeiro ---------- */
function renderFinance() {
  const ym = state.financeMonth;
  const accountId = state.financeAccountId || '';
  const visible = state.transactions.filter(t => !accountId || (t.accountId || '') === accountId);
  const rows = visible.filter(t => (t.date || '').startsWith(ym)).sort((a, b) => `${b.date}${b.id}`.localeCompare(`${a.date}${a.id}`));
  const income = rows.filter(t => t.type === 'Entrada').reduce((n, t) => n + Number(t.amount), 0);
  const expense = rows.filter(t => t.type === 'Saída').reduce((n, t) => n + Number(t.amount), 0);
  const totalIncome = visible.filter(t => t.type === 'Entrada').reduce((n, t) => n + Number(t.amount), 0);
  const totalExpense = visible.filter(t => t.type === 'Saída').reduce((n, t) => n + Number(t.amount), 0);
  const accountBalance = accountId
    ? Number(state.accounts.find(a => a.id === accountId)?.initialBalance || 0) + totalIncome - totalExpense
    : state.accounts.reduce((sum, a) => sum + Number(a.initialBalance || 0), 0) + totalIncome - totalExpense;
  const categories = {};
  rows.filter(t => t.type === 'Saída').forEach(t => { categories[t.category || 'Outros'] = (categories[t.category || 'Outros'] || 0) + Number(t.amount); });
  const categoryRows = Object.entries(categories).sort((a, b) => b[1] - a[1]);
  const maxCategory = categoryRows[0]?.[1] || 1;
  const accountOptions = state.accounts.map(a => `<button type="button" class="finance-account-chip ${accountId === a.id ? 'active' : ''}" data-finance-account="${esc(a.id)}"><span>${esc(a.name)}</span><strong>${money(Number(a.initialBalance || 0) + visible.filter(t => t.accountId === a.id && t.type === 'Entrada').reduce((n, t) => n + Number(t.amount), 0) - visible.filter(t => t.accountId === a.id && t.type === 'Saída').reduce((n, t) => n + Number(t.amount), 0))}</strong></button>`).join('');
  return `<section class="workspace finance-panel">
    <div class="workspace-head">
      <div><h3>Visão geral das movimentações</h3><p>O painel financeiro do Money Flow, dentro do Sena Planner.</p></div>
      <div class="workspace-actions">
        <div class="month-nav">
          <button type="button" class="ghost-button" data-finance-shift="-1" title="Mês anterior" aria-label="Mês anterior">${icon('left')}</button>
          <strong>${esc(monthLabel(ym))}</strong>
          <button type="button" class="ghost-button" data-finance-shift="1" title="Próximo mês" aria-label="Próximo mês">${icon('right')}</button>
        </div>
        <button class="outline-button" id="addAccountButton">${icon('wallet')}<span>Nova conta</span></button>
        <button class="primary-button" id="addTransactionButton">${icon('plus')}<span>Lançamento</span></button>
      </div>
    </div>
    <div class="finance-accounts"><button type="button" class="finance-account-chip ${!accountId ? 'active' : ''}" data-finance-account=""><span>Todas as contas</span><strong>${money(accountBalance)}</strong></button>${accountOptions}</div>
    <div class="finance-summary">
      <div class="finance-kpi balance"><span>Saldo atual</span><strong>${money(accountBalance)}</strong><small>${accountId ? 'Conta selecionada' : `${state.accounts.length} contas conectadas`}</small></div>
      <div class="finance-kpi income"><span>Entradas em ${esc(monthLabel(ym))}</span><strong>${money(income)}</strong><small>Receitas registradas</small></div>
      <div class="finance-kpi expense"><span>Saídas em ${esc(monthLabel(ym))}</span><strong>${money(expense)}</strong><small>Despesas registradas</small></div>
      <div class="finance-kpi net"><span>Resultado do mês</span><strong>${money(income - expense)}</strong><small>Entradas menos saídas</small></div>
    </div>
    <div class="finance-grid">
      <section class="finance-card finance-categories"><div class="finance-card-head"><div><span class="finance-eyebrow">GASTOS POR CATEGORIA</span><h4>Para onde foi o dinheiro</h4></div><span class="finance-period">${esc(monthLabel(ym))}</span></div>
        ${categoryRows.length ? `<div class="finance-bars">${categoryRows.slice(0, 8).map(([name, value]) => `<div class="finance-bar-row"><div><span>${esc(name)}</span><strong>${money(value)}</strong></div><div class="finance-bar-track"><i style="width:${Math.max(4, Math.round(value / maxCategory * 100))}%"></i></div></div>`).join('')}</div>` : `<div class="finance-empty">${icon('chart')}<span>Nenhum gasto registrado neste período.</span></div>`}
      </section>
      <section class="finance-card finance-recent"><div class="finance-card-head"><div><span class="finance-eyebrow">MOVIMENTAÇÕES</span><h4>Transações recentes</h4></div><span class="finance-period">${rows.length} ${rows.length === 1 ? 'item' : 'itens'}</span></div>
        ${rows.length ? `<div class="finance-rows">${rows.slice(0, 6).map(t => `
          <div class="finance-row" data-transaction="${t.id}" tabindex="0"><div class="finance-row-icon ${t.type === 'Entrada' ? 'is-income' : 'is-expense'}">${icon(t.type === 'Entrada' ? 'up' : 'down')}</div><div class="finance-row-main"><strong>${esc(t.title)}</strong><small>${esc(t.category || 'Outros')} · ${dateLabel(t.date)}${t.accountId ? ` · ${esc(state.accounts.find(a => a.id === t.accountId)?.name || '')}` : ''}</small></div><div class="right"><span class="${t.type === 'Entrada' ? 'income' : 'expense'}">${t.type === 'Entrada' ? '+' : '−'} ${money(t.amount)}</span><span class="row-actions">${ghost('transaction-menu', t.id, 'Opções do lançamento')}</span></div></div>`).join('')}</div>` : `<div class="finance-rows"><div class="finance-empty">${icon('wallet')}<strong>Sem lançamentos em ${esc(monthLabel(ym))}</strong><button class="outline-button" id="emptyAddTransaction">${icon('plus')}<span>Novo lançamento</span></button></div></div>`}
      </section>
    </div>
  </section>`;
}

/* ---------- Notes ---------- */
let notaRascunho = '';   /* o que está na caixa sobrevive a qualquer redesenho (ditado, avisos) */
function renderNotes() {
  const notes = state.notes.slice().reverse();
  $('#content').innerHTML = `<div class="note-layout">
    <section class="note-composer">
      <h3>Nova anotação</h3>
      <p class="help">Escreva livremente. Se o texto tiver uma data ou horário — “amanhã às 14h”, “sexta”, “25/09/2026 14:30” — o Sena pergunta se você quer criar uma tarefa.</p>
      <textarea id="noteInput" placeholder="Ex.: Revisar a apresentação de vendas amanhã às 14h">${esc(notaRascunho)}</textarea>
      <div class="voz-status hidden" data-voz-status="noteInput" role="status" aria-live="polite"></div>
      <div id="noteDetect"></div>
      <div class="composer-bottom"><span class="hint">Fale ou escreva. Nada é criado sem a sua confirmação.</span>
        <span class="composer-acoes"><button type="button" class="outline-button cap-mic" data-cap-mic="noteInput" aria-pressed="false">${icon('mic')}<span>Falar</span></button>
        <button class="primary-button" id="saveNoteButton">${icon('check')}<span>Salvar nota</span></button></span></div>
    </section>
    <section class="note-list">
      <h3>Anotações recentes</h3>
      <p class="help">Ideias, lembretes e informações rápidas.</p>
      ${notes.length ? notes.map(n => `<article class="note-item" data-note="${n.id}">
        <div class="grow">
          <p>${esc(n.text)}</p>
          <small>${new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(n.created))}${n.updated ? ' · editada' : ''}</small>
          ${n.taskId && state.tasks.some(t => t.id === n.taskId) ? `<span class="note-tag">${icon('check')}Tarefa criada</span>` : ''}
        </div>
        <span class="row-actions">${ghost('note-menu', n.id, 'Opções da anotação')}</span>
      </article>`).join('') : `<div class="empty">${icon('note')}<strong>Nenhuma anotação ainda</strong>O que você escrever aqui fica salvo neste navegador.</div>`}
    </section>
  </div>`;
}

function renderNoteDetection() {
  const box = $('#noteDetect');
  if (!box) return;
  const text = $('#noteInput')?.value || '';
  const when = parseWhen(text);
  if (!text.trim() || (!when.due && !when.time)) { box.innerHTML = ''; return; }
  const quando = [when.due ? fullDate(when.due) : 'hoje', when.time ? 'às ' + when.time : ''].filter(Boolean).join(' ');
  box.innerHTML = `<div class="detect-box">${icon('sparkle')}<div><strong>Encontrei um compromisso:</strong> ${esc(quando)}<small>Ao salvar, você confirma se quer virar tarefa.</small></div></div>`;
}

/* ---------- Tracking Week (antigo BDA AG): calendário de semanas sexta a quinta ---------- */
let bdaSel = null;    /* { year, n } selecionados; null = ainda não abriu a área */
let bdaFoco = null;   /* qual input estava com foco, para restaurar após re-render */

const bdaStatus = (start, end) => {
  const h = new Date(); h.setHours(12, 0, 0, 0);
  if (end < h) return { texto: 'Fechada', classe: 'ok' };
  if (start > h) return { texto: 'Semana futura', classe: '' };
  return { texto: `Em andamento · fecha quinta (${bdaFmt(end)})`, classe: 'warn' };
};

function renderBdaAg() {
  if (!bdaSel) bdaSel = bdaSemanaReferencia();
  const { year, n } = bdaSel;
  const { start, end } = bdaWeekRange(year, n);
  const status = bdaStatus(start, end);
  const ref = bdaSemanaReferencia();
  const vizinhas = [-2, -1, 0, 1, 2].map(d => {
    const range = bdaWeekRange(year, n + d);
    return { ...bdaWeekOf(range.start), ...range };
  });

  $('#content').innerHTML = `<section class="workspace bda-panel" style="margin-top:24px">
    <div class="workspace-head">
      <div>
        <h3>Calendário Tracking Week</h3>
        <p>Semanas de sexta a quinta, do mesmo jeito do Painel das Agências.</p>
      </div>
      <div class="workspace-actions">
        <button class="outline-button" id="bdaAtual" title="Volta para a última semana fechada">${icon('refresh')}<span>Semana atual (${ref.n})</span></button>
      </div>
    </div>
    <div class="rc-row" style="padding:18px 24px 0">
      <div class="field-group" style="margin-bottom:0">
        <label for="bdaSemanaInput">Semana</label>
        <input id="bdaSemanaInput" type="number" inputmode="numeric" value="${n}">
      </div>
      <div class="field-group" style="margin-bottom:0">
        <label for="bdaAnoInput">Ano</label>
        <input id="bdaAnoInput" type="number" inputmode="numeric" value="${year}">
      </div>
    </div>
    <div class="bda-highlight">
      <div class="bda-highlight-week">Semana ${n}</div>
      <div class="bda-highlight-range">${bdaFmt(start)} a ${bdaFmt(end)}</div>
      <div class="bda-highlight-status ${status.classe}">${status.texto}</div>
    </div>
    <div class="bda-list">
      ${vizinhas.map(w => `
        <button type="button" class="bda-row ${w.year === year && w.n === n ? 'active' : ''}" data-bda-semana="${w.n}" data-bda-ano="${w.year}">
          <span class="bda-row-week">Semana ${w.n}${w.n === ref.n && w.year === ref.year ? ' · hoje' : ''}</span>
          <span class="bda-row-range">${bdaFmt(w.start)} a ${bdaFmt(w.end)}</span>
        </button>`).join('')}
    </div>
  </section>`;

  if (bdaFoco) {
    const input = $(`#${bdaFoco}`);
    if (input) { input.focus(); const p = input.value.length; try { input.setSelectionRange(p, p); } catch (e) { /* type=number não suporta em alguns navegadores */ } }
  }
}

/* ---------- Notificações ---------- */
function prioritized() {
  return state.tasks.filter(t => t.status !== 'Concluída')
    .sort((a, b) => (isOverdue(b) - isOverdue(a)) || (priorityRank[a.priority] ?? 9) - (priorityRank[b.priority] ?? 9) || (a.due || '9999').localeCompare(b.due || '9999') || (a.time || '').localeCompare(b.time || ''));
}
function renderNotifications() {
  const items = prioritized();
  $('#notificationCount').textContent = items.length;
  /* o nome lido pelo leitor de tela inclui o número que aparece no sino */
  $('#notificationButton').setAttribute('aria-label', `Abrir notificações ${items.length}`);
  const panel = $('#notificationPanel');
  panel.classList.toggle('hidden', !notificationOpen);
  $('#notificationButton').setAttribute('aria-expanded', String(notificationOpen));
  if (!notificationOpen) return;
  const late = items.filter(isOverdue).length;
  const agentesPend = agPendentes().length;
  panel.innerHTML = `<h2 class="popover-title">Suas prioridades</h2><p>${late ? late + ' em atraso · ' : ''}Em ordem de prioridade e prazo</p>
    ${items.length ? items.slice(0, 6).map(t => `<div class="notification" data-task="${t.id}" tabindex="0">
      <div><strong>${esc(t.title)}</strong><small>${t.area === 'trabalho' ? 'Trabalho' : 'Pessoal'} · ${esc(tabById(t.tabId)?.name || '')} · ${dateLabel(t.due)}${t.time ? ' às ' + esc(t.time) : ''}${isOverdue(t) ? ' · em atraso' : ''}</small></div>
      ${pill(t.priority, priorityClass[t.priority] || 'plain')}
    </div>`).join('') : `<div class="empty">${icon('check')}<strong>Tudo em dia</strong>Nenhuma tarefa aberta no momento.</div>`}
    ${agentesPend ? `<button type="button" class="notification ag-notice" data-area="agentes">${icon('bot')}<div><strong>${agentesPend} ${agentesPend === 1 ? 'ação de agente espera' : 'ações de agentes esperam'} sua aprovação</strong><small>Abrir Agentes</small></div></button>` : ''}
    <div class="popover-footer"><span class="hint">${items.length > 6 ? `+${items.length - 6} além das mostradas` : ''}</span><button class="text-link" id="closeNotifications">Fechar</button></div>`;
}
