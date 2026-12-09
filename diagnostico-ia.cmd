@echo off
rem ============================================================
rem  Sena Planner: diagnostico da IA. Testa cada motor com uma chamada de verdade
rem  e mostra o erro exato. Nunca imprime chaves ou tokens.
rem  Explicacao: IA-INSTALAR-NO-SERVIDOR.md
rem ============================================================
cd /d "%~dp0"
docker ps --filter name=planner-web-1 --format "{{.Names}}" 2>nul | findstr /c:"planner-web-1" >nul
if not errorlevel 1 (
  echo Diagnostico dentro do container planner-web-1:
  echo.
  docker exec planner-web-1 node backend/diagnostico-ia.cjs
) else (
  echo Container planner-web-1 nao encontrado. Diagnostico direto com o Node deste computador:
  echo.
  node backend\diagnostico-ia.cjs
)
echo.
pause