@echo off
title PostgreSQL Local - CAOS
cd /d "%~dp0"
echo.
echo Iniciando PostgreSQL local da CAOS...
echo Porta: 5433
echo Banco: caos_ecom
echo Usuario: postgres
echo Senha: caos123
echo.
echo Deixe esta janela aberta enquanto estiver usando o site.
echo Para parar o banco, feche esta janela.
echo.
postgres-local\pgsql\bin\postgres.exe -D postgres-local\data -p 5433 -h 127.0.0.1
pause
