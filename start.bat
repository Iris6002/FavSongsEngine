@echo off
chcp 65001 >nul
cd /d "%~dp0"
title FavSongsEngine

echo ==========================================
echo   FavSongsEngine - Khoi chay tu dong
echo ==========================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [1/3] Dang cai dat Node.js (chi can lam 1 lan)...
  winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
  echo.
  echo Da cai xong Node.js! Hay dong cua so nay va nhap dup lai file start.bat.
  pause
  exit /b 0
)

where yt-dlp >nul 2>nul
if %errorlevel% neq 0 (
  echo [2/3] Dang cai dat cong cu tai am thanh (yt-dlp)...
  winget install -e --id yt-dlp.yt-dlp --accept-source-agreements --accept-package-agreements
)

where ffmpeg >nul 2>nul
if %errorlevel% neq 0 (
  echo [2/3] Dang cai dat cong cu xu ly am thanh (ffmpeg)...
  winget install -e --id Gyan.FFmpeg --accept-source-agreements --accept-package-agreements
)

if not exist "node_modules" (
  echo [3/3] Dang chuan bi ung dung cho lan chay dau tien (cho khoang 1 phut)...
  call npm install
)

echo.
echo Dang mo ung dung FavSongsEngine...
call npm run desktop
if %errorlevel% neq 0 (
  echo.
  echo Neu may vua cai xong cong cu moi, hay dong cua so nay va nhap dup lai file start.bat.
  pause
)
