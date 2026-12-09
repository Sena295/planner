/* ============================================================
   Sena Planner — agentes
   Os agentes leem o próprio estado do Planner (tarefas, notas,
   finanças) e devolvem propostas. Nada muda sem aprovação, a não
   ser nos agentes que você puser em "Aplicar sozinho".
   ============================================================ */
const AG_MODOS = [['aprovar', 'Pedir aprovação'], ['auto', 'Aplicar sozinho']];
const AG_TIPOS = {
  criarTarefa: { icon: 'list', label: 'Criar tarefa' },
  reagendar: { icon: 'calendar', label: 'Mudar prazo' },
  concluir: { icon: 'check', label: 'Concluir tarefa' },
  criarNota: { icon: 'note', label: 'Salvar anotação' },
  lancamento: { icon: 'wallet', label: 'Lançar no financeiro' },
  info: { icon: 'inbox', label: 'Resumo' }
};
const AGENTES = [
  { id: 'notas', nome: 'Agente de Notas', icon: 'note', desc: 'Lê suas anotações e propõe tarefas quando encontra data ou horário.', roda: rodarNotas },
  { id: 'prioridades', nome: 'Agente de Prioridades', icon: 'target', desc: 'Monta o resumo do dia e propõe novo prazo para o que está em atraso.', roda: rodarPrioridades },
  { id: 'financas', nome: 'Agente Financeiro', icon: 'wallet', desc: 'Analisa o mês e avisa quando as saídas passam das entradas.', roda: rodarFinancas },
  { id: 'monitor', nome: 'Monitor de Projetos', icon: 'chart', desc: 'Acompanha o ritmo de cada projeto, prevê quando termina e avisa quando o prazo corre risco ou há tarefa atrasada.', roda: rodarMonitor },
  { id: 'captura', nome: 'Agente de Captura', icon: 'mic', desc: 'Ouve o que você dita, lê links e monta sozinho abas, projetos e tarefas. Fica na área Captura.', roda: null },
  { id: 'assistente', nome: 'Assistente', icon: 'sparkle', desc: 'Atende pedidos escritos livremente. Com IA conectada entende qualquer pedido; sem ela, cria tarefas e notas com data.', roda: null }
];
const agentePorId = id => AGENTES.find(a => a.id === id);
const AG_EXEMPLOS = ['Marcar dentista amanhã às 15h', 'Anotar: ideia de painel semanal de vendas', 'Gastei 85 no mercado hoje', 'O que tenho de mais urgente hoje?'];

let agRascunho = '';
let agPensando = false;
let agIa = null;          /* { ia: boolean, modelo } vindo do servidor; null = ainda não consultado */
let agIaBuscando = false;

/* ---------- Estado ---------- */
function agentesBase() {
  const config = {};
  AGENTES.forEach(a => { config[a.id] = { ativo: true, modo: 'aprovar', ultima: '' }; });
  return { config, itens: [], log: [] };
}
function sanitizeAgentes(raw) {
  const base = agentesBase();
  const s = raw && typeof raw === 'object' ? raw : {};
  const config = s.config && typeof s.config === 'object' ? s.config : {};
  AGENTES.forEach(a => {
    const c = config[a.id] || {};
    base.config[a.id] = { ativo: c.ativo !== false, modo: c.modo === 'auto' ? 'auto' : 'aprovar', ultima: typeof c.ultima === 'string' ? c.ultima : '' };
  });
  const corte = Date.now() - 30 * 86400000;
  base.itens = (Array.isArray(s.itens) ? s.itens : []).filter(i => i && i.id && agentePorId(i.agente) && AG_TIPOS[i.acao?.tipo])
    .filter(i => i.status === 'pendente' || new Date(i.resolvido || i.criado).getTime() > corte)
    .slice(-300);
  base.itens.forEach(i => { i.status = ['pendente', 'aplicada', 'rejeitada'].includes(i.status) ? i.status : 'pendente'; });
  base.log = (Array.isArray(s.log) ? s.log : []).filter(l => l && l.texto).slice(0, 60);
  return base;
}
const agVisto = new WeakSet();   /* estados já saneados; o estado inteiro é trocado ao sincronizar */
function agState() {
  if (!state.agentes || !agVisto.has(state.agentes)) { state.agentes = sanitizeAgentes(state.agentes); agVisto.add(state.agentes); }
  return state.agentes;
}
const agPendentes = () => agState().itens.filter(i => i.status === 'pendente');
const agHoje = () => new Date().toISOString().slice(0, 10);
function agLog(agente, texto) {
  const l = agState().log;
  l.unshift({ id: uid(), quando: new Date().toISOString(), agente, texto });
  if (l.length > 60) l.length = 60;
}
const horaCurta = iso => new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace('.', '');

