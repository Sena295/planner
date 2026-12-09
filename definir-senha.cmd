@echo off
rem ============================================================
rem  Sena Planner: define (ou troca) o usuario e a senha do acesso pela internet.
rem  A senha nao aparece na tela e nunca e salva: so o hash dela, em dados\acesso.json.
rem  Trocar a senha desconecta todos os aparelhos.
rem ============================================================
docker exec -it planner-web-1 node backend/acesso.cjs definir
if errorlevel 1 (
  echo.
  echo Nao consegui falar com o container. O Docker esta aberto e o Planner rodando?
  echo Rode atualizar-docker.cmd e tente de novo.
)
pause