@echo off
rem ============================================================
rem  Liga (ou desliga) o Planner sozinho quando o Windows inicia:
rem   - o servidor com IA e voz (porta 8878), sem janela
rem   - o Docker Desktop, que sobe o container do Planner (8877)
rem  Para desligar: rode este arquivo de novo e escolha D.
rem ============================================================
set "ATALHO=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\Sena Planner (servidor).lnk"
set "VBS=%~dp0scripts\windows\servidor-oculto.vbs"
set "DOCKERCFG=%APPDATA%\Docker\settings-store.json"

if exist "%ATALHO%" (
  choice /c LD /n /m "O inicio automatico ja esta ligado. [L] manter ligado ou [D] desligar? "
  if errorlevel 2 (
    del "%ATALHO%"
    echo Inicio automatico do servidor desligado.
    pause & exit /b 0
  )
)

powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut('%ATALHO%'); $s.TargetPath='wscript.exe'; $s.Arguments='\"%VBS%\"'; $s.WorkingDirectory='%~dp0'; $s.Description='Sena Planner: servidor com IA e voz'; $s.Save()"
echo Servidor do Planner vai subir sozinho ao entrar no Windows.

if exist "%DOCKERCFG%" (
  powershell -NoProfile -Command "$f='%DOCKERCFG%'; $j=Get-Content $f -Raw | ConvertFrom-Json; $j | Add-Member -Force NoteProperty AutoStart $true; $j | ConvertTo-Json -Depth 20 | Set-Content -Encoding utf8 $f"
  echo Docker Desktop configurado para abrir ao entrar no Windows.
) else (
  echo Docker Desktop: ligue em Settings, General, "Start Docker Desktop when you sign in".
)

wscript.exe "%VBS%"
echo Pronto. O servidor ja esta subindo agora tambem.
pause
