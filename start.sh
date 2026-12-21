#!/usr/bin/env bash
set -e

cd "$(dirname "$0")"

echo "=========================================="
echo "  FavSongsEngine"
echo "=========================================="

if ! command -v node >/dev/null 2>&1; then
  echo "Chưa có Node.js. Vui lòng tải và cài Node.js tại: https://nodejs.org/"
  exit 1
fi

if ! command -v yt-dlp >/dev/null 2>&1 || ! command -v ffmpeg >/dev/null 2>&1; then
  echo "Lưu ý: Cần cài yt-dlp và ffmpeg để tải nhạc YouTube:"
  if [[ "$OSTYPE" == "darwin"* ]]; then
    echo "  brew install yt-dlp ffmpeg"
  else
    echo "  sudo apt install -y yt-dlp ffmpeg   (Ubuntu/Debian)"
  fi
fi

if [ ! -d "node_modules" ]; then
  echo "Đang chuẩn bị ứng dụng cho lần chạy đầu tiên..."
  npm install
fi

echo "Đang mở ứng dụng FavSongsEngine..."
npm run desktop
