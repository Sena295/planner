/* ============================================================
   Sena Planner — diálogos
   ============================================================ */
let lastFocused = null;

function openDialog(html, { drawer = false } = {}) {
  lastFocused = document.activeElement;
  $('#dialogRoot').innerHTML = `<div class="dialog-backdrop ${drawer ? 'drawer' : ''}"><div class="dialog" role="dialog" aria-modal="true">${html}</div></div>`;
  setTimeout(() => {
    const first = $('#dialogRoot input:not([type=hidden]), #dialogRoot select, #dialogRoot textarea, #dialogRoot button');
    first?.focus();
  }, 0);
}
function closeDialog() {
  if (!$('#dialogRoot').innerHTML) return;
  $('#dialogRoot').innerHTML = '';
  if (lastFocused && document.contains(lastFocused)) lastFocused.focus();
  lastFocused = null;
}
const field = (id, label, value = '', type = 'text', full = false, attrs = '') =>
  `<div class="field ${full ? 'full' : ''}"><label for="${id}">${label}</label><input id="${id}" type="${type}" value="${esc(value)}" ${attrs}></div>`;
const selectField = (id, label, options, selected, full = false) =>
  `<div class="field ${full ? 'full' : ''}"><label for="${id}">${label}</label><select id="${id}">${options.map(o => {
    const [val, text] = Array.isArray(o) ? o : [o, o];
    return `<option value="${esc(val)}" ${String(val) === String(selected) ? 'selected' : ''}>${esc(text)}</option>`;
  }).join('')}</select></div>`;

/* ---------- Confirmação genérica ---------- */
function confirmDialog({ title, message, confirmLabel = 'Confirmar', danger = true, onConfirm }) {
  openDialog(`<h2>${icon(danger ? 'alert' : 'check')}${esc(title)}</h2>
    <div class="warn">${message}</div>
    <div class="dialog-actions">
      <button type="button" class="outline-button" data-close>Cancelar</button>
      <button type="button" class="primary-button" id="confirmAction">${esc(confirmLabel)}</button>
    </div>`);
  $('#confirmAction').onclick = () => { closeDialog(); onConfirm(); };
}

/* Últimos 7 dias de uma tarefa repetida: um ponto por dia, cheio quando cumprida. */
function repeatSummary(t) {
  if (!t.repeat || t.repeat === 'nao') return '';
  if (t.repeat === 'dias' && !(t.days || []).length) return '';
  const ocorrencias = lastOccurrences(t, 7);
  const feitos = streak(t, 7);
  const dias = ocorrencias.map(dia => {
    const cumprido = (t.history || []).includes(dia) || (t.status === 'Concluída' && cycleOf(t) === dia);
    const nome = WEEK_SHORT[parseISO(dia).getDay()];
    return `<span class="dot ${cumprido ? 'on' : ''}" title="${esc(fullDate(dia))}${cumprido ? ' · cumprida' : ''}"><i></i>${esc(nome)} ${parseISO(dia).getDate()}</span>`;
  });
  const proxima = t.status === 'Concluída' ? nextCycle(cycleOf(t), t.repeat, t) : cycleOf(t);
  return `<div class="repeat-box">${icon('repeat')}<div><strong>${esc(repeatLabel(t))}</strong> · cumprida ${feitos} das últimas 7 vezes
    <div class="dots">${dias.join('')}</div>
    <small>Próxima vez: ${esc(fullDate(proxima))}. Ao virar o ciclo ela volta a aparecer aberta, e o dia cumprido fica registrado aqui.</small></div></div>`;
}

