@echo off
title Instalar PostgreSQL - CAOS
echo.
echo Instalando PostgreSQL pelo winget...
echo Se o Windows pedir permissao de administrador, clique em Sim.
echo.
winget install -e --id PostgreSQL.PostgreSQL --accept-package-agreements --accept-source-agreements
echo.
echo Quando terminar, reinicie o terminal e me avise: instalei.
pause
