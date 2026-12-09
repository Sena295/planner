/* Motores de IA do Sena Planner e leitura de links.
   Motores, na ordem padrão (o preferido escolhido na tela "Motores de IA" vai para o começo):
     api        Anthropic API (chave)                         online, paga
     cli        Claude Code instalado (claude -p)              usa a sua assinatura Claude
     gemini     Google Gemini (chave do AI Studio)             online, tem cota grátis
     nvidia     NVIDIA NIM / Nemotron (chave build.nvidia.com) online, tem créditos grátis
     openrouter OpenRouter (modelos :free)                     online, tem modelos grátis
     ponte      o Planner do próprio PC, quando este é o Docker
     local      llama.cpp do Yuno (porta 8080)                 só no computador onde roda
   O primeiro que responder vale. As chaves ficam em dados/ia-config.json (ou no .env)
   e nunca voltam para o navegador. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile, execFileSync } = require('node:child_process');

const MODELO_IA = process.env.AGENTES_MODELO || 'claude-sonnet-5-5';
const CLAUDE_CLI = process.env.CLAUDE_CLI || 'claude';
const CLAUDE_CLI_MODELO = process.env.CLAUDE_CLI_MODELO || 'sonnet';
const TEMPO_IA = 150000;
/* no Docker: endereço do Planner que roda no PC, ex.: http://host.docker.internal:8878 */
const PONTE = (process.env.IA_PONTE_URL || '').replace(/\/$/, '');
const ARQUIVO_CONFIG_IA = process.env.IA_CONFIG || path.join(__dirname, '..', 'dados', 'ia-config.json');

/* provedores online com API compatível com OpenAI */
const ONLINE = {
  gemini: {
    nome: 'Google Gemini', env: 'GEMINI_API_KEY', modelo: 'gemini-3.5-flash',
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    modelos: 'https://generativelanguage.googleapis.com/v1beta/openai/models',
    chaveEm: 'aistudio.google.com/apikey'
  },
  nvidia: {
    nome: 'NVIDIA Nemotron', env: 'NVIDIA_API_KEY', modelo: 'nvidia/nemotron-3-ultra-550b-a55b',
    url: 'https://integrate.api.nvidia.com/v1/chat/completions',
    modelos: 'https://integrate.api.nvidia.com/v1/models',
    chaveEm: 'build.nvidia.com'
  },
  openrouter: {
    nome: 'OpenRouter', env: 'OPENROUTER_API_KEY', modelo: 'openrouter/free',
    url: 'https://openrouter.ai/api/v1/chat/completions',
    modelos: 'https://openrouter.ai/api/v1/models',
    chaveEm: 'openrouter.ai/keys'
  }
};
const ORDEM_PADRAO = ['api', 'cli', 'gemini', 'nvidia', 'openrouter', 'ponte', 'local'];

/* motor que falhou por chave ruim ou falta de crédito fica de lado por 10 min: não adianta tentar a cada pedido */
const bloqueados = {};
const BLOQUEIO_MS = 10 * 60 * 1000;
const ERRO_FATAL = /credit balance|insufficient|billing|invalid[ _-]?x?-?api[ _-]?key|api key not valid|incorrect api key|authentication|unauthorized|permission denied|forbidden|\b40[13]\b/i;
/* o que o provedor diz, em português e com o que fazer */
function explicarErro(msg) {
  const m = String(msg || '');
  if (/credit balance|insufficient|billing/i.test(m)) return 'sem créditos. A Anthropic API é paga à parte da assinatura do Claude: coloque créditos em console.anthropic.com ou use o token da assinatura';
  if (ERRO_FATAL.test(m)) return `chave recusada (confira se colou a chave inteira, sem espaços, e se é deste provedor). Detalhe: ${m.slice(0, 90)}`;
  if (/429|rate.?limit|quota|resource_exhausted|too many/i.test(m)) return 'limite de uso do provedor atingido; espere um pouco ou use outro motor';
  if (/fetch failed|ENOTFOUND|ECONN|EAI_AGAIN|timed? ?out|network/i.test(m)) return 'sem conexão com a internet a partir deste servidor';
  return m.slice(0, 160);
}

/* ---------- Configuração salva pela tela "Motores de IA" ----------
   Fica no armazém (arquivo em dados/ no PC, Supabase na nuvem). carregarConfigIa() lê do armazém
   (com cache de 10 s) e as funções abaixo usam a cópia em memória. */
