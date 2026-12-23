import fs from "node:fs";
import path from "node:path";
import type {
  AppConfig,
  BehaviorSignal,
  ChatMessage,
  CoreTasteProfile,
  Language,
  Playlist,
  PlaylistColor,
  TrackRecord,
} from "../types.js";
import { compileProfileToMarkdown, recalculateConfidence } from "./profile-v2.js";

export const USER_DATA_DIR = process.env.FAVSONGS_USER_DATA_DIR
  ? path.resolve(process.env.FAVSONGS_USER_DATA_DIR)
  : path.resolve(process.cwd(), "user-data");
const PROFILES_DIR = path.join(USER_DATA_DIR, "profiles");
const CORE_DNA_PATH = path.join(PROFILES_DIR, "core-dna.md");
const CORE_DNA_JSON_PATH = path.join(PROFILES_DIR, "core-dna.json");
const PLAYLISTS_DIR = path.join(USER_DATA_DIR, "playlists");
const CACHE_DIR = path.join(USER_DATA_DIR, ".cache");
const CONFIG_PATH = path.join(USER_DATA_DIR, "config.json");
const HISTORY_PATH = path.join(USER_DATA_DIR, "history.json");
const CHAT_PATH = path.join(USER_DATA_DIR, "chat-history.json");
const SIGNALS_PATH = path.join(USER_DATA_DIR, "taste-signals.json");

const DEFAULT_CONFIG: AppConfig = {
  provider: "gemini",
  geminiApiKey: "",
  geminiModel: "gemini-3.5-flash-lite",
  openaiCompat: {
    baseUrl: "",
    apiKey: "",
    model: "",
  },
  language: "vi",
  theme: "light",
  ytDlpCookiesBrowser: "",
};

let atomicWriteSeq = 0;

