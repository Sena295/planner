/* ============================================================
   Sena Planner — Captura
   Você fala, cola um link ou joga um contexto solto. O agente
   entende e monta sozinho abas, projetos, tarefas e blocos.
   Tudo o que ele cria fica registrado e pode ser desfeito.
   ============================================================ */
const projectStatusClass = { Nova: 'blue', 'Em andamento': 'purple', Pausado: 'amber', 'Concluída': 'green' };
const CAP_ORIGEM = { voz: ['mic', 'Ditado'], texto: ['text', 'Texto'], link: ['link', 'Link'], agente: ['sparkle', 'Pedido ao agente'], agentes: ['bot', 'Agentes'], nota: ['note', 'Nota'], atlas: ['bot', 'Atlas'] };
const CAP_EXEMPLOS = [
  'Oferta de low ticket: quero três frentes, projeto professores, projeto consultoria e projeto mentoria rápida',
  'Quero um vídeo viral pro TikTok explicando como se constrói uma ponte, em estilo desenho, sem cara de IA',
  'Organizar a mudança de apartamento até o fim do mês'
];
const normNome = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

let capRascunho = '';
let capPensando = false;
let capEtapa = '';
let capMotor = null;              /* { ia, modelo, motores } do servidor; null = ainda não consultado */
let capAbertas = new Set();       /* capturas com o texto original expandido */
const projetosAbertos = new Set(); /* cartões de projeto mostrando todas as tarefas */

/* ---------- Voz: duas transcrições do mesmo áudio ----------
   1. Ditado do navegador (Chrome/Edge): aparece na hora, enquanto você fala.
   2. Gravação em trechos de ~10 s enviada ao Whisper no servidor: bem mais
      precisa com fala rápida e palavras cortadas, transcrita em segundo plano.
   Ao parar, a IA recebe as duas e fica com o sentido mais provável. */
const Reconhecimento = window.SpeechRecognition || window.webkitSpeechRecognition;
/* trechos curtos (a partir de 3,5 s) para o texto do Whisper aparecer enquanto você fala */
const TRECHO_MS = 10000, TRECHO_MIN = 3500, TRECHO_MAX = 15000;
const PARADA_AUTO_MS = 2500;   /* silêncio depois de falar que encerra sozinho */
const NIVEL_FALA = 0.02;       /* volume (RMS) que conta como fala */
let ditado = null;   /* { alvo, base, finais, ouvindo, inicio, aoParar, rec, gravacao, finalizando, st } */
let ditadoRelogio = null;
const podeGravar = () => !!(capMotor?.voz?.whisper && navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
const temVozAlguma = () => !!Reconhecimento || !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

/* vocabulário de dica para o Whisper: nomes das suas abas e projetos */
const dicaVoz = () => [...areaTabs('pessoal'), ...areaTabs('trabalho')].map(t => t.name)
  .concat(state.projects.map(p => p.name)).join(', ').slice(0, 380);

/* texto na caixa: o que o navegador ouviu; se o navegador falhar, o que o Whisper já transcreveu */
function escreverDitado() {
  if (!ditado) return;
  const d = ditado;
  const navegador = (d.finais + (d.parcial || '')).trim();
  const whisper = (d.whisperTextos || []).filter(Boolean).join(' ').trim();
  const corpo = navegador.length >= whisper.length * 0.6 && navegador ? navegador : (whisper || navegador);
  const texto = (d.base + corpo).replace(/\s+/g, ' ').trimStart();
  const el = $('#' + d.alvo);
  if (el) { el.value = texto; el.scrollTop = el.scrollHeight; }
  guardarRascunho(d.alvo, texto);
}
function guardarRascunho(alvo, texto) {
  if (alvo === 'capInput') capRascunho = texto;
  if (alvo === 'noteInput') notaRascunho = texto;
}

/* ---------- Linha de estado da voz: nada falha calado ---------- */
function statusVoz(d, mudanca) {
  d.st = { ...(d.st || {}), ...mudanca };
  const el = $(`[data-voz-status="${d.alvo}"]`);
  if (!el) return;
  const s = d.st;
  const pedaco = (classe, texto) => `<span class="vs ${classe}">${texto}</span>`;
  const partes = [];
  if (s.trocando) partes.push(pedaco('', `${icon('refresh')}${esc(s.trocando)}`));
  partes.push(s.mic === 'ok' ? pedaco(s.semSom ? 'erro' : 'ok', `${icon('mic')}${esc(s.micNome || 'Microfone ok')}`) : s.mic === 'bloqueado' ? pedaco('erro', `${icon('alert')}Microfone bloqueado: libere no cadeado da barra de endereço`)
    : s.mic === 'sem' ? pedaco('erro', `${icon('alert')}Nenhum microfone encontrado`) : pedaco('', `${icon('mic')}Pedindo o microfone…`));
  if (s.semSom) partes.push(pedaco('erro', `${icon('alert')}Não chega som deste microfone. Escolha outro na lista ao lado`));
  partes.push(s.nav === 'ouvindo' ? pedaco('ok', 'Ditado ao vivo: ouvindo') : s.nav === 'indisponivel' ? pedaco('', 'Ditado ao vivo: não existe neste navegador')
    : s.nav ? pedaco('erro', `Ditado ao vivo: ${esc(s.nav)}`) : '');
  if (s.whisper) partes.push(pedaco(s.whisperErro ? 'erro' : 'ok', esc(s.whisper)));
  if (s.auto) partes.push(pedaco('', esc(s.auto)));
  /* a lista de microfones fica fora da parte redesenhada, para não fechar enquanto você escolhe */
  if (!el.querySelector('.vs-linha')) el.innerHTML = `<span class="vs-linha"></span><label class="vs-mic hidden"><span>Microfone</span><select data-voz-mic="${d.alvo}"></select></label>`;
  el.querySelector('.vs-linha').innerHTML = `<i class="vs-nivel"><b style="width:${Math.round((s.nivel || 0) * 100)}%"></b></i>${partes.join('')}`;
  const caixaMic = el.querySelector('.vs-mic'), lista = el.querySelector('select');
  const chave = JSON.stringify([s.mics, s.micId]);
  if (s.mics?.length > 1 && lista.dataset.chave !== chave) {
    lista.innerHTML = s.mics.map(m => `<option value="${esc(m.deviceId)}" ${m.deviceId === s.micId ? 'selected' : ''}>${esc(m.label || 'Microfone')}</option>`).join('');
    lista.dataset.chave = chave;
  }
  caixaMic.classList.toggle('hidden', !(s.mics?.length > 1));
  el.classList.remove('hidden');
}

/* ---------- Qual microfone: o navegador pode pegar um diferente do que você usa ---------- */
const MIC_CHAVE = 'sena-mic';
function micEscolhido() { try { return localStorage.getItem(MIC_CHAVE) || ''; } catch (e) { return ''; } }
function guardarMic(id) { try { if (id) localStorage.setItem(MIC_CHAVE, id); else localStorage.removeItem(MIC_CHAVE); } catch (e) { /* sem armazenamento */ } }
async function abrirMicrofone(deviceId = micEscolhido()) {
  const base = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };
  try { return await navigator.mediaDevices.getUserMedia({ audio: deviceId ? { ...base, deviceId: { exact: deviceId } } : base }); }
  catch (e) {
    /* o escolhido sumiu (fone desligado): volta para o padrão */
    if (deviceId && e.name !== 'NotAllowedError') { guardarMic(''); return navigator.mediaDevices.getUserMedia({ audio: base }); }
    throw e;
  }
}
async function listarMics() {
  try { return (await navigator.mediaDevices.enumerateDevices()).filter(m => m.kind === 'audioinput' && m.deviceId); } catch (e) { return []; }
}
/* id do microfone que está de fato aberto (o "padrão" aparece com o id real nas configurações da trilha) */
function idDoStream(stream, mics) {
  const trilha = stream.getAudioTracks?.()[0];
  const id = trilha?.getSettings?.().deviceId || '';
  return mics.some(m => m.deviceId === id) ? id : (mics.find(m => m.label === trilha?.label)?.deviceId || id);
}
/* microfone e ditado falharam os dois: encerra e deixa o aviso na tela */
function verificarFalhaTotal(d) {
  const semMic = ['bloqueado', 'sem'].includes(d.st?.mic);
  const semNav = d.semNavegador || !Reconhecimento;
  if (ditado === d && d.ouvindo && semMic && semNav) {
    d.manterStatus = true;
    pararDitado(true);
    toast(d.st.mic === 'sem' ? 'Nenhum microfone encontrado neste computador.' : 'O microfone está bloqueado. Clique no cadeado da barra de endereço e permita o microfone.');
  }
}
const ERROS_DITADO = {
  'not-allowed': 'microfone bloqueado', 'service-not-allowed': 'serviço bloqueado pelo navegador', network: 'sem conexão com o serviço de ditado',
  'audio-capture': 'não conseguiu usar o microfone', 'language-not-supported': 'português não suportado aqui'
};

