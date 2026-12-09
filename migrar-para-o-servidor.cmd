@echo off
rem ============================================================
rem  Sena Planner: leva o Planner deste PC para o servidor (192.168.1.13).
rem  Desliga o tunel daqui e copia dados, login e tunel para a pasta de rede.
rem  Use  migrar-para-o-servidor.cmd /ver  para so ver o que ele faria.
rem  Passo a passo completo: MIGRAR-PARA-O-SERVIDOR.md
rem ============================================================
cd /d "%~dp0"
set VER=
if /i "%~1"=="/ver" set VER=-Ver
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\windows\migrar-para-servidor.ps1" %VER%
echo.
pause