/* ============================================================
   Sena Planner — eventos de produtividade
   Cronômetro, barra de dias, pasta, status rápido, subtarefas,
   "Planejar meu dia" e "Motores de IA". Roda depois de
   app-events.js, como os outros arquivos de eventos.
   ============================================================ */
document.addEventListener('click', e => {
  const q = sel => e.target.closest(sel);
  let el;
  /* a tarefa da janela aberta é a do botão de cronômetro do painel */
  const tarefaAberta = () => state.tasks.find(t => $(`#dialogRoot .task-panel [data-timer="${t.id}"]`));

  if ((el = q('[data-timer]'))) {
    e.stopPropagation();
    alternarTimer(el.dataset.timer);
    atualizarPainelTarefa(el.dataset.timer);
    return;
  }
  if ((el = q('[data-day-filter]'))) { viewOf(currentTab().id).dia = el.dataset.dayFilter; render(); return; }
  if ((el = q('[data-abrir]'))) { e.stopPropagation(); abrirLocal(el.dataset.abrir); return; }
  if (q('[data-abrir-campo]')) { const v = $('#taskLocation')?.value.trim(); if (v) abrirLocal(v); else toast('Escreva o caminho da pasta ou o link primeiro.'); return; }
  if (q('#planDayButton')) { planejarDiaIa(); return; }
  if (q('[data-open-motores]')) { motoresDialog(); return; }
  if (q('#newTaskHoje')) { taskDialog(null, { due: todayISO() }); return; }
  if (q('[data-diag-abrir]')) { diagnosticoDialog(); return; }
  if (q('[data-diag-gravar]')) { diagnosticoGravar(); return; }
  if (q('[data-diag-avisos]')) { if (avisosLigados()) avisarSistema(`teste:${Date.now()}`, 'Sena Planner', 'Aviso de teste: está funcionando.'); else alternarAvisos(); return; }
  if (q('[data-setup-exemplos]')) { removerExemplos(); return; }
  if (q('[data-setup-dispensar]')) { state.setup = { ...(state.setup || {}), dispensado: true }; render(); return; }
  if (q('[data-setup-servidor]')) {
    confirmDialog({
      title: 'Atualizar o outro computador', confirmLabel: 'Já fiz', danger: false,
      message: 'No computador do servidor (192.168.1.13), abra a pasta <strong>Planner Agent</strong> e dê dois cliques em <strong>atualizar-docker.cmd</strong>. Ele traz os dados do Planner antigo, faz backup e sobe a versão nova na mesma porta 9003. O passo a passo está em <strong>COMO-ATUALIZAR-O-DOCKER.md</strong>.',
      onConfirm: () => { state.setup = { ...(state.setup || {}), servidor: new Date().toISOString() }; render(); }
    });
    return;
  }

  /* status rápido no painel da tarefa: vale na hora */
  if ((el = q('[data-status-pick]'))) {
    const t = tarefaAberta();
    if (!t) return;
    const novo = el.dataset.statusPick;
    if (novo === 'Concluída' && t.status !== 'Concluída') toggleTask(t.id, true);
    else { t.status = novo; t.completedAt = novo === 'Concluída' ? t.completedAt : null; render(); }
    const sel = $('#taskStatus');
    if (sel) sel.value = t.status;
    atualizarPainelTarefa(t.id);
    if (novo === 'Aguardando') { $('#taskWaiting')?.focus(); toast('Escreva de quem ou do que você está esperando.'); }
    return;
  }

  /* subtarefas */
  if (q('[data-sub-add]')) { adicionarSub(); return; }
  if ((el = q('[data-sub-del]'))) {
    const t = tarefaAberta();
    if (!t) return;
    t.subtasks = t.subtasks.filter(x => x.id !== el.dataset.subDel);
    render(); atualizarPainelTarefa(t.id);
    return;
  }

  /* motores de IA */
  if ((el = q('[data-motor-testar]'))) { testarMotorUi(el.dataset.motorTestar); return; }
  if ((el = q('[data-motor-listar]'))) { listarModelosUi(el.dataset.motorListar); return; }
  if ((el = q('[data-motor-remover]'))) {
    const id = el.dataset.motorRemover;
    fetch('/api/ia/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chaves: { [id]: null } }) })
      .then(() => { capMotor = null; toast('Chave removida.'); motoresDialog(); });
  }
});

function adicionarSub() {
  const input = $('#subNova');
  const texto = input?.value.trim();
  const t = state.tasks.find(x => $(`#dialogRoot [data-timer="${x.id}"]`));
  if (!texto || !t) { input?.focus(); return; }
  (t.subtasks ||= []).push({ id: uid(), text: texto.slice(0, 200), done: false });
  render();
  atualizarPainelTarefa(t.id);
  $('#subNova')?.focus();
}

document.addEventListener('change', e => {
  /* Diagnóstico: trocar o microfone e gravar de novo com ele */
  if (e.target.matches?.('[data-diag-mic]')) { guardarMic(e.target.value); diagnosticoGravar(); return; }
  const el = e.target.closest('[data-sub-toggle]');
  if (!el) return;
  const t = state.tasks.find(x => $(`#dialogRoot [data-timer="${x.id}"]`));
  const sub = t?.subtasks.find(x => x.id === el.dataset.subToggle);
  if (!sub) return;
  sub.done = el.checked;
  render();
  atualizarPainelTarefa(t.id);
});
document.addEventListener('keydown', e => {
  if (e.target.id === 'subNova' && e.key === 'Enter') { e.preventDefault(); adicionarSub(); }
});
