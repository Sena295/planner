/* Monta frontend/dist/index.html a partir de frontend/src/: preserva o CSS aprovado do protótipo
   e injeta a camada nova de estilos, o markup e o JavaScript.
   Uso: node scripts/build.cjs                                                   */
const fs = require('node:fs');
const path = require('node:path');

const dir = path.resolve(__dirname, '..');
const src = p => fs.readFileSync(path.join(dir, 'frontend', 'src', p), 'utf8');

// CSS base: extraído do protótipo aprovado (index-v1.backup.html), sem reescrever nada.
const baseHtml = fs.readFileSync(path.join(dir, 'frontend', 'base', 'prototipo-v1.html'), 'utf8');
const baseCss = baseHtml.slice(baseHtml.indexOf('<style>') + 7, baseHtml.indexOf('</style>'));

const js = ['app-core.js', 'app-render.js', 'app-dialogs.js', 'app-agentes.js', 'app-captura.js', 'app-monitor.js', 'app-produtividade.js', 'app-atlas.js', 'app-events.js', 'app-agentes-eventos.js', 'app-captura-eventos.js', 'app-produtividade-eventos.js'].map(src).join('\n\n');

const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#111111" media="(prefers-color-scheme: dark)">
  <meta name="description" content="Sena Planner — tarefas, agenda, finanças, notas e blocos em um só lugar.">
  <title>Sena Planner</title>
  <link rel="icon" type="image/svg+xml" href="/sena-planner.svg">
  <link rel="manifest" href="/manifest.webmanifest">
  <link rel="apple-touch-icon" href="/icons/icon-180.png">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="Planner">
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
  <link rel="apple-touch-startup-image" href="/icons/splash-1290x2796.png" media="(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)">
  <link rel="apple-touch-startup-image" href="/icons/splash-1179x2556.png" media="(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)">
  <link rel="apple-touch-startup-image" href="/icons/splash-1284x2778.png" media="(device-width: 428px) and (device-height: 926px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)">
  <link rel="apple-touch-startup-image" href="/icons/splash-1170x2532.png" media="(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)">
  <link rel="apple-touch-startup-image" href="/icons/splash-1125x2436.png" media="(device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)">
  <link rel="apple-touch-startup-image" href="/icons/splash-1242x2688.png" media="(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)">
  <link rel="apple-touch-startup-image" href="/icons/splash-828x1792.png" media="(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)">
  <link rel="apple-touch-startup-image" href="/icons/splash-1242x2208.png" media="(device-width: 414px) and (device-height: 736px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)">
  <link rel="apple-touch-startup-image" href="/icons/splash-750x1334.png" media="(device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)">
  <link rel="apple-touch-startup-image" href="/icons/splash-640x1136.png" media="(device-width: 320px) and (device-height: 568px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <!-- a fonte carrega sem travar a primeira pintura da tela -->
  <link rel="preload" as="style" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" onload="this.onload=null;this.rel='stylesheet'">
  <noscript><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet"></noscript>
  <style>
${baseCss}
/* ================= camada v2 ================= */
${src('extra.css')}
  </style>
</head>
<body>
${src('body.html')}
  <script>
${js}
  </script>
</body>
</html>
`;

fs.mkdirSync(path.join(dir, 'frontend', 'dist'), { recursive: true });
fs.writeFileSync(path.join(dir, 'frontend', 'dist', 'index.html'), html, 'utf8');
console.log('index.html gerado —', (Buffer.byteLength(html) / 1024).toFixed(1), 'KB');
