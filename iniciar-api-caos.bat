@echo off
title API CAOS
cd /d "%~dp0"
echo.
echo Iniciando API da CAOS...
echo URL: http://127.0.0.1:8787
echo.
echo Antes de usar, deixe tambem o iniciar-postgres-caos.bat aberto.
echo Deixe esta janela aberta enquanto estiver usando o admin/site.
echo.
npm.cmd run api
pause
