import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import type { Request, Response } from "express";
import { getCacheDir, getConfig } from "./storage.js";

const execFileAsync = promisify(execFile);
const MAX_CACHED_FILES = 30;

function ensureToolPath() {
  if (process.platform === "darwin" || process.platform === "linux") {
    const extra = ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"];
    const current = (process.env.PATH || "").split(":").filter(Boolean);
    for (const p of extra) {
      if (!current.includes(p)) current.unshift(p);
    }
    process.env.PATH = current.join(":");
  } else if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA || "";
    const userProfile = process.env.USERPROFILE || "";
    const extra = [
      localAppData ? path.join(localAppData, "Microsoft", "WinGet", "Links") : "",
      userProfile ? path.join(userProfile, "scoop", "shims") : "",
      "C:\\ProgramData\\chocolatey\\bin",
    ].filter(Boolean);
    const current = (process.env.PATH || "").split(";").filter(Boolean);
    for (const p of extra) {
      if (!current.includes(p)) current.unshift(p);
    }
    process.env.PATH = current.join(";");
  }
}

ensureToolPath();

export interface MediaMeta {
  videoId: string;
  url: string;
  title: string;
  channel: string;
  durationSec: number;
  durationText: string;
  thumbnail: string;
}

export interface DependencyStatus {
  ytDlp: { available: boolean; version?: string };
  ffmpeg: { available: boolean; version?: string };
}

export async function checkDependencies(): Promise<DependencyStatus> {
  const checkOne = async (bin: string, arg: string) => {
    try {
      const { stdout } = await execFileAsync(bin, [arg], { timeout: 5000, windowsHide: true });
      const firstLine = stdout.split("\n")[0]?.trim();
      return { available: true, version: firstLine };
    } catch {
      return { available: false };
    }
  };
  const [ytDlp, ffmpeg] = await Promise.all([
    checkOne("yt-dlp", "--version"),
    checkOne("ffmpeg", "-version"),
  ]);
  return { ytDlp, ffmpeg };
}

function getYtDlpCookieArgs(): string[] {
  const browser = getConfig().ytDlpCookiesBrowser?.trim();
  return browser ? ["--cookies-from-browser", browser] : [];
}

function isCookiePermissionError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return (
    raw.includes("Operation not permitted") ||
    raw.includes("Cookies.binarycookies") ||
    raw.includes("could not find") ||
    raw.includes("Failed to decrypt")
  );
}

async function execYtDlpWithCookieFallback(
  buildArgs: (cookieArgs: string[]) => string[],
  options: { timeout: number; maxBuffer?: number }
): Promise<{ stdout: string; stderr: string }> {
  const cookieArgs = getYtDlpCookieArgs();
  const opts = { ...options, windowsHide: true };
  try {
    return await execFileAsync("yt-dlp", buildArgs(cookieArgs), opts);
  } catch (err) {
    if (cookieArgs.length > 0 && isCookiePermissionError(err)) {
      return await execFileAsync("yt-dlp", buildArgs([]), opts);
    }
    throw err;
  }
}

function formatYtDlpError(err: unknown): Error {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("Sign in to confirm you") || raw.includes("HTTP Error 429")) {
    return new Error(
      "YouTube tạm giới hạn tải tự động (429 / xác minh tài khoản). Vào Cài đặt → Công cụ âm thanh → chọn trình duyệt đã đăng nhập YouTube ở mục YouTube Cookies, sau đó thử lại."
    );
  }
  return err instanceof Error ? err : new Error(raw);
}

