/* ============================================================
   Sena Planner — interações, menus contextuais e atalhos
   ============================================================ */
let searchCaret = null;
let noteTimer, searchTimer, bdaTimer;

/* ---------- Ações sobre tarefas ---------- */
function toggleTask(id, forceDone) {
  const t = state.tasks.find(x => x.id === id);
  if (!t) return;
  const done = forceDone ?? (t.status !== 'Concluída');
  if (done && state.timer?.taskId === id) pararTimer(true);
  t.status = done ? 'Concluída' : 'Pendente';
  t.completedAt = done ? new Date().toISOString() : null;
  /* tarefa repetida guarda o dia cumprido, que sobrevive à virada do ciclo */
  if (t.repeat && t.repeat !== 'nao') {
    t.history = Array.isArray(t.history) ? t.history : [];
    const dia = cycleOf(t);
    if (done) { if (!t.history.includes(dia)) t.history.push(dia); }
    else t.history = t.history.filter(d => d !== dia);
  }
  render();
  if (!done) toast('Tarefa reaberta.');
  else if (t.repeat && t.repeat !== 'nao') {
    const prox = nextCycle(cycleOf(t), t.repeat, t);
    const quando = prox === addDays(1) ? 'amanhã' : `${WEEK_LONG[parseISO(prox).getDay()]}, ${dateLabel(prox)}`;
    toast(`Feito. Volta ${quando}.`);
  }
  else toast('Concluída. Foi para o Histórico.', { label: 'Desfazer', fn: () => toggleTask(id, false) });
}
function duplicateTask(id) {
  const t = state.tasks.find(x => x.id === id);
  if (!t) return;
  state.tasks.push({ ...t, id: uid(), title: `${t.title} (cópia)`, status: 'Nova', completedAt: null, created: new Date().toISOString() });
  render(); toast('Tarefa duplicada.');
}
function deleteTaskById(id) {
  const t = state.tasks.find(x => x.id === id);
  if (!t) return;
  confirmDialog({
    title: 'Excluir tarefa', confirmLabel: 'Excluir',
    message: `A tarefa <strong>${esc(t.title)}</strong> será removida. Esta ação não pode ser desfeita.`,
    onConfirm: () => { state.tasks = state.tasks.filter(x => x.id !== id); render(); toast('Tarefa excluída.'); }
  });
}

/* ---------- Reordenação genérica ---------- */
function moveItem(list, id, delta) {
  const i = list.findIndex(x => x.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= list.length) return false;
  [list[i], list[j]] = [list[j], list[i]];
  return true;
}

/* ---------- Menus ---------- */
function tabMenu(anchor, id) {
  const tabs = areaTabs();
  const i = tabs.findIndex(t => t.id === id);
  const tab = tabs[i];
  if (!tab) return;
  const n = tasksOfTab(id).length, b = blocksOfTab(id).length;
  openMenu(anchor, [
    { icon: 'pencil', label: 'Renomear', action: () => tabDialog(id) },
    { icon: 'copy', label: 'Duplicar aba', action: () => duplicateTab(id) },
    'sep',
    { icon: 'left', label: 'Mover para a esquerda', disabled: i === 0, action: () => { if (moveItem(tabs, id, -1)) { render(); } } },
    { icon: 'right', label: 'Mover para a direita', disabled: i === tabs.length - 1, action: () => { if (moveItem(tabs, id, 1)) { render(); } } },
    'sep',
    { icon: tab.table ? 'minus' : 'table', label: tab.table ? 'Remover tabela de tarefas' : 'Adicionar tabela de tarefas', action: () => { state.activeTabs[state.area] = id; if (tab.table) { render(); removeTableBlock(); } else { tab.table = true; render(); toast('Tabela adicionada.'); } } },
    'sep',
    { icon: 'trash', label: 'Excluir aba', danger: true, disabled: tabs.length === 1, action: () => deleteTabDialog(id) }
  ], `${tab.name} · ${n} ${n === 1 ? 'tarefa' : 'tarefas'}, ${b} ${b === 1 ? 'bloco' : 'blocos'}`);
}

