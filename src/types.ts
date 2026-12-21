export type Language = "vi" | "en";
export type ThemeMode = "light" | "dark";
export type CookiesBrowser = "" | "chrome" | "safari" | "arc" | "brave" | "edge" | "firefox";
export type PlaylistColor =
  | "coral"
  | "amber"
  | "sage"
  | "cobalt"
  | "plum"
  | "terracotta"
  | "teal"
  | "rose";

export interface SegmentAnalysis {
  startSec: number;
  timestamp: string;
  label: string;
  note: string;
  sentiment: "positive" | "neutral" | "veto";
}

export interface TrackEvaluation {
  predictedScore: number;
  verdict: "match" | "maybe" | "veto";
  vetoTriggered: boolean;
  vetoReason?: string;
  instantHook: boolean;
  summary: string;
  dnaBreakdown: {
    melodyLyric: string;
    beatFit: string;
    vocalFlow: string;
  };
  segments: SegmentAnalysis[];
}

export interface TrackRecord {
  videoId: string;
  url: string;
  title: string;
  channel: string;
  durationSec: number;
  durationText: string;
  thumbnail: string;
  playlistId?: string;
  vibeId?: string;
  evaluation: TrackEvaluation;
  userScore?: number;
  userNote?: string;
  evaluatedAt: string;
  ratedAt?: string;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  color: PlaylistColor;
  isExplore: boolean;
  profileContent: string;
  createdAt: string;
  tracks: TrackRecord[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  suggestedDnaUpdate?: string;
  appliedUpdate?: boolean;
}

export interface SystemStatus {
  ytDlp: { available: boolean; version?: string };
  ffmpeg: { available: boolean; version?: string };
  apiConfigured: boolean;
  provider: "gemini" | "openai_compat";
  providerSupportsAudio: boolean;
  hasCoreDna: boolean;
  cacheStats: { fileCount: number; totalBytes: number };
  userDataPath: string;
}

export interface ConfigView {
  provider: "gemini" | "openai_compat";
  geminiModel: string;
  hasGeminiKey: boolean;
  geminiKeyMasked: string;
  openaiCompat: {
    baseUrl: string;
    model: string;
    hasApiKey: boolean;
  };
  language: Language;
  theme: ThemeMode;
  ytDlpCookiesBrowser?: CookiesBrowser;
}

export interface DesktopAudioState {
  currentTrack: TrackRecord | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  bins: number[];
  hasNext: boolean;
  hasPrev: boolean;
  hunting: boolean;
  huntStatus: string;
  playlists: Array<{ id: string; name: string; color: PlaylistColor; isExplore: boolean }>;
  activePlaylistId: string;
  language: Language;
  theme: ThemeMode;
  toast?: string;
}

export interface WidgetCommand {
  type: "togglePlay" | "next" | "prev" | "quickHunt" | "quickRate" | "selectPlaylist" | "openMain";
  payload?: {
    score?: number;
    playlistId?: string;
  };
}

declare global {
  interface Window {
    favSongsDesktop?: {
      isDesktop: boolean;
      sendAudioState: (state: DesktopAudioState) => void;
      onAudioState: (cb: (state: DesktopAudioState) => void) => () => void;
      sendWidgetCommand: (cmd: WidgetCommand) => void;
      onWidgetCommand: (cb: (cmd: WidgetCommand) => void) => () => void;
      toggleWidget: () => void;
      onWidgetVisibility?: (cb: (visible: boolean) => void) => () => void;
      setWidgetPinMode: (mode: "top" | "desktop") => void;
      openMainWindow: () => void;
      openUserDataFolder: () => void;
    };
  }
}