/* ---------- Tarefa ---------- */
function taskDialog(id, preset = {}) {
  /* fora de Pessoal/Trabalho (Hoje, Notes…) a tarefa nova vai para a primeira aba de Pessoal */
  const naArea = ['pessoal', 'trabalho'].includes(state.area);
  const fallbackTab = naArea ? currentTab() : areaTabs('pessoal')[0];
  const fallbackArea = naArea ? state.area : 'pessoal';
  if (!naArea && !preset.due && state.area === 'hoje') preset = { due: todayISO(), ...preset };
  const base = {
    area: fallbackArea, tabId: fallbackTab?.id, title: '', description: '', requester: '', owners: [], dependents: [],
    due: '', time: '', status: 'Nova', priority: 'Média', category: '', ...preset
  };
  const t = state.tasks.find(x => x.id === id) || base;
  const tabOptions = ['pessoal', 'trabalho'].flatMap(area =>
    areaTabs(area).map(tab => [`${area}::${tab.id}`, `${area === 'pessoal' ? 'Pessoal' : 'Trabalho'} › ${tab.name}`]));
  const proj = projectOf(t);
  openDialog(`<div class="drawer-head"><h2>${icon(id ? 'pencil' : 'plus')}${id ? esc(t.title) : 'Nova tarefa'}</h2>
      <button type="button" class="ghost-button" data-close title="Fechar" aria-label="Fechar">${icon('close')}</button></div>
    <p>${id ? `${esc(tabById(t.tabId)?.name || '')}${proj ? ` › <span class="project-chip" style="--proj:${corProjeto(proj)}"><i></i>${esc(proj.name)}</span>` : ''}${t.due ? ` · ${esc(fullDate(t.due))}${t.time ? ' às ' + esc(t.time) : ''}` : ''}` : 'Defina destino, prazo, status e prioridade.'}</p>
    ${painelTarefa(t)}
    <form id="taskForm"><div class="form-grid">
      ${field('taskTitle', 'Tarefa *', t.title, 'text', true)}
      <div class="field full"><label for="taskDescription">Descrição</label><textarea id="taskDescription" rows="3" placeholder="O que é, como fazer e quando está pronto">${esc(t.description)}</textarea></div>
      ${field('taskNext', 'Próximo passo (o que fazer agora)', t.nextStep || '', 'text', true, 'placeholder="Ex.: abrir a planilha de vendas e conferir outubro"')}
      ${field('taskWaiting', 'Aguardando (de quem ou o quê)', t.waitingFor || '', 'text', true, 'placeholder="Ex.: resposta do João sobre o orçamento"')}
      <div class="field full"><label for="taskLocation">Pasta ou link</label><div class="campo-com-botao"><input id="taskLocation" type="text" value="${esc(t.location || '')}" placeholder="D:\\Clientes\\Projeto X  ou  https://drive.google.com/…"><button type="button" class="outline-button" data-abrir-campo title="Abrir">${icon('folderOpen')}<span>Abrir</span></button></div></div>
      ${selectField('taskTab', 'Onde fica', tabOptions, `${t.area}::${t.tabId}`)}
      ${selectField('taskProject', 'Projeto', projectOptions(t.tabId), t.projectId || '')}
      ${field('taskRequester', 'Solicitante', t.requester)}
      ${field('taskCategory', 'Categoria', t.category)}
      ${field('taskOwners', 'Responsáveis (separe por vírgula)', t.owners.join(', '), 'text', true)}
      ${field('taskDependents', 'Dependentes (separe por vírgula)', t.dependents.join(', '), 'text', true)}
      ${field('taskDate', 'Data', t.due, 'date')}
      ${field('taskTime', 'Horário', t.time, 'time')}
      ${field('taskEstimate', 'Tempo estimado (minutos)', t.estimate || '', 'number', false, 'min="0" max="960" step="5"')}
      ${selectField('taskDepends', 'Depende de', dependencyOptions(t), t.dependsOn || '')}
      ${field('taskTip', 'Dica', t.tip || '', 'text', true)}
      ${selectField('taskStatus', 'Status', STATUSES, t.status)}
      ${selectField('taskPriority', 'Prioridade', PRIORITIES, t.priority)}
      ${selectField('taskRepeat', 'Repete', REPEATS.map(([v, label]) => [v, label]), t.repeat || 'nao', true)}
      <div class="field full ${!t.repeat || t.repeat === 'nao' ? 'hidden' : ''}" id="repeatConfig">
        <div class="rc-row hidden" data-rc="dias">
          <span class="rc-label">Em quais dias</span>
          <div class="week-picker">${WEEK_SHORT.map((nome, i) =>
    `<button type="button" class="day-toggle ${(t.days || []).includes(i) ? 'on' : ''}" data-week-day="${i}" aria-pressed="${(t.days || []).includes(i)}" title="${esc(WEEK_LONG[i])}">${esc(nome)}</button>`).join('')}</div>
        </div>
        <div class="rc-row hidden" data-rc="mensal">
          <span class="rc-label">No dia</span>
          <select id="repeatMonthDay">${[...Array(31)].map((_, i) => `<option value="${i + 1}" ${String(t.monthDay) === String(i + 1) ? 'selected' : ''}>${i + 1}</option>`).join('')}<option value="ultimo" ${t.monthDay === 'ultimo' ? 'selected' : ''}>Último dia do mês</option></select>
        </div>
        <div class="rc-row hidden" data-rc="mensalSemana">
          <span class="rc-label">Na</span>
          <select id="repeatWeekIndex">${WEEK_INDEX.map(([v, nome]) => `<option value="${v}" ${String(t.weekIndex) === String(v) ? 'selected' : ''}>${nome}</option>`).join('')}</select>
          <select id="repeatWeekDay">${WEEK_LONG.map((nome, i) => `<option value="${i}" ${String(t.weekDay ?? 1) === String(i) ? 'selected' : ''}>${nome}</option>`).join('')}</select>
          <span class="rc-label">do mês</span>
        </div>
        <div class="rc-row hidden" data-rc="every">
          <span class="rc-label">A cada</span>
          <input id="repeatEvery" type="number" min="1" max="99" value="${Math.max(1, Number(t.every) || 1)}">
          <span class="rc-label" id="repeatEveryUnit">dias</span>
        </div>
        <div class="rc-row" data-rc="until">
          <span class="rc-label">Repetir até</span>
          <input id="repeatUntil" type="date" value="${esc(t.until || '')}">
          <span class="rc-hint">deixe vazio para não ter fim</span>
        </div>
      </div>
    </div>
    <div id="repeatSummary">${repeatSummary(t)}</div>
    <div class="dialog-actions">
      ${id ? `<button type="button" class="danger-button" id="deleteTask">Excluir tarefa</button>` : ''}
      <button type="button" class="outline-button" data-close>Cancelar</button>
      <button type="submit" class="primary-button">Salvar tarefa</button>
    </div></form>`, { drawer: true });
  /* cada modo de repetição mostra só os campos que fazem sentido para ele */
  const diasEscolhidos = () => $$('#taskForm [data-week-day].on').map(b => Number(b.dataset.weekDay)).sort();
  const UNIDADE = {
    dias: ['semana', 'semanas'], intervalo: ['dia', 'dias'],
    mensal: ['mês', 'meses'], mensalSemana: ['mês', 'meses'], anual: ['ano', 'anos']
  };
  const unidadeTexto = modo => {
    const par = UNIDADE[modo];
    if (!par) return '';
    return Number($('#repeatEvery').value) === 1 ? par[0] : par[1];
  };
  function syncRepeat() {
    const modo = $('#taskRepeat').value;
    const repete = modo !== 'nao';
    $('#repeatConfig').classList.toggle('hidden', !repete);
    $$('#repeatConfig .rc-row').forEach(row => {
      const chave = row.dataset.rc;
      const mostrar = chave === 'until' ? repete
        : chave === 'every' ? !!UNIDADE[modo]
          : chave === modo;
      row.classList.toggle('hidden', !mostrar);
    });
    if (UNIDADE[modo]) $('#repeatEveryUnit').textContent = unidadeTexto(modo);
    const base = $('#taskDate').value || todayISO();
    if (modo === 'dias' && !diasEscolhidos().length) {
      const btn = $(`#taskForm [data-week-day="${parseISO(base).getDay()}"]`);
      btn?.classList.add('on');
      btn?.setAttribute('aria-pressed', 'true');
    }
    if (modo === 'mensal' && !t.monthDay) $('#repeatMonthDay').value = String(parseISO(base).getDate());
    if (modo === 'mensalSemana' && t.weekDay === undefined) $('#repeatWeekDay').value = String(parseISO(base).getDay());
  }
  $('#taskRepeat').onchange = syncRepeat;
  $('#taskTab').onchange = () => {
    const tabId = $('#taskTab').value.split('::')[1];
    $('#taskProject').innerHTML = projectOptions(tabId).map(([v, label]) => `<option value="${esc(v)}">${esc(label)}</option>`).join('');
  };
  $('#repeatEvery').oninput = () => { $('#repeatEveryUnit').textContent = unidadeTexto($('#taskRepeat').value); };
  syncRepeat();
  $$('#taskForm [data-week-day]').forEach(btn => btn.onclick = () => {
    btn.classList.toggle('on');
    btn.setAttribute('aria-pressed', String(btn.classList.contains('on')));
  });

  $('#taskForm').addEventListener('submit', e => {
    e.preventDefault();
    const title = $('#taskTitle').value.trim();
    if (!title) { $('#taskTitle').focus(); toast('Dê um título para a tarefa.'); return; }
    const split = s => s.split(',').map(x => x.trim()).filter(Boolean);
    const [area, tabId] = $('#taskTab').value.split('::');
    const status = $('#taskStatus').value;
    const repeat = $('#taskRepeat').value;
    const projectId = $('#taskProject').value;
    const dependsOn = $('#taskDepends').value;
    const updated = {
      ...t, id: id || uid(), area, tabId, title, repeat, history: t.history || [], projectId: projectId || undefined,
      nextStep: $('#taskNext').value.trim(), waitingFor: $('#taskWaiting').value.trim(), location: $('#taskLocation').value.trim(),
      dependsOn: dependsOn || undefined, estimate: Math.max(0, Math.min(960, Math.round(Number($('#taskEstimate').value) || 0))), tip: $('#taskTip').value.trim(),
      description: $('#taskDescription').value.trim(), requester: $('#taskRequester').value.trim(),
      category: $('#taskCategory').value.trim(), owners: split($('#taskOwners').value), dependents: split($('#taskDependents').value),
      due: $('#taskDate').value, time: $('#taskTime').value, status, priority: $('#taskPriority').value,
      created: t.created || new Date().toISOString(),
      completedAt: status === 'Concluída' ? (t.completedAt || new Date().toISOString()) : null
    };
    /* tarefa repetida precisa de uma data: é ela que define o ciclo */
    if (repeat !== 'nao') {
      updated.due ||= todayISO();
      updated.cycleDate = updated.due;
      updated.every = Math.max(1, Number($('#repeatEvery').value) || 1);
      updated.until = $('#repeatUntil').value || '';
      if (updated.until && updated.until < updated.due) { toast('A data final é anterior ao prazo da tarefa.'); return; }
      if (repeat === 'dias') {
        updated.days = diasEscolhidos();
        if (!updated.days.length) { toast('Escolha ao menos um dia da semana.'); return; }
      }
      if (repeat === 'mensal') {
        const dia = $('#repeatMonthDay').value;
        updated.monthDay = dia === 'ultimo' ? 'ultimo' : Number(dia);
      }
      if (repeat === 'mensalSemana') {
        updated.weekIndex = Number($('#repeatWeekIndex').value);
        updated.weekDay = Number($('#repeatWeekDay').value);
      }
      updated.anchor = null;
      alignCycle(updated);
      updated.anchor = updated.cycleDate;
    } else {
      delete updated.cycleDate;
      delete updated.anchor;
      updated.until = '';
    }
    if (id) state.tasks = state.tasks.map(x => x.id === id ? updated : x);
    else state.tasks.push(updated);
    closeDialog();
    if (state.area !== 'notes' && area === state.area && tabId !== currentTabId()) state.activeTabs[area] = tabId;
    render();
    toast(id ? 'Tarefa atualizada.' : 'Tarefa criada.');
  });
  if (id) $('#deleteTask').onclick = () => {
    closeDialog();
    confirmDialog({
      title: 'Excluir tarefa', confirmLabel: 'Excluir',
      message: `A tarefa <strong>${esc(t.title)}</strong> será removida. Esta ação não pode ser desfeita.`,
      onConfirm: () => { state.tasks = state.tasks.filter(x => x.id !== id); render(); toast('Tarefa excluída.'); }
    });
  };
}