function taskMenu(anchor, id) {
  const t = state.tasks.find(x => x.id === id);
  if (!t) return;
  const done = t.status === 'Concluída';
  openMenu(anchor, [
    { icon: 'pencil', label: 'Editar tarefa', action: () => taskDialog(id) },
    { icon: 'check', label: done ? 'Reabrir tarefa' : 'Marcar como concluída', action: () => toggleTask(id) },
    { icon: 'copy', label: 'Duplicar', action: () => duplicateTask(id) },
    { icon: 'sparkle', label: 'Detalhar com IA (passos, tempo e dicas)', action: () => detalharTarefaIa(id) },
    'sep',
    {
      icon: 'repeat', label: t.repeat && t.repeat !== 'nao' ? `Repetição: ${repeatLabel(t)} (mudar)` : 'Repetir toda semana neste dia',
      action: () => {
        if (t.repeat && t.repeat !== 'nao') { taskDialog(id); return; }
        t.due ||= todayISO();
        t.repeat = 'dias';
        t.days = [parseISO(t.due).getDay()];
        t.cycleDate = t.due;
        t.history = Array.isArray(t.history) ? t.history : [];
        render();
        toast(`Agora esta tarefa volta toda ${WEEK_LONG[t.days[0]]}. Para outros dias, abra a tarefa.`);
      }
    },
    { icon: 'clock', label: 'Adiar para amanhã', action: () => { t.due = addDays(1); if (t.repeat && t.repeat !== 'nao') t.cycleDate = t.due; render(); toast('Prazo adiado para amanhã.'); } },
    { icon: 'calendar', label: 'Marcar para hoje', action: () => { t.due = todayISO(); render(); toast('Prazo alterado para hoje.'); } },
    'sep',
    { icon: 'trash', label: 'Excluir', danger: true, action: () => deleteTaskById(id) }
  ], t.title);
}

function blockMenu(anchor, id) {
  const tab = currentTab();
  const list = state.blocks[tab.id] || [];
  const i = list.findIndex(b => b.id === id);
  const b = list[i];
  if (!b) return;
  openMenu(anchor, [
    { icon: 'pencil', label: 'Editar bloco', disabled: b.type === 'divider', action: () => blockDialog(id) },
    { icon: 'copy', label: 'Duplicar', action: () => { list.splice(i + 1, 0, { ...b, id: uid(), checked: [...(b.checked || [])] }); render(); toast('Bloco duplicado.'); } },
    'sep',
    { icon: 'up', label: 'Mover para cima', disabled: i === 0, action: () => { if (moveItem(list, id, -1)) render(); } },
    { icon: 'down', label: 'Mover para baixo', disabled: i === list.length - 1, action: () => { if (moveItem(list, id, 1)) render(); } },
    'sep',
    { icon: 'trash', label: 'Remover bloco', danger: true, action: () => deleteBlock(id) }
  ], b.title || BLOCK_LABEL[b.type] || 'Bloco');
}

function transactionMenu(anchor, id) {
  const t = state.transactions.find(x => x.id === id);
  if (!t) return;
  openMenu(anchor, [
    { icon: 'pencil', label: 'Editar lançamento', action: () => transactionDialog(id) },
    { icon: 'copy', label: 'Duplicar', action: () => { state.transactions.push({ ...t, id: uid(), date: todayISO() }); state.financeMonth = monthKey(new Date()); render(); toast('Lançamento duplicado para hoje.'); } },
    'sep',
    {
      icon: 'trash', label: 'Excluir', danger: true, action: () => confirmDialog({
        title: 'Excluir lançamento', confirmLabel: 'Excluir',
        message: `O lançamento <strong>${esc(t.title)}</strong> (${money(t.amount)}) será removido.`,
        onConfirm: () => { state.transactions = state.transactions.filter(x => x.id !== id); render(); toast('Lançamento excluído.'); }
      })
    }
  ], t.title);
}

