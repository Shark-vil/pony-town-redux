@echo off
setlocal
set "PONY_DEV_COMMAND=server.cmd"
node "%~dp0tools\dev-server.cjs" %*