function ligarNavegador(d) {
  if (!Reconhecimento) { d.fimNavegador = Promise.resolve(''); statusVoz(d, { nav: 'indisponivel' }); return; }
  const rec = new Reconhecimento();
  rec.lang = 'pt-BR';
  rec.continuous = true;
  rec.interimResults = true;
  rec.maxAlternatives = 1;
  d.rec = rec;
  let terminar;
  d.fimNavegador = new Promise(r => { terminar = r; });
  rec.onstart = () => { if (ditado === d) statusVoz(d, { nav: 'ouvindo' }); };
  rec.onresult = e => {
    if (ditado !== d) return;
    let parcial = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const trecho = e.results[i][0].transcript;
      if (e.results[i].isFinal) d.finais += trecho.trim() + ' ';
      else parcial += trecho;
    }
    d.parcial = parcial;
    d.ultimaFala = Date.now();
    d.falou = true;
    escreverDitado();
  };
  rec.onerror = e => {
    if (e.error === 'no-speech' || e.error === 'aborted') return;   /* silêncio: normal, ele volta a ouvir */
    d.semNavegador = true;
    statusVoz(d, { nav: ERROS_DITADO[e.error] || e.error });
    /* o estado do microfone vem só da gravação: o ditado pode ser bloqueado e a gravação funcionar */
    verificarFalhaTotal(d);
  };
  /* o Chrome encerra sozinho depois de um silêncio: enquanto você não manda parar, ele volta a ouvir */
  rec.onend = () => {
    if (d.ouvindo && !d.semNavegador) { try { rec.start(); return; } catch (e) { /* já reiniciando */ } }
    terminar((d.finais + (d.parcial || '')).trim());
  };
  try { rec.start(); } catch (e) { statusVoz(d, { nav: 'não iniciou' }); terminar(''); }
}

async function ligarGravacao(d) {
  if (!navigator.mediaDevices?.getUserMedia) { statusVoz(d, { mic: 'sem' }); return; }
  let stream;
  try {
    stream = await abrirMicrofone(d.micId ?? micEscolhido());
  } catch (e) {
    statusVoz(d, { mic: e.name === 'NotFoundError' ? 'sem' : 'bloqueado' });
    verificarFalhaTotal(d);
    return;
  }
  if (ditado !== d || !d.ouvindo) { stream.getTracks().forEach(t => t.stop()); return; }
  const mics = await listarMics();
  const micId = idDoStream(stream, mics);
  d.micAtual = micId;
  (d.tentados ||= []).push(micId);
  statusVoz(d, { mic: 'ok', micNome: stream.getAudioTracks?.()[0]?.label || 'Microfone padrão', micId, mics: mics.map(m => ({ deviceId: m.deviceId, label: m.label })) });
  const comWhisper = podeGravar();
  const g = { stream, partes: [], prontos: 0, pico: 0, abriu: Date.now() };
  let fechar;
  g.fim = new Promise(r => { fechar = r; });
  const tipo = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported?.(t)) || '';
  /* cada trecho é um arquivo completo: para e recomeça o gravador */
  const novoTrecho = () => {
    if (!comWhisper) return;
    const rec = new MediaRecorder(stream, tipo ? { mimeType: tipo, audioBitsPerSecond: 64000 } : undefined);
    const pedacos = [];
    let teveFala = false;
    rec.ondataavailable = e => { if (e.data.size) pedacos.push(e.data); };
    rec.onstop = () => {
      const blob = new Blob(pedacos, { type: (rec.mimeType || tipo || 'audio/webm').split(';')[0] });
      /* trecho só de silêncio não vai ao Whisper (evita frases inventadas e espera à toa).
         Se o medidor não ouve nada, ele pode estar errado: o Whisper decide. */
      if (blob.size > 3000 && !d.cancelado && (teveFala || g.pico < 0.004)) g.partes.push(enviarTrecho(d, g, blob, g.partes.length));
      if (d.ouvindo) novoTrecho();
      else fecharGravacao();
    };
    rec.start();
    g.rec = rec;
    g.marcarFala = () => { teveFala = true; };
    g.inicioTrecho = Date.now();
    g.silencio = 0;
  };
  const fecharGravacao = () => {
    clearInterval(g.vigia);
    try { g.fonte?.disconnect(); } catch (e) { /* já solto */ }
    if (g.ctx && g.ctx !== d.ctxPassado) g.ctx.close().catch(() => { });
    stream.getTracks().forEach(t => t.stop());
    fechar();
  };
  g.fecharSemWhisper = fecharGravacao;
  /* vigia o volume: medidor, aviso de "sem som", corte nos silêncios e parada automática */
  try {
    /* criado no clique do Falar (iniciarDitado): fora do clique o Chrome pode deixar o áudio suspenso */
    const ctx = d.ctx || new (window.AudioContext || window.webkitAudioContext)();
    ctx.resume?.().catch(() => { });
    const analisador = ctx.createAnalyser();
    analisador.fftSize = 1024;
    g.fonte = ctx.createMediaStreamSource(stream);
    g.fonte.connect(analisador);
    const amostras = new Float32Array(analisador.fftSize);
    g.ctx = ctx;
    g.vigia = setInterval(() => {
      if (ditado !== d || !d.ouvindo) return;
      analisador.getFloatTimeDomainData(amostras);
      const rms = Math.sqrt(amostras.reduce((n, v) => n + v * v, 0) / amostras.length);
      const nivel = Math.min(1, rms * 14);
      g.pico = Math.max(g.pico, rms);
      if (rms >= NIVEL_FALA) { d.ultimaFala = Date.now(); d.falou = true; g.marcarFala?.(); }
      $$('[data-cap-mic].gravando').forEach(b => b.style.setProperty('--nivel', nivel.toFixed(2)));
      /* medidor parado (áudio suspenso) não é "sem som" */
      const semSom = Date.now() - g.abriu > 3500 && g.pico < 0.004 && (!ctx.state || ctx.state === 'running');
      statusVoz(d, { nivel, semSom, ...(g.pico >= 0.004 ? { trocando: '' } : {}) });
      if (g.pico >= 0.004 && !g.guardou) { g.guardou = true; if (d.micAtual) guardarMic(d.micAtual); }
      if (semSom && !g.trocou && !d.falou) { g.trocou = true; trocarParaOutroMic(d, mics); }
      if (g.rec?.state === 'recording') {
        g.silencio = rms < 0.012 ? g.silencio + 100 : 0;
        const decorrido = Date.now() - g.inicioTrecho;
        if ((decorrido >= TRECHO_MIN && g.silencio >= 350) || decorrido >= TRECHO_MAX) g.rec.stop();
      }
      verificarParadaAuto(d);
    }, 100);
  } catch (e) {
    g.vigia = setInterval(() => { if (g.rec?.state === 'recording' && Date.now() - g.inicioTrecho >= TRECHO_MS) g.rec.stop(); }, 250);
  }
  d.gravacao = g;
  if (comWhisper) { statusVoz(d, { whisper: 'Whisper: pronto' }); novoTrecho(); }
}