/* ---------- Destino padrão das tarefas ---------- */
function abaPadrao(area) {
  const abas = areaTabs(area === 'trabalho' ? 'trabalho' : 'pessoal');
  return abas.find(t => t.table && !t.finance) || abas.find(t => t.table) || abas[0];
}

/* ---------- Propor / aplicar ---------- */
/* Cria a proposta; devolve false quando já existe uma igual (mesma chave). */
function propor(agente, { chave, titulo, detalhe, acao, atualizar }) {
  const st = agState();
  const igual = chave && st.itens.find(i => i.chave === chave);
  if (igual) {
    /* resumo do dia ainda não lido: mantém um só, com o texto mais recente */
    if (atualizar && igual.status === 'pendente' && igual.detalhe !== detalhe) { igual.detalhe = detalhe; return true; }
    return false;
  }
  const item = { id: uid(), agente, chave: chave || '', titulo, detalhe: detalhe || '', acao, status: 'pendente', criado: new Date().toISOString() };
  st.itens.push(item);
  if (st.config[agente]?.modo === 'auto') aplicarItem(item, true);
  else agLog(agente, `propôs: ${titulo}`);
  return true;
}

/* Executa a ação no estado do Planner. Devolve texto de resultado ou '' se não deu. */
function executarAcao(acao) {
  const d = acao.dados || {};
  if (acao.tipo === 'info') return 'Resumo lido.';
  if (acao.tipo === 'criarTarefa') {
    const area = d.area === 'trabalho' ? 'trabalho' : 'pessoal';
    const aba = abaPadrao(area);
    if (!aba || !String(d.title || '').trim()) return '';
    const task = {
      id: uid(), area, tabId: aba.id, title: String(d.title).trim().slice(0, 120), description: String(d.description || '').slice(0, 500),
      requester: 'Agentes', owners: ['Sena'], dependents: [], due: isValidISODate(d.due) ? d.due : todayISO(),
      time: /^([01]\d|2[0-3]):[0-5]\d$/.test(d.time || '') ? d.time : '', status: 'Nova',
      priority: PRIORITIES.includes(d.priority) ? d.priority : 'Média', category: String(d.category || 'Agente').slice(0, 30),
      created: new Date().toISOString()
    };
    state.tasks.push(task);
    const nota = d.noteId && state.notes.find(n => n.id === d.noteId);
    if (nota) nota.taskId = task.id;
    return `Tarefa criada em ${area === 'pessoal' ? 'Pessoal' : 'Trabalho'} › ${aba.name}.`;
  }
  if (acao.tipo === 'reagendar' || acao.tipo === 'concluir') {
    const t = state.tasks.find(x => x.id === d.taskId);
    if (!t) return '';
    if (acao.tipo === 'concluir') {
      if (t.status === 'Concluída') return 'A tarefa já estava concluída.';
      toggleTask(t.id, true);
      return 'Tarefa concluída.';
    }
    if (!isValidISODate(d.due)) return '';
    t.due = d.due;
    if (t.repeat && t.repeat !== 'nao') t.cycleDate = d.due;
    return `Prazo alterado para ${dateLabel(d.due)}.`;
  }
  if (acao.tipo === 'criarNota') {
    const texto = String(d.texto || '').trim().slice(0, 2000);
    if (!texto) return '';
    state.notes.push({ id: uid(), text: texto, created: new Date().toISOString(), porAgente: true });
    return 'Anotação salva em Notes.';
  }
  if (acao.tipo === 'lancamento') {
    const valor = Math.abs(Number(d.amount));
    if (!valor || !String(d.title || '').trim()) return '';
    const conta = state.accounts.find(a => a.id === d.accountId) || state.accounts[0];
    state.transactions.push({
      id: uid(), title: String(d.title).trim().slice(0, 80), type: d.type === 'Entrada' ? 'Entrada' : 'Saída',
      category: state.financeCategories.includes(d.category) ? d.category : 'Outros', amount: valor,
      date: isValidISODate(d.date) ? d.date : todayISO(), accountId: conta?.id || ''
    });
    return `Lançamento de ${money(valor)} registrado.`;
  }
  return '';
}
function aplicarItem(item, silencioso) {
  if (item.status !== 'pendente') return;
  const resultado = executarAcao(item.acao);
  if (!resultado) {
    item.status = 'rejeitada';
    item.resolvido = new Date().toISOString();
    agLog(item.agente, `não consegui aplicar: ${item.titulo} (o item mudou ou foi removido)`);
    if (!silencioso) toast('Não deu para aplicar: o item mudou ou foi removido.');
    return;
  }
  item.status = 'aplicada';
  item.resolvido = new Date().toISOString();
  agLog(item.agente, item.acao.tipo === 'info' ? `resumo lido: ${item.titulo}` : `aplicou: ${item.titulo}`);
  if (!silencioso) toast(resultado);
}

