@echo off
rem Saca los nombres e iconos de tu NosTale instalado (solo lee) y los guarda en la carpeta datos.
rem Usalo cuando el juego anada objetos nuevos; despues ejecuta compilar.bat.
rem Si no encuentra el juego: actualizar-datos.bat "D:\Nostale"
setlocal
cd /d "%~dp0"
set CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe
if not exist "%CSC%" set CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe
set TOOL=%TEMP%\BazarNosTale-ExtraerDatos.exe
"%CSC%" /nologo /optimize+ /codepage:65001 "/out:%TOOL%" /reference:System.Drawing.dll exe\ExtraerDatos.cs
if errorlevel 1 goto fin
"%TOOL%" %1
:fin
set RESULT=%ERRORLEVEL%
if not "%2"=="auto" pause
exit /b %RESULT%
