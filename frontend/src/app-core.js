/* ============================================================
   Sena Planner — núcleo: estado, migração, utilidades, menus
   ============================================================ */
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- Ícones (traço fino, sem emoji) ---------- */
const iconPaths = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9 21v-7h6v7"/>',
  briefcase: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
  note: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  moon: '<path d="M20.5 13.2A8.5 8.5 0 0 1 10.8 3.5 8.5 8.5 0 1 0 20.5 13.2Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  wallet: '<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 9h18M16 15h2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18"/>',
  link: '<path d="M10 13a5 5 0 0 0 7 .5l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7-.5l-3 3a5 5 0 0 0 7 7l2-2"/>',
  text: '<path d="M4 5h16M12 5v15M8 20h8"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10M15 10v10"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 16-5-5L5 21"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  quote: '<path d="M10 11H5a2 2 0 0 0-2 2v5h6v-5H5M21 11h-5a2 2 0 0 0-2 2v5h6v-5h-4"/>',
  minus: '<path d="M4 12h16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  pencil: '<path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M13.5 6.5l3 3"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13M9 7V4h6v3"/>',
  up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  down: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
  sort: '<path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  columns: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16"/>',
  cloud: '<path d="M7 18a4 4 0 0 1 .5-8 5.5 5.5 0 0 1 10.6 1.4A3.4 3.4 0 0 1 17.5 18z"/>',
  saved: '<path d="M20 6 9 17l-5-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  download: '<path d="M12 3v12M8 11l4 4 4-4M4 19h16"/>',
  upload: '<path d="M12 21V9M8 13l4-4 4 4M4 5h16"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M6 14h12"/>',
  inbox: '<path d="M3 13h5l2 3h4l2-3h5"/><path d="M5 5h14l2 8v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5z"/>',
  alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>',
  sparkle: '<path d="M12 3v5M12 16v5M3 12h5M16 12h5M6.3 6.3l3 3M14.7 14.7l3 3M17.7 6.3l-3 3M9.3 14.7l-3 3"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  rows: '<rect x="3" y="4" width="18" height="6" rx="1.5"/><rect x="3" y="14" width="18" height="6" rx="1.5"/>',
  sun2: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2m0 14v2M3 12h2m14 0h2"/>',
  repeat: '<path d="M17 2.5 21 6l-4 3.5"/><path d="M3 12V9a3 3 0 0 1 3-3h15"/><path d="M7 21.5 3 18l4-3.5"/><path d="M21 12v3a3 3 0 0 1-3 3H3"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  play: '<path d="M6 4.5v15l13-7.5z"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-1.6 5.6"/><path d="M20 4v7h-7"/>',
  external: '<path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M19 15v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4"/>',
  folderOpen: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1H3z"/><path d="m3 10 2.2 8.3A2 2 0 0 0 7.1 20h11.4a2 2 0 0 0 1.9-1.4L22.5 10z"/>',
  bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 8V5M9 13.5h.01M15 13.5h.01M9.5 17h5"/><circle cx="12" cy="4" r="1"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2.5"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
  rocket: '<path d="M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2M9 15l-3-3c1-4 4.5-8 12-9-1 7.5-5 11-9 12z"/><circle cx="15" cy="9" r="1.5"/>'
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${iconPaths[name] || iconPaths.folder}</svg>`;
const TAB_ICONS = ['list', 'wallet', 'calendar', 'link', 'text', 'folder', 'table', 'target', 'clock', 'image', 'check', 'note', 'layers', 'video', 'rocket', 'sparkle', 'chart', 'briefcase'];

/* ---------- Constantes de domínio ---------- */
const KEY = 'sena-planner-v2';
const LEGACY_KEY = 'sena-plano-prototipo-v1';
/* andamento: além do básico, quem está esperando alguém, em revisão ou travado */
const STATUSES = ['Nova', 'Pendente', 'Em andamento', 'Aguardando', 'Em revisão', 'Bloqueada', 'Concluída'];
const PROJECT_STATUSES = ['Nova', 'Em andamento', 'Pausado', 'Concluída'];
const PRIORITIES = ['Baixa', 'Média', 'Alta'];
/* Repetição: a tarefa volta a ficar aberta quando o ciclo vira. */
const REPEATS = [
  ['nao', 'Não repete'],
  ['diario', 'Todo dia'],
  ['uteis', 'Dias úteis (seg a sex)'],
  ['dias', 'Em dias da semana que eu escolher'],
  ['intervalo', 'A cada X dias'],
  ['mensal', 'Todo mês, num dia fixo'],
  ['mensalSemana', 'Todo mês, numa semana (ex.: última sexta)'],
  ['anual', 'Todo ano, na mesma data'],
  ['semanal', 'A cada 7 dias']
];
const WEEK_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const WEEK_LONG = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const WEEK_INDEX = [[1, 'primeira'], [2, 'segunda'], [3, 'terceira'], [4, 'quarta'], [-1, 'última']];
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const plural = (n, um, muitos) => n === 1 ? um : `${n} ${muitos}`;

/* Texto curto e legível da regra: "Qua e Qui", "Todo dia 5", "Toda última sexta" */
function repeatLabel(t) {
  if (!t || !t.repeat || t.repeat === 'nao') return '';
  const every = Math.max(1, Number(t.every) || 1);
  switch (t.repeat) {
    case 'diario': return 'Todo dia';
    case 'uteis': return 'Dias úteis';
    case 'intervalo': return every === 1 ? 'Todo dia' : `A cada ${every} dias`;
    case 'semanal': return 'A cada 7 dias';
    case 'dias': {
      const dias = (t.days || []).slice().sort((a, b) => a - b);
      if (!dias.length) return 'Dias escolhidos';
      const nomes = dias.map(d => WEEK_SHORT[d]);
      const base = dias.length === 1 ? `Toda ${WEEK_LONG[dias[0]]}`
        : nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1];
      return every === 1 ? base : `${base} · a cada ${every} semanas`;
    }
    case 'mensal': {
      const dia = t.monthDay === 'ultimo' ? 'no último dia' : `no dia ${t.monthDay}`;
      return every === 1 ? `Todo mês ${dia}` : `A cada ${every} meses ${dia}`;
    }
    case 'mensalSemana': {
      const ordem = (WEEK_INDEX.find(([v]) => v === t.weekIndex) || WEEK_INDEX[0])[1];
      const base = `Toda ${ordem} ${WEEK_LONG[t.weekDay ?? 1]}`;
      return every === 1 ? base : `${base} · a cada ${every} meses`;
    }
    case 'anual': return every === 1 ? 'Todo ano' : `A cada ${every} anos`;
    default: return '';
  }
}

/* ---------- Aritmética de calendário ---------- */
const lastDayOfMonth = (ano, mes) => new Date(ano, mes + 1, 0).getDate();
/* soma meses preservando o dia quando possível (31/01 + 1 mês = 28 ou 29/02) */
function addMonths(value, n, diaAlvo) {
  const base = parseISO(value);
  const dia = diaAlvo === 'ultimo' ? 'ultimo' : Number(diaAlvo || base.getDate());
  const d = new Date(base.getFullYear(), base.getMonth() + n, 1, 12);
  const ultimo = lastDayOfMonth(d.getFullYear(), d.getMonth());
  d.setDate(dia === 'ultimo' ? ultimo : Math.min(dia, ultimo));
  return iso(d);
}
/* a n-ésima ocorrência de um dia da semana no mês; índice -1 = última */
function nthWeekday(ano, mes, weekDay, index) {
  if (index === -1) {
    const d = new Date(ano, mes, lastDayOfMonth(ano, mes), 12);
    while (d.getDay() !== weekDay) d.setDate(d.getDate() - 1);
    return iso(d);
  }
  const d = new Date(ano, mes, 1, 12);
  while (d.getDay() !== weekDay) d.setDate(d.getDate() + 1);
  d.setDate(d.getDate() + (Math.max(1, index) - 1) * 7);
  if (d.getMonth() !== mes) d.setDate(d.getDate() - 7); /* mês sem 5ª ocorrência */
  return iso(d);
}
const startOfWeek = value => { const d = parseISO(value); d.setDate(d.getDate() - d.getDay()); return d; };
const weeksBetween = (a, b) => Math.round((startOfWeek(b) - startOfWeek(a)) / 604800000);
const priorityRank = { Alta: 0, 'Média': 1, Baixa: 2 };
const priorityClass = { Alta: 'red', 'Média': 'amber', Baixa: 'green' };
const statusClass = { Nova: 'blue', Pendente: 'amber', 'Em andamento': 'purple', Aguardando: 'orange', 'Em revisão': 'teal', Bloqueada: 'red', 'Concluída': 'green' };
const COLUMNS = [
  { key: 'project', label: 'Projeto' },
  { key: 'requester', label: 'Solicitante' },
  { key: 'owners', label: 'Responsável' },
  { key: 'dependents', label: 'Dependentes' },
  { key: 'due', label: 'Data e hora' },
  { key: 'estimate', label: 'Tempo' },
  { key: 'status', label: 'Status' },
  { key: 'category', label: 'Categoria' },
  { key: 'priority', label: 'Prioridade' }
];
const DEFAULT_COLUMNS = COLUMNS.map(c => c.key);
const SORTS = [
  { key: 'due', label: 'Prazo' },
  { key: 'priority', label: 'Prioridade' },
  { key: 'title', label: 'Título' },
  { key: 'status', label: 'Status' },
  { key: 'created', label: 'Criação' }
];

/* ---------- Datas ---------- */
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return iso(d); };
const todayISO = () => addDays(0);
const parseISO = value => new Date(value + 'T12:00:00');
const isValidISODate = value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const d = parseISO(value);
  return !Number.isNaN(d.getTime()) && iso(d) === value;
};
const dateLabel = value => value ? new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(parseISO(value)).replace('.', '') : 'Sem data';
const fullDate = value => value ? new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' }).format(parseISO(value)) : 'Sem data';
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const monthLabel = ym => cap(new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date(ym + '-01T12:00:00')));
const monthKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const shiftMonth = (ym, n) => { const d = new Date(ym + '-01T12:00:00'); d.setMonth(d.getMonth() + n); return monthKey(d); };
const money = n => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(n) || 0);
const isOverdue = t => t.status !== 'Concluída' && t.due && t.due < todayISO();
/* 90 → "1h30", 45 → "45 min" */
const duracao = min => { min = Math.round(Number(min) || 0); if (!min) return ''; const h = Math.floor(min / 60), m = min % 60; return h ? `${h}h${m ? pad(m) : ''}` : `${m} min`; };

/* ---------- Tracking Week (antigo BDA AG): calendário de semanas (sexta a quinta) ----------
   Regra tirada do "PAINEL DAS AGÊNCIAS": cada semana vai de sexta a
   quinta e a semana 1 de um ano é a semana sexta-quinta que contém
   1º de janeiro. Conferido contra as 38 semanas já lançadas na
   planilha de 2026 — bate 100%. */
function bdaWeek1Start(year) {
  const jan1 = new Date(year, 0, 1);
  const offset = (jan1.getDay() - 5 + 7) % 7; // dias desde a sexta anterior (ou igual) a 1º/jan
  const d = new Date(jan1);
  d.setDate(d.getDate() - offset);
  return d;
}
function bdaAddDays(d, n) { const r = new Date(d); r.setDate(r.getDate() + n); return r; }
/* semana (sexta-quinta) que contém a data informada */
function bdaWeekOf(date) {
  const offset = (date.getDay() - 5 + 7) % 7;
  const start = bdaAddDays(date, -offset);
  let year = start.getFullYear();
  if (start < bdaWeek1Start(year)) year -= 1;
  const n = Math.round((start - bdaWeek1Start(year)) / 86400000 / 7) + 1;
  return { year, n, start };
}
function bdaWeekRange(year, n) {
  const start = bdaAddDays(bdaWeek1Start(year), 7 * (n - 1));
  return { start, end: bdaAddDays(start, 6) };
}
const bdaFmt = d => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
/* semana de referência: a última já fechada. Fecha no próprio dia final
   (quinta) — nesse dia a referência já vira a semana que está terminando. */
function bdaSemanaReferencia(hoje = new Date()) {
  const h = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const atual = bdaWeekOf(h);
  const fimAtual = bdaAddDays(atual.start, 6);
  const refStart = h.getTime() === fimAtual.getTime() ? atual.start : bdaAddDays(atual.start, -7);
  return bdaWeekOf(refStart);
}

/* ---------- Tarefas que se repetem ---------- */
const isWorkday = value => { const d = parseISO(value).getDay(); return d >= 1 && d <= 5; };
/* o dia a que o estado atual da tarefa se refere */
const cycleOf = t => t.cycleDate || t.due || todayISO();
/* opts aceita a própria tarefa, ou um array de dias da semana (forma antiga) */
const repeatOpts = opts => Array.isArray(opts) ? { days: opts } : (opts || {});
/* caminha pelos dias marcados da semana, respeitando "a cada N semanas" */
function stepChosenDay(value, o, dir) {
  const alvo = (o.days && o.days.length) ? o.days : [parseISO(value).getDay()];
  const every = Math.max(1, Number(o.every) || 1);
  const ancora = o.anchor || value;
  const d = parseISO(value);
  for (let i = 0; i < 400; i++) {
    d.setDate(d.getDate() + dir);
    if (!alvo.includes(d.getDay())) continue;
    if (every === 1 || Math.abs(weeksBetween(ancora, iso(d))) % every === 0) return iso(d);
  }
  return iso(d);
}
function stepCycle(value, repeat, opts, dir) {
  const o = repeatOpts(opts);
  const every = Math.max(1, Number(o.every) || 1);
  const d = parseISO(value);
  switch (repeat) {
    case 'intervalo': d.setDate(d.getDate() + dir * every); return iso(d);
    case 'semanal': d.setDate(d.getDate() + dir * 7); return iso(d);
    case 'dias': return stepChosenDay(value, o, dir);
    case 'mensal': return addMonths(value, dir * every, o.monthDay ?? d.getDate());
    case 'mensalSemana': {
      const alvo = new Date(d.getFullYear(), d.getMonth() + dir * every, 1, 12);
      return nthWeekday(alvo.getFullYear(), alvo.getMonth(), o.weekDay ?? d.getDay(), o.weekIndex ?? 1);
    }
    case 'anual': {
      const alvo = new Date(d.getFullYear() + dir * every, d.getMonth(), 1, 12);
      alvo.setDate(Math.min(d.getDate(), lastDayOfMonth(alvo.getFullYear(), alvo.getMonth())));
      return iso(alvo);
    }
    case 'uteis': { do { d.setDate(d.getDate() + dir); } while (!isWorkday(iso(d))); return iso(d); }
    default: d.setDate(d.getDate() + dir); return iso(d);
  }
}
const nextCycle = (value, repeat, opts) => stepCycle(value, repeat, opts, 1);
const prevCycle = (value, repeat, opts) => stepCycle(value, repeat, opts, -1);
/* os últimos N dias em que a tarefa era esperada (do mais antigo ao mais recente) */
function lastOccurrences(t, n = 7) {
  const out = [];
  let dia = cycleOf(t);
  /* recua dentro do próprio ciclo até a última ocorrência já vencida —
     cortar direto para "hoje" desalinharia os dias escolhidos da semana */
  let guarda = 0;
  while (dia > todayISO() && guarda++ < 60) dia = prevCycle(dia, t.repeat, t);
  for (let i = 0; i < n; i++) {
    out.unshift(dia);
    dia = prevCycle(dia, t.repeat, t);
  }
  return out;
}
/* Reabre as tarefas repetidas cujo ciclo já passou, guardando os dias cumpridos.
   Um dia não cumprido simplesmente não entra no histórico — nada se acumula. */
function rolloverTasks() {
  const hoje = todayISO();
  let mudou = false;
  state.tasks.forEach(t => {
    if (!t.repeat || t.repeat === 'nao') return;
    let ciclo = cycleOf(t);
    if (ciclo >= hoje) return;
    if (t.status === 'Concluída') {
      const dia = t.completedAt ? t.completedAt.slice(0, 10) : ciclo;
      t.history = Array.isArray(t.history) ? t.history : [];
      if (!t.history.includes(dia)) t.history.push(dia);
    }
    let guarda = 0;
    while (ciclo < hoje && guarda++ < 1000) ciclo = nextCycle(ciclo, t.repeat, t);
    /* chegou ao fim de "repetir até": para de repetir e mantém o último estado */
    if (t.until && ciclo > t.until) {
      t.repeat = 'nao';
      mudou = true;
      return;
    }
    t.status = 'Nova';
    t.completedAt = null;
    t.cycleDate = ciclo;
    t.due = ciclo;
    mudou = true;
  });
  return mudou;
}
/* quantas das últimas N ocorrências previstas a tarefa foi cumprida */
function streak(t, n = 7) {
  const hist = new Set(t.history || []);
  return lastOccurrences(t, n).filter(dia => hist.has(dia) || (t.status === 'Concluída' && cycleOf(t) === dia)).length;
}
/* Põe o ciclo num dia que a regra realmente permite — sem empurrar para o futuro:
   avançar no tempo é trabalho do rollover. */
function alignCycle(t) {
  if (!t.repeat || t.repeat === 'nao') return;
  let dia = t.cycleDate || t.due || todayISO();
  const d = parseISO(dia);
  if (t.repeat === 'dias' && (t.days || []).length) {
    let guarda = 0;
    while (!t.days.includes(parseISO(dia).getDay()) && guarda++ < 8) {
      const p = parseISO(dia); p.setDate(p.getDate() + 1); dia = iso(p);
    }
    t.anchor ||= dia;
  } else if (t.repeat === 'uteis') {
    while (!isWorkday(dia)) { const p = parseISO(dia); p.setDate(p.getDate() + 1); dia = iso(p); }
  } else if (t.repeat === 'mensal') {
    const ultimo = lastDayOfMonth(d.getFullYear(), d.getMonth());
    const alvo = t.monthDay === 'ultimo' ? ultimo : Math.min(Number(t.monthDay) || d.getDate(), ultimo);
    dia = iso(new Date(d.getFullYear(), d.getMonth(), alvo, 12));
  } else if (t.repeat === 'mensalSemana') {
    dia = nthWeekday(d.getFullYear(), d.getMonth(), t.weekDay ?? d.getDay(), t.weekIndex ?? 1);
  }
  t.cycleDate = dia;
  t.due = dia;
}
const doneToday = t => (t.history || []).includes(todayISO()) ||
  (t.status === 'Concluída' && (t.completedAt || '').slice(0, 10) === todayISO());

/* ---------- Semente ---------- */
function makeSeed() {
  const t = {
    atividades: 'seed-atividades', financeiro: 'seed-financeiro',
    agenda: 'seed-agenda', links: 'seed-links', textos: 'seed-textos'
  };
  return {
    v: 2, theme: 'light', area: 'pessoal', period: 'semana',
    tabs: {
      pessoal: [
        { id: t.atividades, name: 'Atividades', icon: 'list', table: true },
        { id: t.financeiro, name: 'Financeiro', icon: 'wallet', table: true, finance: true }
      ],
      trabalho: [
        { id: t.agenda, name: 'Agenda', icon: 'calendar', table: true },
        { id: t.links, name: 'Links', icon: 'link', table: false },
        { id: t.textos, name: 'Textos', icon: 'text', table: false }
      ]
    },
    activeTabs: { pessoal: t.atividades, trabalho: t.agenda },
    tasks: [
      { id: uid(), area: 'pessoal', tabId: t.atividades, title: 'Agendar consulta de rotina', description: 'Confirmar horário pelo aplicativo.', requester: 'Eu', owners: ['Sena'], dependents: [], due: addDays(0), time: '17:30', status: 'Nova', priority: 'Alta', category: 'Saúde', created: new Date().toISOString() },
      { id: uid(), area: 'pessoal', tabId: t.atividades, title: 'Treino e caminhada', description: '30 minutos depois do trabalho.', requester: 'Eu', owners: ['Sena'], dependents: [], due: addDays(1), time: '18:30', status: 'Pendente', priority: 'Média', category: 'Bem-estar', created: new Date().toISOString() },
      { id: uid(), area: 'pessoal', tabId: t.financeiro, title: 'Revisar orçamento do mês', description: 'Conferir despesas e assinaturas.', requester: 'Eu', owners: ['Sena'], dependents: [], due: addDays(2), time: '19:00', status: 'Nova', priority: 'Média', category: 'Finanças', created: new Date().toISOString() },
      { id: uid(), area: 'trabalho', tabId: t.agenda, title: 'Atualizar dashboard de vendas', description: 'Validar receita, conversão e ticket médio.', requester: 'Comercial', owners: ['Sena', 'Ana'], dependents: ['Bruno'], due: addDays(0), time: '14:00', status: 'Em andamento', priority: 'Alta', category: 'Dados', created: new Date().toISOString() },
      { id: uid(), area: 'trabalho', tabId: t.agenda, title: 'Analisar performance por canal', description: 'Comparar resultados com a semana anterior.', requester: 'Gestão', owners: ['Sena'], dependents: ['Marina', 'Lucas'], due: addDays(1), time: '10:00', status: 'Pendente', priority: 'Alta', category: 'Vendas', created: new Date().toISOString() },
      { id: uid(), area: 'trabalho', tabId: t.agenda, title: 'Revisar chamados de TI', description: 'Priorizar os itens ainda abertos.', requester: 'TI', owners: ['Sena', 'Pedro'], dependents: [], due: addDays(3), time: '09:30', status: 'Nova', priority: 'Baixa', category: 'TI', created: new Date().toISOString() }
    ],
    notes: [{ id: uid(), text: 'Ideia: consolidar métricas de vendas em um painel semanal para acompanhar tendências mais rápido.', created: new Date().toISOString() }],
    transactions: [
      { id: uid(), title: 'Salário', type: 'Entrada', category: 'Trabalho', amount: 6500, date: addDays(-3), accountId: 'account-principal' },
      { id: uid(), title: 'Mercado', type: 'Saída', category: 'Casa', amount: 420, date: addDays(-2), accountId: 'account-principal' },
      { id: uid(), title: 'Assinaturas', type: 'Saída', category: 'Serviços', amount: 89, date: addDays(-1), accountId: 'account-principal' }
    ],
    accounts: [{ id: 'account-principal', name: 'Conta principal', initialBalance: 0 }],
    financeAccountId: '',
    financeCategories: ['Alimentação', 'Casa', 'Transporte', 'Saúde', 'Educação', 'Lazer', 'Serviços', 'Trabalho', 'Outros'],
    blocks: {
      [t.links]: [{ id: uid(), type: 'link', title: 'Painel de indicadores', value: 'https://example.com' }],
      [t.textos]: [{ id: uid(), type: 'text', title: 'Ritual semanal', value: 'Revisar prioridades na segunda-feira, acompanhar entregas na quarta e fechar os indicadores na sexta.' }]
    },
    views: {},
    projects: [],
    capturas: [],
    capturaModo: 'auto',
    financeMonth: monthKey(new Date())
  };
}

/* ---------- Migração da versão 1 (abas por nome → abas com id) ---------- */
function migrateV1(old) {
  const next = makeSeed();
  next.theme = old.theme === 'dark' ? 'dark' : 'light';
  next.area = ['pessoal', 'trabalho', 'notes'].includes(old.area) ? old.area : 'pessoal';
  next.period = ['semana', 'mes', 'ano'].includes(old.period) ? old.period : 'semana';
  const map = {};
  ['pessoal', 'trabalho'].forEach(area => {
    const names = Array.isArray(old.tabs?.[area]) ? old.tabs[area] : [];
    if (!names.length) return;
    next.tabs[area] = names.map((name, i) => {
      const id = uid();
      map[`${area}|${name}`] = id;
      return {
        id, name,
        icon: TAB_ICONS[i] || 'folder',
        table: ['Atividades', 'Financeiro', 'Agenda'].includes(name) || (old.blocks?.[`${area}|${name}`] || []).some(b => b.type === 'table'),
        finance: name === 'Financeiro'
      };
    });
    const active = old.activeTabs?.[area];
    next.activeTabs[area] = map[`${area}|${active}`] || next.tabs[area][0].id;
  });
  next.tasks = (old.tasks || []).map(t => ({
    id: uid(), area: t.area === 'trabalho' ? 'trabalho' : 'pessoal',
    tabId: map[`${t.area}|${t.tab}`] || next.tabs[t.area === 'trabalho' ? 'trabalho' : 'pessoal'][0].id,
    title: t.title || 'Sem título', description: t.description || '', requester: t.requester || '',
    owners: Array.isArray(t.owners) ? t.owners : [], dependents: Array.isArray(t.dependents) ? t.dependents : [],
    due: t.due || '', time: t.time || '', status: STATUSES.includes(t.status) ? t.status : 'Nova',
    priority: PRIORITIES.includes(t.priority) ? t.priority : 'Média', category: t.category || '',
    created: new Date().toISOString()
  }));
  next.notes = (old.notes || []).map(n => ({ id: uid(), text: n.text || '', created: n.created || new Date().toISOString() }));
  next.transactions = (old.transactions || []).map(x => ({ id: uid(), title: x.title || '', type: x.type === 'Entrada' ? 'Entrada' : 'Saída', category: x.category || 'Geral', amount: Number(x.amount) || 0, date: x.date || todayISO(), accountId: x.accountId || '' }));
  next.accounts = Array.isArray(old.accounts) ? old.accounts.map(a => ({ id: a.id || uid(), name: String(a.name || 'Conta'), initialBalance: Number(a.initialBalance) || 0 })) : next.accounts;
  next.financeCategories = Array.isArray(old.financeCategories) && old.financeCategories.length ? old.financeCategories : next.financeCategories;
  next.financeAccountId = old.financeAccountId || '';
  next.blocks = {};
  Object.entries(old.blocks || {}).forEach(([k, list]) => {
    const id = map[k];
    if (!id) return;
    next.blocks[id] = (list || []).filter(b => b.type !== 'table').map(b => ({ id: uid(), type: b.type, title: b.title || '', value: b.value || '', checked: Array.isArray(b.checked) ? b.checked : [] }));
  });
  return next;
}

/* ---------- Carga e sanidade do estado ---------- */
function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return sanitize(JSON.parse(raw));
  } catch (e) { console.warn('[Sena] estado v2 ilegível', e); }
  try {
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const migrated = sanitize(migrateV1(JSON.parse(legacy)));
      localStorage.setItem(KEY, JSON.stringify(migrated));
      return migrated;
    }
  } catch (e) { console.warn('[Sena] estado v1 ilegível', e); }
  return makeSeed();
}

function sanitize(s) {
  const base = makeSeed();
  if (!s || typeof s !== 'object') return base;
  s.theme = s.theme === 'dark' ? 'dark' : 'light';
  s.area = ['hoje', 'pessoal', 'trabalho', 'notes', 'bda', 'agentes', 'captura'].includes(s.area) ? s.area : 'pessoal';
  s.period = ['semana', 'mes', 'ano'].includes(s.period) ? s.period : 'semana';
  s.tabs = s.tabs && typeof s.tabs === 'object' ? s.tabs : base.tabs;
  ['pessoal', 'trabalho'].forEach(area => {
    if (!Array.isArray(s.tabs[area]) || !s.tabs[area].length) s.tabs[area] = base.tabs[area];
    s.tabs[area] = s.tabs[area].filter(t => t && t.id).map(t => ({ ...t, name: String(t.name || 'Sem nome'), icon: t.icon || 'folder', table: !!t.table }));
    if (!s.tabs[area].length) s.tabs[area] = base.tabs[area];
  });
  s.activeTabs = s.activeTabs && typeof s.activeTabs === 'object' ? s.activeTabs : {};
  ['pessoal', 'trabalho'].forEach(area => {
    if (!s.tabs[area].some(t => t.id === s.activeTabs[area])) s.activeTabs[area] = s.tabs[area][0].id;
  });
  s.tasks = Array.isArray(s.tasks) ? s.tasks.filter(Boolean) : [];
  const validIds = new Set([...s.tabs.pessoal, ...s.tabs.trabalho].map(t => t.id));
  s.tasks.forEach(t => {
    t.id ||= uid();
    t.owners = Array.isArray(t.owners) ? t.owners : [];
    t.dependents = Array.isArray(t.dependents) ? t.dependents : [];
    t.created ||= new Date().toISOString();
    t.repeat = REPEATS.some(([v]) => v === t.repeat) ? t.repeat : 'nao';
    t.history = Array.isArray(t.history) ? t.history.filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)) : [];
    t.days = Array.isArray(t.days) ? [...new Set(t.days.map(Number).filter(n => n >= 0 && n <= 6))].sort() : [];
    t.every = Math.min(99, Math.max(1, Number(t.every) || 1));
    t.until = /^\d{4}-\d{2}-\d{2}$/.test(t.until || '') ? t.until : '';
    if (t.repeat !== 'nao') {
      t.due ||= todayISO();
      t.cycleDate ||= t.due;
      if (t.repeat === 'dias' && !t.days.length) t.days = [parseISO(t.cycleDate).getDay()];
      if (t.repeat === 'mensal' && t.monthDay !== 'ultimo') {
        const n = Number(t.monthDay);
        t.monthDay = n >= 1 && n <= 31 ? n : parseISO(t.cycleDate).getDate();
      }
      if (t.repeat === 'mensalSemana') {
        t.weekIndex = WEEK_INDEX.some(([v]) => v === t.weekIndex) ? t.weekIndex : 1;
        t.weekDay = (t.weekDay >= 0 && t.weekDay <= 6) ? t.weekDay : parseISO(t.cycleDate).getDay();
      }
      alignCycle(t);
      t.anchor = /^\d{4}-\d{2}-\d{2}$/.test(t.anchor || '') ? t.anchor : t.cycleDate;
    }
    if (!validIds.has(t.tabId)) t.tabId = s.tabs[t.area === 'trabalho' ? 'trabalho' : 'pessoal'][0].id;
  });
  /* Projetos: agrupam tarefas dentro de uma aba. A tarefa aponta para o projeto por projectId. */
  s.projects = (Array.isArray(s.projects) ? s.projects : []).filter(p => p && p.id && validIds.has(p.tabId));
  s.projects.forEach(p => {
    p.name = String(p.name || 'Projeto sem nome');
    p.description = String(p.description || '');
    p.status = PROJECT_STATUSES.includes(p.status) ? p.status : 'Nova';
    p.priority = PRIORITIES.includes(p.priority) ? p.priority : 'Média';
    p.created ||= new Date().toISOString();
  });
  s.projects.forEach(p => {
    p.tips = Array.isArray(p.tips) ? p.tips.map(String).filter(Boolean).slice(0, 8) : [];
    p.risks = String(p.risks || '');
  });
  const projectById = new Map(s.projects.map(p => [p.id, p]));
  const taskIds = new Set(s.tasks.map(t => t.id));
  s.tasks.forEach(t => {
    t.estimate = Math.max(0, Math.min(960, Math.round(Number(t.estimate) || 0)));
    t.tip = String(t.tip || '');
    t.nextStep = String(t.nextStep || '');
    t.waitingFor = String(t.waitingFor || '');
    t.location = String(t.location || '');
    t.subtasks = (Array.isArray(t.subtasks) ? t.subtasks : []).filter(x => x && x.text).map(x => ({ id: x.id || uid(), text: String(x.text).slice(0, 200), done: !!x.done }));
    t.timeLog = (Array.isArray(t.timeLog) ? t.timeLog : []).filter(x => x && x.start && x.end && x.end > x.start).slice(-200);
    if (t.dependsOn && (!taskIds.has(t.dependsOn) || t.dependsOn === t.id)) delete t.dependsOn;
  });
  s.tasks.forEach(t => { if (t.projectId && projectById.get(t.projectId)?.tabId !== t.tabId) delete t.projectId; });
  s.capturas = (Array.isArray(s.capturas) ? s.capturas : []).filter(c => c && c.id).slice(-40);
  s.capturaModo = s.capturaModo === 'previa' ? 'previa' : 'auto';
  s.capturaAutoVoz = s.capturaAutoVoz !== false;
  s.avisosSistema = s.avisosSistema !== false;
  s.setup = s.setup && typeof s.setup === 'object' ? s.setup : {};
  /* cronômetro: uma tarefa por vez; sobrevive a recarregar a página */
  s.timer = s.timer && s.timer.taskId && s.timer.start && s.tasks.some(t => t.id === s.timer.taskId) ? { taskId: s.timer.taskId, start: s.timer.start } : null;
  /* avisos já mandados: guarda só a última semana */
  const semana = addDays(-7);
  s.avisados = Object.fromEntries(Object.entries(s.avisados && typeof s.avisados === 'object' ? s.avisados : {}).filter(([, dia]) => dia >= semana));
  s.notes = Array.isArray(s.notes) ? s.notes.filter(Boolean) : [];
  s.notes.forEach(n => { n.id ||= uid(); n.created ||= new Date().toISOString(); });
  s.accounts = Array.isArray(s.accounts) ? s.accounts.filter(Boolean).map(a => ({ id: a.id || uid(), name: String(a.name || 'Conta'), initialBalance: Number(a.initialBalance) || 0 })) : base.accounts;
  s.financeCategories = Array.isArray(s.financeCategories) && s.financeCategories.length ? [...new Set(s.financeCategories.map(String).filter(Boolean))] : base.financeCategories;
  s.financeAccountId = s.financeAccountId || '';
  s.transactions = Array.isArray(s.transactions) ? s.transactions.filter(Boolean) : [];
  s.transactions.forEach(x => { x.id ||= uid(); x.amount = Number(x.amount) || 0; x.accountId = x.accountId || ''; });
  /* Estados anteriores não tinham contas. Vincula os lançamentos existentes
     à conta inicial para que o seletor e o saldo por conta não fiquem vazios. */
  if (s.accounts.length === 1 && s.accounts[0].id === 'account-principal') {
    s.transactions.forEach(x => { if (!x.accountId) x.accountId = s.accounts[0].id; });
  }
  s.blocks = s.blocks && typeof s.blocks === 'object' ? s.blocks : {};
  Object.keys(s.blocks).forEach(k => {
    if (!validIds.has(k)) { delete s.blocks[k]; return; }
    s.blocks[k] = (Array.isArray(s.blocks[k]) ? s.blocks[k] : []).filter(Boolean);
    s.blocks[k].forEach(b => { b.id ||= uid(); b.checked = Array.isArray(b.checked) ? b.checked : []; });
  });
  s.views = s.views && typeof s.views === 'object' ? s.views : {};
  s.financeMonth = /^\d{4}-\d{2}$/.test(s.financeMonth || '') ? s.financeMonth : monthKey(new Date());
  s.v = 2;
  return s;
}

let state = loadState();
let notificationOpen = false;
let toastTimer, saveTimer, savedTimer;
let cloudSaveTimer;
let cloudReady = false;

/* ---------- Sincronização com o servidor ----------
   Servido pelo servidor do Planner (no PC, no Docker ou em senas.com.br), o estado
   fica no servidor e vale para todos os aparelhos. Aberto como arquivo, fica só no
   navegador. Cada gravação diz em qual versão se baseou: se outro aparelho gravou
   antes, o servidor recusa (409) e esta tela carrega a versão nova, sem apagar nada. */
let cloudRev = null;
/* pela internet (senas.com.br): sessão vencida volta para o login e o menu ganha "Sair" */
let acessoPublico = false;
if (typeof window.fetch === 'function') {
  const fetchDoNavegador = window.fetch.bind(window);
  window.fetch = async (...args) => {
    const r = await fetchDoNavegador(...args);
    if (r.status === 401 && String(args[0]).startsWith('/api/')) location.href = '/entrar';
    return r;
  };
}
function verificarSessao() {
  if (!cloudEnabled()) return;
  fetch('/api/sessao', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(d => { acessoPublico = !!d?.publico; }).catch(() => { });
}
async function sairDaConta() {
  try { await fetch('/api/sair', { method: 'POST' }); } catch (e) { /* sem rede: o cookie vence sozinho */ }
  location.href = '/entrar';
}
function cloudEnabled() {
  return typeof fetch === 'function' && /^https?:$/.test(location.protocol);
}
/* uma gravação por vez: a segunda espera a primeira devolver a versão nova */
let filaGravacao = Promise.resolve();
let ultimaEdicao = 0;
function pushCloudState() {
  filaGravacao = filaGravacao.then(gravarNoServidor, gravarNoServidor);
  return filaGravacao;
}
async function gravarNoServidor() {
  if (!cloudEnabled() || !cloudReady) return;
  try {
    const r = await fetch('/api/state', { method: 'PUT', headers: { 'content-type': 'application/json', ...(cloudRev != null ? { 'x-sena-rev': String(cloudRev) } : {}) }, body: JSON.stringify(state) });
    const d = await r.json().catch(() => ({}));
    if (r.ok && d.rev != null) cloudRev = d.rev;
    if (r.status === 409 && d.estado) {
      cloudRev = d.estado._rev ?? null;
      state = sanitize(d.estado);
      localStorage.setItem(KEY, JSON.stringify(state));
      render();
      toast('Outro aparelho mudou o Planner agora. Carreguei a versão mais nova: confira a sua última alteração.');
    }
  } catch (e) { console.warn('[Sena] sincronização online indisponível', e); }
}
async function pullCloudState() {
  if (!cloudEnabled()) return;
  await filaGravacao;
  try {
    const response = await fetch('/api/state', { cache: 'no-store' });
    if (response.ok) {
      const remote = await response.json();
      if (remote && typeof remote === 'object') {
        cloudRev = remote._rev ?? null;
        state = sanitize(remote);
        localStorage.setItem(KEY, JSON.stringify(state));
        render();
        markSaved();
      }
    }
    cloudReady = true;
    if (response.status === 404) await pushCloudState();
  } catch (e) {
    cloudReady = true;
    console.warn('[Sena] não foi possível carregar o estado online', e);
  }
}

/* ---------- Persistência com indicador discreto ---------- */
function save() {
  ultimaEdicao = Date.now();
  const el = $('#saveState');
  if (el) el.innerHTML = `${icon('cloud')}<span>Salvando…</span>`;
  el?.classList.add('saving');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      markSaved();
      clearTimeout(cloudSaveTimer);
      cloudSaveTimer = setTimeout(pushCloudState, 220);
    } catch (e) {
      console.error('[Sena] falha ao salvar', e);
      const box = $('#saveState');
      if (box) box.innerHTML = `${icon('alert')}<span>Não foi possível salvar neste navegador.</span>`;
    }
  }, 180);
}
function markSaved() {
  const el = $('#saveState');
  if (!el) return;
  el.classList.remove('saving');
  const hora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date());
  el.innerHTML = `${icon('saved')}<span>Salvo às ${hora}</span>`;
  clearTimeout(savedTimer);
}
/* acao opcional: { label, fn } vira um botão no aviso (ex.: Desfazer) */
function toast(msg, acao) {
  const el = $('#toast');
  el.textContent = msg;
  if (acao) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'toast-acao'; b.textContent = acao.label;
    b.addEventListener('click', () => { el.classList.add('hidden'); acao.fn(); });
    el.append(b);
  }
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), acao ? 6000 : 3200);
}

/* ---------- Histórico: o que já foi concluído ---------- */
const estaConcluida = t => t.status === 'Concluída';
const tarefasAbertas = tasks => tasks.filter(t => !estaConcluida(t));
/* dia em que a tarefa foi concluída (ou o prazo, para registros antigos sem horário) */
const diaConclusao = t => (t.completedAt || '').slice(0, 10) || t.due || '';
/* cada conclusão vira um registro; tarefas repetidas têm um por dia cumprido */
function registrosHistorico(tasks) {
  const out = [];
  tasks.forEach(t => {
    const atual = estaConcluida(t) ? diaConclusao(t) : '';
    if (atual) out.push({ t, dia: atual, quando: t.completedAt || '', atual: true });
    if (t.repeat && t.repeat !== 'nao') (t.history || []).forEach(dia => { if (dia !== atual) out.push({ t, dia, quando: '', atual: false }); });
  });
  return out.sort((a, b) => b.dia.localeCompare(a.dia) || b.quando.localeCompare(a.quando));
}

/* ---------- Acesso a abas ---------- */
const areaTabs = (area = state.area) => state.tabs[area] || [];
const currentTabId = () => state.activeTabs[state.area];
const currentTab = () => areaTabs().find(t => t.id === currentTabId()) || areaTabs()[0];
const tabById = id => [...areaTabs('pessoal'), ...areaTabs('trabalho')].find(t => t.id === id);
const tasksOfTab = id => state.tasks.filter(t => t.tabId === id);
const blocksOfTab = id => state.blocks[id] || [];
const projectsOfTab = id => state.projects.filter(p => p.tabId === id);
const projectOf = t => t.projectId ? state.projects.find(p => p.id === t.projectId) : null;
const tasksOfProject = id => state.tasks.filter(t => t.projectId === id);

/* ---------- Visão por aba (busca, filtros, ordenação, colunas) ---------- */
function viewOf(tabId) {
  state.views[tabId] ||= {};
  const v = state.views[tabId];
  v.mode = ['lista', 'calendario', 'dia', 'historico'].includes(v.mode) ? v.mode : 'lista';
  v.search = typeof v.search === 'string' ? v.search : '';
  v.filters = v.filters && typeof v.filters === 'object' ? v.filters : {};
  v.filters.status = Array.isArray(v.filters.status) ? v.filters.status : [];
  v.filters.priority = Array.isArray(v.filters.priority) ? v.filters.priority : [];
  v.filters.owner = v.filters.owner || '';
  v.filters.requester = v.filters.requester || '';
  v.filters.category = v.filters.category || '';
  /* concluídas não aparecem mais nas listas (vão para o Histórico): o antigo filtro deixou de existir */
  v.filters.hideDone = false;
  v.sort = v.sort && v.sort.key ? v.sort : { key: 'due', dir: 'asc' };
  v.columns = Array.isArray(v.columns) && v.columns.length ? v.columns.filter(k => DEFAULT_COLUMNS.includes(k)) : [...DEFAULT_COLUMNS];
  v.day = isValidISODate(v.day) ? v.day : todayISO();
  v.calMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(v.calMonth || '') ? v.calMonth : monthKey(new Date());
  /* barra de dias: todos, atrasadas, sem data ou um dia (dia que já passou volta para "todos") */
  v.dia = ['todos', 'atrasadas', 'semdata'].includes(v.dia) || (isValidISODate(v.dia) && v.dia >= todayISO()) ? v.dia : 'todos';
  return v;
}
const activeFilterCount = v => v.filters.status.length + v.filters.priority.length +
  (v.filters.owner ? 1 : 0) + (v.filters.requester ? 1 : 0) + (v.filters.category ? 1 : 0) + (v.filters.hideDone ? 1 : 0);

function periodTasks(tasks) {
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const end = new Date(now);
  if (state.period === 'semana') end.setDate(now.getDate() + 7);
  else if (state.period === 'mes') end.setMonth(now.getMonth() + 1);
  else end.setFullYear(now.getFullYear() + 1);
  return tasks.filter(t => !t.due || (parseISO(t.due) >= now && parseISO(t.due) < end) || isOverdue(t));
}

function applyView(tasks, v) {
  const term = v.search.trim().toLowerCase();
  let out = tasks.filter(t => {
    if (v.filters.hideDone && t.status === 'Concluída') return false;
    if (v.filters.status.length && !v.filters.status.includes(t.status)) return false;
    if (v.filters.priority.length && !v.filters.priority.includes(t.priority)) return false;
    if (v.filters.owner && !t.owners.some(o => o.toLowerCase() === v.filters.owner.toLowerCase())) return false;
    if (v.filters.requester && (t.requester || '').toLowerCase() !== v.filters.requester.toLowerCase()) return false;
    if (v.filters.category && (t.category || '').toLowerCase() !== v.filters.category.toLowerCase()) return false;
    if (term) {
      const hay = [t.title, t.description, t.requester, t.category, projectOf(t)?.name, ...t.owners, ...t.dependents].join(' ').toLowerCase();
      if (!hay.includes(term)) return false;
    }
    return true;
  });
  const dir = v.sort.dir === 'desc' ? -1 : 1;
  const val = t => {
    if (v.sort.key === 'priority') return String(priorityRank[t.priority] ?? 9);
    if (v.sort.key === 'title') return (t.title || '').toLowerCase();
    if (v.sort.key === 'status') return String(STATUSES.indexOf(t.status));
    if (v.sort.key === 'created') return t.created || '';
    return (t.due || '9999-99-99') + ' ' + (t.time || '99:99');
  };
  return out.sort((a, b) => val(a).localeCompare(val(b), 'pt-BR') * dir || (a.time || '').localeCompare(b.time || ''));
}

/* ---------- Menu suspenso / bottom sheet ---------- */
let menuActions = [];
function closeMenu() { $('#menuRoot').innerHTML = ''; menuActions = []; }
function openMenu(anchor, items, title = '') {
  menuActions = items.filter(i => i !== 'sep');
  const html = items.map(item => {
    if (item === 'sep') return '<div class="menu-sep"></div>';
    const i = menuActions.indexOf(item);
    return `<button type="button" data-menu-action="${i}" class="${item.danger ? 'danger' : ''}" ${item.disabled ? 'disabled' : ''}>${icon(item.icon || 'folder')}<span>${esc(item.label)}</span></button>`;
  }).join('');
  $('#menuRoot').innerHTML = `<div class="menu-layer" data-menu-layer><div class="menu" role="menu">${title ? `<div class="menu-title">${esc(title)}</div>` : ''}${html}</div></div>`;
  const menu = $('#menuRoot .menu');
  if (window.matchMedia('(min-width:701px)').matches) {
    const r = anchor.getBoundingClientRect();
    const w = menu.offsetWidth, h = menu.offsetHeight;
    let left = Math.min(r.left, window.innerWidth - w - 12);
    let top = r.bottom + 6;
    if (top + h > window.innerHeight - 12) top = Math.max(12, r.top - h - 6);
    menu.style.left = Math.max(12, left) + 'px';
    menu.style.top = top + 'px';
  }
  menu.querySelector('button:not([disabled])')?.focus();
}

/* ---------- Linguagem natural em português (Notes) ---------- */
const WEEKDAYS = [['domingo'], ['segunda-feira', 'segunda'], ['terça-feira', 'terca-feira', 'terça', 'terca'], ['quarta-feira', 'quarta'], ['quinta-feira', 'quinta'], ['sexta-feira', 'sexta'], ['sábado', 'sabado']];
/* Fronteira de palavra que respeita acentos — \b do JS quebra em "amanhã" e "sábado". */
const wordRe = w => new RegExp('(?<![\\p{L}\\p{N}])(?:' + w + ')(?![\\p{L}\\p{N}])', 'iu');
function parseWhen(text) {
  const found = [];
  let due = '', time = '';
  /* consome a expressão no texto e guarda o trecho exato para limpar o título */
  const take = w => { const m = text.match(wordRe(w)); if (m) found.push(m[0]); return m; };
  const dm = text.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (dm) {
    let year = Number(dm[3] || new Date().getFullYear());
    if (year < 100) year += 2000;
    const month = Number(dm[2]), day = Number(dm[1]);
    const test = new Date(year, month - 1, day);
    if (test.getFullYear() === year && test.getMonth() === month - 1 && test.getDate() === day) {
      due = `${year}-${pad(month)}-${pad(day)}`;
      found.push(dm[0]);
    }
  }
  if (!due) {
    let m;
    if (m = take('depois de amanh[ãa]')) due = addDays(2);
    else if (m = take('amanh[ãa]')) due = addDays(1);
    else if (m = take('hoje')) due = addDays(0);
    else if (m = take('pr[óo]xima semana|semana que vem')) due = addDays(7);
    else if (m = take('em \\d{1,2} dias?')) due = addDays(Number(m[0].match(/\d+/)[0]));
  }
  if (!due) {
    for (let i = 0; i < WEEKDAYS.length; i++) {
      const m = take(WEEKDAYS[i].join('|'));
      if (!m) continue;
      const today = new Date(); today.setHours(12, 0, 0, 0);
      let delta = (i - today.getDay() + 7) % 7;
      if (delta === 0) delta = 7;
      const d = new Date(today); d.setDate(d.getDate() + delta);
      due = iso(d);
      break;
    }
  }
  const t1 = text.match(/(?<![\d:])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])/);
  const t2 = text.match(/(?<![\p{L}\p{N}])([01]?\d|2[0-3])\s*h(?:oras)?(?:\s*([0-5]\d))?(?![\p{L}\p{N}])/iu);
  if (t1) { time = `${pad(t1[1])}:${t1[2]}`; found.push(t1[0]); }
  else if (t2) { time = `${pad(t2[1])}:${t2[2] || '00'}`; found.push(t2[0]); }
  let title = text;
  found.forEach(f => { title = title.replace(f, ' '); });
  /* tira as palavras de ligação que sobram no fim ("... de vendas na") — uma de cada
     vez, porque remover "as" pode deixar "na" exposto logo atrás */
  const ligacao = /\s(?:às|as|ás|no dia|dia|para|pra|at[ée]|em|de|da|do|das|dos|na|no|nas|nos|e)\s*$/iu;
  title = title.replace(/\s+/g, ' ').trim();
  while (ligacao.test(title)) title = title.replace(ligacao, '');
  title = title.replace(/\s*[,;.\-]\s*$/, '').trim();
  return { due, time, title: title.slice(0, 90), found };
}

/* teclas de atalho das áreas (o ? mostra a lista) */
const ATALHOS_AREA = { '0': 'hoje', '1': 'pessoal', '2': 'trabalho', '3': 'notes', '4': 'bda', '5': 'agentes', '6': 'captura' };
