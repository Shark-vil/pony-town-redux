@echo off
cd /d "%~dp0"
start cmd /k "npm run wds"
start cmd /k "npm run ts-watch"
start cmd /k "npx gulp test"
start cmd /k "npm run dev-sprites"