function noteMenu(anchor, id) {
  const n = state.notes.find(x => x.id === id);
  if (!n) return;
  openMenu(anchor, [
    { icon: 'pencil', label: 'Editar anotação', action: () => noteDialog(id) },
    { icon: 'sparkle', label: 'Transformar em tarefa', action: () => noteToTaskDialog(id) },
    { icon: 'layers', label: 'Organizar com IA (abas, projetos e tarefas)', action: () => { n.organizada = true; capturar(n.text, 'nota'); } },
    { icon: 'copy', label: 'Copiar texto', action: () => { navigator.clipboard?.writeText(n.text).then(() => toast('Texto copiado.'), () => toast('Não foi possível copiar.')); } },
    'sep',
    {
      icon: 'trash', label: 'Excluir', danger: true, action: () => confirmDialog({
        title: 'Excluir anotação', confirmLabel: 'Excluir',
        message: 'A anotação será removida. Tarefas já criadas a partir dela continuam existindo.',
        onConfirm: () => { state.notes = state.notes.filter(x => x.id !== id); render(); toast('Anotação excluída.'); }
      })
    }
  ]);
}

function columnMenu(anchor, key) {
  const v = viewOf(currentTab().id);
  const col = COLUMNS.find(c => c.key === key);
  openMenu(anchor, [
    { icon: 'up', label: 'Ordenar crescente', action: () => { v.sort = { key, dir: 'asc' }; render(); } },
    { icon: 'down', label: 'Ordenar decrescente', action: () => { v.sort = { key, dir: 'desc' }; render(); } },
    'sep',
    { icon: 'close', label: `Ocultar ${col?.label || 'coluna'}`, disabled: v.columns.length <= 1, action: () => { v.columns = v.columns.filter(k => k !== key); render(); } },
    { icon: 'columns', label: 'Configurar colunas…', action: () => columnsDialog() }
  ], col?.label);
}

function sortMenu(anchor) {
  const v = viewOf(currentTab().id);
  openMenu(anchor, [
    ...SORTS.map(s => ({ icon: v.sort.key === s.key ? 'check' : 'sort', label: s.label, action: () => { v.sort = { key: s.key, dir: v.sort.key === s.key ? v.sort.dir : 'asc' }; render(); } })),
    'sep',
    { icon: v.sort.dir === 'desc' ? 'down' : 'up', label: v.sort.dir === 'desc' ? 'Decrescente (inverter)' : 'Crescente (inverter)', action: () => { v.sort = { ...v.sort, dir: v.sort.dir === 'desc' ? 'asc' : 'desc' }; render(); } }
  ], 'Ordenar por');
}

function moreMenu(anchor) {
  openMenu(anchor, [
    { icon: 'download', label: 'Exportar backup (JSON)', action: exportBackup },
    { icon: 'upload', label: 'Importar backup', action: () => $('#importInput').click() },
    'sep',
    { icon: 'bot', label: 'Motores de IA (Claude, Gemini, NVIDIA…)', action: motoresDialog },
    { icon: 'target', label: 'Diagnóstico (microfone, voz, IA, avisos)', action: diagnosticoDialog },
    { icon: 'bell', label: avisosLigados() ? 'Avisos do Windows: ligados (desligar)' : 'Ligar avisos do Windows (lembretes e Monitor)', action: alternarAvisos },
    { icon: 'keyboard', label: 'Atalhos de teclado', action: shortcutsDialog },
    ...(acessoPublico ? [{ icon: 'close', label: 'Sair deste aparelho', action: sairDaConta }] : [])
  ], 'Sena Planner');
}

