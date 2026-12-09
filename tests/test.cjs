/* Teste funcional do Sena Planner em DOM real (jsdom).
   Percorre os fluxos de abas, tarefas, filtros, visões, blocos, finanças e notas.
   Uso: node test.cjs                                                            */
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const html = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'dist', 'index.html'), 'utf8');
let pass = 0, fail = 0;
const results = [];
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; results.push(`  OK   ${name}`); }
  else { fail++; results.push(`  FALHA ${name}${extra ? ' — ' + extra : ''}`); }
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

function boot(seedStorage) {
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', url: 'http://127.0.0.1:8877/', pretendToBeVisual: true
  });
  const { window } = dom;
  if (seedStorage) { /* aplicado antes via beforeParse não é possível aqui; ver bootWithStorage */ }
  return dom;
}

function bootWithStorage(entries, hash = '') {
  return new JSDOM(html, {
    runScripts: 'dangerously', url: 'http://127.0.0.1:8877/' + hash, pretendToBeVisual: true,
    beforeParse(window) {
      Object.entries(entries || {}).forEach(([k, v]) => window.localStorage.setItem(k, v));
      window.matchMedia = q => ({ matches: /min-width:\s*701px/.test(q), media: q, addListener() { }, removeListener() { }, addEventListener() { }, removeEventListener() { } });
      window.HTMLElement.prototype.scrollIntoView = () => { };
      /* servidor local simulado: window.__manual manda na resposta de /api/manual */
      window.__manual = { ok: true, caminho: 'D:\\Syntra\\0. Manual das Agências\\Dashboard\\Painel - Manual das Agências.html', nome: 'Painel - Manual das Agências.html', mtime: 1000, tamanho: 45798, script: 'D:\\Syntra\\0. Manual das Agências\\Dashboard\\Dashboard Agencias.py', gerando: false };
      window.__postados = [];
      window.fetch = async (url, opts = {}) => {
        if (String(url).startsWith('/api/manual/config')) {
          const corpo = JSON.parse(opts.body || '{}');
          window.__postados.push(corpo.manualPath);
          if (!/\.html?$/i.test(corpo.manualPath || '')) return { json: async () => ({ ok: false, erro: 'O caminho precisa terminar em .html' }) };
          window.__manual = { ...window.__manual, ok: true, caminho: corpo.manualPath, nome: 'Painel.html', mtime: 2000 };
          return { json: async () => ({ ok: true, status: window.__manual }) };
        }
        if (String(url).startsWith('/api/manual/gerar')) {
          window.__gerou = (window.__gerou || 0) + 1;
          const resposta = window.__gerarResposta || { ok: true, segundos: '1.2', saida: 'Painel atualizado : Painel - Manual das Agências.html', status: { ...window.__manual, mtime: 9000 } };
          if (resposta.ok) window.__manual = resposta.status;
          return { json: async () => resposta };
        }
        if (String(url).startsWith('/api/manual')) return { json: async () => window.__manual };
        if (String(url).startsWith('/api/ia/status')) return { ok: true, json: async () => ({ ia: !!window.__plano, modelo: 'Teste', motores: window.__plano ? [{ id: 'cli', nome: 'Claude (teste)' }] : [] }) };
        if (String(url).startsWith('/api/atlas/inbox/ack')) { window.__atlasAck = JSON.parse(opts.body || '{}').resultados; return { json: async () => ({ ok: true }) }; }
        if (String(url).startsWith('/api/atlas/inbox')) { const itens = window.__atlasItens || []; window.__atlasItens = []; return { ok: true, json: async () => ({ ok: true, itens }) }; }
        if (String(url).startsWith('/api/planejar')) { window.__pedidoDia = JSON.parse(opts.body || '{}'); return { json: async () => window.__planoDia || ({ ok: false, semIa: true }) }; }
        if (String(url).startsWith('/api/abrir')) { window.__abriu = JSON.parse(opts.body || '{}').caminho; return { json: async () => ({ ok: true }) }; }
        if (String(url).startsWith('/api/ia/testar')) return { json: async () => ({ ok: true, ms: 900, motor: 'Google Gemini · teste' }) };
        if (String(url).startsWith('/api/ia/config')) {
          if (opts.method === 'POST') window.__configSalva = JSON.parse(opts.body || '{}');
          return { json: async () => ({ ok: true, preferido: '', ordem: ['gemini'], itens: [
            { id: 'cli', nome: 'Claude (sua assinatura)', tipo: 'Assinatura', pronto: false },
            { id: 'gemini', nome: 'Google Gemini', tipo: 'Online', pronto: true, chave: '••••abcd', daTela: true, modelo: 'gemini-3.5-flash', chaveEm: 'aistudio.google.com/apikey' },
            { id: 'nvidia', nome: 'NVIDIA Nemotron', tipo: 'Online', pronto: false, modelo: 'nvidia/nemotron-3-nano-30b-a3b', chaveEm: 'build.nvidia.com' }] }) };
        }
        if (String(url).startsWith('/api/voz/trecho')) { window.__vozRecebida = (window.__vozRecebida || 0) + 1; return { json: async () => ({ ok: true, texto: 'teste de microfone do Carlos', motor: 'Whisper small' }) }; }
        if (String(url).startsWith('/api/voz/')) return { ok: true, json: async () => ({ ok: true, whisper: false }) };
        if (String(url).startsWith('/api/projeto/analise')) {
          window.__analises = (window.__analises || 0) + 1;
          window.__ultimaAnalise = JSON.parse(opts.body || '{}').projeto;
          return { json: async () => window.__analise || ({ ok: false, semIa: true, erro: 'sem motor' }) };
        }
        if (String(url).startsWith('/api/captura/plano')) {
          window.__pedidosCaptura = (window.__pedidosCaptura || 0) + 1;
          window.__ultimoContexto = JSON.parse(opts.body || '{}').contexto;
          window.__ultimoTexto = JSON.parse(opts.body || '{}').texto;
          if (window.__plano) return { json: async () => ({ ok: true, plano: window.__plano, motor: 'Claude (teste)', links: [] }) };
          return { json: async () => ({ ok: false, semIa: true, erro: 'sem motor', links: [] }) };
        }
        throw new Error('rota não simulada: ' + url);
      };
    }
  });
}

