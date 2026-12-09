/* ============================================================
   Sena Planner — ponte com o Atlas
   O Atlas (ou outra IA sua) deixa pedidos na caixa de entrada do
   servidor (/api/atlas/acoes). O Planner aberto busca a cada 10 s,
   aplica com a mesma lógica dos botões e confirma o resultado.
   Assim só o app escreve os dados e nada se sobrescreve.
   ============================================================ */
let atlasBuscando = false;

/* tarefa por id exato ou, se não houver, a primeira aberta cujo título contém o texto */
function acharTarefa(alvo, { abertas = true } = {}) {
  const a = String(alvo || '').trim();
  if (!a) return null;
  const porId = state.tasks.find(t => t.id === a);
  if (porId) return porId;
  const n = normNome(a);
  const candidatas = state.tasks.filter(t => !abertas || t.status !== 'Concluída');
  return candidatas.find(t => normNome(t.title) === n) || candidatas.find(t => normNome(t.title).includes(n)) || null;
}
function abaPorNome(area, nome) {
  const abas = areaTabs(area);
  if (nome) { const n = normNome(nome); const achou = abas.find(t => normNome(t.name) === n) || abas.find(t => normNome(t.name).includes(n)); if (achou) return achou; }
  return abas.find(t => t.table && !t.finance) || abas[0];
}

/* aplica um pedido e devolve { ok, resumo } */
function aplicarPedidoAtlas(item) {
  const d = item.dados || {};
  const quem = item.origem ? cap(item.origem) : 'Atlas';
  if (item.tipo === 'tarefa') {
    /* área: a que o Atlas disse; senão, a área da aba com esse nome; senão Trabalho */
    const temAba = ar => !!d.aba && areaTabs(ar).some(t => normNome(t.name).includes(normNome(d.aba)));
    const area = /pessoal/i.test(d.area || '') ? 'pessoal' : /trabalho/i.test(d.area || '') ? 'trabalho' : (temAba('pessoal') && !temAba('trabalho') ? 'pessoal' : 'trabalho');
    const aba = abaPorNome(area, d.aba);
    const projeto = d.projeto ? projectsOfTab(aba.id).find(p => normNome(p.name) === normNome(d.projeto) || normNome(p.name).includes(normNome(d.projeto))) : null;
    const t = {
      id: uid(), area, tabId: aba.id, projectId: projeto?.id, title: textoLimpo(d.titulo, 160), description: String(d.descricao || '').slice(0, 1000),
      requester: quem, owners: ['Sena'], dependents: [], due: isValidISODate(d.prazo) ? d.prazo : '', time: /^([01]\d|2[0-3]):[0-5]\d$/.test(d.hora || '') ? d.hora : '',
      status: d.aguardando ? 'Aguardando' : 'Nova', priority: PRIORITIES.includes(d.prioridade) ? d.prioridade : 'Média', category: textoLimpo(d.categoria, 30) || quem,
      created: new Date().toISOString(), repeat: 'nao', history: [], nextStep: textoLimpo(d.proximoPasso, 200), waitingFor: textoLimpo(d.aguardando, 200),
      estimate: Math.max(0, Math.min(960, Math.round(Number(d.estimativaMin) || 0))), tip: '', subtasks: [], timeLog: []
    };
    state.tasks.push(t);
    return { ok: true, resumo: `Tarefa criada em ${area === 'pessoal' ? 'Pessoal' : 'Trabalho'} › ${aba.name}${projeto ? ' › ' + projeto.name : ''}`, tarefaId: t.id };
  }
  if (item.tipo === 'nota') {
    state.notes.push({ id: uid(), text: String(d.texto).slice(0, 4000), created: new Date().toISOString(), porAgente: true });
    return { ok: true, resumo: 'Nota salva em Notes' };
  }
  if (item.tipo === 'lancamento') {
    const valor = Math.abs(Number(String(d.valor).replace(',', '.')));
    state.transactions.push({ id: uid(), title: textoLimpo(d.titulo, 80), type: /entrada|receita/i.test(d.tipo || '') ? 'Entrada' : 'Saída',
      category: state.financeCategories.includes(d.categoria) ? d.categoria : 'Outros', amount: valor, date: isValidISODate(d.data) ? d.data : todayISO(), accountId: state.accounts[0]?.id || '' });
    return { ok: true, resumo: `Lançamento de ${money(valor)} registrado` };
  }
  if (item.tipo === 'concluir' || item.tipo === 'excluir' || item.tipo === 'iniciar' || item.tipo === 'agendar') {
    const t = acharTarefa(d.alvo, { abertas: item.tipo !== 'excluir' });
    if (!t) return { ok: false, resumo: `Não achei a tarefa “${d.alvo}”` };
    if (item.tipo === 'agendar') {
      if (d.prazo && isValidISODate(d.prazo)) { t.due = d.prazo; if (t.repeat && t.repeat !== 'nao') t.cycleDate = t.due; }
      if (/^([01]\d|2[0-3]):[0-5]\d$/.test(d.hora || '')) t.time = d.hora;
      if (!t.estimate && Number(d.estimativaMin) > 0) t.estimate = Math.min(960, Math.round(Number(d.estimativaMin)));
      return { ok: true, resumo: `Agendada: ${t.title} · ${dateLabel(t.due)}${t.time ? ' às ' + t.time : ''}`, tarefaId: t.id };
    }
    if (item.tipo === 'concluir') { toggleTask(t.id, true); return { ok: true, resumo: `Concluída: ${t.title}`, tarefaId: t.id }; }
    if (item.tipo === 'iniciar') { iniciarTimer(t.id); return { ok: true, resumo: `Cronômetro ligado: ${t.title}`, tarefaId: t.id }; }
    if (state.timer?.taskId === t.id) pararTimer(true);
    state.tasks = state.tasks.filter(x => x.id !== t.id);
    return { ok: true, resumo: `Excluída: ${t.title}` };
  }
  if (item.tipo === 'parar') {
    const t = tarefaDoTimer();
    if (!t) return { ok: true, resumo: 'Nenhum cronômetro estava ligado' };
    pararTimer(true);
    return { ok: true, resumo: `Cronômetro parado: ${t.title} (${duracao(tempoGasto(t)) || 'menos de 1 min'} no total)` };
  }
  if (item.tipo === 'captura') {
    /* o servidor já deixou o plano pronto: entra na hora, com histórico e desfazer */
    if (item.plano?.abas) {
      const plano = normalizarPlano(item.plano);
      const c = { id: uid(), quando: new Date().toISOString(), origem: 'atlas', entrada: String(d.texto).slice(0, 6000), resumo: plano.resumo, motor: item.motor || '', links: [], plano, status: 'previa', criados: null };
      state.capturas.push(c);
      aplicarCaptura(c, false);
      return { ok: true, resumo: c.criados ? resumoCriados(c.criados) : 'Plano aplicado' };
    }
    capturar(String(d.texto), 'atlas');
    return { ok: true, resumo: 'Captura enviada ao agente' };
  }
  return { ok: false, resumo: `Tipo desconhecido: ${item.tipo}` };
}

