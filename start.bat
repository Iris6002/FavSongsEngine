@echo off
cd /d "%~dp0"
title FavSongsEngine

echo ==================================================
echo   FavSongsEngine - Khoi chay tu dong cho Windows
echo ==================================================
echo.

where node >nul 2>nul
if errorlevel 1 goto need_node
goto check_tools

:need_node
echo [1/3] May chua co Node.js.
where winget >nul 2>nul
if errorlevel 1 goto no_winget
echo Dang tu dong cai dat Node.js - vui long cho...
winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
echo.
echo Da cai xong Node.js!
echo Hay dong cua so nay va nhap dup lai file "start" de mo ung dung.
echo.
pause
exit /b 0

:no_winget
echo May Windows cua ban chua co cong cu cai tu dong winget.
echo Dang mo trang tai Node.js tren trinh duyet...
start "" "https://nodejs.org/"
echo.
echo Hay cai Node.js ban LTS, sau do nhap dup lai file "start".
echo.
pause
exit /b 0

:check_tools
where winget >nul 2>nul
if errorlevel 1 goto check_deps

where yt-dlp >nul 2>nul
if errorlevel 1 (
  echo [2/3] Dang cai dat yt-dlp...
  winget install -e --id yt-dlp.yt-dlp --accept-source-agreements --accept-package-agreements
)

where ffmpeg >nul 2>nul
if errorlevel 1 (
  echo [2/3] Dang cai dat ffmpeg...
  winget install -e --id Gyan.FFmpeg --accept-source-agreements --accept-package-agreements
)

:check_deps
if exist "node_modules" goto launch_app
echo [3/3] Dang chuan bi ung dung cho lan chay dau tien - cho khoang 1 phut...
call npm install
if errorlevel 1 goto err_exit

:launch_app
echo.
echo Dang mo FavSongsEngine...
call npm run desktop
if errorlevel 1 goto err_exit
exit /b 0

:err_exit
echo.
echo ==================================================
echo   Co loi xay ra khi mo FavSongsEngine.
echo   Hay chup man hinh loi phia tren gui cho nguoi chia se.
echo ==================================================
echo.
pause
exit /b 1