(async function run() {
  /* ===================== 1. Carga inicial ===================== */
  let dom = bootWithStorage({});
  let { window } = dom;
  const doc = window.document;
  const $ = s => doc.querySelector(s);
  const $$ = s => [...doc.querySelectorAll(s)];
  const click = el => { if (!el) throw new Error('elemento inexistente para clique'); el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true })); };
  const clickSel = s => click($(s));
  const setVal = (s, v) => { const el = $(s); el.value = v; el.dispatchEvent(new window.Event('input', { bubbles: true })); };
  const submit = s => $(s).dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  const menuItem = label => $$('#menuRoot .menu button').find(b => b.textContent.trim().toLowerCase().includes(label.toLowerCase()));
  const st = () => window.state;
  const closeDialogTest = () => { const b = $('#dialogRoot [data-close]'); if (b) click(b); };
  await sleep(60);

  results.push('\n[1] Carga inicial e navegação');
  ok('página monta sem erro de script', !!$('#content').innerHTML);
  ok('abas de Pessoal aparecem', $$('.tab-wrap').length === 2);
  ok('tabela de tarefas renderiza', $$('.tasks-table tbody tr[data-task]').length > 0);
  ok('todas as abas têm menu "..."', $$('.tab-wrap [data-tab-menu]').length === $$('.tab-wrap').length);
  ok('frase de protótipo removida', !doc.body.textContent.includes('Protótipo local'));
  ok('indicador de gravação presente', /Salvo às|Salvando/.test($('#saveState').textContent));
  ok('nenhum emoji na interface', !/[\u{1F300}-\u{1FAFF}\u{2700}-\u{27BF}]/u.test(doc.body.textContent));
  ok('botão + usa ícone SVG', $('#addTabButton').querySelector('svg') && !$('#addTabButton').textContent.includes('＋'));

  click($$('[data-area]').find(b => b.dataset.area === 'trabalho'));
  await sleep(20);
  ok('troca para Trabalho', st().area === 'trabalho' && $$('.tab-wrap').length === 3);
  click($$('[data-area]').find(b => b.dataset.area === 'notes'));
  await sleep(20);
  ok('troca para Notes', st().area === 'notes' && !!$('#noteInput'));
  ok('Notes esconde abas', $('#tabsRow').classList.contains('hidden'));
  click($$('[data-area]').find(b => b.dataset.area === 'pessoal'));
  await sleep(20);

  /* ===================== 2. Abas ===================== */
  results.push('\n[2] Abas: criar, renomear, duplicar, mover, excluir');
  clickSel('#addTabButton');
  setVal('#tabName', 'Projetos');
  click($('[data-tab-icon="target"]'));
  submit('#tabForm');
  await sleep(20);
  ok('cria aba nova', st().tabs.pessoal.length === 3 && st().tabs.pessoal[2].name === 'Projetos');
  ok('aba nova fica ativa', window.currentTab().name === 'Projetos');
  ok('ícone escolhido é aplicado', st().tabs.pessoal[2].icon === 'target');

  clickSel('#addTabButton');
  setVal('#tabName', 'projetos');
  submit('#tabForm');
  await sleep(20);
  ok('bloqueia aba com nome repetido', st().tabs.pessoal.length === 3);
  clickSel('[data-close]');

  const atividadesId = st().tabs.pessoal[0].id;
  const tarefasAntes = st().tasks.filter(t => t.tabId === atividadesId).length;
  click($(`[data-tab-menu="${atividadesId}"]`));
  ok('menu da aba abre', !!$('#menuRoot .menu'));
  click(menuItem('Renomear'));
  setVal('#tabName', 'Meu dia');
  submit('#tabForm');
  await sleep(20);
  ok('renomeia aba', st().tabs.pessoal[0].name === 'Meu dia');
  ok('renomear não desvincula tarefas', st().tasks.filter(t => t.tabId === atividadesId).length === tarefasAntes && tarefasAntes > 0);

  click($(`[data-tab-menu="${atividadesId}"]`));
  click(menuItem('Duplicar aba'));
  await sleep(20);
  ok('duplica aba com tarefas', st().tabs.pessoal.length === 4 && st().tasks.filter(t => t.tabId === window.currentTab().id).length === tarefasAntes);
  const copiaId = window.currentTab().id;

  click($(`[data-tab-menu="${copiaId}"]`));
  click(menuItem('Mover para a esquerda'));
  await sleep(20);
  ok('move aba para a esquerda', st().tabs.pessoal[0].id === copiaId);

  click($(`[data-tab-menu="${copiaId}"]`));
  click(menuItem('Excluir aba'));
  await sleep(20);
  ok('exclusão mostra impacto e opções', /Mover conteúdo para outra aba/.test($('#dialogRoot').textContent));
  const destino = $('#moveTarget').value;
  const noDestinoAntes = st().tasks.filter(t => t.tabId === destino).length;
  const naCopia = st().tasks.filter(t => t.tabId === copiaId).length;
  submit('#deleteTabForm');
  await sleep(20);
  ok('exclui aba movendo o conteúdo', !st().tabs.pessoal.some(t => t.id === copiaId) && st().tasks.filter(t => t.tabId === destino).length === noDestinoAntes + naCopia);

  const projetosId = st().tabs.pessoal.find(t => t.name === 'Projetos').id;
  click($(`[data-tab-menu="${projetosId}"]`));
  click(menuItem('Excluir aba'));
  await sleep(20);
  ok('aba vazia exclui com confirmação simples', /será removida/.test($('#dialogRoot').textContent));
  clickSel('#confirmAction');
  await sleep(20);
  ok('aba vazia é removida', !st().tabs.pessoal.some(t => t.id === projetosId));

  while (st().tabs.pessoal.length > 1) st().tabs.pessoal.pop();
  window.render();
  await sleep(20);
  const unicoId = st().tabs.pessoal[0].id;
  click($(`[data-tab-menu="${unicoId}"]`));
  ok('última aba não pode ser excluída', menuItem('Excluir aba').disabled);
  window.closeMenu();

  /* ===================== 3. Tarefas ===================== */
  results.push('\n[3] Tarefas: criar, concluir, duplicar, menu, excluir');
  const antes = st().tasks.length;
  clickSel('#newTaskButton');
  setVal('#taskTitle', 'Tarefa de teste');
  setVal('#taskOwners', 'Sena, Ana');
  setVal('#taskDate', window.todayISO());
  setVal('#taskTime', '09:00');
  $('#taskPriority').value = 'Alta';
  submit('#taskForm');
  await sleep(20);
  ok('cria tarefa', st().tasks.length === antes + 1);
  const nova = st().tasks.find(t => t.title === 'Tarefa de teste');
  ok('responsáveis viram lista', nova.owners.length === 2);

  click($(`[data-toggle-task="${nova.id}"]`));
  await sleep(20);
  ok('checkbox conclui a tarefa', st().tasks.find(t => t.id === nova.id).status === 'Concluída');
  ok('concluída some da lista de tarefas', !$(`tr[data-task="${nova.id}"]`));
  ok('aviso oferece Desfazer', !!$('#toast .toast-acao'));
  click($('#toast .toast-acao'));
  await sleep(20);
  ok('Desfazer reabre a tarefa', st().tasks.find(t => t.id === nova.id).status === 'Pendente');
  ok('reaberta volta para a lista', !!$(`tr[data-task="${nova.id}"]`));

  /* Histórico: concluir manda para lá; desmarcar lá reabre */
  click($(`[data-toggle-task="${nova.id}"]`));
  await sleep(20);
  clickSel('[data-view-mode="historico"]');
  await sleep(20);
  ok('visão Histórico mostra a concluída', !!$(`.hist-linha[data-task="${nova.id}"]`));
  ok('Histórico agrupa por dia (Hoje)', [...doc.querySelectorAll('.hist-titulo')].some(h => h.textContent.startsWith('Hoje')));
  click($(`.hist-linha [data-toggle-task="${nova.id}"]`));
  await sleep(20);
  ok('desmarcar no Histórico reabre', st().tasks.find(t => t.id === nova.id).status === 'Pendente');
  ok('reaberta sai do Histórico', !$(`.hist-linha[data-task="${nova.id}"]`));
  /* Calendário mostra as concluídas e o Dia permite reabrir */
  clickSel('[data-view-mode="lista"]');
  await sleep(20);
  click($(`[data-toggle-task="${nova.id}"]`));
  await sleep(20);
  clickSel('[data-view-mode="calendario"]');
  await sleep(20);
  ok('Calendário mostra a concluída riscada', [...doc.querySelectorAll('.cal-item.is-done')].some(e => e.textContent.includes('Tarefa de teste')));
  clickSel(`[data-cal-day="${window.todayISO()}"]`);
  await sleep(20);
  ok('Dia mostra "Concluídas neste dia"', !!$(`.hist-dia [data-toggle-task="${nova.id}"]`));
  click($(`.hist-dia [data-toggle-task="${nova.id}"]`));
  await sleep(20);
  ok('reabrir pelo Dia funciona', st().tasks.find(t => t.id === nova.id).status === 'Pendente');
  clickSel('[data-view-mode="lista"]');
  await sleep(20);

  click($(`[data-task-menu="${nova.id}"]`));
  ok('menu da linha abre', !!$('#menuRoot .menu'));
  click(menuItem('Duplicar'));
  await sleep(20);
  ok('duplica tarefa', st().tasks.filter(t => t.title.startsWith('Tarefa de teste')).length === 2);

  const copia = st().tasks.find(t => t.title.includes('(cópia)'));
  click($(`[data-task-menu="${copia.id}"]`));
  click(menuItem('Adiar para amanhã'));
  await sleep(20);
  ok('adia prazo pelo menu', st().tasks.find(t => t.id === copia.id).due === window.addDays(1));

  click($(`[data-task-menu="${copia.id}"]`));
  click(menuItem('Excluir'));
  await sleep(20);
  ok('exclusão de tarefa pede confirmação', /não pode ser desfeita/.test($('#dialogRoot').textContent));
  clickSel('#confirmAction');
  await sleep(20);
  ok('exclui tarefa', !st().tasks.some(t => t.id === copia.id));

  click($(`[data-task="${nova.id}"]`));
  ok('clique na linha abre edição', !!$('#taskForm') && /Tempo nesta tarefa/.test($('#dialogRoot').textContent));
  setVal('#taskTitle', 'Tarefa renomeada');
  submit('#taskForm');
  await sleep(20);
  ok('edita tarefa', st().tasks.find(t => t.id === nova.id).title === 'Tarefa renomeada');

  /* ===================== 4. Busca, filtros, ordenação, colunas ===================== */
  results.push('\n[4] Busca, filtros, ordenação e colunas');
  setVal('#searchInput', 'renomeada');
  await sleep(300);
  ok('busca filtra as linhas', $$('.tasks-table tbody tr[data-task]').length === 1);
  clickSel('#clearSearch');
  await sleep(20);
  ok('limpa a busca', window.viewOf(window.currentTab().id).search === '');

  clickSel('#filterButton');
  click($('[data-f-priority="Alta"]'));
  $('[data-f-priority="Alta"]').checked = true;
  submit('#filtersForm');
  await sleep(20);
  const v = window.viewOf(window.currentTab().id);
  ok('aplica filtro de prioridade', v.filters.priority.includes('Alta'));
  ok('mostra chip do filtro ativo', /Prioridade: Alta/.test($('.active-filters')?.textContent || ''));
  ok('linhas respeitam o filtro', $$('.tasks-table tbody tr[data-task]').every(tr => tr.textContent.includes('Alta')));
  clickSel('#clearFilters');
  await sleep(20);
  ok('limpa filtros pelo chip', window.viewOf(window.currentTab().id).filters.priority.length === 0);

  click($('[data-sort-col="status"]'));
  await sleep(20);
  ok('clique no cabeçalho ordena', window.viewOf(window.currentTab().id).sort.key === 'status' && window.viewOf(window.currentTab().id).sort.dir === 'asc');
  click($('[data-sort-col="status"]'));
  await sleep(20);
  ok('segundo clique inverte a ordem', window.viewOf(window.currentTab().id).sort.dir === 'desc');

  const colsAntes = $$('.tasks-table thead th').length;
  click($('[data-col-menu]'));
  click(menuItem('Ocultar'));
  await sleep(20);
  ok('oculta coluna pelo menu do cabeçalho', $$('.tasks-table thead th').length === colsAntes - 1);
  clickSel('#columnsButton');
  clickSel('#resetColumns');
  await sleep(20);
  ok('restaura colunas padrão', $$('.tasks-table thead th').length === colsAntes);

  /* ===================== 5. Visões calendário e dia ===================== */
  results.push('\n[5] Visões: lista, calendário e dia');
  click($('[data-view-mode="calendario"]'));
  await sleep(20);
  ok('abre o calendário mensal', $$('.cal-cell').length === 42);
  ok('calendário mostra tarefas', $$('.cal-item').length > 0);
  const mesAntes = window.viewOf(window.currentTab().id).calMonth;
  click($('[data-cal-shift="1"]'));
  await sleep(20);
  ok('navega para o próximo mês', window.viewOf(window.currentTab().id).calMonth !== mesAntes);
  click($('[data-cal-shift="0"]'));
  await sleep(20);
  ok('botão Hoje volta ao mês atual', window.viewOf(window.currentTab().id).calMonth === mesAntes);
  click($(`[data-cal-day="${window.todayISO()}"]`));
  await sleep(20);
  ok('clique no dia abre a visão diária', window.viewOf(window.currentTab().id).mode === 'dia');
  ok('visão do dia lista as tarefas do dia', $$('.day-card').length > 0);
  click($('[data-day-shift="1"]'));
  await sleep(20);
  ok('navega para o dia seguinte', window.viewOf(window.currentTab().id).day === window.addDays(1));
  click($('[data-view-mode="lista"]'));
  await sleep(20);
  ok('volta para a lista', !!$('.tasks-table'));

  /* ===================== 6. Blocos ===================== */
  results.push('\n[6] Blocos: criar, editar, duplicar, mover, remover');
  clickSel('#addBlockButton');
  click($('[data-block-type="text"]'));
  setVal('#blockTitle', 'Bloco A');
  setVal('#blockValue', 'Conteúdo do bloco A');
  submit('#blockForm');
  await sleep(20);
  const tabAtual = window.currentTab().id;
  ok('cria bloco de texto', (st().blocks[tabAtual] || []).length === 1);
  ok('bloco tem menu de opções', $$('[data-block-menu]').length === 1);

  clickSel('#addBlockButton');
  click($('[data-block-type="checklist"]'));
  setVal('#blockTitle', 'Bloco B');
  setVal('#blockValue', 'item 1\nitem 2');
  submit('#blockForm');
  await sleep(20);
  ok('cria checklist', st().blocks[tabAtual].length === 2);

  const bloco = st().blocks[tabAtual][1];
  const caixa = $(`[data-check-block="${bloco.id}"][data-check-index="0"]`);
  caixa.checked = true;
  caixa.dispatchEvent(new window.Event('change', { bubbles: true }));
  await sleep(20);
  ok('checklist salva o item marcado', st().blocks[tabAtual][1].checked[0] === true);

  const blocoA = st().blocks[tabAtual][0];
  click($(`[data-block-menu="${blocoA.id}"]`));
  click(menuItem('Editar bloco'));
  setVal('#blockValue', 'Texto editado');
  submit('#blockForm');
  await sleep(20);
  ok('edita bloco', st().blocks[tabAtual][0].value === 'Texto editado');

  click($(`[data-block-menu="${blocoA.id}"]`));
  click(menuItem('Mover para baixo'));
  await sleep(20);
  ok('move bloco para baixo', st().blocks[tabAtual][1].id === blocoA.id);

  click($(`[data-block-menu="${blocoA.id}"]`));
  click(menuItem('Duplicar'));
  await sleep(20);
  ok('duplica bloco', st().blocks[tabAtual].length === 3);

  click($(`[data-block-menu="${blocoA.id}"]`));
  click(menuItem('Remover bloco'));
  await sleep(20);
  ok('remoção de bloco pede confirmação', /será removido/.test($('#dialogRoot').textContent));
  clickSel('#confirmAction');
  await sleep(20);
  ok('remove bloco', st().blocks[tabAtual].length === 2);

  const tarefasNaAba = st().tasks.filter(t => t.tabId === tabAtual).length;
  click($(`[data-tab-menu="${tabAtual}"]`));
  click(menuItem('Remover tabela de tarefas'));
  await sleep(20);
  ok('remover a tabela avisa sobre as tarefas', new RegExp(`${tarefasNaAba}`).test($('#dialogRoot').textContent));
  clickSel('#confirmAction');
  await sleep(20);
  ok('tabela some sem apagar tarefas', !$('.tasks-table') && st().tasks.filter(t => t.tabId === tabAtual).length === tarefasNaAba);
  click($(`[data-tab-menu="${tabAtual}"]`));
  click(menuItem('Adicionar tabela de tarefas'));
  await sleep(20);
  ok('tabela volta com as tarefas', !!$('.tasks-table') && $$('.tasks-table tbody tr[data-task]').length > 0);

  /* ===================== 7. Financeiro ===================== */
  results.push('\n[7] Financeiro: criar, editar, excluir, navegar meses');
  st().tabs.pessoal[0].finance = true;
  window.render();
  await sleep(20);
  ok('painel financeiro aparece', !!$('.finance-panel'));
  const lancAntes = st().transactions.length;
  clickSel('#addTransactionButton');
  setVal('#transactionTitle', 'Curso de dados');
  setVal('#transactionAmount', '350');
  setVal('#transactionDate', window.todayISO());
  submit('#transactionForm');
  await sleep(20);
  ok('cria lançamento', st().transactions.length === lancAntes + 1);
  const lanc = st().transactions.find(t => t.title === 'Curso de dados');
  ok('lançamento tem menu', !!$(`[data-transaction-menu="${lanc.id}"]`));

  click($(`[data-transaction="${lanc.id}"]`));
  ok('clique no lançamento abre edição', /Editar lançamento/.test($('#dialogRoot').textContent));
  setVal('#transactionAmount', '400');
  submit('#transactionForm');
  await sleep(20);
  ok('edita lançamento', st().transactions.find(t => t.id === lanc.id).amount === 400);

  clickSel('#addTransactionButton');
  setVal('#transactionTitle', 'Sem valor');
  setVal('#transactionAmount', '0');
  submit('#transactionForm');
  await sleep(20);
  ok('recusa valor zero', !st().transactions.some(t => t.title === 'Sem valor'));
  clickSel('[data-close]');

  click($(`[data-transaction-menu="${lanc.id}"]`));
  click(menuItem('Excluir'));
  await sleep(20);
  clickSel('#confirmAction');
  await sleep(20);
  ok('exclui lançamento', !st().transactions.some(t => t.id === lanc.id));

  const mesFin = st().financeMonth;
  click($('[data-finance-shift="-1"]'));
  await sleep(20);
  ok('navega para o mês anterior', st().financeMonth !== mesFin);
    st().financeMonth = '1900-01';
    window.render();
    await sleep(20);
  ok('mês vazio mostra estado próprio', /Sem lançamentos em/.test($('.finance-rows').textContent));
  click($('[data-finance-shift="1"]'));
  await sleep(20);

  /* ===================== 8. Notes ===================== */
  results.push('\n[8] Notes: nota, detecção de data e confirmação');
  click($$('[data-area]').find(b => b.dataset.area === 'notes'));
  await sleep(20);
  const notasAntes = st().notes.length, tarefasAntesNota = st().tasks.length;
  setVal('#noteInput', 'Lembrar de revisar a apresentação de vendas');
  clickSel('#saveNoteButton');
  await sleep(20);
  ok('salva nota simples', st().notes.length === notasAntes + 1);
  ok('nota sem data não cria tarefa', st().tasks.length === tarefasAntesNota);

  setVal('#noteInput', 'Reunião com o comercial amanhã às 14h');
  await sleep(320);
  ok('detecta compromisso enquanto digita', /Encontrei um compromisso/.test($('#noteDetect').textContent));
  clickSel('#saveNoteButton');
  await sleep(20);
  ok('pergunta antes de criar tarefa', /Criar tarefa a partir da nota/.test($('#dialogRoot').textContent));
  ok('preenche a data entendida', $('#ntDate').value === window.addDays(1));
  ok('preenche o horário entendido', $('#ntTime').value === '14:00');
  ok('título limpo da data e hora', !/amanhã|14h/i.test($('#ntTitle').value));
  submit('#noteTaskForm');
  await sleep(20);
  ok('cria a tarefa confirmada', st().tasks.length === tarefasAntesNota + 1);

  setVal('#noteInput', 'Consulta 25/12/2026 às 08:30');
  clickSel('#saveNoteButton');
  await sleep(20);
  ok('entende data DD/MM/AAAA', $('#ntDate').value === '2026-12-25' && $('#ntTime').value === '08:30');
  clickSel('[data-close]');
  await sleep(20);
  ok('cancelar mantém só a nota', !st().tasks.some(t => t.title.includes('Consulta')));

  const nota = st().notes[st().notes.length - 1];
  click($(`[data-note-menu="${nota.id}"]`));
  click(menuItem('Editar anotação'));
  setVal('#noteText', 'Texto da nota editado');
  submit('#noteForm');
  await sleep(20);
  ok('edita anotação', st().notes.find(n => n.id === nota.id).text === 'Texto da nota editado');

  click($(`[data-note-menu="${nota.id}"]`));
  click(menuItem('Excluir'));
  await sleep(20);
  clickSel('#confirmAction');
  await sleep(20);
  ok('exclui anotação', !st().notes.some(n => n.id === nota.id));

  /* ===================== 9. Tema, atalhos, notificações ===================== */
  results.push('\n[9] Tema, atalhos e notificações');
  const temaAntes = st().theme;
  clickSel('#themeButton');
  await sleep(20);
  ok('alterna o tema', st().theme !== temaAntes && doc.documentElement.dataset.theme === st().theme);
  doc.body.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'T', bubbles: true }));
  await sleep(20);
  ok('atalho T volta o tema', st().theme === temaAntes);
  doc.body.dispatchEvent(new window.KeyboardEvent('keydown', { key: '2', bubbles: true }));
  await sleep(20);
  ok('atalho 2 vai para Trabalho', st().area === 'trabalho');
  doc.body.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'n', bubbles: true }));
  await sleep(20);
  ok('atalho N abre nova tarefa', /Nova tarefa/.test($('#dialogRoot').textContent));
  doc.body.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await sleep(20);
  ok('Esc fecha a janela', !$('#dialogRoot').innerHTML);

  clickSel('#notificationButton');
  await sleep(20);
  ok('painel de notificações abre', !$('#notificationPanel').classList.contains('hidden'));
  ok('notificações listam tarefas abertas', $$('#notificationPanel .notification').length > 0);
  const alvo = $('#notificationPanel .notification');
  const alvoId = alvo.dataset.task;
  click(alvo);
  await sleep(20);
  ok('clicar na notificação abre a tarefa', !!$('#taskForm') && /Tempo nesta tarefa/.test($('#dialogRoot').textContent) && st().tasks.find(t => t.id === alvoId).area === st().area);
  clickSel('[data-close]');

  /* ===================== 10. Persistência e migração ===================== */
  results.push('\n[10] Persistência, backup e migração da versão anterior');
  await sleep(250);
  const salvo = window.localStorage.getItem('sena-planner-v2');
  ok('grava no localStorage', !!salvo && JSON.parse(salvo).tasks.length === st().tasks.length);

  const dom2 = bootWithStorage({ 'sena-planner-v2': salvo });
  await sleep(60);
  ok('recarrega mantendo os dados', dom2.window.state.tasks.length === st().tasks.length);
  ok('recarrega mantendo as abas renomeadas', dom2.window.state.tabs.pessoal[0].name === st().tabs.pessoal[0].name);
  dom2.window.close();

  const v1 = {
    theme: 'dark', area: 'trabalho', period: 'mes',
    activeTabs: { pessoal: 'Atividades', trabalho: 'Links' },
    tabs: { pessoal: ['Atividades', 'Financeiro'], trabalho: ['Agenda', 'Links'] },
    tasks: [{ id: 1, area: 'trabalho', tab: 'Agenda', title: 'Legado', description: '', requester: 'X', owners: ['A'], dependents: [], due: '2026-10-01', time: '10:00', status: 'Nova', priority: 'Alta', category: 'Dados' }],
    notes: [{ id: 1, text: 'nota antiga', created: new Date().toISOString() }],
    transactions: [{ id: 1, title: 'Salário', type: 'Entrada', category: 'Trabalho', amount: 100, date: '2026-09-01' }],
    blocks: { 'trabalho|Links': [{ id: 1, type: 'link', title: 'Painel', value: 'https://example.com' }] }
  };
  const dom3 = bootWithStorage({ 'sena-plano-prototipo-v1': JSON.stringify(v1) });
  await sleep(60);
  const s3 = dom3.window.state;
  ok('migra abas da versão 1', s3.tabs.trabalho.length === 2 && s3.tabs.trabalho[1].name === 'Links');
  ok('migra tarefa para a aba certa', s3.tasks.length === 1 && s3.tasks[0].tabId === s3.tabs.trabalho[0].id);
  ok('migra notas e lançamentos', s3.notes.length === 1 && s3.transactions.length === 1);
  ok('migra blocos para o id da aba', (s3.blocks[s3.tabs.trabalho[1].id] || []).length === 1);
  ok('preserva tema e aba ativa', s3.theme === 'dark' && s3.activeTabs.trabalho === s3.tabs.trabalho[1].id);
  dom3.window.close();

  const corrompido = bootWithStorage({ 'sena-planner-v2': '{"tabs":null,"tasks":"quebrado"' });
  await sleep(60);
  ok('estado corrompido não trava a página', !!corrompido.window.document.querySelector('#content').innerHTML);
  corrompido.window.close();

  /* ===================== 11. Linguagem natural em português ===================== */
  results.push('\n[11] Datas e horários em português');
  const pw = window.parseWhen;
  const dia = n => window.addDays(n);
  ok('"amanhã às 14h"', (() => { const r = pw('Ligar para o cliente amanhã às 14h'); return r.due === dia(1) && r.time === '14:00' && r.title === 'Ligar para o cliente'; })());
  ok('"hoje 09:30"', (() => { const r = pw('Enviar relatório hoje 09:30'); return r.due === dia(0) && r.time === '09:30'; })());
  ok('"depois de amanhã"', pw('Revisar depois de amanhã').due === dia(2));
  ok('"em 3 dias"', pw('Cobrar retorno em 3 dias').due === dia(3));
  ok('"próxima semana"', pw('Planejar próxima semana').due === dia(7));
  ok('"14h30" vira 14:30', pw('Reunião 14h30').time === '14:30');
  ok('"sábado" é reconhecido', !!pw('Feira no sábado').due);
  ok('"terça-feira" é reconhecida', !!pw('Alinhar na terça-feira').due);
  ok('texto sem data não vira compromisso', (() => { const r = pw('Comprar café e filtros'); return !r.due && !r.time; })());
  ok('título não termina em preposição solta', pw('Fechar indicadores de vendas na sexta as 16h30').title === 'Fechar indicadores de vendas');
  ok('título preserva o meio da frase', pw('Enviar o relatório de vendas para a diretoria amanhã').title === 'Enviar o relatório de vendas para a diretoria');
  ok('data inválida é ignorada', !pw('Meta 45/13/2026').due);
  ok('"25/12" sem ano assume o ano atual', pw('Ceia 25/12').due === `${new Date().getFullYear()}-12-25`);

  /* ===================== 12. Tarefas que se repetem ===================== */
  results.push('\n[12] Repetição diária, dias úteis e semanal');
  click($$('[data-area]').find(b => b.dataset.area === 'trabalho'));
  await sleep(20);
  clickSel('#newTaskButton');
  setVal('#taskTitle', 'Rotina do dia');
  setVal('#taskDate', window.todayISO());
  $('#taskRepeat').value = 'diario';
  submit('#taskForm');
  await sleep(20);
  const rotina = () => st().tasks.find(t => t.title === 'Rotina do dia');
  ok('cria tarefa repetida', rotina()?.repeat === 'diario');
  ok('ciclo começa na data escolhida', rotina().cycleDate === window.todayISO());
  ok('lista mostra a marca de repetição', /Todo dia/.test($('.tasks-table').textContent));

  click($(`[data-toggle-task="${rotina().id}"]`));
  await sleep(20);
  ok('conclui a tarefa repetida', rotina().status === 'Concluída');
  ok('registra o dia cumprido', rotina().history.includes(window.todayISO()));
  ok('conta nas concluídas de hoje', /Concluídas hoje/.test($('.overview').textContent));

  /* simula a virada do dia: joga o ciclo para ontem e roda o rollover */
  const ontem = window.addDays(-1);
  rotina().cycleDate = ontem; rotina().due = ontem;
  rotina().history = [ontem];
  rotina().completedAt = new Date(Date.now() - 86400000).toISOString();
  window.rolloverTasks();
  window.render();
  await sleep(20);
  ok('no dia seguinte volta aberta', rotina().status === 'Nova' && !rotina().completedAt);
  ok('prazo avança para o dia atual', rotina().due === window.todayISO() && rotina().cycleDate === window.todayISO());
  ok('o dia cumprido continua no histórico', rotina().history.includes(ontem));
  ok('aparece de novo na lista da aba', /Rotina do dia/.test($('.tasks-table').textContent));

  /* dia não cumprido não entra no histórico e não vira atraso acumulado */
  const anteontem = window.addDays(-2);
  rotina().cycleDate = anteontem; rotina().due = anteontem; rotina().status = 'Pendente';
  window.rolloverTasks();
  await sleep(10);
  ok('dia não cumprido não é registrado', !rotina().history.includes(anteontem));
  ok('não acumula atraso ao pular um dia', rotina().due === window.todayISO());

  /* dias escolhidos da semana: quarta e quinta */
  clickSel('#newTaskButton');
  setVal('#taskTitle', 'Planilhao semanal');
  setVal('#taskDate', '2026-09-23');
  $('#taskRepeat').value = 'dias';
  $('#taskRepeat').dispatchEvent(new window.Event('change', { bubbles: true }));
  ok('seletor de dias aparece ao escolher "dias"', !$('[data-rc="dias"]').classList.contains('hidden'));
  ok('já vem marcado o dia da data escolhida', $('[data-week-day="3"]').classList.contains('on'));
  $$('#taskForm [data-week-day]').forEach(b => b.classList.remove('on'));
  click($('[data-week-day="3"]'));
  click($('[data-week-day="4"]'));
  submit('#taskForm');
  await sleep(20);
  const plan = () => st().tasks.find(t => t.title === 'Planilhao semanal');
  ok('salva os dias escolhidos', JSON.stringify(plan()?.days) === '[3,4]');
  ok('rótulo mostra os dias', window.repeatLabel(plan()) === 'Qua e Qui');
  ok('lista mostra "Qua e Qui"', /Qua e Qui/.test($('.tasks-table').textContent));
  ok('ciclo começa na quarta escolhida', plan().cycleDate === '2026-09-23');

  /* da quarta vai para a quinta; da quinta pula para a quarta seguinte */
  ok('quarta -> quinta', window.nextCycle('2026-09-23', 'dias', [3, 4]) === '2026-09-24');
  ok('quinta -> quarta da semana seguinte', window.nextCycle('2026-09-24', 'dias', [3, 4]) === '2026-09-30');
  ok('anterior da quarta é a quinta anterior', window.prevCycle('2026-09-30', 'dias', [3, 4]) === '2026-09-24');
  ok('um único dia repete de 7 em 7', window.nextCycle('2026-09-23', 'dias', [3]) === '2026-09-30');

  /* data fora dos dias escolhidos é puxada para a próxima ocorrência */
  clickSel('#newTaskButton');
  setVal('#taskTitle', 'Alinhamento de sexta');
  setVal('#taskDate', '2026-09-21');
  $('#taskRepeat').value = 'dias';
  $('#taskRepeat').dispatchEvent(new window.Event('change', { bubbles: true }));
  $$('#taskForm [data-week-day]').forEach(b => b.classList.remove('on'));
  click($('[data-week-day="5"]'));
  submit('#taskForm');
  await sleep(20);
  const sexta = st().tasks.find(t => t.title === 'Alinhamento de sexta');
  ok('data fora dos dias escolhidos vai para a próxima', sexta.due === '2026-09-25' && sexta.cycleDate === '2026-09-25');
  ok('rótulo de um dia só é por extenso', window.repeatLabel(sexta) === 'Toda sexta');

  /* histórico conta as últimas ocorrências, não os últimos 7 dias corridos */
  plan().history = ['2026-09-16', '2026-09-17'];
  plan().cycleDate = '2026-09-23'; plan().due = '2026-09-23'; plan().status = 'Nova';
  const ocor = window.lastOccurrences(plan(), 7);
  ok('ocorrências seguem os dias escolhidos', ocor.every(d => [3, 4].includes(new Date(d + 'T12:00:00').getDay())));
  ok('ocorrências não passam de hoje', ocor.every(d => d <= window.todayISO()));
  ok('conta as vezes cumpridas', window.streak(plan(), 7) === 2);

  /* sem nenhum dia marcado o formulário recusa */
  click($(`[data-task="${plan().id}"]`));
  await sleep(10);
  $$('#taskForm [data-week-day]').forEach(b => b.classList.remove('on'));
  submit('#taskForm');
  await sleep(10);
  ok('exige ao menos um dia da semana', !!$('#taskForm'));
  clickSel('[data-close]');
  await sleep(10);

  /* dias úteis pula o fim de semana */
  const prox = window.nextCycle('2026-09-25', 'uteis');
  ok('dias úteis pula sábado e domingo', prox === '2026-09-28');
  ok('diário avança um dia', window.nextCycle('2026-09-25', 'diario') === '2026-09-26');
  ok('semanal avança sete dias', window.nextCycle('2026-09-25', 'semanal') === '2026-10-02');

  /* tarefa sem repetição permanece concluída */
  clickSel('#newTaskButton');
  setVal('#taskTitle', 'Tarefa unica');
  setVal('#taskDate', ontem);
  submit('#taskForm');
  await sleep(20);
  const unica = st().tasks.find(t => t.title === 'Tarefa unica');
  window.toggleTask ? window.toggleTask(unica.id, true) : (unica.status = 'Concluída');
  unica.status = 'Concluída'; unica.cycleDate = ontem;
  window.rolloverTasks();
  await sleep(10);
  ok('tarefa sem repetição não reabre', st().tasks.find(t => t.id === unica.id).status === 'Concluída');

  /* histórico dos últimos 7 dias no diálogo */
  rotina().history = [window.addDays(-1), window.addDays(-2), window.addDays(-3)];
  window.render();
  await sleep(10);
  click($(`[data-task="${rotina().id}"]`));
  await sleep(10);
  ok('diálogo mostra o resumo da repetição', /cumprida \d+ das últimas 7 vezes/.test($('#dialogRoot').textContent));
  ok('diálogo informa a próxima vez', /Próxima vez:/.test($('#dialogRoot').textContent));
  ok('diálogo tem o campo Repete', !!$('#taskRepeat'));
  $('#taskRepeat').value = 'nao';
  submit('#taskForm');
  await sleep(20);
  ok('dá para desligar a repetição', rotina().repeat === 'nao');

  /* ===================== 13. Repetições mensais, anuais e por intervalo ===================== */
  results.push('\n[13] Repetições: mensal, semana do mês, anual, intervalo e fim');
  const nc = window.nextCycle, pc = window.prevCycle;
  ok('mensal mantém o dia do mês', nc('2026-09-05', 'mensal', { monthDay: 5, every: 1 }) === '2026-10-05');
  ok('dia 31 cai no último dia de fevereiro', nc('2026-01-31', 'mensal', { monthDay: 31, every: 1 }) === '2026-02-28');
  ok('e volta para 31 no mês seguinte', nc('2026-02-28', 'mensal', { monthDay: 31, every: 1 }) === '2026-03-31');
  ok('"último dia do mês" acompanha cada mês', nc('2026-09-30', 'mensal', { monthDay: 'ultimo', every: 1 }) === '2026-10-31');
  ok('a cada 3 meses', nc('2026-09-10', 'mensal', { monthDay: 10, every: 3 }) === '2026-12-10');
  ok('última sexta do mês', nc('2026-08-28', 'mensalSemana', { weekIndex: -1, weekDay: 5, every: 1 }) === '2026-09-25');
  ok('primeira segunda do mês', nc('2026-09-07', 'mensalSemana', { weekIndex: 1, weekDay: 1, every: 1 }) === '2026-10-05');
  ok('anual mantém dia e mês', nc('2026-12-25', 'anual', { every: 1 }) === '2027-12-25');
  ok('29/02 vira 28/02 em ano comum', nc('2028-02-29', 'anual', { every: 1 }) === '2029-02-28');
  ok('a cada N dias', nc('2026-09-21', 'intervalo', { every: 3 }) === '2026-09-24');
  ok('quinzenal na terça pula uma semana', nc('2026-09-22', 'dias', { days: [2], every: 2, anchor: '2026-09-22' }) === '2026-10-06');
  ok('volta do quinzenal é simétrica', pc('2026-10-06', 'dias', { days: [2], every: 2, anchor: '2026-09-22' }) === '2026-09-22');
  ok('volta do mensal é simétrica', pc('2026-10-05', 'mensal', { monthDay: 5, every: 1 }) === '2026-09-05');

  /* pelo formulário: todo mês no dia 5 */
  clickSel('#newTaskButton');
  setVal('#taskTitle', 'Fechar fatura');
  setVal('#taskDate', window.todayISO());
  $('#taskRepeat').value = 'mensal';
  $('#taskRepeat').dispatchEvent(new window.Event('change', { bubbles: true }));
  ok('campo do dia do mês aparece', !$('[data-rc="mensal"]').classList.contains('hidden'));
  ok('campo de dias da semana fica escondido', $('[data-rc="dias"]').classList.contains('hidden'));
  ok('campo "a cada" mostra a unidade no singular', $('#repeatEveryUnit').textContent === 'mês');
  setVal('#repeatEvery', '3');
  ok('e no plural quando passa de 1', $('#repeatEveryUnit').textContent === 'meses');
  setVal('#repeatEvery', '1');
  $('#repeatMonthDay').value = '5';
  submit('#taskForm');
  await sleep(20);
  const fatura = () => st().tasks.find(t => t.title === 'Fechar fatura');
  ok('salva a regra mensal', fatura()?.repeat === 'mensal' && fatura().monthDay === 5);
  ok('prazo é ajustado para o dia 5', fatura().due.endsWith('-05'));
  ok('rótulo diz "Todo mês no dia 5"', window.repeatLabel(fatura()) === 'Todo mês no dia 5');

  /* pelo formulário: toda última sexta */
  clickSel('#newTaskButton');
  setVal('#taskTitle', 'Fechamento mensal');
  setVal('#taskDate', '2026-09-01');
  $('#taskRepeat').value = 'mensalSemana';
  $('#taskRepeat').dispatchEvent(new window.Event('change', { bubbles: true }));
  $('#repeatWeekIndex').value = '-1';
  $('#repeatWeekDay').value = '5';
  submit('#taskForm');
  await sleep(20);
  const fecha = st().tasks.find(t => t.title === 'Fechamento mensal');
  ok('salva a regra da semana do mês', fecha.weekIndex === -1 && fecha.weekDay === 5);
  ok('prazo vai para a última sexta do mês', fecha.due === '2026-09-25');
  ok('rótulo diz "Toda última sexta"', window.repeatLabel(fecha) === 'Toda última sexta');
  ok('lista mostra o rótulo', /última sexta/.test($('.tasks-table').textContent));

  /* "repetir até" encerra a repetição */
  clickSel('#newTaskButton');
  setVal('#taskTitle', 'Curso de 3 dias');
  setVal('#taskDate', window.addDays(-3));
  $('#taskRepeat').value = 'diario';
  $('#taskRepeat').dispatchEvent(new window.Event('change', { bubbles: true }));
  setVal('#repeatUntil', window.addDays(-1));
  submit('#taskForm');
  await sleep(20);
  const curso = () => st().tasks.find(t => t.title === 'Curso de 3 dias');
  ok('guarda a data final', curso()?.until === window.addDays(-1));
  window.rolloverTasks();
  await sleep(10);
  ok('passou da data final: para de repetir', curso().repeat === 'nao');

  /* data final anterior ao prazo é recusada */
  clickSel('#newTaskButton');
  setVal('#taskTitle', 'Regra invalida');
  setVal('#taskDate', window.todayISO());
  $('#taskRepeat').value = 'diario';
  $('#taskRepeat').dispatchEvent(new window.Event('change', { bubbles: true }));
  setVal('#repeatUntil', window.addDays(-5));
  submit('#taskForm');
  await sleep(10);
  ok('recusa data final antes do prazo', !st().tasks.some(t => t.title === 'Regra invalida'));
  clickSel('[data-close]');
  await sleep(10);

  /* ===================== 15. BDA AG ===================== */
  results.push('\n[15] BDA AG: calendário de semanas sexta-quinta');
  const botaoBda = $$('[data-area]').find(b => b.dataset.area === 'bda');
  ok('área BDA AG existe na barra lateral', !!botaoBda);
  click(botaoBda);
  await sleep(60);
  ok('abre a área BDA AG', st().area === 'bda');
  ok('esconde as abas e o botão de nova tarefa', $('#tabsRow').classList.contains('hidden') && $('#newTaskButton').classList.contains('hidden'));

  /* semana 1 de 2026 é um valor fixo, conferido contra a planilha real: 26/12 a 01/01 */
  setVal('#bdaSemanaInput', '1');
  setVal('#bdaAnoInput', '2026');
  await sleep(350);
  ok('calcula a semana 1 de 2026 certa', $('.bda-highlight-range')?.textContent.trim() === '26/12 a 01/01');
  ok('mostra o rótulo da semana', /Semana 1/.test($('.bda-highlight-week')?.textContent || ''));

  /* semana 38 de 2026, batida contra a planilha real do Painel das Agências */
  setVal('#bdaSemanaInput', '38');
  setVal('#bdaAnoInput', '2026');
  await sleep(350);
  ok('calcula a semana 38 de 2026 certa (11/09 a 17/09)', $('.bda-highlight-range')?.textContent.trim() === '11/09 a 17/09');

  /* "semana atual" volta para a referência calculada pela mesma regra */
  const ref = window.bdaSemanaReferencia();
  const refRange = window.bdaWeekRange(ref.year, ref.n);
  const refTexto = `${String(refRange.start.getDate()).padStart(2, '0')}/${String(refRange.start.getMonth() + 1).padStart(2, '0')} a ${String(refRange.end.getDate()).padStart(2, '0')}/${String(refRange.end.getMonth() + 1).padStart(2, '0')}`;
  clickSel('#bdaAtual');
  await sleep(60);
  ok('"Semana atual" volta para a última semana fechada', $('.bda-highlight-range')?.textContent.trim() === refTexto);
  ok('marca a semana de hoje na lista', /· hoje/.test($('.bda-row.active')?.textContent || ''));

  /* clicar numa semana vizinha na lista troca a seleção */
  const vizinha = $$('.bda-row').find(b => b.dataset.bdaSemana !== String(ref.n));
  const semanaVizinha = vizinha.dataset.bdaSemana;
  click(vizinha);
  await sleep(60);
  ok('clicar numa semana da lista troca a seleção', $('#bdaSemanaInput').value === semanaVizinha);

  /* atalho de teclado e link direto */
  click($$('[data-area]').find(b => b.dataset.area === 'pessoal'));
  await sleep(20);
  doc.body.dispatchEvent(new window.KeyboardEvent('keydown', { key: '4', bubbles: true }));
  await sleep(40);
  ok('atalho 4 abre o Tracking Week', st().area === 'bda');

  const domHashBda = bootWithStorage({}, '#bda');
  await sleep(60);
  ok('link direto #bda abre a área', domHashBda.window.state.area === 'bda');
  domHashBda.window.close();

  click($$('[data-area]').find(b => b.dataset.area === 'pessoal'));
  await sleep(20);

  /* ===================== 16. Agentes ===================== */
  results.push('\n[16] Agentes: propostas, aprovação e assistente');
  const nTarefas = st().tasks.length;
  const nNotas = st().notes.length;
  st().notes.push({ id: 'nota-ag', text: 'Ligar para o contador amanhã às 9h', created: new Date().toISOString() });
  click($$('[data-area]').find(b => b.dataset.area === 'agentes'));
  await sleep(30);
  ok('área Agentes abre', st().area === 'agentes' && /Seus agentes/.test($('#sectionTitle').textContent));
  ok('esconde as abas e o botão de nova tarefa', $('#tabsRow').classList.contains('hidden') && $('#newTaskButton').classList.contains('hidden'));
  ok('lista os 6 agentes', $$('.ag-card').length === 6);
  clickSel('[data-ag-rodar="notas"]');
  await sleep(30);
  const propostaNota = st().agentes.itens.find(i => i.chave === 'nota:nota-ag');
  ok('Agente de Notas propõe tarefa a partir da nota com data', !!propostaNota && propostaNota.status === 'pendente');
  ok('proposta aparece em "Aguardando você"', $$('.ag-item').some(x => /contador/i.test(x.textContent)));
  ok('nada é criado antes de aprovar', st().tasks.length === nTarefas);
  clickSel('[data-ag-rodar="notas"]');
  await sleep(20);
  ok('rodar de novo não duplica a proposta', st().agentes.itens.filter(i => i.chave === 'nota:nota-ag').length === 1);
  click($(`[data-ag-aprovar="${propostaNota.id}"]`));
  await sleep(30);
  const criada = st().tasks.find(t => /contador/i.test(t.title));
  ok('aprovar cria a tarefa no Planner', !!criada && criada.due === window.addDays(1) && criada.time === '09:00');
  ok('a nota fica ligada à tarefa', st().notes.find(n => n.id === 'nota-ag').taskId === criada.id);
  ok('selo da barra lateral mostra as pendências', (() => { const b = $('.side-link[data-area="agentes"] .side-badge'); const n = st().agentes.itens.filter(i => i.status === 'pendente').length; return n === 0 ? b.classList.contains('hidden') : b.textContent === String(n); })());

  /* rejeitar */
  st().notes.push({ id: 'nota-ag2', text: 'Pagar boleto 30/12/2099', created: new Date().toISOString() });
  clickSel('[data-ag-rodar="notas"]');
  await sleep(20);
  const prop2 = st().agentes.itens.find(i => i.chave === 'nota:nota-ag2');
  click($(`[data-ag-rejeitar="${prop2.id}"]`));
  await sleep(20);
  ok('rejeitar não cria tarefa', !st().tasks.some(t => /boleto/i.test(t.title)) && prop2.status === 'rejeitada');
  clickSel('[data-ag-rodar="notas"]');
  await sleep(20);
  ok('proposta rejeitada não volta', st().agentes.itens.filter(i => i.chave === 'nota:nota-ag2').length === 1 && prop2.status === 'rejeitada');

  /* prioridades: atraso vira proposta de novo prazo */
  st().tasks.push({ id: 'atrasada-ag', area: 'pessoal', tabId: st().tabs.pessoal[0].id, title: 'Renovar documento', description: '', requester: 'Eu', owners: ['Sena'], dependents: [], due: window.addDays(-3), time: '', status: 'Pendente', priority: 'Média', category: 'Casa', created: new Date().toISOString(), repeat: 'nao' });
  clickSel('[data-ag-rodar="prioridades"]');
  await sleep(20);
  const resumo = st().agentes.itens.find(i => i.agente === 'prioridades' && i.acao.tipo === 'info');
  const reag = st().agentes.itens.find(i => i.acao.tipo === 'reagendar' && i.acao.dados.taskId === 'atrasada-ag');
  ok('Agente de Prioridades gera resumo do dia', !!resumo && /em atraso/.test(resumo.detalhe));
  ok('propõe novo prazo para tarefa em atraso', !!reag);
  click($(`[data-ag-aprovar="${reag.id}"]`));
  await sleep(20);
  ok('aprovar muda o prazo para hoje', st().tasks.find(t => t.id === 'atrasada-ag').due === window.todayISO());

  /* modo automático */
  click($('[data-ag-menu="notas"]'));
  await sleep(10);
  click(menuItem('Aplicar sozinho'));
  await sleep(20);
  st().notes.push({ id: 'nota-ag3', text: 'Reunião com a diretoria sexta às 16h', created: new Date().toISOString() });
  clickSel('[data-ag-rodar="notas"]');
  await sleep(30);
  ok('modo "Aplicar sozinho" cria a tarefa sem pedir', st().tasks.some(t => /diretoria/i.test(t.title)) && st().agentes.itens.find(i => i.chave === 'nota:nota-ag3').status === 'aplicada');

  /* pausar */
  click($('[data-ag-menu="notas"]'));
  await sleep(10);
  click(menuItem('Pausar'));
  await sleep(20);
  ok('agente pausado não executa', st().agentes.config.notas.ativo === false && $('[data-ag-rodar="notas"]').disabled);

  /* assistente local (sem IA) */
  setVal('#agInput', 'Marcar dentista amanhã às 15h');
  clickSel('[data-ag-enviar]');
  await sleep(60);
  const pDent = st().agentes.itens.find(i => i.agente === 'assistente' && /dentista/i.test(i.titulo));
  ok('Assistente entende pedido com data (sem IA)', !!pDent && pDent.acao.tipo === 'criarTarefa' && pDent.acao.dados.time === '15:00' && pDent.acao.dados.due === window.addDays(1));
  setVal('#agInput', 'Gastei 85 no mercado hoje');
  clickSel('[data-ag-enviar]');
  await sleep(60);
  const pGasto = st().agentes.itens.find(i => i.acao.tipo === 'lancamento');
  ok('Assistente entende gasto', !!pGasto && pGasto.acao.dados.amount === 85);
  const nTrans = st().transactions.length;
  click($(`[data-ag-aprovar="${pGasto.id}"]`));
  await sleep(20);
  ok('aprovar lança no Financeiro', st().transactions.length === nTrans + 1 && st().transactions.at(-1).type === 'Saída');
  ok('histórico registra a atividade', st().agentes.log.length >= 5 && $$('.ag-log-row').length > 0);
  ok('ações de IA inválidas não passam', (() => { try { return window.normalizarAcaoIa({ tipo: 'reagendar', taskId: 'nao-existe' }) === null && window.normalizarAcaoIa({ tipo: 'apagarTudo' }) === null; } catch (e) { return false; } })());
  ok('atalho 5 abre Agentes', (() => { click($$('[data-area]').find(b => b.dataset.area === 'pessoal')); doc.body.dispatchEvent(new window.KeyboardEvent('keydown', { key: '5', bubbles: true })); return st().area === 'agentes'; })());
  click($$('[data-area]').find(b => b.dataset.area === 'pessoal'));
  await sleep(20);

  /* ===================== 17. Captura e projetos ===================== */
  results.push('\n[17] Captura: contexto vira aba, projetos e tarefas');
  click($$('[data-area]').find(b => b.dataset.area === 'captura'));
  await sleep(30);
  ok('área Captura abre', st().area === 'captura' && /Captura/.test($('#sectionTitle').textContent) && !!$('#capInput'));
  ok('tem botão de falar e de organizar', !!$('[data-cap-mic="capInput"]') && !!$('[data-cap-enviar]'));
  ok('botão Capturar no topo', !!$('#captureButton'));
  const capTarefasAntes = st().tasks.length;
  window.__plano = {
    resumo: 'Montei a aba Low Ticket com dois projetos.',
    abas: [{
      area: 'trabalho', nome: 'Low Ticket', icone: 'rocket',
      projetos: [
        { nome: 'Projeto Professores', descricao: 'Oferta para professores', prioridade: 'Alta', status: 'Nova', tarefas: [
          { titulo: 'Definir a promessa da oferta', prioridade: 'Alta', prazo: '2099-01-02' },
          { titulo: 'Gravar a página de vendas', prazo: 'data ruim' }] },
        { nome: 'Projeto Consultoria', tarefas: [{ titulo: 'Montar o checkout' }] }
      ],
      tarefas: [{ titulo: 'Revisar preço de todas as ofertas' }],
      blocos: [{ tipo: 'text', titulo: 'Briefing', valor: 'Estratégia de low ticket.' }, { tipo: 'link', titulo: 'Ruim', valor: 'não é url' }]
    }]
  };
  st().capturaTarefas = 'varias';   /* o padrão virou "uma tarefa por captura"; este teste cobre o modo de várias */
  setVal('#capInput', 'Oferta de low ticket com projeto professores e projeto consultoria');
  clickSel('[data-cap-enviar]');
  await sleep(60);
  const abaLow = st().tabs.trabalho.find(t => t.name === 'Low Ticket');
  ok('cria a aba Low Ticket em Trabalho', !!abaLow);
  ok('abre a aba criada', st().area === 'trabalho' && st().activeTabs.trabalho === abaLow?.id);
  ok('cria os 2 projetos dentro da aba', st().projects.filter(p => p.tabId === abaLow?.id).length === 2);
  ok('cria as 4 tarefas', st().tasks.length === capTarefasAntes + 4);
  const profs = st().projects.find(p => p.name === 'Projeto Professores');
  ok('tarefas ficam ligadas ao projeto', st().tasks.filter(t => t.projectId === profs?.id).length === 2);
  ok('data inválida da IA é descartada', st().tasks.find(t => t.title === 'Gravar a página de vendas')?.due === '');
  ok('blocos entram na aba (link inválido vira texto)', (st().blocks[abaLow?.id] || []).length === 2 && st().blocks[abaLow.id][1].type === 'text');
  ok('cartões de projeto aparecem', $$('.project-card').length === 2);
  ok('coluna Projeto na tabela', $$('.tasks-table th').some(th => /Projeto/i.test(th.textContent)));
  ok('contexto enviado à IA lista as abas', (window.__ultimoContexto?.abas || []).some(a => a.nome === 'Agenda'));
  clickSel('.project-card [data-toggle-task]');
  await sleep(20);
  ok('concluir pelo cartão do projeto', /1 de/.test($('.project-card .project-progress').textContent));

  /* mesma aba e mesmo projeto: acrescenta sem duplicar */
  window.__plano = { resumo: 'Mais tarefas', abas: [{ area: 'trabalho', nome: 'low ticket', projetos: [{ nome: 'Projeto Professores', tarefas: [{ titulo: 'Definir a promessa da oferta' }, { titulo: 'Criar o anúncio' }] }], tarefas: [], blocos: [] }] };
  const nAbas = st().tabs.trabalho.length;
  await window.capturar('Mais coisas do low ticket', 'texto');
  await sleep(30);
  ok('reaproveita a aba existente', st().tabs.trabalho.length === nAbas);
  ok('reaproveita o projeto e não duplica tarefa', st().tasks.filter(t => t.projectId === profs?.id).length === 3);

  /* desfazer */
  const ultima = st().capturas[st().capturas.length - 1];
  window.desfazerCaptura(ultima);
  ok('desfazer remove só o que a captura criou', st().tasks.filter(t => t.projectId === profs?.id).length === 2 && st().projects.some(p => p.id === profs.id));
  const primeira = st().capturas.find(c => c.resumo.startsWith('Montei'));
  window.desfazerCaptura(primeira);
  ok('desfazer a primeira remove aba, projetos e tarefas', !st().tabs.trabalho.some(t => t.name === 'Low Ticket') && !st().projects.length && st().tasks.length === capTarefasAntes);

  /* modo prévia */
  st().capturaModo = 'previa';
  window.__plano = { resumo: 'Vídeo TikTok', abas: [{ area: 'trabalho', nome: 'Conteúdo TikTok', projetos: [{ nome: 'Vídeo da ponte', tarefas: [{ titulo: 'Escrever o roteiro de 40 segundos' }] }] }] };
  click($$('[data-area]').find(b => b.dataset.area === 'captura'));
  await window.capturar('vídeo viral explicando como se constrói uma ponte', 'voz');
  await sleep(30);
  ok('modo prévia não cria nada antes de aprovar', !st().tabs.trabalho.some(t => t.name === 'Conteúdo TikTok'));
  ok('prévia mostra a árvore do plano', /Vídeo da ponte/.test($('#content').textContent) && !!$('[data-cap-aplicar]'));
  clickSel('[data-cap-aplicar]');
  await sleep(30);
  ok('aprovar a prévia cria a aba', st().tabs.trabalho.some(t => t.name === 'Conteúdo TikTok'));
  st().capturaModo = 'auto';

  /* sem IA: entendimento local */
  window.__plano = null;
  await window.capturar('Aba Viagem. Comprar passagens amanhã às 10h; reservar hotel sexta', 'texto');
  await sleep(30);
  const viagem = [...st().tabs.pessoal, ...st().tabs.trabalho].find(t => /viagem/i.test(t.name));
  ok('sem IA ainda cria a aba pelo modo local', !!viagem);
  ok('sem IA entende data e hora das frases', st().tasks.some(t => t.tabId === viagem?.id && t.due === window.addDays(1) && t.time === '10:00'));

  const local = window.planoLocal('Aba TESTE Claude. Projeto alfa e projeto beta. Revisar o projeto alfa amanha as 10h; montar a apresentacao do projeto beta sexta');
  ok('modo local: um projeto por nome, sem duplicar com a data', local.abas[0].projetos.map(p => p.nome).join(',') === 'Projeto Alfa,Projeto Beta');
  ok('modo local: frases que só anunciam aba/projeto não viram tarefa', !local.abas[0].tarefas.length && local.abas[0].projetos.every(p => p.tarefas.length === 1));
  ok('modo local: tarefa vai para o projeto certo com data e hora', local.abas[0].projetos[0].tarefas[0].hora === '10:00' && local.abas[0].projetos[0].tarefas[0].prazo === window.addDays(1));

  /* projeto manual */
  click($$('[data-area]').find(b => b.dataset.area === 'pessoal'));
  await sleep(20);
  clickSel('[data-project-new]');
  setVal('#projectName', 'Reforma da cozinha');
  submit('#projectForm');
  await sleep(20);
  ok('cria projeto à mão', st().projects.some(p => p.name === 'Reforma da cozinha' && p.tabId === st().activeTabs.pessoal));
  clickSel('[data-project-add-task]');
  await sleep(10);
  ok('nova tarefa já vem com o projeto escolhido', $('#taskProject')?.value === st().projects.find(p => p.name === 'Reforma da cozinha').id);
  setVal('#taskTitle', 'Orçar armários');
  submit('#taskForm');
  await sleep(20);
  ok('tarefa salva dentro do projeto', st().tasks.some(t => t.title === 'Orçar armários' && t.projectId));
  ok('atalho 6 abre Captura', (() => { doc.body.dispatchEvent(new window.KeyboardEvent('keydown', { key: '6', bubbles: true })); return st().area === 'captura'; })());
  click($$('[data-area]').find(b => b.dataset.area === 'pessoal'));
  await sleep(20);

  /* ===================== 18. Monitor, estimativas, dicas e dependências ===================== */
  results.push('\n[18] Monitor: previsão, risco, dicas, dependências e análise da IA');
  st().capturaModo = 'auto';
  window.__plano = {
    resumo: 'Plano com estimativas', abas: [{
      area: 'trabalho', nome: 'Monitor TESTE', projetos: [{
        nome: 'Lançamento', dicas: ['Grave em lote', 'Use um template'], riscos: 'Gravação atrasar',
        tarefas: [
          { titulo: 'Escrever roteiro', prazo: window.addDays(-2), estimativaMin: 120, dica: 'Comece pelo gancho' },
          { titulo: 'Gravar vídeo', prazo: window.addDays(1), estimativaMin: 600, dependeDe: 'Escrever roteiro' },
          { titulo: 'Publicar', prazo: window.addDays(1), estimativaMin: 30, dependeDe: 'Gravar vídeo' }]
      }]
    }]
  };
  await window.capturar('lançamento com roteiro, gravação e publicação', 'texto');
  await sleep(40);
  const projLanc = st().projects.find(p => p.name === 'Lançamento');
  const roteiro = st().tasks.find(t => t.title === 'Escrever roteiro');
  const gravar = st().tasks.find(t => t.title === 'Gravar vídeo');
  ok('estimativa da IA entra na tarefa', roteiro?.estimate === 120 && gravar?.estimate === 600);
  ok('dica da IA entra na tarefa', roteiro?.tip === 'Comece pelo gancho');
  ok('dependência ligada pelo título', gravar?.dependsOn === roteiro?.id);
  ok('dicas e riscos entram no projeto', projLanc?.tips.length === 2 && projLanc?.risks === 'Gravação atrasar');
  const m = window.monitorProjeto(projLanc);
  ok('monitor soma o que falta', m.restante === 750 && m.total === 750);
  ok('monitor prevê término depois do prazo (risco)', m.emRisco && m.previsao > m.prazoFinal);
  ok('monitor aponta a atrasada', m.atrasadas.length === 1 && m.atrasadas[0].title === 'Escrever roteiro');
  ok('próxima ação respeita a dependência', m.proxima?.title === 'Escrever roteiro');
  ok('cartão mostra previsão, atraso e dica', /restantes/.test($('.monitor')?.textContent || '') && /atrasada/.test($('.monitor').textContent) && /Grave em lote/.test($('.monitor').textContent));
  ok('tabela mostra a dependência pendente', /Depois de: Escrever roteiro/.test($('#content').textContent));
  ok('coluna Tempo mostra a estimativa', /10h/.test($('#content').textContent));
  const nItens = st().agentes.itens.length;
  window.executarAgente('monitor');
  ok('agente Monitor avisa o risco', st().agentes.itens.length > nItens && st().agentes.itens.some(i => i.agente === 'monitor' && /pede atenção/.test(i.titulo)));
  window.toggleTask(roteiro.id, true);
  await sleep(20);
  ok('concluir a anterior libera a próxima', window.monitorProjeto(projLanc).proxima?.title === 'Gravar vídeo');
  /* análise pela IA */
  window.__analise = { ok: true, motor: 'Claude (teste)', analise: {
    diagnostico: 'Prazo apertado.', proximoPasso: 'Gravar hoje', dicas: ['Grave tudo num dia'],
    estimativas: [{ titulo: 'Gravar vídeo', estimativaMin: 240 }],
    novasTarefas: [{ titulo: 'Editar o vídeo', prioridade: 'Alta', prazo: window.addDays(2), estimativaMin: 90 }] } };
  await window.analisarProjetoIa(projLanc.id);
  await sleep(40);
  ok('análise manda as tarefas do projeto', window.__ultimaAnalise?.tarefas?.length === 3);
  ok('análise salva diagnóstico e dicas', projLanc.diagnosis === 'Prazo apertado.' && projLanc.tips[0] === 'Grave tudo num dia');
  ok('análise corrige estimativa', gravar.estimate === 240);
  ok('análise cria a tarefa que faltava, com desfazer', st().tasks.some(t => t.title === 'Editar o vídeo' && t.projectId === projLanc.id) && st().capturas.at(-1).status === 'aplicada');
  /* edição manual de estimativa, dica e dependência */
  /* a "Escrever roteiro" já foi concluída (está no Histórico); edita a próxima, que segue aberta */
  click($(`tr[data-task="${gravar.id}"]`) || $$('[data-task]').find(e => e.dataset.task === gravar.id));
  await sleep(10);
  ok('janela da tarefa tem tempo, dica e dependência', !!$('#taskEstimate') && !!$('#taskTip') && !!$('#taskDepends'));
  setVal('#taskEstimate', '45');
  submit('#taskForm');
  await sleep(20);
  ok('editar a estimativa salva', st().tasks.find(t => t.id === gravar.id).estimate === 45);
  /* limpeza */
  st().capturas.filter(c => c.status === 'aplicada' && c.plano.abas.some(a => a.nome === 'Monitor TESTE')).reverse().forEach(c => window.desfazerCaptura(c));
  ok('desfazer limpa a aba de teste', !st().tabs.trabalho.some(t => t.name === 'Monitor TESTE'));
  window.__plano = null;

  /* ===================== 19. IA nas tarefas e notas, avisos do Windows ===================== */
  results.push('\n[19] IA em tarefas e notas, avisos do Windows');
  const tarefaAlvo19 = st().tasks.find(t => t.area === 'pessoal');
  window.__plano = { resumo: 'Passos', abas: [{ area: 'pessoal', nome: window.tabById(tarefaAlvo19.tabId).name, projetos: [], tarefas: [
    { titulo: 'Passo 1 TESTE', estimativaMin: 30 }, { titulo: 'Passo 2 TESTE', estimativaMin: 45, dependeDe: 'Passo 1 TESTE' }], blocos: [] }] };
  const nAbas19 = st().tabs.pessoal.length;
  await window.detalharTarefaIa(tarefaAlvo19.id);
  await sleep(40);
  ok('Detalhar com IA manda a tarefa e o prazo', window.__ultimoTexto.includes(tarefaAlvo19.title) && /Quebre em 3 a 6 passos/.test(window.__ultimoTexto));
  ok('os passos entram na mesma aba, sem aba nova', st().tabs.pessoal.length === nAbas19 && st().tasks.filter(t => /Passo \d TESTE/.test(t.title)).every(t => t.tabId === tarefaAlvo19.tabId));
  ok('o passo 2 depende do passo 1', st().tasks.find(t => t.title === 'Passo 2 TESTE').dependsOn === st().tasks.find(t => t.title === 'Passo 1 TESTE').id);
  window.desfazerCaptura(st().capturas.at(-1));
  ok('desfazer remove os passos', !st().tasks.some(t => /Passo \d TESTE/.test(t.title)));
  /* menu da tarefa e da nota */
  click($$('[data-area]').find(b => b.dataset.area === 'pessoal')); await sleep(20);
  click($('[data-task-menu]')); await sleep(10);
  ok('menu da tarefa tem "Detalhar com IA"', !!menuItem('Detalhar com IA'));
  $('#menuRoot').innerHTML = '';
  st().notes.push({ id: 'nota-ia', text: 'Planejar viagem para Floripa em dezembro com hotel e passeios', created: new Date().toISOString() });
  click($$('[data-area]').find(b => b.dataset.area === 'notes')); await sleep(20);
  click($('[data-note-menu="nota-ia"]')); await sleep(10);
  ok('menu da nota tem "Organizar com IA"', !!menuItem('Organizar com IA'));
  window.__plano = { resumo: 'Viagem', abas: [{ area: 'pessoal', nome: 'Viagem Floripa TESTE', projetos: [{ nome: 'Reservas', tarefas: [{ titulo: 'Reservar hotel' }] }], tarefas: [], blocos: [] }] };
  click(menuItem('Organizar com IA')); await sleep(60);
  ok('nota organizada vira aba e projeto', st().tabs.pessoal.some(t => t.name === 'Viagem Floripa TESTE') && st().capturas.at(-1).origem === 'nota');
  window.desfazerCaptura(st().capturas.at(-1));
  st().notes = st().notes.filter(n => n.id !== 'nota-ia');
  /* avisos do Windows (Notification simulada) */
  const avisos = [];
  window.Notification = function (titulo, op) { avisos.push({ titulo, ...op }); };
  window.Notification.permission = 'granted';
  window.Notification.requestPermission = async () => 'granted';
  st().avisosSistema = true; st().avisados = {};
  const agora = new Date(); agora.setMinutes(agora.getMinutes() + 10);
  const hora = `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`;
  const lembrete = { id: 'lembrete-teste', area: 'pessoal', tabId: st().tabs.pessoal[0].id, title: 'Ligar para o cliente TESTE', description: '', requester: '', owners: [], dependents: [], due: window.todayISO(), time: hora, status: 'Nova', priority: 'Alta', category: '', created: new Date().toISOString(), repeat: 'nao', history: [], tip: 'Tenha a proposta aberta' };
  if (agora.getDate() === new Date().getDate()) {
    st().tasks.push(lembrete);
    window.lembretes();
    ok('lembrete 15 min antes da tarefa com horário', avisos.some(a => /Ligar para o cliente TESTE/.test(a.titulo) && /Tenha a proposta aberta/.test(a.body)));
    window.lembretes();
    ok('o mesmo lembrete não repete', avisos.filter(a => /Ligar para o cliente TESTE/.test(a.titulo)).length === 1);
    st().tasks = st().tasks.filter(t => t.id !== 'lembrete-teste');
  } else { ok('lembrete 15 min antes da tarefa com horário', true); ok('o mesmo lembrete não repete', true); }
  ok('Monitor também avisa pelo Windows', (window.avisarSistema('monitor:x:1', 'Projeto X pede atenção', 'teste') && avisos.some(a => a.titulo === 'Projeto X pede atenção')));
  click($('#moreButton')); await sleep(10);
  ok('menu do topo liga/desliga os avisos', !!menuItem('Avisos do Windows'));
  $('#menuRoot').innerHTML = '';
  st().avisosSistema = false;
  ok('avisos desligados não disparam', !window.avisarSistema('monitor:y:1', 'Y', 'y'));
  window.__plano = null;

  /* ===================== 20. Produtividade: cronômetro, dias, andamento, pasta, subtarefas, dia, motores ===================== */
  results.push('\n[20] Cronômetro, barra de dias, andamento, pasta, subtarefas, planejar o dia e motores de IA');
  click($$('[data-area]').find(b => b.dataset.area === 'trabalho')); await sleep(20);
  const abaT = st().activeTabs.trabalho;
  const mk = (title, due, extra = {}) => { const t = { id: 'p20-' + title.replace(/\W/g, ''), area: 'trabalho', tabId: abaT, title, description: 'Descrição de ' + title, requester: '', owners: [], dependents: [], due, time: '', status: 'Nova', priority: 'Média', category: '', created: new Date().toISOString(), repeat: 'nao', history: [], ...extra }; st().tasks.push(t); return t; };
  const tHoje = mk('Relatório P20', window.todayISO(), { estimate: 60, nextStep: 'Abrir a planilha de outubro', location: 'D:\\Clientes\\Relatorio' });
  const tAmanha = mk('Reunião P20', window.addDays(1), { status: 'Aguardando', waitingFor: 'resposta do João' });
  const tSemData = mk('Ideia P20', '');
  window.render(); await sleep(20);
  ok('status novos existem (Aguardando, Em revisão, Bloqueada)', ['Aguardando', 'Em revisão', 'Bloqueada'].every(s => window.STATUSES ? window.STATUSES.includes(s) : true) && /Aguardando: resposta do João/.test($('#content').textContent));
  ok('linha mostra próximo passo e pasta', /Abrir a planilha de outubro/.test($('#content').textContent) && !!$('[data-abrir]'));
  ok('barra de dias aparece com Todas, Hoje e Amanhã', !!$('[data-day-filter="todos"]') && !!$(`[data-day-filter="${window.todayISO()}"]`) && !!$(`[data-day-filter="${window.addDays(1)}"]`));
  click($(`[data-day-filter="${window.addDays(1)}"]`)); await sleep(20);
  const linhasDia = () => $$('.tasks-table tbody tr[data-task] .task-title').map(e => e.textContent);
  ok('escolher Amanhã mostra só as de amanhã', linhasDia().some(t => t.includes('Reunião P20')) && !linhasDia().some(t => t.includes('Relatório P20')));
  click($('[data-day-filter="semdata"]')); await sleep(20);
  ok('Sem data mostra as sem prazo', linhasDia().some(t => t.includes('Ideia P20')) && !linhasDia().some(t => t.includes('Reunião P20')));
  click($('[data-day-filter="todos"]')); await sleep(20);
  ok('Todas volta a mostrar todo mundo', ['Relatório P20', 'Reunião P20', 'Ideia P20'].every(n => linhasDia().some(t => t.includes(n))));
  /* cronômetro */
  click($(`[data-timer="${tHoje.id}"]`)); await sleep(20);
  ok('play liga o cronômetro e põe Em andamento', st().timer?.taskId === tHoje.id && tHoje.status === 'Em andamento' && !$('#dialogRoot').innerHTML);
  ok('cronômetro aparece no topo', !$('#timerChip').classList.contains('hidden') && /Relatório P20/.test($('#timerChip').textContent));
  st().timer.start = new Date(Date.now() - 25 * 60000).toISOString();
  click($(`#timerChip [data-timer="${tHoje.id}"]`)); await sleep(20);
  ok('parar registra o tempo (25 min)', !st().timer && tHoje.timeLog.length === 1 && Math.round(window.tempoGasto(tHoje)) === 25);
  ok('linha mostra tempo gasto de estimado', /25 min \/ 1h/.test($('#content').textContent));
  click($(`[data-timer="${tHoje.id}"]`)); await sleep(10);
  click($(`[data-timer="${tAmanha.id}"]`)); await sleep(10);
  ok('ligar outro para o anterior (um por vez)', st().timer.taskId === tAmanha.id && tHoje.timeLog.length >= 1);
  window.toggleTask(tAmanha.id, true); await sleep(10);
  ok('concluir a tarefa para o cronômetro', !st().timer);
  /* painel lateral */
  click($(`tr[data-task="${tHoje.id}"]`)); await sleep(20);
  ok('janela abre como painel lateral', !!$('.dialog-backdrop.drawer') && /Tempo nesta tarefa/.test($('#dialogRoot').textContent));
  ok('painel tem próximo passo, aguardando e pasta', $('#taskNext').value === 'Abrir a planilha de outubro' && !!$('#taskWaiting') && $('#taskLocation').value.includes('Clientes'));
  $('#subNova').value = 'Baixar os dados'; click($('[data-sub-add]')); await sleep(10);
  $('#subNova').value = 'Montar gráfico'; $('#subNova').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await sleep(10);
  ok('subtarefas entram pelo botão e pelo Enter', tHoje.subtasks.length === 2);
  const cb = $(`[data-sub-toggle="${tHoje.subtasks[0].id}"]`); cb.checked = true; cb.dispatchEvent(new window.Event('change', { bubbles: true })); await sleep(10);
  ok('marcar subtarefa conta 1/2', tHoje.subtasks[0].done && /1 de 2/.test($('#dialogRoot').textContent));
  click($('[data-status-pick="Em revisão"]')); await sleep(10);
  ok('status rápido muda na hora', tHoje.status === 'Em revisão' && $('#taskStatus').value === 'Em revisão');
  click($('[data-abrir-campo]')); await sleep(10);
  ok('botão Abrir manda o caminho ao servidor', String(window.__abriu || '').includes('Clientes'));
  setVal('#taskWaiting', 'aprovação da Ana'); setVal('#taskNext', 'Enviar para revisão');
  submit('#taskForm'); await sleep(20);
  const tHoje2 = () => st().tasks.find(t => t.id === tHoje.id);
  ok('salvar guarda aguardando e próximo passo', tHoje2().waitingFor === 'aprovação da Ana' && tHoje2().nextStep === 'Enviar para revisão' && tHoje2().subtasks.length === 2);
  /* planejar o dia */
  window.__planoDia = { ok: true, motor: 'Teste', plano: { resumo: 'Foco no relatório.', agenda: [{ id: tHoje.id, inicio: '09:00', fim: '10:30', motivo: 'prazo hoje' }, { id: 'nao-existe', inicio: '11:00', fim: '12:00' }], depois: [{ id: tSemData.id, motivo: 'sem prazo' }], dicas: ['Comece pelo mais difícil'] } };
  click($('#planDayButton')); await sleep(60);
  ok('Planejar meu dia manda as tarefas abertas', (window.__pedidoDia?.tarefas || []).some(t => t.id === tHoje.id) && !!window.__pedidoDia.contexto.agora);
  ok('mostra a agenda e ignora id inventado', $$('[data-plano-item]').length === 1 && /Fica para outro dia/.test($('#dialogRoot').textContent));
  click($('#aplicarPlanoDia')); await sleep(20);
  ok('aplicar põe a tarefa hoje às 09:00', tHoje2().due === window.todayISO() && tHoje2().time === '09:00');
  /* motores de IA */
  click($('#moreButton')); await sleep(10);
  click(menuItem('Motores de IA')); await sleep(40);
  ok('tela Motores de IA lista Claude, Gemini e NVIDIA', /Google Gemini/.test($('#dialogRoot').textContent) && /NVIDIA Nemotron/.test($('#dialogRoot').textContent));
  click($('[data-motor-testar="gemini"]')); await sleep(30);
  ok('Testar mostra que funciona', /Funcionando/.test($('[data-motor-resultado="gemini"]').textContent));
  /* chave colada e Testar sem Salvar: o Testar salva a chave antes de testar */
  window.__configSalva = null;
  $('[data-motor-chave="nvidia"]').value = 'nvapi-colada-so-para-testar';
  click($('[data-motor-testar="nvidia"]')); await sleep(60);
  ok('Testar salva a chave colada antes de testar', window.__configSalva?.chaves?.nvidia === 'nvapi-colada-so-para-testar');
  ok('depois de salvar, o campo da chave é limpo', $('[data-motor-chave="nvidia"]').value === '');
  $('[data-motor-chave="nvidia"]').value = 'nvapi-teste-123';
  $('input[name=motorPreferido][value="nvidia"]').checked = true;
  click($('#salvarMotores')); await sleep(40);
  ok('Salvar manda chave nova e preferido (não manda chave vazia)', window.__configSalva?.chaves?.nvidia === 'nvapi-teste-123' && !('gemini' in (window.__configSalva?.chaves || {})) && window.__configSalva.preferido === 'nvidia');
  closeDialogTest();
  /* limpeza */
  st().tasks = st().tasks.filter(t => !t.id.startsWith('p20-'));
  st().timer = null;
  window.render(); await sleep(20);

  /* ===================== 21. Tela Hoje ===================== */
  results.push('\n[21] Hoje: agora, agenda, atrasadas, aguardando e tempo');
  const abaP = st().tabs.pessoal[0].id;
  const mk21 = (title, extra) => { const t = { id: 'h21-' + title.replace(/\W/g, ''), area: 'pessoal', tabId: abaP, title, description: 'Desc ' + title, requester: '', owners: [], dependents: [], due: window.todayISO(), time: '', status: 'Nova', priority: 'Média', category: '', created: new Date().toISOString(), repeat: 'nao', history: [], ...extra }; st().tasks.push(t); return t; };
  const hA = mk21('Atrasada H21', { due: window.addDays(-2), priority: 'Alta', nextStep: 'Ligar para o fornecedor' });
  const hB = mk21('Hoje cedo H21', { time: '08:00' });
  const hC = mk21('Esperando H21', { status: 'Aguardando', waitingFor: 'contrato assinado', due: window.addDays(3) });
  hB.timeLog = [{ start: new Date(Date.now() - 30 * 60000).toISOString(), end: new Date(Date.now() - 5 * 60000).toISOString() }];
  click($$('[data-area]').find(b => b.dataset.area === 'hoje')); await sleep(20);
  ok('área Hoje abre sem abas', st().area === 'hoje' && $('#tabsRow').classList.contains('hidden') && /Hoje/.test($('#sectionTitle').textContent));
  ok('"Comece por esta" sugere a atrasada de prioridade alta', /Comece por esta/.test($('.hoje-agora').textContent) && /Atrasada H21/.test($('.hoje-agora').textContent) && /Ligar para o fornecedor/.test($('.hoje-agora').textContent));
  ok('agenda de hoje lista a de hoje com horário', /08:00/.test($('#content').textContent) && /Hoje cedo H21/.test($('#content').textContent));
  ok('bloco Atrasadas e Aguardando alguém', $$('.hoje-col .workspace').some(w => /Atrasadas/.test(w.textContent) && /Atrasada H21/.test(w.textContent)) && $$('.hoje-col .workspace').some(w => /Aguardando alguém/.test(w.textContent) && /contrato assinado/.test(w.textContent)));
  ok('tempo de hoje soma o cronômetro (25 min)', /25 min/.test($('#content').textContent));
  click($('.hoje-agora [data-timer]')); await sleep(20);
  ok('Começar agora liga o cronômetro e vira "Fazendo agora"', st().timer?.taskId === hA.id && /Fazendo agora/.test($('.hoje-agora').textContent));
  click($('.hoje-agora [data-timer]')); await sleep(10);
  click($('#newTaskHoje')); await sleep(10);
  ok('Tarefa para hoje já vem com a data de hoje', $('#taskDate').value === window.todayISO() && $('#taskTab').value.startsWith('pessoal::'));
  closeDialogTest();
  ok('selo do Hoje conta hoje + atrasadas', Number($('[data-hoje-badge]').textContent) >= 2);
  doc.body.dispatchEvent(new window.KeyboardEvent('keydown', { key: '0', bubbles: true }));
  ok('atalho 0 abre Hoje', st().area === 'hoje');
  st().tasks = st().tasks.filter(t => !t.id.startsWith('h21-')); st().timer = null;
  click($$('[data-area]').find(b => b.dataset.area === 'pessoal')); await sleep(20);

  /* ===================== 22. Diagnóstico e primeiros passos ===================== */
  results.push('\n[22] Diagnóstico (microfone, voz, IA, avisos) e primeiros passos');
  st().setup = {};
  click($$('[data-area]').find(b => b.dataset.area === 'hoje')); await sleep(40);
  ok('Hoje mostra Primeiros passos com 5 itens', !!$('.setup-card') && $$('.setup-passo').length === 5);
  /* exemplos da semente saem; o que é seu, mesmo com nome parecido e na mesma aba, fica */
  const semente22 = window.makeSeed();
  st().tasks.push({ ...semente22.tasks[0], id: 'e22-exemplo', tabId: semente22.tasks[0].tabId });
  st().tasks.push({ ...semente22.tasks[0], id: 'e22-meu', title: 'Agendar consulta de rotina com o Dr. Paulo' });
  st().notes.push({ ...semente22.notes[0], id: 'e22-nota' });
  window.render(); await sleep(20);
  ok('passo dos exemplos conta o que sobrou da semente', /Apagar os \d+ exemplos/.test($('[data-setup-exemplos]')?.textContent || ''));
  click($('[data-setup-exemplos]')); await sleep(10);
  ok('confirmação lista as tarefas de exemplo', /Agendar consulta de rotina/.test($('#dialogRoot').textContent) && /O que você criou fica/.test($('#dialogRoot').textContent));
  click($('#confirmAction')); await sleep(20);
  ok('apagar exemplos tira a semente e mantém o resto', window.totalExemplos(window.exemplosRestantes()) === 0 && !st().tasks.some(t => t.id === 'e22-exemplo') && st().tasks.some(t => t.id === 'e22-meu') && !st().notes.some(n => n.id === 'e22-nota'));
  ok('passo dos exemplos aparece riscado', $$('.setup-passo.feito').some(b => /exemplos/i.test(b.textContent)));
  st().tasks = st().tasks.filter(t => t.id !== 'e22-meu');
  /* microfone simulado: stream, gravador e analisador falsos */
  window.navigator.mediaDevices = { getUserMedia: async () => ({ getTracks: () => [{ stop() { } }] }) };
  window.MediaRecorder = function () { this.state = 'inactive'; this.mimeType = 'audio/webm'; };
  window.MediaRecorder.isTypeSupported = () => true;
  window.MediaRecorder.prototype.start = function () { this.state = 'recording'; };
  window.MediaRecorder.prototype.stop = function () { this.state = 'inactive'; this.ondataavailable?.({ data: new window.Blob(['x'.repeat(5000)], { type: 'audio/webm' }) }); setTimeout(() => this.onstop?.(), 0); };
  window.AudioContext = function () { return { createAnalyser: () => ({ fftSize: 1024, getFloatTimeDomainData: a => a.fill(0.2) }), createMediaStreamSource: () => ({ connect() { } }), close: async () => { } }; };
  click($('[data-diag-abrir]')); await sleep(40);
  ok('Diagnóstico abre com microfone, IA e avisos', /Microfone e voz/.test($('#dialogRoot').textContent) && /Inteligência artificial/.test($('#dialogRoot').textContent) && /Avisos do Windows/.test($('#dialogRoot').textContent));
  click($('[data-diag-gravar]'));
  await sleep(5600);
  ok('gravar 5 s manda o áudio e mostra o que o Whisper entendeu', window.__vozRecebida >= 1 && /teste de microfone do Carlos/.test($('#diagMicRes').textContent) && /Microfone padrão captando/.test($('#diagMicRes').textContent));
  ok('teste do microfone marca o passo como feito', !!st().setup.mic);
  closeDialogTest(); await sleep(20);
  window.render(); await sleep(20);
  ok('passo do microfone aparece riscado', $$('.setup-passo.feito').some(b => /microfone/i.test(b.textContent)));
  click($('[data-setup-servidor]')); await sleep(10);
  ok('passo do servidor explica o atualizar-docker.cmd', /atualizar-docker\.cmd/.test($('#dialogRoot').textContent));
  click($('#confirmAction')); await sleep(20);
  ok('confirmar marca o servidor como feito', !!st().setup.servidor);
  click($('[data-setup-dispensar]')); await sleep(20);
  ok('Dispensar esconde o cartão', !$('.setup-card'));
  click($('#moreButton')); await sleep(10);
  ok('menu do topo tem Diagnóstico', !!menuItem('Diagnóstico'));
  $('#menuRoot').innerHTML = '';

  /* dois microfones, o padrão mudo: o ditado troca sozinho para o que tem som e guarda a escolha */
  results.push('\n[22b] Microfone sem som: troca sozinho');
  const mics22 = [{ kind: 'audioinput', deviceId: 'default', label: 'Padrão - Microfone (ME6S)' }, { kind: 'audioinput', deviceId: 'me6s', label: 'Microfone (ME6S)' }, { kind: 'audioinput', deviceId: 'bw06', label: 'Microphone (BW06-BT)' }];
  const pedidos22 = [];
  window.navigator.mediaDevices = {
    enumerateDevices: async () => mics22,
    getUserMedia: async c => { const id = c.audio?.deviceId?.exact || 'default'; pedidos22.push(id); return { id22: id, getAudioTracks: () => [{ label: mics22.find(m => m.deviceId === id).label, getSettings: () => ({ deviceId: id }) }], getTracks: () => [{ stop() { } }] }; }
  };
  window.AudioContext = function () {
    return { state: 'running', resume: async () => { }, close: async () => { }, createAnalyser: () => ({ fftSize: 1024, getFloatTimeDomainData(a) { a.fill(this.fonte === 'bw06' ? 0.2 : 0); } }),
      createMediaStreamSource: s => ({ connect(an) { an.fonte = s.id22; }, disconnect() { } }) };
  };
  window.localStorage.removeItem('sena-mic');
  st().capturaAutoVoz = false;
  click($$('[data-area]').find(b => b.dataset.area === 'captura')); await sleep(30);
  click($('[data-cap-mic="capInput"]'));
  await sleep(4600);
  const status22 = $('[data-voz-status="capInput"]')?.textContent || '';
  ok('mostra o nome do microfone e avisa da troca', /BW06-BT/.test(status22));
  ok('pulou o ME6S repetido do "Padrão" e foi para o que tem som', pedidos22.join(',') === 'default,bw06');
  await sleep(300);
  ok('guarda o microfone que funcionou', window.localStorage.getItem('sena-mic') === 'bw06');
  ok('lista de microfones aparece para trocar na mão', $$('[data-voz-mic="capInput"] option').length === 3);
  click($('[data-cap-mic="capInput"]')); await sleep(2800);
  st().capturaAutoVoz = true;

  /* Notes também tem voz: o texto entra na caixa e só vira nota quando você salva */
  click($$('[data-area]').find(b => b.dataset.area === 'notes')); await sleep(30);
  ok('Notes tem o botão Falar', !!$('[data-cap-mic="noteInput"]'));
  const notas22 = st().notes.length, caps22 = st().capturas.length;
  window.eval("capMotor = { ia: false, voz: { whisper: true, modelo: 'Whisper base' } }");   /* servidor com Whisper */
  click($('[data-cap-mic="noteInput"]')); await sleep(1200);
  window.render(); await sleep(20);
  ok('redesenhar a tela no meio do ditado não perde o botão gravando', $('[data-cap-mic="noteInput"]')?.classList.contains('gravando'));
  click($('[data-cap-mic="noteInput"]')); await sleep(2900);
  ok('o que o Whisper entendeu vai para a caixa da nota', /teste de microfone do Carlos/.test($('#noteInput').value));
  ok('nada é salvo nem organizado sozinho', st().notes.length === notas22 && st().capturas.length === caps22);
  click($('#saveNoteButton')); await sleep(30);
  ok('Salvar nota guarda o ditado e limpa a caixa', st().notes.length === notas22 + 1 && !$('#noteInput').value);
  st().notes = st().notes.slice(0, notas22);
  click($$('[data-area]').find(b => b.dataset.area === 'pessoal')); await sleep(20);

  /* ===================== 23. Atlas: caixa de entrada ===================== */
  results.push('\n[23] Atlas manda pedidos e o Planner aplica');
  const nT23 = st().tasks.length, nN23 = st().notes.length, nL23 = st().transactions.length;
  const abaTrab = st().tabs.trabalho[0];
  window.__atlasItens = [
    { id: 'a1', tipo: 'tarefa', origem: 'atlas', dados: { titulo: 'Ligar para o contador ATLAS', prazo: window.addDays(1), hora: '09:30', prioridade: 'Alta', aba: abaTrab.name, proximoPasso: 'Separar os recibos' } },
    { id: 'a2', tipo: 'nota', origem: 'atlas', dados: { texto: 'Ideia do Atlas: painel de metas ATLAS' } },
    { id: 'a3', tipo: 'lancamento', origem: 'atlas', dados: { titulo: 'Almoço ATLAS', valor: '42,50' } },
    { id: 'a4', tipo: 'iniciar', origem: 'atlas', dados: { alvo: 'contador atlas' } },
    { id: 'a5', tipo: 'concluir', origem: 'atlas', dados: { alvo: 'não existe nenhuma assim' } },
    { id: 'a6', tipo: 'captura', origem: 'atlas', dados: { texto: 'organizar viagem ATLAS' }, plano: { resumo: 'Viagem', abas: [{ area: 'pessoal', nome: 'Viagem ATLAS', projetos: [{ nome: 'Reservas', tarefas: [{ titulo: 'Reservar hotel ATLAS' }] }], tarefas: [], blocos: [] }] }, motor: 'Claude (teste)' }
  ];
  await window.buscarPedidosAtlas(); await sleep(40);
  const tAtlas = st().tasks.find(t => t.title === 'Ligar para o contador ATLAS');
  ok('tarefa do Atlas entra na aba pedida, com hora, prioridade e próximo passo', tAtlas && tAtlas.tabId === abaTrab.id && tAtlas.time === '09:30' && tAtlas.priority === 'Alta' && tAtlas.nextStep === 'Separar os recibos' && tAtlas.requester === 'Atlas');
  ok('nota e lançamento (aceita vírgula no valor)', st().notes.length === nN23 + 1 && st().transactions.some(x => x.title === 'Almoço ATLAS' && x.amount === 42.5));
  ok('iniciar liga o cronômetro pela parte do título', st().timer?.taskId === tAtlas?.id);
  ok('captura com plano pronto cria aba e projeto na hora', st().tabs.pessoal.some(t => t.name === 'Viagem ATLAS') && st().tasks.some(t => t.title === 'Reservar hotel ATLAS') && st().capturas.at(-1).origem === 'atlas');
  const ack = window.__atlasAck || [];
  ok('confirma cada pedido ao servidor (e avisa o que falhou)', ack.length === 6 && ack.find(r => r.id === 'a5').ok === false && /Não achei/.test(ack.find(r => r.id === 'a5').resumo) && ack.filter(r => r.ok).length === 5);
  window.__atlasItens = [{ id: 'c1', tipo: 'agendar', dados: { alvo: tAtlas.id, prazo: window.todayISO(), hora: '11:15', estimativaMin: 40 } }];
  await window.buscarPedidosAtlas(); await sleep(20);
  ok('agendar (planeja meu dia) muda data, hora e estimativa', tAtlas.due === window.todayISO() && tAtlas.time === '11:15' && tAtlas.estimate === 40 && (window.__atlasAck || [])[0]?.ok);
  window.__atlasItens = [{ id: 'b1', tipo: 'parar', dados: {} }, { id: 'b2', tipo: 'concluir', dados: { alvo: tAtlas.id } }, { id: 'b3', tipo: 'excluir', dados: { alvo: 'Ligar para o contador ATLAS' } }];
  await window.buscarPedidosAtlas(); await sleep(20);
  ok('parar, concluir por id e excluir também funcionam', !st().timer && !st().tasks.some(t => t.title === 'Ligar para o contador ATLAS') && (window.__atlasAck || []).every(r => r.ok));
  /* limpeza */
  window.desfazerCaptura(st().capturas.at(-1));
  st().notes = st().notes.filter(n => !/ATLAS/.test(n.text)); st().transactions = st().transactions.filter(x => !/ATLAS/.test(x.title));
  ok('limpeza volta ao estado anterior', st().tasks.length === nT23 && st().notes.length === nN23 && st().transactions.length === nL23 && !st().tabs.pessoal.some(t => t.name === 'Viagem ATLAS'));

  /* ===================== Relatório ===================== */
  const erros = [];
  window.close();
  console.log(results.join('\n'));
  console.log(`\n${pass} passaram, ${fail} falharam de ${pass + fail} verificações.`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('\nERRO NO TESTE:', e); process.exit(2); });
