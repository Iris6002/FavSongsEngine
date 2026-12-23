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

export type ConfidenceLevel = "low" | "medium" | "high";
export type ExplorationAppetite = "safe" | "balanced" | "adventurous";

export interface PriorityWeights {
  melody: number;
  beat: number;
  vocal: number;
  lyric: number;
}

export interface CalibrationAnchor {
  videoId?: string;
  title: string;
  channel?: string;
  reasons: string[];
  sonicSummary?: string;
}

export interface OpenTasteQuestion {
  id: string;
  dimension: string;
  question: string;
  options: string[];
  multiSelect?: boolean;
  dismissed?: boolean;
}

export interface TasteProfilePatch {
  addLanguagesPreferred?: string[];
  removeLanguagesPreferred?: string[];
  addLanguagesOpenTo?: string[];
  addLanguagesAvoid?: string[];
  addHardVetos?: string[];
  removeHardVetos?: string[];
  addSoftDislikes?: string[];
  removeSoftDislikes?: string[];
  addArtists?: string[];
  removeArtists?: string[];
  addProducers?: string[];
  addSubgenres?: string[];
  addProductionStyles?: string[];
  addVocalPreferences?: string[];
  addContexts?: string[];
  priorityWeights?: PriorityWeights;
  energyRange?: "low" | "medium" | "medium-high" | "high" | "varied";
  hookSpeed?: "instant_5_10s" | "moderate_15_25s" | "slow_build_ok";
  explorationAppetite?: ExplorationAppetite;
  sonicNotesAdd?: string[];
}

export interface TasteChangeLogEntry {
  id: string;
  at: string;
  source: "onboarding" | "batch_signals" | "probing_answer" | "chat" | "manual" | "playlist_sync";
  summary: string;
  isMajor: boolean;
  status: "applied" | "pending" | "reverted" | "dismissed";
  patch: TasteProfilePatch;
  previousSnapshot?: Partial<CoreTasteProfile>;
}

export type VocalGenderPreference = "any" | "female" | "male" | "duet";

export interface CoreTasteProfile {
  version: 2;
  languages: {
    preferred: string[];
    openTo: string[];
    avoid: string[];
    strictLanguageLock?: boolean;
    allowLocalArtistsInEnglish?: boolean;
  };
  priorityWeights: PriorityWeights;
  sonicProfile: {
    energyRange: "low" | "medium" | "medium-high" | "high" | "varied";
    hookSpeed: "instant_5_10s" | "moderate_15_25s" | "slow_build_ok";
    coreGenres?: string[];
    eras?: string[];
    vocalGender?: VocalGenderPreference;
    productionStyle: string[];
    vocalPreference: string[];
    contexts: string[];
    extraNotes: string[];
  };
  explorationAppetite: ExplorationAppetite;
  hardVetos: string[];
  softDislikes: string[];
  seedEntities: { artists: string[]; producers: string[]; subgenres: string[] };
  calibrationAnchors: { loved: CalibrationAnchor[]; disliked: CalibrationAnchor[] };
  confidence: {
    overallScore: number;
    dimensions: {
      languages: ConfidenceLevel;
      priorityWeights: ConfidenceLevel;
      sonicProfile: ConfidenceLevel;
      hardVetos: ConfidenceLevel;
      vocalBoundary: ConfidenceLevel;
      seedEntities: ConfidenceLevel;
    };
    openQuestions: OpenTasteQuestion[];
  };
  changeLog: TasteChangeLogEntry[];
  updatedAt: string;
}

export interface PlaylistDnaOverride {
  primaryGenres: string[];
  moods: string[];
  languagesOverride?: string[];
  energyRange?: "low" | "medium" | "medium-high" | "high";
  mustHave: string[];
  avoid: string[];
  seedArtists: string[];
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  color: PlaylistColor;
  isExplore: boolean;
  profileContent: string;
  dnaOverride?: PlaylistDnaOverride;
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

export type HeavyJobKind = "hunt" | "evaluate" | "onboarding" | "playlist_dna";

export interface ActiveJobState {
  kind: HeavyJobKind;
  status: string;
  playlistId?: string;
  playlistName?: string;
}

export type ToolSource = "managed" | "bundled" | "system";

export interface SystemStatus {
  ytDlp: { available: boolean; version?: string; source?: ToolSource };
  ffmpeg: { available: boolean; version?: string; source?: ToolSource };
  toolsInstalling?: boolean;
  toolsInstallError?: string;
  apiConfigured: boolean;
  provider: "gemini" | "openai_compat";
  providerSupportsAudio: boolean;
  hasCoreDna: boolean;
  cacheStats: { fileCount: number; totalBytes: number };
  userDataPath: string;
  usage?: UsageSnapshot;
  activeJob?: { kind: HeavyJobKind } | null;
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

export interface TourPopoverState {
  step: number;
  language: Language;
  theme: ThemeMode;
  dontShowAgain: boolean;
  placement: "right" | "bottom" | "top" | "left";
  targetRect: { left: number; top: number; width: number; height: number } | null;
}

export interface TourPopoverAction {
  type: "next" | "prev" | "jump" | "close" | "toggleDontShow";
  step?: number;
  checked?: boolean;
}

declare global {
  const __APP_VERSION__: string;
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
      updateTourPopover?: (state: TourPopoverState | null) => void;
      onTourState?: (cb: (state: TourPopoverState) => void) => () => void;
      sendTourAction?: (action: TourPopoverAction) => void;
      onTourAction?: (cb: (action: TourPopoverAction) => void) => () => void;
      sendTourCardSize?: (size: { width: number; height: number }) => void;
    };
  }
}
