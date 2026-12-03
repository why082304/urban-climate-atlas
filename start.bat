@echo off
setlocal
cd /d "%~dp0"

where powershell.exe >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Windows PowerShell was not found.
  echo This launcher requires Windows PowerShell, which is included with supported Windows versions.
  echo Please contact support or open the project README for alternatives.
  pause
  exit /b 1
)

powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-server.ps1"
if errorlevel 1 (
  echo.
  echo [ERROR] The WebGIS local server stopped unexpectedly.
  pause
  exit /b 1
)
endlocal