/* ---------- Clique (delegação) ---------- */
document.addEventListener('click', e => {
  /* menus abertos */
  const menuItem = e.target.closest('[data-menu-action]');
  if (menuItem) {
    const action = menuActions[Number(menuItem.dataset.menuAction)]?.action;
    closeMenu();
    action?.();
    return;
  }
  if (e.target.closest('[data-menu-layer]') && !e.target.closest('.menu')) { closeMenu(); return; }
  if ($('#menuRoot').innerHTML && !e.target.closest('.menu')) closeMenu();

  /* diálogos */
  if (e.target.closest('[data-close]')) { closeDialog(); return; }
  if (e.target.classList.contains('dialog-backdrop')) { closeDialog(); return; }

  /* topo */
  if (e.target.closest('#themeButton')) { state.theme = state.theme === 'light' ? 'dark' : 'light'; render(); return; }
  if (e.target.closest('#notificationButton')) { notificationOpen = !notificationOpen; renderNotifications(); return; }
  if (e.target.closest('#closeNotifications')) { notificationOpen = false; renderNotifications(); return; }
  if (e.target.closest('#moreButton')) { moreMenu(e.target.closest('#moreButton')); return; }

  /* áreas e abas */
  const area = e.target.closest('[data-area]');
  if (area) {
    state.area = area.dataset.area;
    notificationOpen = false;
    render();
    return;
  }

  /* BDA AG */
  if (e.target.closest('#bdaAtual')) { bdaSel = bdaSemanaReferencia(); bdaFoco = null; render(); return; }
  const bdaRow = e.target.closest('.bda-row');
  if (bdaRow) { bdaSel = { n: Number(bdaRow.dataset.bdaSemana), year: Number(bdaRow.dataset.bdaAno) }; bdaFoco = null; render(); return; }
  const tabMenuBtn = e.target.closest('[data-tab-menu]');
  if (tabMenuBtn) { tabMenu(tabMenuBtn, tabMenuBtn.dataset.tabMenu); return; }
  const tab = e.target.closest('[data-tab]');
  if (tab) { state.activeTabs[state.area] = tab.dataset.tab; searchCaret = null; render(); return; }
  if (e.target.closest('#addTabButton')) { tabDialog(); return; }

  /* visão e período */
  const mode = e.target.closest('[data-view-mode]');
  if (mode) { viewOf(currentTab().id).mode = mode.dataset.viewMode; render(); return; }
  const period = e.target.closest('[data-period]');
  if (period) { state.period = period.dataset.period; render(); return; }
  const calShift = e.target.closest('[data-cal-shift]');
  if (calShift) {
    const v = viewOf(currentTab().id);
    const n = Number(calShift.dataset.calShift);
    v.calMonth = n === 0 ? monthKey(new Date()) : shiftMonth(v.calMonth, n);
    render(); return;
  }
  const dayShift = e.target.closest('[data-day-shift]');
  if (dayShift) {
    const v = viewOf(currentTab().id);
    const n = Number(dayShift.dataset.dayShift);
    if (n === 0) v.day = todayISO();
    else {
      const base = isValidISODate(v.day) ? v.day : todayISO();
      const d = parseISO(base); d.setDate(d.getDate() + n); v.day = iso(d);
    }
    render(); return;
  }
  const calDay = e.target.closest('[data-cal-day]');
  if (calDay) {
    const v = viewOf(currentTab().id);
    v.day = calDay.dataset.calDay; v.mode = 'dia';
    render(); return;
  }
  const financeShift = e.target.closest('[data-finance-shift]');
  if (financeShift) { state.financeMonth = shiftMonth(state.financeMonth, Number(financeShift.dataset.financeShift)); render(); return; }
  const financeAccount = e.target.closest('[data-finance-account]');
  if (financeAccount) { state.financeAccountId = financeAccount.dataset.financeAccount || ''; render(); return; }

  /* busca, filtros, ordenação, colunas */
  if (e.target.closest('#clearSearch')) { viewOf(currentTab().id).search = ''; searchCaret = null; render(); return; }
  if (e.target.closest('#filterButton')) { filtersDialog(); return; }
  if (e.target.closest('#sortButton')) { sortMenu(e.target.closest('#sortButton')); return; }
  if (e.target.closest('#columnsButton')) { columnsDialog(); return; }
  const colMenuBtn = e.target.closest('[data-col-menu]');
  if (colMenuBtn) { columnMenu(colMenuBtn, colMenuBtn.dataset.colMenu); return; }
  const sortCol = e.target.closest('[data-sort-col]');
  if (sortCol) {
    const v = viewOf(currentTab().id);
    const key = sortCol.dataset.sortCol;
    v.sort = { key, dir: v.sort.key === key && v.sort.dir === 'asc' ? 'desc' : 'asc' };
    render(); return;
  }
  const dropFilter = e.target.closest('[data-drop-filter]');
  if (dropFilter) {
    const v = viewOf(currentTab().id);
    const kind = dropFilter.dataset.dropFilter, value = dropFilter.dataset.dropValue;
    if (kind === 'status' || kind === 'priority') v.filters[kind] = v.filters[kind].filter(x => x !== value);
    else if (kind === 'hideDone') v.filters.hideDone = false;
    else v.filters[kind] = '';
    render(); return;
  }
  if (e.target.closest('#clearFilters, #clearFiltersEmpty')) {
    const v = viewOf(currentTab().id);
    v.filters = { status: [], priority: [], owner: '', requester: '', category: '', hideDone: false };
    v.search = ''; searchCaret = null;
    render(); return;
  }

  /* tarefas */
  const toggle = e.target.closest('[data-toggle-task]');
  if (toggle) { e.stopPropagation(); toggleTask(toggle.dataset.toggleTask); return; }
  const taskMenuBtn = e.target.closest('[data-task-menu]');
  if (taskMenuBtn) { e.stopPropagation(); taskMenu(taskMenuBtn, taskMenuBtn.dataset.taskMenu); return; }
  const row = e.target.closest('[data-task]');
  /* botões dentro da linha (cronômetro, pasta) têm o próprio clique */
  if (row && !e.target.closest('[data-timer],[data-abrir]')) {
    if (row.closest('#notificationPanel')) {
      const t = state.tasks.find(x => x.id === row.dataset.task);
      if (t) { state.area = t.area; state.activeTabs[t.area] = t.tabId; notificationOpen = false; render(); }
    }
    taskDialog(row.dataset.task);
    return;
  }
  if (e.target.closest('#newTaskButton,#addTaskButton,#footerAddButton,#emptyAddTask')) { taskDialog(); return; }

  /* blocos */
  const blockMenuBtn = e.target.closest('[data-block-menu]');
  if (blockMenuBtn) { blockMenu(blockMenuBtn, blockMenuBtn.dataset.blockMenu); return; }
  if (e.target.closest('#addBlockButton,#emptyAddBlock')) { blockDialog(); return; }

  /* financeiro */
  const transMenuBtn = e.target.closest('[data-transaction-menu]');
  if (transMenuBtn) { e.stopPropagation(); transactionMenu(transMenuBtn, transMenuBtn.dataset.transactionMenu); return; }
  const transRow = e.target.closest('[data-transaction]');
  if (transRow) { transactionDialog(transRow.dataset.transaction); return; }
  if (e.target.closest('#addAccountButton')) { accountDialog(); return; }
  if (e.target.closest('#addTransactionButton,#emptyAddTransaction')) { transactionDialog(); return; }

  /* notes */
  const noteMenuBtn = e.target.closest('[data-note-menu]');
  if (noteMenuBtn) { noteMenu(noteMenuBtn, noteMenuBtn.dataset.noteMenu); return; }
  if (e.target.closest('#saveNoteButton')) { saveNote(); return; }
});

