# Configura o Claude (assinatura) no Planner do Docker: pega o token, grava no .env sem mostrar
# na tela, recria o container e testa. Veja USAR-CLAUDE-PELA-ASSINATURA.md.
# Uso: configurar-claude-assinatura.cmd
param(
  [switch]$Simular,        # teste: nao abre o claude nem o Docker; o token vem da variavel SENA_TOKEN_TESTE
  [string]$Raiz = ''
)
$ErrorActionPreference = 'Stop'
if (-not $Raiz) { $Raiz = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path }
$arquivoEnv = Join-Path $Raiz '.env'
$exemplo = Join-Path $Raiz '.env.exemplo'
$compose = Join-Path $Raiz 'docker\docker-compose.yml'

function Passo($t) { Write-Host "`n==> $t" -ForegroundColor Cyan }
function Falha($t) { Write-Host "`nPARADO: $t" -ForegroundColor Red; exit 1 }

Write-Host 'Claude pela assinatura no Planner' -ForegroundColor White
Write-Host 'Voce precisa de uma assinatura Claude (Pro ou Max). Isto NAO usa chave de API nem cobra creditos.'

# ---------- 1. gerar o token ----------
if (-not $Simular) {
  Passo '1. Gerar o token da assinatura'
  if (-not (Get-Command claude -ErrorAction SilentlyContinue)) {
    Write-Host 'O Claude Code nao esta instalado neste computador. Instale com UM destes comandos e rode este arquivo de novo:' -ForegroundColor Yellow
    Write-Host '   irm https://claude.ai/install.ps1 | iex'
    Write-Host '   npm install -g @anthropic-ai/claude-code      (se tiver o Node.js)'
    exit 1
  }
  $resp = Read-Host 'Ja tem um token copiado (comeca com sk-ant-oat01-)? Digite S para pular, ou so Enter para gerar agora'
  if ($resp.Trim().ToUpper() -ne 'S') {
    Write-Host "`nVai abrir o login no navegador. Entre na conta do Claude que tem a assinatura." -ForegroundColor Yellow
    Write-Host 'No fim, o Claude mostra um token que comeca com sk-ant-oat01-. COPIE o token inteiro.' -ForegroundColor Yellow
    Write-Host 'Se o token aparecer em varias linhas, copie tudo, sem pular nada.' -ForegroundColor Yellow
    Read-Host "`nAperte Enter para continuar" | Out-Null
    & claude setup-token
    Write-Host ''
  }
}

# ---------- 2. receber e conferir o token ----------
Passo '2. Colar o token'
function LerToken {
  if ($Simular -and $env:SENA_TOKEN_TESTE) { return $env:SENA_TOKEN_TESTE }
  $ss = Read-Host 'Cole o token aqui (ele NAO aparece na tela) e aperte Enter' -AsSecureString
  $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($ss)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}
$token = $null
for ($i = 1; $i -le 3; $i++) {
  $t = (LerToken)
  $t = ($t -replace '\s', '').Trim('"', "'")
  if ($t -match '^sk-ant-api') { Write-Host 'Isso e uma CHAVE DE API (cobrada a parte), nao o token da assinatura. Use o token que o "claude setup-token" mostra: comeca com sk-ant-oat01-.' -ForegroundColor Yellow; continue }
  if ($t -notmatch '^sk-ant-oat\d*-[A-Za-z0-9_\-]{30,}$') { Write-Host "Nao parece um token valido (tamanho $($t.Length)). Ele comeca com sk-ant-oat01- e tem uns 100 caracteres. Cole de novo, inteiro." -ForegroundColor Yellow; continue }
  $token = $t; break
}
if (-not $token) { Falha 'nao recebi um token valido. Rode de novo e cole o token inteiro.' }
Write-Host "  token recebido: $($token.Length) caracteres, comeca com $($token.Substring(0, 12))" -ForegroundColor Green

# ---------- 3. gravar no .env (troca so a linha do token; o resto fica como esta) ----------
Passo '3. Gravando no .env'
$linhas = @()
if (Test-Path $arquivoEnv) {
  $linhas = @(Get-Content $arquivoEnv -Encoding UTF8)
  if (-not $Simular) { Copy-Item $arquivoEnv "$arquivoEnv.antes-do-claude" -Force; Write-Host '  copia do .env antigo: .env.antes-do-claude' }
} elseif (Test-Path $exemplo) { $linhas = @(Get-Content $exemplo -Encoding UTF8) }
$achou = $false
$novas = New-Object System.Collections.Generic.List[string]
foreach ($l in $linhas) {
  if ($l -match '^\s*#?\s*CLAUDE_CODE_OAUTH_TOKEN\s*=') { if (-not $achou) { $achou = $true; $novas.Add("CLAUDE_CODE_OAUTH_TOKEN=$token") } }
  else { $novas.Add($l) }
}
if (-not $achou) { $novas.Add("CLAUDE_CODE_OAUTH_TOKEN=$token") }
[IO.File]::WriteAllText($arquivoEnv, (($novas -join "`n") + "`n"), (New-Object Text.UTF8Encoding $false))
Write-Host "  gravado em $arquivoEnv"
if ($Simular) { Write-Host "`nSIMULACAO terminou aqui (Docker nao foi tocado)." -ForegroundColor Yellow; exit 0 }

# ---------- 4. recriar o container com o token ----------
Passo '4. Recriando o Planner no Docker (leva alguns segundos)'
docker info *> $null
if ($LASTEXITCODE -ne 0) { Falha 'o Docker nao esta rodando. Abra o Docker Desktop, espere ficar verde e rode de novo (o token ja esta salvo no .env).' }
$perfil = @()
if (Test-Path (Join-Path $Raiz 'dados\cloudflared\config.yml')) { $perfil = @('--profile', 'internet') }
docker compose -f $compose @perfil up -d --build
if ($LASTEXITCODE -ne 0) { Falha 'o docker compose falhou. Veja a mensagem acima.' }
$pronto = $false
for ($i = 0; $i -lt 40; $i++) {
  try { if ((Invoke-WebRequest 'http://127.0.0.1:8877/api/ia/status' -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200) { $pronto = $true; break } } catch { }
  Start-Sleep 2
}
if (-not $pronto) { Falha 'o Planner nao respondeu em 80 segundos. Veja: docker logs planner-web-1 --tail 40' }

# ---------- 5. testar de verdade ----------
Passo '5. Testando o Claude de dentro do container'
$saida = (docker exec planner-web-1 node backend/diagnostico-ia.cjs 2>&1 | Out-String)
Write-Host $saida
if ($saida -match 'cli\s+FUNCIONA') {
  Write-Host 'PRONTO: o Claude pela assinatura esta funcionando no Planner.' -ForegroundColor Green
  Write-Host 'Dica: em Planner > menu ... > Motores de IA, marque "Claude (sua assinatura)" como Preferido.'
} else {
  Write-Host 'O Claude ainda nao funcionou. Leia a linha "cli" acima:' -ForegroundColor Yellow
  Write-Host '  - "401 OAuth access token is invalid": o token foi colado errado ou cortado. Rode de novo e gere outro.'
  Write-Host '  - "nao configurado": o .env nao chegou ao container. Rode este arquivo de novo.'
  Write-Host '  - outro erro: copie a linha "cli" e mande para o Claude que esta ajudando.'
  exit 1
}
