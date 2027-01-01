@echo off
rem Sirve la app Mecapoluto en este ordenador: http://localhost:8081
cd /d "%~dp0"
echo.
echo  Mecapoluto: http://localhost:8081
echo  Para pararla, cierra esta ventana o pulsa Ctrl+C.
echo.
start "" "http://localhost:8081/?v=%RANDOM%"
where py >nul 2>nul && (py -3 servir.py & goto :eof)
python servir.py