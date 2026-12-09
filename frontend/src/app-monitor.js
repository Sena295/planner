/* ============================================================
   Sena Planner — Monitor de projetos
   Acompanha cada projeto sozinho: quanto falta (pelas estimativas),
   o ritmo real das últimas semanas, a previsão de término, o que está
   atrasado e qual é a próxima ação. A IA analisa sob demanda e devolve
   diagnóstico, dicas, estimativas corrigidas e tarefas que faltam.
   ============================================================ */
const ESTIMATIVA_PADRAO = 60;   /* tarefa sem estimativa conta como 1 hora */
const RITMO_PADRAO = 120;       /* sem histórico, supõe 2 horas por dia no projeto */
let analisando = new Set();     /* projetos com análise da IA em andamento */

/* a tarefa que precisa vir antes desta e ainda não foi concluída */
function dependenciaPendente(t) {
  if (!t.dependsOn || t.status === 'Concluída') return null;
  const antes = state.tasks.find(x => x.id === t.dependsOn);
  return antes && antes.status !== 'Concluída' ? antes : null;
}

function monitorProjeto(p) {
  const tarefas = tasksOfProject(p.id);
  const abertas = tarefas.filter(t => t.status !== 'Concluída');
  const est = t => Number(t.estimate) || ESTIMATIVA_PADRAO;
  const total = tarefas.reduce((n, t) => n + est(t), 0);
  const restante = abertas.reduce((n, t) => n + est(t), 0);
  /* ritmo real: minutos concluídos neste projeto nos últimos 14 dias */
  const corte = addDays(-14);
  const feitoRecente = tarefas.filter(t => t.status === 'Concluída' && (t.completedAt || '').slice(0, 10) >= corte).reduce((n, t) => n + est(t), 0);
  const ritmo = feitoRecente ? Math.max(30, feitoRecente / 14) : RITMO_PADRAO;
  const dias = restante ? Math.ceil(restante / ritmo) : 0;
  const previsao = abertas.length ? addDays(Math.max(0, dias - 1)) : '';
  const prazoFinal = abertas.map(t => t.due).filter(Boolean).sort().pop() || '';
  const atrasadas = abertas.filter(isOverdue);
  const proxima = abertas.filter(t => !dependenciaPendente(t))
    .sort((a, b) => (isOverdue(b) - isOverdue(a)) || (priorityRank[a.priority] - priorityRank[b.priority]) || (a.due || '9999').localeCompare(b.due || '9999'))[0] || null;
  return {
    total, restante, feitoRecente, ritmo: Math.round(ritmo), previsao, prazoFinal, atrasadas, proxima,
    emRisco: !!(previsao && prazoFinal && previsao > prazoFinal), semTarefas: !tarefas.length, terminado: tarefas.length > 0 && !abertas.length
  };
}

/* linha de acompanhamento no cartão do projeto */
function monitorHtml(p) {
  const m = monitorProjeto(p);
  if (m.semTarefas) return '';
  const linhas = [];
  if (m.terminado) linhas.push(`<div class="mon-linha ok">${icon('check')}Todas as tarefas concluídas${p.status !== 'Concluída' ? ' · pode marcar o projeto como concluído' : ''}</div>`);
  else {
    linhas.push(`<div class="mon-linha ${m.emRisco ? 'risco' : ''}" title="Ritmo: ${duracao(m.ritmo)} por dia${m.feitoRecente ? ' (últimos 14 dias)' : ' (estimado, ainda sem histórico)'}">${icon('clock')}${esc(duracao(m.restante))} restantes de ${esc(duracao(m.total))} · previsão ${esc(dateLabel(m.previsao))}${m.emRisco ? `, depois do prazo (${esc(dateLabel(m.prazoFinal))})` : ''}</div>`);
    if (m.atrasadas.length) linhas.push(`<div class="mon-linha risco">${icon('alert')}${plural(m.atrasadas.length, '1 tarefa atrasada', 'tarefas atrasadas')}</div>`);
    if (m.proxima) linhas.push(`<div class="mon-linha">${icon('right')}Próxima: <button type="button" class="link-inline" data-task="${m.proxima.id}">${esc(m.proxima.title)}</button></div>`);
  }
  if (p.diagnosis) linhas.push(`<div class="mon-diag">${icon('sparkle')}<span>${esc(p.diagnosis)}</span></div>`);
  const dicas = p.tips || [];
  if (dicas.length) {
    const todas = projetosAbertos.has(p.id + ':dicas');
    linhas.push(`<div class="mon-dicas"><strong>Dicas</strong><ul>${(todas ? dicas : dicas.slice(0, 1)).map(d => `<li>${esc(d)}</li>`).join('')}</ul>${dicas.length > 1 ? `<button type="button" class="text-link" data-project-dicas="${p.id}">${todas ? 'Menos dicas' : `Mais ${dicas.length - 1} ${dicas.length - 1 === 1 ? 'dica' : 'dicas'}`}</button>` : ''}</div>`);
  }
  if (p.risks && projetosAbertos.has(p.id + ':dicas')) linhas.push(`<div class="mon-linha">${icon('alert')}Risco: ${esc(p.risks)}</div>`);
  if (analisando.has(p.id)) linhas.push(`<div class="mon-linha">${icon('refresh')}A IA está analisando este projeto…</div>`);
  return `<div class="monitor">${linhas.join('')}</div>`;
}

