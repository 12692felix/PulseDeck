@echo off
title PulseDeck
color 0A
cd /d "%~dp0"
cls

echo ==========================================
echo              P U L S E D E C K
echo ==========================================
echo.

echo  [1/3] Checking if PulseDeck is already running...
netstat -ano | findstr /r /c:":8000 .*LISTENING" >nul
if not errorlevel 1 goto running

echo  [2/3] Checking setup...
if exist ".venv\Scripts\python.exe" goto ready
echo        First run: installing, please wait...
python -m venv .venv
.venv\Scripts\python.exe -m pip install -q -r requirements.txt
if errorlevel 1 goto failed

:ready
echo  [3/3] Starting server...
echo.
echo  Laptop : http://127.0.0.1:8000
echo  Phone  : use the IPv4 address below, then add :8000
ipconfig | findstr "IPv4"
echo.
echo  Press Ctrl+C to stop.
echo ------------------------------------------

start "" /b powershell -NoProfile -NonInteractive -Command "$ProgressPreference='SilentlyContinue'; for($i=0;$i -lt 30;$i++){try{Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8000/api/health | Out-Null; Start-Process http://127.0.0.1:8000; break}catch{Start-Sleep 1}}" <nul

.venv\Scripts\python.exe -m uvicorn backend.server:app --host 0.0.0.0 --port 8000 --no-use-colors --no-access-log --log-level warning
goto end

:running
echo  PulseDeck is already running. Opening it...
start "" http://127.0.0.1:8000
timeout /t 3 >nul
exit /b

:failed
echo  Setup failed. Check your internet connection and try again.

:end
echo.
pause