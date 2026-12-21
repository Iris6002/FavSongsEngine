export type Language = "vi" | "en";
export type ThemeMode = "light" | "dark";
export type ProviderType = "gemini" | "openai_compat";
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

export interface AppConfig {
  provider: ProviderType;
  geminiApiKey: string;
  geminiModel: string;
  openaiCompat: {
    baseUrl: string;
    apiKey: string;
    model: string;
  };
  language: Language;
  theme: ThemeMode;
  ytDlpCookiesBrowser?: CookiesBrowser;
  seedVideoIds?: string[];
}

export interface SegmentAnalysis {
  startSec: number;
  timestamp: string;
  label: string;
  note: string;
  sentiment: "positive" | "neutral" | "veto";
}

export interface DnaBreakdown {
  melodyLyric: string;
  beatFit: string;
  vocalFlow: string;
}

export interface TrackEvaluation {
  predictedScore: number;
  verdict: "match" | "maybe" | "veto";
  vetoTriggered: boolean;
  vetoReason?: string;
  instantHook: boolean;
  summary: string;
  dnaBreakdown: DnaBreakdown;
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
  seedVideoIds?: string[];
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

export type AiErrorKind = "quota_rpm" | "quota_rpd" | "overloaded" | "auth";

export interface ModelUsageEntry {
  requests: number;
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface UsageSnapshot {
  date: string;
  requestsToday: number;
  promptTokensToday: number;
  outputTokensToday: number;
  totalTokensToday: number;
  audioSecondsSavedToday: number;
  requestsLastMinute: number;
  lastModel: string;
  lastUpdatedAt: string | null;
  cooldownModels: Array<{ model: string; retryAfterSec: number }>;
  lastErrorKind?: AiErrorKind | null;
  byModel: Record<string, ModelUsageEntry>;
}
