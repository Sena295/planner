/* Transcrição de voz com Whisper (faster-whisper), com o modelo sempre carregado.
   O navegador manda o áudio em trechos de ~10 s enquanto você fala; cada trecho
   entra numa fila e é transcrito em segundo plano, então ao parar de falar só
   falta o último. Se o Whisper não existir aqui, a Captura usa o ditado do navegador. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');

const SCRIPT = path.join(__dirname, 'transcrever.py');
const OCIOSO = 30 * 60000;   /* desliga o modelo depois de 30 min sem uso, para liberar memória */
const existe = p => { try { return fs.statSync(p).isFile() || fs.statSync(p).isDirectory(); } catch { return false; } };

function acharPython() {
  const candidatos = [process.env.WHISPER_PYTHON, 'D:\\Yuno\\yuno\\.venv-voice\\Scripts\\python.exe', '/opt/whisper/bin/python'].filter(Boolean);
  for (const c of candidatos) if (existe(c)) return c;
  return process.platform === 'win32' ? 'py' : 'python3';
}
function acharModelo() {
  if (process.env.WHISPER_MODELO) return process.env.WHISPER_MODELO;
  const pasta = ['base', 'small'].map(m => `D:\\Yuno\\models\\Speech\\faster-whisper-${m}`).find(existe);
  return pasta || 'small';
}

