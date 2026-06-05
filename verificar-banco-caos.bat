@echo off
title Verificar Banco CAOS
cd /d "%~dp0"
set PGPASSWORD=caos123
postgres-local\pgsql\bin\psql.exe -h 127.0.0.1 -p 5433 -U postgres -d caos_ecom -c "select table_name from information_schema.tables where table_schema = 'public' order by table_name;"
pause