/* "Organizar sozinho quando eu parar de falar": depois de falar, um silêncio encerra sozinho */
function verificarParadaAuto(d) {
  if (state.capturaAutoVoz === false || !d.falou || !d.ultimaFala || d.finalizando) return;
  const calado = Date.now() - d.ultimaFala;
  if (calado >= 1000) statusVoz(d, { auto: `Encerrando em ${Math.max(0, Math.ceil((PARADA_AUTO_MS - calado) / 1000))} s se continuar em silêncio` });
  else if (d.st?.auto) statusVoz(d, { auto: '' });
  if (calado >= PARADA_AUTO_MS) pararDitado();
}

/* manda o trecho ao Whisper; espera o anterior para passar o fim dele como contexto.
   O texto de cada trecho já aparece na caixa assim que volta. */
function enviarTrecho(d, g, blob, i) {
  const anterior = g.partes[i - 1] || Promise.resolve('');
  statusVoz(d, { whisper: `Whisper: transcrevendo ${i + 1}º trecho…` });
  return anterior.then(async textoAnterior => {
    let texto = '';
    try {
      const r = await fetch(`/api/voz/trecho?dica=${encodeURIComponent(dicaVoz())}&anterior=${encodeURIComponent(textoAnterior.slice(-300))}`,
        { method: 'POST', headers: { 'Content-Type': blob.type }, body: blob });
      const dados = await r.json();
      if (dados.ok) { texto = dados.texto || ''; statusVoz(d, { whisper: `Whisper: ${i + 1} ${i ? 'trechos' : 'trecho'} prontos`, whisperErro: false }); }
      else statusVoz(d, { whisper: `Whisper falhou: ${dados.erro || 'sem resposta'}`, whisperErro: true });
    } catch (e) { statusVoz(d, { whisper: 'Whisper: servidor fora do ar', whisperErro: true }); }
    (d.whisperTextos ||= [])[i] = texto;
    if (texto) { d.falou = true; escreverDitado(); }
    g.prontos++;
    atualizarBotoesDitado();
    return texto;
  });
}

/* troca de microfone sem perder nada: encerra este ditado (ainda vazio) e começa outro no microfone novo */
function trocarMicrofone(d, micId, aviso) {
  if (ditado !== d || !d.ouvindo) return;
  const { alvo, aoParar, ctx } = d;
  const tentados = [...(d.tentados || [])];
  d.ctxPassado = ctx;
  pararDitado(true);
  iniciarDitado(alvo, aoParar, { micId, tentados, ctx, trocando: aviso });
}
/* sem som no microfone aberto: tenta sozinho um que ainda não foi tentado */
function trocarParaOutroMic(d, mics) {
  const atual = mics.find(m => m.deviceId === d.micAtual)?.label || '';
  const proximo = mics.find(m => !['default', 'communications'].includes(m.deviceId) && !(d.tentados || []).includes(m.deviceId) && !(m.label && atual.includes(m.label)));
  if (proximo) trocarMicrofone(d, proximo.deviceId, `Sem som no ${atual || 'microfone padrão'}. Tentando ${proximo.label || 'outro microfone'}…`);
}

function iniciarDitado(alvo, aoParar, opcoes = {}) {
  if (!temVozAlguma()) {
    toast('Este navegador não tem ditado. Use Chrome ou Edge, ou o ditado do Windows (Win + H).');
    return;
  }
  if (ditado) pararDitado(true);
  const base = ($('#' + alvo)?.value || '').trim();
  const d = { alvo, base: base ? base + ' ' : '', finais: '', parcial: '', ouvindo: true, inicio: Date.now(), aoParar, whisperTextos: [], micId: opcoes.micId, tentados: opcoes.tentados };
  /* o áudio nasce aqui, dentro do clique, para o Chrome não deixar suspenso */
  try { d.ctx = opcoes.ctx || new (window.AudioContext || window.webkitAudioContext)(); d.ctx.resume?.().catch(() => { }); } catch (e) { d.ctx = null; }
  ditado = d;
  statusVoz(d, { mic: '', trocando: opcoes.trocando || '' });
  /* o motor de voz pode não ter sido consultado ainda (captura rápida aberta de outra tela) */
  (capMotor ? Promise.resolve() : consultarMotor()).then(() => { if (ditado === d && d.ouvindo) ligarGravacao(d); });
  ligarNavegador(d);
  clearInterval(ditadoRelogio);
  ditadoRelogio = setInterval(() => { atualizarBotoesDitado(); if (ditado === d && !d.gravacao) verificarParadaAuto(d); }, 500);
  atualizarBotoesDitado();
}

/* para de ouvir e junta as duas transcrições; cancelar descarta tudo */
async function pararDitado(cancelar) {
  const d = ditado;
  if (!d || !d.ouvindo) return;
  d.ouvindo = false;
  if (cancelar) { d.aoParar = null; d.cancelado = true; }
  try { d.rec?.stop(); } catch (e) { /* já parado */ }
  const g = d.gravacao;
  if (g?.rec?.state === 'recording') g.rec.stop();
  else g?.fecharSemWhisper?.();
  if (!g && d.ctx && d.ctx !== d.ctxPassado) d.ctx.close().catch(() => { });
  d.finalizando = true;
  statusVoz(d, { auto: '' });
  atualizarBotoesDitado();
  const navegador = await Promise.race([d.fimNavegador, new Promise(r => setTimeout(() => r((d.finais + d.parcial).trim()), 2500))]);
  let whisper = '';
  if (g && !cancelar) {
    await g.fim;
    whisper = (await Promise.all(g.partes)).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  }
  if (ditado === d) ditado = null;
  clearInterval(ditadoRelogio);
  atualizarBotoesDitado();
  const caixa = $(`[data-voz-status="${d.alvo}"]`);
  if (cancelar) { if (!d.manterStatus) caixa?.classList.add('hidden'); return; }
  const melhor = whisper || navegador;
  if (!melhor) {
    statusVoz(d, { auto: d.st?.semSom ? '' : 'Não entendi nada. Fale um pouco mais perto do microfone e tente de novo.' });
    return;
  }
  caixa?.classList.add('hidden');
  const texto = (d.base + melhor).trim();
  const el = $('#' + d.alvo);
  if (el) el.value = texto;
  guardarRascunho(d.alvo, texto);
  d.aoParar?.(texto, { whisper: whisper ? d.base + whisper : '', navegador: navegador ? d.base + navegador : '' });
}

function atualizarBotoesDitado() {
  $$('[data-cap-mic]').forEach(btn => {
    const ativo = !!ditado && ditado.alvo === btn.dataset.capMic;
    const seg = ativo ? Math.floor((Date.now() - ditado.inicio) / 1000) : 0;
    const g = ativo ? ditado.gravacao : null;
    btn.classList.toggle('gravando', ativo && !ditado.finalizando);
    btn.disabled = ativo && !!ditado.finalizando;
    btn.innerHTML = !ativo ? `${icon('mic')}<span>Falar</span>`
      : ditado.finalizando ? `${icon('refresh')}<span>Transcrevendo${g ? ` ${g.prontos}/${g.partes.length}` : '…'}</span>`
        : `${icon('stop')}<span>Parar · ${pad(Math.floor(seg / 60))}:${pad(seg % 60)}</span>`;
    btn.title = g ? 'Gravando para o Whisper e ditando no navegador' : 'Ditando no navegador';
    btn.setAttribute('aria-pressed', String(ativo));
  });
}
function alternarDitado(alvo) {
  if (ditado && ditado.alvo === alvo) { pararDitado(); return; }
  /* na nota, o ditado só escreve: você revisa e salva (e o Planner ainda oferece virar tarefa) */
  if (alvo === 'noteInput') { iniciarDitado(alvo, () => renderNoteDetection()); return; }
  iniciarDitado(alvo, (texto, transcricoes) => {
    if (state.capturaAutoVoz !== false && texto.length > 8) {
      if (alvo === 'capQuickInput') closeDialog();
      capturar(texto, 'voz', transcricoes);
    }
  });
}

