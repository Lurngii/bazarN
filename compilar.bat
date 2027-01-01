@echo off
rem Crea Mecapoluto.exe con la version actual de la app. No necesita instalar nada.
setlocal
cd /d "%~dp0"
set CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe
if not exist "%CSC%" set CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe
rem El reconocimiento de texto de Windows, para leer capturas.
set META=%WINDIR%\System32\WinMetadata
"%CSC%" /nologo /target:winexe /optimize+ /codepage:65001 /out:Mecapoluto.exe /win32icon:exe\icono.ico ^
 /reference:System.Windows.Forms.dll /reference:System.Management.dll /reference:System.Drawing.dll ^
 /reference:System.Runtime.dll /reference:System.Runtime.WindowsRuntime.dll /reference:System.Runtime.InteropServices.WindowsRuntime.dll ^
 /reference:%META%\Windows.Foundation.winmd /reference:%META%\Windows.Globalization.winmd /reference:%META%\Windows.Graphics.winmd ^
 /reference:%META%\Windows.Media.winmd /reference:%META%\Windows.Storage.winmd ^
 /resource:index.html,web/index.html ^
 /resource:app.js,web/app.js ^
 /resource:bazar.js,web/bazar.js ^
 /resource:avisos.js,web/avisos.js ^
 /resource:actualizar.js,web/actualizar.js ^
 /resource:optimizar.js,web/optimizar.js ^
 /resource:ruleta.js,web/ruleta.js ^
 /resource:hadas.js,web/hadas.js ^
 /resource:paginas.js,web/paginas.js ^
 /resource:puntos.js,web/puntos.js ^
 /resource:golpe.js,web/golpe.js ^
 /resource:captura.js,web/captura.js ^
 /resource:ventana.js,web/ventana.js ^
 /resource:dano.js,web/dano.js ^
 /resource:beneficio.js,web/beneficio.js ^
 /resource:horarios.js,web/horarios.js ^
 /resource:ficha.js,web/ficha.js ^
 /resource:compartir.js,web/compartir.js ^
 /resource:iconos.js,web/iconos.js ^
 /resource:cambios.js,web/cambios.js ^
 /resource:datos\cambios.txt,web/datos/cambios.txt ^
 /resource:styles.css,web/styles.css ^
 /resource:sw.js,web/sw.js ^
 /resource:manifest.webmanifest,web/manifest.webmanifest ^
 /resource:icons\logo.png,web/icons/logo.png ^
 /resource:icons\icon-192.png,web/icons/icon-192.png ^
 /resource:icons\icon-512.png,web/icons/icon-512.png ^
 /resource:icons\icon-maskable-512.png,web/icons/icon-maskable-512.png ^
 /resource:datos\objetos.json,web/datos/objetos.json ^
 /resource:datos\iconos.png,web/datos/iconos.png ^
 /resource:datos\perfeccion.png,web/datos/perfeccion.png ^
 /resource:datos\dano.json,web/datos/dano.json ^
 /resource:datos\fichas.json,web/datos/fichas.json ^
 /resource:datos\nosapki.json,web/datos/nosapki.json ^
 /resource:datos\optimizacion.json,web/datos/optimizacion.json ^
 /resource:exe\Version.cs,web/exe/Version.cs ^
 /resource:exe\repositorio.txt,actualizaciones/repositorio ^
 /resource:exe\clave-publica.xml,actualizaciones/clave ^
 exe\Mecapoluto.cs exe\Actualizador.cs exe\Lector.cs exe\Version.cs
if errorlevel 1 (
  echo.
  echo  No se ha podido compilar. Si la app esta abierta, cierrala y vuelve a probar.
  if not "%1"=="auto" pause
  exit /b 1
)
echo.
echo  Listo: Mecapoluto.exe
if not "%1"=="auto" pause
