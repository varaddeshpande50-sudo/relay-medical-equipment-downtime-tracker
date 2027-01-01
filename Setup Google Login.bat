@echo off
cd /d "%~dp0"
title Relay - Setup Google Login
call "%~dp0find-python.bat"
if errorlevel 1 exit /b 1
%RUN% setup_google.py
echo.
pause