/* ---------- Entrada de texto ---------- */
document.addEventListener('input', e => {
  if (e.target.id === 'searchInput') {
    const v = viewOf(currentTab().id);
    v.search = e.target.value;
    searchCaret = e.target.selectionStart;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => render(), 220);
    return;
  }
  if (e.target.id === 'noteInput') {
    notaRascunho = e.target.value;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(renderNoteDetection, 260);
  }
  if (e.target.id === 'bdaSemanaInput' || e.target.id === 'bdaAnoInput') {
    bdaFoco = e.target.id;
    clearTimeout(bdaTimer);
    bdaTimer = setTimeout(() => {
      const semana = Number($('#bdaSemanaInput')?.value);
      const ano = Number($('#bdaAnoInput')?.value);
      if (!Number.isFinite(semana) || !Number.isFinite(ano) || !semana || !ano) return;
      bdaSel = { n: semana, year: ano };
      render();
    }, 300);
  }
});

document.addEventListener('change', e => {
  const check = e.target.closest('[data-check-block]');
  if (check) {
    const block = blocksOfTab(currentTab().id).find(b => b.id === check.dataset.checkBlock);
    if (!block) return;
    block.checked ||= [];
    block.checked[Number(check.dataset.checkIndex)] = check.checked;
    render();
    return;
  }
  if (e.target.id === 'importInput' && e.target.files?.[0]) {
    importBackup(e.target.files[0]);
    e.target.value = '';
  }
});

