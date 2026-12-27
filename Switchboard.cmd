@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
if exist "shell\Fagio.exe" (start "" "shell\Fagio.exe" & exit /b 0)
set "URL=http://127.0.0.1:4317"
set "CURL=%SystemRoot%\System32\curl.exe"
if not exist "%CURL%" set "CURL=curl"
set "NODE="
for /f "delims=" %%N in ('where node 2^>nul') do if not defined NODE set "NODE=%%N"
if not defined NODE if exist "C:\dev\tools\node-v22.22.3-win-x64\node.exe" set "NODE=C:\dev\tools\node-v22.22.3-win-x64\node.exe"
if not defined NODE (
  echo 未找到 Node.js，请先安装 Node.js 22 或将其加入系统 PATH。
  pause
  exit /b 1
)
"%CURL%" -fsS --noproxy "*" -o nul -m 2 "%URL%/icon.svg" >nul 2>nul && goto open
start "Fagio 服务运行中（关闭此窗口即退出）" /min "%NODE%" --disable-warning=ExperimentalWarning server.mjs
for /l %%i in (1,1,40) do (
  "%CURL%" -fsS --noproxy "*" -o nul -m 1 "%URL%/icon.svg" >nul 2>nul && goto open
  ping -n 2 127.0.0.1 >nul
)
echo Fagio 启动失败。请在此目录运行 "npm start" 查看具体报错信息。
pause
exit /b 1
:open
set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
set "APPID=abacodmnnbdnokeegfaaphppdelahibj"
set "PROF="
for /d %%P in ("%LOCALAPPDATA%\Microsoft\Edge\User Data\Default" "%LOCALAPPDATA%\Microsoft\Edge\User Data\Profile *") do if not defined PROF if exist "%%~P\Web Applications\Manifest Resources\%APPID%" set "PROF=%%~nxP"
if exist "%EDGE%" if defined PROF (start "" "%EDGE%" --profile-directory="%PROF%" --app-id=%APPID% & exit /b 0)
if exist "%EDGE%" (start "" "%EDGE%" --app=%URL%) else (start "" "%URL%")