/* projetos que a aba escolhida oferece no seletor da tarefa */
const projectOptions = tabId => [['', 'Sem projeto'], ...projectsOfTab(tabId).map(p => [p.id, p.name])];
/* tarefas da mesma aba que podem vir antes desta */
const dependencyOptions = t => [['', 'Nada, pode começar já'], ...(t.tabId ? tasksOfTab(t.tabId) : []).filter(x => x.id !== t.id).map(x => [x.id, x.title.slice(0, 70)])];

/* ---------- Abas: criar, renomear, excluir ---------- */
function tabDialog(id) {
  const tab = id ? areaTabs().find(t => t.id === id) : null;
  const selected = tab?.icon || 'folder';
  openDialog(`<h2>${icon(tab ? 'pencil' : 'plus')}${tab ? 'Renomear aba' : 'Nova aba'}</h2>
    <p>${tab ? 'Mude o nome e o ícone. As tarefas e blocos continuam vinculados.' : 'Crie um espaço com o nome que fizer sentido para você.'}</p>
    <form id="tabForm">
      ${field('tabName', 'Nome da aba *', tab?.name || '', 'text', true)}
      <div class="field-group"><label>Ícone</label><div class="icon-picker">${TAB_ICONS.map(ic => `<button type="button" class="icon-choice ${ic === selected ? 'selected' : ''}" data-tab-icon="${ic}" title="${ic}" aria-label="Ícone ${ic}">${icon(ic)}</button>`).join('')}</div></div>
      ${tab ? '' : `<label class="checkbox-row"><input type="checkbox" id="tabTable" checked><span>Começar com uma tabela de tarefas</span></label>`}
      <div class="dialog-actions">
        <button type="button" class="outline-button" data-close>Cancelar</button>
        <button type="submit" class="primary-button">${tab ? 'Salvar' : 'Criar aba'}</button>
      </div>
    </form>`);
  let chosen = selected;
  $$('#tabForm [data-tab-icon]').forEach(btn => btn.onclick = () => {
    chosen = btn.dataset.tabIcon;
    $$('#tabForm [data-tab-icon]').forEach(x => x.classList.toggle('selected', x === btn));
  });
  $('#tabForm').onsubmit = e => {
    e.preventDefault();
    const name = $('#tabName').value.trim();
    if (!name) { $('#tabName').focus(); return; }
    if (areaTabs().some(t => t.id !== id && t.name.toLowerCase() === name.toLowerCase())) { toast('Já existe uma aba com esse nome.'); return; }
    if (tab) { tab.name = name; tab.icon = chosen; }
    else {
      const novo = { id: uid(), name, icon: chosen, table: $('#tabTable').checked };
      areaTabs().push(novo);
      state.activeTabs[state.area] = novo.id;
    }
    closeDialog(); render(); toast(tab ? 'Aba atualizada.' : 'Aba criada.');
  };
}

