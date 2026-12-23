import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import type { Request, Response } from "express";
import { getCacheDir, getConfig } from "./storage.js";
import {
  getBundledBinDir,
  getManagedBinDir,
  resolveToolBinary,
  type ToolSource,
} from "./tools.js";

const execFileAsync = promisify(execFile);
const MAX_CACHED_FILES = 30;

let activeMediaOps = 0;
const inFlightDownloads = new Map<string, Promise<{ audioPath: string; meta: MediaMeta }>>();
const inFlightAiPreps = new Map<
  string,
  Promise<{ aiAudioPath: string; originalSec: number; clippedSec: number }>
>();

export function getActiveMediaOpCount(): number {
  return activeMediaOps;
}

function discoverWindowsWingetPackageBins(localAppData: string): string[] {
  if (!localAppData) return [];
  const packagesDir = path.join(localAppData, "Microsoft", "WinGet", "Packages");
  const found: string[] = [];
  try {
    if (!fs.existsSync(packagesDir)) return [];
    const entries = fs.readdirSync(packagesDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const lower = entry.name.toLowerCase();
      if (!lower.includes("yt-dlp") && !lower.includes("ffmpeg")) continue;
      const pkgDir = path.join(packagesDir, entry.name);
      found.push(pkgDir);
      try {
        const subEntries = fs.readdirSync(pkgDir, { withFileTypes: true });
        for (const sub of subEntries) {
          if (!sub.isDirectory()) continue;
          const subPath = path.join(pkgDir, sub.name);
          if (sub.name.toLowerCase() === "bin") {
            found.push(subPath);
          } else {
            const nestedBin = path.join(subPath, "bin");
            if (fs.existsSync(nestedBin)) {
              found.push(nestedBin);
            }
          }
        }
      } catch {
        // ignore unreadable package subdirectories
      }
    }
  } catch {
    // ignore
  }
  return found;
}

function ensureToolPath() {
  const managedAndBundled = [getManagedBinDir(), getBundledBinDir()].filter((p) =>
    Boolean(p) && fs.existsSync(p)
  );
  if (process.platform === "darwin" || process.platform === "linux") {
    const extra = [...managedAndBundled, "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"];
    const current = (process.env.PATH || "").split(":").filter(Boolean);
    for (const p of extra) {
      if (!current.includes(p)) current.unshift(p);
    }
    process.env.PATH = current.join(":");
  } else if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA || "";
    const userProfile = process.env.USERPROFILE || "";
    const extra = [
      ...managedAndBundled,
      localAppData ? path.join(localAppData, "Microsoft", "WinGet", "Links") : "",
      ...discoverWindowsWingetPackageBins(localAppData),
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
  ytDlp: { available: boolean; version?: string; source?: ToolSource };
  ffmpeg: { available: boolean; version?: string; source?: ToolSource };
}

let cachedDependencies: DependencyStatus | null = null;
let dependenciesCheckInFlight: Promise<DependencyStatus> | null = null;

export function invalidateDependenciesCache(): void {
  cachedDependencies = null;
}

export async function checkDependencies(force = false): Promise<DependencyStatus> {
  if (!force && cachedDependencies?.ytDlp.available && cachedDependencies?.ffmpeg.available) {
    return cachedDependencies;
  }
  if (!force && dependenciesCheckInFlight) {
    return dependenciesCheckInFlight;
  }

  const run = async (): Promise<DependencyStatus> => {
    ensureToolPath();
    // Bundled standalone yt-dlp (PyInstaller) can take 10-20s on first cold launch
    const timeout = 25000;
    const checkOne = async (tool: "yt-dlp" | "ffmpeg", arg: string) => {
      const primary = resolveToolBinary(tool);
      const candidates: Array<{ command: string; source: ToolSource }> = [primary];
      if (primary.source !== "system") {
        candidates.push({ command: tool, source: "system" });
      }
      for (const cand of candidates) {
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const { stdout } = await execFileAsync(cand.command, [arg], {
              timeout,
              windowsHide: true,
            });
            const firstLine = stdout.split("\n")[0]?.trim();
            return { available: true, version: firstLine, source: cand.source };
          } catch {
            // Retry once in case of PyInstaller / Defender cold-start timeout
          }
        }
      }
      return { available: false };
    };
    const [ytDlp, ffmpeg] = await Promise.all([
      checkOne("yt-dlp", "--version"),
      checkOne("ffmpeg", "-version"),
    ]);
    const result: DependencyStatus = { ytDlp, ffmpeg };
    cachedDependencies = result;
    return result;
  };

  dependenciesCheckInFlight = run().finally(() => {
    dependenciesCheckInFlight = null;
  });
  return dependenciesCheckInFlight;
}