/* ---------- Contexto enviado à IA ---------- */
function contextoCaptura() {
  const abas = ['pessoal', 'trabalho'].flatMap(area => areaTabs(area).map(tab => ({
    area, nome: tab.name,
    projetos: projectsOfTab(tab.id).map(p => ({ nome: p.name, status: p.status, tarefas: tasksOfProject(p.id).slice(0, 20).map(t => t.title) })),
    tarefasSoltas: tasksOfTab(tab.id).filter(t => !t.projectId && t.status !== 'Concluída').slice(0, 12).map(t => t.title)
  })));
  return { hoje: todayISO(), diaSemana: WEEK_LONG[new Date().getDay()], usuario: 'Sena', abas };
}

async function consultarMotor() {
  try {
    const r = await fetch('/api/ia/status', { cache: 'no-store' });
    capMotor = r.ok ? await r.json() : { ia: false };
    if (capMotor.voz?.whisper) fetch('/api/voz/aquecer', { method: 'POST' }).catch(() => { });
  } catch (e) { capMotor = { ia: false, semServidor: true }; }
  if (state.area === 'captura' && !capPensando) renderCaptura();
}

/* ---------- Plano: limpeza do que a IA devolve ---------- */
const textoLimpo = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
function normalizarTarefa(t) {
  if (!t || typeof t !== 'object') return null;
  const titulo = textoLimpo(t.titulo || t.title, 120);
  if (!titulo) return null;
  return {
    titulo, descricao: String(t.descricao || t.description || '').trim().slice(0, 3000),
    prioridade: PRIORITIES.includes(t.prioridade) ? t.prioridade : 'Média',
    prazo: isValidISODate(t.prazo) ? t.prazo : '',
    hora: /^([01]\d|2[0-3]):[0-5]\d$/.test(t.hora || '') ? t.hora : '',
    categoria: textoLimpo(t.categoria, 30),
    estimativa: Math.min(960, Math.max(0, Math.round(Number(t.estimativaMin) || 0))),
    dica: textoLimpo(t.dica, 300),
    dependeDe: textoLimpo(t.dependeDe, 120)
  };
}
function normalizarPlano(p) {
  const abas = (Array.isArray(p?.abas) ? p.abas : []).slice(0, 4).map(a => ({
    area: a?.area === 'pessoal' ? 'pessoal' : 'trabalho',
    nome: textoLimpo(a?.nome, 40) || 'Nova captura',
    icone: TAB_ICONS.includes(a?.icone) ? a.icone : 'layers',
    projetos: (Array.isArray(a?.projetos) ? a.projetos : []).slice(0, 8).map(pr => ({
      nome: textoLimpo(pr?.nome, 70), descricao: String(pr?.descricao || '').trim().slice(0, 600),
      prioridade: PRIORITIES.includes(pr?.prioridade) ? pr.prioridade : 'Média',
      status: PROJECT_STATUSES.includes(pr?.status) ? pr.status : 'Nova',
      dicas: (Array.isArray(pr?.dicas) ? pr.dicas : []).map(d => textoLimpo(d, 300)).filter(Boolean).slice(0, 6),
      riscos: textoLimpo(pr?.riscos, 300),
      tarefas: (Array.isArray(pr?.tarefas) ? pr.tarefas : []).map(normalizarTarefa).filter(Boolean).slice(0, 14)
    })).filter(pr => pr.nome),
    tarefas: (Array.isArray(a?.tarefas) ? a.tarefas : []).map(normalizarTarefa).filter(Boolean).slice(0, 14),
    blocos: (Array.isArray(a?.blocos) ? a.blocos : []).slice(0, 8).map(b => {
      const tipo = ['text', 'list', 'checklist', 'link', 'quote'].includes(b?.tipo) ? b.tipo : 'text';
      const valor = String(b?.valor ?? '').trim().slice(0, 4000);
      /* link que não é endereço web vira texto, para não quebrar o bloco */
      return { tipo: tipo === 'link' && !/^https?:\/\//i.test(valor) ? 'text' : tipo, titulo: textoLimpo(b?.titulo, 80), valor };
    }).filter(b => b.valor)
  }));
  return { resumo: String(p?.resumo || '').trim().slice(0, 400), abas };
}
const contarPlano = plano => plano.abas.reduce((n, a) => ({
  abas: n.abas + 1, projetos: n.projetos + a.projetos.length,
  tarefas: n.tarefas + a.tarefas.length + a.projetos.reduce((m, p) => m + p.tarefas.length, 0), blocos: n.blocos + a.blocos.length
}), { abas: 0, projetos: 0, tarefas: 0, blocos: 0 });

/* Modo "uma tarefa" (ditado e texto da Captura): o que você disse vira UMA tarefa, com os detalhes na descrição.
   A IA já é instruída assim; isto é a trava para o caso de ela devolver mais de uma. */
const ORIGENS_UMA_TAREFA = ['voz', 'texto', 'link'];
const modoDaCaptura = origem => (ORIGENS_UMA_TAREFA.includes(origem) && state.capturaTarefas !== 'varias') ? 'uma' : 'varias';
function colapsarEmUma(plano) {
  const aba = plano.abas[0];
  if (!aba) return plano;
  const todas = plano.abas.flatMap(a => [...a.projetos.flatMap(p => p.tarefas), ...a.tarefas]);
  if (!todas.length) return plano;
  const [principal, ...resto] = todas;
  if (resto.length) {
    const extras = resto.map(t => `- ${t.titulo}${t.descricao ? ': ' + t.descricao.replace(/\s*\n\s*/g, ' ') : ''}`).join('\n');
    principal.descricao = [principal.descricao, extras].filter(Boolean).join('\n').slice(0, 3000);
  }
  plano.abas = [{ ...aba, projetos: [], tarefas: [principal], blocos: plano.abas.flatMap(a => a.blocos.filter(b => b.tipo === 'link')) }];
  return plano;
}

/* ---------- Sem IA: entendimento local, simples, para não deixar você na mão ---------- */
const PALAVRAS_TRABALHO = /trabalho|cliente|venda|oferta|ticket|neg[óo]cio|conte[úu]do|tiktok|instagram|youtube|reels|v[íi]deo|curso|consultoria|mentoria|lan[çc]amento|marketing|produto|empresa|projeto|reuni/i;
function planoLocal(texto, links = [], modo = 'varias') {
  const limpo = texto.replace(/https?:\/\/\S+/g, ' ').trim();
  const nomeAba = (limpo.match(/\baba\s+(?:chamada\s+|de\s+)?([\p{L}\d][\p{L}\d ]{2,28}?)(?=[,.;:\n]|\s+(?:e|com|para|que)\s|$)/iu)?.[1]
    || limpo.match(/\b(?:oferta|ideia|plano)\s+(?:de\s+|do\s+|da\s+)?([\p{L}\d][\p{L}\d ]{2,24}?)(?=[,.;:\n]|\s+(?:e|com|para|que|eu)\s|$)/iu)?.[1]
    || links.find(l => l.titulo)?.titulo
    || limpo.split(/\s+/).filter(w => w.length > 3).slice(0, 3).join(' ')
    || 'Captura').trim();
  /* uma palavra só: em "projeto alfa amanhã" o nome é "alfa", o resto é data */
  const nomesProjeto = [...new Map([...limpo.matchAll(/\bprojeto\s+(?:de\s+|do\s+|da\s+)?([\p{L}\d]+)/giu)]
    .map(m => [normNome(m[1]), cap(m[1].toLowerCase())])).values()].slice(0, 8);
  /* frase que só anuncia a aba ou os projetos ("Aba X.", "Projeto A e projeto B") não é tarefa */
  const soDeclara = frase => normNome(frase.replace(nomeAba, ' ')
    .replace(/\b(?:aba|projeto)\s+(?:chamada\s+|de\s+|do\s+|da\s+)?[\p{L}\d]+/giu, ' '))
    .replace(/\b(?:e|com|o|a|os|as|um|uma|quero|vou|tenho|teremos|temos)\b/g, '').trim().length < 4;
  const frases = limpo.split(/\n+|;|(?<=[.!?])\s+|\s+(?:e depois|depois|também|tambem)\s+/i).map(s => s.trim()).filter(s => s.length > 6);
  if (modo === 'uma') {
    /* tudo numa tarefa só: o título vem da primeira frase e cada frase vira uma linha nos detalhes */
    const quando = parseWhen(limpo);
    const linhas = frases.filter(f => !soDeclara(f));
    const tarefa = {
      titulo: cap((quando.title || linhas[0] || limpo).slice(0, 80)),
      descricao: linhas.length > 1 ? linhas.map(f => `- ${cap(f)}`).join('\n') : limpo,
      prioridade: /urgente|hoje|agora|prioridade/i.test(limpo) ? 'Alta' : 'Média', prazo: quando.due, hora: quando.time, categoria: 'Captura'
    };
    return {
      resumo: `Anotei numa tarefa só em “${cap(nomeAba)}” (sem IA).`,
      abas: [{ area: PALAVRAS_TRABALHO.test(texto) ? 'trabalho' : 'pessoal', nome: cap(nomeAba), icone: 'layers', projetos: [], tarefas: [tarefa],
        blocos: links.filter(l => !l.erro).map(l => ({ tipo: 'link', titulo: l.titulo || 'Referência', valor: l.url })) }]
    };
  }
  const projetos = nomesProjeto.map(nome => ({ nome: `Projeto ${nome}`, descricao: '', prioridade: 'Média', status: 'Nova', tarefas: [] }));
  const soltas = [];
  frases.forEach(frase => {
    if (soDeclara(frase)) return;
    const quando = parseWhen(frase);
    const tarefa = { titulo: cap((quando.title || frase).slice(0, 110)), descricao: frase.length > 110 ? frase : '', prioridade: /urgente|hoje|agora|prioridade/i.test(frase) ? 'Alta' : 'Média', prazo: quando.due, hora: quando.time, categoria: 'Captura' };
    const dono = projetos.find(p => normNome(frase).includes(normNome(p.nome.replace(/^Projeto\s+/, ''))));
    if (dono) dono.tarefas.push(tarefa);
    else soltas.push(tarefa);
  });
  projetos.forEach(p => { if (!p.tarefas.length) p.tarefas.push({ titulo: `Definir o escopo do ${p.nome}`, descricao: '', prioridade: 'Alta', prazo: addDays(1), hora: '', categoria: 'Planejamento' }); });
  const blocos = [{ tipo: 'text', titulo: 'Briefing', valor: texto.slice(0, 4000) }, ...links.filter(l => !l.erro).map(l => ({ tipo: 'link', titulo: l.titulo || 'Referência', valor: l.url }))];
  return {
    resumo: `Organizei em “${cap(nomeAba)}” sem IA: ${projetos.length ? `${plural(projetos.length, '1 projeto', 'projetos')} e ` : ''}${plural(soltas.length + projetos.reduce((n, p) => n + p.tarefas.length, 0), '1 tarefa', 'tarefas')} a partir das suas frases.`,
    abas: [{ area: PALAVRAS_TRABALHO.test(texto) ? 'trabalho' : 'pessoal', nome: cap(nomeAba), icone: 'layers', projetos, tarefas: soltas.slice(0, 12), blocos }]
  };
}

/* ---------- Capturar: pedir o plano e aplicar ---------- */
async function capturar(texto, origem = 'texto', transcricoes = null) {
  texto = String(texto || '').trim();
  if (!texto) { toast('Fale ou escreva alguma coisa primeiro.'); return; }
  if (capPensando) { toast('O agente ainda está organizando a captura anterior.'); return; }
  if (ditado) pararDitado(true);
  if (origem === 'texto' && /https?:\/\//i.test(texto)) origem = 'link';
  capPensando = true;
  capEtapa = /https?:\/\//i.test(texto) ? 'Lendo os links e entendendo o contexto…' : 'Entendendo o contexto e montando o plano…';
  if (state.area === 'captura') renderCaptura();
  else toast('O agente está organizando a sua captura…');

  const modo = modoDaCaptura(origem);
  let resposta;
  try {
    const r = await fetch('/api/captura/plano', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texto, contexto: contextoCaptura(), transcricoes, modo }) });
    resposta = await r.json();
  } catch (e) { resposta = { ok: false, semServidor: true, erro: 'Servidor do Planner fora do ar.' }; }

  let plano, motor = resposta.motor || '';
  if (resposta.ok) plano = normalizarPlano(resposta.plano);
  if (plano && modo === 'uma') plano = colapsarEmUma(plano);
  if (!plano || !plano.abas.length) {
    plano = normalizarPlano(planoLocal(texto, resposta.links || [], modo));
    motor = 'Modo local (sem IA)';
    if (resposta.erro && !resposta.semIa && !resposta.semServidor) toast(`A IA falhou (${String(resposta.erro).slice(0, 90)}). Usei o modo local.`);
  }
  const captura = {
    id: uid(), quando: new Date().toISOString(), origem, entrada: texto.slice(0, 6000), resumo: plano.resumo,
    motor, links: (resposta.links || []).slice(0, 3), plano, status: 'previa', criados: null,
    voz: transcricoes ? { whisper: !!transcricoes.whisper, navegador: (transcricoes.navegador || '').slice(0, 3000) } : undefined
  };
  state.capturas.push(captura);
  if (state.capturas.length > 40) state.capturas.splice(0, state.capturas.length - 40);
  capPensando = false;
  capEtapa = '';
  capRascunho = '';
  agLog('captura', `entendeu: ${textoLimpo(texto, 60)}`);
  if (state.capturaModo === 'auto') aplicarCaptura(captura, origem !== 'agente');
  else { render(); toast('Plano pronto. Confira a prévia em Captura e aplique.'); }
}

