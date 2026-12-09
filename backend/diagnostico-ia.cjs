/* Diagnóstico da IA do Planner: mostra, para cada motor, se está configurado e o resultado real
   de uma chamada de teste. NUNCA imprime chaves ou tokens.
   No Docker:   docker exec planner-web-1 node backend/diagnostico-ia.cjs
   Direto:      node backend/diagnostico-ia.cjs                                              */
const ia = require('./ia-motores.cjs');
const d = ia.dadosDiagnostico();

const sim = v => v ? 'sim' : 'não';
const linha = (t = '') => console.log(t);
const conf = d.lerConfigIa();

linha('=== Diagnóstico da IA do Planner ===\n');
linha('Ambiente');
linha(`  Claude Code instalado ........ ${sim(d.existeComando(d.CLAUDE_CLI))}`);
linha(`  Token da assinatura (.env) ... ${sim(process.env.CLAUDE_CODE_OAUTH_TOKEN)}${process.env.CLAUDE_CODE_OAUTH_TOKEN ? ` (${process.env.CLAUDE_CODE_OAUTH_TOKEN.length} caracteres, começa com ${process.env.CLAUDE_CODE_OAUTH_TOKEN.slice(0, 10)})` : ''}`);
linha(`  Login do Claude neste PC ..... ${sim(d.claudeLogado())}`);
linha(`  Ponte para outro Planner ..... ${d.PONTE || 'não configurada'}`);
linha(`  Preferido na tela ............ ${conf.preferido || '(nenhum)'}   Desligados: ${conf.desligados.join(', ') || '(nenhum)'}`);
linha('\nChaves salvas (só o formato, nunca o valor)');
for (const id of ['api', ...Object.keys(d.ONLINE)]) {
  const k = d.chaveDe(id);
  linha(`  ${id.padEnd(11)} ${k ? `${k.length} caracteres, começa com "${k.slice(0, 4)}"${k !== k.trim() ? '  <-- TEM ESPAÇO NAS PONTAS' : ''}` : 'sem chave'}   modelo: ${d.modeloDe(id)}`);
}

(async () => {
  linha('\nTeste de cada motor (uma chamada pequena de verdade)');
  const resumo = [];
  for (const id of d.ORDEM_PADRAO) {
    const r = await ia.testarMotor(id);
    const naoConfig = /não está configurado/.test(r.erro);
    linha(`  ${id.padEnd(11)} ${r.ok ? `FUNCIONA (${(r.ms / 1000).toFixed(1)} s)` : naoConfig ? 'não configurado' : `FALHOU: ${r.erro}`}`);
    resumo.push({ id, ok: r.ok, naoConfig });
  }
  const bons = resumo.filter(r => r.ok).map(r => r.id);
  linha('\nResultado');
  if (bons.length) {
    linha(`  OK: a Captura e os Agentes vão usar, nesta ordem: ${bons.join(' → ')}`);
  } else {
    linha('  NENHUM motor funciona. O que fazer (escolha um):');
    linha('   1. Gemini (grátis): cole a chave em Planner > menu ... > Motores de IA > Gemini e clique em Testar.');
    linha('   2. Assinatura do Claude: rode "claude setup-token", ponha o token em .env (CLAUDE_CODE_OAUTH_TOKEN=) e rode atualizar-docker.cmd.');
    linha('   3. Veja IA-INSTALAR-NO-SERVIDOR.md.');
  }
  process.exit(0);
})();
