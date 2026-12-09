/* ============================================================
   Sena Planner — produtividade
   Cronômetro por tarefa, barra de dias, linhas ricas (próximo passo,
   aguardando, pasta, subtarefas, tempo gasto), cor por projeto,
   "Planejar meu dia" com IA e a tela "Motores de IA".
   ============================================================ */

/* ---------- Cor por projeto (estável, a partir do id) ---------- */
const CORES_PROJETO = ['#4f7cff', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#06b6d4', '#ef4444', '#84cc16'];
function corProjeto(p) {
  if (!p) return '';
  if (p.color) return p.color;
  let h = 0;
  for (const ch of p.id) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return CORES_PROJETO[Math.abs(h) % CORES_PROJETO.length];
}

/* ---------- Cronômetro ---------- */
const minutosLog = t => (t.timeLog || []).reduce((n, x) => n + (new Date(x.end) - new Date(x.start)) / 60000, 0);
const tempoGasto = t => minutosLog(t) + (state.timer?.taskId === t.id ? (Date.now() - new Date(state.timer.start)) / 60000 : 0);
const relogio = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`; };
const tarefaDoTimer = () => state.timer ? state.tasks.find(t => t.id === state.timer.taskId) : null;

function iniciarTimer(id) {
  const t = state.tasks.find(x => x.id === id);
  if (!t) return;
  if (state.timer) pararTimer(true);
  state.timer = { taskId: id, start: new Date().toISOString() };
  if (['Nova', 'Pendente'].includes(t.status)) t.status = 'Em andamento';
  render();
  toast(`Cronômetro ligado: ${t.title}`);
}
function pararTimer(silencioso) {
  const t = tarefaDoTimer();
  const timer = state.timer;
  state.timer = null;
  if (t && timer) {
    const fim = new Date().toISOString();
    if (new Date(fim) - new Date(timer.start) >= 15000) (t.timeLog ||= []).push({ start: timer.start, end: fim });
  }
  if (!silencioso) { render(); if (t) toast(`Parado. Total em “${t.title}”: ${duracao(tempoGasto(t)) || 'menos de 1 min'}.`); }
}
const alternarTimer = id => state.timer?.taskId === id ? pararTimer() : iniciarTimer(id);
/* minutos trabalhados hoje, somando todas as tarefas */
function tempoHoje() {
  const hoje = todayISO();
  let min = 0;
  state.tasks.forEach(t => (t.timeLog || []).forEach(x => { if (x.start.slice(0, 10) === hoje) min += (new Date(x.end) - new Date(x.start)) / 60000; }));
  if (state.timer && state.timer.start.slice(0, 10) === hoje) min += (Date.now() - new Date(state.timer.start)) / 60000;
  return min;
}
function botaoTimer(t) {
  const ativo = state.timer?.taskId === t.id;
  if (t.status === 'Concluída' && !ativo) return '';
  return `<button type="button" class="timer-btn ${ativo ? 'on' : ''}" data-timer="${t.id}" title="${ativo ? 'Parar o cronômetro' : 'Começar agora (liga o cronômetro)'}" aria-label="${ativo ? 'Parar' : 'Começar'} ${esc(t.title)}">${icon(ativo ? 'stop' : 'play')}${ativo ? `<span data-timer-live="${t.id}">${relogio(tempoGasto(t) * 60000)}</span>` : ''}</button>`;
}
function renderTimerChip() {
  const el = $('#timerChip');
  if (!el) return;
  const t = tarefaDoTimer();
  el.classList.toggle('hidden', !t);
  if (!t) { el.innerHTML = ''; return; }
  el.innerHTML = `<i></i><button type="button" class="timer-chip-title" data-task="${t.id}" title="Abrir a tarefa">${esc(t.title)}</button><span data-timer-live="${t.id}">${relogio(tempoGasto(t) * 60000)}</span><button type="button" class="timer-chip-stop" data-timer="${t.id}" title="Parar" aria-label="Parar o cronômetro">${icon('stop')}</button>`;
}
setInterval(() => {
  if (!state.timer) return;
  const t = tarefaDoTimer();
  if (!t) return;
  $$(`[data-timer-live="${t.id}"]`).forEach(el => { el.textContent = relogio(tempoGasto(t) * 60000); });
}, 1000);

/* ---------- Barra de dias ---------- */
function diasDaBarra() {
  const dias = [{ chave: 'todos', rotulo: 'Todas' }, { chave: 'atrasadas', rotulo: 'Atrasadas' }, { chave: todayISO(), rotulo: 'Hoje' }, { chave: addDays(1), rotulo: 'Amanhã' }];
  for (let i = 2; i <= 6; i++) {
    const iso = addDays(i);
    dias.push({ chave: iso, rotulo: `${WEEK_SHORT[parseISO(iso).getDay()]} ${parseISO(iso).getDate()}` });
  }
  dias.push({ chave: 'semdata', rotulo: 'Sem data' });
  return dias;
}
function filtrarDia(tasks, dia) {
  if (!dia || dia === 'todos') return tasks;
  if (dia === 'atrasadas') return tasks.filter(isOverdue);
  if (dia === 'semdata') return tasks.filter(t => !t.due);
  return tasks.filter(t => t.due === dia);
}
function barraDias(tasks, v) {
  const abertas = tasks.filter(t => t.status !== 'Concluída');
  return `<div class="day-bar" role="tablist" aria-label="Dias">${diasDaBarra().map(d => {
    const n = d.chave === 'todos' ? tasks.length : filtrarDia(d.chave === 'atrasadas' ? abertas : tasks, d.chave).length;
    if (d.chave === 'atrasadas' && !n) return '';
    const ativo = (v.dia || 'todos') === d.chave;
    return `<button type="button" class="day-chip ${ativo ? 'active' : ''} ${d.chave === 'atrasadas' ? 'late' : ''} ${d.chave === todayISO() ? 'today' : ''}" data-day-filter="${d.chave}" role="tab" aria-selected="${ativo}">${esc(d.rotulo)}<span>${n}</span></button>`;
  }).join('')}</div>`;
}

/* ---------- Linha rica da tarefa ---------- */
function metaTarefa(t) {
  const partes = [];
  if (t.status === 'Aguardando' && t.waitingFor) partes.push(`<span class="meta-chip wait">${icon('clock')}Aguardando: ${esc(t.waitingFor)}</span>`);
  else if (t.waitingFor && t.status !== 'Concluída') partes.push(`<span class="meta-chip wait">${icon('clock')}${esc(t.waitingFor)}</span>`);
  if (t.nextStep && t.status !== 'Concluída') partes.push(`<span class="meta-chip next">${icon('right')}${esc(t.nextStep)}</span>`);
  if (t.location) partes.push(`<button type="button" class="meta-chip folder" data-abrir="${esc(t.location)}" title="${esc(t.location)}">${icon(/^https?:/i.test(t.location) ? 'external' : 'folderOpen')}${esc(nomeLocal(t.location))}</button>`);
  if (t.subtasks?.length) { const f = t.subtasks.filter(s => s.done).length; partes.push(`<span class="meta-chip">${icon('check')}${f}/${t.subtasks.length}</span>`); }
  const gasto = tempoGasto(t);
  if (gasto >= 1 || t.estimate) {
    const pct = t.estimate ? Math.min(100, Math.round(gasto / t.estimate * 100)) : 0;
    partes.push(`<span class="meta-chip time ${t.estimate && gasto > t.estimate ? 'over' : ''}" title="Tempo gasto${t.estimate ? ' de ' + duracao(t.estimate) + ' estimados' : ''}">${icon('clock')}${esc(duracao(gasto) || '0 min')}${t.estimate ? ` / ${esc(duracao(t.estimate))}<i style="--p:${pct}%"></i>` : ''}</span>`);
  }
  return partes.length ? `<div class="task-meta">${partes.join('')}</div>` : '';
}
const nomeLocal = loc => {
  if (/^https?:/i.test(loc)) { try { return new URL(loc).hostname.replace(/^www\./, ''); } catch { return 'link'; } }
  const partes = loc.split(/[\\/]/).filter(Boolean);
  return partes.slice(-1)[0] || loc;
};
async function abrirLocal(loc) {
  if (/^https?:\/\//i.test(loc)) { window.open(loc, '_blank', 'noopener'); return; }
  try {
    const r = await fetch('/api/abrir', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ caminho: loc }) });
    const d = await r.json();
    if (d.ok) { toast('Abrindo no Explorer…'); return; }
    throw new Error(d.erro);
  } catch (e) {
    navigator.clipboard?.writeText(loc);
    toast(`${String(e.message || 'Não deu para abrir daqui').slice(0, 90)} Caminho copiado.`);
  }
}

/* ---------- Painel do topo da janela da tarefa: tempo, subtarefas, histórico ---------- */
function painelTarefa(t) {
  if (!t.id) return '';
  const gasto = tempoGasto(t);
  const ativo = state.timer?.taskId === t.id;
  const pct = t.estimate ? Math.min(100, Math.round(gasto / t.estimate * 100)) : 0;
  const sessoes = (t.timeLog || []).slice(-5).reverse();
  const subs = t.subtasks || [];
  return `<div class="task-panel">
    <div class="tp-timer ${ativo ? 'on' : ''}">
      <div><span class="tp-label">Tempo nesta tarefa</span><strong data-timer-live="${t.id}">${relogio(gasto * 60000)}</strong>
        <small>${t.estimate ? `${pct}% dos ${esc(duracao(t.estimate))} estimados` : 'Sem estimativa. Coloque o tempo estimado abaixo.'}</small>
        ${t.estimate ? `<div class="tp-bar ${gasto > t.estimate ? 'over' : ''}"><i style="width:${pct}%"></i></div>` : ''}</div>
      <button type="button" class="${ativo ? 'outline-button' : 'primary-button'}" data-timer="${t.id}">${icon(ativo ? 'stop' : 'play')}<span>${ativo ? 'Parar' : 'Começar agora'}</span></button>
    </div>
    <div class="tp-status">${STATUSES.map(s => `<button type="button" class="status-pick ${statusClass[s]} ${t.status === s ? 'on' : ''}" data-status-pick="${s}">${esc(s)}</button>`).join('')}</div>
    <div class="tp-subs">
      <div class="tp-label">Subtarefas ${subs.length ? `· ${subs.filter(x => x.done).length} de ${subs.length}` : ''}</div>
      ${subs.map(x => `<label class="sub-item ${x.done ? 'done' : ''}"><input type="checkbox" data-sub-toggle="${x.id}" ${x.done ? 'checked' : ''}><span>${esc(x.text)}</span><button type="button" class="ghost-button" data-sub-del="${x.id}" title="Remover" aria-label="Remover subtarefa">${icon('close')}</button></label>`).join('')}
      <div class="sub-add"><input id="subNova" type="text" placeholder="Adicionar subtarefa e apertar Enter" aria-label="Nova subtarefa"><button type="button" class="outline-button" data-sub-add>${icon('plus')}</button></div>
    </div>
    ${sessoes.length ? `<details class="tp-log"><summary>Histórico de tempo (${(t.timeLog || []).length} ${(t.timeLog || []).length === 1 ? 'sessão' : 'sessões'})</summary>${sessoes.map(x => `<div><span>${esc(horaCurta(x.start))}</span><strong>${esc(duracao((new Date(x.end) - new Date(x.start)) / 60000) || '< 1 min')}</strong></div>`).join('')}</details>` : ''}
  </div>`;
}
/* reabre a janela da tarefa mantendo o que já foi digitado no formulário */
function atualizarPainelTarefa(id) {
  const t = state.tasks.find(x => x.id === id);
  const box = $('#dialogRoot .task-panel');
  if (!t || !box) return;
  box.outerHTML = painelTarefa(t);
}

/* ---------- Planejar meu dia com IA ---------- */
let planoDoDia = null;
async function planejarDiaIa() {
  const limite = addDays(3);
  const tarefas = state.tasks.filter(t => t.status !== 'Concluída' && (!t.due || t.due <= limite))
    .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999')).slice(0, 60)
    .map(t => ({ id: t.id, titulo: t.title, prazo: t.due, horaFixa: t.time, prioridade: t.priority, status: t.status, estimativaMin: t.estimate || null,
      jaGastoMin: Math.round(tempoGasto(t)), projeto: projectOf(t)?.name || '', aba: tabById(t.tabId)?.name || '', dependeDe: dependenciaPendente(t)?.title || '', aguardando: t.waitingFor || '' }));
  if (!tarefas.length) { toast('Nada aberto para hoje ou para os próximos dias.'); return; }
  const agora = new Date();
  openDialog(`<h2>${icon('sparkle')}Planejar meu dia</h2><p>A IA está montando a sua agenda com ${tarefas.length} tarefas abertas…</p><div class="cap-thinking"><span class="cap-orb"></span><div><strong>Organizando por prazo, prioridade, dependência e tempo estimado</strong><small>Leva de 10 a 40 segundos.</small></div></div>`);
  let r;
  try {
    const resp = await fetch('/api/planejar', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tarefas, contexto: { hoje: todayISO(), diaSemana: WEEK_LONG[agora.getDay()], agora: `${pad(agora.getHours())}:${pad(agora.getMinutes())}`, fimDoDia: state.fimDoDia || '19:00' } }) });
    r = await resp.json();
  } catch (e) { r = { ok: false, erro: 'Servidor do Planner fora do ar.' }; }
  if (!$('#dialogRoot').innerHTML) return;
  if (!r.ok) { closeDialog(); toast(r.semIa ? 'Planejar o dia precisa de IA: configure em Motores de IA.' : `Não consegui planejar: ${String(r.erro || '').slice(0, 90)}`); return; }
  const porId = Object.fromEntries(state.tasks.map(t => [t.id, t]));
  const agenda = (r.plano.agenda || []).filter(a => porId[a.id] && /^\d{2}:\d{2}$/.test(a.inicio || ''));
  planoDoDia = { agenda, depois: (r.plano.depois || []).filter(a => porId[a.id]), resumo: r.plano.resumo || '', dicas: r.plano.dicas || [], motor: r.motor };
  const fimMin = agenda.reduce((n, a) => { const [h, m] = (a.fim || a.inicio).split(':').map(Number); return Math.max(n, h * 60 + m); }, 0);
  openDialog(`<h2>${icon('sparkle')}Seu dia, ${esc(dateLabel(todayISO()))}</h2>
    <p>${esc(planoDoDia.resumo)} <span class="hint">· ${esc(r.motor || '')}</span></p>
    <div class="dia-agenda">${agenda.map(a => {
      const t = porId[a.id];
      return `<label class="dia-slot"><input type="checkbox" data-plano-item="${a.id}" checked><time>${esc(a.inicio)}${a.fim ? '–' + esc(a.fim) : ''}</time>
        <div><strong>${esc(t.title)}</strong><small>${esc(a.motivo || '')}${projectOf(t) ? ' · ' + esc(projectOf(t).name) : ''}</small></div>${pill(t.priority, priorityClass[t.priority] || 'plain')}</label>`;
    }).join('') || '<div class="empty">A IA não colocou nada para hoje.</div>'}</div>
    ${planoDoDia.depois.length ? `<details class="dia-depois"><summary>Fica para outro dia (${planoDoDia.depois.length})</summary>${planoDoDia.depois.map(a => `<div><strong>${esc(porId[a.id].title)}</strong><small>${esc(a.motivo || '')}</small></div>`).join('')}</details>` : ''}
    ${planoDoDia.dicas.length ? `<div class="mon-dicas"><strong>Dicas para hoje</strong><ul>${planoDoDia.dicas.map(d => `<li>${esc(d)}</li>`).join('')}</ul></div>` : ''}
    <div class="dialog-actions"><span class="hint grow">${agenda.length} blocos${fimMin ? ` · termina às ${pad(Math.floor(fimMin / 60))}:${pad(fimMin % 60)}` : ''}</span>
      <button type="button" class="outline-button" data-close>Fechar</button>
      <button type="button" class="primary-button" id="aplicarPlanoDia">${icon('check')}<span>Aplicar horários</span></button></div>`);
  $('#aplicarPlanoDia').onclick = () => {
    const marcados = new Set($$('[data-plano-item]:checked').map(c => c.dataset.planoItem));
    let n = 0;
    planoDoDia.agenda.filter(a => marcados.has(a.id)).forEach(a => {
      const t = porId[a.id];
      t.due = todayISO(); t.time = a.inicio;
      if (t.repeat && t.repeat !== 'nao') t.cycleDate = t.due;
      if (!t.estimate && a.fim) { const [h1, m1] = a.inicio.split(':').map(Number), [h2, m2] = a.fim.split(':').map(Number); const d = (h2 * 60 + m2) - (h1 * 60 + m1); if (d > 0) t.estimate = d; }
      n++;
    });
    agLog('monitor', `planejou o dia: ${n} ${n === 1 ? 'tarefa' : 'tarefas'} com horário`);
    closeDialog();
    if (state.area === 'pessoal' || state.area === 'trabalho') viewOf(currentTab().id).dia = todayISO();
    render();
    toast(`Agenda aplicada: ${n} ${n === 1 ? 'tarefa marcada' : 'tarefas marcadas'} para hoje.`);
  };
}

/* ---------- Tela "Motores de IA" ---------- */
async function motoresDialog() {
  openDialog(`<h2>${icon('bot')}Motores de IA</h2><p>Carregando…</p>`);
  let d;
  try { d = await (await fetch('/api/ia/config', { cache: 'no-store' })).json(); }
  catch (e) { closeDialog(); toast('Abra pelo servidor do Planner para configurar a IA.'); return; }
  const linha = i => {
    const editavel = i.id === 'api' || ['gemini', 'nvidia', 'openrouter'].includes(i.id);
    const estado = i.desligado ? pill('Desligado', 'plain') : i.pronto ? pill('Pronto', 'green') : pill(editavel ? 'Sem chave' : 'Indisponível', 'plain');
    return `<div class="motor ${i.pronto && !i.desligado ? 'ok' : ''}" data-motor="${i.id}">
      <div class="motor-head">
        <label class="motor-pref" title="Usar primeiro"><input type="radio" name="motorPreferido" value="${i.id}" ${d.preferido === i.id ? 'checked' : ''}><span>Preferido</span></label>
        <div class="grow"><strong>${esc(i.nome)}</strong><small>${esc(i.tipo)}${i.detalhe ? ' · ' + esc(i.detalhe) : ''}</small></div>
        ${estado}
      </div>
      ${editavel ? `<div class="motor-campos">
        <input type="password" autocomplete="off" data-motor-chave="${i.id}" placeholder="${i.chave ? `Chave configurada (${i.chave})${i.doEnv ? ' no .env' : ''}. Cole outra para trocar` : 'Cole a chave aqui'}" aria-label="Chave de ${esc(i.nome)}">
        <input type="text" list="modelos-${i.id}" data-motor-modelo="${i.id}" value="${esc(i.modelo || '')}" placeholder="Modelo" aria-label="Modelo de ${esc(i.nome)}"><datalist id="modelos-${i.id}"></datalist>
      </div>
      <div class="motor-acoes"><span class="hint">Chave em <strong>${esc(i.chaveEm || '')}</strong></span>
        ${i.id !== 'api' ? `<button type="button" class="text-link" data-motor-listar="${i.id}">Listar modelos</button>` : ''}
        ${i.daTela ? `<button type="button" class="text-link danger-link" data-motor-remover="${i.id}">Remover chave</button>` : ''}
        <button type="button" class="text-link" data-motor-testar="${i.id}">Testar</button></div>`
      : `<div class="motor-acoes"><span class="grow"></span><button type="button" class="text-link" data-motor-testar="${i.id}">Testar</button></div>`}
      <label class="checkbox-row motor-off"><input type="checkbox" data-motor-desligar="${i.id}" ${i.desligado ? 'checked' : ''}><span>Não usar este motor</span></label>
      <div class="motor-teste" data-motor-resultado="${i.id}"></div>
    </div>`;
  };
  openDialog(`<h2>${icon('bot')}Motores de IA</h2>
    <p>O Planner tenta na ordem abaixo e usa o primeiro que responder. O preferido vai na frente. As chaves ficam só neste servidor, em <code>dados/ia-config.json</code>, e nunca voltam para o navegador. Os online (Gemini, NVIDIA, OpenRouter) funcionam em qualquer computador.</p>
    <div class="motores">${d.itens.map(linha).join('')}</div>
    <label class="checkbox-row"><input type="radio" name="motorPreferido" value="" ${!d.preferido ? 'checked' : ''}><span>Sem preferido: usar a ordem padrão</span></label>
    <div class="dialog-actions"><span class="hint grow">Em uso agora: ${esc((d.ordem || []).join(' → ') || 'nenhum (modo local)')}</span>
      <button type="button" class="outline-button" data-close>Fechar</button>
      <button type="button" class="primary-button" id="salvarMotores">${icon('check')}<span>Salvar</span></button></div>`);
  $('#salvarMotores').onclick = async () => {
    const chaves = {}, modelos = {};
    $$('[data-motor-chave]').forEach(i => { if (i.value.trim()) chaves[i.dataset.motorChave] = i.value.trim(); });
    $$('[data-motor-modelo]').forEach(i => { modelos[i.dataset.motorModelo] = i.value.trim(); });
    const preferido = $('input[name=motorPreferido]:checked')?.value || '';
    const desligados = $$('[data-motor-desligar]:checked').map(c => c.dataset.motorDesligar);
    const r = await fetch('/api/ia/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chaves, modelos, preferido, desligados }) }).then(x => x.json()).catch(() => ({ ok: false }));
    if (!r.ok) { toast('Não consegui salvar.'); return; }
    capMotor = null; agIa = null;
    toast(`Motores salvos. Em uso: ${(r.ordem || []).join(' → ') || 'modo local'}.`);
    motoresDialog();
  };
}
async function testarMotorUi(id) {
  const box = $(`[data-motor-resultado="${id}"]`);
  if (box) box.innerHTML = `<span class="hint">Testando…</span>`;
  /* a chave colada (e o modelo) entram antes do teste: sem isso ele testava só o que já estava salvo */
  const campo = $(`[data-motor-chave="${id}"]`), modelo = $(`[data-motor-modelo="${id}"]`);
  if (campo?.value.trim() || modelo?.value.trim()) {
    const corpo = { chaves: campo?.value.trim() ? { [id]: campo.value.trim() } : {}, modelos: modelo ? { [id]: modelo.value.trim() } : {} };
    const salvo = await fetch('/api/ia/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }).then(x => x.json()).catch(() => ({ ok: false }));
    if (!salvo.ok) { if (box) box.innerHTML = `<span class="teste-erro">${icon('alert')}Não consegui salvar a chave no servidor.</span>`; return; }
    if (campo?.value.trim()) { campo.value = ''; campo.placeholder = 'Chave salva. Cole outra para trocar'; }
    capMotor = null; agIa = null;
  }
  const r = await fetch('/api/ia/testar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) }).then(x => x.json()).catch(() => ({ ok: false, erro: 'Sem resposta do servidor.' }));
  if (box) box.innerHTML = r.ok ? `<span class="teste-ok">${icon('check')}Funcionando · ${(r.ms / 1000).toFixed(1)} s · ${esc(r.motor)}</span>` : `<span class="teste-erro">${icon('alert')}${esc(String(r.erro || 'Falhou').slice(0, 220))}</span>`;
}
async function listarModelosUi(id) {
  const box = $(`[data-motor-resultado="${id}"]`);
  if (box) box.innerHTML = `<span class="hint">Buscando modelos…</span>`;
  const r = await fetch(`/api/ia/modelos?id=${encodeURIComponent(id)}`).then(x => x.json()).catch(() => ({ ok: false }));
  if (!r.ok) { if (box) box.innerHTML = `<span class="teste-erro">${icon('alert')}${esc(r.erro || 'Falhou')}</span>`; return; }
  const dl = $(`#modelos-${id}`);
  if (dl) dl.innerHTML = r.modelos.map(m => `<option value="${esc(m)}">`).join('');
  if (box) box.innerHTML = `<span class="teste-ok">${icon('check')}${r.modelos.length} modelos. Clique no campo Modelo para escolher${id === 'nvidia' ? ' (procure “nemotron”)' : ''}.</span>`;
}