/* ---------- Agentes locais (funcionam sem internet nem IA) ---------- */
function rodarNotas() {
  let n = 0;
  state.notes.forEach(nota => {
    if (nota.taskId && state.tasks.some(t => t.id === nota.taskId)) return;
    const quando = parseWhen(nota.text);
    if (!quando.due && !quando.time) return;
    if (quando.due && quando.due < todayISO()) return;
    const titulo = quando.title || nota.text.slice(0, 80);
    const feito = propor('notas', {
      chave: `nota:${nota.id}`,
      titulo: `Criar tarefa: ${titulo}`,
      detalhe: `Encontrei “${[quando.due ? fullDate(quando.due) : 'hoje', quando.time ? 'às ' + quando.time : ''].filter(Boolean).join(' ')}” na anotação:\n${nota.text.slice(0, 200)}`,
      acao: { tipo: 'criarTarefa', dados: { title: titulo, description: nota.text.slice(0, 500), due: quando.due || todayISO(), time: quando.time, area: 'pessoal', category: 'Anotação', noteId: nota.id } }
    });
    if (feito) n++;
  });
  return n;
}

function resumoDoDia() {
  const hoje = todayISO();
  const abertas = state.tasks.filter(t => t.status !== 'Concluída');
  if (!abertas.length) return '';
  const atrasadas = abertas.filter(isOverdue);
  const doDia = abertas.filter(t => t.due === hoje).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  const altas = abertas.filter(t => t.priority === 'Alta' && t.due !== hoje && !isOverdue(t));
  const linhas = [];
  linhas.push(`${abertas.length} ${abertas.length === 1 ? 'tarefa aberta' : 'tarefas abertas'}${atrasadas.length ? `, ${atrasadas.length} em atraso` : ''}.`);
  if (doDia.length) linhas.push('Hoje:\n' + doDia.slice(0, 6).map(t => `• ${t.time ? t.time + ' ' : ''}${t.title} (${t.priority})`).join('\n'));
  else linhas.push('Nada com prazo para hoje.');
  if (atrasadas.length) linhas.push('Em atraso:\n' + atrasadas.slice(0, 5).map(t => `• ${t.title} (era para ${dateLabel(t.due)})`).join('\n'));
  if (altas.length) linhas.push('Alta prioridade nos próximos dias:\n' + altas.slice(0, 4).map(t => `• ${t.title} (${dateLabel(t.due)})`).join('\n'));
  return linhas.join('\n\n');
}

