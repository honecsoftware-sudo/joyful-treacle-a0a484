@echo off
:: Run this ONCE as Administrator to register the auto-start task.
:: After that, the server starts automatically on every Windows login.

set "TASK_NAME=HonecServer"
set "PROJECT_DIR=%~dp0"
:: Remove trailing backslash
if "%PROJECT_DIR:~-1%"=="\" set "PROJECT_DIR=%PROJECT_DIR:~0,-1%"

:: Find node
where node >nul 2>&1
if %errorlevel%==0 (
    set "NODE_CMD=node"
) else (
    set "NODE_CMD=C:\Users\Asus\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
)

echo.
echo Creating scheduled task: %TASK_NAME%
echo Project folder : %PROJECT_DIR%
echo Node command   : %NODE_CMD%
echo.

schtasks /create /tn "%TASK_NAME%" /tr "\"%NODE_CMD%\" \"%PROJECT_DIR%\backend\server.js\"" /sc onlogon /rl highest /f

if %errorlevel%==0 (
    echo.
    echo ✅ Task created. The server will start automatically on next login.
    echo    To start it right now without rebooting, run:
    echo    schtasks /run /tn "%TASK_NAME%"
    echo.
    echo    To remove the auto-start later, run:
    echo    schtasks /delete /tn "%TASK_NAME%" /f
) else (
    echo.
    echo ❌ Failed. Make sure you right-clicked and chose "Run as administrator".
)

pause
