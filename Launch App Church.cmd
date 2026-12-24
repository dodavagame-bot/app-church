@echo off
title App Church - Grace and Mercy Haitian Baptist Church of Tampa
set "APP_DIR=%~dp0"

rem ============================================================
rem  App Church is a REAL standalone Electron desktop app.
rem  This launcher ONLY starts the Electron app.
rem  It will NEVER open a web browser to run App Church.
rem ============================================================

rem 1) Packaged Electron app sitting next to this script
rem    (bundle produced by package-windows.ps1)
if exist "%APP_DIR%app church.exe" (
    start "" "%APP_DIR%app church.exe"
    exit /b 0
)

rem 2) electron-builder unpacked output
rem    (after building in desktop\ with: npm run dist:win)
if exist "%APP_DIR%desktop\dist\win-unpacked\App Church.exe" (
    start "" "%APP_DIR%desktop\dist\win-unpacked\App Church.exe"
    exit /b 0
)

rem 3) Run the Electron project in desktop\ with its own bundled
rem    Electron runtime (requires one "npm install" in desktop\)
set "ELECTRON_EXE=%APP_DIR%desktop\node_modules\electron\dist\electron.exe"
if exist "%ELECTRON_EXE%" (
    start "" /D "%APP_DIR%desktop" "%ELECTRON_EXE%" .
    exit /b 0
)

rem No Electron runtime found on this machine yet.
rem Print the exact fix - and NEVER fall back to a browser.
echo.
echo  App Church is a Windows desktop app (Electron).
echo  It does not run in a web browser, so nothing was opened.
echo.
echo  OPTION A - Recommended: install the app once with
echo      App-Church-Setup-v2.0.0.exe
echo  then open "App Church" from the Start Menu or Desktop.
echo.
echo  OPTION B - From this folder, build the runtime once:
echo      cd desktop
echo      npm install
echo      npm run dist:win
echo  then double-click this launcher again.
echo.
pause
exit /b 1