/* ---------- Tela "Hoje": bater o olho e começar ---------- */
const ondeEsta = t => `${t.area === 'trabalho' ? 'Trabalho' : 'Pessoal'} › ${tabById(t.tabId)?.name || ''}`;
function linhaHoje(t, { hora = true } = {}) {
  const p = projectOf(t);
  return `<div class="hoje-linha st-${statusClass[t.status] || 'plain'} ${t.status === 'Concluída' ? 'is-done' : ''} ${state.timer?.taskId === t.id ? 'timing' : ''}" data-task="${t.id}" tabindex="0">
    ${hora ? `<time>${esc(t.time || '—')}</time>` : ''}
    <input type="checkbox" class="task-check" data-toggle-task="${t.id}" ${t.status === 'Concluída' ? 'checked' : ''} aria-label="Concluir ${esc(t.title)}">
    <div class="grow"><strong>${esc(t.title)}</strong>
      <small>${esc(ondeEsta(t))}${p ? ` · <span class="project-chip" style="--proj:${corProjeto(p)}"><i></i>${esc(p.name)}</span>` : ''}${t.due && t.due !== todayISO() ? ` · ${esc(dateLabel(t.due))}` : ''}</small>
      ${metaTarefa(t)}</div>
    ${pill(t.status, statusClass[t.status] || 'plain')}${botaoTimer(t)}
  </div>`;
}
function proximaTarefa() {
  const hoje = todayISO();
  const abertas = state.tasks.filter(t => !['Concluída', 'Aguardando', 'Bloqueada'].includes(t.status) && !dependenciaPendente(t));
  const agora = `${pad(new Date().getHours())}:${pad(new Date().getMinutes())}`;
  return abertas.filter(isOverdue).sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority])[0]
    || abertas.filter(t => t.due === hoje).sort((a, b) => ((a.time || '99') < agora) - ((b.time || '99') < agora) || (a.time || '99').localeCompare(b.time || '99') || priorityRank[a.priority] - priorityRank[b.priority])[0]
    || abertas.filter(t => t.priority === 'Alta').sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'))[0]
    || null;
}
function renderHoje() {
  if (state.area !== 'hoje') return;
  const hoje = todayISO();
  const doDia = tarefasAbertas(state.tasks.filter(t => t.due === hoje)).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  const atrasadas = state.tasks.filter(isOverdue).sort((a, b) => a.due.localeCompare(b.due));
  const aguardando = state.tasks.filter(t => t.status === 'Aguardando' || (t.waitingFor && t.status !== 'Concluída' && t.status !== 'Em andamento'));
  const feitasHoje = state.tasks.filter(t => doneToday(t)).length;
  const emCurso = tarefaDoTimer();
  const prox = emCurso || proximaTarefa();
  const minutos = tempoHoje();
  /* tempo de hoje por projeto */
  const porProjeto = {};
  state.tasks.forEach(t => (t.timeLog || []).forEach(x => {
    if (x.start.slice(0, 10) !== hoje) return;
    const k = projectOf(t)?.name || tabById(t.tabId)?.name || 'Sem projeto';
    porProjeto[k] = (porProjeto[k] || 0) + (new Date(x.end) - new Date(x.start)) / 60000;
  }));
  if (emCurso && state.timer.start.slice(0, 10) === hoje) { const k = projectOf(emCurso)?.name || tabById(emCurso.tabId)?.name || 'Sem projeto'; porProjeto[k] = (porProjeto[k] || 0) + (Date.now() - new Date(state.timer.start)) / 60000; }
  const ranking = Object.entries(porProjeto).sort((a, b) => b[1] - a[1]);
  const maxMin = ranking[0]?.[1] || 1;

  const metrics = `<div class="overview">
    <div class="metric"><div class="metric-label">Para hoje</div><div class="metric-value">${doDia.filter(t => t.status !== 'Concluída').length}</div><div class="metric-foot">${feitasHoje ? `<strong>${feitasHoje} ${feitasHoje === 1 ? 'concluída' : 'concluídas'}</strong>` : 'Nenhuma concluída ainda'}</div></div>
    <div class="metric"><div class="metric-label">Atrasadas</div><div class="metric-value ${atrasadas.length ? 'txt-red' : ''}">${atrasadas.length}</div><div class="metric-foot">${atrasadas.length ? 'Resolva ou reagende' : 'Tudo em dia'}</div></div>
    <div class="metric"><div class="metric-label">Aguardando outros</div><div class="metric-value">${aguardando.length}</div><div class="metric-foot">Cobrar quando fizer sentido</div></div>
    <div class="metric"><div class="metric-label">Tempo trabalhado hoje</div><div class="metric-value">${esc(duracao(minutos) || '0 min')}</div><div class="metric-foot">Pelo cronômetro</div></div>
  </div>`;

  const agora = prox ? `<section class="workspace hoje-agora ${emCurso ? 'on' : ''}">
      <div class="tp-label">${emCurso ? 'Fazendo agora' : 'Comece por esta'}</div>
      <div class="agora-corpo" data-task="${prox.id}">
        <div class="grow"><h3>${esc(prox.title)}</h3>
          <p>${esc(prox.description || '')}</p>
          ${prox.nextStep ? `<div class="agora-passo">${icon('right')}<span><strong>Próximo passo:</strong> ${esc(prox.nextStep)}</span></div>` : ''}
          <small>${esc(ondeEsta(prox))}${prox.due ? ` · ${esc(isOverdue(prox) ? 'atrasada desde ' + dateLabel(prox.due) : prox.due === hoje ? 'hoje' + (prox.time ? ' às ' + prox.time : '') : dateLabel(prox.due))}` : ''}${prox.estimate ? ` · ${esc(duracao(prox.estimate))} estimados` : ''}</small>
          ${metaTarefa(prox)}</div>
        <div class="agora-acao">${emCurso ? `<strong class="agora-relogio" data-timer-live="${prox.id}">${relogio(tempoGasto(prox) * 60000)}</strong>` : ''}
          <button type="button" class="${emCurso ? 'outline-button' : 'primary-button'}" data-timer="${prox.id}">${icon(emCurso ? 'stop' : 'play')}<span>${emCurso ? 'Parar' : 'Começar agora'}</span></button>
          <button type="button" class="text-link" data-toggle-task="${prox.id}">${icon('check')}<span>Concluir</span></button></div>
      </div>
    </section>` : `<section class="workspace hoje-agora"><div class="empty">${icon('check')}<strong>Nada urgente agora</strong>Use a Captura para jogar o que está na cabeça, ou planeje o dia.</div></section>`;

  const agenda = `<section class="workspace">
    <div class="workspace-head"><div><h3>Agenda de hoje</h3><p>${esc(fullDate(hoje))} · ${plural(doDia.length, '1 tarefa', 'tarefas')}</p></div>
      <div class="workspace-actions"><button type="button" class="outline-button" id="planDayButton">${icon('sparkle')}<span>Planejar meu dia</span></button><button type="button" class="outline-button" id="newTaskHoje">${icon('plus')}<span>Tarefa para hoje</span></button></div></div>
    <div class="hoje-lista">${doDia.length ? doDia.map(t => linhaHoje(t)).join('') : `<div class="empty">${icon('calendar')}<strong>Nada marcado para hoje</strong>Clique em Planejar meu dia e a IA monta a agenda com o que está aberto.</div>`}</div>
  </section>`;

  const blocoLista = (titulo, sub, lista, vazio) => `<section class="workspace">
    <div class="workspace-head"><div><h3>${titulo}</h3><p>${sub}</p></div></div>
    <div class="hoje-lista">${lista.length ? lista.slice(0, 12).map(t => linhaHoje(t, { hora: false })).join('') : `<div class="empty hoje-vazio">${vazio}</div>`}</div>
  </section>`;

  const tempo = `<section class="workspace">
    <div class="workspace-head"><div><h3>Tempo de hoje</h3><p>${esc(duracao(minutos) || '0 min')} no total, por projeto</p></div></div>
    ${ranking.length ? `<div class="finance-bars hoje-tempo">${ranking.map(([nome, min]) => `<div class="finance-bar-row"><div><span>${esc(nome)}</span><strong>${esc(duracao(min) || '< 1 min')}</strong></div><div class="finance-bar-track"><i style="width:${Math.max(4, Math.round(min / maxMin * 100))}%;background:var(--accent)"></i></div></div>`).join('')}</div>`
      : `<div class="empty hoje-vazio">Ligue o ▶ de uma tarefa e o tempo aparece aqui.</div>`}
  </section>`;

  if (!capMotor) consultarMotor().then(() => { if (state.area === 'hoje') renderHoje(); });
  $('#content').innerHTML = `${metrics}${primeirosPassos()}<div class="hoje-grid">${agora}${agenda}
    <div class="hoje-col">${blocoLista('Atrasadas', atrasadas.length ? 'Resolva, reagende ou peça ajuda à IA no menu da tarefa' : 'Nada atrasado', atrasadas, 'Nenhuma tarefa atrasada.')}
    ${blocoLista('Aguardando alguém', 'Tarefas paradas esperando resposta', aguardando, 'Ninguém para cobrar agora.')}</div>
    ${tempo}</div>`;
}
function atualizarBadgeHoje() {
  const n = state.tasks.filter(t => t.status !== 'Concluída' && (t.due === todayISO() || isOverdue(t))).length;
  $$('[data-hoje-badge]').forEach(el => { el.textContent = n; el.classList.toggle('hidden', !n); });
}

