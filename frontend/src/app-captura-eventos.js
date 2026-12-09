/* ============================================================
   Sena Planner — eventos da Captura e dos projetos
   Fica depois de app-events.js pelo mesmo motivo dos agentes:
   o clique global de lá fecha menus, então este roda por último.
   ============================================================ */
document.addEventListener('click', e => {
  const q = sel => e.target.closest(sel);
  const capturaPor = attr => state.capturas.find(c => c.id === q(`[${attr}]`)?.getAttribute(attr));
  let el;
  /* fechar a captura rápida desliga o microfone */
  if ((q('[data-close]') || e.target.classList.contains('dialog-backdrop')) && ditado?.alvo === 'capQuickInput') pararDitado(true);

  if (q('#captureButton')) { capturaRapida(); return; }
  if ((el = q('[data-cap-mic]'))) { if (!el.disabled) alternarDitado(el.dataset.capMic); return; }
  if (q('[data-cap-enviar]')) { capturar($('#capInput')?.value || ''); return; }
  if ((el = q('[data-cap-exemplo]'))) { capRascunho = el.dataset.capExemplo; renderCaptura(); $('#capInput')?.focus(); return; }
  if ((el = q('[data-cap-modo]'))) {
    state.capturaModo = el.dataset.capModo === 'previa' ? 'previa' : 'auto';
    render();
    toast(state.capturaModo === 'auto' ? 'O agente cria tudo direto. Você pode desfazer pelo histórico.' : 'O agente mostra o plano antes de criar.');
    return;
  }
  if (q('[data-cap-aplicar]')) { const c = capturaPor('data-cap-aplicar'); if (c) { c.status = 'previa'; aplicarCaptura(c); } return; }
  if (q('[data-cap-descartar]')) { const c = capturaPor('data-cap-descartar'); if (c) { c.status = 'descartada'; render(); toast('Plano descartado.'); } return; }
  if (q('[data-cap-desfazer]')) {
    const c = capturaPor('data-cap-desfazer');
    if (c) confirmDialog({
      title: 'Desfazer captura', confirmLabel: 'Desfazer',
      message: `Remove o que esta captura criou: <strong>${esc(resumoCriados(c.criados))}</strong>. Tarefas que você acrescentou depois continuam.`,
      onConfirm: () => desfazerCaptura(c)
    });
    return;
  }
  if (q('[data-cap-abrir]')) {
    const c = capturaPor('data-cap-abrir');
    if (c?.destino && tabById(c.destino.tabId)) { state.area = c.destino.area; state.activeTabs[c.destino.area] = c.destino.tabId; render(); }
    else toast('Essa aba não existe mais.');
    return;
  }
  if ((el = q('[data-cap-ver]'))) { const id = el.dataset.capVer; capAbertas.has(id) ? capAbertas.delete(id) : capAbertas.add(id); renderCaptura(); return; }

  /* projetos */
  if ((el = q('[data-project-new]'))) { projectDialog(null, el.dataset.projectNew); return; }
  if ((el = q('[data-project-menu]'))) { projectMenu(el, el.dataset.projectMenu); return; }
  if ((el = q('[data-project-dicas]'))) { const k = el.dataset.projectDicas + ':dicas'; projetosAbertos.has(k) ? projetosAbertos.delete(k) : projetosAbertos.add(k); render(); return; }
  if ((el = q('[data-project-toggle]'))) { const id = el.dataset.projectToggle; projetosAbertos.has(id) ? projetosAbertos.delete(id) : projetosAbertos.add(id); render(); return; }
  if ((el = q('[data-project-add-task]'))) {
    const p = state.projects.find(x => x.id === el.dataset.projectAddTask);
    if (p) taskDialog(null, { area: areaTabs('pessoal').some(t => t.id === p.tabId) ? 'pessoal' : 'trabalho', tabId: p.tabId, projectId: p.id });
  }
});
document.addEventListener('input', e => { if (e.target.id === 'capInput') capRascunho = e.target.value; });
document.addEventListener('change', e => {
  if (e.target.id === 'capAutoVoz') { state.capturaAutoVoz = e.target.checked; save(); }
  /* microfone escolhido na lista da linha de estado: fica guardado e o ditado recomeça nele */
  if (e.target.matches?.('[data-voz-mic]')) {
    const id = e.target.value, nome = e.target.selectedOptions[0]?.textContent || 'microfone';
    guardarMic(id);
    if (ditado && ditado.alvo === e.target.dataset.vozMic) trocarMicrofone(ditado, id, `Trocando para ${nome}…`);
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && ditado) pararDitado(true);
  if (e.target.id === 'capInput' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); capturar(e.target.value); }
});