async function buscarPedidosAtlas() {
  if (atlasBuscando || typeof fetch !== 'function' || !/^https?:$/.test(location.protocol)) return;
  atlasBuscando = true;
  try {
    const r = await fetch('/api/atlas/inbox', { cache: 'no-store' });
    if (!r.ok) return;
    const { itens } = await r.json();
    if (!itens?.length) return;
    /* captura sem plano: o servidor já está pedindo à IA; espera até 90 s por ele
       para não pedir duas vezes. Passou disso, o próprio app pede. */
    const resultados = [];
    for (const item of itens) {
      if (item.tipo === 'captura' && !item.plano && (capPensando || Date.now() - Date.parse(item.criado) < 90000)) continue;
      let res;
      try { res = aplicarPedidoAtlas(item); } catch (e) { res = { ok: false, resumo: String(e.message || e).slice(0, 200) }; }
      resultados.push({ id: item.id, ...res });
      agLog('captura', `${item.origem || 'atlas'}: ${res.resumo}`);
    }
    if (!resultados.length) return;
    render();
    /* grava no servidor ANTES de confirmar: "aplicada" garante que o Atlas já enxerga a mudança */
    clearTimeout(saveTimer); clearTimeout(cloudSaveTimer);
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* navegador sem espaço: o servidor ainda recebe */ }
    await pushCloudState();
    markSaved();
    await fetch('/api/atlas/inbox/ack', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ resultados }) });
    const ok = resultados.filter(r => r.ok);
    toast(ok.length === 1 ? `Atlas: ${ok[0].resumo}.` : `Atlas fez ${ok.length} ${ok.length === 1 ? 'coisa' : 'coisas'} no Planner.`);
  } catch (e) { /* servidor fora do ar: tenta de novo no próximo ciclo */ }
  finally { atlasBuscando = false; }
}
/* 10 s com a aba à vista; em segundo plano o navegador espaça sozinho */
setInterval(buscarPedidosAtlas, 10000);
window.addEventListener('focus', buscarPedidosAtlas);