function getYtDlpCookieArgs(): string[] {
  const browser = getConfig().ytDlpCookiesBrowser?.trim();
  return browser ? ["--cookies-from-browser", browser] : [];
}

function extractErrorText(err: unknown): string {
  if (err instanceof Error) {
    const stderr = (err as { stderr?: unknown }).stderr;
    return [err.message, typeof stderr === "string" ? stderr : ""].filter(Boolean).join("\n");
  }
  return String(err);
}

function isCookiePermissionError(err: unknown): boolean {
  const raw = extractErrorText(err).toLowerCase();
  return (
    raw.includes("operation not permitted") ||
    raw.includes("cookies.binarycookies") ||
    raw.includes("could not find") ||
    raw.includes("could not copy") ||
    raw.includes("cookie database") ||
    raw.includes("failed to decrypt") ||
    raw.includes("dpapi") ||
    raw.includes("winerror 32") ||
    raw.includes("permissionerror")
  );
}

async function execYtDlpWithCookieFallback(
  buildArgs: (cookieArgs: string[]) => string[],
  options: { timeout: number; maxBuffer?: number; signal?: AbortSignal }
): Promise<{ stdout: string; stderr: string }> {
  ensureToolPath();
  const ytDlpBin = resolveToolBinary("yt-dlp").command;
  const cookieArgs = getYtDlpCookieArgs();
  const opts = { ...options, windowsHide: true };
  try {
    return await execFileAsync(ytDlpBin, buildArgs(cookieArgs), opts);
  } catch (err) {
    if (options.signal?.aborted) {
      throw err;
    }
    if (cookieArgs.length > 0 && isCookiePermissionError(err)) {
      return await execFileAsync(ytDlpBin, buildArgs([]), opts);
    }
    throw err;
  }
}

function isYtDlpRateLimitError(err: unknown): boolean {
  const raw = extractErrorText(err);
  return raw.includes("Sign in to confirm you") || raw.includes("HTTP Error 429");
}

function formatYtDlpError(err: unknown): Error {
  const raw = extractErrorText(err);
  if (raw.includes("Sign in to confirm you") || raw.includes("HTTP Error 429")) {
    const winHint =
      process.platform === "win32"
        ? " (Trên Windows, nên chọn Firefox hoặc đóng hẳn Chrome/Edge trước khi tải; nếu không cần đăng nhập có thể để 'Không dùng'.)"
        : "";
    return new Error(
      `YouTube tạm giới hạn tải tự động (429 / xác minh tài khoản). Vào Cài đặt → Công cụ âm thanh → chọn trình duyệt đã đăng nhập YouTube ở mục YouTube Cookies, sau đó thử lại.${winHint}`
    );
  }
  if (isCookiePermissionError(err)) {
    return new Error(
      "Không thể đọc cookies từ trình duyệt đang chọn (trên Windows, Chrome/Edge khóa file cookies khi đang mở). Hãy chuyển YouTube Cookies về 'Không dùng', hoặc dùng Firefox / đóng hẳn trình duyệt rồi thử lại."
    );
  }
  return err instanceof Error ? err : new Error(raw);
}

const TITLE_NOISE_WORDS = new Set([
  "official",
  "video",
  "music",
  "audio",
  "mv",
  "lyric",
  "lyrics",
  "vietsub",
  "engsub",
  "remix",
  "remake",
  "mix",
  "dj",
  "nonstop",
  "vinahouse",
  "slowed",
  "reverb",
  "sped",
  "speed",
  "up",
  "nightcore",
  "tiktok",
  "tik",
  "tok",
  "trending",
  "hot",
  "bass",
  "boosted",
  "full",
  "hd",
  "4k",
  "cover",
  "live",
  "acoustic",
  "ver",
  "version",
  "edit",
  "extended",
  "radio",
  "ft",
  "feat",
  "featuring",
  "prod",
  "by",
  "x",
  "2023",
  "2024",
  "2025",
  "2026",
  "2027",
]);