function acharAba(nome, areaPreferida) {
  const alvo = normNome(nome);
  const em = area => areaTabs(area).find(t => normNome(t.name) === alvo);
  const area = em(areaPreferida) ? areaPreferida : (em(areaPreferida === 'pessoal' ? 'trabalho' : 'pessoal') ? (areaPreferida === 'pessoal' ? 'trabalho' : 'pessoal') : null);
  return area ? { area, tab: em(area) } : null;
}

function novaTarefaDoPlano(t, area, tabId, projectId, capturaId) {
  return {
    id: uid(), area, tabId, projectId: projectId || undefined, title: t.titulo, description: t.descricao,
    requester: 'Captura', owners: ['Sena'], dependents: [], due: t.prazo, time: t.hora, status: 'Nova',
    priority: t.prioridade, category: t.categoria || 'Captura', created: new Date().toISOString(), repeat: 'nao', history: [], captureId: capturaId,
    estimate: t.estimativa || 0, tip: t.dica || ''
  };
}

/* Põe o plano no Planner. Reaproveita abas e projetos com o mesmo nome e nunca duplica uma tarefa. */
function aplicarCaptura(c, irPara = true) {
  if (c.status === 'aplicada') return;
  const criados = { abas: [], projetos: [], tarefas: [], blocos: [] };
  let destino = null;
  c.plano.abas.forEach(a => {
    let area = a.area, tab;
    const existente = acharAba(a.nome, a.area);
    if (existente) ({ area, tab } = existente);
    else {
      tab = { id: uid(), name: a.nome, icon: a.icone, table: true, porCaptura: true };
      state.tabs[area].push(tab);
      criados.abas.push(tab.id);
    }
    destino ||= { area, tabId: tab.id };
    const jaTem = new Set(tasksOfTab(tab.id).map(t => normNome(t.title)));
    const addTarefa = (t, projectId) => {
      if (jaTem.has(normNome(t.titulo))) return;
      jaTem.add(normNome(t.titulo));
      const nova = novaTarefaDoPlano(t, area, tab.id, projectId, c.id);
      state.tasks.push(nova);
      criados.tarefas.push(nova.id);
    };
    a.projetos.forEach(pr => {
      let proj = projectsOfTab(tab.id).find(p => normNome(p.name) === normNome(pr.nome));
      if (!proj) {
        proj = { id: uid(), tabId: tab.id, name: pr.nome, description: pr.descricao, status: pr.status, priority: pr.prioridade, created: new Date().toISOString(), captureId: c.id, tips: pr.dicas, risks: pr.riscos };
        state.projects.push(proj);
        criados.projetos.push(proj.id);
      } else if (pr.dicas?.length && !proj.tips?.length) proj.tips = pr.dicas;
      pr.tarefas.forEach(t => addTarefa(t, proj.id));
    });
    a.tarefas.forEach(t => addTarefa(t, null));
    [...a.projetos.flatMap(pr => pr.tarefas), ...a.tarefas].filter(t => t.dependeDe).forEach(t => {
      const daTab = tasksOfTab(tab.id);
      const tarefa = daTab.find(x => normNome(x.title) === normNome(t.titulo));
      const antes = daTab.find(x => normNome(x.title) === normNome(t.dependeDe));
      if (tarefa && antes && tarefa.id !== antes.id && !tarefa.dependsOn) tarefa.dependsOn = antes.id;
    });
    const blocos = state.blocks[tab.id] ||= [];
    a.blocos.forEach(b => {
      if (blocos.some(x => x.type === b.tipo && x.value === b.valor)) return;
      const novo = { id: uid(), type: b.tipo, title: b.titulo, value: b.valor, checked: [], captureId: c.id };
      blocos.push(novo);
      criados.blocos.push(novo.id);
    });
  });
  c.criados = criados;
  c.status = 'aplicada';
  c.destino = destino;
  agLog('captura', `criou ${resumoCriados(criados)}`);
  if (irPara && destino) { state.area = destino.area; state.activeTabs[destino.area] = destino.tabId; }
  render();
  toast(criados.tarefas.length || criados.projetos.length || criados.abas.length ? `Pronto: ${resumoCriados(criados)}.` : 'Nada novo: tudo isso já estava no Planner.');
}
function resumoCriados(cr) {
  const partes = [];
  if (cr.abas.length) partes.push(plural(cr.abas.length, '1 aba', 'abas'));
  if (cr.projetos.length) partes.push(plural(cr.projetos.length, '1 projeto', 'projetos'));
  partes.push(plural(cr.tarefas.length, '1 tarefa', 'tarefas'));
  if (cr.blocos.length) partes.push(plural(cr.blocos.length, '1 bloco', 'blocos'));
  return partes.join(', ');
}

