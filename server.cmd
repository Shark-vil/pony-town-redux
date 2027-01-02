@echo off
setlocal
where.exe node.exe >nul 2>nul
if errorlevel 1 (
    >&2 echo Node.js 24.15 or newer in the 24.x series is required. Install it and add it to PATH.
    exit /b 127
)

set "PONY_DEV_COMMAND=server.cmd"
node.exe "%~dp0tools\dev-server.cjs" %*
exit /b %errorlevel%
