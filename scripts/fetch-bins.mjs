#!/usr/bin/env node
/**
 * Downloads standalone, zero-dependency `yt-dlp` and `ffmpeg` binaries
 * for the current platform/arch into `build-bins/` so electron-builder
 * bundles them directly inside the app (`resources/bin/`).
 *
 * Usage:
 *   node scripts/fetch-bins.mjs [--force]
 */
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const FORCE = process.argv.includes("--force");
const PLATFORM = process.platform; // "darwin" | "win32" | "linux"
const ARCH = process.arch; // "arm64" | "x64"
const OUT_DIR = path.resolve(process.cwd(), "build-bins");

const FFMPEG_STATIC_TAG = "b6.1.1";

function getTargets() {
  const isWin = PLATFORM === "win32";
  const ytDlpName = isWin ? "yt-dlp.exe" : "yt-dlp";
  const ffmpegName = isWin ? "ffmpeg.exe" : "ffmpeg";

  let ytDlpAsset = "yt-dlp";
  if (PLATFORM === "win32") {
    ytDlpAsset = "yt-dlp.exe";
  } else if (PLATFORM === "darwin") {
    ytDlpAsset = "yt-dlp_macos";
  } else if (PLATFORM === "linux") {
    ytDlpAsset = ARCH === "arm64" ? "yt-dlp_linux_aarch64" : "yt-dlp_linux";
  }

  const ffmpegArch = ARCH === "arm64" ? "arm64" : "x64";
  const ffmpegAsset = `ffmpeg-${PLATFORM}-${ffmpegArch}`;

  return [
    {
      label: "yt-dlp",
      url: `https://github.com/yt-dlp/yt-dlp/releases/latest/download/${ytDlpAsset}`,
      dest: path.join(OUT_DIR, ytDlpName),
      minBytes: 1_000_000,
    },
    {
      label: "ffmpeg",
      url: `https://github.com/eugeneware/ffmpeg-static/releases/download/${FFMPEG_STATIC_TAG}/${ffmpegAsset}`,
      dest: path.join(OUT_DIR, ffmpegName),
      minBytes: 5_000_000,
    },
  ];
}

async function downloadFile(url, dest, minBytes) {
  const res = await fetch(url, {
    redirect: "follow",
    headers: { "User-Agent": "FavSongsEngine-Builder/1.0" },
  });
  if (!res.ok || !res.body) {
    throw new Error(`HTTP ${res.status} downloading ${url}`);
  }

  const tmpPath = `${dest}.tmp-${Date.now()}`;
  try {
    const fileStream = fs.createWriteStream(tmpPath);
    await pipeline(Readable.fromWeb(res.body), fileStream);
    const stat = fs.statSync(tmpPath);
    if (stat.size < minBytes) {
      throw new Error(`Downloaded file too small (${stat.size} bytes) from ${url}`);
    }
    if (PLATFORM !== "win32") {
      fs.chmodSync(tmpPath, 0o755);
    }
    fs.renameSync(tmpPath, dest);
    return stat.size;
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup errors
    }
    throw err;
  }
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const targets = getTargets();

  for (const item of targets) {
    if (!FORCE && fs.existsSync(item.dest)) {
      const size = fs.statSync(item.dest).size;
      if (size >= item.minBytes) {
        if (PLATFORM !== "win32") {
          fs.chmodSync(item.dest, 0o755);
        }
        console.log(`✓ ${item.label} already cached (${(size / 1024 / 1024).toFixed(1)} MB)`);
        continue;
      }
    }

    console.log(`↓ Downloading ${item.label} for ${PLATFORM}-${ARCH}...`);
    const bytes = await downloadFile(item.url, item.dest, item.minBytes);
    console.log(`✓ Saved ${path.basename(item.dest)} (${(bytes / 1024 / 1024).toFixed(1)} MB)`);
  }
}

main().catch((err) => {
  console.error("Failed to prepare bundled binaries:", err);
  process.exit(1);
});
