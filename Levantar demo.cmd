@echo off
rem Doble clic: levanta Docker, Postgres, la API, el tunel y publica en Vercel. Ver scripts/demo-up.mjs.
title Turnero - Demo online
cd /d "%~dp0"
node scripts\demo-up.mjs
echo.
pause