function rodarPrioridades() {
  const hoje = todayISO();
  const resumo = resumoDoDia();
  if (!resumo) return 0;
  let n = propor('prioridades', {
    chave: `resumo:${hoje}`, titulo: `Resumo do dia, ${dateLabel(hoje)}`, detalhe: resumo, atualizar: true,
    acao: { tipo: 'info', dados: {} }
  }) ? 1 : 0;
  state.tasks.filter(t => t.status !== 'Concluída' && isOverdue(t)).slice(0, 5).forEach(t => {
    if (t.repeat && t.repeat !== 'nao') return;
    if (propor('prioridades', {
      chave: `atraso:${t.id}:${hoje}`, titulo: `Mudar prazo para hoje: ${t.title}`,
      detalhe: `Estava marcada para ${fullDate(t.due)}${t.time ? ' às ' + t.time : ''} e continua aberta.`,
      acao: { tipo: 'reagendar', dados: { taskId: t.id, due: hoje } }
    })) n++;
  });
  return n;
}

function rodarFinancas() {
  const ym = monthKey(new Date());
  const doMes = state.transactions.filter(t => (t.date || '').startsWith(ym));
  if (!doMes.length) return 0;
  const soma = tipo => doMes.filter(t => t.type === tipo).reduce((s, t) => s + Number(t.amount), 0);
  const entradas = soma('Entrada'), saidas = soma('Saída');
  const porCategoria = {};
  doMes.filter(t => t.type === 'Saída').forEach(t => { porCategoria[t.category || 'Outros'] = (porCategoria[t.category || 'Outros'] || 0) + Number(t.amount); });
  const ranking = Object.entries(porCategoria).sort((a, b) => b[1] - a[1]);
  const linhas = [`Entradas ${money(entradas)} · Saídas ${money(saidas)} · Resultado ${money(entradas - saidas)}.`];
  if (ranking.length) {
    const [nome, valor] = ranking[0];
    linhas.push(`Maior gasto: ${nome}, ${money(valor)} (${saidas ? Math.round(valor / saidas * 100) : 0}% das saídas).`);
  }
  if (saidas > entradas) linhas.push('Atenção: as saídas do mês já passam das entradas.');
  else if (entradas && saidas / entradas > 0.8) linhas.push(`Você já usou ${Math.round(saidas / entradas * 100)}% do que entrou neste mês.`);
  return propor('financas', {
    chave: `fin:${agHoje()}`, titulo: `Financeiro de ${monthLabel(ym)}`, detalhe: linhas.join('\n'), atualizar: true, acao: { tipo: 'info', dados: {} }
  }) ? 1 : 0;
}

/* ---------- Execução ---------- */
function executarAgente(id, { silencioso = false } = {}) {
  const ag = agentePorId(id);
  const cfg = agState().config[id];
  if (!ag?.roda || !cfg?.ativo) return 0;
  const n = ag.roda();
  cfg.ultima = new Date().toISOString();
  if (!silencioso) {
    agLog(id, n ? `terminou: ${n} ${n === 1 ? 'novidade' : 'novidades'}` : 'terminou: nada novo');
    toast(n ? `${ag.nome}: ${n} ${n === 1 ? 'novidade' : 'novidades'}.` : `${ag.nome}: nada novo.`);
  }
  return n;
}
function executarTodosAgentes(silencioso) {
  let total = 0;
  AGENTES.forEach(a => { if (a.roda) total += executarAgente(a.id, { silencioso: true }); });
  if (!silencioso) toast(total ? `Agentes terminaram: ${total} ${total === 1 ? 'novidade' : 'novidades'}.` : 'Agentes terminaram: nada novo.');
  return total;
}
/* Ao abrir e a cada 15 min enquanto a janela fica aberta */
function agentesAutomaticos() {
  const mudou = executarTodosAgentes(true);
  if (mudou) { render(); if (agPendentes().length) toast(`Agentes: ${agPendentes().length} ${agPendentes().length === 1 ? 'item espera' : 'itens esperam'} sua aprovação.`); }
}

