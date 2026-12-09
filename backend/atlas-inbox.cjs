/* Caixa de entrada para o Atlas (e qualquer outra IA sua) mandar ações ao Planner.

   Por que uma caixa e não escrever o arquivo de dados direto: o app aberto no navegador
   salva o estado inteiro de tempos em tempos, então qualquer escrita de fora seria
   apagada. Aqui o Atlas só deixa pedidos; quem aplica é o próprio app, com a mesma lógica
   dos botões. Se nenhum Planner estiver aberto, os pedidos esperam e entram assim que abrir.
   Pedidos de "captura" (texto livre) já têm o plano da IA preparado aqui no servidor,
   para entrar na hora em que o app pegar.

   Tipos aceitos em dados/inbox.json:
     tarefa      { titulo, descricao?, prazo?, hora?, area?, aba?, projeto?, prioridade?, categoria?, proximoPasso?, estimativaMin?, aguardando? }
     nota        { texto }
     lancamento  { titulo, valor, tipo? (Entrada|Saída), categoria?, data? }
     concluir    { alvo }   id da tarefa ou parte do título
     excluir     { alvo }
     iniciar     { alvo }   liga o cronômetro da tarefa
     agendar     { alvo, prazo?, hora? }   muda data/horário (usado pelo "planeja meu dia")
     parar       {}         para o cronômetro
     captura     { texto }  a IA monta abas, projetos e tarefas */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ARQUIVO = process.env.INBOX_FILE || path.join(__dirname, '..', 'dados', 'inbox.json');
const TIPOS = ['tarefa', 'nota', 'lancamento', 'concluir', 'excluir', 'iniciar', 'parar', 'agendar', 'captura'];
const MAX_ITENS = 500;
let ultimoCliente = 0;   /* última vez que um Planner aberto veio buscar pedidos */

function ler() {
  try { const d = JSON.parse(fs.readFileSync(ARQUIVO, 'utf8')); return Array.isArray(d.itens) ? d : { itens: [] }; }
  catch { return { itens: [] }; }
}
function gravar(d) {
  d.itens = d.itens.slice(-MAX_ITENS);
  fs.mkdirSync(path.dirname(ARQUIVO), { recursive: true });
  fs.writeFileSync(ARQUIVO + '.tmp', JSON.stringify(d, null, 2), 'utf8');
  fs.renameSync(ARQUIVO + '.tmp', ARQUIVO);
}
const limpar = (v, max) => String(v ?? '').trim().slice(0, max);

function validar(a) {
  if (!a || typeof a !== 'object') return 'pedido vazio';
  if (!TIPOS.includes(a.tipo)) return `tipo inválido (use: ${TIPOS.join(', ')})`;
  const d = a.dados && typeof a.dados === 'object' ? a.dados : a;
  if (a.tipo === 'tarefa' && !limpar(d.titulo, 200)) return 'tarefa precisa de titulo';
  if (a.tipo === 'nota' && !limpar(d.texto, 4000)) return 'nota precisa de texto';
  if (a.tipo === 'lancamento' && (!limpar(d.titulo, 120) || !(Math.abs(Number(String(d.valor).replace(',', '.'))) > 0))) return 'lancamento precisa de titulo e valor';
  if (['concluir', 'excluir', 'iniciar', 'agendar'].includes(a.tipo) && !limpar(d.alvo, 200)) return `${a.tipo} precisa de alvo (id ou parte do título)`;
  if (a.tipo === 'captura' && !limpar(d.texto, 20000)) return 'captura precisa de texto';
  return '';
}

/* Recebe um pedido ou uma lista. Devolve os ids e se algum Planner está aberto agora. */
function receber(corpo, origem = 'atlas') {
  const lista = Array.isArray(corpo?.acoes) ? corpo.acoes : Array.isArray(corpo) ? corpo : [corpo];
  const d = ler();
  const aceitos = [], recusados = [];
  lista.slice(0, 50).forEach((a, i) => {
    const erro = validar(a);
    if (erro) { recusados.push({ indice: i, erro }); return; }
    const dados = { ...(a.dados && typeof a.dados === 'object' ? a.dados : a) };
    delete dados.tipo;
    const item = { id: 'atl-' + crypto.randomBytes(5).toString('hex'), tipo: a.tipo, dados, origem: limpar(corpo?.origem || a.origem || origem, 40), criado: new Date().toISOString(), status: 'pendente' };
    d.itens.push(item);
    aceitos.push(item.id);
  });
  if (aceitos.length) gravar(d);
  return { ok: !recusados.length || !!aceitos.length, ids: aceitos, recusados, plannerAberto: clienteAtivo(), entra: clienteAtivo() ? 'em segundos' : 'assim que o Planner for aberto' };
}

const clienteAtivo = () => Date.now() - ultimoCliente < 150000;
function pendentes() {
  ultimoCliente = Date.now();
  return ler().itens.filter(i => i.status === 'pendente');
}
/* o app confirma o que aplicou: { resultados: [{ id, ok, resumo }] } */
function confirmar(resultados) {
  const d = ler();
  let n = 0;
  (Array.isArray(resultados) ? resultados : []).forEach(r => {
    const item = d.itens.find(i => i.id === r.id && i.status === 'pendente');
    if (!item) return;
    item.status = r.ok ? 'aplicada' : 'falhou';
    item.resultado = limpar(r.resumo || r.erro, 400);
    item.resolvido = new Date().toISOString();
    n++;
  });
  if (n) gravar(d);
  return { ok: true, confirmados: n };
}
function consultar(id) {
  const item = ler().itens.find(i => i.id === id);
  return item ? { ok: true, item } : { ok: false, erro: 'pedido não encontrado' };
}
/* guarda o plano da IA preparado no servidor para uma captura ainda pendente */
function anexarPlano(id, plano, motor) {
  const d = ler();
  const item = d.itens.find(i => i.id === id && i.status === 'pendente');
  if (!item) return;
  item.plano = plano; item.motor = motor;
  gravar(d);
}