/* Desfaz o que a captura criou. O que você editou ou acrescentou depois fica onde está. */
function desfazerCaptura(c) {
  if (c.status !== 'aplicada' || !c.criados) return;
  const cr = c.criados;
  const tarefas = new Set(cr.tarefas);
  state.tasks = state.tasks.filter(t => !tarefas.has(t.id));
  Object.keys(state.blocks).forEach(k => { state.blocks[k] = state.blocks[k].filter(b => !cr.blocos.includes(b.id)); });
  state.projects = state.projects.filter(p => !cr.projetos.includes(p.id) || tasksOfProject(p.id).length);
  let mantidas = 0;
  cr.abas.forEach(id => {
    ['pessoal', 'trabalho'].forEach(area => {
      const tabs = areaTabs(area);
      const i = tabs.findIndex(t => t.id === id);
      if (i < 0) return;
      const temConteudo = tasksOfTab(id).length || projectsOfTab(id).length || blocksOfTab(id).length;
      if (temConteudo || tabs.length === 1) { mantidas++; return; }
      tabs.splice(i, 1);
      delete state.blocks[id];
      delete state.views[id];
      if (state.activeTabs[area] === id) state.activeTabs[area] = tabs[0].id;
    });
  });
  c.status = 'desfeita';
  agLog('captura', `desfez: ${textoLimpo(c.resumo || c.entrada, 60)}`);
  render();
  toast(mantidas ? 'Desfeito. A aba ficou porque você acrescentou coisas nela.' : 'Captura desfeita.');
}

/* ---------- Captura rápida (botão do topo e tecla C) ---------- */
function capturaRapida() {
  openDialog(`<h2>${icon('mic')}Captura rápida</h2>
    <p>Fale ou cole um contexto, um link do TikTok, YouTube ou de qualquer site. O agente cria as abas, projetos e tarefas.</p>
    <div class="field full"><label for="capQuickInput">O que está na sua cabeça?</label><textarea id="capQuickInput" rows="6" placeholder="Ex.: Quero lançar uma oferta low ticket com três projetos: professores, consultoria e mentoria…"></textarea></div>
    <div class="voz-status hidden" data-voz-status="capQuickInput" role="status" aria-live="polite"></div>
    <div class="dialog-actions cap-quick-actions">
      <button type="button" class="outline-button cap-mic" data-cap-mic="capQuickInput" aria-pressed="false">${icon('mic')}<span>Falar</span></button>
      <span class="grow"></span>
      <button type="button" class="outline-button" data-close>Cancelar</button>
      <button type="button" class="primary-button" id="capQuickGo">${icon('sparkle')}<span>Organizar</span></button>
    </div>`);
  $('#capQuickGo').onclick = () => { const t = $('#capQuickInput').value; closeDialog(); capturar(t); };
  $('#capQuickInput').addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $('#capQuickGo').click(); }
  });
}

/* ---------- Projetos dentro das abas ---------- */
function renderProjects(tab) {
  const projetos = projectsOfTab(tab.id);
  if (!projetos.length) return '';
  const abertas = projetos.reduce((n, p) => n + tasksOfProject(p.id).filter(t => t.status !== 'Concluída').length, 0);
  const ordem = { 'Em andamento': 0, Nova: 1, Pausado: 2, 'Concluída': 3 };
  const cards = projetos.slice().sort((a, b) => (ordem[a.status] - ordem[b.status]) || (priorityRank[a.priority] - priorityRank[b.priority])).map(p => {
    const tarefas = tasksOfProject(p.id).slice().sort((a, b) => ((a.status === 'Concluída') - (b.status === 'Concluída')) || (a.due || '9999').localeCompare(b.due || '9999'));
    const feitas = tarefas.filter(t => t.status === 'Concluída').length;
    const pct = tarefas.length ? Math.round(feitas / tarefas.length * 100) : 0;
    const aberto = projetosAbertos.has(p.id);
    /* concluídas contam no progresso, mas saem da lista (estão no Histórico) */
    const pendentes = tarefasAbertas(tarefas);
    const visiveis = aberto ? pendentes : pendentes.slice(0, 5);
    return `<article class="project-card ${p.status === 'Concluída' ? 'is-done' : ''}" data-project-card="${p.id}" style="--proj:${corProjeto(p)}">
      <div class="project-head">
        <span class="ag-ico">${icon('layers')}</span>
        <div class="grow"><strong>${esc(p.name)}</strong><div class="project-pills">${pill(p.status, projectStatusClass[p.status] || 'plain')}${pill(p.priority, priorityClass[p.priority] || 'plain')}</div></div>
        ${ghost('project-menu', p.id, `Opções de ${p.name}`)}
      </div>
      ${p.description ? `<p class="project-desc">${esc(p.description)}</p>` : ''}
      <div class="project-progress"><div class="finance-bar-track"><i style="width:${pct}%"></i></div><span>${feitas} de ${tarefas.length}</span></div>
      ${monitorHtml(p)}
      <div class="project-tasks">${visiveis.length ? visiveis.map(t => `<div class="project-task ${t.status === 'Concluída' ? 'is-done' : ''} ${isOverdue(t) ? 'overdue' : ''}" data-task="${t.id}" tabindex="0">
          <input type="checkbox" class="task-check" data-toggle-task="${t.id}" ${t.status === 'Concluída' ? 'checked' : ''} aria-label="Concluir ${esc(t.title)}">
          <span class="grow">${esc(t.title)}</span>
          <small>${t.due ? esc(dateLabel(t.due)) : ''}</small>${botaoTimer(t)}
        </div>`).join('') : `<p class="project-empty">${tarefas.length ? 'Tudo concluído. As tarefas estão no Histórico.' : 'Sem tarefas ainda.'}</p>`}</div>
      <div class="project-foot">
        <button type="button" class="text-link" data-project-add-task="${p.id}">${icon('plus')}<span>Tarefa</span></button>
        ${pendentes.length > 5 ? `<button type="button" class="text-link" data-project-toggle="${p.id}">${aberto ? 'Mostrar menos' : `Ver todas (${pendentes.length})`}</button>` : ''}
      </div>
    </article>`;
  }).join('');
  return `<section class="workspace projects-panel">
    <div class="workspace-head">
      <div><h3>Projetos</h3><p>${plural(projetos.length, '1 projeto', 'projetos')} · ${plural(abertas, '1 tarefa aberta', 'tarefas abertas')}</p></div>
      <div class="workspace-actions"><button type="button" class="outline-button" data-project-new="${tab.id}">${icon('plus')}<span>Novo projeto</span></button></div>
    </div>
    <div class="project-grid">${cards}</div>
  </section>`;
}

