@echo off
rem ============================================================
rem  Sena Planner: liga o Claude (assinatura) no Docker.
rem  Gera o token, grava no .env sem mostrar, recria o Planner e testa.
rem  Passo a passo: USAR-CLAUDE-PELA-ASSINATURA.md
rem ============================================================
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\windows\configurar-claude.ps1"
echo.
pause