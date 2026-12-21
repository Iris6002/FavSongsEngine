import type {
  ChatMessage,
  Language,
  TrackEvaluation,
  TrackRecord,
} from "../../types.js";
import type { MediaMeta } from "../media.js";

export interface EvaluateAudioInput {
  audioPath: string;
  meta: MediaMeta;
  coreDna: string;
  vibeContent?: string;
  language: Language;
}

export interface SearchQueriesInput {
  coreDna: string;
  vibeContent: string;
  userPrompt?: string;
  excludeTitles: string[];
  isExplore: boolean;
  language: Language;
}

export interface SynthesizeDnaInput {
  likedAudios: Array<{ audioPath: string; meta: MediaMeta }>;
  dislikedAudios: Array<{ audioPath: string; meta: MediaMeta }>;
  userNotes?: string;
  language: Language;
}

export interface EvolveDnaInput {
  coreDna: string;
  track: TrackRecord;
  userScore: number;
  userNote?: string;
  language: Language;
}

export interface EvolveDnaResult {
  shouldUpdate: boolean;
  learnedInsight: string;
  updatedCoreDna: string;
}

export interface ChatInput {
  messages: ChatMessage[];
  coreDna: string;
  vibeContent?: string;
  recentHistory: TrackRecord[];
  language: Language;
}

export interface ChatResult {
  reply: string;
  suggestedDnaUpdate?: string;
}

export interface AIProvider {
  readonly name: string;
  readonly supportsAudio: boolean;
  evaluateAudio(input: EvaluateAudioInput): Promise<TrackEvaluation>;
  generateSearchQueries(input: SearchQueriesInput): Promise<string[]>;
  synthesizeOnboardingDna(input: SynthesizeDnaInput): Promise<string>;
  evolveDnaFromRating(input: EvolveDnaInput): Promise<EvolveDnaResult>;
  chat(input: ChatInput): Promise<ChatResult>;
}