const armazem = require('./armazem.cjs');
const CONFIG_VAZIA = () => ({ preferido: '', chaves: {}, modelos: {}, desligados: [] });
let configAtual = CONFIG_VAZIA(), configEm = 0;
const normalizarConfig = c => c ? { preferido: c.preferido || '', chaves: c.chaves || {}, modelos: c.modelos || {}, desligados: Array.isArray(c.desligados) ? c.desligados : [] } : CONFIG_VAZIA();
async function carregarConfigIa(forcar = false) {
  if (!forcar && Date.now() - configEm < 10000) return configAtual;
  try { configAtual = normalizarConfig(await armazem.ler('ia-config', null)); configEm = Date.now(); } catch { }
  return configAtual;
}
function lerConfigIa() { return configAtual; }
async function salvarConfigIa(mudanca) {
  const c = JSON.parse(JSON.stringify(await carregarConfigIa(true)));
  if (typeof mudanca.preferido === 'string') c.preferido = ORDEM_PADRAO.includes(mudanca.preferido) ? mudanca.preferido : '';
  if (Array.isArray(mudanca.desligados)) c.desligados = mudanca.desligados.filter(id => ORDEM_PADRAO.includes(id));
  Object.entries(mudanca.chaves || {}).forEach(([id, valor]) => {
    if (!['api', ...Object.keys(ONLINE)].includes(id)) return;
    delete bloqueados[id];   /* chave nova: dá outra chance ao motor */
    if (valor === null) delete c.chaves[id];
    else if (typeof valor === 'string' && valor.trim()) c.chaves[id] = valor.trim().replace(/^["']|["']$/g, '').slice(0, 300);
  });
  Object.entries(mudanca.modelos || {}).forEach(([id, valor]) => {
    if (!['api', ...Object.keys(ONLINE)].includes(id)) return;
    if (!valor) delete c.modelos[id]; else c.modelos[id] = String(valor).trim().slice(0, 120);
  });
  await armazem.gravar('ia-config', c);
  configAtual = c; configEm = Date.now();
  return c;
}
const chaveDe = id => {
  const c = lerConfigIa();
  if (id === 'api') return process.env.ANTHROPIC_API_KEY || c.chaves.api || '';
  return process.env[ONLINE[id].env] || c.chaves[id] || '';
};
const modeloDe = id => lerConfigIa().modelos[id] || (id === 'api' ? MODELO_IA : ONLINE[id].modelo);

/* config.json pode apontar outro servidor local: { "iaLocalUrl": "http://127.0.0.1:8080/v1/chat/completions" } */
function iaLocalUrl() {
  if (process.env.IA_LOCAL_URL) return process.env.IA_LOCAL_URL;
  try {
    const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
    if (config.iaLocalUrl) return config.iaLocalUrl;
  } catch { }
  return 'http://127.0.0.1:8080/v1/chat/completions';
}

/* cada detecção roda uma vez por processo; o resultado positivo fica guardado */
const cache = {};
function existeComando(cmd, args = ['--version']) {
  if (cache[cmd] !== undefined) return cache[cmd];
  try { execFileSync(cmd, args, { stdio: 'pipe', windowsHide: true, timeout: 20000 }); cache[cmd] = true; }
  catch { cache[cmd] = false; }
  return cache[cmd];
}
/* Claude Code instalado não basta: precisa do token (Docker) ou do login feito neste computador */
const claudeLogado = () => !armazem.NUVEM && (!!process.env.CLAUDE_CODE_OAUTH_TOKEN || fs.existsSync(path.join(os.homedir(), '.claude', '.credentials.json')));
async function localOnline() {
  if (armazem.NUVEM) return false;   /* na nuvem não existe modelo local */
  try {
    const url = new URL(iaLocalUrl());
    const r = await fetch(`${url.origin}/v1/models`, { signal: AbortSignal.timeout(1500) });
    if (!r.ok) return false;
    const d = await r.json().catch(() => null);
    return !!(d && Array.isArray(d.data));   /* outro serviço na mesma porta não conta */
  } catch { return false; }
}

/* a ponte só conta se o Planner do PC estiver de pé e com IA própria (guarda 30 s) */
let ponteCache = { quando: 0, ok: false, nome: '' };
async function ponteOnline() {
  if (!PONTE) return false;
  if (Date.now() - ponteCache.quando < (ponteCache.ok ? 30000 : 5000)) return ponteCache.ok;
  let ok = false, nome = '';
  try {
    const r = await fetch(`${PONTE}/api/ia/status?ponte=1`, { signal: AbortSignal.timeout(2000) });
    const d = await r.json();
    ok = !!d.ia; nome = d.modelo || '';
  } catch { }
  ponteCache = { quando: Date.now(), ok, nome };
  return ok;
}

const nomeDe = id => id === 'api' ? `Anthropic API · ${modeloDe('api')}` : id === 'cli' ? 'Claude (sua assinatura)'
  : id === 'ponte' ? `${ponteCache.nome || 'IA'} via PC` : id === 'local' ? 'Modelo local (Yuno)' : `${ONLINE[id].nome} · ${modeloDe(id)}`;

async function motoresDisponiveis({ semPonte = false, so = '' } = {}) {
  const config = await carregarConfigIa();
  const ordem = config.preferido ? [config.preferido, ...ORDEM_PADRAO.filter(id => id !== config.preferido)] : ORDEM_PADRAO;
  const lista = [];
  for (const id of ordem) {
    if (so && id !== so) continue;
    if (!so && config.desligados.includes(id)) continue;
    if (!so && bloqueados[id] > Date.now()) continue;
    let ok = false;
    if (id === 'api' || ONLINE[id]) ok = !!chaveDe(id);
    else if (id === 'cli') ok = claudeLogado() && existeComando(CLAUDE_CLI);
    else if (id === 'ponte') ok = !semPonte && await ponteOnline();
    else if (id === 'local') ok = await localOnline();
    if (ok) lista.push({ id, nome: nomeDe(id) });
  }
  return lista;
}

/* ---------- Chamadas ---------- */
async function viaApi(system, user, maxTokens) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', signal: AbortSignal.timeout(TEMPO_IA),
    headers: { 'content-type': 'application/json', 'x-api-key': chaveDe('api'), 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: modeloDe('api'), max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] })
  });
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(dados?.error?.message || `A API respondeu com erro ${r.status}.`);
  return (dados.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
}