/* ---------- Na nuvem: o Gemini transcreve (não há Whisper na Vercel) ---------- */
const armazem = require('./armazem.cjs');
const chaveGemini = () => { try { return require('./ia-motores.cjs').chaveDe('gemini'); } catch { return ''; } };
const MODELO_VOZ_NUVEM = process.env.GEMINI_VOZ_MODELO || 'gemini-3.5-flash';
async function transcreverGemini(dados, tipo, dica, anterior) {
  const chave = chaveGemini();
  if (!chave) return { ok: false, erro: 'Falta a chave do Gemini para transcrever a voz.' };
  const instrucao = 'Transcreva este áudio em português do Brasil, palavra por palavra, sem comentar nem resumir. '
    + 'Responda só com o texto falado; se não houver fala, responda vazio.'
    + (dica ? `
Palavras que podem aparecer: ${dica.slice(0, 400)}` : '')
    + (anterior ? `
Trecho anterior (só para contexto, não repita): ${anterior.slice(-300)}` : '');
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODELO_VOZ_NUVEM}:generateContent`, {
    method: 'POST', signal: AbortSignal.timeout(60000),
    headers: { 'content-type': 'application/json', 'x-goog-api-key': chave },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: instrucao }, { inline_data: { mime_type: String(tipo || 'audio/webm').split(';')[0], data: dados.toString('base64') } }] }],
      generationConfig: { temperature: 0 }
    })
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, erro: String(d?.error?.message || `Gemini respondeu ${r.status}`).slice(0, 200) };
  const texto = (d.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
  return { ok: true, texto, motor: `Gemini (${MODELO_VOZ_NUVEM})` };
}

let disponivelCache = null;
function disponivel() {
  if (armazem.NUVEM) return !!chaveGemini();
  if (disponivelCache !== null) return disponivelCache;
  try {
    execFileSync(acharPython(), ['-I', '-c', 'import faster_whisper'], { stdio: 'pipe', windowsHide: true, timeout: 60000 });
    disponivelCache = true;
  } catch { disponivelCache = false; }
  return disponivelCache;
}
const nomeModelo = () => armazem.NUVEM ? `Gemini (${MODELO_VOZ_NUVEM})` : `Whisper ${path.basename(acharModelo()).replace('faster-whisper-', '')}`;

/* ---------- Processo do modelo ---------- */
let filho = null, pronto = null, resto = '', seq = 0, ociosoTimer = null;
const esperando = new Map();

function encerrar(motivo) {
  esperando.forEach(({ reject }) => reject(new Error(motivo)));
  esperando.clear();
  try { filho?.kill(); } catch { }
  filho = null; pronto = null; resto = '';
}
function iniciar() {
  if (pronto) return pronto;
  pronto = new Promise((resolve, reject) => {
    filho = spawn(acharPython(), ['-I', SCRIPT, '--servidor', acharModelo()], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    filho.stdout.setEncoding('utf8');
    filho.stdout.on('data', parte => {
      resto += parte;
      let i;
      while ((i = resto.indexOf('\n')) >= 0) {
        const linha = resto.slice(0, i).trim();
        resto = resto.slice(i + 1);
        if (!linha) continue;
        let msg;
        try { msg = JSON.parse(linha); } catch { continue; }
        if ('pronto' in msg) { msg.pronto ? resolve() : reject(new Error(msg.erro || 'Whisper não carregou.')); continue; }
        const p = esperando.get(msg.id);
        if (p) { esperando.delete(msg.id); p.resolve(msg); }
      }
    });
    filho.stderr.on('data', () => { });   /* avisos do ctranslate2; os erros reais voltam no JSON */
    filho.on('exit', () => { reject(new Error('Whisper encerrou.')); encerrar('O Whisper encerrou no meio da transcrição.'); });
  });
  pronto.catch(() => { pronto = null; });
  return pronto;
}

const EXT = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3' };

/* Transcreve um trecho de áudio. Devolve { ok, texto, segundos } ou { ok:false, erro }. */
/* registro de cada trecho em dados/voz.log, para diagnosticar a captura de voz (sem guardar o texto falado) */
const ARQUIVO_LOG = path.join(__dirname, '..', 'dados', 'voz.log');
function registrar(info) {
  if (armazem.NUVEM) return;   /* na nuvem o disco é só leitura */
  try {
    fs.mkdirSync(path.dirname(ARQUIVO_LOG), { recursive: true });
    fs.appendFileSync(ARQUIVO_LOG, JSON.stringify({ quando: new Date().toISOString(), ...info }) + '\n');
    const linhas = fs.readFileSync(ARQUIVO_LOG, 'utf8').split('\n').filter(Boolean);
    if (linhas.length > 400) fs.writeFileSync(ARQUIVO_LOG, linhas.slice(-300).join('\n') + '\n');
  } catch { }
}
function ultimosRegistros(n = 30) {
  try { return fs.readFileSync(ARQUIVO_LOG, 'utf8').split('\n').filter(Boolean).slice(-n).map(l => JSON.parse(l)); } catch { return []; }
}

async function transcreverTrecho(dados, tipo = 'audio/webm', dica = '', anterior = '') {
  const inicio = Date.now();
  const r = await transcreverTrechoSemLog(dados, tipo, dica, anterior);
  registrar({ bytes: dados.length, tipo: String(tipo).split(';')[0], ok: !!r.ok, ms: Date.now() - inicio, duracao: r.duracao || 0, caracteres: (r.texto || '').length, erro: r.erro || '', motor: r.motor || '' });
  return r;
}

async function transcreverTrechoSemLog(dados, tipo, dica, anterior) {
  if (armazem.NUVEM) {
    try { return await transcreverGemini(dados, tipo, dica, anterior); }
    catch (e) { return { ok: false, erro: String(e.message || e).slice(0, 200) }; }
  }
  if (!disponivel()) return { ok: false, erro: 'Whisper não está instalado neste servidor.' };
  const arquivo = path.join(os.tmpdir(), `sena-voz-${process.pid}-${++seq}.${EXT[String(tipo).split(';')[0]] || 'webm'}`);
  fs.writeFileSync(arquivo, dados);
  clearTimeout(ociosoTimer);
  try {
    await iniciar();
    const id = `t${seq}`;
    const resposta = await new Promise((resolve, reject) => {
      esperando.set(id, { resolve, reject });
      filho.stdin.write(JSON.stringify({ id, audio: arquivo, dica: dica.slice(0, 400), anterior: anterior.slice(-300) }) + '\n');
      setTimeout(() => { if (esperando.delete(id)) reject(new Error('A transcrição demorou demais.')); }, 240000);
    });
    return { ...resposta, motor: nomeModelo() };
  } catch (e) {
    return { ok: false, erro: String(e.message || e).slice(0, 200) };
  } finally {
    fs.rm(arquivo, () => { });
    ociosoTimer = setTimeout(() => encerrar('ocioso'), OCIOSO);
  }
}

/* aquece o modelo quando você abre a Captura, para o primeiro trecho não esperar o carregamento */
function aquecer() { if (!armazem.NUVEM && disponivel()) iniciar().catch(() => { }); }

module.exports = { transcreverTrecho, disponivel, nomeModelo, aquecer, ultimosRegistros };
