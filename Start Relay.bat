@echo off
rem Double-click to start Relay. It closes an older copy of Relay first.
cd /d "%~dp0"
title Relay
echo Starting Relay...
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 8765 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Get-Process -Id $_.OwningProcess } | Where-Object { $_.ProcessName -like 'py*' } | Stop-Process -Force"
call "%~dp0find-python.bat"
if errorlevel 1 exit /b 1
echo Keep this window open while you use Relay. Close it to stop Relay.
start "" /b powershell -NoProfile -Command "foreach ($i in 1..60) { try { (New-Object Net.Sockets.TcpClient('127.0.0.1', 8765)).Close(); Start-Process 'http://localhost:8765'; break } catch { Start-Sleep -Milliseconds 500 } }"
%RUN% -u launch_local.py 2> relay-start.log
echo.
echo Relay has stopped. If you did not close it yourself, this is the reason:
powershell -NoProfile -Command "Get-Content relay-start.log -Tail 12"
pause
