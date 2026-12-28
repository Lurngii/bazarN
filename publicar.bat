@echo off
rem Prepara una version nueva de la app para que se actualice quien ya la tiene.
setlocal
cd /d "%~dp0"
chcp 65001 >nul
set CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe
if not exist "%CSC%" set CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe
"%CSC%" /nologo /codepage:65001 /out:"%TEMP%\bazar-publicar.exe" exe\Publicar.cs
if errorlevel 1 goto fin
"%TEMP%\bazar-publicar.exe" %*
:fin
echo.
if "%1"=="" pause