/* Gemini, NVIDIA e OpenRouter falam o mesmo formato de chat da OpenAI */
async function chamarOnline(id, system, user, maxTokens) {
  const p = ONLINE[id];
  const r = await fetch(p.url, {
    method: 'POST', signal: AbortSignal.timeout(TEMPO_IA),
    headers: { 'content-type': 'application/json', authorization: `Bearer ${chaveDe(id)}`, 'x-title': 'Sena Planner' },
    body: JSON.stringify({ model: modeloDe(id), messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: maxTokens, temperature: 0.4 })
  });
  const dados = await r.json().catch(() => ({}));
  const erro = Array.isArray(dados) ? dados[0]?.error : dados.error;
  if (!r.ok || erro) throw new Error(erro?.message || dados.detail || `${p.nome} respondeu com erro ${r.status}.`);
  const msg = dados.choices?.[0]?.message || {};
  /* o conteúdo pode vir como texto ou como lista de partes */
  return Array.isArray(msg.content) ? msg.content.map(x => x?.text || '').join('') : String(msg.content || '');
}
/* Gemini 3.x e Nemotron "pensam" antes de responder e gastam esses tokens do limite: com 20 tokens
   (o teste de conexão) a resposta vinha vazia. O piso dá espaço para pensar, e se mesmo assim vier
   vazia tenta de novo com bem mais espaço. */
async function viaOnline(id, system, user, maxTokens) {
  const piso = Math.max(maxTokens, 1500);
  const texto = await chamarOnline(id, system, user, piso);
  return texto.trim() ? texto : chamarOnline(id, system, user, Math.min(piso * 4, 16000));
}

/* Claude Code sem ferramentas, sem MCP, sem skills e sem sessão salva: só texto entra e sai.
   Roda numa pasta vazia para não carregar CLAUDE.md de projeto nenhum. */
