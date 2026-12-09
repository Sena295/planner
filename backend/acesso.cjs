/* Acesso pela internet: senha, sessões e proteção contra tentativas em massa.

   - A senha nunca é guardada: só o hash scrypt (com sal), em dados/acesso.json (ou no Supabase).
   - Cada login gera um token aleatório de 256 bits. O navegador recebe o token num
     cookie HttpOnly/Secure; aqui fica só o hash dele (sessoes).
   - 5 senhas erradas do mesmo IP bloqueiam esse IP por 15 min; 30 erradas no total
     bloqueiam todos os logins por 15 min.

   Definir ou trocar a senha (desconecta todas as sessões):
     node backend/acesso.cjs definir
   No Docker: docker exec -it planner-web-1 node backend/acesso.cjs definir          */
const crypto = require('node:crypto');
const armazem = require('./armazem.cjs');

const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const DURACAO_SESSAO = 30 * 24 * 3600 * 1000;
const BLOQUEIO = 15 * 60 * 1000, ERROS_POR_IP = 5, ERROS_NO_TOTAL = 30;
const MAX_SESSOES = 20;

const hashToken = token => crypto.createHash('sha256').update(token).digest('hex');
const scrypt = (senha, sal) => new Promise((ok, falha) => crypto.scrypt(senha, sal, 64, SCRYPT, (e, h) => e ? falha(e) : ok(h)));

/* a conta muda só quando a senha é trocada: guarda por 1 min */
let contaCache = { em: 0, conta: null };
async function lerConta() {
  if (contaCache.conta && Date.now() - contaCache.em < 60000) return contaCache.conta;
  contaCache = { em: Date.now(), conta: await armazem.ler('acesso', null) };
  return contaCache.conta;
}
const configurado = async () => !!(await lerConta())?.hash;

async function definirSenha(usuario, senha) {
  const sal = crypto.randomBytes(16);
  const hash = await scrypt(String(senha).normalize('NFC'), sal);
  await armazem.gravar('acesso', { usuario: String(usuario).trim().toLowerCase(), sal: sal.toString('base64'), hash: hash.toString('base64'), definidaEm: new Date().toISOString() });
  await armazem.gravar('sessoes', {});
  contaCache = { em: 0, conta: null };
}

/* ---------- tentativas ----------
   Ficam gravadas (e não só na memória): na nuvem cada pedido pode cair numa instância diferente. */
const lerTentativas = async () => {
  const t = await armazem.ler('tentativas', null);
  return { ips: t?.ips || {}, total: t?.total || { n: 0, desde: Date.now(), ate: 0 } };
};
function minutosBloqueado(t, ip) {
  const agora = Date.now();
  if (t.total.ate > agora) return Math.ceil((t.total.ate - agora) / 60000);
  const e = t.ips[ip];
  return e?.ate > agora ? Math.ceil((e.ate - agora) / 60000) : 0;
}
async function registrarErro(t, ip) {
  const agora = Date.now();
  const e = t.ips[ip] || { n: 0, ate: 0 };
  e.n++;
  if (e.n >= ERROS_POR_IP) { e.ate = agora + BLOQUEIO; e.n = 0; }
  t.ips[ip] = e;
  /* esquece IPs sem bloqueio ativo e antigos, para o registro não crescer */
  t.ips = Object.fromEntries(Object.entries(t.ips).filter(([, v]) => v.ate > agora || v.n > 0).slice(-200));
  if (agora - t.total.desde > BLOQUEIO) t.total = { n: 0, desde: agora, ate: 0 };
  if (++t.total.n >= ERROS_NO_TOTAL) t.total.ate = agora + BLOQUEIO;
  await armazem.gravar('tentativas', t);
}

