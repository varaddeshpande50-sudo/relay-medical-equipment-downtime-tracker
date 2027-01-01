@echo off
rem Used by the other files here. Sets RUN to a Python that really works.
set "RUN="
for %%P in ("%LOCALAPPDATA%\Programs\Python\Python313\python.exe" "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" "%LOCALAPPDATA%\Programs\Python\Python314\python.exe") do if not defined RUN if exist %%P %%P -c "import sqlite3, ssl" >nul 2>nul && set RUN=%%P
if not defined RUN py -3 -c "import sqlite3, ssl" >nul 2>nul && set "RUN=py -3"
if not defined RUN python -c "import sqlite3, ssl" >nul 2>nul && set "RUN=python"
if not defined RUN for /f "delims=" %%P in ('dir /s /b "%USERPROFILE%\.cache\codex-runtimes\python.exe" 2^>nul') do if not defined RUN "%%P" -c "import sqlite3, ssl" >nul 2>nul && set RUN="%%P"
if defined RUN exit /b 0
echo Python was not found. Install Python 3.13 from https://www.python.org/downloads/
echo and tick "Add python.exe to PATH", then open this file again.
pause
exit /b 1