/* ---------- Notes: salvar com confirmação ---------- */
function saveNote() {
  const input = $('#noteInput');
  const text = input.value.trim();
  if (!text) { input.focus(); toast('Escreva algo antes de salvar.'); return; }
  if (ditado?.alvo === 'noteInput') pararDitado(true);
  const note = { id: uid(), text, created: new Date().toISOString() };
  state.notes.push(note);
  notaRascunho = '';
  const when = parseWhen(text);
  render();
  if (when.due || when.time) noteToTaskDialog(note.id, text);
  else toast('Nota salva.');
}

/* ---------- Arrastar e soltar (abas e blocos) ---------- */
let dragKind = null, dragId = null;
document.addEventListener('dragstart', e => {
  const tabWrap = e.target.closest('[data-tab-wrap]');
  const blockWrap = e.target.closest('[data-block-wrap]');
  const el = tabWrap || blockWrap;
  if (!el) return;
  dragKind = tabWrap ? 'tab' : 'block';
  dragId = tabWrap ? tabWrap.dataset.tabWrap : blockWrap.dataset.blockWrap;
  el.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', dragId);
});
document.addEventListener('dragover', e => {
  if (!dragKind) return;
  const el = e.target.closest(dragKind === 'tab' ? '[data-tab-wrap]' : '[data-block-wrap]');
  if (!el) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  $$('.drag-over').forEach(x => x.classList.remove('drag-over'));
  el.classList.add('drag-over');
});
document.addEventListener('drop', e => {
  if (!dragKind) return;
  const el = e.target.closest(dragKind === 'tab' ? '[data-tab-wrap]' : '[data-block-wrap]');
  if (!el) return;
  e.preventDefault();
  const targetId = dragKind === 'tab' ? el.dataset.tabWrap : el.dataset.blockWrap;
  const list = dragKind === 'tab' ? areaTabs() : (state.blocks[currentTab().id] || []);
  const from = list.findIndex(x => x.id === dragId);
  const to = list.findIndex(x => x.id === targetId);
  if (from >= 0 && to >= 0 && from !== to) {
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    render();
  }
  dragKind = dragId = null;
});
document.addEventListener('dragend', () => {
  $$('.dragging,.drag-over').forEach(x => x.classList.remove('dragging', 'drag-over'));
  dragKind = dragId = null;
});

