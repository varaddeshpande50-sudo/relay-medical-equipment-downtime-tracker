@echo off
cd /d "%~dp0"
title Relay - Reset Password
call "%~dp0find-python.bat"
if errorlevel 1 exit /b 1
%RUN% reset_password.py
echo.
pause