/* ---------- Assistente: pedido livre ---------- */
async function consultarIa() {
  if (agIaBuscando) return;
  agIaBuscando = true;
  try {
    const r = await fetch('/api/agentes/status', { cache: 'no-store' });
    agIa = r.ok ? await r.json() : { ia: false };
  } catch (e) { agIa = { ia: false, semServidor: true }; }
  agIaBuscando = false;
  if (state.area === 'agentes') renderAgentes();
}

function contextoParaIa() {
  const aberta = state.tasks.filter(t => t.status !== 'Concluída').slice(0, 60);
  return {
    hoje: todayISO(), diaSemana: WEEK_LONG[new Date().getDay()],
    abas: ['pessoal', 'trabalho'].flatMap(a => areaTabs(a).map(t => ({ area: a, nome: t.name, tabela: !!t.table }))),
    tarefasAbertas: aberta.map(t => ({ id: t.id, titulo: t.title, area: t.area, prazo: t.due, hora: t.time, prioridade: t.priority, status: t.status })),
    notasRecentes: state.notes.slice(-8).map(n => n.text.slice(0, 200)),
    contas: state.accounts.map(a => ({ id: a.id, nome: a.name })),
    categoriasFinanceiras: state.financeCategories
  };
}

function normalizarAcaoIa(a) {
  if (!a || typeof a !== 'object') return null;
  if (a.tipo === 'criarTarefa' && a.titulo) {
    return { tipo: 'criarTarefa', titulo: `Criar tarefa: ${a.titulo}`, detalhe: [a.due ? fullDateSafe(a.due) : '', a.time || '', a.descricao || ''].filter(Boolean).join(' · '),
      dados: { title: a.titulo, due: a.due, time: a.time, area: a.area, priority: a.prioridade, description: a.descricao, category: a.categoria } };
  }
  if (a.tipo === 'criarNota' && a.texto) return { tipo: 'criarNota', titulo: 'Salvar anotação', detalhe: String(a.texto).slice(0, 200), dados: { texto: a.texto } };
  if (a.tipo === 'lancamento' && a.valor && a.titulo) {
    return { tipo: 'lancamento', titulo: `${a.tipoLancamento === 'Entrada' ? 'Entrada' : 'Saída'} de ${money(Math.abs(Number(a.valor)))}: ${a.titulo}`, detalhe: a.categoria || '',
      dados: { title: a.titulo, amount: a.valor, type: a.tipoLancamento, category: a.categoria, date: a.data, accountId: a.contaId } };
  }
  if (a.tipo === 'reagendar' || a.tipo === 'concluir') {
    const t = state.tasks.find(x => x.id === a.taskId);
    if (!t) return null;
    return a.tipo === 'reagendar'
      ? { tipo: 'reagendar', titulo: `Mudar prazo: ${t.title}`, detalhe: `Novo prazo: ${isValidISODate(a.due) ? fullDate(a.due) : '—'}`, dados: { taskId: t.id, due: a.due } }
      : { tipo: 'concluir', titulo: `Concluir: ${t.title}`, detalhe: '', dados: { taskId: t.id } };
  }
  return null;
}
const fullDateSafe = v => isValidISODate(v) ? fullDate(v) : '';