function viaCli(system, user) {
  const pasta = path.join(os.tmpdir(), 'sena-planner-ia');
  fs.mkdirSync(pasta, { recursive: true });
  const args = ['-p', '--output-format', 'json', '--model', CLAUDE_CLI_MODELO, '--tools', '',
    '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence', '--setting-sources', '',
    '--exclude-dynamic-system-prompt-sections', '--system-prompt', system];
  return new Promise((resolve, reject) => {
    const filho = execFile(CLAUDE_CLI, args, { cwd: pasta, timeout: TEMPO_IA, windowsHide: true, maxBuffer: 8 * 1024 * 1024, encoding: 'utf8' }, (erro, saida) => {
      let dados = null;
      try { dados = JSON.parse(saida); } catch { }
      if (dados && !dados.is_error && typeof dados.result === 'string') return resolve(dados.result);
      if (erro?.killed) return reject(new Error('O Claude demorou demais para responder.'));
      reject(new Error(String(dados?.result || erro?.message || 'O Claude não respondeu.').slice(0, 200)));
    });
    filho.stdin.end(user);
  });
}

async function viaPonte(system, user, maxTokens) {
  const r = await fetch(`${PONTE}/api/ia/perguntar`, {
    method: 'POST', signal: AbortSignal.timeout(TEMPO_IA + 10000),
    headers: { 'content-type': 'application/json', 'x-sena-ponte': '1' },
    body: JSON.stringify({ system, user, maxTokens })
  });
  const d = await r.json().catch(() => ({}));
  if (!d.ok) { ponteCache.quando = 0; throw new Error(d.erro || `A ponte respondeu ${r.status}.`); }
  return String(d.texto || '');
}

async function viaLocal(system, user, maxTokens) {
  const r = await fetch(iaLocalUrl(), {
    method: 'POST', signal: AbortSignal.timeout(TEMPO_IA), headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: maxTokens, temperature: 0.4 })
  });
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`O modelo local respondeu com erro ${r.status}.`);
  return String(dados.choices?.[0]?.message?.content || '');
}

/* Tenta cada motor na ordem; devolve { ok, texto, motor } ou { ok:false, erro, semIa }.
   opcoes.so força um motor só (botão "Testar" da tela de motores). */
async function perguntarIa(system, user, maxTokens = 2000, opcoes = {}) {
  const motores = await motoresDisponiveis(opcoes);
  if (!motores.length) return { ok: false, semIa: true, erro: opcoes.so ? 'Este motor não está configurado.' : 'Nenhum motor de IA disponível neste servidor.' };
  const erros = [];
  for (const m of motores) {
    try {
      const texto = m.id === 'api' ? await viaApi(system, user, maxTokens)
        : m.id === 'cli' ? await viaCli(system, user)
          : m.id === 'ponte' ? await viaPonte(system, user, maxTokens)
            : ONLINE[m.id] ? await viaOnline(m.id, system, user, maxTokens)
              : await viaLocal(system, user, maxTokens);
      if (texto.trim()) { delete bloqueados[m.id]; return { ok: true, texto, motor: m.nome, motorId: m.id }; }
      erros.push(`${m.nome}: resposta vazia`);
    } catch (e) {
      const msg = String(e.message || e);
      if (ERRO_FATAL.test(msg)) bloqueados[m.id] = Date.now() + BLOQUEIO_MS;
      erros.push(`${m.nome}: ${explicarErro(msg)}`);
    }
  }
  return { ok: false, erro: erros.join(' · ') };
}
const dadosDiagnostico = () => ({ lerConfigIa, claudeLogado, existeComando, CLAUDE_CLI, PONTE, ORDEM_PADRAO, ONLINE, chaveDe, modeloDe });

