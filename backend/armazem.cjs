/* Onde o Planner guarda os dados.

   - No PC / Docker: arquivos JSON em dados/ (como sempre foi).
   - Na nuvem (Vercel): uma tabela do Supabase, quando SUPABASE_URL e SUPABASE_SERVICE_KEY
     estão definidos. A chave service_role fica só no servidor e nunca vai para o navegador.

   Chaves usadas: estado (o Planner inteiro), acesso (hash da senha), sessoes,
   tentativas (bloqueio de login), ia-config (tela Motores de IA).            */
const fs = require('node:fs');
const path = require('node:path');

const SUPA_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SUPA_KEY = process.env.SUPABASE_SERVICE_KEY || '';
const NUVEM = !!(SUPA_URL && SUPA_KEY);

const PASTA = process.env.DATA_FILE ? path.dirname(process.env.DATA_FILE) : path.join(__dirname, '..', 'dados');
const ARQUIVOS = {
  estado: process.env.DATA_FILE || path.join(PASTA, 'sena-planner-data.json'),
  acesso: process.env.ACESSO_FILE || path.join(PASTA, 'acesso.json'),
  sessoes: path.join(PASTA, 'sessoes.json'),
  tentativas: path.join(PASTA, 'tentativas.json'),
  'ia-config': process.env.IA_CONFIG || path.join(PASTA, 'ia-config.json')
};
const arquivo = chave => ARQUIVOS[chave] || path.join(PASTA, `${chave}.json`);

/* ---------- Supabase (PostgREST) ---------- */
async function supa(caminho, opcoes = {}) {
  const r = await fetch(`${SUPA_URL}/rest/v1/${caminho}`, {
    ...opcoes,
    signal: AbortSignal.timeout(15000),
    /* chaves novas (sb_secret_...) vão só em apikey; as antigas (JWT) também em authorization */
    headers: { apikey: SUPA_KEY, ...(SUPA_KEY.startsWith('eyJ') ? { authorization: `Bearer ${SUPA_KEY}` } : {}), 'content-type': 'application/json', ...(opcoes.headers || {}) }
  });
  const texto = await r.text();
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${texto.slice(0, 200)}`);
  return texto ? JSON.parse(texto) : null;
}

/* ---------- API ---------- */
async function ler(chave, padrao = null) {
  if (NUVEM) {
    const linhas = await supa(`planner_kv?chave=eq.${encodeURIComponent(chave)}&select=valor`);
    return linhas?.[0]?.valor ?? padrao;
  }
  try { return JSON.parse(fs.readFileSync(arquivo(chave), 'utf8')); } catch { return padrao; }
}

async function gravar(chave, valor) {
  if (NUVEM) {
    await supa('planner_kv?on_conflict=chave', {
      method: 'POST',
      headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ chave, valor, atualizado: new Date().toISOString() })
    });
    return;
  }
  const a = arquivo(chave);
  fs.mkdirSync(path.dirname(a), { recursive: true });
  fs.writeFileSync(a + '.tmp', JSON.stringify(valor, null, chave === 'estado' ? 0 : 2), { mode: 0o600 });
  fs.renameSync(a + '.tmp', a);
}

/* Grava o estado do Planner com controle de versão: quem grava diz em qual versão (_rev) se baseou;
   se outro aparelho gravou antes, recusa e devolve o estado atual.
   Devolve { ok, rev } ou { ok:false, conflito:true, estado }. Na nuvem é atômico (função no banco)
   e guarda as últimas versões em planner_historico. */
async function salvarEstado(dados, base) {
  const baseNum = base == null || base === '' ? null : Number(base);
  if (NUVEM) return supa('rpc/planner_salvar_estado', { method: 'POST', body: JSON.stringify({ novo: dados, base: baseNum }) });
  const atual = await ler('estado', null);
  const revAtual = Number(atual?._rev) || 0;
  if (baseNum != null && atual && baseNum !== revAtual) return { ok: false, conflito: true, estado: atual };
  dados._rev = revAtual + 1;
  await gravar('estado', dados);
  return { ok: true, rev: dados._rev };
}

module.exports = { NUVEM, ler, gravar, salvarEstado };
