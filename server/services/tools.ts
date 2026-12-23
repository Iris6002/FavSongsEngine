import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { USER_DATA_DIR } from "./storage.js";

export type ToolSource = "managed" | "bundled" | "system";

export interface ResolvedTool {
  command: string;
  source: ToolSource;
}

export interface ToolInstallResult {
  installed: string[];
  errors: string[];
}

const FFMPEG_STATIC_TAG = "b6.1.1";

let activeInstallPromise: Promise<ToolInstallResult> | null = null;
let lastInstallError = "";

export function getManagedBinDir(): string {
  return path.join(USER_DATA_DIR, "bin");
}

export function getBundledBinDir(): string {
  if (process.env.FAVSONGS_BUNDLED_BIN_DIR) {
    return path.resolve(process.env.FAVSONGS_BUNDLED_BIN_DIR);
  }
  return path.resolve(process.cwd(), "build-bins");
}

function getBinaryFilename(tool: "yt-dlp" | "ffmpeg"): string {
  return process.platform === "win32" ? `${tool}.exe` : tool;
}

function isUsableBinary(filePath: string): boolean {
  try {
    const stat = fs.statSync(filePath);
    return stat.isFile() && stat.size > 100_000;
  } catch {
    return false;
  }
}

export function resolveToolBinary(tool: "yt-dlp" | "ffmpeg"): ResolvedTool {
  const filename = getBinaryFilename(tool);

  const managedPath = path.join(getManagedBinDir(), filename);
  if (isUsableBinary(managedPath)) {
    return { command: managedPath, source: "managed" };
  }

  const bundledPath = path.join(getBundledBinDir(), filename);
  if (isUsableBinary(bundledPath)) {
    return { command: bundledPath, source: "bundled" };
  }

  return { command: tool, source: "system" };
}

export function getToolInstallState(): { installing: boolean; lastError?: string } {
  return {
    installing: Boolean(activeInstallPromise),
    ...(lastInstallError ? { lastError: lastInstallError } : {}),
  };
}

function getDownloadSpec(tool: "yt-dlp" | "ffmpeg"): { url: string; minBytes: number } {
  const platform = process.platform;
  const arch = process.arch;

  if (tool === "yt-dlp") {
    let asset = "yt-dlp";
    if (platform === "win32") {
      asset = "yt-dlp.exe";
    } else if (platform === "darwin") {
      asset = "yt-dlp_macos";
    } else if (platform === "linux") {
      asset = arch === "arm64" ? "yt-dlp_linux_aarch64" : "yt-dlp_linux";
    }
    return {
      url: `https://github.com/yt-dlp/yt-dlp/releases/latest/download/${asset}`,
      minBytes: 1_000_000,
    };
  }

  const ffmpegArch = arch === "arm64" ? "arm64" : "x64";
  const ffmpegAsset = `ffmpeg-${platform}-${ffmpegArch}`;
  return {
    url: `https://github.com/eugeneware/ffmpeg-static/releases/download/${FFMPEG_STATIC_TAG}/${ffmpegAsset}`,
    minBytes: 5_000_000,
  };
}

async function downloadBinaryToManaged(tool: "yt-dlp" | "ffmpeg"): Promise<string> {
  const dir = getManagedBinDir();
  fs.mkdirSync(dir, { recursive: true });

  const dest = path.join(dir, getBinaryFilename(tool));
  const { url, minBytes } = getDownloadSpec(tool);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120_000);
  const tmpPath = `${dest}.tmp-${Date.now()}`;

  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": "FavSongsEngine/0.4.0" },
    });
    if (!res.ok || !res.body) {
      throw new Error(`HTTP ${res.status} while downloading ${tool}`);
    }

    const fileStream = fs.createWriteStream(tmpPath);
    await pipeline(
      Readable.fromWeb(res.body as unknown as import("node:stream/web").ReadableStream),
      fileStream
    );

    const stat = fs.statSync(tmpPath);
    if (stat.size < minBytes) {
      throw new Error(`Downloaded ${tool} binary is incomplete (${stat.size} bytes)`);
    }

    if (process.platform !== "win32") {
      fs.chmodSync(tmpPath, 0o755);
    }

    if (process.platform === "win32" && fs.existsSync(dest)) {
      fs.rmSync(dest, { force: true });
    }
    fs.renameSync(tmpPath, dest);
    return dest;
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function ensureManagedTools(options?: {
  installYtDlp?: boolean;
  installFfmpeg?: boolean;
}): Promise<ToolInstallResult> {
  if (activeInstallPromise) {
    return activeInstallPromise;
  }

  const run = async (): Promise<ToolInstallResult> => {
    const installed: string[] = [];
    const errors: string[] = [];
    lastInstallError = "";

    const wantYtDlp = options?.installYtDlp ?? true;
    const wantFfmpeg = options?.installFfmpeg ?? false;

    if (wantYtDlp) {
      try {
        await downloadBinaryToManaged("yt-dlp");
        installed.push("yt-dlp");
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`yt-dlp: ${msg}`);
      }
    }

    if (wantFfmpeg) {
      try {
        await downloadBinaryToManaged("ffmpeg");
        installed.push("ffmpeg");
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`ffmpeg: ${msg}`);
      }
    }

    if (errors.length > 0) {
      lastInstallError = errors.join(" | ");
    }
    return { installed, errors };
  };

  activeInstallPromise = run().finally(() => {
    activeInstallPromise = null;
  });

  return activeInstallPromise;
}
