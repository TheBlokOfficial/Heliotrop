@echo off
rem Usage: build.bat [-OutputDir "path"]

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0build.ps1" %*
set "result=%errorlevel%"

if errorlevel 1 (
    echo.
    echo Build FAILED.
)
if "%~1"=="" pause
exit /b %result%
