@echo off
rem VOXEL STRIKE - startet den LAN-Server und oeffnet das Spiel im Browser
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js wurde nicht gefunden. Bitte von https://nodejs.org installieren und erneut starten.
  pause
  exit /b 1
)
set VS_OPEN=1
node server.js
pause
