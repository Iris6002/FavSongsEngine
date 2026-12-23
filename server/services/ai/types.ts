import type {
  BehaviorSignal,
  ChatMessage,
  CoreTasteProfile,
  Language,
  OpenTasteQuestion,
  TasteProfilePatch,
  TrackEvaluation,
  TrackRecord,
} from "../../types.js";
import type { MediaMeta } from "../media.js";

export interface EvaluateAudioInput {
  audioPath: string;
  meta: MediaMeta;
  coreDna: string;
  structuredCore?: CoreTasteProfile | null;
  vibeContent?: string;
  language: Language;
  signal?: AbortSignal;
}

export interface SearchQueriesInput {
  coreDna: string;
  structuredCore?: CoreTasteProfile | null;
  vibeContent: string;
  userPrompt?: string;
  positiveAnchors?: string[];
  excludeTitles: string[];
  isExplore: boolean;
  language: Language;
  signal?: AbortSignal;
}

export interface OnboardingReferenceAudio {
  audioPath: string;
  meta: MediaMeta;
  tags?: string[];
  note?: string;
}

export interface SynthesizeDnaInput {
  likedAudios: OnboardingReferenceAudio[];
  dislikedAudios: OnboardingReferenceAudio[];
  globalVetos?: string[];
  userNotes?: string;
  structuredInput?: Partial<CoreTasteProfile>;
  language: Language;
  signal?: AbortSignal;
}

export interface SynthesizeSignalsPatchInput {
  profile: CoreTasteProfile;
  signals: BehaviorSignal[];
  language: Language;
  signal?: AbortSignal;
}

export interface SynthesizeSignalsPatchResult {
  shouldUpdate: boolean;
  summary: string;
  patch: TasteProfilePatch;
  newOpenQuestions?: OpenTasteQuestion[];
}

export interface EvolveDnaInput {
  coreDna: string;
  track: TrackRecord;
  userScore: number;
  userNote?: string;
  language: Language;
  signal?: AbortSignal;
}

export interface EvolveDnaResult {
  shouldUpdate: boolean;
  learnedInsight: string;
  updatedCoreDna: string;
}

export interface ChatInput {
  messages: ChatMessage[];
  coreDna: string;
  structuredCore?: CoreTasteProfile | null;
  vibeContent?: string;
  recentHistory: TrackRecord[];
  language: Language;
  signal?: AbortSignal;
}

export interface ChatResult {
  reply: string;
  suggestedDnaUpdate?: string;
}

export interface BuildPlaylistDnaInput {
  playlistName: string;
  playlistDescription?: string;
  existingProfile?: string;
  coreDna: string;
  referenceAudios: Array<{ audioPath: string; meta: MediaMeta }>;
  existingTracks?: Array<{ title: string; channel: string; summary?: string }>;
  userPrompt?: string;
  language: Language;
  signal?: AbortSignal;
}

export interface SyncPlaylistToCoreInput {
  coreDna: string;
  playlistName: string;
  playlistDna: string;
  language: Language;
  signal?: AbortSignal;
}

export interface SyncPlaylistToCoreResult {
  updatedCoreDna: string;
  summary: string;
}

export interface RankCandidatesInput {
  candidates: Array<{
    index: number;
    title: string;
    channel: string;
    durationText: string;
  }>;
  structuredCore?: CoreTasteProfile | null;
  vibeContent?: string;
  userPrompt?: string;
  language: Language;
  signal?: AbortSignal;
}

export interface AIProvider {
  readonly name: string;
  readonly supportsAudio: boolean;
  evaluateAudio(input: EvaluateAudioInput): Promise<TrackEvaluation>;
  generateSearchQueries(input: SearchQueriesInput): Promise<string[]>;
  rankCandidatesByMetadata?(input: RankCandidatesInput): Promise<number[]>;
  synthesizeStructuredOnboarding(input: SynthesizeDnaInput): Promise<CoreTasteProfile>;
  synthesizeSignalsPatch(input: SynthesizeSignalsPatchInput): Promise<SynthesizeSignalsPatchResult>;
  buildPlaylistDna(input: BuildPlaylistDnaInput): Promise<string>;
  syncPlaylistToCoreDna(input: SyncPlaylistToCoreInput): Promise<SyncPlaylistToCoreResult>;
  evolveDnaFromRating(input: EvolveDnaInput): Promise<EvolveDnaResult>;
  chat(input: ChatInput): Promise<ChatResult>;
}
