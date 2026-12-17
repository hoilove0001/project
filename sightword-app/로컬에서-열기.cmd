@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if %errorlevel%==0 (
  node serve.js
  goto :end
)
where python >nul 2>nul
if %errorlevel%==0 (
  start "" "http://localhost:8080/"
  python -m http.server 8080 --bind 127.0.0.1
  goto :end
)
echo Node.js 또는 Python이 있어야 로컬에서 열 수 있어요.
echo 또는 index.html을 열고 화면 안내에 따라 words.csv를 직접 고르세요.
pause
:end