/* ---------- Tela "Motores de IA" ---------- */
async function statusMotores() {
  const config = await carregarConfigIa();
  const disponiveis = await motoresDisponiveis();
  const fim = v => v ? `••••${v.slice(-4)}` : '';
  const itens = [
    { id: 'cli', nome: 'Claude (sua assinatura)', tipo: 'Assinatura', pronto: claudeLogado() && existeComando(CLAUDE_CLI), detalhe: process.env.CLAUDE_CODE_OAUTH_TOKEN ? 'Token do .env' : 'Login do Claude Code neste computador' },
    { id: 'api', nome: 'Anthropic API', tipo: 'Online · paga', pronto: !!chaveDe('api'), chave: fim(chaveDe('api')), daTela: !!config.chaves.api, modelo: modeloDe('api'), chaveEm: 'console.anthropic.com' },
    ...Object.entries(ONLINE).map(([id, p]) => ({ id, nome: p.nome, tipo: 'Online · tem uso grátis', pronto: !!chaveDe(id), chave: fim(chaveDe(id)), daTela: !!config.chaves[id], doEnv: !!process.env[p.env], modelo: modeloDe(id), modeloPadrao: p.modelo, chaveEm: p.chaveEm })),
    { id: 'ponte', nome: 'Ponte para o PC', tipo: 'Só no Docker', pronto: PONTE ? await ponteOnline() : false, detalhe: PONTE ? 'Usa a IA do Planner que roda no PC' : 'Não se aplica aqui' },
    { id: 'local', nome: 'Modelo local (Yuno)', tipo: 'Só neste computador', pronto: await localOnline(), detalhe: iaLocalUrl() }
  ];
  itens.forEach(i => { i.desligado = config.desligados.includes(i.id); });
  return { preferido: config.preferido, ordem: disponiveis.map(m => m.id), itens };
}

async function testarMotor(id) {
  const inicio = Date.now();
  const r = await perguntarIa('Responda só com a palavra: ok', 'Teste de conexão do Sena Planner.', 200, { so: id });
  return { ok: r.ok, ms: Date.now() - inicio, motor: r.motor || id, erro: r.erro || '', resposta: (r.texto || '').slice(0, 40) };
}