/* ---------- Teclado ---------- */
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if ($('#menuRoot').innerHTML) { closeMenu(); return; }
    if ($('#dialogRoot').innerHTML) { closeDialog(); return; }
    if (notificationOpen) { notificationOpen = false; renderNotifications(); }
    return;
  }
  if (e.key === 'Enter' && e.target.matches('[data-task]')) { e.preventDefault(); taskDialog(e.target.dataset.task); return; }
  if (e.key === 'Enter' && e.target.matches('[data-transaction]')) { e.preventDefault(); transactionDialog(e.target.dataset.transaction); return; }

  const typing = e.target.matches('input, textarea, select') || e.target.isContentEditable;
  if (typing || e.ctrlKey || e.metaKey || e.altKey || $('#dialogRoot').innerHTML) return;

  if (e.key === 'n' || e.key === 'N') { e.preventDefault(); if (state.area !== 'notes') taskDialog(); }
  else if (e.key === '/') { e.preventDefault(); $('#searchInput')?.focus(); }
  else if (e.key === 't' || e.key === 'T') { state.theme = state.theme === 'light' ? 'dark' : 'light'; render(); }
  else if (ATALHOS_AREA[e.key]) { state.area = ATALHOS_AREA[e.key]; render(); }
  else if (e.key === 'c' || e.key === 'C') { e.preventDefault(); capturaRapida(); }
  else if (e.key === '?') shortcutsDialog();
});

/* fecha menus quando a largura muda (giro de tela, redimensionar a janela);
   ignora mudanças só de altura, como o teclado virtual do celular abrindo */
let lastWidth = window.innerWidth;
window.addEventListener('resize', () => {
  if (window.innerWidth === lastWidth) return;
  lastWidth = window.innerWidth;
  if ($('#menuRoot').innerHTML) closeMenu();
});

/* ---------- Ponte de inspeção (usada pelos testes automatizados) ---------- */
Object.defineProperty(window, 'state', { get: () => state, configurable: true });
Object.assign(window, { buscarPedidosAtlas, aplicarPedidoAtlas, diagnosticoDialog, primeirosPassos, STATUSES, tempoGasto, render, detalharTarefaIa, lembretes, avisarSistema, alternarAvisos, capturar, desfazerCaptura, aplicarCaptura, planoLocal, monitorProjeto, analisarProjetoIa, executarAgente, currentTab, areaTabs, viewOf, todayISO, addDays, parseWhen, tabById, rolloverTasks, nextCycle, prevCycle, lastOccurrences, repeatLabel, streak, toggleTask, bdaWeekOf, bdaWeekRange, bdaSemanaReferencia });

/* ---------- Virada do dia ----------
   Roda ao abrir e enquanto a janela fica aberta: quando o dia muda, as tarefas
   repetidas voltam a aparecer abertas. */
let diaCorrente = todayISO();
setInterval(() => {
  const hoje = todayISO();
  if (hoje === diaCorrente) return;
  diaCorrente = hoje;
  const mudou = rolloverTasks();
  render();
  if (mudou) toast('Novo dia: as tarefas repetidas voltaram para a lista.');
}, 30000);
/* voltou para esta aba: traz o que outro aparelho mudou (se você não acabou de editar aqui) */
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && Date.now() - ultimaEdicao > 3000 && !ditado && !$('#dialogRoot').innerHTML) pullCloudState();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden || todayISO() === diaCorrente) return;
  diaCorrente = todayISO();
  rolloverTasks();
  render();
});

/* ---------- Início ---------- */
/* abrir direto numa área: .../#hoje, #pessoal, #trabalho, #notes */
const areaDaUrl = decodeURIComponent(location.hash || '').replace('#', '').toLowerCase();
if (['hoje', 'pessoal', 'trabalho', 'notes', 'bda', 'agentes', 'captura'].includes(areaDaUrl)) state.area = areaDaUrl;
rolloverTasks();
agentesAutomaticos();
render();
markSaved();
verificarSessao();
pullCloudState().then(() => buscarPedidosAtlas());
if (!sessionStorage.getItem('sena-notifications-shown')) {
  notificationOpen = true;
  renderNotifications();
  sessionStorage.setItem('sena-notifications-shown', '1');
}