export function extractVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;

  const urlCandidate = trimmed.match(/https?:\/\/[^\s)]+/)?.[0] || trimmed;

  try {
    const parsed = new URL(urlCandidate);
    const host = parsed.hostname.replace(/^www\./, "");
    if (host === "youtu.be") {
      const id = parsed.pathname.split("/").filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === "youtube.com" || host === "music.youtube.com" || host === "m.youtube.com") {
      const v = parsed.searchParams.get("v");
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = parsed.pathname.split("/").filter(Boolean);
      if ((parts[0] === "shorts" || parts[0] === "embed" || parts[0] === "live") && parts[1]) {
        return /^[a-zA-Z0-9_-]{11}$/.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    // not a URL
  }
  return null;
}

export function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function getCachedAudioPath(videoId: string): string {
  return path.join(getCacheDir(), `${videoId}.mp3`);
}

function cleanupAudioCache() {
  const cacheDir = getCacheDir();
  const files = fs
    .readdirSync(cacheDir)
    .filter((f) => f.endsWith(".mp3"))
    .map((name) => {
      const full = path.join(cacheDir, name);
      const stat = fs.statSync(full);
      return { full, mtimeMs: stat.mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);

  for (let i = MAX_CACHED_FILES; i < files.length; i++) {
    try {
      fs.unlinkSync(files[i].full);
    } catch {
      // ignore
    }
  }
}

export function getCacheStats(): { fileCount: number; totalBytes: number } {
  const cacheDir = getCacheDir();
  const files = fs.readdirSync(cacheDir).filter((f) => f.endsWith(".mp3"));
  let totalBytes = 0;
  for (const f of files) {
    try {
      totalBytes += fs.statSync(path.join(cacheDir, f)).size;
    } catch {
      // ignore
    }
  }
  return { fileCount: files.length, totalBytes };
}

export function clearAudioCache(): number {
  const cacheDir = getCacheDir();
  const files = fs.readdirSync(cacheDir).filter((f) => f.endsWith(".mp3"));
  let deleted = 0;
  for (const f of files) {
    try {
      fs.unlinkSync(path.join(cacheDir, f));
      deleted++;
    } catch {
      // ignore
    }
  }
  return deleted;
}

export async function fetchMetadata(videoId: string): Promise<MediaMeta> {
  const url = `https://www.youtube.com/watch?v=${videoId}`;
  try {
    const { stdout } = await execYtDlpWithCookieFallback(
      (cookieArgs) => [
        "--no-playlist",
        ...cookieArgs,
        "--skip-download",
        "--print",
        "%(title)s|||%(uploader)s|||%(duration)s",
        url,
      ],
      { timeout: 25000 }
    );
    const [titleRaw, channelRaw, durationRaw] = stdout.trim().split("|||");
    const durationSec = Number(durationRaw) || 0;
    return {
      videoId,
      url,
      title: titleRaw?.trim() || `YouTube (${videoId})`,
      channel: channelRaw?.trim() || "Unknown Channel",
      durationSec,
      durationText: formatDuration(durationSec),
      thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    };
  } catch (err) {
    throw formatYtDlpError(err);
  }
}

export async function downloadAudio(
  videoId: string,
  knownMeta?: Partial<MediaMeta>
): Promise<{ audioPath: string; meta: MediaMeta }> {
  const cacheDir = getCacheDir();
  const audioPath = getCachedAudioPath(videoId);
  const url = `https://www.youtube.com/watch?v=${videoId}`;

  if (fs.existsSync(audioPath) && fs.statSync(audioPath).size > 1024) {
    const now = new Date();
    try {
      fs.utimesSync(audioPath, now, now);
    } catch {
      // ignore
    }
    const meta =
      knownMeta?.title && knownMeta?.durationSec
        ? {
            videoId,
            url,
            title: knownMeta.title,
            channel: knownMeta.channel || "YouTube",
            durationSec: knownMeta.durationSec,
            durationText: formatDuration(knownMeta.durationSec),
            thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          }
        : await fetchMetadata(videoId);
    return { audioPath, meta };
  }

  let stdout = "";
  try {
    const res = await execYtDlpWithCookieFallback(
      (cookieArgs) => [
        "--no-playlist",
        ...cookieArgs,
        "-x",
        "--audio-format",
        "mp3",
        "--audio-quality",
        "6",
        "--no-simulate",
        "--print",
        "%(title)s|||%(uploader)s|||%(duration)s",
        "-P",
        cacheDir,
        "-o",
        "%(id)s.%(ext)s",
        url,
      ],
      { timeout: 120000, maxBuffer: 10 * 1024 * 1024 }
    );
    stdout = res.stdout;
  } catch (err) {
    throw formatYtDlpError(err);
  }

  if (!fs.existsSync(audioPath)) {
    throw new Error(`Audio download failed for ${videoId}`);
  }

  cleanupAudioCache();

  const lines = stdout.trim().split("\n").filter(Boolean);
  const lastLine = lines[lines.length - 1] || "";
  const [titleRaw, channelRaw, durationRaw] = lastLine.split("|||");
  const durationSec = Number(durationRaw) || knownMeta?.durationSec || 0;

  return {
    audioPath,
    meta: {
      videoId,
      url,
      title: titleRaw?.trim() || knownMeta?.title || `YouTube (${videoId})`,
      channel: channelRaw?.trim() || knownMeta?.channel || "YouTube",
      durationSec,
      durationText: formatDuration(durationSec),
      thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    },
  };
}

export async function searchYouTube(queries: string[], perQuery = 5): Promise<MediaMeta[]> {
  const seen = new Set<string>();
  const results: MediaMeta[] = [];

  const searchOne = async (query: string) => {
    try {
      const { stdout } = await execFileAsync(
        "yt-dlp",
        [
          "--flat-playlist",
          "--dump-single-json",
          `ytsearch${perQuery}:${query}`,
        ],
        { timeout: 30000, maxBuffer: 10 * 1024 * 1024 }
      );
      const parsed = JSON.parse(stdout) as {
        entries?: Array<{
          id?: string;
          title?: string;
          uploader?: string;
          channel?: string;
          duration?: number;
        }>;
      };
      return parsed.entries || [];
    } catch {
      return [];
    }
  };

  const batches = await Promise.all(queries.map(searchOne));
  for (const entries of batches) {
    for (const e of entries) {
      if (!e.id || seen.has(e.id)) continue;
      const durationSec = Number(e.duration) || 0;
      if (durationSec < 45 || durationSec > 540) continue;
      seen.add(e.id);
      results.push({
        videoId: e.id,
        url: `https://www.youtube.com/watch?v=${e.id}`,
        title: e.title || `YouTube (${e.id})`,
        channel: e.uploader || e.channel || "YouTube",
        durationSec,
        durationText: formatDuration(durationSec),
        thumbnail: `https://i.ytimg.com/vi/${e.id}/hqdefault.jpg`,
      });
    }
  }

  return results;
}

export async function streamAudio(req: Request, res: Response, videoId: string) {
  let audioPath = getCachedAudioPath(videoId);
  if (!fs.existsSync(audioPath)) {
    const dl = await downloadAudio(videoId);
    audioPath = dl.audioPath;
  }

  const stat = fs.statSync(audioPath);
  const fileSize = stat.size;
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, "").split("-");
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    if (Number.isNaN(start) || start >= fileSize) {
      res.status(416).setHeader("Content-Range", `bytes */${fileSize}`).end();
      return;
    }
    const chunkEnd = Math.min(end, fileSize - 1);
    const chunkSize = chunkEnd - start + 1;
    res.writeHead(206, {
      "Content-Range": `bytes ${start}-${chunkEnd}/${fileSize}`,
      "Accept-Ranges": "bytes",
      "Content-Length": chunkSize,
      "Content-Type": "audio/mpeg",
    });
    fs.createReadStream(audioPath, { start, end: chunkEnd }).pipe(res);
  } else {
    res.writeHead(200, {
      "Content-Length": fileSize,
      "Accept-Ranges": "bytes",
      "Content-Type": "audio/mpeg",
    });
    fs.createReadStream(audioPath).pipe(res);
  }
}
