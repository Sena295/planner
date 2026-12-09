@echo off
rem ============================================================
rem  Sena Planner sem Docker: sobe o servidor Node na porta 8878
rem  (se ainda nao estiver de pe) e abre a Captura no navegador.
rem  Usa a IA do Claude Code instalado neste PC e o Whisper do Yuno.
rem  Para o Docker, use atualizar-docker.cmd.
rem ============================================================
cd /d "%~dp0"
set PORT=8878
powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://127.0.0.1:8878/api/ia/status | Out-Null; exit 0 } catch { exit 1 }"
if errorlevel 1 (
  start "Sena Planner (servidor)" /min cmd /c "node scripts\build.cjs && node backend\servidor.cjs"
  timeout /t 3 /nobreak >nul
)
start "" "http://127.0.0.1:8878/#captura"
exit /b 0