/* Sem IA: usa o mesmo entendimento de datas das Notes. */
function assistenteLocal(texto) {
  const t = texto.trim();
  const dinheiro = t.match(/^(?:gastei|paguei|comprei)\s+(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:reais\s*)?(?:no|na|em|de|com)?\s*(.*)$/i);
  if (dinheiro) {
    const valor = Number(dinheiro[1].replace(',', '.'));
    const when = parseWhen(dinheiro[2] || '');
    const nome = (when.title || dinheiro[2] || 'Despesa').replace(/^(o|a|os|as)\s+/i, '');
    return { resposta: '', acoes: [{ tipo: 'lancamento', titulo: cap(nome), valor, tipoLancamento: 'Saída', data: when.due || todayISO(), categoria: 'Outros' }] };
  }
  if (/^(anotar|anota|nota)\s*[:\-]?\s*/i.test(t)) {
    return { resposta: '', acoes: [{ tipo: 'criarNota', texto: t.replace(/^(anotar|anota|nota)\s*[:\-]?\s*/i, '') }] };
  }
  if (t.endsWith('?') || /^(o que|quais|qual|quantas|quantos|como|resum)/i.test(t)) {
    return { resposta: resumoDoDia() || 'Você não tem tarefas abertas agora.', acoes: [] };
  }
  const quando = parseWhen(t);
  if (quando.due || quando.time) {
    const titulo = (quando.title || t).replace(/^(lembrar de|lembrar|marcar|agendar|criar tarefa( de)?)\s+/i, '');
    return { resposta: '', acoes: [{ tipo: 'criarTarefa', titulo: cap(titulo), due: quando.due || todayISO(), time: quando.time, area: /trabalho|reuni|cliente|relat/i.test(t) ? 'trabalho' : 'pessoal' }] };
  }
  return { resposta: 'Sem a IA conectada eu só entendo pedidos com data ou hora (“marcar dentista amanhã às 15h”), anotações (“anotar: …”) e gastos (“gastei 85 no mercado”). Para pedidos livres, conecte a chave da Anthropic no servidor.', acoes: [] };
}