/* ---------- Agente: roda ao abrir e a cada 15 min, como os outros ---------- */
function rodarMonitor() {
  const hoje = todayISO();
  let n = 0;
  state.projects.filter(p => p.status !== 'Concluída' && p.status !== 'Pausado').forEach(p => {
    const m = monitorProjeto(p);
    const aba = tabById(p.tabId)?.name || '';
    if (m.emRisco || m.atrasadas.length) {
      const linhas = [];
      if (m.emRisco) linhas.push(`No ritmo atual (${duracao(m.ritmo)} por dia) termina em ${fullDate(m.previsao)}, depois do prazo de ${fullDate(m.prazoFinal)}. Faltam ${duracao(m.restante)} de trabalho.`);
      if (m.atrasadas.length) linhas.push(`Em atraso: ${m.atrasadas.slice(0, 4).map(t => t.title).join('; ')}.`);
      if (m.proxima) linhas.push(`Comece por: ${m.proxima.title}.`);
      linhas.push('Dica: corte o que não é essencial, divida as tarefas grandes ou peça ao agente uma análise do projeto pelo menu do cartão.');
      if (propor('monitor', { chave: `monitor:${p.id}:${hoje}`, titulo: `${p.name}${aba ? ` (${aba})` : ''} pede atenção`, detalhe: linhas.join('\n'), atualizar: true, acao: { tipo: 'info', dados: {} } })) n++;
      avisarSistema(`monitor:${p.id}:${hoje}`, `${p.name} pede atenção`, linhas.slice(0, 2).join(' '));
    }
    if (m.terminado) {
      if (propor('monitor', { chave: `fim:${p.id}`, titulo: `${p.name}: todas as tarefas concluídas`, detalhe: 'Marque o projeto como concluído pelo menu do cartão, ou peça ao agente as próximas tarefas.', acao: { tipo: 'info', dados: {} } })) n++;
    }
  });
  return n;
}

/* ---------- Análise do projeto pela IA ---------- */
async function analisarProjetoIa(id) {
  const p = state.projects.find(x => x.id === id);
  if (!p || analisando.has(id)) return;
  analisando.add(id);
  render();
  toast(`Analisando ${p.name}…`);
  const tab = tabById(p.tabId);
  const area = areaTabs('pessoal').some(t => t.id === p.tabId) ? 'pessoal' : 'trabalho';
  const projeto = {
    nome: p.name, descricao: p.description, status: p.status, prioridade: p.priority, dicasAtuais: p.tips,
    tarefas: tasksOfProject(id).map(t => ({
      titulo: t.title, status: t.status, prioridade: t.priority, prazo: t.due, estimativaMin: t.estimate || null,
      concluidaEm: t.completedAt ? t.completedAt.slice(0, 10) : '', dependeDe: t.dependsOn ? state.tasks.find(x => x.id === t.dependsOn)?.title || '' : ''
    })),
    monitor: (() => { const m = monitorProjeto(p); return { restanteMin: m.restante, ritmoMinPorDia: m.ritmo, previsao: m.previsao, prazoFinal: m.prazoFinal }; })()
  };
  let r;
  try {
    const resp = await fetch('/api/projeto/analise', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ projeto, contexto: { hoje: todayISO(), aba: tab?.name, area } }) });
    r = await resp.json();
  } catch (e) { r = { ok: false, erro: 'Servidor do Planner fora do ar.' }; }
  analisando.delete(id);
  if (!r.ok) { render(); toast(r.semIa ? 'A análise precisa de IA conectada (veja Captura › Cérebro).' : `Não consegui analisar: ${String(r.erro || '').slice(0, 90)}`); return; }
  const a = r.analise || {};
  p.diagnosis = textoLimpo(a.diagnostico, 500);
  p.nextStep = textoLimpo(a.proximoPasso, 200);
  p.tips = (Array.isArray(a.dicas) ? a.dicas : []).map(d => textoLimpo(d, 300)).filter(Boolean).slice(0, 6);
  p.analyzedAt = new Date().toISOString();
  let ajustadas = 0;
  (Array.isArray(a.estimativas) ? a.estimativas : []).forEach(e => {
    const t = tasksOfProject(id).find(x => normNome(x.title) === normNome(e.titulo));
    const min = Math.round(Number(e.estimativaMin) || 0);
    if (t && min > 0 && min <= 960 && min !== t.estimate) { t.estimate = min; ajustadas++; }
  });
  const novas = (Array.isArray(a.novasTarefas) ? a.novasTarefas : []).slice(0, 5);
  agLog('monitor', `analisou ${p.name}${ajustadas ? `, ajustou ${plural(ajustadas, '1 estimativa', 'estimativas')}` : ''}`);
  if (novas.length && tab) {
    /* as tarefas novas entram como uma captura: aparecem no histórico e dá para desfazer */
    const plano = normalizarPlano({ resumo: `Monitor: ${novas.length} tarefas que faltavam em ${p.name}.`, abas: [{ area, nome: tab.name, icone: tab.icon, projetos: [{ nome: p.name, tarefas: novas }], tarefas: [], blocos: [] }] });
    const c = { id: uid(), quando: new Date().toISOString(), origem: 'agente', entrada: `Análise do projeto ${p.name}`, resumo: plano.resumo, motor: r.motor || '', links: [], plano, status: 'previa', criados: null };
    state.capturas.push(c);
    aplicarCaptura(c, false);
  } else render();
  toast(`Análise pronta: ${p.nextStep ? 'próximo passo: ' + p.nextStep.slice(0, 70) : 'veja as dicas no cartão.'}`);
}