/* devolve { ok, token } ou { ok: false, erro, minutos } */
async function entrar(usuario, senha, ip, agente) {
  const t = await lerTentativas();
  const minutos = minutosBloqueado(t, ip);
  if (minutos) return { ok: false, erro: `Muitas tentativas. Tente de novo em ${minutos} min.`, minutos };
  const conta = await lerConta();
  if (!conta?.hash) return { ok: false, erro: 'O acesso ainda não foi configurado.' };
  const calculado = await scrypt(String(senha || '').normalize('NFC').slice(0, 200), Buffer.from(conta.sal, 'base64'));
  const senhaOk = crypto.timingSafeEqual(calculado, Buffer.from(conta.hash, 'base64'));
  const usuarioOk = String(usuario || '').trim().toLowerCase() === conta.usuario;
  if (!senhaOk || !usuarioOk) {
    await registrarErro(t, ip);
    await new Promise(r => setTimeout(r, 400 + Math.random() * 400));
    return { ok: false, erro: 'E-mail ou senha incorretos.' };
  }
  if (t.ips[ip]) { delete t.ips[ip]; await armazem.gravar('tentativas', t); }
  const token = crypto.randomBytes(32).toString('base64url');
  const sessoes = limpar(await armazem.ler('sessoes', {}));
  const agora = Date.now();
  sessoes[hashToken(token)] = { criada: agora, expira: agora + DURACAO_SESSAO, ip: String(ip).slice(0, 60), agente: String(agente || '').slice(0, 160) };
  /* guarda só as sessões mais novas */
  const ordem = Object.entries(sessoes).sort((a, b) => b[1].criada - a[1].criada).slice(0, MAX_SESSOES);
  await armazem.gravar('sessoes', Object.fromEntries(ordem));
  cache = { em: 0, sessoes: {} };   /* a próxima checagem já enxerga a sessão nova */
  return { ok: true, token, maxAge: DURACAO_SESSAO / 1000 };
}
function limpar(sessoes) {
  const agora = Date.now();
  return Object.fromEntries(Object.entries(sessoes || {}).filter(([, s]) => s.expira > agora));
}

/* cache curto para não ler as sessões a cada pedido. Se o token não está no cache, relê
   antes de recusar: senão um login feito logo depois de outro aparelho renovar o cache
   (menos de 5 s) era recusado e a tela voltava para o login. */
let cache = { em: 0, sessoes: {} };
async function sessaoValida(token) {
  if (!token || token.length > 100) return false;
  const chave = hashToken(token);
  if (Date.now() - cache.em > 5000) cache = { em: Date.now(), sessoes: await armazem.ler('sessoes', {}) || {} };
  let s = cache.sessoes[chave];
  if (!s) {
    /* no máximo uma releitura por segundo para um token desconhecido (evita custo com tokens falsos) */
    if (Date.now() - (cache.relido || 0) > 1000) {
      cache = { em: Date.now(), relido: Date.now(), sessoes: await armazem.ler('sessoes', {}) || {} };
      s = cache.sessoes[chave];
    }
  }
  return !!s && s.expira > Date.now();
}
async function sair(token) {
  if (!token) return;
  const sessoes = await armazem.ler('sessoes', {}) || {};
  delete sessoes[hashToken(token)];
  await armazem.gravar('sessoes', sessoes);
  cache.em = 0;
}

module.exports = { configurado, entrar, sessaoValida, sair, definirSenha };

/* ---------- linha de comando: definir a senha ---------- */
if (require.main === module && process.argv[2] === 'definir') {
  const readline = require('node:readline');
  const pergunta = (texto, oculto) => new Promise(ok => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (oculto) rl._writeToOutput = s => { if (/\r?\n/.test(s) || s === texto) process.stdout.write(s); };
    rl.question(texto, r => { rl.close(); if (oculto) process.stdout.write('\n'); ok(r); });
  });
  (async () => {
    console.log('Senha de acesso do Sena Planner pela internet.\n');
    const usuario = (await pergunta('Usuário (ex.: sena): ')).trim();
    if (!/^[\w.@-]{3,60}$/.test(usuario)) { console.log('Usuário precisa ter de 3 a 60 letras, números, ponto, @ ou traço.'); process.exit(1); }
    const senha = await pergunta('Senha (mínimo 12 caracteres, não aparece na tela): ', true);
    if (senha.length < 12) { console.log('A senha precisa ter pelo menos 12 caracteres.'); process.exit(1); }
    const repetida = await pergunta('Repita a senha: ', true);
    if (senha !== repetida) { console.log('As senhas não são iguais. Nada foi alterado.'); process.exit(1); }
    await definirSenha(usuario, senha);
    console.log('\nPronto. Senha definida e todas as sessões antigas desconectadas.');
  })();
}
