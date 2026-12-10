@echo off
setlocal
cd /d "%~dp0"
where uv >nul 2>&1
if errorlevel 1 (
  echo Install uv, Node.js and npm using the setup instructions in README.md, then run this launcher again.
  pause
  exit /b 1
)
uv run --extra desktop jarvis gui
if errorlevel 1 pause
