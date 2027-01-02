@echo off
setlocal
where.exe node.exe >nul 2>nul
if errorlevel 1 (
    >&2 echo Node.js 24.15 or newer in the 24.x series is required. Install it and add it to PATH.
    exit /b 127
)

node.exe "%~dp0tools\server-manager.cjs" %*
exit /b %errorlevel%
