@echo off
title Site CAOS - Loja + Admin + API
cd /d "%~dp0"
echo.
echo Iniciando site CAOS com API integrada...
echo URL: http://127.0.0.1:5173
echo.
echo Para abrir no celular:
echo 1. Conecte o celular no mesmo Wi-Fi do computador.
echo 2. Veja abaixo o IPv4 da sua rede Wi-Fi.
echo 3. No celular, abra: http://SEU-IP:5173/shop
echo.
ipconfig | findstr /i "IPv4"
echo.
echo Importante: deixe esta janela aberta.
echo O admin e o catalogo vao salvar produtos na base compartilhada do projeto.
echo.
npm.cmd start
pause