/* ---------- Diagnóstico: testa microfone, voz, IA e avisos em um lugar só ---------- */
async function diagnosticoDialog() {
  openDialog(`<h2>${icon('target')}Diagnóstico</h2><p>Confere em segundos se tudo está ligado neste computador.</p>
    <div class="diag">
      <section class="diag-item" id="diagMic"><div class="diag-head"><strong>Microfone e voz</strong><span class="hint">Grave 5 segundos falando do seu jeito, rápido mesmo.</span></div>
        <div class="diag-corpo"><button type="button" class="primary-button" data-diag-gravar>${icon('mic')}<span>Gravar 5 segundos</span></button><div class="diag-nivel"><i></i></div></div>
        <div class="diag-resultado" id="diagMicRes"></div></section>
      <section class="diag-item"><div class="diag-head"><strong>Inteligência artificial</strong><span class="hint" id="diagIaResumo">Verificando…</span></div>
        <div class="diag-resultado" id="diagIaRes"></div>
        <button type="button" class="text-link" data-open-motores>${icon('right')}<span>Abrir Motores de IA (colocar chave, escolher o preferido)</span></button></section>
      <section class="diag-item"><div class="diag-head"><strong>Avisos do Windows</strong><span class="hint" id="diagAvisos"></span></div>
        <button type="button" class="text-link" data-diag-avisos>${icon('bell')}<span>${avisosLigados() ? 'Ligados. Mandar um aviso de teste' : 'Ligar os avisos'}</span></button></section>
    </div>
    <div class="dialog-actions"><button type="button" class="primary-button" data-close>Fechar</button></div>`);
  $('#diagAvisos').textContent = !('Notification' in window) ? 'Este navegador não tem avisos.' : avisosLigados() ? 'Ligados: lembretes 15 min antes e alertas do Monitor.' : 'Desligados.';
  try {
    const st = await (await fetch('/api/ia/status', { cache: 'no-store' })).json();
    $('#diagIaResumo').textContent = st.ia ? `Em uso: ${(st.motores || []).map(m => m.nome).join(' → ')}` : 'Nenhum motor ligado: a Captura usa o modo local.';
    $('#diagIaRes').innerHTML = `<div class="diag-linha ${st.ia ? 'ok' : 'erro'}">${icon(st.ia ? 'check' : 'alert')}<span>IA ${st.ia ? 'conectada' : 'desligada'}</span></div>
      <div class="diag-linha ${st.voz?.whisper ? 'ok' : 'erro'}">${icon(st.voz?.whisper ? 'check' : 'alert')}<span>Voz de alta precisão: ${st.voz?.whisper ? esc(st.voz.modelo) : 'só o ditado do navegador'}</span></div>
      <div class="diag-linha ${Reconhecimento ? 'ok' : 'erro'}">${icon(Reconhecimento ? 'check' : 'alert')}<span>Ditado ao vivo do navegador: ${Reconhecimento ? 'disponível' : 'use Chrome ou Edge'}</span></div>`;
    capMotor = st;
  } catch (e) { $('#diagIaResumo').textContent = 'Servidor do Planner fora do ar.'; }
}
async function diagnosticoGravar() {
  const res = $('#diagMicRes'), botao = $('[data-diag-gravar]');
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { res.innerHTML = `<div class="diag-linha erro">${icon('alert')}<span>Este navegador não grava áudio. Use Chrome ou Edge.</span></div>`; return; }
  let stream;
  const ctx = new (window.AudioContext || window.webkitAudioContext)();   /* dentro do clique: não fica suspenso */
  ctx.resume?.().catch(() => { });
  try { stream = await abrirMicrofone(); }
  catch (e) { ctx.close().catch(() => { }); res.innerHTML = `<div class="diag-linha erro">${icon('alert')}<span>O microfone foi bloqueado ou não existe. Libere no cadeado da barra de endereço e tente de novo.</span></div>`; return; }
  botao.disabled = true;
  const mics = await listarMics();
  const micId = idDoStream(stream, mics);
  const micNome = stream.getAudioTracks?.()[0]?.label || 'Microfone padrão';
  const an = ctx.createAnalyser(); an.fftSize = 1024; ctx.createMediaStreamSource(stream).connect(an);
  const buf = new Float32Array(an.fftSize);
  let pico = 0;
  const medidor = setInterval(() => { an.getFloatTimeDomainData(buf); const rms = Math.sqrt(buf.reduce((n, v) => n + v * v, 0) / buf.length); pico = Math.max(pico, rms); const b = $('.diag-nivel i'); if (b) b.style.width = Math.min(100, rms * 1400) + '%'; }, 80);
  const tipo = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported?.(t)) || '';
  const rec = new MediaRecorder(stream, tipo ? { mimeType: tipo } : undefined);
  const partes = [];
  rec.ondataavailable = e => { if (e.data.size) partes.push(e.data); };
  const fim = new Promise(r => { rec.onstop = r; });
  rec.start();
  for (let s = 5; s > 0; s--) { botao.innerHTML = `${icon('stop')}<span>Gravando… ${s}</span>`; await new Promise(r => setTimeout(r, 1000)); }
  rec.stop(); await fim;
  clearInterval(medidor); stream.getTracks().forEach(t => t.stop()); ctx.close().catch(() => { });
  botao.innerHTML = `${icon('refresh')}<span>Transcrevendo…</span>`;
  const blob = new Blob(partes, { type: (rec.mimeType || tipo || 'audio/webm').split(';')[0] });
  if (pico >= 0.01 && micId) guardarMic(micId);
  const outros = mics.length > 1 ? `<label class="diag-mic"><span>Testar com outro microfone:</span><select data-diag-mic>${mics.map(m => `<option value="${esc(m.deviceId)}" ${m.deviceId === micId ? 'selected' : ''}>${esc(m.label || 'Microfone')}</option>`).join('')}</select></label>` : '';
  const volume = pico < 0.01 ? `<div class="diag-linha erro">${icon('alert')}<span>Quase nenhum som chegou do <strong>${esc(micNome)}</strong>. Escolha outro abaixo e grave de novo.</span></div>${outros}`
    : `<div class="diag-linha ok">${icon('check')}<span>${esc(micNome)} captando (volume ${Math.min(100, Math.round(pico * 300))}%)</span></div>${outros}`;
  let r;
  try {
    const inicio = Date.now();
    r = await (await fetch(`/api/voz/trecho?dica=${encodeURIComponent(dicaVoz())}`, { method: 'POST', headers: { 'Content-Type': blob.type }, body: blob })).json();
    r.ms = Date.now() - inicio;
  } catch (e) { r = { ok: false, erro: 'Servidor do Planner fora do ar.' }; }
  res.innerHTML = volume + (r.ok
    ? `<div class="diag-linha ok">${icon('check')}<span>${esc(r.motor || 'Whisper')} entendeu em ${(r.ms / 1000).toFixed(1)} s:</span></div><blockquote class="cap-entrada">${esc(r.texto || '(silêncio)')}</blockquote>`
    : `<div class="diag-linha erro">${icon('alert')}<span>${esc(r.erro || 'A transcrição falhou')}. O ditado do navegador continua funcionando.</span></div>`);
  if (r.ok && r.texto) { state.setup = { ...(state.setup || {}), mic: new Date().toISOString() }; save(); }
  botao.disabled = false;
  botao.innerHTML = `${icon('mic')}<span>Gravar de novo</span>`;
}

