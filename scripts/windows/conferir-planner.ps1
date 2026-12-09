# Espera o Planner do Docker responder e mostra o estado da IA e da voz.
# A IA pode levar alguns segundos a mais (a ponte espera o servidor do PC subir).
$conteudo = ''
for ($i = 0; $i -lt 30; $i++) {
  try {
    $conteudo = (Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 http://127.0.0.1:8877/api/ia/status).Content
    if ($conteudo -match '"ia":true' -or $i -ge 10) { break }
  } catch { }
  Start-Sleep 2
}
if (-not $conteudo) { Write-Host 'O app nao respondeu em 60 s. Veja: docker logs planner-web-1'; exit 1 }
Write-Host ''
Write-Host 'Pronto. Estado da IA e da voz:'
Write-Host $conteudo
if ($conteudo -notmatch '"ia":true') {
  Write-Host 'IA desligada: crie o .env com o token (veja COMO-ATUALIZAR-O-DOCKER.md) ou, neste PC, deixe o atalho "Abrir Planner com IA" ligado.'
}
exit 0