function duplicateTab(id) {
  const tabs = areaTabs();
  const i = tabs.findIndex(t => t.id === id);
  const tab = tabs[i];
  if (!tab) return;
  const novo = { ...tab, id: uid(), name: `${tab.name} (cópia)` };
  tabs.splice(i + 1, 0, novo);
  state.blocks[novo.id] = blocksOfTab(id).map(b => ({ ...b, id: uid(), checked: [...(b.checked || [])] }));
  const novosProjetos = {};
  projectsOfTab(id).forEach(p => { novosProjetos[p.id] = uid(); state.projects.push({ ...p, id: novosProjetos[p.id], tabId: novo.id, created: new Date().toISOString() }); });
  tasksOfTab(id).forEach(t => state.tasks.push({ ...t, id: uid(), tabId: novo.id, projectId: novosProjetos[t.projectId], created: new Date().toISOString() }));
  state.activeTabs[state.area] = novo.id;
  render(); toast('Aba duplicada com tarefas e blocos.');
}

function deleteTabDialog(id) {
  const tabs = areaTabs();
  const tab = tabs.find(t => t.id === id);
  if (!tab) return;
  if (tabs.length === 1) {
    toast('Cada área precisa de pelo menos uma aba.');
    return;
  }
  const nTasks = tasksOfTab(id).length, nBlocks = blocksOfTab(id).length, nProjects = projectsOfTab(id).length;
  const others = tabs.filter(t => t.id !== id);
  if (!nTasks && !nBlocks && !nProjects) {
    confirmDialog({
      title: 'Excluir aba', confirmLabel: 'Excluir aba',
      message: `A aba <strong>${esc(tab.name)}</strong> está vazia e será removida.`,
      onConfirm: () => removeTab(id, null)
    });
    return;
  }
  openDialog(`<h2>${icon('alert')}Excluir “${esc(tab.name)}”</h2>
    <p>Esta aba tem ${nProjects ? `${nProjects} ${nProjects === 1 ? 'projeto' : 'projetos'}, ` : ''}${nTasks} ${nTasks === 1 ? 'tarefa' : 'tarefas'} e ${nBlocks} ${nBlocks === 1 ? 'bloco' : 'blocos'}. Escolha o que fazer com esse conteúdo.</p>
    <form id="deleteTabForm">
      <label class="radio-card"><input type="radio" name="destino" value="move" checked><span><strong>Mover conteúdo para outra aba</strong><small>Nada é perdido: tarefas e blocos passam para a aba escolhida.</small></span></label>
      <div class="field full" style="margin:-3px 0 14px 34px"><label for="moveTarget">Mover para</label><select id="moveTarget">${others.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select></div>
      <label class="radio-card"><input type="radio" name="destino" value="delete"><span><strong>Excluir o conteúdo definitivamente</strong><small>As ${nTasks} tarefas e ${nBlocks} blocos desta aba serão apagados. Não dá para desfazer.</small></span></label>
      <div class="dialog-actions">
        <button type="button" class="outline-button" data-close>Cancelar</button>
        <button type="submit" class="primary-button">Excluir aba</button>
      </div>
    </form>`);
  $('#deleteTabForm').onsubmit = e => {
    e.preventDefault();
    const modo = $('#deleteTabForm input[name=destino]:checked').value;
    removeTab(id, modo === 'move' ? $('#moveTarget').value : null);
  };
}