async function listarModelos(id) {
  const p = ONLINE[id];
  if (!p) return { ok: false, erro: 'Esse motor não lista modelos.' };
  if (!chaveDe(id)) return { ok: false, erro: 'Configure a chave primeiro.' };
  try {
    const r = await fetch(p.modelos, { signal: AbortSignal.timeout(15000), headers: { authorization: `Bearer ${chaveDe(id)}` } });
    const d = await r.json().catch(() => ({}));
    const erro = Array.isArray(d) ? d[0]?.error : d.error;
    if (!r.ok || erro) return { ok: false, erro: erro?.message || `${p.nome} respondeu ${r.status}. Confira a chave.` };
    const lista = (d.data || d.models || []).map(m => String(m.id || m.name || '').replace(/^models\//, '')).filter(Boolean);
    const conversa = lista.filter(m => !/embed|tts|image|vision-only|rerank|guard|whisper|audio/i.test(m));
    const free = id === 'openrouter' ? conversa.filter(m => m.endsWith(':free') || m === 'openrouter/free') : conversa;
    return { ok: true, modelos: free.slice(0, 300) };
  } catch (e) { return { ok: false, erro: String(e.message || e).slice(0, 160) }; }
}

/* o primeiro objeto JSON da resposta (os modelos às vezes cercam com ```json) */
function extrairJson(texto) {
  const inicio = texto.indexOf('{'), fim = texto.lastIndexOf('}');
  if (inicio < 0 || fim < inicio) return null;
  try { return JSON.parse(texto.slice(inicio, fim + 1)); } catch { return null; }
}

/* ---------- Leitura de links ---------- */
const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decodificar = s => String(s || '')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&([a-z]+);/gi, (m, n) => ENTIDADES[n.toLowerCase()] ?? m);
const meta = (html, nome) => {
  const re = new RegExp(`<meta[^>]+(?:name|property)=["']${nome}["'][^>]*>`, 'i');
  const tag = html.match(re)?.[0] || '';
  return decodificar(tag.match(/content=["']([^"']*)["']/i)?.[1] || '');
};
const SITE_VIDEO = /(^|\.)(youtube\.com|youtu\.be|tiktok\.com|instagram\.com|vimeo\.com|x\.com|twitter\.com|facebook\.com)$/i;

function viaYtDlp(url) {
  if (!existeComando('yt-dlp')) return Promise.resolve(null);
  return new Promise(resolve => {
    execFile('yt-dlp', ['-J', '--skip-download', '--no-warnings', '--no-playlist', url],
      { timeout: 30000, windowsHide: true, maxBuffer: 32 * 1024 * 1024, encoding: 'utf8' }, (erro, saida) => {
        if (erro) return resolve(null);
        try {
          const d = JSON.parse(saida);
          resolve({
            titulo: d.title || '', autor: d.uploader || d.channel || '',
            texto: [d.description, d.tags?.length ? 'Tags: ' + d.tags.join(', ') : '', d.duration ? `Duração: ${Math.round(d.duration)}s` : '']
              .filter(Boolean).join('\n').slice(0, 6000)
          });
        } catch { resolve(null); }
      });
  });
}

async function viaOembed(url, host) {
  const alvo = /tiktok\.com$/i.test(host) ? `https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`
    : /(youtube\.com|youtu\.be)$/i.test(host) ? `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}` : '';
  if (!alvo) return null;
  try {
    const r = await fetch(alvo, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const d = await r.json();
    return { titulo: d.title || '', autor: d.author_name || '', texto: '' };
  } catch { return null; }
}

async function viaHtml(url) {
  /* segue até 5 redirecionamentos, conferindo cada destino (um site não pode mandar para a rede de casa) */
  let r, atual = url;
  for (let i = 0; i < 6; i++) {
    r = await fetch(atual, {
      signal: AbortSignal.timeout(12000), redirect: 'manual',
      headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36', 'accept-language': 'pt-BR,pt;q=0.9,en;q=0.8' }
    });
    const destino = r.status >= 300 && r.status < 400 && r.headers.get('location');
    if (!destino) break;
    atual = new URL(destino, atual).href;
    if (!/^https?:/.test(atual) || await enderecoInterno(new URL(atual).hostname)) throw new Error('o link redireciona para a rede interna');
  }
  if (!r.ok) throw new Error(`a página respondeu ${r.status}`);
  const tipo = r.headers.get('content-type') || '';
  const bruto = (await r.text()).slice(0, 1500000);
  if (!/html|xml/i.test(tipo)) return { titulo: '', autor: '', texto: bruto.slice(0, 8000) };
  const titulo = meta(bruto, 'og:title') || decodificar(bruto.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] || '').trim();
  const descricao = meta(bruto, 'og:description') || meta(bruto, 'description');
  const corpo = bruto
    .replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|br|tr|section|article)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  const texto = decodificar(corpo).replace(/[ \t\r\f\v]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
  return { titulo, autor: '', texto: [descricao, texto].filter(Boolean).join('\n').slice(0, 9000) };
}

/* Lê um link e devolve { url, titulo, autor, texto } ou { url, erro }.
   Vídeos usam yt-dlp (descrição, tags) e oEmbed; o resto lê o HTML da página. */
/* links são lidos só na internet aberta: nada de rede de casa, do PC ou do Docker */
async function enderecoInterno(nome) {
  const h = nome.replace(/^\[|\]$/g, '').toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.internal') || h.endsWith('.local')) return true;
  let ips;
  try { ips = await require('node:dns').promises.lookup(h, { all: true }); } catch { return false; }
  return ips.some(({ address: a }) => /^(127\.|10\.|192\.168\.|169\.254\.|0\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a)
    || /^(::1?$|f[cd]|fe[89ab]|::ffff:(127|10|192\.168|169\.254)\.)/i.test(a));
}

async function lerLink(url) {
  let u;
  try { u = new URL(url); } catch { return { url, erro: 'endereço inválido' }; }
  if (!/^https?:$/.test(u.protocol)) return { url, erro: 'só http e https' };
  const host = u.hostname.replace(/^www\./, '');
  try {
    if (await enderecoInterno(u.hostname)) return { url, erro: 'endereço da rede interna não é lido' };
    if (SITE_VIDEO.test(host)) {
      const [yt, oe] = await Promise.all([viaYtDlp(url), viaOembed(url, host)]);
      const junto = { titulo: yt?.titulo || oe?.titulo || '', autor: yt?.autor || oe?.autor || '', texto: yt?.texto || '' };
      if (junto.titulo || junto.texto) return { url, ...junto };
    }
    return { url, ...(await viaHtml(url)) };
  } catch (e) {
    return { url, erro: String(e.message || e).slice(0, 120) };
  }
}
const linksDoTexto = texto => [...new Set(String(texto).match(/https?:\/\/[^\s<>"')\]]+/gi) || [])].slice(0, 3);

module.exports = { carregarConfigIa, chaveDe, dadosDiagnostico, explicarErro, perguntarIa, extrairJson, motoresDisponiveis, lerLink, linksDoTexto, statusMotores, salvarConfigIa, testarMotor, listarModelos };