function projectDialog(id, tabId) {
  const p = state.projects.find(x => x.id === id) || { name: '', description: '', status: 'Nova', priority: 'Média', tabId };
  openDialog(`<h2>${icon(id ? 'pencil' : 'layers')}${id ? 'Editar projeto' : 'Novo projeto'}</h2>
    <p>Um projeto agrupa as tarefas de uma frente dentro da aba.</p>
    <form id="projectForm"><div class="form-grid">
      ${field('projectName', 'Nome do projeto *', p.name, 'text', true)}
      <div class="field full"><label for="projectDescription">Objetivo</label><textarea id="projectDescription">${esc(p.description)}</textarea></div>
      ${selectField('projectStatus', 'Status', PROJECT_STATUSES, p.status)}
      ${selectField('projectPriority', 'Prioridade', PRIORITIES, p.priority)}
    </div>
    <div class="dialog-actions">
      ${id ? `<button type="button" class="danger-button" id="deleteProject">Excluir projeto</button>` : ''}
      <button type="button" class="outline-button" data-close>Cancelar</button>
      <button type="submit" class="primary-button">${id ? 'Salvar' : 'Criar projeto'}</button>
    </div></form>`);
  $('#projectForm').onsubmit = e => {
    e.preventDefault();
    const name = $('#projectName').value.trim();
    if (!name) { $('#projectName').focus(); return; }
    const dados = { name, description: $('#projectDescription').value.trim(), status: $('#projectStatus').value, priority: $('#projectPriority').value };
    if (id) Object.assign(p, dados);
    else state.projects.push({ id: uid(), tabId: p.tabId, created: new Date().toISOString(), ...dados });
    closeDialog(); render(); toast(id ? 'Projeto atualizado.' : 'Projeto criado.');
  };
  if (id) $('#deleteProject').onclick = () => { closeDialog(); excluirProjeto(id); };
}
function excluirProjeto(id) {
  const p = state.projects.find(x => x.id === id);
  if (!p) return;
  const n = tasksOfProject(id).length;
  confirmDialog({
    title: 'Excluir projeto', confirmLabel: 'Excluir projeto',
    message: `O projeto <strong>${esc(p.name)}</strong> será removido.${n ? (n === 1 ? ' A tarefa dele continua na aba, sem projeto.' : ` As ${n} tarefas dele continuam na aba, sem projeto.`) : ''}`,
    onConfirm: () => {
      state.tasks.forEach(t => { if (t.projectId === id) delete t.projectId; });
      state.projects = state.projects.filter(x => x.id !== id);
      render(); toast('Projeto excluído.');
    }
  });
}
function projectMenu(anchor, id) {
  const p = state.projects.find(x => x.id === id);
  if (!p) return;
  const tab = tabById(p.tabId);
  const area = areaTabs('pessoal').some(t => t.id === p.tabId) ? 'pessoal' : 'trabalho';
  openMenu(anchor, [
    { icon: 'pencil', label: 'Editar projeto', action: () => projectDialog(id) },
    { icon: 'plus', label: 'Nova tarefa no projeto', action: () => taskDialog(null, { area, tabId: p.tabId, projectId: id }) },
    { icon: 'chart', label: analisando.has(id) ? 'Analisando…' : 'Analisar com IA (diagnóstico e dicas)', disabled: analisando.has(id), action: () => analisarProjetoIa(id) },
    { icon: 'sparkle', label: 'Pedir ao agente as próximas tarefas', action: () => capturar(`No projeto "${p.name}" da aba "${tab?.name || ''}" (área ${area}), proponha as próximas tarefas que faltam para concluir o projeto, sem repetir as que já existem. Objetivo do projeto: ${p.description || 'não informado'}.`, 'agente') },
    { icon: p.status === 'Concluída' ? 'refresh' : 'check', label: p.status === 'Concluída' ? 'Reabrir projeto' : 'Marcar como concluído', action: () => { p.status = p.status === 'Concluída' ? 'Em andamento' : 'Concluída'; render(); } },
    'sep',
    { icon: 'trash', label: 'Excluir projeto', danger: true, action: () => excluirProjeto(id) }
  ], p.name);
}

/* ---------- Tela da Captura ---------- */
function resumoPlanoHtml(plano) {
  return `<div class="cap-tree">${plano.abas.map(a => {
    const existe = acharAba(a.nome, a.area);
    return `<div class="cap-tree-tab">
      <div class="cap-tree-title">${icon(a.icone)}<strong>${esc(a.nome)}</strong><span>${a.area === 'pessoal' ? 'Pessoal' : 'Trabalho'}${existe ? ' · aba existente' : ' · aba nova'}</span></div>
      ${a.projetos.map(p => `<div class="cap-tree-project">${icon('layers')}<div><strong>${esc(p.nome)}</strong><small>${plural(p.tarefas.length, '1 tarefa', 'tarefas')}${p.tarefas.length ? ': ' + esc(p.tarefas.slice(0, 3).map(t => t.titulo).join(' · ')) + (p.tarefas.length > 3 ? '…' : '') : ''}</small></div></div>`).join('')}
      ${a.tarefas.length ? `<div class="cap-tree-project">${icon('list')}<div><strong>Tarefas soltas</strong><small>${esc(a.tarefas.slice(0, 4).map(t => t.titulo).join(' · '))}${a.tarefas.length > 4 ? '…' : ''}</small></div></div>` : ''}
      ${a.blocos.length ? `<div class="cap-tree-project">${icon('grid')}<div><strong>${plural(a.blocos.length, '1 bloco', 'blocos')}</strong><small>${esc(a.blocos.map(b => b.titulo || BLOCK_LABEL[b.tipo] || b.tipo).join(' · '))}</small></div></div>` : ''}
    </div>`;
  }).join('')}</div>`;
}

