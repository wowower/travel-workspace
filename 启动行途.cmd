@echo off
setlocal
cd /d "%~dp0"
if not defined TRAVEL_CODEX_EXE for /f "usebackq delims=" %%I in (`powershell -NoProfile -Command "$p = @(Get-AppxPackage -Name OpenAI.Codex -ErrorAction SilentlyContinue); if ($p.Count) { Join-Path $p[0].InstallLocation 'app\resources\codex.exe' }"`) do if exist "%%I" set "TRAVEL_CODEX_EXE=%%I"
if not defined TRAVEL_CODEX_EXE if exist "C:\Program Files\WindowsApps\OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0\app\resources\codex.exe" set "TRAVEL_CODEX_EXE=C:\Program Files\WindowsApps\OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0\app\resources\codex.exe"
if /i "%~1"=="--check" (
  if defined TRAVEL_CODEX_EXE (
    "%TRAVEL_CODEX_EXE%" --version
  ) else (
    codex --version
  )
  exit /b
)
where node >nul 2>nul
if not errorlevel 1 (
  node app.mjs
) else (
  "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" app.mjs
)
pause
