@echo off
rem ============================================================
rem  Sena Planner: sobe ou atualiza o Docker com a versao desta pasta.
rem  Funciona em qualquer computador que tenha o Docker Desktop.
rem  Passo a passo completo: COMO-ATUALIZAR-O-DOCKER.md
rem
rem  1. Na primeira vez, traz os seus dados do Planner antigo
rem     (de dentro do container ou da pasta legado\planner-antigo) para .\dados
rem  2. Guarda um backup datado dos dados
rem  3. Reconstroi a imagem e sobe o container (porta 127.0.0.1:8877)
rem  4. Confere se o app, a IA e a voz responderam
rem ============================================================
cd /d "%~dp0"
if not exist dados mkdir dados

docker info >nul 2>&1
if errorlevel 1 (
  echo O Docker nao esta rodando. Abra o Docker Desktop, espere ele ficar verde e rode de novo.
  pause & exit /b 1
)

if not exist dados\sena-planner-data.json (
  echo Procurando os seus dados do Planner antigo...
  docker cp planner-web-1:/app/dados/sena-planner-data.json dados\sena-planner-data.json >nul 2>&1
  if not exist dados\sena-planner-data.json docker cp planner-web-1:/app/sena-planner-data.json dados\sena-planner-data.json >nul 2>&1
  if not exist dados\sena-planner-data.json if exist legado\planner-antigo\dados\sena-planner-data.json copy /y legado\planner-antigo\dados\sena-planner-data.json dados\ >nul
  if not exist dados\sena-planner-data.json if exist legado\planner-antigo\sena-planner-data.json copy /y legado\planner-antigo\sena-planner-data.json dados\ >nul
  if exist dados\sena-planner-data.json (echo   Dados encontrados e copiados para .\dados) else (echo   Nenhum dado antigo encontrado: o Planner comeca vazio.)
)

if exist dados\sena-planner-data.json (
  if not exist dados\backups mkdir dados\backups
  powershell -NoProfile -Command "Copy-Item 'dados\sena-planner-data.json' ('dados\backups\sena-planner-data-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.json')"
  echo Backup salvo em dados\backups
)

if not exist .env (
  echo.
  echo AVISO: sem arquivo .env a IA fica desligada no Docker ^(a Captura usa o modo local^).
  echo        Copie .env.exemplo para .env e preencha o token. Veja COMO-ATUALIZAR-O-DOCKER.md
  echo.
)

rem com o tunel configurado em dados\cloudflared, sobe tambem o acesso pela internet (planner.senaz.com.br)
set PERFIL=
if exist dados\cloudflared\config.yml set PERFIL=--profile internet

echo Construindo e subindo o container (a primeira vez demora alguns minutos)...
docker compose -f docker\docker-compose.yml %PERFIL% up -d --build
if errorlevel 1 ( echo Falhou o docker compose. & pause & exit /b 1 )
if defined PERFIL echo Acesso pela internet ligado: tunel da Cloudflare rodando.
if not exist dados\acesso.json if defined PERFIL echo AVISO: falta a senha da internet. Rode definir-senha.cmd

echo Esperando o app responder...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\windows\conferir-planner.ps1"
echo.
echo Abra pelo endereco de sempre (no servidor, http://127.0.0.1:9003; neste PC, http://127.0.0.1:8877).
pause
