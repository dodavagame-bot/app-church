@echo off
title App Church — Grace and Mercy Haitian Baptist Church of Tampa
set "APP_DIR=%~dp0"
set "HTML_FILE=%APP_DIR%app church.html"

rem If compiled Electron app church.exe is present, launch it directly!
if exist "%APP_DIR%app church.exe" (
    start "" "%APP_DIR%app church.exe"
    exit /b 0
)
if exist "%APP_DIR%dist\app church.exe" (
    start "" "%APP_DIR%dist\app church.exe"
    exit /b 0
)

rem Otherwise launch immediately in standalone frameless Edge/Chrome App Mode
set "EDGE=C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
set "CHROME=C:\Program Files\Google\Chrome\Application\chrome.exe"
if exist "%EDGE%" (
    start "" "%EDGE%" --app="file:///%HTML_FILE:\=/%" --window-size=1460,870 --allow-file-access-from-files
    exit /b 0
)
if exist "%CHROME%" (
    start "" "%CHROME%" --app="file:///%HTML_FILE:\=/%" --window-size=1460,870 --allow-file-access-from-files
    exit /b 0
)
start "" "%HTML_FILE%"