/* ---------- Resumo para o Atlas responder "o que eu tenho hoje?" ---------- */
function resumo(estado) {
  const hoje = new Date(); hoje.setMinutes(hoje.getMinutes() - hoje.getTimezoneOffset());
  const hojeIso = hoje.toISOString().slice(0, 10);
  const s = estado && typeof estado === 'object' ? estado : {};
  const tarefas = Array.isArray(s.tasks) ? s.tasks : [];
  const abas = [...(s.tabs?.pessoal || []), ...(s.tabs?.trabalho || [])];
  const projetos = Array.isArray(s.projects) ? s.projects : [];
  const nomeAba = id => abas.find(t => t.id === id)?.name || '';
  const nomeProjeto = id => projetos.find(p => p.id === id)?.name || '';
  const abertas = tarefas.filter(t => t.status !== 'Concluída');
  const curta = t => ({ id: t.id, titulo: t.title, status: t.status, prioridade: t.priority, prazo: t.due || '', hora: t.time || '', area: t.area, aba: nomeAba(t.tabId), projeto: nomeProjeto(t.projectId), proximoPasso: t.nextStep || '', aguardando: t.waitingFor || '', estimativaMin: t.estimate || 0 });
  const ordem = { Alta: 0, 'Média': 1, Baixa: 2 };
  const deHoje = abertas.filter(t => t.due === hojeIso).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  const atrasadas = abertas.filter(t => t.due && t.due < hojeIso).sort((a, b) => a.due.localeCompare(b.due));
  const aguardando = abertas.filter(t => t.status === 'Aguardando');
  const proxima = [...atrasadas].sort((a, b) => (ordem[a.priority] ?? 9) - (ordem[b.priority] ?? 9))[0] || deHoje.find(t => !['Aguardando', 'Bloqueada'].includes(t.status)) || abertas.filter(t => t.priority === 'Alta')[0] || null;
  const timer = s.timer?.taskId ? tarefas.find(t => t.id === s.timer.taskId) : null;
  /* o que foi feito hoje: concluídas e minutos de cronômetro por projeto */
  const ehHoje = iso => { if (!iso) return false; const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10) === hojeIso; };
  const concluidasHoje = tarefas.filter(t => t.status === 'Concluída' && ehHoje(t.completedAt));
  const porProjeto = {};
  let minutosHoje = 0;
  tarefas.forEach(t => (t.timeLog || []).forEach(x => {
    if (!ehHoje(x.start)) return;
    const min = (new Date(x.end) - new Date(x.start)) / 60000;
    minutosHoje += min;
    const k = nomeProjeto(t.projectId) || nomeAba(t.tabId) || 'Sem projeto';
    porProjeto[k] = (porProjeto[k] || 0) + min;
  }));
  if (timer && ehHoje(s.timer.start)) {
    const min = (Date.now() - new Date(s.timer.start)) / 60000;
    minutosHoje += min;
    const k = nomeProjeto(timer.projectId) || nomeAba(timer.tabId) || 'Sem projeto';
    porProjeto[k] = (porProjeto[k] || 0) + min;
  }
  return {
    ok: true, hoje: hojeIso,
    totais: { tarefas: tarefas.length, abertas: abertas.length, hoje: deHoje.length, atrasadas: atrasadas.length, aguardando: aguardando.length, altaPrioridade: abertas.filter(t => t.priority === 'Alta').length, notas: (s.notes || []).length, projetos: projetos.length },
    proxima: proxima ? curta(proxima) : null,
    fazendoAgora: timer ? { ...curta(timer), desde: s.timer.start } : null,
    hojeLista: deHoje.slice(0, 15).map(curta),
    atrasadasLista: atrasadas.slice(0, 15).map(curta),
    aguardandoLista: aguardando.slice(0, 15).map(curta),
    projetos: projetos.filter(p => p.status !== 'Concluída').slice(0, 20).map(p => {
      const ts = tarefas.filter(t => t.projectId === p.id);
      return { id: p.id, nome: p.name, aba: nomeAba(p.tabId), status: p.status, prioridade: p.priority, tarefas: ts.length, concluidas: ts.filter(t => t.status === 'Concluída').length };
    }),
    feitoHoje: {
      concluidas: concluidasHoje.slice(0, 20).map(curta),
      minutos: Math.round(minutosHoje),
      porProjeto: Object.entries(porProjeto).sort((a, b) => b[1] - a[1]).map(([nome, min]) => ({ nome, minutos: Math.round(min) }))
    },
    notasRecentes: (s.notes || []).slice(-5).reverse().map(n => ({ id: n.id, texto: String(n.text || '').slice(0, 300), criado: n.created })),
    inbox: { pendentes: ler().itens.filter(i => i.status === 'pendente').length, plannerAberto: clienteAtivo() }
  };
}

module.exports = { receber, pendentes, confirmar, consultar, anexarPlano, resumo, clienteAtivo, TIPOS };
