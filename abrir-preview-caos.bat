@echo off
cd /d "%~dp0"

if not exist "dist\index.html" (
  call npm.cmd run build
)

start "CAOS Preview Server" /min "C:\Program Files\nodejs\node.exe" "server.mjs"
echo Preview iniciado em http://127.0.0.1:5173/
echo Volte ao navegador do Codex e recarregue a pagina.
