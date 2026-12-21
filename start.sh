#!/usr/bin/env bash
set -e

cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "❌ Node.js is not installed. Please install Node.js >= 20 from https://nodejs.org/"
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "📦 Installing dependencies (first-time setup)..."
  npm install
fi

echo "🎧 Starting FavSongsEngine..."
echo "   Open http://localhost:5173 in your browser."
npm run dev