/* ---------- IA nas tarefas: quebra em passos com tempo, dica e dependência ---------- */
function detalharTarefaIa(id) {
  const t = state.tasks.find(x => x.id === id);
  if (!t) return;
  const tab = tabById(t.tabId);
  const p = projectOf(t);
  capturar(`Detalhe a tarefa "${t.title}" da aba "${tab?.name || ''}" (área ${t.area})${p ? `, projeto "${p.name}"` : ''}. `
    + `Descrição atual: ${t.description || 'nenhuma'}. Prazo: ${t.due ? fullDate(t.due) : 'sem prazo'}. `
    + `Quebre em 3 a 6 passos menores e concretos, cada um com estimativa, dica e dependência, `
    + `${p ? `dentro do mesmo projeto "${p.name}"` : 'como tarefas soltas da mesma aba'}, terminando até o prazo dela. Não repita a tarefa original.`, 'agente');
}

/* ---------- Avisos do Windows: o Monitor continua ativo com a aba em segundo plano ---------- */
const avisosLigados = () => 'Notification' in window && Notification.permission === 'granted' && state.avisosSistema !== false;
function avisarSistema(chave, titulo, corpo) {
  if (!avisosLigados()) return false;
  state.avisados ||= {};
  if (state.avisados[chave]) return false;
  state.avisados[chave] = todayISO();
  try {
    const n = new Notification(titulo, { body: corpo, tag: chave, icon: '/sena-planner.svg' });
    n.onclick = () => { window.focus(); n.close(); };
  } catch (e) { return false; }
  save();
  return true;
}
async function alternarAvisos() {
  if (!('Notification' in window)) { toast('Este navegador não tem avisos do sistema.'); return; }
  if (avisosLigados()) { state.avisosSistema = false; render(); toast('Avisos do Windows desligados.'); return; }
  const permissao = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (permissao !== 'granted') { toast('O navegador bloqueou os avisos. Libere no cadeado da barra de endereço.'); return; }
  state.avisosSistema = true;
  render();
  avisarSistema(`teste:${Date.now()}`, 'Sena Planner', 'Avisos ligados: você recebe lembretes 15 min antes das tarefas e alertas do Monitor.');
}
/* lembrete 15 min antes de tarefa com horário; um aviso por tarefa e dia */
function lembretes() {
  if (!avisosLigados()) return 0;
  const agora = new Date();
  const hoje = todayISO();
  let n = 0;
  state.tasks.filter(t => t.status !== 'Concluída' && t.due === hoje && t.time).forEach(t => {
    const [h, m] = t.time.split(':').map(Number);
    const falta = (h * 60 + m) - (agora.getHours() * 60 + agora.getMinutes());
    if (falta >= 0 && falta <= 15 && avisarSistema(`lembrete:${t.id}:${hoje}`, `Em ${falta} min: ${t.title}`, `${t.time}${projectOf(t) ? ' · ' + projectOf(t).name : ''}${t.tip ? '\nDica: ' + t.tip : ''}`)) n++;
  });
  return n;
}
setInterval(lembretes, 60000);