/* ---------- Exemplos que vêm com o Planner: reconhecidos pelo conteúdo da semente ---------- */
function exemplosRestantes() {
  const s = makeSeed();
  const tarefas = new Set(s.tasks.map(t => t.tabId + '|' + t.title));
  const notas = new Set(s.notes.map(n => n.text));
  const lancamentos = new Set(s.transactions.map(x => `${x.title}|${x.type}|${x.amount}|${x.category}`));
  const blocos = new Set(Object.entries(s.blocks).flatMap(([aba, lista]) => lista.map(b => `${aba}|${b.title}|${b.value}`)));
  return {
    tasks: state.tasks.filter(t => tarefas.has(t.tabId + '|' + t.title)),
    notes: state.notes.filter(n => notas.has(n.text)),
    transactions: state.transactions.filter(x => lancamentos.has(`${x.title}|${x.type}|${x.amount}|${x.category}`)),
    blocks: Object.entries(state.blocks).flatMap(([aba, lista]) => (lista || []).filter(b => blocos.has(`${aba}|${b.title}|${b.value}`)))
  };
}
function totalExemplos(ex) { return ex.tasks.length + ex.notes.length + ex.transactions.length + ex.blocks.length; }
function removerExemplos() {
  const ex = exemplosRestantes();
  const total = totalExemplos(ex);
  if (!total) return;
  const lista = [
    ex.tasks.length && `${ex.tasks.length} ${ex.tasks.length === 1 ? 'tarefa' : 'tarefas'} (${ex.tasks.map(t => esc(t.title)).join(', ')})`,
    ex.notes.length && `${ex.notes.length} ${ex.notes.length === 1 ? 'nota' : 'notas'}`,
    ex.transactions.length && `${ex.transactions.length} ${ex.transactions.length === 1 ? 'lançamento' : 'lançamentos'} (${ex.transactions.map(x => esc(x.title)).join(', ')})`,
    ex.blocks.length && `${ex.blocks.length} ${ex.blocks.length === 1 ? 'bloco' : 'blocos'} de Links e Textos`
  ].filter(Boolean);
  confirmDialog({
    title: 'Apagar os exemplos', confirmLabel: `Apagar ${total} ${total === 1 ? 'exemplo' : 'exemplos'}`,
    message: `Sai só o que veio de exemplo com o Planner: ${lista.join('; ')}. O que você criou fica, e as abas continuam (dá para renomear ou excluir depois).`,
    onConfirm: () => {
      const fora = new Set([...ex.tasks, ...ex.notes, ...ex.transactions, ...ex.blocks]);
      state.tasks = state.tasks.filter(t => !fora.has(t));
      state.notes = state.notes.filter(n => !fora.has(n));
      state.transactions = state.transactions.filter(x => !fora.has(x));
      Object.keys(state.blocks).forEach(aba => { state.blocks[aba] = (state.blocks[aba] || []).filter(b => !fora.has(b)); });
      state.setup = { ...(state.setup || {}), exemplos: new Date().toISOString() };
      render();
      toast(`${total} ${total === 1 ? 'exemplo apagado' : 'exemplos apagados'}. O Planner agora é só seu.`);
    }
  });
}

