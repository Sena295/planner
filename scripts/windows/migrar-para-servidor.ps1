# Leva o Planner deste PC para o servidor: desliga o tunel daqui e copia dados, login e tunel
# para a pasta de rede, de onde o servidor sobe tudo. Veja MIGRAR-PARA-O-SERVIDOR.md.
# Uso: migrar-para-o-servidor.cmd           (faz a migracao, pede confirmacao)
#      migrar-para-o-servidor.cmd /ver      (so mostra o que faria, sem mudar nada)
param(
  [switch]$Ver,
  [switch]$Sim,   # ja confirmado (uso por outra ferramenta); sem isso o script pergunta
  [string]$Destino = '\\192.168.1.13\Backup\Main - Pessoal\Planner Agent'
)
$ErrorActionPreference = 'Stop'
$raiz = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$dados = Join-Path $raiz 'dados'
$compose = Join-Path $raiz 'docker\docker-compose.yml'
$ts = Get-Date -Format 'yyyyMMdd-HHmmss'
$dd = Join-Path $Destino 'dados'

function Passo($t) { Write-Host "`n==> $t" -ForegroundColor Cyan }
function Falha($t) { Write-Host "`nPARADO: $t" -ForegroundColor Red; exit 1 }
function Faz($descricao, [scriptblock]$acao) {
  if ($Ver) { Write-Host "  [so ver] $descricao" -ForegroundColor DarkGray } else { Write-Host "  $descricao"; & $acao }
}

Write-Host "Migracao do Planner para o servidor" -ForegroundColor White
if ($Ver) { Write-Host "(modo /ver: nada sera alterado)" -ForegroundColor Yellow }

Passo 'Conferindo'
if (-not (Test-Path (Join-Path $dados 'sena-planner-data.json'))) { Falha "nao achei $dados\sena-planner-data.json" }
if (-not (Test-Path (Join-Path $dados 'acesso.json'))) { Falha "nao achei $dados\acesso.json (rode definir-senha.cmd antes)" }
if (-not (Test-Path (Join-Path $dados 'cloudflared\config.yml'))) { Falha "nao achei $dados\cloudflared\config.yml (o tunel nao esta configurado aqui)" }
if (-not (Test-Path $Destino)) { Falha "nao consegui abrir a pasta de rede: $Destino" }
Write-Host "  dados, login e tunel encontrados neste PC"
Write-Host "  pasta de destino acessivel: $Destino"
if (Test-Path (Join-Path $dd 'sena-planner-data.json')) {
  Write-Host "  AVISO: o servidor ja tem dados. Eles serao guardados como ...antes-da-migracao-$ts e os deste PC passam a valer." -ForegroundColor Yellow
}
docker info *> $null
if ($LASTEXITCODE -ne 0) { Falha 'o Docker nao esta rodando neste PC. Abra o Docker Desktop e rode de novo.' }

Write-Host "`nO site https://planner.senaz.com.br vai sair do ar ate voce rodar atualizar-docker.cmd no servidor." -ForegroundColor Yellow
if (-not $Ver -and -not $Sim) {
  $r = Read-Host 'Digite SIM para continuar'
  if ($r.Trim().ToUpper() -ne 'SIM') { Write-Host 'Cancelado. Nada foi alterado.'; exit 0 }
}

Passo '1. Desligando o tunel deste PC'
Faz 'docker compose --profile internet stop tunel' { docker compose -f $compose --profile internet stop tunel | Out-Null }

Passo '2. Parando o Planner por alguns segundos (para o arquivo nao mudar durante a copia)'
Faz 'docker compose stop web' { docker compose -f $compose stop web | Out-Null }

Passo '3. Backup datado dos dados deste PC'
Faz "dados\backups\sena-planner-data-antes-da-migracao-$ts.json" {
  New-Item -ItemType Directory -Force (Join-Path $dados 'backups') | Out-Null
  Copy-Item (Join-Path $dados 'sena-planner-data.json') (Join-Path $dados "backups\sena-planner-data-antes-da-migracao-$ts.json")
}

Passo '4. Copiando para o servidor'
Faz "criar $dd" { New-Item -ItemType Directory -Force $dd | Out-Null }
$est = Join-Path $dd 'sena-planner-data.json'
if (Test-Path $est) { Faz 'guardar os dados que o servidor ja tinha' { Copy-Item $est "$est.antes-da-migracao-$ts" } }
Faz 'tarefas, notas e projetos (sena-planner-data.json)' { Copy-Item (Join-Path $dados 'sena-planner-data.json') $est -Force }
foreach ($a in 'acesso.json', 'sessoes.json', 'ia-config.json') {
  if (Test-Path (Join-Path $dados $a)) { Faz "$a" { Copy-Item (Join-Path $dados $a) (Join-Path $dd $a) -Force } }
}
Faz 'credencial e configuracao do tunel (cloudflared\)' {
  New-Item -ItemType Directory -Force (Join-Path $dd 'cloudflared') | Out-Null
  Copy-Item (Join-Path $dados 'cloudflared\*') (Join-Path $dd 'cloudflared') -Recurse -Force
}
if (-not $Ver) {
  foreach ($a in 'sena-planner-data.json', 'acesso.json') {
    $h1 = (Get-FileHash (Join-Path $dados $a)).Hash; $h2 = (Get-FileHash (Join-Path $dd $a)).Hash
    if ($h1 -ne $h2) { Falha "a copia de $a ficou diferente do original. Nada mais foi alterado; rode de novo." }
  }
  Write-Host '  copias conferidas (iguais aos originais)' -ForegroundColor Green
}

Passo '5. Impedindo que este PC ligue o tunel de novo por engano'
Faz 'dados\cloudflared -> dados\cloudflared.movido-para-servidor' {
  $velho = Join-Path $dados 'cloudflared.movido-para-servidor'
  if (Test-Path $velho) { Remove-Item $velho -Recurse -Force }
  Rename-Item (Join-Path $dados 'cloudflared') 'cloudflared.movido-para-servidor'
}

Passo '6. Religando o Planner deste PC (sem tunel)'
Faz 'docker compose start web' { docker compose -f $compose start web | Out-Null }

Write-Host "`nPRONTO." -ForegroundColor Green
if ($Ver) { Write-Host 'Era so uma previa. Rode sem /ver para fazer de verdade.' -ForegroundColor Yellow; exit 0 }
Write-Host @"

Proximo passo, NO SERVIDOR (192.168.1.13):
  1. Abra o Docker Desktop e espere ficar verde.
  2. Abra  C:\Cloud\Backup\Main - Pessoal\Planner Agent
  3. De dois cliques em  atualizar-docker.cmd
  4. Abra https://planner.senaz.com.br e entre.
Guia completo (IA, ficar ligado 24h, problemas): MIGRAR-PARA-O-SERVIDOR.md

Daqui para frente use so o Planner do servidor.
"@