async function pedirAoAssistente(texto) {
  texto = texto.trim();
  if (!texto || agPensando) return;
  /* contexto longo ou link: quem resolve é o agente de Captura, que monta abas e projetos */
  if (texto.length > 160 || /https?:\/\//i.test(texto)) { agRascunho = ''; capturar(texto, 'agentes'); return; }
  agPensando = true;
  renderAgentes();
  let saida;
  try {
    if (agIa?.ia) {
      const r = await fetch('/api/agentes/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texto, contexto: contextoParaIa() }) });
      const dados = await r.json();
      if (!r.ok || !dados.ok) throw new Error(dados.erro || 'A IA não respondeu.');
      saida = { resposta: dados.resposta || '', acoes: Array.isArray(dados.acoes) ? dados.acoes : [] };
    } else saida = assistenteLocal(texto);
  } catch (e) {
    toast(String(e.message || e).slice(0, 140));
    saida = assistenteLocal(texto);
    saida.resposta = `Não consegui falar com a IA (${String(e.message || e).slice(0, 80)}). ` + saida.resposta;
  }
  agPensando = false;
  agRascunho = '';
  let criadas = 0;
  saida.acoes.map(normalizarAcaoIa).filter(Boolean).slice(0, 8).forEach(a => {
    propor('assistente', { chave: '', titulo: a.titulo, detalhe: a.detalhe, acao: { tipo: a.tipo, dados: a.dados } });
    criadas++;
  });
  if (saida.resposta) {
    propor('assistente', { chave: '', titulo: texto.length > 70 ? texto.slice(0, 67) + '…' : texto, detalhe: saida.resposta, acao: { tipo: 'info', dados: {} } });
  }
  agLog('assistente', criadas ? `entendeu o pedido e propôs ${criadas} ${criadas === 1 ? 'ação' : 'ações'}` : 'respondeu ao pedido');
  render();
}

/* ---------- Tela ---------- */
function atualizarBadgeAgentes() {
  const n = agPendentes().length;
  $$('.side-link[data-area="agentes"] .side-badge, .mobile-bar [data-area="agentes"] .side-badge').forEach(el => {
    el.textContent = n; el.classList.toggle('hidden', !n);
  });
}

function itemAgente(i) {
  const ag = agentePorId(i.agente);
  const tipo = AG_TIPOS[i.acao.tipo];
  const info = i.acao.tipo === 'info';
  return `<div class="ag-item">
    <span class="ag-ico">${icon(tipo.icon)}</span>
    <div class="ag-body">
      <h4>${esc(i.titulo)}</h4>
      ${i.detalhe ? `<p>${esc(i.detalhe)}</p>` : ''}
      <div class="ag-meta">${pill(ag.nome, 'plain')}<span>${esc(tipo.label)}</span><span>${esc(horaCurta(i.criado))}</span></div>
    </div>
    <div class="ag-btns">
      <button type="button" class="outline-button" data-ag-rejeitar="${i.id}">${info ? 'Dispensar' : 'Rejeitar'}</button>
      <button type="button" class="primary-button" data-ag-aprovar="${i.id}">${icon('check')}<span>${info ? 'Li' : 'Aprovar'}</span></button>
    </div>
  </div>`;
}

function renderAgentes() {
  if (state.area !== 'agentes') return;
  if (!agIa) consultarIa();
  const st = agState();
  const pend = agPendentes();
  const hoje = todayISO();
  const aplicadasHoje = st.itens.filter(i => i.status === 'aplicada' && i.acao.tipo !== 'info' && (i.resolvido || '').slice(0, 10) === agHoje()).length;
  const ativos = AGENTES.filter(a => st.config[a.id].ativo).length;
  const iaOn = !!agIa?.ia;
  const metrics = `<div class="overview">
    <div class="metric"><div class="metric-label">Agentes ativos</div><div class="metric-value">${ativos}</div><div class="metric-foot">de ${AGENTES.length} disponíveis</div></div>
    <div class="metric"><div class="metric-label">Aguardando você</div><div class="metric-value">${pend.length}</div><div class="metric-foot">${pend.length ? '<strong>Pedem sua decisão</strong>' : 'Nada pendente'}</div></div>
    <div class="metric"><div class="metric-label">Feitas hoje</div><div class="metric-value">${aplicadasHoje}</div><div class="metric-foot">Ações aplicadas pelos agentes</div></div>
    <div class="metric"><div class="metric-label">Inteligência</div><div class="metric-value ag-mode">${iaOn ? 'IA conectada' : 'Modo local'}</div><div class="metric-foot">${iaOn ? esc(agIa.modelo || '') : 'Datas, notas, prioridades e finanças'}</div></div>
  </div>`;

  const compositor = `<section class="workspace">
    <div class="workspace-head"><div><h3>Pedir algo aos agentes</h3><p>Escreva como falaria com uma pessoa. O Assistente prepara a ação e você aprova.</p></div></div>
    <div class="ag-composer">
      <textarea id="agInput" rows="2" placeholder="Ex.: Marcar reunião com o time na quinta às 10h" aria-label="Pedido para o Assistente" ${agPensando ? 'disabled' : ''}>${esc(agRascunho)}</textarea>
      <div class="ag-composer-bottom">
        <div class="ag-examples">${AG_EXEMPLOS.map(x => `<button type="button" class="filter-chip" data-ag-exemplo="${esc(x)}">${esc(x)}</button>`).join('')}</div>
        <button type="button" class="primary-button" data-ag-enviar ${agPensando ? 'disabled' : ''}>${icon(agPensando ? 'refresh' : 'sparkle')}<span>${agPensando ? 'Pensando…' : 'Enviar'}</span></button>
      </div>
    </div>
  </section>`;

  const fila = `<section class="workspace">
    <div class="workspace-head">
      <div><h3>Aguardando você</h3><p>${pend.length ? `${pend.length} ${pend.length === 1 ? 'item' : 'itens'} para aprovar` : 'Nenhuma ação pendente'}</p></div>
      <div class="workspace-actions">${pend.length > 1 ? `<button type="button" class="outline-button" data-ag-aprovar-todos>${icon('check')}<span>Aprovar tudo</span></button>` : ''}</div>
    </div>
    ${pend.length ? pend.slice().reverse().map(itemAgente).join('') : `<div class="empty">${icon('check')}<strong>Tudo em dia</strong>Quando um agente encontrar algo, a proposta aparece aqui antes de mexer no seu Planner.</div>`}
  </section>`;

  const cartoes = AGENTES.map(a => {
    const c = st.config[a.id];
    const aguardando = pend.filter(i => i.agente === a.id).length;
    return `<article class="ag-card ${c.ativo ? '' : 'pausado'}">
      <div class="ag-card-head"><span class="ag-ico">${icon(a.icon)}</span><div class="grow"><strong>${esc(a.nome)}</strong>${pill(c.ativo ? 'Ativo' : 'Pausado', c.ativo ? 'green' : 'plain')}</div>${ghost('ag-menu', a.id, `Opções de ${a.nome}`)}</div>
      <p>${esc(a.desc)}</p>
      <div class="ag-card-foot">
        <span>${esc(AG_MODOS.find(m => m[0] === c.modo)[1])}${aguardando ? ` · ${aguardando} aguardando` : ''}<br>${a.roda ? (c.ultima ? 'Última execução ' + esc(horaCurta(c.ultima)) : 'Ainda não executou') : 'Responde quando você pede'}</span>
        ${a.roda ? `<button type="button" class="outline-button" data-ag-rodar="${a.id}" ${c.ativo ? '' : 'disabled'}>${icon('play')}<span>Executar</span></button>` : ''}
      </div>
    </article>`;
  }).join('');
  const equipe = `<section class="workspace">
    <div class="workspace-head">
      <div><h3>Equipe</h3><p>Rodam ao abrir o Planner e a cada 15 minutos. Pause ou mude a autonomia pelo menu de cada um.</p></div>
      <div class="workspace-actions"><button type="button" class="outline-button" data-ag-rodar-todos>${icon('refresh')}<span>Executar todos</span></button></div>
    </div>
    <div class="ag-grid">${cartoes}</div>
  </section>`;

  const log = st.log.slice(0, 12);
  const atividade = `<section class="workspace">
    <div class="workspace-head"><div><h3>Atividade</h3><p>O que os agentes fizeram por último.</p></div></div>
    ${log.length ? `<div class="ag-log">${log.map(l => `<div class="ag-log-row"><time>${esc(horaCurta(l.quando))}</time><span><strong>${esc(agentePorId(l.agente)?.nome || l.agente)}</strong> ${esc(l.texto)}</span></div>`).join('')}</div>`
      : `<div class="empty">${icon('clock')}<strong>Sem atividade ainda</strong>Execute um agente para ver o histórico aqui.</div>`}
  </section>`;

  const foco = document.activeElement?.id === 'agInput';
  $('#content').innerHTML = `${metrics}<div class="ag-stack">${compositor}${fila}${equipe}${atividade}</div>`;
  if (foco) { const t = $('#agInput'); t?.focus(); try { t.setSelectionRange(t.value.length, t.value.length); } catch (e) { /* noop */ } }
}

function agMenu(anchor, id) {
  const a = agentePorId(id), c = agState().config[id];
  if (!a) return;
  openMenu(anchor, [
    { icon: c.ativo ? 'minus' : 'play', label: c.ativo ? 'Pausar agente' : 'Ativar agente', action: () => { c.ativo = !c.ativo; agLog(id, c.ativo ? 'foi ativado' : 'foi pausado'); render(); } },
    'sep',
    ...AG_MODOS.map(([modo, label]) => ({ icon: c.modo === modo ? 'check' : 'sparkle', label, action: () => {
      c.modo = modo; agLog(id, `passou para “${label}”`); render();
      toast(modo === 'auto' ? `${a.nome} agora aplica sozinho. Você vê tudo em Atividade.` : `${a.nome} volta a pedir aprovação.`);
    } }))
  ], a.nome);
}
