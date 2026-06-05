@echo off
title CAOS com Banco
cd /d "%~dp0"
echo Abrindo site CAOS com API integrada...
start "Site CAOS" "%~dp0iniciar-site-caos.bat"
echo.
echo Pronto. Deixe a janela do site aberta.
echo Abra o site em http://127.0.0.1:5173/shop
pause
