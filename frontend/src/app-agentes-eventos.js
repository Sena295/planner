/* ============================================================
   Sena Planner — eventos dos agentes
   Fica depois de app-events.js de propósito: o clique global dele
   fecha menus abertos, então este precisa rodar por último para
   o menu de um agente poder abrir.
   ============================================================ */
document.addEventListener('click', e => {
  const q = sel => e.target.closest(sel);
  let el;
  if ((el = q('[data-ag-aprovar]'))) {
    const i = agState().itens.find(x => x.id === el.dataset.agAprovar);
    if (i) { aplicarItem(i); render(); }
  } else if ((el = q('[data-ag-rejeitar]'))) {
    const i = agState().itens.find(x => x.id === el.dataset.agRejeitar);
    if (i) { i.status = 'rejeitada'; i.resolvido = new Date().toISOString(); agLog(i.agente, `dispensou: ${i.titulo}`); render(); toast('Dispensado.'); }
  } else if (q('[data-ag-aprovar-todos]')) {
    const lista = agPendentes();
    confirmDialog({
      title: 'Aprovar tudo', confirmLabel: 'Aprovar tudo', danger: false,
      message: `${lista.length} ${lista.length === 1 ? 'ação será aplicada' : 'ações serão aplicadas'} no seu Planner.`,
      onConfirm: () => { lista.forEach(i => aplicarItem(i, true)); render(); toast('Tudo aprovado.'); }
    });
  } else if ((el = q('[data-ag-rodar]'))) { executarAgente(el.dataset.agRodar); render(); }
  else if (q('[data-ag-rodar-todos]')) { executarTodosAgentes(false); render(); }
  else if ((el = q('[data-ag-menu]'))) { agMenu(el, el.dataset.agMenu); }
  else if ((el = q('[data-ag-exemplo]'))) { agRascunho = el.dataset.agExemplo; renderAgentes(); $('#agInput')?.focus(); }
  else if (q('[data-ag-enviar]')) { pedirAoAssistente($('#agInput')?.value || ''); }
});
document.addEventListener('input', e => { if (e.target.id === 'agInput') agRascunho = e.target.value; });
document.addEventListener('keydown', e => {
  if (e.target.id === 'agInput' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); pedirAoAssistente(e.target.value); }
});
/* roda mesmo com a aba em segundo plano: é assim que os avisos do Monitor chegam */
setInterval(agentesAutomaticos, 15 * 60000);