function removeTab(id, moveTo) {
  const tabs = areaTabs();
  const i = tabs.findIndex(t => t.id === id);
  if (i < 0) return;
  if (moveTo) {
    state.tasks.forEach(t => { if (t.tabId === id) t.tabId = moveTo; });
    state.projects.forEach(p => { if (p.tabId === id) p.tabId = moveTo; });
    const dest = state.blocks[moveTo] ||= [];
    dest.push(...blocksOfTab(id));
    const destTab = tabs.find(t => t.id === moveTo);
    if (destTab && tasksOfTab(moveTo).length) destTab.table = true;
  } else {
    state.tasks = state.tasks.filter(t => t.tabId !== id);
    state.projects = state.projects.filter(p => p.tabId !== id);
  }
  delete state.blocks[id];
  delete state.views[id];
  tabs.splice(i, 1);
  if (state.activeTabs[state.area] === id) state.activeTabs[state.area] = (moveTo && tabs.some(t => t.id === moveTo)) ? moveTo : tabs[0].id;
  closeDialog(); render();
  toast(moveTo ? 'Aba excluída e conteúdo movido.' : 'Aba e conteúdo excluídos.');
}

/* ---------- Blocos: criar e editar ---------- */
const BLOCK_TYPES = [
  ['table', 'table', 'Tabela', 'Tarefas e prazos'], ['text', 'text', 'Texto', 'Anotações longas'],
  ['list', 'list', 'Lista', 'Itens em sequência'], ['checklist', 'check', 'Checklist', 'Itens marcáveis'],
  ['image', 'image', 'Imagem', 'Por endereço web'], ['link', 'link', 'Link', 'Referência externa'],
  ['quote', 'quote', 'Destaque', 'Frase ou lembrete'], ['divider', 'minus', 'Divisor', 'Separar seções']
];
const BLOCK_LABEL = Object.fromEntries(BLOCK_TYPES.map(([type, , label]) => [type, label]));