/* ---------- Primeiros passos (some quando tudo estiver feito ou for dispensado) ---------- */
function primeirosPassos() {
  const s = state.setup || {};
  if (s.dispensado) return '';
  const ia = capMotor?.motores || [];
  const online = ia.some(m => ['gemini', 'nvidia', 'openrouter', 'api'].includes(m.id));
  const exemplos = totalExemplos(exemplosRestantes());
  const passos = [
    { feito: !exemplos, texto: exemplos ? `Apagar os ${exemplos} exemplos que vieram com o Planner e começar com os seus` : 'Apagar os exemplos que vieram com o Planner', acao: 'data-setup-exemplos' },
    { feito: !!s.mic, texto: 'Testar o microfone (5 segundos)', acao: 'data-diag-abrir' },
    { feito: online, texto: 'Ligar uma IA online (Gemini, NVIDIA ou OpenRouter) para funcionar em qualquer computador', acao: 'data-open-motores' },
    { feito: avisosLigados(), texto: 'Ligar os avisos do Windows (lembretes 15 min antes)', acao: 'data-diag-avisos' },
    { feito: !!s.servidor, texto: 'No outro computador, rodar Planner Agent\\atualizar-docker.cmd', acao: 'data-setup-servidor' }
  ];
  if (passos.every(p => p.feito)) return '';
  const feitos = passos.filter(p => p.feito).length;
  return `<section class="workspace setup-card">
    <div class="workspace-head"><div><h3>Primeiros passos</h3><p>${feitos} de ${passos.length} feitos. Leva 2 minutos.</p></div>
      <div class="workspace-actions"><button type="button" class="text-link" data-setup-dispensar>Dispensar</button></div></div>
    <div class="setup-lista">${passos.map(p => `<button type="button" class="setup-passo ${p.feito ? 'feito' : ''}" ${p.feito ? 'disabled' : p.acao}>${icon(p.feito ? 'check' : 'right')}<span>${esc(p.texto)}</span></button>`).join('')}</div>
  </section>`;
}