export function atomicWriteFileSync(filePath: string, content: string): void {
  ensureDir(path.dirname(filePath));
  const tmpPath = `${filePath}.tmp-${process.pid}-${Date.now()}-${++atomicWriteSeq}`;
  try {
    fs.writeFileSync(tmpPath, content, "utf8");
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

function ensureDir(dir: string) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function initStorage() {
  ensureDir(USER_DATA_DIR);
  ensureDir(PROFILES_DIR);
  ensureDir(PLAYLISTS_DIR);
  ensureDir(CACHE_DIR);

  if (!fs.existsSync(CONFIG_PATH)) {
    atomicWriteFileSync(CONFIG_PATH, JSON.stringify(DEFAULT_CONFIG, null, 2));
  }

  if (!fs.existsSync(CORE_DNA_PATH)) {
    atomicWriteFileSync(CORE_DNA_PATH, "");
  }

  if (!fs.existsSync(HISTORY_PATH)) {
    atomicWriteFileSync(HISTORY_PATH, "[]");
  }

  if (!fs.existsSync(CHAT_PATH)) {
    atomicWriteFileSync(CHAT_PATH, "[]");
  }

  if (!fs.existsSync(SIGNALS_PATH)) {
    atomicWriteFileSync(SIGNALS_PATH, "[]");
  }

  // Clean up legacy auto-seeded empty default playlist from older app versions
  const legacyDefaultPath = path.join(PLAYLISTS_DIR, "default.json");
  if (fs.existsSync(legacyDefaultPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(legacyDefaultPath, "utf8")) as Partial<Playlist>;
      const isEmpty = !Array.isArray(parsed.tracks) || parsed.tracks.length === 0;
      const isLegacySeed =
        parsed.id === "default" &&
        (parsed.name === "Playlist Đi Đường Sạch" || !parsed.profileContent);
      if (isEmpty && isLegacySeed) {
        fs.unlinkSync(legacyDefaultPath);
      }
    } catch {
      // ignore corrupt file
    }
  }
}

export function getCacheDir(): string {
  ensureDir(CACHE_DIR);
  return CACHE_DIR;
}

export function getConfig(): AppConfig {
  initStorage();
  try {
    const raw = fs.readFileSync(CONFIG_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<AppConfig>;
    const rawModel = parsed.geminiModel || DEFAULT_CONFIG.geminiModel;
    const migratedModel =
      rawModel === "gemini-2.5-flash" || rawModel === "gemini-2.5-pro"
        ? "gemini-3.5-flash-lite"
        : rawModel;
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      geminiModel: migratedModel,
      openaiCompat: {
        ...DEFAULT_CONFIG.openaiCompat,
        ...(parsed.openaiCompat || {}),
      },
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveConfig(partial: Partial<AppConfig>): AppConfig {
  const current = getConfig();
  const next: AppConfig = {
    ...current,
    ...partial,
    openaiCompat: {
      ...current.openaiCompat,
      ...(partial.openaiCompat || {}),
    },
  };
  atomicWriteFileSync(CONFIG_PATH, JSON.stringify(next, null, 2));
  return next;
}

export function getCoreDna(): { content: string; filePath: string; updatedAt: string | null } {
  initStorage();
  const content = fs.readFileSync(CORE_DNA_PATH, "utf8");
  const stat = fs.statSync(CORE_DNA_PATH);
  return {
    content,
    filePath: CORE_DNA_PATH,
    updatedAt: content.trim().length > 0 ? stat.mtime.toISOString() : null,
  };
}

export function saveCoreDna(content: string): { content: string; filePath: string; updatedAt: string } {
  initStorage();
  atomicWriteFileSync(CORE_DNA_PATH, content);
  return {
    content,
    filePath: CORE_DNA_PATH,
    updatedAt: new Date().toISOString(),
  };
}

export function getCoreProfile(): CoreTasteProfile | null {
  initStorage();
  if (!fs.existsSync(CORE_DNA_JSON_PATH)) return null;
  try {
    const raw = fs.readFileSync(CORE_DNA_JSON_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<CoreTasteProfile>;
    if (parsed && parsed.version === 2) {
      return parsed as CoreTasteProfile;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveCoreProfile(
  profile: CoreTasteProfile,
  language: Language = "vi"
): { profile: CoreTasteProfile; content: string; filePath: string; updatedAt: string } {
  initStorage();
  const normalized = recalculateConfidence(profile, language);
  atomicWriteFileSync(CORE_DNA_JSON_PATH, JSON.stringify(normalized, null, 2));
  const compiled = compileProfileToMarkdown(normalized, language);
  const mdSaved = saveCoreDna(compiled);
  return {
    profile: normalized,
    content: mdSaved.content,
    filePath: mdSaved.filePath,
    updatedAt: mdSaved.updatedAt,
  };
}

export function getPendingSignals(): BehaviorSignal[] {
  initStorage();
  try {
    const raw = fs.readFileSync(SIGNALS_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BehaviorSignal[]) : [];
  } catch {
    return [];
  }
}

export function appendBehaviorSignal(signal: BehaviorSignal): BehaviorSignal[] {
  const current = getPendingSignals();
  const nowMs = Date.now();
  const isDuplicate = current.some(
    (s) =>
      s.videoId === signal.videoId &&
      s.kind === signal.kind &&
      nowMs - new Date(s.at).getTime() < 10 * 60 * 1000
  );
  if (isDuplicate) return current;
  const next = [signal, ...current].slice(0, 40);
  atomicWriteFileSync(SIGNALS_PATH, JSON.stringify(next, null, 2));
  return next;
}

export function clearPendingSignals(): void {
  initStorage();
  atomicWriteFileSync(SIGNALS_PATH, "[]");
}

function normalizePlaylist(raw: Partial<Playlist> & { id: string }): Playlist {
  return {
    id: raw.id,
    name: raw.name || "Untitled Playlist",
    description: typeof raw.description === "string" ? raw.description : "",
    color: raw.color || "coral",
    isExplore: Boolean(raw.isExplore),
    profileContent: typeof raw.profileContent === "string" ? raw.profileContent : "",
    ...(raw.dnaOverride ? { dnaOverride: raw.dnaOverride } : {}),
    seedVideoIds: Array.isArray(raw.seedVideoIds)
      ? raw.seedVideoIds.filter((x): x is string => typeof x === "string" && x.length > 0)
      : [],
    createdAt: raw.createdAt || new Date().toISOString(),
    tracks: Array.isArray(raw.tracks) ? raw.tracks : [],
  };
}

export function formatPlaylistProfile(playlist: Playlist | null): string {
  if (!playlist) return "";
  const parts = [`# ${playlist.name}`];
  if (playlist.description.trim()) {
    parts.push(playlist.description.trim());
  }
  if (playlist.profileContent.trim()) {
    parts.push(playlist.profileContent.trim());
  }
  return parts.join("\n\n");
}

export function getHistory(): TrackRecord[] {
  initStorage();
  try {
    const raw = fs.readFileSync(HISTORY_PATH, "utf8");
    return JSON.parse(raw) as TrackRecord[];
  } catch {
    return [];
  }
}

export function upsertHistoryTrack(track: TrackRecord): TrackRecord[] {
  const list = getHistory();
  const idx = list.findIndex((t) => t.videoId === track.videoId);
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...track };
  } else {
    list.unshift(track);
  }
  const trimmed = list.slice(0, 300);
  atomicWriteFileSync(HISTORY_PATH, JSON.stringify(trimmed, null, 2));
  return trimmed;
}

export function clearHistory(): number {
  const count = getHistory().length;
  atomicWriteFileSync(HISTORY_PATH, "[]");
  return count;
}

export function listPlaylists(): Playlist[] {
  initStorage();
  const files = fs.readdirSync(PLAYLISTS_DIR).filter((f) => f.endsWith(".json")).sort();
  const playlists: Playlist[] = [];
  for (const file of files) {
    try {
      const raw = fs.readFileSync(path.join(PLAYLISTS_DIR, file), "utf8");
      const parsed = JSON.parse(raw) as Partial<Playlist> & { id?: string };
      const fallbackId = file.replace(/\.json$/, "");
      playlists.push(normalizePlaylist({ ...parsed, id: parsed.id || fallbackId }));
    } catch {
      // skip corrupt file
    }
  }
  return playlists;
}

export function getPlaylist(id: string): Playlist | null {
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, "");
  const filePath = path.join(PLAYLISTS_DIR, `${safeId}.json`);
  if (!fs.existsSync(filePath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as Partial<Playlist>;
    return normalizePlaylist({ ...parsed, id: parsed.id || safeId });
  } catch {
    return null;
  }
}

export function createPlaylist(input: {
  name: string;
  description?: string;
  color?: PlaylistColor;
  isExplore?: boolean;
  profileContent?: string;
}): Playlist {
  initStorage();
  const trimmedName = input.name.trim() || "Playlist mới";
  const baseId =
    trimmedName
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "playlist";
  let id = baseId;
  let counter = 1;
  while (fs.existsSync(path.join(PLAYLISTS_DIR, `${id}.json`))) {
    id = `${baseId}-${counter++}`;
  }
  const desc = (input.description || "").trim();
  const defaultProfile = `# ${trimmedName}\n\n${desc ? `${desc}\n` : ""}`;
  const playlist: Playlist = {
    id,
    name: trimmedName,
    description: desc,
    color: input.color || "coral",
    isExplore: Boolean(input.isExplore),
    profileContent:
      typeof input.profileContent === "string" && input.profileContent.trim()
        ? input.profileContent.trim()
        : defaultProfile,
    createdAt: new Date().toISOString(),
    tracks: [],
  };
  atomicWriteFileSync(path.join(PLAYLISTS_DIR, `${id}.json`), JSON.stringify(playlist, null, 2));
  return playlist;
}

export function updatePlaylist(
  id: string,
  patch: Partial<
    Pick<
      Playlist,
      "name" | "description" | "color" | "isExplore" | "profileContent" | "seedVideoIds" | "dnaOverride"
    >
  >
): Playlist | null {
  const current = getPlaylist(id);
  if (!current) return null;
  const next: Playlist = {
    ...current,
    ...(typeof patch.name === "string" && patch.name.trim() ? { name: patch.name.trim() } : {}),
    ...(typeof patch.description === "string" ? { description: patch.description.trim() } : {}),
    ...(patch.color ? { color: patch.color } : {}),
    ...(typeof patch.isExplore === "boolean" ? { isExplore: patch.isExplore } : {}),
    ...(typeof patch.profileContent === "string" ? { profileContent: patch.profileContent } : {}),
    ...(patch.dnaOverride ? { dnaOverride: patch.dnaOverride } : {}),
    ...(Array.isArray(patch.seedVideoIds) ? { seedVideoIds: patch.seedVideoIds } : {}),
  };
  return savePlaylist(next);
}

export function savePlaylist(playlist: Playlist): Playlist {
  const safeId = playlist.id.replace(/[^a-zA-Z0-9_-]/g, "");
  const filePath = path.join(PLAYLISTS_DIR, `${safeId}.json`);
  atomicWriteFileSync(filePath, JSON.stringify(playlist, null, 2));
  return playlist;
}

export function deletePlaylist(id: string): boolean {
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, "");
  const filePath = path.join(PLAYLISTS_DIR, `${safeId}.json`);
  if (!fs.existsSync(filePath)) return false;
  fs.unlinkSync(filePath);
  return true;
}

export function getChatHistory(): ChatMessage[] {
  initStorage();
  try {
    return JSON.parse(fs.readFileSync(CHAT_PATH, "utf8")) as ChatMessage[];
  } catch {
    return [];
  }
}

export function saveChatHistory(messages: ChatMessage[]): ChatMessage[] {
  const trimmed = messages.slice(-100);
  atomicWriteFileSync(CHAT_PATH, JSON.stringify(trimmed, null, 2));
  return trimmed;
}