export function extractTitleTokens(title: string): string[] {
  const cleaned = (title || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/\[[^\]]*\]|\([^)]*\)|【[^】]*】/g, " ")
    .replace(/[^a-z0-9\s]/g, " ");
  return cleaned
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !TITLE_NOISE_WORDS.has(w));
}

export function isLikelyDuplicateTitle(titleA: string, titleB: string): boolean {
  const tokensA = extractTitleTokens(titleA);
  const tokensB = extractTitleTokens(titleB);
  if (tokensA.length === 0 || tokensB.length === 0) return false;

  const sigA = tokensA.join(" ");
  const sigB = tokensB.join(" ");
  if (sigA === sigB) return true;

  if (tokensA.length < 2 || tokensB.length < 2) return false;

  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let overlap = 0;
  for (const t of setA) {
    if (setB.has(t)) overlap++;
  }
  const unionSize = setA.size + setB.size - overlap;
  return overlap >= 2 && unionSize > 0 && overlap / unionSize >= 0.75;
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

const AUDIO_EXTENSIONS = [".m4a", ".webm", ".opus", ".mp3"] as const;
const AUDIO_EXT_REGEX = /\.(m4a|webm|opus|mp3)$/i;

function isAudioCacheFile(name: string): boolean {
  return AUDIO_EXT_REGEX.test(name);
}

function getAudioMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".m4a" || ext === ".mp4") return "audio/mp4";
  if (ext === ".webm") return "audio/webm";
  if (ext === ".opus" || ext === ".ogg") return "audio/ogg";
  return "audio/mpeg";
}

export function getCachedAudioPath(videoId: string): string {
  const cacheDir = getCacheDir();
  for (const ext of AUDIO_EXTENSIONS) {
    const candidate = path.join(cacheDir, `${videoId}${ext}`);
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).size > 1024) {
        return candidate;
      }
    } catch {
      // ignore stat race
    }
  }
  return path.join(cacheDir, `${videoId}.m4a`);
}

