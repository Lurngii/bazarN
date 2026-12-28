@echo off
rem Sirve la app Bazar NosTale en este ordenador: http://localhost:8081
cd /d "%~dp0"
echo.
echo  Bazar NosTale: http://localhost:8081
echo  Para pararla, cierra esta ventana o pulsa Ctrl+C.
echo.
start "" http://localhost:8081
where py >nul 2>nul && (py -3 -m http.server 8081 & goto :eof)
python -m http.server 8081