function blockDialog(id) {
  const tab = currentTab();
  const existing = id ? blocksOfTab(tab.id).find(b => b.id === id) : null;
  let selected = existing?.type || 'table';
  const picker = existing ? '' : `<div class="block-picker">${BLOCK_TYPES.map(([type, ic, title, help]) =>
    `<button type="button" class="block-choice ${type === selected ? 'selected' : ''}" data-block-type="${type}">${icon(ic)}<span><strong>${title}</strong><small>${help}</small></span></button>`).join('')}</div>`;
  openDialog(`<h2>${icon(existing ? 'pencil' : 'plus')}${existing ? 'Editar bloco' : 'Adicionar bloco'}</h2>
    <p>${existing ? `Bloco do tipo ${esc(BLOCK_LABEL[existing.type] || existing.type)}.` : 'Escolha o formato do conteúdo para esta aba.'}</p>
    <form id="blockForm">${picker}
      <div class="form-grid" style="margin-top:17px">
        ${field('blockTitle', 'Título (opcional)', existing?.title || '', 'text', true)}
        <div class="field full" id="blockValueField"><label for="blockValue">Conteúdo</label><textarea id="blockValue" placeholder="Escreva aqui">${esc(existing?.value || '')}</textarea></div>
      </div>
      <div class="dialog-actions">
        ${existing ? `<button type="button" class="danger-button" id="deleteBlock">Excluir bloco</button>` : ''}
        <button type="button" class="outline-button" data-close>Cancelar</button>
        <button type="submit" class="primary-button">${existing ? 'Salvar' : 'Adicionar'}</button>
      </div>
    </form>`);
  const syncFields = () => {
    $('#blockValueField').classList.toggle('hidden', ['table', 'divider'].includes(selected));
    $('#blockTitle').closest('.field').classList.toggle('hidden', selected === 'divider');
    $('#blockValue').placeholder = ['list', 'checklist'].includes(selected) ? 'Um item por linha'
      : ['link', 'image'].includes(selected) ? 'https://exemplo.com' : 'Escreva aqui';
  };
  $$('#blockForm [data-block-type]').forEach(btn => btn.onclick = () => {
    selected = btn.dataset.blockType;
    $$('#blockForm [data-block-type]').forEach(x => x.classList.toggle('selected', x === btn));
    syncFields();
  });
  syncFields();
  $('#blockForm').onsubmit = e => {
    e.preventDefault();
    const title = $('#blockTitle').value.trim();
    const value = $('#blockValue').value.trim();
    if (!['table', 'divider'].includes(selected) && !value) { $('#blockValue').focus(); toast('Escreva o conteúdo do bloco.'); return; }
    if (['image', 'link'].includes(selected) && !/^https?:\/\//i.test(value)) { toast('Use uma URL começando com https://'); return; }
    if (existing) {
      existing.title = title; existing.value = value;
      if (existing.type === 'checklist') existing.checked = (existing.checked || []).slice(0, value.split('\n').filter(Boolean).length);
      closeDialog(); render(); toast('Bloco atualizado.');
      return;
    }
    if (selected === 'table') {
      if (tab.table) { toast('Esta aba já tem a tabela de tarefas.'); return; }
      tab.table = true; closeDialog(); render(); toast('Tabela de tarefas ativada nesta aba.');
      return;
    }
    (state.blocks[tab.id] ||= []).push({ id: uid(), type: selected, title: title || BLOCK_LABEL[selected], value, checked: [] });
    closeDialog(); render(); toast('Bloco adicionado.');
  };
  if (existing) $('#deleteBlock').onclick = () => { closeDialog(); deleteBlock(existing.id); };
}

function deleteBlock(id) {
  const tab = currentTab();
  const b = blocksOfTab(tab.id).find(x => x.id === id);
  if (!b) return;
  confirmDialog({
    title: 'Remover bloco', confirmLabel: 'Remover',
    message: `O bloco <strong>${esc(b.title || BLOCK_LABEL[b.type] || b.type)}</strong> será removido desta aba.`,
    onConfirm: () => {
      state.blocks[tab.id] = blocksOfTab(tab.id).filter(x => x.id !== id);
      render(); toast('Bloco removido.');
    }
  });
}

function removeTableBlock() {
  const tab = currentTab();
  const n = tasksOfTab(tab.id).length;
  confirmDialog({
    title: 'Remover a tabela de tarefas',
    confirmLabel: n ? 'Remover mesmo assim' : 'Remover',
    message: n
      ? `Esta aba tem <strong>${n} ${n === 1 ? 'tarefa' : 'tarefas'}</strong>. A tabela deixa de aparecer, mas as tarefas continuam salvas e voltam se você ativar a tabela de novo.`
      : 'A tabela de tarefas deixará de aparecer nesta aba.',
    onConfirm: () => { tab.table = false; render(); toast('Tabela removida da aba.'); }
  });
}

/* ---------- Financeiro ---------- */
function accountDialog(id) {
  const a = state.accounts.find(x => x.id === id);
  openDialog(`<h2>${icon(a ? 'pencil' : 'wallet')}${a ? 'Editar conta' : 'Nova conta'}</h2>
    <p>Contas organizam os lançamentos sem criar entradas automáticas.</p>
    <form id="accountForm"><div class="form-grid">
      ${field('accountName', 'Nome da conta *', a?.name || '', 'text', true)}
      ${field('accountBalance', 'Saldo inicial (R$)', a ? a.initialBalance : 0, 'number', false, 'step="0.01"')}
    </div><div class="dialog-actions">
      <button type="button" class="outline-button" data-close>Cancelar</button>
      <button type="submit" class="primary-button">Salvar conta</button>
    </div></form>`);
  $('#accountForm').onsubmit = e => {
    e.preventDefault();
    const name = $('#accountName').value.trim();
    const initialBalance = Number($('#accountBalance').value || 0);
    if (!name) { $('#accountName').focus(); toast('Informe o nome da conta.'); return; }
    if (!Number.isFinite(initialBalance)) { $('#accountBalance').focus(); toast('Informe um saldo válido.'); return; }
    if (id) state.accounts = state.accounts.map(x => x.id === id ? { ...x, name, initialBalance } : x);
    else state.accounts.push({ id: uid(), name, initialBalance });
    closeDialog(); render(); toast(id ? 'Conta atualizada.' : 'Conta adicionada.');
  };
}

function transactionDialog(id) {
  const t = state.transactions.find(x => x.id === id);
  const accountOptions = [['', 'Sem conta']].concat(state.accounts.map(a => [a.id, a.name]));
  openDialog(`<h2>${icon(t ? 'pencil' : 'plus')}${t ? 'Editar lançamento' : 'Novo lançamento'}</h2>
    <p>Registre uma entrada ou saída para acompanhar o mês.</p>
    <form id="transactionForm"><div class="form-grid">
      ${field('transactionTitle', 'Descrição *', t?.title || '', 'text', true)}
      ${selectField('transactionType', 'Tipo', ['Saída', 'Entrada'], t?.type || 'Saída')}
      ${field('transactionAmount', 'Valor (R$)', t ? t.amount : '', 'number', false, 'step="0.01" min="0"')}
      ${field('transactionCategory', 'Categoria', t?.category || 'Geral')}
      ${selectField('transactionAccount', 'Conta', accountOptions, t?.accountId || '')}
      ${field('transactionDate', 'Data', t?.date || todayISO(), 'date')}
    </div>
    <div class="dialog-actions">
      ${t ? `<button type="button" class="danger-button" id="deleteTransaction">Excluir lançamento</button>` : ''}
      <button type="button" class="outline-button" data-close>Cancelar</button>
      <button type="submit" class="primary-button">Salvar lançamento</button>
    </div></form>`);
  $('#transactionForm').onsubmit = e => {
    e.preventDefault();
    const title = $('#transactionTitle').value.trim();
    const amount = Number($('#transactionAmount').value);
    if (!title) { $('#transactionTitle').focus(); toast('Descreva o lançamento.'); return; }
    if (!Number.isFinite(amount) || amount <= 0) { $('#transactionAmount').focus(); toast('Informe um valor maior que zero.'); return; }
    const data = {
      id: id || uid(), title, type: $('#transactionType').value, amount,
      category: $('#transactionCategory').value.trim() || 'Geral', accountId: $('#transactionAccount').value || '', date: $('#transactionDate').value || todayISO()
    };
    if (id) state.transactions = state.transactions.map(x => x.id === id ? data : x);
    else state.transactions.push(data);
    state.financeMonth = data.date.slice(0, 7);
    closeDialog(); render(); toast(id ? 'Lançamento atualizado.' : 'Lançamento salvo.');
  };
  if (id) $('#deleteTransaction').onclick = () => {
    closeDialog();
    confirmDialog({
      title: 'Excluir lançamento', confirmLabel: 'Excluir',
      message: `O lançamento <strong>${esc(t.title)}</strong> (${money(t.amount)}) será removido.`,
      onConfirm: () => { state.transactions = state.transactions.filter(x => x.id !== id); render(); toast('Lançamento excluído.'); }
    });
  };
}

/* ---------- Notes ---------- */
function noteDialog(id) {
  const n = state.notes.find(x => x.id === id);
  if (!n) return;
  openDialog(`<h2>${icon('pencil')}Editar anotação</h2><p>Ajuste o texto da anotação.</p>
    <form id="noteForm"><div class="field full"><label for="noteText">Anotação</label><textarea id="noteText" style="min-height:170px">${esc(n.text)}</textarea></div>
    <div class="dialog-actions">
      <button type="button" class="danger-button" id="deleteNote">Excluir anotação</button>
      <button type="button" class="outline-button" data-close>Cancelar</button>
      <button type="submit" class="primary-button">Salvar</button>
    </div></form>`);
  $('#noteForm').onsubmit = e => {
    e.preventDefault();
    const text = $('#noteText').value.trim();
    if (!text) { $('#noteText').focus(); return; }
    n.text = text; n.updated = new Date().toISOString();
    closeDialog(); render(); toast('Anotação atualizada.');
  };
  $('#deleteNote').onclick = () => {
    closeDialog();
    confirmDialog({
      title: 'Excluir anotação', confirmLabel: 'Excluir',
      message: 'A anotação será removida. Tarefas já criadas a partir dela continuam existindo.',
      onConfirm: () => { state.notes = state.notes.filter(x => x.id !== id); render(); toast('Anotação excluída.'); }
    });
  };
}

function noteToTaskDialog(noteId, text) {
  const note = noteId ? state.notes.find(n => n.id === noteId) : null;
  const source = text ?? note?.text ?? '';
  const when = parseWhen(source);
  const tabOptions = ['pessoal', 'trabalho'].flatMap(area =>
    areaTabs(area).filter(t => t.table).map(tab => [`${area}::${tab.id}`, `${area === 'pessoal' ? 'Pessoal' : 'Trabalho'} › ${tab.name}`]));
  const defaultTab = tabOptions[0]?.[0] || '';
  openDialog(`<h2>${icon('sparkle')}Criar tarefa a partir da nota?</h2>
    <p>Encontrei um compromisso no texto. Confira antes de criar — nada é salvo sem a sua confirmação.</p>
    <form id="noteTaskForm"><div class="form-grid">
      ${field('ntTitle', 'Tarefa *', when.title || source.slice(0, 80), 'text', true)}
      ${selectField('ntTab', 'Onde criar', tabOptions, defaultTab, true)}
      ${field('ntDate', 'Data', when.due || todayISO(), 'date')}
      ${field('ntTime', 'Horário', when.time, 'time')}
      ${selectField('ntPriority', 'Prioridade', PRIORITIES, 'Média')}
      ${selectField('ntStatus', 'Status', STATUSES, 'Nova')}
    </div>
    <div class="dialog-actions">
      <button type="button" class="outline-button" data-close>Só salvar a nota</button>
      <button type="submit" class="primary-button">Criar tarefa</button>
    </div></form>`);
  $('#noteTaskForm').onsubmit = e => {
    e.preventDefault();
    const title = $('#ntTitle').value.trim();
    if (!title) { $('#ntTitle').focus(); return; }
    const [area, tabId] = $('#ntTab').value.split('::');
    const task = {
      id: uid(), area, tabId, title, description: source, requester: 'Notes', owners: ['Sena'], dependents: [],
      due: $('#ntDate').value, time: $('#ntTime').value, status: $('#ntStatus').value,
      priority: $('#ntPriority').value, category: 'Anotação', created: new Date().toISOString()
    };
    state.tasks.push(task);
    if (note) note.taskId = task.id;
    closeDialog(); render();
    toast(`Tarefa criada em ${area === 'pessoal' ? 'Pessoal' : 'Trabalho'} › ${tabById(tabId)?.name}.`);
  };
}

/* ---------- Filtros e colunas ---------- */
function filtersDialog() {
  const tab = currentTab();
  const v = viewOf(tab.id);
  const all = tasksOfTab(tab.id);
  const uniq = arr => [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const owners = uniq(all.flatMap(t => t.owners));
  const requesters = uniq(all.map(t => t.requester));
  const categories = uniq(all.map(t => t.category));
  openDialog(`<h2>${icon('filter')}Filtrar ${esc(tab.name)}</h2>
    <p>Os filtros ficam salvos nesta aba até você limpar.</p>
    <form id="filtersForm">
      <div class="field-group"><label>Status</label>${STATUSES.map(s => `<label class="checkbox-row"><input type="checkbox" data-f-status="${s}" ${v.filters.status.includes(s) ? 'checked' : ''}><span>${s}</span></label>`).join('')}</div>
      <div class="field-group"><label>Prioridade</label>${PRIORITIES.map(p => `<label class="checkbox-row"><input type="checkbox" data-f-priority="${p}" ${v.filters.priority.includes(p) ? 'checked' : ''}><span>${p}</span></label>`).join('')}</div>
      <div class="form-grid">
        ${selectField('fOwner', 'Responsável', [['', 'Todos'], ...owners], v.filters.owner)}
        ${selectField('fRequester', 'Solicitante', [['', 'Todos'], ...requesters], v.filters.requester)}
        ${selectField('fCategory', 'Categoria', [['', 'Todas'], ...categories], v.filters.category)}
      </div>
      <p class="hint" style="margin-top:10px">Tarefas concluídas ficam na visão Histórico.</p>
      <div class="dialog-actions">
        <button type="button" class="danger-button" id="resetFilters">Limpar filtros</button>
        <button type="button" class="outline-button" data-close>Cancelar</button>
        <button type="submit" class="primary-button">Aplicar</button>
      </div>
    </form>`);
  $('#filtersForm').onsubmit = e => {
    e.preventDefault();
    v.filters.status = $$('#filtersForm [data-f-status]').filter(i => i.checked).map(i => i.dataset.fStatus);
    v.filters.priority = $$('#filtersForm [data-f-priority]').filter(i => i.checked).map(i => i.dataset.fPriority);
    v.filters.owner = $('#fOwner').value;
    v.filters.requester = $('#fRequester').value;
    v.filters.category = $('#fCategory').value;
    v.filters.hideDone = false;
    closeDialog(); render();
  };
  $('#resetFilters').onclick = () => {
    state.views[tab.id].filters = { status: [], priority: [], owner: '', requester: '', category: '', hideDone: false };
    closeDialog(); render(); toast('Filtros limpos.');
  };
}

function columnsDialog() {
  const tab = currentTab();
  const v = viewOf(tab.id);
  const ordered = [...v.columns, ...DEFAULT_COLUMNS.filter(k => !v.columns.includes(k))];
  openDialog(`<h2>${icon('columns')}Colunas de ${esc(tab.name)}</h2>
    <p>Escolha o que aparece na tabela e em que ordem. A coluna Tarefa é fixa.</p>
    <div id="columnsList">${ordered.map(k => {
    const col = COLUMNS.find(c => c.key === k);
    return `<div class="col-item" data-col="${k}">
        <input type="checkbox" ${v.columns.includes(k) ? 'checked' : ''} aria-label="Mostrar ${esc(col.label)}">
        <span class="grow">${esc(col.label)}</span>
        <button type="button" class="ghost-button" data-col-move="up" title="Mover para cima" aria-label="Mover ${esc(col.label)} para cima">${icon('up')}</button>
        <button type="button" class="ghost-button" data-col-move="down" title="Mover para baixo" aria-label="Mover ${esc(col.label)} para baixo">${icon('down')}</button>
      </div>`;
  }).join('')}</div>
    <div class="dialog-actions">
      <button type="button" class="danger-button" id="resetColumns">Restaurar padrão</button>
      <button type="button" class="outline-button" data-close>Cancelar</button>
      <button type="button" class="primary-button" id="saveColumns">Salvar</button>
    </div>`);
  $('#columnsList').addEventListener('click', e => {
    const btn = e.target.closest('[data-col-move]');
    if (!btn) return;
    const item = btn.closest('.col-item');
    const list = $('#columnsList');
    if (btn.dataset.colMove === 'up' && item.previousElementSibling) list.insertBefore(item, item.previousElementSibling);
    if (btn.dataset.colMove === 'down' && item.nextElementSibling) list.insertBefore(item.nextElementSibling, item);
  });
  $('#saveColumns').onclick = () => {
    const chosen = $$('#columnsList .col-item').filter(i => $('input', i).checked).map(i => i.dataset.col);
    if (!chosen.length) { toast('Deixe ao menos uma coluna visível.'); return; }
    v.columns = chosen;
    closeDialog(); render(); toast('Colunas atualizadas.');
  };
  $('#resetColumns').onclick = () => { v.columns = [...DEFAULT_COLUMNS]; closeDialog(); render(); toast('Colunas restauradas.'); };
}

/* ---------- Backup e atalhos ---------- */
function exportBackup() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `sena-planner-${todayISO()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Backup exportado.');
}
function importBackup(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = sanitize(JSON.parse(reader.result));
      confirmDialog({
        title: 'Importar backup', confirmLabel: 'Substituir tudo',
        message: `O backup tem <strong>${data.tasks.length} tarefas</strong>, ${data.notes.length} anotações e ${data.transactions.length} lançamentos. Isso substitui todo o conteúdo atual deste navegador.`,
        onConfirm: () => { state = data; render(); toast('Backup importado.'); }
      });
    } catch (e) {
      console.error('[Sena] backup inválido', e);
      toast('Arquivo de backup inválido.');
    }
  };
  reader.readAsText(file);
}
function shortcutsDialog() {
  const rows = [['N', 'Nova tarefa'], ['/', 'Ir para a busca'], ['T', 'Alternar tema claro/escuro'], ['C', 'Captura rápida (falar ou colar contexto)'], ['0 a 6', 'Hoje, Pessoal, Trabalho, Notes, Tracking Week, Agentes, Captura'], ['Enter', 'Abrir a tarefa em foco'], ['Esc', 'Fechar menu ou janela']];
  openDialog(`<h2>${icon('keyboard')}Atalhos de teclado</h2><p>Funcionam fora dos campos de texto.</p>
    <div class="kbd-list">${rows.map(([k, d]) => `<div class="kbd-row"><span>${esc(d)}</span><kbd>${esc(k)}</kbd></div>`).join('')}</div>
    <div class="dialog-actions"><button type="button" class="primary-button" data-close>Entendi</button></div>`);
}