function cleanupAudioCache() {
  const cacheDir = getCacheDir();
  const allAudio = fs.readdirSync(cacheDir).filter(isAudioCacheFile);
  const mainFiles = allAudio
    .filter((f) => !f.includes(".ai-"))
    .map((name) => {
      const full = path.join(cacheDir, name);
      const stat = fs.statSync(full);
      return { name, full, mtimeMs: stat.mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);

  const keptIds = new Set(
    mainFiles.slice(0, MAX_CACHED_FILES).map((f) => f.name.replace(AUDIO_EXT_REGEX, ""))
  );

  for (let i = MAX_CACHED_FILES; i < mainFiles.length; i++) {
    try {
      fs.unlinkSync(mainFiles[i].full);
    } catch {
      // ignore
    }
  }

  for (const f of allAudio) {
    if (!f.includes(".ai-")) continue;
    const baseId = f.replace(/\.ai-(eval|onb)(-hq)?\.mp3$/i, "");
    if (!keptIds.has(baseId) || !f.includes("-hq.mp3")) {
      try {
        fs.unlinkSync(path.join(cacheDir, f));
      } catch {
        // ignore
      }
    }
  }
}

export function getCacheStats(): { fileCount: number; totalBytes: number } {
  const cacheDir = getCacheDir();
  const files = fs.readdirSync(cacheDir).filter(isAudioCacheFile);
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
  const files = fs.readdirSync(cacheDir).filter(isAudioCacheFile);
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

async function fetchMetadata(videoId: string): Promise<MediaMeta> {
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
  knownMeta?: Partial<MediaMeta>,
  signal?: AbortSignal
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

  // Deduplicate concurrent downloads of the same videoId so two yt-dlp processes never clobber the same file
  const existing = inFlightDownloads.get(videoId);
  if (existing) {
    return existing;
  }

  const task = (async (): Promise<{ audioPath: string; meta: MediaMeta }> => {
    activeMediaOps += 1;
    let stdout = "";
    try {
      // Download native YouTube audio directly (no full-track MP3 transcode).
      // Chromium/Electron plays m4a/webm natively, and prepareAudioForAi does a single FFmpeg pass for Gemini.
      const res = await execYtDlpWithCookieFallback(
        (cookieArgs) => [
          "--no-playlist",
          ...cookieArgs,
          "-f",
          "bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio",
          "--no-simulate",
          "--print",
          "%(title)s|||%(uploader)s|||%(duration)s|||%(ext)s",
          "-P",
          cacheDir,
          "-o",
          "%(id)s.%(ext)s",
          url,
        ],
        { timeout: 120000, maxBuffer: 10 * 1024 * 1024, signal }
      );
      stdout = res.stdout;
    } catch (err) {
      throw formatYtDlpError(err);
    } finally {
      activeMediaOps = Math.max(0, activeMediaOps - 1);
    }

    const lines = stdout.trim().split("\n").filter(Boolean);
    const lastLine = lines[lines.length - 1] || "";
    const [titleRaw, channelRaw, durationRaw, extRaw] = lastLine.split("|||");

    let resolvedAudioPath = getCachedAudioPath(videoId);
    if ((!fs.existsSync(resolvedAudioPath) || fs.statSync(resolvedAudioPath).size <= 1024) && extRaw?.trim()) {
      const byExt = path.join(cacheDir, `${videoId}.${extRaw.trim()}`);
      if (fs.existsSync(byExt)) resolvedAudioPath = byExt;
    }

    if (!fs.existsSync(resolvedAudioPath)) {
      throw new Error(`Audio download failed for ${videoId}`);
    }

    cleanupAudioCache();

    const durationSec = Number(durationRaw) || knownMeta?.durationSec || 0;

    return {
      audioPath: resolvedAudioPath,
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
  })().finally(() => {
    inFlightDownloads.delete(videoId);
  });

  inFlightDownloads.set(videoId, task);
  return task;
}

export async function prepareAudioForAi(
  audioPath: string,
  durationSec: number,
  mode: "evaluate" | "onboarding",
  signal?: AbortSignal
): Promise<{ aiAudioPath: string; originalSec: number; clippedSec: number }> {
  const safeDuration = Number.isFinite(durationSec) && durationSec > 0 ? Math.round(durationSec) : 0;
  const suffix = mode === "evaluate" ? ".ai-eval-hq.mp3" : ".ai-onb-hq.mp3";
  const aiAudioPath = audioPath.replace(/\.[^.]+$/i, suffix);

  const shouldSlice =
    mode === "evaluate" ? safeDuration > 125 : safeDuration > 70;
  const clippedSec = shouldSlice
    ? mode === "evaluate"
      ? 105
      : 60
    : safeDuration;

  if (fs.existsSync(aiAudioPath) && fs.statSync(aiAudioPath).size > 1024) {
    return { aiAudioPath, originalSec: safeDuration, clippedSec };
  }

  const existingPrep = inFlightAiPreps.get(aiAudioPath);
  if (existingPrep) {
    return existingPrep;
  }

  const prepTask = (async () => {
    const tmpOut = `${aiAudioPath}.tmp-${process.pid}-${Date.now()}.mp3`;
    activeMediaOps += 1;
    try {
      const args: string[] = ["-y", "-i", audioPath];
      if (shouldSlice) {
        if (mode === "evaluate") {
          const midStart = Math.max(80, Math.floor(safeDuration * 0.58));
          args.push(
            "-filter_complex",
            `[0:a]atrim=0:75,asetpts=PTS-STARTPTS[a0];[0:a]atrim=start=${midStart}:duration=30,asetpts=PTS-STARTPTS[a1];[a0][a1]concat=n=2:v=0:a=1[out]`,
            "-map",
            "[out]"
          );
        } else {
          const midStart = Math.max(50, Math.floor(safeDuration * 0.55));
          args.push(
            "-filter_complex",
            `[0:a]atrim=0:45,asetpts=PTS-STARTPTS[a0];[0:a]atrim=start=${midStart}:duration=15,asetpts=PTS-STARTPTS[a1];[a0][a1]concat=n=2:v=0:a=1[out]`,
            "-map",
            "[out]"
          );
        }
      }
      // 64kbps stereo 44.1kHz: preserves beat/drop/vocal clarity with ZERO extra Gemini tokens
      args.push("-ac", "2", "-ar", "44100", "-b:a", "64k", tmpOut);

      const ffmpegBin = resolveToolBinary("ffmpeg").command;
      await execFileAsync(ffmpegBin, args, {
        timeout: 45000,
        maxBuffer: 5 * 1024 * 1024,
        windowsHide: true,
        signal,
      });

      if (fs.existsSync(tmpOut) && fs.statSync(tmpOut).size > 1024) {
        fs.renameSync(tmpOut, aiAudioPath);
        return { aiAudioPath, originalSec: safeDuration, clippedSec };
      }
    } catch (err) {
      if (signal?.aborted) {
        throw err;
      }
    } finally {
      activeMediaOps = Math.max(0, activeMediaOps - 1);
      try {
        if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
      } catch {
        // ignore cleanup error
      }
    }

    return { aiAudioPath: audioPath, originalSec: safeDuration, clippedSec: safeDuration };
  })().finally(() => {
    inFlightAiPreps.delete(aiAudioPath);
  });

  inFlightAiPreps.set(aiAudioPath, prepTask);
  return prepTask;
}

export async function fetchYouTubeMixCandidates(
  seedVideoIds: string[],
  maxPerSeed = 8,
  signal?: AbortSignal
): Promise<MediaMeta[]> {
  const uniqueSeeds = Array.from(new Set(seedVideoIds.filter(Boolean))).slice(0, 2);
  if (uniqueSeeds.length === 0) return [];

  const perSeedLists = await Promise.all(
    uniqueSeeds.map(async (seedId): Promise<MediaMeta[]> => {
      if (signal?.aborted) return [];
      try {
        const mixUrl = `https://www.youtube.com/watch?v=${seedId}&list=RD${seedId}`;
        const { stdout } = await execYtDlpWithCookieFallback(
          (cookieArgs) => [
            ...cookieArgs,
            "--flat-playlist",
            "--playlist-end",
            String(maxPerSeed + 3),
            "--dump-single-json",
            mixUrl,
          ],
          { timeout: 25000, maxBuffer: 8 * 1024 * 1024, signal }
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
        const list: MediaMeta[] = [];
        for (const e of parsed.entries || []) {
          if (!e.id) continue;
          const durationSec = Number(e.duration) || 0;
          if (durationSec > 0 && (durationSec < 45 || durationSec > 540)) continue;
          list.push({
            videoId: e.id,
            url: `https://www.youtube.com/watch?v=${e.id}`,
            title: e.title || `YouTube (${e.id})`,
            channel: e.uploader || e.channel || "YouTube",
            durationSec,
            durationText: formatDuration(durationSec),
            thumbnail: `https://i.ytimg.com/vi/${e.id}/hqdefault.jpg`,
          });
        }
        return list;
      } catch (err) {
        if (signal?.aborted) throw err;
        return [];
      }
    })
  );

  const seen = new Set<string>(uniqueSeeds);
  const results: MediaMeta[] = [];
  for (const list of perSeedLists) {
    for (const item of list) {
      if (seen.has(item.videoId)) continue;
      seen.add(item.videoId);
      results.push(item);
    }
  }
  return results;
}

export async function searchYouTube(
  queries: string[],
  perQuery = 5,
  signal?: AbortSignal
): Promise<MediaMeta[]> {
  const seen = new Set<string>();
  const results: MediaMeta[] = [];

  const searchOne = async (query: string) => {
    if (signal?.aborted) return [];
    try {
      const { stdout } = await execYtDlpWithCookieFallback(
        (cookieArgs) => [
          ...cookieArgs,
          "--flat-playlist",
          "--dump-single-json",
          `ytsearch${perQuery}:${query}`,
        ],
        { timeout: 30000, maxBuffer: 10 * 1024 * 1024, signal }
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
    } catch (err) {
      if (signal?.aborted) {
        throw err;
      }
      if (isYtDlpRateLimitError(err)) {
        throw formatYtDlpError(err);
      }
      return [];
    }
  };

  const batches: Array<Array<{ id?: string; title?: string; uploader?: string; channel?: string; duration?: number }>> = [];
  for (let i = 0; i < queries.length; i += 3) {
    if (signal?.aborted) break;
    const slice = queries.slice(i, i + 3);
    const chunk = await Promise.all(slice.map(searchOne));
    batches.push(...chunk);
    if (i + 3 < queries.length && !signal?.aborted) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 150);
        signal?.addEventListener(
          "abort",
          () => {
            clearTimeout(timer);
            resolve();
          },
          { once: true }
        );
      });
    }
  }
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
  const contentType = getAudioMimeType(audioPath);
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
      "Content-Type": contentType,
    });
    fs.createReadStream(audioPath, { start, end: chunkEnd }).pipe(res);
  } else {
    res.writeHead(200, {
      "Content-Length": fileSize,
      "Accept-Ranges": "bytes",
      "Content-Type": contentType,
    });
    fs.createReadStream(audioPath).pipe(res);
  }
}