function itemCaptura(c) {
  const [ico, origem] = CAP_ORIGEM[c.origem] || CAP_ORIGEM.texto;
  const n = c.criados ? resumoCriados(c.criados) : (() => { const k = contarPlano(c.plano); return `${plural(k.abas, '1 aba', 'abas')}, ${plural(k.projetos, '1 projeto', 'projetos')}, ${plural(k.tarefas, '1 tarefa', 'tarefas')}`; })();
  const aberta = capAbertas.has(c.id);
  const estado = c.status === 'aplicada' ? pill('Criada', 'green') : c.status === 'desfeita' ? pill('Desfeita', 'plain') : c.status === 'descartada' ? pill('Descartada', 'plain') : pill('Prévia', 'amber');
  return `<div class="ag-item cap-item ${c.status}">
    <span class="ag-ico">${icon(ico)}</span>
    <div class="ag-body">
      <h4>${esc(c.resumo || textoLimpo(c.entrada, 90))}</h4>
      <p>${esc(n)}</p>
      ${c.links?.length ? `<div class="cap-links">${c.links.map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer" title="${esc(l.url)}">${icon('link')}${esc(l.titulo || l.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40))}${l.erro ? ' (não abriu)' : ''}</a>`).join('')}</div>` : ''}
      ${c.status === 'previa' ? resumoPlanoHtml(c.plano) : ''}
      ${aberta ? `<blockquote class="cap-entrada">${esc(c.entrada)}</blockquote>` : ''}
      <div class="ag-meta">${estado}<span>${esc(origem)}</span><span>${esc(c.motor || '')}</span><span>${esc(horaCurta(c.quando))}</span><button type="button" class="text-link" data-cap-ver="${c.id}">${aberta ? 'Esconder o que foi dito' : 'Ver o que foi dito'}</button></div>
    </div>
    <div class="ag-btns">
      ${c.status === 'previa' ? `<button type="button" class="outline-button" data-cap-descartar="${c.id}">Descartar</button><button type="button" class="primary-button" data-cap-aplicar="${c.id}">${icon('check')}<span>Criar tudo</span></button>` : ''}
      ${c.status === 'aplicada' ? `<button type="button" class="outline-button" data-cap-desfazer="${c.id}">${icon('undo')}<span>Desfazer</span></button>${c.destino ? `<button type="button" class="primary-button" data-cap-abrir="${c.id}">${icon('right')}<span>Abrir</span></button>` : ''}` : ''}
      ${['desfeita', 'descartada'].includes(c.status) ? `<button type="button" class="outline-button" data-cap-aplicar="${c.id}">${icon('refresh')}<span>Criar de novo</span></button>` : ''}
    </div>
  </div>`;
}

function renderCaptura() {
  if (state.area !== 'captura') return;
  if (!capMotor) consultarMotor();
  const caps = state.capturas.slice().reverse();
  const aplicadas = state.capturas.filter(c => c.status === 'aplicada');
  const tarefasAgente = state.tasks.filter(t => t.captureId).length;
  const projAtivos = state.projects.filter(p => p.status !== 'Concluída').length;
  const motorTxt = (capMotor?.ia ? (capMotor.motores || []).map(m => m.nome).join(' → ') : (capMotor ? (capMotor.semServidor ? 'Abra pelo atalho do Planner' : 'Modo local, sem IA') : 'Verificando…'))
    + (capMotor?.voz?.whisper ? ` · voz: ${capMotor.voz.modelo}` : (capMotor ? ' · voz: navegador' : ''));
  const temVoz = temVozAlguma();
  const metrics = `<div class="overview">
    <div class="metric"><div class="metric-label">Capturas</div><div class="metric-value">${aplicadas.length}</div><div class="metric-foot">Viraram itens no Planner</div></div>
    <div class="metric"><div class="metric-label">Projetos ativos</div><div class="metric-value">${projAtivos}</div><div class="metric-foot">Em todas as abas</div></div>
    <div class="metric"><div class="metric-label">Tarefas do agente</div><div class="metric-value">${tarefasAgente}</div><div class="metric-foot">Criadas a partir do que você disse</div></div>
    <div class="metric metric-link" data-open-motores title="Escolher e configurar os motores de IA"><div class="metric-label">Cérebro ${icon('right')}</div><div class="metric-value ag-mode">${capMotor?.ia ? 'IA conectada' : 'Modo local'}</div><div class="metric-foot" title="${esc(motorTxt)}">${esc(motorTxt)}</div></div>
  </div>`;

  const compositor = `<section class="workspace cap-hero">
    <div class="workspace-head">
      <div><h3>O que está na sua cabeça?</h3><p>Fale do jeito que vier, cole links (TikTok, YouTube, Instagram, sites) ou os dois juntos. O agente decide as abas, os projetos e as tarefas.</p></div>
      <div class="workspace-actions">
        <div class="view-switch" role="group" aria-label="Autonomia do agente">
          <button type="button" data-cap-modo="auto" class="${state.capturaModo === 'auto' ? 'active' : ''}" aria-pressed="${state.capturaModo === 'auto'}" title="Cria tudo direto. Você pode desfazer depois.">${icon('rocket')}<span>Criar direto</span></button>
          <button type="button" data-cap-modo="previa" class="${state.capturaModo === 'previa' ? 'active' : ''}" aria-pressed="${state.capturaModo === 'previa'}" title="Mostra o plano antes de criar.">${icon('check')}<span>Mostrar prévia</span></button>
        </div>
      </div>
    </div>
    <div class="ag-composer">
      <textarea id="capInput" rows="5" placeholder="Ex.: Oferta de low ticket. Quero o projeto professores, o projeto consultoria… ou cole aqui um link" aria-label="Contexto para o agente de Captura" ${capPensando ? 'disabled' : ''}>${esc(capRascunho)}</textarea>
      <div class="voz-status hidden" data-voz-status="capInput" role="status" aria-live="polite"></div>
      ${capPensando ? `<div class="cap-thinking"><span class="cap-orb"></span><div><strong>${esc(capEtapa)}</strong><small>Isso leva de 10 a 60 segundos. Pode continuar usando o Planner.</small></div></div>` : ''}
      <div class="ag-composer-bottom">
        <div class="cap-left">
          <button type="button" class="outline-button cap-mic ${temVoz ? '' : 'sem-voz'}" data-cap-mic="capInput" aria-pressed="false" ${capPensando ? 'disabled' : ''} title="${temVoz ? (podeGravar() ? 'Grava para o Whisper e dita no navegador' : 'Ditar em português') : 'Use Chrome ou Edge, ou Win + H para ditar'}">${icon('mic')}<span>Falar</span></button>
          <button type="button" class="text-link" data-diag-abrir title="Gravar 5 segundos e ver o que o Whisper entende">${icon('target')}<span>Testar microfone</span></button>
          <label class="checkbox-row cap-auto"><input type="checkbox" id="capAutoVoz" ${state.capturaAutoVoz !== false ? 'checked' : ''}><span>Organizar sozinho quando eu parar de falar</span></label>
        </div>
        <button type="button" class="primary-button" data-cap-enviar ${capPensando ? 'disabled' : ''}>${icon(capPensando ? 'refresh' : 'sparkle')}<span>${capPensando ? 'Organizando…' : 'Organizar com o agente'}</span></button>
      </div>
      ${!caps.length && !capPensando ? `<div class="ag-examples">${CAP_EXEMPLOS.map(x => `<button type="button" class="filter-chip" data-cap-exemplo="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}
      <p class="hint">${temVoz ? 'Ctrl + Enter organiza. A tecla C abre a captura rápida em qualquer tela.' : 'Este navegador não tem ditado: use Chrome/Edge ou o ditado do Windows (Win + H) dentro da caixa.'}</p>
    </div>
  </section>`;

  const lista = `<section class="workspace">
    <div class="workspace-head"><div><h3>Histórico</h3><p>${caps.length ? 'Tudo o que o agente montou. Desfazer remove só o que ele criou.' : 'As capturas aparecem aqui.'}</p></div></div>
    ${caps.length ? caps.map(itemCaptura).join('') : `<div class="empty">${icon('mic')}<strong>Nenhuma captura ainda</strong>Aperte Falar e conte o que você quer fazer. Em segundos vira aba, projeto e tarefa.</div>`}
  </section>`;

  const foco = document.activeElement?.id === 'capInput';
  $('#content').innerHTML = `${metrics}<div class="ag-stack">${compositor}${lista}</div>`;
  atualizarBotoesDitado();
  if (foco) { const t = $('#capInput'); t?.focus(); try { t.setSelectionRange(t.value.length, t.value.length); } catch (e) { /* noop */ } }
}

function atualizarBadgeCaptura() {
  const n = state.capturas.filter(c => c.status === 'previa').length;
  $$('[data-capture-badge]').forEach(el => { el.textContent = n; el.classList.toggle('hidden', !n); });
}
