/* Testa a porta pública (internet): login, bloqueios, CSRF, rotas só locais e
   gravação com versão. Sobe o servidor de verdade numa pasta temporária.
   Uso: node tests/test-acesso.cjs                                                */
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'sena-acesso-'));
const env = { ...process.env, PORT: '18977', PORTA_PUBLICA: '18980', HOST: '127.0.0.1', DATA_FILE: path.join(pasta, 'dados.json'), INBOX_FILE: path.join(pasta, 'inbox.json'), IA_CONFIG: path.join(pasta, 'ia.json'), ACESSO_FILE: path.join(pasta, 'acesso.json') };
process.env.ACESSO_FILE = env.ACESSO_FILE;   /* o teste define a senha no mesmo arquivo que o servidor lê */
const PUB = 'http://127.0.0.1:18980', LOCAL = 'http://127.0.0.1:18977';
const ORIGEM = { origin: PUB };
let falhas = 0, total = 0;
const ok = (nome, cond) => { total++; if (!cond) falhas++; console.log(`  ${cond ? 'OK  ' : 'FALHA'} ${nome}`); };
const espera = ms => new Promise(r => setTimeout(r, ms));
const pedir = (url, op = {}) => fetch(url, { redirect: 'manual', ...op });
const entrar = (usuario, senha, extra = {}) => pedir(`${PUB}/api/entrar`, { method: 'POST', headers: { 'content-type': 'application/json', ...ORIGEM, ...extra }, body: JSON.stringify({ usuario, senha }) });

(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'backend', 'servidor.cjs')], { env, stdio: 'pipe' });
  try {
    for (let i = 0; i < 40; i++) { try { await fetch(LOCAL + '/api/ia/status?ponte=1'); break; } catch { await espera(150); } }
    console.log('\n[Acesso pela internet]');
    let r = await pedir(PUB + '/');
    ok('sem senha definida, a porta pública fica fechada (503)', r.status === 503);
    ok('cabeçalhos de segurança presentes', /frame-ancestors 'none'/.test(r.headers.get('content-security-policy') || '') && r.headers.get('x-frame-options') === 'DENY' && /max-age/.test(r.headers.get('strict-transport-security') || ''));

    await require('../backend/acesso.cjs').definirSenha('Sena', 'senha-de-teste-123');
    r = await pedir(PUB + '/');
    ok('sem login, a página leva para /entrar', r.status === 302 && r.headers.get('location') === '/entrar');
    r = await pedir(PUB + '/entrar');
    ok('página de login abre', r.status === 200 && /Entrar no Planner/.test(await r.text()));
    r = await pedir(PUB + '/api/state');
    ok('API sem login responde 401', r.status === 401);
    r = await entrar('sena', 'senha-de-teste-123', { origin: 'https://site-malicioso.com' });
    ok('login vindo de outro site é recusado (CSRF)', r.status === 403);
    r = await entrar('sena', 'errada');
    ok('senha errada não entra', r.status === 401 && !r.headers.get('set-cookie'));

    r = await entrar('SENA ', 'senha-de-teste-123');
    const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
    const flags = r.headers.get('set-cookie') || '';
    ok('senha certa entra (usuário sem diferença de maiúsculas)', r.status === 200 && cookie.startsWith('__Host-sena='));
    ok('cookie é HttpOnly, Secure e SameSite', /HttpOnly/.test(flags) && /Secure/.test(flags) && /SameSite=Lax/.test(flags));
    const comLogin = (url, op = {}) => pedir(url, { ...op, headers: { cookie, ...(op.headers || {}) } });
    r = await comLogin(PUB + '/');
    ok('com login, o app abre', r.status === 200);
    /* outro aparelho já usando o Planner (cache de sessões recém-lido) não pode atrapalhar um login novo */
    r = await entrar('sena', 'senha-de-teste-123', { 'cf-connecting-ip': '198.51.100.20' });
    const cookieCelular = (r.headers.get('set-cookie') || '').split(';')[0];
    r = await pedir(PUB + '/', { headers: { cookie: cookieCelular } });
    ok('login novo entra na hora, mesmo logo depois de outro aparelho usar o Planner', r.status === 200);
    r = await comLogin(PUB + '/api/sessao');
    ok('o app sabe que está na internet', (await r.json()).publico === true);
    r = await comLogin(PUB + '/api/atlas/inbox');
    ok('rotas do Atlas não existem pela internet', r.status === 404);
    r = await comLogin(PUB + '/api/abrir', { method: 'POST', headers: { 'content-type': 'application/json', ...ORIGEM }, body: '{"caminho":"C:\\\\"}' });
    ok('abrir pastas do PC não existe pela internet', r.status === 404);
    r = await comLogin(PUB + '/api/state', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{"tasks":[]}' });
    ok('gravar sem origem é recusado mesmo com login', r.status === 403);

    /* dois aparelhos: o segundo grava em cima de uma versão velha e é recusado */
    const gravar = (rev, titulo) => comLogin(PUB + '/api/state', { method: 'PUT', headers: { 'content-type': 'application/json', ...ORIGEM, ...(rev != null ? { 'x-sena-rev': String(rev) } : {}) }, body: JSON.stringify({ tasks: [{ id: titulo, title: titulo }] }) });
    r = await gravar(null, 'primeira');
    const rev1 = (await r.json()).rev;
    r = await gravar(rev1, 'celular');
    const rev2 = (await r.json()).rev;
    ok('gravação com a versão certa passa e avança a versão', r.status === 200 && rev2 === rev1 + 1);
    r = await gravar(rev1, 'pc-desatualizado');
    const conflito = await r.json();
    ok('gravação em cima de versão velha é recusada (409) e devolve a nova', r.status === 409 && conflito.estado.tasks[0].title === 'celular');

    r = await comLogin(PUB + '/api/sair', { method: 'POST', headers: ORIGEM });
    r = await comLogin(PUB + '/api/state');
    ok('depois de sair, o mesmo cookie não vale mais', r.status === 401);

    for (let i = 0; i < 5; i++) await entrar('sena', 'chute-' + i, { 'cf-connecting-ip': '203.0.113.9' });
    r = await entrar('sena', 'senha-de-teste-123', { 'cf-connecting-ip': '203.0.113.9' });
    ok('5 senhas erradas bloqueiam o IP, até com a senha certa (429)', r.status === 429);
    r = await entrar('sena', 'senha-de-teste-123', { 'cf-connecting-ip': '198.51.100.7' });
    ok('outro IP continua conseguindo entrar', r.status === 200);

    r = await pedir(LOCAL + '/api/state');
    ok('a porta local (127.0.0.1) continua sem login', r.status === 200);
    const arquivo = fs.readFileSync(env.ACESSO_FILE, 'utf8');
    ok('a senha não fica salva em texto', !arquivo.includes('senha-de-teste-123') && /"hash"/.test(arquivo));
    const sessoes = fs.readFileSync(path.join(pasta, 'sessoes.json'), 'utf8');
    ok('o token da sessão não fica salvo em texto', !sessoes.includes(cookie.split('=')[1]));
  } catch (e) {
    falhas++; console.log('ERRO NO TESTE:', e);
  } finally {
    srv.kill();
    fs.rmSync(pasta, { recursive: true, force: true });
    console.log(`\n${total - falhas} passaram, ${falhas} falharam de ${total} verificações de acesso.`);
    process.exit(falhas ? 1 : 0);
  }
})();
