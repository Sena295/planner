/* Gera capturas de tela dos estados principais usando o Chrome instalado.
   Uso: node shots.cjs                                                     */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const dir = __dirname;
const out = path.join(dir, 'shots');
fs.mkdirSync(out, { recursive: true });
const html = fs.readFileSync(path.join(dir, '..', 'frontend', 'dist', 'index.html'), 'utf8');

/* cada cena roda depois do app iniciar, no mesmo documento */
const scenes = [
  ['01-lista-clara', 1440, 1000, `notificationOpen=false;renderNotifications();`],
  ['02-menu-aba', 1440, 1000, `notificationOpen=false;renderNotifications();tabMenu(document.querySelector('[data-tab-menu]'),state.tabs.pessoal[0].id);`],
  ['03-excluir-aba', 1440, 1000, `notificationOpen=false;renderNotifications();deleteTabDialog(state.tabs.pessoal[0].id);`],
  ['04-calendario-escuro', 1440, 1000, `notificationOpen=false;state.theme='dark';state.area='trabalho';render();viewOf(currentTab().id).mode='calendario';render();`],
  ['05-financeiro', 1440, 1000, `notificationOpen=false;state.activeTabs.pessoal=state.tabs.pessoal[1].id;render();`],
  ['06-filtros', 1440, 1000, `notificationOpen=false;renderNotifications();filtersDialog();`],
  ['07-notes-deteccao', 1440, 1000, `notificationOpen=false;state.area='notes';render();document.querySelector('#noteInput').value='Reunião de fechamento amanhã às 14h30';renderNoteDetection();`],
  ['08-dia-escuro', 1440, 1000, `notificationOpen=false;state.theme='dark';state.area='trabalho';render();const v=viewOf(currentTab().id);v.mode='dia';v.day=todayISO();render();`],
  ['09-mobile-lista', 500, 900, `notificationOpen=false;renderNotifications();`],
  ['10-mobile-sheet', 500, 900, `notificationOpen=false;renderNotifications();window.matchMedia=q=>({matches:false,media:q,addListener(){},removeListener(){}});taskMenu(document.querySelector('[data-task-menu]'),state.tasks.find(t=>t.area==='pessoal').id);`],
  ['11-tarefa-dialogo', 1440, 1000, `notificationOpen=false;renderNotifications();taskDialog(state.tasks[0].id);`],
  ['12-vazio-busca', 1440, 1000, `notificationOpen=false;renderNotifications();viewOf(currentTab().id).search='zzzz';render();`],
  ['13-repeticao-lista', 1440, 1000, `notificationOpen=false;renderNotifications();
    const t=state.tasks.find(x=>x.area==='pessoal');t.repeat='diario';t.due=todayISO();t.cycleDate=t.due;t.title='Revisar vendas do dia';
    t.history=[addDays(-1),addDays(-2),addDays(-4)];
    const u=state.tasks.filter(x=>x.area==='pessoal')[1];if(u){u.repeat='uteis';u.due=todayISO();u.cycleDate=u.due;u.title='Conferir chamados abertos';u.history=[addDays(-1)];}
    render();`],
  ['16-repete-mensal', 1440, 1000, `notificationOpen=false;renderNotifications();
    const t=state.tasks.find(x=>x.area==='pessoal');
    t.title='Fechar a fatura do cartao';t.description='Conferir lancamentos e pagar';
    t.repeat='mensal';t.monthDay=5;t.every=1;t.due='2026-10-05';t.cycleDate='2026-10-05';t.anchor=t.due;
    t.history=['2026-09-05','2026-08-05','2026-06-05'];
    render();taskDialog(t.id);`],
  ['15-dias-da-semana', 1440, 1000, `notificationOpen=false;renderNotifications();
    const t=state.tasks.find(x=>x.area==='pessoal');
    t.title='Montar o planilhao';t.description='Fechamento de vendas da semana';
    t.repeat='dias';t.days=[3,4];t.due='2026-09-23';t.cycleDate='2026-09-23';
    t.history=['2026-09-16','2026-09-17','2026-09-10'];
    render();taskDialog(t.id);`],
  ['14-repeticao-dialogo', 1440, 1000, `notificationOpen=false;renderNotifications();
    const t=state.tasks.find(x=>x.area==='pessoal');t.repeat='diario';t.due=todayISO();t.cycleDate=t.due;t.title='Revisar vendas do dia';
    t.history=[addDays(-1),addDays(-2),addDays(-4),addDays(-5)];
    render();taskDialog(t.id);`]
];

for (const [name, w, h, code] of scenes) {
  const file = path.join(out, `${name}.html`);
  /* o Chrome dispara um resize ao aplicar --window-size, e o app fecha menus nesse
     evento; por isso a cena é montada de novo depois do resize, antes da captura */
  const scene = `function cena(){try{sessionStorage.setItem('sena-notifications-shown','1');${code}}catch(e){document.title='ERRO: '+e.message;console.error(e)}}
    cena(); window.addEventListener('resize', function(){ setTimeout(cena, 0); });`;
  fs.writeFileSync(file, html.replace('</body>', `<script>${scene}</script></body>`), 'utf8');
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--virtual-time-budget=2500',
    `--window-size=${w},${h}`, `--screenshot=${path.join(out, name + '.png')}`, 'file:///' + file.replace(/\\/g, '/')],
    { stdio: 'pipe' });
  fs.unlinkSync(file);
  console.log('capturado', name);
}
